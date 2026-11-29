'use client';

import { motion } from 'framer-motion';
import { Activity, LogOut } from 'lucide-react';

interface NavHeaderProps {
  active: string;
  onNavigate: (section: string) => void;
}

const tabs = [
  { id: 'status', label: 'Status' },
  { id: 'terminal', label: 'Terminal' },
  { id: 'checker', label: 'AI Check' },
];

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/login';
}

export default function NavHeader({ active, onNavigate }: NavHeaderProps) {
  return (
    <motion.header
      initial={{ y: -80 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.6 }}
      className="glass sticky top-0 z-50 border-b border-slate-200"
    >
      <div className="max-w-7xl mx-auto px-6 md:px-10 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center shadow-lg animate-float">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-xl font-bold text-blue-700 block leading-tight">OpenCode Center</span>
            <span className="text-xs text-slate-500">OpenCode Center</span>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => onNavigate(t.id)}
              className={`px-5 py-2.5 rounded-xl font-medium text-sm transition-all ${
                active === t.id
                  ? 'bg-blue-600 text-white shadow-lg scale-105'
                  : 'bg-white/70 text-slate-600 hover:bg-white border border-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
          <button
            onClick={logout}
            className="px-4 py-2.5 rounded-xl font-medium text-sm text-slate-500 hover:bg-slate-100 flex items-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </nav>

        <div className="flex md:hidden items-center gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => onNavigate(t.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium ${
                active === t.id ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
          <button
            onClick={logout}
            aria-label="Logout"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </motion.header>
  );
}
