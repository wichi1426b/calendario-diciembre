import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { allDates } from '@/lib/dates';
import { saveDayExtras, dayExtras } from '@/lib/settings';

export const dynamic = 'force-dynamic';

// Guarda los extras de un día: mensaje secreto y contraseña.
export async function PUT(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || !allDates().includes(body.date)) {
    return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 });
  }
  if (body.pass_on && !String(body.password || '').trim()) {
    return NextResponse.json({ error: 'Escribe la contraseña antes de activar el día con contraseña' }, { status: 400 });
  }
  try {
    const settings = await saveDayExtras(body.date, body);
    return NextResponse.json({ extras: dayExtras(settings, body.date) });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
