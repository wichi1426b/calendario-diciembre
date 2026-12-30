import { NextResponse } from 'next/server';
import { getCalendar } from '@/lib/calendar';
import { isAdmin, validToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  if (!validToken(searchParams.get('token'))) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 404 });
  }
  const admin = await isAdmin();
  const preview = searchParams.get('preview') === '1' && admin;
  const cal = await getCalendar({ preview, admin });
  return NextResponse.json(cal, { headers: { 'Cache-Control': 'no-store' } });
}
