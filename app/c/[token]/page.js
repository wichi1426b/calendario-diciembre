import { notFound } from 'next/navigation';
import { getCalendar } from '@/lib/calendar';
import { isAdmin, validToken } from '@/lib/auth';
import Calendar from './Calendar';

export const dynamic = 'force-dynamic';

export default async function CalendarPage({ params, searchParams }) {
  const { token } = await params;
  const sp = await searchParams;
  if (!validToken(token)) notFound();

  const preview = sp?.preview === '1' && (await isAdmin());
  const initial = await getCalendar({ preview });
  return <Calendar token={token} initial={initial} />;
}
