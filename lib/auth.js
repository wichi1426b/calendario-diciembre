import 'server-only';
import crypto from 'crypto';
import { cookies } from 'next/headers';

const COOKIE = 'cal_admin';

function sessionValue() {
  return crypto
    .createHmac('sha256', process.env.ADMIN_PASSWORD || '')
    .update('calendario-admin-v1')
    .digest('hex');
}

export function checkPassword(pw) {
  const a = Buffer.from(String(pw || ''));
  const b = Buffer.from(process.env.ADMIN_PASSWORD || '');
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function isAdmin() {
  if (!process.env.ADMIN_PASSWORD) return false;
  const store = await cookies();
  return store.get(COOKIE)?.value === sessionValue();
}

export async function setAdminCookie() {
  const store = await cookies();
  store.set(COOKIE, sessionValue(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 60,
  });
}

export async function clearAdminCookie() {
  const store = await cookies();
  store.delete(COOKIE);
}

export function validToken(token) {
  const real = process.env.CALENDAR_TOKEN || '';
  return real.length >= 8 && token === real;
}
