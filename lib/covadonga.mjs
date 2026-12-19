import { createHash, createHmac, randomBytes, hkdfSync, createCipheriv, createDecipheriv } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { queryCloud, statement } from '../scripts/covadonga-db.mjs';
import { PublicError } from './errors.mjs';
import { encuesta, cierre, eventos, mesValido } from '../js/covadonga-datos.js';
import { validarDia, validarFila } from '../js/covadonga-filas.js';

// El navegador obtiene exclusivamente los recursos de OCR. Nunca se sube la captura.
export async function ocrAsset(root, name) {
  if (name === 'spa.traineddata') {
    const content = await readFile(resolve(root,'.local/ocr/spa.traineddata'));
    if (createHash('sha256').update(content).digest('hex') !== '6f2e04d02774a18f01bed44b1111f2cd7f3ba7ac9dc4373cd3f898a40ea6b464')
      throw new PublicError('Modelo OCR no disponible.',503);
    return { content, type:'application/octet-stream' };
  }
  const folder = ['worker.min.js','tesseract.esm.min.js'].includes(name) ? 'tesseract.js/dist'
    : /^tesseract-core-(?:simd-|relaxedsimd-)?lstm\.wasm\.js$/.test(name) ? 'tesseract.js-core' : null;
  if (!folder) throw new PublicError('Recurso OCR no disponible.',404);
  return { content:await readFile(resolve(root,'node_modules',folder,name)), type:'text/javascript' };
}

const invalid = () => new PublicError('Falta configurar la conexión y el acceso del equipo a Covadonga.', 503, 'CONFIG');
const offline = () => new PublicError('No se pudo confirmar la operación en Supabase. Actualiza los indicadores antes de reintentar.', 503, 'CONEXION');
const mac = (key, value) => createHmac('sha256', key).update(value).digest('hex');

// El dato de contacto solo se recupera para el día solicitado. Autenticar
// también los índices para que una fila desplazada no se atribuya a otra cita.
function agendaPrivada(key) {
  const aes = hkdfSync('sha256',Buffer.from(key,'hex'),'appgrd-covadonga','agenda-v1',32);
  const diaHash = dia => mac(key,'covadonga-dia:'+dia);
  const citaHash = cita => mac(key,'covadonga-cita:'+cita);
  const contexto = (dia,cita) => Buffer.from('agenda-v1:'+dia+':'+cita);
  function cifrar(r) {
    const dia_hash=diaHash(r.dia), cita_hash=citaHash(r.cita);
    const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',aes,iv);
    cipher.setAAD(contexto(dia_hash,cita_hash));
    const cifrado=Buffer.concat([iv,cipher.update(JSON.stringify(r),'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64');
    return {dia_hash,cita_hash,cifrado};
  }
  // Descifra con los índices de la propia fila y comprueba que correspondan a su contenido.
  function abrirFila({dia_hash,cita_hash,cifrado}) {
    const bytes=Buffer.from(cifrado,'base64');
    const decipher=createDecipheriv('aes-256-gcm',aes,bytes.subarray(0,12));
    decipher.setAAD(contexto(dia_hash,cita_hash));
    decipher.setAuthTag(bytes.subarray(-16));
    const raw=Buffer.concat([decipher.update(bytes.subarray(12,-16)),decipher.final()]);
    const row=validarFila(JSON.parse(raw.toString('utf8')));
    if(diaHash(row.dia)!==dia_hash||citaHash(row.cita)!==cita_hash)throw offline();
    return row;
  }
  function abrir(dia,{cita_hash,cifrado,hecha,tipo}) {
    const row=abrirFila({dia_hash:diaHash(dia),cita_hash,cifrado});
    // El estado final proviene de la encuesta, no de la agenda.
    return {...row,hecha:hecha===true,tipo:hecha===true&&Object.hasOwn(eventos,tipo)?tipo:null};
  }
  // Citas con encuesta, con la clave del paciente: RUT si existe; si no, el nombre normalizado.
  function historial(filas) {
    return filas.map(f=>{
      if(!mesValido(f.mes)||!Object.hasOwn(eventos,f.tipo))throw offline();
      const r=abrirFila(f);
      return {cita:r.cita,dia:r.dia,paciente:clavePaciente(r),mes:f.mes,tipo:f.tipo};
    });
  }
  return {diaHash,cifrar,abrir,historial};
}

// Mismo paciente: RUT si existe; si no, el nombre sin tildes ni mayúsculas.
const clavePaciente = r => r.rut ? 'R'+r.rut : 'N'+r.nombre.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();

// Días de los últimos 24 meses hasta fin del mes siguiente en Chile (agendas cargadas por
// adelantado), para contar citas por mes
// sin descifrar la agenda: se comparan los índices HMAC de cada día.
function ventana(meses=24) {
  const [y,m]=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'}).split('-').map(Number);
  const dias=[], fin=Date.UTC(y,m+1,1);
  for(let t=Date.UTC(y,m-meses,1);t<fin;t+=86400000)dias.push(new Date(t).toISOString().slice(0,10));
  return dias;
}

export function covadongaAPI({ env, json, readJSON, query = queryCloud }) {
  // Sin clave de recepción: el acceso depende de que el servidor sea local (127.0.0.1,
  // nunca Vercel). server.mjs además exige el Host local y el mismo Origin en cada POST.
  const { APPGRD_DB_REF: ref, COVADONGA_CITA_KEY: key } = env;
  const configured = env.APPGRD_DB_PROJECT === 'appcmst' && env.APPGRD_DB_PREFIX === 'appgrd_' &&
    /^[a-z]{20}$/.test(ref || '') && env.COVADONGA_DB === 'cli' &&
    !env.VERCEL && (!env.HOST || env.HOST === '127.0.0.1') && /^[a-f0-9]{64}$/.test(key || '');

  async function db(action, row) {
    let result;
    try { result = await query(ref, statement(action,row)); }
    catch { throw offline(); }
    if (action === 'panel') {
      if (!Array.isArray(result?.encuestas) || !Array.isArray(result?.meses)) throw offline();
      return result;
    }
    if (action==='agenda/dia') {
      if(!Array.isArray(result?.dia)||!Array.isArray(result.historial)) throw offline();
      return result;
    }
    if (action==='resumen') {
      if(!Array.isArray(result?.panel?.encuestas)||!Array.isArray(result.panel.meses)||!result.citas||typeof result.citas!=='object'||!Array.isArray(result.historial)) throw offline();
      return result;
    }
    if (action==='agenda/guardar') {
      if(!Number.isInteger(result)||result<0||result>row.length) throw offline();
      return result;
    }
    if (action === 'encuestas' && result === false) throw new PublicError('Esta cita ya tiene una encuesta. No se creó otra.',409);
    if (action === 'meses' && result === false) throw new PublicError('El mes cambió. Usa Actualizar en Indicadores y vuelve a revisar los totales.',409);
    if (result !== true) throw offline();
  }

  return async (req, res, route) => {
    const post = req.method === 'POST';
    if (!configured) throw invalid();
    if (route === 'panel' && req.method === 'GET') {
      const agenda=agendaPrivada(key), meses=new Map(ventana().map(d=>[agenda.diaHash(d),d.slice(0,7)]));
      const r=await db('resumen',{dias:[...meses.keys()]});
      const citas=new Map();
      for(const [hash,n] of Object.entries(r.citas)){
        if(!meses.has(hash)||!Number.isInteger(n)||n<0)throw offline();
        citas.set(meses.get(hash),(citas.get(meses.get(hash))||0)+n);
      }
      let eventosPaciente;
      try {eventosPaciente=agenda.historial(r.historial);}
      catch {throw new PublicError('No se pudo verificar el historial de la agenda.',503);}
      // Identificador opaco por respuesta: permite contar repeticiones sin revelar al paciente.
      const ids=new Map([...new Set(eventosPaciente.map(e=>e.paciente))].sort(()=>randomBytes(1)[0]-128).map((p,i)=>[p,i+1]));
      return json(res,200,{...r.panel,citas:[...citas].map(([mes,n])=>({mes,n})).sort((a,b)=>a.mes.localeCompare(b.mes)),
        reincidencia:eventosPaciente.map(e=>({p:ids.get(e.paciente),mes:e.mes,tipo:e.tipo}))});
    }
    if(post && (route==='agenda/dia'||route==='agenda/guardar')){
      const data=await readJSON(req);
      const agenda=agendaPrivada(key);
      if(route==='agenda/dia'){
        let dia;
        try {dia=validarDia(data.dia);}catch(e){throw new PublicError(e.message);}
        const records=await db(route,{dia_hash:agenda.diaHash(dia)});
        try {
          // Faltas anteriores del mismo paciente (sin anulaciones con 24 h o más), para marcar reincidentes.
          const previas=agenda.historial(records.historial).filter(e=>e.tipo!=='anticipada'&&e.dia<=dia);
          const rows=records.dia.map(r=>agenda.abrir(dia,r)).map(r=>({...r,
            previas:previas.filter(e=>e.paciente===clavePaciente(r)&&e.cita!==r.cita).length}))
            .sort((a,b)=>a.hora.localeCompare(b.hora));
          return json(res,200,rows);
        } catch { throw new PublicError('No se pudo verificar la agenda de este día.',503); }
      }
      if(!Array.isArray(data.rows)||data.rows.length<1||data.rows.length>100)throw new PublicError('Elige entre 1 y 100 citas.');
      let rows;
      try {rows=data.rows.map(validarFila);} catch(e){throw new PublicError(e.message);}
      if(rows.some(r=>r.dia!==rows[0].dia)||new Set(rows.map(r=>r.cita)).size!==rows.length)
        throw new PublicError('Revisa el día y los horarios duplicados.');
      return json(res,201,await db(route,rows.map(agenda.cifrar)));
    }
    if (!post || !['encuestas','meses'].includes(route)) throw new PublicError('Operación no disponible.',404);
    const data = await readJSON(req);
    let valid;
    try {
      valid = route === 'encuestas' ? encuesta(data) : cierre(data);
      if (route === 'meses' && data.anterior !== undefined) {
        valid.anterior = cierre(data.anterior || {});
        if (valid.anterior.mes !== valid.mes) throw Error('Verifica el mes que quieres corregir.');
      }
    }
    catch (err) { throw new PublicError(err.message); }
    if (route === 'encuestas') {
      const {cita, ...row} = valid;
      await db('encuestas', { ...row, cita_hash: mac(key,'covadonga-cita:' + cita) });
    } else {
      await db('meses',valid);
    }
    return json(res,201,{ok:true});
  };
}
