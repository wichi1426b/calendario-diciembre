// Todas las fechas se manejan como texto "AAAA-MM-DD" en hora de Bolivia.
export const TZ = 'America/La_Paz';
export const START = '2026-12-01';
export const END = '2027-01-02';

// Fechas especiales (se marcan con color e ícono aunque estén bloqueadas).
export const SPECIALS = {
  '2026-12-08': { label: 'Inmaculada Concepción', emoji: '🕊️' },
  '2026-12-21': { label: 'Llega el verano', emoji: '☀️' },
  '2026-12-24': { label: 'Nochebuena', emoji: '⭐' },
  '2026-12-25': { label: 'Navidad', emoji: '🎄' },
  '2026-12-28': { label: 'Día de los Inocentes', emoji: '😜' },
  '2026-12-31': { label: 'Fin de año', emoji: '🥂' },
  '2027-01-01': { label: 'Año Nuevo', emoji: '🎆' },
  '2027-01-02': { label: 'Nuestro cierre', emoji: '💌' },
};

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function toUTC(d) {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

export function allDates() {
  const out = [];
  for (let t = toUTC(START); t <= toUTC(END); t += 86400000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

// "Hoy" según el servidor, en hora de Bolivia. El celular de ella no puede cambiarlo.
// Para probar, puedes poner FAKE_TODAY=2026-12-15 en .env.local
export function todayBolivia() {
  if (process.env.FAKE_TODAY) return process.env.FAKE_TODAY;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

export function daysBetween(from, to) {
  return Math.round((toUTC(to) - toUTC(from)) / 86400000);
}

export function dayNumber(d) {
  return Number(d.slice(8, 10));
}

export function prettyDate(d) {
  const dt = new Date(toUTC(d));
  return `${WEEKDAYS[dt.getUTCDay()]} ${dt.getUTCDate()} de ${MONTHS[dt.getUTCMonth()]}`;
}

export function shortMonth(d) {
  return MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3);
}

// Columna donde empieza el 1 de diciembre (semana de lunes a domingo).
export function startOffset() {
  return (new Date(toUTC(START)).getUTCDay() + 6) % 7;
}

// Mensaje automático de cuenta regresiva para un día.
export function countdownText(d) {
  const toXmas = daysBetween(d, '2026-12-25');
  const toNY = daysBetween(d, '2027-01-01');
  if (toXmas > 1) return `Faltan ${toXmas} días para Navidad 🎄`;
  if (toXmas === 1) return '¡Mañana es Navidad! 🎄';
  if (toNY > 1 && toXmas < 0) return `Faltan ${toNY} días para Año Nuevo 🎆`;
  if (toNY === 1) return '¡Mañana empieza el 2027! 🎆';
  return '';
}
