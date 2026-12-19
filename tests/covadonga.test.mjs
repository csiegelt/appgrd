import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { get } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { startServer } from '../server.mjs';
import { run, statement, inspection, scram, acceso, queryUrl, codigoCli } from '../scripts/covadonga-db.mjs';
import { covadongaAPI } from '../lib/covadonga.mjs';
import { encuesta, cierre, tasas, analizar, motivos, edades, especialidades, reincidencia, consolidar, hallazgos,
  itemCatalogo, editarCatalogo, catalogoInicial, prestacionesBase, configEncuesta, revisarPregunta, idsOrden, resumenRespuestas, opcionesSiNo,
  preguntasBase, tarifario, valorizar } from '../js/covadonga-datos.js';
import { filas, rutValido, validarFila, formatearRut, formatearFono } from '../js/covadonga-filas.js';
import { safePath } from '../scripts/ai/review-core.mjs';

const fixture = { cita:'TEST-23', tipo:'nsp', edad:'30–44', mes:'2027-01', especialidad:'Cardiología',
  motivo:'otro', otro:'Falla de transporte', recuperacion:'pendiente' };
export const config = { APPGRD_DB_PROJECT:'appcmst', APPGRD_DB_PREFIX:'appgrd_', APPGRD_DB_REF:'a'.repeat(20),
  COVADONGA_CITA_KEY:'a'.repeat(64), COVADONGA_DB:'cli' };

test('solo permite las opciones documentadas, sin campos personales ni números en el detalle',()=>{
  assert.deepEqual(encuesta({...fixture,paciente:'Ficticio',rut:'data'}),{...fixture,prestacion:null,valor:null,profesional:null,respuestas:{}});
  // Asistió: sin motivo, detalle ni recuperación. Prestación, valor en pesos y profesional opcionales.
  assert.deepEqual(encuesta({...fixture,tipo:'asistio',prestacion:' Consulta  general ',valor:'$ 25.000',profesional:' Dra.  Ana Ejemplo '}),
    {...fixture,tipo:'asistio',motivo:null,otro:null,recuperacion:null,prestacion:'Consulta general',valor:25000,profesional:'Dra. Ana Ejemplo',respuestas:{}});
  // Especialidades creadas en Configuración: se acepta cualquier nombre con formato válido.
  assert.equal(encuesta({...fixture,especialidad:'Broncopulmonar'}).especialidad,'Broncopulmonar');
  for(const data of [{profesional:'Dr. 123'},{profesional:7},{especialidad:'Especialidad 2'},{especialidad:'<b>'},{especialidad:7}])
    assert.throws(()=>encuesta({...fixture,...data}),JSON.stringify(data));
  assert.equal(encuesta({...fixture,prestacion:'Ecografía 4D',valor:0}).valor,0);
  for(const data of [{valor:'25000'},{prestacion:'x',valor:'1'},{prestacion:'Consulta',valor:'1,5'},{prestacion:'Consulta',valor:'123456789'},
    {prestacion:'correo@ejemplo.test'},{prestacion:'Consulta',valor:{}},{prestacion:7}])
    assert.throws(()=>encuesta({...fixture,...data}),JSON.stringify(data));
  for (const data of [{mes:'2026-13'},{cita:''},{motivo:'imaginar'},{motivo:'toString'},{motivo:'confirmo',tipo:'tardia'},
    {otro:'dato 123'},{otro:null},{edad:'-1'},{especialidad:'x'},{tipo:'atendida'},{recuperacion:'sí'}]) {
    assert.throws(()=>encuesta({...fixture,...data}));
  }
  assert.equal(encuesta({...fixture,motivo:'rechaza'}).otro,null);
  for(const v of ['','1.2','-1','3e2',null,[],true])assert.throws(()=>cierre({mes:'2027-02',nsp:v,anuladas:1,atendidas:1}));
});
test('configuración: nombres válidos, categoría, valor, especialidad existente, únicos y en uso',()=>{
  assert.deepEqual(itemCatalogo('prestaciones',{nombre:' Test  de marcha ',categoria:'examen',especialidad_id:'3',valor:'$ 35.000',activo:false}),
    {id:null,nombre:'Test de marcha',categoria:'examen',especialidad_id:3,valor:35000,activo:false});
  assert.deepEqual(itemCatalogo('especialidades',{id:4,nombre:'Broncopulmonar'}),{id:4,nombre:'Broncopulmonar',activo:true});
  assert.deepEqual(itemCatalogo('profesionales',{nombre:'Dra. Ana Ejemplo',especialidad_id:2}),{id:null,nombre:'Dra. Ana Ejemplo',especialidad_id:2,activo:true});
  for(const [tabla,d] of [['otra',{nombre:'Algo'}],['especialidades',{nombre:'Esp 2'}],['especialidades',{nombre:'x'}],['profesionales',{nombre:'Dra. Ana'}],
    ['profesionales',{nombre:'Dr. 7 Ejemplo',especialidad_id:1}],['prestaciones',{nombre:'Consulta',categoria:'otra'}],['prestaciones',{nombre:'Consulta',categoria:'consulta',valor:'1,5'}],
    ['prestaciones',{nombre:'correo@ejemplo.test',categoria:'consulta'}],['especialidades',{id:'0',nombre:'Válida'}],['especialidades',{id:-1,nombre:'Válida'}]])
    assert.throws(()=>itemCatalogo(tabla,d),JSON.stringify([tabla,d]));
  const c=catalogoInicial({'Electrocardiograma':20000},[['Dra. Ana Ejemplo','Cardiología']]);
  assert.equal(c.especialidades.length,especialidades.length-1);assert.equal(c.prestaciones.length,prestacionesBase.length);
  assert.deepEqual(c.prestaciones.find(p=>p.nombre==='Electrocardiograma'),{id:31,nombre:'Electrocardiograma',categoria:'examen',especialidad_id:1,valor:20000,activo:true});
  assert.equal(c.prestaciones.find(p=>p.nombre==='Control médico').especialidad_id,null);
  // Mismas reglas que la base: nombre único sin distinguir mayúsculas, especialidad existente y en uso.
  const nueva=editarCatalogo(c,'guardar','especialidades',{id:null,nombre:'Broncopulmonar',activo:true});
  assert.deepEqual(nueva.especialidades.at(-1),{id:c.especialidades.length+1,nombre:'Broncopulmonar',activo:true});
  assert.equal(c.especialidades.length,especialidades.length-1);
  for(const [accion,tabla,item,motivo] of [['guardar','especialidades',{id:null,nombre:'cardiología'},'duplicado'],
    ['guardar','profesionales',{id:null,nombre:'Dr. Otro Ejemplo',especialidad_id:999},'referencia'],
    ['guardar','prestaciones',{id:999,nombre:'Nueva',categoria:'examen',especialidad_id:null},'no_existe'],
    ['eliminar','especialidades',{id:1},'en_uso'],['eliminar','profesionales',{id:9},'no_existe']])
    assert.throws(()=>editarCatalogo(c,accion,tabla,item),e=>e.motivo===motivo&&e.status===(motivo==='no_existe'?404:409),motivo);
  const editada=editarCatalogo(c,'guardar','prestaciones',{...c.prestaciones[0],valor:18000});
  assert.equal(editada.prestaciones[0].valor,18000);assert.equal(c.prestaciones[0].valor,null);
  assert.equal(editarCatalogo(nueva,'eliminar','especialidades',{id:nueva.especialidades.at(-1).id}).especialidades.length,c.especialidades.length);
});
test('preguntas de la encuesta: base con opciones protegidas, adicionales, respuestas y cálculos con nombres vigentes',()=>{
  const c=catalogoInicial({},[],[{nombre:'¿Se envió recordatorio?',tipo:'si_no',aplica:'todas',obligatoria:true,opciones:opcionesSiNo.map(o=>({...o}))},
    {nombre:'Medio de contacto',tipo:'seleccion',aplica:'inasistencia',opciones:[{codigo:'o1',nombre:'Llamada',activo:true},{codigo:'o2',nombre:'Correo',activo:false}]},
    {nombre:'Días de anticipación',tipo:'numero',aplica:'asistio',opciones:[]},{nombre:'Comentario breve',tipo:'texto',aplica:'todas',opciones:[]}]);
  assert.deepEqual(c.preguntas.map(p=>[p.id,p.clave]),[[1,'edad'],[2,'motivo'],[3,null],[4,null],[5,null],[6,null]]);
  // Respuestas: opción válida (también inactiva), número entero y texto sin números; las que no aplican se descartan.
  const base={...fixture,motivo:'agenda'};
  assert.deepEqual(encuesta({...base,respuestas:{3:'si',4:'o2',5:'12',6:' Falta de  locomoción '}},c.preguntas).respuestas,{3:'si',4:'o2',6:'Falta de locomoción'});
  assert.deepEqual(encuesta({...base,tipo:'asistio',respuestas:{3:'no',4:'o1',5:'1.200'}},c.preguntas).respuestas,{3:'no',5:1200});
  for(const respuestas of [{},{3:'tal vez'},{3:'si',9:'x'},{3:'si',6:'Calle 123'},{3:'si',4:'o9'},[],'si',{3:'si',['__proto__']:'x'}])
    assert.throws(()=>encuesta({...base,respuestas},c.preguntas),JSON.stringify(respuestas));
  assert.throws(()=>encuesta({...base,tipo:'asistio',respuestas:{3:'si',5:'-1'}},c.preguntas));
  // Sin preguntas adicionales configuradas no se aceptan respuestas.
  assert.throws(()=>encuesta({...base,respuestas:{3:'si'}}));
  assert.deepEqual(encuesta(base).respuestas,{});
  // Motivo base: texto y opciones editables; tipo, destino, obligatoriedad y estado se conservan; las opciones nuevas reciben código.
  const item=itemCatalogo('preguntas',{id:2,nombre:'Motivo de la inasistencia',tipo:'seleccion',aplica:'todas',activo:false,
    opciones:[...c.preguntas[1].opciones.map(o=>o.codigo==='agenda'?{...o,nombre:'Cambio de agenda del centro'}:o),{nombre:'Clima',ayuda:'Lluvia o calor extremo',accion:'Reagenda con anticipación.'}]});
  const motivo=revisarPregunta(c.preguntas,item);
  assert.deepEqual([motivo.aplica,motivo.obligatoria,motivo.activo,motivo.tipo,motivo.orden],['inasistencia',true,true,'seleccion',2]);
  assert.deepEqual(motivo.opciones.at(-1),{codigo:'o1',nombre:'Clima',ayuda:'Lluvia o calor extremo',accion:'Reagenda con anticipación.',activo:true});
  const conMotivo=editarCatalogo(c,'guardar','preguntas',item), cfg=configEncuesta(conMotivo.preguntas);
  assert.equal(cfg.nombreMotivo('agenda'),'Cambio de agenda del centro');
  assert.equal(encuesta({...fixture,motivo:'o1',respuestas:{3:'si'}},conMotivo.preguntas).motivo,'o1');
  assert.throws(()=>encuesta({...fixture,motivo:'o1'}));
  // Las opciones protegidas no se quitan y «Sin dato» queda activa; las demás sí, si no tienen encuestas.
  assert.throws(()=>editarCatalogo(c,'guardar','preguntas',{...item,opciones:item.opciones.filter(o=>o.codigo!=='otro')}),e=>e.motivo==='protegida'&&e.status===409);
  const edad=c.preguntas[0];
  assert.throws(()=>editarCatalogo(c,'guardar','preguntas',itemCatalogo('preguntas',{...edad,opciones:edad.opciones.map(o=>({...o,activo:o.codigo!=='Sin dato'}))})),e=>e.motivo==='protegida');
  const sinFonasa={...item,opciones:item.opciones.filter(o=>o.codigo!=='fonasa')};
  assert.equal(editarCatalogo(c,'guardar','preguntas',sinFonasa).preguntas[1].opciones.some(o=>o.codigo==='fonasa'),false);
  assert.throws(()=>editarCatalogo(c,'guardar','preguntas',sinFonasa,p=>new Set(p.clave==='motivo'?['fonasa']:[])),e=>e.motivo==='opcion_en_uso');
  // Adicionales: nombre único; base no eliminable; con respuestas no se eliminan ni cambian de tipo; orden.
  const nueva=itemCatalogo('preguntas',{nombre:'¿Confirmó por WhatsApp?',tipo:'si_no',aplica:'inasistencia'});
  assert.deepEqual(nueva.opciones.map(o=>o.codigo),['si','no']);
  const conNueva=editarCatalogo(c,'guardar','preguntas',nueva);
  assert.deepEqual(conNueva.preguntas.at(-1),{...nueva,id:7,clave:null,orden:5});
  for(const [accion,it,falla] of [['guardar',{...nueva,nombre:'¿confirmó por whatsapp?'},'duplicado'],['eliminar',{id:2},'base'],['eliminar',{id:99},'no_existe'],['guardar',{...nueva,id:99},'no_existe']])
    assert.throws(()=>editarCatalogo(conNueva,accion,'preguntas',it),e=>e.motivo===falla,falla);
  const usada=p=>new Set(p.id===3?['si']:[]);
  assert.throws(()=>editarCatalogo(conNueva,'eliminar','preguntas',{id:3},usada),e=>e.motivo==='con_respuestas');
  assert.throws(()=>editarCatalogo(conNueva,'guardar','preguntas',itemCatalogo('preguntas',{...conNueva.preguntas[2],tipo:'texto'}),usada),e=>e.motivo==='tipo_en_uso');
  assert.equal(editarCatalogo(conNueva,'eliminar','preguntas',{id:7}).preguntas.length,6);
  assert.deepEqual(configEncuesta(editarCatalogo(conNueva,'ordenar','preguntas',{ids:idsOrden([7,6,5,4,3])}).preguntas).adicionales.map(p=>p.id),[7,6,5,4,3]);
  assert.throws(()=>editarCatalogo(conNueva,'ordenar','preguntas',{ids:[1,3]}),e=>e.motivo==='no_existe');
  for(const ids of [[],[3,3],['x'],Array(61).fill(1)])assert.throws(()=>idsOrden(ids));
  for(const d of [{nombre:'¿?',tipo:'si_no',aplica:'todas'},{nombre:'Pregunta válida',tipo:'otro',aplica:'todas'},{nombre:'Pregunta válida',tipo:'si_no',aplica:'nunca'},
    {nombre:'Pregunta válida',tipo:'seleccion',aplica:'todas',opciones:[{nombre:'Una'}]},{nombre:'Pregunta válida',tipo:'seleccion',aplica:'todas',opciones:[{nombre:'Una'},{nombre:'una'}]},
    {nombre:'Pregunta válida',tipo:'seleccion',aplica:'todas',opciones:[{nombre:'Una',activo:false},{nombre:'Dos',activo:false}]},{nombre:'Pregunta válida',tipo:'si_no',aplica:'todas',ayuda:'correo@ejemplo.test'}])
    assert.throws(()=>itemCatalogo('preguntas',d),JSON.stringify(d));
  // Los cálculos usan los nombres vigentes, el orden de edad configurado y la acción sugerida.
  const rows=[{...fixture,motivo:'agenda',n:3},{...fixture,motivo:'o1',edad:'0–17',n:2}];
  const a=analizar(rows,{},cfg);
  assert.deepEqual(a.pareto.map(p=>[p.nombre,p.cantidad]),[['Cambio de agenda del centro',3],['Clima',2]]);
  assert.deepEqual(a.edades.map(e=>e.nombre),['0–17','30–44']);
  assert.match(hallazgos(consolidar(rows,[],[],cfg)[0]).join(' '),/«Cambio de agenda del centro».*Reduce los cambios y bloqueos/);
  // Respuestas del mes: por opción con sus faltas, promedios y texto solo contado.
  const filas=[{mes:'2027-01',tipo:'nsp',pregunta:'3',valor:'si',n:2},{mes:'2027-01',tipo:'asistio',pregunta:'3',valor:'si',n:5},{mes:'2027-01',tipo:'nsp',pregunta:'3',valor:'no',n:4},
    {mes:'2027-01',tipo:'asistio',pregunta:'5',valor:10,n:2},{mes:'2027-01',tipo:'asistio',pregunta:'5',valor:4,n:1},{mes:'2027-01',tipo:'nsp',pregunta:'6',valor:null,n:3},
    {mes:'2027-02',tipo:'nsp',pregunta:'3',valor:'si',n:9}];
  const [recordatorio,medio,dias,comentario]=resumenRespuestas(filas,'2027-01',configEncuesta(c.preguntas));
  assert.deepEqual(recordatorio.opciones.map(o=>[o.nombre,o.n,o.faltas]),[['Sí',7,2],['No',4,4]]);
  assert.deepEqual([medio.n,medio.opciones.map(o=>o.nombre)],[0,['Llamada']]);
  assert.deepEqual([dias.n,dias.promedio,dias.promedioAsistio,dias.promedioFaltas,dias.minimo,dias.maximo],[3,8,8,null,4,10]);
  assert.deepEqual([comentario.n,comentario.faltas,comentario.opciones],[3,3,undefined]);
});
test('conexión cerrada por el pooler: se abre otra y se reintenta una sola vez; los errores de la consulta no se repiten',async()=>{
  const cliente=(falla,cuenta)=>{const c={cerrado:false,unsafe:async()=>{cuenta.n++;if(falla)throw Object.assign(Error(falla.mensaje),{code:falla.code});return [{result:true}];},end:async()=>{c.cerrado=true;}};return c;};
  for(const code of ['CONNECTION_CLOSED','ECONNRESET','08006','57P01','XX000','53300']){
    const creados=[], cuenta={n:0};
    assert.equal(await queryUrl('postgres://prueba-'+code,'select 1',async()=>{const c=cliente(creados.length?null:{mensaje:'cerrada',code},cuenta);creados.push(c);return c;}),true,code);
    assert.deepEqual([creados.length,cuenta.n,creados[0].cerrado],[2,2,true],code);
  }
  for(const [code,veces] of [['23514',1],['42501',1],['ECONNRESET',2]]){
    const cuenta={n:0};
    await assert.rejects(queryUrl('postgres://error-'+code,'select 1',async()=>cliente({mensaje:'falla '+code,code},cuenta)),new RegExp('falla '+code));
    assert.equal(cuenta.n,veces,code);
  }
  // La conexión que funciona se reutiliza en la consulta siguiente.
  let creados=0;const cuenta={n:0};
  const crear=async()=>{creados++;return cliente(null,cuenta);};
  await queryUrl('postgres://reutiliza','select 1',crear);await queryUrl('postgres://reutiliza','select 1',crear);
  assert.deepEqual([creados,cuenta.n],[1,2]);
});
test('valor no percibido: registrado en la encuesta o estimado con Configuración y lo cobrado en «Asistió»',()=>{
  const catalogo={especialidades:[{id:1,nombre:'Cardiología'},{id:2,nombre:'Medicina general'},{id:3,nombre:'Sin dato'}],prestaciones:[
    {nombre:'Consulta cardiología',categoria:'consulta',especialidad_id:1,valor:30000,activo:true},
    {nombre:'Consulta medicina general',categoria:'consulta',especialidad_id:2,valor:null,activo:true},
    {nombre:'Control médico',categoria:'consulta',especialidad_id:null,valor:20000,activo:true},
    {nombre:'Holter',categoria:'examen',especialidad_id:1,valor:null,activo:true},
    {nombre:'Ecografía',categoria:'examen',especialidad_id:null,valor:45000,activo:true}]};
  const asistio=[{mes:'2027-06',tipo:'asistio',especialidad:'Cardiología',prestacion:'Holter',categoria:'examen',n:1,valor:70000,con_valor:1},
    {mes:'2027-06',tipo:'asistio',especialidad:'Traumatología',prestacion:'Consulta traumatología',categoria:'consulta',n:3,valor:50000,con_valor:2}];
  const tarifa=tarifario(catalogo,asistio), falta=(especialidad,prestacion=null)=>tarifa({tipo:'nsp',especialidad,prestacion});
  // Con prestación: valor en Configuración, si no, lo cobrado en «Asistió»; sin referencia se pide configurarla.
  assert.deepEqual([falta('Cardiología','ecografía'),falta('Cardiología','Holter'),falta('Cardiología','Resonancia')],
    [{valor:45000,configurar:[]},{valor:70000,configurar:[]},{valor:null,configurar:['Resonancia']}]);
  // Sin prestación: consulta de la especialidad, lo cobrado en sus consultas o las consultas para todas las especialidades.
  assert.deepEqual(['Cardiología','Traumatología','Medicina general','Sin dato'].map(e=>falta(e).valor),[30000,25000,20000,20000]);
  const sinGeneral=tarifario({...catalogo,prestaciones:catalogo.prestaciones.map(p=>p.nombre==='Control médico'?{...p,valor:null}:p)},[]);
  assert.deepEqual(['Medicina general','Sin dato'].map(e=>sinGeneral({tipo:'nsp',especialidad:e,prestacion:null})),
    [{valor:null,configurar:['Consulta medicina general']},{valor:null,configurar:['Control médico']}]);
  // Las faltas recuperadas, las anulaciones anticipadas y «Asistió» no se valorizan.
  const filas=[...asistio,
    {mes:'2027-06',tipo:'nsp',especialidad:'Cardiología',prestacion:'Consulta cardiología',categoria:'consulta',recuperacion:'no',n:3,valor:28000,con_valor:1},
    {mes:'2027-06',tipo:'tardia',especialidad:'Medicina general',prestacion:null,categoria:null,recuperacion:'pendiente',n:2,valor:null,con_valor:0},
    {mes:'2027-06',tipo:'nsp',especialidad:'Cardiología',prestacion:'Holter',categoria:'examen',recuperacion:'si',n:4,valor:null,con_valor:0},
    {mes:'2027-06',tipo:'anticipada',especialidad:'Cardiología',prestacion:'Holter',categoria:'examen',recuperacion:'pendiente',n:5,valor:null,con_valor:0}];
  assert.deepEqual(valorizar(filas,tarifa),{registrado:28000,estimado:2*30000+2*20000,sinValor:0,total:128000,configurar:[]});
  assert.deepEqual(valorizar(filas),{registrado:28000,estimado:0,sinValor:4,total:28000,configurar:[]});
  const [junio]=consolidar(filas,[{mes:'2027-06',n:20}],[],undefined,tarifa);
  assert.deepEqual([junio.valorPerdido,junio.valorRegistrado,junio.valorEstimado,junio.sinValor,junio.asistencias,junio.sinEncuesta],[128000,28000,100000,0,4,2]);
  assert.deepEqual(junio.prestaciones.map(p=>[p.nombre,p.valorPerdido,p.estimado]),
    [['Consulta cardiología',88000,true],['Holter',0,false],['Consulta traumatología',0,false],['Sin prestación',40000,true]]);
  for(const k of ['prestaciones','categorias','profesionales'])
    assert.deepEqual(['asistio','faltas','valorPerdido'].map(c=>junio[k].reduce((n,p)=>n+p[c],0)),[junio.asistencias,junio.faltas,junio.valorPerdido],k);
  assert.match(hallazgos(junio).join(' '),/se dejó de percibir \$128\.000 \(\$28\.000 registrado y \$100\.000 estimado\); la mayor parte en «Consulta cardiología» \(\$88\.000\)\./);
  // En Indicadores, el mismo valor con los filtros.
  const a=analizar(filas,{especialidad:'Cardiología'},undefined,tarifa);
  assert.deepEqual([a.total,a.encuestas,a.asistio,a.valorPerdido,a.valorEstimado],[7,13,1,88000,60000]);
  assert.deepEqual(a.especialidades,[{nombre:'Cardiología',nsp:7,anuladas:0,valor:88000,estimado:true}]);
  // Sin referencia: se indica qué valor agregar en Configuración.
  const [sinValor]=consolidar(filas.filter(r=>r.especialidad==='Medicina general').concat({mes:'2027-06',tipo:'nsp',especialidad:'Sin dato',prestacion:null,
    recuperacion:'no',n:1,valor:null,con_valor:0}),[],[],undefined,sinGeneral);
  assert.deepEqual([sinValor.valorPerdido,sinValor.sinValor],[0,3]);
  assert.match(hallazgos(sinValor).join(' '),/3 faltas no tienen valor de referencia: no se puede estimar lo que se dejó de percibir\. Agrega el valor de «Consulta medicina general» y «Control médico» en Configuración › Prestaciones para estimarlas\./);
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
  assert.deepEqual(a.edades,[{nombre:fixture.edad,nsp:5,anuladas:5,valor:0,estimado:false}]);
  // Todas las encuestas con los filtros (incluida la anulación anticipada), además de las faltas.
  assert.deepEqual([a.encuestas,a.asistio,a.sinValor],[15,0,9]);
  assert.equal(a.especialidades[0].anuladas,5);assert.equal(a.verificados,1);assert.equal(a.recuperados,1);
  assert.equal(analizar(rows,{incluirSinRespuesta:true}).base,10);
  assert.equal(analizar(rows,{tipo:'anticipada'}).total,5);
  for(const f of [{mes:'2026-12'},{edad:'0–17'},{especialidad:'Pediatría'}]) assert.equal(analizar(rows,f).total,0);
});
test('consolidado mensual automático y reincidencia por paciente',()=>{
  const eventos=[{p:1,mes:'2027-01',tipo:'nsp'},{p:1,mes:'2027-02',tipo:'tardia'},{p:2,mes:'2027-02',tipo:'nsp'},
    {p:2,mes:'2027-02',tipo:'anticipada'},{p:3,mes:'2027-02',tipo:'nsp'},{p:3,mes:'2027-02',tipo:'nsp'},{p:2,mes:'2027-02',tipo:'asistio'}];
  assert.deepEqual(reincidencia(eventos,'2027-02'),{pacientes:3,reincidentes:2,pct:200/3,eventos:4,concentracion:75,maximo:2});
  assert.equal(reincidencia(eventos,'2027-01').reincidentes,0);
  assert.equal(reincidencia([]).pct,null);
  const rows=[{...fixture,mes:'2027-02',motivo:'agenda',n:3,recuperacion:'si'},{...fixture,mes:'2027-02',tipo:'tardia',motivo:'no_contesta',n:1},
    {...fixture,mes:'2027-02',tipo:'anticipada',motivo:'duplicada',n:4},{...fixture,mes:'2027-01',n:2}];
  const [enero,febrero]=consolidar(rows,[{mes:'2027-02',n:40},{mes:'2027-03',n:0}],eventos);
  assert.deepEqual({...febrero,motivo:febrero.motivo.id},{mes:'2027-02',agendadas:40,completa:true,atendidas:32,nsp:3,tardias:1,anticipadas:4,faltas:4,
    recuperados:3,verificados:3,perdidos:1,recuperadosPct:75,contacto:75,nspPct:300/35,combinada:400/36,motivo:'agenda',
    pacientes:3,reincidentes:2,reincidenciaPct:200/3,concentracion:75,asistencias:0,sinEncuesta:32,valorPerdido:0,valorRegistrado:0,valorEstimado:0,
    sinValor:1,configurar:[],valorAtendido:0,
    // Sin prestación ni profesional: su propia fila, para que los totales de las tablas cuadren con las tarjetas.
    prestaciones:[{nombre:'Sin prestación',sin:true,asistio:0,faltas:4,valorAtendido:0,valorPerdido:0,estimado:false,categoria:null}],
    categorias:[{nombre:'Sin prestación',sin:true,asistio:0,faltas:4,valorAtendido:0,valorPerdido:0,estimado:false}],
    profesionales:[{nombre:'Sin profesional',sin:true,asistio:0,faltas:4,valorAtendido:0,valorPerdido:0,estimado:false}]});
  // Asistencias y valor por prestación: perdido = faltas cuyo cupo no se recuperó.
  const ana='Dra. Ana Ejemplo', pablo='Dr. Pablo Prueba';
  const conValor=[{mes:'2027-04',tipo:'asistio',motivo:null,recuperacion:null,prestacion:'Consulta',categoria:'consulta',profesional:ana,n:5,valor:100000,con_valor:5},
    {mes:'2027-04',tipo:'nsp',motivo:'agenda',recuperacion:'no',prestacion:'Consulta',categoria:'consulta',profesional:ana,n:2,valor:40000,con_valor:2},
    {mes:'2027-04',tipo:'tardia',motivo:'agenda',recuperacion:'si',prestacion:'Ecografía',categoria:'examen',profesional:pablo,n:1,valor:50000,con_valor:1},
    {mes:'2027-04',tipo:'nsp',motivo:'otro',recuperacion:'pendiente',prestacion:null,categoria:null,profesional:null,n:1,valor:null,con_valor:0},
    {mes:'2027-04',tipo:'anticipada',motivo:'agenda',recuperacion:'pendiente',prestacion:'Ecografía',categoria:'examen',profesional:pablo,n:3,valor:150000,con_valor:3}];
  const [abril]=consolidar(conValor,[{mes:'2027-04',n:12}],[]);
  assert.deepEqual([abril.asistencias,abril.faltas,abril.atendidas,abril.valorPerdido,abril.valorAtendido,abril.sinValor,abril.completa],[5,4,5,40000,100000,1,true]);
  const g=(nombre,asistio,faltas,valorAtendido,valorPerdido,extra={})=>({nombre,sin:false,asistio,faltas,valorAtendido,valorPerdido,estimado:false,...extra});
  assert.deepEqual(abril.prestaciones,[g('Consulta',5,2,100000,40000,{categoria:'consulta'}),g('Ecografía',0,1,0,0,{categoria:'examen'}),
    g('Sin prestación',0,1,0,0,{sin:true,categoria:null})]);
  // Por categoría (en su orden) y por profesional; la anulación anticipada no entra y la falta sin prestación va al final.
  assert.deepEqual(abril.categorias,[g('Consulta',5,2,100000,40000),g('Examen',0,1,0,0),g('Sin prestación',0,1,0,0,{sin:true})]);
  assert.deepEqual(abril.profesionales,[g(ana,5,2,100000,40000),g(pablo,0,1,0,0),g('Sin profesional',0,1,0,0,{sin:true})]);
  // Las filas de cada tabla suman lo mismo que las tarjetas del mes.
  for(const k of ['prestaciones','categorias','profesionales'])
    assert.deepEqual(['asistio','faltas','valorPerdido'].map(c=>abril[k].reduce((n,p)=>n+p[c],0)),[abril.asistencias,abril.faltas,abril.valorPerdido],k);
  const [mayo]=consolidar([...conValor.map(r=>({...r,mes:'2027-05'})),{mes:'2027-05',tipo:'nsp',motivo:'agenda',recuperacion:'no',prestacion:'Holter',categoria:'examen',n:1,valor:60000,con_valor:1}],[],[]);
  assert.match(hallazgos(mayo).join(' '),/Por categoría, «Examen» concentra el 60,0 % del valor no percibido./);
  assert.equal(analizar(conValor).total,4);
  assert.match(hallazgos(abril).join(' '),/Por las faltas sin recuperar se dejó de percibir \$40\.000; la mayor parte en «Consulta» \(\$40\.000\)\. 1 falta no tiene valor de referencia\./);
  // Sin agenda cargada no hay denominador: las tasas quedan vacías y se pide cargarla.
  assert.equal(enero.completa,false);assert.equal(enero.combinada,null);assert.equal(enero.atendidas,null);
  assert.match(hallazgos(enero).join(' '),/No hay agenda cargada/);
  assert.match(hallazgos(febrero,enero).join(' '),/dentro de la meta.*Cambio de agenda.*2 pacientes reinciden.*75,0 %/);
});
test('acceso publicado: contraseña aleatoria enviada como verificador y pooler que la acepta',async()=>{
  const project={name:'appcmst',id:config.APPGRD_DB_REF,status:'ACTIVE_HEALTHY',region:'sa-east-1'};
  const instalada=args=>args[0]==='projects'?[project]:[{protegidas:2,funciones:1,version:'appgrd_covadonga_001',agenda:true,sello:'appgrd_covadonga_002',politicas:13,rol:true,asistencia:'appgrd_covadonga_004',configuracion:'appgrd_covadonga_005',preguntas:'appgrd_covadonga_006'}];
  let sql='', guardada='';
  const r=await acceso(config,{execute:instalada,setPassword:(ref,s)=>{assert.equal(ref,project.id);sql=s;},
    probar:async url=>url.includes('@aws-1-'),guardar:url=>{guardada=url;}});
  assert.equal(r.host,'aws-1-sa-east-1.pooler.supabase.com');
  const clave=new URL(guardada).password;
  assert.match(clave,/^[A-Za-z0-9_-]{43}$/);
  assert.match(sql,/^alter role appgrd_covadonga_app password 'SCRAM-SHA-256\$4096:[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+'$/);
  assert.ok(!sql.includes(clave));
  // La URL guardada es exactamente la que acepta la app publicada.
  const env={...config,COVADONGA_DB:'url',VERCEL:'1',COVADONGA_DATABASE_URL:guardada,COVADONGA_PASSWORD:'clave de prueba 2027'};
  await assert.rejects(covadongaAPI({env,json:()=>{},readJSON:async()=>({}),query:async()=>{throw Error('no');}})({method:'GET',headers:{}},{},'panel','https://app.example.test'),{status:401,code:'LOGIN'});
  await assert.rejects(acceso(config,{execute:args=>args[0]==='projects'?[project]:[{protegidas:2,funciones:1,version:'appgrd_covadonga_001',agenda:true,sello:'appgrd_covadonga_002',politicas:0,asistencia:'',configuracion:'',preguntas:''}]}),/db:migrate/);
});
test('app publicada: clave de recepción, sesión firmada y variables faltantes sin valores',async()=>{
  const url='postgresql://appgrd_covadonga_app.'+config.APPGRD_DB_REF+':'+'x'.repeat(43)+'@aws-1-sa-east-1.pooler.supabase.com:6543/postgres';
  const env={...config,COVADONGA_DB:'url',VERCEL:'1',COVADONGA_DATABASE_URL:url,COVADONGA_PASSWORD:'clave de prueba 2027'};
  const origen='https://app.example.test';
  let consultas=0, enviado;
  const respuesta=()=>({headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v;}});
  const crear=(e=env)=>covadongaAPI({env:e,json:(res,status,data)=>{enviado={status,data,cookie:res.headers?.['set-cookie']};},readJSON:async req=>req.body,
    query:async()=>{consultas++;return {panel:{encuestas:[],meses:[]},catalogo:{especialidades:[],profesionales:[],prestaciones:[],preguntas:[]},respuestas:[],citas:{},historial:[]};}});
  const api=crear();
  const llamar=(route,{method='GET',body,cookie,desde=origen,app=api}={})=>app({method,body,headers:cookie?{cookie}:{}},respuesta(),route,desde).then(()=>enviado);
  await assert.rejects(llamar('panel'),{status:401,code:'LOGIN'});
  await assert.rejects(llamar('entrar',{method:'POST',body:{clave:'otra clave cualquiera'}}),{status:401,code:'LOGIN'});
  await assert.rejects(llamar('entrar',{method:'POST',body:{}}),{status:401});
  assert.equal(consultas,0);
  const ok=await llamar('entrar',{method:'POST',body:{clave:env.COVADONGA_PASSWORD}});
  assert.equal(ok.status,200);
  assert.match(ok.cookie,/^covadonga=[\w-]+\.[\w-]+; HttpOnly; Secure; SameSite=Strict; Path=\/api\/covadonga; Max-Age=28800$/);
  const token=ok.cookie.split(';')[0];
  assert.equal((await llamar('panel',{cookie:token})).status,200);
  assert.equal(consultas,1);
  // Firma alterada, contenido cambiado, otra dirección u otra clave: la sesión no vale.
  const [v,s]=token.slice(10).split('.');
  const falso=Buffer.from(JSON.stringify({exp:Date.now()+1000,aud:origen})).toString('base64url');
  for(const cookie of ['covadonga='+v+'.'+(s.startsWith('A')?'B':'A')+s.slice(1),'covadonga='+falso+'.'+s,'covadonga='+v])
    await assert.rejects(llamar('panel',{cookie}),{status:401});
  await assert.rejects(llamar('panel',{cookie:token,desde:'https://otra.example.test'}),{status:401});
  await assert.rejects(llamar('panel',{cookie:token,app:crear({...env,COVADONGA_PASSWORD:'clave nueva de prueba'})}),{status:401});
  assert.equal(consultas,1);
  assert.match((await llamar('salir',{method:'POST',body:{}})).cookie,/^covadonga=; .*Max-Age=0$/);
  // Configuración incompleta en Vercel: indica el nombre de la variable, nunca su valor.
  for(const [cambio,falta] of [[{COVADONGA_DATABASE_URL:url.replace('appgrd_covadonga_app.','postgres.')},/COVADONGA_DATABASE_URL/],
    [{COVADONGA_DATABASE_URL:url.replace(':6543',':5432')},/COVADONGA_DATABASE_URL/],[{COVADONGA_PASSWORD:'corta'},/COVADONGA_PASSWORD/],
    [{APPGRD_DB_REF:'b'.repeat(20)},/COVADONGA_DATABASE_URL/],[{COVADONGA_CITA_KEY:''},/COVADONGA_CITA_KEY/],[{APPGRD_DB_PROJECT:''},/APPGRD_DB_PROJECT=appcmst/]]){
    await assert.rejects(llamar('panel',{app:crear({...env,...cambio})}),e=>e.status===503&&e.code==='CONFIG'&&falta.test(e.message)&&
      !e.message.includes('x'.repeat(43))&&!e.message.includes('clave de prueba')&&!e.message.includes(config.APPGRD_DB_REF));
  }
  assert.equal(consultas,1);
  // Valores pegados con espacios, comillas o la línea completa del .env también sirven.
  const pegado=crear({...env,APPGRD_DB_REF:' APPGRD_DB_REF='+config.APPGRD_DB_REF+'\n',COVADONGA_DB:'"url" ',COVADONGA_DATABASE_URL:"'"+url+"'"});
  await assert.rejects(llamar('panel',{app:pegado}),{status:401,code:'LOGIN'});
  await assert.rejects(llamar('panel',{app:crear({...env,APPGRD_DB_REF:'ab cd'})}),
    e=>/APPGRD_DB_REF \(20 letras minúsculas; hoy tiene 5 caracteres, con espacios; también puedes borrarla\)/.test(e.message));
  // Sin APPGRD_DB_REF ni COVADONGA_DB (vacías en el panel): la referencia sale de la URL y el modo se deduce.
  for(const vacias of [{APPGRD_DB_REF:'',COVADONGA_DB:''},{APPGRD_DB_REF:undefined,COVADONGA_DB:'cli'}])
    await assert.rejects(llamar('panel',{app:crear({...env,...vacias})}),{status:401,code:'LOGIN'});
  // Fuera de Vercel la referencia nunca se deduce: el modo local sigue exigiendo APPGRD_DB_REF.
  await assert.rejects(covadongaAPI({env:{...config,APPGRD_DB_REF:'',COVADONGA_DATABASE_URL:url},json:()=>{},readJSON:async()=>({}),query:async()=>{throw Error('no');}})({method:'GET',headers:{}},{},'panel'),{status:503,code:'CONFIG'});
});
const cita = {hora:'08:10',nombre:'Abril Luna De Prueba',estado:'No asiste',rut:'12345678-5',telefono:'+56900000000'};
const registro = {...cita,dia:'2027-01-01',box:'A',especialidad:'Sin dato'};
test('código del error de la CLI de Supabase sin su texto',()=>{
  assert.equal(codigoCli({code:1},'Initialising login role...\nunexpected status 400: {"message":"Failed to run sql query: ERROR:  23502: null value in column \\"edad\\" (Paciente)\\n"}'),'23502');
  assert.equal(codigoCli({code:1},'ERROR:  22012: division by zero'),'22012');
  assert.equal(codigoCli({killed:true,signal:'SIGTERM'},''),'TIEMPO');
  assert.equal(codigoCli({code:1},'sin conexión'),'CLI');
});
test('aviso de Supabase con la operación y el código del error, nunca con el texto de la base',async()=>{
  const url='postgresql://appgrd_covadonga_app.'+config.APPGRD_DB_REF+':'+'x'.repeat(43)+'@aws-1-sa-east-1.pooler.supabase.com:6543/postgres';
  const env={...config,COVADONGA_DB:'url',VERCEL:'1',COVADONGA_DATABASE_URL:url,COVADONGA_PASSWORD:'clave de prueba 2027'};
  const origen='https://app.example.test', respuesta=()=>({headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v;}});
  let enviado, insertar;
  const api=covadongaAPI({env,json:(res,status,data)=>{enviado={status,data,cookie:res.headers?.['set-cookie']};},readJSON:async req=>req.body,
    query:async(_,q)=>q.includes('appgrd_covadonga_preguntas q')?[]:insertar()});
  const llamar=(route,body,cookie)=>api({method:'POST',body,headers:cookie?{cookie}:{}},respuesta(),route,origen).then(()=>enviado);
  const cookie=(await llamar('entrar',{clave:env.COVADONGA_PASSWORD})).cookie.split(';')[0];
  const registros=[], original=console.error;
  console.error=(...a)=>registros.push(a.join(' '));
  try {
    insertar=()=>{throw Object.assign(Error('null value in column "respuestas" · Failing row contains (Paciente Secreto, 12345678-5)'),{code:'23502'});};
    await assert.rejects(llamar('encuestas',{...fixture,cita:'AG-2027-01-03-A-0900'},cookie),
      e=>e.status===503&&e.code==='CONEXION'&&/\(código encuestas 23502\)\. Actualiza/.test(e.message)&&!/Secreto|12345678|respuestas/.test(e.message));
    insertar=async()=>'inesperado';
    await assert.rejects(llamar('encuestas',{...fixture,cita:'AG-2027-01-03-A-0900'},cookie),e=>/\(código encuestas respuesta\)/.test(e.message));
    insertar=()=>{throw Object.assign(Error('sin código'),{code:'código raro; drop table'});};
    await assert.rejects(llamar('encuestas',{...fixture,cita:'AG-2027-01-03-A-0900'},cookie),e=>/\(código encuestas códigorarodroptable\)/.test(e.message)||/\(código encuestas [\w.-]+\)/.test(e.message));
  } finally { console.error=original; }
  assert.deepEqual(registros.map(r=>r.replace(/\s+/g,' ')),['Covadonga: consulta fallida encuestas 23502','Covadonga: consulta fallida encuestas cdigorarodroptable']);
});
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
  // RUT con guion antes del dígito verificador y teléfono sin +56, agrupado.
  for(const [entrada,rut] of [['123456785','12345678-5'],['12.345.678-k','12345678-K'],['1','1'],['00111111111','11111111-1'],['k12','1-2'],['12345678901','12345678-9']])
    assert.equal(formatearRut(entrada),rut,entrada);
  for(const [entrada,fono] of [['912345678','9 1234 5678'],['+56 9 1234 5678','9 1234 5678'],['56912345678','9 1234 5678'],['2 2345','2 2345'],['9123456789','9 1234 5678']])
    assert.equal(formatearFono(entrada),fono,entrada);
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
  const project={name:'appcmst',id:config.APPGRD_DB_REF,status:'ACTIVE_HEALTHY',region:'sa-east-1'};
  let writes=0;
  const exec=(list,partial=false)=>args=>{
    if(args[0]==='projects')return list;
    assert.deepEqual(args.slice(0,5),['db','query','--linked','--project-ref',project.id]);
    if(args.includes('--file')) {assert.ok(args.at(-1).endsWith(['001_encuesta.sql','002_agenda.sql','003_acceso.sql','004_asistencia.sql','005_configuracion.sql','006_preguntas.sql'][writes]));writes++;return;}
    return [writes ? {protegidas:2,funciones:1,version:'appgrd_covadonga_001',agenda:writes>=2,sello:writes>=2?'appgrd_covadonga_002':null,politicas:writes>=6?13:writes>=5?12:writes>=3?7:0,rol:writes>=3,
      asistencia:writes>=4?'appgrd_covadonga_004':'',configuracion:writes>=5?'appgrd_covadonga_005':'',preguntas:writes>=6?'appgrd_covadonga_006':''}:{objetos:+partial,funciones:0,politicas:0,asistencia:'',configuracion:'',preguntas:''}];
  };
  for(const list of [[],[project,project],[{...project,name:'other'}],[{...project,status:'PAUSED'}],[{...project,id:'b'.repeat(20)}]])assert.throws(()=>run('migrate',config,exec(list)));
  assert.throws(()=>run('migrate',{...config,APPGRD_DB_REF:''},exec([project])));
  assert.throws(()=>run('migrate',config,exec([project],true)));
  assert.equal(run('check',config,exec([project])).state,'pendiente');assert.equal(writes,0);
  for(let i=0;i<2;i++)assert.equal(run('migrate',config,exec([project])).state,'instalada');
  assert.equal(writes,6);assert.equal(safePath('supabase/.gitignore'),true);assert.equal(safePath('supabase/.env'),false);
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
  assert.deepEqual([(await db.query(inspection)).rows[0].politicas,(await db.query(inspection)).rows[0].rol],[0,false]);
  await db.exec(readFileSync('supabase/covadonga/003_acceso.sql','utf8'));
  assert.deepEqual([(await db.query(inspection)).rows[0].politicas,(await db.query(inspection)).rows[0].rol],[7,true]);
  // El verificador SCRAM se guarda tal cual: PostgreSQL lo reconoce y no lo trata como contraseña.
  const verificador=scram('clave-sintetica-de-prueba');
  await db.exec(`alter role appgrd_covadonga_app password '${verificador}'`);
  assert.equal((await db.query("select rolpassword from pg_authid where rolname='appgrd_covadonga_app'")).rows[0].rolpassword,verificador);
  assert.equal((await db.query(inspection)).rows[0].asistencia,'');
  await db.exec(readFileSync('supabase/covadonga/004_asistencia.sql','utf8'));
  assert.equal((await db.query(inspection)).rows[0].asistencia,'appgrd_covadonga_004');
  assert.deepEqual([(await db.query(inspection)).rows[0].configuracion,(await db.query(inspection)).rows[0].politicas],['',7]);
  await db.exec(readFileSync('supabase/covadonga/005_configuracion.sql','utf8'));
  assert.deepEqual([(await db.query(inspection)).rows[0].configuracion,(await db.query(inspection)).rows[0].politicas,(await db.query(inspection)).rows[0].preguntas],['appgrd_covadonga_005',12,'']);
  await db.exec(readFileSync('supabase/covadonga/006_preguntas.sql','utf8'));
  assert.deepEqual([(await db.query(inspection)).rows[0].preguntas,(await db.query(inspection)).rows[0].politicas],['appgrd_covadonga_006',13]);
  // Preguntas base iguales a las del modo de prueba; la base rechaza preguntas mal formadas.
  assert.deepEqual((await db.query('select clave,nombre,ayuda,tipo,aplica,obligatoria,opciones,orden,activo from public.appgrd_covadonga_preguntas order by id')).rows,
    preguntasBase.map(({clave,nombre,ayuda,tipo,aplica,obligatoria,opciones,orden,activo})=>({clave,nombre,ayuda,tipo,aplica,obligatoria,opciones,orden,activo})));
  for(const malo of ["insert into public.appgrd_covadonga_preguntas (nombre,tipo,aplica) values ('Edad en AÑOS','texto','todas')",
    "insert into public.appgrd_covadonga_preguntas (nombre,tipo,aplica,opciones) values ('Otra pregunta','texto','todas','[{\"codigo\":\"a\"}]')",
    "insert into public.appgrd_covadonga_preguntas (nombre,tipo,aplica) values ('Otra pregunta','seleccion','todas')",
    "insert into public.appgrd_covadonga_preguntas (nombre,tipo,aplica,opciones) values ('Otra pregunta','texto','todas','{}')",
    "insert into public.appgrd_covadonga_preguntas (nombre,tipo,aplica) values ('Otra pregunta','texto','siempre')",
    "update public.appgrd_covadonga_preguntas set activo=false where clave='motivo'"])
    await assert.rejects(db.query(malo),/violates|duplicate/,malo);
  // Especialidades y prestaciones base, iguales a las del modo de prueba, sin valor.
  assert.deepEqual((await db.query('select nombre from public.appgrd_covadonga_especialidades order by id')).rows.map(r=>r.nombre),especialidades.filter(e=>e!=='Sin dato'));
  assert.deepEqual((await db.query(`select p.nombre,p.categoria,e.nombre as especialidad,p.valor from public.appgrd_covadonga_prestaciones p
    left join public.appgrd_covadonga_especialidades e on e.id=p.especialidad_id order by p.id`)).rows.map(r=>[r.nombre,r.categoria,r.especialidad,r.valor]),
    prestacionesBase.map(p=>[...p,null]));
  for(const malo of ["insert into public.appgrd_covadonga_especialidades (nombre) values ('CARDIOLOGÍA')","insert into public.appgrd_covadonga_especialidades (nombre) values ('Esp 2')",
    "insert into public.appgrd_covadonga_prestaciones (nombre,categoria) values ('Nueva','otra')","insert into public.appgrd_covadonga_prestaciones (nombre,categoria,valor) values ('Nueva','examen',-1)",
    "insert into public.appgrd_covadonga_profesionales (nombre,especialidad_id) values ('Dra. Ejemplo',999)"])
    await assert.rejects(db.query(malo),/violates|duplicate/,malo);
  // Asistió sin motivo ni recuperación; las demás encuestas los siguen exigiendo. El valor necesita la prestación.
  for(const malo of [{tipo:'asistio',motivo:'agenda'},{tipo:'asistio',recuperacion:'si'},{motivo:null},{recuperacion:null},{valor:1000},{prestacion:'x'},{prestacion:'Consulta',valor:-1},{profesional:'Dr. 7'},{respuestas:[]},{motivo:'Mal-codigo'},{edad:''}])
    await assert.rejects(db.query(statement('encuestas',{...encuesta(fixture),cita:undefined,cita_hash:'c'.repeat(64),...(malo.tipo?{motivo:null,recuperacion:null}:{}),...malo})),/violates/,JSON.stringify(malo));
  for(const role of ['anon','authenticated','service_role']){
    await db.exec('set role '+role);
    for(const query of ['select * from public.appgrd_covadonga_agenda','select * from public.appgrd_covadonga_encuestas','select * from public.appgrd_covadonga_meses',statement('panel'),
      'select * from public.appgrd_covadonga_especialidades','select * from public.appgrd_covadonga_profesionales','select * from public.appgrd_covadonga_prestaciones',
      'select * from public.appgrd_covadonga_preguntas'])await assert.rejects(db.query(query),/permission denied/);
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
  const vacio=await (await send('panel')).json();
  assert.deepEqual([vacio.citas,vacio.reincidencia],[[],[]]);
  assert.equal((await send('encuestas',{...fixture,otro:'555'})).status,400);
  assert.equal((await send('encuestas',fixture)).status,201);
  assert.equal((await send('encuestas',{...fixture,cita:' test-23 '})).status,409);
  assert.equal((await send('encuestas',{...fixture,cita:'TEST-24',tipo:'asistio',prestacion:'Consulta de prueba',valor:'25.000'})).status,201);
  assert.equal((await send('encuestas',{...fixture,cita:'TEST-25',valor:'1000'})).status,400);
  const anterior={mes:fixture.mes,atendidas:77,nsp:8,anuladas:5};
  assert.equal((await send('meses',anterior)).status,201);
  assert.equal((await send('meses',{...anterior,nsp:9})).status,409);
  assert.equal((await send('meses',{...anterior,nsp:9,anterior})).status,201);
  assert.equal((await send('meses',{...anterior,nsp:10,anterior})).status,409);
  const panel=await (await send('panel')).json();
  assert.equal(panel.meses.length,1);assert.equal(panel.meses[0].nsp,9);
  assert.equal(panel.encuestas[0].n,1);
  assert.deepEqual(panel.encuestas.find(r=>r.tipo==='asistio'),{mes:fixture.mes,tipo:'asistio',edad:fixture.edad,especialidad:fixture.especialidad,
    motivo:null,recuperacion:null,prestacion:'Consulta de prueba',categoria:null,profesional:null,n:1,valor:25000,con_valor:1});
  assert.equal(panel.catalogo.prestaciones.length,prestacionesBase.length);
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
  assert.deepEqual(primero.find(r=>r.cita===id),{...registro,cita:id,profesional:'',hecha:false,tipo:null,encuesta:null,previas:0});
  const otra=primero.find(r=>r.cita!==id).cita;
  assert.match(otra,/^AG-2027-01-01-A-0810-[A-Z2-9]{6}$/);
  assert.deepEqual(await (await send('agenda/dia',{dia:'2027-01-02'})).json(),[]);
  assert.equal((await send('encuestas',{...fixture,cita:id})).status,201);
  const conEncuesta=(await delDia()).find(r=>r.cita===id);
  assert.equal(conEncuesta.hecha,true);assert.equal(conEncuesta.tipo,fixture.tipo);assert.equal(conEncuesta.previas,0);
  // La tarjeta recibe los datos de la encuesta para corregirla (sin el índice de la cita).
  assert.deepEqual(conEncuesta.encuesta,{tipo:'nsp',edad:fixture.edad,especialidad:fixture.especialidad,motivo:'otro',otro:fixture.otro,recuperacion:'pendiente',
    prestacion:null,valor:null,categoria:null,profesional:null,respuestas:{}});
  // El mismo RUT en otra cita del día cuenta como falta previa: el paciente reincide.
  assert.equal((await delDia()).find(r=>r.cita===otra).previas,1);
  assert.equal((await send('encuestas',{...fixture,cita:otra,motivo:'reincidente'})).status,201);
  assert.deepEqual((await delDia()).map(r=>[r.hecha,r.previas]),[[true,1],[true,1]]);
  // Citas por mes con los índices de cada día (ventana móvil), sin descifrar la agenda.
  const hoy=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'});
  assert.equal(await (await send('agenda/guardar',{rows:[{...registro,dia:hoy}]})).json(),1);
  const resumen=await send('panel'), texto=await resumen.text(), conCitas=JSON.parse(texto);
  assert.doesNotMatch(texto,/Abril|12345678-5|56900000000|cifrado|cita_hash|AG-/);
  // El día de hoy siempre entra; el registro de enero de 2027 solo mientras esté en la ventana.
  assert.deepEqual(conCitas.citas.find(c=>c.mes===hoy.slice(0,7)),{mes:hoy.slice(0,7),n:1});
  assert.ok(conCitas.citas.every(c=>c.mes===hoy.slice(0,7)||c.mes===fixture.mes&&c.n===2));
  assert.equal(conCitas.reincidencia.length,2);
  assert.equal(new Set(conCitas.reincidencia.map(e=>e.p)).size,1);
  assert.equal(reincidencia(conCitas.reincidencia,fixture.mes).reincidentes,1);
  // Configuración: nombres únicos, especialidad existente y en uso; cada cambio devuelve el catálogo completo.
  const guardar=async body=>{const r=await send('catalogo/guardar',body);return {status:r.status,data:await r.json()};};
  const base=await guardar({tabla:'especialidades',nombre:'Broncopulmonar'});
  assert.equal(base.status,200);assert.equal(base.data.prestaciones.length,prestacionesBase.length);
  const bronco=base.data.especialidades.find(e=>e.nombre==='Broncopulmonar');
  assert.deepEqual(bronco,{id:bronco.id,nombre:'Broncopulmonar',activo:true});
  for(const [body,status] of [[{tabla:'especialidades',nombre:'broncopulmonar'},409],[{tabla:'prestaciones',nombre:'espirometría',categoria:'examen'},409],
    [{tabla:'profesionales',nombre:'Dra. Ana Ejemplo',especialidad_id:999999},409],[{tabla:'otra',nombre:'Algo'},400],[{tabla:'prestaciones',nombre:'Sin categoría'},400],
    [{tabla:'especialidades',id:999999,nombre:'Inexistente'},404],[{tabla:'especialidades',nombre:'Ajena'},403]])
    assert.equal((await send('catalogo/guardar',body,status===403?'https://example.com':origin)).status,status,JSON.stringify(body));
  const ana=(await guardar({tabla:'profesionales',nombre:'Dra. Ana Ejemplo',especialidad_id:bronco.id})).data.profesionales[0];
  assert.deepEqual(ana,{id:ana.id,nombre:'Dra. Ana Ejemplo',especialidad_id:bronco.id,activo:true});
  const marcha=(await guardar({tabla:'prestaciones',nombre:'Test de marcha',categoria:'examen',especialidad_id:bronco.id,valor:'$ 35.000'})).data.prestaciones.find(p=>p.nombre==='Test de marcha');
  assert.deepEqual(marcha,{id:marcha.id,nombre:'Test de marcha',categoria:'examen',especialidad_id:bronco.id,valor:35000,activo:true});
  assert.deepEqual((await guardar({...marcha,tabla:'prestaciones',valor:40000,activo:false})).data.prestaciones.find(p=>p.id===marcha.id),{...marcha,valor:40000,activo:false});
  assert.equal((await send('catalogo/eliminar',{tabla:'especialidades',id:bronco.id})).status,409);
  assert.equal((await send('catalogo/eliminar',{tabla:'profesionales',id:'x'})).status,400);
  // Encuestas registradas: lista del mes con día, hora y nombre (sin RUT ni teléfono), corrección y eliminación.
  const nueva='AG-2027-01-03-A-0900';
  assert.equal(await (await send('agenda/guardar',{rows:[{...registro,dia:'2027-01-03',hora:'09:00',nombre:'Prueba Registro',profesional:'Dra. Ana Ejemplo',cita:nueva}]})).json(),1);
  assert.equal((await send('encuestas',{...fixture,cita:nueva,prestacion:'test de marcha',valor:'40000',profesional:'Dra. Ana Ejemplo'})).status,201);
  const lista=await (await send('registros/listar',{mes:fixture.mes})).json();
  const fila=lista.find(r=>r.cita===nueva), legado=lista.find(r=>r.cita===null&&r.prestacion==='Consulta de prueba');
  assert.match(fila.id,/^[0-9a-f]{64}$/);
  assert.deepEqual({...fila,id:null},{id:null,mes:fixture.mes,tipo:'nsp',edad:fixture.edad,especialidad:fixture.especialidad,motivo:'otro',otro:fixture.otro,recuperacion:'pendiente',
    prestacion:'test de marcha',valor:40000,categoria:'examen',profesional:'Dra. Ana Ejemplo',respuestas:{},cita:nueva,dia:'2027-01-03',hora:'09:00',nombre:'Prueba Registro',box:'A',previas:2});
  // Mismo RUT que las dos faltas anteriores de la prueba: 2 faltas previas. Sin cita en la agenda, sin dato.
  assert.equal(legado.nombre,null);assert.equal(legado.previas,null);assert.equal(lista.filter(r=>r.nombre==='Abril Luna De Prueba').length,2);
  assert.doesNotMatch(JSON.stringify(lista),/12345678-5|56900000000|cifrado|dia_hash/);
  assert.equal((await send('registros/listar',{mes:'2027-13'})).status,400);
  // Corrección a «Asistió»: sin motivo ni recuperación, y la categoría se recalcula con la prestación.
  assert.equal((await send('registros/editar',{...fixture,cita:nueva,tipo:'asistio',prestacion:'Electrocardiograma',valor:'20000'})).status,200);
  const corregida=(await (await send('agenda/dia',{dia:'2027-01-03'})).json())[0];
  assert.equal(corregida.profesional,'Dra. Ana Ejemplo');
  assert.deepEqual(corregida.encuesta,{tipo:'asistio',edad:fixture.edad,especialidad:fixture.especialidad,motivo:null,otro:null,recuperacion:null,
    prestacion:'Electrocardiograma',valor:20000,categoria:'examen',profesional:null,respuestas:{}});
  assert.equal((await send('registros/editar',{...fixture,cita:'AG-2027-01-03-A-0901'})).status,404);
  assert.equal((await send('registros/editar',{...fixture,cita:nueva,motivo:'imaginar'})).status,400);
  // Eliminación por cita (tarjeta) o por índice (lista de Configuración): la cita queda sin encuesta.
  assert.equal((await send('registros/eliminar',{cita:nueva})).status,200);
  assert.equal((await (await send('agenda/dia',{dia:'2027-01-03'})).json())[0].hecha,false);
  assert.equal((await send('registros/eliminar',{id:legado.id})).status,200);
  assert.equal((await send('registros/eliminar',{id:legado.id})).status,404);
  assert.equal((await send('registros/eliminar',{id:'zz'})).status,400);
  assert.equal((await send('registros/eliminar',{id:legado.id},'https://example.com')).status,403);
  // Preguntas: adicionales nuevas, base con opciones protegidas, orden, respuestas validadas y agregadas sin el texto libre.
  const catalogoPreguntas=async body=>(await guardar({tabla:'preguntas',...body})).data.preguntas;
  const conPreguntas=await catalogoPreguntas({nombre:'¿Se envió recordatorio?',tipo:'si_no',aplica:'todas',obligatoria:true});
  const recordatorio=conPreguntas.find(p=>p.nombre==='¿Se envió recordatorio?'), motivoBase=conPreguntas.find(p=>p.clave==='motivo');
  assert.deepEqual({...recordatorio,id:0},{id:0,clave:null,nombre:'¿Se envió recordatorio?',ayuda:null,tipo:'si_no',aplica:'todas',obligatoria:true,opciones:opcionesSiNo,orden:1,activo:true});
  const medio=(await catalogoPreguntas({nombre:'Medio de contacto',tipo:'seleccion',aplica:'inasistencia',opciones:[{nombre:'Llamada'},{nombre:'Correo'}]})).find(p=>p.nombre==='Medio de contacto');
  const comentario=(await catalogoPreguntas({nombre:'Comentario breve',tipo:'texto',aplica:'todas'})).find(p=>p.nombre==='Comentario breve');
  assert.deepEqual([medio.orden,medio.opciones.map(o=>o.codigo),comentario.opciones],[2,['o1','o2'],[]]);
  for(const [body,status] of [[{tabla:'preguntas',nombre:'medio de CONTACTO',tipo:'si_no',aplica:'todas'},409],
    [{tabla:'preguntas',...motivoBase,opciones:motivoBase.opciones.filter(o=>o.codigo!=='rechaza')},409],
    [{tabla:'preguntas',nombre:'Sin tipo',aplica:'todas'},400],[{tabla:'preguntas',id:999999,nombre:'No existe',tipo:'si_no',aplica:'todas'},404]])
    assert.equal((await send('catalogo/guardar',body)).status,status,JSON.stringify(body).slice(0,80));
  assert.equal((await send('catalogo/eliminar',{tabla:'preguntas',id:motivoBase.id})).status,409);
  const motivoNuevo=(await catalogoPreguntas({...motivoBase,nombre:'Motivo de la falta',activo:false,opciones:[...motivoBase.opciones,{nombre:'Clima'}]})).find(p=>p.clave==='motivo');
  assert.deepEqual([motivoNuevo.nombre,motivoNuevo.opciones.at(-1).codigo,motivoNuevo.aplica,motivoNuevo.activo],['Motivo de la falta','o1','inasistencia',true]);
  const ordenadas=await (await send('catalogo/ordenar',{tabla:'preguntas',ids:[medio.id,recordatorio.id,comentario.id]})).json();
  assert.deepEqual(ordenadas.preguntas.filter(p=>!p.clave).map(p=>p.id),[medio.id,recordatorio.id,comentario.id]);
  assert.equal((await send('catalogo/ordenar',{tabla:'especialidades',ids:[1]})).status,400);
  assert.equal((await send('catalogo/ordenar',{tabla:'preguntas',ids:[motivoBase.id]})).status,404);
  const respuestas={[recordatorio.id]:'si',[medio.id]:'o2',[comentario.id]:'Sin locomoción'};
  for(const r of [undefined,{[recordatorio.id]:'quizás'},{...respuestas,[comentario.id]:'Fono 912345678'}])
    assert.equal((await send('encuestas',{...fixture,cita:'AG-2027-01-03-A-0930',respuestas:r})).status,400,JSON.stringify(r));
  assert.equal((await send('encuestas',{...fixture,cita:'AG-2027-01-03-A-0930',respuestas})).status,201);
  assert.equal((await send('encuestas',{...fixture,cita:'AG-2027-01-03-A-0945',motivo:'o1',respuestas:{[recordatorio.id]:'no'}})).status,201);
  const conRespuestas=await (await send('panel')).json();
  assert.ok(!JSON.stringify(conRespuestas).includes('Sin locomoción'));
  assert.deepEqual(conRespuestas.respuestas.filter(r=>r.mes===fixture.mes).sort((a,b)=>a.pregunta-b.pregunta||a.valor?.localeCompare?.(b.valor)),[
    {mes:fixture.mes,tipo:'nsp',pregunta:String(recordatorio.id),valor:'no',n:1},{mes:fixture.mes,tipo:'nsp',pregunta:String(recordatorio.id),valor:'si',n:1},
    {mes:fixture.mes,tipo:'nsp',pregunta:String(medio.id),valor:'o2',n:1},{mes:fixture.mes,tipo:'nsp',pregunta:String(comentario.id),valor:null,n:1}].sort((a,b)=>a.pregunta-b.pregunta||a.valor?.localeCompare?.(b.valor)));
  assert.equal((await (await send('registros/listar',{mes:fixture.mes})).json()).find(r=>r.respuestas[comentario.id]).respuestas[comentario.id],'Sin locomoción');
  // Con respuestas: no se quita una opción usada ni se cambia el tipo, y no se elimina; desactivar sí.
  assert.equal((await send('catalogo/guardar',{tabla:'preguntas',...medio,opciones:[medio.opciones[0],{nombre:'WhatsApp'}]})).status,409);
  assert.equal((await send('catalogo/guardar',{tabla:'preguntas',...recordatorio,tipo:'texto'})).status,409);
  assert.equal((await send('catalogo/eliminar',{tabla:'preguntas',id:recordatorio.id})).status,409);
  assert.equal((await catalogoPreguntas({...medio,opciones:[medio.opciones[0],{...medio.opciones[1],activo:false}]})).find(p=>p.id===medio.id).opciones[1].activo,false);
  const sinUso=(await catalogoPreguntas({nombre:'Pregunta sin uso',tipo:'numero',aplica:'asistio'})).find(p=>p.nombre==='Pregunta sin uso');
  assert.equal((await send('catalogo/eliminar',{tabla:'preguntas',id:sinUso.id})).status,200);
  await db.exec("update public.appgrd_covadonga_agenda set cita_hash=repeat('0',64) where cita_hash=(select min(cita_hash) from public.appgrd_covadonga_agenda where dia_hash=(select dia_hash from public.appgrd_covadonga_agenda group by dia_hash having count(*)>1))");
  assert.equal((await send('agenda/dia',fecha)).status,503);
  // Contenido cifrado intercambiado entre citas con encuesta: el historial no se acepta.
  assert.equal((await send('panel')).status,200);
  await db.exec("update public.appgrd_covadonga_agenda a set cifrado=b.cifrado from public.appgrd_covadonga_agenda b where a.dia_hash=b.dia_hash and a.cita_hash<>b.cita_hash and a.cita_hash in (select cita_hash from public.appgrd_covadonga_encuestas)");
  assert.equal((await send('panel')).status,503);
  for(const [i,motivo] of Object.keys(motivos).entries()) {
    const {cita,...data}=encuesta({...fixture,motivo,edad:edades[i%edades.length],especialidad:especialidades[i]});
    assert.equal(await result(statement('encuestas',{...data,cita_hash:String(i).padStart(64,'0')})),true);
  }
  // Usuario limitado de la app publicada: lee y agrega en Covadonga, sin borrar, sin modificar y sin ver otras tablas.
  await db.exec('set role appgrd_covadonga_app');
  try {
    assert.ok((await result(statement('resumen',{dias:[]}))).panel.encuestas.length>0);
    assert.equal((await result(statement('agenda/dia',{dia_hash:'f'.repeat(64)}))).dia.length,0);
    assert.equal(await result(statement('encuestas',{...encuesta(fixture),cita:undefined,cita_hash:'e'.repeat(64)})),true);
    assert.equal(await result(statement('encuestas',{...encuesta({...fixture,tipo:'asistio',prestacion:'Control',valor:'15000'}),cita:undefined,cita_hash:'b'.repeat(64)})),true);
    assert.equal(await result(statement('agenda/guardar',[{cita_hash:'d'.repeat(64),dia_hash:'d'.repeat(64),cifrado:'A'.repeat(60)}])),1);
    assert.equal(await result(statement('meses',{mes:'2027-03',atendidas:1,nsp:1,anuladas:1})),true);
    // Desde la migración 005 también administra la configuración y corrige o elimina encuestas.
    assert.equal(await result(statement('catalogo/guardar',{tabla:'especialidades',id:null,nombre:'Rol limitado',activo:true})),'ok');
    const rol=(await result(statement('catalogo'))).especialidades.find(e=>e.nombre==='Rol limitado');
    assert.equal(await result(statement('catalogo/guardar',{tabla:'prestaciones',id:null,nombre:'Prueba rol',categoria:'consulta',especialidad_id:rol.id,valor:1000,activo:true})),'ok');
    assert.equal(await result(statement('catalogo/eliminar',{tabla:'especialidades',id:rol.id})),'en_uso');
    assert.equal(await result(statement('registros/editar',{...encuesta({...fixture,motivo:'agenda',prestacion:'prueba ROL'}),cita:undefined,cita_hash:'e'.repeat(64)})),true);
    assert.equal((await result(statement('registros/listar',{mes:fixture.mes}))).filas.find(r=>r.cita_hash==='e'.repeat(64)).categoria,'consulta');
    assert.equal(await result(statement('registros/eliminar',{cita_hash:'e'.repeat(64)})),true);
    assert.equal(await result(statement('registros/eliminar',{cita_hash:'e'.repeat(64)})),false);
    // Preguntas: solo se guardan si nadie las cambió desde que se leyeron.
    const pq=(await result(statement('catalogo'))).preguntas.find(p=>p.nombre==='Comentario breve');
    assert.equal(await result(statement('catalogo/guardar',{tabla:'preguntas',...pq,nombre:'Comentario corto',previo:{...pq,nombre:'Otro'}})),'cambio');
    assert.equal(await result(statement('catalogo/guardar',{tabla:'preguntas',...pq,nombre:'Comentario corto',previo:pq})),'ok');
    assert.equal(await result(statement('catalogo/eliminar',{tabla:'preguntas',id:pq.id})),'con_respuestas');
    assert.equal(await result(statement('catalogo/ordenar',{tabla:'preguntas',ids:[pq.id]})),'ok');
    for(const prohibida of ['delete from public.appgrd_covadonga_agenda',
      'update public.appgrd_covadonga_agenda set cifrado=cifrado','delete from public.appgrd_covadonga_meses','select * from public.otra','truncate public.appgrd_covadonga_encuestas'])
      await assert.rejects(db.query(prohibida),/permission denied/,prohibida);
  } finally { await db.exec('reset role'); }
});
