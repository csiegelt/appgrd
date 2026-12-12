const PROYECTO_ASIGNATURA = {
  id: 'proyecto',
  name: 'Proyecto',
  source: 'MAGS · Formulación de Proyectos · Clases 1 y 2, taller de problemas y laboratorio cualitativo.',
  lessons: [
    {
      id: 'proyecto-brecha', title: 'De la observación a una brecha medible',
      objective: 'Delimitar un problema y especificar la evidencia que lo respalda.',
      summary: ['Describe qué ocurre, a quién afecta, dónde y cuándo.', 'Cuantifica la diferencia entre la línea base y el estándar esperado.', 'Documenta las consecuencias y verifica el acceso a información y patrocinio.'],
      text: 'Comienza con una ficha 4W + Impacto. Distingue la brecha observada, las hipótesis causales y las intervenciones posibles. Registra la unidad de medida, el período y la fuente para que el equipo pueda validar la magnitud. Revisa el enunciado con otras personas y contrasta explicaciones antes de seleccionar una intervención.',
      questions: [{ id: 'proyecto-q1', prompt: '¿Qué mediciones permiten verificar una brecha?', answer: 'La línea base y el estándar esperado en la misma unidad, con fuente y período.', explanation: 'Esto permite comparar el desempeño observado con un referente.' }]
    },
    {
      id: 'proyecto-evidencia', title: 'Diagnóstico de procesos y evidencia cualitativa',
      objective: 'Contrastar hipótesis con registros, observación y relatos de los actores.',
      summary: ['Describe el proceso actual y ubica demoras, decisiones y retrabajos.', 'Elige la técnica según la pregunta y selecciona participantes con propósito.', 'Separa observaciones, interpretaciones e hipótesis.'],
      text: 'Usa SIPOC para delimitar proveedores, entradas, proceso, salidas y destinatarios. Detalla el flujo actual con actores, actividades y decisiones. Planifica qué medir, dónde, quién lo recogerá y cuándo. Combina indicadores con observación directa, entrevistas o grupos focales según la pregunta. Integra coincidencias y discrepancias antes de decidir cómo intervenir.',
      questions: [{ id: 'proyecto-q2', prompt: '¿Qué aporta triangular fuentes?', answer: 'Permite contrastar la magnitud, el funcionamiento real del proceso y las explicaciones de los actores.', explanation: 'Las discrepancias ayudan a decidir qué evidencia adicional recoger.' }]
    },
    {
      id: 'proyecto-plan', title: 'Priorización, acta y planificación',
      objective: 'Comparar alternativas, formular un objetivo SMART y organizar entregables.',
      summary: ['Puntúa impacto y factibilidad de 1 a 5 y justifica la evaluación.', 'Define brecha, objetivo SMART, alcance, gobernanza y métricas en el acta.', 'Organiza propósito, personas y ejecución con Project Canvas y un cronograma.'],
      text: 'La clase usa 3 como punto de corte en la matriz de impacto y factibilidad. Para visualizar esfuerzo, la plataforma invierte la escala de factibilidad. Evalúa el efecto esperado y revisa técnica, tiempo, organización, inversión y datos. En el acta define el patrocinador, el líder, los indicadores y los hitos. El Canvas organiza los costos, beneficios, actores, recursos, entregables, plan y gestión del cambio en torno al propósito.',
      questions: [{ id: 'proyecto-q3', prompt: '¿Qué debe incluir un objetivo SMART para verificarlo?', answer: 'Una meta específica y medible, viable y relevante, con plazo definido.', explanation: 'Vincula la meta al indicador de línea base y a la fecha objetivo.' }]
    }
  ],
  cases: []
};
