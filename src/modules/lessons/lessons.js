(()=>{
'use strict';
const $=id=>document.getElementById(id),panel=$('lessonsPanel'),root=$('lessonsContent'),status=$('lessonsStatus'),KEY='hsk-course-lessons-v1';
let data=null,loading=null,miniData=null,miniLoading=null,viewRequest=0,contentLoads=new Map(),hsk=1,volume='',selected=null,cardIndex=0,revealed=false,lessonSection='overview';
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function button(text,fn,cls){const n=el('button',text,cls);n.type='button';n.onclick=fn;return n;}
function progress(){try{return JSON.parse(localStorage.getItem(KEY)||'{}').lessons||{};}catch{return {};}}
const mastery=window.HSKLessonMastery;
function measure(l,p=progress()){return mastery.score(p[l.id],matched(l).map(w=>api().key(w)),l.content?.practice.map(q=>q.id)||l.contentReviewKeys||['understanding','understanding-2','understanding-3'],l.miniReviewKeys||[]);}
function save(id,value,refresh=true,quiet=false){const lessons=progress();lessons[id]={...lessons[id],...value,updatedAt:Date.now()};try{localStorage.setItem(KEY,JSON.stringify({version:1,lessons}));if(!quiet)status.textContent='Đã lưu tiến độ bài học.';}catch{status.textContent='Không lưu được tiến độ. Kiểm tra bộ nhớ trình duyệt.';}if(refresh&&!panel.hidden)render();}
function api(){return window.HSKLessons;}
function course(){return data?.courses.find(c=>c.hsk===hsk);}
function preferredLevel(){
 let value=window.HSKPlanner?.plan?.target;
 if(value==null)try{
  const uid=JSON.parse(localStorage.getItem('hsk-account-meta-v1')||'{}').uid||'guest';
  value=JSON.parse(localStorage.getItem('hsk-studio-target-v1:'+uid)||'null');
 }catch{}
 const n=Number(value);
 return Number.isInteger(n)&&n>=1&&n<=6?n:null;
}
function setPreferredLevel(level){
 const n=Number(level);
 if(!Number.isInteger(n)||n<1||n>6||location.hash.startsWith('#lesson/'))return false;
 if(hsk===n)return true;
 hsk=n;volume='';
 if(!panel.hidden&&!selected){root.replaceChildren();open();}
 return true;
}
function matched(lesson){return api().match(lesson.words);}
function close(preserve=false){window.HSKLessonGuided?.stop();window.HSKSpeech?.stop();window.dispatchEvent(new CustomEvent('hsk-lesson-context',{detail:null}));viewRequest++;panel.hidden=true;document.body.classList.remove('show-lessons','lesson-focus','custom-ai-chat-open');if(!preserve&&location.hash.startsWith('#lesson/'))history.replaceState(null,'',location.pathname+location.search);}
function fromHash(){try{const id=decodeURIComponent(location.hash.slice(8));return data?.courses.flatMap(c=>c.lessons).find(l=>l.id===id);}catch{return null;}}
function goList(){selected=null;document.body.classList.remove('lesson-focus','custom-ai-chat-open');history.pushState(null,'',location.pathname+location.search);render();document.querySelector('.workspace').scrollTop=0;}
async function load(){
 if(data)return data;
 if(!loading)loading=fetch('./lessons-data.json').then(r=>{if(!r.ok)throw Error('Chưa tải được bài học. Hãy cập nhật app rồi thử lại.');return r.json();}).then(d=>{
  if(d.version!==1||d.courses.length!==6||d.courses.reduce((n,c)=>n+c.lessons.length,0)!==146)throw Error('Dữ liệu bài học chưa đầy đủ.');data=d;return d;
 }).finally(()=>{loading=null;});return loading;
}
async function loadContent(level){
 if(!miniData){if(!miniLoading)miniLoading=fetch('./lesson-mini-data.json').then(r=>{if(!r.ok)throw Error('Chưa tải được ôn ngắn theo bài. Hãy cập nhật app rồi thử lại.');return r.json();}).then(d=>{if(d.version!==1||Object.keys(d.lessons||{}).length!==146)throw Error('Dữ liệu ôn ngắn chưa đầy đủ.');miniData=d;}).finally(()=>miniLoading=null);await miniLoading;}
 const c=data.courses.find(x=>x.hsk===level);if(!c)throw Error('Cấp độ HSK không hợp lệ.');if(c.contentReady)return;
 if(!contentLoads.has(level))contentLoads.set(level,fetch('./lesson-content-hsk'+level+'.json').then(r=>{if(!r.ok)throw Error('Chưa tải được nội dung HSK '+level+'. Hãy cập nhật app rồi thử lại.');return r.json();}).then(d=>{
  if(d.version!==1||d.hsk!==level||d.lessons.length!==c.lessons.length||new Set(d.lessons.map(x=>x.id)).size!==c.lessons.length)throw Error('Nội dung HSK '+level+' chưa đầy đủ.');
  const entries=new Map(d.lessons.map(x=>[x.id,x]));for(const l of c.lessons){const x=entries.get(l.id);if(!x?.grammar?.length||!x.reading?.lines?.length||!x.dialogues?.length||!Array.isArray(x.practice)||x.practice.length<3||new Set(x.practice.map(q=>q.id)).size!==x.practice.length)throw Error('Bài '+l.number+' chưa đầy đủ.');}
  for(const l of c.lessons){const mini=miniData.lessons[l.id];if(!mini||mini.level!==level||mini.questions.length!==5||mini.questions.map(q=>q.id).join('|')!==(l.miniReviewKeys||[]).join('|'))throw Error('Ôn ngắn bài '+l.number+' chưa khớp nội dung.');l.content=entries.get(l.id);l.content.miniReview=mini;}c.contentReady=true;
 }).finally(()=>contentLoads.delete(level)));return contentLoads.get(level);
}
async function open({preserveLevel=false}={}){
 if(panel.hidden&&!preserveLevel&&!location.hash.startsWith('#lesson/'))setPreferredLevel(preferredLevel());
 panel.dataset.lessonLevel=String(hsk);
 window.dispatchEvent(new CustomEvent('hsk-lesson-context',{detail:null}));
 const request=++viewRequest;
 document.body.classList.remove('drawer-open','show-about','show-account','show-admin','show-translator');document.body.classList.add('show-lessons');
 for(const id of ['aboutPanel','accountPanel','adminPanel','translatorPanel'])$(id).hidden=true;
 $('drawer').inert=true;$('drawer').setAttribute('aria-hidden','true');$('menuBtn').setAttribute('aria-expanded','false');panel.hidden=false;document.querySelector('.workspace').scrollTop=0;
 status.textContent='Giáo trình bài học đang load…';
 const stopLoading=(!data||!course()?.contentReady)?window.HSKLoading?.show('Giáo trình bài học đang load...','Đang tải nội dung HSK '+hsk+'...'):null;
 try{await load();const target=location.hash.startsWith('#lesson/')?fromHash():null;const level=target?Number(target.id.split('-')[1]):hsk;await loadContent(level);if(request!==viewRequest||panel.hidden)return;if(!api())throw Error('Dữ liệu từ vựng đang tải. Chờ một chút rồi mở lại Bài học.');status.textContent='';selected=location.hash.startsWith('#lesson/')?fromHash():null;if(selected)hsk=Number(selected.id.split('-')[1]);render();}catch(e){if(request!==viewRequest||panel.hidden)return;status.textContent=e.message;root.replaceChildren(button('Thử lại',open));}finally{stopLoading?.();}
}
function render(){
 window.HSKLessonGuided?.stop();
 panel.dataset.lessonLevel=String(hsk);
 window.HSKSpeech?.stop();
 if(!selected||lessonSection!=='custom')document.body.classList.remove('custom-ai-chat-open');
 if(!data||!api())return;window.dispatchEvent(new CustomEvent('hsk-lesson-context',{detail:selected&&!panel.hidden?{id:selected.id,hsk,title:selected.title,vi:selected.vi,number:selected.number,words:matched(selected).map(w=>({han:w.han,pin:w.pin,mean:w.mean})),content:selected.content}:null}));root.replaceChildren();const p=progress();
 if(selected){document.body.classList.add('lesson-focus');renderLesson(selected,p);return;}document.body.classList.remove('lesson-focus');
 const catalog=el('header',undefined,'lesson-catalog-header');
 const catalogTitle=el('div');
 catalogTitle.append(el('p','Giáo trình HSK','lesson-eyebrow'),el('h3','HSK '+hsk),el('p',course().lessons.length+' bài học','hint'));
 const levelField=el('label','Cấp độ giáo trình','lesson-catalog-level'),levelSelect=el('select');
 levelSelect.setAttribute("aria-label","Cấp độ giáo trình");
 for(let level=1;level<=6;level++){
  const option=el('option','HSK '+level);option.value=level;levelSelect.append(option);
 }
 levelSelect.value=hsk;
 levelSelect.onchange=()=>{hsk=Number(levelSelect.value);volume='';open({preserveLevel:true});};
 levelField.append(levelSelect);catalog.append(catalogTitle,levelField);root.append(catalog);
 const aggregate=courseProgress(hsk,p),courseBox=el('section',undefined,'lesson-course-progress');
 courseBox.append(el('strong','Tiến độ HSK '+hsk+' · '+aggregate.percent+'%'),el('p',aggregate.completed+'/'+aggregate.total+' bài đã nắm vững','hint'));
 const courseBar=el('progress');courseBar.max=100;courseBar.value=aggregate.percent;courseBar.setAttribute('aria-label','Tiến độ học các bài HSK '+hsk);courseBox.append(courseBar);
 const resume=course().lessons.find(l=>p[l.id]?.startedAt&&!measure(l,p).mastered)||course().lessons.find(l=>!measure(l,p).mastered);
 if(resume)courseBox.append(button((p[resume.id]?.startedAt?'Tiếp tục bài ':'Bắt đầu bài ')+resume.number+' · '+resume.vi,()=>select(resume),'lesson-resume'));
 const customBox=el('div');
 window.HSKLessonCustom?.renderCatalogBanner(customBox,{hsk,lesson:resume||course().lessons[0],progressRecord:resume?p[resume.id]:{},onOpenRunner:targetLesson=>{select(targetLesson||resume||course().lessons[0]);changeSection('custom');}});
 root.append(courseBox,customBox,el('h4','Danh sách bài học','lesson-list-heading'));
 if(hsk>=4){const volumes=el('div',undefined,'lesson-actions');for(const [v,label] of [['','Cả hai tập'],['A','Thượng · Tập 1'],['B','Hạ · Tập 2']]){const b=button(label,()=>{volume=v;render();});b.setAttribute('aria-pressed',String(volume===v));volumes.append(b);}root.append(volumes);}
 const list=el('div',undefined,'lesson-list');
 for(const l of course().lessons.filter(l=>!volume||l.volume===volume)){
  const m=measure(l,p),row=button('',()=>select(l),'lesson-row'+(m.mastered?' is-mastered':m.read?' is-read':''));row.append(el('span',String(l.number).padStart(2,'0'),'lesson-number'),el('span',undefined,'lesson-row-text'));
  const text=row.lastChild;text.append(el('strong',l.vi),el('span',l.title),el('small',(l.volume?'Tập '+(l.volume==='A'?'Thượng':'Hạ')+' · ':'')+matched(l).length+' thẻ từ · '+(m.mastered?'Nắm vững':m.read?'Đã học qua':p[l.id]?.startedAt?'Đang học':'Chưa học')+' · '+m.percent+'%'));const bar=el('progress');bar.max=100;bar.value=m.percent;bar.setAttribute('aria-label','Tiến độ bài '+l.number+' · '+m.percent+'%');text.append(bar);list.append(row);
 }root.append(list);
 const sources=el('details',undefined,'lesson-sources');sources.append(el('summary','Về bộ bài học và nguồn đối chiếu'),el('p','Theo thứ tự bài của bộ Giáo trình chuẩn HSK 1–6 trong ảnh. Mỗi bài có nội dung luyện đọc, hội thoại, cấu trúc chọn lọc và kiểm tra hiểu bài được biên soạn riêng; phần từ vựng dùng dữ liệu hiện có của app. Đây là phần luyện tập đi kèm sách, không phải bản sao toàn bộ bài khóa, âm thanh hay sách bài tập.'));
 for(const s of data.sources){const a=el('a',s.label);a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';sources.append(a);}root.append(sources);
}
function select(l){history.pushState({lesson:l.id},'','#lesson/'+l.id);selected=l;cardIndex=0;revealed=false;lessonSection='overview';status.textContent='';window.HSKLoading?.flash('Bài học HSK '+hsk+' đang load...','Bài '+l.number+' · '+l.vi,undefined,root);save(l.id,{startedAt:progress()[l.id]?.startedAt||Date.now()},true,true);document.querySelector('.workspace').scrollTop=0;}
const lessonSteps=[['overview','Từ vựng'],['reading','Đọc & hội thoại'],['grammar','Ngữ pháp'],['practice','Luyện tập']];
function changeSection(id,practiceMode){
 lessonSection=id;
 render();
 if(practiceMode)root.querySelector('[data-practice-mode='+practiceMode+']')?.click();
 const section=root.querySelector('.lesson-section:not([hidden])');
 if(!section)return;
 const target=practiceMode==='check'?section.querySelector('.lesson-practice-check .lesson-test')||section:section;
 target.tabIndex=-1;
 target.focus({preventScroll:true});
 target.scrollIntoView?.({block:'start',behavior:'auto'});
}
function masteryChips(meter,m,total,miniTotal){let chips=meter.querySelector('.lesson-evidence-chips');if(!chips){chips=el('div',undefined,'lesson-evidence-chips');meter.append(chips);}chips.replaceChildren();for(const label of [m.read?'✓ Đã xem bài':'Chưa đánh dấu đã xem',`Từ: ${m.quizReady}/${total}`,`Đọc hiểu: ${Math.round(m.content*100)}%`,`Ôn ngắn: ${m.miniReady}/${miniTotal}`,`SRS: ${m.srsReady}/${total} từ đủ 3 lượt`])chips.append(el('span',label));}
function renderLesson(l,p){
 window.HSKVoiceManager?.warmUp?.();
 window.HSKViVoiceManager?.warmUp?.();
 const ws=matched(l),known=ws.filter(w=>api().record(w)?.status==='known').length;
 if(lessonSection==='guided'&&window.HSKLessonGuided){status.textContent='';root.append(button('← Bài học',()=>changeSection('overview'),'lesson-back'));window.HSKLessonGuided.mount(root,l,ws,{read:()=>progress()[l.id]||{},persist:value=>save(l.id,value,false,true),exit:()=>changeSection('overview'),readComplete:()=>save(l.id,{read:true,completed:false},false),practice:()=>changeSection('practice'),answer:(q,correct)=>{const old=progress()[l.id]||{},evidence={...old.contentEvidence},r=evidence[q.id]||{streak:0,attempts:0};evidence[q.id]={streak:correct?Math.min(2,r.streak+1):0,attempts:r.attempts+1,last:Date.now()};save(l.id,{contentEvidence:evidence},false,true);}});return;}
 if(lessonSection==='custom'&&window.HSKLessonCustom){status.textContent='';window.HSKLessonCustom.mountLessonRunner(root,l,ws,{progress:()=>progress()[l.id]||{},markRead:()=>save(l.id,{read:true,completed:false},false),exit:()=>changeSection('overview'),openSection:(sec,mode)=>changeSection(sec,mode),startQuiz:subset=>{close(true);api().quiz(subset?.length?subset:ws,'HSK '+hsk+' · Bài '+l.number,l.id);},startSrs:subset=>{close(true);api().srs(subset?.length?subset:ws,l.id);}});return;}
 const header=el('header',undefined,'lesson-detail-header');
 header.append(button('← Quay về danh sách',goList,'lesson-back'),
  el('p','HSK '+hsk+(l.volume?' · Tập '+(l.volume==='A'?'Thượng':'Hạ'):'')+' · Bài '+l.number,'lesson-eyebrow'),
  el('h3','Bài '+l.number+' · '+l.vi),el('p',l.title,'lesson-title-cn'));
 const studyModes=el('div',undefined,'lesson-study-modes');
 studyModes.append(button('Học tự động',()=>changeSection('guided'),'lesson-guided-entry'),
  button('Học theo cách của tôi',()=>changeSection('custom'),'lesson-guided-entry lesson-custom-entry'),
  button('Đọc thêm tình huống thực tế',()=>window.HSKRealReading?.openFromLesson({id:l.id,hsk,number:l.number,words:ws.map(w=>({han:w.han,mean:w.mean,pin:w.pin}))}),'lesson-guided-entry lesson-reading-entry'));
 header.append(studyModes);root.append(header);
 const m=measure(l,p),meter=el('section',undefined,'lesson-mastery');
 meter.append(el('strong','Tiến độ bài · '+m.percent+'%'));const bar=el('progress');bar.max=100;bar.value=m.percent;meter.append(bar,el('p',breakdown(m),'lesson-mastery-breakdown'),el('small',m.quizReady+'/'+ws.length+' từ trả lời đúng 2 lần liên tiếp · '+m.srsReady+'/'+ws.length+' từ ôn đúng 3 lần cách nhau ít nhất 24 giờ.'+(l.miniReviewKeys?' · Ôn ngắn: '+m.miniReady+'/'+l.miniReviewKeys.length+' tác vụ hoàn thành.':'')));
 masteryChips(meter,m,ws.length,l.miniReviewKeys?.length||0);
 root.append(meter);
 const views=l.content?contentShell(l,p):null,overview=views?.overview||root,vocabRoot=views?.vocabulary||root;
 if(!l.content)root.append(el('p','Bài này hiện có phần từ vựng; nội dung ngữ pháp, bài đọc và hội thoại đang chờ đối chiếu.','hint'));
 const actions=el('div',undefined,'lesson-actions lesson-review-actions');actions.append(button('Kiểm tra từ bài này',()=>{close(true);api().quiz(ws,'HSK '+hsk+' · Bài '+l.number,l.id);}),button('Ôn SRS bài này',()=>{close(true);api().srs(ws,l.id);}),button(m.read?'✓ Đã học qua':'Đánh dấu đã học qua',()=>save(l.id,{read:true,completed:false})));
 const card=el('article',undefined,'lesson-card');vocabRoot.append(el('h4','Từ vựng'),el('p',known+'/'+ws.length+' từ đã thuộc · Chạm vào từ để mở hoặc thu gọn nghĩa và ví dụ.','hint'),card);
 function draw(){
  window.HSKSpeech?.stop();
  card.replaceChildren();if(!ws.length){card.append(el('p','Bài này chưa có thẻ tương ứng trong dữ liệu.'));return;}
  const w=ws[cardIndex];
  const details=el('div',undefined,'lesson-word-details');
  details.id='lessonWordDetails';
  const toggle=button(undefined,()=>showDetails(!revealed),'lesson-word-toggle');
  toggle.setAttribute('aria-controls',details.id);
  toggle.setAttribute('aria-label',w.han+' · '+w.pin+' · Nghĩa và ví dụ');
  toggle.append(el('span',w.han,'lesson-han'),el('span',w.pin,'lesson-pinyin'));
  card.append(el('small','Từ '+(cardIndex+1)+' / '+ws.length),toggle);
  if(window.HSKSpeech||window.HSKSpeaking){const speakRow=el('div',undefined,'speaking-inline-actions');if(window.HSKSpeech)speakRow.append(window.HSKSpeech.button(w.han,'Nghe phát âm '+w.han));if(window.HSKSpeaking)speakRow.append(window.HSKSpeaking.button({text:w.han,pinyin:w.pin,meaning:w.mean,items:ws.map(item=>({text:item.han,pinyin:item.pin,meaning:item.mean})),index:cardIndex}));card.append(speakRow);}
  function showDetails(open){
   revealed=open;
   toggle.setAttribute('aria-expanded',String(open));
   details.hidden=!open;
   if(!open||details.childElementCount)return;
   details.append(el('p',w.mean,'lesson-meaning'));
   const examples=api().examples(w);
   for(const e of examples.slice(0,3)){
    const x=el('div',undefined,'lesson-example');
    x.append(el('p',e.cn),el('p',e.pin,'lesson-pinyin'),el('p',e.vi));
    details.append(x);
   }
   if(!examples.length)details.append(el('p','Chưa có ví dụ đã đối chiếu cho mục từ này.','hint'));
   const marks=el('div',undefined,'lesson-actions');
   for(const [v,label] of [['unknown','Chưa thuộc'],['known','Đã thuộc']]){
    const b=button(label,()=>{api().mark(w,v);render();},v);
    b.setAttribute('aria-pressed',String(api().record(w)?.status===v));
    marks.append(b);
   }
   details.append(marks);
  }
  card.append(details);
  showDetails(revealed);
  const nav=el('div',undefined,'lesson-actions');const previous=button('← Từ trước',()=>{cardIndex--;revealed=false;draw();});previous.disabled=cardIndex===0;const next=button('Từ tiếp →',()=>{cardIndex++;revealed=false;draw();});next.disabled=cardIndex===ws.length-1;nav.append(previous,next);card.append(nav);
 }draw();
 const vocab=el('details',undefined,'lesson-vocab');vocab.append(el('summary','Danh sách từ của bài · '+ws.length+' thẻ'));const grid=el('div',undefined,'lesson-word-grid');for(let i=0;i<ws.length;i++){const w=ws[i],b=button(w.han+' · '+w.pin,()=>{cardIndex=i;revealed=true;draw();card.scrollIntoView({block:'center',behavior:'smooth'});});grid.append(b);}vocab.append(grid);vocabRoot.append(vocab);
 const missing=l.words.filter(w=>!api().match([w]).length);if(missing.length){const gaps=el('details',undefined,'lesson-sources');gaps.append(el('summary','Mục từ chưa có thẻ trong app · '+missing.length),el('p',missing.join('、')),el('p','Danh sách giáo trình có thêm tên riêng, từ bổ sung và mục chưa khớp dữ liệu hiện tại. Các mục này chưa được tính vào kiểm tra hay số từ đã thuộc.','hint'));vocabRoot.append(gaps);}
 overview.append(el('h4','Kiểm tra và ôn lại','lesson-list-heading'),actions);
 const context=overview.querySelector('.lesson-context');if(context)overview.append(context);
 if(views)for(let i=0;i<lessonSteps.length;i++){const [id]=lessonSteps[i],footer=el('nav',undefined,'lesson-step-footer');footer.setAttribute('aria-label','Đi tiếp trong bài học');if(i>0){const [prev,label]=lessonSteps[i-1];footer.append(button('← '+label,()=>changeSection(prev)));}if(i<lessonSteps.length-1){const [next,label]=lessonSteps[i+1];footer.append(button(label+'\u00a0→',()=>changeSection(next),'lesson-step-next'));}else footer.append(button('Về danh sách bài học',goList));views[id].append(footer);}
 const navigation=el('div',undefined,'lesson-actions lesson-outer-nav'),ls=course().lessons,position=ls.indexOf(l);if(position>0)navigation.append(button('← Bài trước',()=>select(ls[position-1])));if(position<ls.length-1)navigation.append(button('Bài tiếp →',()=>select(ls[position+1])));root.append(navigation);
}
function languageLine(x,list,index=0){
 const row=el('div',undefined,'lesson-language-line'),heading=el('div',undefined,'lesson-language-heading'),cn=el('p',undefined,'lesson-cn');if(x.speaker)cn.append(document.createTextNode(x.speaker+': '));const vocabulary=selected?matched(selected).filter(w=>w.han).sort((a,b)=>b.han.length-a.han.length):[];let at=0,plain='';while(at<x.cn.length){const w=vocabulary.find(w=>x.cn.startsWith(w.han,at));if(!w){plain+=x.cn[at++];continue;}if(plain){cn.append(document.createTextNode(plain));plain='';}const term=el('span',w.han,'lesson-tap-word');term.onclick=()=>window.HSKMobileUX?.word(w,term);term.onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&document.body.classList.contains('mobile-ux')){e.preventDefault();term.click();}};cn.append(term);at+=w.han.length;}if(plain)cn.append(document.createTextNode(plain));heading.append(cn);if(window.HSKSpeech)heading.append(window.HSKSpeech.button(x.cn,'Nghe câu tiếng Trung'));if(window.HSKSpeaking)heading.append(window.HSKSpeaking.button({text:x.cn,pinyin:x.pin,meaning:x.vi,compact:true,items:list?list.map(it=>({text:it.cn,pinyin:it.pin,meaning:it.vi})):undefined,index}));row.append(heading);
 for(const [label,value,cls] of [['pinyin',x.pin,'lesson-pinyin'],['nghĩa',x.vi,'lesson-meaning']]){
  const details=el('details',undefined,'lesson-language-help'),summary=el('summary');summary.append(el('span',label),el('span','↓','lesson-help-arrow'));details.append(summary,el('p',value,cls));row.append(details);
 }
 return row;
}
function contentShell(l,p){
 const c=l.content,nav=el('div',undefined,'lesson-section-nav'),views={};nav.setAttribute('aria-label','Các phần của bài học');root.append(nav);
 const picker=el('label',undefined,'lesson-section-picker'),select=el('select');
 picker.append(el('span','Chọn mục bài học'),select);select.setAttribute('aria-label','Chọn mục bài học');
 for(const [id,label] of lessonSteps){const option=el('option',label);option.value=id;select.append(option);}
 select.value=lessonSection;select.addEventListener('change',()=>changeSection(select.value));nav.append(picker);
 for(const [id,label] of lessonSteps){
  const v=el('section',undefined,'lesson-section');v.hidden=lessonSection!==id;v.setAttribute('aria-label',label);views[id]=v;
  v.dataset.lessonSection=id;const b=button(label,()=>changeSection(id));b.setAttribute('aria-pressed',String(!v.hidden));const evidence=measure(l,p),complete=id==='overview'?evidence.quiz===1:id==='reading'?evidence.read:id==='practice'?evidence.content===1&&evidence.mini===1:evidence.mastered;b.dataset.complete=String(complete);if(complete){b.title='Có bằng chứng hoàn thành trong tiến độ bài';[...select.options].find(option=>option.value===id).textContent=label+' · Đã hoàn thành';}nav.append(b);root.append(v);
 }
 const context=el('details',undefined,'lesson-sources lesson-context');
 context.append(el('summary','Mục tiêu và nội dung bài'),el('p',c.objectives.join(' ')),el('p',c.summary),el('p',c.provenance.label,'hint'));
 for(const source of c.provenance.sources){const a=el('a',source.label);a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';context.append(a);}
 views.overview.append(context);views.vocabulary=views.overview;
 const readingGroup=views.reading;
 const readingModes=el('div',undefined,'lesson-practice-modes');
 readingModes.setAttribute('role','group');readingModes.setAttribute('aria-label','Chọn nội dung đọc');
 views.dialogue=el('section',undefined,'lesson-dialogues');views.dialogue.append(el('h4','Hội thoại'));
 views.reading=el('section',undefined,'lesson-reading');
 const readingPanel=views.reading;
 const readButton=button('Bài đọc',()=>showReading(false)),dialogueButton=button('Hội thoại · '+c.dialogues.length,()=>showReading(true));
 function showReading(dialogue){
  window.HSKSpeech?.stop();
  readingPanel.hidden=dialogue;views.dialogue.hidden=!dialogue;
  readButton.setAttribute('aria-pressed',String(!dialogue));dialogueButton.setAttribute('aria-pressed',String(dialogue));
 }
 readingModes.append(readButton,dialogueButton);readingGroup.append(readingModes,views.reading,views.dialogue);
 showReading(false);
 views.grammar.append(el('h4','Mẫu ngữ pháp'));
 views.grammar.append(el('p',hsk===1&&Number(l.id.split('-')[2])<3?'Hai bài đầu ưu tiên ngữ âm và giao tiếp. Các phần dưới đây bao gồm hướng dẫn phát âm và mẫu giao tiếp.':'Học mẫu câu, đọc ví dụ rồi đối chiếu lỗi thường gặp.','hint'));
 for(const [index,x] of c.grammar.entries()){const box=el('article',undefined,'lesson-grammar-point');box.append(el('p','Mẫu '+(index+1),'lesson-eyebrow'),el('h4',x.title),el('p',x.pattern,'lesson-pattern'),el('p',x.usage),el('h5','Ví dụ'));for(const [ei,e] of x.examples.entries())box.append(languageLine(e,x.examples,ei));box.append(el('p','Lưu ý: '+x.error,'lesson-error-note'));views.grammar.append(box);}
 const longReading=c.reading.kind==='long-form-original';
 const readingIntro=el('header',undefined,'lesson-reading-intro');
 readingIntro.append(el('h4',c.reading.title),el('p',longReading?c.reading.characterCount+' chữ Hán · '+c.reading.lines.length+' đoạn · bài đọc dài biên soạn riêng.':'Đoạn luyện đọc được biên soạn cho app theo chủ đề bài.','hint'));
 if(longReading)readingIntro.append(el('p',c.reading.task,'hint'));
 if(window.HSKSpeech)readingIntro.append(window.HSKSpeech.button(c.reading.lines.map(x=>x.cn),'Nghe toàn bài đọc',true));
 views.reading.append(readingIntro);
 if(c.warmupReading){const warmup=el('details',undefined,'lesson-warmup');warmup.append(el('summary','Đoạn ngắn khởi động'));for(const [wi,x] of c.warmupReading.lines.entries())warmup.append(languageLine(x,c.warmupReading.lines,wi));views.reading.append(warmup);}
 const readingBody=el('div',undefined,'lesson-reading-body');for(const [ri,x] of c.reading.lines.entries())readingBody.append(languageLine(x,c.reading.lines,ri));views.reading.append(readingBody);
 if(longReading)views.reading.append(button('Làm câu hỏi đọc hiểu',()=>changeSection('practice','check'),'lesson-reading-check-cta'));
 views.dialogue.append(el('p',c.dialogues.length+' tình huống luyện giao tiếp. Đọc cả vai A và vai B, sau đó thử nói lại khi che bản dịch.','hint'));
 for(const d of c.dialogues){const box=el('article',undefined,'lesson-dialogue'),dHead=el('header',undefined,'lesson-dialogue-head');dHead.append(el('h4',d.title));if(d.kind==='long-form-original')dHead.append(el('p',d.lines.length+' lượt thoại · tình huống có mở đầu, trao đổi và kết thúc.','hint'));if(window.HSKSpeech)dHead.append(window.HSKSpeech.button(d.lines.map(x=>x.cn),'Nghe toàn hội thoại',true));box.append(dHead);for(const [di,x] of d.lines.entries())box.append(languageLine(x,d.lines,di));views.dialogue.append(box);}
 renderContentPractice(l,views.practice);
 views.reading=readingGroup;
 return views;
}
function renderContentPractice(l,view){
 const modes=el('div',undefined,'lesson-practice-modes');
 modes.setAttribute('role','group');
 modes.setAttribute('aria-label','Chọn phần luyện tập');
 const miniPanel=el('div'),checkPanel=el('section',undefined,'lesson-practice-check');
 const hasMini=Boolean(l.content.miniReview&&window.HSKLessonMini);
 if(hasMini){
  const miniButton=button('Ôn nhanh · '+l.content.miniReview.questions.length+' tác vụ',()=>show(miniPanel));
  miniButton.dataset.practiceMode='mini';
  const checkButton=button('Hiểu bài · '+l.content.practice.length+' câu',()=>show(checkPanel));
  checkButton.dataset.practiceMode='check';
  function show(active){
   if(!active.hidden&&miniButton.hasAttribute('aria-pressed'))return;
   window.HSKSpeech?.stop();
   miniPanel.hidden=active!==miniPanel;
   checkPanel.hidden=active!==checkPanel;
   miniButton.setAttribute('aria-pressed',String(!miniPanel.hidden));
   checkButton.setAttribute('aria-pressed',String(!checkPanel.hidden));
  }
  modes.append(miniButton,checkButton);
  view.append(modes,miniPanel,checkPanel);
  show(miniPanel);
 }else{
  view.append(checkPanel);
 }
 if(hasMini)window.HSKLessonMini.mount(miniPanel,l,{read:()=>progress()[l.id]||{},persist:value=>save(l.id,value,false),changed:()=>{const m=measure(l),meter=root.querySelector('.lesson-mastery');if(meter){const total=matched(l).length;masteryChips(meter,m,total,l.miniReviewKeys.length);meter.querySelector('strong').textContent='Tiến độ bài · '+m.percent+'%';meter.querySelector('progress').value=m.percent;meter.querySelector('.lesson-mastery-breakdown').textContent=breakdown(m);meter.querySelector('small').textContent=m.quizReady+'/'+total+' từ trả lời đúng 2 lần liên tiếp · '+m.srsReady+'/'+total+' từ ôn đúng 3 lần cách nhau ít nhất 24 giờ · Ôn ngắn: '+m.miniReady+'/'+l.miniReviewKeys.length+' tác vụ hoàn thành.';}}});
 const qs=l.content.practice,done=progress()[l.id]?.contentEvidence||{};
 const help=el('details',undefined,'lesson-practice-help');
 help.append(el('summary','Cách tính tiến độ'),el('p','Trả lời đúng mỗi câu hai lần liên tiếp để tính tiến độ. Câu ghi “đoạn ngắn khởi động” dựa trên mục cùng tên trong Đọc & hội thoại.','hint'));
 checkPanel.append(el('h4','Kiểm tra hiểu bài'),help);
 let order=[...qs].sort((a,b)=>(done[a.id]?.streak||0)-(done[b.id]?.streak||0)),position=0,answered=false;const stage=el('div',undefined,'lesson-test');checkPanel.append(stage);
 function draw(){stage.replaceChildren();answered=false;if(position>=order.length){window.HSKLoading?.flash('Kết quả kiểm tra hiểu bài đang load...','Đang ghi nhận kết quả hiểu bài...',undefined,stage);stage.append(el('p','Đã làm xong lượt kiểm tra.'),button('Làm lượt mới',()=>{const latest=progress()[l.id]?.contentEvidence||{};order=[...qs].sort((a,b)=>(latest[a.id]?.streak||0)-(latest[b.id]?.streak||0));position=0;draw();}));return;}
  const q=order[position];stage.append(el('strong','Câu '+(position+1)+' / '+order.length),el('p',q.prompt));const indices=q.options.map((_,i)=>i);for(let i=indices.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[indices[i],indices[j]]=[indices[j],indices[i]];}
  const opts=el('div',undefined,'lesson-test-options'),feedback=el('p',undefined,'lesson-test-feedback');feedback.setAttribute('role','status');
  const next=button(position===order.length-1?'Xem kết quả':'Câu tiếp theo',()=>{position++;draw();},'lesson-test-next');next.hidden=true;
  for(const index of indices){const b=button(q.options[index],()=>{if(answered)return;answered=true;const correct=index===q.answer;for(const node of opts.children){node.disabled=true;node.classList.toggle('correct',node.dataset.index===String(q.answer));if(node===b&&!correct)node.classList.add('wrong');}
   const old=progress()[l.id]||{},evidence={...old.contentEvidence},r=evidence[q.id]||{streak:0,attempts:0};evidence[q.id]={streak:correct?Math.min(2,r.streak+1):0,attempts:r.attempts+1,last:Date.now()};save(l.id,{contentEvidence:evidence},false);feedback.textContent=(correct?'✓ Chính xác. ':'× Chưa đúng. ')+q.explanation;next.hidden=false;
  });b.dataset.index=String(index);opts.append(b);}stage.append(opts,feedback,next);
 }draw();
}
function breakdown(m){return 'Học qua: '+(m.read?m.weights.read:0)+'/'+m.weights.read+' · Kiểm tra từ: '+Math.floor(m.quiz*m.weights.quiz)+'/'+m.weights.quiz+' · Hiểu bài: '+Math.floor(m.content*m.weights.content)+'/'+m.weights.content+' · SRS: '+Math.floor(m.srs*m.weights.srs)+'/'+m.weights.srs+(m.weights.mini?' · Ôn ngắn: '+Math.floor(m.mini*m.weights.mini)+'/'+m.weights.mini:'');}
function courseProgress(level,p=progress()){const list=data?.courses.find(c=>c.hsk===Number(level))?.lessons||[],scores=list.map(l=>measure(l,p));return {total:list.length,completed:scores.filter(m=>m.mastered).length,percent:list.length?Math.floor(10*scores.reduce((n,m)=>n+m.percent,0)/list.length)/10:0};}

async function openCustomInterview(targetHsk){const n=Number(targetHsk);if(Number.isInteger(n)&&n>=1&&n<=6)hsk=n;volume='';selected=null;lessonSection='overview';window.HSKLessonCustom?.triggerOpenInterview?.(hsk);if(location.hash.startsWith('#lesson/'))history.replaceState(null,'',location.pathname+location.search);window.HSKStudio?.navigate?.('lessons');await open({preserveLevel:true});$('lessonCustomBanner')?.scrollIntoView?.({block:'start',behavior:'smooth'});}
async function openCustom(targetHsk){const n=Number(targetHsk);if(Number.isInteger(n)&&n>=1&&n<=6)hsk=n;volume='';selected=null;if(location.hash.startsWith('#lesson/'))history.replaceState(null,'',location.pathname+location.search);window.HSKStudio?.navigate?.('lessons');await open({preserveLevel:true});const p=progress(),c=course(),targetLesson=c?.lessons?.find(l=>p[l.id]?.startedAt&&!measure(l,p).mastered)||c?.lessons?.find(l=>!measure(l,p).mastered)||c?.lessons?.[0];if(targetLesson){select(targetLesson);changeSection('custom');}}
window.HSKLessonNav={open,openCustom,openCustomInterview,progress:courseProgress,setPreferredLevel,get level(){return hsk;}};
$('lessonPracticeBack').onclick=()=>api()?.show();
for(const b of document.querySelectorAll('[data-lesson-level]'))b.addEventListener('click',()=>{hsk=Number(b.dataset.lessonLevel);volume='';selected=null;history.pushState(null,'',location.pathname+location.search);root.replaceChildren();$('drawerClose').click();return open({preserveLevel:true});});
window.addEventListener('popstate',()=>{if(location.hash.startsWith('#lesson/'))api()?.show();else if(!panel.hidden)goListFromHistory();});
function goListFromHistory(){selected=null;document.body.classList.remove('lesson-focus');render();document.querySelector('.workspace').scrollTop=0;}
window.addEventListener('hsk-lesson-evidence',e=>{const l=data?.courses.flatMap(c=>c.lessons).find(l=>l.id===e.detail?.id);if(!l||!matched(l).some(w=>api().key(w)===e.detail.key))return;save(l.id,mastery.apply(progress()[l.id],e.detail));});
for(const n of document.querySelectorAll('.app-tabs button:not([data-mode="lessons"]),#translatorBtn,#accountBtn,#adminBtn,#aboutBtn'))n.addEventListener('click',()=>close());
for(const b of document.querySelectorAll('.filter-btn[data-filter]'))b.addEventListener('click',event=>{if(panel.hidden||!document.body.classList.contains('show-lessons'))return;event.preventDefault();event.stopImmediatePropagation();const next=Number(b.dataset.filter);if(Number.isInteger(next)&&next>=1&&next<=6)hsk=next;volume='';selected=null;history.replaceState(null,'',location.pathname+location.search);root.replaceChildren();$('drawerClose').click();open();},true);
$('mobileMode').addEventListener('change',()=>{if($('mobileMode').value!=='lessons')close();});
window.addEventListener('hsk-account-ready',()=>{selected=location.hash.startsWith('#lesson/')?fromHash():null;cardIndex=0;revealed=false;if(!panel.hidden)render();});
window.addEventListener('storage',e=>{if([KEY,'hsk-flashcards-progress-v1','hsk-study-sync-v1'].includes(e.key)&&!panel.hidden)render();});
window.addEventListener('hsk-custom-lesson-change',()=>{if(!panel.hidden)render();});
window.addEventListener('hsk-lessons-ready',()=>{if(location.hash.startsWith('#lesson/'))api().show();if(!panel.hidden){status.textContent='';render();}});
})();
