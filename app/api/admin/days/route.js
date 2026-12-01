import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdmin } from '@/lib/auth';
import { allDates } from '@/lib/dates';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const { data, error } = await supabaseAdmin().from('days').select('*').order('date');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ days: data });
}

export async function PUT(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || !allDates().includes(body.date)) {
    return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 });
  }
  const row = {
    date: body.date,
    title: String(body.title || ''),
    message: String(body.message || ''),
    photos: Array.isArray(body.photos) ? body.photos.filter(Boolean).map(String) : [],
    videos: Array.isArray(body.videos) ? body.videos.map((v) => String(v).trim()).filter(Boolean) : [],
    video_url: null,
    music_url: body.music_url ? String(body.music_url) : null,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabaseAdmin()
    .from('days')
    .upsert(row, { onConflict: 'date' })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ day: data });
}
