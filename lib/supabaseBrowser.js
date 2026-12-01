'use client';
import { createClient } from '@supabase/supabase-js';

// Cliente público: solo se usa para el aviso en tiempo real y para subir archivos
// con un permiso firmado que entrega el servidor. No puede leer la tabla de días.
let client = null;
export function supabaseBrowser() {
  if (!client) {
    client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );
  }
  return client;
}

export const channelName = (token) => `calendario-${token.slice(0, 12)}`;
