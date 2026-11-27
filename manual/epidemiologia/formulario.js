const EncuestaForm = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clarity = ['Totalmente claro','Bastante claro','Poco claro','Nada claro'];
  let form, options, editing = null;
  const choices = (name, values, rating = false) => `<div class="choices ${rating?'rating':''}">${[...values,''].map(value=>`<label><input type="radio" name="${name}" value="${esc(value)}"><span>${esc(value || 'Omitir')}</span></label>`).join('')}</div>`;
  const question = (name, title, values, hint = '', rating = false) => `<fieldset class="question"><legend>${esc(title)}</legend>${hint?`<p class="field-hint">${esc(hint)}</p>`:''}${choices(name, values, rating)}</fieldset>`;
  const module = (n, title, body) => `<article class="panel survey-module"><div class="module-heading"><span class="module-number">${n}</span><h3>${title}</h3></div>${body}</article>`;
  const field = name => form.elements.namedItem(name);
  const value = name => field(name)?.value ?? '';
  const numeric = name => value(name).trim() === '' ? '' : Number(value(name));
  function data() {
    return { folio:value('folio'),fecha:value('fecha'),bloque:numeric('bloque'),jornada:value('jornada'),acepta:value('acepta'),elegible:field('elegible').checked,
      orientacion:value('orientacion'),espera_minutos:field('espera_desconocida').checked?'':numeric('espera_minutos'),
      espera_estado:field('espera_desconocida').checked?'No sabe o no recuerda':value('espera_minutos')===''?'Sin respuesta':'Informada',
      informacion_demora:value('informacion_demora'),claridad:value('claridad'),servicios_apoyo:value('servicios_apoyo'),
      nota:/^[1-7]$/.test(value('nota'))?Number(value('nota')):'',nota_estado:value('nota')==='Prefiere no responder'?'Prefiere no responder':value('nota')===''?'Sin respuesta':'Informada',
      edad:field('edad_reservada').checked?'':numeric('edad'),edad_estado:field('edad_reservada').checked?'Prefiere no responder':value('edad')===''?'Sin respuesta':'Informada',
      escolaridad:value('escolaridad'),necesito_apoyo:value('necesito_apoyo'),respondio:value('respondio'),tipo:value('tipo'),tipo_otro:value('tipo')==='Otro'?value('tipo_otro').trim():'',mejora:value('mejora').trim(),origen:'Prueba del formulario' };
  }
  function preview() {
    field('espera_minutos').disabled=field('espera_desconocida').checked;
    field('edad').disabled=field('edad_reservada').checked;
    field('tipo_otro').disabled=value('tipo')!=='Otro';
    const r=data(), M=EpiModel;
    const wait=M.validWait(r)?`${r.espera_minutos} min · ${r.espera_minutos>=30?'Expuesto (≥30)':'Referencia (<30)'}`:'Sin clasificación de espera';
    const clarity=M.validClarity(r)?M.low(r)?'Escasa claridad (1)':'Claridad de referencia (0)':r.claridad==='No sabe'?'No sabe · fuera del denominador':'Sin respuesta de claridad';
    const grade=M.validGrade(r)?`Nota ${r.nota} · ${r.nota<5?'Experiencia insatisfactoria':'Referencia (nota ≥5)'}`:'Sin nota válida';
    const cell=M.validWait(r)&&M.validClarity(r)?r.espera_minutos>=30?M.low(r)?'a':'b':M.low(r)?'c':'d':null;
    document.getElementById('form-preview').innerHTML=`<dl class="preview-list"><div><dt>Exposición</dt><dd>${esc(wait)}</dd></div><div><dt>Resultado principal</dt><dd>${esc(clarity)}</dd></div><div><dt>Resultado secundario</dt><dd>${esc(grade)}</dd></div></dl><div class="preview-cell">${cell?`Aporta una observación a la celda <strong>${cell}</strong> de la tabla 2 × 2.`:'La tabla 2 × 2 necesita espera y claridad válidas. Las demás respuestas se conservan.'}</div>`;
  }
  function status(message, error = false) { const el=document.getElementById('form-status'); el.textContent=message;el.hidden=!message;el.classList.toggle('error',error);if(error)el.focus(); }
  function reset() {
    editing=null; form.reset(); field('folio').value=options.nextFolio();field('fecha').value='2027-04-05';
    document.getElementById('save-survey').textContent='Guardar prueba y ver resultados';status('');preview();
  }
  function fill(record, edit = false) {
    reset();editing=edit?record.folio:null;
    for(const [key,val] of Object.entries(record)) { const el=field(key);if(el&&key!=='elegible'&&key!=='folio')el.value=String(val ?? ''); }
    field('acepta').value='Sí';field('elegible').checked=true;
    field('espera_desconocida').checked=record.espera_estado==='No sabe o no recuerda';
    field('edad_reservada').checked=record.edad_estado==='Prefiere no responder';
    if(record.nota_estado==='Prefiere no responder')field('nota').value='Prefiere no responder';
    if(edit) { field('folio').value=record.folio;document.getElementById('save-survey').textContent='Guardar cambios y ver resultados'; }
    preview();status(edit?'Editando '+record.folio+'. Guardar reemplazará esta prueba.':'Caso ficticio cargado. Puedes cambiar cualquier respuesta antes de guardarlo.');
  }
  function init(config) {
    options=config;form=document.getElementById('survey-form');
    document.getElementById('survey-questions').innerHTML =
      module(1,'Orientación al ingreso',question('orientacion','1. Al ingresar, ¿le quedó claro dónde debía dirigirse y cuáles eran los pasos de su atención?',[...clarity,'No recuerda']))+
      module(2,'Espera e información',`<fieldset class="question"><legend>2. Pensando en todo el recorrido de hoy, ¿cuántos minutos aproximadamente pasó esperando, sin contar los minutos en que le estaban atendiendo?</legend><p class="field-hint" id="wait-hint">Incluya esperas en recepción, caja, consulta o servicios de apoyo que utilizó. Excluya atención, procedimientos y traslado hacia el centro.</p><div class="number-row"><label>Espera acumulada aproximada<input name="espera_minutos" type="number" min="0" max="1440" step="1" placeholder="Minutos" aria-describedby="wait-hint"></label><label class="check-line"><input name="espera_desconocida" type="checkbox"><span>No sabe o no recuerda</span></label></div></fieldset>`+question('informacion_demora','3. Durante esas esperas, ¿se le informó oportunamente si había alguna demora?',['Sí','No','No presentó demoras','No recuerda']))+
      module(3,'Claridad al egreso',question('claridad','4. Al terminar la atención, ¿qué tan claro le quedó qué debe hacer después, por ejemplo exámenes, medicamentos, controles o retiro de resultados?',[...clarity,'No sabe']))+
      module(4,'Servicios de apoyo',question('servicios_apoyo','5. Si utilizó laboratorio u otro servicio de apoyo, ¿qué tan claras fueron las explicaciones sobre preparación, pasos siguientes o retiro de resultados?',['Totalmente claras','Bastante claras','Poco claras','Nada claras','No utilizó estos servicios','No sabe']))+
      module(5,'Evaluación global',question('nota','6. Pensando en todo el recorrido de esta visita, ¿cómo evalúa su experiencia?',['1','2','3','4','5','6','7','Prefiere no responder'],'1 corresponde a pésima y 7 a excelente.',true))+
      module(6,'Caracterización',`<fieldset class="question"><legend>7. Edad de la persona usuaria</legend><div class="number-row"><label>Edad en años<input name="edad" type="number" min="18" max="120" step="1" placeholder="Años"></label><label class="check-line"><input name="edad_reservada" type="checkbox"><span>Prefiere no responder</span></label></div></fieldset>`+
        question('escolaridad','8. Estudios de la persona usuaria',['Básica o sin estudios','Media','Superior','Prefiere no responder'])+
        question('necesito_apoyo','9. ¿Necesitó apoyo de otra persona para comprender o comunicarse hoy?',['Sí','No'])+
        question('respondio','10. Quién responde',['Usuario','Acompañante autorizado'])+
        question('tipo','11. Tipo de atención principal',['Consulta','Examen','Procedimiento','Otro'])+`<label>Si eligió otro, especifique<input name="tipo_otro" maxlength="120" placeholder="Tipo de atención" disabled></label>`);
    form.addEventListener('input',preview);form.addEventListener('change',preview);
    document.getElementById('fill-example').addEventListener('click',()=>fill({fecha:'2027-04-05',bloque:1,jornada:'Mañana',orientacion:'Bastante claro',espera_minutos:45,informacion_demora:'No',claridad:'Poco claro',servicios_apoyo:'No utilizó estos servicios',nota:4,edad:56,escolaridad:'Media',necesito_apoyo:'No',respondio:'Usuario',tipo:'Consulta',mejora:'Explicar por escrito los próximos pasos.'}));
    document.getElementById('reset-survey').addEventListener('click',reset);
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if(value('acepta')!=='Sí') { status(value('acepta')==='No'?'No se agregó una respuesta: la persona no acepta participar. Puedes limpiar el formulario para otro ensayo.':'Indica si la persona ficticia acepta participar.',true);return; }
      if(!field('elegible').checked) { status('Confirma la elegibilidad: adulto que completó atención presencial. La prueba no se agregó.',true);return; }
      if(!form.reportValidity()) { status('Revisa los campos marcados. El registro necesita fecha, bloque (1–42) y jornada; edad y minutos deben respetar los rangos indicados.',true);return; }
      const record=data();
      if(!options.onSave(record,editing)) { status('No se pudo guardar. Tus respuestas siguen en el formulario; intenta nuevamente o descarga tus registros para liberar espacio.',true);return; }
      reset();
    });
    reset();return { edit: record=>fill(record,true), reset };
  }
  return {init};
})();
