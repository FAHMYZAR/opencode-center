import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';

import { isAuthenticated } from '@/lib/auth';
import { activeRemote, BUILTIN_REMOTE_ID } from '@/server/remotes/RemoteStore';

/**
 * Jelajah + buat folder proyek di disk server, untuk pemilih folder
 * saat membuat sesi baru. Hanya remote bawaan: dashboard dan OpenCode
 * berbagi mesin yang sama. Remote pairing hanya menerima path ketikan
 * (diteruskan ke pembuatan sesi, tanpa jelajah).
 */
function localOnly(req: NextRequest): NextResponse | null {
  if (activeRemote(req).id !== BUILTIN_REMOTE_ID) {
    return NextResponse.json(
      { ok: false, error: 'Jelajah folder hanya tersedia untuk remote lokal.' },
      { status: 400 }
    );
  }
  return null;
}

export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const denied = localOnly(req);
  if (denied) return denied;
  const raw = req.nextUrl.searchParams.get('path') ?? '/root';
  if (!raw.startsWith('/')) {
    return NextResponse.json({ ok: false, error: 'Path harus absolut' }, { status: 400 });
  }
  const target = path.resolve(raw);
  try {
    const entries = await readdir(target, { withFileTypes: true });
    const folders = entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b))
      .slice(0, 300);
    const parent = path.dirname(target);
    return NextResponse.json({
      ok: true,
      path: target,
      parent: parent === target ? null : parent,
      folders,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membaca folder';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const denied = localOnly(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as { parent?: unknown; name?: unknown } | null;
  const parent = typeof body?.parent === 'string' ? body.parent : '';
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!parent.startsWith('/') || !name || name.includes('/') || name.includes('\\') || name === '.' || name === '..') {
    return NextResponse.json({ ok: false, error: 'Nama folder tidak valid' }, { status: 400 });
  }
  const target = path.join(path.resolve(parent), name);
  try {
    await mkdir(target);
    return NextResponse.json({ ok: true, path: target });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membuat folder';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
