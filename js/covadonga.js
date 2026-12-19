import { edades, especialidades, motivos, eventos, recuperaciones, encuesta, analizar, tasas, reincidencia, consolidar, hallazgos, meta, pesos } from './covadonga-datos.js';
import { agenda } from './covadonga-agenda.js';

const $ = id=>document.getElementById(id);
const html = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct = n=>n===null||n===undefined?'—':n.toLocaleString('es-CL',{minimumFractionDigits:2,maximumFractionDigits:2})+' %';
const pct1 = n=>n===null||n===undefined?'—':n.toLocaleString('es-CL',{minimumFractionDigits:1,maximumFractionDigits:1})+' %';
const num = n=>n===null||n===undefined?'—':n.toLocaleString('es-CL');
const hoy = new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'}), mes = hoy.slice(0,7);
const nombreMes = m=>{const [y,n]=m.split('-').map(Number);return new Date(y,n-1,1).toLocaleDateString('es-CL',{month:'short',year:'numeric'}).replace('.','');};
const form=$('encuesta'), field=k=>form.elements.namedItem(k);
const textos={
  agenda:['Agenda del día','Carga los pacientes al iniciar el día, confirma las citas y registra la encuesta de quienes no asisten.'],
  indicadores:['Indicadores del proyecto','Motivos de inasistencia, reincidencia y tasas del período según las encuestas de recepción.'],
  consolidado:['Consolidado mensual','Indicadores automáticos del mes para decidir: tasas, cupos perdidos, reincidencia y motivo principal.']
};
const vacios=()=>({encuestas:[],meses:[],citas:[],reincidencia:[]});
let datos=vacios(), modo='', seleccion=null, ocupado=false, vista='agenda', conectando=false, cargandoPanel=false, clave=false;
function options(el, items, placeholder) {
  el.replaceChildren(...(placeholder===undefined?[]:[new Option(placeholder,'')]));
  if(Array.isArray(items)) items.forEach(v=>el.add(new Option(v,v)));
  else Object.entries(items).forEach(([v,label])=>el.add(new Option(label,v)));
}
options(field('edad'),edades,'Seleccionar');
options(field('especialidad'),especialidades,'Seleccionar');
options($('especialidad-agenda'),especialidades,'Seleccionar');
options(field('tipo'),eventos,'Seleccionar evento');
options($('edad'),edades,'Todas las edades');
options($('especialidad'),especialidades,'Todas');
options($('tipo'),Object.fromEntries(Object.entries(eventos).filter(([k])=>k!=='asistio')),'Eventos del proyecto');
$('motivos').innerHTML=Object.entries(motivos).map(([id,[nombre,desc]])=>`<label class="reason"><input type="radio" name="motivo" value="${id}" required><span><b>${nombre}</b><small>${desc}</small></span></label>`).join('');
$('recuperacion').innerHTML=Object.entries(recuperaciones).map(([id,v])=>`<label><input type="radio" name="recuperacion" value="${id}" ${id==='pendiente'?'checked':''}>${v}</label>`).join('');
field('mes').defaultValue=mes;
function aviso(s='',error=false,enfocar=true) {
  $('mensaje').textContent=s;
  $('mensaje').className=error?'error':'';
  if(s&&enfocar) $('mensaje').focus();
}
function abierta(){if(!modo) aviso('Sin conexión con Supabase. Pulsa Reintentar o usa el modo de prueba.',true);return !!modo;}
function ir(id, limpiar=true) {
  if(ocupado||!Object.hasOwn(textos,id)) return;
  if(id!=='agenda') turnos.cerrar();
  vista=id;
  for(const k of Object.keys(textos)) $(k).hidden=k!==id;
  [$('titulo').textContent,$('bajada').textContent]=textos[id];
  document.querySelectorAll('nav button').forEach(b=>b.dataset.go===id?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  if(limpiar) aviso();
  panel();
  window.scrollTo(0,0);
  if(id==='agenda') turnos.entrar();
}
// Al conectarse, la vista de agenda carga el día elegido.
const alConectar=()=>{if(modo&&vista==='agenda')turnos.entrar();};
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>ir(b.dataset.go));
function condicionar() {
  const tipo=field('tipo').value, asistio=tipo==='asistio';
  $('criterio').textContent=asistio?'Si asistió no se pide motivo ni recuperación del cupo. Registra la prestación y su valor si los tienes.'
    :tipo==='anticipada'?'Queda fuera de la tasa combinada.':tipo==='tardia'?'Incluye avisos al inicio de la cita.':'';
  // Un fieldset deshabilitado no se valida ni se envía.
  for(const id of ['bloque-recuperacion','bloque-motivo'])$(id).hidden=$(id).disabled=asistio;
  const confirmo=form.querySelector('[value="confirmo"]');
  confirmo.disabled=tipo!=='nsp';
  if(confirmo.disabled) confirmo.checked=false;
  $('detalle').hidden=field('motivo').value!=='otro';
  field('otro').required=!$('detalle').hidden;
  if($('detalle').hidden) field('otro').value='';
}
form.onchange=condicionar;
function asociar(r) {
  seleccion=r;
  field('cita').readOnly=field('mes').readOnly=!!r;
}
form.onreset=()=>{asociar(null);queueMicrotask(condicionar);};
// El formulario de encuesta es único y solo se usa dentro de la tarjeta del paciente.
const casa=$('registro'), limpiarForm=form.querySelector('[type=reset]');
limpiarForm.textContent='Cerrar';
const turnos=agenda({modo:()=>modo,api,operar,avisar:aviso,encuesta:{
  abrir(r,lugar){
    form.reset();asociar(r);
    field('cita').value=r.cita;field('mes').value=r.dia.slice(0,7);
    field('especialidad').value=r.especialidad;field('edad').value='Sin dato';
    if(/^(nsp|no asist)/i.test(r.estado)) field('tipo').value='nsp';
    else if(/^atendid/i.test(r.estado)) field('tipo').value='asistio';
    this.mover(lugar);condicionar();
  },
  mover(lugar){lugar.append(form);form.classList.add('en-tarjeta');},
  cerrar(){form.reset();casa.append(form);form.classList.remove('en-tarjeta');}
}});
limpiarForm.onclick=e=>{e.preventDefault();turnos.cerrar();};
function controles() {
  // En el equipo local la app se conecta sola, sin clave. En la app publicada se pide la clave
  // de recepción; Salir cierra esa sesión o el modo de prueba.
  $('acceso').hidden=!!modo||conectando;
  $('ingreso').hidden=!clave||!!modo;
  if(clave)$('reconectar').hidden=true;
  $('salir').hidden=!(modo==='demo'||modo==='equipo'&&clave);
  $('aviso-demo').hidden=modo!=='demo';
  $('estado').textContent=modo==='demo'?'Prueba local':modo?'Conectado a Supabase':conectando?'Conectando con Supabase…':clave?'Sesión cerrada':'Sin conexión con Supabase';
  $('estado').className=modo;
  for(const el of document.querySelectorAll('main button, main input, main select, main textarea')) {
    if(el.matches('[name="motivo"][value="confirmo"]')) continue;
    if(el.matches('.persona')) continue;
    el.disabled=ocupado||(!modo&&!!el.closest('#encuesta,#indicadores,#consolidado'));
  }
  $('agenda').inert=ocupado;
  turnos.actualizarSeleccion();
  condicionar();
}
async function api(ruta,body) {
  const r=await fetch('/api/covadonga/'+ruta,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000),
    ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const d=await r.json();
  if(!r.ok) throw Object.assign(Error(d.error||'Sin conexión.'),{status:r.status,code:d.code});
  return d;
}
function limpiarPrivado(){
  modo='';datos=vacios();form.reset();turnos.limpiar();resetFiltros();panel();
}
async function operar(fn) {
  if(ocupado) return;
  ocupado=true;controles();aviso();
  try {await fn();}
  catch(e){
    if(e.code==='CONFIG') {
      $('acceso-titulo').textContent='Conexión pendiente';
      $('acceso-texto').textContent=e.message.startsWith('Configura en Vercel')?e.message+' Mientras tanto puedes explorar el módulo con ejemplos ficticios.'
        :'Falta configurar Supabase en este equipo. Puedes explorar el módulo con ejemplos ficticios.';
      $('reconectar').hidden=true;
    } else if(e.code==='LOGIN') {
      // Sin sesión o sesión vencida: se descartan los datos de pacientes en pantalla.
      const habia=modo==='equipo';
      if(habia)limpiarPrivado();
      clave=true;
      $('acceso-titulo').textContent='Ingresa a Covadonga';
      $('acceso-texto').textContent='Escribe la clave de recepción. La sesión dura 8 horas en este navegador.';
      if(habia||e.message==='La clave no es correcta.')aviso(habia?'La sesión terminó. Ingresa de nuevo con la clave de recepción.':e.message,true,false);
      queueMicrotask(()=>$('ingreso').elements.clave.focus());
    } else aviso(e.status?e.message:'No se confirmó la operación. Comprueba la conexión y actualiza los indicadores.',true);
  } finally {ocupado=false;controles();}
}
// Valor en pesos con separador de miles mientras se escribe.
field('valor').addEventListener('input',()=>{const d=field('valor').value.replace(/\D/g,'').replace(/^0+(?=\d)/,'').slice(0,8);field('valor').value=d?Number(d).toLocaleString('es-CL'):'';});
// Prestaciones ya registradas: se sugieren al escribir y proponen su valor promedio si el valor está vacío.
let catalogo=new Map();
field('prestacion').addEventListener('change',()=>{
  const p=catalogo.get(field('prestacion').value.trim().toLowerCase());
  if(p?.n&&!field('valor').value){field('valor').value=Math.round(p.suma/p.n).toLocaleString('es-CL');}
});
function prestacionesConocidas(){
  catalogo=new Map();
  for(const r of datos.encuestas)if(r.prestacion){
    const k=r.prestacion.toLowerCase(), p=catalogo.get(k)||{nombre:r.prestacion,suma:0,n:0};
    p.suma+=r.valor||0;p.n+=r.con_valor||0;catalogo.set(k,p);
  }
  $('prestaciones').replaceChildren(...[...catalogo.values()].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es')).map(p=>new Option(p.nombre)));
}
function actualizar(data){
  datos={...vacios(),...data};
  prestacionesConocidas();
  const k=$('periodo').value, c=$('mes-consolidado').value;
  const meses=[...new Set([...datos.encuestas,...datos.citas].map(r=>r.mes))].sort().reverse();
  options($('periodo'),meses,'Todos los meses');
  if(meses.includes(k)) $('periodo').value=k;
  options($('mes-consolidado'),Object.fromEntries(meses.map(m=>[m,nombreMes(m)])));
  $('mes-consolidado').value=meses.includes(c)?c:meses.includes(mes)?mes:meses[0]||'';
  panel();
}
// Los skeletons ocupan el lugar de los datos mientras Supabase responde.
async function refrescar(){
  if(modo!=='equipo') return actualizar(datos);
  cargandoPanel=true;panel();
  try {actualizar(await api('panel'));}
  finally {cargandoPanel=false;panel();}
}
function conectar(){
  conectando=true;cargandoPanel=true;panel();
  return operar(async()=>{
    try {const d=await api('panel');modo='equipo';actualizar(d);}
    finally {conectando=false;cargandoPanel=false;}
  }).then(()=>{panel();alConectar();});
}
$('reconectar').onclick=conectar;
$('salir').onclick=()=>operar(async()=>{
  if(modo==='equipo'&&clave)await api('salir',{});
  limpiarPrivado();
}).then(conectar);
$('ingreso').onsubmit=e=>{
  e.preventDefault();
  const campo=$('ingreso').elements.clave;
  let dentro=false;
  operar(async()=>{await api('entrar',{clave:campo.value});dentro=true;})
    .then(()=>{if(dentro){campo.value='';conectar();}});
};
$('demo').onclick=()=>{
  modo='demo';
  const [y,m]=mes.split('-').map(Number), previo=new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);
  const prestaciones=[['Consulta de especialidad',32000],['Consulta medicina general',18000],['Ecografía',45000],['Control kinesiología',15000]];
  const ejemplo=(periodo,escala)=>[...Object.keys(motivos).map((motivo,i)=>{
    const n=Math.round([16,12,10,7,6,5,4,3,2,1][i]*escala), [prestacion,precio]=prestaciones[i%4], conValor=i<8?n:0;
    return {mes:periodo,tipo:i===7||i%2===0?'nsp':'tardia',edad:edades[i%6],especialidad:especialidades[[9,16,20,0][i%4]],motivo,
      recuperacion:['pendiente','si','no'][i%3],prestacion,valor:conValor*precio,con_valor:conValor,n};
  }),...prestaciones.map(([prestacion,precio],i)=>{const n=Math.round([40,25,12,18][i]*escala);
    return {mes:periodo,tipo:'asistio',edad:'Sin dato',especialidad:especialidades[[0,9,19,7][i]],motivo:null,recuperacion:null,prestacion,valor:n*precio,con_valor:n,n};})].filter(r=>r.n);
  // Seis pacientes faltan dos veces este mes y once ya habían faltado el mes anterior.
  const eventosPrueba=[...Array.from({length:66},(_,i)=>({p:i<60?i+1:i-59,mes,tipo:'nsp'})),
    ...Array.from({length:52},(_,i)=>({p:i<11?50+i:200+i,mes:previo,tipo:'nsp'}))];
  actualizar({encuestas:[...ejemplo(mes,1),...ejemplo(previo,.8)],meses:[],citas:[{mes:previo,n:500},{mes,n:520}],reincidencia:eventosPrueba});
  controles();aviso();alConectar();
};
$('actualizar').onclick=$('actualizar-consolidado').onclick=()=>operar(refrescar);
form.onsubmit=e=>{
  e.preventDefault();if(!abierta()) return;
  if(!seleccion) return aviso('Despliega la tarjeta de un paciente en Agenda para registrar su encuesta.',true);
  let row;
  try {row=encuesta(Object.fromEntries(new FormData(form)));}catch(err){return aviso(err.message,true);}
  // La tarjeta muestra el resultado sin mover la página.
  const paciente=seleccion;
  let guardada=false;
  operar(async()=>{
    if(modo==='demo'){
      if(datos.encuestas.some(r=>r.cita===row.cita)) return aviso('Esta cita ya tiene una encuesta.',true);
      datos.encuestas.push({...row,n:1,con_valor:row.valor===null?0:1});
      datos.reincidencia.push({p:'prueba:'+(paciente.rut||paciente.nombre),mes:row.mes,tipo:row.tipo});
    } else await api('encuestas',row);
    guardada=true;
    turnos.marcar(paciente,row.tipo);
    form.reset();
    try {await refrescar();aviso(modo==='demo'?'Encuesta de prueba agregada en esta pestaña.':'Encuesta guardada en Supabase.',false,false);}
    catch{aviso('Encuesta guardada. Actualiza los indicadores para ver el cambio.',true);}
  }).then(()=>{if(guardada)turnos.enfocar();});
};

const tabla=(cols,rows)=>`<div class="table"><table><thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const vacio='<p class="empty">Sin registros para esta selección.</p>';
function desglose(rows){
  return rows.length?tabla(['Grupo','NSP','Anulaciones','Total'],rows.map(r=>[html(r.nombre),r.nsp,r.anuladas,r.nsp+r.anuladas])):vacio;
}
const kpi=(titulo,valor,pie,clase='')=>`<div class="${clase}"><span>${titulo}</span><strong>${valor}</strong><small>${pie}</small></div>`;
function filtros(){return {mes:$('periodo').value,edad:$('edad').value,tipo:$('tipo').value,especialidad:$('especialidad').value,incluirSinRespuesta:$('incluir').checked};}
function resetFiltros(){
  for(const s of document.querySelectorAll('#indicadores .filters select'))s.value='';
  $('incluir').checked=false;
}
// Skeletons: bloques con brillo animado que conservan la forma de cada sección.
const esq=(clase='')=>`<span class="esq ${clase}"></span>`;
const tilesEsq=(n,clase='')=>`<div class="metrics ${clase}" aria-hidden="true">${Array.from({length:n},()=>`<div class="esq-tile">${esq('corta')}${esq('valor')}${esq('media')}</div>`).join('')}</div>`;
const lineasEsq=n=>`<div class="esq-lineas" aria-hidden="true">${Array.from({length:n},(_,i)=>esq(['larga','media','larga','corta'][i%4])).join('')}</div>`;
const graficoEsq=()=>`<div class="esq-grafico" aria-hidden="true">${[3,5,2,4,1,3,2].map(h=>esq('barra h'+h)).join('')}</div>`;
function esqueletoPanel(){
  for(const id of ['indicadores','consolidado'])$(id).setAttribute('aria-busy','true');
  $('resumen').innerHTML=tilesEsq(5);$('tasas').innerHTML=tilesEsq(4);$('kpis').innerHTML=tilesEsq(10,'kpis');
  $('base').textContent='Cargando indicadores…';
  $('pareto').innerHTML=$('tendencia').innerHTML=graficoEsq();
  $('por-edad').innerHTML=$('por-especialidad').innerHTML=$('evolucion').innerHTML=$('prestaciones-mes').innerHTML=lineasEsq(5);
  $('hallazgos').innerHTML=Array.from({length:4},(_,i)=>`<li class="esq-item" aria-hidden="true">${esq(i%2?'media':'larga')}</li>`).join('');
}
function panel(){
  if(cargandoPanel) return esqueletoPanel();
  for(const id of ['indicadores','consolidado'])$(id).removeAttribute('aria-busy');
  const f=filtros(), a=analizar(datos.encuestas,f), filas=consolidar(datos.encuestas,datos.citas,datos.reincidencia);
  const re=reincidencia(datos.reincidencia,f.mes);
  $('resumen').innerHTML=`<div class="metrics">${kpi('Citas registradas',a.total,'Una encuesta por cita')+kpi('Inasistencias',a.nsp,`${a.anuladas} anulaciones`)+kpi('Sin respuesta',a.sinContacto+a.rechazo,`${a.sinContacto} no contestan · ${a.rechazo} rechazos`)+kpi('Cupos recuperados',a.recuperados,`De ${a.verificados} verificados`)+
    kpi('Pacientes reincidentes',re.reincidentes,re.pacientes?`${pct1(re.pct)} de ${re.pacientes} pacientes con faltas${f.mes?' en el mes':''}`:'Sin faltas de pacientes de la agenda')}</div>`;
  $('base').textContent=`${a.base} de ${a.total} registros · Barras de frecuencia y línea de porcentaje acumulado. ${f.tipo?'':'Se excluyen anulaciones con 24 h o más.'}`;
  $('pareto').innerHTML=grafico(a.pareto);
  $('por-edad').innerHTML=desglose(a.edades);
  $('por-especialidad').innerHTML=desglose(a.especialidades);
  const conAgenda=filas.filter(m=>m.completa&&(!f.mes||m.mes===f.mes));
  const t=tasas(conAgenda.map(m=>({atendidas:m.atendidas,nsp:m.nsp,anuladas:m.tardias})));
  $('tasas').innerHTML=conAgenda.length?`<div class="metrics">${kpi('Tasa NSP',pct(t.nspPct),`${t.nsp} / ${t.base} citas`)+kpi('Tasa combinada',pct(t.combinada),`${t.nsp+t.anuladas} / ${t.total} citas`)+kpi('Meta preliminar',meta+' %','Indicador combinado')+kpi('Meses con agenda',conAgenda.length,'Tasas sobre citas cargadas')}</div>`
    :'<p class="empty">Carga la agenda del mes en Agenda para calcular las tasas.</p>';
  consolidado(filas);
}
// Variación frente al mes anterior: flecha y texto, además del color.
function delta(actual,previo,subirEsPeor,unidad){
  if(actual===null||actual===undefined||previo?.valor===null||previo?.valor===undefined)return '';
  const d=actual-previo.valor, n=unidad==='pp'?Math.abs(d).toLocaleString('es-CL',{maximumFractionDigits:1}):unidad==='$'?pesos(Math.abs(d)):Math.abs(d).toLocaleString('es-CL');
  if(Math.abs(d)<(unidad==='pp'?0.05:1))return `<em class="delta">= igual que ${nombreMes(previo.mes)}</em>`;
  return `<em class="delta ${(d>0)===subirEsPeor?'peor':'mejor'}">${d>0?'▲':'▼'} ${n}${unidad==='pp'?' pp':''} vs ${nombreMes(previo.mes)}</em>`;
}
function consolidado(filas){
  const i=filas.findIndex(m=>m.mes===$('mes-consolidado').value), m=filas[i], p=i>0?filas[i-1]:null;
  if(!m){
    $('kpis').innerHTML='<p class="empty">Aún no hay citas ni encuestas para consolidar. Carga la agenda del día y registra la encuesta de quienes no asisten.</p>';
    $('hallazgos').replaceChildren();$('tendencia').innerHTML=$('evolucion').innerHTML=$('prestaciones-mes').innerHTML='';
    return;
  }
  const ant=k=>p&&{mes:p.mes,valor:p[k]};
  const sobre=m.combinada!==null&&m.combinada>meta;
  $('kpis').innerHTML=`<div class="metrics kpis">${
    kpi('Tasa combinada',pct1(m.combinada),`${m.combinada===null?'Falta la agenda completa del mes':sobre?'▲ Sobre la meta de '+meta+'\u00a0%':'✓ Dentro de la meta de '+meta+'\u00a0%'}${delta(m.combinada,ant('combinada'),true,'pp')}`,'destacada')+
    kpi('Tasa NSP',pct1(m.nspPct),`${m.nsp} no asistieron${delta(m.nspPct,ant('nspPct'),true,'pp')}`)+
    kpi('Citas agendadas',num(m.agendadas),`${m.atendidas===null?'—':num(m.atendidas)} atendidas (estimado)${delta(m.agendadas,ant('agendadas'),false,'')}`)+
    kpi('Cupos perdidos',num(m.perdidos),`${m.faltas} faltas · ${m.recuperados} recuperados${delta(m.perdidos,ant('perdidos'),true,'')}`)+
    kpi('Cupos recuperados',pct1(m.recuperadosPct),`${m.verificados} de ${m.faltas} faltas verificadas${delta(m.recuperadosPct,ant('recuperadosPct'),false,'pp')}`)+
    kpi('Reincidencia',pct1(m.reincidenciaPct),`${m.reincidentes} de ${m.pacientes} pacientes con faltas${delta(m.reincidenciaPct,ant('reincidenciaPct'),true,'pp')}`)+
    kpi('Valor perdido',pesos(m.valorPerdido),`${m.faltas?`${m.faltas-m.sinValor} de ${m.faltas} faltas con valor`:'Sin faltas en el mes'}${delta(m.valorPerdido,ant('valorPerdido'),true,'$')}`)+
    kpi('Atenciones registradas',num(m.asistencias),`Encuestas «Asistió» · ${pesos(m.valorAtendido)}${delta(m.asistencias,ant('asistencias'),false,'')}`)+
    kpi('Contactabilidad',pct1(m.contacto),`Faltas en que se habló con el paciente${delta(m.contacto,ant('contacto'),false,'pp')}`)+
    kpi('Motivo principal',m.motivo?html(m.motivo.nombre):'Sin motivo',m.motivo?`${pct1(m.motivo.parte)} de las faltas con motivo`:'Registra encuestas con motivo','texto')
  }</div>`;
  $('hallazgos').replaceChildren(...hallazgos(m,p).map(t=>Object.assign(document.createElement('li'),{textContent:t})));
  tendencia(filas.slice(-12),m.mes);
  $('prestaciones-mes').innerHTML=m.prestaciones.length?tabla(['Prestación','Asistió','Faltas','Valor atendido','Valor perdido'],
    m.prestaciones.map(p=>[html(p.nombre),num(p.asistio),num(p.faltas),pesos(p.valorAtendido),pesos(p.valorPerdido)]))
    :'<p class="empty">Aún no hay prestaciones registradas este mes. Agrega la prestación y su valor al completar la encuesta.</p>';
  $('evolucion').innerHTML=tabla(['Mes','Citas','Atendidas','NSP','Anul. &lt;24 h','% NSP','% combinada','Cupos perdidos','Valor perdido','Reincidentes'],
    [...filas].reverse().map(r=>[`<button class="plain" data-mes="${html(r.mes)}"${r.mes===m.mes?' aria-current="true"':''}>${html(nombreMes(r.mes))}</button>`,
      num(r.agendadas),num(r.atendidas),r.nsp,r.tardias,pct1(r.nspPct),pct1(r.combinada),r.perdidos,pesos(r.valorPerdido),r.reincidentes]));
  $('evolucion').querySelectorAll('[data-mes]').forEach(b=>b.onclick=()=>{$('mes-consolidado').value=b.dataset.mes;panel();});
}
// Columnas de tasa combinada por mes con la meta como línea de referencia punteada. Se dibuja
// al ancho real del contenedor para que el texto conserve su tamaño en el celular.
function tendencia(filas,elegido){
  const W=Math.min(900,Math.max(300,$('tendencia').clientWidth||560)),H=230,L=40,R=72,T=18,B=34, alto=H-T-B, ancho=W-L-R;
  const tope=Math.max(20,Math.ceil(Math.max(meta,...filas.map(r=>r.combinada??0))*1.15/5)*5), paso=tope>40?10:5;
  const y=v=>T+alto*(1-v/tope), banda=ancho/Math.max(filas.length,1), w=Math.min(24,banda*.6), salto=Math.ceil(58/banda);
  let svg='';
  for(let v=0;v<=tope;v+=paso)svg+=`<path d="M${L} ${y(v)}H${L+ancho}" class="grilla"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end">${v}%</text>`;
  filas.forEach((r,i)=>{
    const x=L+banda*(i+.5), actual=r.mes===elegido;
    let marca=`<text x="${x}" y="${y(0)-6}" text-anchor="middle" class="sd">s/d</text>`;
    if(r.combinada!==null){
      const top=y(r.combinada), h=y(0)-top, rr=Math.min(4,h/2);
      marca=`<path class="columna${actual?' actual':''}" d="M${x-w/2} ${y(0)}V${top+rr}a${rr} ${rr} 0 0 1 ${rr}-${rr}h${w-2*rr}a${rr} ${rr} 0 0 1 ${rr} ${rr}V${y(0)}Z"/>`+
        (actual?`<text x="${x}" y="${top-7}" text-anchor="middle" class="valor">${html(pct1(r.combinada))}</text>`:'');
    }
    const detalle=`${nombreMes(r.mes)}: tasa combinada ${pct1(r.combinada)}; ${r.faltas} faltas de ${num(r.agendadas)} citas`;
    svg+=`<g class="mes" tabindex="0" data-i="${i}" aria-label="${html(detalle)}"><rect x="${L+banda*i}" y="${T}" width="${banda}" height="${alto}" class="zona"/>${marca}
      ${actual||(filas.length-1-i)%salto===0?`<text x="${x}" y="${H-12}" text-anchor="middle"${actual?' class="valor"':''}>${html(nombreMes(r.mes))}</text>`:''}</g>`;
  });
  svg+=`<path d="M${L} ${y(meta)}H${L+ancho}" class="meta"/><text x="${L+ancho+6}" y="${y(meta)+4}" class="meta-texto">Meta ${meta} %</text>`;
  $('tendencia').innerHTML=`<div class="grafico-tendencia"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Tasa combinada por mes; detalle en la tabla de evolución">${svg}</svg><div class="tooltip" role="status" hidden></div></div>`;
  const caja=$('tendencia').querySelector('.grafico-tendencia'), tip=caja.querySelector('.tooltip');
  for(const g of caja.querySelectorAll('.mes')){
    const r=filas[g.dataset.i];
    const mostrar=()=>{
      tip.replaceChildren(Object.assign(document.createElement('strong'),{textContent:pct1(r.combinada)}),
        Object.assign(document.createElement('span'),{textContent:`${nombreMes(r.mes)} · ${r.faltas} faltas de ${num(r.agendadas)} citas`}));
      tip.hidden=false;
      const escala=caja.clientWidth/W, x=(L+banda*(+g.dataset.i+.5))*escala;
      tip.style.left=Math.min(Math.max(x,70),caja.clientWidth-70)+'px';
    };
    g.addEventListener('pointerenter',mostrar);g.addEventListener('focus',mostrar);
    g.addEventListener('pointerleave',()=>{tip.hidden=true;});g.addEventListener('blur',()=>{tip.hidden=true;});
    g.addEventListener('click',()=>{$('mes-consolidado').value=r.mes;panel();});
  }
}
function grafico(rows){
  if(!rows.length)return vacio;
  const w=820, step=740/rows.length, points=[], max=rows[0].cantidad;
  let svg='';
  for(let i=0;i<=4;i++){
    const y=210-i*44;
    svg+=`<path d="M35 ${y}H775" stroke="#e3edec"/><text x="782" y="${y+4}">${i*25}%</text>`;
  }
  rows.forEach((r,i)=>{
    const x=35+step*(i+.5), h=150*r.cantidad/max, width=Math.min(62,step*.65);
    points.push([x,210-1.76*r.acumulado]);
    svg+=`<rect x="${x-width/2}" y="${210-h}" width="${width}" height="${h}" rx="4" fill="#137e79"><title>${html(r.nombre)} · ${r.cantidad}</title></rect>
      <text text-anchor="middle" x="${x}" y="${210-h-7}">${r.cantidad}</text><text x="${x}" y="230" text-anchor="middle">${i+1}</text>`;
  });
  return `<svg class="pareto" role="img" aria-label="Pareto de motivos, detalle en la tabla" viewBox="0 0 ${w} 240">${svg}<polyline fill="none" stroke="#ce5e38" stroke-width="3" points="${points.join(' ')}"/>${points.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5" fill="#ce5e38" stroke="white"/>`).join('')}</svg>`+
    tabla(['Motivo','Citas','Frecuencia','Acumulado'],rows.map((r,i)=>[`${i+1}. ${html(r.nombre)}`,r.cantidad,pct(r.parte),pct(r.acumulado)]));
}
$('limpiar').onclick=()=>{resetFiltros();panel();};
document.querySelectorAll('#indicadores .filters select,#incluir,#mes-consolidado').forEach(el=>el.onchange=panel);
$('exportar').onclick=()=>{
  const f=filtros(), a=analizar(datos.encuestas,f), re=reincidencia(datos.reincidencia,f.mes);
  const filas=consolidar(datos.encuestas,datos.citas,datos.reincidencia).filter(r=>!f.mes||r.mes===f.mes);
  const rows=[['Covadonga',modo==='demo'?'PRUEBA':'Recepción'],['Mes',f.mes||'Todos'],['Evento',eventos[f.tipo]||'NSP y anulaciones tardías o posteriores'],['Edad',f.edad||'Todas'],['Especialidad',f.especialidad||'Todas'],
    ['Encuestas',a.total],['No contesta',a.sinContacto],['Rechaza',a.rechazo],['Cupos recuperados',a.recuperados],['Verificados',a.verificados],['Base Pareto',a.base],
    ['Pacientes con faltas',re.pacientes],['Pacientes reincidentes',re.reincidentes],
    ['Motivo','Citas','Porcentaje','Acumulado'],...a.pareto.map(r=>[r.nombre,r.cantidad,pct(r.parte),pct(r.acumulado)]),
    ...['edades','especialidades'].flatMap(k=>[[k,'NSP','Anulaciones'],...a[k].map(r=>[r.nombre,r.nsp,r.anuladas])]),
    ['Consolidado (solo filtro de mes)','Citas','Atendidas (estimadas)','Asistencias registradas','NSP','Anuladas <24 h o posteriores','Tasa NSP','Combinada','Cupos perdidos','Valor perdido','Valor atendido','Reincidentes'],
    ...filas.map(r=>[r.mes,r.agendadas,r.atendidas??'—',r.asistencias,r.nsp,r.tardias,pct(r.nspPct),pct(r.combinada),r.perdidos,r.valorPerdido,r.valorAtendido,r.reincidentes]),
    ['Prestación (solo filtro de mes)','Mes','Asistió','Faltas','Valor atendido','Valor perdido'],
    ...filas.flatMap(r=>r.prestaciones.map(p=>[p.nombre,r.mes,p.asistio,p.faltas,p.valorAtendido,p.valorPerdido]))];
  const csv=rows.map(row=>row.map(v=>'"'+String(v).replace(/^[\s=+@-]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
  const aTag=document.createElement('a');aTag.download=`covadonga-${modo}-${f.mes||'periodo'}.csv`;
  aTag.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));aTag.click();setTimeout(()=>URL.revokeObjectURL(aTag.href),5000);
};
// El gráfico se redibuja al nuevo ancho cuando cambia el tamaño de la ventana.
let redibujo;
window.addEventListener('resize',()=>{clearTimeout(redibujo);redibujo=setTimeout(()=>{if(!$('consolidado').hidden&&!cargandoPanel)panel();},150);});
window.addEventListener('pagehide',limpiarPrivado);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
actualizar(datos);controles();
if(Object.hasOwn(textos,location.hash.slice(1))) ir(location.hash.slice(1));
conectar();
