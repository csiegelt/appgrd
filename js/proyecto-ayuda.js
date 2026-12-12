const ProyectoAyuda = getProject => {
  const $ = id => document.getElementById(id);
  const dialog = $('assistant');
  const status = $('ai-status');
  const login = $('ai-login');
  const form = $('ai-form');
  const thread = $('ai-thread');
  const question = $('ai-question');
  const include = $('ai-include');
  const send = $('ai-send');
  let model = '';
  let messages = [];
  let pending;
  const prompts = new Set([...form.querySelectorAll('[data-prompt]')].map(button => button.dataset.prompt));

  function updatePreview() {
    const preview = $('ai-preview');
    preview.hidden = !include.checked;
    $('ai-preview-text').textContent = include.checked ? JSON.stringify(getProject(), null, 2) : '';
    if (!include.checked) preview.open = false;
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

  async function connect() {
    status.textContent = 'Comprobando la conexión con la IA…';
    const session = await request('session');
    model = session.connected ? session.models?.[0]?.slug || '' : '';
    login.hidden = !(session.configured && session.authRequired);
    form.hidden = !model;
    status.textContent = model ? '' : login.hidden
      ? 'La conexión con OpenAI no está disponible. Puedes seguir usando la ficha y sus ejemplos.'
      : 'Ingresa con la contraseña de App GRD para usar la IA.';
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

  async function open(prompt) {
    if (prompt) question.value = prompt;
    updatePreview();
    if (!dialog.open) dialog.showModal();
    if (pending) return;
    try {
      await connect();
      if (dialog.open && model) question.focus();
    } catch {
      status.textContent = 'No se pudo consultar el estado de la IA. Cierra el asistente y vuelve a abrirlo.';
    }
  }

  function reset() {
    pending?.abort();
    pending = null;
    messages = [];
    thread.replaceChildren();
    question.value = '';
    include.checked = false;
    updatePreview();
    include.disabled = send.disabled = false;
    if (dialog.open) dialog.close();
  }

  $('close-ai').addEventListener('click', () => dialog.close());
  include.addEventListener('change', () => {
    updatePreview();
    messages = [];
    thread.replaceChildren();
  });

  login.addEventListener('submit', async event => {
    event.preventDefault();
    const password = $('ai-password');
    const button = login.querySelector('button');
    button.disabled = true;
    try {
      await request('login', { body: { password: password.value } });
      password.value = '';
      await connect();
      if (model) question.focus();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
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
      status.textContent = 'Para revisar tu ficha, marca la casilla de contexto. También puedes escribir una pregunta general.';
      include.focus();
      return;
    }
    const method = PROYECTO_ASIGNATURA.lessons.map(({ title, text }) => ({ title, text }));
    const project = include.checked ? JSON.stringify(getProject(), null, 2) : '';
    if (project.length > 24000) {
      status.textContent = 'La ficha supera el límite para compartirla completa. Desmarca la casilla e incluye solo el fragmento que quieres revisar.';
      return;
    }
    const context = { name: PROYECTO_ASIGNATURA.name, source: PROYECTO_ASIGNATURA.source, lessons: method };
    if (project) context.lessons.push({ title: 'Ficha proporcionada por la persona usuaria', text: project });
    const controller = new AbortController();
    pending = controller;
    send.disabled = include.disabled = true;
    status.textContent = 'Consultando a la IA…';
    const entry = display('user', content);
    const outgoing = {
      role: 'user',
      content: 'Actúa como guía de la ficha de proyectos. Responde en español, en texto breve y con pasos concretos. Distingue sugerencias de hechos y pide los datos que falten. Consulta: ' + content
    };
    try {
      const data = await request('tutor', {
        body: { model, context, messages: [...messages.slice(-6), outgoing], web: false },
        signal: controller.signal, timeout: 225000
      });
      if (pending !== controller) return;
      if (typeof data.text !== 'string' || !data.text.trim()) throw Error('La IA devolvió una respuesta vacía.');
      messages.push(outgoing, { role: 'assistant', content: data.text.slice(0, 6000) });
      messages = messages.slice(-6);
      display('assistant', data.text);
      if (question.value.trim() === content) question.value = '';
      status.textContent = '';
    } catch (error) {
      if (pending !== controller) return;
      entry.remove();
      status.textContent = error.name === 'TimeoutError' ? 'La IA tardó demasiado. Puedes volver a enviar la consulta.' : error.message;
      if (error.status === 401) {
        form.hidden = true;
        login.hidden = false;
        model = '';
      }
    } finally {
      if (pending === controller) {
        pending = null;
        send.disabled = include.disabled = false;
      }
    }
  });

  return { open, reset };
};
