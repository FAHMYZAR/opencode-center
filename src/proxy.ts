import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { AUTH_COOKIE, COOKIE_TTL_MS, verify } from '@/lib/auth';
import { getEnv } from '@/lib/env';

/**
 * Guard halaman: belum login = redirect ke /login.
 *
 * Matcher sengaja mengecualikan `api`: route API memeriksa auth-nya
 * sendiri (lihat isAuthenticated di lib/auth) supaya route publik
 * seperti /api/login tetap bisa dijangkau dan route privat menjawab
 * 401 JSON, bukan redirect HTML.
 */
export function proxy(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE)?.value;
  const valid = verify(token, getEnv().authSecret, COOKIE_TTL_MS);

  if (!valid) {
    const loginUrl = new URL('/login', request.url);
    if (request.nextUrl.pathname !== '/login') {
      loginUrl.searchParams.set('from', request.nextUrl.pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!login|api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
