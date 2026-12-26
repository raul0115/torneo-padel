-- =====================================================================
--  TORNEO AMERICANO · Paso 4: limpiar el torneo anterior (6ª y 7ª)
--  Ejecútalo cuando la web nueva ya esté publicada: la web antigua
--  deja de mostrar datos en cuanto se borran.
--  Primero guarda una copia en el esquema "respaldo", que no se ve desde la web.
--  Si la copia ya existe, se detiene sin borrar nada.
-- =====================================================================
begin;
create schema respaldo;
revoke all on schema respaldo from public;
create table respaldo.torneo     as select * from public.torneo;
create table respaldo.categorias as select * from public.categorias;
create table respaldo.parejas    as select * from public.parejas;
create table respaldo.partidos   as select * from public.partidos;

delete from public.partidos   where id is not null;
delete from public.parejas    where id is not null;
delete from public.categorias where id is not null;
commit;
