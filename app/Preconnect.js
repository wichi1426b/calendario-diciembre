'use client';
import ReactDOM from 'react-dom';

// Abre la conexión con Supabase (donde están fotos, videos y música) apenas
// empieza a cargar la página. Ahorra entre 0.2 y 0.5 s en datos móviles.
export default function Preconnect() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (url) {
    ReactDOM.preconnect(url, { crossOrigin: 'anonymous' });
    ReactDOM.preconnect(url);
  }
  return null;
}
