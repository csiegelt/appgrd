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
// Configuración: categorías de prestación y formatos de nombre (sin números ni datos personales
// en especialidades y profesionales). Las encuestas guardan el nombre vigente al registrarlas.
export const categorias = { consulta: 'Consulta', procedimiento: 'Procedimiento', examen: 'Examen' };
export const nombreEspecialidad = /^[\p{L}][\p{L} .,'()/-]{1,47}$/u;
export const nombreProfesional = /^[\p{L}][\p{L} .'-]{2,79}$/u;
export const nombrePrestacion = /^[\p{L}\p{N}][\p{L}\p{N} .,'()/+-]{1,59}$/u;
// Prestaciones base de la migración 005 (sin valor: cada centro fija el suyo en Configuración).
export const prestacionesBase = [
  ['Consulta medicina general', 'consulta', 'Medicina general'], ['Consulta medicina familiar', 'consulta', 'Medicina familiar'],
  ['Consulta medicina interna', 'consulta', 'Medicina interna'], ['Consulta cardiología', 'consulta', 'Cardiología'],
  ['Consulta cirugía general', 'consulta', 'Cirugía general'], ['Consulta dermatología', 'consulta', 'Dermatología'],
  ['Consulta endocrinología', 'consulta', 'Endocrinología'], ['Consulta gastroenterología', 'consulta', 'Gastroenterología'],
  ['Consulta ginecología', 'consulta', 'Ginecología'], ['Consulta neurología', 'consulta', 'Neurología'],
  ['Consulta nutricionista', 'consulta', 'Nutrición'], ['Consulta odontológica', 'consulta', 'Odontología'],
  ['Consulta oftalmología', 'consulta', 'Oftalmología'], ['Consulta otorrinolaringología', 'consulta', 'Otorrinolaringología'],
  ['Consulta pediatría', 'consulta', 'Pediatría'], ['Consulta psicología', 'consulta', 'Psicología'],
  ['Consulta psiquiatría', 'consulta', 'Psiquiatría'], ['Consulta traumatología', 'consulta', 'Traumatología'],
  ['Consulta urología', 'consulta', 'Urología'], ['Evaluación fonoaudiológica', 'consulta', 'Fonoaudiología'],
  ['Control médico', 'consulta', null],
  ['Sesión de kinesiología', 'procedimiento', 'Kinesiología'], ['Curación simple', 'procedimiento', null],
  ['Inyección intramuscular', 'procedimiento', null], ['Infiltración articular', 'procedimiento', 'Traumatología'],
  ['Biopsia de piel', 'procedimiento', 'Dermatología'], ['Lavado de oídos', 'procedimiento', 'Otorrinolaringología'],
  ['Limpieza dental', 'procedimiento', 'Odontología'], ['Inserción de DIU', 'procedimiento', 'Ginecología'],
  ['Endoscopía digestiva alta', 'procedimiento', 'Gastroenterología'],
  ['Electrocardiograma', 'examen', 'Cardiología'], ['Ecocardiograma', 'examen', 'Cardiología'],
  ['Holter de ritmo 24 h', 'examen', 'Cardiología'], ['Holter de presión arterial', 'examen', 'Cardiología'],
  ['Test de esfuerzo', 'examen', 'Cardiología'], ['Ecografía abdominal', 'examen', 'Radiología'],
  ['Ecografía ginecológica', 'examen', 'Ginecología'], ['Radiografía de tórax', 'examen', 'Radiología'],
  ['Mamografía', 'examen', 'Radiología'], ['Toma de muestras de laboratorio', 'examen', null],
  ['Espirometría', 'examen', 'Medicina interna'], ['Audiometría', 'examen', 'Fonoaudiología'],
  ['Fondo de ojo', 'examen', 'Oftalmología'], ['Papanicolaou (PAP)', 'examen', 'Ginecología'],
  ['Electroencefalograma', 'examen', 'Neurología']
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
// Valor en pesos: vacío (null) o entero de hasta 8 dígitos; acepta $, puntos y espacios.
export function valorPesos(v) {
  const bruto = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.replace(/[$.\s]/g, '') : v == null ? '' : null;
  if (bruto === null || (bruto !== '' && !/^\d{1,8}$/.test(bruto))) throw Error('Ingresa el valor en pesos, solo números.');
  return bruto === '' ? null : Number(bruto);
}

export function encuesta(d) {
  const { mes, tipo, edad, especialidad } = d;
  const cita = texto(d.cita).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(cita)) throw Error('Revisa el código de la cita. Usa letras, números, guion o guion bajo.');
  if (!mesValido(mes) || !codigo(eventos, tipo) || !edades.includes(edad) || typeof especialidad !== 'string' || !nombreEspecialidad.test(especialidad))
    throw Error('Completa el mes, el evento, el tramo de edad y la especialidad.');
  if (d.profesional != null && typeof d.profesional !== 'string') throw Error('Elige el profesional de la lista.');
  const profesional = texto(d.profesional) || null;
  if (profesional && !nombreProfesional.test(profesional)) throw Error('Revisa el nombre del profesional.');
  // Prestación y valor en pesos: opcionales, para cualquier estado. El valor necesita la prestación.
  if (d.prestacion != null && typeof d.prestacion !== 'string') throw Error('Escribe la prestación como texto.');
  const prestacion = texto(d.prestacion) || null;
  if (prestacion && !nombrePrestacion.test(prestacion))
    throw Error('Escribe la prestación con 2 a 60 caracteres, sin datos del paciente.');
  const valor = valorPesos(d.valor);
  if (valor !== null && !prestacion) throw Error('Indica la prestación a la que corresponde el valor.');
  // Si asistió no hay motivo ni cupo que recuperar.
  if (tipo === 'asistio') return { cita, mes, tipo, edad, especialidad, motivo:null, otro:null, recuperacion:null, prestacion, valor, profesional };
  const { motivo, recuperacion } = d;
  if (!codigo(motivos, motivo) || (motivo === 'confirmo' && tipo !== 'nsp')) throw Error('Selecciona un motivo válido para el evento.');
  if (!codigo(recuperaciones, recuperacion)) throw Error('Indica si se verificó la recuperación del cupo.');
  const otro = motivo === 'otro' ? texto(d.otro) : null;
  if (motivo === 'otro' && (!/^[\p{L}][\p{L} ,'-]{2,79}$/u.test(otro) || typeof d.otro !== 'string'))
    throw Error('Escribe una categoría de 3 a 80 caracteres sin números, datos clínicos ni identificadores.');
  return { cita, mes, tipo, edad, especialidad, motivo, otro, recuperacion, prestacion, valor, profesional };
}

// Registros de Configuración. Se valida igual en el navegador, en el modo de prueba y en el servidor.
export const tablasCatalogo = { especialidades: 'especialidad', profesionales: 'profesional', prestaciones: 'prestación' };
export function idCatalogo(v) {
  const id = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,9}$/.test(v) ? Number(v) : NaN;
  if (!Number.isSafeInteger(id) || id < 1) throw Error('El registro no es válido. Actualiza la configuración.');
  return id;
}
export function itemCatalogo(tabla, d = {}) {
  if (!codigo(tablasCatalogo, tabla)) throw Error('Sección de configuración no válida.');
  const id = d.id == null || d.id === '' ? null : idCatalogo(d.id);
  const nombre = texto(d.nombre), activo = d.activo !== false;
  if (tabla === 'especialidades') {
    if (!nombreEspecialidad.test(nombre)) throw Error('Escribe la especialidad con 2 a 48 letras, sin números.');
    return { id, nombre, activo };
  }
  const especialidad_id = d.especialidad_id == null || d.especialidad_id === '' ? null : idCatalogo(d.especialidad_id);
  if (tabla === 'profesionales') {
    if (!nombreProfesional.test(nombre)) throw Error('Escribe el nombre del profesional con 3 a 80 letras, sin números.');
    if (especialidad_id === null) throw Error('Elige la especialidad del profesional.');
    return { id, nombre, especialidad_id, activo };
  }
  if (!nombrePrestacion.test(nombre)) throw Error('Escribe la prestación con 2 a 60 caracteres, sin datos del paciente.');
  if (!codigo(categorias, d.categoria)) throw Error('Elige la categoría: consulta, procedimiento o examen.');
  return { id, nombre, categoria: d.categoria, especialidad_id, valor: valorPesos(d.valor), activo };
}
export const mensajesCatalogo = {
  duplicado: 'Ya existe un registro con ese nombre.',
  referencia: 'La especialidad elegida ya no existe. Actualiza la configuración.',
  no_existe: 'El registro ya no existe. Actualiza la configuración.',
  en_uso: 'La especialidad tiene profesionales o prestaciones asociadas: desactívala o reasígnalos antes de eliminarla.'
};
const fallo = k => Object.assign(Error(mensajesCatalogo[k]), { status: k === 'no_existe' ? 404 : 409, motivo: k });
// Mismas reglas que la base (nombre único sin distinguir mayúsculas, especialidad existente y en uso)
// para el modo de prueba, que trabaja en memoria.
export function editarCatalogo(c, accion, tabla, item) {
  const lista = c[tabla], igual = (a, b) => a.toLowerCase() === b.toLowerCase();
  if (accion === 'eliminar') {
    if (!lista.some(x => x.id === item.id)) throw fallo('no_existe');
    if (tabla === 'especialidades' && [...c.profesionales, ...c.prestaciones].some(x => x.especialidad_id === item.id)) throw fallo('en_uso');
    return { ...c, [tabla]: lista.filter(x => x.id !== item.id) };
  }
  if (lista.some(x => x.id !== item.id && igual(x.nombre, item.nombre))) throw fallo('duplicado');
  if (item.especialidad_id != null && !c.especialidades.some(e => e.id === item.especialidad_id)) throw fallo('referencia');
  if (item.id === null) return { ...c, [tabla]: [...lista, { ...item, id: Math.max(0, ...lista.map(x => x.id)) + 1 }] };
  if (!lista.some(x => x.id === item.id)) throw fallo('no_existe');
  return { ...c, [tabla]: lista.map(x => x.id === item.id ? { ...item } : x) };
}
// Catálogo del modo de prueba: especialidades y prestaciones base, con los valores y profesionales indicados.
export function catalogoInicial(valores = {}, profesionales = []) {
  const esp = especialidades.filter(e => e !== 'Sin dato').map((nombre, i) => ({ id: i + 1, nombre, activo: true }));
  const id = n => esp.find(e => e.nombre === n)?.id ?? null;
  return { especialidades: esp,
    profesionales: profesionales.map(([nombre, e], i) => ({ id: i + 1, nombre, especialidad_id: id(e), activo: true })),
    prestaciones: prestacionesBase.map(([nombre, categoria, e], i) => ({ id: i + 1, nombre, categoria, especialidad_id: id(e), valor: valores[nombre] ?? null, activo: true })) };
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
    // Asistencias, faltas y valor por prestación, por categoría y por profesional.
    const agrupar = clave => {
      const grupos = new Map();
      for (const r of del.filter(r => esFalta(r.tipo) || r.tipo === 'asistio')) {
        const k = clave(r);
        if (k === null) continue;
        const g = grupos.get(k) || { nombre: k, asistio: 0, faltas: 0, valorAtendido: 0, valorPerdido: 0 };
        if (r.tipo === 'asistio') { g.asistio += r.n; g.valorAtendido += r.valor || 0; }
        else { g.faltas += r.n; if (r.recuperacion !== 'si') g.valorPerdido += r.valor || 0; }
        grupos.set(k, g);
      }
      return [...grupos.values()];
    };
    const orden = (a, b) => b.valorPerdido - a.valorPerdido || b.faltas - a.faltas || a.nombre.localeCompare(b.nombre, 'es');
    const prestaciones = agrupar(r => r.prestacion || null).map(p => ({ ...p,
      categoria: del.find(r => r.prestacion === p.nombre && r.categoria)?.categoria || null })).sort(orden);
    const etiquetas = [...Object.values(categorias), 'Sin categoría'];
    const porCategoria = agrupar(r => r.prestacion ? categorias[r.categoria] || 'Sin categoría' : null)
      .sort((a, b) => etiquetas.indexOf(a.nombre) - etiquetas.indexOf(b.nombre));
    const profesionales = agrupar(r => r.profesional || null).sort(orden);
    const a = analizar(encuestas, { mes });
    const r = reincidencia(eventosPaciente, mes);
    return { mes, agendadas, completa, atendidas, nsp, tardias, anticipadas, faltas, asistencias, recuperados, verificados,
      valorPerdido, valorAtendido, sinValor, prestaciones, categorias: porCategoria, profesionales,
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
    const conPerdida = m.categorias.filter(c => c.valorPerdido).sort((a, b) => b.valorPerdido - a.valorPerdido);
    if (conPerdida.length > 1) out.push(`Por categoría, «${conPerdida[0].nombre}» concentra el ${fmt(100 * conPerdida[0].valorPerdido / m.valorPerdido)} % del valor perdido.`);
  } else if (m.faltas && m.sinValor === m.faltas) out.push('Registra la prestación y su valor en las encuestas para estimar el dinero perdido por las faltas.');
  if (m.faltas && m.verificados) out.push(`Se recuperó el ${fmt(m.recuperadosPct)} % de los cupos perdidos (${m.recuperados} de ${m.faltas}).`);
  else if (m.faltas) out.push('Falta verificar si se ocuparon los cupos: marca «Sí, se ocupó» o «No se ocupó» en cada encuesta.');
  return out;
}
