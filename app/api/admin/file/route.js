import { NextResponse } from 'next/server';
import { supabaseAdmin, BUCKET } from '@/lib/supabaseAdmin';
import { isAdmin } from '@/lib/auth';

// Borra de Supabase un archivo que ya no se usa (foto, video o música).
// Solo toca archivos de nuestra carpeta; los links de YouTube se ignoran.
export async function DELETE(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const { url } = await req.json().catch(() => ({}));
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = String(url || '').indexOf(marker);
  if (i === -1) return NextResponse.json({ ok: true, skipped: true });

  const path = decodeURIComponent(String(url).slice(i + marker.length).split('#')[0].split('?')[0]);
  if (!/^(?:[0-9-]+|fondo|general|packs)\/[\w-]+\.[a-z0-9]+$/i.test(path)) {
    return NextResponse.json({ ok: true, skipped: true });
  }
  const { error } = await supabaseAdmin().storage.from(BUCKET).remove([path]);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
