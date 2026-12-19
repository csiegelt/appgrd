begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog;
-- Configuración de Covadonga: especialidades, profesionales y prestaciones con categoría y valor en
-- pesos. Compatible con la versión anterior de la app: las columnas nuevas de encuestas son
-- opcionales y el panel solo agrega campos. Las encuestas guardan el nombre vigente al registrarlas.
create table public.appgrd_covadonga_especialidades (
  id integer generated always as identity primary key,
  nombre text not null check (char_length(nombre) between 2 and 48 and nombre !~ '[0-9@[:cntrl:]]'),
  activo boolean not null default true
);
create unique index appgrd_covadonga_especialidades_nombre on public.appgrd_covadonga_especialidades (lower(nombre));
create table public.appgrd_covadonga_profesionales (
  id integer generated always as identity primary key,
  nombre text not null check (char_length(nombre) between 3 and 80 and nombre !~ '[0-9@[:cntrl:]]'),
  especialidad_id integer not null references public.appgrd_covadonga_especialidades (id),
  activo boolean not null default true
);
create unique index appgrd_covadonga_profesionales_nombre on public.appgrd_covadonga_profesionales (lower(nombre));
create index appgrd_covadonga_profesionales_especialidad on public.appgrd_covadonga_profesionales (especialidad_id);
create table public.appgrd_covadonga_prestaciones (
  id integer generated always as identity primary key,
  nombre text not null check (char_length(nombre) between 2 and 60 and nombre !~ '[@[:cntrl:]]'),
  categoria text not null check (categoria in ('consulta','procedimiento','examen')),
  -- Sin especialidad: la prestación se ofrece en todas.
  especialidad_id integer references public.appgrd_covadonga_especialidades (id),
  valor integer check (valor between 0 and 99999999),
  activo boolean not null default true
);
create unique index appgrd_covadonga_prestaciones_nombre on public.appgrd_covadonga_prestaciones (lower(nombre));
create index appgrd_covadonga_prestaciones_especialidad on public.appgrd_covadonga_prestaciones (especialidad_id);
alter table public.appgrd_covadonga_especialidades enable row level security;
alter table public.appgrd_covadonga_profesionales enable row level security;
alter table public.appgrd_covadonga_prestaciones enable row level security;
revoke all on public.appgrd_covadonga_especialidades, public.appgrd_covadonga_profesionales,
  public.appgrd_covadonga_prestaciones from public, anon, authenticated, service_role;

-- Especialidades y prestaciones base, sin valor: cada centro fija sus precios en Configuración.
insert into public.appgrd_covadonga_especialidades (nombre) values
  ('Cardiología'),
  ('Cirugía general'),
  ('Dermatología'),
  ('Endocrinología'),
  ('Fonoaudiología'),
  ('Gastroenterología'),
  ('Ginecología'),
  ('Kinesiología'),
  ('Medicina familiar'),
  ('Medicina general'),
  ('Medicina interna'),
  ('Neurología'),
  ('Nutrición'),
  ('Odontología'),
  ('Oftalmología'),
  ('Otorrinolaringología'),
  ('Pediatría'),
  ('Psicología'),
  ('Psiquiatría'),
  ('Radiología'),
  ('Traumatología'),
  ('Urología'),
  ('Otra especialidad');
insert into public.appgrd_covadonga_prestaciones (nombre, categoria, especialidad_id)
select v.nombre, v.categoria, e.id from (values
  (1, 'Consulta medicina general', 'consulta', 'Medicina general'),
  (2, 'Consulta medicina familiar', 'consulta', 'Medicina familiar'),
  (3, 'Consulta medicina interna', 'consulta', 'Medicina interna'),
  (4, 'Consulta cardiología', 'consulta', 'Cardiología'),
  (5, 'Consulta cirugía general', 'consulta', 'Cirugía general'),
  (6, 'Consulta dermatología', 'consulta', 'Dermatología'),
  (7, 'Consulta endocrinología', 'consulta', 'Endocrinología'),
  (8, 'Consulta gastroenterología', 'consulta', 'Gastroenterología'),
  (9, 'Consulta ginecología', 'consulta', 'Ginecología'),
  (10, 'Consulta neurología', 'consulta', 'Neurología'),
  (11, 'Consulta nutricionista', 'consulta', 'Nutrición'),
  (12, 'Consulta odontológica', 'consulta', 'Odontología'),
  (13, 'Consulta oftalmología', 'consulta', 'Oftalmología'),
  (14, 'Consulta otorrinolaringología', 'consulta', 'Otorrinolaringología'),
  (15, 'Consulta pediatría', 'consulta', 'Pediatría'),
  (16, 'Consulta psicología', 'consulta', 'Psicología'),
  (17, 'Consulta psiquiatría', 'consulta', 'Psiquiatría'),
  (18, 'Consulta traumatología', 'consulta', 'Traumatología'),
  (19, 'Consulta urología', 'consulta', 'Urología'),
  (20, 'Evaluación fonoaudiológica', 'consulta', 'Fonoaudiología'),
  (21, 'Control médico', 'consulta', null),
  (22, 'Sesión de kinesiología', 'procedimiento', 'Kinesiología'),
  (23, 'Curación simple', 'procedimiento', null),
  (24, 'Inyección intramuscular', 'procedimiento', null),
  (25, 'Infiltración articular', 'procedimiento', 'Traumatología'),
  (26, 'Biopsia de piel', 'procedimiento', 'Dermatología'),
  (27, 'Lavado de oídos', 'procedimiento', 'Otorrinolaringología'),
  (28, 'Limpieza dental', 'procedimiento', 'Odontología'),
  (29, 'Inserción de DIU', 'procedimiento', 'Ginecología'),
  (30, 'Endoscopía digestiva alta', 'procedimiento', 'Gastroenterología'),
  (31, 'Electrocardiograma', 'examen', 'Cardiología'),
  (32, 'Ecocardiograma', 'examen', 'Cardiología'),
  (33, 'Holter de ritmo 24 h', 'examen', 'Cardiología'),
  (34, 'Holter de presión arterial', 'examen', 'Cardiología'),
  (35, 'Test de esfuerzo', 'examen', 'Cardiología'),
  (36, 'Ecografía abdominal', 'examen', 'Radiología'),
  (37, 'Ecografía ginecológica', 'examen', 'Ginecología'),
  (38, 'Radiografía de tórax', 'examen', 'Radiología'),
  (39, 'Mamografía', 'examen', 'Radiología'),
  (40, 'Toma de muestras de laboratorio', 'examen', null),
  (41, 'Espirometría', 'examen', 'Medicina interna'),
  (42, 'Audiometría', 'examen', 'Fonoaudiología'),
  (43, 'Fondo de ojo', 'examen', 'Oftalmología'),
  (44, 'Papanicolaou (PAP)', 'examen', 'Ginecología'),
  (45, 'Electroencefalograma', 'examen', 'Neurología')
) as v (orden, nombre, categoria, especialidad)
left join public.appgrd_covadonga_especialidades e on e.nombre = v.especialidad
order by v.orden;

-- Encuesta: profesional opcional y categoría de la prestación, que el servidor toma de Configuración.
alter table public.appgrd_covadonga_encuestas
  add column categoria text check (categoria in ('consulta','procedimiento','examen')),
  add column profesional text check (char_length(profesional) between 3 and 80 and profesional !~ '[0-9@[:cntrl:]]'),
  add constraint appgrd_covadonga_categoria check (categoria is null or prestacion is not null);

create or replace function public.appgrd_covadonga_panel() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'encuestas', coalesce((select jsonb_agg(s) from (
      select mes,tipo,edad,especialidad,motivo,recuperacion,prestacion,categoria,profesional,count(*) as n,
        sum(valor) as valor,count(valor) as con_valor
      from public.appgrd_covadonga_encuestas
      group by mes,tipo,edad,especialidad,motivo,recuperacion,prestacion,categoria,profesional
    ) s),'[]'::jsonb),
    'meses', coalesce((select jsonb_agg(m order by mes) from public.appgrd_covadonga_meses m),'[]'::jsonb)
  );
$$;

-- Usuario limitado de la app publicada: administra la configuración y corrige o elimina encuestas.
-- Sigue sin borrar ni modificar citas de la agenda y sin ver otras tablas del proyecto.
grant select, insert, update, delete on public.appgrd_covadonga_especialidades, public.appgrd_covadonga_profesionales,
  public.appgrd_covadonga_prestaciones to appgrd_covadonga_app;
grant update, delete on public.appgrd_covadonga_encuestas to appgrd_covadonga_app;
create policy appgrd_covadonga_app_corregir_encuestas on public.appgrd_covadonga_encuestas for update to appgrd_covadonga_app using (true) with check (true);
create policy appgrd_covadonga_app_eliminar_encuestas on public.appgrd_covadonga_encuestas for delete to appgrd_covadonga_app using (true);
create policy appgrd_covadonga_app_especialidades on public.appgrd_covadonga_especialidades for all to appgrd_covadonga_app using (true) with check (true);
create policy appgrd_covadonga_app_profesionales on public.appgrd_covadonga_profesionales for all to appgrd_covadonga_app using (true) with check (true);
create policy appgrd_covadonga_app_prestaciones on public.appgrd_covadonga_prestaciones for all to appgrd_covadonga_app using (true) with check (true);
comment on table public.appgrd_covadonga_especialidades is 'appgrd_covadonga_005';
notify pgrst, 'reload schema';
commit;
