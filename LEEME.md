# 🎾 Torneo de pádel · Resultados en directo

Web sencilla para seguir desde el móvil un **americano de parejas fijas a suma 21**:

- **El público** ve las canchas, los partidos y la clasificación. No necesita registrarse.
- **El organizador** entra con usuario y clave para anotar las parejas, crear el calendario y cargar los puntos.
- Todo se guarda en **Supabase**, y cuando alguien guarda un resultado **se actualiza solo en todos los móviles**.
- La web se publica gratis en **GitHub Pages**.

---

## 📁 Qué hay en la carpeta

```
torneo-padel/
├── index.html                     ← la página
├── css/estilos.css                ← colores y diseño
├── js/config.js                   ← ⚙️ TU CONFIGURACIÓN (el único que tienes que editar)
├── js/calendario.js               ← calcula el calendario y la clasificación
├── js/app.js                      ← la lógica (no hace falta tocarlo)
└── supabase/
    ├── 1-crear-tablas.sql         ← crea la base de datos
    ├── 2-agregar-organizador.sql  ← da permiso al organizador
    ├── 3-americano.sql            ← crea las tablas del americano
    └── 4-limpiar-torneo-anterior.sql ← copia y borra el torneo de 6ª y 7ª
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

4. Después del paso 3, haz lo mismo con `supabase/3-americano.sql`.

El archivo 1 también crea datos de ejemplo del formato antiguo (6ª y 7ª), que esta web no muestra. Se quitan con `4-limpiar-torneo-anterior.sql`.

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

Haz doble clic en `index.html`. Debes ver el torneo sin parejas.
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

**Anotar las parejas:** pestaña **Parejas**. Escribe los dos nombres y pulsa **Anotar pareja**.

**Crear el calendario:** cuando estén todas, pulsa **Crear calendario**. Elige las canchas y los partidos por pareja (por defecto, todas contra todas). Con el calendario creado se pueden corregir nombres, pero no añadir ni quitar parejas.

**Cargar los puntos:** pulsa **Cargar puntos** en la cancha o en el partido. Escribe los de una pareja y los de la otra se completan hasta 21.

### Reglas que aplica la web
- Los puntos de cada partido suman siempre 21 (por ejemplo 12-9).
- La clasificación se ordena por puntos a favor.
- **Desempate:** partidos ganados y, si empatan dos parejas, el partido entre ellas.

---

## 🛠️ Preguntas rápidas

**¿Otro organizador desde su móvil?** Crea otro usuario (paso 3), añade su email en `2-agregar-organizador.sql` y en `USUARIOS` de `config.js` (por ejemplo `ayudante: "ayudante@example.com"`).

**¿Empezar de cero con otro torneo?** En SQL Editor ejecuta (borra los partidos y las parejas):
```sql
delete from americano_partidos where id > 0;
delete from americano_parejas where id > 0;
```

**¿Cambiar colores?** En `css/estilos.css`, arriba del todo: `--court` (azul) y `--ball` (amarillo).

**Plan gratuito de Supabase:** si el proyecto pasa una semana sin uso, se pausa. Se reactiva desde el panel de Supabase con un clic.

**¿Cambiaste `app.js`, `calendario.js`, `config.js` o `estilos.css`?** En `index.html` cambia el número `?v=...` de esas líneas (por ejemplo, pon la fecha y la hora). Así los móviles cargan la versión nueva al instante, sin esperar a que caduque la caché.
