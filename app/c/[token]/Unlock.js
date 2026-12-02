'use client';
import { useEffect } from 'react';

// Animación al abrir un día: el candado aparece, se sacude, se abre
// y estalla en un destello antes de mostrar el mensaje.
// Solo usa CSS (transform/opacity), así no pone pesada la página.
// Si ella toca la pantalla, se salta la animación.
export const UNLOCK_MS = 1150;

export default function Unlock({ label, emoji, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, UNLOCK_MS);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div className="unlock" onClick={onDone} role="presentation">
      <div className="unlock-stage">
        <div className="unlock-burst" aria-hidden="true">
          {Array.from({ length: 12 }).map((_, i) => (
            <i key={i} style={{ transform: `rotate(${i * 30}deg)` }} />
          ))}
        </div>
        <div className="unlock-lock">
        <div className="unlock-shake">
        <svg viewBox="0 0 64 80" aria-hidden="true">
          <defs>
            <linearGradient id="lockBody" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffe199" />
              <stop offset="1" stopColor="#d9a43c" />
            </linearGradient>
          </defs>
          <path
            className="unlock-shackle"
            d="M18 38 V24 a14 14 0 0 1 28 0 V38"
            fill="none"
            stroke="#f3c969"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <rect x="8" y="36" width="48" height="38" rx="9" fill="url(#lockBody)" />
          <circle className="unlock-hole" cx="32" cy="52" r="5" fill="#6b2a3a" />
          <rect className="unlock-hole" x="29.5" y="54" width="5" height="10" rx="2.5" fill="#6b2a3a" />
        </svg>
        </div>
        </div>
        <div className="unlock-flash" aria-hidden="true" />
      </div>
      <p className="unlock-label">{emoji ? `${emoji} ` : ''}{label}</p>
    </div>
  );
}
