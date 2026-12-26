-- =====================================================================
--  TORNEO AMERICANO · Paso 3: tablas del americano de parejas fijas
--  Copia TODO este archivo, pégalo en Supabase > SQL Editor y pulsa "Run".
--  Necesita que ya hayas ejecutado los archivos 1 y 2.
--  No borra nada: el torneo anterior se limpia con el archivo 4.
-- =====================================================================

-- 1) Ajustes del americano (en la misma fila del torneo)
alter table public.torneo add column if not exists canchas int not null default 2
  check (canchas between 1 and 12);

-- 2) Parejas inscritas
create table if not exists public.americano_parejas (
  id         bigint generated always as identity primary key,
  jugador1   text not null check (jugador1 = btrim(jugador1) and char_length(jugador1) between 1 and 30),
  jugador2   text not null check (jugador2 = btrim(jugador2) and char_length(jugador2) between 1 and 30),
  creado     timestamptz not null default now()
);
-- La misma pareja no se puede inscribir dos veces, tampoco con los nombres al revés
create unique index if not exists americano_parejas_unica on public.americano_parejas
  (least(lower(jugador1), lower(jugador2)), greatest(lower(jugador1), lower(jugador2)));

-- 3) Partidos: los puntos de las dos parejas siempre suman 21
create table if not exists public.americano_partidos (
  id        bigint generated always as identity primary key,
  turno     int not null check (turno > 0),
  cancha    int not null check (cancha > 0),
  pareja_a  bigint not null references public.americano_parejas(id),
  pareja_b  bigint not null references public.americano_parejas(id),
  puntos_a  int,
  puntos_b  int,
  check (pareja_a <> pareja_b),
  unique (turno, cancha),
  constraint suma_21 check (
    (puntos_a is null and puntos_b is null) or
    (puntos_a is not null and puntos_b is not null
      and puntos_a >= 0 and puntos_b >= 0 and puntos_a + puntos_b = 21)
  )
);
create index if not exists americano_partidos_a on public.americano_partidos (pareja_a);
create index if not exists americano_partidos_b on public.americano_partidos (pareja_b);

-- ---------------------------------------------------------------------
--  Seguridad: el público solo puede LEER, los organizadores pueden ESCRIBIR
-- ---------------------------------------------------------------------
alter table public.americano_parejas  enable row level security;
alter table public.americano_partidos enable row level security;

revoke all on public.americano_parejas, public.americano_partidos from anon, authenticated;
grant select on public.americano_parejas, public.americano_partidos to anon, authenticated;
grant insert, update, delete on public.americano_parejas to authenticated;
grant insert, update, delete on public.americano_partidos to authenticated;

drop policy if exists "todos leen" on public.americano_parejas;
drop policy if exists "admins insertan" on public.americano_parejas;
drop policy if exists "admins actualizan" on public.americano_parejas;
drop policy if exists "admins borran" on public.americano_parejas;
create policy "todos leen" on public.americano_parejas for select to anon, authenticated using (true);
create policy "admins insertan" on public.americano_parejas for insert to authenticated
  with check ((select public.es_admin()));
create policy "admins actualizan" on public.americano_parejas for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
create policy "admins borran" on public.americano_parejas for delete to authenticated
  using ((select public.es_admin()));

drop policy if exists "todos leen" on public.americano_partidos;
drop policy if exists "admins insertan" on public.americano_partidos;
drop policy if exists "admins actualizan" on public.americano_partidos;
drop policy if exists "admins borran" on public.americano_partidos;
create policy "todos leen" on public.americano_partidos for select to anon, authenticated using (true);
create policy "admins insertan" on public.americano_partidos for insert to authenticated
  with check ((select public.es_admin()));
create policy "admins actualizan" on public.americano_partidos for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
create policy "admins borran" on public.americano_partidos for delete to authenticated
  using ((select public.es_admin()));

-- ---------------------------------------------------------------------
--  Guardar el calendario de una vez (o se guarda entero o no se guarda)
-- ---------------------------------------------------------------------
create or replace function public.guardar_calendario(p_partidos jsonb, p_canchas int)
returns void
language plpgsql security invoker
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el organizador puede crear el calendario';
  end if;
  if exists (select 1 from public.americano_partidos) then
    raise exception 'Ya hay un calendario creado';
  end if;
  update public.torneo set canchas = p_canchas where id = 1;
  insert into public.americano_partidos (turno, cancha, pareja_a, pareja_b)
  select x.turno, x.cancha, x.pareja_a, x.pareja_b
  from jsonb_to_recordset(p_partidos) as x(turno int, cancha int, pareja_a bigint, pareja_b bigint);
  if exists (
    select 1 from public.americano_parejas p
    where not exists (select 1 from public.americano_partidos m where p.id in (m.pareja_a, m.pareja_b))
  ) then
    raise exception 'Hay una pareja sin partidos. Vuelve a crear el calendario';
  end if;
end;
$$;
revoke all on function public.guardar_calendario(jsonb, int) from public, anon;
grant execute on function public.guardar_calendario(jsonb, int) to authenticated;

-- ---------------------------------------------------------------------
--  Tiempo real
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['americano_parejas','americano_partidos'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
