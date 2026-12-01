import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { validToken } from '@/lib/auth';
import { todayBolivia } from '@/lib/dates';

// Marca que ella abrió un día (para que tú veas "Visto ✓" en el panel).
export async function POST(req) {
  const { token, date } = await req.json().catch(() => ({}));
  if (!validToken(token) || typeof date !== 'string' || date > todayBolivia()) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  await supabaseAdmin()
    .from('days')
    .update({ opened_at: new Date().toISOString() })
    .eq('date', date)
    .is('opened_at', null);
  return NextResponse.json({ ok: true });
}
