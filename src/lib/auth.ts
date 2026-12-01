import { createHash, createHmac, timingSafeEqual } from 'crypto';
import type { NextRequest } from 'next/server';

import { getEnv } from './env';

export const AUTH_COOKIE = 'opencode-center-auth';
export const COOKIE_TTL_MS = 60 * 60 * 24 * 7 * 1000;
const CLOCK_SKEW_MS = 60 * 1000;

export function sign(value: string, secret: string) {
  const stamp = Date.now();
  const payload = `${value}.${stamp}`;
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verify(token: string | undefined, secret: string, maxAgeMs: number) {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [value, stamp, sig] = parts;
  const ts = Number(stamp);
  if (!Number.isFinite(ts)) return false;
  const now = Date.now();
  // Token dari masa depan (di luar toleransi skew) ditolak, bukan diterima
  // seperti perilaku Math.abs sebelumnya.
  if (ts > now + CLOCK_SKEW_MS) return false;
  if (now - ts > maxAgeMs) return false;
  const expected = createHmac('sha256', secret).update(`${value}.${stamp}`).digest('base64url');
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function issueAuthToken(secret: string) {
  return sign('granted', secret);
}

/** Perbandingan password konstan-waktu yang tidak membocorkan panjang. */
export function passwordMatches(input: string, expected: string) {
  const a = createHash('sha256').update(input).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Cek status login dari cookie request. Dipakai API route yang wajib auth. */
export function isAuthenticated(req: NextRequest) {
  const token = req.cookies.get(AUTH_COOKIE)?.value;
  return verify(token, getEnv().authSecret, COOKIE_TTL_MS);
}
