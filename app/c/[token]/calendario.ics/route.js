import { validToken } from '@/lib/auth';
import { START, allDates } from '@/lib/dates';

// Archivo de calendario (.ics) para que ella guarde un recordatorio diario
// en el calendario de su celular (iPhone, Android, Google, Outlook...).
// Es UN evento que se repite cada día, así funciona en todos los celulares.

const HOUR_BOLIVIA = 9; // hora del aviso (9:00 am en Bolivia, UTC-4 todo el año)

function esc(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export async function GET(req, { params }) {
  const { token } = await params;
  if (!validToken(token)) return new Response('No encontrado', { status: 404 });

  const origin = new URL(req.url).origin;
  const link = `${origin}/c/${token}`;
  const ymd = START.replace(/-/g, '');
  const hh = String(HOUR_BOLIVIA + 4).padStart(2, '0'); // a hora UTC
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nuestro Diciembre//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Nuestro Diciembre 💌',
    'BEGIN:VEVENT',
    `UID:nuestro-diciembre-${token.slice(0, 8)}@calendario`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${ymd}T${hh}0000Z`,
    `DTEND:${ymd}T${hh}1500Z`,
    `RRULE:FREQ=DAILY;COUNT=${allDates().length}`,
    `SUMMARY:${esc('💌 Tu sorpresa de hoy te espera')}`,
    `DESCRIPTION:${esc(`Hay un mensaje nuevo para ti en nuestro calendario ❤️\n\nÁbrelo aquí: ${link}`)}`,
    `URL:${link}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc('💌 Ya puedes abrir la sorpresa de hoy')}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return new Response(lines.join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="nuestro-diciembre.ics"',
      'Cache-Control': 'no-store',
    },
  });
}
