import test from 'node:test';
import assert from 'node:assert/strict';
import {OWNER_UID} from './account-roles.mjs';
import {createHandler,HSkaIControl,personalAiGenerate,probePersonalAiCapabilities,fetchPersonalAiModels} from './translator-worker-bundled.mjs';

const secret='sample-master-secret-at-least-32-characters';
const origin='https://trungxemcode.github.io';
const env={AI_PERSONAL_KEY_SECRET:secret,FIREBASE_API_KEY:'fake-firebase',QA_CACHE_ENABLED:'true'};
const records=new Map();
env.AI_CONTROL={
 idFromName:name=>name,
 get(name){
  if(!records.has(name))records.set(name,new Map());
  const data=records.get(name);
  const store={get:async k=>data.get(k),put:async(k,v)=>data.set(k,v),delete:async k=>data.delete(k)};
  store.transaction=fn=>fn(store);
  const object=new HSkaIControl({storage:store},env);
  return {fetch:(url,init)=>object.fetch(new Request(url,init))};
 }
};
const calls=[];
let personalReply='{"answer":"你好"}';
const worker=createHandler(async (url,init)=>{
 if(String(url).includes('identitytoolkit')){
  const token=JSON.parse(init.body).idToken;
  const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());
  return Response.json({users:[{localId:claims.sub}]});
 }
 calls.push({url,headers:init.headers,body:init?.body?JSON.parse(init.body):null,redirect:init.redirect});
 if(String(url).includes('generativelanguage'))return Response.json({candidates:[{content:{parts:[{text:'{"answer":"你好"}'}]}}]});
 if(String(url).endsWith('/models'))return Response.json({data:[{id:'deepseek-v4.1-flash-1017',description:'DeepSeek V4.1 Flash'},{id:'deepseek-v4.1',description:'DeepSeek V4.1'}]});
 return Response.json({choices:[{message:{content:personalReply}}]});
});
const request=(uid,path,body,workerEnv=env)=>{
 const claims={aud:'hsk-flashcards-44631',iss:'https://securetoken.google.com/hsk-flashcards-44631',sub:uid,exp:Math.floor(Date.now()/1000)+3600};
 const token='header.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.signature';
 return worker(new Request('https://worker.test'+path,{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token},body:JSON.stringify(body)}),workerEnv);
};
const settingsPath='/personal-ai-settings';
const question={question:'Xin chào',hsk:1,lesson:{id:'ai-qa',title:'AI',words:[],content:{mode:'ai-qa',learning_snapshot:{}}},history:[]};

test('settings are private by verified UID and FOSTA handles chat without a shared key',async()=>{
 const key='fake-provider-api-key';
 const saved=await request('alice',settingsPath,{op:'save',settings:{provider:'fosta',model:'gpt-6.1-sol',enabled:true,apiKey:key}});
 assert.equal(saved.status,200);
 assert.deepEqual(await saved.json(),{configured:true,enabled:true,provider:'fosta',model:'gpt-6.1-sol'});
 assert.doesNotMatch(JSON.stringify([...records.get('personal-ai:alice')]),new RegExp(key));
 assert.deepEqual(await (await request('bob',settingsPath,{op:'read'})).json(),{configured:false,enabled:false});
 assert.equal((await request('bob','/lesson-ask',question)).status,503);
 const response=await request('alice','/lesson-ask',question);
 assert.equal(response.status,200);
 assert.equal((await response.json()).answer,'你好');
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,'https://codex.fosta.app/v1/chat/completions');
 assert.equal(calls[0].headers.Authorization,'Bearer '+key);
 assert.equal(calls[0].body.model,'gpt-6.1-sol');
 assert.equal(calls[0].body.stream,false);
 assert.equal(calls[0].redirect,'manual');
 const upgraded=await request('alice',settingsPath,{op:'save',settings:{provider:'fosta',model:'gpt-6.2-sol',enabled:true}});
 assert.equal(upgraded.status,200);
 for(const [aiModel,model,effort] of [[undefined,'gpt-6.2-sol',undefined],['gpt-6.2-astra:xhigh','gpt-6.2-astra','xhigh']]){
  const reply=await request('alice','/lesson-ask',{...question,aiProvider:'personal:fosta',aiModel});
  assert.equal(reply.status,200);
  assert.equal(calls.at(-1).headers.Authorization,'Bearer '+key);
  assert.equal(calls.at(-1).body.model,model);
  assert.equal(calls.at(-1).body.reasoning_effort,effort);
 }
 // An enabled private key must never silently fall back to a shared provider
 // when the master encryption secret is unavailable after configuration.
 const secretBefore=env.AI_PERSONAL_KEY_SECRET,callsBefore=calls.length;
 delete env.AI_PERSONAL_KEY_SECRET;
 try{
  assert.equal((await request('alice','/lesson-ask',question)).status,503);
  assert.equal(calls.length,callsBefore);
 }finally{env.AI_PERSONAL_KEY_SECRET=secretBefore;}
 assert.equal((await request('alice',settingsPath,{op:'save',settings:{provider:'fosta',model:'gpt-6-luna',enabled:false}})).status,200);
 assert.equal((await request('alice','/lesson-ask',question)).status,503);
 assert.deepEqual(await (await request('alice',settingsPath,{op:'remove'})).json(),{configured:false,enabled:false});
});

test('settings save muse-cookie and route /lesson-ask to Muse AI provider',async()=>{
 const key='Bearer meta-token-secret-123';
 const saved=await request('musetester',settingsPath,{op:'save',settings:{provider:'muse-cookie',model:'muse-spark',enabled:true,apiKey:key}});
 assert.equal(saved.status,200);
 assert.deepEqual(await saved.json(),{configured:true,enabled:true,provider:'muse-cookie',model:'muse-spark'});
 const response=await request('musetester','/lesson-ask',question);
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.answer,'你好');
 assert.match(calls.at(-1).url,/api\.meta\.ai\/v1\/chat\/completions/);
 assert.equal(calls.at(-1).headers.Authorization,'Bearer meta-token-secret-123');
});
test('multi-provider personal AI preserves independent credentials and routes dynamically',async()=>{
 const uid='multiprov-user';
 // 1. Save Fosta
 const fostaKey='fosta-secret-key-12345';
 const resFosta=await request(uid,settingsPath,{op:'save',settings:{provider:'fosta',model:'gpt-6.1-sol',enabled:true,apiKey:fostaKey}});
 assert.equal(resFosta.status,200);

 // 2. Save Muse without wiping Fosta
 const museKey='Bearer muse-meta-secret-999';
 const resMuse=await request(uid,settingsPath,{op:'save',settings:{provider:'muse-cookie',model:'muse-spark',enabled:true,apiKey:museKey}});
 assert.equal(resMuse.status,200);

 // 3. Read settings shows both providers in providers map
 const readRes=await request(uid,settingsPath,{op:'read'});
 assert.equal(readRes.status,200);
 const readData=await readRes.json();
 assert.equal(readData.configured,true);
 assert.ok(readData.providers);
 assert.equal(readData.providers['fosta']?.configured,true);
 assert.equal(readData.providers['fosta']?.model,'gpt-6.1-sol');
 assert.equal(readData.providers['muse-cookie']?.configured,true);
 assert.equal(readData.providers['muse-cookie']?.model,'muse-spark');

 // 4. Route with aiProvider: 'personal:fosta' uses Fosta endpoint and key
 const testEnv={...env,ADMIN_UIDS:uid};
 const fostaReply=await request(uid,'/lesson-ask',{...question,aiProvider:'personal:fosta'},testEnv);
 assert.equal(fostaReply.status,200);
 assert.equal(calls.at(-1).url,'https://codex.fosta.app/v1/chat/completions');
 assert.equal(calls.at(-1).headers.Authorization,'Bearer '+fostaKey);

 // 5. Route with aiProvider: 'personal:muse-cookie' uses Muse endpoint and token
 const museReply=await request(uid,'/lesson-ask',{...question,question:'Câu hỏi khác cho Muse',aiProvider:'personal:muse-cookie'},testEnv);
 assert.equal(museReply.status,200);
 assert.match(calls.at(-1).url,/api\.meta\.ai\/v1\/chat\/completions/);
 assert.equal(calls.at(-1).headers.Authorization,'Bearer muse-meta-secret-999');

 // 6. Scoped remove removes only Fosta, keeping Muse active
 const removeFosta=await request(uid,settingsPath,{op:'remove',settings:{provider:'fosta'}});
 assert.equal(removeFosta.status,200);
 const afterRemove=await request(uid,settingsPath,{op:'read'});
 const afterData=await afterRemove.json();
 assert.equal(afterData.configured,true);
 assert.equal(afterData.providers['fosta'],undefined);
 assert.equal(afterData.providers['muse-cookie']?.configured,true);
});

test('fosta reasoning effort splits model and passes reasoning_effort parameter',async()=>{
 const uid='fosta-effort-user';
 const key='fosta-effort-test-key';
 const saved=await request(uid,settingsPath,{op:'save',settings:{provider:'fosta',model:'gpt-6-luna:xhigh',enabled:true,apiKey:key}});
 assert.equal(saved.status,200);
 const testEnv={...env,ADMIN_UIDS:uid};
 const reply=await request(uid,'/lesson-ask',{...question,aiProvider:'personal:fosta',aiModel:'gpt-6-luna:xhigh'},testEnv);
 assert.equal(reply.status,200);
 assert.equal(calls.at(-1).url,'https://codex.fosta.app/v1/chat/completions');
 assert.equal(calls.at(-1).body.model,'gpt-6-luna');
 assert.equal(calls.at(-1).body.reasoning_effort,'xhigh');
});

test('the provider adapters use their own authentication and fixed endpoints',async()=>{
 const payload={systemInstruction:{parts:[{text:'guide'}]},contents:[{role:'user',parts:[{text:'hi'}]}]};
 for(const [provider,endpoint,header] of [
  ['openai','https://api.openai.com/v1/chat/completions','Authorization'],
  ['deepseek','https://api.deepseek.com/chat/completions','Authorization'],
  ['claude','https://api.anthropic.com/v1/messages','x-api-key'],
  ['gemini','https://generativelanguage.googleapis.com/v1beta/models/example:generateContent','x-goog-api-key']
 ]){
  const result=await personalAiGenerate({provider,model:'example',apiKey:'test-key'},payload,async(url,init)=>{
   assert.equal(url,endpoint);
   assert.match(init.headers[header],/test-key$/);
   assert.equal(init.redirect,'manual');
   return Response.json({content:[{type:'text',text:'{}'}],choices:[{message:{content:'{}'}}]});
  });
  assert.equal(result.status,200);
 }
});

test('chat model selection uses verified account roles and keeps the selected Gemini model',async()=>{
 const shared={...env,GEMINI_API_KEY:'fake-shared-gemini',AI_ACCOUNT_ROLES_ENABLED:'true',
  AI_MODEL_FAILOVER_ENABLED:'true',AI_GEMINI_FALLBACK_MODELS:'gemini-3.6-flash'};
 const owner=OWNER_UID;
 const send=(uid,thinking)=>request(uid,'/lesson-ask',{...question,thinking},shared);
 const before=calls.length;
 assert.equal((await send('regular-chat','high')).status,403);
 assert.equal((await send('regular-chat','medium')).status,403);
 assert.equal((await send('regular-chat','gemini-3.8-flash')).status,400);
 assert.equal(calls.length,before);
 assert.equal((await send('regular-chat')).status,200);
 assert.match(calls.at(-1).url,/gemini-3\.1-flash-lite:generateContent$/);
 assert.equal((await request(owner,'/admin/account-role',{uid:'vip-chat',role:'vip'},shared)).status,200);
 assert.equal((await send('vip-chat','medium')).status,200);
 assert.match(calls.at(-1).url,/gemini-3\.5-flash:generateContent$/);
 assert.equal((await send(owner,'high')).status,200);
 assert.match(calls.at(-1).url,/gemini-3\.8-flash:generateContent$/);
});

test('invalid upstream response body is handled separately from connection failures',async()=>{
 const payload={systemInstruction:{parts:[{text:'guide'}]},contents:[]};
 const result=await personalAiGenerate({provider:'fosta',model:'gpt-6-luna',apiKey:'fake'},payload,async()=>new Response('<html>error</html>'));
 assert.equal(result.status,502);
});

test('Cloudflare-compatible redirect handling never forwards the API key',async()=>{
 let requests=0;
 const payload={systemInstruction:{parts:[{text:'guide'}]},contents:[]};
 const result=await personalAiGenerate({provider:'fosta',model:'gpt-6-luna',apiKey:'fake'},payload,async(url,init)=>{
  requests++;
  assert.equal(init.redirect,'manual');
  return new Response(null,{status:307,headers:{Location:'https://elsewhere.test/'}});
 });
 assert.equal(result.status,502);
 assert.equal(requests,1);
});

test('personal chat returns plain text and fenced JSON through the authenticated Worker route',async()=>{
 for(const [index,[content,answer]] of [
  ['Xin chào! Tôi có thể giúp bạn học tiếng Trung.','Xin chào! Tôi có thể giúp bạn học tiếng Trung.'],
  ['Kết quả:\n```json\n{"answer":"Bạn đang học HSK 1.","primaryNodeKey":"level"}\n```','Bạn đang học HSK 1.'],
  ['{"answer":','']
 ].entries()){
  const uid='reply-format-test-'+index;
  const saved=await request(uid,settingsPath,{op:'save',settings:{provider:'fosta',model:'gpt-6-luna',enabled:true,apiKey:'fake-provider-api-key'}});
  assert.equal(saved.status,200);
  personalReply=content;
  try{
   const response=await request(uid,'/lesson-ask',question);
   assert.equal(response.status,answer?200:502);
   if(answer)assert.equal((await response.json()).answer,answer);
  }finally{personalReply='{"answer":"你好"}';}
 }
});

test('personal AI synchronizes for lesson chat, coach review, and wrong answer explanation',async()=>{
 const uid='sync-ai-tester';
 const saved=await request(uid,settingsPath,{op:'save',settings:{provider:'fosta',model:'gpt-6-luna:high',enabled:true,apiKey:'fake-fosta-sync-key'}});
 assert.equal(saved.status,200);

 const callsBefore=calls.length;

 // 1. Lesson chat (giải thích từ vựng trong bài)
 const lessonChatBody={
  question:'Từ này dùng thế nào?',
  hsk:2,
  lesson:{id:'standard-2-1',title:'Bài 1',words:[],content:{context:'你好'}},
  history:[]
 };
 const lessonChatRes=await request(uid,'/lesson-ask',lessonChatBody);
 assert.equal(lessonChatRes.status,200);
 assert.equal((await lessonChatRes.json()).answer,'你好');
 assert.equal(calls.at(-1).url,'https://codex.fosta.app/v1/chat/completions');
 assert.equal(calls.at(-1).body.model,'gpt-6-luna');
 assert.equal(calls.at(-1).body.reasoning_effort,'high');

 // 2. Coach review (chấm / giải thích trắc nghiệm)
 const coachReviewBody={
  question:'Giải thích vì sao đúng sai',
  hsk:2,
  lesson:{id:'coach-review',title:'Ôn tập HSK 2',words:[],content:{observations:[]}},
  history:[]
 };
 const coachRes=await request(uid,'/lesson-ask',coachReviewBody);
 assert.equal(coachRes.status,200);
 assert.equal((await coachRes.json()).answer,'你好');
 assert.equal(calls.at(-1).url,'https://codex.fosta.app/v1/chat/completions');

 // 3. Wrong answer explanation (giải thích câu sai)
 const wrongExamBody={
  question:'Giải thích câu sai này',
  hsk:2,
  lesson:{id:'wrong-explain-q1',title:'Giải thích câu sai',words:[],content:{mode:'wrong-answer-explanation'}},
  history:[]
 };
 const wrongRes=await request(uid,'/lesson-ask',wrongExamBody);
 assert.equal(wrongRes.status,200);
 assert.equal((await wrongRes.json()).answer,'你好');
 assert.equal(calls.at(-1).url,'https://codex.fosta.app/v1/chat/completions');

 assert.equal(calls.length,callsBefore+3);
});

test('personal AI returning plain text for lesson chat is cleanly unwrapped into answer',async()=>{
 const uid='plain-text-lesson-tester';
 await request(uid,settingsPath,{op:'save',settings:{provider:'fosta',model:'gpt-6-luna',enabled:true,apiKey:'fake-fosta-key'}});
 personalReply='Từ "你好" dùng để chào hỏi trang trọng trong tiếng Trung.';
 try{
  const res=await request(uid,'/lesson-ask',{
   question:'Giải thích từ 你好',
   hsk:1,
   lesson:{id:'standard-1-1',title:'Bài 1',words:[],content:{}},
   history:[]
  });
  assert.equal(res.status,200);
  assert.equal((await res.json()).answer,'Từ "你好" dùng để chào hỏi trang trọng trong tiếng Trung.');
 }finally{personalReply='{"answer":"你好"}';}
});


test('custom OpenAI-compatible provider saves custom endpoint, normalizes URL, and routes chat',async()=>{
 const uid='custom-router-user';
 const key='sk-onekey-your-api-key';
 const customEndpoint='https://literouter.fun/v1/chat/completions';
 const customModel='deepseek-v4.1';

 // 1. Reject invalid / SSRF endpoints
 assert.equal((await request(uid,settingsPath,{op:'save',settings:{provider:'custom',endpoint:'http://localhost:8000/v1',model:customModel,enabled:true,apiKey:key}})).status,400);
 assert.equal((await request(uid,settingsPath,{op:'save',settings:{provider:'custom',endpoint:'http://127.0.0.1/v1',model:customModel,enabled:true,apiKey:key}})).status,400);
 assert.equal((await request(uid,settingsPath,{op:'save',settings:{provider:'custom',endpoint:'http://169.254.169.254/latest/meta-data',model:customModel,enabled:true,apiKey:key}})).status,400);
 assert.equal((await request(uid,settingsPath,{op:'save',settings:{provider:'custom',model:customModel,enabled:true,apiKey:key}})).status,400);

 // 2. Save custom provider
 const saveRes=await request(uid,settingsPath,{op:'save',settings:{provider:'custom',endpoint:customEndpoint,model:customModel,enabled:true,apiKey:key}});
 assert.equal(saveRes.status,200);
 const saveJson=await saveRes.json();
 assert.equal(saveJson.configured,true);
 assert.equal(saveJson.enabled,true);
 assert.equal(saveJson.provider,'custom');
 assert.equal(saveJson.model,customModel);
 assert.equal(saveJson.endpoint,customEndpoint);

 // 3. Read settings shows custom provider in providers map
 const readRes=await request(uid,settingsPath,{op:'read'});
 assert.equal(readRes.status,200);
 const readJson=await readRes.json();
 assert.equal(readJson.providers?.custom?.configured,true);
 assert.equal(readJson.providers?.custom?.endpoint,customEndpoint);
 assert.equal(readJson.providers?.custom?.model,customModel);

 // 4. Route with aiProvider: 'personal:custom'
 const testEnv={...env,ADMIN_UIDS:uid};
 const reply=await request(uid,'/lesson-ask',{...question,aiProvider:'personal:custom'},testEnv);
 assert.equal(reply.status,200);
 assert.equal(calls.at(-1).url,customEndpoint);
 assert.equal(calls.at(-1).headers.Authorization,'Bearer '+key);
 assert.equal(calls.at(-1).body.model,customModel);
 assert.equal(calls.at(-1).body.stream,false);

 // 5. Normalize endpoint when user provides base URL without /chat/completions
 const uid2='custom-router-user-2';
 const saveBaseRes=await request(uid2,settingsPath,{op:'save',settings:{provider:'custom',endpoint:'https://literouter.fun/v1',model:'deepseek/deepseek-chat',enabled:true,apiKey:key}});
 assert.equal(saveBaseRes.status,200);
 const testEnv2={...env,ADMIN_UIDS:uid2};
 const reply2=await request(uid2,'/lesson-ask',{...question,aiProvider:'personal:custom'},testEnv2);
 assert.equal(reply2.status,200);
 assert.equal(calls.at(-1).url,'https://literouter.fun/v1/chat/completions');
 assert.equal(calls.at(-1).body.model,'deepseek/deepseek-chat');
});

test('settings op: models fetches supported models with provided or stored credentials',async()=>{
 const fostaRes=await request('alice',settingsPath,{op:'models',settings:{provider:'fosta'}});
 assert.equal(fostaRes.status,200);
 const fostaData=await fostaRes.json();
 assert.equal(fostaData.ok,true);
 assert.ok(Array.isArray(fostaData.models));
 assert.ok(fostaData.models.some(m=>m.id==='gpt-6-luna'));

 const customRes=await request('alice',settingsPath,{
  op:'models',
  settings:{
   provider:'custom',
   endpoint:'https://literouter.fun/api/v1',
   apiKey:'sk-custom-test-key'
  }
 });
 assert.equal(customRes.status,200);
 const customData=await customRes.json();
 assert.equal(customData.ok,true);
 assert.equal(customData.models.length,2);
 assert.equal(customData.models[0].id,'deepseek-v4.1-flash-1017');
 assert.equal(calls.at(-1).url,'https://literouter.fun/api/v1/models');
 assert.equal(calls.at(-1).headers.Authorization,'Bearer sk-custom-test-key');

 const uid3='custom-saved-models-uid';
 await request(uid3,settingsPath,{
  op:'save',
  settings:{
   provider:'custom',
   endpoint:'https://literouter.fun/v1/chat/completions',
   model:'deepseek-v4.1-flash-1017',
   enabled:true,
   apiKey:'sk-saved-key-12345'
  }
 });
 const savedRes=await request(uid3,settingsPath,{
  op:'models',
  settings:{provider:'custom'}
 });
 assert.equal(savedRes.status,200);
 const savedData=await savedRes.json();
 assert.equal(savedData.ok,true);
 assert.equal(savedData.models[0].id,'deepseek-v4.1-flash-1017');
 assert.equal(calls.at(-1).url,'https://literouter.fun/v1/models');
 assert.equal(calls.at(-1).headers.Authorization,'Bearer sk-saved-key-12345');
});

test('sentence-editor personal fallback keeps real source/model and never falls back twice',async()=>{
 const sentencePayload=(questionText,providerArg='personal:custom')=>({
  question:questionText,
  hsk:3,
  aiProvider:providerArg,
  lesson:{id:'sentence-editor',title:'Sửa câu',words:[],content:{mode:'sentence-editor'}},
  history:[]
 });
 const validReviewJson=JSON.stringify({
  summary:'Nên sửa lại trợ từ.',
  suggestions:[{kind:'fix',original:'我去学校了昨天',replacement:'我昨天去学校了',reason:'Trạng ngữ thời gian đặt trước động từ.'}]
 });

 // 1. Personal provider succeeds -> keeps personal provider & model
 const uidOk='sentence-ok-uid';
 await request(uidOk,settingsPath,{op:'save',settings:{provider:'custom',endpoint:'https://custom-ok.test/v1',model:'deepseek-v4.1-flash-1017',enabled:true,apiKey:'sk-ok-key-12345'}});
 personalReply=validReviewJson;
 const okRes=await request(uidOk,'/lesson-ask',sentencePayload('我去学校了昨天'),{...env,GEMINI_API_KEY:'fake-gem-key',ADMIN_UIDS:uidOk});
 assert.equal(okRes.status,200);
 const okData=await okRes.json();
 assert.deepEqual(okData.aiSource,{provider:'custom',model:'deepseek-v4.1-flash-1017'});

 // 2. Personal provider returns unanchored format -> falls back ONCE to Gemini and reports Gemini model (not custom model)
 personalReply='not valid json at all';
 const callsBeforeFallback=calls.length;
 const fbHandler=createHandler(async(url,init)=>{
  if(String(url).includes('identitytoolkit')){
   const token=JSON.parse(init.body).idToken;
   const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());
   return Response.json({users:[{localId:claims.sub}]});
  }
  calls.push({url,headers:init.headers,body:init?.body?JSON.parse(init.body):null,redirect:init.redirect});
  if(String(url).includes('generativelanguage')){
   return Response.json({modelVersion:'gemini-3.1-flash-lite',candidates:[{content:{parts:[{text:validReviewJson}]}}]});
  }
  return Response.json({choices:[{message:{content:'plain invalid text'}}]});
 });
 const claims={aud:'hsk-flashcards-44631',iss:'https://securetoken.google.com/hsk-flashcards-44631',sub:uidOk,exp:Math.floor(Date.now()/1000)+3600};
 const token='header.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.signature';
 const fbRes=await fbHandler(new Request('https://worker.test/lesson-ask',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token},body:JSON.stringify(sentencePayload('我去学校了昨天'))}),{...env,GEMINI_API_KEY:'fake-gem-key',ADMIN_UIDS:uidOk});
 assert.equal(fbRes.status,200);
 const fbData=await fbRes.json();
 assert.deepEqual(fbData.aiSource,{provider:'gemini',model:'gemini-3.1-flash-lite'});
 const geminiCalls=calls.slice(callsBeforeFallback).filter(c=>String(c.url).includes('generativelanguage'));
 assert.equal(geminiCalls.length,1);

 // 3. If Gemini fallback itself fails (500) after personal provider fails (502), no second Gemini fallback is fired
 const callsBeforeFail=calls.length;
 const failHandler=createHandler(async(url,init)=>{
  if(String(url).includes('identitytoolkit')){
   const t=JSON.parse(init.body).idToken;
   const c=JSON.parse(Buffer.from(t.split('.')[1],'base64url').toString());
   return Response.json({users:[{localId:c.sub}]});
  }
  calls.push({url,headers:init.headers,body:init?.body?JSON.parse(init.body):null,redirect:init.redirect});
  if(String(url).includes('generativelanguage'))return new Response(JSON.stringify({error:{message:'Gemini down'}}),{status:500});
  return new Response(JSON.stringify({error:{message:'Upstream down'}}),{status:502});
 });
 const failRes=await failHandler(new Request('https://worker.test/lesson-ask',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token},body:JSON.stringify(sentencePayload('我去学校了昨天'))}),{...env,GEMINI_API_KEY:'fake-gem-key',ADMIN_UIDS:uidOk});
 assert.equal(failRes.status,502);
 const failGeminiCalls=calls.slice(callsBeforeFail).filter(c=>String(c.url).includes('generativelanguage'));
 assert.equal(failGeminiCalls.length,1);
});

test('all personal providers keep priority without premature Gemini fallback and respect compatibility fixes',async()=>{
 const uid='all-providers-uid';
 const longText='今天我去图书馆学习汉语。'.repeat(60);
 const validReviewJson=JSON.stringify({
  summary:'Câu viết tự nhiên, có thể tinh chỉnh nhẹ.',
  suggestions:[{kind:'natural',original:'今天我去图书馆学习汉语。',replacement:'我今天去图书馆学汉语。',reason:'Ngắn gọn và tự nhiên hơn.'}]
 });
 const makeToken=sub=>{
  const claims={aud:'hsk-flashcards-44631',iss:'https://securetoken.google.com/hsk-flashcards-44631',sub,exp:Math.floor(Date.now()/1000)+3600};
  return 'header.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.signature';
 };
 const token=makeToken(uid);

 // 1. OpenAI o3-mini omits temperature so it does not 400 and fall back to Gemini
 await request(uid,settingsPath,{op:'save',settings:{provider:'openai',model:'o3-mini',enabled:true,apiKey:'sk-openai-test-12345'}});
 const openAiCalls=[];
 const openAiHandler=createHandler(async(url,init)=>{
  if(String(url).includes('identitytoolkit'))return Response.json({users:[{localId:uid}]});
  const body=init?.body?JSON.parse(init.body):null;
  openAiCalls.push({url:String(url),body});
  if(String(url).includes('generativelanguage'))throw new Error('Should not fall back to Gemini');
  return Response.json({choices:[{message:{content:validReviewJson}}]});
 });
 const openAiRes=await openAiHandler(new Request('https://worker.test/lesson-ask',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token},body:JSON.stringify({question:'今天我去图书馆学习汉语。',hsk:3,aiProvider:'personal:openai',lesson:{id:'sentence-editor',title:'Sửa câu',words:[],content:{mode:'sentence-editor'}},history:[]})}),{...env,GEMINI_API_KEY:'fake-gem-key',ADMIN_UIDS:uid});
 assert.equal(openAiRes.status,200);
 const openAiData=await openAiRes.json();
 assert.deepEqual(openAiData.aiSource,{provider:'openai',model:'o3-mini'});
 assert.equal(openAiData.fallbackFrom,undefined);
 assert.equal(openAiCalls.length,1);
 assert.equal(openAiCalls[0].body.temperature,undefined);

 // 2. Claude scales max_tokens >= 2400 for long drafts and keeps Claude as aiSource
 await request(uid,settingsPath,{op:'save',settings:{provider:'claude',model:'claude-sonnet-4-6',enabled:true,apiKey:'sk-ant-test-12345'}});
 const claudeCalls=[];
 const claudeHandler=createHandler(async(url,init)=>{
  if(String(url).includes('identitytoolkit'))return Response.json({users:[{localId:uid}]});
  const body=init?.body?JSON.parse(init.body):null;
  claudeCalls.push({url:String(url),body});
  if(String(url).includes('generativelanguage'))throw new Error('Should not fall back to Gemini');
  return Response.json({content:[{type:'text',text:validReviewJson}]});
 });
 const claudeRes=await claudeHandler(new Request('https://worker.test/lesson-ask',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token},body:JSON.stringify({question:longText,hsk:4,aiProvider:'personal:claude',lesson:{id:'sentence-editor',title:'Sửa câu',words:[],content:{mode:'sentence-editor'}},history:[]})}),{...env,GEMINI_API_KEY:'fake-gem-key',ADMIN_UIDS:uid});
 assert.equal(claudeRes.status,200);
 const claudeData=await claudeRes.json();
 assert.deepEqual(claudeData.aiSource,{provider:'claude',model:'claude-sonnet-4-6'});
 assert.equal(claudeData.fallbackFrom,undefined);
 assert.equal(claudeCalls.length,1);
 assert.ok(Number(claudeCalls[0].body.max_tokens)>=2400);

 // 3. chatgpt-cookie falls back to Gemini only when upstream fails and reports fallbackFrom
 await request(uid,settingsPath,{op:'save',settings:{provider:'chatgpt-cookie',model:'gpt-5-2',enabled:true,apiKey:'__Host-next-auth.session-token=fake-session-cookie; oai-did=fake-did'}});
 const cookieCalls=[];
 const cookieFailHandler=createHandler(async(url,init)=>{
  if(String(url).includes('identitytoolkit'))return Response.json({users:[{localId:uid}]});
  cookieCalls.push(String(url));
  if(String(url).includes('generativelanguage')){
   return Response.json({modelVersion:'gemini-3.1-flash-lite',candidates:[{content:{parts:[{text:validReviewJson}]}}]});
  }
  return new Response('Upstream error',{status:502});
 });
 const cookieRes=await cookieFailHandler(new Request('https://worker.test/lesson-ask',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token},body:JSON.stringify({question:'今天我去图书馆学习汉语。',hsk:3,aiProvider:'personal:chatgpt-cookie',lesson:{id:'sentence-editor',title:'Sửa câu',words:[],content:{mode:'sentence-editor'}},history:[]})}),{...env,GEMINI_API_KEY:'fake-gem-key',ADMIN_UIDS:uid});
 assert.equal(cookieRes.status,200);
 const cookieData=await cookieRes.json();
 assert.deepEqual(cookieData.aiSource,{provider:'gemini',model:'gemini-3.1-flash-lite'});
 assert.equal(cookieData.fallbackFrom,'chatgpt-cookie');
 assert.equal(cookieCalls.filter(u=>u.includes('generativelanguage')).length,1);
});

test('consolidated provider model discovery preserves probe filters, headers, redirects and fetch descriptions',async()=>{
 const seen=[];
 const mockFetch=async(url,init)=>{
  seen.push({url:String(url),headers:init?.headers||{},redirect:init?.redirect});
  if(String(url).includes('api.openai.com/v1/models')){
   return Response.json({data:[{id:'gpt-4o-mini'},{id:'gpt-4o'},{id:'whisper-1'}]});
  }
  if(String(url).includes('api.deepseek.com/models')){
   return Response.json({data:[{id:'deepseek-chat',owned_by:'deepseek'},{id:'other-model',owned_by:'other'},{id:'deepseek-reasoner',owned_by:'deepseek'}]});
  }
  if(String(url).includes('generativelanguage.googleapis.com/v1beta/models')){
   return Response.json({models:[
    {name:'models/gemini-2.5-flash',displayName:'Gemini 2.5 Flash',supportedGenerationMethods:['generateContent']},
    {name:'models/gemini-custom-preview',displayName:'Gemini Custom',supportedGenerationMethods:['generateContent']},
    {name:'models/embedding-001',displayName:'Embed',supportedGenerationMethods:['embedContent']}
   ]});
  }
  if(String(url).includes('api.anthropic.com/v1/models')){
   return Response.json({data:[{id:'claude-3-7-sonnet-latest',display_name:'Claude 3.7 Sonnet'},{id:'ignored',display_name:'Other'}]});
  }
  return new Response('not found',{status:404});
 };

 const oaModels=await fetchPersonalAiModels({provider:'openai',apiKey:'sk-oa-test'},{fetchFn:mockFetch});
 assert.deepEqual(oaModels,[{id:'gpt-4o-mini',description:''},{id:'gpt-4o',description:''}]);
 assert.equal(seen.at(-1).redirect,'follow');
 assert.equal(seen.at(-1).headers.Authorization,'Bearer sk-oa-test');

 const dsModels=await fetchPersonalAiModels({provider:'deepseek',apiKey:'sk-ds-test'},{fetchFn:mockFetch});
 assert.deepEqual(dsModels,[
  {id:'deepseek-chat',description:'Nhà phát triển: deepseek'},
  {id:'other-model',description:'Nhà phát triển: other'},
  {id:'deepseek-reasoner',description:'Nhà phát triển: deepseek'}
 ]);

 const gmModels=await fetchPersonalAiModels({provider:'gemini',apiKey:'gm-key-test'},{fetchFn:mockFetch});
 assert.deepEqual(gmModels,[
  {id:'gemini-2.5-flash',description:'Gemini 2.5 Flash'},
  {id:'gemini-custom-preview',description:'Gemini Custom'}
 ]);
 assert.equal(seen.at(-1).headers['x-goog-api-key'],'gm-key-test');

 const claudeModels=await fetchPersonalAiModels({provider:'claude',apiKey:'sk-ant-test'},{fetchFn:mockFetch});
 assert.deepEqual(claudeModels,[{id:'claude-3-7-sonnet-latest',description:'Claude 3.7 Sonnet'}]);
 assert.equal(seen.at(-1).headers['x-api-key'],'sk-ant-test');
 assert.equal(seen.at(-1).headers['anthropic-version'],'2023-06-01');

 const dsProbe=await probePersonalAiCapabilities({enabled:true,provider:'deepseek',apiKey:'sk-ds-probe',model:'deepseek-chat'},{fetchFn:mockFetch,now:()=>1000});
 assert.deepEqual(dsProbe,{models:['deepseek-chat','deepseek-reasoner']});
 assert.equal(seen.at(-1).redirect,'manual');

 const gmProbe=await probePersonalAiCapabilities({enabled:true,provider:'gemini',apiKey:'gm-key-probe',model:'gemini-2.5-flash'},{fetchFn:mockFetch,now:()=>1000});
 assert.deepEqual(gmProbe,{models:['gemini-2.5-flash']});
 assert.equal(seen.at(-1).redirect,'manual');

 const claudeProbe=await probePersonalAiCapabilities({enabled:true,provider:'claude',apiKey:'sk-ant-probe',model:'claude-3-7-sonnet-latest'},{fetchFn:mockFetch,now:()=>1000});
 assert.deepEqual(claudeProbe,{models:['claude-3-7-sonnet-latest']});
 assert.equal(seen.at(-1).redirect,'manual');

 // Probe swallows HTTP failures while fetchPersonalAiModels surfaces them
 const failProbe=await probePersonalAiCapabilities({enabled:true,provider:'openai',apiKey:'sk-fail-probe',model:'gpt-4o'},{fetchFn:async()=>new Response('',{status:401}),now:()=>1000});
 assert.deepEqual(failProbe,{});
 await assert.rejects(()=>fetchPersonalAiModels({provider:'openai',apiKey:'sk-fail-fetch'},{fetchFn:async()=>new Response('',{status:401})}),/HTTP 401/);
 await assert.rejects(()=>fetchPersonalAiModels({provider:'custom',apiKey:'sk-c',endpoint:''},{fetchFn:mockFetch}),/Endpoint/);

 // Static provider catalogs return cloned entries
 const cookieModels=await fetchPersonalAiModels({provider:'chatgpt-cookie',apiKey:'cookie-val'});
 assert.ok(cookieModels.some(m=>m.id==='gpt-6'));
 cookieModels[0].id='mutated';
 const cookieModelsAgain=await fetchPersonalAiModels({provider:'chatgpt-cookie',apiKey:'cookie-val'});
 assert.notEqual(cookieModelsAgain[0].id,'mutated');
});

test('/ai-providers and /account-role return consistent personal provider capability summaries',async()=>{
 const uid='providers-sync-user';
 await request(uid,settingsPath,{op:'save',settings:{provider:'fosta',model:'gpt-6-luna',enabled:true,apiKey:'fosta-sync-key-123'}});
 const providersRes=await request(uid,'/ai-providers',{});
 assert.equal(providersRes.status,200);
 const providersData=await providersRes.json();
 const roleRes=await request(uid,'/account-role',{});
 assert.equal(roleRes.status,200);
 const roleData=await roleRes.json();
 assert.deepEqual(roleData.providers,providersData);
 assert.deepEqual(providersData.personal.models,['gpt-6-luna','gpt-6-astra','gpt-6.1-sol','gpt-6.2-sol','gpt-6.2-astra']);
});

test('/ai-providers returns configured personal provider promptly even if capability probe hangs',async()=>{
 const hangingWorker=createHandler(async(url,init)=>{
  if(String(url).includes('identitytoolkit')){
   const token=JSON.parse(init.body).idToken;
   const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());
   return Response.json({users:[{localId:claims.sub}]});
  }
  return new Promise((_,reject)=>{
   init?.signal?.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true});
  });
 });
 const callHanging=(uid,path,body)=>{
  const claims={aud:'hsk-flashcards-44631',iss:'https://securetoken.google.com/hsk-flashcards-44631',sub:uid,exp:Math.floor(Date.now()/1000)+3600};
  const token='header.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.signature';
  return hangingWorker(new Request('https://worker.test'+path,{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token},body:JSON.stringify(body)}),{...env,GEMINI_API_KEY:'fake-gemini'});
 };
 const saveRes=await callHanging('hanging-probe-user',settingsPath,{op:'save',settings:{provider:'openai',model:'gpt-4o-mini',enabled:true,apiKey:'sk-hanging-test-key'}});
 assert.equal(saveRes.status,200);
 const started=Date.now();
 const providersRes=await callHanging('hanging-probe-user','/ai-providers',{});
 const elapsed=Date.now()-started;
 assert.equal(providersRes.status,200);
 assert.ok(elapsed<5000,'must bound hanging probe and return quickly, took '+elapsed+'ms');
 const data=await providersRes.json();
 assert.equal(data.system.gemini.available,true);
 assert.equal(data.personal.configured,true);
 assert.equal(data.personal.enabled,true);
 assert.equal(data.personal.provider,'openai');
});
