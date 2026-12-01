# Nuestro Diciembre 💌

Calendario del 1 de diciembre de 2026 al 2 de enero de 2027.
- Cada día puede tener mensaje, varias fotos, varios videos (archivo o YouTube) y una canción.
- Ella entra con un link secreto: `/c/TU_CODIGO`
- Tú editas todo en `/admin` (con contraseña)
- Los días futuros tienen candado y su contenido NO se envía al celular hasta que llega el día (hora de Bolivia).
- Cuando guardas algo en el panel, a ella se le actualiza al instante.

---

## Paso 1 · Instalar lo necesario (una sola vez)

1. **Node.js** (versión 20 o más nueva): https://nodejs.org → descarga la versión "LTS" e instálala.
2. **Visual Studio Code**: https://code.visualstudio.com
3. **Git** (para publicar): https://git-scm.com

Para comprobar, abre una terminal y escribe:
```
node -v
npm -v
```
Si te muestra números de versión, todo está bien.

## Paso 2 · Abrir el proyecto en VS Code

1. Descomprime el `.zip` en una carpeta (por ejemplo `Documentos/calendario-diciembre`).
2. En VS Code: **Archivo → Abrir carpeta…** y elige esa carpeta.
3. Abre la terminal dentro de VS Code: **Terminal → Nueva terminal** (o `Ctrl + ñ` / `Ctrl + ``).
4. Escribe:
```
npm install
```

## Paso 3 · Crear la base de datos en Supabase (gratis)

1. Entra a https://supabase.com → **Start your project** → crea una cuenta.
2. **New project** → ponle nombre (ej. `calendario`), una contraseña de base de datos, y región **South America (São Paulo)**.
3. Cuando termine de crearse, ve al menú **SQL Editor → New query**.
4. Abre el archivo `supabase/schema.sql` de este proyecto, copia TODO, pégalo y presiona **Run**.
   Esto crea la tabla de los días, los mensajes iniciales y la carpeta para fotos/videos.
5. Ve a **Project Settings → API Keys** (o **API**) y copia:
   - **Project URL**
   - La llave **anon / publishable** (pública)
   - La llave **service_role / secret** (secreta)

## Paso 4 · Configurar tus claves

1. En VS Code, duplica el archivo `.env.local.example` y renombra la copia a **`.env.local`**.
2. Rellena los valores:
```
NEXT_PUBLIC_SUPABASE_URL=https://abcd1234.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...llave pública...
SUPABASE_SERVICE_ROLE_KEY=...llave secreta...
CALENDAR_TOKEN=Xk82mPq9Lz4wRt7   ← inventa uno largo, solo letras y números
ADMIN_PASSWORD=tu-contraseña
```

## Paso 5 · Probarlo en tu computadora

En la terminal de VS Code:
```
npm run dev
```
Abre en el navegador:
- Calendario de ella: http://localhost:3000/c/TU_CALENDAR_TOKEN
- Tu panel: http://localhost:3000/admin

**Truco para probar otros días:** agrega `FAKE_TODAY=2026-12-15` en `.env.local`, detén el servidor (`Ctrl + C`) y vuelve a correr `npm run dev`. Bórralo cuando termines.

En el panel también tienes el botón **"Vista previa (todo abierto)"**, que solo funciona si iniciaste sesión como programador.

## Paso 6 · Publicarlo en internet (Vercel, gratis)

1. Crea una cuenta en https://github.com y un repositorio nuevo **privado** (ej. `calendario-diciembre`).
2. En la terminal de VS Code:
```
git init
git add .
git commit -m "Calendario de diciembre"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/calendario-diciembre.git
git push -u origin main
```
   (El archivo `.env.local` NO se sube: está protegido por `.gitignore`.)
3. Entra a https://vercel.com → inicia sesión con GitHub → **Add New → Project** → elige el repositorio.
4. Antes de presionar **Deploy**, abre **Environment Variables** y agrega las mismas 5 variables de tu `.env.local` (sin `FAKE_TODAY`).
5. Presiona **Deploy**. En un minuto tendrás algo como `https://calendario-diciembre.vercel.app`.
6. El link para ella: `https://calendario-diciembre.vercel.app/c/TU_CALENDAR_TOKEN`
   Tu panel: `https://calendario-diciembre.vercel.app/admin`

Cada vez que cambies **código** y hagas `git push`, Vercel lo vuelve a publicar solo.
Para cambiar **mensajes, fotos, videos o música** no hace falta tocar código: usa `/admin`.

---

## Cómo está organizado

| Archivo | Qué hace |
|---|---|
| `lib/dates.js` | Rango de fechas, hora de Bolivia, fechas especiales y cuenta regresiva |
| `lib/calendar.js` | Decide qué días se desbloquean (en el servidor) |
| `app/c/[token]/Calendar.js` | Lo que ve ella: cuadrícula, candados, ventana del día, tiempo real |
| `app/admin/Editor.js` | Tu panel para editar cada día y subir archivos |
| `app/globals.css` | Colores y diseño |
| `supabase/schema.sql` | Tabla y mensajes iniciales |

**Agregar o cambiar una fecha especial:** edita `SPECIALS` en `lib/dates.js`.
**Cambiar la firma "Siempre tuyo ❤️":** búscala en `app/c/[token]/Calendar.js`.
**Cambiar colores:** las variables están al inicio de `app/globals.css`.

**Límites:** en el plan gratis de Supabase cada archivo puede pesar hasta 50 MB. Para videos largos, súbelos a YouTube como "No listado" y pega el link.
