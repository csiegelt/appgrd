import { edades, especialidades, motivos, eventos, recuperaciones, encuesta, analizar, tasas, reincidencia, consolidar, hallazgos, meta, pesos,
  categorias, catalogoInicial, editarCatalogo, configEncuesta, seAplica, resumenRespuestas, aplicaPregunta, opcionesSiNo, porcentaje, tarifario, valorizar, esFalta } from './covadonga-datos.js';
import { agenda } from './covadonga-agenda.js';
import { configuracion } from './covadonga-config.js';
import { combo } from './covadonga-combo.js';

const $ = id=>document.getElementById(id);
const html = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct = n=>n===null||n===undefined?'—':n.toLocaleString('es-CL',{minimumFractionDigits:2,maximumFractionDigits:2})+' %';
const pct1 = n=>n===null||n===undefined?'—':n.toLocaleString('es-CL',{minimumFractionDigits:1,maximumFractionDigits:1})+' %';
const num = n=>n===null||n===undefined?'—':n.toLocaleString('es-CL');
const dec = n=>n===null||n===undefined?'—':n.toLocaleString('es-CL',{maximumFractionDigits:1});
const cantidad = (n,uno,varios)=>num(n)+' '+(n===1?uno:varios);
// Valor no percibido: «≈» cuando incluye estimaciones, y su detalle (registrado, estimado y faltas sin valor).
const valorTexto = (v,estimado)=>(estimado?'≈ ':'')+pesos(v);
const detalleValor = v=>v.valorEstimado||v.sinValor?[v.valorRegistrado?`${pesos(v.valorRegistrado)} registrado`:'',v.valorEstimado?`${pesos(v.valorEstimado)} estimado`:'',
  v.sinValor?`${cantidad(v.sinValor,'falta','faltas')} sin valor`:''].filter(Boolean).join(' · '):'Valor registrado en las encuestas';
const hoy = new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'}), mes = hoy.slice(0,7);
const nombreMes = m=>{const [y,n]=m.split('-').map(Number);return new Date(y,n-1,1).toLocaleDateString('es-CL',{month:'short',year:'numeric'}).replace('.','');};
const form=$('encuesta'), field=k=>form.elements.namedItem(k);
// El formulario se traslada entre tarjetas y puede quedar fuera del documento: referencias directas.
const botonGuardar=$('guardar'), ayudaCampo=$('prestacion-ayuda');
const enForm=id=>form.querySelector('#'+id);
// Prestación: lista agrupada por especialidad (ver gruposPrestacion).
const prestacionCombo=combo({input:field('prestacion'),boton:form.querySelector('.combo-abrir'),lista:form.querySelector('#opciones-prestacion'),
  grupos:gruposPrestacion,vacio:'Sin coincidencias. Se guarda tal como la escribas, sin categoría.',elegir:alElegirPrestacion});
const textos={
  agenda:['Agenda del día','Carga los pacientes al iniciar el día, confirma las citas y registra la encuesta de quienes no asisten.'],
  indicadores:['Indicadores del proyecto','Motivos de inasistencia, reincidencia y tasas del período según las encuestas de recepción.'],
  consolidado:['Consolidado mensual','Indicadores automáticos del mes para decidir: tasas, cupos perdidos, reincidencia y motivo principal.'],
  configuracion:['Configuración','Prestaciones con su categoría y valor, especialidades, profesionales, preguntas de la encuesta y encuestas registradas.']
};
const vacios=()=>({encuestas:[],meses:[],citas:[],reincidencia:[],respuestas:[]});
let datos=vacios(), modo='', seleccion=null, ocupado=false, vista='agenda', conectando=false, cargandoPanel=false, clave=false;
// Reporte de motivos: lista del mes ya consultada (se descarta al actualizar) y motivos desplegados
// por recepción (null = el primero, la primera vez).
let detalle={mes:null,filas:null,pedido:null}, abiertos=null;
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
options($('tipo'),Object.fromEntries(Object.entries(eventos).filter(([k])=>k!=='asistio')),'Todas las faltas');
options(field('profesional'),[],'Sin dato');
options($('profesional-agenda'),[],'Sin asignar');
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
  if(id==='configuracion') config.mostrar();
}
// Al conectarse, la vista de agenda carga el día elegido.
const alConectar=()=>{if(modo&&vista==='agenda')turnos.entrar();};
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>ir(b.dataset.go));
function condicionar() {
  const tipo=field('tipo').value, asistio=tipo==='asistio';
  enForm('criterio').textContent=asistio?'Si asistió no se pide motivo ni recuperación del cupo. Registra la prestación y su valor si los tienes.'
    :tipo==='anticipada'?'Queda fuera de la tasa combinada.':tipo==='tardia'?'Incluye avisos al inicio de la cita.':'';
  // Un fieldset deshabilitado no se valida ni se envía.
  for(const id of ['bloque-recuperacion','bloque-motivo'])enForm(id).hidden=enForm(id).disabled=asistio;
  const confirmo=form.querySelector('[name=motivo][value="confirmo"]');
  if(confirmo){confirmo.disabled=tipo!=='nsp';if(confirmo.disabled)confirmo.checked=false;}
  // Preguntas adicionales: solo las que corresponden al estado final elegido.
  let visibles=0;
  for(const fs of enForm('adicionales').querySelectorAll('fieldset.adicional')){const ok=seAplica({aplica:fs.dataset.aplica},tipo);fs.hidden=fs.disabled=!ok;visibles+=ok;}
  enForm('bloque-adicionales').hidden=enForm('bloque-adicionales').disabled=!visibles;
  enForm('paso-adicionales').textContent=asistio?'2':'4';
  enForm('detalle').hidden=form.querySelector('[name=motivo]:checked')?.value!=='otro';
  field('otro').required=!enForm('detalle').hidden;
  if(enForm('detalle').hidden) field('otro').value='';
  // «Paciente reincidente» sin faltas previas en la agenda: aviso para revisar el motivo (no bloquea).
  enForm('aviso-motivo').hidden=!(form.querySelector('[name=motivo]:checked')?.value==='reincidente'&&seleccion?.previas===0);
}
form.onchange=e=>{
  // La especialidad filtra los profesionales y las prestaciones sugeridas.
  if(e.target===field('especialidad')){llenar(field('profesional'),profesionalesDe(field('especialidad').value),'Sin dato',false);ayudaPrestacion();}
  condicionar();
};
function asociar(r) {
  seleccion=r;
  field('cita').readOnly=field('mes').readOnly=!!r;
}
form.onreset=()=>{asociar(null);valorAuto=false;prestacionCombo.cerrar();botonGuardar.textContent='Guardar encuesta →';queueMicrotask(()=>{condicionar();ayudaPrestacion();});};
// El formulario de encuesta es único y solo se usa dentro de la tarjeta del paciente.
const casa=$('registro'), limpiarForm=form.querySelector('[type=reset]');
limpiarForm.textContent='Cerrar';
const turnos=agenda({modo:()=>modo,api,operar,avisar:aviso,encuesta:{
  abrir(r,lugar){
    form.reset();asociar(r);
    field('cita').value=r.cita;field('mes').value=r.dia.slice(0,7);
    // Al editar se cargan los datos guardados; si no, los de la cita y su situación en Medilink.
    const e=r.hecha?r.encuesta:null;
    preguntasForm(e);
    asegurar(field('especialidad'),e?.especialidad||r.especialidad);
    llenar(field('profesional'),profesionalesDe(field('especialidad').value),'Sin dato',false);
    asegurar(field('profesional'),e?e.profesional:r.profesional);
    sugerencias();
    if(e){
      field('tipo').value=e.tipo;field('edad').value=e.edad;
      field('prestacion').value=e.prestacion||'';field('valor').value=e.valor==null?'':e.valor.toLocaleString('es-CL');
      field('otro').value=e.otro||'';
      if(e.recuperacion)field('recuperacion').value=e.recuperacion;
      botonGuardar.textContent='Guardar cambios →';
    } else {
      field('edad').value='Sin dato';
      if(/^(nsp|no asist)/i.test(r.estado)) field('tipo').value='nsp';
      else if(/^atendid/i.test(r.estado)) field('tipo').value='asistio';
    }
    this.mover(lugar);condicionar();ayudaPrestacion();
  },
  mover(lugar){lugar.append(form);form.classList.add('en-tarjeta');},
  cerrar(){form.reset();casa.append(form);form.classList.remove('en-tarjeta');},
  // Resumen en la tarjeta: nombre vigente del motivo y respuestas adicionales.
  motivo:c=>cfgEnc().nombreMotivo(c),
  respuestas:detalleRespuestas,
  // Llegó a la cita: «Asistió» sin llenar la encuesta. Con la tarjeta desplegada usa lo ya escrito en ella.
  asistio(r){
    if(!abierta())return;
    if(seleccion?.cita===r.cita){field('tipo').value='asistio';condicionar();return form.requestSubmit(botonGuardar);}
    let row;
    try{row=encuesta({cita:r.cita,mes:r.dia.slice(0,7),tipo:'asistio',edad:'Sin dato',especialidad:r.especialidad||'Sin dato',profesional:r.profesional||null,respuestas:{}},catalogo.preguntas);}
    catch(err){
      // Una pregunta obligatoria para quienes asisten: se abre la tarjeta con «Asistió» elegido.
      turnos.desplegar(r.cita);field('tipo').value='asistio';condicionar();
      aviso(err.message+' Complétala en la tarjeta y guarda.',true);
      enForm('adicionales').querySelector('fieldset.adicional:not(:disabled) [name]')?.focus();
      return;
    }
    // true si quedó guardada; false si falló (la tarjeta muestra el aviso junto al botón).
    return guardarEncuesta(r,row,true);
  },
  eliminar(r){
    if(!abierta()||!confirm(`¿Eliminar la encuesta de ${r.nombre} (${r.hora})? La cita queda sin encuesta y los indicadores se recalculan.`))return;
    operar(async()=>{
      if(modo==='demo')quitarDemo(r.cita);else await api('registros/eliminar',{cita:r.cita});
      config.invalidar();
      await turnos.recargar();
      try{await refrescar();aviso('Encuesta eliminada. Los indicadores se recalcularon.',false,false);}
      catch{aviso('Encuesta eliminada. Actualiza los indicadores para ver el cambio.',true);}
    });
  }
}});
// Modo de prueba: quita la encuesta de los datos en memoria y de la cita de prueba.
function quitarDemo(cita){
  datos.encuestas=datos.encuestas.filter(r=>r.cita!==cita);
  datos.reincidencia=datos.reincidencia.filter(e=>e.cita!==cita);
  const p=turnos.demoCita(cita);
  if(p)Object.assign(p,{hecha:false,tipo:null,encuesta:null});
}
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
    if('propio' in el.dataset){el.disabled=ocupado||!modo||el.dataset.bloqueado==='1';continue;}
    el.disabled=ocupado||(!modo&&!!el.closest('#encuesta,#indicadores,#consolidado,#configuracion'));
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
  modo='';datos=vacios();form.reset();turnos.limpiar();resetFiltros();catalogo=catalogoVacio();poblar();config.limpiar();
  detalle={mes:null,filas:null,pedido:null};abiertos=null;$('motivos-mes').replaceChildren();panel();
}
// enfocarError: false cuando el error también se muestra junto al botón (no se mueve la página).
async function operar(fn,enfocarError=true) {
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
    } else aviso(e.status?e.message:'No se confirmó la operación. Comprueba la conexión y actualiza los indicadores.',true,enfocarError);
  } finally {ocupado=false;controles();}
}
// Valor en pesos con separador de miles mientras se escribe. valorAuto: lo propuso la prestación elegida.
let valorAuto=false;
field('valor').addEventListener('input',()=>{const d=field('valor').value.replace(/\D/g,'').replace(/^0+(?=\d)/,'').slice(0,8);field('valor').value=d?Number(d).toLocaleString('es-CL'):'';valorAuto=false;});
// Catálogo de Configuración. Sin catálogo (antes de conectar) se usa la lista base de especialidades.
const catalogoVacio=()=>({especialidades:[],profesionales:[],prestaciones:[],preguntas:[]});
let catalogo=catalogoVacio(), historial=new Map();
const mismo=(a,b)=>String(a||'').toLowerCase()===String(b||'').toLowerCase();
const especialidadDe=n=>catalogo.especialidades.find(e=>mismo(e.nombre,n));
const prestacionDe=n=>catalogo.prestaciones.find(p=>mismo(p.nombre,String(n||'').trim()));
const ordenar=l=>[...l].sort((a,b)=>a.localeCompare(b,'es'));
function nombresEspecialidad(){
  if(!catalogo.especialidades.length)return especialidades;
  return [...ordenar(catalogo.especialidades.filter(e=>e.activo&&e.nombre!=='Sin dato').map(e=>e.nombre)),'Sin dato'];
}
// Profesionales activos de la especialidad; con «Sin dato» o una especialidad fuera del catálogo, todos.
function profesionalesDe(especialidad){
  const e=especialidadDe(especialidad);
  return ordenar(catalogo.profesionales.filter(p=>p.activo&&(!e||p.especialidad_id===e.id)).map(p=>p.nombre));
}
// Opciones que conservan lo elegido. Con conservar, un valor fuera de la lista se mantiene (encuestas anteriores).
function llenar(sel,items,placeholder,conservar=true){
  const v=sel.value;
  options(sel,items,placeholder);
  if(v&&conservar&&![...sel.options].some(o=>o.value===v))sel.add(new Option(v,v));
  sel.value=[...sel.options].some(o=>o.value===v)?v:'';
}
function asegurar(sel,v){if(v&&![...sel.options].some(o=>o.value===v))sel.add(new Option(v,v));sel.value=v||'';}
const cfgEnc=()=>configEncuesta(catalogo.preguntas);
// Encuesta según Configuración: textos y opciones de edad y motivo, y preguntas adicionales. Al editar se
// conservan las opciones y preguntas inactivas que la encuesta ya tenía; lo escrito se mantiene al refrescar.
function preguntasForm(e=null){
  const cfg=cfgEnc(), visibles=(p,actual)=>p.opciones.filter(o=>o.activo||o.codigo===actual);
  form.querySelector('[data-pregunta=edad]').textContent=cfg.edad.nombre;
  form.querySelector('[data-pregunta=motivo]').textContent=cfg.motivo.nombre;
  form.querySelector('[data-ayuda=motivo]').textContent=cfg.motivo.ayuda||'';
  const edad=field('edad'), v=e?e.edad:edad.value;
  edad.replaceChildren(new Option('Seleccionar',''),...visibles(cfg.edad,v).map(o=>new Option(o.nombre+(o.activo?'':' (inactiva)'),o.codigo)));
  edad.value=[...edad.options].some(o=>o.value===v)?v:'';
  const m=e?e.motivo:form.querySelector('[name=motivo]:checked')?.value;
  enForm('motivos').innerHTML=visibles(cfg.motivo,m).map(o=>`<label class="reason"><input type="radio" name="motivo" value="${html(o.codigo)}" required><span><b>${html(o.nombre)}${o.activo?'':' (inactiva)'}</b>${o.ayuda?`<small>${html(o.ayuda)}</small>`:''}</span></label>`).join('');
  for(const r of form.querySelectorAll('[name=motivo]'))r.checked=r.value===m;
  const valores=e?e.respuestas||{}:leerAdicionales(false);
  const preguntas=cfg.adicionales.filter(p=>p.activo||Object.hasOwn(valores,String(p.id)));
  enForm('adicionales').innerHTML=preguntas.map(p=>controlPregunta(p,valores[p.id])).join('');
  for(const p of preguntas)ponerRespuesta(p,valores[p.id]);
  condicionar();
}
function controlPregunta(p,valor){
  const n='r-'+p.id, req=p.obligatoria?' required':'', etiqueta=` aria-label="${html(p.nombre)}"`;
  const titulo=`<legend>${html(p.nombre)}${p.obligatoria?'':' <small>(opcional)</small>'}</legend>${p.ayuda?`<small class="ayuda-pregunta">${html(p.ayuda)}</small>`:''}`;
  let campo;
  if(p.tipo==='texto')campo=`<input name="${n}" maxlength="80" spellcheck="false" placeholder="Sin datos personales"${etiqueta}${req}>`;
  else if(p.tipo==='numero')campo=`<input name="${n}" inputmode="numeric" maxlength="6" placeholder="0"${etiqueta}${req}>`;
  else {
    const ops=p.opciones.filter(o=>o.activo||o.codigo===valor), texto=o=>html(o.nombre)+(o.activo?'':' (inactiva)');
    campo=ops.length>6?`<select name="${n}"${etiqueta}${req}><option value="">Seleccionar</option>${ops.map(o=>`<option value="${html(o.codigo)}">${texto(o)}</option>`).join('')}</select>`
      :`<div class="chips">${ops.map(o=>`<label><input type="radio" name="${n}" value="${html(o.codigo)}"${req}>${texto(o)}</label>`).join('')}</div>`;
  }
  return `<fieldset class="adicional" data-id="${p.id}" data-aplica="${p.aplica}">${titulo}${campo}</fieldset>`;
}
// Respuestas escritas: todas (para conservarlas) o solo las de preguntas visibles (para guardar).
function leerAdicionales(soloVisibles){
  const out={};
  for(const fs of enForm('adicionales').querySelectorAll(soloVisibles?'fieldset.adicional:not(:disabled)':'fieldset.adicional')){
    const el=fs.querySelector('[name]'), v=el.type==='radio'?fs.querySelector('[name]:checked')?.value:el.value.trim();
    if(v)out[fs.dataset.id]=v;
  }
  return out;
}
function ponerRespuesta(p,v){
  const fs=enForm('adicionales').querySelector(`fieldset[data-id="${p.id}"]`);
  if(v===undefined||v===null||!fs)return;
  for(const el of fs.querySelectorAll('[name]'))
    if(el.type==='radio')el.checked=el.value===String(v);
    else el.value=p.tipo==='numero'?Number(v).toLocaleString('es-CL'):String(v);
}
function detalleRespuestas(e){
  const cfg=cfgEnc();
  return Object.entries(e?.respuestas||{}).map(([k,v])=>{
    const p=cfg.adicionales.find(p=>String(p.id)===k);
    if(!p)return null;
    const t=p.opciones.length?p.opciones.find(o=>o.codigo===v)?.nombre??v:p.tipo==='numero'?Number(v).toLocaleString('es-CL'):v;
    return `${p.nombre.replace(/[¿?]/g,'')}: ${t}`;
  }).filter(Boolean);
}
// Pares [valor, texto] conservando la elección.
function pares(sel,lista,placeholder){
  const v=sel.value;
  sel.replaceChildren(new Option(placeholder,''),...lista.map(([k,t])=>new Option(t,k)));
  sel.value=lista.some(([k])=>k===v)?v:'';
}
function poblar(){
  preguntasForm();
  pares($('edad'),cfgEnc().edad.opciones.map(o=>[o.codigo,o.nombre]),'Todas las edades');
  llenar(field('especialidad'),nombresEspecialidad(),'Seleccionar');
  llenar($('especialidad-agenda'),nombresEspecialidad(),'Seleccionar');
  // Indicadores: especialidades del catálogo y de las encuestas ya registradas.
  llenar($('especialidad'),ordenar([...new Set([...(catalogo.especialidades.length?catalogo.especialidades.map(e=>e.nombre):especialidades),
    ...datos.encuestas.map(r=>r.especialidad)])]),'Todas');
  llenar($('profesional-agenda'),profesionalesDe($('especialidad-agenda').value),'Sin asignar');
  llenar(field('profesional'),profesionalesDe(field('especialidad').value),'Sin dato');
  sugerencias();
}
// Prestaciones de la especialidad elegida (y las generales), más las registradas antes fuera del catálogo.
function sugerencias(){
  historial=new Map();
  for(const r of datos.encuestas)if(r.prestacion){
    const k=r.prestacion.toLowerCase(), p=historial.get(k)||{nombre:r.prestacion,suma:0,n:0,especialidades:new Set()};
    p.suma+=r.valor||0;p.n+=r.con_valor||0;p.especialidades.add(String(r.especialidad||'').toLowerCase());historial.set(k,p);
  }
  ayudaPrestacion();
}
const nombreEspDe=id=>catalogo.especialidades.find(e=>e.id===id)?.nombre||'';
// «Sin dato» no filtra: equivale a no tener especialidad elegida.
const espElegida=()=>{const v=field('especialidad').value;return v&&v!=='Sin dato'?especialidadDe(v):undefined;};
// Grupos de la lista: la especialidad elegida, las que se ofrecen en todas y las escritas antes
// fuera de Configuración en esa especialidad. Sin especialidad, todas agrupadas por especialidad.
function gruposPrestacion(){
  const e=espElegida(), activas=catalogo.prestaciones.filter(p=>p.activo);
  const alfa=l=>l.sort((a,b)=>a.valor.localeCompare(b.valor,'es'));
  const opcion=p=>({valor:p.nombre,detalle:categorias[p.categoria]+' · '+(p.valor===null?'sin valor':pesos(p.valor))});
  const generales={titulo:'Todas las especialidades',opciones:alfa(activas.filter(p=>p.especialidad_id===null).map(opcion))};
  const antes={titulo:'Registradas antes, fuera de Configuración',opciones:alfa([...historial.values()]
    .filter(h=>!prestacionDe(h.nombre)&&(!e||h.especialidades.has(e.nombre.toLowerCase())))
    .map(h=>({valor:h.nombre,detalle:h.n?'Valor promedio '+pesos(Math.round(h.suma/h.n)):'Sin valor registrado'})))};
  if(e)return [{titulo:e.nombre,opciones:alfa(activas.filter(p=>p.especialidad_id===e.id).map(opcion))},generales,antes];
  const por=new Map();
  for(const p of activas)if(p.especialidad_id!==null){const t=nombreEspDe(p.especialidad_id);por.set(t,[...(por.get(t)||[]),opcion(p)]);}
  return [...[...por].sort((a,b)=>a[0].localeCompare(b[0],'es')).map(([titulo,l])=>({titulo,opciones:alfa(l)})),generales,antes];
}
// Al elegir una prestación de otra especialidad sin especialidad elegida, la encuesta toma esa especialidad.
function alElegirPrestacion(v){
  const p=prestacionDe(v), destino=p&&nombreEspDe(p.especialidad_id);
  if(!destino||espElegida())return;
  asegurar(field('especialidad'),destino);
  llenar(field('profesional'),profesionalesDe(destino),'Sin dato',false);
  ayudaPrestacion();
}
function ayudaPrestacion(){
  const v=field('prestacion').value.trim(), p=prestacionDe(v), e=espElegida();
  if(!v){
    // Sin prestación escrita: cuántas ofrece la especialidad elegida, para que el filtro se note.
    const propias=e?catalogo.prestaciones.filter(p=>p.activo&&p.especialidad_id===e.id).length:0, generales=catalogo.prestaciones.filter(p=>p.activo&&p.especialidad_id===null).length;
    return ayudaCampo.textContent=e?`${propias} de ${e.nombre}${generales?` y ${generales} para todas las especialidades`:''}.`:'';
  }
  if(!p)return ayudaCampo.textContent='No está en Configuración: se guarda sin categoría.';
  const otra=p.especialidad_id!==null&&e&&p.especialidad_id!==e.id?` · Es de ${nombreEspDe(p.especialidad_id)}, no de ${e.nombre}.`:'';
  ayudaCampo.textContent=categorias[p.categoria]+(p.valor===null?' · sin valor en Configuración':' · valor de Configuración '+pesos(p.valor))+otra;
}
// Al elegir una prestación se propone su valor: el de Configuración o, si no lo tiene, el promedio registrado.
field('prestacion').addEventListener('input',ayudaPrestacion);
field('prestacion').addEventListener('change',()=>{
  const v=field('prestacion').value.trim(), p=prestacionDe(v), h=historial.get(v.toLowerCase());
  const sugerido=p?.valor??(h?.n?Math.round(h.suma/h.n):null);
  if(sugerido!==null&&(!field('valor').value||valorAuto)){field('valor').value=sugerido.toLocaleString('es-CL');valorAuto=true;}
  ayudaPrestacion();
});
$('especialidad-agenda').addEventListener('change',()=>llenar($('profesional-agenda'),profesionalesDe($('especialidad-agenda').value),'Sin asignar',false));
// Elegir el profesional fija la especialidad de la agenda si aún no coincide.
$('profesional-agenda').addEventListener('change',()=>{
  const p=catalogo.profesionales.find(p=>p.nombre===$('profesional-agenda').value), e=p&&catalogo.especialidades.find(e=>e.id===p.especialidad_id);
  if(e&&$('especialidad-agenda').value!==e.nombre)asegurar($('especialidad-agenda'),e.nombre);
});
function usarCatalogo(c){
  catalogo=c&&Array.isArray(c.especialidades)?c:catalogoVacio();
  poblar();config.render();
}
async function cambiarCatalogo(accion,tabla,item){
  usarCatalogo(modo==='demo'?editarCatalogo(catalogo,accion,tabla,item,usadosDemo):await api('catalogo/'+accion,{tabla,...item}));
}
// Modo de prueba: códigos usados por cada pregunta, para aplicar las mismas reglas que la base.
function usadosDemo(p){
  const usados=new Set();
  for(const r of datos.encuestas){
    if(p.clave==='motivo'&&r.motivo)usados.add(r.motivo);
    else if(p.clave==='edad')usados.add(r.edad);
    else if(!p.clave&&r.respuestas&&Object.hasOwn(r.respuestas,String(p.id)))usados.add(String(r.respuestas[p.id]));
  }
  if(!p.clave)for(const r of datos.respuestas)if(r.pregunta===String(p.id))usados.add(String(r.valor));
  return usados;
}
// Respuestas agregadas: las del servidor o, en prueba, las de ejemplo más las registradas en la pestaña.
function respuestasPanel(){
  if(modo!=='demo')return datos.respuestas;
  const cfg=cfgEnc(), propias=[];
  for(const r of datos.encuestas)for(const [k,v] of Object.entries(r.respuestas||{}))
    propias.push({mes:r.mes,tipo:r.tipo,pregunta:k,valor:cfg.adicionales.find(p=>String(p.id)===k)?.tipo==='texto'?null:v,n:r.n});
  return [...datos.respuestas,...propias];
}
// Encuestas del mes con el paciente (sin RUT ni teléfono) y sus faltas previas.
async function listarMes(m){
  if(modo!=='demo')return api('registros/listar',{mes:m});
  // Modo de prueba: solo las encuestas registradas en esta pestaña, con su cita de prueba.
  const diaDe=cita=>turnos.demoCita(cita)?.dia??'';
  return datos.encuestas.filter(r=>r.cita&&r.mes===m).map(r=>{const c=turnos.demoCita(r.cita), ev=datos.reincidencia.find(e=>e.cita===r.cita);
    const previas=ev&&c?datos.reincidencia.filter(e=>e.p===ev.p&&e.cita!==r.cita&&esFalta(e.tipo)&&diaDe(e.cita)<=c.dia).length:null;
    return {...r,id:r.cita,dia:c?.dia??null,hora:c?.hora??null,nombre:c?.nombre??null,box:c?.box??null,previas};});
}
const config=configuracion({leer:()=>catalogo,cambiar:cambiarCatalogo,operar,avisar:aviso,registros:{
  meses:()=>[...new Set([mes,...datos.encuestas.map(r=>r.mes)])].sort().reverse(),
  async listar(m){
    if(!abierta())return [];
    return listarMes(m);
  },
  async eliminar(r){
    if(modo==='demo')quitarDemo(r.cita);else await api('registros/eliminar',{id:r.id});
    turnos.invalidar();
    try{await refrescar();}catch{}
  },
  editar(r){turnos.editar(r.dia,r.cita);ir('agenda');}
}});
function actualizar(data){
  datos={...vacios(),...data};detalle.mes=null;
  if(data.catalogo)usarCatalogo(data.catalogo);else poblar();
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
  // Catálogo base con valores y profesionales ficticios.
  const prestaciones=[['Consulta cardiología',32000],['Consulta medicina general',18000],['Ecografía abdominal',45000],['Sesión de kinesiología',15000]];
  const profesionales=[['Dra. Ana Ejemplo','Cardiología'],['Dr. Pablo Prueba','Medicina general'],['Dra. Carla Muestra','Radiología'],['Klgo. Tomás Demo','Kinesiología']];
  // Preguntas adicionales de ejemplo, con respuestas agregadas que muestran el cruce con las faltas.
  const op=nombres=>nombres.map((nombre,i)=>({codigo:'o'+(i+1),nombre,ayuda:null,accion:null,activo:true}));
  usarCatalogo(catalogoInicial(Object.fromEntries(prestaciones),profesionales,[
    {nombre:'¿Se envió recordatorio el día anterior?',tipo:'si_no',aplica:'todas',opciones:opcionesSiNo.map(o=>({...o}))},
    {nombre:'Medio de contacto con el paciente',ayuda:'Por dónde se habló o se intentó hablar.',tipo:'seleccion',aplica:'inasistencia',opciones:op(['Llamada','WhatsApp','Correo','Sin contacto'])},
    {nombre:'Días entre la reserva y la cita',tipo:'numero',aplica:'todas',opciones:[]}]));
  const respuestasPrueba=(periodo,e)=>[
    ...[['nsp','si',6],['nsp','no',22],['tardia','si',4],['tardia','no',9],['asistio','si',58],['asistio','no',27]].map(([tipo,valor,n])=>({mes:periodo,tipo,pregunta:'3',valor,n:Math.round(n*e)})),
    ...[['nsp','o1',14],['nsp','o2',9],['nsp','o4',7],['tardia','o1',5],['tardia','o2',6],['tardia','o3',2]].map(([tipo,valor,n])=>({mes:periodo,tipo,pregunta:'4',valor,n:Math.round(n*e)})),
    ...[['nsp',21,12],['nsp',7,10],['tardia',14,8],['asistio',5,40],['asistio',12,30]].map(([tipo,valor,n])=>({mes:periodo,tipo,pregunta:'5',valor,n:Math.round(n*e)}))].filter(r=>r.n);
  const categoria=n=>prestacionDe(n)?.categoria||null;
  const ejemplo=(periodo,escala)=>[...Object.keys(motivos).map((motivo,i)=>{
    const n=Math.round([16,12,10,7,6,5,4,3,2,1][i]*escala), [prestacion,precio]=prestaciones[i%4], [profesional,especialidad]=profesionales[i%4], conValor=i<8?n:0;
    return {mes:periodo,tipo:i===7||i%2===0?'nsp':'tardia',edad:edades[i%6],especialidad,motivo,
      recuperacion:['pendiente','si','no'][i%3],prestacion,categoria:categoria(prestacion),profesional,valor:conValor*precio,con_valor:conValor,n};
  }),...prestaciones.map(([prestacion,precio],i)=>{const n=Math.round([40,25,12,18][i]*escala);
    return {mes:periodo,tipo:'asistio',edad:'Sin dato',especialidad:profesionales[i][1],motivo:null,recuperacion:null,prestacion,categoria:categoria(prestacion),
      profesional:profesionales[i][0],valor:n*precio,con_valor:n,n};})].filter(r=>r.n);
  // Seis pacientes faltan dos veces este mes y once ya habían faltado el mes anterior.
  const eventosPrueba=[...Array.from({length:66},(_,i)=>({p:i<60?i+1:i-59,mes,tipo:'nsp'})),
    ...Array.from({length:52},(_,i)=>({p:i<11?50+i:200+i,mes:previo,tipo:'nsp'}))];
  actualizar({encuestas:[...ejemplo(mes,1),...ejemplo(previo,.8)],meses:[],citas:[{mes:previo,n:500},{mes,n:520}],reincidencia:eventosPrueba,
    respuestas:[...respuestasPrueba(mes,1),...respuestasPrueba(previo,.8)]});
  controles();aviso();alConectar();
};
$('actualizar').onclick=$('actualizar-consolidado').onclick=()=>operar(refrescar);
form.onsubmit=e=>{
  e.preventDefault();if(!abierta()) return;
  if(!seleccion) return aviso('Despliega la tarjeta de un paciente en Agenda para registrar su encuesta.',true);
  let row;
  try {row=encuesta({...Object.fromEntries(new FormData(form)),respuestas:leerAdicionales(true)},catalogo.preguntas);}catch(err){return aviso(err.message,true);}
  guardarEncuesta(seleccion,row);
};
// La tarjeta muestra el resultado sin mover la página. Si la cita ya tenía encuesta, se corrige esa.
// rapida: «Asistió» marcado desde el encabezado de la tarjeta, sin abrir la encuesta.
function guardarEncuesta(paciente,row,rapida=false){
  const edicion=paciente.hecha, categoria=prestacionDe(row.prestacion)?.categoria||null;
  const guardado={...row,categoria};delete guardado.cita;delete guardado.mes;
  let guardada=false;
  return operar(async()=>{
    if(modo==='demo'){
      const previa=datos.encuestas.find(r=>r.cita===row.cita), evento=datos.reincidencia.find(e=>e.cita===row.cita);
      if(previa&&!edicion) return aviso('Esta cita ya tiene una encuesta.',true);
      if(previa)Object.assign(previa,{...row,categoria,con_valor:row.valor===null?0:1});
      else datos.encuestas.push({...row,categoria,n:1,con_valor:row.valor===null?0:1});
      if(evento)evento.tipo=row.tipo;
      else datos.reincidencia.push({p:'prueba:'+(paciente.rut||paciente.nombre),mes:row.mes,tipo:row.tipo,cita:row.cita});
    } else await api(edicion?'registros/editar':'encuestas',row);
    guardada=true;
    turnos.marcar(paciente,guardado);
    // El formulario puede estar abierto en otra tarjeta: solo se limpia si era el de esta cita.
    if(!rapida||seleccion?.cita===paciente.cita)form.reset();
    // Una corrección puede cambiar las faltas previas de otras citas del paciente.
    if(edicion){config.invalidar();try{await turnos.recargar();}catch{}}
    const listo=rapida?`${paciente.nombre} quedó como «Asistió». Para agregar la prestación, despliega la tarjeta y edita la encuesta.`
      :edicion?'Cambios guardados. Los indicadores se recalcularon.':modo==='demo'?'Encuesta de prueba agregada en esta pestaña.':'Encuesta guardada en Supabase.';
    try {await refrescar();aviso(listo,false,false);}
    catch{aviso('Encuesta guardada. Actualiza los indicadores para ver el cambio.',true);}
  },!rapida).then(()=>{if(guardada)turnos.enfocar(rapida?paciente.cita:undefined);return guardada;});
}

const tabla=(cols,rows,pie)=>`<div class="table"><table><thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody>${pie?`<tfoot><tr>${pie.map(v=>`<td>${v}</td>`).join('')}</tr></tfoot>`:''}</table></div>`;
const vacio='<p class="empty">Sin registros para esta selección.</p>';
// Una barra por grupo (total de eventos), además de los números de la tabla.
function desglose(rows){
  if(!rows.length)return vacio;
  const max=Math.max(1,...rows.map(r=>r.nsp+r.anuladas));
  return tabla(['Grupo','NSP','Anulaciones','Total','Valor no percibido','<span class="sr">Distribución</span>'],rows.map(r=>[html(r.nombre),r.nsp,r.anuladas,r.nsp+r.anuladas,
    valorTexto(r.valor,r.estimado),`<span class="barra simple" aria-hidden="true"><i data-w="${100*(r.nsp+r.anuladas)/max}"></i></span>`]));
}
// Los anchos de las barras se fijan por CSSOM: la política de seguridad no admite estilos en línea.
function anchos(raiz){for(const el of raiz.querySelectorAll('[data-w]'))el.style.width=Math.max(0,Math.min(100,+el.dataset.w))+'%';}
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
  $('por-edad').innerHTML=$('por-especialidad').innerHTML=$('evolucion').innerHTML=$('prestaciones-mes').innerHTML=$('categorias-mes').innerHTML=$('profesionales-mes').innerHTML=lineasEsq(5);
  $('hallazgos').innerHTML=Array.from({length:4},(_,i)=>`<li class="esq-item" aria-hidden="true">${esq(i%2?'media':'larga')}</li>`).join('');
}
function panel(){
  if(cargandoPanel) return esqueletoPanel();
  for(const id of ['indicadores','consolidado'])$(id).removeAttribute('aria-busy');
  const cfg=cfgEnc(), f=filtros(), tarifa=tarifario(catalogo,datos.encuestas), a=analizar(datos.encuestas,f,cfg,tarifa), filas=consolidar(datos.encuestas,datos.citas,datos.reincidencia,cfg,tarifa);
  const re=reincidencia(datos.reincidencia,f.mes);
  // Las faltas del filtro y, debajo, todas las encuestas registradas con esos filtros (incluidas las de «Asistió»).
  $('resumen').innerHTML=`<div class="metrics">${kpi(f.tipo?html(eventos[f.tipo]):'Faltas registradas',a.total,`De ${cantidad(a.encuestas,'encuesta','encuestas')} · ${num(a.asistio)} «Asistió»`)+
    kpi('Inasistencias',a.nsp,cantidad(a.anuladas,'anulación','anulaciones'))+
    kpi('Valor no percibido',valorTexto(a.valorPerdido,a.valorEstimado),f.tipo==='anticipada'?'No se valoriza: el cupo se pudo reasignar':a.total?detalleValor(a):'Sin faltas con estos filtros')+
    kpi('Sin respuesta',a.sinContacto+a.rechazo,`${a.sinContacto} no contestan · ${a.rechazo} rechazos`)+kpi('Cupos recuperados',a.recuperados,`De ${a.verificados} verificados`)+
    kpi('Pacientes reincidentes',re.reincidentes,re.pacientes?`${pct1(re.pct)} de ${re.pacientes} pacientes con faltas${f.mes?' en el mes':''}`:'Sin faltas de pacientes de la agenda')}</div>`;
  $('base').textContent=`${a.base} de ${a.total} registros · Barras de frecuencia y línea de porcentaje acumulado. ${f.tipo?'':'Se excluyen anulaciones con 24 h o más.'}`;
  pareto(a.pareto);
  $('por-edad').innerHTML=desglose(a.edades);
  $('por-especialidad').innerHTML=desglose(a.especialidades);
  const conAgenda=filas.filter(m=>m.completa&&(!f.mes||m.mes===f.mes));
  const t=tasas(conAgenda.map(m=>({atendidas:m.atendidas,nsp:m.nsp,anuladas:m.tardias})));
  $('tasas').innerHTML=conAgenda.length?`<div class="metrics">${kpi('Tasa NSP',pct(t.nspPct),`${t.nsp} / ${t.base} citas`)+kpi('Tasa combinada',pct(t.combinada),`${t.nsp+t.anuladas} / ${t.total} citas`)+kpi('Meta preliminar',meta+' %','Indicador combinado')+kpi('Meses con agenda',conAgenda.length,'Tasas sobre citas cargadas')}</div>`
    :'<p class="empty">Carga la agenda del mes en Agenda para calcular las tasas.</p>';
  consolidado(filas);
  anchos(document.querySelector('main'));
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
    $('hallazgos').replaceChildren();$('tendencia').innerHTML=$('evolucion').innerHTML=$('prestaciones-mes').innerHTML=$('categorias-mes').innerHTML=$('profesionales-mes').innerHTML=$('respuestas-mes').innerHTML=$('motivos-mes').innerHTML='';
    return;
  }
  const ant=k=>p&&{mes:p.mes,valor:p[k]};
  const sobre=m.combinada!==null&&m.combinada>meta;
  $('kpis').innerHTML=`<div class="metrics kpis">${
    kpi('Tasa combinada',pct1(m.combinada),`${m.combinada===null?'Falta la agenda completa del mes':sobre?'▲ Sobre la meta de '+meta+'\u00a0%':'✓ Dentro de la meta de '+meta+'\u00a0%'}${delta(m.combinada,ant('combinada'),true,'pp')}`,'destacada')+
    kpi('Tasa NSP',pct1(m.nspPct),`${m.nsp} no asistieron${delta(m.nspPct,ant('nspPct'),true,'pp')}`)+
    kpi('Citas agendadas',num(m.agendadas),`${m.atendidas===null?'Atendidas: falta la agenda completa del mes':`${num(m.atendidas)} atendidas: ${num(m.asistencias)} con «Asistió» y ${num(m.sinEncuesta)} sin encuesta`}${delta(m.agendadas,ant('agendadas'),false,'')}`)+
    kpi('Cupos perdidos',num(m.perdidos),`${m.faltas} faltas · ${m.recuperados} recuperados${delta(m.perdidos,ant('perdidos'),true,'')}`)+
    kpi('Cupos recuperados',pct1(m.recuperadosPct),`${m.verificados} de ${m.faltas} faltas verificadas${delta(m.recuperadosPct,ant('recuperadosPct'),false,'pp')}`)+
    kpi('Reincidencia',pct1(m.reincidenciaPct),`${m.reincidentes} de ${m.pacientes} pacientes con faltas${delta(m.reincidenciaPct,ant('reincidenciaPct'),true,'pp')}`)+
    kpi('Valor no percibido',valorTexto(m.valorPerdido,m.valorEstimado),`${m.faltas?detalleValor(m):'Sin faltas en el mes'}${delta(m.valorPerdido,ant('valorPerdido'),true,'$')}`)+
    kpi('Atenciones registradas',num(m.asistencias),`Encuestas «Asistió» · ${pesos(m.valorAtendido)}${delta(m.asistencias,ant('asistencias'),false,'')}`)+
    kpi('Contactabilidad',pct1(m.contacto),`Faltas en que se habló con el paciente${delta(m.contacto,ant('contacto'),false,'pp')}`)+
    kpi('Motivo principal',m.motivo?html(m.motivo.nombre):'Sin motivo',m.motivo?`${pct1(m.motivo.parte)} de las faltas con motivo`:'Registra encuestas con motivo','texto')
  }</div>`;
  $('hallazgos').replaceChildren(...hallazgos(m,p).map(t=>Object.assign(document.createElement('li'),{textContent:t})));
  tendencia(filas.slice(-12),m.mes);
  // Prestación con su categoría (etiqueta con texto), y los mismos totales por categoría y por profesional.
  // Cada tabla suma lo mismo que las tarjetas: las encuestas sin prestación o sin profesional van en su propia fila.
  const grupos=(rows,primera,nombre=p=>html(p.nombre))=>tabla([primera,'Asistió','Faltas','Valor atendido','Valor no percibido'],
    rows.map(p=>[p.sin?`<span class="sin-dato">${html(p.nombre)}</span>`:nombre(p),num(p.asistio),num(p.faltas),pesos(p.valorAtendido),valorTexto(p.valorPerdido,p.estimado)]),
    ['Total',num(m.asistencias),num(m.faltas),pesos(m.valorAtendido),valorTexto(m.valorPerdido,m.valorEstimado)]);
  const nota=m.valorEstimado?'<p class="nota-valor">≈ incluye valor estimado para las faltas sin valor registrado (ver «Cómo se calcula»).</p>':'';
  const sinRegistros='<p class="empty">Aún no hay asistencias ni faltas registradas este mes.</p>';
  $('prestaciones-mes').innerHTML=m.prestaciones.length?grupos(m.prestaciones,'Prestación',p=>`${html(p.nombre)} <span class="etiqueta ${p.categoria||'sin'}">${p.categoria?categorias[p.categoria]:'Sin categoría'}</span>`)+nota:sinRegistros;
  $('categorias-mes').innerHTML=m.categorias.length?grupos(m.categorias,'Categoría')+nota:sinRegistros;
  $('profesionales-mes').innerHTML=m.profesionales.length?grupos(m.profesionales,'Profesional')+nota:sinRegistros;
  $('evolucion').innerHTML=tabla(['Mes','Citas','Atendidas','NSP','Anul. &lt;24 h','% NSP','% combinada','Cupos perdidos','Valor no percibido','Reincidentes'],
    [...filas].reverse().map(r=>[`<button class="plain" data-mes="${html(r.mes)}"${r.mes===m.mes?' aria-current="true"':''}>${html(nombreMes(r.mes))}</button>`,
      num(r.agendadas),num(r.atendidas),r.nsp,r.tardias,pct1(r.nspPct),pct1(r.combinada),r.perdidos,valorTexto(r.valorPerdido,r.valorEstimado),r.reincidentes]));
  $('evolucion').querySelectorAll('[data-mes]').forEach(b=>b.onclick=()=>{$('mes-consolidado').value=b.dataset.mes;panel();});
  respuestasMes(m.mes);
  motivosMes(m.mes);
}
// Reporte de motivos con los pacientes del mes. Los nombres se piden solo al ver el consolidado.
function motivosMes(m){
  const caja=$('motivos-mes');
  if(vista!=='consolidado'||!modo)return;
  if(detalle.mes===m)return pintarMotivos(detalle.filas);
  if(detalle.pedido?.mes===m)return;
  caja.innerHTML=lineasEsq(4);caja.setAttribute('aria-busy','true');
  const pedido={mes:m};detalle.pedido=pedido;
  listarMes(m).then(filas=>{
    if(detalle.pedido!==pedido)return;
    detalle={mes:m,filas,pedido:null};
    if($('mes-consolidado').value===m)pintarMotivos(filas);
  },e=>{
    if(detalle.pedido!==pedido)return;
    detalle.pedido=null;caja.removeAttribute('aria-busy');
    caja.innerHTML=`<div class="empty"><p>${html(e.status?e.message:'No se pudo cargar el detalle de pacientes. Comprueba la conexión.')}</p><button class="outline" data-reintentar>Reintentar</button></div>`;
    caja.querySelector('[data-reintentar]').onclick=()=>motivosMes(m);
  });
}
const fechaCorta=d=>new Date(d+'T12:00:00').toLocaleDateString('es-CL',{weekday:'short',day:'numeric',month:'short'});
const estadoCorto={nsp:'No asistió',tardia:'Anuló < 24 h',posterior:'Anuló tras el inicio'};
const cupo={si:['bien','✓ Se ocupó'],no:['mal','✕ No se ocupó'],pendiente:['neutro','? Sin verificar']};
function pintarMotivos(filas){
  const caja=$('motivos-mes');caja.removeAttribute('aria-busy');
  const cfg=cfgEnc(), tarifa=tarifario(catalogo,datos.encuestas);
  const faltas=filas.filter(r=>esFalta(r.tipo)), anticipadas=filas.filter(r=>r.tipo==='anticipada').length;
  const nota=anticipadas?` No incluye ${cantidad(anticipadas,'anulación','anulaciones')} con 24 h o más, que no cuentan como falta.`:'';
  if(!faltas.length)return caja.innerHTML=`<p class="empty">Sin faltas registradas este mes.${nota}</p>`;
  // Una encuesta por fila: su valor registrado o estimado, como en las tarjetas.
  const valorDe=rs=>valorizar(rs.map(r=>({...r,n:1,con_valor:r.valor==null?0:1})),tarifa);
  const opcion=c=>cfg.motivo.opciones.find(o=>o.codigo===c), orden=c=>{const i=cfg.motivo.opciones.findIndex(o=>o.codigo===c);return i<0?999:i;};
  const grupos=new Map();
  for(const r of faltas){const k=r.motivo||'';if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(r);}
  const lista=[...grupos].sort((a,b)=>b[1].length-a[1].length||orden(a[0])-orden(b[0]));
  const max=lista[0][1].length, total=valorDe(faltas);
  const conPrevias=faltas.filter(r=>r.previas>0).length;
  if(abiertos===null)abiertos=new Set([lista[0][0]]);
  const fila=r=>{
    const v=valorDe([r]), nombre=r.nombre?html(r.nombre):'<span class="sin-dato">Cita sin agenda</span>';
    const marcas=[r.previas>0?`<span class="chip reincide">↻ ${cantidad(r.previas,'falta previa','faltas previas')}</span>`:'',
      r.motivo==='reincidente'&&r.previas===0?'<span class="chip alerta">Sin faltas previas en la agenda</span>':''].join('');
    const valor=r.recuperacion==='si'?'<span class="sin-dato">Cupo ocupado</span>':r.valor!=null?pesos(r.valor):v.estimado?'≈ '+pesos(v.estimado):'<span class="sin-dato">Sin valor</span>';
    const [clase,texto]=cupo[r.recuperacion]||cupo.pendiente;
    return `<tr><td data-l="Paciente"><strong>${nombre}</strong>${marcas?`<span class="marcas">${marcas}</span>`:''}${r.motivo==='otro'&&r.otro?`<small>«${html(r.otro)}»</small>`:''}</td>
      <td data-l="Cita">${r.dia?`${html(fechaCorta(r.dia))} · ${html(r.hora||'')}`:'—'}${r.box?`<small>${html(r.box)}</small>`:''}</td>
      <td data-l="Atención">${html(r.especialidad)}<small>${html(r.profesional||'Sin profesional')}${r.prestacion?' · '+html(r.prestacion):''}</small></td>
      <td data-l="Estado">${estadoCorto[r.tipo]||html(eventos[r.tipo]||r.tipo)}</td>
      <td data-l="Cupo"><span class="chip ${clase}">${texto}</span></td>
      <td data-l="Valor">${valor}</td>
      <td>${r.dia&&r.cita?`<button class="outline abrir" data-cita="${html(r.cita)}" aria-label="Abrir la cita de ${html(r.nombre||'paciente')}, ${html(fechaCorta(r.dia))} ${html(r.hora||'')}">Abrir</button>`:''}</td></tr>`;
  };
  const previasTexto=!conPrevias?'':conPrevias===faltas.length?(faltas.length===1?'; es de un paciente con faltas previas':'; todas son de pacientes con faltas previas')
    :`; ${conPrevias} ${conPrevias===1?'es':'son'} de pacientes con faltas previas`;
  caja.innerHTML=`<p class="resumen-motivos">${cantidad(faltas.length,'falta','faltas')} en ${cantidad(lista.length,'motivo','motivos')}${previasTexto}. ${valorTexto(total.total,total.estimado)} no percibido.${nota}</p>`+
    lista.map(([codigo,rs])=>{
      const o=opcion(codigo), v=valorDe(rs), recuperados=rs.filter(r=>r.recuperacion==='si').length;
      const ordenados=[...rs].sort((a,b)=>(a.dia||'9').localeCompare(b.dia||'9')||(a.hora||'').localeCompare(b.hora||''));
      return `<details class="motivo" data-motivo="${html(codigo)}"${abiertos.has(codigo)?' open':''}>
        <summary><span class="m-nombre"><b>${html(o?.nombre||codigo||'Sin motivo')}</b><small>${cantidad(rs.length,'paciente','pacientes')} · ${pct1(100*rs.length/faltas.length)} de las faltas · ${cantidad(recuperados,'cupo recuperado','cupos recuperados')}</small></span>
          <span class="barra simple" aria-hidden="true"><i data-w="${100*rs.length/max}"></i></span>
          <span class="m-valor"><b>${valorTexto(v.total,v.estimado)}</b><small>no percibido</small></span></summary>
        ${o?.accion?`<p class="accion-motivo"><b>Acción sugerida:</b> ${html(o.accion)}</p>`:''}
        <div class="table"><table class="apilada pacientes"><thead><tr><th>Paciente</th><th>Cita</th><th>Atención</th><th>Estado</th><th>Cupo</th><th>Valor</th><th><span class="sr">Acciones</span></th></tr></thead>
        <tbody>${ordenados.map(fila).join('')}</tbody></table></div></details>`;
    }).join('');
  anchos(caja);
  caja.querySelectorAll('details.motivo').forEach(d=>d.addEventListener('toggle',()=>{d.open?abiertos.add(d.dataset.motivo):abiertos.delete(d.dataset.motivo);}));
  caja.querySelectorAll('button.abrir').forEach(b=>b.onclick=()=>{const r=filas.find(x=>x.cita===b.dataset.cita);if(r){turnos.editar(r.dia,r.cita);ir('agenda');}});
}
// Imprimir: el reporte del mes con todos los motivos desplegados.
$('imprimir-reporte').onclick=()=>{
  const cerrados=[...document.querySelectorAll('#motivos-mes details:not([open])')];
  cerrados.forEach(d=>d.open=true);
  $('impreso').textContent=`Covadonga · Consolidado de ${nombreMes($('mes-consolidado').value)} · impreso el ${new Date().toLocaleDateString('es-CL')}`;
  addEventListener('afterprint',()=>cerrados.forEach(d=>d.open=false),{once:true});
  print();
};
// Preguntas adicionales del mes: por opción, encuestas y faltas (barra de dos partes con leyenda y tabla).
function respuestasMes(elegido){
  const cfg=cfgEnc(), preguntas=resumenRespuestas(respuestasPanel(),elegido,cfg);
  if(!cfg.adicionales.length)return $('respuestas-mes').innerHTML='<p class="empty">Aún no hay preguntas adicionales. Créalas en Configuración › Preguntas de la encuesta para cruzarlas con las faltas.</p>';
  if(!preguntas.length)return $('respuestas-mes').innerHTML='<p class="empty">Las preguntas adicionales activas aún no tienen respuestas este mes.</p>';
  const leyenda=q=>'<div class="leyenda" aria-hidden="true"><span><i class="falta"></i>Faltas</span>'+(q.opciones.some(o=>o.n>o.faltas)?'<span><i class="resto"></i>Asistió o anuló con 24 h o más</span>':'')+'</div>';
  $('respuestas-mes').innerHTML=preguntas.map(q=>{
    const cabeza=`<div class="respuesta-cabeza"><h3>${html(q.nombre)}</h3><p class="sub">${num(q.n)} ${q.n===1?'respuesta':'respuestas'} · ${html(aplicaPregunta[q.aplica])}${q.activo?'':' · Inactiva'}</p></div>`;
    if(!q.n)return `<section class="respuesta">${cabeza}<p class="empty">Sin respuestas este mes.</p></section>`;
    if(q.opciones){
      const max=Math.max(1,...q.opciones.map(o=>o.n));
      return `<section class="respuesta">${cabeza}${leyenda(q)}`+tabla(['Respuesta','<span class="sr">Distribución</span>','Encuestas','Faltas','% faltas'],q.opciones.map(o=>[
        html(o.nombre)+(o.activo?'':' <small>(inactiva)</small>'),
        `<span class="barra" role="img" aria-label="${html(`${o.nombre}: ${o.n} encuestas, ${o.faltas} faltas`)}"><i class="falta" data-w="${100*o.faltas/max}"></i><i class="resto" data-w="${100*(o.n-o.faltas)/max}"></i></span>`,
        num(o.n),num(o.faltas),pct1(porcentaje(o.faltas,o.n))]))+'</section>';
    }
    if(q.tipo==='numero')return `<section class="respuesta">${cabeza}<div class="metrics mini">${kpi('Promedio',dec(q.promedio),`Entre ${num(q.minimo)} y ${num(q.maximo)}`)+
      kpi('En las faltas',dec(q.promedioFaltas),'Promedio de NSP y anulaciones tardías')+kpi('Si asistió',dec(q.promedioAsistio),'Promedio de las asistencias')}</div></section>`;
    return `<section class="respuesta">${cabeza}<p class="sub">Respuestas de texto: se leen en la tarjeta de cada paciente.</p></section>`;
  }).join('');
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
// Pareto en un solo eje (0 a 100 %): barras con la frecuencia de cada motivo, línea con el acumulado y
// referencia del 80 %. Se dibuja al ancho real; cada motivo muestra su detalle con el cursor o con Tab.
function pareto(rows){
  const caja=$('pareto');
  if(!rows.length)return caja.innerHTML=vacio;
  caja.innerHTML=`<div class="leyenda" aria-hidden="true"><span><i class="resto"></i>Frecuencia</span><span><i class="linea"></i>Acumulado</span><span><i class="ref"></i>Referencia 80 %</span></div><div class="grafico-pareto">
    <svg role="group" aria-label="Pareto de motivos: frecuencia y porcentaje acumulado; detalle en la tabla"></svg><div class="tooltip" role="status" hidden></div></div>`+
    tabla(['Motivo','Citas','Frecuencia','Acumulado'],rows.map((r,i)=>[`${i+1}. ${html(r.nombre)}`,r.cantidad,pct(r.parte),pct(r.acumulado)]));
  const g=caja.querySelector('.grafico-pareto'), svg=g.querySelector('svg'), tip=g.querySelector('.tooltip');
  const W=Math.min(900,Math.max(300,g.clientWidth||820)),H=250,L=46,R=50,T=14,B=30, alto=H-T-B, ancho=W-L-R;
  const y=v=>T+alto*(1-v/100), banda=ancho/rows.length, w=Math.min(24,banda*.6), x=i=>L+banda*(i+.5);
  let dibujo='';
  for(const v of [0,25,50,75,100])dibujo+=`<path d="M${L} ${y(v)}H${L+ancho}" class="grilla"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end">${v} %</text>`;
  rows.forEach((r,i)=>{
    const top=y(r.parte), h=y(0)-top, rr=Math.min(4,h/2), detalle=`${i+1}. ${r.nombre}: ${r.cantidad} citas, ${pct1(r.parte)}; acumulado ${pct1(r.acumulado)}`;
    dibujo+=`<g class="mes" tabindex="0" data-i="${i}" aria-label="${html(detalle)}"><rect x="${L+banda*i}" y="${T}" width="${banda}" height="${alto}" class="zona"/>${h>0?
      `<path class="columna actual" d="M${x(i)-w/2} ${y(0)}V${top+rr}a${rr} ${rr} 0 0 1 ${rr}-${rr}h${w-2*rr}a${rr} ${rr} 0 0 1 ${rr} ${rr}V${y(0)}Z"/>`:''}
      <text x="${x(i)}" y="${H-10}" text-anchor="middle">${i+1}</text></g>`;
  });
  const puntos=rows.map((r,i)=>[x(i),y(r.acumulado)]);
  dibujo+=`<path d="M${L} ${y(80)}H${L+ancho}" class="meta"/><text x="${L+ancho+6}" y="${y(80)+4}" class="meta-texto">80 %</text>`+
    `<polyline class="acumulado" points="${puntos.map(p=>p.join(',')).join(' ')}"/>`+puntos.map(([px,py])=>`<circle class="punto" cx="${px}" cy="${py}" r="4"/>`).join('');
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=dibujo;
  for(const marca of svg.querySelectorAll('.mes')){
    const i=+marca.dataset.i, r=rows[i];
    const mostrar=()=>{
      tip.replaceChildren(Object.assign(document.createElement('strong'),{textContent:`${i+1}. ${r.nombre}`}),
        Object.assign(document.createElement('span'),{textContent:`${r.cantidad} citas · ${pct1(r.parte)} · acumulado ${pct1(r.acumulado)}`}));
      tip.hidden=false;
      tip.style.left=Math.min(Math.max(x(i)*g.clientWidth/W,110),g.clientWidth-110)+'px';
    };
    marca.addEventListener('pointerenter',mostrar);marca.addEventListener('focus',mostrar);
    marca.addEventListener('pointerleave',()=>{tip.hidden=true;});marca.addEventListener('blur',()=>{tip.hidden=true;});
  }
}
$('limpiar').onclick=()=>{resetFiltros();panel();};
document.querySelectorAll('#indicadores .filters select,#incluir,#mes-consolidado').forEach(el=>el.onchange=panel);
$('exportar').onclick=()=>{
  const cfg=cfgEnc(), f=filtros(), tarifa=tarifario(catalogo,datos.encuestas), a=analizar(datos.encuestas,f,cfg,tarifa), re=reincidencia(datos.reincidencia,f.mes);
  const filas=consolidar(datos.encuestas,datos.citas,datos.reincidencia,cfg,tarifa).filter(r=>!f.mes||r.mes===f.mes);
  const rows=[['Covadonga',modo==='demo'?'PRUEBA':'Recepción'],['Mes',f.mes||'Todos'],['Evento',eventos[f.tipo]||'Todas las faltas: NSP y anulaciones tardías o posteriores'],['Edad',f.edad?cfg.nombreEdad(f.edad):'Todas'],['Especialidad',f.especialidad||'Todas'],
    ['Encuestas registradas',a.encuestas],['Asistió',a.asistio],['Faltas o eventos del filtro',a.total],
    ['Valor no percibido',Math.round(a.valorPerdido)],['Valor registrado',Math.round(a.valorRegistrado)],['Valor estimado',Math.round(a.valorEstimado)],['Faltas sin valor',a.sinValor],['No contesta',a.sinContacto],['Rechaza',a.rechazo],['Cupos recuperados',a.recuperados],['Verificados',a.verificados],['Base Pareto',a.base],
    ['Pacientes con faltas',re.pacientes],['Pacientes reincidentes',re.reincidentes],
    ['Motivo','Citas','Porcentaje','Acumulado'],...a.pareto.map(r=>[r.nombre,r.cantidad,pct(r.parte),pct(r.acumulado)]),
    ...['edades','especialidades'].flatMap(k=>[[k,'NSP','Anulaciones','Valor no percibido'],...a[k].map(r=>[r.nombre,r.nsp,r.anuladas,Math.round(r.valor)])]),
    ['Consolidado (solo filtro de mes)','Citas','Atendidas (estimadas)','Asistencias registradas','Sin encuesta','NSP','Anuladas <24 h o posteriores','Tasa NSP','Combinada','Cupos perdidos',
      'Valor no percibido','Valor registrado','Valor estimado','Faltas sin valor','Valor atendido','Reincidentes'],
    ...filas.map(r=>[r.mes,r.agendadas,r.atendidas??'—',r.asistencias,r.sinEncuesta??'—',r.nsp,r.tardias,pct(r.nspPct),pct(r.combinada),r.perdidos,
      Math.round(r.valorPerdido),Math.round(r.valorRegistrado),Math.round(r.valorEstimado),r.sinValor,r.valorAtendido,r.reincidentes]),
    ['Prestación (solo filtro de mes)','Categoría','Mes','Asistió','Faltas','Valor atendido','Valor no percibido'],
    ...filas.flatMap(r=>r.prestaciones.map(p=>[p.nombre,p.categoria?categorias[p.categoria]:p.sin?'':'Sin categoría',r.mes,p.asistio,p.faltas,p.valorAtendido,Math.round(p.valorPerdido)])),
    ['Profesional (solo filtro de mes)','Mes','Asistió','Faltas','Valor atendido','Valor no percibido'],
    ...filas.flatMap(r=>r.profesionales.map(p=>[p.nombre,r.mes,p.asistio,p.faltas,p.valorAtendido,Math.round(p.valorPerdido)])),
    ['Pregunta adicional (solo filtro de mes)','Mes','Respuesta','Encuestas','Faltas'],
    ...filas.flatMap(r=>resumenRespuestas(respuestasPanel(),r.mes,cfg).flatMap(q=>q.opciones?q.opciones.map(o=>[q.nombre,r.mes,o.nombre,o.n,o.faltas])
      :[[q.nombre,r.mes,q.tipo==='numero'?'Promedio '+dec(q.promedio):'Texto',q.n,q.faltas]]))];
  const csv=rows.map(row=>row.map(v=>'"'+String(v).replace(/^[\s=+@-]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
  const aTag=document.createElement('a');aTag.download=`covadonga-${modo}-${f.mes||'periodo'}.csv`;
  aTag.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));aTag.click();setTimeout(()=>URL.revokeObjectURL(aTag.href),5000);
};
// El gráfico se redibuja al nuevo ancho cuando cambia el tamaño de la ventana.
let redibujo;
window.addEventListener('resize',()=>{clearTimeout(redibujo);redibujo=setTimeout(()=>{if((!$('consolidado').hidden||!$('indicadores').hidden)&&!cargandoPanel)panel();},150);});
window.addEventListener('pagehide',limpiarPrivado);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
actualizar(datos);controles();
if(Object.hasOwn(textos,location.hash.slice(1))) ir(location.hash.slice(1));
conectar();
