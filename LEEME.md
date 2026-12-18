# 🎾 Torneo de pádel · Resultados en directo

Web sencilla para seguir el torneo desde el móvil:

- **El público** ve las 2 canchas en directo, la clasificación de cada grupo, los partidos y las semifinales y la final. No necesita registrarse.
- **El organizador** entra con usuario y clave para poner los nombres de las parejas, asignar canchas y horas y cargar los resultados.
- Todo se guarda en **Supabase**, y cuando alguien guarda un resultado **se actualiza solo en todos los móviles**.
- La web se publica gratis en **GitHub Pages**.

---

## 📁 Qué hay en la carpeta

```
torneo-padel/
├── index.html                     ← la página
├── css/estilos.css                ← colores y diseño
├── js/config.js                   ← ⚙️ TU CONFIGURACIÓN (el único que tienes que editar)
├── js/app.js                      ← la lógica (no hace falta tocarlo)
└── supabase/
    ├── 1-crear-tablas.sql         ← crea la base de datos
    └── 2-agregar-organizador.sql  ← da permiso al organizador
```

---

## ✅ Paso 1 · Crear el proyecto en Supabase (gratis)

1. Entra en **https://supabase.com** y crea una cuenta (puedes usar GitHub).
2. Pulsa **New project**. Ponle un nombre (por ejemplo `torneo-padel`), elige una contraseña para la base de datos (guárdala) y la región más cercana.
3. Espera 1–2 minutos a que se cree.

## ✅ Paso 2 · Crear las tablas

1. En el menú de la izquierda abre **SQL Editor**.
2. Abre el archivo `supabase/1-crear-tablas.sql`, copia **todo** y pégalo.
3. Pulsa **Run**. Debe decir *Success*.

Esto crea las categorías (6ª y 7ª), los grupos, las 16 parejas con nombres de ejemplo y los 24 partidos.

## ✅ Paso 3 · Crear el usuario organizador

1. Ve a **Authentication → Users → Add user → Create new user**.
2. Email: `admin@example.com` (o el que quieras).
3. Password: **la clave que tú elijas** (mínimo 6 caracteres).
4. Marca **Auto Confirm User** y pulsa **Create user**.
5. Vuelve a **SQL Editor**, pega el archivo `supabase/2-agregar-organizador.sql` (cambia el email si usaste otro) y pulsa **Run**.

> 🔒 Solo los emails de esa lista pueden guardar cambios. Aunque alguien cree una cuenta, no podrá tocar nada.
> Recomendado: en **Authentication → Sign In / Providers**, desactiva **Allow new users to sign up**.

## ✅ Paso 4 · Conectar la web con Supabase

1. En Supabase abre **Project Settings → API** (puede llamarse *Data API* o *API Keys*).
2. Copia la **Project URL** y la clave **anon public** (o *publishable key*).
3. Abre `js/config.js` y pégalas en `SUPABASE_URL` y `SUPABASE_ANON_KEY`.

> ⚠️ La clave **anon** puede ir en la web, porque es pública. La **service_role** / **secret key** NO la pongas nunca.

Si usaste otro email en el paso 3, cámbialo también en `USUARIOS` dentro de `config.js`.

## ✅ Paso 5 · Probar en tu ordenador

Haz doble clic en `index.html`. Debes ver el torneo con las parejas de ejemplo.
Baja hasta el final, pulsa **Acceso organizador** y entra con:

- **Usuario:** `admin`
- **Clave:** la que pusiste en el paso 3

## ✅ Paso 6 · Publicar gratis en GitHub Pages

1. Entra en **https://github.com** → botón **New** (nuevo repositorio).
2. Nombre: `torneo-padel` · márcalo como **Public** · **Create repository**.
3. Pulsa **uploading an existing file** y arrastra **el contenido** de la carpeta `torneo-padel` (index.html, css, js, supabase, LEEME.md). Pulsa **Commit changes**.
4. Ve a **Settings → Pages**. En *Source* elige **Deploy from a branch**, rama **main** y carpeta **/ (root)**. Pulsa **Save**.
5. En 1–2 minutos tu web estará en:
   **`https://TU-USUARIO.github.io/torneo-padel/`**

Comparte ese enlace con todo el mundo. 🎉

> Si cambias algún archivo, súbelo otra vez al repositorio y GitHub Pages se actualiza solo en un minuto.
> Los **resultados** no necesitan subir nada: se guardan en Supabase al momento.

---

## 📱 Cómo se usa el día del torneo

**Entrar como organizador:** abajo del todo, en **Acceso organizador**, con el usuario `admin` y tu clave. Aparece una barra amarilla arriba.

**Poner los nombres de las parejas:** barra amarilla → **Parejas**. Escribe cada pareja (por ejemplo `García / López`) y pulsa **Guardar parejas**. El nombre del torneo se cambia con el botón **Nombre del torneo** o con el lápiz ✏️ junto al título.

**Cargar un partido:** en cada partido pulsa **Editar partido**:
- **Estado:** Pendiente · En juego · Finalizado
- **Cancha:** 1 o 2. Con *En juego* sale arriba en la tarjeta de la cancha.
- **Día y hora**
- **Marcador:** los games de cada set. El 3º puede ser súper tie-break (10-8).

Cuando lo marcas como **Finalizado**, la clasificación se recalcula sola.

**Semifinales:** en cada categoría pulsa **Definir cruces de semifinales → Rellenar con la clasificación actual** y luego **Guardar cruces**. Puedes cambiar los cruces a mano si hace falta. La **final** se rellena sola con los ganadores.

### Reglas que aplica la web
- **6ª** (grupo A de 4 y grupo B de 3): pasan 1º y 2º de cada grupo. Cruces: 1ºA vs 2ºB y 1ºB vs 2ºA.
- **7ª** (3 grupos de 3): pasa el 1º de cada grupo y el mejor 2º. El mejor 1º juega contra el mejor 2º; si son del mismo grupo, se cambia el cruce.
- **Desempate:** partidos ganados → diferencia de sets → diferencia de games → enfrentamiento directo.

---

## 🛠️ Preguntas rápidas

**¿Otro organizador desde su móvil?** Crea otro usuario (paso 3), añade su email en `2-agregar-organizador.sql` y en `USUARIOS` de `config.js` (por ejemplo `ayudante: "ayudante@example.com"`).

**¿Empezar de cero con otro torneo?** En SQL Editor ejecuta:
```sql
update partidos set estado='pendiente', cancha=null, dia=null, hora=null,
  sets='[["",""],["",""],["",""]]'::jsonb;
update partidos set pareja_a=null, pareja_b=null where fase in ('semi1','semi2');
```

**¿Cambiar colores?** En `css/estilos.css`, arriba del todo: `--court` (azul) y `--ball` (amarillo).

**Plan gratuito de Supabase:** si el proyecto pasa una semana sin uso, se pausa. Se reactiva desde el panel de Supabase con un clic.

**¿Cambiaste `app.js`, `config.js` o `estilos.css`?** En `index.html` cambia el número `?v=...` de esas líneas (por ejemplo, pon la fecha y la hora). Así los móviles cargan la versión nueva al instante, sin esperar a que caduque la caché.
