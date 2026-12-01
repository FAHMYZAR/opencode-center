'use client';

import { useState } from 'react';

import { LogOut, Menu, Settings } from 'lucide-react';

interface NavHeaderProps {
  active: string;
  onNavigate: (section: string) => void;
  remoteName?: string;
}

const tabs = [
  { id: 'status', label: 'Status' },
  { id: 'work', label: 'Work' },
];

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/login';
}

export default function NavHeader({ active, onNavigate, remoteName }: NavHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 bg-[#000000]/95 backdrop-blur border-b border-white/5">
      <div className="relative max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/monogram.png" alt="OpenCode Center" className="h-8 w-auto shrink-0" />
          <span className="hidden sm:block font-semibold text-zinc-100">OpenCode Center</span>
        </div>

        <nav
          aria-label="Halaman"
          className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-[#1a1a1e] p-1"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => onNavigate(t.id)}
              className={`px-5 sm:px-7 py-1.5 rounded-full text-sm font-medium transition-colors ${
                active === t.id
                  ? 'bg-white text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Menu"
            aria-expanded={menuOpen}
            className="p-2 rounded-full text-zinc-400 hover:bg-white/10 hover:text-zinc-200 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-full mt-2 z-20 w-60 rounded-2xl bg-[#141416] border border-white/10 shadow-xl shadow-black/50 py-1.5 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-white/5">
                  <p className="text-[11px] uppercase tracking-wide text-zinc-500">Remote aktif</p>
                  <p className="text-sm text-zinc-100 truncate mt-0.5">{remoteName ?? '…'}</p>
                </div>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onNavigate('settings');
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-zinc-200 hover:bg-white/5 transition-colors"
                >
                  <Settings className="w-4 h-4 text-zinc-400" />
                  Settings
                </button>
                <div className="border-t border-white/5 mt-1 pt-1">
                  <button
                    onClick={logout}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
