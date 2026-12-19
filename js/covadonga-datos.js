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
export const recuperaciones = { pendiente: 'Sin verificar', si: 'Sí, se ocupó', no: 'No se ocupó' };
export const sinRespuesta = ['no_contesta', 'rechaza'];
// Preguntas de la encuesta (Configuración). Las preguntas base, edad y motivo, alimentan los indicadores:
// se editan su texto y sus opciones, pero las opciones protegidas no se quitan. Las adicionales se crean,
// editan, ordenan, desactivan o eliminan sin tocar los cálculos de tasas.
export const tiposPregunta = { seleccion:'Selección única', si_no:'Sí o no', texto:'Texto breve', numero:'Número' };
export const aplicaPregunta = { todas:'En todas las encuestas', inasistencia:'Si no asistió o anuló', asistio:'Solo si asistió' };
const opcion = (codigo, nombre, ayuda = null, accion = null) => ({ codigo, nombre, ayuda, accion, activo:true });
export const opcionesSiNo = [opcion('si', 'Sí'), opcion('no', 'No')];
// Opciones con reglas propias en los cálculos (sin contacto, sin respuesta, solo NSP, detalle escrito) y la edad por omisión.
export const protegidas = { motivo:['contacto', 'no_contesta', 'confirmo', 'otro', 'rechaza'], edad:['Sin dato'] };
export const preguntasBase = [
  { clave:'edad', nombre:'Edad en años', ayuda:null, tipo:'seleccion', aplica:'todas', obligatoria:true, orden:1, activo:true,
    opciones:edades.map(e => opcion(e, e)) },
  { clave:'motivo', nombre:'Motivo principal', ayuda:'Elige una opción según la llamada o la revisión de la agenda.', tipo:'seleccion',
    aplica:'inasistencia', obligatoria:true, orden:2, activo:true,
    opciones:Object.entries(motivos).map(([k, [nombre, ayuda]]) => opcion(k, nombre, ayuda, acciones[k] ?? null)) }
];
// Configuración vigente de la encuesta. Sin preguntas guardadas (antes de conectar) rige la base.
export function configEncuesta(preguntas) {
  const lista = Array.isArray(preguntas) ? preguntas : [];
  const base = k => lista.find(p => p.clave === k) || { id:0, ...preguntasBase.find(p => p.clave === k) };
  const edad = base('edad'), motivo = base('motivo');
  const adicionales = lista.filter(p => !p.clave).sort((a, b) => a.orden - b.orden || a.id - b.id);
  const nombre = p => c => p.opciones.find(o => o.codigo === c)?.nombre ?? c;
  return { edad, motivo, adicionales, nombreEdad:nombre(edad), nombreMotivo:nombre(motivo) };
}
// Una pregunta se hace en todas las encuestas, solo si asistió o solo si no asistió o anuló.
export const seAplica = (p, tipo) => p.aplica === 'todas' || (p.aplica === 'asistio') === (tipo === 'asistio');
export const mesValido = v => typeof v === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(v);
const codigo = (map, k) => typeof k === 'string' && Object.hasOwn(map, k);
const texto = s => typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : '';
// Valor en pesos: vacío (null) o entero de hasta 8 dígitos; acepta $, puntos y espacios.
export function valorPesos(v) {
  const bruto = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.replace(/[$.\s]/g, '') : v == null ? '' : null;
  if (bruto === null || (bruto !== '' && !/^\d{1,8}$/.test(bruto))) throw Error('Ingresa el valor en pesos, solo números.');
  return bruto === '' ? null : Number(bruto);
}

// Respuestas adicionales: { id de la pregunta: código de opción, texto breve o número }.
const textoRespuesta = /^[\p{L}][\p{L} ,.'()-]{1,79}$/u;
function respuesta(p, v) {
  if (p.tipo === 'numero') {
    const n = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim().replace(/\./g, '') : '';
    if (!/^\d{1,5}$/.test(n)) throw Error(`Responde «${p.nombre}» con un número entero de 0 a 99.999.`);
    return Number(n);
  }
  if (p.tipo === 'texto') {
    const t = texto(v);
    if (typeof v !== 'string' || !textoRespuesta.test(t)) throw Error(`Responde «${p.nombre}» con 2 a 80 letras, sin números ni datos personales.`);
    return t;
  }
  if (typeof v !== 'string' || !p.opciones.some(o => o.codigo === v)) throw Error(`Elige una opción válida en «${p.nombre}».`);
  return v;
}
function respuestas(r, tipo, cfg) {
  if (r == null) r = {};
  if (typeof r !== 'object' || Array.isArray(r)) throw Error('Las respuestas adicionales no son válidas.');
  const out = {};
  for (const [k, v] of Object.entries(r)) {
    const p = cfg.adicionales.find(p => String(p.id) === k);
    if (!p) throw Error('Una pregunta de la encuesta ya no existe. Actualiza la página.');
    if (v === null || v === '' || !seAplica(p, tipo)) continue;
    out[k] = respuesta(p, v);
  }
  const falta = cfg.adicionales.find(p => p.activo && p.obligatoria && seAplica(p, tipo) && !Object.hasOwn(out, String(p.id)));
  if (falta) throw Error(`Responde «${falta.nombre}».`);
  return out;
}
const esOpcion = (p, c) => typeof c === 'string' && p.opciones.some(o => o.codigo === c);

// preguntas: las de Configuración. Se aceptan opciones inactivas, que conservan las encuestas anteriores.
export function encuesta(d, preguntas) {
  const cfg = configEncuesta(preguntas);
  const { mes, tipo, edad, especialidad } = d;
  const cita = texto(d.cita).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(cita)) throw Error('Revisa el código de la cita. Usa letras, números, guion o guion bajo.');
  if (!mesValido(mes) || !codigo(eventos, tipo) || !esOpcion(cfg.edad, edad) || typeof especialidad !== 'string' || !nombreEspecialidad.test(especialidad))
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
  const adicionales = respuestas(d.respuestas, tipo, cfg);
  if (tipo === 'asistio') return { cita, mes, tipo, edad, especialidad, motivo:null, otro:null, recuperacion:null, prestacion, valor, profesional, respuestas:adicionales };
  const { motivo, recuperacion } = d;
  if (!esOpcion(cfg.motivo, motivo) || (motivo === 'confirmo' && tipo !== 'nsp')) throw Error('Selecciona un motivo válido para el evento.');
  if (!codigo(recuperaciones, recuperacion)) throw Error('Indica si se verificó la recuperación del cupo.');
  const otro = motivo === 'otro' ? texto(d.otro) : null;
  if (motivo === 'otro' && (!/^[\p{L}][\p{L} ,'-]{2,79}$/u.test(otro) || typeof d.otro !== 'string'))
    throw Error('Escribe una categoría de 3 a 80 caracteres sin números, datos clínicos ni identificadores.');
  return { cita, mes, tipo, edad, especialidad, motivo, otro, recuperacion, prestacion, valor, profesional, respuestas:adicionales };
}

// Registros de Configuración. Se valida igual en el navegador, en el modo de prueba y en el servidor.
export const tablasCatalogo = { especialidades: 'especialidad', profesionales: 'profesional', prestaciones: 'prestación', preguntas: 'pregunta' };
export function idCatalogo(v) {
  const id = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,9}$/.test(v) ? Number(v) : NaN;
  if (!Number.isSafeInteger(id) || id < 1) throw Error('El registro no es válido. Actualiza la configuración.');
  return id;
}
const nombrePregunta = /^[\p{L}¿¡][\p{L}\p{N} ¿?¡!.,;:'"()«»/%+–-]{2,119}$/u;
const nombreOpcion = /^[\p{L}\p{N}][\p{L}\p{N} .,;:'()/%+–-]{0,59}$/u;
const codigoOpcion = /^[\p{L}\p{N} _.–-]{1,24}$/u;
function nota(v, largo = 160) {
  if (v != null && typeof v !== 'string') throw Error('Revisa los textos de ayuda.');
  const t = texto(v);
  if (t.length > largo || /[<>@\p{Cc}]/u.test(t)) throw Error(`Escribe las ayudas y descripciones con hasta ${largo} caracteres, sin datos personales.`);
  return t || null;
}
function itemPregunta(d) {
  const id = d.id == null || d.id === '' ? null : idCatalogo(d.id);
  const nombre = texto(d.nombre);
  if (!nombrePregunta.test(nombre)) throw Error('Escribe la pregunta con 3 a 120 caracteres.');
  if (!codigo(tiposPregunta, d.tipo)) throw Error('Elige el tipo de respuesta.');
  if (!codigo(aplicaPregunta, d.aplica)) throw Error('Indica en qué encuestas se hace la pregunta.');
  let opciones = [];
  if (d.tipo === 'seleccion') {
    if (!Array.isArray(d.opciones) || d.opciones.length < 2 || d.opciones.length > 30) throw Error('Agrega entre 2 y 30 opciones.');
    opciones = d.opciones.map(o => {
      if (!o || typeof o !== 'object') throw Error('Revisa las opciones.');
      const nombre = texto(o.nombre);
      if (!nombreOpcion.test(nombre)) throw Error('Escribe cada opción con 1 a 60 caracteres.');
      return { codigo:typeof o.codigo === 'string' && codigoOpcion.test(o.codigo) ? o.codigo : null, nombre,
        ayuda:nota(o.ayuda), accion:nota(o.accion), activo:o.activo !== false };
    });
    if (new Set(opciones.map(o => o.nombre.toLowerCase())).size !== opciones.length) throw Error('Hay opciones repetidas.');
    if (!opciones.some(o => o.activo)) throw Error('Deja al menos una opción activa.');
  } else if (d.tipo === 'si_no') opciones = opcionesSiNo.map(o => ({ ...o }));
  return { id, nombre, ayuda:nota(d.ayuda, 200), tipo:d.tipo, aplica:d.aplica, obligatoria:d.obligatoria === true, opciones, activo:d.activo !== false };
}
export function itemCatalogo(tabla, d = {}) {
  if (!codigo(tablasCatalogo, tabla)) throw Error('Sección de configuración no válida.');
  if (tabla === 'preguntas') return itemPregunta(d);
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
  en_uso: 'La especialidad tiene profesionales o prestaciones asociadas: desactívala o reasígnalos antes de eliminarla.',
  protegida: 'Esa opción alimenta los indicadores: puedes renombrarla o desactivarla, pero no quitarla. «Sin dato» siempre queda activa.',
  opcion_en_uso: 'Una opción que quitaste tiene encuestas registradas: desactívala en vez de quitarla.',
  tipo_en_uso: 'La pregunta ya tiene respuestas: no se puede cambiar su tipo. Crea una pregunta nueva.',
  base: 'Las preguntas base no se eliminan: edita su texto y sus opciones.',
  con_respuestas: 'La pregunta tiene respuestas registradas: desactívala para dejar de hacerla.',
  cambio: 'La pregunta cambió mientras la editabas. Actualiza la configuración y vuelve a intentarlo.'
};
const fallo = k => Object.assign(Error(mensajesCatalogo[k]), { status: k === 'no_existe' ? 404 : 409, motivo: k });
// Pregunta lista para guardar, según la guardada: una pregunta base conserva tipo, destino y obligatoriedad,
// y sus opciones protegidas; las opciones existentes mantienen su código y las nuevas reciben uno (o1, o2…).
export function revisarPregunta(preguntas, item) {
  const previa = item.id === null ? null : preguntas.find(p => p.id === item.id);
  if (item.id !== null && !previa) throw fallo('no_existe');
  if (preguntas.some(p => p.id !== item.id && p.nombre.toLowerCase() === item.nombre.toLowerCase())) throw fallo('duplicado');
  const clave = previa?.clave ?? null, tipo = clave ? previa.tipo : item.tipo, antes = previa?.opciones ?? [];
  let n = Math.max(0, ...antes.map(o => Number(/^o(\d+)$/.exec(o.codigo)?.[1] ?? 0))) + 1;
  const vistos = new Set();
  const opciones = tipo === 'si_no' ? opcionesSiNo.map(o => ({ ...o })) : tipo === 'seleccion' ? item.opciones.map(o => {
    const codigo = o.codigo && !vistos.has(o.codigo) && antes.some(a => a.codigo === o.codigo) ? o.codigo : 'o' + n++;
    vistos.add(codigo);
    return { ...o, codigo };
  }) : [];
  if ((protegidas[clave] ?? []).some(c => !opciones.some(o => o.codigo === c)) ||
    (clave === 'edad' && !opciones.find(o => o.codigo === 'Sin dato').activo)) throw fallo('protegida');
  return { id:item.id, nombre:item.nombre, ayuda:item.ayuda, tipo, aplica:clave ? previa.aplica : item.aplica,
    obligatoria:clave ? previa.obligatoria : item.obligatoria, opciones,
    orden:previa?.orden ?? Math.max(0, ...preguntas.filter(p => !p.clave).map(p => p.orden)) + 1, activo:clave ? true : item.activo };
}
export function idsOrden(v) {
  if (!Array.isArray(v) || v.length < 1 || v.length > 60) throw Error('Orden no válido. Actualiza la configuración.');
  const ids = v.map(idCatalogo);
  if (new Set(ids).size !== ids.length) throw Error('Orden no válido. Actualiza la configuración.');
  return ids;
}
// Mismas reglas que la base (nombre único sin distinguir mayúsculas, especialidad existente y en uso)
// para el modo de prueba, que trabaja en memoria. usados(p): códigos o respuestas registradas de la pregunta.
export function editarCatalogo(c, accion, tabla, item, usados = () => new Set()) {
  const lista = c[tabla], igual = (a, b) => a.toLowerCase() === b.toLowerCase();
  if (tabla === 'preguntas') {
    if (accion === 'ordenar') {
      if (!item.ids.every(id => lista.some(p => p.id === id && !p.clave))) throw fallo('no_existe');
      return { ...c, preguntas:lista.map(p => item.ids.includes(p.id) ? { ...p, orden:item.ids.indexOf(p.id) + 1 } : p) };
    }
    const previa = lista.find(p => p.id === item.id);
    if (accion === 'eliminar') {
      if (!previa) throw fallo('no_existe');
      if (previa.clave) throw fallo('base');
      if (usados(previa).size) throw fallo('con_respuestas');
      return { ...c, preguntas:lista.filter(p => p.id !== item.id) };
    }
    const fila = revisarPregunta(lista, item);
    if (previa) {
      const uso = usados(previa);
      if (uso.size && previa.tipo !== fila.tipo) throw fallo('tipo_en_uso');
      if ([...uso].some(k => !fila.opciones.some(o => o.codigo === k)) && fila.opciones.length) throw fallo('opcion_en_uso');
      return { ...c, preguntas:lista.map(p => p.id === item.id ? { ...fila, clave:p.clave } : p) };
    }
    return { ...c, preguntas:[...lista, { ...fila, clave:null, id:Math.max(0, ...lista.map(p => p.id)) + 1 }] };
  }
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
// Catálogo del modo de prueba: especialidades, prestaciones y preguntas base, con los valores, profesionales
// y preguntas adicionales indicados.
export function catalogoInicial(valores = {}, profesionales = [], adicionales = []) {
  const esp = especialidades.filter(e => e !== 'Sin dato').map((nombre, i) => ({ id: i + 1, nombre, activo: true }));
  const id = n => esp.find(e => e.nombre === n)?.id ?? null;
  return { especialidades: esp,
    profesionales: profesionales.map(([nombre, e], i) => ({ id: i + 1, nombre, especialidad_id: id(e), activo: true })),
    prestaciones: prestacionesBase.map(([nombre, categoria, e], i) => ({ id: i + 1, nombre, categoria, especialidad_id: id(e), valor: valores[nombre] ?? null, activo: true })),
    preguntas: [...preguntasBase.map((p, i) => ({ id:i + 1, ...p, opciones:p.opciones.map(o => ({ ...o })) })),
      ...adicionales.map((p, i) => ({ id:preguntasBase.length + i + 1, clave:null, ayuda:null, obligatoria:false, activo:true, orden:i + 1, ...p }))] };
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

// Valor de referencia de una falta sin valor registrado, por cita. Con prestación: su valor en Configuración o,
// si no tiene, el promedio cobrado por ella en «Asistió». Sin prestación: la consulta de su especialidad en
// Configuración o el promedio cobrado en consultas de esa especialidad; si no hay, el promedio de las consultas
// configuradas para todas las especialidades. Devuelve {valor, configurar}: valor null si no hay referencia y, en
// configurar, las prestaciones cuyo valor conviene agregar en Configuración para estimarlo.
export const sinTarifa = () => ({ valor: null, configurar: [] });
export function tarifario(catalogo = {}, encuestas = []) {
  const clave = s => String(s ?? '').trim().toLowerCase();
  const valido = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const promedio = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
  const prestaciones = catalogo.prestaciones || [], nombres = new Map((catalogo.especialidades || []).map(e => [e.id, clave(e.nombre)]));
  const precio = new Map(prestaciones.filter(p => valido(p.valor)).map(p => [clave(p.nombre), p.valor]));
  // Consultas activas de una especialidad (o, con null, las de todas las especialidades).
  const consultas = esp => prestaciones.filter(p => p.categoria === 'consulta' && p.activo !== false &&
    (esp === null ? p.especialidad_id == null : p.especialidad_id != null && nombres.get(p.especialidad_id) === esp));
  const deConsultas = l => promedio(l.filter(p => valido(p.valor)).map(p => p.valor));
  // Lo cobrado en «Asistió»: por prestación y, en consultas, por especialidad.
  const cobrado = new Map();
  const sumar = (k, r) => { const g = cobrado.get(k) || { s: 0, n: 0 }; g.s += r.valor; g.n += r.con_valor; cobrado.set(k, g); };
  for (const r of encuestas) if (r.tipo === 'asistio' && r.con_valor > 0 && valido(r.valor)) {
    if (r.prestacion) sumar('p:' + clave(r.prestacion), r);
    if (r.categoria === 'consulta') sumar('e:' + clave(r.especialidad), r);
  }
  const media = k => { const g = cobrado.get(k); return g ? g.s / g.n : null; };
  const memo = new Map();
  return r => {
    const k = clave(r.prestacion) + '|' + clave(r.especialidad);
    if (!memo.has(k)) {
      let valor, configurar;
      if (r.prestacion) {
        valor = precio.get(clave(r.prestacion)) ?? media('p:' + clave(r.prestacion));
        configurar = [r.prestacion];
      } else {
        const propias = consultas(clave(r.especialidad)), generales = consultas(null);
        valor = deConsultas(propias) ?? media('e:' + clave(r.especialidad)) ?? deConsultas(generales);
        configurar = (propias.length ? propias : generales).map(p => p.nombre);
      }
      memo.set(k, { valor, configurar: valor === null ? configurar : [] });
    }
    return memo.get(k);
  };
}
// Valor no percibido de filas agregadas: faltas (NSP y anulaciones tardías o posteriores) cuyo cupo no ocupó otra
// persona. registrado = valor de la encuesta; estimado = valor de referencia de las citas sin valor; sinValor = citas
// sin valor ni referencia. configurar: prestaciones a las que falta el valor para estimarlas.
export function valorizar(filas, tarifa = sinTarifa) {
  const v = { registrado: 0, estimado: 0, sinValor: 0, total: 0, configurar: [] };
  for (const r of filas) {
    if (!esFalta(r.tipo) || r.recuperacion === 'si') continue;
    v.registrado += r.valor || 0;
    const faltan = r.n - (r.con_valor || 0);
    if (faltan <= 0) continue;
    const ref = tarifa(r);
    if (ref.valor === null) { v.sinValor += faltan; v.configurar.push(...ref.configurar); }
    else v.estimado += ref.valor * faltan;
  }
  v.total = v.registrado + v.estimado;
  v.configurar = [...new Set(v.configurar)];
  return v;
}

export function analizar(rows, f = {}, cfg = configEncuesta(), tarifa = sinTarifa) {
  // Todas las encuestas del mes, la edad y la especialidad elegidos (cualquier estado final).
  const todas = rows.filter(r => (!f.mes || r.mes === f.mes) && (!f.edad || r.edad === f.edad) && (!f.especialidad || r.especialidad === f.especialidad));
  const lista = todas.filter(r => f.tipo ? r.tipo === f.tipo && r.tipo !== 'asistio' : esFalta(r.tipo));
  const total = a => a.reduce((n, r) => n + r.n, 0);
  const contar = (k, v) => total(lista.filter(r => r[k] === v));
  // Edad: en el orden de sus opciones y con su nombre vigente.
  const ordenEdad = c => { const i = cfg.edad.opciones.findIndex(o => o.codigo === c); return i < 0 ? 999 : i; };
  function distribucion(k) {
    const grupos = new Map();
    for (const r of lista) {
      const g = grupos.get(r[k]) || { codigo: r[k], nsp: 0, anuladas: 0, valor: 0, estimado: false };
      g[r.tipo === 'nsp' ? 'nsp' : 'anuladas'] += r.n;
      const v = valorizar([r], tarifa);
      g.valor += v.total; g.estimado ||= v.estimado > 0;
      grupos.set(r[k], g);
    }
    return [...grupos.values()].sort((a,b) => k === 'edad' ? ordenEdad(a.codigo) - ordenEdad(b.codigo)
      : (b.nsp + b.anuladas) - (a.nsp + a.anuladas) || a.codigo.localeCompare(b.codigo, 'es'))
      .map(({ codigo, ...g }) => ({ nombre: k === 'edad' ? cfg.nombreEdad(codigo) : codigo, ...g }));
  }
  const base = lista.filter(r => f.incluirSinRespuesta || !sinRespuesta.includes(r.motivo));
  const n = total(base);
  let acumulado = 0;
  // Motivos configurados (también los inactivos, que conservan encuestas anteriores) y códigos sin configuración.
  const opciones = [...cfg.motivo.opciones, ...[...new Set(base.map(r => r.motivo))]
    .filter(c => c && !cfg.motivo.opciones.some(o => o.codigo === c)).map(c => ({ codigo: c, nombre: c, accion: null }))];
  const pareto = opciones.map(o => ({ id: o.codigo, nombre: o.nombre, accion: o.accion ?? null, cantidad: total(base.filter(r => r.motivo === o.codigo)) }))
    .filter(v => v.cantidad).sort((a,b) => b.cantidad - a.cantidad)
    .map(v => ({ ...v, parte: porcentaje(v.cantidad,n), acumulado: porcentaje(acumulado += v.cantidad,n) }));
  const v = valorizar(lista, tarifa);
  return { total: total(lista), encuestas: total(todas), asistio: total(todas.filter(r => r.tipo === 'asistio')),
    valorPerdido: v.total, valorRegistrado: v.registrado, valorEstimado: v.estimado, sinValor: v.sinValor, configurar: v.configurar,
    nsp: contar('tipo','nsp'), anuladas: total(lista) - contar('tipo','nsp'),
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
// mes. Atendidas (estimadas) = citas con «Asistió» y citas sin encuesta, porque el estado final solo
// existe en la encuesta.
export const meta = 12;
const sinContactoReal = ['no_contesta', 'contacto'];
export function consolidar(encuestas = [], citas = [], eventosPaciente = [], cfg = configEncuesta(), tarifa = sinTarifa) {
  const meses = [...new Set([...encuestas.map(r => r.mes), ...citas.filter(c => c.n > 0).map(c => c.mes)])].sort();
  return meses.map(mes => {
    const del = encuestas.filter(r => r.mes === mes);
    const suma = f => del.filter(f).reduce((n, r) => n + r.n, 0);
    const pesos = f => del.filter(f).reduce((n, r) => n + (r.valor || 0), 0);
    const nsp = suma(r => r.tipo === 'nsp'), tardias = suma(r => r.tipo === 'tardia' || r.tipo === 'posterior');
    const anticipadas = suma(r => r.tipo === 'anticipada'), faltas = nsp + tardias, asistencias = suma(r => r.tipo === 'asistio');
    const agendadas = citas.find(c => c.mes === mes)?.n || 0;
    const completa = agendadas > 0 && agendadas >= faltas + anticipadas + asistencias;
    const atendidas = completa ? agendadas - faltas - anticipadas : null, sinEncuesta = completa ? atendidas - asistencias : null;
    const t = completa ? tasas([{ atendidas, nsp, anuladas: tardias }]) : { nspPct: null, combinada: null };
    const recuperados = suma(r => esFalta(r.tipo) && r.recuperacion === 'si');
    const verificados = suma(r => esFalta(r.tipo) && r.recuperacion !== 'pendiente');
    const contactadas = suma(r => esFalta(r.tipo) && !sinContactoReal.includes(r.motivo));
    // Valor no percibido: faltas cuyo cupo no se recuperó, con su valor registrado o, si no lo tienen, estimado.
    const valor = valorizar(del, tarifa), valorAtendido = pesos(r => r.tipo === 'asistio');
    // Asistencias, faltas y valor por prestación, por categoría y por profesional. Las encuestas sin
    // prestación o sin profesional forman su propio grupo, al final, para que los totales cuadren.
    const agrupar = (clave, vacio) => {
      const grupos = new Map();
      for (const r of del.filter(r => esFalta(r.tipo) || r.tipo === 'asistio')) {
        const k = clave(r) ?? vacio;
        const g = grupos.get(k) || { nombre: k, sin: k === vacio, asistio: 0, faltas: 0, valorAtendido: 0, valorPerdido: 0, estimado: false };
        if (r.tipo === 'asistio') { g.asistio += r.n; g.valorAtendido += r.valor || 0; }
        else { g.faltas += r.n; const v = valorizar([r], tarifa); g.valorPerdido += v.total; g.estimado ||= v.estimado > 0; }
        grupos.set(k, g);
      }
      return [...grupos.values()];
    };
    const orden = (a, b) => a.sin - b.sin || b.valorPerdido - a.valorPerdido || b.faltas - a.faltas || a.nombre.localeCompare(b.nombre, 'es');
    const prestaciones = agrupar(r => r.prestacion || null, 'Sin prestación').map(p => ({ ...p,
      categoria: p.sin ? null : del.find(r => r.prestacion === p.nombre && r.categoria)?.categoria || null })).sort(orden);
    const etiquetas = [...Object.values(categorias), 'Sin categoría', 'Sin prestación'];
    const porCategoria = agrupar(r => r.prestacion ? categorias[r.categoria] || 'Sin categoría' : null, 'Sin prestación')
      .sort((a, b) => etiquetas.indexOf(a.nombre) - etiquetas.indexOf(b.nombre));
    const profesionales = agrupar(r => r.profesional || null, 'Sin profesional').sort(orden);
    const a = analizar(encuestas, { mes }, cfg);
    const r = reincidencia(eventosPaciente, mes);
    return { mes, agendadas, completa, atendidas, sinEncuesta, nsp, tardias, anticipadas, faltas, asistencias, recuperados, verificados,
      valorPerdido: valor.total, valorRegistrado: valor.registrado, valorEstimado: valor.estimado, sinValor: valor.sinValor,
      configurar: valor.configurar, valorAtendido, prestaciones, categorias: porCategoria, profesionales,
      perdidos: faltas - recuperados, recuperadosPct: porcentaje(recuperados, faltas), contacto: porcentaje(contactadas, faltas),
      nspPct: t.nspPct, combinada: t.combinada, motivo: a.pareto[0] || null,
      pacientes: r.pacientes, reincidentes: r.reincidentes, reincidenciaPct: r.pct, concentracion: r.concentracion };
  });
}

const fmt = n => n.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// «a», «a y b», «a, b y c» (hasta tres; el resto como «y N más»).
const lista = l => l.length > 3 ? l.slice(0, 3).join(', ') + ` y ${l.length - 3} más` : l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l.at(-1) : l.join('');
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
  if (m.motivo) out.push(`El motivo más frecuente es «${m.motivo.nombre}» (${fmt(m.motivo.parte)} % de las faltas con motivo). ${m.motivo.accion || ''}`.trim());
  if (m.reincidentes) out.push(`${m.reincidentes} ${m.reincidentes === 1 ? 'paciente reincide' : 'pacientes reinciden'} y ${m.reincidentes === 1 ? 'concentra' : 'concentran'} el ${fmt(m.concentracion)} % de las faltas del mes.`);
  const configurar = m.configurar?.length ? ` Agrega el valor de ${lista(m.configurar.map(n => `«${n}»`))} en Configuración › Prestaciones para estimarlas.` : '';
  if (m.valorPerdido) {
    const top = m.prestaciones.find(p => p.valorPerdido && !p.sin);
    out.push(`Por las faltas sin recuperar se dejó de percibir ${pesos(m.valorPerdido)}` +
      (m.valorEstimado ? ` (${pesos(m.valorRegistrado)} registrado y ${pesos(m.valorEstimado)} estimado)` : '') +
      `${top ? `; la mayor parte en «${top.nombre}» (${pesos(top.valorPerdido)})` : ''}.` +
      (m.sinValor ? ` ${m.sinValor} ${m.sinValor === 1 ? 'falta no tiene' : 'faltas no tienen'} valor de referencia.${configurar}` : ''));
    const conPerdida = m.categorias.filter(c => c.valorPerdido && !c.sin).sort((a, b) => b.valorPerdido - a.valorPerdido);
    if (conPerdida.length > 1) out.push(`Por categoría, «${conPerdida[0].nombre}» concentra el ${fmt(100 * conPerdida[0].valorPerdido / m.valorPerdido)} % del valor no percibido.`);
  } else if (m.sinValor) out.push(`${m.sinValor} ${m.sinValor === 1 ? 'falta no tiene' : 'faltas no tienen'} valor de referencia: no se puede estimar lo que se dejó de percibir.${configurar || ' Registra la prestación y su valor en las encuestas.'}`);
  if (m.faltas && m.verificados) out.push(`Se recuperó el ${fmt(m.recuperadosPct)} % de los cupos perdidos (${m.recuperados} de ${m.faltas}).`);
  else if (m.faltas) out.push('Falta verificar si se ocuparon los cupos: marca «Sí, se ocupó» o «No se ocupó» en cada encuesta.');
  return out;
}

// Respuestas adicionales del mes. filas: agregados {mes, tipo, pregunta, valor, n}; el texto libre llega sin
// valor y solo se cuenta. Por opción: respuestas y cuántas fueron faltas; en números, promedios y rango.
export function resumenRespuestas(filas = [], mes = '', cfg = configEncuesta()) {
  const del = filas.filter(r => r.mes === mes);
  return cfg.adicionales.map(p => {
    const propias = del.filter(r => r.pregunta === String(p.id)), n = propias.reduce((s, r) => s + r.n, 0);
    const base = { id:p.id, nombre:p.nombre, tipo:p.tipo, aplica:p.aplica, activo:p.activo, n, faltas:propias.filter(r => esFalta(r.tipo)).reduce((s, r) => s + r.n, 0) };
    if (p.tipo === 'seleccion' || p.tipo === 'si_no') {
      const opciones = p.opciones.map(o => ({ codigo:o.codigo, nombre:o.nombre, activo:o.activo, n:0, faltas:0 }));
      for (const r of propias) {
        let o = opciones.find(o => o.codigo === r.valor);
        if (!o) opciones.push(o = { codigo:String(r.valor), nombre:String(r.valor), activo:false, n:0, faltas:0 });
        o.n += r.n;
        if (esFalta(r.tipo)) o.faltas += r.n;
      }
      return { ...base, opciones:opciones.filter(o => o.activo || o.n) };
    }
    if (p.tipo === 'numero') {
      const valores = propias.filter(r => typeof r.valor === 'number');
      const promedio = f => { const v = valores.filter(f), c = v.reduce((s, r) => s + r.n, 0); return c ? v.reduce((s, r) => s + r.valor * r.n, 0) / c : null; };
      return { ...base, promedio:promedio(() => true), promedioFaltas:promedio(r => esFalta(r.tipo)), promedioAsistio:promedio(r => r.tipo === 'asistio'),
        minimo:valores.length ? Math.min(...valores.map(r => r.valor)) : null, maximo:valores.length ? Math.max(...valores.map(r => r.valor)) : null };
    }
    return base;
  }).filter(q => q.activo || q.n);
}
