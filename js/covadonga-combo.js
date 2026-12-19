// Campo de texto con lista de opciones agrupadas (patrón «combobox» editable de ARIA).
// Reemplaza a <datalist>, que solo muestra las opciones que coinciden con el texto ya escrito:
// con una opción elegida, la lista quedaba reducida a esa opción y no se podía cambiar.
// - Al hacer clic, con la flecha o con ↓ se abre la lista completa, con la opción actual marcada.
// - Al escribir se filtra por nombre y detalle, sin distinguir tildes ni mayúsculas.
// - ↑ ↓ recorren, Enter elige, Escape cierra. Se puede escribir un valor que no esté en la lista.
// grupos(): [{titulo, opciones:[{valor, detalle}]}]. elegir(valor) se llama al tomar una opción.
const normal = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function combo({ input, boton, lista, grupos, vacio = 'Sin coincidencias.', elegir = () => {} }) {
  let opciones = [], activa = -1;
  const abierta = () => !lista.hidden;
  const prefijo = lista.id + '-';
  function pintar(filtro) {
    const q = normal(filtro), actual = normal(input.value);
    opciones = [];
    const bloques = [];
    for (const [g, grupo] of grupos().entries()) {
      const items = grupo.opciones.filter(o => !q || normal(o.valor + ' ' + (o.detalle ?? '')).includes(q));
      if (!items.length) continue;
      const caja = document.createElement('div'), titulo = document.createElement('div');
      caja.setAttribute('role', 'group');
      titulo.className = 'combo-grupo'; titulo.id = prefijo + 'g' + g; titulo.textContent = grupo.titulo;
      caja.setAttribute('aria-labelledby', titulo.id);
      caja.append(titulo);
      for (const o of items) {
        const el = document.createElement('div'), nombre = document.createElement('span');
        el.setAttribute('role', 'option'); el.id = prefijo + opciones.length; el.className = 'combo-opcion';
        el.dataset.i = String(opciones.length);
        nombre.textContent = o.valor; el.append(nombre);
        if (o.detalle) { const d = document.createElement('small'); d.textContent = o.detalle; el.append(d); }
        const elegida = !!actual && normal(o.valor) === actual;
        el.setAttribute('aria-selected', String(elegida));
        opciones.push({ ...o, el, elegida });
        caja.append(el);
      }
      bloques.push(caja);
    }
    if (!bloques.length) {
      const nada = document.createElement('p');
      nada.className = 'combo-vacio'; nada.textContent = vacio;
      bloques.push(nada);
    }
    lista.replaceChildren(...bloques);
  }
  function marcar(i) {
    opciones[activa]?.el.classList.remove('activa');
    activa = i;
    const o = opciones[i];
    if (!o) return input.removeAttribute('aria-activedescendant');
    o.el.classList.add('activa');
    input.setAttribute('aria-activedescendant', o.el.id);
    o.el.scrollIntoView({ block: 'nearest' });
  }
  // completa: lista entera (para cambiar la opción elegida); si no, filtrada por lo escrito.
  function abrir(completa) {
    pintar(completa ? '' : input.value);
    lista.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    boton.setAttribute('aria-expanded', 'true');
    marcar(opciones.findIndex(o => o.elegida));
  }
  function cerrar() {
    if (!abierta()) return;
    lista.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    boton.setAttribute('aria-expanded', 'false');
    marcar(-1);
  }
  function tomar(i) {
    const o = opciones[i];
    if (!o) return;
    input.value = o.valor;
    cerrar();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    elegir(o.valor);
  }
  input.addEventListener('click', () => { if (!abierta()) abrir(true); });
  input.addEventListener('input', e => { if (e.isTrusted) abrir(false); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!abierta()) return abrir(true);
      const n = opciones.length;
      if (n) marcar(e.key === 'ArrowDown' ? Math.min(activa + 1, n - 1) : Math.max(activa - 1, 0));
    } else if (e.key === 'Enter' && abierta()) {
      // Con la lista abierta, Enter elige y no envía la encuesta.
      e.preventDefault();
      if (activa >= 0) tomar(activa); else cerrar();
    } else if (e.key === 'Escape' && abierta()) {
      e.preventDefault(); e.stopPropagation(); cerrar();
    } else if (e.key === 'Tab') cerrar();
  });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) cerrar(); }));
  boton.addEventListener('click', () => { if (abierta()) cerrar(); else { abrir(true); input.focus(); } });
  // El clic en una opción o en la flecha no quita el foco del campo.
  lista.addEventListener('pointerdown', e => e.preventDefault());
  boton.addEventListener('pointerdown', e => e.preventDefault());
  lista.addEventListener('click', e => { const el = e.target.closest('[role=option]'); if (el) tomar(Number(el.dataset.i)); });
  return { cerrar, abrir, abierta };
}
