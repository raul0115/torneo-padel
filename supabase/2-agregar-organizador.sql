-- =====================================================================
--  TORNEO DE PÁDEL · Paso 2: dar permiso de organizador
--
--  Antes de ejecutar esto, crea el usuario en Supabase:
--    Authentication > Users > "Add user" > "Create new user"
--    - Email:    admin@example.com   (o el que quieras)
--    - Password: la clave que tú elijas (mínimo 6 caracteres)
--    - Marca "Auto Confirm User"
--
--  Después cambia el email de abajo si usaste otro, pégalo en
--  SQL Editor y pulsa "Run".
-- =====================================================================

insert into public.admins (email) values
  ('admin@example.com')
  -- ¿Más organizadores? Crea su usuario igual y añade una línea así:
  -- , ('ayudante@example.com')
on conflict (email) do nothing;
