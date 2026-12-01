'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Bentuk pesan mentah dari API OpenCode v2 (GET /api/session/{id}/message). */
export interface OcToolState {
  status: string;
  input?: Record<string, unknown>;
  content?: { type: string; text?: string }[];
  metadata?: Record<string, unknown>;
}

export interface OcPart {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  state?: OcToolState;
  time?: { created?: number; ran?: number; completed?: number };
}

export interface OcMessage {
  id: string;
  type: 'user' | 'assistant' | 'idle' | string;
  text?: string;
  content?: OcPart[];
  files?: { name: string; mime?: string }[];
  time?: { created?: number; completed?: number };
  outcome?: string;
  model?: { id?: string; providerID?: string };
}

export interface SessionSummary {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  directory?: string;
}

export interface OutgoingFile {
  uri: string;
  name: string;
}

/** Sesi aktif disimpan per remote: sesi tiap server OpenCode berbeda. */
function storageKeyFor(remoteId: string): string {
  return `ocku.work.session.${remoteId}`;
}
const POLL_MS = 1000;
const MAX_TURN_MS = 5 * 60 * 1000;

/**
 * Cache pesan terakhir di memori modul: pindah tab lalu kembali ke Work
 * menampilkan thread seketika (tanpa kilasan layar kosong), sementara
 * salinan segar tetap diambil dari server di belakang layar.
 */
let messageCache: { sessionId: string; messages: OcMessage[]; nextCursor: string | null } | null =
  null;

interface MessagePage {
  /** Pesan satu halaman, sudah dibalik ke urutan kronologis. */
  messages: OcMessage[];
  nextCursor: string | null;
}

async function fetchMessagePage(
  sessionId: string,
  cursor?: string
): Promise<MessagePage | null> {
  try {
    const q = new URLSearchParams({ sessionId });
    if (cursor) q.set('cursor', cursor);
    const res = await fetch(`/api/opencode/messages?${q.toString()}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { messages?: OcMessage[]; nextCursor?: string | null };
    if (!Array.isArray(data.messages)) return null;
    // API mengembalikan terbaru dulu; UI bekerja kronologis.
    return { messages: [...data.messages].reverse(), nextCursor: data.nextCursor ?? null };
  } catch {
    return null;
  }
}

/**
 * Gabung dua daftar pesan per id (yang segar menang), urut kronologis.
 * Pesan di server tidak pernah berubah/hilang, jadi gabungan aman untuk
 * polling halaman terbaru maupun penambahan halaman lama.
 */
function mergeMessages(prev: OcMessage[], fresh: OcMessage[]): OcMessage[] {
  if (prev.length === 0) return fresh;
  if (fresh.length === 0) return prev;
  const byId = new Map<string, OcMessage>();
  for (const m of prev) byId.set(m.id, m);
  for (const m of fresh) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => (a.time?.created ?? 0) - (b.time?.created ?? 0));
}

export interface PendingFormField {
  key: string;
  type: string;
  title: string;
  description?: string;
  required?: boolean;
  custom?: boolean;
  options: { value: string; label: string; description?: string }[];
}

export interface PendingForm {
  id: string;
  sessionID: string;
  title: string;
  kind?: string;
  fields: PendingFormField[];
}

export interface PendingPermission {
  id: string;
  sessionID: string;
  action: string;
  resources: string[];
  filePreview?: { file: string; patch: string };
}

async function fetchRequests(
  sessionId: string
): Promise<{ forms: PendingForm[]; permissions: PendingPermission[] } | null> {
  try {
    const res = await fetch(`/api/opencode/requests?sessionId=${encodeURIComponent(sessionId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { forms?: PendingForm[]; permissions?: PendingPermission[] };
    return { forms: data.forms ?? [], permissions: data.permissions ?? [] };
  } catch {
    return null;
  }
}

async function fetchSessions(): Promise<SessionSummary[] | null> {
  try {
    const res = await fetch('/api/opencode/sessions');
    if (!res.ok) return null;
    const data = (await res.json()) as { sessions?: SessionSummary[] };
    return Array.isArray(data.sessions) ? data.sessions : null;
  } catch {
    return null;
  }
}

/**
 * Sesi kerja dengan agent OpenCode: kirim prompt (async di server), lalu
 * ikuti putarannya dengan polling pesan sampai pesan `idle` muncul.
 * Daftar sesi dibaca dari server; sesi aktif dipertahankan antar
 * kunjungan lewat localStorage.
 */
export function useWork(remoteId: string = 'local') {
  const storageKeyRef = useRef(storageKeyFor(remoteId));
  const [sessionId, setSessionId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem(storageKeyFor(remoteId)) : null
  );
  const [messages, setMessagesState] = useState<OcMessage[]>(() =>
    sessionId && messageCache?.sessionId === sessionId ? messageCache.messages : []
  );
  const messagesRef = useRef<OcMessage[]>(messages);
  const setMessages = useCallback(
    (updater: OcMessage[] | ((prev: OcMessage[]) => OcMessage[])) => {
      setMessagesState((prev) => {
        const next =
          typeof updater === 'function'
            ? (updater as (p: OcMessage[]) => OcMessage[])(prev)
            : updater;
        messagesRef.current = next;
        return next;
      });
    },
    []
  );
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;
  // Paginasi pesan lama + kesehatan stream event (SSE).
  const nextCursorRef = useRef<string | null>(
    sessionId && messageCache?.sessionId === sessionId ? messageCache.nextCursor : null
  );
  const [hasMore, setHasMore] = useState<boolean>(() => !!nextCursorRef.current);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadingOlderRef = useRef(false);
  const streamUpRef = useRef(false);
  // Memuat = ada sesi tersimpan yang pesannya belum tiba dari server dan
  // tidak ada di cache — selama itu UI menampilkan indikator memuat,
  // BUKAN layar "sesi baru" (itu yang terlihat seperti glitch).
  const [loading, setLoading] = useState<boolean>(
    () => !!sessionId && messageCache?.sessionId !== sessionId
  );
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [busySince, setBusySince] = useState<number | null>(null);
  const [error, setError] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const turnStartRef = useRef(0);

  // Sinkronkan cache setiap kali pesan sesi aktif berubah.
  useEffect(() => {
    if (sessionId) messageCache = { sessionId, messages, nextCursor: nextCursorRef.current };
  }, [messages, sessionId]);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    setBusy(false);
    setBusySince(null);
  }, []);

  const refreshSessions = useCallback(async () => {
    const list = await fetchSessions();
    if (list) setSessions(list);
  }, []);

  /**
   * Ambil halaman pesan terbaru dan gabungkan ke state. Cursor halaman
   * lama hanya diperbarui selama pesan terlama yang sudah dimuat masih
   * berada di halaman terbaru — kalau user sudah memuat halaman yang
   * lebih dalam, cursor-nya jangan ditarik mundur.
   */
  const syncLatest = useCallback(async (sid: string): Promise<OcMessage[] | null> => {
    const page = await fetchMessagePage(sid);
    if (!page) return null;
    const prev = messagesRef.current;
    if (prev.length === 0 || page.messages.some((m) => m.id === prev[0]?.id)) {
      nextCursorRef.current = page.nextCursor;
      setHasMore(!!page.nextCursor);
    }
    const merged = mergeMessages(prev, page.messages);
    setMessages(merged);
    return merged;
  }, [setMessages]);

  /** Putaran selesai kalau pesan terakhir `idle`: hentikan polling. */
  const settleIfIdle = useCallback(
    (msgs: OcMessage[]) => {
      if (msgs.length > 0 && msgs[msgs.length - 1]?.type === 'idle') {
        stopPolling();
        void refreshSessions();
      }
    },
    [stopPolling, refreshSessions]
  );

  const startPolling = useCallback(
    (sid: string) => {
      stopPolling();
      setBusy(true);
      setBusySince(Date.now());
      turnStartRef.current = Date.now();
      let ticks = 0;
      pollRef.current = setInterval(async () => {
        ticks += 1;
        // Stream event sehat: event sendiri yang memicu sinkron; polling
        // cukup jadi jaring pengaman tiap 5 detik.
        if (
          streamUpRef.current &&
          ticks % 5 !== 0 &&
          Date.now() - turnStartRef.current <= MAX_TURN_MS
        ) {
          return;
        }
        const msgs = await syncLatest(sid);
        if (msgs) {
          const last = msgs[msgs.length - 1];
          if (last?.type === 'idle') {
            stopPolling();
            void refreshSessions();
            return;
          }
        }
        if (Date.now() - turnStartRef.current > MAX_TURN_MS) stopPolling();
      }, POLL_MS);
    },
    [stopPolling, refreshSessions, syncLatest]
  );

  // Pulihkan pesan sesi sebelumnya + daftar sesi saat halaman dibuka.
  useEffect(() => {
    void refreshSessions();
    if (!sessionId) return;
    let cancelled = false;
    syncLatest(sessionId).then((msgs) => {
      if (cancelled) return;
      setLoading(false);
      if (!msgs) return;
      // Putaran bisa saja masih berjalan saat halaman ditutup dulu.
      if (msgs.length > 0 && msgs[msgs.length - 1]?.type !== 'idle') startPolling(sessionId);
    });
    return () => {
      cancelled = true;
    };
    // Hanya saat mount: sessionId awal dari localStorage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  // Remote berganti (halaman tidak reload): muat ulang sesi milik remote
  // baru dari kunci localStorage-nya sendiri.
  const firstRemoteRef = useRef(true);
  useEffect(() => {
    if (firstRemoteRef.current) {
      firstRemoteRef.current = false;
      return;
    }
    storageKeyRef.current = storageKeyFor(remoteId);
    stopPolling();
    messageCache = null;
    nextCursorRef.current = null;
    setHasMore(false);
    const stored = window.localStorage.getItem(storageKeyRef.current);
    setSessionId(stored);
    setMessages([]);
    setError('');
    setLoading(!!stored);
    void refreshSessions();
    if (!stored) return;
    syncLatest(stored).then((msgs) => {
      setLoading(false);
      if (!msgs) return;
      if (msgs.length > 0 && msgs[msgs.length - 1]?.type !== 'idle') startPolling(stored);
    });
  }, [remoteId, stopPolling, refreshSessions, startPolling, syncLatest]);

  const send = useCallback(
    async (text: string, files: OutgoingFile[] = [], sidOverride?: string, directory?: string) => {
      const prompt = text.trim();
      if ((!prompt && files.length === 0) || busy) return;
      setError('');
      // Optimistic: tampilkan pesan user sekarang juga.
      const tempId = `tmp-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        { id: tempId, type: 'user', text: prompt, files: files.map((f) => ({ name: f.name })) },
      ]);
      try {
        const res = await fetch('/api/opencode/prompt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, sessionId: sidOverride ?? sessionId, files, directory }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setSessionId(data.sessionId);
        window.localStorage.setItem(storageKeyRef.current, data.sessionId);
        // Ambil keadaan server (mengganti pesan optimistic), lalu polling.
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        await syncLatest(data.sessionId);
        startPolling(data.sessionId);
        void refreshSessions();
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setError(err instanceof Error ? err.message : 'Gagal mengirim prompt');
      }
    },
    [busy, sessionId, startPolling, refreshSessions, syncLatest, setMessages]
  );

  /**
   * Sesi baru. Tanpa folder: reset lokal saja (sesi lahir malas saat
   * prompt pertama). Dengan folder: sesi dibuat SEKARANG di folder itu
   * lewat route sessions, karena direktori terikat saat pembuatan.
   */
  const newSession = useCallback(
    async (directory?: string) => {
      stopPolling();
      window.localStorage.removeItem(storageKeyRef.current);
      messageCache = null;
      nextCursorRef.current = null;
      setHasMore(false);
      setSessionId(null);
      setMessages([]);
      setLoading(false);
      setError('');
      if (!directory) return;
      try {
        const res = await fetch('/api/opencode/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ directory }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setSessionId(data.sessionId);
        window.localStorage.setItem(storageKeyRef.current, data.sessionId);
        void refreshSessions();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal membuat sesi di folder itu');
      }
    },
    [stopPolling, setMessages, refreshSessions]
  );

  const openSession = useCallback(
    async (id: string) => {
      if (id === sessionId) return;
      stopPolling();
      setError('');
      setSessionId(id);
      window.localStorage.setItem(storageKeyRef.current, id);
      nextCursorRef.current = null;
      setHasMore(false);
      if (messageCache?.sessionId === id) {
        setMessages(messageCache.messages);
        nextCursorRef.current = messageCache.nextCursor;
        setHasMore(!!messageCache.nextCursor);
        setLoading(false);
      } else {
        setMessages([]);
        setLoading(true);
      }
      const msgs = await syncLatest(id);
      setLoading(false);
      if (msgs) {
        if (msgs.length > 0 && msgs[msgs.length - 1]?.type !== 'idle') startPolling(id);
      } else if (messageCache?.sessionId !== id) {
        setMessages([]);
      }
    },
    [sessionId, stopPolling, startPolling, syncLatest, setMessages]
  );

  /** Muat satu halaman pesan yang lebih lama (80 pesan) ke awal thread. */
  const loadOlder = useCallback(async () => {
    const sid = sessionIdRef.current;
    const cursor = nextCursorRef.current;
    if (!sid || !cursor || loadingOlderRef.current) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const page = await fetchMessagePage(sid, cursor);
      if (page) {
        nextCursorRef.current = page.nextCursor;
        setHasMore(!!page.nextCursor);
        setMessages((prev) => mergeMessages(prev, page.messages));
      }
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [setMessages]);

  // --- Request menunggu (form pertanyaan + permission) ---
  const [forms, setForms] = useState<PendingForm[]>([]);
  const [permissions, setPermissions] = useState<PendingPermission[]>([]);
  const busyRef = useRef(false);
  busyRef.current = busy;

  const refreshRequests = useCallback(async () => {
    if (!sessionId) {
      setForms([]);
      setPermissions([]);
      return;
    }
    const data = await fetchRequests(sessionId);
    if (data) {
      setForms(data.forms);
      setPermissions(data.permissions);
    }
  }, [sessionId]);

  // Cek request menunggu: segera saat sesi dibuka, tiap 2 detik selama
  // putaran berjalan, dan tiap 15 detik saat diam (menangkap pertanyaan
  // dari putaran yang dimulai di perangkat lain).
  useEffect(() => {
    if (!sessionId) {
      setForms([]);
      setPermissions([]);
      return;
    }
    setForms([]);
    setPermissions([]);
    void refreshRequests();
    let ticks = 0;
    const timer = setInterval(() => {
      ticks += 1;
      if (busyRef.current || ticks % 7 === 0) void refreshRequests();
    }, 2000);
    return () => clearInterval(timer);
  }, [sessionId, refreshRequests]);

  // Stream event (SSE): form/permission yang baru dibuat terasa seketika,
  // status putaran dari perangkat lain ikut tersinkron, dan tiap stream
  // tersambung ulang selalu diikuti sinkron penuh (snapshot REST tetap
  // sumber kebenaran — pola yang sama dengan aplikasi resmi). Polling di
  // atas tetap berjalan sebagai cadangan saat stream putus.
  useEffect(() => {
    if (!sessionId) return;
    let debounce: number | undefined;
    const es = new EventSource('/api/opencode/events');
    es.onopen = () => {
      streamUpRef.current = true;
      void syncLatest(sessionId);
      void refreshRequests();
    };
    es.onmessage = (ev) => {
      let parsed: { type?: string; data?: Record<string, unknown> } | null = null;
      try {
        parsed = JSON.parse(ev.data as string) as { type?: string; data?: Record<string, unknown> };
      } catch {
        return;
      }
      if (!parsed) return;
      const type = parsed.type ?? '';
      const data = parsed.data ?? {};
      if (
        type === 'form.created' ||
        type === 'form.replied' ||
        type === 'permission.asked' ||
        type === 'permission.replied'
      ) {
        void refreshRequests();
        if (type === 'form.replied' || type === 'permission.replied') {
          void syncLatest(sessionId).then((msgs) => {
            if (msgs) settleIfIdle(msgs);
          });
        }
        return;
      }
      const evSid =
        typeof data.sessionID === 'string'
          ? data.sessionID
          : typeof data.sessionId === 'string'
            ? data.sessionId
            : undefined;
      if (evSid && evSid !== sessionId) return;
      if (type.startsWith('session.execution.')) {
        if (type.endsWith('.started')) {
          if (!pollRef.current) startPolling(sessionId);
        } else {
          void syncLatest(sessionId).then((msgs) => {
            if (msgs) settleIfIdle(msgs);
          });
        }
        return;
      }
      if (
        type.startsWith('session.message') ||
        type.startsWith('session.text') ||
        type.startsWith('session.tool')
      ) {
        window.clearTimeout(debounce);
        debounce = window.setTimeout(() => void syncLatest(sessionId), 350);
      }
    };
    es.onerror = () => {
      streamUpRef.current = false;
    };
    return () => {
      streamUpRef.current = false;
      window.clearTimeout(debounce);
      es.close();
    };
  }, [sessionId, remoteId, syncLatest, refreshRequests, startPolling, settleIfIdle]);

  const postRequestAction = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch('/api/opencode/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    },
    []
  );

  const replyForm = useCallback(
    async (formId: string, answer: Record<string, unknown>) => {
      if (!sessionId) return;
      try {
        await postRequestAction({ action: 'form-reply', sessionId, formId, answer });
        setForms((prev) => prev.filter((f) => f.id !== formId));
        // Putaran agent lanjut setelah dijawab: ikuti lagi lewat polling.
        startPolling(sessionId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengirim jawaban');
        void refreshRequests();
      }
    },
    [sessionId, postRequestAction, startPolling, refreshRequests]
  );

  const dismissForm = useCallback(
    async (formId: string) => {
      if (!sessionId) return;
      try {
        await postRequestAction({ action: 'form-dismiss', sessionId, formId });
        setForms((prev) => prev.filter((f) => f.id !== formId));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal menutup pertanyaan');
        void refreshRequests();
      }
    },
    [sessionId, postRequestAction, refreshRequests]
  );

  const replyPermission = useCallback(
    async (requestId: string, decision: 'once' | 'always' | 'reject') => {
      if (!sessionId) return;
      try {
        await postRequestAction({ action: 'permission-reply', sessionId, requestId, decision });
        setPermissions((prev) => prev.filter((p) => p.id !== requestId));
        startPolling(sessionId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal menjawab izin');
        void refreshRequests();
      }
    },
    [sessionId, postRequestAction, startPolling, refreshRequests]
  );

  const interrupt = useCallback(async () => {
    if (!sessionId) return;
    try {
      await fetch('/api/opencode/interrupt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
    } catch {
      /* polling pesan akan menunjukkan hasil akhirnya */
    }
  }, [sessionId]);

  // --- Slash command ---
  const [commands, setCommands] = useState<{ name: string; description?: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    const q = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
    fetch(`/api/opencode/commands${q}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok && Array.isArray(data.commands)) setCommands(data.commands);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sessionId, remoteId]);

  /**
   * Unggah berkas besar ke disk server lewat XHR (fetch tidak memberi
   * progres unggah). Route membuat sesi dulu bila belum ada; sesi itu
   * diadopsi di sini supaya prompt berikutnya masuk ke sesi yang sama.
   */
  const uploadBigFile = useCallback(
    (file: File, sid: string | null, onProgress: (pct: number) => void, directory?: string) =>
      new Promise<{ sessionId: string; path: string; name: string; size: number }>((resolve, reject) => {
        const form = new FormData();
        form.append('file', file);
        if (sid) form.append('sessionId', sid);
        else if (directory) form.append('directory', directory);
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/opencode/upload');
        xhr.upload.onprogress = (e) => {
          // Berhenti di 99%: sisa 1% adalah waktu server menulis berkas
          // ke disk — ring tetap terlihat sampai server menjawab selesai.
          if (e.lengthComputable && e.total > 0) onProgress(Math.min(0.99, e.loaded / e.total));
        };
        xhr.onload = () => {
          try {
            const data = JSON.parse(xhr.responseText) as {
              ok?: boolean;
              error?: string;
              sessionId?: string;
              path?: string;
              name?: string;
              size?: number;
            };
            if (xhr.status < 200 || xhr.status >= 300 || !data.ok || !data.sessionId || !data.path) {
              throw new Error(data.error || `HTTP ${xhr.status}`);
            }
            setSessionId(data.sessionId);
            window.localStorage.setItem(storageKeyRef.current, data.sessionId);
            resolve({
              sessionId: data.sessionId,
              path: data.path,
              name: data.name ?? file.name,
              size: data.size ?? file.size,
            });
          } catch (err) {
            reject(err instanceof Error ? err : new Error('Unggahan gagal'));
          }
        };
        xhr.onerror = () => reject(new Error('Unggahan gagal (jaringan)'));
        xhr.send(form);
      }),
    []
  );

  const runCommand = useCallback(
    async (name: string, args: string) => {
      if (busy) return;
      setError('');
      try {
        const res = await fetch('/api/opencode/commands', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, name, text: args }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setSessionId(data.sessionId);
        window.localStorage.setItem(storageKeyRef.current, data.sessionId);
        await syncLatest(data.sessionId);
        startPolling(data.sessionId);
        void refreshSessions();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal menjalankan command');
      }
    },
    [busy, sessionId, startPolling, refreshSessions, syncLatest]
  );

  const removeSession = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/opencode/sessions?sessionId=${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setSessions((prev) => prev.filter((s) => s.id !== id));
        if (id === sessionId) newSession();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal menghapus sesi');
      }
    },
    [sessionId, newSession]
  );

  return {
    messages,
    sessionId,
    sessions,
    loading,
    busy,
    busySince,
    error,
    hasMore,
    loadingOlder,
    loadOlder,
    forms,
    permissions,
    replyForm,
    dismissForm,
    replyPermission,
    interrupt,
    commands,
    runCommand,
    uploadBigFile,
    send,
    newSession,
    openSession,
    removeSession,
    refreshSessions,
  };
}
