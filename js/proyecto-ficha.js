/* Campos y reglas que comparten el editor y el asistente de llenado. */
const ProyectoFicha = (() => {
  const steps = [
    { id: 'brecha', label: 'Brecha y contexto', fields: [
      ['name', 'Nombre del proyecto', 'text'], ['what', 'Qué ocurre'], ['who', 'A quién afecta'],
      ['where', 'Dónde ocurre'], ['when', 'Cuándo ocurre'], ['impact', 'Consecuencias y costo de no actuar'],
      ['baseline', 'Línea base y unidad', 'text'], ['standard', 'Estándar esperado y unidad', 'text'],
      ['source', 'Fuente y período de la medición'], ['hypothesis', 'Hipótesis y evidencia pendiente']
    ] },
    { id: 'evidencia', label: 'Diagnóstico y evidencia', fields: [
      ['process', 'Proceso actual · entradas, actividades, roles y salidas'],
      ['bottlenecks', 'Demoras, retrabajos y puntos de quiebre'],
      ['collection', 'Plan de datos · variable, fuente, responsable y fecha'],
      ['qualitative', 'Plan cualitativo · pregunta, técnica y participantes'],
      ['findings', 'Hallazgos · observación, interpretación y contraste de fuentes']
    ] },
    { id: 'prioridad', label: 'Priorización', group: 'alternatives' },
    { id: 'acta', label: 'Acta y Canvas', fields: [
      ['objective', 'Propósito y objetivo SMART'], ['scope', 'Alcance · incluido y excluido'],
      ['sponsor', 'Patrocinador', 'text'], ['leader', 'Líder y dedicación', 'text'],
      ['stakeholders', 'Partes interesadas'], ['resources', 'Equipo, capacidades y recursos'],
      ['investment', 'Inversión y costos'], ['benefit', 'Beneficios, indicadores y meta'],
      ['deliverables', 'Entregables e hitos'], ['risks', 'Riesgos y adopción']
    ] },
    { id: 'cronograma', label: 'Cronograma', group: 'tasks' }
  ];
  const impactFields = [
    ['quality', 'Calidad y seguridad'], ['experience', 'Experiencia de las personas'],
    ['operations', 'Operación y flujo'], ['economic', 'Efecto económico']
  ];
  const feasibilityFields = [
    ['technical', 'Capacidad técnica'], ['time', 'Tiempo disponible'], ['organization', 'Apoyo organizacional'],
    ['budget', 'Viabilidad de la inversión'], ['data', 'Acceso a datos']
  ];
  const rowFields = {
    alternatives: [['name', 'Alternativa', 'text'], ...impactFields.map(([key, label]) => [key, label, 'score']),
      ...feasibilityFields.map(([key, label]) => [key, label, 'score']), ['reason', 'Evidencia y justificación']],
    tasks: [['name', 'Actividad o hito', 'text'], ['owner', 'Responsable', 'text'],
      ['start', 'Inicio', 'date'], ['end', 'Término', 'date'], ['progress', 'Avance (%)', 'percent']]
  };
  const caseLimit = 4000;
  const fieldLimit = type => type === 'text' ? 200 : 12000;
  const proposalLimit = type => type === 'date' ? 10 : Math.min(fieldLimit(type), 900);
  const nameKey = value => value.trim().normalize('NFKC').replace(/\s+/g, ' ').toLocaleLowerCase('es-CL');

  function dateNumber(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return NaN;
    const parsed = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value ? parsed : NaN;
  }

  function proposalSpec(id, fieldIds) {
    const step = steps.find(item => item.id === id);
    if (!step || !Array.isArray(fieldIds)) return null;
    if (step.group) {
      if (fieldIds.length) return null;
      const keys = step.group === 'alternatives' ? ['name', 'reason'] : ['name', 'start', 'end'];
      return { group: step.group, fields: rowFields[step.group].filter(([key]) => keys.includes(key)),
        max: step.group === 'alternatives' ? 4 : 6 };
    }
    const fields = step.fields.filter(([key]) => fieldIds.includes(key));
    if (!fields.length || fields.length !== fieldIds.length) return null;
    return { fields, max: fields.length };
  }

  function normalizeProposals(spec, result) {
    if (!spec || typeof result?.question !== 'string' || result.question.length > 450 ||
        !Array.isArray(result.proposals) || result.proposals.length > spec.max) return null;
    const question = result.question.trim();
    const proposals = [];
    const used = new Set();
    for (const item of result.proposals) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      if (spec.group) {
        if (Object.keys(item).length !== spec.fields.length) return null;
        const row = {};
        for (const [key, , type] of spec.fields) {
          if (typeof item[key] !== 'string' || item[key].length > proposalLimit(type)) return null;
          row[key] = item[key].trim();
          if (type === 'date' && row[key] && !Number.isFinite(dateNumber(row[key]))) return null;
        }
        const key = nameKey(row.name);
        if (!key || used.has(key) || dateNumber(row.start ?? '') > dateNumber(row.end ?? '')) return null;
        used.add(key);
        proposals.push(row);
      } else {
        const field = spec.fields.find(([key]) => key === item.field);
        if (Object.keys(item).length !== 2 || !field || used.has(item.field) || typeof item.value !== 'string' ||
            !item.value.trim() || item.value.length > proposalLimit(field[2])) return null;
        used.add(item.field);
        proposals.push({ field: item.field, value: item.value.trim() });
      }
    }
    return proposals.length || question ? { proposals, question } : null;
  }

  return { steps, rowFields, impactFields, feasibilityFields, caseLimit, fieldLimit, proposalLimit,
    dateNumber, nameKey, proposalSpec, normalizeProposals };
})();

if (typeof module !== 'undefined') module.exports = ProyectoFicha;
