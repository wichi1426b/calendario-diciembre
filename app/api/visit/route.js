import { NextResponse } from 'next/server';
import { validToken, isAdmin } from '@/lib/auth';
import { addVisit } from '@/lib/visits';

// La página de ella avisa cuando entra. Si quien entra tiene tu sesión del panel,
// eres tú probando: no se registra.
export async function POST(req) {
  const { token } = await req.json().catch(() => ({}));
  if (!validToken(token)) return NextResponse.json({ ok: false }, { status: 404 });
  if (await isAdmin()) return NextResponse.json({ ok: true, skipped: 'admin' });
  try {
    await addVisit({ type: 'enter', ua: req.headers.get('user-agent') || '' });
  } catch {}
  return NextResponse.json({ ok: true });
}
