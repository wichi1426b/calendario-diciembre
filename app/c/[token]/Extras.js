'use client';
import { useEffect, useRef, useState } from 'react';
import { START, END } from '@/lib/dates';
import CopyText from './CopyText';

/* =====================================================================
   ⏳ CUENTA REGRESIVA hasta que se abra la próxima sorpresa
   (medianoche de Bolivia = 04:00 UTC). Solo esta pieza se actualiza
   cada segundo, así no recarga toda la página.
   ===================================================================== */
function nextUnlock(today) {
  if (today >= END) return null;
  const base = today < START ? START : today;
  const [y, m, d] = base.split('-').map(Number);
  const plus = today < START ? 0 : 1;
  return Date.UTC(y, m - 1, d + plus, 4, 0, 0);
}

export function Countdown({ today, onZero }) {
  const target = nextUnlock(today);
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);

  useEffect(() => {
    fired.current = false;
    if (!target) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [target]);

  // Al llegar a cero, recarga el calendario (con 1.5 s de margen para que el servidor ya cuente el día nuevo)
  useEffect(() => {
    if (!target || now < target || fired.current) return;
    fired.current = true;
    const t = setTimeout(onZero, 1500);
    return () => clearTimeout(t);
  }, [now, target, onZero]);

  if (!target) return null;
  const left = Math.max(0, target - now);
  const days = Math.floor(left / 86400000);
  const h = Math.floor((left % 86400000) / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const s = Math.floor((left % 60000) / 1000);
  const pad = (n) => String(n).padStart(2, '0');

  return (
    <div className="countdown" role="timer" aria-live="off">
      <span className="cd-label">{left === 0 ? '¡Ya se abrió una sorpresa nueva! ✨' : 'Próxima sorpresa en'}</span>
      {left > 0 && (
        <span className="cd-time">
          {days > 0 && <><b>{days}</b><i>d</i> </>}
          <b>{pad(h)}</b><i>h</i> <b>{pad(m)}</b><i>m</i> <b>{pad(s)}</b><i>s</i>
        </span>
      )}
    </div>
  );
}

/* Recuerda en el celular de ella qué secretos ya descubrió, para no hacerla raspar de nuevo
   cada vez que vuelve. Si cambias el texto del secreto, vuelve a aparecer para descubrir. */
function secretKey(date, text) {
  let h = 0;
  for (const ch of String(text)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return `secreto:${date}:${h.toString(36)}`;
}
function remembered(key) {
  try { return typeof window !== 'undefined' && localStorage.getItem(key) === '1'; } catch { return false; }
}
function remember(key) {
  try { localStorage.setItem(key, '1'); } catch {}
}

/* =====================================================================
   🤫 MENSAJE SECRETO — opción 1: mantener presionado
   ===================================================================== */
const HOLD_MS = 1500;

export function SecretHold({ text, date }) {
  const memo = secretKey(date, text);
  const [holding, setHolding] = useState(false);
  const [open, setOpen] = useState(() => remembered(memo));
  const timer = useRef(null);

  const start = (e) => {
    e.preventDefault();
    if (open) return;
    setHolding(true);
    timer.current = setTimeout(() => { setOpen(true); setHolding(false); remember(memo); navigator.vibrate?.(40); }, HOLD_MS);
  };
  const stop = () => {
    clearTimeout(timer.current);
    setHolding(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  if (open) return <SecretRevealed text={text} />;
  return (
    <button
      className={`secret-hold ${holding ? 'holding' : ''}`}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      style={{ '--hold-ms': `${HOLD_MS}ms` }}
    >
      <span className="sh-fill" aria-hidden="true" />
      <span className="sh-text">💗 Mantén presionado para descubrir un secreto</span>
    </button>
  );
}

/* =====================================================================
   🤫 MENSAJE SECRETO — opción 2: raspar como tarjeta de lotería
   ===================================================================== */
export function SecretScratch({ text, date }) {
  const memo = secretKey(date, text);
  const [already] = useState(() => remembered(memo)); // ya lo había raspado antes
  const wrap = useRef(null);
  const canvas = useRef(null);
  const [done, setDone] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const c = canvas.current;
    const w = wrap.current;
    if (!c || !w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = w.offsetWidth;
    const H = w.offsetHeight;
    c.width = W * dpr;
    c.height = H * dpr;
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.scale(dpr, dpr);

    // Capa dorada para raspar
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#f6d77f');
    g.addColorStop(0.5, '#e2b14a');
    g.addColorStop(1, '#f3c969');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.arc((i * 97) % W, (i * 53) % H, 1.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6b2a3a';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✨ Raspa aquí con el dedo ✨', W / 2, H / 2);

    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = 38;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let last = null;
    let moves = 0;
    let finished = false;
    const pos = (e) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const cleared = () => {
      const { data } = ctx.getImageData(0, 0, c.width, c.height);
      let clear = 0;
      let total = 0;
      for (let i = 3; i < data.length; i += 4 * 24) { total++; if (data[i] === 0) clear++; }
      return clear / total;
    };
    const down = (e) => {
      c.setPointerCapture?.(e.pointerId);
      last = pos(e);
      ctx.beginPath();
      ctx.arc(last.x, last.y, 19, 0, Math.PI * 2);
      ctx.fill();
    };
    const move = (e) => {
      if (!last || finished) return;
      const p = pos(e);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last = p;
      if (++moves % 10 === 0 && cleared() > 0.5) {
        finished = true;
        setDone(true);
        navigator.vibrate?.(40);
        remember(memo);
        setTimeout(() => setGone(true), 600);
      }
    };
    const up = () => { last = null; };

    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    return () => {
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
    };
  }, []);

  if (already) return <SecretRevealed text={text} />;
  return (
    <div className="secret-scratch" ref={wrap}>
      <div className="ss-text">
        <span className="ss-tag">🤫 Secreto</span>
        <CopyText text={text} />
      </div>
      {!gone && <canvas ref={canvas} className={`ss-canvas ${done ? 'done' : ''}`} />}
    </div>
  );
}

function SecretRevealed({ text }) {
  return (
    <div className="secret-open">
      <span className="ss-tag">🤫 Secreto</span>
      <CopyText text={text} />
    </div>
  );
}

/* =====================================================================
   🔐 DÍA CON CONTRASEÑA
   El contenido no llega al celular hasta que ella escribe la clave correcta.
   Si ya la acertó antes en este celular, se abre solo.
   ===================================================================== */
export function PasswordGate({ token, date, hint, ready = true, onUnlocked }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [shake, setShake] = useState(false);
  const inputRef = useRef(null);

  async function tryPassword(pw, remembered = false) {
    setBusy(true);
    setWrong(false);
    try {
      const res = await fetch('/api/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, date, password: pw }),
      });
      if (res.ok) {
        const data = await res.json();
        try { localStorage.setItem(`clave:${date}`, pw); } catch {}
        onUnlocked(data.day);
        return;
      }
      if (remembered) { try { localStorage.removeItem(`clave:${date}`); } catch {} }
      else {
        setWrong(true);
        setShake(true);
        navigator.vibrate?.([30, 40, 30]);
        setTimeout(() => inputRef.current?.select(), 0); // lo próximo que escriba reemplaza lo anterior
      }
    } catch {
      setWrong(true);
    }
    setBusy(false);
  }

  useEffect(() => {
    let saved = null;
    try { saved = localStorage.getItem(`clave:${date}`); } catch {}
    if (saved) tryPassword(saved, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  // El cursor (y el teclado) aparece cuando termina la animación del candado
  useEffect(() => { if (ready && !busy) inputRef.current?.focus(); }, [ready, busy]);

  return (
    <form
      className={`pass-gate ${shake ? 'shake' : ''}`}
      onSubmit={(e) => { e.preventDefault(); if (value.trim()) tryPassword(value); }}
      onAnimationEnd={() => setShake(false)}
    >
      <div className="pg-lock" aria-hidden="true">🔐</div>
      <h2>Este día guarda la sorpresa más especial</h2>
      <p className="pg-sub">Para abrirlo necesitas la contraseña 💌</p>
      {hint && <p className="pg-hint">Pista: {hint}</p>}
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Escribe la contraseña"
        autoComplete="off"
        autoCapitalize="none"
        enterKeyHint="go"
        disabled={busy}
      />
      <button className="pg-btn" disabled={busy || !value.trim()}>{busy ? 'Revisando…' : 'Abrir 🔓'}</button>
      {wrong && <p className="pg-wrong">Esa no es 😜 Intenta otra vez</p>}
    </form>
  );
}
