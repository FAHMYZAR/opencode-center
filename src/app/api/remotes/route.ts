import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { OpenCodeClient } from '@/server/opencode/OpenCodeClient';
import {
  activeRemote,
  addRemote,
  clientFor,
  deleteRemote,
  listRemotes,
  toPublic,
} from '@/server/remotes/RemoteStore';

/**
 * Daftar remote OpenCode beserta status hidupnya (di-ping server-side),
 * tambah remote manual (URL + password, dites dulu), dan hapus remote.
 * Kredensial tidak pernah keluar dari server.
 */
export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const active = activeRemote(req);
  const remotes = listRemotes();
  const withStatus = await Promise.all(
    remotes.map(async (remote) => {
      const started = Date.now();
      try {
        const info = await clientFor(remote).info();
        return {
          ...toPublic(remote),
          up: true,
          version: info.version,
          hostname: info.hostname,
          latencyMs: Date.now() - started,
        };
      } catch {
        return { ...toPublic(remote), up: false, latencyMs: Date.now() - started };
      }
    })
  );
  return NextResponse.json({ ok: true, remotes: withStatus, activeId: active.id });
}

export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as {
    name?: string;
    baseUrl?: string;
    password?: string;
  } | null;
  const baseUrl = (body?.baseUrl ?? '').trim().replace(/\/$/, '');
  const password = body?.password ?? '';
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('proto');
  } catch {
    return NextResponse.json({ ok: false, error: 'URL server tidak valid' }, { status: 400 });
  }
  if (!password) {
    return NextResponse.json({ ok: false, error: 'Password server wajib diisi' }, { status: 400 });
  }
  try {
    const probe = new OpenCodeClient({ baseUrl, password });
    const info = await probe.info();
    const remote = addRemote({
      name: (body?.name ?? '').trim() || info.hostname,
      baseUrl,
      authKind: 'password',
      secret: password,
    });
    return NextResponse.json({ ok: true, remote: toPublic(remote) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Tidak bisa terhubung ke server itu';
    return NextResponse.json(
      { ok: false, error: `Koneksi dites dan gagal: ${message}` },
      { status: 502 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!deleteRemote(id)) {
    return NextResponse.json(
      { ok: false, error: 'Remote tidak ditemukan atau remote bawaan tidak bisa dihapus' },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true });
}
