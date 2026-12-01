import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { activeRemote, clientFor } from '@/server/remotes/RemoteStore';

/**
 * Slash command OpenCode.
 *
 * GET  ?sessionId= -> daftar command yang bisa dieksekusi server untuk
 *      direktori sesi itu (dari GET /api/command server).
 * POST { sessionId?, name, text } -> jalankan command di sesi (dibuat
 *      baru kalau belum ada). Nama khusus `compact` dipetakan ke
 *      endpoint /compact server. Command yang tidak dikenal dijawab
 *      404 oleh server dan diteruskan sebagai error.
 */
export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const sessionId = req.nextUrl.searchParams.get('sessionId') ?? '';
  const client = clientFor(activeRemote(req));
  try {
    let directory: string | undefined;
    if (sessionId.startsWith('ses_')) {
      const sessions = await client.listSessions();
      directory = sessions.find((s) => s.id === sessionId)?.directory;
    }
    const commands = await client.listCommands(directory);
    return NextResponse.json({ ok: true, commands });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membaca daftar command';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as {
    sessionId?: string;
    name?: string;
    text?: string;
  } | null;
  const name = (body?.name ?? '').trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(name)) {
    return NextResponse.json({ ok: false, error: 'Nama command tidak valid' }, { status: 400 });
  }
  const text = typeof body?.text === 'string' ? body.text.slice(0, 4000) : '';
  const client = clientFor(activeRemote(req));
  try {
    const sessionId =
      typeof body?.sessionId === 'string' && body.sessionId.startsWith('ses_')
        ? body.sessionId
        : await client.createSession();
    if (name === 'compact') {
      await client.compact(sessionId);
    } else {
      await client.runCommand(sessionId, name, text);
    }
    return NextResponse.json({ ok: true, sessionId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menjalankan command';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
