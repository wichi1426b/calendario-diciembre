import 'server-only';
import { supabaseAdmin } from './supabaseAdmin';
import { allDates, todayBolivia, SPECIALS } from './dates';
import { getSettings, dayExtras, samePassword } from './settings';

// Regalo del día: el link del paquete (si marcaste "Enviar como link") o los stickers que subiste
function giftOf(pack) {
  if (!pack) return null;
  if (pack.useLink) {
    if (!pack.link) return null;
    let host = '';
    try { host = new URL(pack.link).hostname.replace(/^www\./, ''); } catch { return null; }
    const password = pack.linkLocked && pack.linkPassword ? pack.linkPassword : '';
    return { name: pack.name, tray: pack.tray, link: pack.link, host, password };
  }
  if (!pack.stickers?.length) return null;
  return { name: pack.name, tray: pack.tray, stickers: pack.stickers.map((st) => ({ url: st.url, anim: st.anim })) };
}

// Contenido completo de un día (lo que ella ve al abrirlo)
function fullDay(date, r, extras, packs = {}) {
  const pack = extras.gift_on ? packs[extras.gift_pack] : null;
  return {
    date,
    locked: false,
    special: SPECIALS[date] || null,
    title: r.title || '',
    message: r.message || '',
    photos: r.photos || [],
    videos: (r.videos && r.videos.length ? r.videos : [r.video_url]).filter(Boolean),
    music_url: r.music_url || null,
    opened: !!r.opened_at,
    openedAt: r.opened_at || null,   // cuándo lo abrió ella por primera vez
    updatedAt: r.updated_at || null, // cuándo lo cambiaste tú por última vez
    notifyAt: Number(extras.notify_at) || 0, // 📣 aviso pedido desde el panel
    secret: extras.secret_on && extras.secret.trim()
      ? { text: extras.secret, mode: extras.secret_mode }
      : null,
    // 🎁 Paquete de stickers de regalo (solo llega cuando el día ya está abierto)
    gift: giftOf(pack),
  };
}

// Arma el calendario para ella. Los días futuros se envían SIN contenido,
// y los días con contraseña tampoco, hasta que ella la escriba bien:
// así no hay forma de espiar nada desde el navegador.
export async function getCalendar({ preview = false, admin = false } = {}) {
  const today = todayBolivia();
  const [{ data, error }, settings] = await Promise.all([
    supabaseAdmin().from('days').select('*'),
    getSettings(),
  ]);
  if (error) throw new Error(error.message);

  // 🏁 Cierre: el mensaje final solo viaja cuando ya llegó la hora (o si eres tú)
  const c = settings.closing || {};
  const closed = Boolean(c.enabled && c.at && Date.now() >= c.at);
  const closing = c.enabled
    ? { at: c.at, closed, memories: c.memories, message: closed || admin ? c.message : '' }
    : null;
  // Cerrado "solo para mí": a ella no se le envía ningún contenido de los días
  if (closed && c.memories === 'admin' && !admin) {
    return { today, preview: false, days: [], bgMusic: settings.bg_music_url || '', countdown: false, closing, sealed: true };
  }

  const byDate = Object.fromEntries((data || []).map((r) => [r.date, r]));
  const days = allDates().map((date) => {
    const special = SPECIALS[date] || null;
    const unlocked = preview || date <= today;
    if (!unlocked) return { date, locked: true, special };
    const extras = dayExtras(settings, date);
    if (!preview && extras.pass_on && extras.password.trim()) {
      return { date, locked: false, special, protected: true, hint: extras.hint || '' };
    }
    return fullDay(date, byDate[date] || {}, extras, settings.packs);
  });
  return {
    today,
    preview,
    days,
    bgMusic: settings.bg_music_url || '',
    countdown: Boolean(settings.countdown),
    closing,
  };
}

// Verifica la contraseña de un día y, si es correcta, devuelve su contenido.
export async function unlockDay(date, password) {
  const today = todayBolivia();
  if (!allDates().includes(date) || date > today) return { ok: false };
  const settings = await getSettings();
  const c = settings.closing || {};
  if (c.enabled && c.at && Date.now() >= c.at && c.memories === 'admin') return { ok: false }; // cerrado
  const extras = dayExtras(settings, date);
  if (!extras.pass_on || !samePassword(password, extras.password)) return { ok: false };
  const { data } = await supabaseAdmin().from('days').select('*').eq('date', date).maybeSingle();
  return { ok: true, day: fullDay(date, data || {}, extras, settings.packs) };
}
