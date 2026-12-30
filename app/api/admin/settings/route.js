import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { getSettings, saveSettings, cleanClosing } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  return NextResponse.json(await getSettings());
}

export async function PUT(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const patch = {};
  if ('bg_music_url' in body) {
    const url = String(body.bg_music_url || '').trim();
    if (url && !/^https?:\/\//i.test(url)) {
      return NextResponse.json({ error: 'El link debe empezar con http:// o https://' }, { status: 400 });
    }
    if (/youtu\.?be/i.test(url)) {
      return NextResponse.json({ error: 'YouTube no sirve como música de fondo. Sube el mp3 o usa un link directo a un .mp3' }, { status: 400 });
    }
    patch.bg_music_url = url;
  }
  if ('countdown' in body) patch.countdown = Boolean(body.countdown);
  if ('closing' in body) patch.closing = cleanClosing(body.closing);
  try {
    return NextResponse.json(await saveSettings(patch));
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
