'use client';
import { useState } from 'react';
import { isGif, compressImage, makeSticker, serverSticker, uploadFile, saveInLine } from './uploads';

// 🎁 Biblioteca de paquetes de stickers (solo tú la ves).
// Cada imagen que subes se convierte sola en sticker de WhatsApp:
//  - imagen quieta -> WebP 512x512 (< 100 KB), con opción "Quitar fondo blanco"
//  - GIF           -> WebP ANIMADO 512x512 (< 500 KB), lo hace el servidor
// El primer sticker se usa para el ícono del paquete (96x96).
const newId = () => Math.random().toString(36).slice(2, 10);

async function deleteFile(url) {
  if (!url) return;
  await fetch('/api/admin/file', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  }).catch(() => {});
}

export default function Packs({ packs, setPacks, onChanged }) {
  const [busy, setBusy] = useState('');
  const [status, setStatus] = useState('');
  const list = Object.values(packs || {});

  async function persist(next, okMsg) {
    const res = await saveInLine('/api/admin/packs', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packs: next }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'No se pudo guardar');
    setPacks(d.packs);
    onChanged?.();
    if (okMsg) setStatus(okMsg);
    return d.packs;
  }

  async function refreshTray(pack) {
    const first = pack.stickers[0];
    if (!first) return { ...pack, tray: '' };
    const { url } = await serverSticker(first.url, 'tray');
    if (pack.tray) deleteFile(pack.tray);
    return { ...pack, tray: url };
  }

  async function createPack() {
    const name = window.prompt('Nombre del paquete de stickers:', 'Nuestros stickers 💗');
    if (!name) return;
    const id = newId();
    try {
      await persist({ ...packs, [id]: { id, name: name.slice(0, 60), tray: '', stickers: [] } }, '✅ Paquete creado. Ahora agrégale stickers.');
    } catch (err) { setStatus(`Error: ${err.message}`); }
  }

  async function rename(pack, name) {
    if (!name.trim() || name === pack.name) return;
    try { await persist({ ...packs, [pack.id]: { ...pack, name: name.trim().slice(0, 60) } }, '✅ Nombre guardado.'); } catch (err) { setStatus(`Error: ${err.message}`); }
  }

  async function addStickers(pack, files) {
    const room = 30 - pack.stickers.length;
    const todo = Array.from(files).slice(0, room);
    if (!todo.length) { setStatus('Este paquete ya tiene 30 stickers (el máximo de WhatsApp).'); return; }
    setBusy(pack.id);
    let stickers = [...pack.stickers];
    const avisos = [];
    for (const [i, file] of todo.entries()) {
      setStatus(`Preparando sticker ${i + 1} de ${todo.length}…`);
      try {
        if (isGif(file.name)) {
          const orig = await uploadFile(file, 'packs', { raw: true });
          const r = await serverSticker(orig, 'animated');
          if (r.warning) avisos.push(r.warning);
          stickers.push({ id: newId(), orig, url: r.url, anim: true, nobg: false });
        } else {
          const prepared = await compressImage(file); // también borra la ubicación GPS y datos ocultos
          const orig = await uploadFile(prepared, 'packs', { raw: true });
          const st = await makeSticker(orig);
          const url = await uploadFile(st, 'packs', { raw: true });
          stickers.push({ id: newId(), orig, url, anim: false, nobg: false });
        }
      } catch (err) {
        avisos.push(`"${file.name}": ${err.message}`);
      }
    }
    try {
      let next = { ...pack, stickers };
      if (!pack.tray || !pack.stickers.length) next = await refreshTray(next);
      await persist({ ...packs, [pack.id]: next },
        avisos.length ? `⚠️ Listo, con avisos: ${avisos.join(' · ')}` : `✅ ${todo.length} sticker(s) agregados.`);
    } catch (err) { setStatus(`Error: ${err.message}`); }
    setBusy('');
  }

  // 🔗 Paquete como link: solo links https (por ejemplo Sticker.ly)
  async function setLink(pack, patch) {
    const next = { ...pack, ...patch };
    if (next.useLink && next.link && !/^https:\/\/\S{4,}$/.test(next.link.trim())) {
      setStatus('El link tiene que empezar con https:// (cópialo completo desde la página del paquete).');
      return;
    }
    try {
      await persist({ ...packs, [pack.id]: { ...next, link: (next.link || '').trim() } },
        next.useLink ? (next.link ? '✅ Listo: ella recibirá el link del paquete.' : '🔗 Pega el link del paquete.') : '✅ Ella recibirá los stickers que subiste.');
    } catch (err) { setStatus(`Error: ${err.message}`); }
  }

  async function toggleNoBg(pack, idx) {
    const st = pack.stickers[idx];
    setBusy(pack.id);
    setStatus(st.nobg ? 'Devolviendo el fondo…' : 'Quitando el fondo blanco…');
    try {
      const file = await makeSticker(st.orig, { nobg: !st.nobg });
      const url = await uploadFile(file, 'packs', { raw: true });
      deleteFile(st.url);
      let next = { ...pack, stickers: pack.stickers.map((x, j) => (j === idx ? { ...x, url, nobg: !x.nobg } : x)) };
      if (idx === 0) next = await refreshTray(next);
      await persist({ ...packs, [pack.id]: next }, '✅ Sticker actualizado.');
    } catch (err) { setStatus(`Error: ${err.message}`); }
    setBusy('');
  }

  async function move(pack, idx, dir) {
    const j = idx + dir;
    if (j < 0 || j >= pack.stickers.length) return;
    const stickers = [...pack.stickers];
    [stickers[idx], stickers[j]] = [stickers[j], stickers[idx]];
    setBusy(pack.id);
    try {
      let next = { ...pack, stickers };
      if (idx === 0 || j === 0) next = await refreshTray(next);
      await persist({ ...packs, [pack.id]: next });
    } catch (err) { setStatus(`Error: ${err.message}`); }
    setBusy('');
  }

  async function removeSticker(pack, idx) {
    if (!window.confirm('¿Borrar este sticker del paquete?')) return;
    const st = pack.stickers[idx];
    setBusy(pack.id);
    try {
      let next = { ...pack, stickers: pack.stickers.filter((_, j) => j !== idx) };
      if (idx === 0) next = await refreshTray(next);
      await persist({ ...packs, [pack.id]: next }, '🗑️ Sticker borrado.');
      deleteFile(st.url);
      deleteFile(st.orig);
    } catch (err) { setStatus(`Error: ${err.message}`); }
    setBusy('');
  }

  async function removePack(pack) {
    if (!window.confirm(`¿Borrar el paquete "${pack.name}" y todos sus stickers? Los días que lo regalaban quedarán sin regalo.`)) return;
    const next = { ...packs };
    delete next[pack.id];
    try {
      await persist(next, '🗑️ Paquete borrado.');
      for (const st of pack.stickers) { deleteFile(st.url); deleteFile(st.orig); }
      deleteFile(pack.tray);
    } catch (err) { setStatus(`Error: ${err.message}`); }
  }

  return (
    <div className="card packs-card">
      <div className="visits-head">
        <h2>🎁 Mis paquetes de stickers <small>· solo tú los ves · ella los recibe como regalo en el día que elijas</small></h2>
        <button className="btn" onClick={createPack} disabled={!!busy}>➕ Nuevo paquete</button>
      </div>
      {list.length === 0 && <p className="hint">Todavía no tienes paquetes. Crea uno y súbele imágenes o GIFs: se convierten solos en stickers de WhatsApp.</p>}

      {list.map((pack) => {
        const n = pack.stickers.length;
        return (
          <div key={pack.id} className="pack">
            <div className="pack-head">
              {pack.tray ? <img className="pack-tray" src={pack.tray} alt="" /> : <span className="pack-tray empty">🎁</span>}
              <input className="pack-name" defaultValue={pack.name} onBlur={(e) => rename(pack, e.target.value)} />
              {pack.useLink ? (
                <span className="pack-count">🔗 Se envía como link</span>
              ) : (
                <span className={`pack-count ${n < 3 ? 'warn' : ''}`}>
                  {n}/30 {n < 3 ? '· mínimo 3 para un paquete de WhatsApp' : ''}
                </span>
              )}
              <button className="btn" onClick={() => removePack(pack)} disabled={busy === pack.id}>🗑️</button>
            </div>

            {/* 🔗 Enviar como link (arriba de los stickers) */}
            <div className={`pack-link ${pack.useLink ? 'on' : ''}`}>
              <label className="opt">
                <input type="checkbox" checked={!!pack.useLink} onChange={() => setLink(pack, { useLink: !pack.useLink })} disabled={busy === pack.id} />
                🔗 Enviar como link (el paquete ya está armado en otra página)
              </label>
              {pack.useLink && (
                <>
                  <input
                    className="pack-link-input"
                    placeholder="Pega aquí el link del paquete, ej. https://sticker.ly/s/XXXX"
                    defaultValue={pack.link || ''}
                    onBlur={(e) => { if (e.target.value.trim() !== (pack.link || '')) setLink(pack, { link: e.target.value }); }}
                    inputMode="url"
                  />
                  <label className="opt small">
                    <input type="checkbox" checked={!!pack.linkLocked} onChange={() => setLink(pack, { linkLocked: !pack.linkLocked })} disabled={busy === pack.id} />
                    🔒 Ese paquete pide contraseña
                  </label>
                  {pack.linkLocked && (
                    <input
                      className="pack-link-input"
                      placeholder="Contraseña del paquete (ella la verá con un botón para copiarla)"
                      defaultValue={pack.linkPassword || ''}
                      onBlur={(e) => { if (e.target.value !== (pack.linkPassword || '')) setLink(pack, { linkPassword: e.target.value }); }}
                      autoComplete="off"
                    />
                  )}
                  <p className="hint">
                    Con este check marcado, ella recibe <b>solo el link</b> (los stickers subidos de abajo no se le envían).
                    {pack.link && <> · <a href={pack.link} target="_blank" rel="noopener noreferrer">Probar el link ↗</a></>}
                  </p>
                </>
              )}
            </div>

            <div className={`pack-grid ${pack.useLink ? 'muted' : ''}`}>
              {pack.stickers.map((st, i) => (
                <div key={st.id || st.url} className="pack-sticker">
                  <div className="pack-img">
                    <img src={st.url} alt="" />
                    {st.anim && <span className="thumb-tag">animado</span>}
                    <button className="pack-x" onClick={() => removeSticker(pack, i)} disabled={busy === pack.id} aria-label="Borrar">✕</button>
                  </div>
                  <div className="pack-moves">
                    <button onClick={() => move(pack, i, -1)} disabled={busy === pack.id || i === 0} aria-label="Mover a la izquierda">◀</button>
                    <button onClick={() => move(pack, i, 1)} disabled={busy === pack.id || i === n - 1} aria-label="Mover a la derecha">▶</button>
                  </div>
                  {!st.anim && (
                    <label className="opt small">
                      <input type="checkbox" checked={st.nobg} onChange={() => toggleNoBg(pack, i)} disabled={busy === pack.id} />
                      Quitar fondo blanco
                    </label>
                  )}
                </div>
              ))}
            </div>

            <label className={`btn file-btn ${busy === pack.id ? 'disabled' : ''} ${pack.useLink ? 'muted' : ''}`}>
              {busy === pack.id ? 'Preparando…' : '➕ Agregar stickers (imágenes o GIFs)'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,.gif"
                multiple
                hidden
                disabled={!!busy}
                onChange={(e) => {
                  // Copiar la lista ANTES de limpiar el selector (si no, queda vacía)
                  const f = Array.from(e.target.files || []);
                  e.target.value = '';
                  if (f.length) addStickers(pack, f);
                }}
              />
            </label>
          </div>
        );
      })}
      {status && <p className="status">{status}</p>}
      <p className="hint">Consejo: para que queden lindos, usa imágenes con <b>fondo transparente</b> (PNG) o marca “Quitar fondo blanco”. Los GIF se vuelven stickers animados.</p>
    </div>
  );
}
