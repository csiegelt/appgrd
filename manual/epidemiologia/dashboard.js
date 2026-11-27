/* Interacciones locales. No envía respuestas a ningún servicio. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), M = EpiModel;
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const decimal = (v,d=1) => v === null || !Number.isFinite(v) ? 'No calculable' : v.toLocaleString('es-CL',{minimumFractionDigits:d,maximumFractionDigits:d});
  const pct = v => v===null?'No calculable':decimal(v*100)+' %';
  const KEY = 'grd-epidemiologia-pruebas-v1';
  let tests=[], source='ejemplo', chartModes={claridad:'bar',espera:'bar',nota:'bar'}, undo=null, formController, loadFailed=false;
  let selected=[], stats, tips={}, tooltipTarget=null, tooltipTimer=null;
  function notice(message,error=false) { $('storage-status').hidden=!message;$('storage-status').textContent=message;$('storage-status').classList.toggle('error',error); }
  try {
    const raw=localStorage.getItem(KEY);
    if(raw) { const saved=JSON.parse(raw);if(saved.version!==1||!Array.isArray(saved.records)||saved.records.some(r=>!r||typeof r.folio!=='string'))throw Error('Formato no reconocido');tests=saved.records;source=['ejemplo','pruebas','todos'].includes(saved.source)?saved.source:'ejemplo';for(const key of Object.keys(chartModes))if(['bar','pie'].includes(saved.chartModes?.[key]))chartModes[key]=saved.chartModes[key]; }
  } catch { loadFailed=true;notice('No se pudo leer el almacenamiento de pruebas. El ejemplo sigue disponible; el contenido guardado no se sobrescribirá.',true); }
  function persist(records=tests) {
    if(loadFailed)return false;
    try { localStorage.setItem(KEY,JSON.stringify({version:1,records,source,chartModes}));return true; }
    catch { notice('No hay acceso o espacio para guardar en este navegador. Descarga tus pruebas; las respuestas nuevas permanecen en el formulario.',true);return false; }
  }
  const examples=ENCUESTAS.map(r=>({...r,origen:'Ejemplo simulado',espera_estado:M.validWait(r)?'Informada':'Sin dato simulado',nota_estado:M.validGrade(r)?'Informada':'Sin dato simulado',edad_estado:'Informada'}));
  function dataset() { return source==='ejemplo'?examples:source==='pruebas'?tests:[...examples,...tests]; }
  function nextFolio() { return 'PRUEBA-'+String(1+Math.max(0,...tests.map(r=>Number(r.folio.replace('PRUEBA-',''))||0))).padStart(3,'0'); }
  function showPanel(id,scroll=false) {
    if(!['dashboard','encuesta','modelo','datos'].includes(id))id='dashboard';
    hideTip();document.querySelectorAll('.page-panel').forEach(el=>el.hidden=el.id!==id);
    document.querySelectorAll('[data-panel]').forEach(el=>{if(el.dataset.panel===id)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
    if(scroll) { const heading=$(id).querySelector('h2');heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});document.querySelector('.tabs').scrollIntoView({behavior:'auto',block:'start'}); }
  }
  function navigate(id) { if(location.hash==='#'+id)showPanel(id,true);else location.hash=id; }
  window.addEventListener('hashchange',()=>showPanel(location.hash.slice(1),true));
  const chip = (label,key) => `<button type="button" class="formula-chip" data-tip="${key}" aria-label="Explicar ${esc(label)}">${esc(label)}<span aria-hidden="true">i</span></button>`;
  function createTips(s) {
    const relative=s.rp===null?(s.p0===0?'La prevalencia del grupo de referencia es cero; no se puede calcular una RP finita.':'Se necesitan respuestas válidas en ambos grupos de espera.'):s.rp===1?'Ambos grupos tienen la misma prevalencia en esta selección.':`La prevalencia con espera ≥${s.threshold} min es ${decimal(s.rp,2)} veces la del grupo con espera menor. Es una comparación descriptiva, no causal.`;
    const difference=s.dp===null?'Se necesitan respuestas válidas en ambos grupos.':s.dp===0?'No hay diferencia de prevalencias entre los grupos (0 pp).':`El grupo con espera ≥${s.threshold} min tiene ${decimal(Math.abs(s.dp)*100)} puntos porcentuales ${s.dp<0?'menos':'más'} de escasa claridad que el grupo de menor espera. No indica casos evitables.`;
    tips={
      prevalence:{title:'Prevalencia de escasa claridad',formula:'P = respuestas poco/nada claro ÷ respuestas válidas de claridad',calculation:s.nValid?`${s.nLow} / ${s.nValid} × 100 = ${pct(s.prevalence)}`:'No hay respuestas válidas de claridad.',meaning:'De cada 100 respuestas válidas, esta proporción declara poco o nada claro. Se excluyen «No sabe» y omisiones, incluso si existe una espera registrada.'},
      median:{title:'Mediana y rango intercuartílico',formula:'Mediana = percentil 50 de los minutos ordenados',calculation:s.nWait?`Mediana: ${decimal(s.median)} min · Q1: ${decimal(s.q1)} · Q3: ${decimal(s.q3)} min`:'No hay tiempos válidos.',meaning:'La mediana divide los tiempos en dos mitades. Q1–Q3 abarca el 50 % central. Se usa interpolación lineal en la posición (n−1)×p; los minutos faltantes no se convierten en cero.'},
      bad:{title:'Experiencia insatisfactoria',formula:'P = notas de 1 a 4 ÷ notas válidas de 1 a 7',calculation:s.nGrade?`${s.nBad} / ${s.nGrade} × 100 = ${pct(s.bad)}`:'No hay notas válidas.',meaning:'El corte del guion es nota inferior a 5. La claridad y la valoración global son resultados distintos; preferir no responder u omitir no cuenta como nota cero.'},
      p1:{title:`Prevalencia con espera ≥${s.threshold} min`,formula:'P₁ = a / (a+b)',calculation:s.p1===null?'No hay respuestas válidas en este grupo.':`${s.a} / (${s.a} + ${s.b}) × 100 = ${pct(s.p1)}`,meaning:`Entre quienes declaran espera ≥${s.threshold} min y contestan claridad, esta proporción responde poco o nada claro.`},
      p0:{title:`Prevalencia con espera <${s.threshold} min`,formula:'P₀ = c / (c+d)',calculation:s.p0===null?'No hay respuestas válidas en este grupo.':`${s.c} / (${s.c} + ${s.d}) × 100 = ${pct(s.p0)}`,meaning:'Es la prevalencia del grupo de referencia. Incluye solo registros con espera y claridad válidas.'},
      rp:{title:'Razón de prevalencias',formula:'RP = P₁ / P₀',calculation:s.rp===null?'RP no calculable':`${decimal(s.p1,4)} / ${decimal(s.p0,4)} = ${decimal(s.rp,2)}`,meaning:relative},
      dp:{title:'Diferencia de prevalencias',formula:'DP = P₁ − P₀',calculation:s.dp===null?'DP no calculable':`(${decimal(s.p1,4)} − ${decimal(s.p0,4)}) × 100 = ${decimal(s.dp*100)} pp`,meaning:difference},
      table:{title:'Prevalencia dentro de la tabla 2 × 2',formula:'P₂×₂ = (a+c) / (a+b+c+d)',calculation:s.nPair?`(${s.a}+${s.c}) / ${s.nPair} × 100 = ${pct((s.a+s.c)/s.nPair)}`:'No hay pares de respuestas válidos.',meaning:`La tabla usa ${s.nPair} registros con ambas variables válidas. La prevalencia descriptiva usa ${s.nValid} respuestas válidas de claridad, aunque falte espera; por eso pueden diferir.`},
      sample:{title:'Tamaño para estimar una proporción',formula:'n₀ = Z² × p × (1−p) / d²',calculation:'1,96² × 0,50 × 0,50 / 0,05² = 384,16',meaning:'Z=1,96 corresponde al 95 %; p=0,50 es el supuesto de máxima variabilidad y d=0,05 es precisión de ±5 puntos porcentuales bajo muestreo aleatorio simple.'},
      deff:{title:'Efecto de diseño supuesto',formula:'n = n₀ × DEFF',calculation:'384,16 × 1,30 = 499,408; redondeo superior: 500',meaning:'El guion adopta una meta operativa de 501. El DEFF de 1,30 es un supuesto de planificación, no una corrección ya estimada a partir de la simulación.'},
      invites:{title:'Invitaciones planificadas',formula:'Invitaciones = redondeo superior de meta / respuesta esperada',calculation:'501 / 0,80 = 626,25; mínimo: 627; planificación: 42 × 15 = 630',meaning:'La tasa de respuesta del 80 % es supuesta. Los registros de este laboratorio no representan invitaciones realizadas ni una tasa de respuesta real.'}
    };
  }
  function metric(label,value,detail,kind,key,formula) {
    return `<article class="metric ${kind}"><span class="metric-label">${label}</span><strong class="metric-value" data-metric="${key}">${value}</strong><p>${detail}</p>${formula?chip(formula,key):'<span class="metric-caption">Registros del conjunto seleccionado</span>'}</article>`;
  }
  function renderMetrics(s) {
    $('resultados').innerHTML=(s.n?'':`<div class="empty-state"><h3>No hay respuestas en esta selección</h3><p>Completa una prueba o cambia los filtros para explorar datos.</p><a href="#encuesta">Abrir el formulario</a></div>`)+`<div class="metrics">${metric('Encuestas seleccionadas',s.n,`${s.nPair} pares válidos para la tabla 2 × 2`,'ink','count')}${metric('Escasa claridad',pct(s.prevalence),`${s.nLow} de ${s.nValid} respuestas válidas`,'amber','prevalence','P = casos / válidas')}${metric('Mediana de espera',s.median===null?'Sin dato':`${decimal(s.median)} <small>min</small>`,s.nWait?`50 % central: ${decimal(s.q1)}–${decimal(s.q3)} min`:'Sin minutos informados','teal','median','Mediana · Q1–Q3')}${metric('Experiencia insatisfactoria',pct(s.bad),`${s.nBad} notas <5 de ${s.nGrade} válidas`,'violet','bad','P = notas <5 / válidas')}</div>`;
  }
  function renderAssociation(s) {
    $('association').innerHTML=`<p class="field-hint">Corte activo: <strong>${s.threshold} minutos</strong>. La celda a reúne espera ≥${s.threshold} min y escasa claridad.</p><div class="table-wrap"><table><caption>Conteos de respuestas válidas de espera y claridad</caption><thead><tr><th scope="col">Espera declarada</th><th scope="col">Escasa claridad<br><small>Poco / nada claro</small></th><th scope="col">Claridad de referencia<br><small>Bastante / totalmente claro</small></th><th scope="col">Total</th></tr></thead><tbody><tr><th scope="row">≥${s.threshold} minutos</th><td class="cell-highlight"><span>a</span><strong data-cell="a">${s.a}</strong></td><td><span>b</span><strong data-cell="b">${s.b}</strong></td><td>${s.a+s.b}</td></tr><tr><th scope="row">&lt;${s.threshold} minutos</th><td><span>c</span><strong data-cell="c">${s.c}</strong></td><td><span>d</span><strong data-cell="d">${s.d}</strong></td><td>${s.c+s.d}</td></tr></tbody><tfoot><tr><th>Total</th><td>${s.a+s.c}</td><td>${s.b+s.d}</td><td>${s.nPair}</td></tr></tfoot></table></div><div class="table-foot"><p>${s.nExcluded} excluidos de la tabla · ${s.nUnknown} «No sabe» en claridad · ${s.nOmitted} omisiones de claridad · ${s.nWaitMissing} sin minutos. Las exclusiones pueden superponerse.</p>${chip('P en la tabla 2 × 2','table')}</div><div class="association-grid"><div class="comparison"><h4>Escasa claridad en cada grupo</h4><div class="comparison-row"><div>${chip('P₁ = a / (a+b)','p1')}<strong>${pct(s.p1)}</strong></div><div class="comparison-track"><i style="width:${(s.p1||0)*100}%"></i></div><small>Espera ≥${s.threshold} min · n=${s.a+s.b}</small></div><div class="comparison-row"><div>${chip('P₀ = c / (c+d)','p0')}<strong>${pct(s.p0)}</strong></div><div class="comparison-track reference"><i style="width:${(s.p0||0)*100}%"></i></div><small>Espera &lt;${s.threshold} min · n=${s.c+s.d}</small></div><p class="field-hint">Escala común de 0 a 100 %. Cada barra usa el total válido de su propio grupo.</p></div><div class="association-metrics">${metric('Razón de prevalencias',decimal(s.rp,2),'Comparación relativa · valor nulo 1','violet','rp','RP = P₁ / P₀')}${metric('Diferencia de prevalencias',s.dp===null?'No calculable':decimal(s.dp*100)+' <small>pp</small>','Diferencia absoluta · valor nulo 0','teal','dp','DP = P₁ − P₀')}</div></div><p class="interpretation">${esc(tips.rp.meaning)} ${s.dp===null?'':esc(tips.dp.meaning)}</p>`;
  }
  const chartDefinitions={claridad:{title:'Claridad al egreso',subtitle:'Las cuatro respuestas y los datos ausentes.',colors:['#0e806f','#6db9a5','#db9d3b','#a75e28','#7d8599','#b5bdca']},espera:{title:'Espera acumulada',subtitle:'Minutos declarados durante el recorrido.',colors:['#90c8b4','#408f82','#e1ae56','#334f65','#aab4c2']},nota:{title:'Evaluación global',subtitle:'Escala de 1 (pésima) a 7 (excelente).',colors:['#a75936','#c77d48','#df9e5c','#edbf80','#87b4a4','#4f9787','#156d60','#b4bdc9']}};
  function chartSVG(items,mode,colors,title) {
    const total=items.reduce((n,x)=>n+x.n,0);
    if(!total)return '<div class="empty-chart">Sin respuestas para graficar</div>';
    let content='';
    if(mode==='pie') {
      let angle=-Math.PI/2;
      for(let i=0;i<items.length;i++) { const item=items[i];if(!item.n)continue;const sweep=item.n/total*Math.PI*2,end=angle+sweep,cx=160,cy=111,r=88;const titleText=`${esc(item.label)}: ${item.n} (${pct(item.n/total)})`;
        if(item.n===total)content+=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${colors[i]}"><title>${titleText}</title></circle>`;
        else content+=`<path d="M ${cx} ${cy} L ${cx+r*Math.cos(angle)} ${cy+r*Math.sin(angle)} A ${r} ${r} 0 ${sweep>Math.PI?1:0} 1 ${cx+r*Math.cos(end)} ${cy+r*Math.sin(end)} Z" fill="${colors[i]}" stroke="white" stroke-width="2"><title>${titleText}</title></path>`;
        angle=end;
      }
    } else {
      const max=Math.max(...items.map(x=>x.n),1),w=260/items.length;
      content='<line x1="30" y1="182" x2="300" y2="182" stroke="#cddbd7"/><text x="20" y="186" text-anchor="end" class="axis-label">0</text>';
      items.forEach((item,i)=>{const h=item.n/max*136,x=35+i*w;content+=`<rect x="${x}" y="${182-h}" width="${Math.max(w-9,10)}" height="${h}" rx="4" fill="${colors[i]}"><title>${esc(item.label)}: ${item.n} (${pct(item.n/total)})</title></rect><text x="${x+(w-9)/2}" y="${174-h}" text-anchor="middle" class="bar-value">${item.n}</text><text x="${x+(w-9)/2}" y="203" text-anchor="middle" class="axis-label">${i+1}</text>`;});
    }
    return `<svg class="chart-svg" viewBox="0 0 320 220" role="img" aria-label="${esc(title)}. ${mode==='pie'?'Gráfico circular':'Barras de frecuencias'}. ${esc(items.map(x=>x.label+': '+x.n).join('; '))}">${content}</svg>`;
  }
  function renderChart(id,items) {
    const def=chartDefinitions[id],mode=chartModes[id],total=items.reduce((n,x)=>n+x.n,0),container=$('chart-'+id);
    container.innerHTML=`<div class="chart-heading"><div><h4>${def.title}</h4><p>${def.subtitle}</p></div></div><div class="segmented" role="group" aria-label="Tipo de gráfico: ${def.title}"><button data-chart="${id}" data-mode="bar" aria-pressed="${mode==='bar'}">Barras</button><button data-chart="${id}" data-mode="pie" aria-pressed="${mode==='pie'}">Circular</button></div>${chartSVG(items,mode,def.colors,def.title)}<ul class="chart-legend">${items.map((item,i)=>`<li><span class="legend-name"><i style="background:${def.colors[i]}">${mode==='bar'?i+1:''}</i>${esc(item.label)}</span><span><b>${item.n}</b><small>${total?pct(item.n/total):'—'}</small></span></li>`).join('')}</ul><p class="chart-denominator">Base: ${total} registros seleccionados, incluidos los faltantes. ${mode==='bar'?'Altura de barras = número de respuestas.':'Porciones = proporción de todos los registros.'}</p>`;
  }
  function renderFormulaGuide() {
    $('formula-guide').innerHTML=['prevalence','median','bad','p1','p0','rp','dp','table'].map(key=>`<article class="panel"><h3>${tips[key].title}</h3>${chip(tips[key].formula,key)}<p class="formula-result">${esc(tips[key].calculation)}</p><p>${esc(tips[key].meaning)}</p></article>`).join('');
    $('sample-formulas').innerHTML=['sample','deff','invites'].map(key=>`<div>${chip(tips[key].formula,key)}<p>${esc(tips[key].calculation)}</p></div>`).join('');
  }
  function update() {
    hideTip(); source=$('fuente').value;selected=M.select(dataset(),{jornada:$('jornada').value,edad:$('edad').value,tipo:$('tipo').value});stats=M.analyze(selected,Number($('umbral').value));
    $('selection-label').textContent=`${selected.length} de ${dataset().length} registros · ${source==='ejemplo'?'ejemplo simulado':source==='pruebas'?'pruebas del formulario':'ejemplo y pruebas locales'}`;
    createTips(stats);renderMetrics(stats);renderAssociation(stats);const groups=M.distributions(selected);Object.keys(chartDefinitions).forEach(id=>renderChart(id,groups[id]));renderFormulaGuide();$('export').disabled=!selected.length;
  }
  function renderRecords() {
    $('test-count').textContent=tests.length;$('export-tests').disabled=!tests.length;
    $('records').innerHTML=`${undo?'<p class="status">Se retiró la última prueba. <button class="text-button" id="undo-delete">Deshacer</button></p>':''}${tests.length?`<article class="panel"><div class="heading"><h3>${tests.length} respuestas de prueba</h3><button class="secondary" id="delete-last">Eliminar última prueba</button></div><div class="table-wrap"><table><thead><tr><th>Folio</th><th>Jornada</th><th>Espera</th><th>Claridad</th><th>Nota</th><th>Acción</th></tr></thead><tbody>${tests.map(r=>`<tr><th scope="row">${esc(r.folio)}</th><td>${esc(r.jornada)}</td><td>${M.validWait(r)?esc(r.espera_minutos)+' min':esc(r.espera_estado)}</td><td>${esc(r.claridad||'Sin respuesta')}</td><td>${M.validGrade(r)?r.nota:'Sin nota'}</td><td><button class="text-button" data-edit="${esc(r.folio)}" aria-label="Editar ${esc(r.folio)}">Editar</button></td></tr>`).join('')}</tbody></table></div></article>`:'<div class="empty-state"><h3>Tu primera prueba comienza con una visita ficticia</h3><p>Completa el formulario o carga el caso de ejemplo para ensayar.</p><a href="#encuesta">Probar encuesta</a></div>'}`;
  }
  function resetFilters() { ['jornada','edad','tipo'].forEach(id=>$(id).value='');$('umbral').value='30'; }
  function saveTest(record,edit) {
    const next=edit?tests.map(r=>r.folio===edit?record:r):[...tests,record];const previous=source;source='pruebas';
    if(!persist(next)) { source=previous;return false; }
    tests=next;undo=null;$('fuente').value=source;resetFilters();renderRecords();update();notice(`${edit?'Actualizada':'Guardada'} ${record.folio}. El dashboard muestra ${tests.length} respuestas de prueba guardadas en este navegador.`);navigate('dashboard');return true;
  }
  function exportCSV(rows,name) {
    const threshold=Number($('umbral').value);
    const keys=['origen','folio','fecha','bloque','jornada','acepta','elegible','orientacion','espera_minutos','espera_estado','informacion_demora','claridad','servicios_apoyo','nota','nota_estado','edad','edad_estado','escolaridad','necesito_apoyo','respondio','tipo','tipo_otro','mejora','umbral_minutos','expuesto','escasa_claridad','experiencia_insatisfactoria'];
    const safe=value=>{let s=String(value??'');if(/^[\s]*[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const records=rows.map(r=>({...r,umbral_minutos:threshold,expuesto:M.validWait(r)?Number(r.espera_minutos>=threshold):'',escasa_claridad:M.validClarity(r)?Number(M.low(r)):'',experiencia_insatisfactoria:M.validGrade(r)?Number(r.nota<5):''}));
    const csv='\ufeff'+[keys,...records.map(r=>keys.map(k=>r[k]))].map(row=>row.map(safe).join(';')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function hideTip() { clearTimeout(tooltipTimer);if(tooltipTarget)tooltipTarget.removeAttribute('aria-describedby');tooltipTarget=null;$('formula-tooltip').hidden=true; }
  function showTip(target) {
    const tip=tips[target.dataset.tip];if(!tip)return;hideTip();tooltipTarget=target;
    const box=$('formula-tooltip');box.innerHTML=`<span class="tooltip-eyebrow">CÁLCULO EXPLICADO</span><strong>${esc(tip.title)}</strong><code>${esc(tip.formula)}</code><b class="tooltip-result">${esc(tip.calculation)}</b><p>${esc(tip.meaning)}</p>`;box.hidden=false;target.setAttribute('aria-describedby','formula-tooltip');
    positionTip();
  }
  function positionTip() {
    if(!tooltipTarget)return;
    const box=$('formula-tooltip'),r=tooltipTarget.getBoundingClientRect(),b=box.getBoundingClientRect();
    if(r.bottom<0||r.top>window.innerHeight){hideTip();return;}
    const left=Math.max(12,Math.min(r.left,window.innerWidth-b.width-12));let top=r.bottom+9;if(top+b.height>window.innerHeight-12)top=r.top-b.height-9;top=Math.max(12,top);box.style.left=left+'px';box.style.top=top+'px';
  }
  document.addEventListener('pointerover',event=>{clearTimeout(tooltipTimer);const trigger=event.target.closest('[data-tip]');if(trigger){if(trigger!==tooltipTarget)showTip(trigger);}else if(!event.target.closest('#formula-tooltip'))tooltipTimer=setTimeout(hideTip,180);});
  document.addEventListener('focusin',event=>{const trigger=event.target.closest('[data-tip]');if(trigger)showTip(trigger);else hideTip();});
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-tip]');if(trigger)showTip(trigger);else if(!event.target.closest('#formula-tooltip'))hideTip();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')hideTip();});window.addEventListener('resize',hideTip);window.addEventListener('scroll',positionTip,{passive:true});
  $('charts').innerHTML=Object.keys(chartDefinitions).map(id=>`<article class="panel chart-card" id="chart-${id}"></article>`).join('');
  $('charts').addEventListener('click',event=>{const button=event.target.closest('[data-chart]');if(!button)return;const id=button.dataset.chart;chartModes[id]=button.dataset.mode;renderChart(id,M.distributions(selected)[id]);$(`chart-${id}`).querySelector(`[data-mode="${chartModes[id]}"]`).focus();persist();});
  ['fuente','jornada','edad','tipo','umbral'].forEach(id=>$(id).addEventListener('change',()=>{update();if(id==='fuente')persist();}));
  $('reset-filters').addEventListener('click',()=>{resetFilters();update();});
  $('export').addEventListener('click',()=>exportCSV(selected,'covadonga_seleccion_simulada.csv'));
  $('export-tests').addEventListener('click',()=>exportCSV(tests,'covadonga_pruebas_formulario.csv'));
  $('records').addEventListener('click',event=>{
    const edit=event.target.closest('[data-edit]');if(edit) { const record=tests.find(r=>r.folio===edit.dataset.edit);if(record){formController.edit(record);navigate('encuesta');}return; }
    if(event.target.closest('#delete-last')&&tests.length) { const next=tests.slice(0,-1);if(!persist(next))return;undo=tests.at(-1);tests=next;formController.reset();renderRecords();update(); }
    if(event.target.closest('#undo-delete')&&undo) { const next=[...tests,undo];if(!persist(next))return;tests=next;undo=null;formController.reset();renderRecords();update(); }
  });
  $('fuente').value=source;formController=EncuestaForm.init({nextFolio,onSave:saveTest});renderRecords();update();showPanel(location.hash.slice(1));
})();
