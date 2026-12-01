import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { getSettings, saveSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  return NextResponse.json(await getSettings());
}

export async function PUT(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const url = String(body.bg_music_url || '').trim();
  if (url && !/^https?:\/\//i.test(url)) {
    return NextResponse.json({ error: 'El link debe empezar con http:// o https://' }, { status: 400 });
  }
  if (/youtu\.?be/i.test(url)) {
    return NextResponse.json({ error: 'YouTube no sirve como música de fondo. Sube el mp3 o usa un link directo a un .mp3' }, { status: 400 });
  }
  try {
    return NextResponse.json(await saveSettings({ bg_music_url: url }));
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
