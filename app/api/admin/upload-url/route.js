import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin, BUCKET } from '@/lib/supabaseAdmin';
import { isAdmin } from '@/lib/auth';

const ALLOWED = new Set([
  'jpg', 'jpeg', 'png', 'webp', 'gif',
  'mp4', 'm4v', 'mov', 'webm',
  'mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus',
]);

// Entrega un permiso firmado para que el navegador suba la foto/video/música
// directo a Supabase (así no hay límite de tamaño de Vercel).
export async function POST(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const { filename = 'archivo', date = 'general' } = await req.json().catch(() => ({}));
  const ext = (String(filename).split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // Solo se aceptan fotos, GIF, stickers, videos y audio. Nada de archivos que puedan ejecutar código
  // (por ejemplo .html, .svg, .js o .exe).
  if (!ALLOWED.has(ext)) {
    return NextResponse.json({ error: `Ese tipo de archivo (.${ext || '?'}) no está permitido. Usa fotos (JPG, PNG, WebP), GIF, videos (MP4, MOV, WebM) o audio (MP3, M4A, WAV, OGG).` }, { status: 400 });
  }
  const folder = date === 'fondo' || date === 'packs' ? date : String(date).replace(/[^0-9-]/g, '') || 'general';
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;

  const sb = supabaseAdmin();
  const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(path);
  return NextResponse.json({ path: data.path, token: data.token, publicUrl: pub.publicUrl });
}
