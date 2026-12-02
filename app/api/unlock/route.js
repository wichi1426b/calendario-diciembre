import { NextResponse } from 'next/server';
import { validToken } from '@/lib/auth';
import { unlockDay } from '@/lib/calendar';

export const dynamic = 'force-dynamic';

// Ella escribe la contraseña de un día especial. Si es correcta, recibe el contenido.
// Una pequeña pausa en los intentos fallidos evita que alguien pruebe miles de claves.
export async function POST(req) {
  const { token, date, password } = await req.json().catch(() => ({}));
  if (!validToken(token) || typeof date !== 'string') {
    return NextResponse.json({ ok: false }, { status: 404 });
  }
  const res = await unlockDay(date, String(password || '').slice(0, 200));
  if (!res.ok) {
    await new Promise((r) => setTimeout(r, 700));
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  return NextResponse.json(res, { headers: { 'Cache-Control': 'no-store' } });
}
