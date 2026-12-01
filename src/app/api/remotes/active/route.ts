import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { REMOTE_COOKIE, remoteExists } from '@/server/remotes/RemoteStore';

const REMOTE_COOKIE_TTL_S = 60 * 60 * 24 * 180;

/** Pilih remote aktif untuk browser ini (cookie httpOnly 180 hari). */
export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { id?: string } | null;
  const id = body?.id ?? '';
  if (!remoteExists(id)) {
    return NextResponse.json({ ok: false, error: 'Remote tidak ditemukan' }, { status: 400 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(REMOTE_COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: REMOTE_COOKIE_TTL_S,
  });
  return res;
}
