const ProyectoGuia = ({ getScope, getCase, saveCase, onReview, ask, hasContext, moveContext, announce, apply, focusStep, close, visible, escape }) => {
  const $ = id => document.getElementById(id);
  const caseForm = $('guide-case-form');
  const caseInput = $('guide-case');
  const review = $('guide-review');
  const clarification = $('guide-clarification');
  const answer = $('guide-answer');
  const proposalList = $('guide-proposals');
  const applyButton = $('guide-apply-button');
  const generate = $('guide-generate');
  const refine = $('guide-refine');
  const returnButton = $('guide-return');
  const { caseLimit, proposalLimit, normalizeProposals, nameKey } = ProyectoFicha;
  const hints = {
    brecha: 'Describe qué pasa, a quién afecta, dónde y cómo se midió la brecha. La IA propone textos para los campos vacíos.',
    evidencia: 'Cuenta cómo funciona el proceso, dónde se traba y qué datos tienes. La IA propone textos para los campos vacíos.',
    prioridad: 'Describe las opciones que has considerado y tus restricciones. Podrás asignar los puntajes después en la matriz.',
    acta: 'Si los conoces, indica la meta, el plazo, el alcance y los recursos. La IA propone textos para los campos vacíos.',
    cronograma: 'Indica actividades o entregas con fechas acordadas. Podrás completar las fechas pendientes antes de aplicar.'
  };
  const reviews = new Map();
  let step;
  let busy = false;
  const current = () => reviews.get(step);

  function updateExample() {
    $('guide-example').hidden = Boolean(caseInput.value.trim());
  }

  function show() {
    const state = current();
    const eligible = Boolean(getScope(step).spec);
    $('guide-full').hidden = eligible || state.reviewing;
    caseForm.hidden = !eligible || state.reviewing;
    review.hidden = !state.reviewing;
    returnButton.hidden = !state.result;
    $('guide-edit-case').hidden = !eligible;
    moveContext(state.reviewing ? 'guide-answer-context' : 'guide-case-context');
  }

  function focus() {
    if (!visible()) return;
    if (!$('guide-full').hidden) $('close-ai').focus();
    else if (current().reviewing) $('guide-review-title').focus();
    else caseInput.focus();
  }

  function open(id) {
    if (!reviews.has(id)) reviews.set(id, { reviewing: false, result: null, spec: null, choices: new Map(), answer: '' });
    step = id;
    $('guide-step').textContent = getScope(step).label;
    $('guide-case-hint').textContent = hints[step];
    caseInput.value = getCase();
    updateExample();
    renderProposals();
    show();
  }

  function reset() {
    step = null;
    reviews.clear();
    caseInput.value = answer.value = '';
    proposalList.replaceChildren();
    updateExample();
    setBusy(false);
  }

  function hasEdits() {
    return [...reviews.values()].some(state => state.answer.trim() ||
      [...state.choices.values()].some(choice => Object.keys(choice.edits).length));
  }

  function updateSelection() {
    let count = 0;
    for (const toggle of proposalList.querySelectorAll('[data-include-proposal]')) {
      if (toggle.checked) count++;
      toggle.disabled = busy;
      for (const input of toggle.closest('fieldset').querySelectorAll('[data-proposal-field]')) {
        input.disabled = busy || !toggle.checked;
      }
    }
    applyButton.disabled = busy || count === 0;
    applyButton.textContent = count ? `Aplicar selección (${count})` : 'Aplicar selección';
  }

  function setBusy(active) {
    busy = active;
    generate.disabled = refine.disabled = returnButton.disabled = $('guide-edit-case').disabled = active;
    $('guide-example').disabled = caseInput.readOnly = answer.readOnly = active;
    generate.textContent = active ? 'Preparando…' : 'Proponer llenado';
    refine.textContent = active ? 'Actualizando…' : 'Actualizar propuestas';
    updateSelection();
  }

  const keyFor = (spec, item) => spec.group ? nameKey(item.name) : item.field;

  function control([key, label, type], value, required = false) {
    const attrs = `data-proposal-field="${key}"${required ? ' required' : ''}`;
    const input = type === 'date'
      ? `<input type="date" min="0001-01-01" max="9999-12-31" ${attrs} value="${escape(value)}">`
      : type === 'text'
        ? `<input type="text" maxlength="${proposalLimit(type)}" ${attrs} value="${escape(value)}">`
        : `<textarea rows="2" maxlength="${proposalLimit(type)}" ${attrs}>${escape(value)}</textarea>`;
    return `<label>${escape(label)}${input}</label>`;
  }

  function renderProposals() {
    const { result, spec, choices, answer: savedAnswer } = current();
    if (!result) {
      proposalList.replaceChildren();
      clarification.hidden = true;
      clarification.open = false;
      answer.value = '';
      updateSelection();
      return;
    }
    const scope = getScope(step);
    proposalList.innerHTML = result.proposals.map((item, index) => {
      const field = spec.fields.find(([key]) => key === item.field);
      const choice = choices.get(keyFor(spec, item));
      const edits = choice?.edits ?? {};
      const conflict = field && Object.hasOwn(scope.existing, item.field);
      const filled = conflict ? scope.existing[item.field] : '';
      const currentText = filled.length > 220 ? filled.slice(0, 220) + '…' : filled;
      const title = field ? field[1] : `${spec.group === 'tasks' ? 'Actividad' : 'Alternativa'} ${index + 1}`;
      const controls = field
        ? control(['value', 'Texto propuesto', field[2]], edits.value ?? item.value, true)
        : spec.fields.map(col => control(col, edits[col[0]] ?? item[col[0]], col[0] === 'name')).join('');
      return `<fieldset class="guide-proposal" data-proposal-index="${index}" data-field-key="${item.field ?? ''}"${conflict ? ' data-conflict' : ''}>
        <legend>${escape(title)}</legend>
        ${conflict
          ? `<p class="guide-conflict"><strong>Tu texto en la ficha</strong> ${escape(currentText)}</p>
            <p class="guide-conflict"><strong>Propuesta</strong> ${escape(edits.value ?? item.value)}</p>`
          : `<label class="check"><input type="checkbox" data-include-proposal ${choice?.selected === false ? '' : 'checked'}
            aria-label="Incluir en la ficha · ${escape(title)}"> Incluir en la ficha</label>
            <div class="guide-proposal-fields">${controls}</div>`}
      </fieldset>`;
    }).join('');
    const count = result.proposals.length;
    $('guide-review-title').textContent = count ? 'Revisa las propuestas' : 'Falta un dato para avanzar';
    $('guide-review-hint').textContent = count ? 'Edita el texto y elige qué llevar a la ficha. Aplica las propuestas que quieras guardar.' : '';
    $('guide-apply-actions').hidden = !proposalList.querySelector('[data-include-proposal]');
    $('guide-omitted').textContent = result.omitted ? `Propuestas extensas omitidas: ${result.omitted}. Puedes volver a pedirlas.` : '';
    $('guide-question').textContent = result.question;
    clarification.hidden = !result.question || !scope.spec;
    clarification.open = !clarification.hidden && (!count || Boolean(savedAnswer.trim()));
    answer.value = savedAnswer;
    updateSelection();
  }

  function keepEdits(state, next, nextSpec) {
    if (!state.result) return next.proposals;
    const upcoming = new Map(next.proposals.map(item => [keyFor(nextSpec, item), item]));
    const retained = state.result.proposals.flatMap(old => {
      const key = keyFor(state.spec, old);
      const edits = state.choices.get(key)?.edits;
      if (!edits || !Object.keys(edits).length) return [];
      if (!nextSpec.group && !nextSpec.fields.some(([field]) => field === key)) return [];
      const updated = upcoming.get(key) ?? old;
      upcoming.delete(key);
      return [updated];
    });
    return [...retained, ...upcoming.values()].slice(0, nextSpec.max);
  }

  async function generateFrom(text) {
    const state = current();
    const scope = getScope(step);
    if (!scope.spec || busy) return;
    if (!text && !hasContext()) {
      announce('Describe tu caso o incluye los datos de la ficha para obtener una propuesta.');
      caseInput.focus();
      return;
    }
    if (text.length > caseLimit) {
      announce('El caso con sus aclaraciones supera los 4.000 caracteres. Puedes acortarlo en «Editar el caso».', true);
      return;
    }
    const response = await ask({ step, fields: scope.fields, caseText: text });
    if (!response || current() !== state) return;
    const validated = normalizeProposals(scope.spec, response.projectDraft);
    if (!validated) {
      announce('La IA devolvió una propuesta que no se puede mostrar. Conservamos tu caso para que puedas volver a intentarlo.', true);
      return;
    }
    const omitted = response.projectDraft.omitted;
    const proposals = keepEdits(state, validated, scope.spec);
    const keys = new Set(proposals.map(item => keyFor(scope.spec, item)));
    state.choices = new Map([...state.choices].filter(([key]) => keys.has(key)));
    state.result = { ...validated, proposals, omitted: Number.isSafeInteger(omitted) && omitted > 0 ? omitted : 0 };
    state.spec = scope.spec;
    state.answer = '';
    state.reviewing = true;
    caseInput.value = text;
    saveCase(text);
    updateExample();
    renderProposals();
    show();
    onReview(step, true, !visible());
    focus();
  }

  function syncCase() {
    saveCase(caseInput.value);
    updateExample();
  }

  caseInput.addEventListener('input', syncCase);
  $('guide-example').addEventListener('click', () => {
    const sample = PROYECTO_EJEMPLO;
    caseInput.value = `Caso ficticio. ${sample.where} ${sample.who} ${sample.what} ${sample.baseline} ${sample.source}`;
    syncCase();
    caseInput.focus();
  });

  caseForm.addEventListener('submit', event => {
    event.preventDefault();
    void generateFrom(caseInput.value.trim());
  });

  answer.addEventListener('input', () => { current().answer = answer.value; });
  $('guide-follow-up').addEventListener('submit', event => {
    event.preventDefault();
    const additional = answer.value.trim();
    if (!additional) {
      announce('Escribe el dato que quieres añadir a la propuesta.');
      answer.focus();
      return;
    }
    const focusQuestion = current().result.question + '\n' + additional;
    void generateFrom([caseInput.value.trim(), 'Aclaración: ' + focusQuestion].filter(Boolean).join('\n\n'));
  });

  $('guide-edit-case').addEventListener('click', () => {
    current().reviewing = false;
    show();
    focus();
  });

  returnButton.addEventListener('click', () => {
    current().reviewing = true;
    show();
    focus();
  });

  function rememberChoice(input) {
    const state = current();
    const card = input.closest('fieldset');
    const item = state.result.proposals[Number(card.dataset.proposalIndex)];
    const id = keyFor(state.spec, item);
    const choice = state.choices.get(id) ?? { selected: true, edits: {} };
    if (input.matches('[data-include-proposal]')) choice.selected = input.checked;
    else {
      const key = input.dataset.proposalField;
      if (input.value === item[key]) delete choice.edits[key];
      else choice.edits[key] = input.value;
    }
    state.choices.set(id, choice);
  }

  proposalList.addEventListener('input', event => {
    if (event.target.matches('[data-proposal-field]')) rememberChoice(event.target);
  });
  proposalList.addEventListener('change', event => {
    if (!event.target.matches('[data-include-proposal]')) return;
    rememberChoice(event.target);
    updateSelection();
  });

  $('guide-apply').addEventListener('submit', event => {
    event.preventDefault();
    const state = current();
    if (busy || !state.spec) return;
    const selected = Array.from(proposalList.querySelectorAll('fieldset')).flatMap(card => {
      if (!card.querySelector('[data-include-proposal]')?.checked) return [];
      const values = Object.fromEntries([...card.querySelectorAll('[data-proposal-field]')]
        .map(input => [input.dataset.proposalField, input.value.trim()]));
      return [{ index: Number(card.dataset.proposalIndex),
        item: state.spec.group ? values : { field: card.dataset.fieldKey, value: values.value } }];
    });
    if (!selected.length) return;
    const validated = normalizeProposals(state.spec, { proposals: selected.map(option => option.item), question: '' });
    if (!validated) {
      const message = state.spec.group === 'tasks' ? 'Revisa los nombres y las fechas. Usa actividades distintas y una fecha de término igual o posterior al inicio.' :
        state.spec.group ? 'Escribe un nombre diferente para cada alternativa seleccionada.' : 'Completa el texto de los campos seleccionados.';
      announce(message, true);
      return;
    }
    const { applied, skipped } = apply(step, validated.proposals);
    if (!applied.length) {
      announce(state.spec.group ? 'Ya hay elementos con esos nombres. Puedes cambiar los nombres propuestos.' :
        'Los campos seleccionados ya tienen texto. Puedes editarlos en la ficha.', true);
      return;
    }
    const appliedRows = new Set(applied.map(index => selected[index].index));
    state.result.proposals = state.result.proposals.filter((item, index) => {
      if (!appliedRows.has(index)) return true;
      state.choices.delete(keyFor(state.spec, item));
      return false;
    });
    const remaining = Boolean(state.result.proposals.length || state.result.question);
    const nextQuestion = state.result.question;
    if (!remaining) {
      state.reviewing = false;
      state.result = state.spec = null;
      state.choices.clear();
    }
    onReview(step, remaining);
    close();
    focusStep(step, applied.length, skipped, nextQuestion);
  });

  return { open, focus, reset, setBusy, hasEdits };
};
