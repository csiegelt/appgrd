begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog;
-- Usuario limitado para la app publicada en Vercel. Se crea sin contraseña: nadie puede
-- entrar hasta que el operador fije una desde su equipo (npm run db:acceso). Solo lee y
-- agrega en las tablas de Covadonga; no borra, no modifica citas ni encuestas y no ve
-- otras tablas del proyecto.
do $$ begin
  if not exists (select from pg_roles where rolname = 'appgrd_covadonga_app') then
    create role appgrd_covadonga_app login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 10;
  end if;
end $$;
alter role appgrd_covadonga_app set statement_timeout = '15s';
grant usage on schema public to appgrd_covadonga_app;
grant select, insert on public.appgrd_covadonga_agenda, public.appgrd_covadonga_encuestas to appgrd_covadonga_app;
grant select, insert, update on public.appgrd_covadonga_meses to appgrd_covadonga_app;
grant execute on function public.appgrd_covadonga_panel() to appgrd_covadonga_app;
create policy appgrd_covadonga_app_leer_agenda on public.appgrd_covadonga_agenda for select to appgrd_covadonga_app using (true);
create policy appgrd_covadonga_app_agregar_agenda on public.appgrd_covadonga_agenda for insert to appgrd_covadonga_app with check (true);
create policy appgrd_covadonga_app_leer_encuestas on public.appgrd_covadonga_encuestas for select to appgrd_covadonga_app using (true);
create policy appgrd_covadonga_app_agregar_encuestas on public.appgrd_covadonga_encuestas for insert to appgrd_covadonga_app with check (true);
create policy appgrd_covadonga_app_leer_meses on public.appgrd_covadonga_meses for select to appgrd_covadonga_app using (true);
create policy appgrd_covadonga_app_agregar_meses on public.appgrd_covadonga_meses for insert to appgrd_covadonga_app with check (true);
create policy appgrd_covadonga_app_corregir_meses on public.appgrd_covadonga_meses for update to appgrd_covadonga_app using (true) with check (true);
commit;
