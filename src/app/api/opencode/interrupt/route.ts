import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { activeRemote, clientFor } from '@/server/remotes/RemoteStore';

/** Hentikan putaran agent yang sedang berjalan di satu sesi. */
export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { sessionId?: string } | null;
  const sessionId = body?.sessionId ?? '';
  if (!sessionId.startsWith('ses_')) {
    return NextResponse.json({ ok: false, error: 'sessionId tidak valid' }, { status: 400 });
  }
  try {
    await clientFor(activeRemote(req)).interrupt(sessionId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menghentikan putaran';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
