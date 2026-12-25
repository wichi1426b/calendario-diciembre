import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { validToken, isAdmin } from '@/lib/auth';
import { todayBolivia } from '@/lib/dates';
import { addVisit } from '@/lib/visits';

// Marca que ella abrió un día (para que tú veas 👀 en el panel) y lo anota en el registro de visitas.
// Si quien lo abre tiene tu sesión del panel, eres tú probando: no se cuenta.
export async function POST(req) {
  const { token, date } = await req.json().catch(() => ({}));
  if (!validToken(token) || typeof date !== 'string' || date > todayBolivia()) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (await isAdmin()) return NextResponse.json({ ok: true, skipped: 'admin' });

  await Promise.all([
    supabaseAdmin()
      .from('days')
      .update({ opened_at: new Date().toISOString() }) // última vez que ella lo abrió
      .eq('date', date),
    addVisit({ type: 'open', date, ua: req.headers.get('user-agent') || '' }).catch(() => {}),
  ]);
  return NextResponse.json({ ok: true });
}
