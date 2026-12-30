'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { downloadUrl, parseMedia, PHOTO_DEFAULTS } from '@/lib/media';
import CopyText from './CopyText';

/* =====================================================================
   🎆 FUEGOS ARTIFICIALES (canvas liviano, se apaga solo)
   ===================================================================== */
export function Fireworks({ duration = 7000, intensity = 1 }) {
  const ref = useRef(null);
  const [mounted, setMounted] = useState(false); // se dibuja solo en el navegador (evita diferencias con el servidor)
  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!mounted || !ref.current) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const c = ref.current;
    const ctx = c.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const lite = document.documentElement.classList.contains('lite');
    const resize = () => { c.width = innerWidth * dpr; c.height = innerHeight * dpr; };
    resize();
    window.addEventListener('resize', resize);
    const colors = ['#f3c969', '#ff7a9a', '#fff6ec', '#ffb3c6', '#ffd98a', '#ff4d7d'];
    const rockets = [];
    const sparks = [];
    const start = performance.now();
    let last = start;
    let nextLaunch = 0;
    let raf;
    const launch = () => {
      rockets.push({
        x: (0.15 + Math.random() * 0.7) * c.width,
        y: c.height,
        vy: -(c.height * (0.0011 + Math.random() * 0.0005)),
        target: c.height * (0.15 + Math.random() * 0.3),
        color: colors[(Math.random() * colors.length) | 0],
      });
    };
    const burst = (r) => {
      const n = Math.round((lite ? 40 : 80) * intensity);
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n;
        const sp = (0.5 + Math.random() * 0.6) * c.width * 0.0006 * dpr * (Math.random() < 0.5 ? 1 : 0.7);
        sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * sp * 6, vy: Math.sin(a) * sp * 6, life: 1, color: Math.random() < 0.3 ? '#fff6ec' : r.color });
      }
    };
    const tick = (t) => {
      const dt = Math.min(48, t - last);
      last = t;
      const elapsed = t - start;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.globalCompositeOperation = 'lighter';
      if (elapsed < duration && t > nextLaunch) { launch(); nextLaunch = t + (lite ? 700 : 420) + Math.random() * 400; }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += r.vy * dt;
        ctx.fillStyle = r.color;
        ctx.fillRect(r.x - dpr, r.y, 2 * dpr, 6 * dpr);
        if (r.y <= r.target) { burst(r); rockets.splice(i, 1); }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx * dt * 0.06;
        s.y += s.vy * dt * 0.06;
        s.vy += 0.0025 * dt * dpr;
        s.vx *= 0.985;
        s.life -= dt / 1400;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.globalAlpha = s.life;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.8 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (elapsed < duration + 2500 || sparks.length) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, c.width, c.height);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [mounted, duration, intensity]);
  if (!mounted) return null;
  return createPortal(<canvas ref={ref} className="fireworks" aria-hidden="true" />, document.body);
}

/* =====================================================================
   📸 NUESTROS RECUERDOS: todas las fotos y GIFs de diciembre, para descargar
   ===================================================================== */
const fileOf = (u) => decodeURIComponent(String(u).split('#')[0].split('?')[0].split('/').pop());

export function collectMemories(days) {
  const out = [];
  for (const d of days || []) {
    if (d.locked || d.protected) continue;
    for (const p of d.photos || []) out.push({ src: parseMedia(p, PHOTO_DEFAULTS).src, date: d.date });
  }
  return out;
}

export function Memories({ days }) {
  const items = collectMemories(days);
  const [open, setOpen] = useState(null);
  const [zip, setZip] = useState('');
  if (!items.length) return null;

  async function downloadAll() {
    const { zipSync } = await import('fflate');
    const entries = {};
    for (const [i, it] of items.entries()) {
      setZip(`Preparando ${i + 1} de ${items.length}…`);
      try { entries[`${it.date}_${i + 1}_${fileOf(it.src)}`] = new Uint8Array(await (await fetch(it.src)).arrayBuffer()); } catch {}
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([zipSync(entries, { level: 0 })], { type: 'application/zip' }));
    a.download = 'nuestros-recuerdos.zip';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setZip('¡Listo! 💗');
  }

  return (
    <section className="memories">
      <h3>Nuestros recuerdos 📸</h3>
      <p className="mem-sub">Todo lo que vivimos este diciembre, para que lo guardes siempre.</p>
      <div className="mem-grid">
        {items.map((it, i) => (
          <button key={it.src + i} className="mem-cell" onClick={() => setOpen(i)} aria-label={`Ver recuerdo ${i + 1}`}>
            <img src={it.src} alt="" loading="lazy" decoding="async" />
          </button>
        ))}
      </div>
      <button className="pg-btn mem-all" onClick={downloadAll}>⬇️ Descargar todos los recuerdos ({items.length})</button>
      {zip && <p className="mem-sub">{zip}</p>}
      {open !== null && createPortal(
        <div className="lightbox" onClick={() => setOpen(null)}>
          <img src={items[open].src} alt="" onClick={(e) => e.stopPropagation()} />
          <button className="lb-close" onClick={() => setOpen(null)} aria-label="Cerrar">✕</button>
          <div className="lb-dl">
            <a className="dl-btn" href={downloadUrl(items[open].src, fileOf(items[open].src))} download onClick={(e) => e.stopPropagation()} aria-label="Descargar">⬇️</a>
          </div>
          {items.length > 1 && (
            <>
              <button className="lb-nav prev" onClick={(e) => { e.stopPropagation(); setOpen((open - 1 + items.length) % items.length); }} aria-label="Anterior">‹</button>
              <button className="lb-nav next" onClick={(e) => { e.stopPropagation(); setOpen((open + 1) % items.length); }} aria-label="Siguiente">›</button>
              <p className="lb-count">{open + 1} / {items.length}</p>
            </>
          )}
        </div>,
        document.body,
      )}
    </section>
  );
}

/* =====================================================================
   ⏳ CUENTA REGRESIVA DEL CIERRE
   ===================================================================== */
export function ClosingCountdown({ at, onZero }) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => {
    if (now >= at && !fired.current) { fired.current = true; const t = setTimeout(onZero, 1500); return () => clearTimeout(t); }
    return undefined;
  }, [now, at, onZero]);
  const left = Math.max(0, at - now);
  const d = Math.floor(left / 86400000);
  const h = Math.floor((left % 86400000) / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const s = Math.floor((left % 60000) / 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    <div className="countdown closing-cd">
      <span className="cd-label">Nuestro calendario se despide en</span>
      <span className="cd-time">
        {d > 0 && <><b>{d}</b><i>d</i> </>}<b>{pad(h)}</b><i>h</i> <b>{pad(m)}</b><i>m</i> <b>{pad(s)}</b><i>s</i>
      </span>
    </div>
  );
}

/* =====================================================================
   💌 PANTALLA DE CIERRE
   ===================================================================== */
export function ClosingScreen({ closing, days, sealed, onBrowse }) {
  return (
    <div className="closing-screen">
      <Fireworks duration={9000} />
      <div className="closing-card">
        <p className="eyebrow">Diciembre 2026 · Enero 2027</p>
        <h1>Gracias por este diciembre</h1>
        <p className="closing-wish">Que este nuevo año te traiga prosperidad, amor y todo lo que tu corazón merece ✨</p>
        {closing?.message && <CopyText as="div" className="closing-msg" text={closing.message} />}
        {!sealed && <Memories days={days} />}
        {sealed && <p className="closing-sealed">Este calendario ya se cerró. Gracias por abrir cada día conmigo 💌</p>}
        {!sealed && onBrowse && (
          <button className="gift-help-link" onClick={onBrowse}>Volver a ver nuestro calendario</button>
        )}
        <p className="m-sign">Siempre tuyo ❤️</p>
      </div>
    </div>
  );
}
