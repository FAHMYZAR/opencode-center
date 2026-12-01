import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { activeRemote, clientFor } from '@/server/remotes/RemoteStore';

/**
 * Baca pesan mentah satu sesi OpenCode (terbaru dulu, per halaman).
 * Halaman pertama tanpa cursor (30 pesan); halaman yang lebih lama
 * lewat `cursor` dari respons sebelumnya. Dipakai halaman Work untuk
 * mengikuti putaran agent: bagian teks, panggilan tool, dan pesan
 * `idle` penanda putaran selesai.
 */
export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const sessionId = req.nextUrl.searchParams.get('sessionId') ?? '';
  if (!sessionId.startsWith('ses_')) {
    return NextResponse.json({ ok: false, error: 'sessionId tidak valid' }, { status: 400 });
  }
  const cursor = req.nextUrl.searchParams.get('cursor') ?? undefined;
  const limit = cursor ? 80 : 30;

  const client = clientFor(activeRemote(req));

  try {
    const page = await client.listMessagesPage(sessionId, { limit, cursor });
    const raw = page.messages;
    // Lampiran pesan user di server menyimpan data base64 utuh — jangan
    // ikut dikirim ke browser tiap polling; cukup nama + mime-nya.
    const messages = raw.map((entry) => {
      const m = (entry ?? {}) as Record<string, unknown>;
      if (m.type !== 'user' || !Array.isArray(m.files)) return entry;
      return {
        ...m,
        files: (m.files as Record<string, unknown>[]).map((f) => ({
          name: typeof f?.name === 'string' ? f.name : 'lampiran',
          mime: typeof f?.mime === 'string' ? f.mime : '',
        })),
      };
    });
    return NextResponse.json({ ok: true, messages, nextCursor: page.nextCursor });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membaca pesan';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
