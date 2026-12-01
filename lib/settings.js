import 'server-only';
import { supabaseAdmin, BUCKET } from './supabaseAdmin';

// Ajustes generales del calendario (por ahora: la música de fondo).
// Se guardan como un archivo JSON privado dentro de la carpeta de Supabase,
// así no hace falta crear otra tabla.
const PATH = 'config/settings.json';
const DEFAULTS = { bg_music_url: '' };

export async function getSettings() {
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).download(PATH);
  if (error || !data) return { ...DEFAULTS };
  try {
    return { ...DEFAULTS, ...JSON.parse(await data.text()) };
  } catch {
    return { ...DEFAULTS };
  }
}

export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  const body = new Blob([JSON.stringify(next)], { type: 'application/json' });
  const { error } = await supabaseAdmin().storage.from(BUCKET)
    .upload(PATH, body, { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (error) throw new Error(error.message);
  return next;
}
