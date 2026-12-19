begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog;
create table public.appgrd_covadonga_agenda (
  cita_hash text primary key check (cita_hash ~ '^[0-9a-f]{64}$'),
  dia_hash text not null check (dia_hash ~ '^[0-9a-f]{64}$'),
  cifrado text not null check (length(cifrado) between 40 and 2048)
);
create index appgrd_covadonga_dia on public.appgrd_covadonga_agenda (dia_hash);
alter table public.appgrd_covadonga_agenda enable row level security;
revoke all on public.appgrd_covadonga_agenda from public, anon, authenticated, service_role;
comment on table public.appgrd_covadonga_agenda is 'appgrd_covadonga_002';
commit;
