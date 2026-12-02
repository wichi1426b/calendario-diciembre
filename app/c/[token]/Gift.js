'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { downloadUrl } from '@/lib/media';

/* Links oficiales de la app para armar el paquete completo dentro de WhatsApp */
const APP_ANDROID = 'https://play.google.com/store/apps/details?id=com.marsvard.stickermakerforwhatsapp';
const APP_IOS = 'https://apps.apple.com/app/id1443326857';

function platform() {
  if (typeof navigator === 'undefined') return 'otro';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'otro';
}

/* =====================================================================
   🎁 REGALO: paquete de stickers dentro de un día
   ===================================================================== */
export function GiftPack({ gift }) {
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(null); // { stickers: [...], title }
  if (!gift?.stickers?.length) return null;

  if (!open) {
    return (
      <button className="gift-box" onClick={() => setOpen(true)}>
        <span className="gift-emoji" aria-hidden="true">🎁</span>
        <span className="gift-title">Tienes un regalo</span>
        <span className="gift-sub">“{gift.name}” · {gift.stickers.length} stickers · Toca para abrirlo</span>
      </button>
    );
  }

  return (
    <section className="gift-open">
      <div className="gift-head">
        {gift.tray && <img src={gift.tray} alt="" className="gift-tray" />}
        <div>
          <p className="gift-name">{gift.name}</p>
          <p className="gift-count">{gift.stickers.length} stickers para ti 💗</p>
        </div>
      </div>
      <div className="sticker-grid">
        {gift.stickers.map((st, i) => (
          <div key={st.url + i} className="sticker-cell" style={{ animationDelay: `${i * 40}ms` }}>
            <img src={st.url} alt={`Sticker ${i + 1}`} loading="lazy" decoding="async" />
            {st.anim && <span className="sticker-anim">animado</span>}
            <div className="sticker-actions">
              <button
                className="mini-btn wa"
                onClick={() => setSheet({ stickers: [st], title: 'Usa este sticker en WhatsApp' })}
                aria-label="Usar en WhatsApp"
              >💬</button>
              <a className="mini-btn" href={downloadUrl(st.url, `sticker-${i + 1}.webp`)} download={`sticker-${i + 1}.webp`} aria-label="Descargar">⬇️</a>
            </div>
          </div>
        ))}
      </div>
      <button className="pg-btn wa-send gift-all" onClick={() => setSheet({ stickers: gift.stickers, title: `Paquete “${gift.name}”`, all: true })}>
        📦 Enviar todo el paquete a WhatsApp
      </button>
      <button className="gift-help-link" onClick={() => setSheet({ stickers: gift.stickers, title: `Paquete “${gift.name}”`, all: true, helpOnly: true })}>
        ¿Cómo los agrego a WhatsApp?
      </button>
      {sheet && createPortal(<StickerSheet {...sheet} packName={gift.name} onClose={() => setSheet(null)} />, document.body)}
    </section>
  );
}

/* =====================================================================
   Ventanita para enviar uno o todos los stickers + instrucciones.
   Los archivos se preparan apenas se abre, así "Enviar" abre el menú
   del celular al instante. Se comparte el ARCHIVO, nunca el link.
   ===================================================================== */
function StickerSheet({ stickers, title, all, helpOnly, packName, onClose }) {
  const [files, setFiles] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | noshare | sent | error

  useEffect(() => {
    let alive = true;
    Promise.all(stickers.map(async (st, i) => {
      const r = await fetch(st.url);
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      return new File([blob], `sticker-${i + 1}.webp`, { type: 'image/webp' });
    }))
      .then((fs) => {
        if (!alive) return;
        setFiles(fs);
        setState(navigator.canShare?.({ files: fs }) ? 'ready' : 'noshare');
      })
      .catch(() => alive && setState('error'));
    return () => { alive = false; };
  }, [stickers]);

  async function send() {
    try {
      await navigator.share({ files });
      setState('sent');
    } catch (err) {
      if (err?.name !== 'AbortError') setState('noshare');
    }
  }

  async function downloadZip() {
    const { zipSync } = await import('fflate');
    const entries = {};
    for (const f of files) entries[f.name] = new Uint8Array(await f.arrayBuffer());
    const zip = zipSync(entries, { level: 0 });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
    a.download = `${(packName || 'stickers').replace(/[^\w\- ]+/g, '').trim() || 'stickers'}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  return (
    <div className="wa-overlay" onClick={onClose}>
      <div className="wa-sheet" onClick={(e) => e.stopPropagation()}>
        <button className="lb-close wa-close" onClick={onClose} aria-label="Cerrar">✕</button>
        <div className="sheet-stickers">
          {stickers.slice(0, 8).map((st, i) => <img key={i} src={st.url} alt="" />)}
          {stickers.length > 8 && <span>+{stickers.length - 8}</span>}
        </div>
        <h3>{title}</h3>

        {!helpOnly && (
          <>
            {state === 'loading' && <button className="pg-btn" disabled>Preparando…</button>}
            {state === 'ready' && (
              <button className="pg-btn wa-send" onClick={send}>
                💬 {all ? `Enviar los ${stickers.length} a WhatsApp` : 'Enviar a WhatsApp'}
              </button>
            )}
            {state === 'sent' && <p className="wa-ok">¡Enviado! Ahora mira los pasos de abajo 💗</p>}
            {(state === 'noshare' || state === 'error') && (
              <p className="wa-note">Este navegador no deja compartir directo: descárgalos y envíalos desde WhatsApp.</p>
            )}
            {files && all && (
              <button className="gift-help-link" onClick={downloadZip}>⬇️ Descargar todo ({stickers.length} archivos, .zip)</button>
            )}
            {files && !all && (state === 'noshare' || state === 'error') && (
              <a className="pg-btn" href={downloadUrl(stickers[0].url, 'sticker.webp')} download="sticker.webp">⬇️ Descargar sticker</a>
            )}
          </>
        )}

        <StickerHelp />
      </div>
    </div>
  );
}

/* =====================================================================
   Instrucciones: qué hacer si llega como sticker, o si llega como foto.
   (Depende del celular: en Android suelen llegar como sticker; en iPhone, como foto.)
   ===================================================================== */
export function StickerHelp() {
  const [os, setOs] = useState('otro');
  useEffect(() => { setOs(platform()); }, []);
  return (
    <div className="sticker-help">
      <details open>
        <summary>✅ Si te llegó como <b>sticker</b></summary>
        <ol>
          <li>En el chat, <b>mantén presionado</b> el sticker.</li>
          <li>Toca <b>“Agregar a favoritos” ⭐</b>.</li>
          <li>Listo: lo encuentras en el ícono de stickers 😊 → pestaña ⭐ y lo puedes usar cuando quieras.</li>
        </ol>
      </details>

      <details>
        <summary>📷 Si te llegó como <b>foto</b> (pasa en algunos celulares)</summary>
        <p className="help-sub"><b>Opción 1 · Rápida, sin instalar nada</b></p>
        <ol>
          <li>Guarda la imagen en tu galería ({os === 'ios' ? 'tócala → compartir → “Guardar imagen”' : 'tócala → ⋮ → “Guardar”'}).</li>
          <li>En cualquier chat toca el ícono de stickers 😊 → <b>➕ Crear</b>.</li>
          <li>Elige la imagen: WhatsApp la convierte en sticker y la guarda en tu bandeja.</li>
        </ol>

        <p className="help-sub"><b>Opción 2 · Todo el paquete de una vez (con una app gratis)</b></p>
        <ol>
          <li>
            Guarda todos los stickers en tu galería:
            {os === 'ios'
              ? <> toca <b>“Enviar todo el paquete”</b> y elige <b>“Guardar imágenes”</b>.</>
              : <> toca <b>“Descargar todo (.zip)”</b>, ábrelo en <b>Archivos / Descargas</b> y toca <b>“Extraer”</b>.</>}
          </li>
          <li>Instala la app <b>Sticker Maker</b>:</li>
        </ol>
        <div className="app-links">
          {os !== 'ios' && <a className="app-btn" href={APP_ANDROID} target="_blank" rel="noopener noreferrer">▶️ Descargar en Google Play</a>}
          {os !== 'android' && <a className="app-btn" href={APP_IOS} target="_blank" rel="noopener noreferrer">🍎 Descargar en App Store</a>}
        </div>
        <ol start={3}>
          <li>Abre la app y toca <b>“Crear un nuevo paquete”</b> (ponle el nombre que quieras).</li>
          <li>Toca cada cuadrito y elige los stickers desde tu galería.</li>
          <li>Toca <b>“Agregar a WhatsApp”</b> y acepta: el paquete completo queda en tu bandeja de stickers 🎉</li>
        </ol>
        <p className="help-note">La app es gratis (tiene anuncios). No es de WhatsApp ni nuestra: solo sirve para armar el paquete.</p>
      </details>
    </div>
  );
}
