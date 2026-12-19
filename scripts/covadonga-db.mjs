import { execFile, execFileSync } from 'node:child_process';
import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workdir = resolve(root, '.local/appcmst/cli');
const migration = resolve(root, 'supabase/covadonga/001_encuesta.sql');
const agendaMigration = resolve(root, 'supabase/covadonga/002_agenda.sql');
const accessMigration = resolve(root, 'supabase/covadonga/003_acceso.sql');
const attendanceMigration = resolve(root, 'supabase/covadonga/004_asistencia.sql');
const settingsMigration = resolve(root, 'supabase/covadonga/005_configuracion.sql');
export const rolApp = 'appgrd_covadonga_app';
export const inspection = `select
  to_regclass('public.appgrd_covadonga_agenda') is not null as agenda,
  (select obj_description(oid,'pg_class') from pg_class where relnamespace='public'::regnamespace
    and relname='appgrd_covadonga_agenda' and relkind='r' and relrowsecurity) as sello,
  (select count(*) from pg_class where relnamespace='public'::regnamespace and relname in
    ('appgrd_covadonga_encuestas','appgrd_covadonga_meses') and relkind='r' and relrowsecurity)::int as protegidas,
  (select count(*) from pg_class where relnamespace='public'::regnamespace and starts_with(relname,'appgrd_covadonga_'))::int as objetos,
  (select count(*) from pg_proc where pronamespace='public'::regnamespace and starts_with(proname,'appgrd_covadonga_'))::int as funciones,
  obj_description(to_regprocedure('public.appgrd_covadonga_panel()'),'pg_proc') as version,
  (select count(*) from pg_policy where starts_with(polname,'appgrd_covadonga_app_'))::int as politicas,
  exists(select from pg_roles where rolname='appgrd_covadonga_app' and rolcanlogin and not rolsuper
    and not rolbypassrls and not rolcreaterole and not rolcreatedb and not rolreplication) as rol,
  coalesce((select col_description(attrelid,attnum) from pg_attribute where attrelid=to_regclass('public.appgrd_covadonga_encuestas')
    and attname='valor' and not attisdropped),'') as asistencia,
  coalesce((select obj_description(oid,'pg_class') from pg_class where relnamespace='public'::regnamespace
    and relname='appgrd_covadonga_especialidades' and relkind='r' and relrowsecurity),'') as configuracion`;
// Columnas que se pueden escribir en cada tabla de Configuración (nunca nombres recibidos del navegador).
const columnasCatalogo = { especialidades:['nombre','activo'], profesionales:['nombre','especialidad_id','activo'],
  prestaciones:['nombre','categoria','especialidad_id','valor','activo'] };
const catalogo = `jsonb_build_object(
  'especialidades',coalesce((select jsonb_agg(to_jsonb(e) order by lower(e.nombre)) from public.appgrd_covadonga_especialidades e),'[]'::jsonb),
  'profesionales',coalesce((select jsonb_agg(to_jsonb(p) order by lower(p.nombre)) from public.appgrd_covadonga_profesionales p),'[]'::jsonb),
  'prestaciones',coalesce((select jsonb_agg(to_jsonb(p) order by p.categoria,lower(p.nombre)) from public.appgrd_covadonga_prestaciones p),'[]'::jsonb))`;
const encuestaCampos = ['tipo','edad','especialidad','motivo','otro','recuperacion','prestacion','valor','profesional'];

function options() {
  // La CLI usa su sesión oficial. No heredar overrides de proyecto, URL, claves ni credenciales del servidor.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
    /^(path|systemroot|windir|home|userprofile|appdata|localappdata|temp|tmp|lang|homedrive|homepath|xdg_config_home)$/i.test(k)));
  mkdirSync(workdir, { recursive:true });
  return {cwd:workdir, encoding:'utf8', env:{...env,DO_NOT_TRACK:'1'}, windowsHide:true};
}
const command = args => [resolve(root,'node_modules/supabase/dist/supabase.js'),
  ...args, '--workdir',workdir,'--agent','no','-o','json'];

// El proceso local usa la sesión de la CLI. Solo sentencias fijas y datos JSON
// codificados como literal base64, enviados por stdin, nunca en argv o archivos.
export function statement(action, row) {
  if (action === 'panel') return 'select public.appgrd_covadonga_panel() as result';
  if (action === 'catalogo') return `select ${catalogo} as result`;
  const literal = Buffer.from(JSON.stringify(row)).toString('base64');
  const payload = "convert_from(decode('" + literal + "','base64'),'UTF8')::jsonb";
  // La categoría de la encuesta se toma de la prestación configurada con el mismo nombre.
  const categoria = `(select c.categoria from public.appgrd_covadonga_prestaciones c where lower(c.nombre)=lower(${payload}->>'prestacion'))`;
  if (action === 'catalogo/guardar' || action === 'catalogo/eliminar') {
    const columnas = columnasCatalogo[row?.tabla];
    if (!columnas) throw Error('Operación no admitida.');
    const tabla = 'public.appgrd_covadonga_' + row.tabla;
    // Resultado: ok, duplicado (mismo nombre sin distinguir mayúsculas), referencia (especialidad
    // inexistente), en_uso (especialidad con profesionales o prestaciones) o no_existe.
    if (action === 'catalogo/eliminar') return `with p as (select (${payload}->>'id')::int as id),
      uso as (select ${row.tabla === 'especialidades' ? `(select count(*) from public.appgrd_covadonga_profesionales where especialidad_id=(select id from p))
        +(select count(*) from public.appgrd_covadonga_prestaciones where especialidad_id=(select id from p))` : '0'} as n),
      borrada as (delete from ${tabla} t using p, uso where t.id=p.id and uso.n=0 returning 1)
      select case when (select n from uso)>0 then 'en_uso' when exists(select 1 from borrada) then 'ok' else 'no_existe' end as result`;
    const ref = columnas.includes('especialidad_id') ? `(select especialidad_id from r) is null or exists(select 1 from public.appgrd_covadonga_especialidades where id=(select especialidad_id from r))` : 'true';
    return `with r as (select * from jsonb_populate_record(null::${tabla},${payload})),
      dup as (select exists(select 1 from ${tabla} t, r where lower(t.nombre)=lower(r.nombre) and t.id is distinct from r.id) as d),
      ref as (select ${ref} as ok),
      nueva as (insert into ${tabla} (${columnas}) select ${columnas.map(c => 'r.' + c)} from r, dup, ref where r.id is null and not dup.d and ref.ok returning 1),
      editada as (update ${tabla} t set ${columnas.map(c => c + '=r.' + c)} from r, dup, ref where r.id is not null and t.id=r.id and not dup.d and ref.ok returning 1)
      select case when (select d from dup) then 'duplicado' when not (select ok from ref) then 'referencia'
        when exists(select 1 from nueva) or exists(select 1 from editada) then 'ok' else 'no_existe' end as result`;
  }
  // Encuestas registradas del mes, con su cita cifrada para que el servidor muestre día, hora y nombre.
  if (action === 'registros/listar') return `select coalesce(jsonb_agg(to_jsonb(e)||jsonb_build_object('dia_hash',a.dia_hash,'cifrado',a.cifrado)),'[]'::jsonb) as result
    from public.appgrd_covadonga_encuestas e left join public.appgrd_covadonga_agenda a using(cita_hash) where e.mes=${payload}->>'mes'`;
  if (action === 'registros/editar') return `with r as (select * from jsonb_populate_record(null::public.appgrd_covadonga_encuestas,${payload})),
    editada as (update public.appgrd_covadonga_encuestas e set ${encuestaCampos.map(c => c + '=r.' + c)},categoria=${categoria}
      from r where e.cita_hash=r.cita_hash returning 1)
    select exists(select 1 from editada) as result`;
  if (action === 'registros/eliminar') return `with borrada as (delete from public.appgrd_covadonga_encuestas where cita_hash=${payload}->>'cita_hash' returning 1)
    select exists(select 1 from borrada) as result`;
  if(action==='agenda/guardar')return `with written as (
    insert into public.appgrd_covadonga_agenda (cita_hash,dia_hash,cifrado)
    select cita_hash,dia_hash,cifrado from jsonb_to_recordset(${payload}) as r(cita_hash text,dia_hash text,cifrado text)
    on conflict (cita_hash) do nothing returning 1)
    select count(*)::int as result from written`;
  // Historial: citas de la agenda que tienen encuesta. El servidor lo descifra para
  // reconocer al mismo paciente (reincidencia) y solo entrega conteos o identificadores opacos.
  const historial = `coalesce((select jsonb_agg(jsonb_build_object('cita_hash',a.cita_hash,'dia_hash',a.dia_hash,
      'cifrado',a.cifrado,'mes',e.mes,'tipo',e.tipo))
    from public.appgrd_covadonga_agenda a join public.appgrd_covadonga_encuestas e using(cita_hash)),'[]'::jsonb)`;
  if(action==='agenda/dia')return `select jsonb_build_object('dia',coalesce((select jsonb_agg(jsonb_build_object(
      'cita_hash',a.cita_hash,'cifrado',a.cifrado,'hecha',e.cita_hash is not null,'tipo',e.tipo,
      'encuesta',case when e.cita_hash is null then null else to_jsonb(e)-'cita_hash'-'mes' end))
    from public.appgrd_covadonga_agenda a left join public.appgrd_covadonga_encuestas e using(cita_hash)
    where a.dia_hash=(${payload}->>'dia_hash')),'[]'::jsonb),'historial',${historial}) as result`;
  // Consolidado: agregados de encuestas, citas por día (índices HMAC de los días pedidos) e historial.
  if(action==='resumen')return `select jsonb_build_object('panel',public.appgrd_covadonga_panel(),'catalogo',${catalogo},
    'citas',coalesce((select jsonb_object_agg(dia_hash,n) from (select dia_hash,count(*)::int as n
      from public.appgrd_covadonga_agenda where dia_hash in (select jsonb_array_elements_text(${payload}->'dias'))
      group by dia_hash) c),'{}'::jsonb),
    'historial',${historial}) as result`;
  const insert = action === 'encuestas'
    ? 'insert into public.appgrd_covadonga_encuestas select * from jsonb_populate_record(null::public.appgrd_covadonga_encuestas,' + payload + "||jsonb_build_object('categoria'," + categoria + ')) on conflict (cita_hash) do nothing'
    : action === 'meses'
    ? 'insert into public.appgrd_covadonga_meses as prev select * from jsonb_populate_record(null::public.appgrd_covadonga_meses,' + payload + ') on conflict (mes) do update set atendidas=excluded.atendidas,nsp=excluded.nsp,anuladas=excluded.anuladas where to_jsonb(prev) = (' + payload + " -> 'anterior')"
    : null;
  if (!insert) throw Error('Operación no admitida.');
  return 'with written as (' + insert + ' returning 1) select exists(select 1 from written) as result';
}
// App publicada (Vercel): conexión al pooler de Supabase con el usuario limitado de la
// migración 003. Sin sentencias preparadas (modo transacción) y una conexión por instancia.
let cliente, clienteUrl;
export async function queryUrl(url, sql) {
  if (!cliente || clienteUrl !== url) {
    const { default: postgres } = await import('postgres');
    cliente = postgres(url, { prepare:false, max:1, idle_timeout:20, connect_timeout:10, ssl:'require', onnotice:()=>{} });
    clienteUrl = url;
  }
  const [row] = await cliente.unsafe(sql);
  return row.result;
}

// Verificador SCRAM-SHA-256 (RFC 5802/7677): la contraseña nunca viaja ni queda en los registros
// de Supabase; solo se envía el verificador, del que no se puede recuperar la contraseña.
export function scram(password, salt = randomBytes(16), iterations = 4096) {
  const salted = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const clientKey = createHmac('sha256', salted).update('Client Key').digest();
  const storedKey = createHash('sha256').update(clientKey).digest();
  const serverKey = createHmac('sha256', salted).update('Server Key').digest();
  return `SCRAM-SHA-256$${iterations}:${salt.toString('base64')}$${storedKey.toString('base64')}:${serverKey.toString('base64')}`;
}

export function queryCloud(ref, sql) {
  if (!/^[a-z]{20}$/.test(ref)) throw Error('Proyecto no válido.');
  return new Promise((done,fail) => {
    const child = execFile(process.execPath,command(['db','query','--linked','--project-ref',ref]),
      {...options(),timeout:18000,maxBuffer:8*1024*1024},(error,stdout)=>{
        if(error) return fail(Error('Supabase no disponible.'));
        try { done(JSON.parse(stdout)[0].result); } catch { fail(Error('Respuesta no válida.')); }
      });
    child.stdin.on('error',fail);
    child.stdin.end(sql);
  });
}

function cli(args) {
  try {
    const output = execFileSync(process.execPath,command(args), {
      ...options(), stdio:['ignore','pipe','pipe'], timeout:60000
    });
    if (args.includes('--file')) return;
    const data = JSON.parse(output);
    return data.rows ?? data;
  } catch {
    throw Error(args[0] === 'projects' ? 'Sin acceso a Supabase Cloud. Inicia sesión con npx supabase login y comprueba la red.' :
      'No se confirmó la operación en appcmst. Comprueba acceso y estado con npm run db:check.');
  }
}

export function run(action, env, execute = cli) {
  if (!['check','migrate'].includes(action) || env.APPGRD_DB_PROJECT !== 'appcmst' || env.APPGRD_DB_PREFIX !== 'appgrd_')
    throw Error('Se requiere el perfil appcmst de appGRD.');
  const projects = execute(['projects','list']).filter(p => p.name === 'appcmst' && (!env.APPGRD_DB_REF || p.id === env.APPGRD_DB_REF));
  const project = projects[0];
  if (projects.length !== 1 || !/^[a-z]{20}$/.test(project.id) || project.status !== 'ACTIVE_HEALTHY')
    throw Error('No se identificó un único proyecto appcmst activo. Verifica APPGRD_DB_REF y la cuenta.');
  const target = ['db','query','--linked','--project-ref',project.id];
  function status() {
    const [row] = execute([...target,inspection]);
    if (row?.protegidas === 2 && row.version === 'appgrd_covadonga_001' && row.funciones === 1) {
      if (row.agenda===true && row.sello==='appgrd_covadonga_002') {
        if (row.rol === true) {
          if (row.politicas === 12 && row.asistencia === 'appgrd_covadonga_004' && row.configuracion === 'appgrd_covadonga_005') return 'instalada';
          if (row.politicas === 7 && row.asistencia === 'appgrd_covadonga_004' && row.configuracion === '') return 'configuración pendiente';
          if (row.politicas === 7 && row.asistencia === '' && row.configuracion === '') return 'asistencia pendiente';
        }
        if (row.politicas === 0 && row.asistencia === '' && row.configuracion === '') return 'acceso pendiente';
      }
      if (row.agenda===false && row.sello===null && row.politicas===0 && row.asistencia==='' && row.configuracion==='') return 'agenda pendiente';
    }
    if (row?.objetos === 0 && row.funciones === 0) return 'pendiente';
    throw Error('Existen objetos de Covadonga con un esquema diferente. Se conserva todo.');
  }
  let state = status();
  if (action === 'migrate' && state !== 'instalada') {
    if (env.APPGRD_DB_REF !== project.id) throw Error('Fija APPGRD_DB_REF en .env con la referencia mostrada por npm run db:check.');
    if(state==='pendiente') {
      execute([...target,'--file',migration]);
      state=status();
    }
    if(state==='agenda pendiente'){
      execute([...target,'--file',agendaMigration]);
      state=status();
    }
    if(state==='acceso pendiente'){
      execute([...target,'--file',accessMigration]);
      state=status();
    }
    if(state==='asistencia pendiente'){
      execute([...target,'--file',attendanceMigration]);
      state=status();
    }
    if(state==='configuración pendiente'){
      execute([...target,'--file',settingsMigration]);
      state=status();
    }
    if (state !== 'instalada') throw Error('No se pudo verificar la instalación.');
  }
  return { project:project.name, ref:project.id, region:project.region, state };
}

// Fija una contraseña nueva y aleatoria al usuario limitado, busca el pooler que la acepta y deja
// COVADONGA_DATABASE_URL en .local/appcmst/.env (ignorado por Git) para copiarla en Vercel.
export async function acceso(env, { execute = cli, setPassword = verificadorPorStdin, probar = probarUrl, guardar = guardarUrl } = {}) {
  const { ref, region, state } = run('check', env, execute);
  if (state !== 'instalada') throw Error('Primero ejecuta npm run db:migrate para crear el usuario limitado.');
  if (!/^[a-z]{2}-[a-z]+-\d$/.test(region || '')) throw Error('No se pudo leer la región del proyecto.');
  const password = randomBytes(32).toString('base64url');
  setPassword(ref, `alter role ${rolApp} password '${scram(password)}'`);
  const urls = ['aws-0','aws-1','aws-2'].map(p => `postgresql://${rolApp}.${ref}:${password}@${p}-${region}.pooler.supabase.com:6543/postgres`);
  for (let intento = 0; intento < 4; intento++) {
    for (const url of urls) if (await probar(url)) { guardar(url); return { ref, host:new URL(url).hostname }; }
    await new Promise(ok => setTimeout(ok, 5000));
  }
  throw Error('La contraseña quedó fijada, pero ningún pooler la aceptó. Revisa en Supabase > Connect el host del Transaction pooler.');
}
function verificadorPorStdin(ref, sql) {
  try { execFileSync(process.execPath, command(['db','query','--linked','--project-ref',ref]), { ...options(), input:sql, stdio:['pipe','pipe','pipe'], timeout:60000 }); }
  catch { throw Error('No se pudo fijar la contraseña del usuario limitado.'); }
}
async function probarUrl(url) {
  const { default: postgres } = await import('postgres');
  const sql = postgres(url, { prepare:false, max:1, connect_timeout:10, ssl:'require', onnotice:()=>{} });
  try { const [r] = await sql`select current_user as u`; return r.u === rolApp; }
  catch { return false; }
  finally { await sql.end({ timeout:2 }).catch(()=>{}); }
}
function guardarUrl(url) {
  const file = resolve(root, '.local/appcmst/.env');
  let texto = '';
  try { texto = readFileSync(file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const lineas = texto.split(/\r?\n/).filter(l => l && !l.startsWith('COVADONGA_DATABASE_URL='));
  writeFileSync(file, [...lineas, 'COVADONGA_DATABASE_URL=' + url, ''].join('\n'), { mode:0o600 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw Error('Usa npm run db:check, db:migrate o db:acceso sin argumentos.');
    loadEnvFile(resolve(root,'.env'));
    if (process.argv[2] === 'acceso') {
      const r = await acceso(process.env);
      console.log(`Usuario limitado listo en ${r.host}. COVADONGA_DATABASE_URL quedó en .local/appcmst/.env: cópiala como Secret en Vercel.`);
    } else {
      const result = run(process.argv[2],process.env);
      console.log(`${result.project} (${result.ref}) · Migración Covadonga ${result.state}.`);
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
