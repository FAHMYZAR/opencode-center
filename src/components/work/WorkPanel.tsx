'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronRight,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileText,
  Image as ImageIcon,
  Loader2,
  Package,
  PanelLeft,
  Paperclip,
  Search,
  Square,
  SquarePen,
  Trash2,
  Video,
  X,
} from 'lucide-react';

import { useWork } from '@/hooks/useWork';
import type { OcMessage, OcPart, OutgoingFile } from '@/hooks/useWork';
import FolderPicker from './FolderPicker';
import Markdown from './Markdown';
import RequestDock from './RequestDock';
import StepRow from './StepRow';

interface TurnData {
  id: string;
  user?: OcMessage;
  parts: OcPart[];
  done: boolean;
  outcome?: string;
  durationMs?: number;
  modelLabel?: string;
}

interface PendingFile {
  file: File;
  name: string;
  preview?: string;
  /** 0..1 selama berkas dibaca/diunggah sebelum kirim; null = diam. */
  progress: number | null;
}

/** Batas lampiran inline server OpenCode (byte) — di atas ini berkas
 * diunggah ke disk server dan dirujuk lewat path di prompt. */
const INLINE_MAX_BYTES = 20_971_520;

const ARCHIVE_EXTS = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'];

function fileKindIcon(name: string, mime?: string) {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (mime?.startsWith('video/')) return Video;
  if (mime?.startsWith('audio/')) return FileAudio;
  if (ext === 'apk' || mime === 'application/vnd.android.package-archive') return Package;
  if (ARCHIVE_EXTS.includes(ext)) return FileArchive;
  if (mime?.startsWith('image/')) return ImageIcon;
  return FileIcon;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Ring progres melingkar di sekeliling kotak ikon chip lampiran. */
function ProgressRing({ value }: { value: number }) {
  const c = 2 * Math.PI * 16;
  return (
    <svg viewBox="0 0 36 36" className="absolute inset-0 w-full h-full -rotate-90" aria-hidden>
      <circle cx="18" cy="18" r="16" fill="none" strokeWidth="2.5" className="stroke-white/15" />
      <circle
        cx="18"
        cy="18"
        r="16"
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        className="stroke-white"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))}
      />
    </svg>
  );
}



function buildTurns(messages: OcMessage[]): TurnData[] {
  const turns: TurnData[] = [];
  let current: TurnData | null = null;
  // Waktu pesan terakhir milik putaran aktif — penutup implisit di bawah.
  let lastAt = 0;
  // Server kadang tidak menulis `idle` untuk sebuah putaran (teramati:
  // tool question berakhir error, agent tetap menjawab, tapi putaran
  // tidak pernah ditutup). Begitu pesan user berikutnya tiba, putaran
  // lama pasti sudah selesai — tutup implisit supaya tidak tampil
  // "Sedang bekerja" selamanya.
  const closeImplicit = () => {
    if (current && !current.done) {
      current.done = true;
      const start = current.user?.time?.created;
      if (start != null && lastAt >= start) current.durationMs = lastAt - start;
    }
  };
  for (const m of messages) {
    if (m.type === 'user') {
      closeImplicit();
      current = { id: m.id, user: m, parts: [], done: false };
      turns.push(current);
      lastAt = m.time?.created ?? 0;
    } else if (m.type === 'assistant') {
      if (!current) {
        current = { id: m.id, parts: [], done: false };
        turns.push(current);
        lastAt = 0;
      }
      current.parts.push(...(m.content ?? []));
      if (m.model?.id) {
        current.modelLabel = `${m.model.providerID ?? ''}/${m.model.id}`.replace(/^\//, '');
      }
      if (m.time?.created) lastAt = Math.max(lastAt, m.time.created);
    } else if (m.type === 'compaction') {
      // Compaction membuka putaran sendiri: ringkasan sesudahnya tidak
      // menempel ke putaran sebelumnya yang sudah ditutup idle.
      if (!current || current.user || current.parts.length > 0) {
        current = { id: m.id, parts: [], done: false };
        turns.push(current);
        lastAt = 0;
      }
      current.parts.push({ type: 'compaction', id: m.id });
      if (m.time?.created) lastAt = Math.max(lastAt, m.time.created);
    } else if (m.type === 'idle' && current) {
      current.done = true;
      current.outcome = m.outcome;
      const start = current.user?.time?.created;
      const end = m.time?.created;
      if (start != null && end != null && end >= start) current.durationMs = end - start;
      if (end) lastAt = end;
    }
  }
  return turns;
}

function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} dtk`;
  return `${Math.floor(s / 60)} mnt ${s % 60} dtk`;
}

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'baru saja';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} mnt lalu`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} jam lalu`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} hari lalu`;
  return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function AttachmentChip({ name, mime }: { name: string; mime?: string }) {
  const Icon = fileKindIcon(name, mime);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 px-2.5 py-1 text-xs text-zinc-300 max-w-full">
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate max-w-[180px]">{name}</span>
    </span>
  );
}

function TurnView({ turn, liveElapsed }: { turn: TurnData; liveElapsed?: string }) {
  const [open, setOpen] = useState<boolean | null>(null);
  const isOpen = open ?? !turn.done;

  const hasCompaction = turn.parts.some((p) => p.type === 'compaction');
  const renderParts = turn.parts.filter((p) => p.type !== 'compaction');
  let answerIdx = -1;
  renderParts.forEach((p, i) => {
    if (p.type === 'text' && p.text?.trim()) answerIdx = i;
  });
  const answer = answerIdx >= 0 ? (renderParts[answerIdx].text as string) : '';
  const steps = renderParts.filter((_, i) => i !== answerIdx);
  const hasSteps = steps.length > 0;
  const failed = turn.done && turn.outcome != null && turn.outcome !== 'succeeded';
  const userFiles = turn.user?.files ?? [];

  return (
    <div>
      {turn.user && (
        <div className="flex flex-col items-end gap-1.5 mb-5">
          {(turn.user.text || userFiles.length === 0) && (
            <div className="bg-[#1a1a1e] border border-white/5 rounded-3xl rounded-br-lg px-4 py-2.5 max-w-[85%] text-[15px] text-zinc-100 whitespace-pre-wrap break-words">
              {turn.user.text}
            </div>
          )}
          {userFiles.length > 0 && (
            <div className="flex flex-wrap justify-end gap-1.5 max-w-[85%]">
              {userFiles.map((f, i) => (
                <AttachmentChip key={i} name={f.name} mime={f.mime} />
              ))}
            </div>
          )}
        </div>
      )}

      {hasSteps && (
        <div className="mb-3">
          <button
            onClick={() => setOpen(!isOpen)}
            className="flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
            aria-expanded={isOpen}
          >
            {!turn.done ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ChevronRight className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
            )}
            <span>
              {!turn.done
                ? `Sedang bekerja${liveElapsed ? ` · ${liveElapsed}` : ''}`
                : turn.durationMs != null
                  ? `Bekerja selama ${formatDuration(turn.durationMs)}`
                  : 'Langkah kerja'}
            </span>
          </button>
          {isOpen && (
            <div className="mt-1.5 ml-1.5 pl-3 border-l border-white/5">
              {steps.map((p, i) =>
                p.type === 'tool' ? (
                  <StepRow key={p.id ?? i} part={p} />
                ) : p.type === 'text' && p.text?.trim() ? (
                  <p key={i} className="text-sm text-zinc-500 py-1 leading-relaxed">
                    {p.text}
                  </p>
                ) : null
              )}
            </div>
          )}
        </div>
      )}

      {!turn.done && !hasSteps && (
        <div className="flex items-center gap-2 text-sm text-zinc-400 mb-3">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Sedang bekerja{liveElapsed ? ` · ${liveElapsed}` : ''}</span>
        </div>
      )}

      {hasCompaction && (
        <div className="flex items-center gap-3 my-4" role="note">
          <span className="flex-1 h-px bg-white/10" />
          <span className="text-[11px] uppercase tracking-wide text-zinc-500">Konteks diringkas</span>
          <span className="flex-1 h-px bg-white/10" />
        </div>
      )}
      {answer && <Markdown text={answer} />}
      {failed && <p className="text-sm text-red-400 mt-2">Putaran berakhir dengan status: {turn.outcome}</p>}
      {turn.done && turn.modelLabel && (
        <p className="text-[11px] text-zinc-600 mt-2 font-mono">{turn.modelLabel}</p>
      )}
    </div>
  );
}

const EXAMPLES = [
  'Cek pemakaian disk dan memori server, lalu ringkas hasilnya',
  'Tampilkan 5 proses dengan pemakaian memori terbesar',
  'Lihat isi /root/project dan jelaskan proyek apa itu',
];

function readAsDataUrl(file: File, onProgress?: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (e) => {
      if (onProgress && e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
    };
    reader.onload = () => {
      let uri = String(reader.result);
      // Format asing sering tidak punya MIME dari picker (data:;base64,...)
      // — beri tipe generik supaya server tetap menerimanya.
      if (uri.startsWith('data:;')) uri = `data:application/octet-stream;${uri.slice(6)}`;
      resolve(uri);
    };
    reader.onerror = () => reject(new Error(`Gagal membaca ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function WorkPanel({ remoteId = 'local' }: { remoteId?: string }) {
  const {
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
  } = useWork(remoteId);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [attachError, setAttachError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  // Sidebar sesi interaktif: bisa diseret jari ke kiri/kanan dan ditahan
  // di posisi mana pun; lepas → snap terbuka penuh atau tertutup.
  const [sheetMounted, setSheetMounted] = useState(false);
  const [sheetX, setSheetX] = useState(-320);
  const [sheetAnim, setSheetAnim] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const sheetWRef = useRef(320);
  const sheetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    baseX: number;
    mode: 'pending' | 'drag' | 'scroll';
    onBackdrop: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const scrollRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const turns = useMemo(() => buildTurns(messages), [messages]);
  const currentSession = sessions.find((s) => s.id === sessionId);
  const currentTitle =
    currentSession?.title ??
    (loading ? 'Memuat…' : messages.length > 0 ? 'Sesi' : 'Sesi baru');
  const currentDirectory = currentSession?.directory;
  const [pickerOpen, setPickerOpen] = useState(false);
  // 'session' = tombol Sesi baru; 'send' = kirim pertama tanpa sesi,
  // folder dipilih dulu baru kiriman dilanjutkan ke folder itu.
  const [pickerMode, setPickerMode] = useState<'session' | 'send'>('session');
  const pickerStart = currentDirectory ?? sessions[0]?.directory ?? '/root';
  const visibleSessions = query.trim()
    ? sessions.filter((s) => s.title.toLowerCase().includes(query.trim().toLowerCase()))
    : sessions;
  const canSend = !busy && !preparing && (input.trim().length > 0 || pending.length > 0);

  // Slash command: daftar dari server + /compact bawaan endpoint.
  const allCommands = useMemo(() => {
    const base = commands.map((c) => ({ name: c.name.toLowerCase(), description: c.description }));
    if (!base.some((c) => c.name === 'compact')) {
      base.push({ name: 'compact', description: 'Ringkas konteks sesi ini' });
    }
    return base;
  }, [commands]);
  const [cmdDismissed, setCmdDismissed] = useState(false);
  const cmdTyping = input.match(/^\/([a-z0-9-]*)$/i);
  const cmdCandidates =
    cmdTyping && !cmdDismissed
      ? allCommands.filter((c) => c.name.startsWith(cmdTyping[1].toLowerCase()))
      : [];

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNowTick(Date.now()), 500);
    return () => clearInterval(t);
  }, [busy]);

  // Sekali lompat-ke-dasar ditahan setelah "muat pesan lama": posisi
  // baca user dijaga handleLoadOlder, bukan dibuang ke dasar thread.
  const stickGuardRef = useRef(false);
  useEffect(() => {
    if (stickGuardRef.current) {
      stickGuardRef.current = false;
      return;
    }
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  const handleLoadOlder = async () => {
    const el = scrollRef.current;
    const prevH = el?.scrollHeight ?? 0;
    const prevTop = el?.scrollTop ?? 0;
    stickGuardRef.current = true;
    await loadOlder();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (el) el.scrollTop = prevTop + (el.scrollHeight - prevH);
      });
    });
  };

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input]);

  /**
   * Saat keyboard HP muncul viewport menyusut (resizes-content) dan
   * panel ikut menyusut lewat flex — jaga posisi thread tetap di dasar
   * kalau pengguna memang sedang di dasar.
   */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const el = scrollRef.current;
      if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) {
        el.scrollTop = el.scrollHeight;
      }
    };
    vv.addEventListener('resize', update);
    return () => vv.removeEventListener('resize', update);
  }, []);

  const pickFiles = (list: FileList | null) => {
    if (!list) return;
    // FileList itu hidup: isinya kosong begitu input direset di bawah.
    // Salin berkasnya SEKARANG — membaca di dalam updater state membuat
    // lampiran kadang hilang tanpa jejak (balapan dengan reset input).
    const files = Array.from(list);
    if (fileRef.current) fileRef.current.value = '';
    // Tanpa batas format, ukuran, maupun jumlah — semua berkas diterima
    // apa adanya (keputusan fahmy); yang menolak hanya server tujuan.
    const next = [...pending];
    for (const file of files) {
      next.push({
        file,
        name: file.name || 'lampiran',
        preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
        progress: null,
      });
    }
    setAttachError('');
    setPending(next);
  };

  const dropPending = (idx: number) => {
    setPending((prev) => {
      const target = prev[idx];
      if (target?.preview) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const clearPending = () => {
    pending.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
    setPending([]);
  };

  /** Pintu masuk kirim: tanpa sesi aktif, folder wajib dipilih dulu. */
  const requestSubmit = () => {
    if (!canSend) return;
    if (!sessionId) {
      setPickerMode('send');
      setPickerOpen(true);
      return;
    }
    void submit();
  };

  const submit = async (dirOverride?: string) => {
    if (!canSend) return;
    // Slash command yang dikenal server dijalankan lewat endpoint
    // command — bukan dikirim sebagai teks prompt biasa.
    const cmdMatch = input.trim().match(/^\/([a-z0-9-]+)(?:\s+([\s\S]*))?$/i);
    if (
      cmdMatch &&
      pending.length === 0 &&
      allCommands.some((c) => c.name === cmdMatch[1].toLowerCase())
    ) {
      setInput('');
      setCmdDismissed(false);
      void runCommand(cmdMatch[1].toLowerCase(), (cmdMatch[2] ?? '').trim());
      return;
    }
    setPreparing(true);
    try {
      const outgoing: OutgoingFile[] = [];
      const notes: string[] = [];
      let sid: string | null = sessionId;
      for (let i = 0; i < pending.length; i++) {
        const p = pending[i];
        const setPct = (pct: number) =>
          setPending((prev) => prev.map((q, j) => (j === i ? { ...q, progress: pct } : q)));
        setPct(0);
        if (p.file.size <= INLINE_MAX_BYTES) {
          outgoing.push({ uri: await readAsDataUrl(p.file, setPct), name: p.name });
        } else {
          // Berkas besar: unggah ke disk server, dirujuk lewat path.
          // Tanpa sesi, folder pilihan user ikut dikirim supaya berkas
          // mendarat di folder sesi yang akan lahir, bukan default server.
          const up = await uploadBigFile(p.file, sid, setPct, sid ? undefined : dirOverride);
          sid = up.sessionId;
          notes.push(
            `[File terlampir tersimpan di server: ${up.path} (${up.name}, ${formatBytes(up.size)}) — baca/gunakan file itu dari disk.]`
          );
        }
        setPct(1);
      }
      const finalText = [input.trim(), ...notes].filter(Boolean).join('\n');
      void send(finalText, outgoing, sid ?? undefined, sid ? undefined : dirOverride);
      setInput('');
      clearPending();
      setAttachError('');
    } catch (err) {
      setPending((prev) => prev.map((q) => ({ ...q, progress: null })));
      setAttachError(err instanceof Error ? err.message : 'Gagal menyiapkan lampiran');
    } finally {
      setPreparing(false);
    }
  };

  const openSheet = useCallback(() => {
    if (sheetTimerRef.current) clearTimeout(sheetTimerRef.current);
    sheetWRef.current = Math.min(window.innerWidth * 0.75, 320);
    void refreshSessions();
    setConfirmDelete(null);
    setSheetAnim(false);
    setSheetX(-sheetWRef.current);
    setSheetMounted(true);
    // Dua frame: posisi awal sempat terlukis dulu, baru transisi masuk.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setSheetAnim(true);
        setSheetX(0);
      });
    });
  }, [refreshSessions]);

  const closeSheet = useCallback(() => {
    setSearchOpen(false);
    setQuery('');
    setSheetAnim(true);
    setSheetX(-sheetWRef.current);
    if (sheetTimerRef.current) clearTimeout(sheetTimerRef.current);
    sheetTimerRef.current = setTimeout(() => setSheetMounted(false), 320);
  }, []);

  const onSheetDown = (e: React.PointerEvent) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: sheetX,
      mode: 'pending',
      onBackdrop: (e.target as HTMLElement).dataset.backdrop === '1',
    };
  };

  const onSheetMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || d.mode === 'scroll') return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (d.mode === 'pending') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        d.mode = 'scroll';
        return;
      }
      d.mode = 'drag';
      setSheetAnim(false);
    }
    setSheetX(Math.max(-sheetWRef.current, Math.min(0, d.baseX + dx)));
  };

  const onSheetUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (d.mode === 'drag') {
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 50);
      setSheetAnim(true);
      if (sheetX < -sheetWRef.current * 0.35) closeSheet();
      else setSheetX(0);
    } else if (d.mode === 'pending' && d.onBackdrop) {
      closeSheet();
    }
  };

  const liveElapsed = busy && busySince != null ? formatDuration(Math.max(0, nowTick - busySince)) : undefined;

  return (
    <div className="relative flex flex-col flex-1 min-h-0">
      <div className="border-b border-white/5">
        <div className="max-w-3xl mx-auto px-4 py-1.5 flex items-center gap-2">
          <button
            onClick={openSheet}
            aria-label="Semua sesi"
            title="Semua sesi"
            className="w-8 h-8 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/5 flex items-center justify-center shrink-0 transition-colors"
          >
            <PanelLeft className="w-5 h-5" />
          </button>
          <span className="flex-1 min-w-0 text-right">
            <span className="block truncate text-sm text-zinc-300">{currentTitle}</span>
            {currentDirectory && (
              <span className="block truncate font-mono text-[11px] text-zinc-500">{currentDirectory}</span>
            )}
          </span>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-6 space-y-8">
          {hasMore && turns.length > 0 && (
            <div className="flex justify-center -mb-2">
              <button
                onClick={() => void handleLoadOlder()}
                disabled={loadingOlder}
                className="rounded-full text-xs text-zinc-400 bg-white/5 border border-white/10 hover:border-white/25 hover:text-zinc-200 px-4 py-2 disabled:opacity-50 transition-colors"
              >
                {loadingOlder ? 'Memuat…' : 'Muat pesan lama'}
              </button>
            </div>
          )}
          {turns.length === 0 && loading && (
            <div className="pt-24 flex flex-col items-center gap-3 text-zinc-500">
              <Loader2 className="w-5 h-5 animate-spin" />
              <p className="text-sm">Memuat sesi…</p>
            </div>
          )}
          {turns.length === 0 && !loading && (
            <div className="pt-16 text-center">
              <h1 className="text-2xl font-semibold text-zinc-100 mb-2">Mau mengerjakan apa?</h1>
              <p className="text-sm text-zinc-500 max-w-md mx-auto mb-8">
                Agent OpenCode di RexyHost siap menjalankan tugas langsung di server: shell, file, dan kode.
              </p>
              <div className="flex flex-col items-center gap-2">
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    onClick={() => void send(ex)}
                    className="text-sm text-zinc-300 bg-[#0e0e10] border border-white/5 hover:border-white/15 rounded-full px-4 py-2 transition-colors max-w-full truncate"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          )}
          {turns.map((turn, i) => (
            <TurnView key={turn.id} turn={turn} liveElapsed={i === turns.length - 1 ? liveElapsed : undefined} />
          ))}
        </div>
      </div>

      <div className="px-4 pb-4 pt-1">
        <div className="max-w-3xl mx-auto">
          {(error || attachError) && (
            <p className="text-sm text-red-400 mb-2" role="alert">
              {attachError || error}
            </p>
          )}
          {(forms.length > 0 || permissions.length > 0) && (
            <div className="mb-2">
              <RequestDock
                forms={forms}
                permissions={permissions}
                onReplyForm={replyForm}
                onDismissForm={dismissForm}
                onReplyPermission={replyPermission}
              />
            </div>
          )}
          {cmdCandidates.length > 0 && (
            <div className="mb-2 rounded-2xl bg-[#101012] border border-white/10 py-1.5">
              {cmdCandidates.map((c) => (
                <button
                  key={c.name}
                  onClick={() => {
                    setInput(`/${c.name} `);
                    areaRef.current?.focus();
                  }}
                  className="w-full flex items-baseline gap-2.5 px-3.5 py-2 text-left hover:bg-white/5"
                >
                  <span className="text-sm font-mono text-zinc-100 shrink-0">/{c.name}</span>
                  {c.description && (
                    <span className="text-xs text-zinc-500 truncate">{c.description}</span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="bg-[#1a1a1e] border border-white/10 rounded-[24px] p-1.5">
            {pending.length > 0 && (
              <div className="flex flex-wrap gap-2 px-1 pt-0.5 pb-1.5">
                {pending.map((p, i) => {
                  const KindIcon = fileKindIcon(p.name, p.file.type);
                  const pct = p.progress != null ? Math.round(p.progress * 100) : null;
                  return (
                  <span
                    key={`${p.name}-${i}`}
                    className="relative inline-flex items-center gap-2 rounded-xl bg-white/5 border border-white/10 pl-1.5 pr-7 py-1.5 max-w-full"
                  >
                    <span className="relative w-9 h-9 shrink-0">
                      {p.preview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.preview} alt="" className="w-9 h-9 rounded-lg object-cover" />
                      ) : (
                        <span className="w-9 h-9 rounded-lg bg-white/5 flex items-center justify-center">
                          <KindIcon className="w-4 h-4 text-zinc-400" />
                        </span>
                      )}
                      {p.progress != null && p.progress < 1 && <ProgressRing value={p.progress} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs text-zinc-200 truncate max-w-[160px]">{p.name}</span>
                      <span className="block text-[10px] text-zinc-500">
                        {formatBytes(p.file.size)}
                        {pct != null && pct < 100 ? ` · ${pct}%` : ''}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => dropPending(i)}
                      disabled={preparing}
                      aria-label={`Lepas ${p.name}`}
                      className="absolute right-1 top-1 p-0.5 rounded-full text-zinc-500 hover:text-zinc-200 disabled:opacity-40"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                  );
                })}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                requestSubmit();
              }}
              className="flex items-end gap-1.5"
            >
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                aria-label="Lampirkan file"
                className="w-8 h-8 rounded-full border border-white/10 text-zinc-300 hover:text-white hover:border-white/25 flex items-center justify-center shrink-0 disabled:opacity-40 transition-colors"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <textarea
                ref={areaRef}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setCmdDismissed(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    requestSubmit();
                  }
                }}
                rows={1}
                placeholder="Kirim tugas untuk agent..."
                aria-label="Tugas untuk agent"
                className="flex-1 min-w-0 bg-transparent resize-none text-[15px] leading-5 text-zinc-100 placeholder-zinc-500 focus:outline-none py-[6px] max-h-[140px]"
              />
              {busy ? (
                <button
                  type="button"
                  onClick={() => void interrupt()}
                  aria-label="Hentikan putaran"
                  className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shrink-0 transition-colors"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSend}
                  aria-label="Kirim tugas"
                  className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shrink-0 disabled:bg-zinc-800 disabled:text-zinc-500 transition-colors"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </form>
            <input
              ref={fileRef}
              type="file"
              hidden
              multiple
              onChange={(e) => pickFiles(e.target.files)}
            />
          </div>
          <p className="text-center text-[11px] text-zinc-600 mt-2">OpenCode-Center V1.0.0</p>
        </div>
      </div>

      {sheetMounted && (
        <div
          className="absolute inset-0 z-30"
          onPointerDown={onSheetDown}
          onPointerMove={onSheetMove}
          onPointerUp={onSheetUp}
          onPointerCancel={onSheetUp}
          onClickCapture={(e) => {
            if (suppressClickRef.current) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          <div
            data-backdrop="1"
            className="absolute inset-0 bg-black"
            style={{ opacity: 0.6 * (1 - Math.abs(sheetX) / sheetWRef.current) }}
          />
          <div
            className="absolute left-0 top-0 h-full w-[75%] max-w-xs bg-[#0e0e10] border-r border-white/10 flex flex-col will-change-transform"
            style={{
              transform: `translateX(${sheetX}px)`,
              transition: sheetAnim ? 'transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)' : 'none',
              touchAction: 'pan-y',
            }}
          >
            <div className="px-4 py-3 flex items-center gap-2 border-b border-white/5">
              {searchOpen ? (
                <>
                  <Search className="w-4 h-4 text-zinc-500 shrink-0" />
                  <input
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari sesi…"
                    aria-label="Cari sesi"
                    className="flex-1 min-w-0 bg-transparent text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none"
                  />
                  <button
                    onClick={() => {
                      setQuery('');
                      setSearchOpen(false);
                    }}
                    aria-label="Tutup pencarian"
                    className="p-1.5 rounded-full text-zinc-400 hover:bg-white/10 hover:text-zinc-100 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm font-medium text-zinc-100">Semua sesi</span>
                  <button
                    onClick={() => setSearchOpen(true)}
                    aria-label="Cari sesi"
                    className="p-1.5 rounded-full text-zinc-400 hover:bg-white/10 hover:text-zinc-100 shrink-0"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-2 pb-24 space-y-1">
              {sessions.length === 0 && (
                <p className="text-sm text-zinc-500 px-2 py-4">Belum ada sesi tersimpan.</p>
              )}
              {sessions.length > 0 && visibleSessions.length === 0 && (
                <p className="text-sm text-zinc-500 px-2 py-4">Tidak ada sesi yang cocok dengan pencarian.</p>
              )}
              {visibleSessions.map((s) => {
                const active = s.id === sessionId;
                const confirming = confirmDelete === s.id;
                return (
                  <div
                    key={s.id}
                    className={`rounded-xl px-3 py-2.5 ${active ? 'bg-white/10' : 'hover:bg-white/5'}`}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        className="flex-1 min-w-0 text-left"
                        onClick={() => {
                          void openSession(s.id);
                          closeSheet();
                        }}
                      >
                        <span className="block text-sm text-zinc-100 leading-snug line-clamp-2">{s.title}</span>
                        {s.directory && (
                          <span className="block font-mono text-[11px] text-zinc-500 truncate mt-0.5">{s.directory}</span>
                        )}
                        <span className="block text-[11px] text-zinc-500 mt-0.5">
                          {timeAgo(s.updatedAt)}
                          {active ? ' · sedang dibuka' : ''}
                        </span>
                      </button>
                      {!confirming && (
                        <button
                          onClick={() => setConfirmDelete(s.id)}
                          aria-label={`Hapus sesi ${s.title}`}
                          className="p-1.5 rounded-full text-zinc-500 hover:text-red-400 hover:bg-white/5 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {confirming && (
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-xs text-zinc-400 flex-1">Hapus sesi ini?</span>
                        <button
                          onClick={() => {
                            void removeSession(s.id);
                            setConfirmDelete(null);
                          }}
                          className="text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-full px-3 py-1 transition-colors"
                        >
                          Hapus
                        </button>
                        <button
                          onClick={() => setConfirmDelete(null)}
                          className="text-xs text-zinc-300 bg-white/5 border border-white/10 rounded-full px-3 py-1"
                        >
                          Batal
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              onClick={() => {
                setPickerMode('session');
                setPickerOpen(true);
              }}
              disabled={busy}
              className="absolute bottom-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-white text-black text-sm font-medium pl-3 pr-4 py-2.5 shadow-lg shadow-black/60 transition-colors disabled:opacity-40"
            >
              <SquarePen className="w-4 h-4" />
              Sesi baru
            </button>
          </div>
        </div>
      )}

      {pickerOpen && (
        <FolderPicker
          initialPath={pickerStart}
          canBrowse={remoteId === 'local'}
          onClose={() => setPickerOpen(false)}
          onPick={(dir) => {
            setPickerOpen(false);
            if (pickerMode === 'send') {
              void submit(dir);
              return;
            }
            closeSheet();
            void newSession(dir);
          }}
        />
      )}
    </div>
  );
}
