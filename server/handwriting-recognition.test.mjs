import test from 'node:test';
import assert from 'node:assert/strict';
import core from '../src/modules/handwriting/handwriting-core.js';
import learning from '../src/modules/handwriting/handwriting-learning.js';
import fs from 'node:fs';
import fixturesModule from '../tools/handwriting-fixtures.cjs';
const {fixtures}=fixturesModule;
const base=core.prepare(JSON.parse(fs.readFileSync(new URL('../handwriting-data.json',import.meta.url))));
const externalTemplates=JSON.parse(fs.readFileSync(new URL('../handwriting-external.json',import.meta.url))).samples.map(row=>core.fromBitmap(row.label,learning.unpack(row.bitmap),'published'));
const sample=(label,strokes)=>core.fromBitmap(label,core.rasterize(strokes),'personal');
const rank=(strokes,extra=[])=>core.recognize(strokes,[...base,...extra]);

test('a confirmed near-identical drawing has immediate influence without duplicate confirmations',()=>{
 const slant=strokes=>strokes.map(s=>s.map(([x,y])=>[x+y*0.45,y]));
 const cases=[
  {label:'你',strokes:fixtures['你'],alreadyInTop3:true},
  {label:'田',strokes:fixtures['田'],alreadyInTop3:false},
  {label:'甲',strokes:slant(fixtures['甲']),alreadyInTop3:false},
  {label:'申',strokes:slant(fixtures['申']),alreadyInTop3:false}
 ];
 for(const {label,strokes,alreadyInTop3} of cases){
  const saved=sample(label,strokes);
  const before=rank(strokes);
  const after=rank(strokes,[saved]);
  if(alreadyInTop3)assert.ok(before.slice(0,3).some(c=>c.character===label),'rough '+label+' is already a likely match');
  else assert.ok(!before.some(c=>c.character===label),'fixture exposes baseline failure for '+label);
  assert.equal(after[0].character,label);
  assert.deepEqual(rank(strokes,[saved,saved,saved]),after);
  assert.deepEqual(rank(strokes.map(s=>s.slice().reverse()).reverse(),[saved]),after);
 }
});
test('recognizes real multi-component handwritten 说, hookless reordered 很, and open-box 信 at rank 1',()=>{
 const shuo=[
  [[0.31,0.17],[0.34,0.27]],
  [[0.28,0.51],[0.39,0.40],[0.39,0.45],[0.34,0.72],[0.35,0.76],[0.38,0.75],[0.47,0.57]],
  [[0.53,0.15],[0.56,0.21],[0.62,0.24],[0.68,0.24]],
  [[0.79,0.11],[0.70,0.25]],
  [[0.54,0.45],[0.55,0.56],[0.56,0.53]],
  [[0.59,0.34],[0.75,0.30],[0.77,0.34],[0.77,0.41],[0.73,0.46]],
  [[0.58,0.59],[0.64,0.58],[0.71,0.53]],
  [[0.61,0.62],[0.61,0.68],[0.55,0.87]],
  [[0.69,0.62],[0.74,0.67],[0.78,0.73],[0.82,0.73],[0.85,0.69]]
 ];
 const hen=[
  [[0.44,0.16],[0.25,0.41]],
  [[0.47,0.27],[0.31,0.52]],
  [[0.40,0.41],[0.40,0.56],[0.38,0.73],[0.39,0.81]],
  [[0.58,0.21],[0.60,0.21],[0.60,0.31],[0.57,0.58],[0.54,0.80]],
  [[0.61,0.26],[0.78,0.16],[0.81,0.21],[0.81,0.27],[0.78,0.35],[0.75,0.35]],
  [[0.63,0.32],[0.68,0.33],[0.80,0.26]],
  [[0.85,0.48],[0.77,0.60]],
  [[0.64,0.57],[0.73,0.62],[0.81,0.72]]
 ];
 const xin=[
  [[13,0],[12,3],[12,5],[6,18],[3,26],[0,30]],
  [[8,17],[9,19],[9,26],[8,42],[7,54]],
  [[26,0],[30,3],[35,7]],
  [[24,13],[25,12],[31,12],[34,12],[38,12]],
  [[28,20],[29,21],[38,20]],
  [[26,29],[28,28],[31,28],[37,26]],
  [[25,36],[26,35],[28,35],[28,41],[30,48],[32,50]],
  [[31,35],[33,34],[41,34],[43,35],[44,37],[44,40],[43,42],[39,46],[38,48]]
 ];
 const all=[...base,...externalTemplates];
 assert.equal(core.recognize(shuo,all)[0].character,'说');
 assert.equal(core.recognize(hen,all)[0].character,'很');
 assert.equal(core.recognize(xin,all)[0].character,'信');
});
test('contradictory labels for the same personal bitmap are ignored',()=>{
 const strokes=fixtures['你'];
 assert.deepEqual(rank(strokes,[sample('你',strokes),sample('他',strokes)]),rank(strokes));
});
test('an unrelated personal shape cannot promote its label',()=>{
 assert.deepEqual(rank(fixtures['口'],[sample('你',fixtures['火'])]),rank(fixtures['口']));
});
test('licensed external pack covers only supported labels with valid bitmaps',()=>{
 const external=JSON.parse(fs.readFileSync(new URL('../handwriting-external.json',import.meta.url)));
 const supported=new Set(base.map(t=>t.character)),seen=new Set();
 assert.equal(external.source.license,'LGPL-2.1');
 for(const row of external.samples){assert.ok(supported.has(row.label));learning.unpack(row.bitmap);const key=row.label+'|'+row.bitmap;assert.ok(!seen.has(key));seen.add(key);}
 assert.ok(external.samples.length>2500);
});
