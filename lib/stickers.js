import 'server-only';
import crypto from 'crypto';
import sharp from 'sharp';
import { supabaseAdmin, BUCKET } from './supabaseAdmin';

// Convierte imágenes de nuestra carpeta en stickers de WhatsApp.
//  - animated: GIF -> WebP animado 512x512 (WhatsApp pide máx. 500 KB)
//  - tray:     ícono del paquete 96x96 PNG (WhatsApp pide máx. 50 KB)
// Solo acepta archivos de NUESTRA carpeta de Supabase (no descarga cosas de otros sitios).
const MAX_INPUT = 50 * 1024 * 1024;
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

function ourPath(url) {
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;
  const clean = String(url || '').split('#')[0].split('?')[0];
  if (!clean.startsWith(base)) return null;
  const path = decodeURIComponent(clean.slice(base.length));
  return /^(?:[0-9-]+|packs|fondo|general)\/[\w-]+\.[a-z0-9]+$/i.test(path) ? path : null;
}

async function download(path) {
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).download(path);
  if (error || !data) throw new Error('No se pudo leer la imagen');
  if (data.size > MAX_INPUT) throw new Error('La imagen es demasiado pesada');
  return Buffer.from(await data.arrayBuffer());
}

async function upload(folder, ext, buf, type) {
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const sb = supabaseAdmin();
  const { error } = await sb.storage.from(BUCKET).upload(path, buf, { contentType: type, upsert: false });
  if (error) throw new Error(error.message);
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function makeSticker(url, kind) {
  const path = ourPath(url);
  if (!path) throw new Error('Archivo no permitido');
  const folder = path.split('/')[0];
  const input = await download(path);

  if (kind === 'tray') {
    let out = null;
    for (const colors of [256, 128, 64]) {
      out = await sharp(input, { pages: 1, limitInputPixels: 40e6 })
        .resize(96, 96, { fit: 'contain', background: TRANSPARENT })
        .png({ palette: true, colors, compressionLevel: 9 })
        .toBuffer();
      if (out.length <= 50 * 1024) break;
    }
    return { url: await upload(folder, 'png', out, 'image/png'), kb: Math.round(out.length / 1024) };
  }

  // Sticker animado: probar calidades hasta quedar por debajo de 500 KB
  const meta = await sharp(input, { animated: true, limitInputPixels: 40e6 }).metadata();
  if ((meta.pages || 1) > 300) throw new Error('El GIF tiene demasiados cuadros (máx. 300)');
  let out = null;
  for (const quality of [75, 60, 45, 30, 20]) {
    out = await sharp(input, { animated: true, limitInputPixels: 40e6 })
      .resize(512, 512, { fit: 'contain', background: TRANSPARENT })
      .webp({ quality, effort: 4, loop: 0 })
      .toBuffer();
    if (out.length <= 500 * 1024) break;
  }
  const kb = Math.round(out.length / 1024);
  return {
    url: await upload(folder, 'webp', out, 'image/webp'),
    kb,
    warning: kb > 500 ? `Quedó de ${kb} KB (WhatsApp pide máx. 500 KB): puede que llegue como GIF. Prueba con un GIF más corto.` : '',
  };
}
