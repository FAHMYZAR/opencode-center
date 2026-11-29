import { NextResponse } from 'next/server';

import { AUTH_COOKIE, AUTH_SECRET, issueAuthToken } from '@/lib/auth';

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'koriyahmantep';

export async function POST(req: Request) {
  const { password } = await req.json();
  if (typeof password !== 'string') {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const valid =
    password.length === ADMIN_PASSWORD.length &&
    Array.from(password).reduce(
      (acc, ch, i) => acc | (ch.charCodeAt(0) ^ ADMIN_PASSWORD.charCodeAt(i)),
      0
    ) === 0;

  if (!valid) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const token = issueAuthToken(AUTH_SECRET);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
