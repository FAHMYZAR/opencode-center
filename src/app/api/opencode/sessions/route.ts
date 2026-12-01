import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { activeRemote, clientFor } from '@/server/remotes/RemoteStore';

function makeClient(req: NextRequest) {
  return clientFor(activeRemote(req));
}

/** Daftar sesi OpenCode (terbaru dulu) untuk panel manajemen sesi. */
export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    const sessions = await makeClient(req).listSessions();
    return NextResponse.json({ ok: true, sessions });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membaca daftar sesi';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}

/** Buat sesi baru, opsional di folder proyek tertentu. */
export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { directory?: unknown } | null;
  const directory =
    typeof body?.directory === 'string' && body.directory.startsWith('/') && body.directory.length <= 500
      ? body.directory
      : undefined;
  try {
    const sessionId = await makeClient(req).createSession(directory);
    return NextResponse.json({ ok: true, sessionId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membuat sesi';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}

/** Hapus satu sesi beserta riwayatnya di OpenCode. */
export async function DELETE(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const sessionId = req.nextUrl.searchParams.get('sessionId') ?? '';
  if (!sessionId.startsWith('ses_')) {
    return NextResponse.json({ ok: false, error: 'sessionId tidak valid' }, { status: 400 });
  }
  try {
    await makeClient(req).deleteSession(sessionId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menghapus sesi';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
