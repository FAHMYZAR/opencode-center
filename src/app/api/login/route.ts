import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { AUTH_COOKIE, COOKIE_TTL_MS, issueAuthToken, passwordMatches } from '@/lib/auth';
import { getEnv } from '@/lib/env';
import { loginRateLimiter } from '@/server/security/rate-limit';

export async function POST(req: NextRequest) {
  const env = getEnv();
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';

  if (loginRateLimiter.isBlocked(ip)) {
    return NextResponse.json(
      { ok: false, error: 'Terlalu banyak percobaan login. Coba lagi dalam beberapa menit.' },
      { status: 429 }
    );
  }

  let password: unknown;
  try {
    ({ password } = await req.json());
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (typeof password !== 'string') {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  if (!passwordMatches(password, env.adminPassword)) {
    loginRateLimiter.recordFailure(ip);
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  loginRateLimiter.recordSuccess(ip);

  const token = issueAuthToken(env.authSecret);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COOKIE_TTL_MS / 1000,
  });
  return res;
}
