import { createHash, createHmac, randomBytes, hkdfSync, createCipheriv, createDecipheriv, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { queryCloud, queryUrl, statement, rolApp } from '../scripts/covadonga-db.mjs';
import { PublicError } from './errors.mjs';
import { encuesta, cierre, eventos, mesValido, esFalta, itemCatalogo, idCatalogo, tablasCatalogo, mensajesCatalogo, revisarPregunta, idsOrden } from '../js/covadonga-datos.js';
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
// detalle: operación y código del error (sin datos), para ubicar la causa desde el aviso o los registros.
const offline = (detalle = '') => new PublicError(`No se pudo confirmar la operación en Supabase${detalle ? ` (código ${detalle})` : ''}. Actualiza los indicadores antes de reintentar.`, 503, 'CONEXION');
const codigoError = e => String(e?.code ?? e?.name ?? 'sin código').replace(/[^\w.-]/g, '').slice(0, 24) || 'sin código';
const mac = (key, value) => createHmac('sha256', key).update(value).digest('hex');
// Datos de una encuesta registrada que se pueden mostrar o editar (sin el índice de la cita).
const camposEncuesta = ['tipo','edad','especialidad','motivo','otro','recuperacion','prestacion','valor','categoria','profesional','respuestas'];
const datosEncuesta = e => Object.fromEntries(camposEncuesta.map(k => [k, e?.[k] ?? (k === 'respuestas' ? {} : null)]));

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
  function abrir(dia,{cita_hash,cifrado,hecha,tipo,encuesta}) {
    const row=abrirFila({dia_hash:diaHash(dia),cita_hash,cifrado});
    // El estado final proviene de la encuesta, no de la agenda. La tarjeta recibe sus datos para editarla.
    const valida=hecha===true&&Object.hasOwn(eventos,tipo);
    return {...row,hecha:hecha===true,tipo:valida?tipo:null,encuesta:valida&&encuesta?datosEncuesta(encuesta):null};
  }
  // Citas con encuesta, con la clave del paciente: RUT si existe; si no, el nombre normalizado.
  function historial(filas) {
    return filas.map(f=>{
      if(!mesValido(f.mes)||!Object.hasOwn(eventos,f.tipo))throw offline();
      const r=abrirFila(f);
      return {cita:r.cita,dia:r.dia,paciente:clavePaciente(r),mes:f.mes,tipo:f.tipo};
    });
  }
  return {diaHash,cifrar,abrir,abrirFila,historial};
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

// Sesión de recepción para la app publicada: cookie firmada, sin estado en el servidor (Vercel
// puede atender cada solicitud con otra instancia). Cambiar la clave invalida las sesiones.
const HORAS = 8;
function sesiones(key, password) {
  const firma = hkdfSync('sha256', Buffer.from(key,'hex'), createHash('sha256').update(password).digest(), 'covadonga-sesion-v1', 32);
  const sello = v => createHmac('sha256', Buffer.from(firma)).update(v).digest('base64url');
  return {
    emitir(origen) {
      const v = Buffer.from(JSON.stringify({ exp:Date.now()+HORAS*3600000, aud:origen })).toString('base64url');
      return v+'.'+sello(v);
    },
    valida(token, origen) {
      if (typeof token !== 'string' || token.length > 512) return false;
      const [v, s, ...resto] = token.split('.');
      if (!v || !s || resto.length) return false;
      const a = Buffer.from(s), b = Buffer.from(sello(v));
      if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
      try { const d = JSON.parse(Buffer.from(v,'base64url').toString('utf8')); return d.aud === origen && Number.isSafeInteger(d.exp) && d.exp > Date.now() && d.exp <= Date.now()+HORAS*3600000; }
      catch { return false; }
    }
  };
}
const igual = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
const cookie = (valor, edad) => `covadonga=${valor}; HttpOnly; Secure; SameSite=Strict; Path=/api/covadonga; Max-Age=${edad}`;

// Valores pegados en el panel del hosting: se toleran espacios, comillas y la línea completa NOMBRE=valor.
function limpio(env, k) {
  let v = String(env[k] ?? '').trim();
  if (v.startsWith(k + '=')) v = v.slice(k.length + 1).trim();
  if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1).trim();
  return v;
}
// Pista sin revelar el valor: largo y si trae espacios, comillas o el nombre.
function pista(env, k) {
  const v = String(env[k] ?? '');
  if (!v.trim()) return 'no está o está vacía';
  return [`hoy tiene ${v.length} caracteres`, ...(/\s/.test(v) ? ['con espacios'] : []), ...(/["']/.test(v) ? ['con comillas'] : [])].join(', ');
}

export function covadongaAPI({ env: original, json, readJSON, query }) {
  const env = Object.fromEntries(['APPGRD_DB_PROJECT','APPGRD_DB_PREFIX','APPGRD_DB_REF','COVADONGA_DB','COVADONGA_CITA_KEY',
    'COVADONGA_DATABASE_URL','COVADONGA_PASSWORD'].map(k => [k, limpio(original, k)]));
  Object.assign(env, { VERCEL: original.VERCEL, HOST: original.HOST });
  // Dos modos. Local: servidor en 127.0.0.1 con la CLI de Supabase y sin clave (server.mjs exige
  // el Host local y el mismo Origin en cada POST). Publicado: Vercel con el usuario limitado de la
  // migración 003 por el pooler, y clave de recepción obligatoria.
  const { COVADONGA_CITA_KEY: key, COVADONGA_DATABASE_URL: url = '', COVADONGA_PASSWORD: clave = '' } = env;
  // En Vercel la referencia del proyecto puede omitirse: va en el usuario de la URL limitada.
  // Si APPGRD_DB_REF está definida, debe coincidir con la de la URL.
  const refUrl = env.VERCEL ? (url.match(new RegExp(`^postgres(?:ql)?://${rolApp}\\.([a-z]{20}):`)) || [])[1] || '' : '';
  const ref = env.APPGRD_DB_REF || refUrl;
  const base = env.APPGRD_DB_PROJECT === 'appcmst' && env.APPGRD_DB_PREFIX === 'appgrd_' &&
    /^[a-z]{20}$/.test(ref || '') && /^[a-f0-9]{64}$/.test(key || '');
  const local = env.COVADONGA_DB === 'cli' && !env.VERCEL && (!env.HOST || env.HOST === '127.0.0.1');
  // Solo el usuario limitado: nunca la conexión del dueño de la base.
  const urlValida = new RegExp(`^postgres(?:ql)?://${rolApp}\\.${ref}:[A-Za-z0-9_-]{20,128}@aws-\\d-[a-z]{2}-[a-z]+-\\d\\.pooler\\.supabase\\.com:6543/postgres$`).test(url);
  // En Vercel la única conexión posible es la URL del usuario limitado: COVADONGA_DB no es necesaria.
  const publicado = env.VERCEL === '1' && urlValida && clave.length >= 12;
  const configured = base && (local || publicado);
  const consultar = query || (publicado ? (_, sql) => queryUrl(url, sql) : queryCloud);
  // En Vercel se indica qué variable falta (solo el nombre, nunca valores) para facilitar la configuración.
  const faltan = env.VERCEL ? [
    ...(env.APPGRD_DB_PROJECT === 'appcmst' ? [] : ['APPGRD_DB_PROJECT=appcmst']),
    ...(env.APPGRD_DB_PREFIX === 'appgrd_' ? [] : ['APPGRD_DB_PREFIX=appgrd_']),
    ...(/^[a-z]{20}$/.test(ref || '') ? [] : env.APPGRD_DB_REF ? [`APPGRD_DB_REF (20 letras minúsculas; ${pista(original,'APPGRD_DB_REF')}; también puedes borrarla)`] : []),
    ...(/^[a-f0-9]{64}$/.test(key || '') ? [] : [`COVADONGA_CITA_KEY (64 caracteres; ${pista(original,'COVADONGA_CITA_KEY')})`]),
    ...(urlValida ? [] : [`COVADONGA_DATABASE_URL (la del usuario limitado, copiada de .local/appcmst/.env; ${pista(original,'COVADONGA_DATABASE_URL')})`]),
    ...(clave.length >= 12 ? [] : [`COVADONGA_PASSWORD (12 caracteres o más; ${pista(original,'COVADONGA_PASSWORD')})`])
  ] : [];
  const sesion = publicado ? sesiones(key, clave) : null;
  let intentos = { desde:Date.now(), n:0 };

  async function db(action, row) {
    let result;
    try { result = await consultar(ref, statement(action,row)); }
    catch (e) {
      // En los registros de Vercel y en el aviso queda la operación y el código del error, sin datos ni la consulta.
      console.error('Covadonga: consulta fallida', action, codigoError(e));
      throw offline(action + ' ' + codigoError(e));
    }
    if (action === 'panel') {
      if (!Array.isArray(result?.encuestas) || !Array.isArray(result?.meses)) throw offline(action + ' respuesta');
      return result;
    }
    if (action==='agenda/dia') {
      if(!Array.isArray(result?.dia)||!Array.isArray(result.historial)) throw offline(action + ' respuesta');
      return result;
    }
    if (action==='resumen') {
      if(!Array.isArray(result?.panel?.encuestas)||!Array.isArray(result.panel.meses)||!result.citas||typeof result.citas!=='object'||!Array.isArray(result.historial)||
        !catalogoValido(result.catalogo)||!Array.isArray(result.respuestas)) throw offline(action + ' respuesta');
      return result;
    }
    if (action==='catalogo') {
      if(!catalogoValido(result)) throw offline(action + ' respuesta');
      return result;
    }
    if (action==='preguntas') {
      if(!Array.isArray(result)) throw offline(action + ' respuesta');
      return result;
    }
    if (action==='catalogo/guardar'||action==='catalogo/eliminar'||action==='catalogo/ordenar') {
      if (result === 'ok') return;
      if (!Object.hasOwn(mensajesCatalogo, result)) throw offline(action + ' respuesta');
      throw new PublicError(mensajesCatalogo[result], result === 'no_existe' ? 404 : 409);
    }
    if (action==='registros/listar') {
      if(!Array.isArray(result?.filas)||!Array.isArray(result.historial)) throw offline(action + ' respuesta');
      return result;
    }
    if ((action==='registros/editar'||action==='registros/eliminar') && result === false)
      throw new PublicError('La encuesta ya no existe. Actualiza la lista.',404);
    if (action==='agenda/guardar') {
      if(!Number.isInteger(result)||result<0||result>row.length) throw offline(action + ' respuesta');
      return result;
    }
    if (action === 'encuestas' && result === false) throw new PublicError('Esta cita ya tiene una encuesta. No se creó otra.',409);
    if (action === 'meses' && result === false) throw new PublicError('El mes cambió. Usa Actualizar en Indicadores y vuelve a revisar los totales.',409);
    if (result !== true) throw offline(action + ' respuesta');
  }

  const catalogoValido = c => !!c && typeof c === 'object' && Object.keys(tablasCatalogo).every(k => Array.isArray(c[k]));
  // Preguntas vigentes para validar las encuestas. Se reutilizan un minuto (cada instancia de Vercel tiene
  // la suya) y, si una respuesta no calza, se vuelven a leer antes de rechazarla.
  let preguntas = null;
  async function vigentes(fresco) {
    if (fresco || !preguntas || Date.now() - preguntas.t > 60000) preguntas = { t:Date.now(), v:await db('preguntas') };
    return preguntas.v;
  }
  async function validarEncuesta(data) {
    try { return encuesta(data, await vigentes(false)); }
    catch (e) { if (e instanceof PublicError) throw e; }
    try { return encuesta(data, await vigentes(true)); }
    catch (e) { throw e instanceof PublicError ? e : new PublicError(e.message); }
  }
  // Índice de la encuesta: el de la lista de Configuración o el de la cita de la agenda.
  function indice(data) {
    if (typeof data.id === 'string' && /^[0-9a-f]{64}$/.test(data.id)) return data.id;
    const cita = typeof data.cita === 'string' ? data.cita.trim().toUpperCase() : '';
    if (!/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(cita)) throw new PublicError('Elige la encuesta que quieres eliminar.');
    return mac(key, 'covadonga-cita:' + cita);
  }

  return async (req, res, route, origen) => {
    const post = req.method === 'POST';
    if (!configured) throw faltan.length ? new PublicError('Configura en Vercel: '+faltan.join(', ')+'. Luego vuelve a desplegar.', 503, 'CONFIG') : invalid();
    if (publicado) {
      if (route === 'entrar' && post) {
        if (Date.now() - intentos.desde > 300000) intentos = { desde:Date.now(), n:0 };
        if (++intentos.n > 10) throw new PublicError('Demasiados intentos. Espera unos minutos.', 429);
        const data = await readJSON(req);
        if (typeof data.clave !== 'string' || !igual(data.clave, clave)) {
          await new Promise(ok => setTimeout(ok, 400));
          throw new PublicError('La clave no es correcta.', 401, 'LOGIN');
        }
        res.setHeader('Set-Cookie', cookie(sesion.emitir(origen), HORAS*3600));
        return json(res, 200, { ok:true });
      }
      if (route === 'salir' && post) {
        res.setHeader('Set-Cookie', cookie('', 0));
        return json(res, 200, { ok:true });
      }
      const token = req.headers.cookie?.split(';').map(c => c.trim()).find(c => c.startsWith('covadonga='))?.slice(10);
      if (!sesion.valida(token, origen)) throw new PublicError('Ingresa con la clave de recepción.', 401, 'LOGIN');
    }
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
      return json(res,200,{...r.panel,catalogo:r.catalogo,respuestas:r.respuestas,citas:[...citas].map(([mes,n])=>({mes,n})).sort((a,b)=>a.mes.localeCompare(b.mes)),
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
          // Faltas anteriores del mismo paciente (sin asistencias ni anulaciones con 24 h o más), para marcar reincidentes.
          const previas=agenda.historial(records.historial).filter(e=>esFalta(e.tipo)&&e.dia<=dia);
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
    // Configuración: cada cambio devuelve el catálogo completo actualizado. Las preguntas se revisan contra
    // las guardadas (base, opciones protegidas y códigos) y se guardan solo si nadie las cambió entretanto.
    if (post && (route === 'catalogo/guardar' || route === 'catalogo/eliminar' || route === 'catalogo/ordenar')) {
      const data = await readJSON(req);
      let item;
      try {
        if (!Object.hasOwn(tablasCatalogo, data.tabla)) throw Error('Sección de configuración no válida.');
        if (route === 'catalogo/ordenar' && data.tabla !== 'preguntas') throw Error('Operación no admitida.');
        item = route === 'catalogo/guardar' ? itemCatalogo(data.tabla, data) : route === 'catalogo/ordenar' ? { ids:idsOrden(data.ids) } : { id:idCatalogo(data.id) };
      } catch (err) { throw new PublicError(err.message); }
      if (data.tabla === 'preguntas' && route === 'catalogo/guardar') {
        const actuales = (await db('catalogo')).preguntas;
        try { item = { ...revisarPregunta(actuales, item), previo:actuales.find(p => p.id === item.id) ?? null }; }
        catch (err) { throw new PublicError(err.message, err.status || 400); }
      }
      await db(route, { tabla:data.tabla, ...item });
      if (data.tabla === 'preguntas') preguntas = null;
      return json(res, 200, await db('catalogo'));
    }
    // Encuestas registradas: lista del mes con día, hora y nombre (sin RUT ni teléfono), corrección y eliminación.
    if (post && route === 'registros/listar') {
      const data = await readJSON(req);
      if (!mesValido(data.mes)) throw new PublicError('Elige el mes de las encuestas.');
      const agenda = agendaPrivada(key);
      const { filas, historial } = await db(route, { mes:data.mes });
      let lista;
      try {
        // Faltas previas del mismo paciente (por RUT o nombre), con el mismo criterio que la agenda del día.
        const faltas = agenda.historial(historial).filter(e => esFalta(e.tipo));
        lista = filas.map(f => {
          if (f.mes !== data.mes || !/^[0-9a-f]{64}$/.test(f.cita_hash) || !Object.hasOwn(eventos, f.tipo)) throw offline();
          const c = f.cifrado ? agenda.abrirFila(f) : null;
          const previas = c ? faltas.filter(e => e.dia <= c.dia && e.cita !== c.cita && e.paciente === clavePaciente(c)).length : null;
          return { id:f.cita_hash, mes:f.mes, ...datosEncuesta(f), cita:c?.cita ?? null, dia:c?.dia ?? null, hora:c?.hora ?? null,
            nombre:c?.nombre ?? null, box:c?.box ?? null, previas };
        });
      } catch { throw new PublicError('No se pudo verificar la agenda de estas encuestas.',503); }
      return json(res, 200, lista.sort((a,b) => (a.dia||'9').localeCompare(b.dia||'9') || (a.hora||'').localeCompare(b.hora||'')));
    }
    if (post && route === 'registros/editar') {
      const { cita, mes, ...row } = await validarEncuesta(await readJSON(req));
      await db(route, { ...row, cita_hash:mac(key,'covadonga-cita:' + cita) });
      return json(res, 200, { ok:true });
    }
    if (post && route === 'registros/eliminar') {
      await db(route, { cita_hash:indice(await readJSON(req)) });
      return json(res, 200, { ok:true });
    }
    if (!post || !['encuestas','meses'].includes(route)) throw new PublicError('Operación no disponible.',404);
    const data = await readJSON(req);
    let valid;
    if (route === 'encuestas') valid = await validarEncuesta(data);
    else try {
      valid = cierre(data);
      if (data.anterior !== undefined) {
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
