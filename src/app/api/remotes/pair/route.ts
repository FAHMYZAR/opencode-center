import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { OpenCodeClient } from '@/server/opencode/OpenCodeClient';
import { addRemote, redeemPairLink, toPublic } from '@/server/remotes/RemoteStore';

/**
 * Tambah remote lewat link pairing `opencode pair`: link ditukar jadi
 * token sesi di server target, koneksi dites, lalu remote disimpan
 * dengan auth jenis "pair" (token dipakai sebagai password Basic).
 */
export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { link?: string } | null;
  const link = (body?.link ?? '').trim();
  if (!link) {
    return NextResponse.json({ ok: false, error: 'Link pairing kosong' }, { status: 400 });
  }
  try {
    const { baseUrl, token } = await redeemPairLink(link);
    const info = await new OpenCodeClient({ baseUrl, password: token }).info();
    const remote = addRemote({
      name: info.hostname,
      baseUrl,
      authKind: 'pair',
      secret: token,
    });
    return NextResponse.json({ ok: true, remote: toPublic(remote) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Pairing gagal';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
