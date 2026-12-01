-- ============================================================
--  Calendario de Diciembre 2026
--  Pega TODO esto en Supabase > SQL Editor > New query > Run
-- ============================================================

create table if not exists public.days (
  date        date primary key,
  title       text not null default '',
  message     text not null default '',
  photos      text[] not null default '{}',
  video_url   text,
  music_url   text,
  opened_at   timestamptz,
  updated_at  timestamptz not null default now()
);

-- Seguridad: nadie puede leer la tabla desde el navegador.
-- Solo el servidor (con la llave secreta) la lee y decide qué días mostrar.
alter table public.days enable row level security;
grant select, insert, update, delete on table public.days to service_role;

-- Varios videos por día (archivos subidos o links de YouTube)
alter table public.days add column if not exists videos text[] not null default '{}';
update public.days set videos = array[video_url]
  where video_url is not null and video_url <> '' and cardinality(videos) = 0;

-- Carpeta para fotos, videos y música
insert into storage.buckets (id, name, public)
values ('calendario', 'calendario', true)
on conflict (id) do nothing;

-- Mensajes iniciales (los puedes cambiar luego desde /admin)
insert into public.days (date, title, message) values
('2026-12-01', 'Empieza nuestro diciembre', 'Hoy comienza un mes lleno de prosperidad y cosas bonitas. Cada día aquí habrá algo para ti: un mensaje, un recuerdo, una sorpresa. Que este primer día te trate con mucho cariño. Te amo.'),
('2026-12-02', 'Un día a la vez', 'Que hoy sea un día tranquilo y bonito. Te hago recuerdo que cada día que pasa falta menos para lo que viene. Espero verte muy pronto, que la pases muy bien, y no te olvides que siempre te amaré.'),
('2026-12-03', 'Tu sonrisa', 'Hoy quiero que sepas que tu sonrisa es mi parte favorita del día. Sonríe mucho, que el mundo se ve mejor así.'),
('2026-12-04', 'Ya es viernes', 'Llegó el viernes. Descansa, disfruta y date un gusto, te lo mereces.'),
('2026-12-05', 'Sin ninguna razón', 'No hace falta una fecha especial para decirte que te quiero muchísimo. Hoy es solo eso: te quiero.'),
('2026-12-06', 'Domingo tranquilo', 'Que este domingo te dé paz y energía para la semana. Estoy pensando en ti.'),
('2026-12-07', 'Nueva semana', 'Empieza una nueva semana y yo te sigo eligiendo. Mucha fuerza hoy, mi amor, todo te va a salir bien.'),
('2026-12-08', 'Día de gratitud', 'Hoy es un día de fe y gratitud. Le agradezco a Dios por tenerte en mi vida. Que te llene de bendiciones.'),
('2026-12-09', 'Un recuerdo', 'Hoy cierra los ojos un ratito y piensa en nuestro mejor recuerdo juntos. Yo ya lo estoy haciendo.'),
('2026-12-10', 'Faltan pocos días', 'Ya vamos por el día 10. Faltan pocos días para Navidad y cada vez falta menos para verte.'),
('2026-12-11', 'Mi lugar seguro', 'Contigo todo se siente más fácil. Gracias por ser mi lugar seguro.'),
('2026-12-12', 'Doce del doce', 'Doce del doce, y doce razones para quererte no me alcanzarían. Hoy disfruta mucho, te lo mereces.'),
('2026-12-13', 'Un abrazo', 'Te mando el abrazo más largo y apretado que pueda viajar hasta ti. Guárdalo para cuando lo necesites.'),
('2026-12-14', 'Lo que admiro de ti', 'Admiro tu fuerza, tu corazón y tu manera de ver la vida. Nunca dudes de lo increíble que eres.'),
('2026-12-15', 'Mitad de diciembre', 'Ya estamos a mitad de mes. Te deseo lo mejor, mi amor. Espero que la pases bien. Te quiero muchísimo, muchísimo.'),
('2026-12-16', 'Pide un deseo', 'Pide un deseo hoy. Yo ya pedí el mío, y tiene que ver contigo.'),
('2026-12-17', 'Gracias', 'Gracias por tu paciencia, por tu cariño y por quedarte. Eres un regalo.'),
('2026-12-18', 'Una semana', 'Falta una semana para Nochebuena. Ve preparando el corazón, que se vienen días bonitos.'),
('2026-12-19', 'Plan perfecto', 'Mi plan perfecto: tú, yo, algo rico para comer y una buena película. ¿Me lo apartas?'),
('2026-12-20', 'Luces', 'Mira las luces navideñas hoy y piensa que cada una brilla un poquito por ti.'),
('2026-12-21', 'Llega el verano', 'Hoy empieza el verano aquí en el sur. Que los días largos te traigan mucha luz y alegría.'),
('2026-12-22', 'Tres días', 'Faltan tres días para Navidad. Lo mejor de esta época es tenerte en mis pensamientos.'),
('2026-12-23', 'Víspera de la víspera', 'Mañana es Nochebuena. Descansa hoy, que mañana toca celebrar en familia.'),
('2026-12-24', 'Feliz Nochebuena', 'Feliz Nochebuena, mi amor. Que esta noche esté llena de abrazos, picana calientita y mucha paz junto a los tuyos. A la medianoche, piensa en mí.'),
('2026-12-25', '¡Feliz Navidad!', 'Eres mi regalo favorito de este año y de todos los que vienen. Te amo con todo mi corazón.'),
('2026-12-26', 'Después de Navidad', 'Que los recuerdos de ayer te acompañen todo el día. Gracias por ser parte de mi Navidad.'),
('2026-12-27', 'Lo que aprendí', 'Este año aprendí muchas cosas, pero la más bonita es lo mucho que puedo querer a alguien.'),
('2026-12-28', 'Esto no es broma', 'Hoy es Día de los Inocentes, pero esto no es broma: te quiero muchísimo.'),
('2026-12-29', 'Lo mejor del año', 'Si tuviera que elegir lo mejor de este 2026, serías tú, sin pensarlo.'),
('2026-12-30', 'Penúltimo día', 'Penúltimo día del año. Prepara tus deseos y tus cábalas, que el 2027 viene con todo.'),
('2026-12-31', 'Último día del año', 'Gracias por cada momento de este 2026. A la medianoche, con las doce uvas, uno de mis deseos siempre va a ser seguir a tu lado.'),
('2027-01-01', '¡Feliz Año Nuevo!', 'Que este 2027 te traiga salud, prosperidad y mucho amor. Empecemos este año juntos.'),
('2027-01-02', 'Hasta aquí nuestro calendario', 'Aquí termina nuestro calendario, pero no lo que siento por ti. Gracias por abrir cada día conmigo. Siempre te amaré.')
on conflict (date) do nothing;
