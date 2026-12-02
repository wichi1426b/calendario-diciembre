import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { savePacks } from '@/lib/settings';

export const dynamic = 'force-dynamic';

// Guarda tu biblioteca de paquetes de stickers (carpeta privada). Solo con tu sesión del panel.
export async function PUT(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body.packs !== 'object') return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  try {
    const settings = await savePacks(body.packs);
    return NextResponse.json({ packs: settings.packs });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
