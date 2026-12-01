import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { activeRemote, clientFor } from '@/server/remotes/RemoteStore';

/**
 * Kirim prompt ke sesi OpenCode tanpa menunggu putaran selesai (prompt
 * OpenCode bersifat async). Browser mengikuti kemajuan putaran lewat
 * GET /api/opencode/messages. Base URL dan password OpenCode tetap
 * rahasia server.
 */
export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let body: { prompt?: unknown; sessionId?: unknown; files?: unknown; directory?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Body bukan JSON valid' }, { status: 400 });
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const files: { uri: string; name: string }[] = [];
  if (Array.isArray(body.files)) {
    // Tanpa batas ukuran/jumlah lampiran (keputusan fahmy) — satu-satunya
    // syarat: uri harus data URI; penolakan ukuran datang dari server tujuan.
    for (const f of body.files) {
      const file = (f ?? {}) as Record<string, unknown>;
      const uri = typeof file.uri === 'string' ? file.uri : '';
      if (!uri.startsWith('data:')) {
        return NextResponse.json({ ok: false, error: 'Lampiran tidak valid' }, { status: 400 });
      }
      files.push({ uri, name: typeof file.name === 'string' ? file.name.slice(0, 200) : 'lampiran' });
    }
  }
  if (!prompt && files.length === 0) {
    return NextResponse.json({ ok: false, error: 'Prompt kosong' }, { status: 400 });
  }
  const sessionId =
    typeof body.sessionId === 'string' && body.sessionId.startsWith('ses_') ? body.sessionId : null;
  // Tanpa sesi, folder pilihan user menentukan tempat sesi lahir —
  // bukan folder default server.
  const directory =
    !sessionId && typeof body.directory === 'string' && body.directory.startsWith('/') && body.directory.length <= 500
      ? body.directory
      : undefined;

  const client = clientFor(activeRemote(req));

  try {
    const id = await client.prompt(sessionId, prompt || 'Lihat lampiran berikut.', files, directory);
    return NextResponse.json({ ok: true, sessionId: id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengirim prompt';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
