// Los nombres se usan solo en memoria para elegir una cita, nunca en el cuerpo de la petición.
import { especialidades } from './covadonga-datos.js';
const $ = id => document.getElementById(id);
const hora = /\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/;
const estado = /\b(no\s+asist(?:e|i[oó])|nsp|anulad[ao]|cancelad[ao]|atendid[ao]|confirmad[ao]|pendiente|reservad[ao])\b/i;
const normal = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function filas(texto) {
  const rows = [];
  let actual;
  for (const linea of texto.split(/\r?\n/)) {
    const m = hora.exec(linea);
    if (m) {
      actual = { hora:m[1].padStart(2,'0') + ':' + m[2], nombre:'', estado:'' };
      rows.push(actual);
    }
    if (!actual) continue;
    let parte = m ? linea.slice(m.index + m[0].length) : linea;
    const e = estado.exec(parte);
    if (e) actual.estado = e[1];
    parte = parte.split(/\||\b(?:Dr[a]?\.|Consulta\b|RUT\b|Tel[eé]fono\b)|\d|\+/i)[0];
    parte = parte.split(estado)[0].replace(/[^\p{L} '-]/gu,' ').trim();
    if (parte && (m || (!e && !actual.estado)) && !/^(saldo|saldada|sin saldo|paciente|atenci[oó]n)\b/i.test(parte))
      actual.nombre = (actual.nombre + ' ' + parte).trim().replace(/\s+/g,' ').slice(0,100);
  }
  return rows;
}

// Medilink muestra hora, nombre (hasta dos líneas), atención, estado y situación.
// Separar por bordes horizontales y unir en franjas solo las columnas necesarias.
function franjas(bitmap) {
  const canvas = document.createElement('canvas');
  const w = canvas.width = 768, h = canvas.height = Math.round(bitmap.height * w / bitmap.width);
  if (h < 30 || h > 6000) throw Error('Recorta la tabla en capturas más pequeñas.');
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(bitmap,0,0,w,h);
  const pix = ctx.getImageData(0,0,w,h);
  const limites = [0];
  for (let y=0;y<h;y++) {
    let bordes=0;
    for (let x=0;x<w;x+=4) {
      const p=(y*w+x)*4, [r,g,b]=[pix.data[p],pix.data[p+1],pix.data[p+2]];
      if (r>150 && r<248 && Math.abs(r-g)<6 && Math.abs(r-b)<6) bordes++;
    }
    if (bordes>138 && y-limites.at(-1)>15) limites.push(y);
  }
  limites.push(h);
  const bandas = limites.slice(1).map((fin,i)=>[limites[i],fin-limites[i]]).filter(([,alto])=>alto>=48);
  if (!bandas.length || bandas.some(([,alto])=>alto>240) || bandas.length>50)
    throw Error('No se distinguen las filas. Recorta la tabla completa, con sus líneas divisorias, o ingresa el texto.');
  // Suprimir cartelas grises, iconos y texto secundario antes de reconocer.
  for(let i=0;i<pix.data.length;i+=4) {
    const x=(i/4)%w, r=pix.data[i], g=pix.data[i+1], b=pix.data[i+2];
    const oscuro = x<60 ? r+g+b<428 : b-r>85 && b>155 && r<120 && g<200;
    pix.data[i]=pix.data[i+1]=pix.data[i+2]=oscuro?0:255;
  }
  ctx.putImageData(pix,0,0);
  const out=document.createElement('canvas');
  out.width=1420; out.height=bandas.length*76;
  const c=out.getContext('2d');
  c.fillStyle='#fff';c.fillRect(0,0,out.width,out.height);
  bandas.forEach(([y,alto],i)=>{
    const trozo=(x,dy,width,dx)=>c.drawImage(canvas,x,y+dy,width,21,dx,i*76+16,width*2,42);
    trozo(12,12,43,10);
    trozo(76,8,235,112);
    if(alto>=88) trozo(64,29,246,590);
    trozo(500,8,124,1130);
  });
  return { out, count:bandas.length };
}

async function reconocer(file, signal) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>10000000) throw Error('Usa PNG, JPG o WebP de hasta 10 MB.');
  const img=await createImageBitmap(file);
  let recorte;
  try { recorte=franjas(img); } finally { img.close(); }
  const base=location.origin+'/api/covadonga/ocr';
  const {default:Tesseract}=await import(base+'/tesseract.esm.min.js');
  signal.throwIfAborted();
  const worker=await Tesseract.createWorker('spa',1,{langPath:base,corePath:base,workerPath:base+'/worker.min.js',
    gzip:false,cacheMethod:'none',workerBlobURL:false,errorHandler:()=>{}});
  try {
    signal.throwIfAborted();
    await worker.setParameters({tessedit_pageseg_mode:'6', preserve_interword_spaces:'1'});
    const {data}=await worker.recognize(recorte.out);
    return { rows:filas(data.text), count:recorte.count };
  } finally { await worker.terminate(); }
}

export function agenda({elegir, puedeUsar, avisar}) {
  let lista=[], lectura, ocupada=false;
  $('dia').value=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'});
  $('especialidad-agenda').value = especialidades.at(-1);
  function render() {
    const q=normal($('buscar').value.trim());
    $('lista').replaceChildren();
    const rows=lista.filter(r=>normal([r.nombre,r.hora,r.box,r.dia,r.especialidad].join(' ')).includes(q));
    const resumen=document.createElement('p');
    resumen.textContent=lista.length ? `${rows.length} citas · ${rows.filter(r=>r.hecha).length} registradas en esta pestaña` : 'Tu lista aparecerá aquí al revisar la captura.';
    $('lista').append(resumen);
    for(const r of rows) {
      const item=document.createElement('button'), nombre=document.createElement('strong'), info=document.createElement('span');
      item.className='persona';
      nombre.textContent=`${r.hora}  ·  ${r.nombre}`;
      info.textContent=`${r.dia} · ${r.box} · ${r.especialidad} · ${r.hecha?'Registrada ✓':r.estado||'Revisar estado'}`;
      item.append(nombre,info); item.disabled=!!r.hecha;
      item.onclick=()=>elegir(r);
      $('lista').append(item);
    }
  }
  async function cargar(file) {
    if(!puedeUsar() || ocupada || !file) return;
    const run = lectura = new AbortController();
    if ($('texto').value.trim() && !confirm('¿Reemplazar el texto que aún no agregaste?')) return;
    ocupada=true; $('crear').disabled=true; $('texto').value='';
    $('ocr').textContent='Leyendo la agenda en este equipo…';
    let timer;
    try {
      const result=await Promise.race([reconocer(file,run.signal),new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('Tiempo de lectura agotado.')),60000);})]);
      if (run.signal.aborted) return;
      $('texto').value=result.rows.map(r=>`${r.hora} ${r.nombre} | ${r.estado || 'Revisar'}`).join('\n');
      $('ocr').textContent=`Se leyeron ${result.rows.length} de ${result.count} filas. Comprueba nombres, horas y estados.`;
    } catch(e) {
      if(!run.signal.aborted) $('ocr').textContent = /^(Recorta|No se distinguen|Usa PNG|Tiempo de)/.test(e.message) ? e.message : 'OCR no disponible. Verifica el modelo en el servidor o transcribe las filas.';
    } finally {
      clearTimeout(timer);
      if (lectura===run) { run.abort(); ocupada=false; $('crear').disabled=false; }
    }
  }
  document.addEventListener('paste', e=>{
    if($('agenda').hidden) return;
    const file=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'));
    if(file){e.preventDefault(); cargar(file);}
  });
  $('elegir').onclick=()=>$('archivo').click();
  $('archivo').onchange=e=>{cargar(e.target.files[0]);e.target.value='';};
  $('pegar').ondragover=e=>e.preventDefault();
  $('pegar').ondrop=e=>{e.preventDefault();cargar(e.dataTransfer.files[0]);};
  $('buscar').oninput=render;
  $('crear').onclick=()=>{
    if(!puedeUsar()) return;
    for(const id of ['dia','box','especialidad-agenda']) if(!$(id).reportValidity()) return;
    const dia=$('dia').value, box=$('box').value.toUpperCase(), especialidad=$('especialidad-agenda').value;
    const filasLeidas=filas($('texto').value), nuevas=[];
    let atendidas=0;
    if(!filasLeidas.length || filasLeidas.length!==$('texto').value.split('\n').filter(s=>s.trim()).length)
      return avisar('Verifica que cada línea comience con una hora válida y un nombre.',true);
    for(const r of filasLeidas) {
      if(/^atendid/i.test(r.estado)){atendidas++;continue;}
      if(!r.nombre || r.nombre.length<3) return avisar('Falta un nombre. Corrige las filas antes de continuar.',true);
      const cita=`AG-${dia}-${box}-${r.hora.replace(':','')}`;
      const anterior=[...lista,...nuevas].find(t=>t.cita===cita);
      if(anterior && anterior.nombre!==r.nombre) return avisar(`Hay dos pacientes a las ${r.hora}. Verifica la agenda o usa un código de box diferente.`,true);
      if(!anterior) nuevas.push({...r,dia,box,especialidad,cita});
    }
    lista.push(...nuevas); $('texto').value=''; $('buscar').value='';render();
    $('ocr').textContent=`${nuevas.length} agregadas · ${atendidas} atendidas omitidas · ${filasLeidas.length-atendidas-nuevas.length} repetidas.`;
    avisar('');
  };
  function limpiar(){
    lectura?.abort(); lectura=null; ocupada=false; $('crear').disabled=false;
    lista=[]; $('buscar').value=''; $('texto').value=''; $('box').value=''; $('ocr').textContent=''; render();
  }
  $('vaciar').onclick=()=>{ if(confirm('¿Vaciar la lista de esta pestaña? Las encuestas guardadas se conservan.')){limpiar();elegir(null);} };
  render();
  return { limpiar, marcar(r) { r.hecha=true; render(); } };
}
