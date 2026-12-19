import { especialidades } from './covadonga-datos.js';
import { filas, estados, desdeOCR, validarFila, rutValido, telefonos } from './covadonga-filas.js';
import { reconocer } from './covadonga-ocr.js';

const $ = id => document.getElementById(id);
const normal = s => s.normalize('NFD').replace(/\p{M}|[.\s+-]/gu,'').toLowerCase();
const celda = (tag, text) => {
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  return el;
};
export function agenda({elegir, modo, operar, api, avisar}) {
  let lista=[], lectura, controles=[], prueba=[];
  const dia=()=>$('dia').value;
  $('dia').value=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'});
  $('especialidad-agenda').value = especialidades.at(-1);
  function render() {
    const q=normal($('buscar').value);
    $('lista').replaceChildren();
    const rows=lista.filter(r=>normal([r.nombre,r.rut,r.telefono,r.hora,r.box,r.especialidad].join(' ')).includes(q));
    $('lista').append(celda('p',lista.length?`${rows.length} citas · ${rows.filter(r=>r.hecha).length} con encuesta`:'Elige un día guardado o pega una nueva agenda.'));
    for(const r of rows) {
      const item=celda('button');
      item.className='persona';
      item.append(celda('strong',`${r.hora}  ·  ${r.nombre}`),
        celda('span',`${r.dia} · ${r.box} · ${r.especialidad} · ${r.hecha?'Registrada ✓':r.estado}`));
      item.disabled=!!r.hecha;
      item.onclick=()=>elegir(r);
      const info=celda('details');
      info.append(celda('summary','Ver contacto'),celda('p',`RUT ${r.rut||'sin dato'} · Teléfono ${r.telefono||'sin dato'}`));
      $('lista').append(item,info);
    }
  }
  function actualizarSeleccion(){
    let atendidas=0,n=0;
    for(const c of controles) {
      const atendida=c.estado.value==='Atendido';
      if(atendida){atendidas++;c.usar.checked=false;}
      c.usar.disabled=atendida;
      c.row.hidden=atendida&&!$('todas').checked;
      if(c.usar.checked)n++;
      c.rut.classList.toggle('duda',!!c.rut.value&&!rutValido(c.rut.value));
      c.telefono.classList.toggle('duda',!!c.telefono.value&&!/^\+56[2-9]\d{8}(?:, \+56[2-9]\d{8}){0,2}$/.test(telefonos(c.telefono.value)));
    }
    const cantidad=(n,uno,varios)=>n+' '+(n===1?uno:varios);
    $('conteo').textContent=[cantidad(controles.length,'cita','citas'),cantidad(atendidas,'atendida','atendidas'),cantidad(n,'seleccionada','seleccionadas')].join(' · ');
    $('crear').disabled=n===0;
    $('crear').textContent=modo()==='demo'?`Agregar a prueba (${n})`:`Guardar en Supabase (${n})`;
  }
  function revisar(rows,origen){
    if(!rows.length) throw Error('No se encontraron citas. Copia la tabla con la columna Hora.');
    const table=celda('table'), tr=table.createTHead().insertRow();
    const labels={usar:'Guardar',hora:'Hora',nombre:'Paciente',rut:'RUT',telefono:'Teléfono',estado:'Estado'};
    for(const label of Object.values(labels)) tr.append(celda('th',label));
    const tbody=table.createTBody();
    controles=rows.map((r,i)=>{
      const row=tbody.insertRow(), c={row};
      for(const [key,label] of Object.entries(labels)){
        const input=celda(key==='estado'?'select':'input');
        input.setAttribute('aria-label',label+' '+(i+1));
        input.dataset.campo=key;
        input.autocomplete='off'; input.spellcheck=false;
        if(key==='usar'){input.type='checkbox';input.checked=['Anulada','No asiste'].includes(r.estado);}
        else {
          if(key==='estado')estados.forEach(v=>input.add(new Option(v,v)));
          input.value=r[key];
        }
        c[key]=input;
        row.insertCell().append(input);
      }
      c.estado.onchange=()=>{c.usar.checked=['Anulada','No asiste'].includes(c.estado.value);actualizarSeleccion();};
      return c;
    });
    $('texto').value='';
    $('filas').replaceChildren(table);
    $('todas').checked=false;$('revision').hidden=false;
    actualizarSeleccion();
    $('ocr').textContent=origen==='ocr'?'Lectura aproximada. Comprueba cada dígito con la agenda original, incluso si no está marcado.':'Tabla leída en este navegador. Revisa la selección antes de guardar.';
    $('revision').scrollIntoView({block:'nearest'});
  }
  function resetLectura(){
    lectura?.abort();lectura=null;
    controles=[];$('filas').replaceChildren();$('revision').hidden=true;
    $('texto').value='';$('ocr').textContent='';
  }
  function reemplazar(){return !controles.length||confirm('¿Reemplazar las filas que estás revisando?');}
  function leerTexto(txt) {
    if(!txt.trim()) { $('ocr').textContent='Pega la tabla desde la columna Hora.';return; }
    if(lectura||!reemplazar())return;
    resetLectura();
    try {revisar(filas(txt),'texto');}catch(e){$('ocr').textContent=e.message;}
  }
  async function cargar(file) {
    if(lectura||!file||!reemplazar())return;
    resetLectura();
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
  $('todas').onchange=actualizarSeleccion;
  $('filas').oninput=actualizarSeleccion;
  $('procesar').onclick=()=>leerTexto($('texto').value);
  $('elegir').onclick=()=>$('archivo').click();
  $('archivo').onchange=e=>{cargar(e.target.files[0]);e.target.value='';};
  $('pegar').ondragover=e=>e.preventDefault();
  $('pegar').ondrop=e=>{e.preventDefault();cargar(e.dataTransfer.files[0]);};
  $('buscar').oninput=render;
  $('dia').onchange=()=>{lista=[];render();};
  $('cancelar').onclick=resetLectura;
  async function abrir(){
    const fecha=dia();
    const data=modo()==='demo'?prueba.filter(r=>r.dia===fecha):await api('agenda/dia',{dia:fecha});
    if(fecha===dia()){lista=data; $('buscar').value='';render();}
  }
  function acceso(){
    if(!modo()){
      avisar('Ingresa con la clave de recepción para abrir o guardar contactos. La revisión permanece en esta pestaña.',true);
      $('login').elements.password.focus();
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
        const r=validarFila({dia:dia(),box:$('box').value,especialidad:$('especialidad-agenda').value,
          hora:c.hora.value,nombre:c.nombre.value,rut:c.rut.value,telefono:c.telefono.value,estado:c.estado.value});
        if(rows.some(t=>t.cita===r.cita))throw Error('Ya hay una cita a esa hora. Separa las agendas por box.');
        rows.push(r);
      }catch(e){c.row.scrollIntoView({block:'center'});$('ocr').textContent=`Fila ${i+1} · ${e.message}`;return avisar($('ocr').textContent,true);}
    }
    if(!rows.length)return avisar('Selecciona al menos una cita pendiente.',true);
    const demo=modo()==='demo';
    if(!demo&&!confirm(`¿Guardar ${rows.length} citas del ${dia()} en Supabase con los nombres, RUT y teléfonos revisados?`))return;
    operar(async()=>{
      let n;
      if(demo){
        const nuevas=rows.filter(r=>!prueba.some(p=>p.cita===r.cita));prueba.push(...nuevas);n=nuevas.length;
      }else n=await api('agenda/guardar',{rows});
      resetLectura();
      try {await abrir();} catch(e) {
        if(e.status===401)throw e;
        lista=[];render();
        return avisar('Guardado confirmado. Pulsa Abrir día para volver a consultar la lista.',true);
      }
      avisar(`${n} ${n===1?'cita nueva':'citas nuevas'} ${demo?'en prueba':'en Supabase'} · ${rows.length-n} ya existentes, sin sobrescribir.`);
    });
  };
  function limpiar(){
    lista=[];prueba=[];resetLectura();$('buscar').value='';$('box').value='GENERAL';render();
  }
  $('vaciar').onclick=()=>{if(confirm('¿Limpiar la pantalla? Los datos guardados en Supabase se conservan.')){limpiar();elegir(null);}};
  render();
  return {limpiar, actualizarSeleccion, marcar(r){r.hecha=true;render();}};
}
