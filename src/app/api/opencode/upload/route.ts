import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { isAuthenticated } from '@/lib/auth';
import { activeRemote, clientFor, BUILTIN_REMOTE_ID } from '@/server/remotes/RemoteStore';

/**
 * Unggah berkas besar ke disk server (folder `.ocku-uploads/` di dalam
 * direktori sesi), supaya agent bisa membacanya dari disk — jalan keluar
 * dari batas lampiran inline OpenCode (20971520 byte per berkas).
 *
 * Hanya untuk remote bawaan: dashboard dan OpenCode berjalan di mesin
 * yang sama. Remote pairing berada di mesin lain yang disknya tidak
 * bisa ditulis dari sini, jadi route ini menolaknya.
 */
export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const remote = activeRemote(req);
  if (remote.id !== BUILTIN_REMOTE_ID) {
    return NextResponse.json(
      { ok: false, error: 'Unggah file besar hanya tersedia untuk remote lokal.' },
      { status: 400 }
    );
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: 'Berkas tidak ditemukan' }, { status: 400 });
  }
  const rawSession = form?.get('sessionId');
  let sessionId = typeof rawSession === 'string' && rawSession.startsWith('ses_') ? rawSession : null;
  // Tanpa sesi, sesi dibuat di folder pilihan user (dari pemilih
  // folder), bukan folder default server.
  const rawDir = form?.get('directory');
  const directory =
    typeof rawDir === 'string' && rawDir.startsWith('/') && rawDir.length <= 500 ? rawDir : undefined;

  const client = clientFor(remote);
  try {
    if (!sessionId) sessionId = await client.createSession(directory);
    const sessions = await client.listSessions();
    const sessionDir = sessions.find((s) => s.id === sessionId)?.directory;
    if (!sessionDir) throw new Error('Direktori sesi tidak ditemukan di server');

    const safeName = path.basename(file.name || 'lampiran').replace(/[^\w.\-]+/g, '_');
    const dir = path.join(sessionDir, '.ocku-uploads');
    await mkdir(dir, { recursive: true });
    const fullPath = path.join(dir, `${Date.now()}-${safeName}`);
    await writeFile(fullPath, Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ ok: true, sessionId, path: fullPath, name: file.name, size: file.size });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengunggah berkas';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
