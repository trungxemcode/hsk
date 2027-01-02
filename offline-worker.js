const OFFLINE_VERSION='hsk-offline-5-8-3';
const OFFLINE_FILES=["redesign.css", "redesign.js", "vendor/fonts/inter-latin.woff2", "vendor/fonts/inter-latin-ext.woff2", "vendor/fonts/inter-vietnamese.woff2", "vendor/fonts/Inter-OFL.txt", "src/modules/music/music-core.js", "src/modules/music/music-lyrics-core.js", "vendor/pinyin-pro/pinyin-pro.js", "src/modules/music/music-lyrics-ui.js", "src/modules/music/music-transcript.js", "src/modules/music/music-soundcloud.js", "src/modules/music/music.js", "music.css", "music-lyrics.css", "music-config.json", "content/music/lesson-template.json", "src/modules/planner/planner-core.js", "src/modules/planner/planner.js", "index.html", "app-hoc-hsk.html", "src/seo-landing.css", "src/seo-news.css", "src/seo-offline-prewarm.js", "tin-tuc-hsk.html", "luyen-thi-hsk-1-mien-phi.html", "luyen-thi-hsk-2-mien-phi.html", "luyen-thi-hsk-3-mien-phi.html", "luyen-thi-hsk-4-mien-phi.html", "luyen-thi-hsk-5-mien-phi.html", "luyen-thi-hsk-6-mien-phi.html", "sua-cau-tieng-trung-ai.html", "phan-biet-tu-de-nham-hsk.html", "tap-viet-chu-han-online.html", "src/modules/practice/question-adapter.mjs", "src/shared/tutor-contracts.mjs", "studio-layout.css", "src/modules/shell/studio.js", "src/modules/speech/speech.js", "speech.css", "src/modules/speaking/pitch-core.js", "src/modules/speaking/mandarin-asr-worker.js", "src/modules/speaking/speech-recorder.js", "src/modules/speaking/shadowing.js", "speaking.css", "speaking-asr-config.json", "style.css", "mobile-layout.css", "src/modules/shell/mobile-layout.js", "src/modules/admin/admin-core.js", "src/modules/admin/admin.js", "src/modules/account/account.js", "src/modules/account/personal-ai-settings.js", "src/modules/account/lockscreen-vocab-core.js", "src/modules/account/account-core.js", "account-config.json", "loader.js", "src/modules/practice/hsk3-examples.js", "app.js", "push.js", "offline.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "push-config.json", "content/data/words.js", "content/data/wordFrequency.js", "content/data/dictionarySupplement.js", "content/data/checkedPracticeExamples.js", "content/data/exampleMetadata.js", "content/data/wordRelationsData.js", "content/data/usageFactsData.js", "content/data/confusableGroups.js", "content/data/contextQuizBank.js", "content/data/visualConfusions.js", "content/data/visualConfusions.js.gz", "content/data/hskConfusionIndex.js", "content/data/hskConfusionIndex.js.gz", "hanzi-data-notice.html", "hanzi-data-LGPL.txt", "hanzi-data-GPL.txt", "hanzi-data-APL.txt", "content/data/words.js.gz", "content/data/wordFrequency.js.gz", "content/data/dictionarySupplement.js.gz", "content/data/checkedPracticeExamples.js.gz", "content/data/exampleMetadata.js.gz", "content/data/wordRelationsData.js.gz", "content/data/usageFactsData.js.gz", "content/data/confusableGroups.js.gz", "content/data/contextQuizBank.js.gz", "content/data/sense-examples/00.json.gz", "content/data/sense-examples/01.json.gz", "content/data/sense-examples/02.json.gz", "content/data/sense-examples/03.json.gz", "content/data/sense-examples/04.json.gz", "content/data/sense-examples/05.json.gz", "content/data/sense-examples/06.json.gz", "content/data/sense-examples/07.json.gz", "content/data/sense-examples/08.json.gz", "content/data/sense-examples/09.json.gz", "content/data/sense-examples/10.json.gz", "content/data/sense-examples/11.json.gz", "content/data/sense-examples/12.json.gz", "content/data/sense-examples/13.json.gz", "content/data/sense-examples/14.json.gz", "content/data/sense-examples/15.json.gz", "content/data/sense-examples/16.json.gz", "content/data/sense-examples/17.json.gz", "content/data/sense-examples/18.json.gz", "content/data/sense-examples/19.json.gz", "content/data/sense-examples/20.json.gz", "content/data/sense-examples/21.json.gz", "content/data/sense-examples/22.json.gz", "content/data/sense-examples/23.json.gz", "content/data/sense-examples/24.json.gz", "content/data/sense-examples/25.json.gz", "content/data/sense-examples/26.json.gz", "content/data/sense-examples/27.json.gz", "content/data/sense-examples/28.json.gz", "content/data/sense-examples/29.json.gz", "content/data/sense-examples/30.json.gz", "content/data/sense-examples/31.json.gz", "src/modules/translation/translator.js", "src/modules/translation/ocr.js", "translation-config.json", "src/modules/translation/lesson-chat.js", "lesson-chat.css", "src/modules/lessons/lessons.js", "lessons-data.json", "src/modules/lessons/lesson-mastery.js", "lesson-content-hsk1.json", "lesson-content-hsk2.json", "lesson-content-hsk3.json", "lesson-content-hsk4.json", "lesson-content-hsk5.json", "lesson-content-hsk6.json", "handwriting.css", "src/modules/handwriting/handwriting.js", "src/modules/handwriting/handwriting-core.js", "handwriting-worker.js", "src/modules/handwriting/handwriting-learning.js", "handwriting-data.json", "handwriting-learned.json", "handwriting-external.json", "handwriting-data-LGPL.txt", "handwriting-notice.html", "src/modules/handwriting/handwriting-neural-core.js", "src/modules/handwriting/handwriting-neural.js", "handwriting-neural-config.json", "handwriting-neural-characters.json", "handwriting-model-APACHE.txt", "handwriting-runtime-MIT.txt", "handwriting-runtime-notices.txt", "src/modules/exams/exam-bank.js", "src/modules/exams/exam-core.js", "src/modules/exams/exam.js", "exam.css", "src/modules/lessons/lesson-mini.js", "lesson-mini-data.json", "src/modules/ai-coach/ai-coach-core.js", "src/modules/ai-coach/ai-coach-images.js", "src/modules/ai-coach/ai-coach.js", "src/modules/ai-coach/ai-teacher.js", "src/modules/shell/mobile-dock.js", "src/modules/exams/exam-expansion.js", "src/modules/ai-coach/coach-profile.js", "src/modules/ai-coach/tutor-loop-engine.js", "src/modules/exams/drive-exam.js", "drive-exam-data.json.gz", "src/modules/exams/drive-audio.js", "drive-audio-data.json", "src/modules/dictionary/open-dictionary-core.js", "src/modules/dictionary/open-dictionary.js", "open-dictionary.css", "open-dictionary-notice.html", "src/modules/notebook/notebook.js", "notebook.css", "src/modules/account/study-sync-core.js", "src/modules/account/study-sync.js", "ui-buttons.css", "src/modules/notebook/notebook-tools-core.js", "src/modules/notebook/notebook-factory.js", "notebook-factory.css", "src/modules/backup/backup-core.js", "src/modules/backup/backup-restore.js", "hanzi-writer.min.js", "src/modules/handwriting/writing-practice.js", "writing-practice.css", "writing-starter.json", "writing-library-LICENSE.txt", "writing-data-LICENSE.txt", "src/modules/placement/placement-core.js", "src/modules/placement/placement.js", "placement.css", "src/modules/passive/passive-core.js", "src/modules/passive/passive.js", "passive.css", "src/modules/shell/mobile-ux.js", "mobile-ux.css", "src/modules/shell/home-overview.js", "home-overview.css", "src/modules/practice/practice-games-core.js", "src/modules/practice/practice-games.js", "practice-games.css", "src/modules/practice/practice-selector.js", "src/modules/practice/practice-generator-core.js", "practice-selector.css", "src/modules/practice/study4-practice.js", "study4-tests-data.json.gz", "src/modules/lessons/lesson-guided-core.js", "src/modules/lessons/lesson-guided.js", "lesson-guided.css", "src/modules/lessons/lesson-custom-core.js", "src/modules/lessons/lesson-custom.js", "lesson-custom.css", "src/modules/reading/real-reading-variety-core.js", "src/modules/reading/real-reading.js", "src/modules/reading/original-reading.js", "real-reading.css", "src/utils/text.js", "src/utils/format.js", "src/utils/ai-config.js", "src/modules/dictionary/search-core.js", "src/ui/dictionary-relations.js", "src/modules/speech/voice-store.js", "src/modules/speech/voice-manager.js", "src/modules/speech/vi-voice-manager.js", "src/modules/speech/voice-settings.js", "src/modules/speech/voice-pack-worker.js", "src/modules/speech/voice-model-transport.js", "src/modules/speech/voice-catalog.json", "src/modules/speech/vi-voice-catalog.json", "vendor/vietnamese-voices/vi-resources.json.gz", "src/modules/speech/voice-model.js", "content/voice-demos/zm_yunjian.mp3", "storage-cleanup.css", "src/modules/shell/storage-cleanup.js", "src/modules/shell/legacy-music-cleanup.js", "site-design-live.js", "site-design-config.json", "src/modules/shell/feature-page.js", "ai-qa.css", "sentence-editor.css", "src/modules/translation/sentence-editor.js", "src/modules/translation/sentence-review-core.js", "src/modules/ai-coach/ai-qa-core.js", "src/modules/ai-coach/ai-qa.js", "src/modules/ai-coach/qa-projects.js", "src/modules/ai-coach/qa-project-sources.js", "src/modules/ai-coach/ai-provider-picker.js", "src/modules/ai-coach/qa-intent-router.js", "src/modules/ai-coach/qa-understanding-memory.js", "src/modules/ai-coach/ai-qa-suggestions-ui.js", "podcast.css", "src/modules/podcast/podcast-core.js", "src/modules/podcast/podcast.js", "admin.html", "admin-portal.css", "src/modules/admin/admin-portal-core.js", "src/modules/admin/admin-portal.js", "src/modules/admin/resource-sync.js", "seo-landing.css", "seo-offline-prewarm.js", "tra-diem-hsk.html", "srs-methods.css", "src/modules/practice/srs-methods-core.js", "content/drive-hsk/audio/H31001-11.mp3", "content/drive-hsk/audio/H31001-12.mp3", "content/drive-hsk/audio/H31001-13.mp3", "content/drive-hsk/audio/H31001-14.mp3", "content/drive-hsk/audio/H31001-15.mp3", "content/drive-hsk/audio/H31001-16.mp3", "content/drive-hsk/audio/H31001-17.mp3", "content/drive-hsk/audio/H31001-18.mp3", "content/drive-hsk/audio/H31001-19.mp3", "content/drive-hsk/audio/H31001-20.mp3", "content/drive-hsk/H10901.json", "content/drive-hsk/H10902.json", "content/drive-hsk/H11003.json", "content/drive-hsk/H11004.json", "content/drive-hsk/H11005.json", "content/drive-hsk/H11006.json", "content/drive-hsk/H11007.json", "content/drive-hsk/H11008.json", "content/drive-hsk/H11329.json", "content/drive-hsk/H11330.json", "content/drive-hsk/H11331.json", "content/drive-hsk/H11332.json", "content/drive-hsk/H11334.json"];
const OFFLINE_ALIASES={"backup-core.js":"src/modules/backup/backup-core.js","backup-restore.js":"src/modules/backup/backup-restore.js","words.js":"content/data/words.js","words.js.gz":"content/data/words.js.gz","dictionarySupplement.js":"content/data/dictionarySupplement.js","dictionarySupplement.js.gz":"content/data/dictionarySupplement.js.gz","checkedPracticeExamples.js":"content/data/checkedPracticeExamples.js","checkedPracticeExamples.js.gz":"content/data/checkedPracticeExamples.js.gz","exampleMetadata.js":"content/data/exampleMetadata.js","exampleMetadata.js.gz":"content/data/exampleMetadata.js.gz","wordRelationsData.js":"content/data/wordRelationsData.js","wordRelationsData.js.gz":"content/data/wordRelationsData.js.gz","usageFactsData.js":"content/data/usageFactsData.js","usageFactsData.js.gz":"content/data/usageFactsData.js.gz","confusableGroups.js":"content/data/confusableGroups.js","confusableGroups.js.gz":"content/data/confusableGroups.js.gz","contextQuizBank.js":"content/data/contextQuizBank.js","contextQuizBank.js.gz":"content/data/contextQuizBank.js.gz","visualConfusions.js":"content/data/visualConfusions.js","visualConfusions.js.gz":"content/data/visualConfusions.js.gz","hskConfusionIndex.js":"content/data/hskConfusionIndex.js","hskConfusionIndex.js.gz":"content/data/hskConfusionIndex.js.gz","account.js":"src/modules/account/account.js","account-core.js":"src/modules/account/account-core.js","study-sync.js":"src/modules/account/study-sync.js","study-sync-core.js":"src/modules/account/study-sync-core.js","admin.js":"src/modules/admin/admin.js","admin-core.js":"src/modules/admin/admin-core.js","ai-coach.js":"src/modules/ai-coach/ai-coach.js","ai-teacher.js":"src/modules/ai-coach/ai-teacher.js","ai-coach-core.js":"src/modules/ai-coach/ai-coach-core.js","coach-profile.js":"src/modules/ai-coach/coach-profile.js","open-dictionary.js":"src/modules/dictionary/open-dictionary.js","open-dictionary-core.js":"src/modules/dictionary/open-dictionary-core.js","lessons.js":"src/modules/lessons/lessons.js","lesson-mastery.js":"src/modules/lessons/lesson-mastery.js","lesson-mini.js":"src/modules/lessons/lesson-mini.js","lesson-guided.js":"src/modules/lessons/lesson-guided.js","lesson-guided-core.js":"src/modules/lessons/lesson-guided-core.js","notebook.js":"src/modules/notebook/notebook.js","notebook-tools-core.js":"src/modules/notebook/notebook-tools-core.js","notebook-factory.js":"src/modules/notebook/notebook-factory.js","exam.js":"src/modules/exams/exam.js","exam-bank.js":"src/modules/exams/exam-bank.js","exam-core.js":"src/modules/exams/exam-core.js","exam-expansion.js":"src/modules/exams/exam-expansion.js","drive-exam.js":"src/modules/exams/drive-exam.js","drive-audio.js":"src/modules/exams/drive-audio.js","practice-selector.js":"src/modules/practice/practice-selector.js","practice-games.js":"src/modules/practice/practice-games.js","practice-games-core.js":"src/modules/practice/practice-games-core.js","study4-practice.js":"src/modules/practice/study4-practice.js","placement.js":"src/modules/placement/placement.js","placement-core.js":"src/modules/placement/placement-core.js","planner.js":"src/modules/planner/planner.js","planner-core.js":"src/modules/planner/planner-core.js","passive.js":"src/modules/passive/passive.js","passive-core.js":"src/modules/passive/passive-core.js","real-reading.js":"src/modules/reading/real-reading.js","real-reading-variety-core.js":"src/modules/reading/real-reading-variety-core.js","handwriting.js":"src/modules/handwriting/handwriting.js","handwriting-core.js":"src/modules/handwriting/handwriting-core.js","handwriting-learning.js":"src/modules/handwriting/handwriting-learning.js","handwriting-neural.js":"src/modules/handwriting/handwriting-neural.js","handwriting-neural-core.js":"src/modules/handwriting/handwriting-neural-core.js","writing-practice.js":"src/modules/handwriting/writing-practice.js","speech.js":"src/modules/speech/speech.js","translator.js":"src/modules/translation/translator.js","ocr.js":"src/modules/translation/ocr.js","lesson-chat.js":"src/modules/translation/lesson-chat.js","studio.js":"src/modules/shell/studio.js","home-overview.js":"src/modules/shell/home-overview.js","mobile-layout.js":"src/modules/shell/mobile-layout.js","mobile-dock.js":"src/modules/shell/mobile-dock.js","mobile-ux.js":"src/modules/shell/mobile-ux.js","original-reading.js":"src/modules/reading/original-reading.js"};
const SEO_FRESH_ASSETS=new Set(['src/seo-landing.css','src/seo-news.css','seo-landing.css','src/seo-offline-prewarm.js','seo-offline-prewarm.js']);
let download={type:'HSK_DOWNLOAD_PROGRESS',done:0,total:OFFLINE_FILES.length,reused:0};
async function announce(value){download={...download,...value};for(const client of await self.clients.matchAll({includeUncontrolled:true,type:'window'}))client.postMessage(download);}
async function network(url,timeout=25000){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);try{const response=await fetch(url,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('HTTP '+response.status);const bytes=await response.arrayBuffer();return {response,bytes};}finally{clearTimeout(timer);}}
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
async function verifiedAsset(url,asset,file,version){
 for(let attempt=0;attempt<3;attempt++){
  const requestUrl=new URL(url.href);requestUrl.searchParams.set('hsk-version',version);
  if(attempt)requestUrl.searchParams.set('hsk-retry',Date.now()+'-'+attempt);
  const result=await network(requestUrl,25000);
  if(await digest(result.bytes)===asset.sha256)return result;
  if(!/\.(?:png|gz|webp|mp3|woff2?)$/i.test(file)){
   const text=new TextDecoder().decode(result.bytes);
   if(text.includes('\r')){
    const lfBytes=new TextEncoder().encode(text.replace(/\r\n?/g,'\n'));
    if(await digest(lfBytes)===asset.sha256)return {response:result.response,bytes:lfBytes.buffer};
   }
  }
  if(attempt<2)await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
 }
 throw Error('Tệp '+file+' chưa khớp phiên bản sau 3 lần tải. Có thể máy chủ đang đồng bộ; hãy thử lại sau ít phút.');
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(OFFLINE_VERSION);let cancelled=false;
 try{
  await announce({done:0,reused:0,phase:'manifest'});
  const raw=await network(new URL('app-version.json',self.registration.scope),12000),manifest=JSON.parse(new TextDecoder().decode(raw.bytes));
  if(manifest.version!==OFFLINE_VERSION)throw Error('Phiên bản trên máy chủ đã thay đổi; hãy kiểm tra lại.');
  const oldNames=(await caches.keys()).filter(k=>k.startsWith('hsk-offline-')&&k!==OFFLINE_VERSION),oldCaches=await Promise.all(oldNames.reverse().map(k=>caches.open(k)));let cursor=0;
  async function task(){while(cursor<OFFLINE_FILES.length&&!cancelled){const file=OFFLINE_FILES[cursor++],asset=manifest.assets[file],url=new URL(file,self.registration.scope);if(!asset?.sha256)throw Error('Thiếu thông tin '+file);let response=null;
   const candidates=[url,...Object.entries(OFFLINE_ALIASES).filter(([,target])=>target===file).map(([old])=>new URL(old,self.registration.scope))];
   for(const previous of oldCaches){for(const candidate of candidates){const hit=await previous.match(candidate);if(!hit)continue;const hash=await digest(await hit.clone().arrayBuffer());if(hash===asset.sha256){response=hit;break;}}if(response)break;}
   const reused=!!response;
   if(!response){const result=await verifiedAsset(url,asset,file,manifest.version);response=new Response(result.bytes,{status:result.response.status,headers:result.response.headers});}
   const headers=new Headers(response.headers);headers.delete('content-encoding');headers.delete('content-length');headers.delete('transfer-encoding');headers.set('X-HSK-Asset-Hash',asset.sha256);await cache.put(url,new Response(response.body,{status:response.status,headers}));
   await announce({phase:'files',done:download.done+1,reused:download.reused+(reused?1:0)});
  }}
  const jobs=Array.from({length:2},()=>task().catch(error=>{cancelled=true;throw error;})),results=await Promise.allSettled(jobs),failed=results.find(x=>x.status==='rejected');if(failed)throw failed.reason;
  await announce({phase:'ready'});
 }catch(error){await caches.delete(OFFLINE_VERSION);await announce({phase:'error',error:error.name==='AbortError'?'Tải quá lâu; hãy bấm kiểm tra lại.':error.message});throw error;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('hsk-offline-')&&key!==OFFLINE_VERSION)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('message',event=>{
 if(event.data?.type==='HSK_ACTIVATE_UPDATE')self.skipWaiting();
 if(event.data?.type==='HSK_OFFLINE_STATUS')event.ports[0]?.postMessage({ready:true,version:OFFLINE_VERSION});
 if(event.data?.type==='HSK_DOWNLOAD_STATUS')event.source?.postMessage(download);
 if(event.data?.type==='HSK_LOCK_VOCAB_PREVIEW_PUSH'){
  event.waitUntil((async()=>{
   let ok=false;
   try{
    const card=event.data.card||{};
    const shown=formatLockVocabNotification(card);
    await self.registration.showNotification(shown.title,{
     body:shown.body,
     tag:LOCK_VOCAB_TAG,
     renotify:false,
     silent:true,
     icon:new URL('icon-192.png',self.registration.scope).href,
     badge:new URL('icon-192.png',self.registration.scope).href,
     data:{hsk_kind:'lock_vocab',key:shown.key,url:new URL('app-hoc-hsk.html?mode=learn'+(shown.key?'&lockWord='+encodeURIComponent(shown.key):''),self.registration.scope).href}
    });
    ok=true;
   }catch(_){}
   event.ports[0]?.postMessage({ok});
  })());
 }
});
const LOCK_VOCAB_TAG='hsk-lockscreen-vocab';
const LOCK_VOCAB_DB='hsk-lockscreen-vocab-db';
const LOCK_VOCAB_STORE='state';
const LOCK_VOCAB_KEY='active';
const LOCK_VOCAB_RECENT_LIMIT=40;
function openLockVocabDB(){
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){resolve(null);return;}
  let req;try{req=indexedDB.open(LOCK_VOCAB_DB,1);}catch(err){reject(err);return;}
  req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(LOCK_VOCAB_STORE))db.createObjectStore(LOCK_VOCAB_STORE);};
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
}
async function readLockVocabState(){
 let db=null;
 try{
  db=await openLockVocabDB();if(!db)return null;
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction(LOCK_VOCAB_STORE,'readonly');
   const req=tx.objectStore(LOCK_VOCAB_STORE).get(LOCK_VOCAB_KEY);
   req.onsuccess=()=>resolve(req.result||null);
   req.onerror=()=>reject(req.error);
  });
 }catch(_){return null;}finally{try{db?.close();}catch(_){}}
}
async function writeLockVocabState(state){
 let db=null;
 try{
  db=await openLockVocabDB();if(!db)return;
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(LOCK_VOCAB_STORE,'readwrite');
   tx.objectStore(LOCK_VOCAB_STORE).put(state,LOCK_VOCAB_KEY);
   tx.oncomplete=()=>resolve();
   tx.onerror=()=>reject(tx.error);
  });
 }catch(_){}finally{try{db?.close();}catch(_){}}
}
function pickNextLockCard(state){
 const src=state&&typeof state==='object'?state:{};
 const list=Array.isArray(src.cards)?src.cards.filter(c=>c&&c.han):[];
 if(!list.length)return {card:null,nextState:src};
 let cards=list.slice();
 let cursor=Number.isInteger(src.cursor)&&src.cursor>=0?src.cursor:0;
 const lastShownKey=typeof src.lastShownKey==='string'?src.lastShownKey:'';
 const recent=Array.isArray(src.recentKeys)?src.recentKeys.filter(k=>typeof k==='string'):[];
 if(cursor>=cards.length){
  for(let i=cards.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const t=cards[i];cards[i]=cards[j];cards[j]=t;}
  if(cards.length>1&&lastShownKey&&cards[0].key===lastShownKey){const t=cards[0];cards[0]=cards[1];cards[1]=t;}
  cursor=0;
 }
 let pickedIndex=-1;
 if(cards.length>1){
  const recentSet=new Set(recent.slice(-Math.min(LOCK_VOCAB_RECENT_LIMIT,cards.length-1)));
  if(lastShownKey)recentSet.add(lastShownKey);
  for(let offset=0;offset<cards.length;offset++){const idx=(cursor+offset)%cards.length;if(!recentSet.has(cards[idx].key)){pickedIndex=idx;break;}}
  if(pickedIndex<0){for(let offset=0;offset<cards.length;offset++){const idx=(cursor+offset)%cards.length;if(cards[idx].key!==lastShownKey){pickedIndex=idx;break;}}}
 }
 if(pickedIndex<0)pickedIndex=cursor%cards.length;
 const card=cards[pickedIndex];
 const nextRecent=recent.filter(k=>k!==card.key);nextRecent.push(card.key);
 if(nextRecent.length>LOCK_VOCAB_RECENT_LIMIT)nextRecent.splice(0,nextRecent.length-LOCK_VOCAB_RECENT_LIMIT);
 return {card,nextState:{...src,cards,cursor:pickedIndex+1,recentKeys:nextRecent,lastShownKey:card.key,lastShownAt:Date.now()}};
}
function formatLockVocabNotification(card,raw){
 if(card&&card.han){
  const kindLabel=card.kind==='learned'?' · Đã học':card.kind==='new'?' · Từ mới':'';
  const hskLabel=card.hsk?' · HSK '+card.hsk:'';
  return {title:card.pin?card.han+' · '+card.pin:card.han,body:(card.shortMean||'Xem nghĩa trong app')+hskLabel+kindLabel,key:card.key||''};
 }
 return {title:(raw?.headings?.en||'HSK · Từ vựng hôm nay'),body:(raw?.contents?.en||'Mở app để tiếp tục học từ vựng.'),key:''};
}
self.addEventListener('push',event=>{
 let raw=null;
 try{raw=event.data?.json()||null;}catch(_){return;}
 const custom=raw?.custom?.a||raw?.data||(raw?.hsk_kind?raw:null);
 if(!custom||custom.hsk_kind!=='lock_vocab')return;
 event.stopImmediatePropagation();
 event.waitUntil((async()=>{
  const state=await readLockVocabState();
  let card=null;
  if(state&&state.enabled!==false&&Array.isArray(state.cards)&&state.cards.length){
   const picked=pickNextLockCard(state);
   card=picked.card;
   await writeLockVocabState(picked.nextState);
  }else if(custom.han){
   card={key:custom.key||'',han:custom.han,pin:custom.pin||'',shortMean:custom.mean||'',hsk:String(custom.hsk||''),kind:''};
  }
  const shown=formatLockVocabNotification(card,raw);
  const targetUrl=new URL('app-hoc-hsk.html?mode=learn'+(shown.key?'&lockWord='+encodeURIComponent(shown.key):''),self.registration.scope).href;
  await self.registration.showNotification(shown.title,{
   body:shown.body,
   tag:LOCK_VOCAB_TAG,
   renotify:false,
   silent:true,
   icon:new URL('icon-192.png',self.registration.scope).href,
   badge:new URL('icon-192.png',self.registration.scope).href,
   data:{hsk_kind:'lock_vocab',key:shown.key,url:targetUrl}
  });
  if(card){
   for(const client of await self.clients.matchAll({includeUncontrolled:true,type:'window'})){
    client.postMessage({type:'HSK_LOCK_VOCAB_SHOWN',card});
   }
  }
 })());
});
self.addEventListener('notificationclick',event=>{
 const notification=event.notification;
 if(notification?.tag!==LOCK_VOCAB_TAG&&notification?.data?.hsk_kind!=='lock_vocab')return;
 event.stopImmediatePropagation();
 notification.close();
 const key=notification?.data?.key||'';
 const targetUrl=notification?.data?.url||new URL('app-hoc-hsk.html?mode=learn'+(key?'&lockWord='+encodeURIComponent(key):''),self.registration.scope).href;
 event.waitUntil((async()=>{
  const clients=await self.clients.matchAll({includeUncontrolled:true,type:'window'});
  const existing=clients.find(c=>c.url&&c.url.startsWith(self.registration.scope));
  if(existing){
   if(typeof existing.focus==='function')await existing.focus();
   existing.postMessage({type:'HSK_OPEN_LOCK_VOCAB',key});
   return;
  }
  if(self.clients.openWindow)await self.clients.openWindow(targetUrl);
 })());
});
async function cachedAudioResponse(request,hit,file){
 const range=request.headers.get('Range');if(!range||!/\.(?:mp3|m4a|aac|ogg|webm)$/i.test(file))return hit;
 const bytes=await hit.clone().arrayBuffer(),length=bytes.byteLength;
 const match=/^bytes=(\d*)-(\d*)$/.exec(range.trim());
 const headers=new Headers(hit.headers);headers.set('Accept-Ranges','bytes');headers.delete('Content-Encoding');
 if(!match||(!match[1]&&!match[2])){headers.set('Content-Range','bytes */'+length);return new Response(null,{status:416,headers});}
 let start=match[1]?Number(match[1]):Math.max(0,length-Number(match[2]));
 let end=match[2]&&match[1]?Number(match[2]):length-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=length||end<start){headers.set('Content-Range','bytes */'+length);return new Response(null,{status:416,headers});}
 end=Math.min(end,length-1);headers.set('Content-Range','bytes '+start+'-'+end+'/'+length);headers.set('Content-Length',String(end-start+1));
 return new Response(bytes.slice(start,end+1),{status:206,headers});
}
async function serve(request,file,navigation){
 const url=new URL(file,self.registration.scope).href;
 try{const cache=await caches.open(OFFLINE_VERSION),hit=await cache.match(url);if(hit instanceof Response)return cachedAudioResponse(request,hit,file);}catch(error){console.warn('HSK cache unavailable',error);}
 try{const response=await fetch(request);if(response instanceof Response&&response.type!=='error')return response;}catch(error){console.warn('HSK network unavailable',error);}
 // A fetch handler must always resolve to a Response, even if cache storage fails.
 if(navigation)return new Response('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HSK · Tải lại app</title><body style="font:18px system-ui;padding:24px;line-height:1.6"><h2>Chưa tải được app</h2><p>Bộ nhớ offline hoặc kết nối đang gặp lỗi. Tiến độ học vẫn được giữ; không cần xóa dữ liệu Safari.</p><button onclick="location.reload()" style="font:inherit;padding:14px 22px">Thử tải lại</button></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
 return new Response('HSK resource temporarily unavailable',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
}
async function serveNetworkFirst(request,file,navigation){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3500);
 try{const response=await fetch(request,{cache:'no-cache',signal:controller.signal});if(response instanceof Response&&response.ok)return response;}catch(_){}finally{clearTimeout(timer);}
 return serve(request,file,navigation);
}
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
 const relative=url.pathname.slice(new URL(self.registration.scope).pathname.length);
 if(event.request.mode==='navigate'){
  if(relative===''||relative==='index.html'){event.respondWith(serveNetworkFirst(event.request,'index.html',true));return;}
  if(relative==='app-hoc-hsk'||relative==='app-hoc-hsk.html'){event.respondWith(serve(event.request,'app-hoc-hsk.html',true));return;}
  const page=relative.replace(/\/+$/,'');
  const file=OFFLINE_FILES.includes(page)?page:page+'.html';
  if(file.endsWith('.html')&&OFFLINE_FILES.includes(file)){event.respondWith(serveNetworkFirst(event.request,file,true));return;}
 }
 if(SEO_FRESH_ASSETS.has(relative)){event.respondWith(serveNetworkFirst(event.request,relative,false));return;}
 const asset=Object.prototype.hasOwnProperty.call(OFFLINE_ALIASES,relative)?OFFLINE_ALIASES[relative]:relative;
 if(OFFLINE_FILES.includes(asset))event.respondWith(serve(event.request,asset,false));
});
