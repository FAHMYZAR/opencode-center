import { createHmac, timingSafeEqual } from 'crypto';

export const AUTH_COOKIE = 'opencode-center-auth';

export const AUTH_SECRET =
  process.env.AUTH_SECRET ?? 'bexx-opencode-center-secret-change-me';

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
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > maxAgeMs) return false;
  const expected = createHmac('sha256', secret).update(`${value}.${stamp}`).digest('base64url');
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function issueAuthToken(secret: string) {
  return sign('granted', secret);
}
