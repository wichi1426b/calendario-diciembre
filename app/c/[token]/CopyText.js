'use client';
import { useState } from 'react';

// Muestra un texto donde las partes escritas entre [[ ]] se pueden copiar con un botón 📋.
// Ejemplo:  "Contraseña: [[liliwill]]"  ->  Contraseña: [liliwill 📋]
// Ella nunca ve los corchetes.
const PART = /\[\[([\s\S]+?)\]\]/g;

export function hasCopy(text) {
  return /\[\[[\s\S]+?\]\]/.test(String(text || ''));
}

// Texto sin los corchetes (por ejemplo, para mostrarlo en lugares donde no hay botones)
export function plainText(text) {
  return String(text || '').replace(PART, '$1');
}

async function copyToClipboard(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    // Plan B para navegadores viejos
    try {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function CopyChip({ value }) {
  const [state, setState] = useState('idle'); // idle | ok | fail
  async function onCopy(e) {
    e.stopPropagation();
    const ok = await copyToClipboard(value);
    setState(ok ? 'ok' : 'fail');
    navigator.vibrate?.(30);
    setTimeout(() => setState('idle'), 1800);
  }
  return (
    <span className={`copy-chip ${state}`}>
      <span className="copy-value">{value}</span>
      <button type="button" className="copy-btn" onClick={onCopy} aria-label={`Copiar ${value}`} title="Copiar">
        {state === 'ok' ? (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="8.5" y="8.5" width="11" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6.5A2.5 2.5 0 0 0 4 6v8a2.5 2.5 0 0 0 2.5 2.5h2" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        )}
      </button>
      {state === 'ok' && <span className="copy-toast" role="status">¡Copiado!</span>}
      {state === 'fail' && <span className="copy-toast" role="status">Mantén presionado para copiar</span>}
    </span>
  );
}

export default function CopyText({ text, as: Tag = 'p', className = '' }) {
  const s = String(text || '');
  const parts = [];
  let last = 0;
  let m;
  PART.lastIndex = 0;
  while ((m = PART.exec(s))) {
    if (m.index > last) parts.push(s.slice(last, m.index));
    parts.push(<CopyChip key={m.index} value={m[1].trim()} />);
    last = m.index + m[0].length;
  }
  if (last < s.length) parts.push(s.slice(last));
  return <Tag className={className}>{parts}</Tag>;
}
