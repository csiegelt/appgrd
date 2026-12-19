// Catálogo compartido por recepción, el cálculo del panel y la validación del servidor.
export const eventos = {
  nsp: 'No asistió (NSP)', tardia: 'Anuló con menos de 24 h', posterior: 'Anuló después del inicio',
  anticipada: 'Anuló con 24 h o más'
};
export const edades = ['0–17', '18–29', '30–44', '45–59', '60–74', '75 o más', 'Sin dato'];
export const especialidades = [
  'Cardiología', 'Cirugía general', 'Dermatología', 'Endocrinología', 'Fonoaudiología',
  'Gastroenterología', 'Ginecología', 'Kinesiología', 'Medicina familiar', 'Medicina general',
  'Medicina interna', 'Neurología', 'Nutrición', 'Odontología', 'Oftalmología',
  'Otorrinolaringología', 'Pediatría', 'Psicología', 'Psiquiatría', 'Radiología',
  'Traumatología', 'Urología', 'Otra especialidad', 'Sin dato'
];
export const motivos = {
  contacto: ['Teléfono erróneo o sin contacto', 'La ficha está incompleta o el número no existe.'],
  no_contesta: ['No contesta el llamado', 'Se llamó y ninguna llamada fue contestada.'],
  fonasa: ['Hora particular agendada como Fonasa', 'El profesional no atiende por ese convenio.'],
  duplicada: ['Hora duplicada', 'Misma prestación para el mismo día.'],
  anticipacion: ['Reserva con más de 14 días', 'Entre la reserva y la fecha de la cita.'],
  reincidente: ['Paciente reincidente', 'Hay un NSP o una anulación tardía previa.'],
  agenda: ['Cambio de agenda', 'El centro o el profesional movió o bloqueó la hora.'],
  confirmo: ['Confirmó y no llegó', 'Solo para NSP sin otra explicación.'],
  otro: ['Otro motivo', 'Escribe una categoría breve y anónima.'],
  rechaza: ['No quiso responder', 'Se logró contacto y declinó la encuesta.']
};
export const recuperaciones = { pendiente: 'Sin verificar', si: 'Sí, se ocupó', no: 'No se ocupó' };
export const sinRespuesta = ['no_contesta', 'rechaza'];
export const mesValido = v => typeof v === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(v);
const codigo = (map, k) => typeof k === 'string' && Object.hasOwn(map, k);
const texto = s => typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : '';

export function encuesta(d) {
  const { mes, tipo, edad, especialidad, motivo, recuperacion } = d;
  const cita = texto(d.cita).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(cita)) throw Error('Revisa el código de la cita. Usa letras, números, guion o guion bajo.');
  if (!mesValido(mes) || !codigo(eventos, tipo) || !edades.includes(edad) || !especialidades.includes(especialidad))
    throw Error('Completa el mes, el evento, el tramo de edad y la especialidad.');
  if (!codigo(motivos, motivo) || (motivo === 'confirmo' && tipo !== 'nsp')) throw Error('Selecciona un motivo válido para el evento.');
  if (!codigo(recuperaciones, recuperacion)) throw Error('Indica si se verificó la recuperación del cupo.');
  const otro = motivo === 'otro' ? texto(d.otro) : null;
  if (motivo === 'otro' && (!/^[\p{L}][\p{L} ,'-]{2,79}$/u.test(otro) || typeof d.otro !== 'string'))
    throw Error('Escribe una categoría de 3 a 80 caracteres sin números, datos clínicos ni identificadores.');
  return { cita, mes, tipo, edad, especialidad, motivo, otro, recuperacion };
}

export function cierre(d) {
  if (!mesValido(d.mes)) throw Error('Elige el mes del reporte.');
  const row = { mes: d.mes };
  for (const k of ['atendidas', 'nsp', 'anuladas']) {
    if (!['string','number'].includes(typeof d[k]) || !/^\d{1,7}$/.test(String(d[k]))) throw Error('Ingresa los tres totales enteros, incluido el cero si corresponde.');
    row[k] = Number(d[k]);
  }
  return row;
}

export const porcentaje = (n, total) => total ? 100 * n / total : null;
export function tasas(meses) {
  const sum = k => meses.reduce((a, m) => a + m[k], 0);
  const atendidas = sum('atendidas'), nsp = sum('nsp'), anuladas = sum('anuladas');
  const base = atendidas + nsp, total = base + anuladas;
  return { atendidas, nsp, anuladas, base, total, nspPct: porcentaje(nsp, base), combinada: porcentaje(nsp + anuladas, total) };
}

export function analizar(rows, f = {}) {
  const lista = rows.filter(r => (!f.mes || r.mes === f.mes) &&
    (f.tipo ? r.tipo === f.tipo : r.tipo !== 'anticipada') &&
    (!f.edad || r.edad === f.edad) && (!f.especialidad || r.especialidad === f.especialidad));
  const total = a => a.reduce((n, r) => n + r.n, 0);
  const contar = (k, v) => total(lista.filter(r => r[k] === v));
  function distribucion(k) {
    const grupos = new Map();
    for (const r of lista) {
      const g = grupos.get(r[k]) || { nombre: r[k], nsp: 0, anuladas: 0 };
      g[r.tipo === 'nsp' ? 'nsp' : 'anuladas'] += r.n;
      grupos.set(r[k], g);
    }
    return [...grupos.values()].sort((a,b) => k === 'edad' ? edades.indexOf(a.nombre) - edades.indexOf(b.nombre)
      : (b.nsp + b.anuladas) - (a.nsp + a.anuladas) || a.nombre.localeCompare(b.nombre, 'es'));
  }
  const base = lista.filter(r => f.incluirSinRespuesta || !sinRespuesta.includes(r.motivo));
  const n = total(base);
  let acumulado = 0;
  const pareto = Object.entries(motivos).map(([id,[nombre]]) => ({ id, nombre, cantidad: total(base.filter(r => r.motivo === id)) }))
    .filter(v => v.cantidad).sort((a,b) => b.cantidad - a.cantidad)
    .map(v => ({ ...v, parte: porcentaje(v.cantidad,n), acumulado: porcentaje(acumulado += v.cantidad,n) }));
  return { total: total(lista), nsp: contar('tipo','nsp'), anuladas: total(lista) - contar('tipo','nsp'),
    sinContacto: contar('motivo','no_contesta'), rechazo: contar('motivo','rechaza'),
    recuperados: contar('recuperacion','si'), verificados: total(lista) - contar('recuperacion','pendiente'),
    edades: distribucion('edad'), especialidades: distribucion('especialidad'), base: n, pareto };
}
