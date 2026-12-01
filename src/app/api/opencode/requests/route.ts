import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isAuthenticated } from '@/lib/auth';
import { activeRemote, clientFor } from '@/server/remotes/RemoteStore';

/**
 * Request yang menunggu jawaban user untuk satu sesi: form (termasuk
 * pertanyaan tool `question`) dan permission tool. Tanpa membaca ini,
 * putaran agent terlihat "nyangkut" — agent menunggu jawaban yang tidak
 * pernah bisa diberikan dari web.
 *
 * GET    ?sessionId=  -> { forms, permissions } milik sesi itu
 * POST   { action: 'form-reply', sessionId, formId, answer }
 *        { action: 'form-dismiss', sessionId, formId }
 *        { action: 'permission-reply', sessionId, requestId, decision }
 */
export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const sessionId = req.nextUrl.searchParams.get('sessionId') ?? '';
  if (!sessionId.startsWith('ses_')) {
    return NextResponse.json({ ok: false, error: 'sessionId tidak valid' }, { status: 400 });
  }
  const client = clientFor(activeRemote(req));
  try {
    const sessions = await client.listSessions();
    const directory = sessions.find((s) => s.id === sessionId)?.directory;
    const [forms, permissions] = await Promise.all([
      client.listForms(directory),
      client.listPermissions(directory),
    ]);
    const mine = (sid: string) => sid === sessionId || sid === 'global';
    return NextResponse.json({
      ok: true,
      forms: forms.filter((f) => mine(f.sessionID)),
      permissions: permissions.filter((p) => mine(p.sessionID)),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membaca request menunggu';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as {
    action?: string;
    sessionId?: string;
    formId?: string;
    requestId?: string;
    answer?: Record<string, unknown>;
    decision?: string;
  } | null;
  const sessionId = body?.sessionId ?? '';
  if (!sessionId.startsWith('ses_')) {
    return NextResponse.json({ ok: false, error: 'sessionId tidak valid' }, { status: 400 });
  }
  const client = clientFor(activeRemote(req));
  try {
    if (body?.action === 'form-reply' && body.formId && body.answer) {
      await client.replyForm(sessionId, body.formId, body.answer);
    } else if (body?.action === 'form-dismiss' && body.formId) {
      await client.dismissForm(sessionId, body.formId);
    } else if (
      body?.action === 'permission-reply' &&
      body.requestId &&
      (body.decision === 'once' || body.decision === 'always' || body.decision === 'reject')
    ) {
      await client.replyPermission(sessionId, body.requestId, body.decision);
    } else {
      return NextResponse.json({ ok: false, error: 'Aksi tidak dikenal' }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menjawab request';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
