import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { supabaseAdmin, BUCKET } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

// Videos subidos aparte (carpeta "general"), listos para agregarlos a un día desde el panel.
// Solo tú (con la sesión del panel) puedes verlos.
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const sb = supabaseAdmin();
  const { data, error } = await sb.storage.from(BUCKET).list('general', { limit: 200, sortBy: { column: 'created_at', order: 'desc' } });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const videos = (data || [])
    .filter((f) => f.id && /\.(mp4|m4v|mov|webm)$/i.test(f.name))
    .map((f) => ({
      name: f.name,
      url: sb.storage.from(BUCKET).getPublicUrl(`general/${f.name}`).data.publicUrl,
      mb: Math.round(((f.metadata?.size || 0) / 1048576) * 10) / 10,
      created: f.created_at,
    }));
  return NextResponse.json({ videos }, { headers: { 'Cache-Control': 'no-store' } });
}
