begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog;
-- Encuesta de asistencia y prestación con valor en pesos. Compatible con la versión anterior
-- de la app: las columnas nuevas son opcionales y el panel solo agrega campos.
alter table public.appgrd_covadonga_encuestas
  drop constraint appgrd_covadonga_encuestas_tipo_check,
  add constraint appgrd_covadonga_encuestas_tipo_check check (tipo in ('asistio','nsp','tardia','posterior','anticipada')),
  alter column motivo drop not null,
  alter column recuperacion drop not null,
  -- Si asistió no hay motivo, detalle ni cupo que recuperar; en las demás encuestas son obligatorios.
  add constraint appgrd_covadonga_asistio check (
    (tipo = 'asistio' and motivo is null and otro is null and recuperacion is null) or
    (tipo <> 'asistio' and motivo is not null and recuperacion is not null)),
  add column prestacion text check (char_length(prestacion) between 2 and 60 and prestacion !~ '[@[:cntrl:]]'),
  add column valor integer check (valor between 0 and 99999999),
  add constraint appgrd_covadonga_valor check (valor is null or prestacion is not null);

create or replace function public.appgrd_covadonga_panel() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'encuestas', coalesce((select jsonb_agg(s) from (
      select mes,tipo,edad,especialidad,motivo,recuperacion,prestacion,count(*) as n,
        sum(valor) as valor,count(valor) as con_valor
      from public.appgrd_covadonga_encuestas group by mes,tipo,edad,especialidad,motivo,recuperacion,prestacion
    ) s),'[]'::jsonb),
    'meses', coalesce((select jsonb_agg(m order by mes) from public.appgrd_covadonga_meses m),'[]'::jsonb)
  );
$$;
comment on column public.appgrd_covadonga_encuestas.valor is 'appgrd_covadonga_004';
notify pgrst, 'reload schema';
commit;
