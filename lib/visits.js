import 'server-only';
import { readPrivateJson, writePrivateJson } from './settings';

// Registro de visitas de ella. Se guarda en la carpeta PRIVADA de Supabase:
// solo se puede leer desde tu panel (con tu contraseña).
// No se guarda la dirección IP ni la ubicación: solo fecha, tipo de dispositivo y qué abrió.
const PATH = 'visits.json';
const MAX = 600; // se guardan las últimas 600 acciones

// "📱 iPhone · Safari", "💻 Windows · Chrome", etc.
export function describeDevice(ua = '') {
  let device = 'Otro';
  let icon = '🌐';
  if (/iPhone/i.test(ua)) { device = 'iPhone'; icon = '📱'; }
  else if (/iPad/i.test(ua)) { device = 'iPad'; icon = '📱'; }
  else if (/Android/i.test(ua)) { device = /Mobile/i.test(ua) ? 'Android' : 'Tablet Android'; icon = '📱'; }
  else if (/Windows/i.test(ua)) { device = 'Windows'; icon = '💻'; }
  else if (/Macintosh|Mac OS X/i.test(ua)) { device = 'Mac'; icon = '💻'; }
  else if (/Linux/i.test(ua)) { device = 'Linux'; icon = '💻'; }

  let browser = 'Navegador';
  if (/WhatsApp/i.test(ua)) browser = 'WhatsApp';
  else if (/Instagram/i.test(ua)) browser = 'Instagram';
  else if (/FBAN|FBAV|FB_IAB/i.test(ua)) browser = 'Facebook';
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/EdgA?\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox';
  else if (/CriOS|Chrome/i.test(ua)) browser = 'Chrome';
  else if (/Safari/i.test(ua)) browser = 'Safari';

  return { icon, label: `${device} · ${browser}` };
}

export async function getVisits() {
  const data = await readPrivateJson(PATH);
  return Array.isArray(data) ? data : [];
}

export async function addVisit({ type, date = null, ua }) {
  // strict: si la lectura falla, no se escribe (así nunca se borra el registro por un error momentáneo)
  const data = await readPrivateJson(PATH, { strict: true });
  const list = Array.isArray(data) ? data : [];
  const dev = describeDevice(ua);
  const now = Date.now();
  // No repetir "entró" si el mismo dispositivo ya entró hace menos de 5 minutos (recargas de página)
  if (type === 'enter') {
    const recent = list.find((v) => v.type === 'enter' && v.device === dev.label && now - v.t < 5 * 60 * 1000);
    if (recent) return;
  }
  list.unshift({ t: now, type, date, device: dev.label, icon: dev.icon });
  await writePrivateJson(PATH, list.slice(0, MAX));
}

export async function clearVisits() {
  await writePrivateJson(PATH, []);
}
