import { notFound } from 'next/navigation';
import { getCalendar } from '@/lib/calendar';
import { isAdmin, validToken } from '@/lib/auth';
import Calendar from './Calendar';

export const dynamic = 'force-dynamic';

export default async function CalendarPage({ params, searchParams }) {
  const { token } = await params;
  const sp = await searchParams;
  if (!validToken(token)) notFound();

  const admin = await isAdmin();
  const preview = sp?.preview === '1' && admin;
  const initial = await getCalendar({ preview, admin });
  // ?cierre=1 (solo tú): ver cómo queda la pantalla de cierre antes de la hora
  const forceClosing = sp?.cierre === '1' && admin;
  return <Calendar token={token} initial={initial} forceClosing={forceClosing} />;
}
