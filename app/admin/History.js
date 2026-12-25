'use client';
import { useState } from 'react';
import { prettyDate } from '@/lib/dates';
import { parseMedia, downloadUrl, isGifUrl, VIDEO_DEFAULTS, PHOTO_DEFAULTS } from '@/lib/media';

// 📜 Historial: todo lo que pusiste en cada día, con descargas (solo en tu panel).
const plain = (t) => String(t || '').replace(/\[\[([\s\S]+?)\]\]/g, '$1');
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('es-BO', { timeZone: 'America/La_Paz', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fileOf = (url) => decodeURIComponent(String(url).split('#')[0].split('?')[0].split('/').pop());

function dayInfo(date, row = {}, ex = {}, packs = {}) {
  const photos = (row.photos || []).map((p) => parseMedia(p, PHOTO_DEFAULTS).src);
  const videos = (row.videos?.length ? row.videos : [row.video_url]).filter(Boolean).map((v) => parseMedia(v, VIDEO_DEFAULTS).src);
  const pack = ex.gift_on ? packs[ex.gift_pack] : null;
  return {
    date,
    title: row.title || '',
    message: plain(row.message),
    photos: photos.filter((u) => !isGifUrl(u)),
    gifs: photos.filter((u) => isGifUrl(u)),
    videos,
    music: row.music_url || '',
    secret: ex.secret_on && ex.secret ? { text: plain(ex.secret), mode: ex.secret_mode === 'scratch' ? 'raspar' : 'mantener presionado' } : null,
    password: ex.pass_on && ex.password ? { pass: ex.password, hint: ex.hint } : null,
    gift: pack ? (pack.useLink ? `${pack.name} (link: ${pack.link}${pack.linkLocked ? `, contraseña: ${pack.linkPassword}` : ''})` : `${pack.name} (${pack.stickers.length} stickers)`) : '',
    seen: row.opened_at || '',
    updated: row.updated_at || '',
  };
}

function save(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function toTxt(list) {
  return list.map((d) => [
    `===== ${prettyDate(d.date).toUpperCase()} =====`,
    `Título: ${d.title}`,
    d.message && `Mensaje:\n${d.message}`,
    d.secret && `Mensaje secreto (${d.secret.mode}): ${d.secret.text}`,
    d.password && `Contraseña del día: ${d.password.pass}${d.password.hint ? ` (pista: ${d.password.hint})` : ''}`,
    d.gift && `Regalo de stickers: ${d.gift}`,
    d.photos.length && `Fotos (${d.photos.length}):\n${d.photos.join('\n')}`,
    d.gifs.length && `GIFs (${d.gifs.length}):\n${d.gifs.join('\n')}`,
    d.videos.length && `Videos (${d.videos.length}):\n${d.videos.join('\n')}`,
    d.music && `Canción: ${d.music}`,
    `Visto por ella: ${d.seen ? fmt(d.seen) : 'todavía no'}`,
  ].filter(Boolean).join('\n')).join('\n\n');
}

function toHtml(list, forPrint) {
  const rows = list.map((d) => `
    <section>
      <h2>${esc(prettyDate(d.date))}${d.title ? ' · ' + esc(d.title) : ''}</h2>
      ${d.message ? `<p>${esc(d.message).replace(/\n/g, '<br>')}</p>` : ''}
      ${d.secret ? `<p><b>Mensaje secreto (${esc(d.secret.mode)}):</b> ${esc(d.secret.text)}</p>` : ''}
      ${d.password ? `<p><b>Contraseña:</b> ${esc(d.password.pass)}${d.password.hint ? ` · pista: ${esc(d.password.hint)}` : ''}</p>` : ''}
      ${d.gift ? `<p><b>Regalo:</b> ${esc(d.gift)}</p>` : ''}
      ${[...d.photos, ...d.gifs].length ? `<div class="ph">${[...d.photos, ...d.gifs].map((u) => `<img src="${esc(u)}" width="140">`).join(' ')}</div>` : ''}
      ${d.videos.length ? `<p><b>Videos:</b> ${d.videos.map((u) => `<a href="${esc(u)}">${esc(fileOf(u))}</a>`).join(', ')}</p>` : ''}
      ${d.music ? `<p><b>Canción:</b> <a href="${esc(d.music)}">${esc(fileOf(d.music))}</a></p>` : ''}
      <p class="s">Visto por ella: ${d.seen ? esc(fmt(d.seen)) : 'todavía no'}</p>
    </section>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Nuestro Diciembre</title><style>
    body{font-family:Georgia,serif;color:#3a1220;max-width:780px;margin:24px auto;padding:0 16px}
    h1{font-style:italic} h2{font-size:18px;border-bottom:1px solid #e8c9cf;padding-bottom:4px;margin-top:22px}
    p{line-height:1.5} .s{color:#9b5a68;font-size:13px} img{border-radius:8px;margin:2px;object-fit:cover;height:140px}
    section{break-inside:avoid}
  </style></head><body><h1>Nuestro Diciembre 💌</h1>${rows}${forPrint ? '<script>window.onload=()=>setTimeout(()=>window.print(),600)</script>' : ''}</body></html>`;
}

function toCsv(list) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Fecha', 'Título', 'Mensaje', 'Mensaje secreto', 'Contraseña', 'Regalo', 'Fotos', 'GIFs', 'Videos', 'Canción', 'Visto por ella'];
  const lines = list.map((d) => [prettyDate(d.date), d.title, d.message, d.secret?.text || '', d.password?.pass || '', d.gift,
    d.photos.join(' '), d.gifs.join(' '), d.videos.join(' '), d.music, d.seen ? fmt(d.seen) : 'no'].map(q).join(';'));
  return '﻿sep=;\n' + [head.map(q).join(';'), ...lines].join('\n');
}

export default function History({ dates, rows, extras, packs, today }) {
  const [openDay, setOpenDay] = useState(null);
  const [show, setShow] = useState(false);
  const [zipState, setZipState] = useState('');
  const list = dates.map((d) => dayInfo(d, rows[d], extras[d], packs));
  const filled = list.filter((d) => d.title || d.message || d.photos.length || d.gifs.length || d.videos.length || d.music || d.secret || d.gift);

  async function zipPhotos() {
    const items = filled.flatMap((d) => [...d.photos, ...d.gifs].map((u, i) => ({ u, name: `${d.date}_${i + 1}_${fileOf(u)}` })));
    if (!items.length) { setZipState('No hay fotos.'); return; }
    const { zipSync } = await import('fflate');
    const entries = {};
    for (const [i, it] of items.entries()) {
      setZipState(`Descargando foto ${i + 1} de ${items.length}…`);
      try { entries[it.name] = new Uint8Array(await (await fetch(it.u)).arrayBuffer()); } catch {}
    }
    setZipState('Armando el .zip…');
    save('nuestro-diciembre-fotos.zip', zipSync(entries, { level: 0 }), 'application/zip');
    setZipState(`✅ ${Object.keys(entries).length} fotos/GIFs descargados.`);
  }

  return (
    <div className="card history-card">
      <div className="visits-head">
        <h2>📜 Historial <small>· todo lo que pusiste, día por día (solo tú lo ves)</small></h2>
        <button className="btn" onClick={() => setShow((x) => !x)}>{show ? 'Ocultar' : `Ver (${filled.length} días con contenido)`}</button>
      </div>
      {show && (
        <>
          <div className="history-actions">
            <span className="hint">Descargar todo:</span>
            <button className="btn" onClick={() => save('nuestro-diciembre.txt', toTxt(filled), 'text/plain;charset=utf-8')}>📄 TXT</button>
            <button className="btn" onClick={() => save('nuestro-diciembre.doc', toHtml(filled, false), 'application/msword')}>📝 Word</button>
            <button className="btn" onClick={() => save('nuestro-diciembre.csv', toCsv(filled), 'text/csv;charset=utf-8')}>📊 Excel</button>
            <button className="btn" onClick={() => { const w = window.open('', '_blank'); if (w) { w.document.write(toHtml(filled, true)); w.document.close(); } }}>🖨️ PDF</button>
            <button className="btn" onClick={zipPhotos}>🖼️ Fotos y GIFs (.zip)</button>
          </div>
          {zipState && <p className="status">{zipState}</p>}
          <div className="history-list">
            {list.map((d) => {
              const open = openDay === d.date;
              const counts = [d.photos.length && `📸 ${d.photos.length}`, d.gifs.length && `GIF ${d.gifs.length}`, d.videos.length && `🎬 ${d.videos.length}`, d.music && '🎵', d.secret && '🤫', d.password && '🔐', d.gift && '🎁'].filter(Boolean).join('  ');
              return (
                <div key={d.date} className={`history-day ${open ? 'open' : ''} ${d.date > today ? 'future' : ''}`}>
                  <button className="history-head" onClick={() => setOpenDay(open ? null : d.date)}>
                    <b>{d.date.slice(8)}/{d.date.slice(5, 7)}</b>
                    <span className="t">{d.title || '(sin título)'}</span>
                    <span className="c">{counts}</span>
                    <span className="v">{d.date > today ? '🔒' : d.seen ? '👀 visto' : '— sin ver'}</span>
                  </button>
                  {open && (
                    <div className="history-body">
                      <p className="hint">Última modificación: {fmt(d.updated) || '—'} · Visto por ella: {d.seen ? fmt(d.seen) : 'todavía no'}</p>
                      {d.message && <p className="h-msg">{d.message}</p>}
                      {d.secret && <p><b>🤫 Secreto ({d.secret.mode}):</b> {d.secret.text}</p>}
                      {d.password && <p><b>🔐 Contraseña:</b> {d.password.pass}{d.password.hint && ` · pista: ${d.password.hint}`}</p>}
                      {d.gift && <p><b>🎁 Regalo:</b> {d.gift}</p>}
                      {[...d.photos, ...d.gifs].length > 0 && (
                        <div className="thumbs">
                          {[...d.photos, ...d.gifs].map((u) => (
                            <a key={u} href={downloadUrl(u, fileOf(u))} download title="Descargar"><img src={u} alt="" /></a>
                          ))}
                        </div>
                      )}
                      {d.videos.map((u) => (
                        <p key={u} className="h-file">🎬 <a href={downloadUrl(u, fileOf(u))} download>Descargar video</a> · <a href={u} target="_blank" rel="noopener noreferrer">verlo</a></p>
                      ))}
                      {d.music && <p className="h-file">🎵 <a href={downloadUrl(d.music, fileOf(d.music))} download>Descargar canción</a></p>}
                      {!d.message && !d.title && !counts && <p className="hint">Este día no tiene contenido todavía.</p>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
