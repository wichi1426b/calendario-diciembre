import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { makeSticker } from '@/lib/stickers';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Convierte un GIF en sticker animado, o crea el ícono del paquete. Solo con tu sesión del panel.
export async function POST(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const { url, kind = 'animated' } = await req.json().catch(() => ({}));
  if (!['animated', 'tray'].includes(kind)) return NextResponse.json({ error: 'Tipo inválido' }, { status: 400 });
  try {
    return NextResponse.json(await makeSticker(url, kind));
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
