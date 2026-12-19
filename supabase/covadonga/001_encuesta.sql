-- Perfil exclusivo de appGRD. La transacción aborta si algún nombre ya está ocupado.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog;

create table public.appgrd_covadonga_encuestas (
  cita_hash text primary key check (cita_hash ~ '^[a-f0-9]{64}$'),
  mes text not null check (mes ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  tipo text not null check (tipo in ('nsp','tardia','posterior','anticipada')),
  edad text not null check (edad in ('0–17','18–29','30–44','45–59','60–74','75 o más','Sin dato')),
  especialidad text not null check (char_length(especialidad) between 2 and 48),
  motivo text not null check (motivo in ('contacto','no_contesta','fonasa','duplicada','anticipacion',
      'reincidente','agenda','confirmo','otro','rechaza')),
  otro text,
  recuperacion text not null check (recuperacion in ('pendiente','si','no')),
  check (motivo <> 'confirmo' or tipo = 'nsp'),
  check ((motivo = 'otro' and otro is not null and char_length(trim(otro)) between 3 and 80
          and otro !~ '[0-9@[:cntrl:]]') or (motivo <> 'otro' and otro is null))
);
create index appgrd_covadonga_mes on public.appgrd_covadonga_encuestas(mes);
create table public.appgrd_covadonga_meses (
  mes text primary key check (mes ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  atendidas integer not null check (atendidas between 0 and 9999999),
  nsp integer not null check (nsp between 0 and 9999999),
  anuladas integer not null check (anuladas between 0 and 9999999)
);
alter table public.appgrd_covadonga_encuestas enable row level security;
alter table public.appgrd_covadonga_meses enable row level security;
revoke all on public.appgrd_covadonga_encuestas, public.appgrd_covadonga_meses from public, anon, authenticated, service_role;

-- Un JSON de agregados impide el truncamiento a las primeras filas de la API.
create function public.appgrd_covadonga_panel() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'encuestas', coalesce((select jsonb_agg(s) from (
      select mes,tipo,edad,especialidad,motivo,recuperacion,count(*) as n
      from public.appgrd_covadonga_encuestas group by mes,tipo,edad,especialidad,motivo,recuperacion
    ) s),'[]'::jsonb),
    'meses', coalesce((select jsonb_agg(m order by mes) from public.appgrd_covadonga_meses m),'[]'::jsonb)
  );
$$;
revoke all on function public.appgrd_covadonga_panel() from public, anon, authenticated, service_role;
comment on function public.appgrd_covadonga_panel() is 'appgrd_covadonga_001';
notify pgrst, 'reload schema';
commit;
