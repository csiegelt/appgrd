import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workdir = resolve(root, '.local/appcmst/cli');
const migration = resolve(root, 'supabase/covadonga/001_encuesta.sql');
const agendaMigration = resolve(root, 'supabase/covadonga/002_agenda.sql');
export const inspection = `select
  to_regclass('public.appgrd_covadonga_agenda') is not null as agenda,
  (select obj_description(oid,'pg_class') from pg_class where relnamespace='public'::regnamespace
    and relname='appgrd_covadonga_agenda' and relkind='r' and relrowsecurity) as sello,
  (select count(*) from pg_class where relnamespace='public'::regnamespace and relname in
    ('appgrd_covadonga_encuestas','appgrd_covadonga_meses') and relkind='r' and relrowsecurity)::int as protegidas,
  (select count(*) from pg_class where relnamespace='public'::regnamespace and starts_with(relname,'appgrd_covadonga_'))::int as objetos,
  (select count(*) from pg_proc where pronamespace='public'::regnamespace and starts_with(proname,'appgrd_covadonga_'))::int as funciones,
  obj_description(to_regprocedure('public.appgrd_covadonga_panel()'),'pg_proc') as version`;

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
  const literal = Buffer.from(JSON.stringify(row)).toString('base64');
  const payload = "convert_from(decode('" + literal + "','base64'),'UTF8')::jsonb";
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
      'cita_hash',a.cita_hash,'cifrado',a.cifrado,'hecha',e.cita_hash is not null,'tipo',e.tipo))
    from public.appgrd_covadonga_agenda a left join public.appgrd_covadonga_encuestas e using(cita_hash)
    where a.dia_hash=(${payload}->>'dia_hash')),'[]'::jsonb),'historial',${historial}) as result`;
  // Consolidado: agregados de encuestas, citas por día (índices HMAC de los días pedidos) e historial.
  if(action==='resumen')return `select jsonb_build_object('panel',public.appgrd_covadonga_panel(),
    'citas',coalesce((select jsonb_object_agg(dia_hash,n) from (select dia_hash,count(*)::int as n
      from public.appgrd_covadonga_agenda where dia_hash in (select jsonb_array_elements_text(${payload}->'dias'))
      group by dia_hash) c),'{}'::jsonb),
    'historial',${historial}) as result`;
  const insert = action === 'encuestas'
    ? 'insert into public.appgrd_covadonga_encuestas select * from jsonb_populate_record(null::public.appgrd_covadonga_encuestas,' + payload + ') on conflict (cita_hash) do nothing'
    : action === 'meses'
    ? 'insert into public.appgrd_covadonga_meses as prev select * from jsonb_populate_record(null::public.appgrd_covadonga_meses,' + payload + ') on conflict (mes) do update set atendidas=excluded.atendidas,nsp=excluded.nsp,anuladas=excluded.anuladas where to_jsonb(prev) = (' + payload + " -> 'anterior')"
    : null;
  if (!insert) throw Error('Operación no admitida.');
  return 'with written as (' + insert + ' returning 1) select exists(select 1 from written) as result';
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
      if (row.agenda===true && row.sello==='appgrd_covadonga_002') return 'instalada';
      if (row.agenda===false && row.sello===null) return 'agenda pendiente';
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
    if (state !== 'instalada') throw Error('No se pudo verificar la instalación.');
  }
  return { project:project.name, ref:project.id, state };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw Error('Usa npm run db:check o npm run db:migrate sin argumentos.');
    loadEnvFile(resolve(root,'.env'));
    const result = run(process.argv[2],process.env);
    console.log(`${result.project} (${result.ref}) · Migración Covadonga ${result.state}.`);
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
