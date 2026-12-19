import { categorias, eventos, recuperaciones, itemCatalogo, pesos, tiposPregunta, aplicaPregunta, protegidas, configEncuesta } from './covadonga-datos.js';

// Configuración: especialidades, profesionales y prestaciones (con categoría y valor), preguntas de la
// encuesta y encuestas registradas. leer() entrega el catálogo vigente; cambiar(accion, tabla, item) lo guarda en Supabase
// o en el modo de prueba; registros lista, abre en la agenda y elimina encuestas.
const $ = id => document.getElementById(id);
const html = s => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const normal = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const cantidad = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
const fecha = d => d.split('-').reverse().join('-');
const nombreMes = m => { const [y, n] = m.split('-').map(Number); return new Date(y, n - 1, 1).toLocaleDateString('es-CL', { month:'long', year:'numeric' }); };
const textos = {
  prestaciones: { nueva:'Nueva prestación', editar:'Editar prestación', agregar:'Agregar prestación', singular:'la prestación', o:'a' },
  especialidades: { nueva:'Nueva especialidad', editar:'Editar especialidad', agregar:'Agregar especialidad', singular:'la especialidad', o:'a' },
  profesionales: { nueva:'Nuevo profesional', editar:'Editar profesional', agregar:'Agregar profesional', singular:'el profesional', o:'o' },
  preguntas: { nueva:'Nueva pregunta', editar:'Editar pregunta', agregar:'Agregar pregunta', singular:'la pregunta', o:'a' }
};
const simples = ['prestaciones', 'especialidades', 'profesionales'];
// Controles cuyo bloqueo decide este módulo: la app los respeta al habilitar la pantalla.
const bloquear = (el, v) => { el.dataset.propio = ''; el.dataset.bloqueado = v ? '1' : ''; el.disabled = v; };
const atributoBloqueo = v => v ? ' data-propio data-bloqueado="1" disabled' : ' data-propio data-bloqueado=""';
const plural = { consulta:['consulta','consultas'], procedimiento:['procedimiento','procedimientos'], examen:['examen','exámenes'] };
const orden = Object.keys(categorias);
const tabla = (cols, rows) => `<div class="table"><table class="cfg-tabla"><thead><tr>${cols.map(c => `<th${c.num ? ' class="num"' : ''}>${c.t ?? c}</th>`).join('')}</tr></thead><tbody>${
  rows.map(r => `<tr>${r.map((v, i) => `<td${cols[i].num ? ' class="num"' : ''} data-l="${html(cols[i].t ?? cols[i])}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const vacio = t => `<p class="empty">${t}</p>`;
const estado = (activo, o) => `<span class="etiqueta ${activo ? 'activa' : 'inactiva'}">${activo ? 'Activ' + o : 'Inactiv' + o}</span>`;
const acciones = (id, nombre, editar = 'Editar') => `<div class="acciones">${editar ? `<button type="button" class="plain" data-accion="editar" data-id="${html(id)}" aria-label="${editar} ${html(nombre)}">${editar}</button>` : ''}<button type="button" class="plain peligro" data-accion="eliminar" data-id="${html(id)}" aria-label="Eliminar ${html(nombre)}">Eliminar</button></div>`;
// Opciones [valor, texto] conservando la elección si sigue disponible.
function opciones(sel, pares, placeholder) {
  const v = sel.value;
  sel.replaceChildren(...(placeholder === undefined ? [] : [new Option(placeholder, '')]), ...pares.map(([k, t]) => new Option(t, String(k))));
  sel.value = [...sel.options].some(o => o.value === v) ? v : '';
}

export function configuracion({ leer, cambiar, registros, operar, avisar }) {
  let pestana = 'prestaciones', lista = [], mesCargado = '', cargando = false;
  const editando = { prestaciones:null, especialidades:null, profesionales:null, preguntas:null };
  const panel = t => $('cfg-' + t), formulario = t => panel(t).querySelector('form');
  const filtro = (t, k) => panel(t).querySelector(`[data-filtro="${k}"]`);
  const nombreEsp = id => leer().especialidades.find(e => e.id === id)?.nombre;

  // Pestañas con flechas, Inicio y Fin (patrón de pestañas accesibles).
  const tabs = [...document.querySelectorAll('#configuracion [role=tab]')];
  function elegir(t, foco = false) {
    pestana = t;
    for (const b of tabs) {
      const activa = b.dataset.tab === t;
      b.setAttribute('aria-selected', String(activa));
      b.tabIndex = activa ? 0 : -1;
      panel(b.dataset.tab).hidden = !activa;
      if (activa && foco) b.focus();
    }
    if (t === 'registros') cargarRegistros(); else render();
  }
  tabs.forEach((b, i) => {
    b.onclick = () => elegir(b.dataset.tab);
    b.onkeydown = e => {
      const j = { ArrowRight:i + 1, ArrowLeft:i - 1, Home:0, End:tabs.length - 1 }[e.key];
      if (j === undefined) return;
      e.preventDefault();
      elegir(tabs[(j + tabs.length) % tabs.length].dataset.tab, true);
    };
  });

  function titulos(t) {
    const f = formulario(t), id = editando[t];
    f.querySelector('[data-titulo]').textContent = id ? textos[t].editar : textos[t].nueva;
    f.querySelector('[data-guardar]').textContent = id ? 'Guardar cambios' : textos[t].agregar;
    f.classList.toggle('editando', !!id);
  }
  function editar(t, id) {
    const x = leer()[t].find(x => x.id === id);
    if (!x) return;
    const f = formulario(t), el = f.elements;
    f.reset();
    editando[t] = id;
    el.nombre.value = x.nombre;
    el.activo.checked = x.activo;
    if (el.categoria) el.categoria.value = x.categoria;
    if (el.especialidad_id) el.especialidad_id.value = x.especialidad_id ?? '';
    if (el.valor) el.valor.value = x.valor == null ? '' : x.valor.toLocaleString('es-CL');
    titulos(t);
    f.scrollIntoView({ block:'nearest' });
    el.nombre.focus();
  }
  function eliminar(t, id) {
    const x = leer()[t].find(x => x.id === id);
    if (!x) return;
    const extra = t === 'especialidades' ? ' Solo es posible si no tiene profesionales ni prestaciones.' : '';
    if (!confirm(t === 'preguntas' ? `¿Eliminar la pregunta «${x.nombre}»? Solo es posible si aún no tiene respuestas; si las tiene, desactívala.`
      : `¿Eliminar ${textos[t].singular} «${x.nombre}»? Las encuestas ya registradas conservan el nombre.${extra}`)) return;
    operar(async () => {
      await cambiar('eliminar', t, { id });
      if (editando[t] === id) formulario(t).reset();
      avisar(`Se eliminó «${x.nombre}».`, false, false);
    });
  }
  for (const t of simples) {
    const f = formulario(t);
    f.elements.valor?.addEventListener('input', () => {
      const d = f.elements.valor.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 8);
      f.elements.valor.value = d ? Number(d).toLocaleString('es-CL') : '';
    });
    f.onreset = () => { editando[t] = null; queueMicrotask(() => titulos(t)); };
    f.onsubmit = e => {
      e.preventDefault();
      if (!f.reportValidity()) return;
      const el = f.elements;
      let item;
      try {
        item = itemCatalogo(t, { id:editando[t], nombre:el.nombre.value, activo:el.activo.checked,
          especialidad_id:el.especialidad_id?.value, categoria:el.categoria?.value, valor:el.valor?.value });
      } catch (err) { return avisar(err.message, true); }
      operar(async () => {
        await cambiar('guardar', t, item);
        f.reset();
        avisar(`${item.nombre} quedó ${item.id ? 'actualizad' : 'agregad'}${textos[t].o}.`, false, false);
      });
    };
    panel(t).querySelector('[data-lista]').onclick = e => {
      const b = e.target.closest('button[data-accion]');
      if (b) (b.dataset.accion === 'editar' ? editar : eliminar)(t, Number(b.dataset.id));
    };
    panel(t).querySelectorAll('[data-filtro]').forEach(el => { el.oninput = render; });
  }

  // Valor de cada prestación editable en la misma lista, con autoguardado: al dejar de escribir, al salir del
  // campo o con Enter (que pasa a la fila siguiente, como en una planilla). Escape descarta el cambio.
  // Los guardados van en fila, uno tras otro; la lista se redibuja sin perder lo que se está escribiendo.
  const listaP = panel('prestaciones').querySelector('[data-lista]'), anuncio = panel('prestaciones').querySelector('[data-anuncio]');
  const estadosValor = new Map(), esperas = new Map();
  let colaValor = Promise.resolve();
  const guardadaP = id => leer().prestaciones.find(p => p.id === id);
  const enPesos = v => v == null ? '' : v.toLocaleString('es-CL');
  let firmaP = '';
  const campoValor = id => listaP.querySelector(`input[data-valor="${id}"]`);
  const textoEstado = { guardando:'Guardando…', guardado:'✓ Guardado', pendiente:'Sin guardar' };
  function marcar(id, tipo, mensaje = '') {
    clearTimeout(esperas.get('ok' + id));
    if (tipo) estadosValor.set(id, { tipo, mensaje }); else estadosValor.delete(id);
    const el = listaP.querySelector(`[data-estado-valor="${id}"]`);
    if (el) { el.className = 'estado-valor ' + (tipo || ''); el.textContent = tipo === 'error' ? '⚠ ' + mensaje : textoEstado[tipo] || ''; }
    // «✓ Guardado» se borra a los pocos segundos.
    if (tipo === 'guardado') esperas.set('ok' + id, setTimeout(() => marcar(id, ''), 4000));
  }
  function guardarValor(id) {
    clearTimeout(esperas.get(id));
    const campo = campoValor(id), p = guardadaP(id);
    if (!campo?.dataset.sucio || !p) return;
    const texto = campo.value;
    let item;
    try { item = itemCatalogo('prestaciones', { ...p, valor:texto }); }
    catch (err) { return marcar(id, 'error', err.message); }
    campo.dataset.sucio = '';
    if (item.valor === p.valor) return marcar(id, '');
    marcar(id, 'guardando');
    colaValor = colaValor.then(() => cambiar('guardar', 'prestaciones', item)).then(() => {
      marcar(id, 'guardado');
      anuncio.textContent = `Valor de ${p.nombre} guardado: ${item.valor === null ? 'sin valor' : pesos(item.valor)}.`;
    }, err => {
      // Se conserva lo escrito para reintentar al volver a editar o con Enter.
      const c = campoValor(id);
      if (c && !c.dataset.sucio) { c.value = texto; c.dataset.sucio = '1'; }
      const mensaje = err?.status ? err.message : 'No se guardó. Revisa la conexión y pulsa Enter para reintentar.';
      marcar(id, 'error', mensaje);
      anuncio.textContent = `No se guardó el valor de ${p.nombre}. ${mensaje}`;
    });
  }
  listaP.addEventListener('input', e => {
    const campo = e.target.closest('input[data-valor]');
    if (!campo) return;
    const d = campo.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 8), id = Number(campo.dataset.valor);
    campo.value = d ? Number(d).toLocaleString('es-CL') : '';
    campo.dataset.sucio = campo.value !== enPesos(guardadaP(id)?.valor) ? '1' : '';
    clearTimeout(esperas.get(id));
    if (!campo.dataset.sucio) return marcar(id, '');
    marcar(id, 'pendiente');
    esperas.set(id, setTimeout(() => guardarValor(id), 900));
  });
  listaP.addEventListener('focusout', e => {
    const campo = e.target.closest?.('input[data-valor]');
    if (campo?.dataset.sucio && listaP.contains(campo)) guardarValor(Number(campo.dataset.valor));
  });
  listaP.addEventListener('keydown', e => {
    const campo = e.target.closest('input[data-valor]');
    if (!campo) return;
    const id = Number(campo.dataset.valor);
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!campo.dataset.sucio && estadosValor.get(id)?.tipo === 'error') campo.dataset.sucio = '1';
      guardarValor(id);
      const campos = [...listaP.querySelectorAll('input[data-valor]')], siguiente = campos[campos.indexOf(campo) + (e.shiftKey ? -1 : 1)];
      if (siguiente) { siguiente.focus(); siguiente.select(); }
    } else if (e.key === 'Escape' && campo.dataset.sucio) {
      e.preventDefault();
      clearTimeout(esperas.get(id));
      campo.value = enPesos(guardadaP(id)?.valor);
      campo.dataset.sucio = '';
      marcar(id, '');
    }
  });
  const celdaValor = p => { const e = estadosValor.get(p.id);
    return `<span class="valor-linea"><span aria-hidden="true">$</span><input data-valor="${p.id}" inputmode="numeric" maxlength="11" autocomplete="off" value="${enPesos(p.valor)}" placeholder="Sin valor" aria-label="Valor de ${html(p.nombre)} en pesos"></span>` +
      `<small class="estado-valor ${e?.tipo || ''}" data-estado-valor="${p.id}">${e ? (e.tipo === 'error' ? '⚠ ' + html(e.mensaje) : textoEstado[e.tipo]) : ''}</small>`; };

  // Preguntas de la encuesta: formulario con editor de opciones y la encuesta completa, en orden.
  const fp = formulario('preguntas'), ep = fp.elements, editorOp = fp.querySelector('[data-opciones]'), listaOp = fp.querySelector('[data-lista-opciones]');
  const agregarOp = fp.querySelector('[data-agregar-opcion]');
  let preguntaActual = null;
  opciones(ep.tipo, Object.entries(tiposPregunta));
  opciones(ep.aplica, Object.entries(aplicaPregunta));
  function filaOpcion(o = {}, clave = null) {
    const li = document.createElement('li'), fija = !!o.codigo && (protegidas[clave] ?? []).includes(o.codigo);
    li.className = 'opcion';
    if (o.codigo) li.dataset.codigo = o.codigo;
    li.innerHTML = `<input name="op-nombre" maxlength="60" required spellcheck="false" placeholder="Nombre de la opción">${clave === 'motivo'
      ? '<input name="op-ayuda" maxlength="160" spellcheck="false" placeholder="Descripción para recepción (opcional)"><input name="op-accion" maxlength="160" spellcheck="false" placeholder="Acción sugerida en el consolidado (opcional)">' : ''}
      <div class="op-pie"><label class="check"><input type="checkbox" name="op-activo"${atributoBloqueo(o.codigo === 'Sin dato')}>Activa</label>${fija ? '<span class="etiqueta base">Protegida</span>' : ''}
      <span class="op-botones"><button type="button" class="plain" data-op="subir">Subir</button><button type="button" class="plain" data-op="bajar">Bajar</button>${fija ? '' : '<button type="button" class="plain peligro" data-op="quitar">Quitar</button>'}</span></div>`;
    li.querySelector('[name=op-nombre]').value = o.nombre ?? '';
    for (const k of ['ayuda', 'accion']) { const el = li.querySelector(`[name=op-${k}]`); if (el) el.value = o[k] ?? ''; }
    li.querySelector('[name=op-activo]').checked = o.activo !== false;
    return li;
  }
  // Nombres accesibles numerados y límites: subir la primera, bajar la última y quitar con dos opciones.
  function numerarOpciones() {
    const filas = [...listaOp.children];
    filas.forEach((li, i) => {
      const n = i + 1;
      li.querySelector('[name=op-nombre]').setAttribute('aria-label', `Opción ${n}`);
      li.querySelector('[name=op-ayuda]')?.setAttribute('aria-label', `Descripción de la opción ${n}`);
      li.querySelector('[name=op-accion]')?.setAttribute('aria-label', `Acción sugerida de la opción ${n}`);
      li.querySelector('[name=op-activo]').setAttribute('aria-label', `Opción ${n} activa`);
      for (const b of li.querySelectorAll('[data-op]')) {
        b.setAttribute('aria-label', `${b.textContent} opción ${n}`);
        bloquear(b, b.dataset.op === 'subir' ? i === 0 : b.dataset.op === 'bajar' ? i === filas.length - 1 : filas.length <= 2);
      }
    });
    agregarOp.hidden = filas.length >= 30;
  }
  function tipoElegido() {
    const seleccion = ep.tipo.value === 'seleccion';
    editorOp.hidden = editorOp.disabled = !seleccion;
    while (seleccion && listaOp.children.length < 2) listaOp.append(filaOpcion({}, preguntaActual?.clave));
    fp.querySelector('[data-opciones-ayuda]').textContent = preguntaActual?.clave === 'motivo'
      ? 'La descripción guía a recepción; la acción sugerida aparece en la lectura del consolidado cuando el motivo es el principal.'
      : 'Desactiva las opciones que ya no uses: las encuestas anteriores las conservan.';
    numerarOpciones();
  }
  function prepararPregunta(p) {
    preguntaActual = p;
    const base = !!p?.clave;
    ep.nombre.value = p?.nombre ?? ''; ep.ayuda.value = p?.ayuda ?? '';
    ep.tipo.value = p?.tipo ?? 'seleccion'; ep.aplica.value = p?.aplica ?? 'todas';
    ep.obligatoria.checked = p?.obligatoria ?? false; ep.activo.checked = p?.activo ?? true;
    for (const el of [ep.tipo, ep.aplica, ep.obligatoria, ep.activo]) bloquear(el, base);
    fp.querySelector('[data-explica]').textContent = base ? 'Pregunta base: alimenta los indicadores. Cambia su texto y sus opciones; las protegidas se pueden renombrar o desactivar, pero no quitar.'
      : p ? 'Los cambios valen para las próximas encuestas; las respuestas registradas se conservan.' : 'Se agrega al final de la encuesta, en la tarjeta del paciente.';
    listaOp.replaceChildren(...(p?.tipo === 'seleccion' ? p.opciones : []).map(o => filaOpcion(o, p.clave)));
    tipoElegido();
  }
  ep.tipo.onchange = tipoElegido;
  editorOp.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b === agregarOp) {
      const li = filaOpcion({}, preguntaActual?.clave);
      listaOp.append(li); numerarOpciones(); li.querySelector('input').focus();
      return;
    }
    const li = b.closest('li.opcion');
    if (!li) return;
    if (b.dataset.op === 'quitar') {
      const vecina = li.nextElementSibling || li.previousElementSibling;
      li.remove(); numerarOpciones(); vecina?.querySelector('input').focus();
      return;
    }
    if (b.dataset.op === 'subir') li.previousElementSibling?.before(li);
    if (b.dataset.op === 'bajar') li.nextElementSibling?.after(li);
    numerarOpciones();
    (b.disabled ? li.querySelector('input') : b).focus();
  };
  function editarPregunta(id) {
    const p = leer().preguntas?.find(p => p.id === id);
    if (!p) return;
    fp.reset();
    editando.preguntas = id;
    prepararPregunta(p);
    titulos('preguntas');
    fp.scrollIntoView({ block:'nearest' });
    ep.nombre.focus();
  }
  fp.onreset = () => { editando.preguntas = null; queueMicrotask(() => { if (editando.preguntas === null) prepararPregunta(null); titulos('preguntas'); }); };
  fp.onsubmit = e => {
    e.preventDefault();
    if (!fp.reportValidity()) return;
    const valor = (li, k) => li.querySelector(`[name=op-${k}]`)?.value ?? null;
    let item;
    try {
      item = itemCatalogo('preguntas', { id:editando.preguntas, nombre:ep.nombre.value, ayuda:ep.ayuda.value, tipo:ep.tipo.value, aplica:ep.aplica.value,
        obligatoria:ep.obligatoria.checked, activo:ep.activo.checked,
        opciones:[...listaOp.children].map(li => ({ codigo:li.dataset.codigo || null, nombre:valor(li, 'nombre'), ayuda:valor(li, 'ayuda'),
          accion:valor(li, 'accion'), activo:li.querySelector('[name=op-activo]').checked })) });
    } catch (err) { return avisar(err.message, true); }
    operar(async () => {
      await cambiar('guardar', 'preguntas', item);
      fp.reset();
      avisar(`«${item.nombre}» quedó ${item.id ? 'actualizada' : 'agregada a la encuesta'}.`, false, false);
    });
  };
  // Cambio de orden de las preguntas adicionales; el foco vuelve al mismo botón de la pregunta movida.
  function mover(id, paso, accion) {
    const ids = configEncuesta(leer().preguntas).adicionales.map(p => p.id), i = ids.indexOf(id), j = i + paso;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    operar(async () => { await cambiar('ordenar', 'preguntas', { ids }); avisar('Orden de la encuesta actualizado.', false, false); })
      .then(() => panel('preguntas').querySelector(`[data-accion="${accion}"][data-id="${id}"]:enabled`)?.focus());
  }
  panel('preguntas').querySelector('[data-lista]').onclick = e => {
    const b = e.target.closest('button[data-accion]');
    if (!b) return;
    const id = Number(b.dataset.id);
    if (b.dataset.accion === 'ir') return elegir(b.dataset.id, true);
    if (b.dataset.accion === 'editar') return editarPregunta(id);
    if (b.dataset.accion === 'eliminar') return eliminar('preguntas', id);
    mover(id, b.dataset.accion === 'subir' ? -1 : 1, b.dataset.accion);
  };
  function renderPreguntas() {
    const c = leer(), cfg = configEncuesta(c.preguntas);
    const chip = ([t, k = '']) => `<span class="etiqueta ${k}">${html(t)}</span>`;
    const opcionesVista = p => `<ul class="opciones-vista">${p.opciones.map(o => `<li${o.activo ? '' : ' class="inactiva"'}>${html(o.nombre)}${o.activo ? '' : ' (inactiva)'}</li>`).join('')}</ul>`;
    const boton = (accion, id, texto, nombre, bloqueado = false) => `<button type="button" class="plain${accion === 'eliminar' ? ' peligro' : ''}" data-accion="${accion}" data-id="${html(id)}" aria-label="${html((texto + ' ' + nombre).trim())}"${atributoBloqueo(bloqueado)}>${texto}</button>`;
    const item = (n, titulo, chips, cuerpo, botones = '', clase = '') => `<li class="pregunta${clase}"><span class="num" aria-hidden="true">${n}</span><div class="pregunta-texto"><p class="pregunta-titulo"><strong>${html(titulo)}</strong> ${chips.map(chip).join(' ')}</p>${cuerpo}</div>${botones ? `<div class="acciones">${botones}</div>` : ''}</li>`;
    const activas = k => c[k].filter(x => x.activo).length;
    let n = 0;
    const filas = [
      item(++n, 'Estado final', [['Fija', 'fija']], `<p class="sub">${Object.values(eventos).map(html).join(' · ')}. Define las tasas.</p>`),
      item(++n, cfg.edad.nombre, [['Base', 'base']], opcionesVista(cfg.edad), boton('editar', cfg.edad.id, 'Editar', cfg.edad.nombre, !cfg.edad.id)),
      item(++n, 'Especialidad', [['Catálogo', 'fija']], `<p class="sub">${cantidad(activas('especialidades'), 'activa', 'activas')}, más «Sin dato».</p>`, boton('ir', 'especialidades', 'Ver especialidades', '')),
      item(++n, 'Profesional', [['Catálogo', 'fija'], ['Opcional']], `<p class="sub">${cantidad(activas('profesionales'), 'activo', 'activos')}, filtrados por especialidad.</p>`, boton('ir', 'profesionales', 'Ver profesionales', '')),
      item(++n, 'Prestación y valor', [['Catálogo', 'fija'], ['Opcional']], `<p class="sub">${cantidad(activas('prestaciones'), 'prestación activa', 'prestaciones activas')}; el valor se propone desde el catálogo.</p>`, boton('ir', 'prestaciones', 'Ver prestaciones', '')),
      item(++n, '¿Se recuperó el cupo?', [['Fija', 'fija'], [aplicaPregunta.inasistencia]], `<p class="sub">${Object.values(recuperaciones).map(html).join(' · ')}.</p>`),
      item(++n, cfg.motivo.nombre, [['Base', 'base'], [aplicaPregunta.inasistencia]], opcionesVista(cfg.motivo), boton('editar', cfg.motivo.id, 'Editar', cfg.motivo.nombre, !cfg.motivo.id)),
      ...cfg.adicionales.map((p, i, todas) => item(++n, p.nombre, [[tiposPregunta[p.tipo]], [aplicaPregunta[p.aplica]], ...(p.obligatoria ? [['Obligatoria', 'activa']] : []),
        ...(p.activo ? [] : [['Inactiva', 'inactiva']])], (p.ayuda ? `<p class="sub">${html(p.ayuda)}</p>` : '') + (p.opciones.length ? opcionesVista(p) : ''),
        boton('subir', p.id, 'Subir', p.nombre, i === 0) + boton('bajar', p.id, 'Bajar', p.nombre, i === todas.length - 1) + boton('editar', p.id, 'Editar', p.nombre) + boton('eliminar', p.id, 'Eliminar', p.nombre),
        p.activo ? ' adicional' : ' adicional apagada'))
    ];
    const lista = panel('preguntas').querySelector('[data-lista]');
    lista.innerHTML = filas.join('') + (cfg.adicionales.length ? '' : '<li class="pregunta vacia"><p class="empty">Aún no hay preguntas adicionales. Agrega la primera con el formulario: por ejemplo, si se envió recordatorio o por qué medio se confirmó la cita.</p></li>');
    const inactivas = cfg.adicionales.filter(p => !p.activo).length;
    panel('preguntas').querySelector('[data-resumen]').textContent = [cantidad(n, 'pregunta', 'preguntas'), cantidad(cfg.adicionales.length, 'adicional', 'adicionales'),
      ...(inactivas ? [cantidad(inactivas, 'inactiva', 'inactivas')] : [])].join(' · ');
  }

  prepararPregunta(null);
  titulos('preguntas');

  function render() {
    renderPreguntas();
    const c = leer(), esp = c.especialidades.map(e => [e.id, e.nombre + (e.activo ? '' : ' (inactiva)')]);
    opciones(formulario('prestaciones').elements.categoria, Object.entries(categorias), 'Seleccionar');
    opciones(formulario('prestaciones').elements.especialidad_id, esp, 'Todas las especialidades');
    opciones(formulario('profesionales').elements.especialidad_id, esp, 'Seleccionar');
    opciones(filtro('prestaciones', 'categoria'), Object.entries(categorias), 'Todas');
    opciones(filtro('prestaciones', 'especialidad_id'), [['general', 'Sin especialidad (todas)'], ...esp], 'Todas');
    opciones(filtro('profesionales', 'especialidad_id'), esp, 'Todas');

    // Prestaciones: por categoría y nombre, con conteo por categoría y las que aún no tienen valor.
    const q = normal(filtro('prestaciones', 'q').value), cat = filtro('prestaciones', 'categoria').value, fe = filtro('prestaciones', 'especialidad_id').value;
    const prestaciones = c.prestaciones.filter(p => normal(p.nombre).includes(q) && (!cat || p.categoria === cat) &&
      (!fe || (fe === 'general' ? p.especialidad_id === null : String(p.especialidad_id) === fe)))
      .sort((a, b) => orden.indexOf(a.categoria) - orden.indexOf(b.categoria) || a.nombre.localeCompare(b.nombre, 'es'));
    const sinValor = c.prestaciones.filter(p => p.valor === null).length;
    panel('prestaciones').querySelector('[data-resumen]').textContent = [cantidad(c.prestaciones.length, 'prestación', 'prestaciones'),
      ...orden.map(k => cantidad(c.prestaciones.filter(p => p.categoria === k).length, ...plural[k])), ...(sinValor ? [sinValor + ' sin valor'] : [])].join(' · ');
    // Si solo cambiaron valores (autoguardado), las filas se actualizan en su lugar: no se pierden el foco,
    // lo que se escribe en otra fila ni un clic que llega justo cuando termina un guardado.
    const firma = prestaciones.length ? JSON.stringify(prestaciones.map(p => [p.id, p.nombre, p.categoria, nombreEsp(p.especialidad_id), p.activo])) : 'vacia:' + c.prestaciones.length;
    if (firma === firmaP) {
      for (const p of prestaciones) { const i = campoValor(p.id), v = enPesos(p.valor); if (i && !i.dataset.sucio && i.value !== v) i.value = v; }
    } else {
      // Al redibujar se conservan lo que se está escribiendo y el foco.
      const borradores = new Map([...listaP.querySelectorAll('input[data-valor]')].filter(i => i.dataset.sucio).map(i => [i.dataset.valor, i.value]));
      const activo = document.activeElement, foco = activo?.matches?.('input[data-valor]') && listaP.contains(activo)
        ? { id:activo.dataset.valor, desde:activo.selectionStart, hasta:activo.selectionEnd } : null;
      listaP.innerHTML = prestaciones.length ? tabla(['Prestación', 'Categoría', 'Especialidad', { t:'Valor', num:true }, 'Estado', ''],
        prestaciones.map(p => [html(p.nombre), `<span class="etiqueta ${p.categoria}">${categorias[p.categoria]}</span>`, html(nombreEsp(p.especialidad_id) || 'Todas'),
          celdaValor(p), estado(p.activo, 'a'), acciones(p.id, p.nombre)]))
        : vacio(c.prestaciones.length ? 'Ninguna prestación coincide con la búsqueda.' : 'Aún no hay prestaciones. Agrega la primera con el formulario.');
      for (const [id, v] of borradores) { const i = campoValor(id); if (i) { i.value = v; i.dataset.sucio = '1'; } }
      if (foco) { const i = campoValor(foco.id); if (i) { i.focus({ preventScroll:true }); try { i.setSelectionRange(foco.desde, foco.hasta); } catch {} } }
    }
    firmaP = firma;

    const qe = normal(filtro('especialidades', 'q').value), usos = (k, id) => c[k].filter(x => x.especialidad_id === id).length;
    const especialidades = c.especialidades.filter(e => normal(e.nombre).includes(qe)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    panel('especialidades').querySelector('[data-resumen]').textContent = `${cantidad(c.especialidades.length, 'especialidad', 'especialidades')} · ${c.especialidades.filter(e => e.activo).length} activas`;
    panel('especialidades').querySelector('[data-lista]').innerHTML = especialidades.length ? tabla(['Especialidad', { t:'Profesionales', num:true }, { t:'Prestaciones', num:true }, 'Estado', ''],
      especialidades.map(e => [html(e.nombre), usos('profesionales', e.id), usos('prestaciones', e.id), estado(e.activo, 'a'), acciones(e.id, e.nombre)]))
      : vacio(c.especialidades.length ? 'Ninguna especialidad coincide con la búsqueda.' : 'Aún no hay especialidades.');

    const qp = normal(filtro('profesionales', 'q').value), fp = filtro('profesionales', 'especialidad_id').value;
    const profesionales = c.profesionales.filter(p => normal(p.nombre).includes(qp) && (!fp || String(p.especialidad_id) === fp))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    panel('profesionales').querySelector('[data-resumen]').textContent = `${cantidad(c.profesionales.length, 'profesional', 'profesionales')} · ${c.profesionales.filter(p => p.activo).length} activos`;
    panel('profesionales').querySelector('[data-lista]').innerHTML = profesionales.length ? tabla(['Profesional', 'Especialidad', 'Estado', ''],
      profesionales.map(p => [html(p.nombre), html(nombreEsp(p.especialidad_id) || '—'), estado(p.activo, 'o'), acciones(p.id, p.nombre)]))
      : vacio(c.profesionales.length ? 'Ningún profesional coincide con la búsqueda.' : 'Aún no hay profesionales. Agrégalos para elegirlos en la agenda y la encuesta.');
  }

  // Encuestas registradas del mes: día, hora y nombre del paciente (sin RUT ni teléfono).
  const reg = panel('registros'), mesSel = reg.querySelector('[data-mes]');
  function cargarRegistros(forzar = false) {
    const meses = registros.meses();
    opciones(mesSel, meses.map(m => [m, nombreMes(m)]));
    if (!mesSel.value && meses.length) mesSel.value = meses[0];
    if (!mesSel.value) { lista = []; mesCargado = ''; return renderRegistros(); }
    if (!forzar && mesCargado === mesSel.value) return renderRegistros();
    cargando = true;renderRegistros();
    const pedido = mesSel.value;
    return operar(async () => {
      try { lista = await registros.listar(pedido); mesCargado = pedido; }
      finally { cargando = false; renderRegistros(); }
    });
  }
  function renderRegistros() {
    const destino = reg.querySelector('[data-lista]');
    if (cargando) {
      reg.setAttribute('aria-busy', 'true');
      reg.querySelector('[data-resumen]').textContent = 'Cargando encuestas…';
      destino.innerHTML = `<div class="esq-lineas" aria-hidden="true">${Array.from({ length:5 }, (_, i) => `<span class="esq ${['larga', 'media'][i % 2]}"></span>`).join('')}</div>`;
      return;
    }
    reg.removeAttribute('aria-busy');
    const q = normal(reg.querySelector('[data-filtro=q]').value);
    const filas = lista.filter(r => normal([r.nombre, r.prestacion, r.profesional, r.especialidad, eventos[r.tipo]].join(' ')).includes(q));
    reg.querySelector('[data-resumen]').textContent = mesCargado ? `${cantidad(lista.length, 'encuesta', 'encuestas')} en ${nombreMes(mesCargado)}` : '';
    destino.innerHTML = filas.length ? tabla(['Día', 'Paciente', 'Estado final', 'Especialidad', 'Profesional', 'Prestación', { t:'Valor', num:true }, ''],
      filas.map((r, i) => [r.dia ? `${fecha(r.dia)} · ${html(r.hora)}` : 'Sin agenda', html(r.nombre || 'Cita sin agenda'), html(eventos[r.tipo]), html(r.especialidad),
        html(r.profesional || '—'), html(r.prestacion || '—'), r.valor === null ? '—' : pesos(r.valor), acciones(i, r.nombre || 'encuesta sin agenda', r.cita && r.dia ? 'Abrir en agenda' : '')]))
      : vacio(lista.length ? 'Ninguna encuesta coincide con la búsqueda.' : mesSel.value ? 'No hay encuestas registradas en este mes.' : 'Aún no hay encuestas registradas.');
    destino.onclick = e => {
      const b = e.target.closest('button[data-accion]'), r = b && filas[Number(b.dataset.id)];
      if (!r) return;
      if (b.dataset.accion === 'editar') return registros.editar(r);
      const quien = r.nombre ? `de ${r.nombre} (${fecha(r.dia)}, ${r.hora})` : 'sin agenda';
      if (!confirm(`¿Eliminar la encuesta ${quien}? La cita queda sin encuesta y los indicadores se recalculan.`)) return;
      operar(async () => {
        await registros.eliminar(r);
        lista = lista.filter(x => x !== r);
        renderRegistros();
        avisar('Encuesta eliminada. Los indicadores se recalcularon.', false, false);
      });
    };
  }
  mesSel.onchange = () => cargarRegistros();
  reg.querySelector('[data-filtro=q]').oninput = renderRegistros;
  reg.querySelector('[data-actualizar]').onclick = () => cargarRegistros(true);

  return {
    render,
    mostrar: () => elegir(pestana),
    // Tras cerrar sesión o salir del modo de prueba no queda ninguna lista en pantalla.
    limpiar() {
      lista = []; mesCargado = ''; cargando = false;
      for (const t of Object.keys(textos)) formulario(t).reset();
      renderRegistros(); render();
    },
    // Después de editar o eliminar encuestas desde otra vista, la lista se vuelve a consultar.
    invalidar() { mesCargado = ''; }
  };
}
