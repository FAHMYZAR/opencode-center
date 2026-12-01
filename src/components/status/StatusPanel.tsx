'use client';

import { RefreshCw } from 'lucide-react';

import type { HealthReport } from '@/hooks/useHealth';
import MonitorRow from './MonitorRow';

interface StatusPanelProps {
  health: HealthReport | null;
  history: HealthReport[];
  onRefresh: () => void;
}

export default function StatusPanel({ health, history, onRefresh }: StatusPanelProps) {
  const router = health?.services.find((s) => s.id === '9router');
  const latencies = history.map((h) => h.latencyMs);
  const maxLatency = Math.max(...latencies, 1);
  const checkedTime = health
    ? new Date(health.checkedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  const summary = [
    {
      label: 'Status OpenCode',
      value: health == null ? 'Memeriksa' : health.up ? 'Live' : 'Down',
      sub: health?.hostname ?? '—',
      valueClass: health == null ? 'text-zinc-300' : health.up ? 'text-green-400' : 'text-red-400',
    },
    {
      label: 'Latensi',
      value: health ? `${health.latencyMs} ms` : '—',
      sub: 'Last Respons',
      valueClass: 'text-zinc-100',
    },
    {
      label: 'Sessions',
      value: health?.up ? String(health.sessions) : '—',
      sub: 'Saved',
      valueClass: 'text-zinc-100',
    },
    {
      label: 'Versi',
      value: health?.version ?? '—',
      sub: 'OpenCode',
      valueClass: 'text-zinc-100',
    },
  ];

  return (
    <div className="fade-in">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="text-xl font-semibold text-zinc-100">Monitoring</h1>
        <div className="flex items-center gap-2">
          {checkedTime && <span className="text-xs text-zinc-500">Diperiksa {checkedTime}</span>}
          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-full bg-[#1a1a1e] text-zinc-300 hover:bg-[#26262b] transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {summary.map((s) => (
          <div key={s.label} className="bg-[#0e0e10] border border-white/5 rounded-2xl px-4 py-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 mb-1">{s.label}</div>
            <div className={`text-2xl font-semibold leading-tight ${s.valueClass}`}>{s.value}</div>
            <div className="text-xs text-zinc-500 mt-0.5">{s.sub}</div>
            {s.label === 'Latensi' && latencies.length > 1 && (
              <div className="mt-2.5 flex items-end gap-[2px] h-6" aria-hidden>
                {latencies.slice(-24).map((ms, i) => (
                  <span
                    key={i}
                    className="flex-1 rounded-sm bg-zinc-100/85"
                    style={{ height: `${Math.max(12, (ms / maxLatency) * 100)}%` }}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <h2 className="text-sm font-semibold text-zinc-300 mb-3">Checks</h2>
      <div className="space-y-3">
        <MonitorRow
          badge="API"
          name="OpenCode API"
          host={health?.hostname ?? 'RexyHost'}
          up={health == null ? null : health.up}
          latencyMs={health?.latencyMs}
          history={history.map((h) => h.up)}
          details={[
            { label: 'Versi', value: health?.version ?? '—' },
            { label: 'Hostname', value: health?.hostname ?? '—' },
            { label: 'Sessions', value: health ? String(health.sessions) : '—' },
            { label: 'Interval cek', value: '10 detik' },
          ]}
        />
        <MonitorRow
          badge="GATEWAY"
          name="9router-go"
          host="127.0.0.1:20130"
          up={router ? router.up : null}
          latencyMs={router?.latencyMs}
          history={history.map((h) => h.services.find((s) => s.id === '9router')?.up ?? false)}
          details={[
            { label: 'Endpoint', value: '/health' },
            { label: 'Fungsi', value: 'Gateway model (combo Astro)' },
            { label: 'Interval cek', value: '10 detik' },
          ]}
        />
        {(health?.mcp ?? []).map((m) => (
          <MonitorRow
            key={m.name}
            badge="MCP"
            name={m.name}
            host="OpenCode"
            up={m.status === 'connected'}
            history={history.map((h) => h.mcp.some((x) => x.name === m.name && x.status === 'connected'))}
            details={[
              { label: 'Status', value: m.status },
              { label: 'Tools', value: m.tools != null ? String(m.tools) : '—' },
            ]}
          />
        ))}
        {health?.up && health.mcp.length === 0 && (
          <p className="text-sm text-zinc-500 bg-[#0e0e10] border border-white/5 rounded-2xl px-4 py-3.5">
            Belum ada MCP server yang terkonfigurasi di OpenCode.
          </p>
        )}
        {health != null && !health.up && (
          <p className="text-sm text-red-400 bg-[#0e0e10] border border-red-500/20 rounded-2xl px-4 py-3.5">
            {health.error ?? 'OpenCode tidak terjangkau.'}
          </p>
        )}
      </div>
    </div>
  );
}
