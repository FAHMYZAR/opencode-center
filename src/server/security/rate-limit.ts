/**
 * Rate limiter in-memory per kunci (dipakai per IP untuk login).
 *
 * Batasan yang disadari: state hidup di proses ini saja, jadi cocok untuk
 * deployment satu instance (PM2 fork mode seperti di ecosystem.config.cjs).
 * Untuk multi-instance, ganti backing store-nya ke Redis atau sejenisnya.
 */

interface AttemptWindow {
  failures: number;
  resetAt: number;
}

export class RateLimiter {
  private windows = new Map<string, AttemptWindow>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number
  ) {}

  isBlocked(key: string): boolean {
    const w = this.windows.get(key);
    if (!w) return false;
    if (Date.now() > w.resetAt) {
      this.windows.delete(key);
      return false;
    }
    return w.failures >= this.limit;
  }

  recordFailure(key: string): void {
    const now = Date.now();
    const w = this.windows.get(key);
    if (!w || now > w.resetAt) {
      this.windows.set(key, { failures: 1, resetAt: now + this.windowMs });
      return;
    }
    w.failures += 1;
  }

  recordSuccess(key: string): void {
    this.windows.delete(key);
  }
}

/** 5x gagal login dari satu IP dalam 5 menit = blokir sampai jendela lewat. */
export const loginRateLimiter = new RateLimiter(5, 5 * 60 * 1000);
