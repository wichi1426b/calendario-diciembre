'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { downloadUrl } from '@/lib/media';
import CopyText from './CopyText';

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

// 📲 Links para instalar la app Sticker Maker (la misma de getstickerpack), según su celular
function AppInstall() {
  const [os, setOs] = useState('otro');
  useEffect(() => { setOs(platform()); }, []);
  return (
    <div className="app-first">
      <p><b>📲 Antes:</b> necesitas la app gratis <b>Sticker Maker</b>. Si ya la tienes, sigue con los pasos.</p>
      <div className="app-links">
        {os !== 'ios' && <a className="app-btn" href={APP_ANDROID} target="_blank" rel="noopener noreferrer">▶️ Instalar en Google Play</a>}
        {os !== 'android' && <a className="app-btn" href={APP_IOS} target="_blank" rel="noopener noreferrer">🍎 Instalar en App Store</a>}
      </div>
    </div>
  );
}

function WhatsAppIcon() {
  return (
    <svg className="wa-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1.1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.6-.3z" />
    </svg>
  );
}

/* =====================================================================
   🎁 REGALO: paquete de stickers dentro de un día
   ===================================================================== */
export function GiftPack({ gift, date }) {
  const memo = `regalo:${date}`;
  const [open, setOpenState] = useState(() => {
    try { return typeof window !== 'undefined' && localStorage.getItem(memo) === '1'; } catch { return false; }
  });
  const setOpen = (v) => { setOpenState(v); if (v) { try { localStorage.setItem(memo, '1'); } catch {} } };
  const [sheet, setSheet] = useState(null); // { stickers: [...], title }
  if (!gift || (!gift.link && !gift.stickers?.length)) return null;

  if (!open) {
    return (
      <button className="gift-box" onClick={() => setOpen(true)}>
        <span className="gift-emoji" aria-hidden="true">🎁</span>
        <span className="gift-title">Tienes un regalo</span>
        <span className="gift-sub">
          “{gift.name}” · {gift.link ? 'Paquete de stickers' : `${gift.stickers.length} stickers`} · Toca para abrirlo
        </span>
      </button>
    );
  }

  // 🔗 Paquete como link: un solo botón verde, estilo WhatsApp
  if (gift.link) {
    return (
      <section className="gift-open">
        <div className="gift-head">
          {gift.tray && <img src={gift.tray} alt="" className="gift-tray" />}
          <div>
            <p className="gift-name">{gift.name}</p>
            <p className="gift-count">Paquete de stickers para ti 💗</p>
          </div>
        </div>
        <AppInstall />
        {gift.password ? (
          // 🔒 El paquete pide contraseña: pasos cortos, en orden, con la imagen de ejemplo
          <ol className="lock-steps">
            <li>
              <span className="ls-n">1</span>
              <div>
                Copia la contraseña del paquete:
                <CopyText as="div" className="ls-pass" text={`[[${gift.password}]]`} />
              </div>
            </li>
            <li>
              <span className="ls-n">2</span>
              <div>
                Toca el botón verde:
                <a className="pg-btn wa-send wa-add" href={gift.link} target="_blank" rel="noopener noreferrer">
                  <WhatsAppIcon /> Agregar a WhatsApp
                </a>
              </div>
            </li>
            <li>
              <span className="ls-n">3</span>
              <div>En la página, <b>pega la contraseña</b> en el cuadro.</div>
            </li>
            <li>
              <span className="ls-n">4</span>
              <div><b>Espera</b> a que abajo diga <b>“¡Operación exitosa!”</b> ✅ <span className="ls-small">(es una verificación de seguridad, tarda unos segundos)</span></div>
            </li>
            <li>
              <span className="ls-n">5</span>
              <div>Recién ahí toca <b>“Unlock sticker pack”</b> y después <b>“Add to WhatsApp”</b> 💚</div>
            </li>
            <li className="ls-img">
              <img src="/ayuda/paquete-con-contrasena.webp" alt="Ejemplo: pantalla del paquete con contraseña, el mensaje ¡Operación exitosa! y el botón verde Unlock sticker pack" loading="lazy" />
              <span className="ls-small">Así se ve la página: contraseña ➜ “¡Operación exitosa!” ➜ botón verde.</span>
            </li>
          </ol>
        ) : (
          <>
            <a className="pg-btn wa-send wa-add" href={gift.link} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon /> Agregar a WhatsApp
            </a>
            <p className="link-note">Se abre <b>{gift.host}</b>: ahí toca <b>“Agregar a WhatsApp”</b> 💚</p>
          </>
        )}
        <details className="sticker-help mini">
          <summary>¿No se abre o no aparece el botón?</summary>
          <ol>
            <li>Si te pide instalar una app, usa los botones de arriba (<b>Sticker Maker</b>, gratis).</li>
            <li>Vuelve aquí y toca otra vez el botón verde.</li>
            <li>Elige <b>“Agregar a WhatsApp”</b>: el paquete queda en tu bandeja de stickers 😊</li>
          </ol>
        </details>
      </section>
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
      {/* Lo esencial, corto */}
      <ol className="quick-steps">
        <li><span>💬</span> Envíalo a tu chat <b>“Tú”</b></li>
        <li><span>👆</span> <b>Mantén presionado</b> el sticker</li>
        <li><span>⭐</span> Toca <b>“Agregar a favoritos”</b></li>
      </ol>

      {/* El resto, solo si lo necesita */}
      <details>
        <summary>¿Te llegó como <b>foto</b>? Ver qué hacer</summary>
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
