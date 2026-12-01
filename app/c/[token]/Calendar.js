'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabaseBrowser, channelName } from '@/lib/supabaseBrowser';
import {
  dayNumber, prettyDate, shortMonth, startOffset, countdownText, daysBetween, START, END,
} from '@/lib/dates';

const WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function youtubeId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}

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
      {Array.from({ length: 28 }).map((_, i) => (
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

export default function Calendar({ token, initial }) {
  const [cal, setCal] = useState(initial);
  const [openDay, setOpenDay] = useState(null);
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

  // Mantiene abierto el día seleccionado con su contenido más reciente.
  const selected = openDay ? cal.days.find((d) => d.date === openDay) : null;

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
    setOpenDay(day.date);
    if (!cal.preview && !day.opened) {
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

  return (
    <main className="page">
      <Snow />
      <header className="hero">
        <p className="eyebrow">Diciembre 2026</p>
        <h1>Nuestro Diciembre</h1>
        <p className="sub">{headline}</p>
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
          {cal.days.map((day) => {
            const isToday = day.date === cal.today;
            const past = !day.locked && !isToday;
            const isJan = day.date.startsWith('2027');
            const cls = [
              'cell',
              day.locked ? 'locked' : 'open',
              isToday && 'today',
              past && 'past',
              day.special && 'special',
            ].filter(Boolean).join(' ');
            return (
              <button key={day.date} className={cls} onClick={() => handleClick(day)}>
                {day.locked && <LockIcon />}
                {past && <span className="seen">♥</span>}
                <span className="num">{dayNumber(day.date)}</span>
                {isJan && <span className="mon">{shortMonth(day.date)}</span>}
                {day.special && <span className="emo">{day.special.emoji}</span>}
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
          <article className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setOpenDay(null)} aria-label="Cerrar">✕</button>
            <p className="m-date">{prettyDate(selected.date)}</p>
            {selected.special && (
              <p className="m-special">{selected.special.emoji} {selected.special.label}</p>
            )}
            <h2>{selected.title || `Día ${dayNumber(selected.date)}`}</h2>
            {countdownText(selected.date) && <p className="m-count">{countdownText(selected.date)}</p>}
            {selected.message && <p className="m-text">{selected.message}</p>}

            {selected.photos?.length > 0 && (
              <div className="gallery">
                {selected.photos.map((src, i) => (
                  <img key={i} src={src} alt={`Recuerdo ${i + 1}`} loading="lazy" />
                ))}
              </div>
            )}

            {selected.videos?.map((url, i) => (
              youtubeId(url) ? (
                <div className="video" key={url + i}>
                  <iframe
                    src={`https://www.youtube.com/embed/${youtubeId(url)}`}
                    title={`Video ${i + 1}`}
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <video key={url + i} className="video-file" src={url} controls playsInline preload="metadata" />
              )
            ))}

            {selected.music_url && (
              <div className="music">
                <span>🎵 Nuestra canción de hoy</span>
                <audio src={selected.music_url} controls loop />
              </div>
            )}
            <p className="m-sign">Siempre tuyo ❤️</p>
          </article>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
