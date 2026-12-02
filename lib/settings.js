import 'server-only';
import { supabaseAdmin, BUCKET } from './supabaseAdmin';

// Ajustes del calendario: música de fondo, cuenta regresiva y los "extras" de cada día
// (mensaje secreto y contraseña). Se guardan como un JSON en una carpeta PRIVADA de
// Supabase: así las contraseñas y mensajes secretos no se pueden leer desde internet.
const PRIVATE_BUCKET = 'privado';
const PATH = 'settings.json';
const OLD_PUBLIC_PATH = 'config/settings.json'; // versión anterior (carpeta pública)

const DEFAULTS = { bg_music_url: '', countdown: false, days: {} };

export const EXTRA_DEFAULTS = {
  secret_on: false,
  secret: '',
  secret_mode: 'hold', // 'hold' = mantener presionado, 'scratch' = raspar
  pass_on: false,
  password: '',
  hint: '',
};

let bucketReady = false;
async function ensureBucket(sb) {
  if (bucketReady) return;
  const { error } = await sb.storage.createBucket(PRIVATE_BUCKET, { public: false });
  if (error && !/exist/i.test(error.message)) throw new Error(error.message);
  bucketReady = true;
}

async function readJson(sb, bucket, path) {
  const { data, error } = await sb.storage.from(bucket).download(path);
  if (error || !data) return null;
  try { return JSON.parse(await data.text()); } catch { return null; }
}

export async function getSettings() {
  const sb = supabaseAdmin();
  const data = (await readJson(sb, PRIVATE_BUCKET, PATH)) || (await readJson(sb, BUCKET, OLD_PUBLIC_PATH)) || {};
  return { ...DEFAULTS, ...data, days: { ...(data.days || {}) } };
}

// Lectura/escritura genérica de archivos JSON en la carpeta privada (la usa también el registro de visitas)
export async function readPrivateJson(path) {
  return readJson(supabaseAdmin(), PRIVATE_BUCKET, path);
}

export async function writePrivateJson(path, obj) {
  const sb = supabaseAdmin();
  await ensureBucket(sb);
  const body = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const { error } = await sb.storage.from(PRIVATE_BUCKET)
    .upload(path, body, { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (error) throw new Error(error.message);
}

async function writeSettings(next) {
  const sb = supabaseAdmin();
  await ensureBucket(sb);
  const body = new Blob([JSON.stringify(next)], { type: 'application/json' });
  const { error } = await sb.storage.from(PRIVATE_BUCKET)
    .upload(PATH, body, { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (error) throw new Error(error.message);
  // Borra la copia vieja que estaba en la carpeta pública (si existía)
  await sb.storage.from(BUCKET).remove([OLD_PUBLIC_PATH]).catch(() => {});
  return next;
}

export async function saveSettings(patch) {
  const cur = await getSettings();
  return writeSettings({ ...cur, ...patch, days: cur.days });
}

export async function saveDayExtras(date, extras) {
  const cur = await getSettings();
  const clean = { ...EXTRA_DEFAULTS };
  for (const k of Object.keys(EXTRA_DEFAULTS)) {
    if (k in extras) clean[k] = typeof EXTRA_DEFAULTS[k] === 'boolean' ? Boolean(extras[k]) : String(extras[k] ?? '');
  }
  if (!['hold', 'scratch'].includes(clean.secret_mode)) clean.secret_mode = 'hold';
  return writeSettings({ ...cur, days: { ...cur.days, [date]: clean } });
}

export function dayExtras(settings, date) {
  return { ...EXTRA_DEFAULTS, ...(settings.days?.[date] || {}) };
}

// Compara contraseñas sin importar mayúsculas, tildes ni espacios de más
export function samePassword(a, b) {
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
  return norm(a) !== '' && norm(a) === norm(b);
}
