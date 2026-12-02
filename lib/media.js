// Opciones de cada foto o video, guardadas junto al link del archivo
// (después de un "#", que el navegador ignora al descargar el archivo).
// Ejemplo:  https://.../video.mp4#auto=1&loop=1&keep=0&sound=1&dl=1
// Así no hace falta cambiar la base de datos.

export const VIDEO_DEFAULTS = {
  auto: false,  // arranca solo al abrir el día
  loop: false,  // se repite hasta que ella cierre el día
  keep: false,  // la música (fondo o del día) sigue sonando mientras corre
  sound: true,  // el video se escucha (si es false, corre en silencio)
  dl: false,    // ella puede descargarlo
};

export const PHOTO_DEFAULTS = { dl: false };

export function parseMedia(url, defaults = {}) {
  const s = String(url || '');
  const i = s.indexOf('#');
  const src = i < 0 ? s : s.slice(0, i);
  const opts = { ...defaults };
  if (i >= 0) {
    new URLSearchParams(s.slice(i + 1)).forEach((v, k) => {
      if (k in defaults) opts[k] = v === '1';
    });
  }
  return { src, opts };
}

export function buildMedia(src, opts, defaults = {}) {
  // Solo guarda lo que es distinto de lo normal, para que el link quede corto
  const q = Object.keys(defaults)
    .filter((k) => Boolean(opts[k]) !== Boolean(defaults[k]))
    .map((k) => `${k}=${opts[k] ? 1 : 0}`)
    .join('&');
  return q ? `${src}#${q}` : src;
}

// Link que fuerza la descarga (en vez de abrir el archivo) para archivos de Supabase
export function downloadUrl(src, name) {
  if (!src.includes('/storage/v1/object/public/')) return src;
  return `${src}${src.includes('?') ? '&' : '?'}download=${encodeURIComponent(name)}`;
}
