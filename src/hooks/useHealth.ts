'use client';

import { useCallback, useEffect, useState } from 'react';

import type { McpServerInfo } from '@/server/opencode/OpenCodeClient';

export interface ServiceStatus {
  id: string;
  name: string;
  kind: string;
  up: boolean;
  latencyMs: number;
}

export interface HealthReport {
  up: boolean;
  version?: string;
  hostname?: string;
  latencyMs: number;
  mcp: McpServerInfo[];
  sessions: number;
  services: ServiceStatus[];
  remote?: { id: string; name: string };
  error?: string;
  checkedAt: string;
}

const HISTORY_LIMIT = 48;

async function fetchHealth(): Promise<HealthReport | null> {
  try {
    const res = await fetch('/api/opencode/health');
    return res.ok ? ((await res.json()) as HealthReport) : null;
  } catch {
    return null;
  }
}

/**
 * Ambil laporan kesehatan dari /api/opencode/health, segarkan berkala,
 * dan simpan riwayatnya (untuk bar pemeriksaan & uptime sesi ini).
 */
export function useHealth(intervalMs = 10000) {
  const [health, setHealth] = useState<HealthReport | null>(null);
  const [history, setHistory] = useState<HealthReport[]>([]);

  const apply = useCallback((report: HealthReport | null) => {
    if (!report) return;
    setHealth(report);
    setHistory((prev) => [...prev.slice(-(HISTORY_LIMIT - 1)), report]);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const report = await fetchHealth();
      // Kegagalan sesaat tidak menghapus laporan terakhir yang valid.
      if (!cancelled) apply(report);
    };
    load();
    const timer = setInterval(load, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [intervalMs, apply]);

  const refresh = useCallback(async () => {
    apply(await fetchHealth());
  }, [apply]);

  return { health, history, refresh };
}
