import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import select from '../src/modules/practice/hsk3-examples.js';
import srs from '../src/modules/practice/srs-methods-core.js';
import games from '../src/modules/practice/practice-games-core.js';
const read=name=>JSON.parse(fs.readFileSync(new URL('../content/data/'+name+'.js',import.meta.url),'utf8').split(/=(.*)/s)[1].trim().replace(/;$/,''));
const entries=read('checkedPracticeExamples').entries;
test('Every HSK 3 vocabulary item has short bilingual examples for study',()=>{
 let n=0,count=0;
 for(const [key,{examples}] of Object.entries(entries)){
  const pool=select(key,examples);
  if(!key.startsWith('3|')){assert.equal(pool,examples);continue;}
  n++;count+=pool.length;
  const han=key.split('|')[1],word={han,hsk:3};
  assert.ok(pool.length,key);
  for(const e of pool){
   assert.ok(e.pin&&e.vi&&e.sense,key);
   assert.ok(srs.compact(e.cn).length<=12,key+e.cn);
   for(const part of han.split('……').filter(Boolean))assert.ok(e.cn.includes(part.split('(')[0].replace('オ','才')),key+e.cn);
  }
  assert.ok(srs.buildSentenceOrder(word,{examples:pool,segmentsFn:games.segments}),key);
 }
 assert.equal(n,361);
 console.log({n,count});
});
test('Rotating 啊 never draws the literary sentence in study mode',()=>{
 const key='3|啊|a',original=entries[key].examples;
 const examples=select(key,original);
 assert.ok(original.some(e=>e.cn.includes('璀璨')));
 for(let contextSeen=0;contextSeen<12;contextSeen++){
  const q=srs.buildSentenceOrder({han:'啊',hsk:3},{examples,contextSeen,segmentsFn:games.segments});
  assert.doesNotMatch(q.example.cn,/海岛|璀璨|星空/);
  assert.equal(q.tokens.join(''),srs.compact(q.example.cn));
 }
 assert.ok(examples.some(e=>e.cn==='今天好冷啊！'));
});
