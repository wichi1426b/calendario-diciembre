'use client';
import { supabaseBrowser } from '@/lib/supabaseBrowser';

// Funciones compartidas del panel para preparar y subir archivos
// (las usan los días y los paquetes de stickers).
const BUCKET = 'calendario';

// Guardados de ajustes, extras y paquetes: SIEMPRE de a uno, en fila.
// Si marcas varias cosas seguidas, cada guardado espera al anterior y ninguno pisa al otro.
let saveLine = Promise.resolve();
export function saveInLine(url, options) {
  const run = saveLine.then(() => fetch(url, options));
  saveLine = run.catch(() => {});
  return run;
}

export const isGif = (name) => /\.gif($|[?#])/i.test(String(name || ''));

export const MAX_MB = 50; // límite por archivo del plan gratis de Supabase

// Prepara las fotos antes de subirlas:
//  - las achica (máx. 1600 px) para que carguen rápido
//  - SIEMPRE las vuelve a guardar, lo que borra sus datos ocultos (EXIF): la ubicación GPS
//    de donde se tomó la foto, el modelo del celular, la fecha, etc.
// Las fotos con transparencia (PNG/WebP) siguen siendo PNG para no perder el fondo transparente.
// Los GIF no se tocan (se perdería la animación).
export async function compressImage(file) {
  const type = file.type || '';
  if (!type.startsWith('image/') || type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const MAX = 1600;
    const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    const keepAlpha = type === 'image/png' || type === 'image/webp';
    const outType = keepAlpha ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((r) => canvas.toBlob(r, outType, 0.85));
    if (!blob) throw new Error('No se pudo preparar la foto');
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + (keepAlpha ? '.png' : '.jpg'), { type: outType });
  } catch {
    // Si el navegador no puede leer la foto (por ejemplo HEIC en compu), no se sube con sus datos ocultos
    throw new Error(`"${file.name}" no se pudo preparar. Prueba exportarla como JPG o PNG y súbela de nuevo.`);
  }
}

// Quita el fondo blanco (o casi blanco) que rodea al dibujo.
// Empieza desde los bordes y avanza solo por píxeles claros conectados, así NO borra
// el blanco de adentro del dibujo (ojos, brillos, bufanda...). Suaviza el borde para que no quede serruchado.
function removeWhiteBackground(ctx, W, H, tolerance = 32) {
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const isBg = (i) => d[i + 3] < 10 || (d[i] > 255 - tolerance && d[i + 1] > 255 - tolerance && d[i + 2] > 255 - tolerance);
  const seen = new Uint8Array(W * H);
  const stack = [];
  for (let x = 0; x < W; x++) { stack.push(x, (H - 1) * W + x); }
  for (let y = 0; y < H; y++) { stack.push(y * W, y * W + W - 1); }
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    seen[p] = 1;
    if (!isBg(p * 4)) continue;
    d[p * 4 + 3] = 0;
    const x = p % W;
    const y = (p - x) / W;
    if (x > 0) stack.push(p - 1);
    if (x < W - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - W);
    if (y < H - 1) stack.push(p + W);
  }
  // Borde suave: los píxeles claros que tocan el fondo borrado quedan semitransparentes
  for (let p = 0; p < W * H; p++) {
    if (d[p * 4 + 3] === 0) continue;
    const x = p % W;
    const near = (x > 0 && d[(p - 1) * 4 + 3] === 0) || (x < W - 1 && d[(p + 1) * 4 + 3] === 0)
      || (p >= W && d[(p - W) * 4 + 3] === 0) || (p < W * (H - 1) && d[(p + W) * 4 + 3] === 0);
    if (near) {
      const light = (d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2]) / 3;
      if (light > 200) d[p * 4 + 3] = Math.round(d[p * 4 + 3] * 0.5);
    }
  }
  ctx.putImageData(img, 0, 0);
}

// Sticker quieto para WhatsApp: 512x512, fondo transparente, WebP de menos de 100 KB (lo que pide WhatsApp).
// Con nobg = true, además quita el fondo blanco alrededor del dibujo.
export async function makeSticker(src, { nobg = false } = {}) {
  const res = await fetch(src);
  if (!res.ok) throw new Error('No se pudo leer la imagen');
  const bmp = await createImageBitmap(await res.blob());
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d', { willReadFrequently: nobg });
  const k = Math.min(496 / bmp.width, 496 / bmp.height);
  const w = Math.round(bmp.width * k);
  const h = Math.round(bmp.height * k);
  ctx.drawImage(bmp, (512 - w) / 2, (512 - h) / 2, w, h);
  bmp.close?.();
  if (nobg) removeWhiteBackground(ctx, 512, 512);
  let blob = null;
  for (const q of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
    blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', q));
    if (!blob || blob.type !== 'image/webp') throw new Error('Este navegador no puede crear stickers (usa Chrome o Edge en la compu)');
    if (blob.size <= 100 * 1024) break;
  }
  return new File([blob], 'sticker.webp', { type: 'image/webp' });
}

// Pide al servidor convertir un GIF en sticker ANIMADO (WebP animado 512x512),
// o crear el ícono del paquete (96x96). Desde el navegador eso no se puede hacer bien.
export async function serverSticker(url, kind = 'animated') {
  const res = await fetch('/api/admin/sticker', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, kind }),
  });
  const d = await res.json();
  if (!res.ok) throw new Error(d.error || 'No se pudo crear el sticker');
  return d; // { url, kb, warning }
}

// Tipo de archivo según la extensión, por si el navegador no lo informa
const MIME_BY_EXT = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg',
};
export const mimeOf = (file) => file.type || MIME_BY_EXT[(file.name.split('.').pop() || '').toLowerCase()] || '';

export async function uploadFile(original, date, { raw = false } = {}) {
  const file = raw ? original : await compressImage(original);
  const mb = file.size / 1048576;
  if (mb > MAX_MB) {
    throw new Error(
      `"${file.name}" pesa ${mb.toFixed(1)} MB y el máximo es ${MAX_MB} MB. ` +
      (file.type.startsWith('video/')
        ? 'Comprime el video (o mándatelo por WhatsApp y sube esa versión) o súbelo a YouTube como "No listado".'
        : 'Usa un .mp3 normal: una canción de 4 minutos pesa unos 4–8 MB.')
    );
  }
  const res = await fetch('/api/admin/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: file.name, date }),
  });
  const info = await res.json();
  if (!res.ok) throw new Error(info.error || 'No se pudo preparar la subida');
  const { error } = await supabaseBrowser()
    .storage.from(BUCKET)
    .uploadToSignedUrl(info.path, info.token, file, { contentType: mimeOf(file) });
  if (error) throw new Error(error.message);
  return info.publicUrl;
}

