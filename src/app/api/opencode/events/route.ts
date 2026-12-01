import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { activeRemote, clientFor } from '@/server/remotes/RemoteStore';


/**
 * Relay stream event OpenCode (SSE) ke browser: status putaran
 * (session.execution.*), perubahan pesan, dan form.created /
 * permission.asked sampai ke Work nyaris seketika, tanpa menunggu
 * polling. REST tetap sumber kebenaran — event hanya pemicu sinkron
 * ulang, dan polling tetap jalan sebagai cadangan saat stream putus.
 * Stream ini global (semua sesi di server); browser menyaring per sesi.
 */
export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return new Response('unauthorized', { status: 401 });
  }
  const client = clientFor(activeRemote(req));
  try {
    const upstream = await client.openEventStream(req.signal);
    return new Response(upstream.body, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch {
    return new Response('upstream unavailable', { status: 502 });
  }
}
