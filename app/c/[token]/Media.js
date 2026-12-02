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
            <img src={src} alt={`Recuerdo ${i + 1}`} loading="lazy" decoding="async" />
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

/* =====================================================================
   CONTROL DE SONIDO ("mezclador")
   Prioridad:  video  >  canción del día  >  música de fondo
   Siempre suena solo lo de mayor prioridad que esté activo.
   Cuando eso se pausa o se cierra, vuelve a sonar lo que sigue.
   ===================================================================== */
const mixer = { videos: new Set(), song: false };
const videoPausers = new Map(); // para pausar los otros videos cuando empieza uno

function emitMix() {
  window.dispatchEvent(new Event('mixer'));
}

export const sound = {
  videoOn(id) {
    videoPausers.forEach((pause, other) => { if (other !== id) pause(); });
    mixer.videos.add(id);
    emitMix();
  },
  videoOff(id) {
    if (mixer.videos.delete(id)) emitMix();
  },
  song(on) {
    if (mixer.song !== on) { mixer.song = on; emitMix(); }
  },
  videoPlaying: () => mixer.videos.size > 0,
  songOn: () => mixer.song,
};

/* ---------- Videos: carrusel deslizable ---------- */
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
            {youtubeId(url) ? <YouTubeVideo vid={youtubeId(url)} n={i + 1} /> : <TapVideo src={url} />}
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

/* Video subido: tocar = reproducir / pausar */
function TapVideo({ src }) {
  const ref = useRef(null);
  const id = useRef({});
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const el = ref.current;
    const key = id.current;
    videoPausers.set(key, () => el && el.pause());
    return () => {
      videoPausers.delete(key);
      if (el && !el.paused) el.pause();
      sound.videoOff(key);
    };
  }, []);

  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }

  return (
    <div className="tap-video" onClick={toggle}>
      <video
        ref={ref}
        src={src}
        playsInline
        preload="metadata"
        onPlay={() => { setPlaying(true); sound.videoOn(id.current); }}
        onPause={() => { setPlaying(false); sound.videoOff(id.current); }}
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

/* Video de YouTube: se usa la API de YouTube para saber cuándo da play o pausa */
function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!window.__ytApi) {
    window.__ytApi = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
    });
  }
  return window.__ytApi;
}

function YouTubeVideo({ vid, n }) {
  const ref = useRef(null);
  const id = useRef({});

  useEffect(() => {
    let alive = true;
    const key = id.current;
    loadYouTubeApi().then((YT) => {
      if (!alive || !ref.current) return;
      const player = new YT.Player(ref.current, {
        events: {
          onStateChange: (e) => {
            if (e.data === 1) sound.videoOn(key);                       // reproduciendo
            else if (e.data === 2 || e.data === 0) sound.videoOff(key); // pausa o terminó
          },
        },
      });
      videoPausers.set(key, () => { try { player.pauseVideo(); } catch {} });
    });
    return () => {
      alive = false;
      videoPausers.delete(key);
      sound.videoOff(key);
    };
  }, [vid]);

  return (
    <div className="video-yt">
      <iframe
        ref={ref}
        src={`https://www.youtube.com/embed/${vid}?enablejsapi=1&playsinline=1&rel=0`}
        title={`Video ${n}`}
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
}

/* ---------- Canción del día: suena sola al abrir el día ----------
   El botón 🔊 / 🔇 la activa o la silencia. */
export function MusicButton({ src }) {
  const ref = useRef(null);
  const [wanted, setWanted] = useState(true); // lo que ella eligió (empieza activada)
  const [playing, setPlaying] = useState(false);

  // Avisa al mezclador si la canción del día está activa
  useEffect(() => {
    sound.song(Boolean(src) && wanted);
  }, [src, wanted]);

  // Suena solo si ella la quiere y no hay un video reproduciéndose
  useEffect(() => {
    const a = ref.current;
    if (!a || !src) return;
    const apply = () => {
      const should = wanted && !sound.videoPlaying();
      // Solo se desactiva si el celular realmente bloquea el sonido
      // (si el play se interrumpe por otra razón, se vuelve a intentar en el próximo cambio)
      if (should && a.paused) a.play().catch((err) => { if (err?.name === 'NotAllowedError') setWanted(false); });
      if (!should && !a.paused) a.pause();
    };
    apply();
    window.addEventListener('mixer', apply);
    return () => window.removeEventListener('mixer', apply);
  }, [src, wanted]);

  // Al cerrar el día: se detiene y vuelve la música de fondo
  useEffect(() => {
    const el = ref.current;
    return () => {
      if (el) el.pause();
      sound.song(false);
    };
  }, []);

  if (!src) return null;

  return (
    <>
      <audio
        ref={ref}
        src={src}
        loop
        preload="auto"
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        className={`music-btn ${wanted ? 'on' : ''} ${playing ? 'playing' : ''}`}
        onClick={() => setWanted((w) => !w)}
        aria-label={wanted ? 'Silenciar canción del día' : 'Activar canción del día'}
      >
        {wanted ? (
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
   Ella no tiene botón para detenerla. Cede el turno a la canción del día
   y a los videos, y vuelve sola cuando terminan. */
export function BackgroundMusic({ src }) {
  const ref = useRef(null);
  const [needTap, setNeedTap] = useState(false);

  useEffect(() => {
    const a = ref.current;
    if (!a || !src) return;
    a.volume = 0.55;
    let unlocked = false; // ya logró sonar al menos una vez

    const shouldPlay = () => !sound.videoPlaying() && !sound.songOn();
    const apply = () => {
      if (!unlocked) return;
      if (shouldPlay() && a.paused) a.play().catch(() => {});
      if (!shouldPlay() && !a.paused) a.pause();
    };
    const tryStart = () => {
      if (unlocked) { apply(); return; }
      a.play()
        .then(() => {
          unlocked = true;
          setNeedTap(false);
          if (!shouldPlay()) a.pause();
        })
        .catch(() => setNeedTap(true));
    };
    // Si el celular bloquea el sonido, arranca con el primer toque en cualquier parte.
    const onFirstTouch = () => { if (!unlocked) tryStart(); };
    // Si ella sale de la app y vuelve, sigue sonando.
    const onVisible = () => { if (document.visibilityState === 'visible') apply(); };

    tryStart();
    window.addEventListener('pointerdown', onFirstTouch);
    window.addEventListener('keydown', onFirstTouch);
    window.addEventListener('mixer', apply);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      a.pause();
      window.removeEventListener('pointerdown', onFirstTouch);
      window.removeEventListener('keydown', onFirstTouch);
      window.removeEventListener('mixer', apply);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [src]);

  if (!src) return null;
  return (
    <>
      <audio ref={ref} src={src} loop preload="auto" playsInline />
      {needTap && (
        <button className="welcome" onClick={() => setNeedTap(false)}>
          <span className="welcome-env">💌</span>
          <span className="welcome-title">Tienes una sorpresa</span>
          <span className="welcome-sub">Toca para abrir tu calendario</span>
        </button>
      )}
    </>
  );
}
