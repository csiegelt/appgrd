const ProyectoAyuda = ({ getProject, getScope, getCase, saveCase, onReview, apply, focusStep, escape }) => {
  const $ = id => document.getElementById(id);
  const dialog = $('assistant');
  const status = $('ai-status');
  const login = $('ai-login');
  const chat = $('ai-chat');
  const form = $('ai-form');
  const thread = $('ai-thread');
  const question = $('ai-question');
  const include = $('ai-include');
  const send = $('ai-send');
  const password = $('ai-password');
  const loginButton = login.querySelector('button');
  let model = '';
  let messages = [];
  let pending;
  let connection;
  let loginAttempt;
  let mode = 'chat';
  let waitingMessage = '';
  const sharing = { chat: false, guide: false };
  const prompts = new Set([...form.querySelectorAll('[data-prompt]')].map(button => button.dataset.prompt));
  const moveContext = slot => $(slot).append($('ai-context'));
  const projectHasData = project => Object.keys(project.ficha).length ||
    project.alternativas.some(row => Object.keys(row).length) || project.actividades.some(row => Object.keys(row).length);
  const guide = ProyectoGuia({
    getScope, getCase, saveCase, onReview, apply, focusStep, escape, moveContext, announce,
    hasContext: () => include.checked && projectHasData(getProject()),
    close: () => dialog.close(),
    visible: () => dialog.open && mode === 'guide' && !$('ai-guide').hidden,
    ask: ({ step, fields, caseText }) => consult({
      generateProjectDraft: true, projectDraft: { step, fields },
      messages: [{ role: 'user', content: caseText ? 'CASO Y ACLARACIONES (datos de referencia):\n' + caseText :
        'Propón cómo completar esta etapa a partir del contenido compartido de la ficha.' }]
    }, 'Preparando propuestas para «' + getScope(step).label + '»…')
  });

  function announce(message, focus = false) {
    status.textContent = message;
    if (focus && dialog.open) status.focus();
  }

  function updatePreview() {
    const preview = $('ai-preview');
    const project = include.checked || mode === 'guide' ? getProject() : null;
    const available = mode !== 'guide' || projectHasData(project);
    $('ai-context').hidden = !available;
    preview.hidden = !available || !include.checked;
    $('ai-preview-text').textContent = preview.hidden ? '' : JSON.stringify(project, null, 2);
    if (preview.hidden) preview.open = false;
  }

  async function request(path, { body, signal, timeout = 15000 } = {}) {
    const response = await fetch('/api/' + path, {
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout),
      ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = Error(data.error || 'No se pudo conectar al asistente.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function showMode() {
    chat.hidden = !model || mode !== 'chat';
    $('ai-guide').hidden = !model || mode !== 'guide';
  }

  async function connect() {
    connection?.abort();
    const controller = new AbortController();
    connection = controller;
    model = '';
    showMode();
    login.hidden = true;
    announce('Comprobando la conexión con la IA…');
    try {
      const session = await request('session', { signal: controller.signal });
      if (connection !== controller) return;
      model = session.connected ? session.models?.[0]?.slug || '' : '';
      login.hidden = !(session.configured && session.authRequired);
      showMode();
      announce(model ? '' : login.hidden
        ? 'La IA no está disponible en este momento. Cierra el asistente para seguir llenando la ficha.'
        : 'Ingresa con la contraseña de App GRD para usar la IA.');
      if (!dialog.open) return;
      if (!login.hidden) password.focus();
      else if (model && mode === 'guide') guide.focus();
      else if (model) question.focus();
    } catch {
      if (connection === controller) announce('No se pudo conectar con la IA. Cierra el asistente y ábrelo para reintentar.', true);
    } finally {
      if (connection === controller) connection = null;
    }
  }

  function display(role, text) {
    const entry = document.createElement('article');
    const author = document.createElement('strong');
    const paragraph = document.createElement('p');
    author.textContent = role === 'user' ? 'Tú' : 'Asistente IA';
    paragraph.textContent = text;
    entry.append(author, paragraph);
    thread.append(entry);
    thread.scrollTop = thread.scrollHeight;
    return entry;
  }

  function openMode(nextMode, value) {
    if (pending) {
      if (!dialog.open) dialog.showModal();
      announce(waitingMessage + ' Puedes volver a la ficha mientras termina.');
      return;
    }
    mode = nextMode;
    $('assistant-title').textContent = mode === 'guide' ? 'Llenar con IA' : 'Asistente de proyectos';
    include.checked = sharing[mode];
    $('ai-preview').open = false;
    if (mode === 'guide') guide.open(value);
    else {
      moveContext('ai-chat-context');
      if (value) question.value = value;
    }
    updatePreview();
    void connect();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  function setBusy(active) {
    include.disabled = send.disabled = active;
    guide.setBusy(active);
  }

  async function consult(payload, busyText) {
    if (!model || pending) return null;
    const referenced = PROYECTO_ASIGNATURA.lessons.map(({ title, text }) => ({ title, text }));
    const project = include.checked ? JSON.stringify(getProject(), null, 2) : '';
    if (project.length > 24000) {
      announce('La ficha supera el límite para compartirla completa. Desmarca la casilla e incluye solo el fragmento que necesitas.', true);
      return null;
    }
    const context = { name: PROYECTO_ASIGNATURA.name, source: PROYECTO_ASIGNATURA.source, lessons: referenced };
    if (project) context.lessons.push({ title: 'Ficha proporcionada por la persona usuaria', text: project });
    const controller = new AbortController();
    pending = controller;
    waitingMessage = busyText;
    setBusy(true);
    announce(busyText, mode === 'guide');
    try {
      const data = await request('tutor', {
        body: { model, context, web: false, ...payload },
        signal: controller.signal, timeout: 225000
      });
      if (pending !== controller) return null;
      announce('');
      return data;
    } catch (error) {
      if (pending !== controller) return null;
      announce(error.name === 'TimeoutError' ? 'La IA tardó demasiado. Puedes reintentar con el mismo texto.' :
        error instanceof TypeError ? 'No se pudo conectar con la IA. Puedes volver a intentarlo.' : error.message, true);
      if (error.status === 401) {
        model = '';
        showMode();
        login.hidden = false;
        if (dialog.open) password.focus();
      }
      return null;
    } finally {
      if (pending === controller) {
        pending = null;
        waitingMessage = '';
        setBusy(false);
      }
    }
  }

  function reset() {
    pending?.abort();
    connection?.abort();
    loginAttempt?.abort();
    pending = connection = loginAttempt = null;
    waitingMessage = '';
    model = '';
    mode = 'chat';
    sharing.chat = sharing.guide = false;
    messages = [];
    thread.replaceChildren();
    password.value = question.value = '';
    loginButton.disabled = false;
    include.checked = false;
    updatePreview();
    guide.reset();
    setBusy(false);
    login.hidden = true;
    showMode();
    if (dialog.open) dialog.close();
  }

  $('close-ai').addEventListener('click', () => dialog.close());
  include.addEventListener('change', () => {
    sharing[mode] = include.checked;
    updatePreview();
    if (mode === 'chat') {
      messages = [];
      thread.replaceChildren();
    }
  });

  login.addEventListener('submit', async event => {
    event.preventDefault();
    if (loginAttempt) return;
    const controller = new AbortController();
    loginAttempt = controller;
    loginButton.disabled = true;
    try {
      await request('login', { body: { password: password.value }, signal: controller.signal });
      if (loginAttempt !== controller) return;
      password.value = '';
      await connect();
    } catch (error) {
      if (loginAttempt === controller) announce(error.message, true);
    } finally {
      if (loginAttempt === controller) {
        loginAttempt = null;
        loginButton.disabled = false;
      }
    }
  });

  form.addEventListener('click', event => {
    if (event.target.dataset.prompt) {
      question.value = event.target.dataset.prompt;
      question.focus();
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const content = question.value.trim();
    if (!model || !content || pending) return;
    if (!include.checked && prompts.has(content)) {
      announce('Para revisar tu ficha, marca la casilla de contexto. También puedes escribir una pregunta general.');
      include.focus();
      return;
    }
    const entry = display('user', content);
    const outgoing = {
      role: 'user',
      content: 'Actúa como guía de la ficha de proyectos. Responde en español, en texto breve y con pasos concretos. Distingue sugerencias de hechos y pide los datos que falten. Consulta: ' + content
    };
    const data = await consult({ messages: [...messages.slice(-6), outgoing] }, 'Consultando a la IA…');
    if (!data) {
      entry.remove();
      return;
    }
    if (typeof data.text !== 'string' || !data.text.trim()) {
      entry.remove();
      announce('La IA devolvió una respuesta vacía. Puedes volver a intentarlo.', true);
      return;
    }
    messages = [...messages, outgoing, { role: 'assistant', content: data.text.slice(0, 6000) }].slice(-6);
    display('assistant', data.text);
    if (question.value.trim() === content) question.value = '';
  });

  return { open: prompt => openMode('chat', prompt), openGuide: step => openMode('guide', step),
    hasReviewEdits: guide.hasEdits, reset };
};
