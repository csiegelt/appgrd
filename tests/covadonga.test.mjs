import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { startServer } from '../server.mjs';
import { run, statement, inspection } from '../scripts/covadonga-db.mjs';
import { encuesta, cierre, tasas, analizar, motivos, edades, especialidades } from '../js/covadonga-datos.js';
import { filas } from '../js/covadonga-agenda.js';
import { safePath } from '../scripts/ai/review-core.mjs';

const fixture = { cita:'TEST-23', tipo:'nsp', edad:'30–44', mes:'2027-01', especialidad:'Cardiología',
  motivo:'otro', otro:'Falla de transporte', recuperacion:'pendiente' };
export const config = { APPGRD_DB_PROJECT:'appcmst', APPGRD_DB_PREFIX:'appgrd_', APPGRD_DB_REF:'a'.repeat(20),
  COVADONGA_CITA_KEY:'a'.repeat(64), COVADONGA_PASSWORD:'equipo-de-prueba', COVADONGA_DB:'cli' };

test('solo permite las opciones documentadas, sin campos personales ni números en el detalle',()=>{
  assert.deepEqual(encuesta({...fixture,paciente:'Ficticio',rut:'data'}),fixture);
  for (const data of [{mes:'2026-13'},{cita:''},{motivo:'imaginar'},{motivo:'toString'},{motivo:'confirmo',tipo:'tardia'},
    {otro:'dato 123'},{otro:null},{edad:'-1'},{especialidad:'sin control'},{tipo:'atendida'},{recuperacion:'sí'}]) {
    assert.throws(()=>encuesta({...fixture,...data}));
  }
  assert.equal(encuesta({...fixture,motivo:'rechaza'}).otro,null);
  for(const v of ['','1.2','-1','3e2',null,[],true])assert.throws(()=>cierre({mes:'2027-02',nsp:v,anuladas:1,atendidas:1}));
});
test('tasas globales ponderadas y ausencia de denominador',()=>{
  const t=tasas([{atendidas:8,nsp:2,anuladas:2},{atendidas:82,nsp:8,anuladas:8}]);
  assert.equal(t.nspPct,10);assert.equal(t.combinada,2000/110);assert.equal(tasas([]).combinada,null);
});
test('Pareto ponderado, sin doble conteo de no respuesta, filtros, eventos por grupo y cupos verificados',()=>{
  const rows=['otro','agenda','no_contesta','rechaza','duplicada'].map((motivo,i)=>({...fixture,motivo,n:i+1,
    tipo:['nsp','tardia','posterior','nsp','anticipada'][i],recuperacion:i===0?'si':'pendiente'}));
  const a=analizar(rows);
  assert.equal(a.total,10);assert.equal(a.base,3);assert.equal(a.pareto[0].cantidad,2);assert.equal(a.pareto.at(-1).acumulado,100);
  assert.deepEqual(a.edades,[{nombre:fixture.edad,nsp:5,anuladas:5}]);
  assert.equal(a.especialidades[0].anuladas,5);assert.equal(a.verificados,1);assert.equal(a.recuperados,1);
  assert.equal(analizar(rows,{incluirSinRespuesta:true}).base,10);
  assert.equal(analizar(rows,{tipo:'anticipada'}).total,5);
  for(const f of [{mes:'2026-12'},{edad:'0–17'},{especialidad:'Pediatría'}]) assert.equal(analizar(rows,f).total,0);
});
test('agenda ficticia separa filas partidas y descarta líneas de números y columnas ajenas',()=>{
  assert.deepEqual(filas('08:10 Abril Luna\nDe Prueba\n1234567-1\n+56700000000\nNo asiste\n09:45 Otro Ejemplo | Atendido'),[
    {hora:'08:10',nombre:'Abril Luna De Prueba',estado:'No asiste'}, {hora:'09:45',nombre:'Otro Ejemplo',estado:'Atendido'}]);
});
test('el destino, los estados parciales, el pin, el perfil y la revisión de archivos fallan de forma cerrada',()=>{
  const project={name:'appcmst',id:config.APPGRD_DB_REF,status:'ACTIVE_HEALTHY'};
  let writes=0;
  const exec=(list,partial=false)=>args=>{
    if(args[0]==='projects')return list;
    assert.deepEqual(args.slice(0,5),['db','query','--linked','--project-ref',project.id]);
    if(args.includes('--file')) {writes++;return;}
    return [writes ? {protegidas:2,funciones:1,version:'appgrd_covadonga_001'}:{objetos:+partial,funciones:0}];
  };
  for(const list of [[],[project,project],[{...project,name:'other'}],[{...project,status:'PAUSED'}],[{...project,id:'b'.repeat(20)}]])assert.throws(()=>run('migrate',config,exec(list)));
  assert.throws(()=>run('migrate',{...config,APPGRD_DB_REF:''},exec([project])));
  assert.throws(()=>run('migrate',config,exec([project],true)));
  assert.equal(run('check',config,exec([project])).state,'pendiente');assert.equal(writes,0);
  for(let i=0;i<2;i++)assert.equal(run('migrate',config,exec([project])).state,'instalada');
  assert.equal(writes,1);assert.equal(safePath('supabase/.gitignore'),true);assert.equal(safePath('supabase/.env'),false);
});
test('PostgreSQL y API por HTTP con datos sintéticos, permisos, unicidad y totales',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls; create table public.otra(id int);');
  const original=await db.query(inspection);
  assert.equal(original.rows[0].objetos,0);
  await db.exec(readFileSync('supabase/covadonga/001_encuesta.sql','utf8'));
  assert.equal((await db.query(inspection)).rows[0].protegidas,2);
  for(const role of ['anon','authenticated','service_role']){
    await db.exec('set role '+role);
    for(const query of ['select * from public.appgrd_covadonga_encuestas','select * from public.appgrd_covadonga_meses',statement('panel')])await assert.rejects(db.query(query),/permission denied/);
    await db.exec('reset role');
  }
  const result=async sql=>(await db.query(sql)).rows[0].result;
  let calls=0;
  const server=await startServer(0,{env:config,usageFile:null,covadongaQuery:async(ref,sql)=>{
    calls++;assert.equal(ref,config.APPGRD_DB_REF);assert.ok(!sql.includes(fixture.cita));return result(sql);
  }});
  t.after(()=>new Promise(done=>server.close(done)));
  const origin='http://127.0.0.1:'+server.address().port;
  let cookie='';
  const send=(route,body,from=origin)=>fetch(origin+'/api/covadonga/'+route,{
    method:body?'POST':'GET',headers:{cookie,origin:from,'content-type':'application/json'},body:body&&JSON.stringify(body)});
  assert.equal((await send('panel')).status,401);
  assert.equal((await send('entrar',{password:'wrong'})).status,401);
  assert.equal((await send('entrar',{password:config.COVADONGA_PASSWORD},'https://example.com')).status,403);
  assert.equal(calls,0);
  const login=await send('entrar',{password:config.COVADONGA_PASSWORD});
  assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await send('encuestas',{...fixture,otro:'555'})).status,400);
  assert.equal((await send('encuestas',fixture)).status,201);
  assert.equal((await send('encuestas',{...fixture,cita:' test-23 '})).status,409);
  const anterior={mes:fixture.mes,atendidas:77,nsp:8,anuladas:5};
  assert.equal((await send('meses',anterior)).status,201);
  assert.equal((await send('meses',{...anterior,nsp:9})).status,409);
  assert.equal((await send('meses',{...anterior,nsp:9,anterior})).status,201);
  assert.equal((await send('meses',{...anterior,nsp:10,anterior})).status,409);
  const panel=await (await send('panel')).json();
  assert.equal(panel.meses.length,1);assert.equal(panel.meses[0].nsp,9);
  assert.equal(panel.encuestas[0].n,1);
  assert.ok(!JSON.stringify(panel).includes(fixture.otro)&&!('cita_hash' in panel.encuestas[0]));
  assert.equal((await send('salir',{})).status,200);assert.equal((await send('panel')).status,401);
  for(const [i,motivo] of Object.keys(motivos).entries()) {
    const {cita,...data}=encuesta({...fixture,motivo,edad:edades[i%edades.length],especialidad:especialidades[i]});
    assert.equal(await result(statement('encuestas',{...data,cita_hash:String(i).padStart(64,'0')})),true);
  }
});
