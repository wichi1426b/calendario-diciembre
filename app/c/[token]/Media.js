'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function youtubeId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}

/* ---------- Fotos: cuadrícula 2x2 + vista ampliada ---------- */
export function PhotoGrid({ photos }) {
  const [open, setOpen] = useState(null);
  if (!photos?.length) return null;
  return (
    <>
      <div className={`photo-grid ${photos.length === 1 ? 'single' : ''}`}>
        {photos.map((src, i) => (
          <button key={src + i} className="photo-cell" onClick={() => setOpen(i)} aria-label={`Ver foto ${i + 1}`}>
            <img src={src} alt={`Recuerdo ${i + 1}`} loading="lazy" />
          </button>
        ))}
      </div>
      {open !== null && createPortal(<Lightbox photos={photos} start={open} onClose={() => setOpen(null)} />, document.body)}
    </>
  );
}

function Lightbox({ photos, start, onClose }) {
  const [i, setI] = useState(start);
  const touch = useRef(null);
  const go = (d) => setI((x) => (x + d + photos.length) % photos.length);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div
      className="lightbox"
      onClick={onClose}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
    >
      <img src={photos[i]} alt={`Foto ${i + 1}`} onClick={(e) => e.stopPropagation()} />
      <button className="lb-close" onClick={onClose} aria-label="Cerrar">✕</button>
      {photos.length > 1 && (
        <>
          <button className="lb-nav prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="Anterior">‹</button>
          <button className="lb-nav next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="Siguiente">›</button>
          <p className="lb-count">{i + 1} / {photos.length}</p>
        </>
      )}
    </div>
  );
}

/* ---------- Videos: carrusel deslizable, tocar = reproducir / pausar ---------- */
export function VideoCarousel({ videos }) {
  const track = useRef(null);
  const [active, setActive] = useState(0);
  if (!videos?.length) return null;

  function onScroll() {
    const el = track.current;
    if (el) setActive(Math.round(el.scrollLeft / el.clientWidth));
  }

  return (
    <div className="video-carousel">
      <div className="video-track" ref={track} onScroll={onScroll}>
        {videos.map((url, i) => (
          <div className="video-slide" key={url + i}>
            {youtubeId(url) ? (
              <div className="video-yt">
                <iframe
                  src={`https://www.youtube.com/embed/${youtubeId(url)}?playsinline=1&rel=0`}
                  title={`Video ${i + 1}`}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <TapVideo src={url} />
            )}
          </div>
        ))}
      </div>
      {videos.length > 1 && (
        <div className="dots">
          {videos.map((_, i) => <span key={i} className={i === active ? 'on' : ''} />)}
        </div>
      )}
    </div>
  );
}

function TapVideo({ src }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const el = ref.current;
    return () => { if (el && !el.paused) { el.pause(); bgMusic.resume(); } };
  }, []);

  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) {
      // Pausa cualquier otro video que esté sonando
      document.querySelectorAll('.tap-video video').forEach((o) => o !== v && o.pause());
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }

  return (
    <div className="tap-video" onClick={toggle}>
      <video
        ref={ref}
        src={src}
        playsInline
        preload="metadata"
        onPlay={() => { setPlaying(true); bgMusic.pause(); }}
        onPause={() => { setPlaying(false); bgMusic.resume(); }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setProgress(v.duration ? v.currentTime / v.duration : 0);
        }}
      />
      {!playing && (
        <span className="play-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
        </span>
      )}
      <div className="v-progress"><i style={{ width: `${progress * 100}%` }} /></div>
    </div>
  );
}

/* ---------- Música: un solo botón de volumen ---------- */
export function MusicButton({ src }) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    return () => { if (el && !el.paused) { el.pause(); bgMusic.resume(); } };
  }, []);
  if (!src) return null;

  function toggle() {
    const a = ref.current;
    if (!a) return;
    if (a.paused) a.play().then(() => setOn(true)).catch(() => setOn(false));
    else { a.pause(); setOn(false); }
  }

  return (
    <>
      <audio
        ref={ref}
        src={src}
        loop
        preload="none"
        onPause={() => { setOn(false); bgMusic.resume(); }}
        onPlay={() => { setOn(true); bgMusic.pause(); }}
      />
      <button className={`music-btn ${on ? 'on' : ''}`} onClick={toggle} aria-label={on ? 'Silenciar música' : 'Reproducir música'}>
        {on ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
            <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
            <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
      </button>
    </>
  );
}

/* ---------- Música de fondo (todo el calendario) ----------
   Suena sola en cuanto el celular lo permite y se repite sin parar.
   Ella no tiene botón para detenerla. Se pausa sola mientras suena
   la canción de un día o un video, y vuelve al terminar. */
export const bgMusic = {
  pause: () => window.dispatchEvent(new Event('bgmusic:pause')),
  resume: () => window.dispatchEvent(new Event('bgmusic:resume')),
};

export function BackgroundMusic({ src }) {
  const ref = useRef(null);
  const held = useRef(0);
  const [needTap, setNeedTap] = useState(false);

  useEffect(() => {
    const a = ref.current;
    if (!a || !src) return;
    a.volume = 0.55;
    let started = false;
    const start = () => {
      if (held.current > 0) return;
      a.play().then(() => { started = true; setNeedTap(false); }).catch(() => setNeedTap(true));
    };
    // Si el celular bloquea el sonido, arranca con el primer toque en cualquier parte.
    const onFirstTouch = () => { if (!started) start(); };
    const onPause = () => { held.current += 1; a.pause(); };
    const onResume = () => {
      held.current = Math.max(0, held.current - 1);
      if (held.current === 0) a.play().catch(() => {});
    };
    // Si ella sale de la app y vuelve, sigue sonando.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && started && held.current === 0 && a.paused) a.play().catch(() => {});
    };
    start();
    window.addEventListener('pointerdown', onFirstTouch);
    window.addEventListener('keydown', onFirstTouch);
    window.addEventListener('bgmusic:pause', onPause);
    window.addEventListener('bgmusic:resume', onResume);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      a.pause();
      window.removeEventListener('pointerdown', onFirstTouch);
      window.removeEventListener('keydown', onFirstTouch);
      window.removeEventListener('bgmusic:pause', onPause);
      window.removeEventListener('bgmusic:resume', onResume);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [src]);

  if (!src) return null;
  return (
    <>
      <audio ref={ref} src={src} loop preload="auto" playsInline />
      {needTap && (
        <button className="welcome" onClick={() => ref.current?.play().then(() => setNeedTap(false)).catch(() => {})}>
          <span className="welcome-env">💌</span>
          <span className="welcome-title">Tienes una sorpresa</span>
          <span className="welcome-sub">Toca para abrir tu calendario</span>
        </button>
      )}
    </>
  );
}
