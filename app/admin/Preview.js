'use client';
import { PhotoGrid, youtubeId } from '../c/[token]/Media';
import CopyText from '../c/[token]/CopyText';
import { parseMedia, VIDEO_DEFAULTS } from '@/lib/media';
import { prettyDate, countdownText, SPECIALS } from '@/lib/dates';

// Vista previa "tipo celular" de un día, tal como lo verá ella.
// Solo existe en tu panel. Se actualiza en vivo mientras editas.
// (Los videos se muestran como miniaturas quietas, para que no suenen mientras editas.)
export default function Preview({ date, form, extras, packs = {}, unsaved = false }) {
  const gift = extras.gift_on ? packs[extras.gift_pack] : null;
  const special = SPECIALS[date];
  const day = Number(date.slice(8));
  return (
    <aside className="preview">
      <div className="preview-head">
        <b>📱 Vista previa</b>
        <small>Así lo verá ella en su celular</small>
      </div>
      {unsaved && (
        <p className="unsaved-badge">● Hay cambios sin guardar: ella todavía NO los ve. Presiona “Guardar día”.</p>
      )}
      <div className="phone">
        <div className="phone-screen">
          <article className="modal preview-modal">
            <p className="m-date">{prettyDate(date)}</p>
            {special && <p className="m-special">{special.emoji} {special.label}</p>}
            <h2>{form.title || `Día ${day}`}</h2>
            {countdownText(date) && <p className="m-count">{countdownText(date)}</p>}
            {form.message && <CopyText className="m-text" text={form.message} />}

            {extras.secret_on && extras.secret.trim() && (
              <div className="secret-hold preview-static">
                <span className="sh-text">
                  {extras.secret_mode === 'scratch' ? '🪙 Tarjeta para raspar (mensaje secreto)' : '💗 Mantén presionado para descubrir un secreto'}
                </span>
              </div>
            )}
            {extras.secret_on && extras.secret.trim() && (
              <div className="secret-open preview-secret">
                <span className="ss-tag">🤫 Así se ve el secreto cuando lo descubre</span>
                <CopyText text={extras.secret} />
              </div>
            )}

            <PhotoGrid photos={form.photos} />

            {form.videos.length > 0 && (
              <div className="preview-videos">
                {form.videos.map((v, i) => {
                  const { src, opts } = parseMedia(v, VIDEO_DEFAULTS);
                  const yt = youtubeId(src);
                  return (
                    <div key={v + i} className={`preview-video pv-${opts.size} ${yt ? 'pv-yt' : `fit-${opts.fit === 'cover' ? 'cover' : 'natural'}`}`}>
                      {yt
                        ? <img src={`https://i.ytimg.com/vi/${yt}/mqdefault.jpg`} alt="" />
                        : (
                          <video
                            src={`${src}#t=0.5`}
                            preload="metadata"
                            muted
                            playsInline
                            onLoadedMetadata={(e) => {
                              const v = e.currentTarget;
                              if (v.videoWidth && v.videoHeight) v.parentElement.style.setProperty('--ar', String(v.videoWidth / v.videoHeight));
                            }}
                          />
                        )}
                      <span className="pv-tag">
                        {yt ? '▶️ YouTube' : `🎬 Video${opts.auto ? ' · arranca solo' : ''}${opts.loop ? ' · se repite' : ''}${!opts.sound ? ' · sin sonido' : ''}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {gift && (
              <div className="gift-box preview-static">
                <span className="gift-emoji" aria-hidden="true">🎁</span>
                <span className="gift-title">Tienes un regalo</span>
                <span className="gift-sub">“{gift.name}” · {gift.useLink ? `🔗 link (${gift.link ? 'listo' : 'falta pegarlo'})` : `${gift.stickers.length} stickers`}</span>
              </div>
            )}

            {form.music_url && <p className="preview-music">🎵 Este día tiene canción (suena al abrirlo)</p>}
            <p className="m-sign">Siempre tuyo ❤️</p>
          </article>
          {extras.pass_on && (
            <div className="preview-lock">
              🔐 Con contraseña: ella verá esto recién después de escribir la clave
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
