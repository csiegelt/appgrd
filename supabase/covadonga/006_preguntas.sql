begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog;
-- Preguntas de la encuesta configurables. Edad y motivo pasan a ser preguntas base con opciones editables
-- (las protegidas alimentan los indicadores y no se quitan). Las preguntas adicionales guardan sus
-- respuestas en la encuesta como { id de la pregunta: opción, texto breve o número }. Compatible con la
-- versión anterior de la app: las encuestas existentes conservan sus códigos y quedan sin respuestas adicionales.
create table public.appgrd_covadonga_preguntas (
  id integer generated always as identity primary key,
  clave text unique check (clave in ('edad','motivo')),
  nombre text not null check (char_length(nombre) between 3 and 120 and nombre !~ '[@[:cntrl:]]'),
  ayuda text check (char_length(ayuda) <= 200 and ayuda !~ '[@<>[:cntrl:]]'),
  tipo text not null check (tipo in ('seleccion','si_no','texto','numero')),
  aplica text not null check (aplica in ('todas','inasistencia','asistio')),
  obligatoria boolean not null default false,
  opciones jsonb not null default '[]'::jsonb check (octet_length(opciones::text) <= 16000 and case
    when jsonb_typeof(opciones) <> 'array' then false
    when tipo in ('texto','numero') then opciones = '[]'::jsonb
    else jsonb_array_length(opciones) between 2 and 30 end),
  orden integer not null default 0 check (orden between 0 and 9999),
  activo boolean not null default true,
  -- Las preguntas base siempre están activas y son de selección.
  check (clave is null or (tipo = 'seleccion' and activo))
);
create unique index appgrd_covadonga_preguntas_nombre on public.appgrd_covadonga_preguntas (lower(nombre));
alter table public.appgrd_covadonga_preguntas enable row level security;
revoke all on public.appgrd_covadonga_preguntas from public, anon, authenticated, service_role;

insert into public.appgrd_covadonga_preguntas (clave, nombre, ayuda, tipo, aplica, obligatoria, opciones, orden) values
  ('edad', 'Edad en años', null, 'seleccion', 'todas', true,
   '[{"codigo":"0–17","nombre":"0–17","ayuda":null,"accion":null,"activo":true},{"codigo":"18–29","nombre":"18–29","ayuda":null,"accion":null,"activo":true},{"codigo":"30–44","nombre":"30–44","ayuda":null,"accion":null,"activo":true},{"codigo":"45–59","nombre":"45–59","ayuda":null,"accion":null,"activo":true},{"codigo":"60–74","nombre":"60–74","ayuda":null,"accion":null,"activo":true},{"codigo":"75 o más","nombre":"75 o más","ayuda":null,"accion":null,"activo":true},{"codigo":"Sin dato","nombre":"Sin dato","ayuda":null,"accion":null,"activo":true}]'::jsonb, 1),
  ('motivo', 'Motivo principal', 'Elige una opción según la llamada o la revisión de la agenda.', 'seleccion', 'inasistencia', true,
   '[{"codigo":"contacto","nombre":"Teléfono erróneo o sin contacto","ayuda":"La ficha está incompleta o el número no existe.","accion":"Actualiza el teléfono en la ficha al agendar.","activo":true},{"codigo":"no_contesta","nombre":"No contesta el llamado","ayuda":"Se llamó y ninguna llamada fue contestada.","accion":"Prueba otro horario de llamada o un mensaje el día anterior.","activo":true},{"codigo":"fonasa","nombre":"Hora particular agendada como Fonasa","ayuda":"El profesional no atiende por ese convenio.","accion":"Verifica el convenio del profesional al agendar.","activo":true},{"codigo":"duplicada","nombre":"Hora duplicada","ayuda":"Misma prestación para el mismo día.","accion":"Revisa horas duplicadas antes de confirmar.","activo":true},{"codigo":"anticipacion","nombre":"Reserva con más de 14 días","ayuda":"Entre la reserva y la fecha de la cita.","accion":"Agrega un recordatorio cuando la reserva supera 14 días.","activo":true},{"codigo":"reincidente","nombre":"Paciente reincidente","ayuda":"Hay un NSP o una anulación tardía previa.","accion":"Confirma dos veces a pacientes con faltas previas.","activo":true},{"codigo":"agenda","nombre":"Cambio de agenda","ayuda":"El centro o el profesional movió o bloqueó la hora.","accion":"Reduce los cambios y bloqueos de agenda del centro.","activo":true},{"codigo":"confirmo","nombre":"Confirmó y no llegó","ayuda":"Solo para NSP sin otra explicación.","accion":"Refuerza el recordatorio el mismo día de la cita.","activo":true},{"codigo":"otro","nombre":"Otro motivo","ayuda":"Escribe una categoría breve y anónima.","accion":"Revisa las categorías escritas en «Otro motivo».","activo":true},{"codigo":"rechaza","nombre":"No quiso responder","ayuda":"Se logró contacto y declinó la encuesta.","accion":null,"activo":true}]'::jsonb, 2);

-- Encuestas: edad y motivo guardan el código de una opción configurada (las nuevas se llaman o1, o2…).
alter table public.appgrd_covadonga_encuestas
  drop constraint appgrd_covadonga_encuestas_motivo_check,
  drop constraint appgrd_covadonga_encuestas_edad_check,
  add constraint appgrd_covadonga_motivo check (motivo ~ '^[a-z0-9_]{1,24}$'),
  add constraint appgrd_covadonga_edad check (char_length(edad) between 1 and 24 and edad !~ '[@[:cntrl:]]'),
  add column respuestas jsonb not null default '{}'::jsonb
    check (jsonb_typeof(respuestas) = 'object' and octet_length(respuestas::text) <= 4000);

-- Usuario limitado de la app publicada: administra las preguntas como el resto de la configuración.
grant select, insert, update, delete on public.appgrd_covadonga_preguntas to appgrd_covadonga_app;
create policy appgrd_covadonga_app_preguntas on public.appgrd_covadonga_preguntas for all to appgrd_covadonga_app using (true) with check (true);
comment on table public.appgrd_covadonga_preguntas is 'appgrd_covadonga_006';
notify pgrst, 'reload schema';
commit;
