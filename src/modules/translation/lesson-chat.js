(()=>{
'use strict';
const launcher=document.getElementById('lessonChatButton'),panel=document.getElementById('lessonChatPanel'),title=document.getElementById('lessonChatTitle'),messages=document.getElementById('lessonChatMessages'),form=document.getElementById('lessonChatForm'),input=document.getElementById('lessonChatInput'),send=document.getElementById('lessonChatSend'),status=document.getElementById('lessonChatStatus'),selectionPrompt=document.getElementById('lessonSelectionPrompt'),selectionForm=document.getElementById('lessonSelectionForm'),selectionInput=document.getElementById('lessonSelectionInput');
const searchPanel=document.getElementById('searchPanel'),originalChatLabel=launcher.getAttribute('aria-label'),heading=panel.querySelector('.lesson-chat-head strong');
let dictionaryContext=null;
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
 launcher.hidden=!lesson||!panel.hidden;
 const dictionary=lesson?.scope==='dictionary';
 const reading=lesson?.id.startsWith('reading-');
 const music=lesson?.id.startsWith('music-');
 const iconOnly=Boolean(dictionary||reading||music);
 launcher.toggleAttribute('data-chat-icon-only',iconOnly);
 const caption=!iconOnly&&document.body.classList.contains('mobile-ux')?'✨ Hỏi AI':'💬';
 if(launcher.textContent!==caption)launcher.textContent=caption;
 const label=dictionary?'Hỏi AI về từ '+lesson.title:reading?'Hỏi AI về bài đọc':music?'Hỏi AI về lời bài hát':originalChatLabel;
 launcher.setAttribute('aria-label',label);
 launcher.title=label;
 panel.setAttribute('aria-label',dictionary?'Hỏi đáp AI về từ đang tra':'Hỏi đáp AI về bài đang mở');
 heading.textContent=dictionary?'Hỏi AI về từ đang tra':'Hỏi đáp bài học';
 input.setAttribute('aria-label',dictionary?'Câu hỏi về từ '+lesson.title:'Câu hỏi về bài học');
 input.placeholder=dictionary?'Bạn muốn hỏi gì về từ này?':'Bạn thắc mắc gì trong bài này?';
}
function dictionaryIsVisible(){return searchPanel&&!searchPanel.hidden&&document.body.dataset.searchTool!=='handwriting';}
function normalizeNewlines(s){return typeof s==='string'?s.replace(/\\\\|\\r\\n|\\n|\\r|\\t/g,m=>m==='\\\\'?'\\\\':m==='\\t'?' ':m==='\\r'?'':'\n').replace(/\r\n?/g,'\n'):'';}
function setSubtitle(text){const value=String(text||'').trim();title.textContent=value&&value!==heading.textContent.trim()?value:'';title.hidden=!title.textContent;}
function syncDictionaryContext(){
 const next=dictionaryIsVisible()?dictionaryContext:null;
 if(!next&&lesson?.scope!=='dictionary')return;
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

function fitViewport(){if(panel.hidden)return;const view=window.visualViewport;if(!view||!matchMedia('(max-width:700px), (pointer:coarse)').matches)return;panel.style.setProperty('--chat-view-top',view.offsetTop+'px');panel.style.setProperty('--chat-view-height',view.height+'px');}
function open(){panel.hidden=false;syncLauncher();launcher.setAttribute('aria-expanded','true');fitViewport();}
function close(){input.blur();panel.hidden=true;panel.style.removeProperty('--chat-view-top');panel.style.removeProperty('--chat-view-height');syncLauncher();launcher.setAttribute('aria-expanded','false');}
window.visualViewport?.addEventListener('resize',fitViewport);
window.visualViewport?.addEventListener('scroll',fitViewport);
window.addEventListener('resize',fitViewport);
function reset(){panel.removeAttribute('aria-busy');++serial;pending?.abort();pending=null;history=[];messages.replaceChildren();input.value='';input.disabled=false;send.disabled=false;status.textContent=lesson?.scope==='dictionary'?'Hỏi thêm về nghĩa, sắc thái hoặc cách dùng của từ đang tra.':'Hỏi về từ vựng, ngữ pháp, bài đọc hoặc hội thoại của bài này.';}
function message(role,text){const row=document.createElement('div');row.className='lesson-chat-message '+role;const label=document.createElement('strong'),body=document.createElement('p');label.textContent=role==='user'?'Bạn':'AI';body.textContent=role==='user'?String(text??''):normalizeNewlines(text);row.append(label,body);messages.append(row);messages.scrollTop=messages.scrollHeight;}
function hideSelectionPrompt(){selectionPrompt.hidden=true;selectedText='';}
function positionSelectionPrompt(rect){const width=Math.min(310,window.innerWidth-24),left=Math.max(12,Math.min(window.innerWidth-width-12,rect.left+(rect.width-width)/2));selectionPrompt.style.left=left+'px';selectionPrompt.style.top='0px';selectionPrompt.hidden=false;const height=selectionPrompt.getBoundingClientRect().height,top=rect.bottom+height+12<window.innerHeight?rect.bottom+8:Math.max(12,rect.top-height-8);selectionPrompt.style.top=top+'px';}
function inspectSelection(){clearTimeout(selectionTimer);selectionTimer=setTimeout(()=>{if(document.querySelector('dialog.guided-presentation[open]')){hideSelectionPrompt();return;}const selection=window.getSelection(),text=selection?.toString().replace(/\s+/g,' ').trim(),node=selection?.anchorNode,section=node?.parentElement?.closest('#lessonsContent .lesson-section');if(!text||text.length<2||!section||!lesson){if(!selectionPrompt.contains(document.activeElement))hideSelectionPrompt();return;}selectedText=text.slice(0,280);positionSelectionPrompt(selection.getRangeAt(0).getBoundingClientRect());},180);}
function ask(question){if(!question||!lesson||pending)return;open();input.value='';sendQuestion(question);}
async function sendQuestion(question){
 if(!question||!lesson||pending)return;
 if(!config){status.textContent='Chưa kết nối được dịch vụ AI. Hãy thử lại sau.';return;}
 const user=window.HSKAccountDashboard?.user;if(!user){status.textContent='Hãy đăng nhập tài khoản app để hỏi AI.';return;}
 const context=lesson,wireContext=transportContext(context),cacheKey=/^(?:music|reading)-/.test(context.id)?JSON.stringify([user.uid,wireContext,question,history.slice(-8)]):null;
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
window.addEventListener('hsk-lesson-context',event=>{const next=event.detail;if(!next&&dictionaryIsVisible()&&dictionaryContext){syncDictionaryContext();return;}const changed=next?.id!==lesson?.id;lesson=next;if(changed){reset();close();hideSelectionPrompt();}syncLauncher();setSubtitle(lesson?'Bài '+lesson.number+' · '+lesson.vi:'');if(!lesson)close();});
window.addEventListener('hsk-music-ask',event=>{const value=event.detail;if(!value?.lesson?.id?.startsWith('music-')||!value.question)return;if(lesson?.id!==value.lesson.id){reset();hideSelectionPrompt();}lesson=value.lesson;setSubtitle('Tra cứu lời · '+lesson.title);ask(value.question);});
window.addEventListener('hsk-reading-ask',event=>{const value=event.detail;if(!value?.lesson?.id?.startsWith('reading-')||!value.question)return;if(lesson?.id!==value.lesson.id){reset();hideSelectionPrompt();}lesson=value.lesson;setSubtitle('Tra cứu bài đọc · '+lesson.title);ask(value.question);});
window.addEventListener('hsk-reading-context-end',()=>{if(lesson?.id?.startsWith('reading-')){reset();close();hideSelectionPrompt();lesson=null;syncLauncher();}});
window.addEventListener('hsk-music-context-end',()=>{if(lesson?.id?.startsWith('music-')){reset();close();hideSelectionPrompt();lesson=null;syncLauncher();}});
window.addEventListener('hsk-account-ready',()=>{musicAnswers.clear();reset();close();});
launcher.addEventListener('click',()=>{open();input.focus({preventScroll:true});});
document.getElementById('lessonChatClose').addEventListener('click',()=>{close();launcher.focus();});
panel.addEventListener('keydown',event=>{if(event.key==='Escape'){close();launcher.focus();}});
document.getElementById('lessonSelectionClose').addEventListener('click',hideSelectionPrompt);
selectionForm.addEventListener('submit',event=>{event.preventDefault();const request=selectionInput.value.trim();if(!request||!selectedText)return;const question=`Giải thích chi tiết đoạn nội dung này: “${selectedText}”\nYêu cầu: ${request}`.slice(0,500);hideSelectionPrompt();selectionInput.value='';ask(question);});
document.addEventListener('selectionchange',inspectSelection);window.addEventListener('resize',()=>{if(!selectionPrompt.hidden)inspectSelection();});
form.addEventListener('submit',async event=>{
 event.preventDefault();sendQuestion(input.value.trim());
});
fetch('./translation-config.json',{cache:'no-store'}).then(r=>r.json()).then(c=>{if(c.enabled&&new URL(c.endpoint).protocol==='https:')config=c;}).catch(()=>{});
})();
