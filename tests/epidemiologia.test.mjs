import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const M=createRequire(import.meta.url)('../manual/epidemiologia/calculos.js');

test('epidemiology uses distinct descriptive and paired denominators; missing numbers never become zero',()=>{
  const rows=[
    {espera_minutos:30,claridad:'Poco claro',nota:4},
    {espera_minutos:40,claridad:'Nada claro',nota:5},
    {espera_minutos:50,claridad:'Bastante claro',nota:7},
    {espera_minutos:0,claridad:'Poco claro',nota:1},
    {espera_minutos:20,claridad:'Bastante claro',nota:''},
    {espera_minutos:29,claridad:'Totalmente claro',nota:null},
    {espera_minutos:'',claridad:'Poco claro'},
    {espera_minutos:10,claridad:'No sabe'},
    {espera_minutos:null,claridad:''}
  ];
  const s=M.analyze(rows);
  assert.deepEqual([s.a,s.b,s.c,s.d],[2,1,1,2]);assert.equal(s.rp,2);assert.equal(s.dp,1/3);
  assert.equal(s.prevalence,4/7);assert.equal(s.nPair,6);assert.equal(s.nExcluded,3);
  assert.equal(s.nUnknown,1);assert.equal(s.nOmitted,1);assert.equal(s.nWaitMissing,2);
  assert.equal(s.nGrade,4);assert.equal(s.bad,.5);assert.equal(s.median,29);
  for(const items of Object.values(M.distributions(rows)))assert.equal(items.reduce((n,x)=>n+x.n,0),rows.length);
});
test('epidemiology handles empty groups, zero reference prevalence, threshold sensitivity and withheld age',()=>{
  const empty=M.analyze([]);for(const key of ['rp','dp','prevalence','median','bad'])assert.equal(empty[key],null);
  const rows=[{espera_minutos:30,claridad:'Poco claro',edad:''},{espera_minutos:0,claridad:'Bastante claro',edad:65}];
  assert.equal(M.analyze(rows).rp,null);assert.equal(M.analyze(rows).dp,1);
  assert.deepEqual([M.analyze(rows,45).a,M.analyze(rows,45).c],[0,1]);assert.equal(M.analyze(rows,45).dp,null);
  assert.equal(M.select(rows,{edad:'Sin dato'}).length,1);assert.equal(M.select(rows,{edad:'18–44'}).length,0);
  assert.equal(M.select(rows,{edad:'65 o más'}).length,1);
  assert.equal(M.validWait({espera_minutos:''}),false);assert.equal(M.validGrade({nota:0}),false);
  assert.equal(M.quantile([10,20,30,40],.5),25);assert.equal(M.quantile([10,20,30,40],.25),17.5);
});
