'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  Camera,
  Check,
  ChevronLeft,
  Link2,
  PencilLine,
  QrCode,
  Trash2,
  X,
} from 'lucide-react';

interface RemoteItem {
  id: string;
  name: string;
  host: string;
  authKind: 'password' | 'pair';
  builtin: boolean;
  up: boolean;
  version?: string;
  hostname?: string;
  latencyMs?: number;
}

interface Notice {
  kind: 'ok' | 'error';
  text: string;
}

type AddMode = 'none' | 'scan' | 'link' | 'manual';

/** Pemindai QR pairing lewat kamera (BarcodeDetector, Chrome Android). */
function QrScanner({ onResult, onCancel }: { onResult: (text: string) => void; onCancel: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const resultRef = useRef(onResult);
  resultRef.current = onResult;
  const [error, setError] = useState('');

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    (async () => {
      const w = window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
        };
      };
      if (!w.BarcodeDetector) {
        setError('Browser ini tidak mendukung scan QR. Pakai "Tempel link" saja.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
      } catch {
        setError('Kamera tidak bisa dibuka. Cek izin kamera di browser.');
        return;
      }
      const video = videoRef.current;
      if (!video || stopped) return;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      const detector = new w.BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => {
        if (stopped) return;
        try {
          const codes = await detector.detect(video);
          if (codes.length > 0) {
            resultRef.current(codes[0].rawValue);
            return;
          }
        } catch {
          /* frame belum siap */
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="rounded-2xl overflow-hidden border border-white/10 bg-black">
      {error ? (
        <p className="text-sm text-red-400 px-4 py-6 text-center">{error}</p>
      ) : (
        <video ref={videoRef} playsInline muted className="w-full aspect-[4/3] object-cover" />
      )}
      <div className="flex items-center justify-between px-4 py-3 bg-[#101012]">
        <p className="text-xs text-zinc-400">Arahkan ke QR dari perintah `opencode pair`</p>
        <button
          onClick={onCancel}
          className="inline-flex items-center gap-1 text-sm text-zinc-300 hover:text-white"
        >
          <X className="w-4 h-4" /> Batal
        </button>
      </div>
    </div>
  );
}

export default function SettingsPanel({ onBack }: { onBack: () => void }) {
  const [remotes, setRemotes] = useState<RemoteItem[]>([]);
  const [activeId, setActiveId] = useState('local');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [mode, setMode] = useState<AddMode>('none');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [manual, setManual] = useState({ name: '', baseUrl: '', password: '' });

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/remotes');
      const data = await res.json();
      if (data.ok) {
        setRemotes(data.remotes as RemoteItem[]);
        setActiveId(data.activeId as string);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activate = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/remotes/active', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      // Muat ulang penuh: Status & Work harus membaca remote yang baru.
      window.location.reload();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Gagal pindah remote' });
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/remotes?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setConfirmDelete(null);
      setNotice({ kind: 'ok', text: 'Remote dihapus.' });
      if (id === activeId) window.location.reload();
      else await load();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Gagal menghapus remote' });
    } finally {
      setBusy(false);
    }
  };

  const submitPair = useCallback(
    async (pairLink: string) => {
      setBusy(true);
      setNotice(null);
      try {
        const res = await fetch('/api/remotes/pair', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ link: pairLink }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setNotice({ kind: 'ok', text: `Remote "${data.remote.name}" terhubung lewat pairing.` });
        setLink('');
        setMode('none');
        await load();
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Pairing gagal' });
      } finally {
        setBusy(false);
      }
    },
    [load]
  );

  const submitManual = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/remotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(manual),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNotice({ kind: 'ok', text: `Remote "${data.remote.name}" tersimpan.` });
      setManual({ name: '', baseUrl: '', password: '' });
      setMode('none');
      await load();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Gagal menambah remote' });
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full bg-[#0a0a0b] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-white/30';

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2">
        <button
          onClick={onBack}
          aria-label="Kembali"
          className="p-1.5 -ml-1.5 rounded-full text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-semibold text-zinc-50">Settings</h1>
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium text-zinc-100">Remote OpenCode</h2>
          <p className="text-sm text-zinc-500 mt-0.5">
            Server OpenCode yang dikendalikan dashboard ini. Kredensial tersimpan di server
            dashboard, tidak di browser.
          </p>
        </div>

        {notice && (
          <p
            className={`text-sm rounded-xl px-3 py-2.5 border ${
              notice.kind === 'ok'
                ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20'
                : 'text-red-300 bg-red-500/10 border-red-500/20'
            }`}
          >
            {notice.text}
          </p>
        )}

        <div className="space-y-2">
          {loading && <p className="text-sm text-zinc-500 py-4">Memuat daftar remote…</p>}
          {remotes.map((r) => (
            <div
              key={r.id}
              className="flex items-center gap-3 rounded-2xl bg-[#101012] border border-white/5 px-4 py-3.5"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  r.up ? 'bg-emerald-400' : 'bg-red-400'
                }`}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-zinc-100 truncate">
                  {r.name}
                  {r.builtin && <span className="ml-2 text-[11px] text-zinc-500 font-normal">Bawaan</span>}
                  <span className="ml-2 text-[11px] text-zinc-500 font-normal">
                    {r.authKind === 'pair' ? 'Pairing' : 'Password'}
                  </span>
                </p>
                <p className="text-xs text-zinc-500 truncate mt-0.5">
                  {r.host}
                  {r.up ? ` · v${r.version}` : ' · tidak terjangkau'}
                </p>
              </div>
              {r.id === activeId ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-black bg-white rounded-full px-3 py-1.5 shrink-0">
                  <Check className="w-3.5 h-3.5" /> Aktif
                </span>
              ) : (
                <button
                  onClick={() => void activate(r.id)}
                  disabled={busy}
                  className="text-xs font-medium text-zinc-100 bg-white/5 border border-white/10 hover:border-white/25 rounded-full px-3 py-1.5 shrink-0 disabled:opacity-40"
                >
                  Pakai
                </button>
              )}
              {!r.builtin &&
                (confirmDelete === r.id ? (
                  <button
                    onClick={() => void remove(r.id)}
                    disabled={busy}
                    className="text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-full px-3 py-1.5 shrink-0 disabled:opacity-40"
                  >
                    Yakin?
                  </button>
                ) : (
                  <button
                    onClick={() => setConfirmDelete(r.id)}
                    aria-label={`Hapus remote ${r.name}`}
                    className="p-1.5 rounded-full text-zinc-500 hover:bg-white/10 hover:text-red-300 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                ))}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            onClick={() => setMode(mode === 'scan' ? 'none' : 'scan')}
            className="inline-flex items-center gap-1.5 text-sm text-zinc-100 bg-white/5 border border-white/10 hover:border-white/25 rounded-full px-3.5 py-2"
          >
            <Camera className="w-4 h-4" /> Scan QR
          </button>
          <button
            onClick={() => setMode(mode === 'link' ? 'none' : 'link')}
            className="inline-flex items-center gap-1.5 text-sm text-zinc-100 bg-white/5 border border-white/10 hover:border-white/25 rounded-full px-3.5 py-2"
          >
            <Link2 className="w-4 h-4" /> Tempel link
          </button>
          <button
            onClick={() => setMode(mode === 'manual' ? 'none' : 'manual')}
            className="inline-flex items-center gap-1.5 text-sm text-zinc-100 bg-white/5 border border-white/10 hover:border-white/25 rounded-full px-3.5 py-2"
          >
            <PencilLine className="w-4 h-4" /> Manual
          </button>
        </div>

        {mode === 'scan' && (
          <QrScanner onResult={(text) => void submitPair(text)} onCancel={() => setMode('none')} />
        )}

        {mode === 'link' && (
          <div className="rounded-2xl bg-[#101012] border border-white/5 p-4 space-y-3">
            <p className="text-sm text-zinc-400">
              Jalankan <code className="text-zinc-200">opencode pair</code> (atau{' '}
              <code className="text-zinc-200">opencode pair --remote</code>) di mesin target, lalu
              tempel link-nya di sini. Link sekali pakai, berlaku 5 menit.
            </p>
            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://…/auth/connect/…"
              className={inputCls}
              aria-label="Link pairing"
            />
            <button
              onClick={() => void submitPair(link)}
              disabled={busy || !link.trim()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white text-black text-sm font-medium px-4 py-2 disabled:opacity-40"
            >
              <QrCode className="w-4 h-4" /> Hubungkan
            </button>
          </div>
        )}

        {mode === 'manual' && (
          <div className="rounded-2xl bg-[#101012] border border-white/5 p-4 space-y-3">
            <input
              value={manual.name}
              onChange={(e) => setManual({ ...manual, name: e.target.value })}
              placeholder="Nama (opsional, default hostname server)"
              className={inputCls}
              aria-label="Nama remote"
            />
            <input
              value={manual.baseUrl}
              onChange={(e) => setManual({ ...manual, baseUrl: e.target.value })}
              placeholder="URL server, mis. http://192.168.1.20:49374"
              className={inputCls}
              aria-label="URL server"
            />
            <input
              type="password"
              value={manual.password}
              onChange={(e) => setManual({ ...manual, password: e.target.value })}
              placeholder="Password OpenCode server"
              className={inputCls}
              aria-label="Password server"
            />
            <button
              onClick={() => void submitManual()}
              disabled={busy || !manual.baseUrl.trim() || !manual.password}
              className="rounded-full bg-white text-black text-sm font-medium px-4 py-2 disabled:opacity-40"
            >
              Tes &amp; simpan
            </button>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-zinc-100">Tentang</h2>
        <p className="text-sm text-zinc-500">OpenCode-Center V1.0.0</p>
      </section>
    </div>
  );
}
