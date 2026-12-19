import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { queryCloud, statement } from '../scripts/covadonga-db.mjs';
import { PublicError } from './errors.mjs';
import { sessionTokens } from './session-token.mjs';
import { encuesta, cierre } from '../js/covadonga-datos.js';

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

const cookieName = 'appgrd-covadonga';
const invalid = () => new PublicError('Falta configurar la conexión y el acceso del equipo a Covadonga.', 503, 'CONFIG');
const offline = () => new PublicError('No se pudo confirmar la operación en Supabase. Actualiza los indicadores antes de reintentar.', 503, 'CONEXION');
const mac = (key, value) => createHmac('sha256', key).update(value).digest('hex');

export function covadongaAPI({ env, json, readJSON, query = queryCloud }) {
  const { APPGRD_DB_REF: ref, COVADONGA_PASSWORD: password, COVADONGA_CITA_KEY: key } = env;
  const configured = env.APPGRD_DB_PROJECT === 'appcmst' && env.APPGRD_DB_PREFIX === 'appgrd_' &&
    /^[a-z]{20}$/.test(ref || '') && env.COVADONGA_DB === 'cli' &&
    !env.VERCEL && (!env.HOST || env.HOST === '127.0.0.1') &&
    typeof password === 'string' && password.trim().length >= 12 && /^[a-f0-9]{64}$/.test(key || '');
  let attempts = 0, since = 0;
  const revoked = new Map();

  async function db(action, row) {
    let result;
    try { result = await query(ref, statement(action,row)); }
    catch { throw offline(); }
    if (action === 'panel') {
      if (!Array.isArray(result?.encuestas) || !Array.isArray(result?.meses)) throw offline();
      return result;
    }
    if (action === 'encuestas' && result === false) throw new PublicError('Esta cita ya tiene una encuesta. No se creó otra.',409);
    if (action === 'meses' && result === false) throw new PublicError('El mes cambió. Usa Actualizar en Indicadores y vuelve a revisar los totales.',409);
    if (result !== true) throw offline();
  }

  return async (req, res, route, origin) => {
    const post = req.method === 'POST';
    if (!configured) throw invalid();
    const tokens = sessionTokens({ secret: mac(key, 'covadonga-login:' + password), origin });
    const token = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    const session = tokens.verify(token);
    const putCookie = (value, age) => res.setHeader('Set-Cookie',
      `${cookieName}=${value}; Path=/api/covadonga; HttpOnly; SameSite=Strict; Max-Age=${age}${origin.startsWith('https:') ? '; Secure' : ''}`);
    if (route === 'salir' && post) {
      if (session) revoked.set(session.id, session.expires);
      putCookie('',0);
      return json(res,200,{ok:true});
    }
    if (route === 'entrar' && post) {
      if (Date.now() - since >= 60000) { since = Date.now(); attempts = 0; }
      if (attempts >= 10) throw new PublicError('Espera un minuto antes de intentar de nuevo.',429);
      const data = await readJSON(req);
      if (typeof data.password !== 'string' || !timingSafeEqual(Buffer.from(mac(key,data.password)),Buffer.from(mac(key,password)))) {
        attempts++;
        throw new PublicError('Clave de recepción incorrecta.',401);
      }
      const dataPanel = await db('panel');
      putCookie(tokens.issue({id:randomBytes(32).toString('base64url'),expires:Date.now()+8*3600000}),28800);
      return json(res,200,dataPanel);
    }
    for (const [id,expires] of revoked) if (expires <= Date.now()) revoked.delete(id);
    if (!session || revoked.has(session.id)) throw new PublicError('Ingresa con la clave de recepción.',401);
    if (route === 'panel' && req.method === 'GET') return json(res,200,await db('panel'));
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
