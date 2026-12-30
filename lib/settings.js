import 'server-only';
import { supabaseAdmin, BUCKET } from './supabaseAdmin';

// Ajustes del calendario: música de fondo, cuenta regresiva y los "extras" de cada día
// (mensaje secreto y contraseña). Se guardan como un JSON en una carpeta PRIVADA de
// Supabase: así las contraseñas y mensajes secretos no se pueden leer desde internet.
const PRIVATE_BUCKET = 'privado';
const PATH = 'settings.json';
const OLD_PUBLIC_PATH = 'config/settings.json'; // versión anterior (carpeta pública)

// closing: 🏁 cierre del calendario (enabled = programado, at = hora en ms, message = mensaje final,
//          memories: 'both' = ella también ve los recuerdos después, 'admin' = solo tú)
const CLOSING_DEFAULTS = { enabled: false, at: 0, message: '', memories: 'both' };
const DEFAULTS = { bg_music_url: '', countdown: false, days: {}, packs: {}, closing: CLOSING_DEFAULTS };

export const EXTRA_DEFAULTS = {
  secret_on: false,
  secret: '',
  secret_mode: 'hold', // 'hold' = mantener presionado, 'scratch' = raspar
  pass_on: false,
  password: '',
  hint: '',
  gift_on: false,  // regalo de stickers este día
  gift_pack: '',   // id del paquete que se regala
  notify_at: 0,    // 📣 cuándo le pediste avisarle de este día (0 = sin aviso)
};

let bucketReady = false;
async function ensureBucket(sb) {
  if (bucketReady) return;
  const { error } = await sb.storage.createBucket(PRIVATE_BUCKET, { public: false });
  if (error && !/exist/i.test(error.message)) throw new Error(error.message);
  bucketReady = true;
}

// Lee un JSON SIEMPRE fresco (sin copias en caché: cada lectura lleva un número distinto).
// Distingue "no existe" (devuelve { missing: true }) de "falló la lectura" (lanza error):
// así un error momentáneo de Supabase NUNCA se confunde con "no hay ajustes" y no se borra nada.
async function readFresh(bucket, path) {
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${bucket}/${path}?v=${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${key}`, apikey: key }, cache: 'no-store' });
  if (res.ok) {
    const text = await res.text();
    try { return { data: JSON.parse(text) }; } catch { throw new Error('El archivo de ajustes está dañado'); }
  }
  const body = await res.text().catch(() => '');
  if (res.status === 404 || /not.?found|does not exist/i.test(body)) return { missing: true };
  throw new Error(`No se pudieron leer los ajustes (${res.status})`);
}

// strict = true: para GUARDAR. Si la lectura falla, se detiene (no escribe encima con datos vacíos).
// strict = false: para MOSTRAR. Si falla, usa valores por defecto (solo lectura, no borra nada).
export async function getSettings(strict = false) {
  let data = {};
  try {
    const cur = await readFresh(PRIVATE_BUCKET, PATH);
    if (cur.missing) {
      const old = await readFresh(BUCKET, OLD_PUBLIC_PATH);
      data = old.missing ? {} : old.data;
    } else {
      data = cur.data;
    }
  } catch (err) {
    if (strict) throw err;
  }
  return { ...DEFAULTS, ...data, days: { ...(data.days || {}) }, packs: { ...(data.packs || {}) }, closing: { ...CLOSING_DEFAULTS, ...(data.closing || {}) } };
}

// Lectura/escritura genérica de archivos JSON en la carpeta privada (la usa también el registro de visitas)
export async function readPrivateJson(path, { strict = false } = {}) {
  try {
    const r = await readFresh(PRIVATE_BUCKET, path);
    return r.missing ? null : r.data;
  } catch (err) {
    if (strict) throw err;
    return null;
  }
}

async function upload(path, obj) {
  const sb = supabaseAdmin();
  await ensureBucket(sb);
  const body = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const { error } = await sb.storage.from(PRIVATE_BUCKET)
    .upload(path, body, { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (error) throw new Error(error.message);
}

export async function writePrivateJson(path, obj) {
  await upload(path, obj);
}

// Los cambios de ajustes se hacen de a uno (en fila), nunca dos a la vez:
// así un guardado no pisa al otro.
let queue = Promise.resolve();
function inLine(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

// Lee lo último, aplica SOLO el cambio pedido y guarda. Luego confirma que quedó guardado.
function update(change) {
  return inLine(async () => {
    const cur = await getSettings(true);
    const next = change(cur);
    await upload(PATH, next);
    const check = await getSettings(true);
    if (JSON.stringify(check) !== JSON.stringify({ ...DEFAULTS, ...next, days: { ...(next.days || {}) }, packs: { ...(next.packs || {}) } })) {
      await upload(PATH, next); // reintento si no se reflejó
    }
    // Borra la copia vieja que estaba en la carpeta pública (si existía)
    await supabaseAdmin().storage.from(BUCKET).remove([OLD_PUBLIC_PATH]).catch(() => {});
    return next;
  });
}

export async function saveSettings(patch) {
  return update((cur) => ({ ...cur, ...patch, days: cur.days, packs: cur.packs }));
}

export async function saveDayExtras(date, extras) {
  const clean = { ...EXTRA_DEFAULTS };
  for (const k of Object.keys(EXTRA_DEFAULTS)) {
    if (k in extras) {
      const t = typeof EXTRA_DEFAULTS[k];
      clean[k] = t === 'boolean' ? Boolean(extras[k]) : t === 'number' ? (Number(extras[k]) || 0) : String(extras[k] ?? '');
    }
  }
  if (!['hold', 'scratch'].includes(clean.secret_mode)) clean.secret_mode = 'hold';
  return update((cur) => ({ ...cur, days: { ...cur.days, [date]: clean } }));
}

// Biblioteca de paquetes de stickers. Se limpia y valida antes de guardar.
const cleanUrl = (u) => (/^https?:\/\/[^\s"'<>]+$/.test(String(u || '')) ? String(u) : '');

export async function savePacks(packs) {
  const clean = {};
  for (const [id, p] of Object.entries(packs || {}).slice(0, 50)) {
    if (!/^[\w-]{1,40}$/.test(id)) continue;
    clean[id] = {
      id,
      name: String(p?.name || 'Paquete').slice(0, 60),
      tray: cleanUrl(p?.tray),
      // 🔗 Paquete como link (por ejemplo Sticker.ly). Solo se aceptan links https.
      useLink: Boolean(p?.useLink),
      // 🔒 Si la página del link pide contraseña (por ejemplo getstickerpack), cuál es
      linkLocked: Boolean(p?.linkLocked),
      linkPassword: String(p?.linkPassword || '').slice(0, 100),
      link: /^https:\/\/[^\s"'<>]{4,500}$/.test(String(p?.link || '').trim()) ? String(p.link).trim() : '',
      stickers: (Array.isArray(p?.stickers) ? p.stickers : []).slice(0, 30).map((st) => ({
        id: String(st?.id || '').slice(0, 40),
        orig: cleanUrl(st?.orig),
        url: cleanUrl(st?.url),
        anim: Boolean(st?.anim),
        nobg: Boolean(st?.nobg),
      })).filter((st) => st.url),
    };
  }
  return update((cur) => ({ ...cur, packs: clean }));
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

export function cleanClosing(c = {}) {
  return {
    enabled: Boolean(c.enabled),
    at: Math.max(0, Number(c.at) || 0),
    message: String(c.message || '').slice(0, 8000),
    memories: c.memories === 'admin' ? 'admin' : 'both',
  };
}
