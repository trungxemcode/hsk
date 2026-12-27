(()=>{
'use strict';
const launcher=document.getElementById('lessonChatButton'),panel=document.getElementById('lessonChatPanel'),title=document.getElementById('lessonChatTitle'),messages=document.getElementById('lessonChatMessages'),form=document.getElementById('lessonChatForm'),input=document.getElementById('lessonChatInput'),send=document.getElementById('lessonChatSend'),status=document.getElementById('lessonChatStatus'),selectionPrompt=document.getElementById('lessonSelectionPrompt'),selectionForm=document.getElementById('lessonSelectionForm'),selectionInput=document.getElementById('lessonSelectionInput');
const searchPanel=document.getElementById('searchPanel'),originalChatLabel=launcher.getAttribute('aria-label'),heading=panel.querySelector('.lesson-chat-head strong');
let dictionaryContext=null;
const learnPanel=document.getElementById('learnPanel');
const selectionLabel=selectionForm.querySelector('label');
const originalSelectionLabel=selectionLabel.textContent;
let selectedSentence='';
const srsPanel=document.getElementById('srsPanel');
const lookup=document.getElementById('srsLookup'),result=document.getElementById('srsLookupResult');
let srsRange=null;
function isSrsChat(){return lesson?.id==='srs-selection';}
function isCard(){return lesson?.id.startsWith('flashcard-');}
let lesson=null,history=[],pending=null,serial=0,config=null,selectedText='',selectionTimer=0;
const musicAnswers=new Map();
function transportContext(context){
 if(context.scope==='dictionary'){
  const previous=history.slice(-2).map(m=>(m.role==='user'?'Câu hỏi trước: ':'Trả lời trước: ')+m.text.slice(0,120)).join('\n');
  const entryContext=context.content.context.slice(0,340);
  return {...context,id:'open-dictionary',sourceId:context.id,content:{...context.content,context:[entryContext,previous].filter(Boolean).join('\n').slice(0,600)}};
 }
 if(context.id.startsWith('reading-'))return {...context,id:'open-dictionary',sourceId:context.id,scope:'reading',content:{...context.content,context:('Bài đọc: '+context.title+'\n'+context.content.context).slice(0,600)}};if(!context.id.startsWith('music-'))return context;return {...context,id:'open-dictionary',sourceId:context.id,scope:'music',content:{...context.content,context:('Lời bài hát: '+context.title+'\n'+(context.content.lyrics||[]).map(c=>[c.hanzi,c.pinyin,c.vi].filter(Boolean).join(' · ')).join('\n')).slice(0,600)}};}
function syncLauncher(){
 launcher.hidden=!lesson||isSrsChat()||!panel.hidden;
 const dictionary=lesson?.scope==='dictionary';
 const reading=lesson?.id.startsWith('reading-');
 const music=lesson?.id.startsWith('music-');
 const iconOnly=Boolean(dictionary||reading||music);
 launcher.toggleAttribute('data-chat-icon-only',iconOnly);
 const caption=!iconOnly&&document.body.classList.contains('mobile-ux')?'✨ Hỏi AI':'💬';
 if(isCard()){
  if(!launcher.querySelector('svg'))launcher.innerHTML='<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.4-5A9 9 0 1 1 21 11.5Z"/><path d="M8 11.5h.1m3.9 0h.1m3.9 0h.1"/></svg>';
 }else if(launcher.textContent!==caption)launcher.textContent=caption;
 const label=dictionary?'Hỏi AI về từ '+lesson.title:reading?'Hỏi AI về bài đọc':music?'Hỏi AI về lời bài hát':originalChatLabel;
 launcher.setAttribute('aria-label',label);
 launcher.title=label;
 panel.setAttribute('aria-label',dictionary?'Hỏi đáp AI về từ đang tra':'Hỏi đáp AI về bài đang mở');
 heading.textContent=isCard()?'Hỏi AI về thẻ từ':dictionary?'Hỏi AI về từ đang tra':'Hỏi đáp bài học';
 input.setAttribute('aria-label',dictionary?'Câu hỏi về từ '+lesson.title:'Câu hỏi về bài học');
 input.placeholder=dictionary?'Bạn muốn hỏi gì về từ này?':'Bạn thắc mắc gì trong bài này?';
}
function dictionaryIsVisible(){return searchPanel&&!searchPanel.hidden&&document.body.dataset.searchTool!=='handwriting';}
function normalizeNewlines(s){return typeof s==='string'?s.replace(/\\\\|\\r\\n|\\n|\\r|\\t/g,m=>m==='\\\\'?'\\\\':m==='\\t'?' ':m==='\\r'?'':'\n').replace(/\r\n?/g,'\n'):'';}
function setSubtitle(text){const value=String(text||'').trim();title.textContent=value&&value!==heading.textContent.trim()?value:'';title.hidden=!title.textContent;}
function syncDictionaryContext(){
 const next=dictionaryIsVisible()?dictionaryContext:null;
 if(!next&&(isCard()||isSrsChat()||lesson?.scope!=='dictionary'))return;
 if(next?.id===lesson?.id){lesson=next;return;}
 lesson=next;
 reset();close();hideSelectionPrompt();
 setSubtitle(next?next.words.map(w=>[w.han,w.pin].filter(Boolean).join(' · ')).join(''):'');
}
window.addEventListener('hsk-dictionary-chat-context',event=>{dictionaryContext=event.detail||null;syncDictionaryContext();});
if(searchPanel){
 const dictionaryObserver=new MutationObserver(syncDictionaryContext);
 dictionaryObserver.observe(searchPanel,{attributes:true,attributeFilter:['hidden']});
 dictionaryObserver.observe(document.body,{attributes:true,attributeFilter:['data-search-tool']});
}

function syncFlashcard(){
 const visible=learnPanel&&!learnPanel.hidden&&!document.body.dataset.studioHub&&
  !/show-(?:lessons|account|translator|about|admin)/.test(document.body.className);
 const card=visible&&window.HSKFlashcardBridge?.current?.();
 if(!card&&!isCard())return;
 const id=card?'flashcard-'+card.key:null;
 if(id===lesson?.id)return;
 if(card){
  const {han,pin,mean}=card;
  const context=[han,pin,mean,...card.examples].filter(Boolean).join('\n').slice(0,340);
  lesson={id,scope:'dictionary',hsk:Number(card.hsk)||1,title:han,words:[{han,pin,mean}],content:{context}};
 }else lesson=null;
 reset();close();hideSelectionPrompt();
 setSubtitle(card?[card.han,card.pin].filter(Boolean).join(' · '):'');
}
if(learnPanel){
 const observer=new MutationObserver(syncFlashcard);
 observer.observe(learnPanel,{attributes:true,attributeFilter:['hidden']});
 observer.observe(document.body,{attributes:true,attributeFilter:['data-studio-hub','class']});
 // The deck announces a change before it finishes normalizing the card index.
 window.addEventListener('hsk-flashcard-change',()=>queueMicrotask(syncFlashcard));
 window.addEventListener('hsk-lessons-ready',syncFlashcard);
 syncFlashcard();
}

function fitViewport(){if(panel.hidden)return;const view=window.visualViewport;if(!view||!matchMedia('(max-width:700px), (pointer:coarse)').matches)return;panel.style.setProperty('--chat-view-top',view.offsetTop+'px');panel.style.setProperty('--chat-view-height',view.height+'px');}
function open(){panel.hidden=false;syncLauncher();launcher.setAttribute('aria-expanded','true');fitViewport();}
function close(){input.blur();panel.hidden=true;panel.style.removeProperty('--chat-view-top');panel.style.removeProperty('--chat-view-height');syncLauncher();launcher.setAttribute('aria-expanded','false');}
window.visualViewport?.addEventListener('resize',fitViewport);
window.visualViewport?.addEventListener('scroll',fitViewport);
window.addEventListener('resize',fitViewport);
function reset(){panel.removeAttribute('aria-busy');++serial;pending?.abort();pending=null;history=[];messages.replaceChildren();input.value='';input.disabled=false;send.disabled=false;status.textContent=lesson?.scope==='dictionary'?'Hỏi thêm về nghĩa, sắc thái hoặc cách dùng của từ đang tra.':'Hỏi về từ vựng, ngữ pháp, bài đọc hoặc hội thoại của bài này.';}
function message(role,text){const row=document.createElement('div');row.className='lesson-chat-message '+role;const label=document.createElement('strong'),body=document.createElement('p');label.textContent=role==='user'?'Bạn':'AI';body.textContent=role==='user'?String(text??''):normalizeNewlines(text);row.append(label,body);messages.append(row);messages.scrollTop=messages.scrollHeight;}
function hideSelectionPrompt(){
 clearTimeout(selectionTimer);
 selectionPrompt.hidden=true;
 if(srsRange){
  srsRange=null;
  lookup.hidden=result.hidden=true;
  selectionInput.hidden=false;
  result.textContent='';
 }
 selectedText=selectedSentence=selectionInput.value='';
 selectionLabel.textContent=originalSelectionLabel;
 selectionInput.required=true;
}
function positionSelectionPrompt(rect){
 const width=Math.min(310,window.innerWidth-24);
 const left=Math.max(12,Math.min(window.innerWidth-width-12,rect.left+(rect.width-width)/2));
 selectionPrompt.style.left=left+'px';
 selectionPrompt.style.top='0px';
 selectionPrompt.hidden=false;
 const height=selectionPrompt.getBoundingClientRect().height;
 const bar=(srsRange||isCard())&&document.querySelector('.mobile-focus-bar:not([hidden])');
 const actions=srsRange?document.querySelector('body.mobile-focus #srsPanel :is(#srsRatings,#srsReveal,#srsBatchNext):not([hidden])'):isCard()&&document.querySelector('.mobile-card-actions:not([hidden])');
 const min=bar?bar.getBoundingClientRect().bottom+6:12;
 const bottom=actions?.getClientRects().length?actions.getBoundingClientRect().top:window.innerHeight;
 const top=rect.bottom+height+12<bottom?rect.bottom+8:rect.top-height-8;
 selectionPrompt.style.top=Math.max(min,Math.min(top,bottom-height-6))+'px';
}
function inspectSelection(){
 clearTimeout(selectionTimer);
 selectionTimer=setTimeout(()=>{
  if(selectionPrompt.contains(document.activeElement)&&!srsRange)return;
  if(!panel.hidden||document.querySelector('dialog.guided-presentation[open]'))return hideSelectionPrompt();
  const selection=window.getSelection();
  if(!selection?.rangeCount||selection.isCollapsed)return hideSelectionPrompt();
  const range=selection.getRangeAt(0),node=range.commonAncestorContainer;
  const element=node.nodeType===1?node:node.parentElement;
  const card=isCard();
  const section=element?.closest(card?'#learnPanel #example.show, #learnPanel #flashcard':'#lessonsContent .lesson-section');
  const text=selection.toString().replace(/\s+/g,' ').trim();
  const sentence=element?.closest('#srsCard :is(.memory-sentence,.dictionary-cn,.srs-sentence-text,#srsHan),#srsExample,#srsDictionaryExample,#memoryContext p');
  if(srsPanel&&!srsPanel.hidden&&sentence&&sentence.getClientRects().length&&/\p{Script=Han}/u.test(text)){
   hideSelectionPrompt();
   srsRange=range.cloneRange();
   selectedText=text.slice(0,160);
   selectedSentence=sentence.textContent.trim();
   selectionLabel.textContent='“'+selectedText.slice(0,36)+'”';
   selectionInput.hidden=true;
   selectionInput.required=false;
   lookup.hidden=false;
   positionSelectionPrompt(range.getBoundingClientRect());
   return;
  }
  if(!lesson||!section||text.length<(card?1:2))return hideSelectionPrompt();
  selectedText=text.slice(0,280);
  if(card){
   selectedSentence=element.closest('.practice-example')?.querySelector('.dictionary-cn')?.textContent||document.getElementById('exCn')?.textContent||'';
   selectionLabel.textContent='Hỏi AI về “'+selectedText.slice(0,36)+'”';
   selectionInput.required=false;
  }
  positionSelectionPrompt(range.getBoundingClientRect());
 },180);
}
if(srsPanel&&lookup){
 const clearSrs=()=>{
  if(srsRange)hideSelectionPrompt();
  if(isSrsChat()){lesson=null;reset();close();}
 };
 window.addEventListener('hsk-srs-context-end',clearSrs);
 new MutationObserver(()=>{if(srsPanel.hidden)clearSrs();}).observe(srsPanel,{attributes:true,attributeFilter:['hidden']});
 selectionForm.addEventListener('pointerdown',event=>{
  if(srsRange&&event.target.closest('button'))event.preventDefault();
 });
 lookup.addEventListener('click',async()=>{
  const range=srsRange;
  if(!range)return;
  result.hidden=false;
  result.textContent='Đang tra…';
  try{
   const entries=await window.HSKOpenDictionary.lookupTerm(selectedText);
   if(range!==srsRange)return;
   result.textContent=entries.slice(0,4).map(w=>[w.pin,w.mean].filter(Boolean).join(' · ')).join('\n')||'Chưa có mục từ này. Bạn có thể hỏi AI theo câu gốc.';
  }catch{
   if(range!==srsRange)return;
   result.textContent='Chưa tải được từ điển. Hãy kiểm tra kết nối.';
  }
  positionSelectionPrompt(range.getBoundingClientRect());
 });
}
function ask(question,selection){if(!question||!lesson||pending)return;open();input.value='';sendQuestion(question,selection);}
async function sendQuestion(question,selection){
 if(!question||!lesson||pending)return;
 if(!config){status.textContent='Chưa kết nối được dịch vụ AI. Hãy thử lại sau.';return;}
 const user=window.HSKAccountDashboard?.user;if(!user){status.textContent='Hãy đăng nhập tài khoản app để hỏi AI.';return;}
 const context=lesson,wireContext=transportContext(context);
 if(selection&&isCard()){
  wireContext.title=selection;
  wireContext.words=[{han:selection.slice(0,160),pin:"",mean:""}];
 }
 const cacheKey=/^(?:music|reading)-/.test(context.id)?JSON.stringify([user.uid,wireContext,question,history.slice(-8)]):null;
 if(cacheKey&&musicAnswers.has(cacheKey)){message('user',question);const answer=musicAnswers.get(cacheKey);message('assistant',answer);history.push({role:'user',text:question},{role:'assistant',text:answer});history=history.slice(-8);input.value='';status.textContent='';return;}
 const current=serial,controller=new AbortController();pending=controller;send.disabled=true;panel.setAttribute('aria-busy','true');message('user',question);input.value='';const activeParams=window.HSKAiProviderPicker?.getActiveAiParams?.();status.textContent=(activeParams?.providerInfo?.label||'AI')+(context.scope==='dictionary'?' đang trả lời…':' hỏi đáp bài học đang load…');
 const stopLoading=()=>{if(current===serial)panel.removeAttribute('aria-busy');};
 const timer=setTimeout(()=>controller.abort(),55000);
 try{
  const token=await user.getIdToken();if(current!==serial)return;
  const response=await fetch(config.endpoint.replace(/\/translate$/,'/lesson-ask'),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({question,hsk:context.hsk,lesson:wireContext,history:history.slice(-8),...(activeParams?.thinking?{thinking:activeParams.thinking}:{}),...(activeParams?.aiModel?{aiModel:activeParams.aiModel}:{}),...(activeParams?.aiProvider?{aiProvider:activeParams.aiProvider}:{}),...(activeParams?.personalProvider?{personalProvider:activeParams.personalProvider}:{})}),signal:controller.signal});
  const data=await response.json().catch(()=>({}));if(current!==serial)return;
  if(!response.ok)throw Error(response.status===404?'Dịch vụ hỏi đáp bài học chưa được kích hoạt.':data.error||'AI chưa trả lời được. Hãy thử lại.');
  if(typeof data.answer!=='string'||!data.answer.trim()||data.answer.length>5000)throw Error('Câu trả lời chưa đầy đủ. Hãy thử lại.');
  if(cacheKey){musicAnswers.set(cacheKey,data.answer);if(musicAnswers.size>32)musicAnswers.delete(musicAnswers.keys().next().value);}
  history.push({role:'user',text:question},{role:'assistant',text:data.answer});history=history.slice(-8);message('assistant',data.answer);status.textContent='';
 }catch(error){if(current===serial)status.textContent=error.name==='AbortError'?'Hỏi đáp quá lâu. Hãy thử lại.':error instanceof TypeError?'Không kết nối được dịch vụ AI. Kiểm tra mạng rồi thử lại.':error.message;}
 finally{stopLoading?.();clearTimeout(timer);if(current===serial){pending=null;send.disabled=false;input.disabled=false;}}
}
window.addEventListener('hsk-lesson-context',event=>{
 const next=event.detail;
 // A late dismissal belongs to the hidden lesson, not the active deck.
 if(!next&&isSrsChat())return;
 if(!next&&isCard()){syncFlashcard();return;}
 if(!next&&dictionaryIsVisible()&&dictionaryContext){syncDictionaryContext();return;}const changed=next?.id!==lesson?.id;lesson=next;if(changed){reset();close();hideSelectionPrompt();}syncLauncher();setSubtitle(lesson?'Bài '+lesson.number+' · '+lesson.vi:'');if(!lesson)close();});
window.addEventListener('hsk-music-ask',event=>{const value=event.detail;if(!value?.lesson?.id?.startsWith('music-')||!value.question)return;if(lesson?.id!==value.lesson.id){reset();hideSelectionPrompt();}lesson=value.lesson;setSubtitle('Tra cứu lời · '+lesson.title);ask(value.question);});
window.addEventListener('hsk-reading-ask',event=>{const value=event.detail;if(!value?.lesson?.id?.startsWith('reading-')||!value.question)return;if(lesson?.id!==value.lesson.id){reset();hideSelectionPrompt();}lesson=value.lesson;setSubtitle('Tra cứu bài đọc · '+lesson.title);ask(value.question);});
window.addEventListener('hsk-reading-context-end',()=>{if(lesson?.id?.startsWith('reading-')){reset();close();hideSelectionPrompt();lesson=null;syncLauncher();}});
window.addEventListener('hsk-music-context-end',()=>{if(lesson?.id?.startsWith('music-')){reset();close();hideSelectionPrompt();lesson=null;syncLauncher();}});
window.addEventListener('hsk-account-ready',()=>{musicAnswers.clear();reset();close();hideSelectionPrompt();});
launcher.addEventListener('click',()=>{hideSelectionPrompt();open();input.focus({preventScroll:true});});
document.getElementById('lessonChatClose').addEventListener('click',()=>{close();launcher.focus();});
panel.addEventListener('keydown',event=>{if(event.key==='Escape'){close();launcher.focus();}});
document.getElementById('lessonSelectionClose').addEventListener('click',hideSelectionPrompt);
selectionForm.addEventListener('submit',event=>{
 event.preventDefault();
 const request=selectionInput.value.trim();
 if(srsRange&&selectedText){
  const han=selectedText,context=selectedSentence;
  const hsk=Number(document.getElementById('srsLevel').textContent.match(/\d+/)?.[0])||1;
  lesson={id:'srs-selection',scope:'dictionary',hsk,title:han,words:[{han,pin:'',mean:''}],content:{context}};
  reset();hideSelectionPrompt();window.getSelection()?.removeAllRanges();
  setSubtitle(han);
  ask(('Giải thích pinyin, nghĩa và cách dùng của “'+han+'” trong câu: '+context).slice(0,500));
  return;
 }
 if(!selectedText||(!request&&!isCard()))return;
 const question=isCard()
  ?[`Giải thích “${selectedText}”`,request||'Nêu pinyin, nghĩa tiếng Việt và cách dùng trong ngữ cảnh.',selectedSentence&&'Câu gốc: '+selectedSentence].filter(Boolean).join('\n')
  :`Giải thích chi tiết đoạn nội dung này: “${selectedText}”\nYêu cầu: ${request}`;
 const selection=isCard()?selectedText:null;
 hideSelectionPrompt();
 window.getSelection()?.removeAllRanges();
 ask(question.slice(0,500),selection);
});
document.addEventListener('selectionchange',inspectSelection);window.addEventListener('resize',()=>{if(!selectionPrompt.hidden)inspectSelection();});
form.addEventListener('submit',async event=>{
 event.preventDefault();sendQuestion(input.value.trim());
});
fetch('./translation-config.json',{cache:'no-store'}).then(r=>r.json()).then(c=>{if(c.enabled&&new URL(c.endpoint).protocol==='https:')config=c;}).catch(()=>{});
})();
