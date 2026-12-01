'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowUp, ChevronRight, Folder, FolderPlus, Loader2, X } from 'lucide-react';

/**
 * Pemilih folder proyek saat membuat sesi baru. Remote lokal bisa
 * dijelajahi (daftar folder dari disk server) + dibuatkan folder baru;
 * remote pairing hanya menerima path ketikan.
 */
export default function FolderPicker({
  initialPath,
  canBrowse,
  onPick,
  onClose,
}: {
  initialPath: string;
  canBrowse: boolean;
  onPick: (directory: string) => void;
  onClose: () => void;
}) {
  const [path, setPath] = useState(initialPath || '/root');
  const [parent, setParent] = useState<string | null>(null);
  const [folders, setFolders] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [typed, setTyped] = useState(initialPath || '');

  const load = useCallback(async (p: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/opencode/folders?path=${encodeURIComponent(p)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setPath(data.path);
      setParent(data.parent);
      setFolders(data.folders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca folder');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canBrowse) void load(initialPath || '/root');
  }, [canBrowse, initialPath, load]);

  const createFolder = async () => {
    const name = newName.trim();
    if (!name || creating) return;
    setCreating(true);
    setError('');
    try {
      const res = await fetch('/api/opencode/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parent: path, name }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNewName('');
      await load(data.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat folder');
    } finally {
      setCreating(false);
    }
  };

  const join = (base: string, name: string) => (base === '/' ? `/${name}` : `${base}/${name}`);
  const chosen = canBrowse ? path : typed.trim();
  const canPick = chosen.startsWith('/');

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label="Pilih folder proyek">
      <button aria-label="Tutup" onClick={onClose} className="absolute inset-0 bg-black/70" />
      <div className="relative w-full max-w-lg bg-[#101012] border-t border-x border-white/10 rounded-t-[28px] max-h-[82dvh] flex flex-col">
        <div className="flex items-center gap-2 px-5 pt-4 pb-3">
          <h2 className="flex-1 text-[15px] font-medium text-zinc-100">Folder proyek sesi baru</h2>
          <button
            onClick={onClose}
            aria-label="Tutup pemilih folder"
            className="w-8 h-8 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/5 flex items-center justify-center"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {canBrowse ? (
          <>
            <div className="px-5 pb-2 flex items-center gap-2">
              <button
                onClick={() => parent && void load(parent)}
                disabled={!parent || loading}
                aria-label="Ke folder induk"
                className="w-8 h-8 rounded-full border border-white/10 text-zinc-300 flex items-center justify-center shrink-0 disabled:opacity-40"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <span className="flex-1 min-w-0 truncate font-mono text-xs text-zinc-300">{path}</span>
              {loading && <Loader2 className="w-4 h-4 animate-spin text-zinc-500 shrink-0" />}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-2">
              {folders.length === 0 && !loading && (
                <p className="px-3 py-4 text-sm text-zinc-500">Tidak ada subfolder di sini.</p>
              )}
              {folders.map((name) => (
                <button
                  key={name}
                  onClick={() => void load(join(path, name))}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-white/5"
                >
                  <Folder className="w-4.5 h-4.5 text-zinc-400 shrink-0" />
                  <span className="flex-1 min-w-0 truncate text-sm text-zinc-200">{name}</span>
                  <ChevronRight className="w-4 h-4 text-zinc-600 shrink-0" />
                </button>
              ))}
            </div>
            <div className="px-5 py-3 border-t border-white/5 flex items-center gap-2">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void createFolder();
                }}
                placeholder="Nama folder baru"
                aria-label="Nama folder baru"
                className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-full px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-white/25"
              />
              <button
                onClick={() => void createFolder()}
                disabled={!newName.trim() || creating}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/10 text-sm text-zinc-100 px-3.5 py-2 disabled:opacity-40"
              >
                <FolderPlus className="w-4 h-4" />
                Buat
              </button>
            </div>
          </>
        ) : (
          <div className="px-5 pb-3">
            <label className="block text-xs text-zinc-500 mb-1.5" htmlFor="folder-path-input">
              Path folder di server remote (jelajah folder hanya untuk remote lokal)
            </label>
            <input
              id="folder-path-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="/root/proyek"
              className="w-full bg-white/5 border border-white/10 rounded-2xl px-3.5 py-2.5 text-sm font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-white/25"
            />
          </div>
        )}

        {error && <p className="px-5 pb-2 text-sm text-red-400">{error}</p>}

        <div className="px-5 pb-5 pt-1">
          <button
            onClick={() => canPick && onPick(chosen)}
            disabled={!canPick}
            className="w-full rounded-full bg-white text-black text-sm font-medium py-3 disabled:opacity-40"
          >
            Mulai sesi di folder ini
          </button>
          <p className="mt-2 text-center font-mono text-[11px] text-zinc-500 truncate">{chosen || '—'}</p>
        </div>
      </div>
    </div>
  );
}
