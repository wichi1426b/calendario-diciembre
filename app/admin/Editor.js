'use client';
import { useEffect, useRef, useState } from 'react';
import { supabaseBrowser, channelName } from '@/lib/supabaseBrowser';
import { SPECIALS, prettyDate, allDates } from '@/lib/dates';
import { parseMedia, buildMedia, effectiveFit, isGifUrl, stickerUrl, VIDEO_DEFAULTS, PHOTO_DEFAULTS, PHOTO_SIZES } from '@/lib/media';
import Preview from './Preview';

const BUCKET = 'calendario';

function youtubeId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}
const EMPTY = { title: '', message: '', photos: [], videos: [], music_url: '' };

const EXTRA_EMPTY = { secret_on: false, secret: '', secret_mode: 'hold', pass_on: false, password: '', hint: '' };

// Fecha y hora en Bolivia: "mar 2 dic, 21:14"
function fmtVisit(t) {
  return new Date(t).toLocaleString('es-BO', {
    timeZone: 'America/La_Paz', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

const isGif = (name) => /\.gif($|[?#])/i.test(String(name || ''));

const MAX_MB = 50; // límite por archivo del plan gratis de Supabase

// Achica las fotos antes de subirlas (máx. 1600 px, JPG de buena calidad).
// Una foto de celular de 4 MB queda en ~300 KB y se ve igual de bien en el teléfono de ella.
// Prepara las fotos antes de subirlas:
//  - las achica (máx. 1600 px) para que carguen rápido
//  - SIEMPRE las vuelve a guardar, lo que borra sus datos ocultos (EXIF): la ubicación GPS
//    de donde se tomó la foto, el modelo del celular, la fecha, etc.
// Las fotos con transparencia (PNG/WebP) siguen siendo PNG para no perder el fondo transparente.
// Los GIF no se tocan (se perdería la animación).
async function compressImage(file) {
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

// Sticker para WhatsApp: 512x512, fondo transparente, WebP de menos de 100 KB (lo que pide WhatsApp)
async function makeSticker(src) {
  const res = await fetch(src);
  if (!res.ok) throw new Error('No se pudo leer la imagen');
  const bmp = await createImageBitmap(await res.blob());
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const k = Math.min(496 / bmp.width, 496 / bmp.height);
  const w = Math.round(bmp.width * k);
  const h = Math.round(bmp.height * k);
  canvas.getContext('2d').drawImage(bmp, (512 - w) / 2, (512 - h) / 2, w, h);
  bmp.close?.();
  let blob = null;
  for (const q of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
    blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', q));
    if (!blob || blob.type !== 'image/webp') throw new Error('Este navegador no puede crear stickers (usa Chrome o Edge en la compu)');
    if (blob.size <= 100 * 1024) break;
  }
  return new File([blob], 'sticker.webp', { type: 'image/webp' });
}

// Tipo de archivo según la extensión, por si el navegador no lo informa
const MIME_BY_EXT = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg',
};
const mimeOf = (file) => file.type || MIME_BY_EXT[(file.name.split('.').pop() || '').toLowerCase()] || '';

async function uploadFile(original, date, { raw = false } = {}) {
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

export default function Editor({ token, today }) {
  const dates = allDates();
  const [rows, setRows] = useState({});
  const [sel, setSel] = useState(dates.includes(today) ? today : dates[0]);
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [ytLink, setYtLink] = useState('');
  const channelRef = useRef(null);
  const [origin, setOrigin] = useState('');
  useEffect(() => { setOrigin(window.location.origin); }, []);

  // Conecta al canal en tiempo real para avisarle al calendario de ella.
  useEffect(() => {
    if (!token) return;
    const ch = supabaseBrowser().channel(channelName(token)).subscribe();
    channelRef.current = ch;
    return () => { supabaseBrowser().removeChannel(ch); };
  }, [token]);

  async function load() {
    const res = await fetch('/api/admin/days', { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok) { setStatus(`Error: ${data.error}`); return; }
    setRows(Object.fromEntries(data.days.map((d) => [d.date, d])));
  }
  useEffect(() => { load(); }, []);

  // ---------- Música de fondo (para todo el calendario) ----------
  const [bg, setBg] = useState('');
  const [bgLink, setBgLink] = useState('');
  const [bgStatus, setBgStatus] = useState('');
  const [bgBusy, setBgBusy] = useState(false);
  useEffect(() => {
    fetch('/api/admin/settings', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setBg(d.bg_music_url || '');
        setCountdown(Boolean(d.countdown));
        setAllExtras(d.days || {});
      })
      .catch(() => {});
  }, []);

  // ---------- 👀 Visitas de ella (solo tú lo ves) ----------
  const [visits, setVisits] = useState(null);
  const [showAll, setShowAll] = useState(false);
  async function loadVisits() {
    try {
      const res = await fetch('/api/admin/visits', { cache: 'no-store' });
      const d = await res.json();
      if (res.ok) setVisits(d.visits || []);
    } catch {}
  }
  useEffect(() => {
    loadVisits();
    const id = setInterval(loadVisits, 60000); // se actualiza solo cada minuto
    return () => clearInterval(id);
  }, []);
  async function clearAllVisits() {
    if (!window.confirm('¿Borrar todo el registro de visitas y las marcas 👀 de todos los días?')) return;
    const res = await fetch('/api/admin/visits', { method: 'DELETE' });
    if (res.ok) { setVisits([]); load(); }
  }

  // ---------- Opciones generales: cuenta regresiva ----------
  const [countdown, setCountdown] = useState(false);
  async function toggleCountdown() {
    const nextVal = !countdown;
    setCountdown(nextVal);
    setBgStatus('Guardando…');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ countdown: nextVal }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'No se pudo guardar');
      channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: {} });
      setBgStatus(nextVal ? '✅ Cuenta regresiva activada.' : '✅ Cuenta regresiva desactivada.');
    } catch (err) {
      setCountdown(!nextVal);
      setBgStatus(`Error: ${err.message}`);
    }
  }

  // ---------- Extras de cada día: mensaje secreto y contraseña ----------
  const [allExtras, setAllExtras] = useState({});
  const [ex, setEx] = useState(EXTRA_EMPTY);
  useEffect(() => { setEx({ ...EXTRA_EMPTY, ...(allExtras[sel] || {}) }); }, [sel, allExtras]);
  const setX = (k, v) => setEx((e) => ({ ...e, [k]: v }));

  async function saveExtras(next = ex, okMsg = '✅ Extras guardados.') {
    if (next.pass_on && !String(next.password || '').trim()) {
      setStatus('🔐 Escribe la contraseña y luego presiona "Guardar día".');
      return false;
    }
    try {
      const res = await fetch('/api/admin/extras', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: sel, ...next }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'No se pudo guardar');
      setAllExtras((m) => ({ ...m, [sel]: d.extras }));
      channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: { date: sel } });
      setStatus(okMsg);
      return true;
    } catch (err) {
      setStatus(`Error: ${err.message}`);
      return false;
    }
  }

  async function toggleExtra(key) {
    const next = { ...ex, [key]: !ex[key] };
    setEx(next);
    // Al activar, si falta escribir el texto o la contraseña, se guarda con el botón "Guardar día"
    if (next[key] && key === 'pass_on' && !next.password.trim()) {
      setStatus('🔐 Escribe la contraseña y luego presiona "Guardar día".');
      return;
    }
    if (next[key] && key === 'secret_on' && !next.secret.trim()) {
      setStatus('🤫 Escribe el mensaje secreto y luego presiona "Guardar día".');
      return;
    }
    await saveExtras(next, next[key] ? '✅ Activado y guardado.' : '✅ Desactivado y guardado.');
  }

  async function saveAll() {
    const ok = await save();
    if (ok) await saveExtras(ex, '✅ Día guardado. Ella ya lo ve actualizado.');
  }

  async function saveBg(url, okMsg) {
    setBgBusy(true);
    setBgStatus('Guardando…');
    const old = bg;
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bg_music_url: url }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'No se pudo guardar');
      setBg(d.bg_music_url || '');
      channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: {} });
      setBgStatus(okMsg);
      // Borra el archivo anterior de Supabase si ya no se usa
      if (old && old !== url) {
        fetch('/api/admin/file', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: old }),
        }).catch(() => {});
      }
      return true;
    } catch (err) {
      setBgStatus(`Error: ${err.message}`);
      return false;
    } finally {
      setBgBusy(false);
    }
  }

  async function onBgUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBgBusy(true);
    setBgStatus('Subiendo…');
    try {
      const url = await uploadFile(file, 'fondo');
      await saveBg(url, '✅ Música de fondo lista. Ya suena en su calendario.');
    } catch (err) {
      setBgStatus(`Error al subir: ${err.message}`);
      setBgBusy(false);
    }
  }

  useEffect(() => {
    const r = rows[sel];
    setForm(r ? {
      title: r.title || '',
      message: r.message || '',
      photos: r.photos || [],
      videos: (r.videos && r.videos.length ? r.videos : [r.video_url]).filter(Boolean),
      music_url: r.music_url || '',
    } : EMPTY);
  }, [sel, rows]);

  useEffect(() => { setStatus(''); }, [sel]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // Guarda el día. Si se pasa "next", guarda esa versión (se usa al subir o borrar).
  async function save(next = form, okMsg = '✅ Guardado. Ella ya lo ve actualizado.') {
    setBusy(true);
    setStatus('Guardando…');
    try {
      const res = await fetch('/api/admin/days', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: sel, ...next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar');
      setRows((r) => ({ ...r, [sel]: data.day }));
      channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: { date: sel } });
      setStatus(okMsg);
      return true;
    } catch (err) {
      setStatus(`Error: ${err.message}`);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function onUpload(e, kind) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    let next = { ...form, photos: [...form.photos], videos: [...form.videos] };
    let fallo = '';
    for (const [i, file] of files.entries()) {
      setStatus(`Subiendo ${i + 1} de ${files.length}…`);
      try {
        const url = await uploadFile(file, sel);
        const target = kind === 'videos' && isGif(file.name) ? 'photos' : kind;
        if (target === 'photos' || target === 'videos') next = { ...next, [target]: [...next[target], url] };
        else next = { ...next, [kind]: url };
      } catch (err) {
        fallo = `"${file.name}" no se pudo subir (${err.message}).`;
      }
    }
    setForm(next);
    const gifsMovidos = kind === 'videos' && files.some((f) => isGif(f.name));
    const ok = await save(next, fallo
      ? `⚠️ Lo demás se guardó, pero ${fallo}`
      : gifsMovidos ? '✅ Subido. Los GIF quedaron en "Fotos y GIFs" (se ven animados).' : '✅ Subido y guardado. Ella ya lo ve.');
    if (!ok) setBusy(false);
  }

  // Cambia una opción (check) de una foto o video y lo guarda al instante.
  // Cambia una opción con valor (tamaño o ajuste de una foto) y lo guarda al instante.
  async function setOpt(kind, index, key, value) {
    const defaults = kind === 'videos' ? VIDEO_DEFAULTS : PHOTO_DEFAULTS;
    const { src, opts } = parseMedia(form[kind][index], defaults);
    const next = { ...form, [kind]: form[kind].map((x, j) => (j === index ? buildMedia(src, { ...opts, [key]: value }, defaults) : x)) };
    setForm(next);
    await save(next, '✅ Guardado. Mira la vista previa →');
  }

  async function toggleWhatsApp(index) {
    const { src, opts } = parseMedia(form.photos[index], PHOTO_DEFAULTS);
    let nextOpts = { ...opts, wa: !opts.wa };
    if (nextOpts.wa && !isGifUrl(src) && !opts.stk) {
      setBusy(true);
      setStatus('Preparando el sticker para WhatsApp…');
      try {
        const sticker = await makeSticker(src);
        const url = await uploadFile(sticker, sel, { raw: true });
        nextOpts = { ...nextOpts, stk: url.split('/').pop() };
      } catch (err) {
        setBusy(false);
        setStatus(`Error al preparar el sticker: ${err.message}`);
        return;
      }
    }
    const next = { ...form, photos: form.photos.map((x, j) => (j === index ? buildMedia(src, nextOpts, PHOTO_DEFAULTS) : x)) };
    setForm(next);
    await save(next, nextOpts.wa ? '✅ Listo: ella verá el botón 💬 para usarlo en WhatsApp.' : '✅ Botón de WhatsApp quitado.');
  }

  async function toggleOpt(kind, index, key) {
    const defaults = kind === 'videos' ? VIDEO_DEFAULTS : PHOTO_DEFAULTS;
    const { src, opts } = parseMedia(form[kind][index], defaults);
    const nextOpts = { ...opts, [key]: !opts[key] };
    const next = { ...form, [kind]: form[kind].map((x, j) => (j === index ? buildMedia(src, nextOpts, defaults) : x)) };
    setForm(next);
    await save(next, '✅ Opción guardada. Ella ya lo ve así.');
  }

  // Borra una foto, un video o la canción sin tocar lo demás, y lo guarda al instante.
  async function removeItem(kind, index) {
    const label = kind === 'photos' ? 'esta foto' : kind === 'videos' ? 'este video' : 'la canción';
    if (!window.confirm(`¿Borrar ${label}?`)) return;
    let url;
    let next;
    if (kind === 'music_url') {
      url = form.music_url;
      next = { ...form, music_url: '' };
    } else {
      url = form[kind][index];
      next = { ...form, [kind]: form[kind].filter((_, j) => j !== index) };
    }
    setForm(next);
    const ok = await save(next, '🗑️ Borrado. Lo demás sigue igual.');
    if (ok && url) {
      // Libera el espacio en Supabase (si falla, no pasa nada). Si la foto tenía sticker, también se borra.
      const urls = [url];
      if (kind === 'photos') {
        const { src, opts } = parseMedia(url, PHOTO_DEFAULTS);
        if (opts.stk) urls.push(stickerUrl(src, opts.stk));
      }
      for (const u of urls) {
        fetch('/api/admin/file', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: u }),
        }).catch(() => {});
      }
    }
  }

  async function logout() {
    await fetch('/api/admin/logout', { method: 'POST' });
    window.location.reload();
  }

  const herLink = `${origin}/c/${token}`;

  return (
    <main className="admin">
      <header className="admin-top">
        <h1>Panel del programador</h1>
        <div className="admin-actions">
          <a className="btn" href={`/c/${token}?preview=1`} target="_blank">Vista previa (todo abierto)</a>
          <a className="btn" href={`/c/${token}`} target="_blank">Ver como ella</a>
          <button className="btn" onClick={logout}>Salir</button>
        </div>
      </header>

      <div className="card link-box">
        <span>Link para ella:</span>
        <code>{herLink}</code>
        <button className="btn" onClick={() => navigator.clipboard?.writeText(herLink)}>Copiar</button>
        <small>Hoy en Bolivia: {prettyDate(today)}</small>
      </div>

      <div className="card visits-card">
        <div className="visits-head">
          <h2>👀 Visitas de ella <small>· solo tú puedes ver esto</small></h2>
          <div className="admin-actions">
            <button className="btn" onClick={loadVisits}>↻ Actualizar</button>
            <button className="btn" onClick={clearAllVisits}>🗑️ Borrar registro</button>
          </div>
        </div>
        <p className="hint">
          Tus propias visitas no se cuentan: este celular o compu está reconocido como tuyo porque entraste al panel.
        </p>
        {visits === null ? (
          <p className="hint">Cargando…</p>
        ) : visits.length === 0 ? (
          <p className="hint">Todavía no hay visitas de ella.</p>
        ) : (
          <>
            <p className="visits-summary">
              Última vez: <b>{fmtVisit(visits[0].t)}</b> · {visits.filter((v) => v.type === 'enter').length} entradas ·{' '}
              {new Set(visits.filter((v) => v.type === 'open').map((v) => v.date)).size} días distintos abiertos
            </p>
            <ul className="visits-list">
              {(showAll ? visits : visits.slice(0, 15)).map((v, i) => (
                <li key={v.t + '-' + i}>
                  <span className="v-time">{fmtVisit(v.t)}</span>
                  <span className="v-dev">{v.icon} {v.device}</span>
                  <span className="v-what">
                    {v.type === 'enter' ? 'Entró al calendario' : `Abrió el día ${Number(v.date.slice(8))}${v.date.startsWith('2027') ? ' de enero' : ''}`}
                  </span>
                </li>
              ))}
            </ul>
            {visits.length > 15 && (
              <button className="btn" onClick={() => setShowAll((x) => !x)}>
                {showAll ? 'Ver menos' : `Ver todas (${visits.length})`}
              </button>
            )}
          </>
        )}
      </div>

      <div className="card bg-card">
        <h2>🎶 Música de fondo <small>· suena en todo el calendario, cualquier día</small></h2>
        {bg ? (
          <div className="music-row">
            <audio src={bg} controls loop preload="none" />
            <button
              className="btn"
              disabled={bgBusy}
              onClick={() => window.confirm('¿Quitar la música de fondo?') && saveBg('', '🗑️ Música de fondo quitada.')}
            >✕ Quitar</button>
          </div>
        ) : (
          <p className="hint">Todavía no hay música de fondo.</p>
        )}
        <div className="bg-options">
          <label className="btn file-btn">
            ⬆️ Subir mp3
            <input type="file" accept="audio/*" onChange={onBgUpload} disabled={bgBusy} hidden />
          </label>
          <span className="hint">o pega un link directo a un .mp3:</span>
          <div className="video-row">
            <input placeholder="https://.../cancion.mp3" value={bgLink} onChange={(e) => setBgLink(e.target.value)} />
            <button
              className="btn"
              disabled={bgBusy || !bgLink.trim()}
              onClick={async () => { if (await saveBg(bgLink.trim(), '✅ Música de fondo lista.')) setBgLink(''); }}
            >Usar link</button>
          </div>
        </div>
        <label className="opt big">
          <input type="checkbox" checked={countdown} onChange={toggleCountdown} />
          ⏳ Mostrar cuenta regresiva hasta la próxima sorpresa (todos los días)
        </label>
        {bgStatus && <p className="status">{bgStatus}</p>}
      </div>

      <div className="admin-body">
        <aside className="day-list">
          {dates.map((d) => {
            const r = rows[d];
            const sp = SPECIALS[d];
            return (
              <button
                key={d}
                className={`day-item ${d === sel ? 'active' : ''} ${d <= today ? 'unlocked' : ''}`}
                onClick={() => setSel(d)}
              >
                <b>{d.slice(8)}/{d.slice(5, 7)}</b>
                <span className="t">{sp ? `${sp.emoji} ` : ''}{r?.title || '(sin título)'}</span>
                <span className="badges">
                  {d > today && '🔒'}
                  {r?.photos?.length ? ' 🖼️' : ''}
                  {r?.videos?.length || r?.video_url ? ' 🎬' : ''}
                  {r?.music_url ? ' 🎵' : ''}
                  {r?.opened_at ? ' 👀' : ''}
                  {allExtras[d]?.secret_on ? ' 🤫' : ''}
                  {allExtras[d]?.pass_on ? ' 🔐' : ''}
                </span>
              </button>
            );
          })}
        </aside>

        <section className="card form">
          <h2>
            {prettyDate(sel)} {SPECIALS[sel] && <small>· {SPECIALS[sel].emoji} {SPECIALS[sel].label}</small>}
          </h2>
          <p className="hint">
            {sel > today ? '🔒 Bloqueado para ella hasta ese día.' : '🔓 Ella ya puede ver este día.'}
            {rows[sel]?.opened_at && ` 👀 Lo vio el ${new Date(rows[sel].opened_at).toLocaleString('es-BO')}.`}
          </p>

          <label>Título</label>
          <input value={form.title} onChange={(e) => set('title', e.target.value)} />

          <label>Mensaje</label>
          <textarea rows={7} value={form.message} onChange={(e) => set('message', e.target.value)} />

          <label>Fotos y GIFs</label>
          <div className="thumbs">
            {form.photos.map((p, i) => {
              const { src, opts } = parseMedia(p, PHOTO_DEFAULTS);
              return (
                <div key={p + i} className="thumb-wrap">
                  <div className="thumb">
                    <img src={src} alt="" />
                    {isGif(src) && <span className="thumb-tag">GIF</span>}
                    <button onClick={() => removeItem('photos', i)} disabled={busy} aria-label="Borrar foto">✕</button>
                  </div>
                  <select className="mini-select" value={opts.size} onChange={(e) => setOpt('photos', i, 'size', e.target.value)} disabled={busy} title="Tamaño">
                    {Object.entries(PHOTO_SIZES).map(([k, l]) => <option key={k} value={k}>📐 {l}</option>)}
                  </select>
                  <label className="opt small">
                    <input
                      type="checkbox"
                      checked={effectiveFit(src, opts.fit) === 'natural'}
                      onChange={(e) => setOpt('photos', i, 'fit', e.target.checked ? 'natural' : 'cover')}
                      disabled={busy}
                    />
                    🖼️ Completa (forma original)
                  </label>
                  <label className="opt small">
                    <input type="checkbox" checked={opts.dl} onChange={() => toggleOpt('photos', i, 'dl')} disabled={busy} />
                    ⬇️ Descargable
                  </label>
                  <label className="opt small">
                    <input type="checkbox" checked={opts.wa} onChange={() => toggleWhatsApp(i)} disabled={busy} />
                    💬 Usar en WhatsApp
                  </label>
                </div>
              );
            })}
          </div>
          <input type="file" accept="image/*,.gif" multiple onChange={(e) => onUpload(e, 'photos')} disabled={busy} />

          <label>Videos (sube archivos o pega links de YouTube)</label>
          {form.videos.length > 0 && (
            <div className="video-list">
              {form.videos.map((v, i) => {
                const { src, opts } = parseMedia(v, VIDEO_DEFAULTS);
                const yt = youtubeId(src);
                return (
                  <div key={v + i} className="video-item">
                    <div className="thumb">
                      {yt ? (
                        <img src={`https://i.ytimg.com/vi/${yt}/mqdefault.jpg`} alt="" />
                      ) : src.startsWith('http') ? (
                        <video src={`${src}#t=0.5`} preload="metadata" muted playsInline />
                      ) : (
                        <div className="thumb-link">{src || 'link vacío'}</div>
                      )}
                      <span className="thumb-tag">{yt ? '▶️ YouTube' : '🎬'}</span>
                      <button onClick={() => removeItem('videos', i)} disabled={busy} aria-label="Borrar video">✕</button>
                    </div>
                    {yt ? (
                      <p className="hint">Los videos de YouTube usan su propio reproductor: ella le da play y pausa ahí.</p>
                    ) : (
                      <div className="opts">
                        {[
                          ['auto', '▶️ Arranca solo al abrir el día'],
                          ['loop', '🔁 Se repite hasta que ella cierre'],
                          ['keep', '🎶 La música sigue sonando'],
                          ['sound', '🔊 Con sonido del video'],
                          ['dl', '⬇️ Ella puede descargarlo'],
                        ].map(([k, label]) => (
                          <label key={k} className="opt">
                            <input type="checkbox" checked={opts[k]} onChange={() => toggleOpt('videos', i, k)} disabled={busy} />
                            {label}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div className="video-row">
            <input placeholder="Pega un link de YouTube y presiona Agregar" value={ytLink} onChange={(e) => setYtLink(e.target.value)} />
            <button
              className="btn"
              disabled={busy || !ytLink.trim()}
              onClick={async () => {
                const next = { ...form, videos: [...form.videos, ytLink.trim()] };
                setForm(next);
                setYtLink('');
                await save(next, '✅ Video agregado y guardado.');
              }}
            >Agregar</button>
          </div>
          <input type="file" accept="video/*,.gif,image/gif" multiple onChange={(e) => onUpload(e, 'videos')} disabled={busy} />

          <label>Música</label>
          {form.music_url ? (
            <div className="music-row">
              <audio src={form.music_url} controls preload="none" />
              <button className="btn" onClick={() => removeItem('music_url')} disabled={busy}>✕ Quitar</button>
            </div>
          ) : (
            <p className="hint">Sin canción. Sube un mp3 o un audio tuyo:</p>
          )}
          <input type="file" accept="audio/*" onChange={(e) => onUpload(e, 'music_url')} disabled={busy} />
          <div className="extras">
            <h3>✨ Extras de este día</h3>

            <label className="opt">
              <input type="checkbox" checked={ex.secret_on} onChange={() => toggleExtra('secret_on')} disabled={busy} />
              🤫 Mensaje secreto
            </label>
            {ex.secret_on && (
              <div className="extra-box">
                <textarea
                  rows={3}
                  placeholder="Lo que ella descubrirá…"
                  value={ex.secret}
                  onChange={(e) => setX('secret', e.target.value)}
                />
                <div className="radio-row">
                  <label className="opt">
                    <input type="radio" name="secret_mode" checked={ex.secret_mode === 'hold'} onChange={() => setX('secret_mode', 'hold')} />
                    💗 Mantener presionado
                  </label>
                  <label className="opt">
                    <input type="radio" name="secret_mode" checked={ex.secret_mode === 'scratch'} onChange={() => setX('secret_mode', 'scratch')} />
                    🪙 Raspar (tarjeta de lotería)
                  </label>
                </div>
              </div>
            )}

            <label className="opt">
              <input type="checkbox" checked={ex.pass_on} onChange={() => toggleExtra('pass_on')} disabled={busy} />
              🔐 Día con contraseña (la sorpresa más especial)
            </label>
            {ex.pass_on && (
              <div className="extra-box">
                <input
                  placeholder="Contraseña (ej. 14/02 o el nombre de nuestro lugar)"
                  value={ex.password}
                  onChange={(e) => setX('password', e.target.value)}
                  autoComplete="off"
                />
                <input
                  placeholder="Pista para ella (opcional)"
                  value={ex.hint}
                  onChange={(e) => setX('hint', e.target.value)}
                />
                <p className="hint">No importan mayúsculas, tildes ni espacios. Todo el contenido de este día queda escondido hasta que ella acierte.</p>
              </div>
            )}
          </div>

          <div className="save-row">
            <button className="btn primary" onClick={saveAll} disabled={busy}>Guardar día</button>
            <span className="status">{status}</span>
          </div>
        </section>

        <Preview date={sel} form={form} extras={ex} />
      </div>
    </main>
  );
}
