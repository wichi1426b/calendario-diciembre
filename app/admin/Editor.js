'use client';
import { useEffect, useRef, useState } from 'react';
import { supabaseBrowser, channelName } from '@/lib/supabaseBrowser';
import { SPECIALS, prettyDate, allDates } from '@/lib/dates';

const BUCKET = 'calendario';
const EMPTY = { title: '', message: '', photos: [], videos: [], music_url: '' };

async function uploadFile(file, date) {
  const res = await fetch('/api/admin/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: file.name, date }),
  });
  const info = await res.json();
  if (!res.ok) throw new Error(info.error || 'No se pudo preparar la subida');
  const { error } = await supabaseBrowser()
    .storage.from(BUCKET)
    .uploadToSignedUrl(info.path, info.token, file, { contentType: file.type });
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

  useEffect(() => {
    const r = rows[sel];
    setForm(r ? {
      title: r.title || '',
      message: r.message || '',
      photos: r.photos || [],
      videos: (r.videos && r.videos.length ? r.videos : [r.video_url]).filter(Boolean),
      music_url: r.music_url || '',
    } : EMPTY);
    setStatus('');
  }, [sel, rows]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    setBusy(true);
    setStatus('Guardando…');
    const res = await fetch('/api/admin/days', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: sel, ...form }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setStatus(`Error: ${data.error}`); return; }
    setRows((r) => ({ ...r, [sel]: data.day }));
    channelRef.current?.send({ type: 'broadcast', event: 'refresh', payload: { date: sel } });
    setStatus('✅ Guardado. Ella ya lo ve actualizado.');
  }

  async function onUpload(e, kind) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    try {
      for (const [i, file] of files.entries()) {
        setStatus(`Subiendo ${i + 1} de ${files.length}…`);
        const url = await uploadFile(file, sel);
        if (kind === 'photos' || kind === 'videos') setForm((f) => ({ ...f, [kind]: [...f[kind], url] }));
        else set(kind, url);
      }
      setStatus('Archivo subido. No olvides presionar "Guardar día".');
    } catch (err) {
      setStatus(`Error al subir: ${err.message}`);
    }
    setBusy(false);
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

          <label>Fotos</label>
          <div className="thumbs">
            {form.photos.map((src, i) => (
              <div key={src + i} className="thumb">
                <img src={src} alt="" />
                <button onClick={() => set('photos', form.photos.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
          </div>
          <input type="file" accept="image/*" multiple onChange={(e) => onUpload(e, 'photos')} disabled={busy} />

          <label>Videos (sube archivos o pega links de YouTube)</label>
          {form.videos.map((v, i) => (
            <div key={i} className="video-row">
              <input
                placeholder="https://youtu.be/..."
                value={v}
                onChange={(e) => set('videos', form.videos.map((x, j) => (j === i ? e.target.value : x)))}
              />
              <button className="btn" onClick={() => set('videos', form.videos.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <div className="video-row">
            <button className="btn" onClick={() => set('videos', [...form.videos, ''])} disabled={busy}>+ Link de YouTube</button>
            <input type="file" accept="video/*" multiple onChange={(e) => onUpload(e, 'videos')} disabled={busy} />
          </div>

          <label>Música (sube un mp3 o pega un link directo)</label>
          <input value={form.music_url} onChange={(e) => set('music_url', e.target.value)} />
          <input type="file" accept="audio/*" onChange={(e) => onUpload(e, 'music_url')} disabled={busy} />

          <div className="save-row">
            <button className="btn primary" onClick={save} disabled={busy}>Guardar día</button>
            <span className="status">{status}</span>
          </div>
        </section>
      </div>
    </main>
  );
}
