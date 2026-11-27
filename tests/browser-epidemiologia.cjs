const puppeteer=require('puppeteer-core'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process');
(async()=>{
  const root=path.resolve(__dirname,'..');
  const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'18795',HOST:'127.0.0.1',APP_ORIGIN:'',APP_PASSWORD:'',OPENAI_API_KEY:''},stdio:'pipe'});
  await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('Server exited '+code)));});
  let browser;
  try {
    browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--disable-gpu']});
    const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewport({width:1440,height:1100});
    const base='http://127.0.0.1:18795/manual/epidemiologia/index.html';await page.goto(base);
    const text=selector=>page.$eval(selector,e=>e.textContent);
    const set=async(name,value)=>page.$eval(`[name="${name}"]`,(el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
    const radio=async(name,value)=>page.$eval(`[name="${name}"][value="${value}"]`,el=>{el.checked=true;el.dispatchEvent(new Event('change',{bubbles:true}));});
    const goto=async(id)=>{await page.click(`[data-panel="${id}"]`);await page.waitForFunction(id=>!document.getElementById(id).hidden,{},id);};
    const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('grd-epidemiologia-pruebas-v1')).records);
    assert.equal(await text('[data-metric="count"]'),'501');
    assert.deepEqual(await page.$$eval('[data-cell]',els=>els.map(e=>Number(e.textContent))),[107,211,17,141]);
    await page.hover('[data-tip="prevalence"]');await page.waitForSelector('#formula-tooltip:not([hidden])');assert.match(await text('#formula-tooltip'),/127 \/ 488/);
    await page.keyboard.press('Escape');assert.equal(await page.$eval('#formula-tooltip',el=>el.hidden),true);
    await page.click('[data-chart="claridad"][data-mode="pie"]');assert.ok(await page.$('#chart-claridad svg path'));
    await page.select('#jornada','Tarde');assert.notEqual(await text('[data-metric="count"]'),'501');
    await page.click('#reset-filters');assert.equal(await text('[data-metric="count"]'),'501');
    fs.mkdirSync(path.join(root,'test-results'),{recursive:true});await page.screenshot({path:path.join(root,'test-results/epidemiologia-dashboard.png'),fullPage:true});
    await goto('encuesta');assert.equal(await page.$$eval('.survey-module',els=>els.length),6);
    await page.click('#fill-example');assert.match(await text('#form-preview'),/celda a/);
    await radio('acepta','No');await page.click('#save-survey');assert.match(await text('#form-status'),/no acepta participar/);
    assert.equal((await saved()).length,0);
    await radio('acepta','Sí');await set('edad',17);await page.click('#save-survey');assert.equal((await saved()).length,0);
    await set('edad',56);await page.click('#save-survey');await page.waitForFunction(()=>!document.getElementById('dashboard').hidden);
    assert.equal(await text('[data-metric="count"]'),'1');assert.equal((await saved()).length,1);assert.match(await text('[data-metric="rp"]'),/No calculable/);
    assert.equal(await text('[data-cell="a"]'),'1');assert.ok(await page.$('#chart-claridad svg circle'),'single pie slice is a full circle');
    await page.reload();assert.equal(await text('[data-metric="count"]'),'1');assert.equal((await saved()).length,1);
    await goto('encuesta');await page.click('#fill-example');await set('espera_minutos',10);await radio('claridad','Totalmente claro');await radio('nota','7');
    await page.click('#save-survey');await page.waitForFunction(()=>!document.getElementById('dashboard').hidden);assert.equal(await text('[data-cell="d"]'),'1');
    await goto('encuesta');await page.click('#fill-example');await page.click('[name="espera_desconocida"]');await radio('claridad','No sabe');await page.click('[name="edad_reservada"]');await radio('nota','Prefiere no responder');
    await set('mejora','=SUM(1+1)');await page.click('#save-survey');await page.waitForFunction(()=>!document.getElementById('dashboard').hidden);
    assert.equal((await saved())[2].espera_minutos,'');assert.equal((await saved())[2].edad,'');assert.equal((await saved())[2].nota,'');
    assert.equal(await text('[data-metric="count"]'),'3');assert.equal(await text('[data-cell="a"]'),'1');assert.equal(await text('[data-cell="d"]'),'1');
    await page.select('#edad','Sin dato');assert.equal(await text('[data-metric="count"]'),'1');assert.match(await text('[data-metric="prevalence"]'),/No calculable/);
    await page.click('#reset-filters');await goto('datos');await page.click('[data-edit="PRUEBA-001"]');await page.waitForFunction(()=>!document.getElementById('encuesta').hidden);await set('espera_minutos',15);await page.click('#save-survey');await page.waitForFunction(()=>!document.getElementById('dashboard').hidden);
    assert.equal((await saved()).length,3);assert.equal(await text('[data-cell="a"]'),'0');assert.equal(await text('[data-cell="c"]'),'1');
    await goto('datos');await page.click('#delete-last');assert.equal((await saved()).length,2);await page.click('#undo-delete');assert.equal((await saved()).length,3);
    await goto('dashboard');await page.select('#fuente','todos');assert.equal(await text('[data-metric="count"]'),'504');
    // Capture the actual download and verify filtering, provenance and spreadsheet-safe text.
    await page.evaluate(()=>{window.__csv='';URL.createObjectURL=blob=>{blob.text().then(t=>window.__csv=t);return 'blob:mock-csv';};HTMLAnchorElement.prototype.click=function(){};});
    await page.select('#fuente','pruebas');await page.click('#export');await page.waitForFunction(()=>window.__csv.length>0);const csv=await page.evaluate(()=>window.__csv);assert.equal(csv.split('\r\n').length,4);assert.match(csv,/Prueba del formulario/);assert.match(csv,/'=SUM\(1\+1\)/);
    await page.select('#jornada','Tarde');assert.equal(await text('[data-metric="count"]'),'0');assert.equal(await page.$$eval('.empty-chart',els=>els.length),3);assert.doesNotMatch(await text('#dashboard'),/NaN|Infinity/);
    await page.click('#reset-filters');await page.select('#fuente','ejemplo');
    for(const width of [320,390,768,1280]) {
      await page.setViewport({width,height:900});
      for(const section of ['dashboard','encuesta','modelo','datos']) {
        await goto(section);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${section}: no overflow at ${width}`);
      }
    }
    await page.setViewport({width:390,height:844});await goto('encuesta');await page.click('#fill-example');await page.screenshot({path:path.join(root,'test-results/epidemiologia-formulario-mobile.png'),fullPage:true});
    await goto('modelo');await page.click('#modelo [data-tip="rp"]');assert.equal(await page.$eval('#formula-tooltip',el=>el.hidden),false);assert.ok(await page.$eval('#formula-tooltip',el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;}));
    assert.deepEqual(errors,[]);console.log('PASS: encuesta del guion, elegibilidad, faltantes, guardado/edición/deshacer, filtros, fórmulas, gráficos barras/circular, exportación y responsive 320–1440.');
  } finally {await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
