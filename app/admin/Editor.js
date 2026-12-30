'use client';
import { useEffect, useRef, useState } from 'react';
import { supabaseBrowser, channelName } from '@/lib/supabaseBrowser';
import { SPECIALS, prettyDate, allDates } from '@/lib/dates';
import { parseMedia, buildMedia, effectiveFit, isGifUrl, stickerUrl, VIDEO_DEFAULTS, PHOTO_DEFAULTS, PHOTO_SIZES } from '@/lib/media';
import Preview from './Preview';
import { isGif, compressImage, makeSticker, serverSticker, mimeOf, uploadFile, saveInLine } from './uploads';
import Packs from './Packs';
import History from './History';

const BUCKET = 'calendario';

function youtubeId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}
const EMPTY = { title: '', message: '', photos: [], videos: [], music_url: '' };

const CLOSING_EMPTY = { enabled: false, at: 0, message: '', memories: 'both' };
const EXTRA_EMPTY = { secret_on: false, secret: '', secret_mode: 'hold', pass_on: false, password: '', hint: '', gift_on: false, gift_pack: '', notify_at: 0 };

// Fecha y hora en Bolivia: "mar 2 dic, 21:14"
function fmtVisit(t) {
  return new Date(t).toLocaleString('es-BO', {
    timeZone: 'America/La_Paz', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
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

  // ---------- 🎬 Videos cargados (subidos aparte, listos para agregar a un día) ----------
  const [library, setLibrary] = useState([]);
  useEffect(() => {
    fetch('/api/admin/library', { cache: 'no-store' })
      .then((r) => r.json()).then((d) => setLibrary(d.videos || [])).catch(() => {});
  }, []);
  const usedIn = (url) => dates.filter((d) => (rows[d]?.videos || []).some((v) => String(v).split('#')[0] === url));

  const [useLib, setUseLib] = useState(false);
  async function addLibraryVideo(url) {
    if (form.videos.some((v) => String(v).split('#')[0] === url)) { setStatus('Ese video ya está en este día.'); return; }
    const next = { ...form, videos: [...form.videos, url] };
    setForm(next);
    setUseLib(false);
    await save(next, '✅ Video agregado. Elige abajo su tamaño, si arranca solo, si suena la música, etc.');
  }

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
        setAllPacks(d.packs || {});
        if (d.closing) setClosing({ ...CLOSING_EMPTY, ...d.closing });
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
      const res = await saveInLine('/api/admin/settings', {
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

  // ---------- 🏁 Cierre del calendario ----------
  const [closing, setClosing] = useState(CLOSING_EMPTY);
  const [closeStatus, setCloseStatus] = useState('');
  const toLocalInput = (ms) => { if (!ms) return ''; const d = new Date(ms); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  async function saveClosing(next, okMsg) {
    setCloseStatus('Guardando…');
    try {
      const res = await saveInLine('/api/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ closing: next }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'No se pudo guardar');
      setClosing({ ...CLOSING_EMPTY, ...d.closing });
      channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: {} });
      setCloseStatus(okMsg);
    } catch (err) { setCloseStatus(`Error: ${err.message}`); }
  }

  // ---------- 🎁 Paquetes de stickers (biblioteca, solo tú) ----------
  const [allPacks, setAllPacks] = useState({});

  // ---------- Extras de cada día: mensaje secreto y contraseña ----------
  const [allExtras, setAllExtras] = useState({});
  const [ex, setEx] = useState(EXTRA_EMPTY);
  // Los extras llevan adentro el día al que pertenecen (__date), para no guardarlos nunca en otro día
  useEffect(() => { setEx({ ...EXTRA_EMPTY, ...(allExtras[sel] || {}), __date: sel }); }, [sel, allExtras]);
  const setX = (k, v) => setEx((e) => ({ ...e, [k]: v }));

  // ¿Hay cambios que ella todavía NO ve?
  const exSaved = { ...EXTRA_EMPTY, ...(allExtras[sel] || {}) };
  const { __date: exDate, ...exData } = ex;
  const exDirty = exDate === sel && JSON.stringify({ ...EXTRA_EMPTY, ...exData }) !== JSON.stringify(exSaved);
  const savedRow = rows[sel] || {};
  const textDirty = (form.title || '') !== (savedRow.title || '') || (form.message || '') !== (savedRow.message || '');

  // Los textos de los extras (mensaje secreto, contraseña, pista) se guardan solos
  // 1 segundo después de que dejas de escribir. Si falla (por ejemplo, sin internet), reintenta solo.
  const [exRetry, setExRetry] = useState(0);
  useEffect(() => {
    if (!exDirty || ex.__date !== sel) return;
    if (ex.pass_on && !String(ex.password || '').trim()) return; // falta la contraseña
    if (ex.secret_on && !String(ex.secret || '').trim()) return; // falta el mensaje
    let retry = null;
    const t = setTimeout(async () => {
      const okSave = await saveExtras(ex, '✅ Guardado automáticamente. Ella ya lo ve así.');
      if (!okSave) retry = setTimeout(() => setExRetry((n) => n + 1), 3000);
    }, 1000);
    return () => { clearTimeout(t); clearTimeout(retry); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ex, exDirty, exRetry]);

  async function saveExtras(next = ex, okMsg = '✅ Extras guardados.') {
    if (next.__date && next.__date !== sel) return false; // son de otro día: no se guardan aquí
    if (next.pass_on && !String(next.password || '').trim()) {
      setStatus('🔐 Escribe la contraseña y luego presiona "Guardar día".');
      return false;
    }
    try {
      const res = await saveInLine('/api/admin/extras', {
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
    if (next[key] && key === 'gift_on' && !allPacks[next.gift_pack]) {
      const first = Object.keys(allPacks)[0];
      if (!first) {
        setEx({ ...next, gift_on: false });
        setStatus('🎁 Primero crea un paquete en "Mis paquetes de stickers" (arriba).');
        return;
      }
      next.gift_pack = first;
      setEx(next);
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
      const res = await saveInLine('/api/admin/settings', {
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

  // 📋 Envuelve en [[ ]] lo que seleccionaste en un cuadro de texto: ella verá esa parte con un botón para copiar
  const messageRef = useRef(null);
  const secretRef = useRef(null);
  function makeCopyable(ref, value, apply) {
    const el = ref.current;
    if (!el) return;
    const a = el.selectionStart;
    const b = el.selectionEnd;
    if (a === b) {
      setStatus('📋 Primero selecciona con el mouse la parte que ella podrá copiar (por ejemplo, la contraseña).');
      return;
    }
    const raw = value.slice(a, b);
    const lead = raw.match(/^\s*/)[0];
    const trail = raw.match(/\s*$/)[0];
    const core = raw.trim().replace(/^\[\[|\]\]$/g, '');
    const next = value.slice(0, a) + lead + `[[${core}]]` + trail + value.slice(b);
    apply(next);
    setStatus('✅ Listo: esa parte tendrá un botón 📋 para copiar. Mira la vista previa →');
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a, a + lead.length + core.length + 4 + trail.length); });
  }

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
    if (nextOpts.wa && !opts.stk) {
      setBusy(true);
      setStatus(isGifUrl(src) ? 'Convirtiendo el GIF en sticker animado…' : 'Preparando el sticker para WhatsApp…');
      try {
        let url;
        if (isGifUrl(src)) {
          const r = await serverSticker(src, 'animated');
          url = r.url;
          if (r.warning) setStatus(`⚠️ ${r.warning}`);
        } else {
          const sticker = await makeSticker(src);
          url = await uploadFile(sticker, sel, { raw: true });
        }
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

      <div className={`card closing-admin ${closing.enabled ? 'on' : ''}`}>
        <h2>🏁 Cierre del calendario <small>· el último mensaje y cuándo se cierra todo</small></h2>
        <label className="lbl">💌 Mensaje final (lo verá en la pantalla de despedida)</label>
        <textarea rows={6} value={closing.message} placeholder="Espero que te hayan encantado todos estos detallitos…" onChange={(e) => setClosing((c) => ({ ...c, message: e.target.value }))} />
        <label className="lbl">🕛 Fecha y hora de cierre (hora de tu compu)</label>
        <input type="datetime-local" value={toLocalInput(closing.at)} onChange={(e) => setClosing((c) => ({ ...c, at: e.target.value ? new Date(e.target.value).getTime() : 0 }))} />
        <label className="lbl">Después del cierre:</label>
        <div className="radio-row">
          <label className="opt"><input type="radio" name="mem" checked={closing.memories === 'both'} onChange={() => setClosing((c) => ({ ...c, memories: 'both' }))} /> 💞 Ella también puede volver a ver los recuerdos</label>
          <label className="opt"><input type="radio" name="mem" checked={closing.memories === 'admin'} onChange={() => setClosing((c) => ({ ...c, memories: 'admin' }))} /> 🔒 Solo yo (ella ve solo la despedida)</label>
        </div>
        <div className="admin-actions">
          <button
            className="btn primary"
            disabled={!closing.at}
            onClick={() => {
              if (closing.at <= Date.now() && !window.confirm('Esa hora ya pasó: el calendario se cerrará AHORA. ¿Seguro?')) return;
              saveClosing({ ...closing, enabled: true }, '🏁 Listo: ella ya ve la cuenta regresiva del cierre.');
            }}
          >{closing.enabled ? '💾 Guardar cambios del cierre' : '🏁 Finalizar el calendario'}</button>
          <button className="btn" onClick={() => saveClosing({ ...closing, enabled: false }, '💾 Guardado sin programar el cierre.')}>
            {closing.enabled ? 'Cancelar cierre' : 'Guardar sin programar'}
          </button>
          <a className="btn" href={`/c/${token}?preview=1&cierre=1`} target="_blank" rel="noreferrer">👀 Ver cómo queda el cierre</a>
        </div>
        <p className="hint">
          {closing.enabled
            ? (closing.at > Date.now() ? `⏳ Programado: se cierra el ${new Date(closing.at).toLocaleString('es-BO')}. Ella ve la cuenta regresiva.` : '✅ Cerrado: ella ya ve la pantalla de despedida.')
            : 'Todavía sin programar. El mensaje final solo se le envía cuando llega la hora.'}
        </p>
        {closeStatus && <p className="status">{closeStatus}</p>}
      </div>

      <History dates={dates} rows={rows} extras={allExtras} packs={allPacks} today={today} />

      <Packs
        packs={allPacks}
        setPacks={setAllPacks}
        onChanged={() => channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: {} })}
      />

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
            {rows[sel]?.opened_at && ` 👀 Lo vio por última vez el ${new Date(rows[sel].opened_at).toLocaleString('es-BO')}.`}
          </p>

          <label>Título</label>
          <input value={form.title} onChange={(e) => set('title', e.target.value)} />

          <label>Mensaje</label>
          <textarea ref={messageRef} rows={7} value={form.message} onChange={(e) => set('message', e.target.value)} />
          <div className="copy-tools">
            <button type="button" className="btn small-btn" onClick={() => makeCopyable(messageRef, form.message, (v) => set('message', v))}>
              📋 Hacer copiable lo seleccionado
            </button>
            <span className="hint">o escribe entre corchetes dobles: <code>[[texto]]</code></span>
          </div>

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
                    <div className="video-format">
                      <select className="mini-select" value={opts.size} onChange={(e) => setOpt('videos', i, 'size', e.target.value)} disabled={busy} title="Tamaño">
                        {Object.entries(PHOTO_SIZES).map(([k, l]) => <option key={k} value={k}>📐 {l}</option>)}
                      </select>
                      {!yt && (
                        <label className="opt small">
                          <input
                            type="checkbox"
                            checked={opts.fit !== 'cover'}
                            onChange={(e) => setOpt('videos', i, 'fit', e.target.checked ? 'natural' : 'cover')}
                            disabled={busy}
                          />
                          🖼️ Completo (forma original)
                        </label>
                      )}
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
          {library.length > 0 && (
            <div className={`lib-pick ${useLib ? 'on' : ''}`}>
              <label className="opt">
                <input type="checkbox" checked={useLib} onChange={() => setUseLib((x) => !x)} disabled={busy} />
                📂 Usar un video ya cargado ({library.filter((v) => usedIn(v.url).length === 0).length} sin usar)
              </label>
              {useLib && library.map((v) => {
                const used = usedIn(v.url);
                const here = used.includes(sel);
                return (
                  <div key={v.url} className="library-item">
                    <video src={`${v.url}#t=1`} preload="metadata" muted playsInline />
                    <div className="library-info">
                      <b>Video · {v.mb} MB</b>
                      <p className="hint">{used.length ? `Ya está en: ${used.map((d) => prettyDate(d)).join(', ')}` : 'Todavía sin usar'}</p>
                      <button className="btn primary" onClick={() => addLibraryVideo(v.url)} disabled={busy || here}>
                        {here ? 'Ya está en este día' : 'Agregar a este día'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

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
                  ref={secretRef}
                  rows={3}
                  placeholder="Lo que ella descubrirá… ej: Contraseña: [[liliwill]]"
                  value={ex.secret}
                  onChange={(e) => setX('secret', e.target.value)}
                />
                <div className="copy-tools">
                  <button type="button" className="btn small-btn" onClick={() => makeCopyable(secretRef, ex.secret, (v) => setX('secret', v))}>
                    📋 Hacer copiable lo seleccionado
                  </button>
                  <span className="hint">Ej: <code>Contraseña: [[liliwill]]</code> → solo “liliwill” tendrá el botón 📋</span>
                </div>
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

            {(() => {
              const lastOpen = rows[sel]?.opened_at ? Date.parse(rows[sel].opened_at) : 0;
              const pending = ex.notify_at > 0 && ex.notify_at > lastOpen;
              const seenIt = ex.notify_at > 0 && !pending;
              return (
                <div className={`notify-box ${pending ? 'on' : ''}`}>
                  <label className="opt">
                    <input
                      type="checkbox"
                      checked={pending}
                      disabled={busy || sel > today}
                      onChange={() => saveExtras({ ...ex, notify_at: pending ? 0 : Date.now() }, pending ? '✅ Aviso quitado.' : '📣 Listo: ella verá "Hay algo nuevo" en este día.')}
                    />
                    📣 Avisarle que hay algo nuevo en este día
                  </label>
                  <p className="hint">
                    {sel > today ? 'Este día todavía tiene candado: ella lo verá cuando llegue la fecha.'
                      : pending ? '⏳ Pendiente: ella todavía NO lo ha visto.'
                      : seenIt ? `✅ Ella ya lo vio${lastOpen ? ' el ' + new Date(lastOpen).toLocaleString('es-BO', { timeZone: 'America/La_Paz', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}.`
                      : lastOpen ? `👀 Lo vio por última vez el ${new Date(lastOpen).toLocaleString('es-BO', { timeZone: 'America/La_Paz', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`
                      : 'Ella todavía no abrió este día.'}
                  </p>
                </div>
              );
            })()}

            <label className="opt">
              <input type="checkbox" checked={ex.gift_on} onChange={() => toggleExtra('gift_on')} disabled={busy} />
              🎁 Regalo de stickers este día
            </label>
            {ex.gift_on && (
              <div className="extra-box">
                {!allPacks[ex.gift_pack] && (
                  <p className="warn-box">⚠️ El paquete que habías elegido ya no existe. Elige otro abajo, o ella no verá ningún regalo.</p>
                )}
                <select
                  className="mini-select big"
                  value={ex.gift_pack}
                  disabled={busy}
                  onChange={(e) => { const next = { ...ex, gift_pack: e.target.value }; setEx(next); saveExtras(next, '✅ Regalo guardado.'); }}
                >
                  {!allPacks[ex.gift_pack] && <option value="">— Elige un paquete —</option>}
                  {Object.values(allPacks).map((pk) => (
                    <option key={pk.id} value={pk.id}>{pk.name} ({pk.useLink ? '🔗 link' : `${pk.stickers.length} stickers`})</option>
                  ))}
                </select>
                <p className="hint">Ella verá una cajita de regalo 🎁 en este día. El paquete no le llega a su celular hasta que el día se abra.</p>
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
            <button className={`btn primary ${textDirty ? 'pulse-save' : ''}`} onClick={saveAll} disabled={busy}>
              {textDirty ? '💾 Guardar día (hay cambios sin guardar)' : 'Guardar día'}
            </button>
            <span className="status">{status}</span>
          </div>
        </section>

        <Preview date={sel} form={form} extras={ex} packs={allPacks} unsaved={textDirty || exDirty} />
      </div>
    </main>
  );
}
