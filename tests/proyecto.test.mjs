import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { startServer, tutorPayload } from '../server.mjs';
import { validateGeneratedProjectDraft } from '../lib/proyecto-borrador.mjs';

const model = 'gpt-4.1-mini';
const input = {
  model, generateProjectDraft: true,
  projectDraft: { step: 'brecha', fields: ['name', 'baseline'] },
  context: { name: 'Proyecto', lessons: [{ title: 'Brecha', text: 'Define la línea base con una unidad.' }] },
  messages: [{ role: 'user', content: 'Caso ficticio sobre una bodega comunitaria.' }]
};

test('guided fill limits the structured response to the requested stage and empty fields', () => {
  const available = [{ slug: model }];
  const payload = tutorPayload({ ...input, web: true }, available);
  assert.equal(payload.text.format.strict, true);
  assert.deepEqual(payload.text.format.schema.properties.proposals.items.properties.field.enum, ['name', 'baseline']);
  assert.equal(payload.tools, undefined);
  assert.equal(payload.store, false);
  for (const projectDraft of [
    null, { step: 'brecha', fields: ['name', 'name'] }, { step: 'brecha', fields: ['owner'] },
    { step: 'brecha', fields: [] }, { step: 'cronograma', fields: ['start'] }, { step: 'toString', fields: [] }
  ]) {
    assert.throws(() => tutorPayload({ ...input, projectDraft }, available), error => error.status === 400);
  }
  assert.throws(() => tutorPayload({ ...input, generateCase: true }, available), error => error.status === 400);
});

test('guided fill accepts a clarification and rejects extra fields, invented scores and invalid task dates', () => {
  const validate = (proposal, request = input.projectDraft) => validateGeneratedProjectDraft(JSON.stringify(proposal), request);
  assert.deepEqual(validate({ proposals: [], question: '¿Cuál es el período de medición?' }),
    { proposals: [], question: '¿Cuál es el período de medición?' });
  for (const proposals of [
    [{ field: 'owner', value: 'Un rol' }], [{ field: 'name', value: '' }],
    [{ field: 'name', value: 'a'.repeat(201) }], [{ field: 'name', value: 'Título', apply: true }],
    [{ field: 'name', value: 'Título' }, { field: 'name', value: 'Otro título' }]
  ]) assert.throws(() => validate({ proposals, question: '' }), error => error.status === 502);
  assert.deepEqual(validate({ proposals: [{ field: 'name', value: 'a'.repeat(201) },
    { field: 'baseline', value: '48 horas' }], question: '' }),
  { proposals: [{ field: 'baseline', value: '48 horas' }], question: '', omitted: 1 });
  const alternatives = { step: 'prioridad', fields: [] };
  assert.throws(() => validate({ proposals: [{ name: 'Pilotear', reason: 'Evaluar capacidad', quality: '5' }], question: '' }, alternatives),
    error => error.status === 502);
  const tasks = { step: 'cronograma', fields: [] };
  for (const [start, end] of [['2027-02-30', ''], ['2027-04-03', '2027-04-02']]) {
    assert.throws(() => validate({ proposals: [{ name: 'Medir', start, end }], question: '' }, tasks), error => error.status === 502);
  }
  assert.deepEqual(validate({ proposals: [{ name: 'Medir', start: '', end: '' }], question: '' }, tasks).proposals[0],
    { name: 'Medir', start: '', end: '' });
});

test('guided fill works through the browser, respects manual edits and keeps the same case across stages', { timeout: 65000 }, async t => {
  const calls = [];
  const simulatedCase = 'Caso ficticio: una bodega recibe pedidos de materiales con retraso.';
  let releaseEvidence;
  const evidenceGate = new Promise(resolve => { releaseEvidence = resolve; });
  t.after(releaseEvidence);
  const server = await startServer(0, {
    env: { OPENAI_API_KEY: 'test-project-key', APP_PASSWORD: 'project-test-pass' },
    usageFile: null,
    fetchImpl: async (_url, options) => {
      const payload = JSON.parse(options.body);
      calls.push(payload);
      const props = payload.text?.format.schema.properties.proposals.items.properties;
      const latest = payload.input.at(-1).content;
      let result;
      if (!props) result = 'Respuesta del chat de prueba.';
      else if (latest.includes('SIMULAR RESPUESTA INVÁLIDA')) result = { proposals: [{ field: 'where', value: 'Otro lugar' }], question: '' };
      else if (props.field?.enum.includes('name')) {
        const clarified = latest.includes('Noviembre de 2026');
        result = {
          proposals: [
            { field: 'name', value: 'Agilizar pedidos de materiales' }, { field: 'what', value: 'Retraso de los pedidos' },
            { field: 'who', value: 'Personas que solicitan materiales' },
            ...(clarified ? [{ field: 'when', value: 'Noviembre de 2026' }] : [])
          ],
          question: clarified ? '' : '¿En qué período se observaron los atrasos?'
        };
      } else if (props.field) {
        await evidenceGate;
        result = { proposals: [{ field: 'collection', value: 'Registrar tiempos por etapa y verificar los retrasos.' }], question: '' };
      }
      else if (props.reason) result = { proposals: [
        { name: 'Formulario común', reason: 'Verifica la adopción con un piloto.' },
        { name: 'Revisión diaria', reason: 'Contrasta capacidad del turno y tiempo de respuesta.' }
      ], question: '' };
      else result = { proposals: [
        { name: 'Validar la línea base', start: '', end: '' },
        { name: 'Revisar el piloto', start: '', end: '' }
      ], question: '' };
      const text = typeof result === 'string' ? result : JSON.stringify(result);
      return new Response('data: ' + JSON.stringify({
        type: 'response.completed',
        response: { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }
      }) + '\n\n', { headers: { 'Content-Type': 'text/event-stream' } });
    }
  });
  t.after(() => new Promise(done => { server.close(done); server.closeAllConnections(); }));
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 375, height: 840 });
  await page.goto(`http://127.0.0.1:${server.address().port}/manual/proyecto/index.html`);
  const click = async selector => {
    await page.$eval(selector, el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
    await page.click(selector);
  };
  const text = selector => page.$eval(selector, el => el.textContent);
  const value = selector => page.$eval(selector, el => el.value);
  const set = (selector, next) => page.$eval(selector, (el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, next);
  const field = key => `[data-field="${key}"][data-group=""]`;
  const step = id => click(`#project-nav [data-step="${id}"]`);
  const openGuide = async id => {
    await click(`[data-guide="${id}"]`);
    await page.waitForSelector('#ai-guide', { visible: true });
  };
  const review = async () => {
    await click('#guide-generate');
    await page.waitForSelector('#guide-review', { visible: true });
  };
  const proposal = key => `#guide-proposals [data-field-key="${key}"]`;

  await click('#new');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'title-brecha');
  await set(field('where'), 'Bodega local');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.guide), 'brecha');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#ai-login', { visible: true });
  await page.type('#ai-password', 'project-test-pass');
  await click('#ai-login button');
  await page.waitForSelector('#guide-case', { visible: true });
  await click('#guide-example');
  assert.match(await value('#guide-case'), /Caso ficticio/);
  await set('#guide-case', simulatedCase + ' SIMULAR RESPUESTA INVÁLIDA');
  await click('#guide-generate');
  await page.waitForFunction(() => document.querySelector('#ai-status').textContent.includes('propuesta incompleta'));
  assert.match(await value('#guide-case'), /SIMULAR RESPUESTA INVÁLIDA/);
  await set('#guide-case', simulatedCase);
  await review();
  assert.equal(await value(field('name')), '');
  assert.match(await text('#guide-question'), /período/);
  assert.equal(calls.at(-1).input[0].content.includes('Bodega local'), false);
  assert.equal(calls.at(-1).text.format.schema.properties.proposals.items.properties.field.enum.includes('where'), false);
  await set(proposal('name') + ' [data-proposal-field]', 'Plan de pedidos comunitarios');
  await click(proposal('who') + ' [data-include-proposal]');
  await click('#guide-clarification summary');
  await page.type('#guide-answer', 'Noviembre de 2026');
  await click('#guide-refine');
  await page.waitForSelector(proposal('when'), { visible: true });
  assert.equal(await value(proposal('name') + ' [data-proposal-field]'), 'Plan de pedidos comunitarios');
  assert.equal(await page.$eval(proposal('who') + ' [data-include-proposal]', input => input.checked), false);
  assert.match(calls.at(-1).input.at(-1).content, /Noviembre de 2026/);
  await click('#guide-edit-case');
  assert.match(await value('#guide-case'), /Noviembre de 2026/);
  await click('#guide-return');

  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.guide), 'brecha');
  await set(field('what'), 'Texto escrito después de la propuesta');
  await openGuide('brecha');
  assert.equal(await page.$(proposal('what') + ' [data-include-proposal]'), null);
  assert.match(await text(proposal('what')), /Tu texto en la ficha.*Texto escrito después de la propuesta/);
  await click('#guide-apply-button');
  assert.equal(await value(field('name')), 'Plan de pedidos comunitarios');
  assert.equal(await value(field('what')), 'Texto escrito después de la propuesta');
  assert.equal(await value(field('who')), '');
  assert.equal(await value(field('when')), 'Noviembre de 2026');
  assert.match(await text('#guide-feedback-brecha'), /2 propuestas/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'title-brecha');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('grd-proyectos-v1'))?.projects[0]?.name === 'Plan de pedidos comunitarios');

  await step('acta');
  await set(field('leader'), 'Coordinación reservada');
  await step('evidencia');
  await openGuide('evidencia');
  assert.match(await value('#guide-case'), /Noviembre de 2026/);
  await click('#ai-include');
  await click('#ai-preview summary');
  assert.match(await text('#ai-preview-text'), /Bodega local/);
  assert.doesNotMatch(await text('#ai-preview-text'), /Coordinación reservada/);
  await click('#guide-generate');
  await click('#close-ai');
  await step('prioridad');
  await click('[data-guide="prioridad"]');
  assert.match(await text('#ai-status'), /Diagnóstico y evidencia/);
  await click('#close-ai');
  releaseEvidence();
  await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Propuesta de «Diagnóstico y evidencia» lista'));
  await step('brecha');
  await openGuide('brecha');
  await page.waitForSelector(proposal('who'), { visible: true });
  assert.equal(await page.$eval(proposal('who') + ' [data-include-proposal]', input => input.checked), false);
  await click('#close-ai');
  await step('evidencia');
  await openGuide('evidencia');
  await page.waitForSelector(proposal('collection'), { visible: true });
  assert.match(calls.at(-1).input[0].content, /Bodega local/);
  assert.doesNotMatch(calls.at(-1).input[0].content, /Coordinación reservada/);
  await click('#guide-apply-button');

  await click('#open-ai');
  await page.waitForSelector('#ai-chat', { visible: true });
  assert.equal(await page.$eval('#ai-include', input => input.checked), false, 'El chat tiene su propio permiso');
  await page.type('#ai-question', '¿Qué es una medición de línea base?');
  await click('#ai-send');
  await page.waitForSelector('#ai-thread article:nth-child(2)');
  assert.doesNotMatch(calls.at(-1).input[0].content, /Bodega local/);
  await click('#close-ai');

  await step('prioridad');
  await click('[data-add="alternatives"]');
  await set('[data-field="name"][data-group="alternatives"]', 'Formulario común');
  await openGuide('prioridad');
  await review();
  await click('#guide-apply-button');
  assert.equal(await page.$$eval('#alternatives-rows > details', rows => rows.length), 2);
  assert.equal(await value('[data-group="alternatives"][data-index="1"][data-field="quality"]'), '');

  await step('cronograma');
  await openGuide('cronograma');
  await review();
  const start = '#guide-proposals fieldset:first-child [data-proposal-field="start"]';
  const end = '#guide-proposals fieldset:first-child [data-proposal-field="end"]';
  assert.equal(await value(start), '');
  await set(start, '2027-01-06');
  await set(end, '2027-01-06');
  await click('#guide-apply-button');
  assert.equal(await page.$$eval('#gantt .milestone', markers => markers.length), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  await page.waitForFunction(() => JSON.parse(localStorage.getItem('grd-proyectos-v1'))?.projects[0]?.tasks[0]?.start === '2027-01-06');
  assert.equal(await text('#save-state'), 'Guardado en este navegador');
  const progress = '[data-group="tasks"][data-index="0"][data-field="progress"]';
  await set(progress, '105');
  await page.waitForFunction(() => document.querySelector('#save-state').textContent.includes('valores inválidos'));
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('grd-proyectos-v1')).projects[0].tasks[0].progress), '');
  await set(progress, '25');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('grd-proyectos-v1')).projects[0].tasks[0].progress === '25');
  await page.reload();
  await click('[data-open]');
  assert.equal(await value(field('name')), 'Plan de pedidos comunitarios');
  assert.equal(await value(field('collection')), 'Registrar tiempos por etapa y verificar los retrasos.');
  assert.equal(await value('[data-group="tasks"][data-index="0"][data-field="start"]'), '2027-01-06');
  await openGuide('brecha');
  assert.match(await value('#guide-case'), /Noviembre de 2026/);
  await click('#close-ai');
  await click('#new');
  await openGuide('brecha');
  assert.equal(await value('#guide-case'), '');
  await set('#guide-case', 'Caso de otro proyecto, todavía en borrador.');
  await click('#close-ai');
  await page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('grd-proyecto-borrador-v1:') &&
    localStorage.getItem(key).includes('Caso de otro proyecto')));
  page.once('dialog', dialog => void dialog.accept());
  await page.reload();
  await click('[data-recover]');
  await openGuide('brecha');
  assert.equal(await value('#guide-case'), 'Caso de otro proyecto, todavía en borrador.');
  await click('#close-ai');
  await click('[data-open]');
  const other = await browser.newPage();
  await other.goto(page.url());
  await other.click('[data-open]');
  await page.bringToFront();
  await set(field('impact'), 'Cambio guardado en la primera pestaña');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('grd-proyectos-v1')).projects[0].impact.includes('primera'), { polling: 100 });
  await other.bringToFront();
  await other.$eval(field('impact'), input => {
    input.value = 'Cambio local de la segunda pestaña';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await other.waitForFunction(() => document.querySelector('#save-state').textContent.includes('otra pestaña'));
  assert.equal(await other.evaluate(() => JSON.parse(localStorage.getItem('grd-proyectos-v1')).projects[0].impact),
    'Cambio guardado en la primera pestaña');
  assert.equal(await other.evaluate(() => Object.keys(localStorage).some(key =>
    key.startsWith('grd-proyecto-borrador-v1:') && localStorage.getItem(key).includes('segunda pestaña'))), true);
  assert.deepEqual(errors, []);
});
