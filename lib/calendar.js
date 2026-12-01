import 'server-only';
import { supabaseAdmin } from './supabaseAdmin';
import { allDates, todayBolivia, SPECIALS } from './dates';
import { getSettings } from './settings';

// Arma el calendario para ella. Los días futuros se envían SIN contenido:
// así no hay forma de espiar el mensaje desde el navegador.
export async function getCalendar({ preview = false } = {}) {
  const today = todayBolivia();
  const [{ data, error }, settings] = await Promise.all([
    supabaseAdmin().from('days').select('*'),
    getSettings(),
  ]);
  if (error) throw new Error(error.message);

  const byDate = Object.fromEntries((data || []).map((r) => [r.date, r]));
  const days = allDates().map((date) => {
    const special = SPECIALS[date] || null;
    const unlocked = preview || date <= today;
    if (!unlocked) return { date, locked: true, special };
    const r = byDate[date] || {};
    return {
      date,
      locked: false,
      special,
      title: r.title || '',
      message: r.message || '',
      photos: r.photos || [],
      videos: (r.videos && r.videos.length ? r.videos : [r.video_url]).filter(Boolean),
      music_url: r.music_url || null,
      opened: !!r.opened_at,
    };
  });
  return { today, preview, days, bgMusic: settings.bg_music_url || '' };
}
