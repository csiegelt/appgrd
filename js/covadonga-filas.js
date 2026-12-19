import { nombreEspecialidad, nombreProfesional } from './covadonga-datos.js';

// Situación copiada de Medilink, solo como referencia. El estado final se registra en la encuesta.
export const estados = ['Revisar', 'No asiste', 'Anulada', 'Atendido', 'Reservada', 'Confirmada'];
const clean = s => s.replace(/\s+/g,' ').trim();
const nombreLimpio = s => clean(s.replace(/[^\p{L}\p{M} '’.-]/gu,' '));
const normal = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const hora = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const rutPattern = /\b(\d{1,2}\.?\d{3}\.?\d{3})\s*[-–]\s*([\dkK])\b/;
const patronEstado = /\b(?:no\s+asist(?:e|i[oó])|nsp|anulad[ao]|cancelad[ao]|atendid[ao]|confirmad[ao]|reservad[ao])(?!\p{L})/iu;

export function normalizarRut(s) {
  const v = s.replace(/[.\s-]/g,'').toUpperCase();
  if (!/^\d{7,8}[\dK]$/.test(v)) return s.trim();
  return v.slice(0,-1)+'-'+v.at(-1);
}
// Mientras se escribe: solo dígitos y K (solo como dígito verificador), con guion antes del último.
export function formatearRut(valor) {
  const s=valor.toUpperCase().replace(/[^0-9K]/g,'').replace(/K(?=.)/g,'').replace(/^0+/,'').slice(0,9);
  return s.length<2?s:s.slice(0,-1)+'-'+s.at(-1);
}
// Teléfono chileno sin +56: nueve dígitos agrupados como 9 1234 5678. Ningún número
// local empieza con 56, así que con más de nueve dígitos ese inicio es el código del país.
export function formatearFono(valor) {
  let d=valor.replace(/\D/g,'');
  if(d.startsWith('56')&&d.length>9)d=d.slice(2);
  d=d.slice(0,9);
  return [d.slice(0,1),d.slice(1,5),d.slice(5)].filter(Boolean).join(' ');
}
export function rutValido(s) {
  const v = normalizarRut(s);
  if (!/^[1-9]\d{6,7}-[\dK]$/.test(v)) return false;
  const sum = [...v.slice(0,-2)].reverse().reduce((n,d,i)=>n+Number(d)*(2+i%6),0);
  return '0123456789K'[(11-sum%11)%11]===v.at(-1);
}
export function telefonos(valor) {
  const lista=valor.trim().split(/\s+(?:-|–)\s+|[,;/]|\s+(?=\+56)/).filter(Boolean);
  return [...new Set(lista.map(t=>{
    const digits=t.replace(/[()\s.-]/g,'');
    if (/^\+?56[2-9]\d{8}$/.test(digits)) return '+'+digits.replace('+','');
    return /^[2-9]\d{8}$/.test(digits)?'+56'+digits:digits;
  }))].join(', ');
}
function clasificar(texto) {
  const s=normal(texto);
  if (/\b(?:[mn]o\s*asist[eio]*|nsp)\b/.test(s)) return 'No asiste';
  if (/\b(?:anulad|cancelad)/.test(s)) return 'Anulada';
  if (/\baten[cd]id[oa]/.test(s)) return 'Atendido';
  if (/\bconfirmad/.test(s)) return 'Confirmada';
  if (/\breservad/.test(s)) return 'Reservada';
  return 'Revisar';
}
export function desdeOCR(fila) {
  const digitos=fila.hora.replace(/\D/g,'');
  const h=digitos.padStart(4,'0').replace(/^(\d\d)(\d\d)$/,'$1:$2');
  return {hora:digitos.length>=3 && hora.test(h)?h:'',nombre:nombreLimpio(fila.nombre),
    rut:normalizarRut(fila.rut),telefono:telefonos(fila.telefono),estado:clasificar(fila.estado)};
}

// Tratar el HTML y Markdown del portapapeles únicamente como texto, sin cargar enlaces.
function tablaPlana(s) {
  return s.replace(/<!--[\s\S]*?-->/g,'').replace(/<(?:style|script)\b[^>]*>[\s\S]*?<\/(?:style|script)>/gi,'')
    .replace(/<\/tr\s*>/gi,'\n').replace(/<\/t[hd]\s*>/gi,'\t').replace(/<br\s*\/?>/gi,'\n')
    .replace(/<[^>]*>/g,' ').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1')
    .replace(/&#(x[0-9a-f]{1,6}|\d{1,7});/gi,(_,v)=>{
      const n=/^x/i.test(v)?parseInt(v.slice(1),16):Number(v);
      return n>0 && n<=0x10ffff?String.fromCodePoint(n):' ';
    }).replace(/&nbsp;|\u00a0/gi,' ').replace(/[*|]/g,'\t').replace(/\r/g,'');
}
export function filas(texto) {
  if (typeof texto!=='string'||texto.length>300000) throw Error('Pega una agenda de hasta 100 citas por vez.');
  const plano=tablaPlana(texto);
  const puntos=[...plano.matchAll(/(?:^|[\n\t]) *([01]?\d|2[0-3])[:.]([0-5]\d)(?=\s|$)/g)];
  if (puntos.length>100)throw Error('Divide la agenda en grupos de hasta 100 citas.');
  return puntos.map((p,i)=>{
    const bloque=plano.slice(p.index+p[0].length,puntos[i+1]?.index).trim();
    const rut=rutPattern.exec(bloque);
    const estado=patronEstado.exec(bloque);
    const paciente=bloque.slice(0,estado?.index).split(/\b(?:Dr[a]?\.|Consulta\b|Profesional\b|Atenci[oó]n\b)/i)[0];
    const antes=paciente.slice(0,rut?.index).split(/\+|\d|\b(?:RUT|Tel[eé]fono)\b/i)[0];
    const nombre=nombreLimpio(antes.split(/\t+/).map(s=>s.trim()).find(Boolean)||'');
    const resto=rut?paciente.slice(rut.index+rut[0].length):paciente;
    const numeros=resto.match(/(?<![+\d])(?:\+?56[ -]?)?[2-9](?:[ -]?\d){8}(?!\d)/g)||[];
    return {hora:p[1].padStart(2,'0')+':'+p[2],nombre,estado:clasificar(estado?.[0]||''),
      rut:rut?normalizarRut(rut[1]+rut[2]):'',telefono:telefonos(numeros.join(', '))};
  });
}

export function validarDia(dia) {
  if(typeof dia!=='string'||!/^20\d\d-\d\d-\d\d$/.test(dia) || !Number.isFinite(Date.parse(dia)) ||
     new Date(dia).toISOString().slice(0,10)!==dia) throw Error('Elige el día de la agenda.');
  return dia;
}
export function validarFila(r) {
  if (!r || !['nombre','rut','telefono','box','hora'].every(k=>typeof r[k]==='string'))throw Error('Completa los campos de la cita.');
  const dia=validarDia(r.dia),box=r.box.trim().toUpperCase();
  if(!/^[A-Z0-9]{1,12}$/.test(box))throw Error('Usa un código de agenda de 1 a 12 letras o números.');
  if(!hora.test(r.hora))throw Error('Verifica la hora.');
  const nombre=clean(r.nombre);
  if(nombre.length<3 || nombre.length>100 || nombreLimpio(nombre)!==nombre || !/\p{L}/u.test(nombre)) throw Error('Revisa el nombre.');
  const rut=normalizarRut(r.rut),telefono=telefonos(r.telefono);
  if(rut&&!rutValido(rut))throw Error('Comprueba el dígito verificador del RUT o deja el campo vacío.');
  if(telefono&&!/^\+56[2-9]\d{8}(?:, \+56[2-9]\d{8}){0,2}$/.test(telefono))throw Error('Revisa el teléfono chileno o deja el campo vacío.');
  if(typeof r.especialidad!=='string'||!nombreEspecialidad.test(r.especialidad)||!estados.includes(r.estado)) throw Error('Verifica la especialidad y el estado de la cita.');
  // Profesional de la agenda (opcional). Las citas guardadas antes no lo tienen.
  const profesional=typeof r.profesional==='string'?clean(r.profesional):'';
  if(profesional&&!nombreProfesional.test(profesional))throw Error('Revisa el nombre del profesional.');
  // Un paciente puede repetirse y varias citas pueden compartir hora: cada cita lleva un sufijo
  // aleatorio. Se conserva el código recibido (incluido el formato anterior sin sufijo).
  const base=`AG-${dia}-${box}-${r.hora.replace(':','')}`;
  const cita=typeof r.cita==='string'&&(r.cita===base||new RegExp(`^${base}-[A-Z0-9]{6}$`).test(r.cita))?r.cita:base+'-'+sufijo();
  return {dia,box,hora:r.hora,nombre,rut,telefono,estado:r.estado,especialidad:r.especialidad,profesional,cita};
}
function sufijo() {
  const bytes=crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map(b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('');
}
