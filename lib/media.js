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
  size: 'l',    // 'l' grande (todo el ancho), 'm' mediano (se ve uno y medio), 's' pequeño (se ven 2 o 3)
  fit: 'natural', // 'natural' completo con su forma original, 'cover' recortado para llenar el cuadro
};

export const PHOTO_DEFAULTS = {
  dl: false,    // ella puede descargarla
  wa: false,    // botón "Usar en WhatsApp" (compartir como sticker / GIF)
  size: 'm',    // 's' pequeño (3 por fila), 'm' mediano (2 por fila), 'l' grande (todo el ancho)
  fit: 'auto',  // 'natural' completa con su forma original, 'cover' recortada al cuadro,
                // 'auto' = fotos recortadas y GIFs completos
  stk: '',      // nombre del archivo sticker (512x512 WebP) que se preparó para WhatsApp
};

export const PHOTO_SIZES = { s: 'Pequeño', m: 'Mediano', l: 'Grande' };

export const isGifUrl = (src) => /\.gif$/i.test(String(src || '').split('#')[0].split('?')[0]);

// Ajuste real: 'natural' (completa, forma original) o 'cover' (recortada al cuadro).
// En "automático", las fotos se recortan y los GIFs se ven completos.
export function effectiveFit(src, fit) {
  if (fit === 'natural' || fit === 'contain') return 'natural';
  if (fit === 'cover') return 'cover';
  return isGifUrl(src) ? 'natural' : 'cover';
}

// Link del sticker que está en la misma carpeta que la imagen original
export function stickerUrl(src, stk) {
  if (!stk) return '';
  return src.split('#')[0].replace(/[^/]+$/, stk);
}

export function parseMedia(url, defaults = {}) {
  const s = String(url || '');
  const i = s.indexOf('#');
  const src = i < 0 ? s : s.slice(0, i);
  const opts = { ...defaults };
  if (i >= 0) {
    new URLSearchParams(s.slice(i + 1)).forEach((v, k) => {
      if (!(k in defaults)) return;
      opts[k] = typeof defaults[k] === 'boolean' ? v === '1' : v;
    });
  }
  return { src, opts };
}

export function buildMedia(src, opts, defaults = {}) {
  // Solo guarda lo que es distinto de lo normal, para que el link quede corto
  const q = Object.keys(defaults)
    .filter((k) => (typeof defaults[k] === 'boolean' ? Boolean(opts[k]) !== defaults[k] : opts[k] && opts[k] !== defaults[k]))
    .map((k) => (typeof defaults[k] === 'boolean' ? `${k}=${opts[k] ? 1 : 0}` : `${k}=${encodeURIComponent(opts[k])}`))
    .join('&');
  return q ? `${src}#${q}` : src;
}

// Link que fuerza la descarga (en vez de abrir el archivo) para archivos de Supabase
export function downloadUrl(src, name) {
  if (!src.includes('/storage/v1/object/public/')) return src;
  return `${src}${src.includes('?') ? '&' : '?'}download=${encodeURIComponent(name)}`;
}
