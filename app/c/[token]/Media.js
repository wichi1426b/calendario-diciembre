'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { parseMedia, downloadUrl, effectiveFit, stickerUrl, isGifUrl, VIDEO_DEFAULTS, PHOTO_DEFAULTS } from '@/lib/media';
import { StickerHelp } from './Gift';

export function youtubeId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}

/* ---------- Botón de descarga (solo si tú lo permitiste) ---------- */
function extOf(src, fallback) {
  const m = src.split('?')[0].match(/\.([a-z0-9]{2,5})$/i);
  return m ? m[1].toLowerCase() : fallback;
}

function DownloadButton({ src, name }) {
  return (
    <a
      className="dl-btn"
      href={downloadUrl(src, name)}
      download={name}
      onClick={(e) => e.stopPropagation()}
      aria-label="Descargar"
      title="Descargar"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </a>
  );
}

/* ---------- Fotos y GIFs: cuadrícula + vista ampliada ---------- */
export function PhotoGrid({ photos }) {
  const [open, setOpen] = useState(null);
  const [share, setShare] = useState(null); // foto/GIF que ella quiere usar en WhatsApp
  if (!photos?.length) return null;
  const items = photos.map((p) => parseMedia(p, PHOTO_DEFAULTS));
  return (
    <>
      <div className="photo-grid">
        {items.map((item, i) => (
          <PhotoItem key={item.src + i} item={item} i={i} onOpen={() => setOpen(i)} onShare={() => setShare(item)} />
        ))}
      </div>
      {open !== null && createPortal(<Lightbox items={items} start={open} onClose={() => setOpen(null)} />, document.body)}
      {share && createPortal(<WhatsAppShare item={share} onClose={() => setShare(null)} />, document.body)}
    </>
  );
}

function fileName(src, i) {
  const ext = extOf(src, 'jpg');
  return `nuestro-diciembre-${ext === 'gif' ? 'gif' : 'foto'}-${i + 1}.${ext}`;
}

function PhotoItem({ item, i, onOpen, onShare }) {
  const { src, opts } = item;
  const fit = effectiveFit(src, opts.fit);
  const [cropped, setCropped] = useState(false);
  const imgRef = useRef(null);

  // ¿El cuadro le cortó algo a la imagen? Solo entonces se enciende la lucecita del borde
  function checkCrop() {
    const img = imgRef.current;
    if (!img) return;
    if (fit !== 'cover') { setCropped(false); return; }
    const box = img.parentElement.getBoundingClientRect();
    if (!img.naturalWidth || !box.width) return;
    const ratioImg = img.naturalWidth / img.naturalHeight;
    const ratioBox = box.width / box.height;
    setCropped(Math.abs(ratioImg - ratioBox) / ratioBox > 0.04);
  }
  // Se vuelve a calcular si cambias el tamaño o la forma (la imagen ya está cargada y no avisa otra vez)
  useEffect(() => {
    if (imgRef.current?.complete) checkCrop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fit, opts.size]);

  return (
    <div className={`photo-wrap ps-${opts.size}`}>
      <button
        className={`photo-cell fit-${fit} ${cropped ? 'cropped' : ''}`}
        onClick={onOpen}
        aria-label={cropped ? `Ver foto ${i + 1} completa` : `Ver foto ${i + 1}`}
      >
        <img ref={imgRef} src={src} alt={`Recuerdo ${i + 1}`} loading="lazy" decoding="async" onLoad={checkCrop} />
        {cropped && <span className="crop-hint" aria-hidden="true">⤢</span>}
      </button>
      <div className="photo-actions">
        {opts.wa && (
          <button className="dl-btn wa-btn" onClick={(e) => { e.stopPropagation(); onShare(); }} aria-label="Usar en WhatsApp" title="Usar en WhatsApp">
            <WhatsAppIcon />
          </button>
        )}
        {opts.dl && <DownloadButton src={src} name={fileName(src, i)} />}
      </div>
    </div>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1.1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.6-.3z" />
    </svg>
  );
}

/* ---------- 💬 Usar en WhatsApp ----------
   Se prepara el archivo (sticker 512x512 WebP o el GIF) apenas se abre la ventanita,
   así el botón "Enviar" puede abrir el menú de compartir del celular al instante.
   Lo que se comparte es el ARCHIVO, nunca el link del calendario. */
function WhatsAppShare({ item, onClose }) {
  const { src, opts } = item;
  const gif = isGifUrl(src);
  // Si ya se preparó el sticker (quieto o animado), se envía ese: así WhatsApp lo reconoce como sticker
  const fileSrc = opts.stk ? stickerUrl(src, opts.stk) : src;
  const name = opts.stk ? 'nuestro-diciembre-sticker.webp' : gif ? 'nuestro-diciembre.gif' : `nuestro-diciembre.${extOf(src, 'jpg')}`;
  const [file, setFile] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | noshare | sent | error

  useEffect(() => {
    let alive = true;
    fetch(fileSrc)
      .then((r) => { if (!r.ok) throw new Error(); return r.blob(); })
      .then((blob) => {
        if (!alive) return;
        const f = new File([blob], name, { type: opts.stk ? 'image/webp' : blob.type || (gif ? 'image/gif' : 'image/jpeg') });
        setFile(f);
        setState(navigator.canShare?.({ files: [f] }) ? 'ready' : 'noshare');
      })
      .catch(() => alive && setState('error'));
    return () => { alive = false; };
  }, [fileSrc, name, gif]);

  async function send() {
    try {
      await navigator.share({ files: [file] });
      setState('sent');
    } catch (err) {
      if (err?.name !== 'AbortError') setState('noshare');
    }
  }

  return (
    <div className="wa-overlay" onClick={onClose}>
      <div className="wa-sheet" onClick={(e) => e.stopPropagation()}>
        <button className="lb-close wa-close" onClick={onClose} aria-label="Cerrar">✕</button>
        <img className="wa-preview" src={fileSrc} alt="" />
        <h3>{opts.stk ? 'Guárdalo como sticker en WhatsApp' : 'Usa este GIF en WhatsApp'}</h3>
        {state === 'loading' && <button className="pg-btn" disabled>Preparando…</button>}
        {state === 'ready' && <button className="pg-btn wa-send" onClick={send}>💬 Enviar a WhatsApp</button>}
        {state === 'sent' && <p className="wa-ok">¡Listo! Ahora sigue los pasos en WhatsApp 💗</p>}
        {(state === 'noshare' || state === 'error') && (
          <>
            <a className="pg-btn wa-send" href={downloadUrl(fileSrc, name)} download={name}>⬇️ Descargar archivo</a>
            <p className="wa-note">Este navegador no deja compartir directo. Descárgalo y envíalo desde WhatsApp (📎 → Galería o Documento).</p>
          </>
        )}
        <StickerHelp />
      </div>
    </div>
  );
}

function Lightbox({ items, start, onClose }) {
  const [i, setI] = useState(start);
  const touch = useRef(null);
  const go = (d) => setI((x) => (x + d + items.length) % items.length);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const { src, opts } = items[i];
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
      <img src={src} alt={`Foto ${i + 1}`} onClick={(e) => e.stopPropagation()} />
      <button className="lb-close" onClick={onClose} aria-label="Cerrar">✕</button>
      {opts.dl && (
        <div className="lb-dl">
          <DownloadButton src={src} name={`nuestro-diciembre-${extOf(src, 'jpg') === 'gif' ? 'gif' : 'foto'}-${i + 1}.${extOf(src, 'jpg')}`} />
        </div>
      )}
      {items.length > 1 && (
        <>
          <button className="lb-nav prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="Anterior">‹</button>
          <button className="lb-nav next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="Siguiente">›</button>
          <p className="lb-count">{i + 1} / {items.length}</p>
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
  const items = videos.map((v) => parseMedia(v, VIDEO_DEFAULTS));

  // Punto activo: el video cuyo inicio está más cerca del borde izquierdo (sirve con tamaños mezclados)
  function onScroll() {
    const el = track.current;
    if (!el) return;
    let best = 0;
    let dist = Infinity;
    [...el.children].forEach((c, i) => {
      const d = Math.abs(c.offsetLeft - el.offsetLeft - el.scrollLeft);
      if (d < dist) { dist = d; best = i; }
    });
    setActive(best);
  }

  return (
    <div className="video-carousel">
      <div className="video-track" ref={track} onScroll={onScroll}>
        {items.map(({ src, opts }, i) => (
          <div className={`video-slide vs-${opts.size}`} key={src + i}>
            {youtubeId(src)
              ? <YouTubeVideo vid={youtubeId(src)} n={i + 1} />
              : <TapVideo src={src} opts={opts} n={i + 1} />}
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <div className="dots">
          {items.map((_, i) => <span key={i} className={i === active ? 'on' : ''} />)}
        </div>
      )}
    </div>
  );
}

/* Video subido por ti, con las opciones que elegiste en el panel:
   - auto:  arranca solo cuando el video está a la vista
   - loop:  se repite hasta que ella cierre el día
   - keep:  la música sigue sonando mientras corre
   - sound: con o sin sonido del video
   - dl:    ella puede descargarlo
   Tocar el video = pausa / reproduce. */
function TapVideo({ src, opts, n }) {
  const ref = useRef(null);
  const id = useRef({});
  const userPaused = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [needsTap, setNeedsTap] = useState(false); // quería sonido pero el celular solo dejó arrancar en silencio

  // Le dice al mezclador si este video se está escuchando.
  // Si está en silencio o tiene "la música sigue", no corta la música.
  const syncMixer = () => {
    const v = ref.current;
    if (!v) return;
    const audible = !v.paused && !v.muted && !opts.keep;
    if (audible) sound.videoOn(id.current);
    else sound.videoOff(id.current);
  };

  const startPlayback = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = !opts.sound;
    v.play().catch((err) => {
      // El celular no dejó arrancar con sonido: arranca en silencio y avisa "toca para escuchar"
      if (err?.name === 'NotAllowedError' && opts.sound) {
        v.muted = true;
        setNeedsTap(true);
        v.play().catch(() => {});
      }
    });
  };

  useEffect(() => {
    const v = ref.current;
    const key = id.current;
    v.muted = !opts.sound;
    // Si empieza otro video con sonido, este se pausa (salvo que esté en silencio)
    videoPausers.set(key, () => { if (v && !v.muted) v.pause(); });

    // "Arranca solo": se reproduce cuando el video está a la vista y se pausa si ella desliza a otro
    let io = null;
    if (opts.auto && 'IntersectionObserver' in window) {
      io = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          if (v.paused && !userPaused.current) startPlayback();
        } else if (!v.paused) {
          v.pause();
        }
      }, { threshold: [0, 0.6] });
      io.observe(v);
    } else if (opts.auto) {
      startPlayback();
    }

    return () => {
      if (io) io.disconnect();
      videoPausers.delete(key);
      if (v && !v.paused) v.pause();
      sound.videoOff(key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, opts.auto, opts.sound, opts.keep]);

  function onTap() {
    const v = ref.current;
    if (!v) return;
    if (needsTap) { // activa el sonido sin cortar el video
      v.muted = false;
      setNeedsTap(false);
      syncMixer();
      return;
    }
    if (v.paused) {
      userPaused.current = false;
      v.muted = !opts.sound;
      v.play().catch(() => {});
    } else {
      userPaused.current = true;
      v.pause();
    }
  }

  return (
    <div className={`tap-video fit-${opts.fit === 'cover' ? 'cover' : 'natural'}`} onClick={onTap}>
      <video
        ref={ref}
        src={src}
        playsInline
        loop={opts.loop}
        preload={opts.auto ? 'auto' : 'metadata'}
        onLoadedMetadata={(e) => {
          // Proporción real (ancho / alto) para que el recuadro tenga exactamente la forma del video
          const v = e.currentTarget;
          if (v.videoWidth && v.videoHeight) v.parentElement.style.setProperty('--ar', String(v.videoWidth / v.videoHeight));
        }}
        onPlay={() => { setPlaying(true); syncMixer(); }}
        onPause={() => { setPlaying(false); syncMixer(); }}
        onVolumeChange={syncMixer}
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
      {needsTap && playing && <span className="sound-badge">🔇 Toca para escuchar</span>}
      <button
        type="button"
        className="fs-btn"
        aria-label="Ver en pantalla completa"
        title="Pantalla completa"
        onClick={(e) => {
          e.stopPropagation();
          const v = ref.current;
          if (!v) return;
          if (v.requestFullscreen) v.requestFullscreen().catch(() => {});
          else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone
        }}
      >⤢</button>
      {opts.dl && <DownloadButton src={src} name={`nuestro-diciembre-video-${n}.${extOf(src, 'mp4')}`} />}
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
