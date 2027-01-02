(()=>{
 'use strict';
 const $=id=>document.getElementById(id),open=$('handwritingOpen'),panel=$('handwritingPanel'),canvas=$('handwritingCanvas'),ctx=canvas.getContext('2d'),learning=window.HSKHandwritingLearning;
 let worker=null,ready=false,busy=false,characters='',revision='',strokes=[],pointer=null,serial=0,bitmap='',store=null,storeOwner='',config=null,aiController=null,knowledgeUnsubscribe=null,knowledgeUid='',knowledgeBusy=false,knowledgePending=null,knowledgeSyncStatus='',knowledgeRemoteIds=new Set(),knowledgeDocumentIds=new Set(),knowledgeHasSnapshot=false,knowledgeUploadBusy=false,knowledgeUploadPending=false;
 let neuralEnabled=false,neuralLoading=false,lastLocal=-1;const neuralKey='hsk-handwriting-neural-v1';
 window.HSKHandwritingDownloads={get busy(){return neuralLoading;}};
 window.addEventListener('hsk-storage-cleaned',event=>{if(!event.detail?.packages?.includes('hsk-handwriting-neural-ppocrv5-ort122-v1'))return;try{localStorage.setItem(neuralKey,'off');}catch{}neuralEnabled=false;neuralLoading=false;updateMode('Cơ bản');if(worker){worker.terminate();worker=null;ready=false;busy=false;invalidate();startWorker();}$('handwritingAdvanced').textContent='Tải / bật';$('handwritingAdvancedStatus').textContent='Đã dọn gói nâng cao. Nhận dạng cơ bản vẫn dùng được.';updateButton();});
 const sharingKey='hsk-handwriting-sharing-v1';try{$('handwritingShare').checked=localStorage.getItem(sharingKey)==='on';}catch{}
 const status=text=>$('handwritingStatus').textContent=text;
 function currentStore(){const owner=window.HSKAccountDashboard?.user?.uid||'guest';if(store&&storeOwner===owner)return store;storeOwner=owner;store=learning.createStore({storage:{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)},owner,characters,modelVersion:revision});return store;}
 function learningStatus(extra=''){if(!ready)return;const data=currentStore().stats(),guest=storeOwner==='guest';$('handwritingLearningStatus').textContent=(data.error||`${data.samples} mẫu trên thiết bị · ${data.pending} mẫu chờ gửi`)+(guest?' · Đăng nhập để đồng bộ qua thiết bị khác.':' · '+(knowledgeSyncStatus||'đang kiểm tra đồng bộ'))+(extra?' · '+extra:'');}
 function updateButton(){$('handwritingUndo').disabled=pointer!==null||!strokes.length;$('handwritingAdvanced').disabled=!ready||neuralLoading;$('handwritingRecognize').disabled=!ready||busy||pointer!==null||!strokes.length;$('handwritingAI').disabled=busy||pointer!==null||!strokes.length||!config||!navigator.onLine;$('handwritingCancelAI').hidden=!aiController;}
 function invalidate(){clearTimeout(suggestionTimer);serial++;aiController?.abort();aiController=null;bitmap='';$('handwritingCandidates').replaceChildren();$('handwritingCorrection').hidden=true;$('handwritingCorrectChar').value='';busy=false;updateButton();}
 function showCandidates(candidates,source){$('handwritingCandidates').replaceChildren();for(const candidate of candidates){const character=typeof candidate==='string'?candidate:candidate.character,button=document.createElement('button');button.type='button';button.textContent=character;button.setAttribute('aria-label','Chọn chữ '+character);button.onclick=()=>choose(character,source);$('handwritingCandidates').append(button);}$('handwritingCorrection').hidden=false;}
 async function sampleId(sample){const data=new TextEncoder().encode(sample.label+'\0'+sample.bitmap),hash=await crypto.subtle.digest('SHA-256',data);return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');}
 async function absorbKnowledge(uid,docs){
  knowledgePending={uid,docs};if(knowledgeBusy)return;knowledgeBusy=true;
  try{while(knowledgePending){const next=knowledgePending;knowledgePending=null;if(window.HSKAccountDashboard?.user?.uid!==next.uid)continue;const current=currentStore(),remote=[],known=new Set(),documentIds=new Set(next.docs.filter(doc=>/^[a-f0-9]{64}$/.test(doc.id)).map(doc=>doc.id));
    for(const doc of next.docs){const data=doc.data();if(typeof data.label!=='string'||typeof data.bitmap!=='string'||typeof data.modelVersion!=='string'||data.modelVersion.length>80||!['local','ai','manual'].includes(data.source))continue;const sample={label:data.label,bitmap:data.bitmap,modelVersion:data.modelVersion,source:data.source,updatedAt:typeof data.updatedAt?.toMillis==='function'?data.updatedAt.toMillis():0};let id;try{id=await sampleId(sample);learning.unpack(sample.bitmap);}catch{continue;}if(doc.id!==id)continue;known.add(id);remote.push(sample);}
    const merged=current.merge(remote);knowledgeRemoteIds=known;knowledgeDocumentIds=documentIds;knowledgeHasSnapshot=true;await uploadLocalKnowledge(next.uid);
    if(current===store){knowledgeSyncStatus='đã đồng bộ '+current.stats().samples+' mẫu theo tài khoản';learningStatus(merged.added?`Nhận ${merged.added} mẫu từ thiết bị khác.`:'');}
   }}catch(error){knowledgeSyncStatus=error.code==='permission-denied'?'chưa được cấp quyền Firestore':'đang chờ kết nối';learningStatus('Mẫu vẫn được giữ trên thiết bị.');}finally{knowledgeBusy=false;}
 }
 async function uploadLocalKnowledge(uid){
  if(knowledgeUploadBusy){knowledgeUploadPending=true;return;}knowledgeUploadBusy=true;
  try{do{knowledgeUploadPending=false;if(!knowledgeHasSnapshot||!navigator.onLine||window.HSKAccountDashboard?.user?.uid!==uid)continue;const current=currentStore(),desired=new Map();for(const sample of current.snapshot().samples)desired.set(await sampleId(sample),sample);const operations=[];for(const id of knowledgeDocumentIds)if(!desired.has(id))operations.push({type:'delete',id});for(const [id,sample] of desired)if(!knowledgeRemoteIds.has(id))operations.push({type:'set',id,sample});if(!operations.length)continue;const api=window.HSKAccountDashboard.api;for(let offset=0;offset<operations.length;offset+=400){const batch=api.writeBatch(api.db);for(const operation of operations.slice(offset,offset+400)){const ref=api.doc(api.db,'users',uid,'handwritingSamples',operation.id);if(operation.type==='delete')batch.delete(ref);else batch.set(ref,{label:operation.sample.label,bitmap:operation.sample.bitmap,modelVersion:operation.sample.modelVersion,source:['local','ai','manual'].includes(operation.sample.source)?operation.sample.source:'local',updatedAt:api.serverTimestamp()});}await batch.commit();}knowledgeDocumentIds=new Set(desired.keys());knowledgeRemoteIds=new Set(desired.keys());}while(knowledgeUploadPending);
  }catch(error){knowledgeSyncStatus=error.code==='permission-denied'?'chưa được cấp quyền Firestore':'đang chờ kết nối';learningStatus('Mẫu vẫn được giữ trên thiết bị.');}finally{knowledgeUploadBusy=false;}
 }
 function startKnowledgeSync(force=false){
  if(!ready)return;const dashboard=window.HSKAccountDashboard,user=dashboard?.user,api=dashboard?.api;
  if(!user?.uid||!api){knowledgeUnsubscribe?.();knowledgeUnsubscribe=null;knowledgeUid='';knowledgeRemoteIds=new Set();knowledgeDocumentIds=new Set();knowledgeHasSnapshot=false;knowledgeSyncStatus=navigator.onLine?'chỉ lưu trên thiết bị':'offline';learningStatus();return;}
  if(knowledgeUid===user.uid&&knowledgeUnsubscribe&&!force)return;
  knowledgeUnsubscribe?.();knowledgeUid=user.uid;knowledgeRemoteIds=new Set();knowledgeDocumentIds=new Set();knowledgeHasSnapshot=false;knowledgeSyncStatus='đang đồng bộ';learningStatus();
  const collection=api.query(api.collection(api.db,'users',user.uid,'handwritingSamples'),api.limit(500));
  knowledgeUnsubscribe=api.onSnapshot(collection,snapshot=>absorbKnowledge(user.uid,snapshot.docs),()=>{knowledgeSyncStatus='mất kết nối · thay đổi vẫn lưu offline';learningStatus();});
 }
 function redraw(){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.lineWidth=canvas.width/70;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#172d4c';for(const stroke of strokes){if(!stroke.length)continue;ctx.beginPath();ctx.moveTo(stroke[0][0]*canvas.width,stroke[0][1]*canvas.height);for(const [x,y] of stroke.slice(1))ctx.lineTo(x*canvas.width,y*canvas.height);if(stroke.length===1)ctx.lineTo(stroke[0][0]*canvas.width+.1,stroke[0][1]*canvas.height);ctx.stroke();}}
 function point(event){const rect=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width)),Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height))];}
 canvas.addEventListener('pointerdown',event=>{if(pointer!==null||event.button!==0)return;event.preventDefault();invalidate();pointer=event.pointerId;canvas.setPointerCapture(pointer);strokes.push([point(event)]);redraw();updateButton();});
 canvas.addEventListener('pointermove',event=>{if(event.pointerId!==pointer)return;event.preventDefault();const stroke=strokes.at(-1),events=event.getCoalescedEvents?.();for(const e of events?.length?events:[event]){if(strokes.reduce((n,s)=>n+s.length,0)>=12000)break;const next=point(e),last=stroke.at(-1);if(Math.hypot(next[0]-last[0],next[1]-last[1])>.002)stroke.push(next);}redraw();});
 function finish(event){if(event.pointerId!==pointer)return;if(event.type==='pointercancel')strokes.pop();pointer=null;redraw();updateButton();suggest();}
 canvas.addEventListener('pointerup',finish);canvas.addEventListener('pointercancel',finish);canvas.addEventListener('lostpointercapture',event=>{if(pointer===event.pointerId){pointer=null;updateButton();}});
 function clear(){if(pointer!==null&&canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);pointer=null;strokes=[];invalidate();redraw();updateButton();status('');}
 function updateMode(text){
  const badge=$('handwritingMode');
  if(badge){badge.textContent=text;badge.classList.toggle('is-active',neuralEnabled);}
 }
 function setModel(enabled,download=false){
  neuralLoading=true;
  updateMode(enabled?'Đang bật…':'Đang tắt…');
  updateButton();
  worker.postMessage({type:'neural-enable',enabled,download});
 }
 async function restoreModel(source){
  let preference;
  try{preference=localStorage.getItem(neuralKey);}catch{}
  if(preference==='off'){updateMode('Cơ bản');return;}
  let cached=false;
  try{cached=await caches.has('hsk-handwriting-neural-ppocrv5-ort122-v1');}catch{}
  if(worker!==source||neuralLoading||neuralEnabled)return;
  if(cached||preference==='on')setModel(true);
  else updateMode('Cơ bản');
 }
 function modelStatus(message){
  neuralEnabled=message.enabled;neuralLoading=false;
  updateMode(neuralEnabled?'Nâng cao':'Cơ bản');
  $('handwritingAdvanced').textContent=neuralEnabled?'Tắt':message.error?'Thử lại':'Tải / bật';
  $('handwritingAdvancedStatus').textContent=message.error||(neuralEnabled?'Đã bật · Chạy trên thiết bị':'Tắt · Chạy trên thiết bị');
  updateButton();
  // Only refresh the same local request. Drawing, AI and closing all advance serial.
  if(neuralEnabled&&lastLocal===serial&&panel.open&&pointer===null&&strokes.length&&!aiController){
   busy=false;updateButton();$('handwritingRecognize').click();
  }
 }
 function startWorker(){
  if(worker)return;
  const loadingText='Đang tải dữ liệu chữ; lần đầu cần kết nối mạng…';
  status(loadingText);
  try{
   const source=worker=new Worker('./handwriting-worker.js');
   worker.onmessage=event=>{
    if(source!==worker)return;
    const message=event.data;
    if(message.type==='neural-progress'){
     $('handwritingAdvancedStatus').textContent='Đang chuẩn bị mô hình…';return;
    }
    if(message.type==='neural-status'){modelStatus(message);return;}
    if(message.type==='ready'){
     ready=true;characters=message.characters;revision=message.revision;
     if($('handwritingStatus').textContent===loadingText)status('');
     learningStatus();updateButton();flush();startKnowledgeSync();
     restoreModel(source);suggest();return;
    }
    if(message.id!==undefined&&message.id!==serial)return;busy=false;if(message.type==='error'){status(message.message);updateButton();return;}if(message.type==='result'){bitmap=message.bitmap;showCandidates(message.candidates,'local');status(message.warning|| (message.engine==='neural'?'Nhận dạng nâng cao · ':'')+(message.candidates.length?'Chọn chữ hoặc sửa trong Tùy chọn.':'Vẽ lại hoặc nhập chữ trong Tùy chọn.'));learningStatus();updateButton();}};worker.onerror=()=>{busy=false;status('Không mở được dữ liệu nhận dạng. Cập nhật app khi có mạng rồi mở lại.');updateButton();};}catch{status('Trình duyệt chưa hỗ trợ bộ nhận dạng cục bộ. Thử Safari hoặc trình duyệt mới hơn.');}}
 const query=$('searchInput'),preview=$('handwritingPreview');
 let suggestionTimer,start,end;
 function suggest(){
  clearTimeout(suggestionTimer);
  if(!panel.open||!ready||!strokes.length||pointer!==null)return;
  suggestionTimer=setTimeout(()=>$('handwritingRecognize').click(),400);
 }
 function syncPreview(){
  preview.textContent=query.value||'';
  preview.scrollLeft=preview.scrollWidth;
  $('handwritingBackspace').disabled=!start&&start===end;
  $('handwritingSubmit').disabled=!query.value.trim();
 }
 function replaceSelection(text){
  query.setRangeText(text,start,end,'end');
  start=end=query.selectionEnd;
  query.dispatchEvent(new Event('input',{bubbles:true}));
  syncPreview();
 }
 open.onclick=()=>{
  if(panel.open)return;
  start=query.selectionStart??query.value.length;
  end=query.selectionEnd??start;
  panel.hidden=false;
  open.setAttribute('aria-expanded','true');
  syncPreview();
  panel.showModal();
  panel.scrollTop=0;
  startWorker();
 };
 function dismiss(){
  if(panel.open)panel.close();
  panel.hidden=true;
  clear();
  open.setAttribute('aria-expanded','false');
  for(const details of panel.querySelectorAll('details'))details.open=false;
 }
 panel.addEventListener('close',()=>{if(!panel.open&&!panel.hidden)dismiss();});
 panel.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
 panel.addEventListener('click',event=>{
  if(event.target!==panel)return;
  const r=panel.getBoundingClientRect();
  if(event.clientY<r.top||event.clientY>r.bottom||event.clientX<r.left||event.clientX>r.right)dismiss();
 });
 $('handwritingClose').onclick=dismiss;
 $('handwritingSubmit').onclick=()=>{dismiss();$('searchForm').requestSubmit();};
 $('handwritingBackspace').onclick=()=>{
  if(start===end&&start)start-=Array.from(query.value.slice(0,start)).at(-1).length;
  replaceSelection('');
 };
 $('handwritingClear').onclick=clear;
 $('handwritingUndo').onclick=()=>{if(pointer!==null||!strokes.length)return;invalidate();strokes.pop();redraw();updateButton();suggest();status(strokes.length?'Đã hoàn tác nét cuối · còn '+strokes.length+' nét.':'Đã hoàn tác hết nét. Vẽ lại để tiếp tục.');};
 $('handwritingAdvanced').onclick=()=>{if(!ready||neuralLoading)return;const enabled=!neuralEnabled;try{localStorage.setItem(neuralKey,enabled?'on':'off');}catch{}setModel(enabled,enabled);};
 $('handwritingRecognize').onclick=()=>{clearTimeout(suggestionTimer);if(!ready||busy||pointer!==null||!strokes.length)return;busy=true;bitmap='';const id=++serial;lastLocal=id;status('Đang so hình chữ trên thiết bị…');updateButton();worker.postMessage({type:'recognize',id,strokes,samples:currentStore().snapshot().samples});};
 function handwritingImage(){
  const points=strokes.flat();if(!points.length)throw Error('Hãy vẽ một chữ trước khi nhận dạng.');
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys),span=Math.max(right-left,bottom-top);
  if(span<.002)throw Error('Nét vẽ quá nhỏ. Hãy vẽ lại lớn hơn.');
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,256,256);c.strokeStyle='#111';c.lineWidth=10;c.lineCap='round';c.lineJoin='round';
  const scale=210/span,offsetX=(256-(right-left)*scale)/2-left*scale,offsetY=(256-(bottom-top)*scale)/2-top*scale;
  for(const stroke of strokes){if(!stroke.length)continue;c.beginPath();c.moveTo(stroke[0][0]*scale+offsetX,stroke[0][1]*scale+offsetY);for(const [x,y] of stroke.slice(1))c.lineTo(x*scale+offsetX,y*scale+offsetY);if(stroke.length===1)c.lineTo(stroke[0][0]*scale+offsetX+.1,stroke[0][1]*scale+offsetY);c.stroke();}
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{if(!blob)return reject(Error('Không tạo được ảnh chữ.'));const reader=new FileReader();reader.onload=()=>resolve({mimeType:'image/png',data:String(reader.result).split(',')[1]});reader.onerror=()=>reject(Error('Không đọc được ảnh chữ.'));reader.readAsDataURL(blob);},'image/png'));
 }
 async function recognizeWithAI(){
  clearTimeout(suggestionTimer);
  if(busy||pointer!==null||!strokes.length)return;
  if(!navigator.onLine){status('Cần kết nối mạng để nhờ AI; nhận dạng offline vẫn dùng được.');return;}
  if(!config){status('Dịch vụ nhận dạng AI chưa được cấu hình.');return;}
  const user=window.HSKAccountDashboard?.user;if(!user){status('Đăng nhập để dùng AI nhận dạng. Nhận dạng offline vẫn dùng được.');return;}
  busy=true;bitmap='';const id=++serial,controller=new AbortController();let timedOut=false;aiController=controller;const timer=setTimeout(()=>{timedOut=true;controller.abort();},55000);status('AI nhận dạng chữ viết tay đang load…');const stopLoading=window.HSKLoading?.showAI('AI nhận dạng chữ viết tay đang load...',{size:strokes.reduce((n,s)=>n+s.length,0),kind:'handwriting',detail:'Đang gửi hình chữ viết để AI nhận dạng...',signal:controller.signal});updateButton();
  try{
   const [image,token]=await Promise.all([handwritingImage(),user.getIdToken()]);
   const endpoint=config.endpoint.replace(/\/translate$/,'/handwriting-recognize');
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({image}),signal:controller.signal});
   const data=await response.json().catch(()=>null);if(id!==serial)return;
   if(!response.ok){status(response.status===429?'Đã chạm hạn mức nhận dạng AI. Đợi rồi thử lại.':response.status===401?'Phiên đăng nhập hết hạn. Đăng nhập lại để dùng AI.':data?.error||'AI chưa nhận dạng được. Hãy thử lại.');return;}
   const candidates=data?.candidates;if(!Array.isArray(candidates)||candidates.length>10||candidates.some(ch=>typeof ch!=='string'||!(/^[\u3400-\u9fff\u3007]$/u.test(ch)))||new Set(candidates).size!==candidates.length){status('Kết quả nhận dạng chưa hợp lệ. Hãy thử lại.');return;}
   const normalized=window.HSKHandwritingCore.rasterize(strokes);if(!normalized){status('Hãy vẽ lại một chữ trước khi chọn kết quả.');return;}bitmap=learning.pack(normalized);showCandidates(candidates,'ai');
   status(candidates.length?(data.uncertain?'AI chưa chắc chắn; hãy kiểm tra kỹ rồi chọn chữ đúng.':'AI gợi ý các chữ sau; hãy chọn chữ đúng.'):'Chưa xác định được chữ. Hãy vẽ lại hoặc nhập chữ đúng.');
  }catch(error){if(id===serial)status(timedOut?'AI quá thời gian chờ. Hãy thử lại.':error.name==='AbortError'?'Đã hủy yêu cầu AI.':'Không kết nối được với AI. Kiểm tra mạng rồi thử lại.');}
  finally{stopLoading?.();clearTimeout(timer);if(id===serial){aiController=null;busy=false;updateButton();}}
 }
 $('handwritingAI').onclick=recognizeWithAI;$('handwritingCancelAI').onclick=()=>{if(aiController){aiController.abort();serial++;aiController=null;busy=false;status('Đã hủy yêu cầu AI.');updateButton();}};
 function choose(character,source='manual'){
  if(!bitmap||!panel.open)return;
  if(!/^[\p{Script=Han}〇]$/u.test(character)){status('Hãy chọn hoặc nhập đúng một chữ Hán.');return;}
  const sample=bitmap;
  replaceSelection(character);
  clear();
  panel.scrollTop=0;
  const message='Đã thêm '+character+'.';
  if(!characters.includes(character)){status(message);return;}
  try{const saved=currentStore().record(character,sample,{confirmed:true,share:$('handwritingShare').checked,source});status(message+(saved.saved?' App đã ghi nhớ mẫu của bạn.':' '+saved.error));learningStatus();startKnowledgeSync();if(knowledgeUid)uploadLocalKnowledge(knowledgeUid);flush();}catch(error){status(message+' '+error.message);}
 }
 $('handwritingCorrection').onsubmit=event=>{event.preventDefault();const character=$('handwritingCorrectChar').value.trim();if(Array.from(character).length!==1){status('Hãy nhập đúng một chữ Hán.');return;}choose(character,'manual');};
 async function flush(){if(!ready||!config||!$('handwritingShare').checked)return;const current=currentStore(),user=window.HSKAccountDashboard?.user;const result=await current.flush({user,endpoint:config.endpoint.replace(/\/translate$/,'/handwriting-samples'),online:navigator.onLine});if(current===store)learningStatus(result.sent?`Đã góp ${result.sent} mẫu.`:result.error||'');}
 $('handwritingShare').onchange=()=>{try{localStorage.setItem(sharingKey,$('handwritingShare').checked?'on':'off');}catch{}if(!$('handwritingShare').checked){learningStatus('Góp mẫu đang tắt; nhận dạng và học trên thiết bị vẫn hoạt động.');}else flush();};
 $('handwritingForget').onclick=()=>{if(ready){const ok=currentStore().clear();learningStatus(ok?'Đã xóa mẫu trên thiết bị và mẫu chưa gửi. Bản đồng bộ theo tài khoản vẫn được giữ và có thể tải lại.':'Chưa xóa được mẫu.');}};
 $('handwritingMeaningSearch').onclick=()=>{dismiss();$('searchInput').focus();};
 window.addEventListener('online',flush);window.addEventListener('hsk-account-ready',()=>{store=null;if(ready){learningStatus();flush();startKnowledgeSync();}});
 function appReady(){open.disabled=!window.HSKHandwritingSearch;}window.addEventListener('hsk-lessons-ready',appReady);appReady();
 window.HSKAIConfig?.loadTranslationConfig?.().then(value=>{if(value){config=value;flush();updateButton();}});
 window.addEventListener('online',()=>{updateButton();startKnowledgeSync(true);});window.addEventListener('offline',()=>{updateButton();knowledgeSyncStatus='offline';learningStatus();});
})();
