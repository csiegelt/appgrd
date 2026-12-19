import { edades, especialidades, motivos, eventos, recuperaciones, encuesta, cierre, analizar, tasas, porcentaje } from './covadonga-datos.js';
import { agenda } from './covadonga-agenda.js';

const $ = id=>document.getElementById(id);
const html = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct = n=>n===null?'—':n.toLocaleString('es-CL',{minimumFractionDigits:2,maximumFractionDigits:2})+' %';
const mes = new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'}).slice(0,7);
const form=$('encuesta'), mensual=$('cierre'), field=k=>form.elements.namedItem(k);
const textos={
  registro:['Seguimiento de citas','Registra una encuesta por cita, aunque no hayas logrado contacto.'],
  agenda:['Agenda del día','Carga los pacientes al iniciar el día, confirma las citas y registra la encuesta de quienes no asisten.'],
  indicadores:['Indicadores del proyecto','Consulta los motivos registrados por recepción y las tasas mensuales de Medilink.'],
  medilink:['Cierre de Medilink','Ingresa los totales del reporte mensual para calcular las tasas reales.']
};
let datos={encuestas:[],meses:[]}, modo='', seleccion=null, ocupado=false, vista='agenda', conectando=false;
function options(el, items, placeholder) {
  el.replaceChildren(new Option(placeholder,''));
  if(Array.isArray(items)) items.forEach(v=>el.add(new Option(v,v)));
  else Object.entries(items).forEach(([v,label])=>el.add(new Option(label,v)));
}
options(field('edad'),edades,'Seleccionar');
options(field('especialidad'),especialidades,'Seleccionar');
options($('especialidad-agenda'),especialidades,'Seleccionar');
options(field('tipo'),eventos,'Seleccionar evento');
options($('edad'),edades,'Todas las edades');
options($('especialidad'),especialidades,'Todas');
options($('tipo'),eventos,'Eventos del proyecto');
$('motivos').innerHTML=Object.entries(motivos).map(([id,[nombre,desc]])=>`<label class="reason"><input type="radio" name="motivo" value="${id}" required><span><b>${nombre}</b><small>${desc}</small></span></label>`).join('');
$('recuperacion').innerHTML=Object.entries(recuperaciones).map(([id,v])=>`<label><input type="radio" name="recuperacion" value="${id}" ${id==='pendiente'?'checked':''}>${v}</label>`).join('');
field('mes').defaultValue=mensual.elements.mes.defaultValue=mes;
function aviso(s='',error=false,enfocar=true) {
  $('mensaje').textContent=s;
  $('mensaje').className=error?'error':'';
  if(s&&enfocar) $('mensaje').focus();
}
function abierta(){if(!modo) aviso('Sin conexión con Supabase. Pulsa Reintentar o usa el modo de prueba.',true);return !!modo;}
function ir(id, limpiar=true) {
  if(ocupado) return;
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
  const tipo=field('tipo').value;
  $('criterio').textContent=tipo==='anticipada'?'Queda fuera de la tasa combinada.':tipo==='tardia'?'Incluye avisos al inicio de la cita.':'';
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
  $('paciente').textContent=r?`${r.nombre} · ${r.dia} · ${r.hora} · ${r.box}`:'Registro manual';
  $('desvincular').hidden=!r;
  field('cita').readOnly=field('mes').readOnly=!!r;
}
form.onreset=()=>{asociar(null);queueMicrotask(condicionar);};
$('desvincular').onclick=()=>form.reset();
// El formulario de encuesta es único: se despliega dentro de la tarjeta del paciente
// en Agenda y vuelve a la pestaña Encuesta para el registro manual.
const casa=$('registro'), limpiarForm=form.querySelector('[type=reset]');
const turnos=agenda({modo:()=>modo,api,operar,avisar:aviso,encuesta:{
  abrir(r,lugar){
    form.reset();asociar(r);
    field('cita').value=r.cita;field('mes').value=r.dia.slice(0,7);
    field('especialidad').value=r.especialidad;field('edad').value='Sin dato';
    if(/^(nsp|no asist)/i.test(r.estado)) field('tipo').value='nsp';
    this.mover(lugar);condicionar();
  },
  mover(lugar){
    lugar.append(form);form.classList.add('en-tarjeta');
    limpiarForm.textContent='Cerrar';
  },
  cerrar(){
    form.reset();casa.append(form);form.classList.remove('en-tarjeta');
    limpiarForm.textContent='Limpiar formulario';
  }
}});
limpiarForm.onclick=e=>{if(form.classList.contains('en-tarjeta')){e.preventDefault();turnos.cerrar();}};
function controles() {
  // Sin clave: la app se conecta sola a Supabase. Salir solo aplica al modo de prueba.
  $('acceso').hidden=!!modo||conectando;
  $('salir').hidden=modo!=='demo';
  $('aviso-demo').hidden=modo!=='demo';
  $('estado').textContent=modo==='demo'?'Prueba local':modo?'Conectado a Supabase':conectando?'Conectando con Supabase…':'Sin conexión con Supabase';
  $('estado').className=modo;
  for(const el of document.querySelectorAll('main button, main input, main select, main textarea')) {
    if(el.matches('[name="motivo"][value="confirmo"]')) continue;
    if(el.matches('.persona')) continue;
    el.disabled=ocupado||(!modo&&!!el.closest('#encuesta,#cierre,#indicadores'));
  }
  $('agenda').inert=ocupado;
  turnos.actualizarSeleccion();
  condicionar();
}
async function api(ruta,body) {
  const r=await fetch('/api/covadonga/'+ruta,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(22000),
    ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const d=await r.json();
  if(!r.ok) throw Object.assign(Error(d.error||'Sin conexión.'),{status:r.status,code:d.code});
  return d;
}
function limpiarPrivado(){
  modo='';datos={encuestas:[],meses:[]};form.reset();mensual.reset();turnos.limpiar();resetFiltros();panel();
}
async function operar(fn) {
  if(ocupado) return;
  ocupado=true;controles();aviso();
  try {await fn();}
  catch(e){
    if(e.code==='CONFIG') {
      $('acceso-titulo').textContent='Conexión pendiente';
      $('acceso-texto').textContent='Falta configurar Supabase en este equipo. Puedes explorar el módulo con ejemplos ficticios.';
      $('reconectar').hidden=true;
    } else aviso(e.status?e.message:'No se confirmó la operación. Comprueba la conexión y actualiza los indicadores.',true);
  } finally {ocupado=false;controles();}
}
function actualizar(data){
  datos=data;
  const k=$('periodo').value;
  const meses=[...new Set([...datos.encuestas,...datos.meses].map(r=>r.mes))].sort().reverse();
  options($('periodo'),meses,'Todos los meses');
  if(meses.includes(k)) $('periodo').value=k;
  panel();
}
async function refrescar(){
  if(modo==='equipo') actualizar(await api('panel'));
  else actualizar(datos);
}
function conectar(){
  conectando=true;
  return operar(async()=>{
    try {const d=await api('panel');modo='equipo';actualizar(d);cargarMes();}
    finally {conectando=false;}
  }).then(alConectar);
}
$('reconectar').onclick=conectar;
$('salir').onclick=()=>{limpiarPrivado();controles();conectar();};
$('demo').onclick=()=>{
  modo='demo';
  const rows=Object.keys(motivos).map((motivo,i)=>({mes,tipo:i===7||i%2===0?'nsp':'tardia',
    edad:edades[i%6],especialidad:especialidades[[9,16,20,0][i%4]], motivo,recuperacion:['pendiente','si','no'][i%3],n:[16,12,10,7,6,5,4,3,2,1][i]}));
  actualizar({encuestas:rows,meses:[{mes,atendidas:470,nsp:45,anuladas:55}]});cargarMes();controles();aviso();alConectar();
};
$('actualizar').onclick=()=>operar(async()=>{await refrescar();cargarMes();});
form.onsubmit=e=>{
  e.preventDefault();if(!abierta()) return;
  let row;
  try {row=encuesta(Object.fromEntries(new FormData(form)));}catch(err){return aviso(err.message,true);}
  if(!seleccion && row.cita.startsWith('AG-')) return aviso('Los códigos AG- se asignan desde la agenda.',true);
  // Encuesta desde una tarjeta: la tarjeta muestra el resultado sin mover la página.
  const desdeAgenda=!!seleccion;
  let guardada=false;
  operar(async()=>{
    if(modo==='demo'){
      if(datos.encuestas.some(r=>r.cita===row.cita)) return aviso('Esta cita ya tiene una encuesta.',true);
      datos.encuestas.push({...row,n:1});
    } else await api('encuestas',row);
    guardada=true;
    if(seleccion) turnos.marcar(seleccion,row.tipo);
    form.reset();
    try {await refrescar();aviso(modo==='demo'?'Encuesta de prueba agregada en esta pestaña.':'Encuesta guardada en Supabase.',false,!desdeAgenda);}
    catch{aviso('Encuesta guardada. Actualiza los indicadores para ver el cambio.',true);}
  }).then(()=>{if(guardada&&desdeAgenda)turnos.enfocar();});
};
function cargarMes(){
  const data=datos.meses.find(m=>m.mes===mensual.elements.mes.value);
  for(const k of ['atendidas','nsp','anuladas']) mensual.elements[k].value=data?.[k]??'';
  $('mensual').textContent=data?'Actualizar mes':'Guardar mes';
}
mensual.elements.mes.onchange=cargarMes;
mensual.onsubmit=e=>{
  e.preventDefault();if(!abierta())return;
  let row;
  try {row=cierre(Object.fromEntries(new FormData(mensual)));}catch(err){return aviso(err.message,true);}
  const anterior=datos.meses.find(m=>m.mes===row.mes);
  if(anterior&&!confirm(`¿Reemplazar los totales de ${row.mes}?`)) return;
  operar(async()=>{
    if(modo==='equipo') await api('meses',{...row,anterior});
    actualizar({...datos,meses:[...datos.meses.filter(m=>m.mes!==row.mes),row].sort((a,b)=>a.mes.localeCompare(b.mes))});
    cargarMes();aviso(modo==='demo'?'Totales de prueba actualizados.':'Totales mensuales guardados.');
  });
};

const tabla=(cols,rows)=>`<div class="table"><table><thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const vacio='<p class="empty">Sin registros para esta selección.</p>';
function desglose(rows){
  return rows.length?tabla(['Grupo','NSP','Anulaciones','Total'],rows.map(r=>[html(r.nombre),r.nsp,r.anuladas,r.nsp+r.anuladas])):vacio;
}
const kpi=(titulo,valor,pie)=>`<div><span>${titulo}</span><strong>${valor}</strong><small>${pie}</small></div>`;
function filtros(){return {mes:$('periodo').value,edad:$('edad').value,tipo:$('tipo').value,especialidad:$('especialidad').value,incluirSinRespuesta:$('incluir').checked};}
function resetFiltros(){
  for(const s of document.querySelectorAll('.filters select'))s.value='';
  $('incluir').checked=false;
}
function panel(){
  const f=filtros(), a=analizar(datos.encuestas,f), meses=datos.meses.filter(m=>!f.mes||m.mes===f.mes), t=tasas(meses);
  $('resumen').innerHTML=`<div class="metrics">${kpi('Citas registradas',a.total,'Una encuesta por cita')+kpi('Inasistencias',a.nsp,`${a.anuladas} anulaciones`)+kpi('Sin respuesta',a.sinContacto+a.rechazo,`${a.sinContacto} no contestan · ${a.rechazo} rechazos`)+kpi('Cupos recuperados',a.recuperados,`De ${a.verificados} verificados`)}</div>`;
  $('base').textContent=`${a.base} de ${a.total} registros · Barras de frecuencia y línea de porcentaje acumulado. ${f.tipo?'':'Se excluyen anulaciones con 24 h o más.'}`;
  $('pareto').innerHTML=grafico(a.pareto);
  $('por-edad').innerHTML=desglose(a.edades);
  $('por-especialidad').innerHTML=desglose(a.especialidades);
  $('tasas').innerHTML=meses.length?`<div class="metrics">${kpi('Tasa NSP',pct(t.nspPct),`${t.nsp} / ${t.base} citas`)+kpi('Tasa combinada',pct(t.combinada),`${t.nsp+t.anuladas} / ${t.total} citas`)+kpi('Meta preliminar','12 %','Indicador combinado')+kpi('Meses informados',meses.length,'Tasas sobre totales')}</div>`:'<p class="empty">Faltan los totales de Medilink para calcular las tasas.</p>';
  $('historico').innerHTML=datos.meses.length?tabla(['Mes','Atendidas','NSP','Anul.','% NSP','% comb.'],datos.meses.map(r=>{
    const t=tasas([r]);return [`<button class="plain" data-mes="${html(r.mes)}">${html(r.mes)}</button>`,r.atendidas,r.nsp,r.anuladas,pct(t.nspPct),pct(t.combinada)];
  })):'<p class="empty">Agrega el primer mes para iniciar el seguimiento.</p>';
  document.querySelectorAll('[data-mes]').forEach(b=>b.onclick=()=>{mensual.elements.mes.value=b.dataset.mes;cargarMes();});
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
document.querySelectorAll('.filters select,#incluir').forEach(el=>el.onchange=panel);
$('exportar').onclick=()=>{
  const f=filtros(), a=analizar(datos.encuestas,f);
  const meses=datos.meses.filter(r=>!f.mes||r.mes===f.mes);
  const rows=[['Covadonga',modo==='demo'?'PRUEBA':'Recepción'],['Mes',f.mes||'Todos'],['Evento',eventos[f.tipo]||'NSP y anulaciones tardías o posteriores'],['Edad',f.edad||'Todas'],['Especialidad',f.especialidad||'Todas'],
    ['Encuestas',a.total],['No contesta',a.sinContacto],['Rechaza',a.rechazo],['Cupos recuperados',a.recuperados],['Verificados',a.verificados],['Base Pareto',a.base],
    ['Motivo','Citas','Porcentaje','Acumulado'],...a.pareto.map(r=>[r.nombre,r.cantidad,pct(r.parte),pct(r.acumulado)]),
    ...['edades','especialidades'].flatMap(k=>[[k,'NSP','Anulaciones'],...a[k].map(r=>[r.nombre,r.nsp,r.anuladas])]),
    ['Medilink (solo filtro de mes)','Atendidas','NSP','Anuladas <24 h o posteriores','Tasa NSP','Combinada'],
    ...meses.map(r=>[r.mes,r.atendidas,r.nsp,r.anuladas,pct(tasas([r]).nspPct),pct(tasas([r]).combinada)])];
  const csv=rows.map(row=>row.map(v=>'"'+String(v).replace(/^[\s=+@-]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
  const aTag=document.createElement('a');aTag.download=`covadonga-${modo}-${f.mes||'periodo'}.csv`;
  aTag.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));aTag.click();setTimeout(()=>URL.revokeObjectURL(aTag.href),5000);
};
window.addEventListener('pagehide',limpiarPrivado);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
actualizar(datos);controles();
if(Object.hasOwn(textos,location.hash.slice(1))) ir(location.hash.slice(1));
conectar();
