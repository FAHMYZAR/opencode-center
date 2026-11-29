import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { AUTH_COOKIE, AUTH_SECRET, verify } from '@/lib/auth';

const COOKIE_TTL_MS = 60 * 60 * 24 * 7 * 1000;

export function proxy(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE)?.value;
  const valid = verify(token, AUTH_SECRET, COOKIE_TTL_MS);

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
