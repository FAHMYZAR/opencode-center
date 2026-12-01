import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { pingHttpService } from '@/server/opencode/OpenCodeClient';
import { activeRemote, clientFor } from '@/server/remotes/RemoteStore';

const ROUTER_HEALTH_URL = process.env.ROUTER_HEALTH_URL ?? 'http://127.0.0.1:20130/health';

/**
 * Laporan kesehatan sungguhan: OpenCode di-ping lewat OpenCodeClient dan
 * gateway 9router-go (layanan lokal di mesin yang sama) di-ping langsung.
 * Route ini memeriksa cookie auth sendiri karena proxy.ts hanya menjaga
 * halaman.
 */
export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const remote = activeRemote(req);
  const client = clientFor(remote);
  const started = Date.now();

  // 9router-go hanya ada di mesin remote bawaan lokal.
  const routerPing = remote.builtin
    ? pingHttpService(ROUTER_HEALTH_URL)
    : Promise.resolve({ up: false, latencyMs: 0 });

  try {
    const [info, mcp, sessions, router] = await Promise.all([
      client.info(),
      client.listMcpServers(),
      client.countSessions(),
      routerPing,
    ]);
    const latencyMs = Date.now() - started;
    const services = [
      { id: 'opencode', name: 'OpenCode API', kind: 'API', up: true, latencyMs },
      ...(remote.builtin
        ? [{ id: '9router', name: '9router-go', kind: 'Gateway', up: router.up, latencyMs: router.latencyMs }]
        : []),
    ];
    return NextResponse.json({
      up: true,
      version: info.version,
      hostname: info.hostname,
      latencyMs,
      mcp,
      sessions,
      services,
      remote: { id: remote.id, name: remote.name },
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    const router = await routerPing;
    return NextResponse.json({
      up: false,
      error: err instanceof Error ? err.message : 'OpenCode tidak terjangkau',
      latencyMs: Date.now() - started,
      mcp: [],
      sessions: 0,
      services: [
        { id: 'opencode', name: 'OpenCode API', kind: 'API', up: false, latencyMs: Date.now() - started },
        ...(remote.builtin
          ? [{ id: '9router', name: '9router-go', kind: 'Gateway', up: router.up, latencyMs: router.latencyMs }]
          : []),
      ],
      remote: { id: remote.id, name: remote.name },
      checkedAt: new Date().toISOString(),
    });
  }
}
