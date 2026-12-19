import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { PGlite } from '@electric-sql/pglite';
import { mkdirSync, existsSync, readFileSync } from 'node:fs';
import { startServer } from '../server.mjs';

const equipo={APPGRD_DB_PROJECT:'appcmst',APPGRD_DB_PREFIX:'appgrd_',APPGRD_DB_REF:'a'.repeat(20),
 COVADONGA_CITA_KEY:'b'.repeat(64),COVADONGA_DB:'cli'};
test('Recepción revisa capturas y texto localmente, conserva contactos elegidos y registra una encuesta', {timeout:140000},async t=>{
  const sql=[], network=[], errors=[];
  // Pausa una consulta para observar los skeletons mientras Supabase responde.
  let pausa=null, fallo=null;
  const pausar=texto=>{let soltar;pausa={texto,espera:new Promise(ok=>soltar=ok)};return ()=>{pausa=null;soltar();};};
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  for(const file of ['001_encuesta','002_agenda','003_acceso','004_asistencia','005_configuracion','006_preguntas'])await db.exec(readFileSync('supabase/covadonga/'+file+'.sql','utf8'));
  const server=await startServer(0,{env:equipo,usageFile:null,covadongaQuery:async(_,statement)=>{
    // Falla simulada de Supabase (una vez) para la consulta que contiene el texto indicado.
    if(fallo&&statement.includes(fallo.texto)){const {code}=fallo;fallo=null;throw Object.assign(Error('falla simulada'),{code});}
    sql.push(statement);
    if(pausa&&statement.includes(pausa.texto))await pausa.espera;
    return (await db.query(statement)).rows[0].result;
  }});
  t.after(()=>new Promise(done=>server.close(done)));
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--disable-gpu']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(12000);
  const origin='http://127.0.0.1:'+server.address().port;
  // Agenda cargada por adelantado: primer día del mes siguiente en Chile (dentro de la ventana del consolidado).
  const [y,m]=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Santiago'}).split('-').map(Number);
  const proximo=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
  page.on('request',r=>{if(!r.url().startsWith('data:image/svg+xml;base64,'))network.push({url:r.url(),payload:r.postData()||''});});
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:1390,height:1000});
  page.on('dialog',d=>d.accept());
  await page.goto(origin+'/manual/covadonga/index.html');
  // Sin clave: la página se conecta sola a Supabase y abre la agenda del día.
  await page.waitForSelector('#estado.equipo');
  await page.waitForSelector('#guardar:enabled');
  assert.equal(await page.$eval('#estado',e=>e.textContent),'Conectado a Supabase');
  assert.deepEqual(await page.$$eval('#acceso,#salir',els=>els.map(e=>e.hidden)),[true,true]);
  assert.equal(await page.$eval('#ingreso',e=>e.hidden),true);
  assert.equal(await page.$eval('#agenda',e=>e.hidden),false);
  await page.evaluate(()=>{
    const dt=new DataTransfer();
    dt.setData('text/html','<table><tr><td>10:00</td><td><a href="https://example.test/">Paciente Prueba</a> 12345678-5<br> +56900000000</td><td>Dr. Ejemplo</td><td>No asiste</td></tr></table>');
    document.querySelector('#texto').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true}));
  });
  assert.equal(await page.$eval('[data-campo=nombre]',e=>e.value),'Paciente Prueba');
  // Pegar solo lee en el navegador: nada se guarda hasta confirmar.
  assert.equal(sql.filter(q=>q.startsWith('with written')).length,0);
  mkdirSync('test-results',{recursive:true});
  const shot=id=>page.screenshot({path:'test-results/covadonga-'+id+'.png',fullPage:true});
  assert.equal(await page.$eval('[data-campo=telefono]',e=>e.value),'+56900000000');
  await page.click('#cancelar');
  // La encuesta vive en las tarjetas de la agenda: el menú no tiene pestaña propia.
  assert.deepEqual(await page.$$eval('nav button',b=>b.map(x=>x.textContent.trim())),['Agenda','Indicadores','Consolidado mensual','Configuración']);
  await page.$eval('#box',e=>e.value='TEST1');
  await page.$eval('#dia',(e,v)=>e.value=v,proximo);
  await page.select('#especialidad-agenda','Cardiología');
  assert.ok(existsSync('.local/ocr/spa.traineddata'),'Prepara el modelo de español.');
  await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=768;c.height=286;
    const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,768,286);
    ctx.font='bold 13px Arial';ctx.fillStyle='black';ctx.fillText('Hora      Paciente',10,18);
    for(const [i,y] of [31,109,205].entries()) {
      ctx.fillStyle='#ddd';ctx.fillRect(0,y,768,1);
      ctx.fillStyle='#eee';ctx.fillRect(13,y+6,44,64);
      ctx.fillStyle='black';ctx.font='13px Arial';
      ctx.fillText(['08:00','09:15','10:30'][i],17,y+28);
      ctx.fillStyle='#0088ee';ctx.font='bold 13px Arial';
      ctx.fillText(['Prueba Uno','Abril Luna','Ejemplo Dos'][i],78,y+24);
      if(i===1)ctx.fillText('Del Valle',66,y+44);
      ctx.fillStyle='#446699';ctx.font='12px Arial';ctx.fillText('12345678-5',83,y+(i===1?63:44));
      ctx.fillText('+56900000000',83,y+(i===1?83:64));
      ctx.fillText('Profesional de prueba',334,y+24);
      ctx.fillStyle='#0088ee';ctx.font='13px Arial';ctx.fillText(['Atendido','No asiste','Anulada'][i],503,y+24);
    }
    const reducida=document.createElement('canvas');
    reducida.width=514;reducida.height=191;
    reducida.getContext('2d').drawImage(c,0,0,514,191);
    const dt=new DataTransfer();
    dt.items.add(new File([await new Promise(ok=>reducida.toBlob(ok))],'sintetica.png',{type:'image/png'}));
    document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt}));
  });
  await page.waitForSelector('#revision:not([hidden])', {timeout:66000});
  const preview=()=>page.$$eval('#filas tbody tr',rows=>rows.map(row=>Object.fromEntries(
    [...row.querySelectorAll('[data-campo]')].map(c=>[c.dataset.campo,c.type==='checkbox'?c.checked:c.value]))));
  const lectura=await preview();
  assert.equal(lectura.length,3);
  assert.match(lectura[1].nombre,/Abril Luna Del Valle/i);
  assert.equal(lectura[1].hora,'09:15');
  assert.equal(lectura[1].estado,'No asiste');
  assert.deepEqual(lectura.map(c=>c.usar),[true,true,true]);
  // El texto pegado se suma a las filas en revisión.
  await page.evaluate(()=>{
    const dt=new DataTransfer();
    dt.setData('text/plain','08:00\tOmitir Prueba 12345678-5\n+56900000009\tAtendido\n09:15\tAbril Luna Del Valle 12345678-5\n+56900000000 - +56900000000\tNo asiste\n10:30\tEjemplo Dos\tAnulada');
    document.querySelector('#texto').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true}));
  });
  const sumadas=await preview();
  assert.equal(sumadas.length,6);
  assert.deepEqual(sumadas[4],{usar:true,hora:'09:15',nombre:'Abril Luna Del Valle',rut:'12345678-5',telefono:'+56900000000',estado:'No asiste'});
  assert.equal(sumadas[3].estado,'Atendido');
  // Las filas desmarcadas no se envían: las tres de la captura y la atendida.
  for(const box of (await page.$$('[data-campo=usar]')).slice(0,4))await box.click();
  assert.match(await page.$eval('#conteo',e=>e.textContent),/6 citas · 2 seleccionadas/);
  await shot('revision');
  assert.doesNotMatch(JSON.stringify(network),/Abril|Paciente Prueba|56900000000|image\/png|base64/);
  await page.click('#crear');
  const tarjetas=n=>page.waitForFunction(n=>document.querySelectorAll('.paciente').length===n&&!document.querySelector('#agenda').inert,{},n);
  await tarjetas(2);
  await page.click('#abrir-dia');
  await page.waitForSelector('#abrir-dia:enabled');
  await page.type('#buscar','12.345.678-5');
  assert.equal((await page.$$('.paciente')).length,1);
  assert.match(await page.$eval('#lista .contacto',e=>e.textContent),/12345678-5.*\+56900000000/);
  await page.$eval('#buscar',e=>{e.value='';e.dispatchEvent(new Event('input'));});
  assert.equal((await page.$$('.paciente')).length,2);
  // La encuesta se despliega dentro de la tarjeta del paciente.
  await page.click('.persona');
  assert.equal(await page.$eval('.persona',e=>e.getAttribute('aria-expanded')),'true');
  assert.ok(await page.$('.paciente .cuerpo #encuesta.en-tarjeta'));
  assert.equal(await page.$eval('[name=tipo]',e=>e.value),'nsp');
  assert.match(await page.$eval('[name=cita]',e=>e.value),new RegExp('^AG-'+proximo+'-TEST1-0915-[A-Z2-9]{6}$'));
  await shot('agenda');
  // Prestación: lista agrupada por la especialidad de la cita, que se vuelve a abrir completa aunque ya haya una elegida.
  const gruposPrestacion=()=>page.$$eval('#opciones-prestacion .combo-grupo',e=>e.map(x=>x.textContent));
  const opcionesPrestacion=()=>page.$$eval('#opciones-prestacion [role=option] span',e=>e.map(x=>x.textContent));
  const prestacionElegida=()=>page.$eval('[name=prestacion]',e=>e.value);
  assert.equal(await page.$eval('#prestacion-ayuda',e=>e.textContent),'6 de Cardiología y 4 para todas las especialidades.');
  await page.click('[name=prestacion]');
  assert.deepEqual(await gruposPrestacion(),['Cardiología','Todas las especialidades']);
  assert.deepEqual((await opcionesPrestacion()).slice(0,3),['Consulta cardiología','Ecocardiograma','Electrocardiograma']);
  assert.equal((await opcionesPrestacion()).length,10);
  assert.equal(await page.$eval('[name=prestacion]',e=>e.getAttribute('aria-expanded')),'true');
  await (await page.$$('#opciones-prestacion [role=option]'))[1].click();
  assert.equal(await prestacionElegida(),'Ecocardiograma');
  assert.equal(await page.$eval('#opciones-prestacion',e=>e.hidden),true);
  await page.click('.combo-abrir');
  assert.equal((await opcionesPrestacion()).length,10);
  assert.deepEqual(await page.$$eval('#opciones-prestacion [aria-selected=true] span',e=>e.map(x=>x.textContent)),['Ecocardiograma']);
  await shot('prestacion-lista');
  await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
  assert.equal(await prestacionElegida(),'Electrocardiograma');
  // Al escribir se filtra; Escape cierra.
  await page.$eval('[name=prestacion]',e=>{e.value='';});
  await page.type('[name=prestacion]','HOLTER');
  assert.deepEqual(await opcionesPrestacion(),['Holter de presión arterial','Holter de ritmo 24 h']);
  await page.keyboard.press('Escape');
  assert.equal(await page.$eval('#opciones-prestacion',e=>e.hidden),true);
  await page.$eval('[name=prestacion]',e=>{e.value='';e.dispatchEvent(new Event('input'));});
  // Prestación y valor en pesos, con separador de miles al escribir.
  await page.type('[name=prestacion]','Consulta cardiología');await page.type('[name=valor]','25000');
  assert.equal(await page.$eval('[name=valor]',e=>e.value),'25.000');
  // «Paciente reincidente» sin faltas previas en la agenda: aviso para revisar el motivo, sin bloquear.
  await page.click('[name=motivo][value=reincidente]');
  assert.equal(await page.$eval('#aviso-motivo',e=>e.hidden),false);
  await page.click('[value=agenda]');
  assert.equal(await page.$eval('#aviso-motivo',e=>e.hidden),true);
  await page.click('[value=si]');await page.click('#guardar');
  await page.waitForFunction(()=>document.querySelector('#mensaje').textContent.includes('guardada'));
  await page.waitForSelector('#registro > #encuesta:not(.en-tarjeta)');
  assert.match(await page.$eval('.hecha .marca',e=>e.textContent),/No asistió \(NSP\) ✓/);
  assert.equal(network.filter(r=>r.url.endsWith('/agenda/guardar')).length,1);
  assert.ok(network.find(r=>r.url.endsWith('/agenda/guardar')).payload.includes('Abril Luna'));
  assert.doesNotMatch(JSON.stringify(network),/Omitir Prueba|56900000009|image\/png|base64/);
  assert.deepEqual(network.filter(r=>!r.url.startsWith(origin+'/')).map(r=>r.url.slice(0,90)),[]);
  assert.doesNotMatch(JSON.stringify(network.filter(r=>!r.url.endsWith('/agenda/guardar'))),/Abril|Del Valle|000000|image\/png|base64/);
  assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
  // Ingreso individual y paciente repetido a la misma hora: ambos se agregan a la lista.
  await page.$eval('#nuevo [name=hora]',e=>e.value='11:45');
  await page.type('#nuevo [name=nombre]','Llegada De Prueba');
  // RUT chileno: guion automático antes del dígito verificador y validación módulo 11.
  await page.type('#nuevo [name=rut]','11.111.111-2');
  assert.equal(await page.$eval('#nuevo [name=rut]',e=>e.value),'11111111-2');
  assert.equal(await page.$eval('#rut-ayuda',e=>e.textContent),'El dígito verificador no corresponde.');
  await page.click('#agregar');
  assert.equal(await page.$eval('#nuevo [name=rut]',e=>e.validity.valid),false);
  assert.equal(sql.filter(q=>q.startsWith('with written')).length,2);
  await page.$eval('#nuevo [name=rut]',e=>{e.value='';});
  await page.type('#nuevo [name=rut]','111111111');
  assert.equal(await page.$eval('#nuevo [name=rut]',e=>e.value),'11111111-1');
  assert.equal(await page.$eval('#rut-ayuda',e=>e.textContent),'RUT válido ✓');
  // Teléfono: el prefijo +56 es fijo; un número pegado con +56 se normaliza.
  await page.type('#nuevo [name=telefono]','+56 9 0000 0001');
  assert.equal(await page.$eval('#nuevo [name=telefono]',e=>e.value),'9 0000 0001');
  await page.click('#agregar');
  await tarjetas(3);
  assert.match(await page.$eval('#mensaje',e=>e.textContent),/Llegada De Prueba quedó en la lista/);
  assert.match(network.filter(r=>r.url.endsWith('/agenda/guardar')).at(-1).payload,/"rut":"11111111-1","telefono":"\+56900000001","estado":"Reservada"/);
  assert.equal(await page.$eval('#rut-ayuda',e=>e.textContent),'');
  await page.evaluate(()=>{
    const dt=new DataTransfer();
    dt.setData('text/plain','09:15\tAbril Luna Del Valle 12345678-5\tNo asiste');
    document.querySelector('#texto').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true}));
  });
  assert.equal((await page.$$('#filas tr.repetida')).length,1);
  await page.click('#crear');
  await tarjetas(4);
  assert.equal((await page.$$eval('.persona strong',e=>e.filter(x=>x.textContent.includes('Abril Luna Del Valle')).length)),2);
  assert.equal((await page.$$('.hecha')).length,1);
  // El paciente repetido muestra su falta anterior y su encuesta suma un reincidente.
  assert.deepEqual(await page.$$eval('.reincide',e=>e.map(x=>x.textContent)),['↻ Reincidente · 1 falta previa']);
  await page.$$eval('.paciente',cards=>cards.find(c=>c.querySelector('.reincide')).querySelector('.persona').click());
  await page.waitForSelector('.cuerpo #encuesta');
  // Una prestación ya registrada propone su valor promedio.
  await page.type('[name=prestacion]','Consulta cardiología');
  await page.$eval('[name=prestacion]',e=>e.dispatchEvent(new Event('change',{bubbles:true})));
  assert.equal(await page.$eval('[name=valor]',e=>e.value),'25.000');
  await page.click('[value=reincidente]');await page.click('[value=no]');await page.click('#guardar');
  await page.waitForFunction(()=>document.querySelectorAll('.hecha').length===2&&document.querySelector('#mensaje').textContent.includes('guardada'));
  // Asistió: sin motivo ni recuperación del cupo, con prestación y valor.
  await page.$$eval('.persona',b=>b.find(x=>x.textContent.includes('Llegada De Prueba')).click());
  await page.waitForSelector('.cuerpo #encuesta');
  await page.select('[name=tipo]','asistio');
  assert.deepEqual(await page.evaluate(()=>['bloque-motivo','bloque-recuperacion'].map(id=>document.getElementById(id).hidden)),[true,true]);
  await page.type('[name=prestacion]','Control general');await page.type('[name=valor]','18000');
  await page.click('#guardar');
  await page.waitForFunction(()=>document.querySelectorAll('.hecha').length===3);
  assert.ok(await page.$$eval('.marca',m=>m.some(x=>x.textContent==='Asistió ✓')));
  // Si Supabase falla, «Asistió» avisa en la misma tarjeta con el código del error y el foco vuelve al botón.
  fallo={texto:'insert into public.appgrd_covadonga_encuestas',code:'XX000'};
  await page.$$eval('.paciente',c=>c.find(x=>x.querySelector('.persona').textContent.includes('Ejemplo Dos')).querySelector('.llego').click());
  await page.waitForSelector('.paciente .fallo');
  assert.equal(await page.$eval('.paciente .fallo',e=>e.textContent),'No se guardó «Asistió». No se pudo confirmar la operación en Supabase (código encuestas XX000). Actualiza los indicadores antes de reintentar.');
  assert.match(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),/^Marcar que asistió: Ejemplo Dos, 10:30$/);
  assert.deepEqual([fallo,(await page.$$('.hecha')).length],[null,3]);
  await shot('asistio-fallo');
  // Las dos citas de Abril Luna quedan como reincidentes; Asistió no suma faltas.
  assert.deepEqual(await page.$$eval('.paciente',c=>c.filter(x=>x.querySelector('.reincide')).map(x=>x.querySelector('strong').textContent.includes('Abril Luna'))),[true,true]);
  await page.click('nav [data-go=indicadores]');
  assert.match(await page.$eval('#pareto',e=>e.textContent),/Cambio de agenda/);
  assert.match(await page.$eval('#resumen',e=>e.textContent),/Pacientes reincidentes1100,0 % de 1 pacientes con faltas/);
  // Las faltas y, debajo, todas las encuestas registradas (también las de «Asistió»), y el valor no percibido.
  const resumen=await page.$eval('#resumen',e=>e.innerText);
  assert.match(resumen,/Faltas registradas\s*\d+\s*De \d+ encuestas · \d+ «Asistió»/);
  assert.match(resumen,/Valor no percibido\s*≈?\s?\$[\d.]+/);
  assert.deepEqual(await page.$$eval('#por-especialidad th',t=>t.map(x=>x.textContent)),['Grupo','NSP','Anulaciones','Total','Valor no percibido','Distribución']);
  await shot('indicadores');
  // Al recargar, la pestaña no conserva pacientes: vuelve a consultar el día de hoy.
  await page.reload();
  await page.waitForSelector('#estado.equipo');
  await page.waitForSelector('#guardar:enabled');
  assert.doesNotMatch(await page.$eval('body',el=>el.textContent),/Abril Luna|56900000000/);
  await page.click('nav [data-go=indicadores]');
  await page.select('#tipo','anticipada');
  assert.match(await page.$eval('#pareto',e=>e.textContent),/Sin registros/);
  // Consolidado mensual automático: 4 citas cargadas y 2 faltas en el mes siguiente.
  await page.click('nav [data-go=consolidado]');
  assert.equal(await page.$eval('#titulo',e=>e.textContent),'Consolidado mensual');
  assert.equal(await page.$eval('#mes-consolidado',e=>e.value),proximo.slice(0,7));
  const kpis=await page.$eval('#kpis',e=>e.innerText);
  for(const texto of [/Tasa combinada\s*50,0 %/,/Sobre la meta de 12\s%/,/Citas agendadas\s*4/,/2 atendidas: 1 con «Asistió» y 1 sin encuesta/,/Cupos perdidos\s*1/,/Reincidencia\s*100,0 %/,/Valor no percibido\s*\$25\.000\s*Valor registrado en las encuestas/,/Atenciones registradas\s*1/,/\$18\.000/,/Motivo principal\s*(Cambio de agenda|Paciente reincidente)/])
    assert.match(kpis,texto);
  assert.ok((await page.$$('#hallazgos li')).length>=3);
  // La categoría viene de Configuración; una prestación escrita a mano queda sin categoría.
  assert.match(await page.$eval('#prestaciones-mes',e=>e.textContent),/Consulta cardiología Consulta02\$0\$25\.000Control general Sin categoría10\$18\.000\$0/);
  assert.match(await page.$eval('#categorias-mes',e=>e.textContent),/Consulta02\$0\$25\.000Sin categoría10\$18\.000\$0/);
  // Cada tabla termina en un total igual a las tarjetas; sin profesional, las encuestas quedan en su propia fila.
  for(const id of ['#prestaciones-mes','#categorias-mes','#profesionales-mes'])
    assert.equal(await page.$eval(id+' tfoot',e=>e.textContent),'Total12$18.000$25.000',id);
  assert.match(await page.$eval('#profesionales-mes tbody',e=>e.textContent),/^Sin profesional12\$18\.000\$25\.000$/);
  // Motivos y pacientes del mes: un desplegable por motivo (el primero abierto) con el paciente, su cita y sus faltas previas.
  await page.waitForSelector('#motivos-mes details.motivo');
  assert.deepEqual(await page.$$eval('#motivos-mes details.motivo',d=>d.map(x=>x.open)),[true,false]);
  assert.match(await page.$eval('#motivos-mes .resumen-motivos',e=>e.textContent),/^2 faltas en 2 motivos; todas son de pacientes con faltas previas\. \$25\.000 no percibido\.$/);
  const filasMotivo=await page.$$eval('#motivos-mes tbody tr',t=>t.map(r=>[...r.cells].map(c=>c.dataset.l)));
  assert.deepEqual(filasMotivo[0],['Paciente','Cita','Atención','Estado','Cupo','Valor',null]);
  for(const texto of await page.$$eval('#motivos-mes tbody tr td:first-child',t=>t.map(x=>x.textContent)))
    assert.equal(texto,'Abril Luna Del Valle↻ 1 falta previa');
  assert.match(await page.$eval('#motivos-mes details[open] button.abrir',e=>e.getAttribute('aria-label')),/^Abrir la cita de Abril Luna Del Valle, \S+ \d+ \S+ 09:15$/);
  assert.deepEqual(await page.$$eval('#motivos-mes tbody td[data-l=Cupo]',t=>t.map(x=>x.textContent).sort()),['✓ Se ocupó','✕ No se ocupó']);
  assert.equal((await page.$$('#tendencia .columna.actual')).length,1);
  await page.$eval('#tendencia .mes',e=>e.focus());
  assert.match(await page.$eval('#tendencia .tooltip:not([hidden])',e=>e.textContent),/50,0 %.*2 faltas de 4 citas/);
  assert.match(await page.$eval('#evolucion',e=>e.textContent),/50,0 %/);
  await shot('consolidado');
  // Skeletons mientras se espera a Supabase: panel y lista del día.
  let soltar=pausar("'panel',public.appgrd_covadonga_panel()");
  await page.click('#actualizar-consolidado');
  await page.waitForSelector('#consolidado[aria-busy=true] #kpis .esq-tile');
  assert.ok(await page.$('#tendencia .esq-grafico'));
  await shot('skeleton');
  soltar();
  await page.waitForSelector('#kpis .kpis');
  assert.equal(await page.$('#consolidado[aria-busy]'),null);
  await page.click('nav [data-go=agenda]');
  await page.waitForSelector('#guardar:enabled');
  soltar=pausar("'dia',coalesce");
  await page.$eval('#dia',(e,v)=>{e.value=v;e.dispatchEvent(new Event('change'));},proximo);
  await page.waitForSelector('#lista[aria-busy=true] .esq-tarjeta');
  soltar();
  await tarjetas(4);
  assert.equal(await page.$('#lista .esq-tarjeta'),null);
  // Configuración: prestaciones base por categoría y sin valor; se editan, crean y eliminan.
  await page.click('nav [data-go=configuracion]');
  assert.equal(await page.$eval('#titulo',e=>e.textContent),'Configuración');
  const resumenCfg=()=>page.$eval('#cfg-prestaciones [data-resumen]',e=>e.textContent);
  assert.equal(await resumenCfg(),'45 prestaciones · 21 consultas · 9 procedimientos · 15 exámenes · 45 sin valor');
  const accion=(seccion,texto)=>page.$eval(`#cfg-${seccion} [aria-label="${texto}"]`,b=>b.click());
  const listo=texto=>page.waitForFunction(t=>document.querySelector('#mensaje').textContent.includes(t)&&!document.querySelector('#actualizar').disabled,{},texto);
  const elegirTexto=(sel,texto)=>page.$eval(sel,(s,t)=>{s.value=[...s.options].find(o=>o.text===t).value;s.dispatchEvent(new Event('change',{bubbles:true}));},texto);
  await accion('prestaciones','Editar Consulta cardiología');
  assert.equal(await page.$eval('#cfg-prestaciones [data-titulo]',e=>e.textContent),'Editar prestación');
  const valorCfg='#cfg-prestaciones [name=valor]';
  await page.$eval(valorCfg,e=>{e.value='';});
  await page.type(valorCfg,'30000');
  assert.equal(await page.$eval(valorCfg,e=>e.value),'30.000');
  await page.click('#cfg-prestaciones [data-guardar]');
  await listo('Consulta cardiología quedó actualizada');
  assert.equal(await page.$eval('#cfg-prestaciones [data-titulo]',e=>e.textContent),'Nueva prestación');
  const enLinea=n=>`#cfg-prestaciones [aria-label="Valor de ${n} en pesos"]`;
  assert.equal(await page.$eval(enLinea('Consulta cardiología'),e=>e.value),'30.000');
  // Valor en la misma lista con autoguardado. Mientras se guarda una fila se escribe en otra sin perder lo escrito.
  const estadoLinea=(n,t)=>page.waitForFunction((s,t)=>document.querySelector(s)?.closest('td').querySelector('.estado-valor').textContent===t,{},enLinea(n),t);
  const guardadosValor=()=>network.filter(r=>r.url.endsWith('/catalogo/guardar')).map(r=>JSON.parse(r.payload)).filter(p=>p.tabla==='prestaciones');
  const antes=guardadosValor().length;
  const soltarValor=pausar('null::public.appgrd_covadonga_prestaciones');
  await page.click(enLinea('Ecocardiograma'));
  await page.keyboard.type('45000');
  assert.equal(await page.$eval(enLinea('Ecocardiograma'),e=>e.value),'45.000');
  await estadoLinea('Ecocardiograma','Guardando…');
  await page.click(enLinea('Electrocardiograma'));
  await page.keyboard.type('12000');
  soltarValor();
  await estadoLinea('Ecocardiograma','✓ Guardado');
  // La lista se redibujó con el primer guardado: lo escrito en la otra fila y el foco siguen ahí.
  assert.deepEqual(await page.$eval(enLinea('Electrocardiograma'),e=>[e.value,document.activeElement===e]),['12.000',true]);
  await page.waitForFunction(()=>document.querySelector('#cfg-prestaciones [data-resumen]').textContent.endsWith('42 sin valor'));
  assert.deepEqual(guardadosValor().slice(antes).map(p=>[p.nombre,p.valor,p.categoria]),[['Ecocardiograma',45000,'examen'],['Electrocardiograma',12000,'examen']]);
  // Enter pasa a la fila siguiente; Escape descarta lo escrito sin guardar.
  await page.focus(enLinea('Electrocardiograma'));
  await page.keyboard.press('Enter');
  const siguiente=await page.evaluate(()=>document.activeElement.getAttribute('aria-label'));
  assert.match(siguiente,/^Valor de .+ en pesos$/);assert.notEqual(siguiente,'Valor de Electrocardiograma en pesos');
  await page.keyboard.type('999');
  assert.equal(await page.evaluate(()=>document.activeElement.closest('td').querySelector('.estado-valor').textContent),'Sin guardar');
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(()=>[document.activeElement.value,document.activeElement.closest('td').querySelector('.estado-valor').textContent]),['','']);
  await new Promise(r=>setTimeout(r,1200));
  assert.equal(guardadosValor().length,antes+2);
  await page.click('#tab-especialidades');
  assert.equal(await page.$eval('#cfg-prestaciones',e=>e.hidden),true);
  await page.type('#cfg-especialidades [name=nombre]','Broncopulmonar');
  await page.click('#cfg-especialidades [data-guardar]');
  await listo('Broncopulmonar quedó agregada');
  await page.type('#cfg-especialidades [name=nombre]','broncopulmonar');
  await page.click('#cfg-especialidades [data-guardar]');
  await listo('Ya existe un registro con ese nombre.');
  assert.equal(await page.$eval('#mensaje',e=>e.className),'error');
  await page.click('#cfg-especialidades [type=reset]');
  // Las pestañas también se recorren con las flechas del teclado.
  await page.focus('#tab-especialidades');await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'tab-profesionales');
  await page.type('#cfg-profesionales [name=nombre]','Dra. Ana Ejemplo');
  await elegirTexto('#cfg-profesionales [name=especialidad_id]','Cardiología');
  await page.click('#cfg-profesionales [data-guardar]');
  await listo('Dra. Ana Ejemplo quedó agregado');
  await page.click('#tab-prestaciones');
  await page.type('#cfg-prestaciones [name=nombre]','Test de marcha');
  await page.select('#cfg-prestaciones [name=categoria]','examen');
  await elegirTexto('#cfg-prestaciones [name=especialidad_id]','Broncopulmonar');
  await page.type(valorCfg,'35000');
  await page.click('#cfg-prestaciones [data-guardar]');
  await listo('Test de marcha quedó agregada');
  assert.equal(await resumenCfg(),'46 prestaciones · 21 consultas · 9 procedimientos · 16 exámenes · 42 sin valor');
  await page.select('#cfg-prestaciones [data-filtro=categoria]','examen');
  assert.equal((await page.$$('#cfg-prestaciones tbody tr')).length,16);
  await shot('configuracion');
  await page.type('#cfg-prestaciones [data-filtro=q]','marcha');
  assert.equal((await page.$$('#cfg-prestaciones tbody tr')).length,1);
  // Una especialidad con prestaciones no se elimina; la prestación sí.
  await page.click('#tab-especialidades');
  await accion('especialidades','Eliminar Broncopulmonar');
  await listo('tiene profesionales o prestaciones asociadas');
  await page.click('#tab-prestaciones');
  await accion('prestaciones','Eliminar Test de marcha');
  await listo('Se eliminó «Test de marcha».');
  assert.equal(await resumenCfg(),'45 prestaciones · 21 consultas · 9 procedimientos · 15 exámenes · 42 sin valor');
  // Preguntas de la encuesta: la encuesta completa en orden; las adicionales se crean, ordenan, editan y eliminan.
  await page.click('#tab-preguntas');
  const pq='#cfg-preguntas', resumenPreguntas=()=>page.$eval(pq+' [data-resumen]',e=>e.textContent);
  const titulosPreguntas=sel=>page.$$eval(pq+' '+sel+' .pregunta-titulo strong',e=>e.map(x=>x.textContent));
  assert.equal(await resumenPreguntas(),'7 preguntas · 0 adicionales');
  assert.deepEqual(await titulosPreguntas('li.pregunta'),['Estado final','Edad en años','Especialidad','Profesional','Prestación y valor','¿Se recuperó el cupo?','Motivo principal']);
  assert.match(await page.$eval(pq+' [data-lista]',e=>e.textContent),/Aún no hay preguntas adicionales/);
  // Sí o no, opcional y en todas las encuestas: sin editor de opciones.
  await page.type(pq+' [name=nombre]','¿Se envió recordatorio?');
  await page.select(pq+' [name=tipo]','si_no');
  await page.click(pq+' [name=obligatoria]');
  assert.equal(await page.$eval(pq+' [data-opciones]',e=>e.hidden),true);
  await page.click(pq+' [data-guardar]');
  await listo('«¿Se envió recordatorio?» quedó agregada a la encuesta.');
  // Selección única: opciones que se agregan, se quitan y se reordenan; con dos opciones no se quita más.
  await page.type(pq+' [name=nombre]','Medio de contacto');
  await page.select(pq+' [name=aplica]','inasistencia');
  assert.equal((await page.$$(pq+' li.opcion')).length,2);
  await page.type(pq+' [aria-label="Opción 1"]','Llamada');
  await page.type(pq+' [aria-label="Opción 2"]','Correo');
  await page.click(pq+' [data-agregar-opcion]');
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Opción 3');
  await page.keyboard.type('WhatsApp');
  await page.click(pq+' [aria-label="Quitar opción 2"]');
  await page.click(pq+' [aria-label="Subir opción 2"]');
  assert.deepEqual(await page.$$eval(pq+' [name=op-nombre]',e=>e.map(x=>x.value)),['WhatsApp','Llamada']);
  assert.deepEqual(await page.$$eval(pq+' [data-op=quitar]',e=>e.map(x=>x.disabled)),[true,true]);
  await page.click(pq+' [data-guardar]');
  await listo('«Medio de contacto» quedó agregada a la encuesta.');
  assert.equal(await resumenPreguntas(),'9 preguntas · 2 adicionales');
  await accion('preguntas','Subir Medio de contacto');
  await listo('Orden de la encuesta actualizado.');
  assert.deepEqual(await titulosPreguntas('li.adicional'),['Medio de contacto','¿Se envió recordatorio?']);
  // Motivo base: tipo y destino fijos; las opciones protegidas no se quitan; una opción nueva lleva su acción sugerida.
  await accion('preguntas','Editar Motivo principal');
  assert.equal(await page.$eval(pq+' [data-titulo]',e=>e.textContent),'Editar pregunta');
  assert.deepEqual(await page.$$eval(pq+' [name=tipo],'+pq+' [name=aplica],'+pq+' [name=activo]',e=>e.map(x=>x.disabled)),[true,true,true]);
  assert.deepEqual(await page.$$eval(pq+' li.opcion',li=>li.filter(x=>x.querySelector('.etiqueta.base')).map(x=>[x.dataset.codigo,!!x.querySelector('[data-op=quitar]')])),
    [['contacto',false],['no_contesta',false],['confirmo',false],['otro',false],['rechaza',false]]);
  await page.click(pq+' [data-agregar-opcion]');
  await page.keyboard.type('Clima');
  await page.type(pq+' [aria-label="Acción sugerida de la opción 11"]','Reagenda con anticipación los días de lluvia.');
  await page.click(pq+' [data-guardar]');
  await listo('«Motivo principal» quedó actualizada.');
  assert.match(await page.$eval(pq+' [data-lista]',e=>e.textContent),/Clima/);
  await shot('preguntas');
  // Sin respuestas se elimina; queda la pregunta que se responderá en la tarjeta.
  await accion('preguntas','Eliminar Medio de contacto');
  await listo('Se eliminó «Medio de contacto».');
  assert.equal(await resumenPreguntas(),'8 preguntas · 1 adicional');
  // Encuestas registradas del mes: día, hora y nombre, sin RUT ni teléfono.
  await page.click('#tab-registros');
  await page.waitForFunction(()=>document.querySelectorAll('#cfg-registros tbody tr').length===3);
  assert.equal(await page.$eval('#cfg-registros [data-mes]',e=>e.value),proximo.slice(0,7));
  assert.match(await page.$eval('#cfg-registros [data-resumen]',e=>e.textContent),/^3 encuestas en /);
  assert.doesNotMatch(await page.$eval('#cfg-registros [data-lista]',e=>e.textContent),/12345678-5|56900000000/);
  await page.type('#cfg-registros [data-filtro=q]','llegada');
  assert.equal((await page.$$('#cfg-registros tbody tr')).length,1);
  await shot('registros');
  // Abrir en agenda: la tarjeta queda desplegada con la encuesta lista para corregir.
  await accion('registros','Abrir en agenda Llegada De Prueba');
  await page.waitForSelector('.cuerpo #encuesta.en-tarjeta');
  assert.equal(await page.$eval('#titulo',e=>e.textContent),'Agenda del día');
  assert.deepEqual(await page.evaluate(()=>['tipo','prestacion','valor'].map(k=>document.querySelector(`#encuesta [name=${k}]`).value)),['asistio','Control general','18.000']);
  assert.equal(await page.$eval('#guardar',e=>e.textContent),'Guardar cambios →');
  // El profesional se elige entre los de la especialidad de la cita.
  assert.deepEqual(await page.$$eval('[name=profesional] option',o=>o.map(x=>x.value)),['','Dra. Ana Ejemplo']);
  await page.select('[name=profesional]','Dra. Ana Ejemplo');
  // La pregunta adicional aparece en la tarjeta como paso 2 cuando asistió, después de la prestación.
  assert.deepEqual(await page.$$eval('#encuesta fieldset.adicional legend',e=>e.map(x=>x.textContent)),['¿Se envió recordatorio?']);
  assert.equal(await page.$eval('#paso-adicionales',e=>e.textContent),'2');
  await page.click('#encuesta fieldset.adicional [value=si]');
  await shot('editar-encuesta');
  await page.click('#guardar');
  await page.waitForFunction(()=>document.querySelector('#mensaje').textContent.includes('Cambios guardados'));
  await page.waitForSelector('#registro > #encuesta:not(.en-tarjeta)');
  const llegada=()=>page.$$eval('.paciente',c=>c.find(x=>x.textContent.includes('Llegada De Prueba')).querySelector('.cuerpo').textContent);
  assert.match(await llegada(),/Estado final: Asistió · Profesional: Dra\. Ana Ejemplo · Prestación: Control general \(\$18\.000\) · Se envió recordatorio: Sí/);
  // Consolidado: la respuesta se cruza con las faltas del mes.
  await page.click('nav [data-go=consolidado]');
  await page.waitForFunction(()=>document.querySelector('#respuestas-mes').textContent.includes('Se envió recordatorio'));
  assert.match(await page.$eval('#respuestas-mes',e=>e.textContent),/¿Se envió recordatorio\?1 respuesta · En todas las encuestas.*Sí\s*10\s*0,0 %/);
  assert.equal(await page.$eval('#respuestas-mes .barra .resto',e=>e.style.width),'100%');
  await page.$eval('#respuestas-mes',e=>e.scrollIntoView());
  await page.screenshot({path:'test-results/covadonga-consolidado-preguntas.png'});
  await page.click('nav [data-go=agenda]');
  await page.waitForSelector('#guardar:enabled');
  // Eliminar desde la tarjeta: la cita vuelve a quedar sin encuesta.
  await page.$$eval('.paciente',c=>c.find(x=>x.textContent.includes('Llegada De Prueba')).querySelector('.peligro').click());
  await page.waitForFunction(()=>document.querySelector('#mensaje').textContent.includes('Encuesta eliminada'));
  assert.equal((await page.$$('.hecha')).length,2);
  await page.setViewport({width:375,height:810});
  for(const v of ['indicadores','agenda','consolidado','configuracion']){
    await page.click('nav [data-go='+v+']');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375,v);
    if(v==='consolidado')await shot('movil');
  }
  await page.click('#tab-preguntas');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375,'preguntas');
  await shot('movil-preguntas');
  await page.click('#tab-prestaciones');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375,'prestaciones');
  await page.$eval('#cfg-prestaciones [data-filtro=q]',e=>{e.value='';e.dispatchEvent(new Event('input'));});
  assert.equal(await page.$eval('#cfg-prestaciones tbody td',e=>getComputedStyle(e,'::before').content),'"Prestación"');
  await page.click('nav [data-go=agenda]');
  await page.$eval('#nuevo [name=hora]',e=>e.value='12:10');
  await page.type('#nuevo [name=nombre]','Ejemplo Movil');
  await page.click('#agregar');
  await page.waitForFunction(()=>[...document.querySelectorAll('.persona')].some(b=>b.textContent.includes('Ejemplo Movil')));
  await page.$$eval('.persona',b=>b.find(x=>x.textContent.includes('Ejemplo Movil')).click());
  await page.waitForSelector('.cuerpo #encuesta');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375,'tarjeta desplegada');
  await shot('movil-agenda');
  // En el celular el botón «Asistió» baja a su propia línea y el nombre conserva el ancho de la tarjeta.
  assert.ok(await page.$$eval('.cabeza:has(.llego) .persona',e=>e.length>0&&e.every(x=>x.getBoundingClientRect().width>300)));
  assert.equal(sql.filter(q=>q.startsWith('with written')).length,7);
  // «Asistió» de un clic con la tarjeta desplegada: usa lo elegido en ella. Sin especialidad, la lista muestra
  // todas agrupadas y la prestación elegida fija su especialidad.
  await page.select('#encuesta [name=especialidad]','Sin dato');
  assert.equal(await page.$eval('#prestacion-ayuda',e=>e.textContent),'');
  await page.click('#encuesta .combo-abrir');
  const todos=await gruposPrestacion();
  assert.deepEqual([todos.includes('Kinesiología'),todos.at(-1),todos.length>10],[true,'Todas las especialidades',true]);
  const opcion=await page.$$eval('#opciones-prestacion [role=option] span',e=>e.findIndex(x=>x.textContent==='Sesión de kinesiología'));
  await (await page.$$('#opciones-prestacion [role=option]'))[opcion].click();
  assert.equal(await page.$eval('#encuesta [name=especialidad]',e=>e.value),'Kinesiología');
  const tarjetaDe=(nombre,sel)=>page.$$eval('.paciente',(c,n,q)=>{const t=c.find(x=>x.querySelector('.persona').textContent.includes(n));return q?t.querySelector(q)?.textContent??null:t.className;},nombre,sel);
  const llego=nombre=>page.$$eval('.paciente',(c,n)=>c.find(x=>x.querySelector('.persona').textContent.includes(n)).querySelector('.llego').click(),nombre);
  // La pregunta obligatoria detiene el guardado hasta responderla.
  await llego('Ejemplo Movil');
  assert.equal(await page.$eval('[name=tipo]',e=>e.value),'asistio');
  assert.equal(await page.$eval('#encuesta fieldset.adicional input',e=>e.validity.valueMissing),true);
  assert.equal(await tarjetaDe('Ejemplo Movil'),'paciente');
  await page.click('#encuesta fieldset.adicional [value=no]');
  await llego('Ejemplo Movil');
  await page.waitForFunction(()=>document.querySelector('#mensaje').textContent.includes('Encuesta guardada'));
  assert.match(await tarjetaDe('Ejemplo Movil','.cuerpo'),/Estado final: Asistió · Prestación: Sesión de kinesiología · Se envió recordatorio: No\./);
  assert.equal(await tarjetaDe('Ejemplo Movil','.llego'),null);
  // Con la tarjeta cerrada y una pregunta obligatoria: se despliega con «Asistió» elegido y el foco en la pregunta.
  await llego('Ejemplo Dos');
  await page.waitForSelector('.cuerpo #encuesta.en-tarjeta');
  assert.equal(await page.$eval('#mensaje',e=>e.textContent),'Responde «¿Se envió recordatorio?». Complétala en la tarjeta y guarda.');
  assert.equal(await page.$eval('[name=tipo]',e=>e.value),'asistio');
  assert.equal(await page.evaluate(()=>!!document.activeElement.closest('fieldset.adicional')),true);
  await page.click('#encuesta fieldset.adicional [value=si]');await page.click('#guardar');
  await page.waitForFunction(()=>[...document.querySelectorAll('.paciente')].find(x=>x.textContent.includes('Ejemplo Dos')).classList.contains('hecha'));
  assert.equal(await tarjetaDe('Ejemplo Dos','.marca'),'Asistió ✓');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375,'asistió en el celular');
  await shot('movil-asistio');
  // Sin configuración de Supabase: aviso de conexión pendiente y modo de prueba.
  const local=await startServer(0,{env:{},usageFile:null});
  t.after(()=>new Promise(done=>local.close(done)));
  await page.goto('http://127.0.0.1:'+local.address().port+'/manual/covadonga/index.html');
  await page.waitForSelector('#demo:enabled');
  assert.equal(await page.$eval('#acceso-titulo',e=>e.textContent),'Conexión pendiente');
  assert.equal(await page.$eval('#reconectar',e=>e.hidden),true);
  await page.click('#demo');
  assert.equal(await page.$eval('#estado',e=>e.textContent),'Prueba local');
  assert.equal(await page.$eval('#salir',e=>e.hidden),false);
  // En prueba el guardado es inmediato: un clic en otra fila justo cuando se guarda la anterior no pierde el foco.
  await page.click('nav [data-go=configuracion]');
  await page.click(enLinea('Holter de ritmo 24 h'));
  await page.keyboard.type('5000');
  await page.click(enLinea('Holter de presión arterial'));
  await page.keyboard.type('7000');
  assert.deepEqual(await page.$eval(enLinea('Holter de ritmo 24 h'),e=>[e.value,e.closest('td').querySelector('.estado-valor').textContent]),['5.000','✓ Guardado']);
  assert.deepEqual(await page.$eval(enLinea('Holter de presión arterial'),e=>[e.value,document.activeElement===e]),['7.000',true]);
  // Modo de prueba: Pareto con línea acumulada y preguntas adicionales de ejemplo en el consolidado.
  await page.setViewport({width:1390,height:1000});
  await page.click('nav [data-go=indicadores]');
  await page.waitForSelector('#pareto .grafico-pareto polyline.acumulado');
  assert.ok((await page.$$('#pareto .columna')).length>=5);
  await page.$eval('#pareto .mes',e=>e.focus());
  assert.match(await page.$eval('#pareto .tooltip:not([hidden])',e=>e.textContent),/%/);
  await shot('demo-indicadores');
  await page.click('nav [data-go=consolidado]');
  await page.waitForSelector('#respuestas-mes .respuesta .barra');
  assert.equal((await page.$$('#respuestas-mes .respuesta')).length,3);
  assert.equal((await page.$$('#respuestas-mes .metrics.mini > div')).length,3);
  await page.$eval('#respuestas-mes',e=>e.scrollIntoView());
  await page.screenshot({path:'test-results/covadonga-demo-preguntas.png'});
  // «Asistió» de un clic con la tarjeta cerrada: sin preguntas obligatorias se guarda de inmediato.
  await page.click('nav [data-go=agenda]');
  await page.$eval('#nuevo [name=hora]',e=>e.value='08:30');
  await page.type('#nuevo [name=nombre]','Prueba Rapida');
  await page.click('#agregar');
  await page.waitForFunction(()=>[...document.querySelectorAll('.persona')].some(b=>b.textContent.includes('Prueba Rapida')));
  assert.equal(await page.$$eval('.paciente',c=>c.find(x=>x.textContent.includes('Prueba Rapida')).querySelector('.llego').getAttribute('aria-label')),'Marcar que asistió: Prueba Rapida, 08:30');
  await shot('demo-agenda');
  await page.$$eval('.paciente',c=>c.find(x=>x.textContent.includes('Prueba Rapida')).querySelector('.llego').click());
  await page.waitForFunction(()=>document.querySelector('#mensaje').textContent.startsWith('Prueba Rapida quedó como «Asistió».'));
  assert.equal(await page.$$eval('.paciente',c=>c.find(x=>x.textContent.includes('Prueba Rapida')).querySelector('.marca').textContent),'Asistió ✓');
  assert.equal(await page.evaluate(()=>document.activeElement.textContent.includes('Prueba Rapida')),true);
  // App publicada (respuestas simuladas): pide la clave, avisa si es incorrecta, entra y cierra sesión.
  const publicada=await browser.newPage();
  publicada.setDefaultTimeout(12000);
  publicada.on('pageerror',e=>errors.push(e.message));
  await publicada.setViewport({width:1390,height:900});
  await publicada.setRequestInterception(true);
  let sesionActiva=false;const pedidas=[];
  publicada.on('request',r=>{
    const ruta=new URL(r.url()).pathname;
    if(!ruta.startsWith('/api/covadonga/'))return r.continue();
    pedidas.push(ruta);
    const responder=(status,body)=>r.respond({status,contentType:'application/json',body:JSON.stringify(body)});
    if(ruta.endsWith('/entrar')){sesionActiva=JSON.parse(r.postData()).clave==='clave de prueba 2027';
      return sesionActiva?responder(200,{ok:true}):responder(401,{error:'La clave no es correcta.',code:'LOGIN'});}
    if(ruta.endsWith('/salir')){sesionActiva=false;return responder(200,{ok:true});}
    if(!sesionActiva)return responder(401,{error:'Ingresa con la clave de recepción.',code:'LOGIN'});
    if(ruta.endsWith('/panel'))return responder(200,{encuestas:[],meses:[],citas:[],reincidencia:[]});
    if(ruta.endsWith('/agenda/dia'))return responder(200,[]);
    return responder(404,{error:'Operación no disponible.'});
  });
  await publicada.goto('http://127.0.0.1:'+local.address().port+'/manual/covadonga/index.html');
  await publicada.waitForSelector('#ingreso:not([hidden])');
  assert.equal(await publicada.$eval('#acceso-titulo',e=>e.textContent),'Ingresa a Covadonga');
  assert.equal(await publicada.evaluate(()=>document.activeElement.name),'clave');
  await publicada.screenshot({path:'test-results/covadonga-ingreso.png'});
  await publicada.type('#ingreso [name=clave]','clave equivocada 1');
  await publicada.click('#ingreso button');
  await publicada.waitForFunction(()=>document.querySelector('#mensaje').textContent==='La clave no es correcta.');
  await publicada.$eval('#ingreso [name=clave]',e=>e.value='');
  await publicada.type('#ingreso [name=clave]','clave de prueba 2027');
  await publicada.click('#ingreso button');
  await publicada.waitForSelector('#estado.equipo');
  assert.deepEqual(await publicada.evaluate(()=>['acceso','ingreso','salir'].map(id=>document.getElementById(id).hidden)),[true,true,false]);
  assert.equal(await publicada.$eval('#ingreso [name=clave]',e=>e.value),'');
  await publicada.click('#salir');
  await publicada.waitForSelector('#ingreso:not([hidden])');
  assert.ok(pedidas.includes('/api/covadonga/salir'));
  assert.equal(await publicada.$eval('#estado',e=>e.className),'');
  assert.deepEqual(errors,[]);
});
