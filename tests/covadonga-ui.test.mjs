import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { PGlite } from '@electric-sql/pglite';
import { mkdirSync, existsSync, readFileSync } from 'node:fs';
import { startServer } from '../server.mjs';

const equipo={APPGRD_DB_PROJECT:'appcmst',APPGRD_DB_PREFIX:'appgrd_',APPGRD_DB_REF:'a'.repeat(20),
 COVADONGA_CITA_KEY:'b'.repeat(64),COVADONGA_DB:'cli'};
test('Recepción revisa capturas y texto localmente, conserva contactos elegidos y registra una encuesta', {timeout:95000},async t=>{
  const sql=[], network=[], errors=[];
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  for(const file of ['001_encuesta','002_agenda'])await db.exec(readFileSync('supabase/covadonga/'+file+'.sql','utf8'));
  const server=await startServer(0,{env:equipo,usageFile:null,covadongaQuery:async(_,statement)=>{
    sql.push(statement);
    return (await db.query(statement)).rows[0].result;
  }});
  t.after(()=>new Promise(done=>server.close(done)));
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--disable-gpu']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(12000);
  const origin='http://127.0.0.1:'+server.address().port;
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
  assert.equal(await page.$('#login,[type=password]'),null);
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
  await page.click('nav [data-go=registro]');
  await shot('encuesta');
  await page.click('nav [data-go=agenda]');
  await page.$eval('#box',e=>e.value='TEST1');
  await page.$eval('#dia',e=>e.value='2027-02-01');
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
  assert.match(await page.$eval('[name=cita]',e=>e.value),/^AG-2027-02-01-TEST1-0915-[A-Z2-9]{6}$/);
  await shot('agenda');
  await page.click('[value=agenda]');await page.click('[value=si]');await page.click('#guardar');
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
  await page.click('#agregar');
  await tarjetas(3);
  assert.match(await page.$eval('#mensaje',e=>e.textContent),/Llegada De Prueba quedó en la lista/);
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
  await page.click('nav [data-go=indicadores]');
  assert.match(await page.$eval('#pareto',e=>e.textContent),/Cambio de agenda/);
  await shot('indicadores');
  // Al recargar, la pestaña no conserva pacientes: vuelve a consultar el día de hoy.
  await page.reload();
  await page.waitForSelector('#estado.equipo');
  await page.waitForSelector('#guardar:enabled');
  assert.doesNotMatch(await page.$eval('body',el=>el.textContent),/Abril Luna|56900000000/);
  await page.click('nav [data-go=indicadores]');
  await page.select('#tipo','anticipada');
  assert.match(await page.$eval('#pareto',e=>e.textContent),/Sin registros/);
  await page.click('nav [data-go=medilink]');
  await page.$eval('#cierre [name=mes]',e=>{e.value='2027-06';e.dispatchEvent(new Event('change'));});
  for(const k of ['atendidas','nsp','anuladas'])await page.type('#cierre [name='+k+']','10');
  await page.click('#mensual');
  await page.waitForFunction(()=>document.querySelector('#historico').textContent.includes('66,67'));
  await page.setViewport({width:375,height:810});
  for(const v of ['indicadores','agenda','registro','medilink']){
    await page.click('nav [data-go='+v+']');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375,v);
    if(v==='registro')await shot('movil');
  }
  await page.click('nav [data-go=agenda]');
  await page.$eval('#nuevo [name=hora]',e=>e.value='12:10');
  await page.type('#nuevo [name=nombre]','Ejemplo Movil');
  await page.click('#agregar');
  await page.waitForSelector('.persona');
  await page.click('.persona');
  await page.waitForSelector('.cuerpo #encuesta');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375,'tarjeta desplegada');
  await shot('movil-agenda');
  assert.equal(sql.filter(q=>q.startsWith('with written')).length,6);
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
  assert.deepEqual(errors,[]);
});
