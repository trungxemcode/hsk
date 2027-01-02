import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import createSelector from '../src/modules/practice/hsk3-examples.js';
import srs from '../src/modules/practice/srs-methods-core.js';
import games from '../src/modules/practice/practice-games-core.js';
const read=name=>JSON.parse(fs.readFileSync(new URL('../content/data/'+name+'.js',import.meta.url),'utf8').split(/=(.*)/s)[1].trim().replace(/;$/,''));
const entries=read('checkedPracticeExamples').entries;
const select=createSelector(read('words'));
test('Study examples stay within the level budget across HSK 1–6',()=>{
 const counts=Array(7).fill(0),coverage=counts.slice();
 for(const [key,{examples}] of Object.entries(entries)){
  const level=Number(key[0]),pool=select(key,examples);
  if(pool.length)coverage[level]++;
  counts[level]+=pool.length;
  for(const e of pool){
   assert.ok(e.vi&&e.pin,key);
   assert.ok(e.cn.replace(/[^一-龥0-9]/g,'').length<=[0,9,11,12,15,18,21][level],key+e.cn);
  }
 }
 console.log({counts,coverage});
 for(let i=1;i<=6;i++){
  assert.ok(coverage[i]>=[0,178,168,361,605,1253,2442][i]);
  assert.deepEqual(select(i+'|天|tiān',[{cn:'璀璨缤纷斑斓绚烂。',pin:'x',vi:'x'}]),[]);
 }
});
test('Every HSK 3 vocabulary item has short bilingual examples for study',()=>{
 let n=0,count=0;
 for(const [key,{examples}] of Object.entries(entries)){
  const pool=select(key,examples);
  if(!key.startsWith('3|'))continue;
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

import auditTool from '../tools/audit-study.cjs';
import {createHash} from 'node:crypto';
test('Rebuild the graded pool and flag changes to reviewed exceptions',()=>{
 auditTool.audit();
 const curated=Object.entries(entries).flatMap(([key,{examples}])=>[
  ...(createSelector.added[key]||[]),
  ...examples.filter(e=>createSelector.approved[key]?.includes(e.cn))
 ].map(e=>[key,e.cn,e.pin,e.vi]));
 assert.equal(createHash('sha256').update(JSON.stringify(curated)).digest('hex'),'630bf41fc029e7595e8c3cce688799d4c7e0f667a1d8aec28e85c935a025e5cb','Review curated changes per docs/ai/STUDY_REVIEW.md');
});
test('Grammar, word budget and uncommon compounds are checked independently',()=>{
 const flags=(level,cn)=>auditTool.grade(level+'|天|tiān',cn).why;
 assert.ok(flags(2,'虽然冷但是我去。').includes('grammar:3'));
 assert.ok(flags(3,'天很璀璨。').some(x=>x.startsWith('rare:')));
 assert.ok(flags(1,'天有冰箱和机场。').some(x=>x.startsWith('new:')));
 assert.deepEqual(flags(3,'今天好冷啊！'),[]);
});
