import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { getVisits, clearVisits } from '@/lib/visits';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

// Solo tú (con la sesión del panel) puedes ver o borrar el registro de visitas.
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  return NextResponse.json({ visits: await getVisits() }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  // Borra el registro y también las marcas 👀 de "lo vio" de todos los días
  await Promise.all([
    clearVisits(),
    supabaseAdmin().from('days').update({ opened_at: null }).not('opened_at', 'is', null),
  ]);
  return NextResponse.json({ ok: true });
}
