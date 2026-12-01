/**
 * Client untuk OpenCode v2 HTTP API (terverifikasi langsung ke server
 * opencode 2.4.2 pada 30 Nov 2026):
 *
 * - Semua route di bawah `/api`, auth HTTP Basic `opencode:<password>`.
 *   Password diatur lewat env OPENCODE_PASSWORD saat `opencode serve`
 *   dijalankan, atau dibuat server dan dicetak ke log startup.
 * - Respons umumnya dibungkus `{ data: ... }`, kecuali `/api/info`
 *   yang mengembalikan objeknya langsung (terverifikasi live).
 * - Prompt bersifat async: POST prompt hanya mengantrekan pesan. Putaran
 *   selesai ditunggu lewat POST /api/experimental/session/{id}/wait,
 *   jawaban dibaca dari GET /api/session/{id}/message (terbaru dulu).
 */

export interface OpenCodeInfo {
  version: string;
  hostname: string;
}

export interface McpServerInfo {
  name: string;
  status: string;
  tools?: number;
}

export interface ServicePing {
  up: boolean;
  latencyMs: number;
}

export interface SessionInfo {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  directory?: string;
}

export interface FormFieldOption {
  value: string;
  label: string;
  description?: string;
}

export interface FormField {
  key: string;
  type: string;
  title: string;
  description?: string;
  required?: boolean;
  custom?: boolean;
  options: FormFieldOption[];
}

/** Form request server: tool `question` tampil sebagai form ber-kind "question". */
export interface FormRequest {
  id: string;
  sessionID: string;
  title: string;
  kind?: string;
  fields: FormField[];
}

export interface PermissionRequest {
  id: string;
  sessionID: string;
  action: string;
  resources: string[];
  filePreview?: { file: string; patch: string };
}

/** Lampiran prompt: uri data: (base64) atau file: di server, maks ~20 MB. */
export interface OutgoingFile {
  uri: string;
  name: string;
}

export class OpenCodeError extends Error {
  constructor(
    message: string,
    readonly kind: 'unreachable' | 'timeout' | 'http' | 'empty'
  ) {
    super(message);
    this.name = 'OpenCodeError';
  }
}

interface ClientOptions {
  baseUrl: string;
  password: string;
}

export class OpenCodeClient {
  private readonly baseUrl: string;
  private readonly authHeader: string;

  constructor({ baseUrl, password }: ClientOptions) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.authHeader = 'Basic ' + Buffer.from(`opencode:${password}`).toString('base64');
  }

  private async request<T>(path: string, timeoutMs: number, init?: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          Authorization: this.authHeader,
          'Content-Type': 'application/json',
          ...(init?.headers ?? {}),
        },
        cache: 'no-store',
      });
      if (!res.ok) {
        // Sertakan alasan server (mis. "Attachment exceeds the 20971520
        // byte limit") supaya penolakan dari OpenCode terbaca jelas.
        let detail = '';
        try {
          const parsed = JSON.parse(await res.text()) as { message?: unknown };
          if (typeof parsed.message === 'string') detail = `: ${parsed.message.slice(0, 200)}`;
        } catch {
          /* badan error bukan JSON — abaikan */
        }
        throw new OpenCodeError(`OpenCode menjawab HTTP ${res.status} pada ${path}${detail}`, 'http');
      }
      const raw = await res.text();
      if (!raw) return undefined as T;
      const body = JSON.parse(raw) as { data?: T } | T;
      return ((body as { data?: T }).data ?? body) as T;
    } catch (err) {
      if (err instanceof OpenCodeError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new OpenCodeError(`OpenCode tidak menjawab dalam ${Math.round(timeoutMs / 1000)} detik`, 'timeout');
      }
      throw new OpenCodeError('OpenCode tidak terjangkau. Pastikan `opencode serve` sedang jalan.', 'unreachable');
    } finally {
      clearTimeout(timer);
    }
  }

  /** Info server: sumber health check dan versi. */
  async info(): Promise<OpenCodeInfo> {
    const data = await this.request<{ version?: string; hostname?: string }>('/api/info', 4000);
    return { version: data?.version ?? 'unknown', hostname: data?.hostname ?? 'unknown' };
  }

  /** Daftar MCP server yang terkonfigurasi di OpenCode. */
  async listMcpServers(): Promise<McpServerInfo[]> {
    const data = await this.request<unknown[]>('/api/mcp', 4000);
    if (!Array.isArray(data)) return [];
    return data.map((entry) => {
      const e = (entry ?? {}) as Record<string, unknown>;
      return {
        name: String(e.name ?? e.id ?? 'MCP server'),
        status: String(e.status ?? 'unknown'),
        tools: Array.isArray(e.tools) ? e.tools.length : undefined,
      };
    });
  }

  /** Jumlah sesi yang tersimpan di server. */
  async countSessions(): Promise<number> {
    const data = await this.request<unknown[]>('/api/session', 4000);
    return Array.isArray(data) ? data.length : 0;
  }

  async createSession(directory?: string): Promise<string> {
    const data = await this.request<{ id?: string }>('/api/session', 10000, {
      method: 'POST',
      body: JSON.stringify(directory ? { location: { directory } } : {}),
    });
    if (!data?.id) throw new OpenCodeError('OpenCode tidak mengembalikan ID sesi', 'empty');
    return data.id;
  }

  /**
   * Kirim prompt ke sesi (dibuat baru kalau belum ada) TANPA menunggu
   * putaran selesai — prompt di OpenCode memang async. Kemajuan putaran
   * dibaca pemanggil lewat listMessages (polling): pesan `idle` menandai
   * putaran selesai.
   */
  async prompt(sessionId: string | null, text: string, files?: OutgoingFile[], directory?: string): Promise<string> {
    const id = sessionId ?? (await this.createSession(directory));
    await this.request(`/api/session/${id}/prompt`, 30000, {
      method: 'POST',
      body: JSON.stringify(files?.length ? { text, files } : { text }),
    });
    return id;
  }

  /** Daftar sesi tersimpan (judul dibuat server dari prompt pertama). */
  async listSessions(): Promise<SessionInfo[]> {
    const data = await this.request<unknown[]>('/api/session', 6000);
    if (!Array.isArray(data)) return [];
    return data
      .map((entry) => {
        const e = (entry ?? {}) as Record<string, unknown>;
        const time = (e.time ?? {}) as Record<string, unknown>;
        const location = (e.location ?? {}) as Record<string, unknown>;
        return {
          id: String(e.id ?? ''),
          title: String(e.title ?? '').trim() || 'Tanpa judul',
          createdAt: Number(time.created ?? 0),
          updatedAt: Number(time.updated ?? time.created ?? 0),
          directory: typeof location.directory === 'string' ? location.directory : undefined,
        };
      })
      .filter((s) => s.id.startsWith('ses_'))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.request(`/api/session/${sessionId}`, 10000, { method: 'DELETE' });
  }

  /** Pesan mentah satu sesi, terbaru dulu, persis bentuk API OpenCode. */
  async listMessages(sessionId: string): Promise<unknown[]> {
    const data = await this.request<unknown[]>(`/api/session/${sessionId}/message`, 10000);
    return Array.isArray(data) ? data : [];
  }

  /**
   * Satu halaman pesan (terbaru dulu) + cursor halaman yang lebih lama.
   * Kontrak terverifikasi di 2.4.2: halaman pertama `?order=desc&limit=N`
   * mengembalikan `{ data, cursor: { previous, next } }`; halaman lama
   * diikuti lewat `cursor.next` TANPA parameter order (server menolak
   * kombinasi cursor+order dengan InvalidCursorError). Limit di atas
   * 100 dijawab kosong — pemanggil memakai 30/80.
   */
  async listMessagesPage(
    sessionId: string,
    opts?: { limit?: number; cursor?: string }
  ): Promise<{ messages: unknown[]; nextCursor: string | null }> {
    const limit = opts?.limit ?? 30;
    const path = opts?.cursor
      ? `/api/session/${sessionId}/message?limit=${limit}&cursor=${encodeURIComponent(opts.cursor)}`
      : `/api/session/${sessionId}/message?order=desc&limit=${limit}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        signal: controller.signal,
        headers: { Authorization: this.authHeader },
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new OpenCodeError(`OpenCode menjawab HTTP ${res.status} pada ${path}`, 'http');
      }
      const body = (await res.json()) as {
        data?: unknown[];
        cursor?: { next?: string | null };
      };
      return {
        messages: Array.isArray(body?.data) ? body.data : [],
        nextCursor: typeof body?.cursor?.next === 'string' ? body.cursor.next : null,
      };
    } catch (err) {
      if (err instanceof OpenCodeError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new OpenCodeError('OpenCode tidak menjawab dalam 10 detik', 'timeout');
      }
      throw new OpenCodeError('OpenCode tidak terjangkau. Pastikan `opencode serve` sedang jalan.', 'unreachable');
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Daftar slash command yang bisa dieksekusi server untuk lokasi ini
   * (dari config/skill server; terverifikasi di 2.4.2: init, review,
   * goal, automation). Command bawaan TUI seperti /update tidak ada di
   * sini — itu aksi klien, bukan server.
   */
  async listCommands(directory?: string): Promise<{ name: string; description?: string }[]> {
    const data = await this.request<unknown[]>(`/api/command${this.locationQuery(directory)}`, 6000);
    if (!Array.isArray(data)) return [];
    return data
      .map((entry) => {
        const e = (entry ?? {}) as Record<string, unknown>;
        return {
          name: String(e.name ?? ''),
          description: typeof e.description === 'string' ? e.description : undefined,
        };
      })
      .filter((c) => c.name);
  }

  /** Jalankan slash command di sesi: POST /command {name, text=argumen}. */
  async runCommand(sessionId: string, name: string, text: string): Promise<void> {
    await this.request(`/api/session/${sessionId}/command`, 30000, {
      method: 'POST',
      body: JSON.stringify({ name, text }),
    });
  }

  /** Ringkas konteks sesi (endpoint di balik /compact TUI). */
  async compact(sessionId: string): Promise<void> {
    await this.request(`/api/session/${sessionId}/compact`, 30000, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  /**
   * Buka stream event server (SSE `GET /api/event`) untuk diteruskan ke
   * browser. Stream global: semua sesi/proyek; pemanggil menyaring per
   * sesi. Heartbeat komentar tiap 15 detik dari server menjaga koneksi.
   */
  async openEventStream(signal: AbortSignal): Promise<Response> {
    const res = await fetch(`${this.baseUrl}/api/event`, {
      signal,
      headers: { Authorization: this.authHeader, Accept: 'text/event-stream' },
      cache: 'no-store',
    });
    if (!res.ok || !res.body) {
      throw new OpenCodeError(`OpenCode menjawab HTTP ${res.status} pada /api/event`, 'http');
    }
    return res;
  }

  private locationQuery(directory?: string): string {
    return directory ? `?location[directory]=${encodeURIComponent(directory)}` : '';
  }

  /** Form yang menunggu jawaban (termasuk pertanyaan tool `question`). */
  async listForms(directory?: string): Promise<FormRequest[]> {
    const data = await this.request<unknown[]>(`/api/form${this.locationQuery(directory)}`, 6000);
    if (!Array.isArray(data)) return [];
    return data.map((entry) => {
      const e = (entry ?? {}) as Record<string, unknown>;
      const metadata = (e.metadata ?? {}) as Record<string, unknown>;
      const fields = Array.isArray(e.fields) ? e.fields : [];
      return {
        id: String(e.id ?? ''),
        sessionID: String(e.sessionID ?? ''),
        title: String(e.title ?? ''),
        kind: typeof metadata.kind === 'string' ? metadata.kind : undefined,
        fields: fields.map((f) => {
          const field = (f ?? {}) as Record<string, unknown>;
          const options = Array.isArray(field.options) ? field.options : [];
          return {
            key: String(field.key ?? ''),
            type: String(field.type ?? 'string'),
            title: String(field.title ?? ''),
            description: typeof field.description === 'string' ? field.description : undefined,
            required: field.required === true,
            custom: field.custom === true,
            options: options.map((o) => {
              const opt = (o ?? {}) as Record<string, unknown>;
              return {
                value: String(opt.value ?? ''),
                label: String(opt.label ?? opt.value ?? ''),
                description: typeof opt.description === 'string' ? opt.description : undefined,
              };
            }),
          };
        }),
      };
    });
  }

  /** Permission request yang menunggu keputusan. */
  async listPermissions(directory?: string): Promise<PermissionRequest[]> {
    const data = await this.request<unknown[]>(
      `/api/permission/request${this.locationQuery(directory)}`,
      6000
    );
    if (!Array.isArray(data)) return [];
    return data.map((entry) => {
      const e = (entry ?? {}) as Record<string, unknown>;
      const metadata = (e.metadata ?? {}) as Record<string, unknown>;
      const files = Array.isArray(metadata.files) ? metadata.files : [];
      const first = (files[0] ?? {}) as Record<string, unknown>;
      return {
        id: String(e.id ?? ''),
        sessionID: String(e.sessionID ?? ''),
        action: String(e.action ?? ''),
        resources: Array.isArray(e.resources) ? e.resources.map(String) : [],
        filePreview:
          typeof first.patch === 'string'
            ? { file: String(first.file ?? ''), patch: first.patch }
            : undefined,
      };
    });
  }

  /** Jawab form. Tidak idempoten di server: pengulangan dijawab 409. */
  async replyForm(
    sessionId: string,
    formId: string,
    answer: Record<string, unknown>
  ): Promise<void> {
    await this.request(`/api/session/${sessionId}/form/${formId}/reply`, 10000, {
      method: 'POST',
      body: JSON.stringify({ answer }),
    });
  }

  /** Tutup/batalkan form tanpa menjawab. */
  async dismissForm(sessionId: string, formId: string): Promise<void> {
    await this.request(`/api/session/${sessionId}/form/${formId}`, 10000, { method: 'DELETE' });
  }

  async replyPermission(
    sessionId: string,
    requestId: string,
    decision: 'once' | 'always' | 'reject'
  ): Promise<void> {
    await this.request(`/api/session/${sessionId}/permission/${requestId}/reply`, 10000, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
  }

  /** Hentikan putaran yang sedang berjalan (resume=true: sesi tetap bisa dilanjut). */
  async interrupt(sessionId: string): Promise<void> {
    await this.request(`/api/session/${sessionId}/interrupt?resume=true`, 10000, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }
}

/**
 * Ping satu layanan HTTP lokal (mis. 9router-go di mesin yang sama) dan
 * ukur latensinya. up = menjawab 200; tidak pernah melempar error.
 */
export async function pingHttpService(url: string, timeoutMs = 3000): Promise<ServicePing> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    return { up: res.ok, latencyMs: Date.now() - started };
  } catch {
    return { up: false, latencyMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}
