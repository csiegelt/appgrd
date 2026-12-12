(() => {
  const key = 'grd-proyectos-v1';
  const draftPrefix = 'grd-proyecto-borrador-v1:';
  const newId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('');
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const sections = [
    ['Brecha y contexto', [
      ['name', 'Nombre del proyecto', 'text'], ['what', 'Qué ocurre'], ['who', 'A quién afecta'],
      ['where', 'Dónde ocurre'], ['when', 'Cuándo ocurre'], ['impact', 'Consecuencias y costo de no actuar'],
      ['baseline', 'Línea base y unidad', 'text'], ['standard', 'Estándar esperado y unidad', 'text'],
      ['source', 'Fuente y período de la medición'], ['hypothesis', 'Hipótesis y evidencia pendiente']
    ]],
    ['Diagnóstico y evidencia', [
      ['process', 'Proceso actual · entradas, actividades, roles y salidas'],
      ['bottlenecks', 'Demoras, retrabajos y puntos de quiebre'],
      ['collection', 'Plan de datos · variable, fuente, responsable y fecha'],
      ['qualitative', 'Plan cualitativo · pregunta, técnica y participantes'],
      ['findings', 'Hallazgos · observación, interpretación y contraste de fuentes']
    ]],
    ['Acta y Project Canvas', [
      ['objective', 'Propósito y objetivo SMART'], ['scope', 'Alcance · incluido y excluido'],
      ['sponsor', 'Patrocinador', 'text'], ['leader', 'Líder y dedicación', 'text'],
      ['stakeholders', 'Partes interesadas'], ['resources', 'Equipo, capacidades y recursos'],
      ['investment', 'Inversión y costos'], ['benefit', 'Beneficios, indicadores y meta'],
      ['deliverables', 'Entregables e hitos'], ['risks', 'Riesgos y adopción']
    ]]
  ];
  const steps = [
    ['brecha', 'Brecha y contexto'], ['evidencia', 'Diagnóstico y evidencia'],
    ['prioridad', 'Priorización'], ['acta', 'Acta y Canvas'], ['cronograma', 'Cronograma']
  ];
  const descriptions = {
    brecha: 'Define qué ocurre, a quién afecta y cómo se comprueba la brecha.',
    evidencia: 'Describe el proceso actual y qué datos necesitas para validar tus hipótesis.',
    acta: 'Acuerda la meta, el alcance, el equipo y los recursos para ejecutar el proyecto.'
  };
  const sectionSteps = ['brecha', 'evidencia', 'acta'];
  const impactFields = [
    ['quality', 'Calidad y seguridad'], ['experience', 'Experiencia de las personas'],
    ['operations', 'Operación y flujo'], ['economic', 'Efecto económico']
  ];
  const feasibilityFields = [
    ['technical', 'Capacidad técnica'], ['time', 'Tiempo disponible'], ['organization', 'Apoyo organizacional'],
    ['budget', 'Viabilidad de la inversión'], ['data', 'Acceso a datos']
  ];
  const rowFields = {
    alternatives: [['name', 'Alternativa', 'text'], ...impactFields.map(([k, l]) => [k, l, 'score']),
      ...feasibilityFields.map(([k, l]) => [k, l, 'score']), ['reason', 'Evidencia y justificación']],
    tasks: [['name', 'Actividad o hito', 'text'], ['owner', 'Responsable', 'text'],
      ['start', 'Inicio', 'date'], ['end', 'Término', 'date'], ['progress', 'Avance (%)', 'percent']]
  };
  const form = $('editor');
  form.noValidate = true;
  const fieldExamples = {
    ...PROYECTO_EJEMPLO,
    ...PROYECTO_EJEMPLO.alternatives[0],
    ...PROYECTO_EJEMPLO.tasks[0],
    name: PROYECTO_EJEMPLO.name
  };
  const assistant = ProyectoAyuda(() => {
    const describe = (fields, data) => Object.fromEntries(fields
      .filter(([key]) => !['sponsor', 'leader', 'owner'].includes(key) && data[key]?.trim())
      .map(([key, label]) => [label, data[key]]));
    return {
      ficha: describe(projectFields, draft),
      alternativas: draft.alternatives.map(row => describe(rowFields.alternatives, row)),
      actividades: draft.tasks.map(row => describe(rowFields.tasks, row))
    };
  });
  const day = 86400000;
  let draft;
  let saved;
  let dirty = false;
  let activeStep = steps[0][0];
  let recoveryKey;
  let recoveryTimer;

  function fieldsFrom(data, fields, allowDraft) {
    return Object.fromEntries(fields.map(([name, , type]) => {
      const value = data?.[name];
      const limit = type === 'text' ? 200 : 12000;
      if (typeof value !== 'string' || value.length > limit) throw Error('El archivo contiene un campo inválido.');
      if (!allowDraft && value && ((type === 'score' && !/^[1-5]$/.test(value)) ||
        (type === 'percent' && !/^(?:[0-9]|[1-9][0-9]|100)$/.test(value)) ||
        (type === 'date' && !Number.isFinite(dateNumber(value))))) throw Error('El archivo contiene un valor fuera de rango.');
      return [name, value];
    }));
  }

  const projectFields = sections.flatMap(([, fields]) => fields);
  const empty = fields => Object.fromEntries(fields.map(([name]) => [name, '']));

  function parseProject(data, allowDraft = false) {
    const project = fieldsFrom(data, projectFields, allowDraft);
    for (const [group, fields] of Object.entries(rowFields)) {
      if (!Array.isArray(data[group])) throw Error('Faltan las listas del proyecto.');
      project[group] = data[group].map(row => fieldsFrom(row, fields, allowDraft));
    }
    return project;
  }

  function read() {
    const raw = localStorage.getItem(key);
    if (raw === null) return [];
    const data = JSON.parse(raw);
    if (data.version !== 1 || !Array.isArray(data.projects)) throw Error('Los datos guardados tienen un formato desconocido.');
    return data.projects;
  }

  function write(projects) {
    localStorage.setItem(key, JSON.stringify({ version: 1, projects }));
  }

  function report(message, error = false) {
    if (error && typeof message === 'object') {
      message = message.name === 'QuotaExceededError'
        ? 'No hay espacio para guardar en este navegador. Descarga el JSON para conservar la ficha.'
        : message instanceof SyntaxError ? 'No se pudieron leer los datos guardados.' : message.message;
    }
    for (const id of ['status', 'footer-status']) {
      const target = $(id);
      if (!target) continue;
      target.textContent = message;
      target.classList.toggle('error', error);
    }
  }

  function showList() {
    try {
      $('projects').innerHTML = read().map(project =>
        `<button type="button" class="project-link" data-open="${esc(project.id)}">${esc(project.name)}</button>`
      ).join('') || '<p>Aún no tienes proyectos guardados.</p>';
      showRecoveries();
    } catch {
      $('projects').textContent = 'No se pudieron leer los proyectos guardados.';
    }
  }

  function showRecoveries() {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
      .filter(item => item?.startsWith(draftPrefix) && item !== recoveryKey);
    const recoveries = keys.flatMap(item => {
      try {
        const entry = JSON.parse(localStorage.getItem(item));
        return entry?.draft && typeof entry.draft.name === 'string' ? [{ key: item, ...entry }] : [];
      } catch { return []; }
    }).sort((a, b) => b.updated - a.updated);
    $('recoveries').innerHTML = recoveries.map(item =>
      `<div class="recovery"><span>${esc(item.draft.name || 'Proyecto sin nombre')}</span>
      <button class="secondary" type="button" data-recover="${esc(item.key)}">Recuperar borrador</button>
      <button type="button" class="danger" data-discard="${esc(item.key)}">Descartar borrador</button></div>`
    ).join('');
  }

  function storeRecovery() {
    clearTimeout(recoveryTimer);
    if (!dirty || !recoveryKey) return;
    try {
      localStorage.setItem(recoveryKey, JSON.stringify({ draft, saved, activeStep, updated: Date.now() }));
    } catch {
      $('save-state').textContent = 'Cambios sin guardar · borrador local no disponible';
    }
  }

  function queueRecovery() {
    clearTimeout(recoveryTimer);
    recoveryTimer = setTimeout(storeRecovery, 500);
  }

  function clearRecovery() {
    clearTimeout(recoveryTimer);
    if (!recoveryKey) return;
    try { localStorage.removeItem(recoveryKey); } catch {}
    recoveryKey = null;
  }

  function canLeave() {
    return !dirty || confirm('Hay cambios sin guardar. ¿Descartar los cambios?');
  }

  function open(project, template, recovery = null) {
    clearRecovery();
    assistant.reset();
    recoveryKey = draftPrefix + newId();
    saved = project;
    draft = project ? structuredClone(project) : {
      ...empty(projectFields), alternatives: [], tasks: [], ...structuredClone(template ?? {}),
      id: newId()
    };
    if (recovery) draft = recovery.draft;
    activeStep = steps.some(([id]) => id === recovery?.activeStep) ? recovery.activeStep : steps[0][0];
    dirty = Boolean(template || recovery);
    form.hidden = false;
    $('delete').hidden = !saved;
    render();
    const focus = activeStep === 'brecha' ? form.querySelector('[data-field="name"]') : $('title-' + activeStep);
    focus.focus({ preventScroll: true });
    if (dirty) queueRecovery();
    showList();
    form.scrollIntoView({ block: 'start' });
  }

  function field([name, label, type], data, group = '', index = '') {
    const endDate = group === 'tasks' && name === 'end';
    const attrs = `data-field="${name}" data-group="${group}" data-index="${index}"${endDate ? ` aria-describedby="task-date-error-${index}"` : ''}`;
    const value = esc(data[name]);
    let control;
    if (type === 'score') {
      control = `<select ${attrs}><option value="">Sin evaluar</option>${[1, 2, 3, 4, 5].map(n =>
        `<option ${value === String(n) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    } else if (type) {
      const limits = type === 'percent' ? 'min="0" max="100" step="1"' :
        type === 'date' ? 'min="0001-01-01" max="9999-12-31"' : 'maxlength="200"';
      control = `<input ${attrs} type="${type === 'percent' ? 'number' : type}" ${limits} value="${value}">`;
    } else {
      control = `<textarea rows="2" maxlength="12000" ${attrs}>${value}</textarea>`;
    }
    const example = name === 'name' && group ? PROYECTO_EJEMPLO[group][0].name : fieldExamples[name];
    const guidance = type === 'score'
      ? (impactFields.some(([key]) => key === name)
        ? 'Califica el efecto esperado en este criterio. Usa 1 para efecto nulo o muy bajo, 3 para intermedio y 5 para muy alto.'
        : 'Califica la viabilidad en este criterio. Usa 1 para muy difícil, 3 para intermedia y 5 para muy viable.')
      : '';
    return `<div class="field${name === 'name' && !group ? ' field-name' : ''}"><label>${label}${control}</label>${endDate ? `<p id="task-date-error-${index}" class="error field-error" hidden>El término debe ser igual o posterior al inicio.</p>` : ''}
      <details class="field-help"><summary aria-label="Ayuda y ejemplo para ${esc(label)}">Ayuda y ejemplo</summary>
      ${guidance ? `<p>${guidance}</p>` : ''}<p><strong>Ejemplo</strong> ${esc(example)}</p>
      <button type="button" class="secondary" data-help="${esc(label)}">Preguntar a la IA</button></details></div>`;
  }

  function rows(group) {
    return draft[group].map((row, index) => rowMarkup(group, row, index)).join('');
  }

  function rowMarkup(group, row, index, open = false) {
    const kind = group === 'tasks' ? 'Actividad' : 'Alternativa';
    return `<details class="project-row" ${open ? 'open' : ''}><summary>${esc(row.name || kind + ' ' + (index + 1))}</summary>
      <fieldset><legend>${kind} ${index + 1}</legend>
      <div class="fields">${rowFields[group].map(spec => field(spec, row, group, index)).join('')}</div>
      <button type="button" class="danger" data-remove="${group}" data-index="${index}">Quitar ${group === 'tasks' ? 'actividad' : 'alternativa'}</button>
      </fieldset></details>`;
  }

  function render() {
    $('project-nav').innerHTML = steps.map(([id, label]) =>
      `<button type="button" class="step" data-step="${id}" aria-controls="step-${id}">${label}</button>`).join('');
    $('sections').innerHTML = `${sections.map(([title, fields], index) =>
      `<section class="panel project-step" id="step-${sectionSteps[index]}" aria-labelledby="title-${sectionSteps[index]}"><h3 tabindex="-1" id="title-${sectionSteps[index]}">${title}</h3><p class="muted">${descriptions[sectionSteps[index]]}</p><div class="fields">${fields.map(spec => field(spec, draft)).join('')}</div></section>`).join('')}
      <section class="panel project-step" id="step-prioridad" aria-labelledby="title-prioridad"><div class="heading"><h3 tabindex="-1" id="title-prioridad">Matriz de impacto y esfuerzo</h3><button type="button" class="secondary" data-add="alternatives">Agregar alternativa</button></div>
      <p class="muted">Puntúa cada criterio de 1 (bajo) a 5 (alto). Cada eje usa el promedio de sus criterios. Esfuerzo = 6 − factibilidad. El punto de corte es 3. Agrega la evidencia que respalda cada evaluación.</p>
      <div id="matrix"></div><div id="alternatives-rows">${rows('alternatives')}</div></section>
      <section class="panel project-step" id="step-cronograma" aria-labelledby="title-cronograma"><div class="heading"><h3 tabindex="-1" id="title-cronograma">Carta Gantt</h3><button type="button" class="secondary" data-add="tasks">Agregar actividad</button></div>
      <p class="muted">Para un hito, usa la misma fecha de inicio y término.</p>
      <div id="gantt"></div><div id="tasks-rows">${rows('tasks')}</div></section>
      <div id="step-footer" class="step-footer"></div>
      <p id="footer-status"></p>
      <details class="panel"><summary>Apuntes de referencia</summary><ul>
      <li>Introducción y problema · brecha, magnitud, hipótesis y costo de no actuar.</li>
      <li>Taller de levantamiento colectivo · ficha 4W + Impacto.</li>
      <li>De la brecha al proyecto · priorización, acta, Canvas y diagnóstico de procesos.</li>
      <li>Laboratorio de investigación cualitativa · observación, entrevistas, grupos focales y análisis temático.</li>
      </ul></details>`;
    showStep(activeStep);
    updateEditor();
    charts();
  }

  function showStep(id, focus = false) {
    activeStep = id;
    for (const [key] of steps) {
      const current = key === id;
      $('step-' + key).hidden = !current;
      const button = form.querySelector(`[data-step="${key}"]`);
      if (current) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
    const index = steps.findIndex(([key]) => key === id);
    const previous = steps[index - 1];
    const next = steps[index + 1];
    $('step-footer').innerHTML = `${previous ? `<button class="secondary" type="button" data-step="${previous[0]}">← ${previous[1]}</button>` : ''}
      ${next ? `<button class="secondary" type="button" data-step="${next[0]}">${next[1]} →</button>` : '<button type="submit">Guardar proyecto</button>'}`;
    if (focus) $('title-' + id).focus();
    if (dirty) queueRecovery();
  }

  function updateEditor() {
    $('editor-title').textContent = draft.name.trim() || 'Nuevo proyecto';
    const state = dirty ? 'Cambios sin guardar' : saved ? 'Guardado en este navegador' : 'Aún sin guardar';
    if ($('save-state').textContent !== state) $('save-state').textContent = state;
    $('save-state').classList.toggle('unsaved', dirty);
    const filled = projectFields.filter(([key]) => draft[key].trim()).length;
    $('project-summary').innerHTML = `<div><dt>Campos de la ficha</dt><dd>${filled} de ${projectFields.length}</dd></div>
      <div><dt>Alternativas</dt><dd>${draft.alternatives.length}</dd></div><div><dt>Actividades</dt><dd>${draft.tasks.length}</dd></div>`;
  }

  function mean(row, criteria) {
    const scores = criteria.map(([name]) => Number(row[name]));
    return scores.every(score => score >= 1 && score <= 5)
      ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
  }

  function quadrant(impact, effort) {
    if (impact > 3) return effort < 3 ? 'Priorizar' : 'Evaluar cuándo realizar';
    return effort < 3 ? 'Foco secundario' : 'Despriorizar';
  }

  function matrix() {
    const evaluated = draft.alternatives.flatMap((row, index) => {
      const impact = mean(row, impactFields);
      const feasibility = mean(row, feasibilityFields);
      return row.name.trim() && impact !== null && feasibility !== null
        ? [{ name: row.name, impact, effort: 6 - feasibility, number: index + 1 }] : [];
    });
    if (!evaluated.length) return '<p>Ingresa el nombre y todos los puntajes de una alternativa para graficarla.</p>';
    const points = new Map();
    for (const item of evaluated) {
      const position = `${item.impact}/${item.effort}`;
      if (!points.has(position)) points.set(position, []);
      points.get(position).push(item);
    }
    const number = value => value.toLocaleString('es-CL', { maximumFractionDigits: 2 });
    return `<div class="matrix" aria-hidden="true">
      <div class="vertical">Impacto · 1 a 5 ↑</div>
      <div class="plot">
        <span class="quadrant">Priorizar</span><span class="quadrant">Evaluar cuándo</span>
        <span class="quadrant">Foco secundario</span><span class="quadrant">Despriorizar</span>
        ${[...points.values()].map(items => {
          const [{ impact, effort }] = items;
          return `<span class="point" style="left:${(effort - 1) * 25}%;bottom:${(impact - 1) * 25}%" title="${esc(items.map(item => item.name).join(', '))}">${items.length === 1 ? items[0].number : '+' + items.length}</span>`;
        }).join('')}
      </div>
      <div class="horizontal">Esfuerzo · 1 a 5 →</div></div>
      <div class="table-scroll" role="region" aria-label="Tabla de prioridades" tabindex="0"><table><thead><tr><th>Alternativa</th><th>Impacto</th><th>Esfuerzo</th><th>Prioridad</th></tr></thead>
      <tbody>${evaluated.map(item => `<tr><td>${item.number}. ${esc(item.name)}</td><td>${number(item.impact)}</td><td>${number(item.effort)}</td><td>${quadrant(item.impact, item.effort)}</td></tr>`).join('')}</tbody></table></div>
      ${evaluated.length < draft.alternatives.length ? '<p>Hay alternativas con evaluación pendiente.</p>' : ''}`;
  }

  function dateNumber(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return NaN;
    const parsed = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value ? parsed : NaN;
  }

  const dateLabel = new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeZone: 'UTC' });

  function gantt() {
    const tasks = draft.tasks.map(row => ({ ...row, from: dateNumber(row.start), to: dateNumber(row.end) }));
    const scheduled = tasks.filter(task => task.name.trim() && task.from <= task.to)
      .sort((a, b) => a.from - b.from);
    const reversed = tasks.flatMap((task, index) => task.from > task.to ? [task.name || 'Actividad ' + (index + 1)] : []);
    const warning = reversed.length
      ? '<p class="error">El término es anterior al inicio en ' + esc(reversed.join(', ')) + '.</p>' : '';
    tasks.forEach((task, index) => {
      const input = $('tasks-rows').querySelector(`[data-field="end"][data-index="${index}"]`);
      const error = $('task-date-error-' + index);
      if (!input || !error) return;
      const invalid = task.from > task.to;
      error.hidden = !invalid;
      if (invalid) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
    if (!scheduled.length) return warning + '<p>Ingresa una actividad con fechas válidas para construir la carta Gantt.</p>';
    const start = scheduled[0].from;
    const end = scheduled.reduce((latest, task) => Math.max(latest, task.to), start);
    const span = end - start + day;
    return `${warning}<div class="table-scroll" role="region" aria-label="Cronograma desplazable" tabindex="0"><table class="timeline"><thead><tr>
      <th>Actividad</th><th>Responsable</th><th><div class="range"><span>${dateLabel.format(start)}</span><span>${dateLabel.format(end)}</span></div></th><th>Avance</th>
      </tr></thead><tbody>${scheduled.map(task => {
        const done = Math.min(100, Math.max(0, Number(task.progress)));
        const left = 100 * (task.from - start) / span;
        const width = 100 * (task.to - task.from + day) / span;
        const hito = task.from === task.to;
        const mark = hito
          ? `<span class="milestone" style="left:clamp(8px,${left + width / 2}%,calc(100% - 8px))"></span>`
          : `<span class="bar" style="left:${left}%;width:${width}%"><span style="width:${done}%"></span></span>`;
        return `<tr><th scope="row">${esc(task.name)}${hito ? ' <span class="milestone-label">Hito</span>' : ''}<small>${dateLabel.format(task.from)} · ${dateLabel.format(task.to)}</small></th>
          <td>${esc(task.owner) || '—'}</td><td><div class="track" aria-hidden="true">${mark}</div></td>
          <td>${task.progress === '' ? '—' : done + ' %'}</td></tr>`;
      }).join('')}</tbody></table></div>
      ${scheduled.length < tasks.length ? '<p>Hay actividades sin nombre o fechas válidas.</p>' : ''}`;
  }

  function charts() {
    $('matrix').innerHTML = matrix();
    $('gantt').innerHTML = gantt();
  }

  form.addEventListener('input', event => {
    const { field: name, group, index } = event.target.dataset;
    if (!name) return;
    const row = group ? draft[group][index] : draft;
    row[name] = name === 'progress' && event.target.value !== '' && Number.isInteger(Number(event.target.value)) ? String(Number(event.target.value)) : event.target.value;
    if (group && name === 'name') {
      const kind = group === 'tasks' ? 'Actividad' : 'Alternativa';
      event.target.closest('.project-row').querySelector('summary').textContent = row.name || kind + ' ' + (Number(index) + 1);
    }
    dirty = true;
    updateEditor();
    queueRecovery();
    if (group) charts();
  });

  form.addEventListener('click', event => {
    const { add, remove, index, help, step } = event.target.dataset;
    if (step) {
      showStep(step, true);
      return;
    }
    if (help) {
      assistant.open('¿Qué debería escribir en «' + help + '»? Dame un ejemplo y una sugerencia breve.');
      return;
    }
    if (add) {
      draft[add].push(empty(rowFields[add]));
      $(add + '-rows').insertAdjacentHTML('beforeend', rowMarkup(add, draft[add].at(-1), draft[add].length - 1, true));
      $(add + '-rows').lastElementChild.querySelector('input').focus();
    } else if (remove) {
      const row = draft[remove][index];
      if (Object.values(row).some(Boolean) && !confirm(`¿Quitar «${row.name || (remove === 'tasks' ? 'Actividad' : 'Alternativa') + ' ' + (Number(index) + 1)}»?`)) return;
      const openRows = Array.from($(remove + '-rows').children).map(item => item.open);
      openRows.splice(Number(index), 1);
      draft[remove].splice(Number(index), 1);
      $(remove + '-rows').innerHTML = draft[remove].map((item, i) => rowMarkup(remove, item, i, openRows[i])).join('');
      form.querySelector(`[data-add="${remove}"]`).focus();
    } else return;
    dirty = true;
    updateEditor();
    queueRecovery();
    charts();
  });

  function assertCurrent(current) {
    if (saved ? JSON.stringify(current) !== JSON.stringify(saved) : Boolean(current)) {
      throw Error('Este proyecto cambió en otra pestaña. Descarga tus cambios en JSON y vuelve a abrir el proyecto.');
    }
  }

  function validateInputs() {
    const invalid = [...form.querySelectorAll('input')].find(input => !input.validity.valid);
    if (!invalid) return true;
    showStep(invalid.closest('.project-step').id.slice(5));
    const row = invalid.closest('.project-row');
    if (row) row.open = true;
    invalid.reportValidity();
    return false;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!draft.name.trim()) {
      const name = form.querySelector('[data-field="name"]');
      showStep('brecha');
      name.focus();
      report('Ingresa un nombre para el proyecto.', true);
      return;
    }
    if (!validateInputs()) return;
    try {
      const project = { ...parseProject(draft), id: draft.id, name: draft.name.trim() };
      const projects = read();
      const index = projects.findIndex(item => item.id === project.id);
      assertCurrent(projects[index]);
      if (index === -1) projects.push(project);
      else projects[index] = project;
      write(projects);
      saved = project;
      draft.name = project.name;
      form.querySelector('[data-field="name"]').value = project.name;
      dirty = false;
      clearRecovery();
      recoveryKey = draftPrefix + newId();
      $('delete').hidden = false;
      updateEditor();
      showList();
      report(draft.tasks.some(task => dateNumber(task.start) > dateNumber(task.end))
        ? 'Proyecto guardado. Revisa las fechas en Cronograma.' : 'Proyecto guardado.');
    } catch (error) {
      report(error, true);
    }
  });

  $('new').addEventListener('click', () => {
    if (!canLeave()) return;
    open();
    report('');
  });

  $('example').addEventListener('click', () => {
    if (!canLeave()) return;
    open(undefined, PROYECTO_EJEMPLO);
    report('Ejemplo ficticio cargado. Puedes editarlo o guardarlo como un proyecto nuevo.');
  });

  $('open-ai').addEventListener('click', () => assistant.open());

  $('projects').addEventListener('click', event => {
    const id = event.target.dataset.open;
    if (!id || !canLeave()) return;
    try {
      const project = read().find(item => item.id === id);
      if (!project) throw Error('El proyecto ya no está disponible.');
      parseProject(project);
      open(project);
      report('');
    } catch (error) {
      report(error.message, true);
    }
  });

  $('delete').addEventListener('click', () => {
    if (!saved || !confirm(`¿Eliminar «${saved.name}» de este navegador?`)) return;
    try {
      const projects = read();
      assertCurrent(projects.find(item => item.id === saved.id));
      write(projects.filter(item => item.id !== saved.id));
      dirty = false;
      clearRecovery();
      assistant.reset();
      draft = saved = null;
      form.hidden = true;
      showList();
      report('Proyecto eliminado.');
      $('new').focus();
    } catch (error) {
      report(error.message, true);
    }
  });

  $('export').addEventListener('click', () => {
    if (!validateInputs()) return;
    let project;
    try { project = parseProject(draft); } catch (error) { report(error, true); return; }
    const file = new Blob([JSON.stringify({ version: 1, project }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'proyecto-grd.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    report('Respaldo descargado con los datos actuales de la ficha.');
  });

  $('import').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.version !== 1) throw Error('Versión de respaldo incompatible.');
      const project = parseProject(data.project);
      if (!canLeave()) return;
      open();
      Object.assign(draft, project);
      dirty = true;
      queueRecovery();
      render();
      form.querySelector('[data-field="name"]').focus();
      report('Respaldo abierto. Guarda la ficha para añadirla como un proyecto nuevo.');
    } catch (error) {
      report(error instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : error.message, true);
    }
  });

  $('recoveries').addEventListener('click', event => {
    const { recover, discard } = event.target.dataset;
    if (discard && confirm('¿Descartar este borrador?')) {
      localStorage.removeItem(discard);
      showList();
    }
    if (!recover) return;
    try {
      const entry = JSON.parse(localStorage.getItem(recover));
      const recovered = parseProject(entry.draft, true);
      if (typeof entry.draft.id !== 'string' || (entry.saved && entry.saved.id !== entry.draft.id)) throw Error('El borrador no es válido.');
      if (!canLeave()) return;
      open(entry.saved, undefined, { ...entry, draft: { ...recovered, id: entry.draft.id } });
      storeRecovery();
      if (localStorage.getItem(recoveryKey)) localStorage.removeItem(recover);
      showList();
      report('Borrador recuperado. Puedes seguir editándolo o guardar el proyecto.');
    } catch (error) {
      report(error, true);
    }
  });

  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null || event.key.startsWith(draftPrefix)) showList();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') storeRecovery();
  });
  window.addEventListener('pagehide', storeRecovery);
  window.addEventListener('beforeunload', event => {
    if (!dirty) return;
    storeRecovery();
    event.preventDefault();
    event.returnValue = '';
  });
  showList();
})();
