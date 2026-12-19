import { especialidades, eventos, esFalta, pesos } from './covadonga-datos.js';
import { filas, estados, desdeOCR, validarFila, rutValido, telefonos, formatearRut, formatearFono } from './covadonga-filas.js';
import { reconocer } from './covadonga-ocr.js';

const $ = id => document.getElementById(id);
const normal = s => s.normalize('NFD').replace(/\p{M}|[.\s+-]/gu,'').toLowerCase();
const ahora = () => new Date().toLocaleTimeString('sv-SE',{timeZone:'America/Santiago',hour:'2-digit',minute:'2-digit'});
const cantidad = (n,uno,varios) => n+' '+(n===1?uno:varios);
const clave = (hora,nombre) => hora+'|'+normal(nombre);
const celda = (tag, text) => {
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  return el;
};
// encuesta: abrir(r, lugar) prepara el formulario único dentro de la tarjeta (con los datos
// guardados si se está editando), mover(lugar) lo traslada sin perder lo escrito, cerrar() lo
// devuelve a su lugar y eliminar(r) borra la encuesta registrada de la cita. motivo(c) y respuestas(e)
// entregan los textos vigentes para el resumen de la tarjeta. asistio(r) registra «Asistió» sin encuesta.
export function agenda({encuesta, modo, operar, api, avisar}) {
  // abierto: día cuya lista se consultó. La agenda no guarda estados; el estado final viene de la encuesta.
  // desplegada: cita con la tarjeta abierta. preparada: cita cargada en el formulario.
  // editando: cita con encuesta cuyo formulario está abierto para corregirla.
  let lista=[], abierto='', lectura, controles=[], prueba=[], desplegada=null, preparada=null, cargandoDia=false, editando=null, enfocar=null;
  // fallos: aviso de «Asistió» que no se pudo guardar, por cita, para mostrarlo en la misma tarjeta.
  const fallos=new Map();
  const dia=()=>$('dia').value, nuevo=$('nuevo');
  $('dia').value=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'});
  $('especialidad-agenda').value = especialidades.at(-1);
  nuevo.elements.hora.value=ahora();
  function tarjeta(r) {
    const card=celda('article'), head=celda('button'), body=celda('div'), abierta=desplegada===r.cita;
    card.className='paciente'+(r.hecha?' hecha':'');
    head.type='button';head.className='persona';head.dataset.cita=r.cita;
    head.setAttribute('aria-expanded',String(abierta));
    head.setAttribute('aria-controls',body.id='tarjeta-'+r.cita);
    const datos=celda('span');
    // «Reservada» es la situación habitual y la de los ingresos manuales: no se repite en cada tarjeta.
    datos.append(celda('strong',`${r.hora}  ·  ${r.nombre}`),
      celda('small',[r.box,r.especialidad,...(r.profesional?[r.profesional]:[]),...(r.estado==='Reservada'?[]:['Medilink: '+r.estado])].join(' · ')));
    const marca=celda('span',r.hecha?`${eventos[r.tipo]||'Encuesta registrada'} ✓`:'Sin encuesta');
    marca.className='marca';
    // Reincidencia: faltas anteriores del mismo paciente (por RUT o nombre), con ícono y texto.
    if(r.previas>0){
      const reincide=celda('span',`↻ Reincidente · ${cantidad(r.previas,'falta previa','faltas previas')}`);
      reincide.className='reincide';
      datos.append(reincide);
    }
    head.append(datos,marca);
    head.onclick=()=>{
      desplegada=abierta?null:r.cita;editando=null;render();
      const actual=$('lista').querySelector(`[data-cita="${r.cita}"]`);
      actual?.focus();
      if(desplegada)actual?.closest('.paciente').scrollIntoView({block:'nearest'});
    };
    // Si el paciente llegó no hace falta la encuesta: un clic registra «Asistió».
    const cabeza=celda('div');
    cabeza.className='cabeza';cabeza.append(head);
    if(!r.hecha){
      const llego=celda('button','✓ Asistió');
      llego.type='button';llego.className='outline llego';
      llego.setAttribute('aria-label',`Marcar que asistió: ${r.nombre}, ${r.hora}`);
      llego.title='Llegó a la cita: registra «Asistió» sin llenar la encuesta';
      llego.onclick=async()=>{
        fallos.delete(r.cita);
        const ok=await encuesta.asistio(r);
        if(ok!==false)return;
        fallos.set(r.cita,$('mensaje').textContent||'No se pudo guardar.');
        render();
        $('lista').querySelector(`[data-cita="${r.cita}"]`)?.closest('.paciente').querySelector('.llego')?.focus();
      };
      cabeza.append(llego);
    }
    if(r.hecha)fallos.delete(r.cita);
    body.className='cuerpo';body.hidden=!abierta;
    const contacto=celda('p',`RUT ${r.rut||'sin dato'} · Teléfono `);
    contacto.className='contacto';
    if(!r.telefono)contacto.append('sin dato');
    r.telefono.split(', ').filter(Boolean).forEach((t,i)=>{
      const link=celda('a',t);link.href='tel:'+t;
      contacto.append(i?', ':'',link);
    });
    body.append(contacto);
    if(r.hecha&&editando===r.cita)body.append(celda('p','Corrige los datos y guarda los cambios. Los indicadores se recalculan.'));
    else if(r.hecha){
      // Resumen de la encuesta guardada, con opciones para corregirla o eliminarla.
      const e=r.encuesta||{};
      body.append(celda('p',['Encuesta registrada · Estado final: '+(eventos[r.tipo]||'sin detalle'),
        ...(e.motivo?['Motivo: '+encuesta.motivo(e.motivo)]:[]),...(e.profesional?['Profesional: '+e.profesional]:[]),
        ...(e.prestacion?['Prestación: '+e.prestacion+(e.valor!=null?' ('+pesos(e.valor)+')':'')]:[]),...encuesta.respuestas(e)].join(' · ')+'.'));
      const botones=celda('div'), cambiar=celda('button','Editar encuesta'), borrar=celda('button','Eliminar encuesta');
      botones.className='acciones-encuesta';cambiar.type=borrar.type='button';
      cambiar.className='outline';borrar.className='plain peligro';
      cambiar.onclick=()=>{editando=r.cita;render();};
      borrar.onclick=()=>encuesta.eliminar(r);
      botones.append(cambiar,borrar);
      body.append(botones);
    }
    card.append(cabeza);
    if(fallos.has(r.cita)){
      const fallo=celda('p','No se guardó «Asistió». '+fallos.get(r.cita));
      fallo.className='fallo';fallo.setAttribute('role','alert');
      card.append(fallo);
    }
    card.append(body);
    return card;
  }
  function render() {
    if(cargandoDia){
      // Skeleton mientras llega la lista del día desde Supabase.
      if(preparada){preparada=null;encuesta.cerrar();}
      $('lista').setAttribute('aria-busy','true');
      const fila=()=>{const t=celda('div');t.className='esq-tarjeta';t.setAttribute('aria-hidden','true');
        t.innerHTML='<span class="esq larga"></span><span class="esq media"></span>';return t;};
      return $('lista').replaceChildren(celda('p','Cargando pacientes del día…'),fila(),fila(),fila());
    }
    $('lista').removeAttribute('aria-busy');
    const q=normal($('buscar').value);
    const rows=lista.filter(r=>normal([r.nombre,r.rut,r.telefono,r.hora,r.box,r.especialidad].join(' ')).includes(q));
    $('lista').replaceChildren(celda('p',lista.length?`${cantidad(rows.length,'paciente','pacientes')} · ${lista.filter(r=>r.hecha).length} con encuesta`
      :abierto===dia()?'Aún no hay pacientes guardados este día. Pega la agenda de Medilink o agrega uno.':'Pulsa Abrir día para ver los pacientes guardados o pega la agenda del día.'),
      ...rows.map(tarjeta));
    // Un solo formulario de encuesta: va a la tarjeta desplegada si aún no tiene encuesta o si se está editando.
    const r=rows.find(r=>r.cita===desplegada&&(!r.hecha||r.cita===editando));
    const lugar=r&&document.getElementById('tarjeta-'+r.cita);
    if(lugar){
      const etapa=r.cita+(r.hecha?':editar':'');
      if(preparada===etapa)encuesta.mover(lugar);
      else {preparada=etapa;encuesta.abrir(r,lugar);}
    } else if(preparada){preparada=null;encuesta.cerrar();}
    // Al llegar desde Configuración, la tarjeta elegida queda a la vista.
    if(enfocar){
      const card=$('lista').querySelector(`[data-cita="${enfocar}"]`);
      if(card){enfocar=null;card.closest('.paciente').scrollIntoView({block:'start'});card.focus({preventScroll:true});}
    }
  }
  function actualizarSeleccion(){
    let n=0, repetidas=0;
    // Un paciente puede repetirse: solo se avisa si ya está a la misma hora.
    const vistas=new Set(lista.map(r=>clave(r.hora,r.nombre)));
    for(const c of controles) {
      if(c.usar.checked)n++;
      const k=clave(c.hora.value,c.nombre.value), repetida=!!c.nombre.value.trim()&&vistas.has(k);
      vistas.add(k);
      if(repetida)repetidas++;
      c.row.classList.toggle('repetida',repetida);
      c.nombre.title=repetida?'Ya aparece a esta hora. Se agregará de nuevo si queda marcada.':'';
      c.rut.classList.toggle('duda',!!c.rut.value&&!rutValido(c.rut.value));
      c.telefono.classList.toggle('duda',!!c.telefono.value&&!/^\+56[2-9]\d{8}(?:, \+56[2-9]\d{8}){0,2}$/.test(telefonos(c.telefono.value)));
    }
    $('conteo').textContent=[cantidad(controles.length,'cita','citas'),cantidad(n,'seleccionada','seleccionadas'),
      ...(repetidas?[cantidad(repetidas,'repetida a la misma hora','repetidas a la misma hora')]:[])].join(' · ');
    $('crear').disabled=n===0;
    $('crear').textContent=modo()==='demo'?`Agregar a prueba (${n})`:`Guardar en Supabase (${n})`;
  }
  const labels={usar:'Guardar',hora:'Hora',nombre:'Paciente',rut:'RUT',telefono:'Teléfono',estado:'Situación en Medilink'};
  function tabla(){
    const table=celda('table'), tr=table.createTHead().insertRow();
    for(const label of Object.values(labels)) tr.append(celda('th',label));
    table.createTBody();
    $('filas').replaceChildren(table);
    return table.tBodies[0];
  }
  // Cada lectura se suma a las filas en revisión; nunca reemplaza lo anterior.
  function revisar(rows,origen){
    if(!rows.length) throw Error('No se encontraron citas. Copia la tabla con la columna Hora.');
    const tbody=controles.length?$('filas').querySelector('tbody'):tabla();
    for(const r of rows){
      const row=tbody.insertRow(), c={row}, i=controles.length+1;
      for(const [key,label] of Object.entries(labels)){
        const input=celda(key==='estado'?'select':'input');
        input.setAttribute('aria-label',label+' '+i);
        input.dataset.campo=key;
        input.autocomplete='off'; input.spellcheck=false;
        if(key==='usar'){input.type='checkbox';input.checked=true;}
        else {
          if(key==='estado')estados.forEach(v=>input.add(new Option(v,v)));
          input.value=r[key];
        }
        c[key]=input;
        row.insertCell().append(input);
      }
      controles.push(c);
    }
    $('texto').value='';
    $('revision').hidden=false;
    actualizarSeleccion();
    const total=cantidad(controles.length,'fila','filas');
    $('ocr').textContent=(origen==='ocr'?'Lectura aproximada. Comprueba cada dígito con la agenda original, incluso si no está marcado.':'Tabla leída en este navegador.')+
      ` Se agregaron ${cantidad(rows.length,'fila','filas')}; en revisión hay ${total}. Puedes pegar más antes de guardar.`;
    $('revision').scrollIntoView({block:'nearest'});
  }
  function resetLectura(){
    lectura?.abort();lectura=null;
    controles=[];$('filas').replaceChildren();$('revision').hidden=true;
    $('texto').value='';$('ocr').textContent='';
  }
  function leerTexto(txt) {
    if(!txt.trim()) { $('ocr').textContent='Pega la tabla desde la columna Hora.';return; }
    if(lectura)return;
    try {revisar(filas(txt),'texto');}catch(e){$('ocr').textContent=e.message;}
  }
  async function cargar(file) {
    if(lectura||!file)return;
    const run=lectura=new AbortController();
    $('ocr').textContent='Leyendo la agenda en este equipo…';
    let timer;
    try {
      const rows=await Promise.race([reconocer(file,run.signal,tipo=>{
        if(!run.signal.aborted)$('ocr').textContent='Leyendo en este equipo · '+tipo+'…';
      }),new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('Tiempo de lectura agotado.')),60000);})]);
      if(!run.signal.aborted)revisar(rows.map(desdeOCR),'ocr');
    } catch(e) {
      if(!run.signal.aborted)$('ocr').textContent=/^(Recorta|Usa PNG|Tiempo de)/.test(e.message)?e.message:'No se pudo leer la captura. Copia y pega la tabla como texto.';
    } finally {clearTimeout(timer);if(lectura===run){run.abort();lectura=null;}}
  }
  document.addEventListener('paste',e=>{
    if($('agenda').hidden||$('agenda').inert||!e.clipboardData||e.target.closest?.('input,select,[contenteditable]'))return;
    const txt=e.clipboardData.getData('text/plain'), markup=e.clipboardData.getData('text/html');
    const file=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'));
    if(/<tr\b/i.test(markup)||/\d{1,2}:\d{2}/.test(txt)){
      e.preventDefault();leerTexto(/<tr\b/i.test(markup)?markup:txt);
    }else if(file){e.preventDefault();cargar(file);}
  });
  $('filas').oninput=e=>{
    if(e.target.dataset.campo==='rut')e.target.value=formatearRut(e.target.value);
    actualizarSeleccion();
  };
  $('filas').onchange=e=>{if(e.target.dataset.campo==='telefono')e.target.value=telefonos(e.target.value);};
  $('procesar').onclick=()=>leerTexto($('texto').value);
  $('elegir').onclick=()=>$('archivo').click();
  $('archivo').onchange=e=>{cargar(e.target.files[0]);e.target.value='';};
  $('pegar').ondragover=e=>e.preventDefault();
  $('pegar').ondrop=e=>{e.preventDefault();cargar(e.dataTransfer.files[0]);};
  $('buscar').oninput=render;
  $('dia').onchange=()=>{lista=[];abierto='';desplegada=null;render();actualizarSeleccion();entrar();};
  $('cancelar').onclick=()=>{if(controles.length<2||confirm('¿Descartar todas las filas en revisión?'))resetLectura();};
  async function abrir(){
    const fecha=dia(), esperar=modo()!=='demo'&&abierto!==fecha;
    if(esperar){cargandoDia=true;render();}
    let data;
    try {data=modo()==='demo'?prueba.filter(r=>r.dia===fecha):await api('agenda/dia',{dia:fecha});}
    catch(e) {if(esperar){cargandoDia=false;render();}throw e;}
    cargandoDia=false;
    if(modo()==='demo')for(const r of data)r.previas=prueba.filter(p=>p!==r&&p.hecha&&esFalta(p.tipo)&&p.dia<=r.dia&&
      (r.rut?p.rut===r.rut:!p.rut&&normal(p.nombre)===normal(r.nombre))).length;
    if(fecha===dia()){lista=data;abierto=fecha;}
    render();actualizarSeleccion();
  }
  // Con sesión, al llegar a la agenda se consulta el día elegido.
  function entrar(){
    if(modo()&&abierto!==dia()&&$('dia').checkValidity())operar(abrir);
  }
  function guardar(rows,listo){
    const demo=modo()==='demo';
    return operar(async()=>{
      let n=0;
      if(demo){
        const nuevas=rows.filter(r=>!prueba.some(p=>p.cita===r.cita));prueba.push(...nuevas.map(r=>({...r,hecha:false,tipo:null,encuesta:null})));n=nuevas.length;
      }else for(let i=0;i<rows.length;i+=100)n+=await api('agenda/guardar',{rows:rows.slice(i,i+100)});
      const [texto,error]=listo(n,demo);
      try {await abrir();} catch(e) {
        lista=[];abierto='';render();
        return avisar('Guardado confirmado. Pulsa Abrir día para volver a consultar la lista.',true);
      }
      avisar(texto,error);
    });
  }
  function acceso(){
    if(!modo()){
      avisar('Sin conexión con Supabase. Pulsa Reintentar o usa el modo de prueba. La revisión permanece en esta pestaña.',true);
    }
    return !!modo();
  }
  $('abrir-dia').onclick=()=>{if(acceso()&&$('dia').reportValidity())operar(abrir);};
  $('crear').onclick=()=>{
    if(!acceso())return;
    const rows=[];
    for(const [i,c] of controles.entries()){
      if(!c.usar.checked)continue;
      try{
        // El código se fija la primera vez para que un reintento no duplique la cita.
        const r=validarFila({dia:dia(),box:$('box').value,especialidad:$('especialidad-agenda').value,profesional:$('profesional-agenda').value,cita:c.cita,
          hora:c.hora.value,nombre:c.nombre.value,rut:c.rut.value,telefono:c.telefono.value,estado:c.estado.value});
        c.cita=r.cita;
        rows.push(r);
      }catch(e){c.row.scrollIntoView({block:'center'});$('ocr').textContent=`Fila ${i+1} · ${e.message}`;return avisar($('ocr').textContent,true);}
    }
    if(!rows.length)return avisar('Selecciona al menos una cita.',true);
    if(modo()!=='demo'&&!confirm(`¿Agregar ${rows.length} citas al ${dia()} en Supabase con los nombres, RUT y teléfonos revisados?`))return;
    guardar(rows,(n,demo)=>{
      resetLectura();
      return [`${n} ${n===1?'cita agregada':'citas agregadas'} ${demo?'en prueba':'en Supabase'} a la lista del día.${rows.length>n?` ${rows.length-n} ya estaban guardadas.`:''}`];
    });
  };
  // Ingreso individual de quienes llegan o agendan durante el día.
  let individual=null;
  nuevo.oninput=()=>{individual=null;};
  // RUT con guion antes del dígito verificador y validación chilena (módulo 11) al escribir.
  nuevo.elements.rut.addEventListener('input',()=>{
    const campo=nuevo.elements.rut, v=campo.value=formatearRut(campo.value), completo=/^\d{7,8}-[\dK]$/.test(v);
    const valido=completo&&rutValido(v);
    campo.setCustomValidity(v&&!valido?'Revisa el RUT: debe tener 7 u 8 dígitos y un dígito verificador correcto, como 12345678-5.':'');
    campo.classList.toggle('duda',completo&&!valido);
    $('rut-ayuda').textContent=!completo?'':valido?'RUT válido ✓':'El dígito verificador no corresponde.';
    $('rut-ayuda').className='ayuda'+(completo?valido?' ok':' error':'');
  });
  // Teléfono chileno: se escribe sin +56 y se agrupa como 9 1234 5678.
  nuevo.elements.telefono.addEventListener('input',()=>{
    const campo=nuevo.elements.telefono, digitos=(campo.value=formatearFono(campo.value)).replace(/\D/g,'');
    campo.setCustomValidity(digitos&&!/^[2-9]\d{8}$/.test(digitos)?'Ingresa los 9 dígitos después de +56, por ejemplo 9 1234 5678.':'');
  });
  nuevo.onreset=()=>{$('rut-ayuda').textContent='';$('rut-ayuda').className='ayuda';nuevo.elements.rut.classList.remove('duda');
    for(const c of [nuevo.elements.rut,nuevo.elements.telefono])c.setCustomValidity('');};
  nuevo.onsubmit=e=>{
    e.preventDefault();
    if(!acceso()||!['dia','box','especialidad-agenda'].every(id=>$(id).reportValidity()))return;
    const f=nuevo.elements;
    let r;
    try {
      r=validarFila({dia:dia(),box:$('box').value,especialidad:$('especialidad-agenda').value,profesional:$('profesional-agenda').value,cita:individual,
        hora:f.hora.value,nombre:f.nombre.value,rut:f.rut.value,estado:'Reservada',
        telefono:f.telefono.value.trim()?'+56'+f.telefono.value.replace(/\D/g,''):''});
    } catch(err) {return avisar(err.message,true);}
    individual=r.cita;
    guardar([r],n=>{
      nuevo.reset();f.hora.value=ahora();individual=null;
      return [n?`${r.nombre} quedó en la lista del ${r.dia} a las ${r.hora}.`:'Esa cita ya estaba guardada.'];
    });
  };
  function limpiar(){
    lista=[];abierto='';desplegada=null;editando=null;enfocar=null;prueba=[];individual=null;resetLectura();nuevo.reset();nuevo.elements.hora.value=ahora();
    $('buscar').value='';$('box').value='GENERAL';$('profesional-agenda').value='';render();
  }
  $('vaciar').onclick=()=>{if(confirm('¿Limpiar la pantalla? Los datos guardados en Supabase se conservan.'))limpiar();};
  render();
  return {limpiar, actualizarSeleccion, entrar,
    // Vuelve a consultar el día abierto (tras editar o eliminar una encuesta) sin cerrar la vista.
    recargar:abrir,
    // Tras eliminar una encuesta desde Configuración, el día se vuelve a consultar al entrar.
    invalidar(){lista=[];abierto='';desplegada=null;editando=null;render();},
    // Desde Configuración: abre el día de la cita con su encuesta lista para corregir.
    editar(fecha,cita){$('dia').value=fecha;lista=[];abierto='';desplegada=editando=enfocar=cita;render();},
    demoCita:cita=>prueba.find(p=>p.cita===cita)||null,
    marcar(r,e){
      const nueva=!r.hecha;
      r.hecha=true;r.tipo=e.tipo;r.encuesta=e;editando=null;
      // La nueva falta cuenta como previa en las otras citas del mismo paciente (RUT o nombre).
      if(nueva&&esFalta(e.tipo))for(const o of lista)if(o!==r&&o.dia>=r.dia&&(r.rut?o.rut===r.rut:!o.rut&&normal(o.nombre)===normal(r.nombre)))o.previas=(o.previas||0)+1;
      render();
    },
    cerrar(){if(desplegada){desplegada=null;editando=null;render();}},
    // Despliega la tarjeta de la cita con su encuesta lista para completar.
    desplegar(cita){desplegada=cita;editando=null;render();$('lista').querySelector(`[data-cita="${cita}"]`)?.closest('.paciente').scrollIntoView({block:'nearest'});},
    // Foco en la tarjeta indicada o, si no, en la desplegada.
    enfocar(cita){$('lista').querySelector(cita?`[data-cita="${cita}"]`:'[aria-expanded=true]')?.focus();}};
}
