'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, Minus } from 'lucide-react';

interface MonitorRowProps {
  badge: string;
  name: string;
  host: string;
  up: boolean | null;
  latencyMs?: number;
  /** Hasil pemeriksaan berurutan (lama → baru) untuk bar & uptime sesi ini. */
  history: boolean[];
  details: { label: string; value: string }[];
}

const BAR_COUNT = 30;

export default function MonitorRow({ badge, name, host, up, latencyMs, history, details }: MonitorRowProps) {
  const [open, setOpen] = useState(false);
  const bars = history.slice(-BAR_COUNT);
  const pad = BAR_COUNT - bars.length;
  const uptime =
    history.length > 0
      ? Math.round((history.filter(Boolean).length / history.length) * 1000) / 10
      : null;

  return (
    <div className="bg-[#0e0e10] border border-white/5 rounded-2xl px-4 py-3.5">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 text-left"
        aria-expanded={open}
      >
        <span
          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
            up === null ? 'bg-zinc-600' : up ? 'bg-green-500' : 'bg-red-500'
          }`}
        >
          {up === null ? (
            <Minus className="w-4 h-4 text-white" />
          ) : up ? (
            <ArrowUp className="w-4 h-4 text-white" />
          ) : (
            <ArrowDown className="w-4 h-4 text-white" />
          )}
        </span>
        <span className="bg-zinc-100 text-zinc-900 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
          {badge}
        </span>
        <span className="font-medium text-zinc-100 truncate">{name}</span>
        <ChevronRight
          className={`w-4 h-4 text-zinc-500 ml-auto shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}
        />
      </button>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="text-zinc-400">
          Uptime{' '}
          <span className={uptime === null ? 'text-zinc-400' : uptime >= 99 ? 'text-zinc-100' : 'text-red-400'}>
            {uptime === null ? '—' : `${uptime}%`}
          </span>
          <span className="text-zinc-500"> (sesi ini)</span>
        </span>
        <span className="text-zinc-400">
          Host <span className="text-zinc-100 font-mono">{host}</span>
        </span>
        {latencyMs != null && <span className="text-zinc-400">{latencyMs} ms</span>}
      </div>

      <div className="mt-2.5 flex gap-[2px]" aria-hidden>
        {Array.from({ length: pad }).map((_, i) => (
          <span key={`pad-${i}`} className="flex-1 h-6 rounded-[3px] bg-zinc-800" />
        ))}
        {bars.map((ok, i) => (
          <span key={i} className={`flex-1 h-6 rounded-[3px] ${ok ? 'bg-green-500' : 'bg-red-500'}`} />
        ))}
      </div>

      {open && (
        <dl className="mt-3.5 pt-3.5 border-t border-white/5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          {details.map((d) => (
            <div key={d.label} className="flex justify-between gap-2">
              <dt className="text-zinc-500">{d.label}:</dt>
              <dd className="text-zinc-200 text-right">{d.value}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-2">
            <dt className="text-zinc-500">Pemeriksaan tercatat:</dt>
            <dd className="text-zinc-200 text-right">{history.length} kali</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
