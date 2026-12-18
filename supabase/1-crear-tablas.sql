-- =====================================================================
--  TORNEO DE PÁDEL · Paso 1: crear las tablas
--  Copia TODO este archivo, pégalo en Supabase > SQL Editor y pulsa "Run".
--  Se puede ejecutar más de una vez: si las tablas ya existen, no se borra nada.
-- =====================================================================

-- 1) Datos generales del torneo (una sola fila)
create table if not exists public.torneo (
  id      int primary key default 1,
  nombre  text not null default 'Torneo de pádel'
);

-- 2) Categorías (6ª y 7ª)
--    formato: 'mejor_segundo' = pasa el 1º de cada grupo + el mejor 2º
--             'dos_primeros'  = pasan el 1º y el 2º de cada grupo (6ª)
create table if not exists public.categorias (
  id       text primary key,
  nombre   text not null,
  formato  text not null,
  orden    int  not null default 0
);

-- 3) Parejas: cada una pertenece a una categoría y a un grupo
create table if not exists public.parejas (
  id         text primary key,          -- ej. '6-A-1'
  categoria  text not null references public.categorias(id),
  grupo      text not null,              -- 'A', 'B', 'C'
  posicion   int  not null,              -- 1, 2, 3, 4 dentro del grupo
  nombre     text not null
);

-- 4) Partidos
--    fase:   'grupo', 'semi1', 'semi2', 'final'
--    dia:    'viernes', 'sabado' o 'domingo'
--    estado: 'pendiente', 'en_juego', 'finalizado'
--    sets:   marcador, ej. [["6","3"],["4","6"],["10","8"]]
create table if not exists public.partidos (
  id         text primary key,
  categoria  text not null references public.categorias(id),
  fase       text not null,
  grupo      text,
  orden      int  not null default 0,
  pareja_a   text references public.parejas(id),
  pareja_b   text references public.parejas(id),
  cancha     int,
  dia        text,
  hora       text,
  estado     text not null default 'pendiente',
  sets       jsonb not null default '[["",""],["",""],["",""]]'::jsonb
);

-- 5) Organizadores: solo los emails de esta lista pueden guardar cambios
create table if not exists public.admins (
  email text primary key
);

-- ---------------------------------------------------------------------
--  Seguridad: el público solo puede LEER, los organizadores pueden ESCRIBIR
-- ---------------------------------------------------------------------
create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.es_admin() from public;
grant execute on function public.es_admin() to authenticated;

alter table public.torneo     enable row level security;
alter table public.categorias enable row level security;
alter table public.parejas    enable row level security;
alter table public.partidos   enable row level security;
alter table public.admins     enable row level security;  -- nadie la lee desde la web

do $$
declare t text;
begin
  foreach t in array array['torneo','categorias','parejas','partidos'] loop
    execute format('drop policy if exists "todos leen" on public.%I', t);
    execute format('drop policy if exists "admins insertan" on public.%I', t);
    execute format('drop policy if exists "admins actualizan" on public.%I', t);
    execute format('drop policy if exists "admins borran" on public.%I', t);
    execute format('create policy "todos leen" on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy "admins insertan" on public.%I for insert to authenticated with check ((select public.es_admin()))', t);
    execute format('create policy "admins actualizan" on public.%I for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()))', t);
    execute format('create policy "admins borran" on public.%I for delete to authenticated using ((select public.es_admin()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
--  Tiempo real: avisar a los móviles cuando cambie algo
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['torneo','parejas','partidos'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
--  Datos iniciales (nombres de ejemplo: luego los cambias desde la web)
-- ---------------------------------------------------------------------
insert into public.torneo (id, nombre) values (1, 'Torneo de pádel')
on conflict (id) do nothing;

insert into public.categorias (id, nombre, formato, orden) values
  ('7', '7ª categoría', 'mejor_segundo', 1),
  ('6', '6ª categoría', 'dos_primeros',  2)
on conflict (id) do nothing;

-- 6ª: grupo A de 4 parejas y grupo B de 3
insert into public.parejas (id, categoria, grupo, posicion, nombre) values
  ('6-A-1','6','A',1,'Pareja A1'), ('6-A-2','6','A',2,'Pareja A2'), ('6-A-3','6','A',3,'Pareja A3'), ('6-A-4','6','A',4,'Pareja A4'),
  ('6-B-1','6','B',1,'Pareja B1'), ('6-B-2','6','B',2,'Pareja B2'), ('6-B-3','6','B',3,'Pareja B3'),
-- 7ª: 3 grupos de 3 parejas
  ('7-A-1','7','A',1,'Pareja A1'), ('7-A-2','7','A',2,'Pareja A2'), ('7-A-3','7','A',3,'Pareja A3'),
  ('7-B-1','7','B',1,'Pareja B1'), ('7-B-2','7','B',2,'Pareja B2'), ('7-B-3','7','B',3,'Pareja B3'),
  ('7-C-1','7','C',1,'Pareja C1'), ('7-C-2','7','C',2,'Pareja C2'), ('7-C-3','7','C',3,'Pareja C3')
on conflict (id) do nothing;

-- Partidos de grupo (todos contra todos) + semifinales y final
insert into public.partidos (id, categoria, fase, grupo, orden, pareja_a, pareja_b) values
  -- 6ª Grupo A (4 parejas)
  ('6-A-1v2','6','grupo','A',1,'6-A-1','6-A-2'),
  ('6-A-3v4','6','grupo','A',2,'6-A-3','6-A-4'),
  ('6-A-1v3','6','grupo','A',3,'6-A-1','6-A-3'),
  ('6-A-2v4','6','grupo','A',4,'6-A-2','6-A-4'),
  ('6-A-1v4','6','grupo','A',5,'6-A-1','6-A-4'),
  ('6-A-2v3','6','grupo','A',6,'6-A-2','6-A-3'),
  -- 6ª Grupo B
  ('6-B-1v2','6','grupo','B',1,'6-B-1','6-B-2'),
  ('6-B-1v3','6','grupo','B',2,'6-B-1','6-B-3'),
  ('6-B-2v3','6','grupo','B',3,'6-B-2','6-B-3'),
  -- 7ª Grupo A
  ('7-A-1v2','7','grupo','A',1,'7-A-1','7-A-2'),
  ('7-A-1v3','7','grupo','A',2,'7-A-1','7-A-3'),
  ('7-A-2v3','7','grupo','A',3,'7-A-2','7-A-3'),
  -- 7ª Grupo B
  ('7-B-1v2','7','grupo','B',1,'7-B-1','7-B-2'),
  ('7-B-1v3','7','grupo','B',2,'7-B-1','7-B-3'),
  ('7-B-2v3','7','grupo','B',3,'7-B-2','7-B-3'),
  -- 7ª Grupo C
  ('7-C-1v2','7','grupo','C',1,'7-C-1','7-C-2'),
  ('7-C-1v3','7','grupo','C',2,'7-C-1','7-C-3'),
  ('7-C-2v3','7','grupo','C',3,'7-C-2','7-C-3'),
  -- Eliminatorias (las parejas se eligen desde la web)
  ('6-semi1','6','semi1',null,1,null,null),
  ('6-semi2','6','semi2',null,2,null,null),
  ('6-final','6','final',null,3,null,null),
  ('7-semi1','7','semi1',null,1,null,null),
  ('7-semi2','7','semi2',null,2,null,null),
  ('7-final','7','final',null,3,null,null)
on conflict (id) do nothing;

-- ¡Listo! Ahora sigue con el archivo 2-agregar-organizador.sql
