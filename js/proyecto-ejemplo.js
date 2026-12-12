const PROYECTO_EJEMPLO = {
  name: 'Ejemplo ficticio · Entrega de materiales en un centro comunitario',
  what: 'Las solicitudes de materiales esperan una mediana de 48 horas entre el registro y la entrega.',
  who: 'Personas usuarias de talleres y equipo de bodega.',
  where: 'Bodega y recepción del centro comunitario ficticio.',
  when: 'Solicitudes ingresadas en noviembre de 2026, en jornada hábil.',
  impact: 'La espera retrasa la preparación de talleres y genera consultas repetidas al equipo.',
  baseline: 'Mediana de 48 horas por solicitud (40 solicitudes simuladas).',
  standard: 'Mediana de 24 horas o menos por solicitud.',
  source: 'Registro ficticio de solicitudes, noviembre de 2026. Medición desde el ingreso hasta la entrega.',
  hypothesis: 'Los lotes de preparación diarios podrían concentrar la espera. Contrastar tiempos por etapa y turnos de bodega.',
  process: 'Recepción registra la solicitud → bodega revisa stock → prepara el pedido → notifica a la persona usuaria → registra la entrega.',
  bottlenecks: 'La revisión de stock se acumula antes del cierre. Las solicitudes incompletas vuelven a recepción.',
  collection: 'Coordinación medirá horas entre etapas, pedidos incompletos y volumen semanal con el registro de bodega. Revisará los datos el 8 de enero de 2027.',
  qualitative: '¿Qué dificulta preparar pedidos el mismo día? Observar dos turnos de bodega y entrevistar a recepción y bodega usando una pauta común.',
  findings: 'Escenario simulado: en dos turnos se observó una única revisión de la bandeja. Interpretación a verificar: la frecuencia de revisión explicaría parte de la demora.',
  objective: 'Reducir de 48 a 24 horas o menos la mediana entre el registro y la entrega al 26 de febrero de 2027, para las solicitudes del centro.',
  scope: 'Incluye recepción, bodega y aviso de entrega. Excluye compras a proveedores y talleres externos.',
  sponsor: 'Dirección del centro comunitario',
  leader: 'Coordinación de operaciones · 4 horas por semana',
  stakeholders: 'Personas usuarias, recepción, bodega y responsables de talleres.',
  resources: 'Una planilla compartida, referentes de recepción y bodega y reunión semanal de 20 minutos.',
  investment: '16 horas de trabajo para diseñar y probar el flujo. Sin gasto adicional de software en el piloto.',
  benefit: 'Mediana semanal de horas hasta la entrega ≤24. Vigilar también la proporción de pedidos devueltos por datos incompletos.',
  deliverables: 'Mapa del proceso actual, formulario piloto, tablero semanal y revisión de resultados del piloto.',
  risks: 'Resistencia a revisar dos veces al día. Acordar responsables por turno y revisar la carga al final de la primera semana.',
  alternatives: [
    { name: 'Formulario común y revisión en dos horarios', quality: '4', experience: '5', operations: '5', economic: '3', technical: '5', time: '5', organization: '4', budget: '5', data: '4', reason: 'Puede reducir devoluciones y espera, con herramientas y registros que ya existen.' },
    { name: 'Adquirir un sistema de gestión de bodega', quality: '4', experience: '4', operations: '5', economic: '3', technical: '2', time: '2', organization: '3', budget: '1', data: '3', reason: 'Podría automatizar el flujo, sujeto a presupuesto, integración y capacitación.' },
    { name: 'Actualizar el cartel con los horarios', quality: '2', experience: '3', operations: '2', economic: '1', technical: '5', time: '5', organization: '5', budget: '5', data: '4', reason: 'Aclara horarios de atención. Su efecto esperado sobre el tiempo de preparación es bajo.' }
  ],
  tasks: [
    { name: 'Validar línea base y mapear el proceso', owner: 'Coordinación', start: '2027-01-04', end: '2027-01-08', progress: '100' },
    { name: 'Diseñar formulario y acordar turnos', owner: 'Recepción y bodega', start: '2027-01-11', end: '2027-01-22', progress: '50' },
    { name: 'Pilotear el flujo y medir entregas', owner: 'Bodega', start: '2027-01-25', end: '2027-02-19', progress: '0' },
    { name: 'Revisar el resultado con dirección', owner: 'Dirección y coordinación', start: '2027-02-26', end: '2027-02-26', progress: '0' }
  ]
};
