import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { get } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { startServer } from '../server.mjs';
import { run, statement, inspection } from '../scripts/covadonga-db.mjs';
import { covadongaAPI } from '../lib/covadonga.mjs';
import { encuesta, cierre, tasas, analizar, motivos, edades, especialidades } from '../js/covadonga-datos.js';
import { filas, rutValido, validarFila } from '../js/covadonga-filas.js';
import { safePath } from '../scripts/ai/review-core.mjs';

const fixture = { cita:'TEST-23', tipo:'nsp', edad:'30–44', mes:'2027-01', especialidad:'Cardiología',
  motivo:'otro', otro:'Falla de transporte', recuperacion:'pendiente' };
export const config = { APPGRD_DB_PROJECT:'appcmst', APPGRD_DB_PREFIX:'appgrd_', APPGRD_DB_REF:'a'.repeat(20),
  COVADONGA_CITA_KEY:'a'.repeat(64), COVADONGA_DB:'cli' };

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
const cita = {hora:'08:10',nombre:'Abril Luna De Prueba',estado:'No asiste',rut:'12345678-5',telefono:'+56900000000'};
const registro = {...cita,dia:'2027-01-01',box:'A',especialidad:'Sin dato'};
test('texto de agenda con saltos, celdas, enlaces, dos teléfonos y estados',()=>{
  const nombre=cita.nombre;
  const tabla=`| 08:10 | &#x20;[**${nombre}**](https://example.test/#) 12345678-5<br> +56900000000 -  +56900000000 | | Dr. Ejemp&#x6c;o **Consulta** | [No asiste ](https://example.test/#) | No hay saldo |
| :--- | :--- | :- | :--- | :--- | :--- |
| 12:35 | **Otro Ejemplo** 12345678-5<br> +56900000001 / +56900000002 | | Dra. Ejemplo<br> Equipo<br>**Consulta** | Atendido | Saldada |`;
  assert.deepEqual(filas(tabla),[cita,{...cita,hora:'12:35',nombre:'Otro Ejemplo',estado:'Atendido',telefono:'+56900000001, +56900000002'}]);
  for(const texto of [
    '8:10 Abril Luna\nDe Prueba\n12.345.678-5\n+56 9 0000 0000\nNo asiste',
    `Hora\tPaciente\n08:10\t${nombre} 12345678-5\n+56900000000\tDra. Ejemplo\tNo asistió`,
    `<table><tr><td>08:10</td><td><a>${nombre}</a><br>12345678-5<br>+56900000000</td><td>Dr. Ejemplo<br>Consulta</td><td>No asiste</td></tr></table>`
  ])assert.deepEqual(filas(texto),[cita]);
  assert.deepEqual(filas('09:45 Otro Ejemplo | Anulada'),[{hora:'09:45',nombre:'Otro Ejemplo',estado:'Anulada',rut:'',telefono:''}]);
  assert.equal(rutValido('12.345.678-5'),true);
  assert.throws(()=>filas('09:45 Ejemplo\n'.repeat(101)));
  for(const bad of [{rut:'12345678-0'},{telefono:'111'},{dia:'2027-02-29'},{box:'x/'},{estado:'X'},{nombre:'<b>Nombre</b>'}]){
    assert.throws(()=>validarFila({...registro,...bad}));
  }
  // Se guardan todas las citas del día, y un paciente puede repetirse a la misma hora.
  assert.equal(validarFila({...registro,estado:'Atendido'}).estado,'Atendido');
  const [a,b]=[validarFila(registro),validarFila(registro)];
  assert.match(a.cita,/^AG-2027-01-01-A-0810-[A-Z2-9]{6}$/);assert.notEqual(a.cita,b.cita);
  for(const cita of [a.cita,'AG-2027-01-01-A-0810'])assert.equal(validarFila({...registro,cita}).cita,cita);
  for(const cita of ['AG-2027-01-01-B-0810-ABCDEF','AG-2027-01-01-A-0810-abcdef','X',7])assert.notEqual(validarFila({...registro,cita}).cita,cita);
});
test('el destino, los estados parciales, el pin, el perfil y la revisión de archivos fallan de forma cerrada',()=>{
  const project={name:'appcmst',id:config.APPGRD_DB_REF,status:'ACTIVE_HEALTHY'};
  let writes=0;
  const exec=(list,partial=false)=>args=>{
    if(args[0]==='projects')return list;
    assert.deepEqual(args.slice(0,5),['db','query','--linked','--project-ref',project.id]);
    if(args.includes('--file')) {assert.ok(args.at(-1).endsWith(writes?'002_agenda.sql':'001_encuesta.sql'));writes++;return;}
    return [writes ? {protegidas:2,funciones:1,version:'appgrd_covadonga_001',agenda:writes===2,sello:writes===2?'appgrd_covadonga_002':null}:{objetos:+partial,funciones:0}];
  };
  for(const list of [[],[project,project],[{...project,name:'other'}],[{...project,status:'PAUSED'}],[{...project,id:'b'.repeat(20)}]])assert.throws(()=>run('migrate',config,exec(list)));
  assert.throws(()=>run('migrate',{...config,APPGRD_DB_REF:''},exec([project])));
  assert.throws(()=>run('migrate',config,exec([project],true)));
  assert.equal(run('check',config,exec([project])).state,'pendiente');assert.equal(writes,0);
  for(let i=0;i<2;i++)assert.equal(run('migrate',config,exec([project])).state,'instalada');
  assert.equal(writes,2);assert.equal(safePath('supabase/.gitignore'),true);assert.equal(safePath('supabase/.env'),false);
});
test('PostgreSQL y API por HTTP con datos sintéticos, permisos, unicidad y totales',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls; create table public.otra(id int);');
  const original=await db.query(inspection);
  assert.equal(original.rows[0].objetos,0);
  await db.exec(readFileSync('supabase/covadonga/001_encuesta.sql','utf8'));
  assert.equal((await db.query(inspection)).rows[0].protegidas,2);
  assert.equal((await db.query(inspection)).rows[0].agenda,false);
  await db.exec(readFileSync('supabase/covadonga/002_agenda.sql','utf8'));
  assert.equal((await db.query(inspection)).rows[0].sello,'appgrd_covadonga_002');
  for(const role of ['anon','authenticated','service_role']){
    await db.exec('set role '+role);
    for(const query of ['select * from public.appgrd_covadonga_agenda','select * from public.appgrd_covadonga_encuestas','select * from public.appgrd_covadonga_meses',statement('panel')])await assert.rejects(db.query(query),/permission denied/);
    await db.exec('reset role');
  }
  const result=async sql=>(await db.query(sql)).rows[0].result;
  let calls=0;
  const server=await startServer(0,{env:config,usageFile:null,covadongaQuery:async(ref,sql)=>{
    calls++;assert.equal(ref,config.APPGRD_DB_REF);assert.ok(!sql.includes(fixture.cita));return result(sql);
  }});
  t.after(()=>new Promise(done=>server.close(done)));
  const origin='http://127.0.0.1:'+server.address().port;
  const send=(route,body,from=origin)=>fetch(origin+'/api/covadonga/'+route,{
    method:body?'POST':'GET',headers:{origin:from,'content-type':'application/json'},body:body&&JSON.stringify(body)});
  const fecha={dia:registro.dia};
  // Sin clave de recepción: otros sitios no pueden leer ni escribir citas, y la API
  // solo existe en el servidor local. Las rutas de sesión anteriores ya no existen.
  for(const [route,body] of [['agenda/dia',fecha],['agenda/guardar',{rows:[registro]}],['encuestas',fixture]])
    assert.equal((await send(route,body,'https://example.com')).status,403);
  const otroHost=await new Promise((done,fail)=>get(origin+'/api/covadonga/panel',{headers:{host:'otro.test'}},r=>{r.resume();done(r.statusCode);}).on('error',fail));
  assert.equal(otroHost,403);
  assert.equal(calls,0);
  for(const env of [{...config,HOST:'0.0.0.0'},{...config,VERCEL:'1'},{...config,COVADONGA_CITA_KEY:''}]){
    const api=covadongaAPI({env,json:()=>{},readJSON:async()=>({}),query:async()=>{throw Error('sin consulta');}});
    await assert.rejects(api({method:'GET'},{},'panel'),{status:503,code:'CONFIG'});
  }
  for(const route of ['entrar','salir'])assert.equal((await send(route,{password:'x'})).status,404);
  assert.equal(calls,0);
  assert.equal((await send('panel')).status,200);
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
  const id='AG-2027-01-01-A-0810', mismo={...registro,cita:id+'-ABCDEF'};
  for(const rows of [[],[mismo,mismo],[{...registro,rut:'111'}],[registro,{...registro,dia:'2027-01-02'}]])
    assert.equal((await send('agenda/guardar',{rows})).status,400);
  assert.equal((await send('agenda/dia',{dia:'2001-02-29'})).status,400);
  // Formato anterior sin sufijo, reintento con el mismo código y paciente repetido.
  assert.equal(await (await send('agenda/guardar',{rows:[{...registro,cita:id}]})).json(),1);
  assert.equal(await (await send('agenda/guardar',{rows:[{...registro,cita:id,nombre:'Otro Nombre'}]})).json(),0);
  assert.equal(await (await send('agenda/guardar',{rows:[{...registro,estado:'Atendido'}]})).json(),1);
  const raw=(await db.query('select * from public.appgrd_covadonga_agenda')).rows;
  assert.deepEqual(Object.keys(raw[0]).sort(),['cifrado','cita_hash','dia_hash']);
  assert.doesNotMatch(JSON.stringify(raw),/Abril|12345678-5|56900000000/);
  const delDia=async()=>(await (await send('agenda/dia',fecha)).json());
  const primero=await delDia();
  assert.equal(primero.length,2);
  assert.deepEqual(primero.find(r=>r.cita===id),{...registro,cita:id,hecha:false,tipo:null});
  assert.match(primero.find(r=>r.cita!==id).cita,/^AG-2027-01-01-A-0810-[A-Z2-9]{6}$/);
  assert.deepEqual(await (await send('agenda/dia',{dia:'2027-01-02'})).json(),[]);
  assert.equal((await send('encuestas',{...fixture,cita:id})).status,201);
  const conEncuesta=(await delDia()).find(r=>r.cita===id);
  assert.equal(conEncuesta.hecha,true);assert.equal(conEncuesta.tipo,fixture.tipo);
  assert.equal((await delDia()).filter(r=>r.hecha).length,1);
  assert.doesNotMatch(await (await send('panel')).text(),/Abril|12345678-5|56900000000|cifrado/);
  await db.exec("update public.appgrd_covadonga_agenda set cita_hash=repeat('0',64) where cita_hash=(select min(cita_hash) from public.appgrd_covadonga_agenda)");
  assert.equal((await send('agenda/dia',fecha)).status,503);
  for(const [i,motivo] of Object.keys(motivos).entries()) {
    const {cita,...data}=encuesta({...fixture,motivo,edad:edades[i%edades.length],especialidad:especialidades[i]});
    assert.equal(await result(statement('encuestas',{...data,cita_hash:String(i).padStart(64,'0')})),true);
  }
});
