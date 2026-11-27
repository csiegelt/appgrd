const EPIDEMIOLOGIA_ASIGNATURA = {
  id: 'epidemiologia', name: 'Epidemiología',
  source: 'Guion del estudio epidemiológico de Covadonga y apuntes del curso. Ejemplo simulado.',
  lessons: [{ id: 'epi-trabajo', title: 'Trabajo grupal: experiencia usuaria en Covadonga',
    objective: 'Interpretar una encuesta transversal, prevalencias y asociación sin atribuir causalidad.',
    summary: ['La exposición es espera acumulada declarada ≥30 minutos.', 'La escasa claridad reúne respuestas poco o nada claro.', 'La razón y diferencia de prevalencias comparan grupos; no prueban causalidad.'],
    text: 'La propuesta estudia a adultos que completan atención presencial. Una encuesta al egreso recoge espera acumulada, claridad y experiencia. El modelo de Donabedian organiza estructura, proceso y resultados. El diseño es transversal analítico; no mide incidencia. La meta de 501 respuestas es una planificación, no un resultado observado. En el trabajo grupal encontrarás el cuestionario, un conjunto ficticio y el análisis paso a paso.',
    source: 'Guion del estudio epidemiológico de Covadonga.', materialStatus: 'provided',
    questions: [{id:'epi-q1',prompt:'¿Qué compara la razón de prevalencias?',answer:'La prevalencia de escasa claridad en quienes esperan al menos 30 minutos con la de quienes esperan menos.',explanation:'RP = [a/(a+b)] / [c/(c+d)].'}, {id:'epi-q2',prompt:'¿Qué indica una diferencia de prevalencias de 0,10?',answer:'Una diferencia de 10 puntos porcentuales entre los grupos.',explanation:'Se multiplica por 100 para expresarla en puntos porcentuales.'}, {id:'epi-q3',prompt:'¿La asociación transversal demuestra causalidad?',answer:'No.',explanation:'Pueden existir confusión, selección y errores de medición.'}] }], cases: []
};
