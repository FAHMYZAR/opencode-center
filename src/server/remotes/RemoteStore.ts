import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';

import type { NextRequest } from 'next/server';

import { getEnv } from '@/lib/env';
import { OpenCodeClient } from '@/server/opencode/OpenCodeClient';

/**
 * Registry remote OpenCode yang bisa dipilih dashboard.
 *
 * - Remote bawaan "local" disintesis dari env (OPENCODE_BASE_URL /
 *   OPENCODE_PASSWORD), tidak pernah ditulis ke disk dan tidak bisa dihapus.
 * - Remote tambahan disimpan di file JSON server-side (default
 *   `<cwd>/data/remotes.json`, override env REMOTES_STORE) dengan mode 0600.
 *   Kredensial remote TIDAK pernah dikirim ke browser; API hanya
 *   mengembalikan bentuk publik (nama, host, jenis auth).
 * - Auth tiap remote adalah HTTP Basic `opencode:<secret>`: untuk remote
 *   manual secret = password service; untuk remote pairing secret = token
 *   hasil tukar link `opencode pair` (terverifikasi di OpenCode 2.4.2:
 *   GET link -> {token}, token dipakai persis seperti password).
 * - Remote aktif dipilih per browser lewat cookie `ocku-remote`.
 */

export const BUILTIN_REMOTE_ID = 'local';
export const REMOTE_COOKIE = 'ocku-remote';

export interface Remote {
  id: string;
  name: string;
  baseUrl: string;
  authKind: 'password' | 'pair';
  secret: string;
  builtin: boolean;
  createdAt: number;
}

export interface PublicRemote {
  id: string;
  name: string;
  host: string;
  authKind: 'password' | 'pair';
  builtin: boolean;
}

type StoredRemote = Omit<Remote, 'builtin'>;

function storePath(): string {
  return process.env.REMOTES_STORE ?? path.join(process.cwd(), 'data', 'remotes.json');
}

function builtinRemote(): Remote {
  const env = getEnv();
  return {
    id: BUILTIN_REMOTE_ID,
    name: process.env.OPENCODE_NAME ?? 'RexyHost (lokal)',
    baseUrl: env.opencodeBaseUrl,
    authKind: 'password',
    secret: env.opencodePassword,
    builtin: true,
    createdAt: 0,
  };
}

function readStored(): StoredRemote[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(storePath(), 'utf8')) as { remotes?: StoredRemote[] };
    return Array.isArray(parsed.remotes) ? parsed.remotes : [];
  } catch {
    return [];
  }
}

function writeStored(remotes: StoredRemote[]): void {
  const file = storePath();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify({ remotes }, null, 2), { mode: 0o600 });
}

export function hostOf(baseUrl: string): string {
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl;
  }
}

export function listRemotes(): Remote[] {
  return [builtinRemote(), ...readStored().map((r) => ({ ...r, builtin: false }))];
}

export function getRemote(id: string | undefined | null): Remote {
  if (id && id !== BUILTIN_REMOTE_ID) {
    const found = readStored().find((r) => r.id === id);
    if (found) return { ...found, builtin: false };
  }
  return builtinRemote();
}

export function remoteExists(id: string): boolean {
  return id === BUILTIN_REMOTE_ID || readStored().some((r) => r.id === id);
}

export function addRemote(input: {
  name: string;
  baseUrl: string;
  authKind: 'password' | 'pair';
  secret: string;
}): Remote {
  const remotes = readStored();
  const stored: StoredRemote = {
    id: randomUUID(),
    name: input.name.trim() || hostOf(input.baseUrl),
    baseUrl: input.baseUrl.replace(/\/$/, ''),
    authKind: input.authKind,
    secret: input.secret,
    createdAt: Date.now(),
  };
  remotes.push(stored);
  writeStored(remotes);
  return { ...stored, builtin: false };
}

export function deleteRemote(id: string): boolean {
  if (id === BUILTIN_REMOTE_ID) return false;
  const remotes = readStored();
  const next = remotes.filter((r) => r.id !== id);
  if (next.length === remotes.length) return false;
  writeStored(next);
  return true;
}

export function toPublic(remote: Remote): PublicRemote {
  return {
    id: remote.id,
    name: remote.name,
    host: hostOf(remote.baseUrl),
    authKind: remote.authKind,
    builtin: remote.builtin,
  };
}

/** Remote aktif menurut cookie request; jatuh ke bawaan lokal. */
export function activeRemote(req: NextRequest): Remote {
  return getRemote(req.cookies.get(REMOTE_COOKIE)?.value);
}

export function clientFor(remote: Remote): OpenCodeClient {
  return new OpenCodeClient({ baseUrl: remote.baseUrl, password: remote.secret });
}

/**
 * Tukar link pairing `opencode pair` menjadi token sesi. Link berbentuk
 * `<origin>/auth/connect/<kode>` sekali pakai (kedaluwarsa 5 menit);
 * GET dengan Accept JSON mengembalikan { token }.
 */
export async function redeemPairLink(link: string): Promise<{ baseUrl: string; token: string }> {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    throw new Error('Link pairing tidak valid');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Link pairing harus berupa URL http(s)');
  }
  if (!url.pathname.includes('/auth/connect/')) {
    throw new Error('Link ini bukan link pairing OpenCode (tidak ada /auth/connect/)');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(
        `Link pairing ditolak server (HTTP ${res.status}). Link hanya sekali pakai dan kedaluwarsa 5 menit — buat link baru dengan \`opencode pair\`.`
      );
    }
    const body = (await res.json()) as { token?: string };
    if (!body?.token) throw new Error('Server tidak mengembalikan token pairing');
    return { baseUrl: url.origin, token: body.token };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Server pairing tidak menjawab dalam 12 detik');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
