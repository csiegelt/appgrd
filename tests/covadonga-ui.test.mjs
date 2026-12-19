import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mkdirSync, existsSync } from 'node:fs';
import { startServer } from '../server.mjs';

const equipo={APPGRD_DB_PROJECT:'appcmst',APPGRD_DB_PREFIX:'appgrd_',APPGRD_DB_REF:'a'.repeat(20),
 COVADONGA_CITA_KEY:'b'.repeat(64),COVADONGA_PASSWORD:'recepcion-sintetica',COVADONGA_DB:'cli'};
test('Recepción completa una encuesta desde una captura ficticia sin subir nombres, imagen ni teléfonos', {timeout:95000},async t=>{
  const sql=[], network=[], errors=[];
  let saved=false;
  const server=await startServer(0,{env:equipo,usageFile:null,covadongaQuery:async(_,statement)=>{
    sql.push(statement);
    if(statement.startsWith('with written')){ saved=true;return true; }
    return {encuestas:saved?[{tipo:'nsp',edad:'Sin dato',mes:'2027-02',especialidad:'Cardiología',motivo:'agenda',recuperacion:'si',n:1}]:[],meses:[]};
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
  await page.goto(origin+'/manual/covadonga/index.html');
  await page.waitForSelector('#login button:enabled');
  await page.type('#login input',equipo.COVADONGA_PASSWORD);
  await page.click('#login button');
  await page.waitForSelector('#guardar:enabled');
  mkdirSync('test-results',{recursive:true});
  const shot=id=>page.screenshot({path:'test-results/covadonga-'+id+'.png',fullPage:true});
  await shot('encuesta');
  await page.click('nav [data-go=agenda]');
  await page.type('#box','TEST1');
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
      ctx.fillStyle='#446699';ctx.font='12px Arial';ctx.fillText('0000000-0',78,y+63);
      ctx.fillText('+56000000000',78,y+74);
      ctx.fillText('Profesional de prueba',334,y+24);
      ctx.fillStyle='#0088ee';ctx.font='13px Arial';ctx.fillText(['Atendido','No asiste','Anulada'][i],503,y+24);
    }
    const dt=new DataTransfer();
    dt.items.add(new File([await new Promise(ok=>c.toBlob(ok))],'sintetica.png',{type:'image/png'}));
    document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt}));
  });
  await page.waitForFunction(()=>!document.querySelector('#crear').disabled, {timeout:66000});
  const text=await page.$eval('#texto',e=>e.value);
  const estado=await page.$eval('#ocr',e=>e.textContent);
  console.log('Lectura sintética',estado,text);
  assert.match(text,/09:15 Abril Luna Del Valle \| No asiste/i);
  assert.doesNotMatch(text,/000000|Profesional/);
  await page.click('#crear');
  await shot('agenda');
  assert.equal((await page.$$('.persona')).length,2);
  await page.click('.persona');
  assert.equal(await page.$eval('[name=tipo]',e=>e.value),'nsp');
  assert.equal(await page.$eval('[name=cita]',e=>e.value),'AG-2027-02-01-TEST1-0915');
  await page.click('[value=agenda]');await page.click('[value=si]');await page.click('#guardar');
  await page.waitForFunction(()=>document.querySelector('#mensaje').textContent.includes('guardada'));
  assert.ok(saved);
  assert.deepEqual(network.filter(r=>!r.url.startsWith(origin+'/')).map(r=>r.url.slice(0,90)),[]);
  assert.doesNotMatch(JSON.stringify(network),/Abril|Del Valle|000000|image\/png|base64/);
  assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
  await page.click('nav [data-go=indicadores]');
  assert.match(await page.$eval('#pareto',e=>e.textContent),/Cambio de agenda/);
  await page.click('#salir');
  await page.waitForSelector('#demo:enabled');await page.click('#demo');
  await shot('indicadores');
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
  assert.deepEqual(errors,[]);
  assert.equal(sql.filter(q=>q.startsWith('with written')).length,1);
});
