/**
 * Akses env terpusat untuk kode server.
 *
 * Fail-closed: di production, ADMIN_PASSWORD dan AUTH_SECRET wajib diatur
 * eksplisit dan tidak boleh sama dengan default yang terbit di repo.
 * Kalau tidak, getEnv() melempar error dan tidak ada request yang dilayani
 * sampai konfigurasinya dibetulkan. Default hanya berlaku untuk dev lokal.
 */

export interface AppEnv {
  adminPassword: string;
  authSecret: string;
  opencodeBaseUrl: string;
  opencodePassword: string;
}

const PUBLIC_DEFAULTS: Record<string, string> = {
  ADMIN_PASSWORD: 'changeme',
  AUTH_SECRET: 'opencode-center-secret-change-me',
};

function readSecret(name: keyof typeof PUBLIC_DEFAULTS): string {
  const fallback = PUBLIC_DEFAULTS[name];
  const value = process.env[name];
  if (value && value !== fallback) return value;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      `${name} wajib diatur dengan nilai non-default di production. ` +
        'Aplikasi menolak jalan dengan kredensial bawaan repo.'
    );
  }
  return fallback;
}

let cached: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cached) return cached;
  cached = {
    adminPassword: readSecret('ADMIN_PASSWORD'),
    authSecret: readSecret('AUTH_SECRET'),
    opencodeBaseUrl: (process.env.OPENCODE_BASE_URL ?? 'http://127.0.0.1:4096').replace(/\/$/, ''),
    opencodePassword: process.env.OPENCODE_PASSWORD ?? '',
  };
  return cached;
}
