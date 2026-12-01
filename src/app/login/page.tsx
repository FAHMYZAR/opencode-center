'use client';

import { useState, FormEvent } from 'react';
import { Lock } from 'lucide-react';

export default function LoginPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        window.location.href = '/';
        return;
      }
      setError('Password salah. Coba lagi.');
    } catch {
      setError('Terjadi kesalahan. Coba lagi.');
    }
    setBusy(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="bg-[#0e0e10] border border-white/10 rounded-2xl p-6 md:p-7 fade-in">
          <div className="mb-7">
            <h1 className="sr-only">OpenCode Center</h1>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/wordmark.png" alt="OpenCode Center" className="w-60 max-w-full mx-auto" />
            <p className="text-sm text-zinc-400 text-center mt-3">Masuk untuk melanjutkan</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-zinc-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  autoFocus
                  required
                  className="w-full pl-10 pr-3 py-2.5 rounded-lg border border-white/10 bg-[#1a1a1e] text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400/40"
                />
              </div>
            </div>

            {error && (
              <p className="text-sm text-red-400" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !password}
              className="w-full bg-white hover:bg-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed text-black py-2.5 rounded-lg text-sm font-semibold transition-colors"
            >
              {busy ? 'Memproses...' : 'Masuk'}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-zinc-500 mt-5">Proteksi login · © 2026</p>
      </div>
    </div>
  );
}
