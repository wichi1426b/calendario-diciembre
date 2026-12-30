'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabaseBrowser, channelName } from '@/lib/supabaseBrowser';
import {
  dayNumber, prettyDate, shortMonth, startOffset, countdownText, daysBetween, START, END,
} from '@/lib/dates';
import { PhotoGrid, VideoCarousel, MusicButton, BackgroundMusic } from './Media';
import Unlock from './Unlock';
import { Countdown, SecretHold, SecretScratch, PasswordGate } from './Extras';
import { GiftPack } from './Gift';
import { Fireworks, Memories, ClosingCountdown, ClosingScreen } from './Closing';
import CopyText from './CopyText';

const WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];


function LockIcon() {
  return (
    <svg className="lock" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="4.5" y="10" width="15" height="11" rx="2.5" fill="currentColor" />
    </svg>
  );
}

function Snow() {
  // Copos con posiciones fijas (no aleatorias) para que no haya saltos al cargar.
  return (
    <div className="snow" aria-hidden="true">
      {Array.from({ length: 18 }).map((_, i) => (
        <span
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            animationDelay: `${(i * 0.7) % 9}s`,
            animationDuration: `${8 + ((i * 3) % 7)}s`,
            fontSize: `${8 + ((i * 5) % 10)}px`,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}

export default function Calendar({ token, initial, forceClosing = false }) {
  const [browse, setBrowse] = useState(false); // después del cierre: volver a ver el calendario
  const [cal, setCal] = useState(initial);
  const [openDay, setOpenDay] = useState(null);
  const [unlocking, setUnlocking] = useState(false);
  // Días con contraseña que ella ya abrió (su contenido llega recién al acertar la clave)
  const [unlockedDays, setUnlockedDays] = useState({});
  // Flechita "¡Toca aquí!": se muestra en el día de hoy hasta que ella lo abra en este celular.
  // (Se guarda en el celular, así no se esconde si tú lo abres desde el tuyo para probar.)
  const [hintDate, setHintDate] = useState(null);
  // ✨ Novedades: días que ella ya había abierto, pero que cambiaste después (por ejemplo, agregaste un video)
  const [seen, setSeen] = useState({});
  useEffect(() => {
    const m = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('visto:')) m[k.slice(6)] = Number(localStorage.getItem(k)) || 0;
      }
    } catch {}
    setSeen(m);
  }, []);
  const isNew = (day) => {
    if (day.locked || day.protected) return false;
    const last = Math.max(seen[day.date] || 0, day.openedAt ? Date.parse(day.openedAt) : 0);
    // Aviso pedido desde el panel (📣): se muestra hasta que ella abra el día
    if (day.notifyAt && day.notifyAt > last) return true;
    if (!last || !day.updatedAt) return false; // nunca lo abrió: de eso se encarga la flechita "¡Toca aquí!"
    return Date.parse(day.updatedAt) > last + 60 * 1000;
  };
  useEffect(() => {
    const t = cal.days.find((d) => d.date === cal.today && !d.locked);
    let seen = false;
    try { seen = localStorage.getItem(`abierto:${cal.today}`) === '1'; } catch {}
    setHintDate(t && !seen ? t.date : null);
  }, [cal.today, cal.days]);
  const endUnlock = useCallback(() => setUnlocking(false), []);
  const [toast, setToast] = useState('');

  const refresh = useCallback(async () => {
    try {
      const q = new URLSearchParams({ token });
      if (initial.preview) q.set('preview', '1');
      const res = await fetch(`/api/calendar?${q}`, { cache: 'no-store' });
      if (res.ok) setCal(await res.json());
    } catch {}
  }, [token, initial.preview]);

  // Tiempo real: cuando guardas algo en /admin, aquí llega un aviso y se recarga solo.
  // Además revisa cada 30 segundos (por si cambia el día a medianoche).
  useEffect(() => {
    const id = setInterval(refresh, 30000);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);

    let channel = null;
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      const sb = supabaseBrowser();
      channel = sb.channel(channelName(token))
        .on('broadcast', { event: 'refresh' }, () => refresh())
        .subscribe();
    }
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      if (channel) supabaseBrowser().removeChannel(channel);
    };
  }, [refresh, token]);

  // Avisa que ella entró (si eres tú con la sesión del panel, el servidor no lo cuenta)
  useEffect(() => {
    if (initial.preview) return;
    fetch('/api/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      keepalive: true,
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Modo liviano para celulares de gama baja (pocos núcleos, poca memoria o ahorro de datos):
  // sin nieve ni rayos, para que todo vaya fluido.
  useEffect(() => {
    const cores = navigator.hardwareConcurrency || 8;
    const mem = navigator.deviceMemory || 8;
    if (cores <= 4 || mem <= 3 || navigator.connection?.saveData) document.documentElement.classList.add('lite');
  }, []);

  // Descarga en segundo plano las fotos y la canción de HOY, para que al abrir el día ya estén listas.
  // No lo hace si el celular tiene activado "ahorro de datos".
  useEffect(() => {
    const day = cal.days.find((d) => d.date === cal.today && !d.locked);
    if (!day || navigator.connection?.saveData) return;
    const run = () => {
      (day.photos || []).slice(0, 4).forEach((src) => { const img = new Image(); img.decoding = 'async'; img.src = src; });
      if (day.music_url) { const a = new Audio(); a.preload = 'auto'; a.src = day.music_url; }
    };
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
    const id = idle(run, { timeout: 4000 });
    return () => (window.cancelIdleCallback || clearTimeout)(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cal.today]);

  // Mantiene abierto el día seleccionado con su contenido más reciente.
  const base = openDay ? cal.days.find((d) => d.date === openDay) : null;
  const selected = base ? (unlockedDays[base.date] || base) : null;
  const needsPassword = Boolean(selected?.protected);

  function showToast(text) {
    setToast(text);
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => setToast(''), 2600);
  }

  function handleClick(day) {
    if (day.locked) {
      const n = daysBetween(cal.today, day.date);
      showToast(n === 1 ? 'Se abre mañana 🔒 ¡Paciencia! ❤️' : `Se abre en ${n} días 🔒 ¡Paciencia! ❤️`);
      return;
    }
    // El mensaje se prepara ya (escondido) para que la canción del día pueda arrancar con este toque;
    // encima va la animación del candado. Si ella prefiere menos movimiento, se abre directo.
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setUnlocking(!reduce);
    setOpenDay(day.date);
    if (day.date === hintDate) setHintDate(null);
    try { localStorage.setItem(`abierto:${day.date}`, '1'); } catch {}
    const now = Date.now();
    try { localStorage.setItem(`visto:${day.date}`, String(now)); } catch {}
    setSeen((m) => ({ ...m, [day.date]: now }));
    if (!cal.preview) {
      fetch('/api/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, date: day.date }),
      }).catch(() => {});
    }
  }

  const beforeStart = cal.today < START;
  const afterEnd = cal.today > END;
  const headline = beforeStart
    ? `Faltan ${daysBetween(cal.today, START)} días para empezar ✨`
    : afterEnd
      ? 'Nuestro diciembre terminó, pero lo nuestro sigue ❤️'
      : countdownText(cal.today) || 'Un mensaje nuevo cada día ❤️';

  // 🏁 Cierre: pantalla de despedida (o "sellado" si lo cerraste solo para ti)
  const isClosed = Boolean(cal.sealed || cal.closing?.closed || forceClosing);
  if (isClosed && (cal.sealed || !browse)) {
    return (
      <main className="page">
        <BackgroundMusic src={cal.bgMusic} />
        <ClosingScreen
          closing={cal.closing || { message: '' }}
          days={cal.days}
          sealed={Boolean(cal.sealed)}
          onBrowse={cal.sealed ? null : () => setBrowse(true)}
        />
      </main>
    );
  }

  return (
    <main className={`page ${selected ? 'busy' : ''}`}>
      <BackgroundMusic src={cal.bgMusic} />
      <Snow />
      <header className="hero">
        <p className="eyebrow">Diciembre 2026</p>
        <h1>Nuestro Diciembre</h1>
        <p className="sub">{headline}</p>
        {cal.countdown && <Countdown today={cal.today} onZero={refresh} />}
        {cal.closing && !cal.closing.closed && cal.closing.at > 0 && <ClosingCountdown at={cal.closing.at} onZero={refresh} />}
        {(() => {
          const nuevo = [...cal.days].reverse().find(isNew);
          if (!nuevo) return null;
          const que = nuevo.videos?.length ? 'un video esperándote 🎬' : nuevo.photos?.length ? 'fotos nuevas para ti 📸' : 'una sorpresa nueva';
          return (
            <button className="new-banner" onClick={() => handleClick(nuevo)}>
              <span className="nb-dot" aria-hidden="true" />
              <span>
                <b>¡Hay algo nuevo que aún no has visto!</b>
                <br />Entra al día {dayNumber(nuevo.date)}: hay {que}
              </span>
              <span className="nb-go">Ver ➜</span>
            </button>
          );
        })()}
        {cal.preview && <p className="preview-badge">Vista previa del programador: todo desbloqueado</p>}
      </header>

      <section className="grid-wrap">
        <div className="grid">
          {WEEK.map((w, i) => (
            <div key={i} className="weekday">{w}</div>
          ))}
          {Array.from({ length: startOffset() }).map((_, i) => (
            <div key={`e${i}`} />
          ))}
          {cal.days.map((day, idx) => {
            const isToday = day.date === cal.today;
            const hint = day.date === hintDate && !isNew(day);
            const col = (startOffset() + idx) % 7;
            const past = !day.locked && !isToday;
            const isJan = day.date.startsWith('2027');
            const cls = [
              'cell',
              day.locked ? 'locked' : 'open',
              isToday && 'today',
              past && 'past',
              day.special && 'special',
              hint && 'has-hint',
              isNew(day) && 'is-new',
            ].filter(Boolean).join(' ');
            return (
              <button key={day.date} className={cls} onClick={() => handleClick(day)}>
                {day.locked && <LockIcon />}
                {past && <span className="seen">♥</span>}
                <span className="num">{dayNumber(day.date)}</span>
                {isJan && <span className="mon">{shortMonth(day.date)}</span>}
                {day.special && <span className="emo">{day.special.emoji}</span>}
                {day.protected && <span className="pw-badge" aria-label="Con contraseña">🔐</span>}
                {isNew(day) && <span className="new-badge">Nuevo</span>}
                {hint && (
                  <span className={`tap-hint ${col === 0 ? 'left' : col === 6 ? 'right' : ''}`} aria-hidden="true">
                    <span className="tap-bubble">¡Toca aquí!</span>
                    <svg className="tap-arrow" viewBox="0 0 24 24"><path d="M12 3v14m0 0l-6-6m6 6l6-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="legend">
          <span><i className="dot today-dot" /> Hoy</span>
          <span><i className="dot past-dot" /> Ya abierto</span>
          <span><i className="dot special-dot" /> Fecha especial</span>
          <span>🔒 Aún no</span>
        </div>
        {!afterEnd && (
          <a className="add-cal" href={`/c/${token}/calendario.ics`}>
            📅 Agregar recordatorios a mi calendario
          </a>
        )}
      </section>

      {selected && !selected.locked && (
        <div className="overlay" onClick={() => setOpenDay(null)}>
          <article className={`modal ${unlocking ? 'wait' : 'reveal'}`} onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setOpenDay(null)} aria-label="Cerrar">✕</button>
            {needsPassword ? (
              <PasswordGate
                token={token}
                date={selected.date}
                hint={selected.hint}
                ready={!unlocking}
                onUnlocked={(day) => setUnlockedDays((m) => ({ ...m, [day.date]: day }))}
              />
            ) : (
              <>
                <MusicButton key={`musica-${selected.date}`} src={selected.music_url} />
                <p className="m-date">{prettyDate(selected.date)}</p>
                {selected.special && (
                  <p className="m-special">{selected.special.emoji} {selected.special.label}</p>
                )}
                <h2>{selected.title || `Día ${dayNumber(selected.date)}`}</h2>
                {countdownText(selected.date) && <p className="m-count">{countdownText(selected.date)}</p>}
                {selected.message && <CopyText className="m-text" text={selected.message} />}

                {/* Mensaje secreto (mantener presionado o raspar) */}
                {!unlocking && selected.secret && (
                  selected.secret.mode === 'scratch'
                    ? <SecretScratch key={`secreto-${selected.date}`} date={selected.date} text={selected.secret.text} />
                    : <SecretHold key={`secreto-${selected.date}`} date={selected.date} text={selected.secret.text} />
                )}

                {/* Fotos y videos se montan cuando termina el candado, para que la animación vaya fluida */}
                {!unlocking && <PhotoGrid photos={selected.photos} />}
                {!unlocking && <VideoCarousel videos={selected.videos} />}
                {!unlocking && <GiftPack key={`regalo-${selected.date}`} date={selected.date} gift={selected.gift} />}
                {/* 🎆 Año Nuevo y el último día: fuegos artificiales; el último día además trae todos los recuerdos */}
                {!unlocking && (selected.date === '2027-01-01' || selected.date === END) && <Fireworks key={`fw-${selected.date}`} />}
                {!unlocking && selected.date === END && <Memories days={cal.days} />}
                <p className="m-sign">Siempre tuyo ❤️</p>
              </>
            )}
          </article>
        </div>
      )}

      {selected && unlocking && (
        <Unlock
          label={`Día ${dayNumber(selected.date)}`}
          emoji={selected.special?.emoji}
          onDone={endUnlock}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
