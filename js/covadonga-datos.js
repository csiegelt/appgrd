// Catálogo compartido por recepción, el cálculo del panel y la validación del servidor.
export const eventos = {
  asistio: 'Asistió', nsp: 'No asistió (NSP)', tardia: 'Anuló con menos de 24 h', posterior: 'Anuló después del inicio',
  anticipada: 'Anuló con 24 h o más'
};
// Faltas: NSP y anulaciones tardías o posteriores. «Asistió» y la anulación anticipada no cuentan.
export const esFalta = t => t === 'nsp' || t === 'tardia' || t === 'posterior';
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
  const { mes, tipo, edad, especialidad } = d;
  const cita = texto(d.cita).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(cita)) throw Error('Revisa el código de la cita. Usa letras, números, guion o guion bajo.');
  if (!mesValido(mes) || !codigo(eventos, tipo) || !edades.includes(edad) || !especialidades.includes(especialidad))
    throw Error('Completa el mes, el evento, el tramo de edad y la especialidad.');
  // Prestación y valor en pesos: opcionales, para cualquier estado. El valor necesita la prestación.
  if (d.prestacion != null && typeof d.prestacion !== 'string') throw Error('Escribe la prestación como texto.');
  const prestacion = texto(d.prestacion) || null;
  if (prestacion && !/^[\p{L}\p{N}][\p{L}\p{N} .,'()/+-]{1,59}$/u.test(prestacion))
    throw Error('Escribe la prestación con 2 a 60 caracteres, sin datos del paciente.');
  const bruto = typeof d.valor === 'number' ? String(d.valor) : typeof d.valor === 'string' ? d.valor.replace(/[$.\s]/g, '') : d.valor == null ? '' : null;
  if (bruto === null || (bruto !== '' && !/^\d{1,8}$/.test(bruto))) throw Error('Ingresa el valor en pesos, solo números.');
  const valor = bruto === '' ? null : Number(bruto);
  if (valor !== null && !prestacion) throw Error('Indica la prestación a la que corresponde el valor.');
  // Si asistió no hay motivo ni cupo que recuperar.
  if (tipo === 'asistio') return { cita, mes, tipo, edad, especialidad, motivo:null, otro:null, recuperacion:null, prestacion, valor };
  const { motivo, recuperacion } = d;
  if (!codigo(motivos, motivo) || (motivo === 'confirmo' && tipo !== 'nsp')) throw Error('Selecciona un motivo válido para el evento.');
  if (!codigo(recuperaciones, recuperacion)) throw Error('Indica si se verificó la recuperación del cupo.');
  const otro = motivo === 'otro' ? texto(d.otro) : null;
  if (motivo === 'otro' && (!/^[\p{L}][\p{L} ,'-]{2,79}$/u.test(otro) || typeof d.otro !== 'string'))
    throw Error('Escribe una categoría de 3 a 80 caracteres sin números, datos clínicos ni identificadores.');
  return { cita, mes, tipo, edad, especialidad, motivo, otro, recuperacion, prestacion, valor };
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
    (f.tipo ? r.tipo === f.tipo && r.tipo !== 'asistio' : esFalta(r.tipo)) &&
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

// Reincidencia: eventos {p, mes, tipo} con un identificador de paciente opaco por respuesta.
// Cuenta pacientes con falta (NSP o anulación tardía o posterior) en el período y, entre ellos,
// quienes suman dos o más faltas hasta ese mes. Las anulaciones con 24 h o más no cuentan.
export function reincidencia(lista = [], mes = '') {
  const faltas = lista.filter(e => esFalta(e.tipo) && (!mes || e.mes <= mes));
  const pacientes = new Map();
  for (const e of faltas) {
    const p = pacientes.get(e.p) || { total: 0, periodo: 0 };
    p.total++; if (!mes || e.mes === mes) p.periodo++;
    pacientes.set(e.p, p);
  }
  const conFalta = [...pacientes.values()].filter(p => p.periodo);
  const reincidentes = conFalta.filter(p => p.total >= 2);
  const eventos = conFalta.reduce((n, p) => n + p.periodo, 0);
  const deReincidentes = reincidentes.reduce((n, p) => n + p.periodo, 0);
  return { pacientes: conFalta.length, reincidentes: reincidentes.length, pct: porcentaje(reincidentes.length, conFalta.length),
    eventos, concentracion: porcentaje(deReincidentes, eventos), maximo: Math.max(0, ...conFalta.map(p => p.total)) };
}

// Consolidado mensual automático, sin totales manuales. Citas = filas cargadas en la agenda del
// mes. Atendidas (estimadas) = citas sin encuesta, porque el estado final solo existe en la encuesta.
export const meta = 12;
const sinContactoReal = ['no_contesta', 'contacto'];
export function consolidar(encuestas = [], citas = [], eventosPaciente = []) {
  const meses = [...new Set([...encuestas.map(r => r.mes), ...citas.filter(c => c.n > 0).map(c => c.mes)])].sort();
  return meses.map(mes => {
    const del = encuestas.filter(r => r.mes === mes);
    const suma = f => del.filter(f).reduce((n, r) => n + r.n, 0);
    const pesos = f => del.filter(f).reduce((n, r) => n + (r.valor || 0), 0);
    const conValor = f => del.filter(f).reduce((n, r) => n + (r.con_valor || 0), 0);
    const nsp = suma(r => r.tipo === 'nsp'), tardias = suma(r => r.tipo === 'tardia' || r.tipo === 'posterior');
    const anticipadas = suma(r => r.tipo === 'anticipada'), faltas = nsp + tardias, asistencias = suma(r => r.tipo === 'asistio');
    const agendadas = citas.find(c => c.mes === mes)?.n || 0;
    const completa = agendadas > 0 && agendadas >= faltas + anticipadas + asistencias;
    const atendidas = completa ? agendadas - faltas - anticipadas : null;
    const t = completa ? tasas([{ atendidas, nsp, anuladas: tardias }]) : { nspPct: null, combinada: null };
    const recuperados = suma(r => esFalta(r.tipo) && r.recuperacion === 'si');
    const verificados = suma(r => esFalta(r.tipo) && r.recuperacion !== 'pendiente');
    const contactadas = suma(r => esFalta(r.tipo) && !sinContactoReal.includes(r.motivo));
    // Valor perdido: faltas cuyo cupo no se recuperó. Las faltas sin valor registrado se informan aparte.
    const valorPerdido = pesos(r => esFalta(r.tipo) && r.recuperacion !== 'si'), valorAtendido = pesos(r => r.tipo === 'asistio');
    const sinValor = faltas - conValor(r => esFalta(r.tipo));
    const porPrestacion = new Map();
    for (const r of del.filter(r => r.prestacion && (esFalta(r.tipo) || r.tipo === 'asistio'))) {
      const p = porPrestacion.get(r.prestacion) || { nombre: r.prestacion, asistio: 0, faltas: 0, valorAtendido: 0, valorPerdido: 0 };
      if (r.tipo === 'asistio') { p.asistio += r.n; p.valorAtendido += r.valor || 0; }
      else { p.faltas += r.n; if (r.recuperacion !== 'si') p.valorPerdido += r.valor || 0; }
      porPrestacion.set(r.prestacion, p);
    }
    const prestaciones = [...porPrestacion.values()].sort((a, b) => b.valorPerdido - a.valorPerdido || b.faltas - a.faltas || a.nombre.localeCompare(b.nombre, 'es'));
    const a = analizar(encuestas, { mes });
    const r = reincidencia(eventosPaciente, mes);
    return { mes, agendadas, completa, atendidas, nsp, tardias, anticipadas, faltas, asistencias, recuperados, verificados,
      valorPerdido, valorAtendido, sinValor, prestaciones,
      perdidos: faltas - recuperados, recuperadosPct: porcentaje(recuperados, faltas), contacto: porcentaje(contactadas, faltas),
      nspPct: t.nspPct, combinada: t.combinada, motivo: a.pareto[0] || null,
      pacientes: r.pacientes, reincidentes: r.reincidentes, reincidenciaPct: r.pct, concentracion: r.concentracion };
  });
}

// Acción sugerida por motivo principal, para la lectura del consolidado.
export const acciones = {
  contacto: 'Actualiza el teléfono en la ficha al agendar.',
  no_contesta: 'Prueba otro horario de llamada o un mensaje el día anterior.',
  fonasa: 'Verifica el convenio del profesional al agendar.',
  duplicada: 'Revisa horas duplicadas antes de confirmar.',
  anticipacion: 'Agrega un recordatorio cuando la reserva supera 14 días.',
  reincidente: 'Confirma dos veces a pacientes con faltas previas.',
  agenda: 'Reduce los cambios y bloqueos de agenda del centro.',
  confirmo: 'Refuerza el recordatorio el mismo día de la cita.',
  otro: 'Revisa las categorías escritas en «Otro motivo».'
};
const fmt = n => n.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const pesos = n => '$' + Math.round(n).toLocaleString('es-CL');
const nombreMes = m => { const [y, n] = m.split('-').map(Number); return new Date(y, n - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' }); };
// Hallazgos breves y accionables a partir del mes elegido y el anterior.
export function hallazgos(m, previo) {
  if (!m) return [];
  const out = [];
  if (!m.completa) out.push(m.agendadas ? 'La agenda cargada tiene menos citas que encuestas: carga la agenda completa del mes para confiar en las tasas.'
    : 'No hay agenda cargada este mes: las tasas aparecen al pegar las citas del día en Agenda.');
  if (m.combinada !== null) {
    const d = m.combinada - meta;
    out.push(d > 0 ? `La tasa combinada (${fmt(m.combinada)} %) supera la meta de ${meta} % en ${fmt(d)} pp: prioriza confirmar las citas por teléfono el día anterior.`
      : `La tasa combinada (${fmt(m.combinada)} %) está dentro de la meta de ${meta} %.`);
    if (previo?.combinada != null) {
      const v = m.combinada - previo.combinada;
      if (Math.abs(v) >= 0.05) out.push(`Frente a ${nombreMes(previo.mes)}, la tasa combinada ${v > 0 ? 'subió' : 'bajó'} ${fmt(Math.abs(v))} pp.`);
    }
  }
  if (m.motivo) out.push(`El motivo más frecuente es «${m.motivo.nombre}» (${fmt(m.motivo.parte)} % de las faltas con motivo). ${acciones[m.motivo.id] || ''}`.trim());
  if (m.reincidentes) out.push(`${m.reincidentes} ${m.reincidentes === 1 ? 'paciente reincide' : 'pacientes reinciden'} y ${m.reincidentes === 1 ? 'concentra' : 'concentran'} el ${fmt(m.concentracion)} % de las faltas del mes.`);
  if (m.valorPerdido) {
    const top = m.prestaciones.find(p => p.valorPerdido);
    out.push(`Las faltas sin recuperar suman ${pesos(m.valorPerdido)}${top ? `; la mayor parte en «${top.nombre}» (${pesos(top.valorPerdido)})` : ''}.` +
      (m.sinValor ? ` ${m.sinValor} ${m.sinValor === 1 ? 'falta no tiene' : 'faltas no tienen'} valor registrado.` : ''));
  } else if (m.faltas && m.sinValor === m.faltas) out.push('Registra la prestación y su valor en las encuestas para estimar el dinero perdido por las faltas.');
  if (m.faltas && m.verificados) out.push(`Se recuperó el ${fmt(m.recuperadosPct)} % de los cupos perdidos (${m.recuperados} de ${m.faltas}).`);
  else if (m.faltas) out.push('Falta verificar si se ocuparon los cupos: marca «Sí, se ocupó» o «No se ocupó» en cada encuesta.');
  return out;
}
