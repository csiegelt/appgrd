import { categorias, eventos, itemCatalogo, pesos } from './covadonga-datos.js';

// Configuración: especialidades, profesionales y prestaciones (con categoría y valor), y encuestas
// registradas. leer() entrega el catálogo vigente; cambiar(accion, tabla, item) lo guarda en Supabase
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
  profesionales: { nueva:'Nuevo profesional', editar:'Editar profesional', agregar:'Agregar profesional', singular:'el profesional', o:'o' }
};
const plural = { consulta:['consulta','consultas'], procedimiento:['procedimiento','procedimientos'], examen:['examen','exámenes'] };
const orden = Object.keys(categorias);
const tabla = (cols, rows) => `<div class="table"><table class="cfg-tabla"><thead><tr>${cols.map(c => `<th${c.num ? ' class="num"' : ''}>${c.t ?? c}</th>`).join('')}</tr></thead><tbody>${
  rows.map(r => `<tr>${r.map((v, i) => `<td${cols[i].num ? ' class="num"' : ''}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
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
  const editando = { prestaciones:null, especialidades:null, profesionales:null };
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
    if (!confirm(`¿Eliminar ${textos[t].singular} «${x.nombre}»? Las encuestas ya registradas conservan el nombre.${extra}`)) return;
    operar(async () => {
      await cambiar('eliminar', t, { id });
      if (editando[t] === id) formulario(t).reset();
      avisar(`Se eliminó «${x.nombre}».`, false, false);
    });
  }
  for (const t of Object.keys(textos)) {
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

  function render() {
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
    panel('prestaciones').querySelector('[data-lista]').innerHTML = prestaciones.length ? tabla(['Prestación', 'Categoría', 'Especialidad', { t:'Valor', num:true }, 'Estado', ''],
      prestaciones.map(p => [html(p.nombre), `<span class="etiqueta ${p.categoria}">${categorias[p.categoria]}</span>`, html(nombreEsp(p.especialidad_id) || 'Todas'),
        p.valor === null ? '<span class="sin-valor">Sin valor</span>' : pesos(p.valor), estado(p.activo, 'a'), acciones(p.id, p.nombre)]))
      : vacio(c.prestaciones.length ? 'Ninguna prestación coincide con la búsqueda.' : 'Aún no hay prestaciones. Agrega la primera con el formulario.');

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
