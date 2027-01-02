/* Mobile presentation layer. Existing feature handlers remain the source of truth. */
(()=>{'use strict';
const $=id=>document.getElementById(id),body=document.body,media=matchMedia('(max-width:720px), (orientation:landscape) and (max-height:500px) and (pointer:coarse)'),narrowRail=matchMedia('(orientation:landscape) and (max-height:500px) and (pointer:coarse)'),reduce=matchMedia('(prefers-reduced-motion:reduce)');
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;},btn=(label,fn,cls)=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b;},text=(n,t)=>{if(n&&n.textContent!==t)n.textContent=t;},attr=(n,k,v)=>{if(n.getAttribute(k)!==v)n.setAttribute(k,v);},visible=n=>!!n&&!n.hidden&&!!n.getClientRects().length;
const hidden=(node,value)=>{if(node.hidden!==value)node.hidden=value;};
const main=document.querySelector('.workspace'),area=document.querySelector('.app-area');let frame=0,kind='',lastFocus=null,themeAnchor=null,planAnchor=null,swipe=null,suppressClick=false,feedbackSource=null;
function attachSheetDrag(node,closeFn){if(!node||node.dataset.iosDragBound)return;node.dataset.iosDragBound='1';let drag=null;const reset=()=>{node.style.transform='';node.style.transition='';};node.addEventListener('touchstart',e=>{if(!media.matches||e.touches.length!==1||e.target.closest('input,textarea,select'))return;const t=e.touches[0],r=node.getBoundingClientRect(),inTop=t.clientY-r.top<=68;if(!inTop&&node.scrollTop>0)return;drag={x:t.clientX,y:t.clientY,dy:0,time:Date.now(),active:false};},{passive:true});node.addEventListener('touchmove',e=>{if(!drag||e.touches.length!==1)return;const t=e.touches[0],dx=t.clientX-drag.x,dy=t.clientY-drag.y;if(!drag.active){if(dy<8||Math.abs(dx)>Math.abs(dy)){if(Math.abs(dx)>10||dy<-6)drag=null;return;}drag.active=true;node.style.transition='none';}drag.dy=Math.max(0,dy);if(drag.dy>0){e.preventDefault();node.style.transform='translateY('+Math.round(drag.dy)+'px)';}},{passive:false});const finish=()=>{if(!drag)return;const cur=drag;drag=null;if(!cur.active)return;const dt=Math.max(1,Date.now()-cur.time),dismiss=cur.dy>84||(cur.dy>32&&cur.dy/dt>0.55);if(dismiss){if(reduce.matches){reset();closeFn();return;}node.style.transition='transform 180ms cubic-bezier(.32,.72,0,1)';node.style.transform='translateY(100%)';setTimeout(()=>{reset();closeFn();},185);}else{node.style.transition=reduce.matches?'none':'transform 220ms cubic-bezier(.22,1,.36,1)';node.style.transform='translateY(0)';setTimeout(reset,230);}};node.addEventListener('touchend',finish,{passive:true});node.addEventListener('touchcancel',()=>{drag=null;reset();},{passive:true});node.addEventListener('close',reset);}
function sheet(id,title){const d=el('dialog',undefined,'mobile-ux-sheet');d.id=id;const h=el('header',undefined,'mobile-sheet-head'),heading=el('h2',title),close=btn('Đóng',()=>d.close());heading.id=id+'Title';heading.tabIndex=-1;d.setAttribute('aria-labelledby',heading.id);h.append(heading,close);d.append(h);document.body.append(d);let focus=null;d.addEventListener('close',()=>{if(focus?.isConnected)focus.focus({preventScroll:true});});d.addEventListener('click',e=>{const r=d.getBoundingClientRect();if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close();});attachSheetDrag(d,()=>d.close());return {node:d,open(){if(d.open)return;focus=document.activeElement;d.showModal();heading.focus({preventScroll:true});}};}
const closeDialog=d=>{if(d?.open&&typeof d.close==='function')d.close();};
setTimeout(()=>{const hskFilter=$('mobileHSKFilter');if(hskFilter)attachSheetDrag(hskFilter,()=>closeDialog(hskFilter));},0);
for(const button of document.querySelectorAll('#mobileDock .bottom-nav button')){const nodes=[...button.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim());if(nodes.length){const label=el('span',nodes.map(n=>n.textContent.trim()).join(' '),'mobile-dock-label');nodes.forEach(n=>n.remove());button.append(label);}}
const planSheet=sheet('mobilePlanSheet','Mục tiêu và lịch học');
const feedbackSheet=sheet('mobileFeedbackSheet','Đáp án và giải thích'),feedbackBody=el('div');feedbackSheet.node.append(feedbackBody);
const stats=$('studioHome').querySelector('.stats-card'),statsDetails=el('details',undefined,'mobile-home-stats');if(stats){stats.before(statsDetails);statsDetails.append(el('summary','Thống kê kho học'),stats);}
const outlineNode=document.querySelector('#writingPractice .writing-outline'),outlineHome=document.createComment('writing outline home');outlineNode.before(outlineHome);
const hero=el('section',undefined,'mobile-today-hero');hero.id='mobileTodayHero';const heroTop=el('div',undefined,'mobile-hero-top'),heroTitle=el('h2','Học hôm nay'),settings=btn('Chỉnh mục tiêu',()=>openPlan());heroTop.append(heroTitle,settings);const heroMeta=el('p'),heroGo=btn('Bắt đầu học',()=>{const p=window.HSKPlanner?.plan;if(p)$('planContinue')?.click();else{const start=[...$('placementEntry').querySelectorAll('button')].find(b=>/Bắt đầu lộ trình/.test(b.textContent));if(start)start.click();else window.HSKStudio?.navigate('lessons');}},'mobile-hero-cta');const heroResult=btn('Xem kết quả đánh giá',()=>window.HSKPlacement?.open(),'mobile-hero-result');heroResult.id='mobileHeroResult';heroResult.hidden=true;const assess=btn('Đánh giá trình độ',()=>window.HSKPlacement?.open(),'mobile-hero-result');assess.id='homeAssessment';const dueReview=btn('Ôn từ đến hạn',()=>$('memoryDueStart').click(),'mobile-hero-result');dueReview.id='homeDueReview';dueReview.hidden=true;hero.append(heroTop,heroMeta,heroGo,dueReview,assess,heroResult);$('studioHome').prepend(hero);
// Three task levels: learn now, look up a word, then optional practice/tools.
const homeSearch=el('section',undefined,'clean-home-search');homeSearch.id='homeQuickSearch';const searchForm=el('form'),searchInput=el('input'),homeSearchLabel=el('label','Tra cứu nhanh');searchInput.type='search';searchInput.id='homeQuery';searchInput.placeholder='Chữ Hán, pinyin hoặc nghĩa tiếng Việt';searchInput.autocomplete='off';homeSearchLabel.htmlFor=searchInput.id;const searchSubmit=btn('Tra cứu',()=>{});searchSubmit.type='submit';searchForm.append(searchInput,searchSubmit);searchForm.onsubmit=e=>{e.preventDefault();const query=searchInput.value.trim();if(!query){searchInput.focus();return;}window.HSKStudio?.navigate('search');$('searchInput').value=query;$('searchForm').requestSubmit();};const searchTools=el('div',undefined,'clean-home-inputs');searchTools.append(btn('Vẽ chữ',()=>{window.HSKStudio?.navigate('search');$('handwritingOpen').click();}),btn('Dịch / Đọc ảnh',()=>window.HSKStudio?.navigate('translator')));homeSearch.append(homeSearchLabel,searchForm,searchTools);hero.after(homeSearch);
const pushSettings=document.querySelector('.update-push-settings');if(pushSettings)$('accountPanel').append(pushSettings);
if(statsDetails){text(statsDetails.querySelector('summary'),'Kho dữ liệu học tập');$('aboutPanel').append(statsDetails);}
function disclosure(node,label,id){if(!node)return null;const box=el('details',undefined,'clean-disclosure');if(id)box.id=id;box.append(el('summary',label));node.before(box);box.append(node);return box;}
const passiveDisclosure=disclosure($('passiveControls'),'Học rảnh tay · tự lật và phát âm','passiveDisclosure');if(passiveDisclosure){const note=$('passiveControls').lastElementChild;if(note?.matches('p.hint'))$('passiveSettings').append(note);passiveDisclosure.addEventListener('toggle',()=>{if(!passiveDisclosure.open&&window.HSKPassive?.state.running)window.HSKPassive.pause('Đã tạm dừng học rảnh tay.');});}
const cardOptions=el('details',undefined,'clean-disclosure');cardOptions.id='cardOptions';cardOptions.append(el('summary','Tùy chọn thẻ'),$('shuffle'),$('reset'));$('learnPanel').querySelector('.buttons').after(cardOptions);text($('prev'),'Trước');text($('next'),'Tiếp');text($('shuffle'),'Thẻ ngẫu nhiên');text($('reset'),'Về bộ thẻ ban đầu');
const flashExamples=$('example'),exampleHome=document.createComment('flashcard examples');
flashExamples.before(exampleHome);
function placeExamples(){
 if(media.matches){
  if(flashExamples.nextElementSibling!==cardOptions)cardOptions.before(flashExamples);
 }else if(exampleHome.nextSibling!==flashExamples)exampleHome.after(flashExamples);
}
placeExamples();
media.addEventListener('change',placeExamples);
const extraTools=el('details',undefined,'clean-disclosure');extraTools.id='cardExtraTools';extraTools.append(el('summary','Tìm thẻ & từ liên quan'));for(const card of [...document.querySelectorAll('.flash-tools>.tool-card')])if(['Di chuyển nhanh','Từ liên quan'].includes(card.querySelector('h3')?.textContent))extraTools.append(card);document.querySelector('.flash-tools').append(extraTools);
const coach=disclosure(document.querySelector('.ai-coach-panel'),'AI phân tích lỗi','coachDisclosure');if(coach)$('studioPractice').append(coach);
text(document.querySelector('#studioHome .feature-copy h3'),'Bài học HSK 1–6');text(document.querySelector('#studioHome .feature-copy p'),'Từ vựng, ngữ pháp và bài tập theo bài.');text(document.querySelector('#studioHome .dashboard-primary>.section-row h3'),'Luyện nhanh');
document.querySelectorAll('.side-nav [data-studio-go=home] span,#mobileDock [data-studio-go=home] .mobile-dock-label').forEach(n=>text(n,'Trang chủ'));text(document.querySelector('.sidebar-label'),'HỌC TẬP');
const examCard=document.querySelector('.hub-card[data-studio-go=exam]');if(examCard){text(examCard.querySelector('strong'),'Bài tập HSK');text(examCard.querySelector('small'),'Nghe, đọc, viết theo cấp.');}
text(document.querySelector('.hub-card[data-studio-go=srs] strong'),'Ôn theo lịch');text(document.querySelector('.hub-card[data-studio-go=srs] small'),'Những từ cần ôn hôm nay.');text(document.querySelector('.side-quick [data-studio-go=srs] span'),'Ôn theo lịch');
text(document.querySelector('#quizPanel>p.hint'),'Chọn đáp án. Kết quả đúng/sai cập nhật lịch ôn.');
const privacy=[...document.querySelectorAll('#handwritingPanel>p.hint')].find(n=>n.textContent.startsWith('Nhận dạng offline chạy'));if(privacy){disclosure(privacy,'Quyền riêng tư & giấy phép');const brief=el('p','Nhận dạng AI cần mạng và gửi ảnh ô vẽ để xử lý.','hint');document.querySelector('#handwritingPanel .handwriting-actions').after(brief);}
for(const id of ['planAI','planAIToggle']){const note=$(id)?.closest('label')?.nextElementSibling;if(note?.matches('p.hint'))text(note,'AI dùng thống kê học tổng hợp và cần đăng nhập. Khi học chậm, bạn chọn giãn hạn hoặc học bù.');}
let practiceEntered=false;
function secondarySources(){for(const box of document.querySelectorAll('.dictionary-extra')){const notes=[...box.querySelectorAll('.example-origin,a.dictionary-source')].filter(n=>!n.closest('.clean-disclosure')&&!n.textContent.startsWith('Cách dùng:'));if(notes.length){let group=box.querySelector('.clean-provenance');if(!group){group=el('details',undefined,'clean-disclosure clean-provenance');group.append(el('summary','Tham khảo'));box.append(group);}group.append(...notes);}}for(const node of document.querySelectorAll('a.dictionary-source,.source-links,.handwriting-credit'))if(!node.closest('.clean-disclosure,.handwriting-options'))disclosure(node,'Tham khảo');}
function openPlan({preserveDraft=false}={}){if(!media.matches)return $('planSettingsLink')?.click();if(!preserveDraft)window.HSKPlanner?.prepareEditing?.();const settings=$('homePlanSettings');settings.open=true;$('planSetup').open=true;planSheet.open();}
const accountSettings=el('section',undefined,'mobile-account-settings'),accountHeading=el('h3','Giao diện và công cụ'),menuButton=btn('Mở menu và bộ lọc',()=>$('menuBtn').click());accountSettings.append(accountHeading,menuButton);$('accountPanel').insertBefore(accountSettings,$('accountPanel').firstChild);
const bar=el('div',undefined,'mobile-focus-bar');bar.hidden=true;const exit=btn('×',()=>exitFocus());exit.setAttribute('aria-label','Thoát chế độ tập trung');const focusTitle=el('strong'),progress=el('progress');progress.max=1;progress.value=0;progress.setAttribute('aria-label','Tiến trình phiên học');bar.append(exit,focusTitle,progress);area.insertBefore(bar,main);
const actions=el('div',undefined,'mobile-card-actions');actions.hidden=true;const unknown=btn('Chưa thuộc',()=>mark('unknown')),known=btn('Đã thuộc',()=>mark('known')),next=btn('Thẻ tiếp →',()=>$('next').click());actions.append(unknown,known,next);body.append(actions);
const hint=el('p','Chạm để lật · Vuốt phải: đã thuộc · Vuốt trái: cần ôn','mobile-swipe-hint');$('flashcard')?.insertAdjacentElement('afterend',hint);
const passiveToggle=btn('▶ Phát',()=>window.HSKPassive?.toggle(),'mobile-passive-toggle');passiveToggle.id='mobilePassiveToggle';$('passiveControls')?.querySelector('.passive-actions').insertBefore(passiveToggle,$('passivePlay'));
const add=btn('+ Thêm từ',()=>window.HSKNotebook?.openEditor(), 'mobile-add-word');add.id='mobileNotebookAdd';const searchLabel=$('notebook-search').parentElement,notebook=$('notebookPanel');notebook.insertBefore(add,searchLabel);const games=el('div',undefined,'mobile-notebook-games');for(const [label,target]of [['Điền từ','Điền từ vào ví dụ'],['Ghép thẻ','Ghép thẻ'],['Trắc nghiệm','Trắc nghiệm']])games.append(btn(label,()=>{window.HSKNotebookFactory?.startCurrent(target==='Ghép thẻ'?'matching':target==='Trắc nghiệm'?'quiz':'cloze');$('notebookSession').scrollIntoView({block:'start',behavior:reduce.matches?'auto':'smooth'});}));notebook.insertBefore(games,searchLabel.nextSibling);const factoryToggle=btn('Bộ sưu tập & công cụ',()=>{const open=notebook.classList.toggle('mobile-tools-open');factoryToggle.setAttribute('aria-expanded',String(open));if(open)$('notebookFactory').scrollIntoView({block:'start',behavior:reduce.matches?'auto':'smooth'});},'mobile-notebook-tools-toggle');factoryToggle.setAttribute('aria-expanded','false');notebook.append(factoryToggle);const notebookSession=$('notebookSession'),notebookSessionAnchor=document.createComment('notebook session home');notebookSession.before(notebookSessionAnchor);
// Optional fields stay in the same form, retaining validation and submit behavior.
const optional=el('details',undefined,'mobile-notebook-optional');optional.append(el('summary','Thêm ví dụ / ghi chú'));for(const id of ['notebook-save-example','notebook-save-note'])optional.append($(id).parentElement);$('notebook-save-deck').parentElement.before(optional);
const handPanel=$('handwritingPanel');
// Keep secondary controls available behind one disclosure, without duplicating the drawing workflow.
const handOptions=el('details',undefined,'handwriting-options');
handOptions.id='handwritingOptions';
const handTitle=el('summary','Tùy chọn'),modeBadge=el('span','Cơ bản','ink-mode');
modeBadge.id='handwritingMode';modeBadge.setAttribute('role','status');handTitle.append(modeBadge);
const inkBody=el('div',undefined,'ink-body'),modelRow=el('div',undefined,'ink-model');
const modelInfo=el('div'),advanced=handPanel.querySelector('.handwriting-advanced-settings');
text($('handwritingAdvanced'),'Tải / bật');
text($('handwritingAdvancedStatus'),'Chạy trên thiết bị');
modelInfo.append(el('strong','Nhận dạng nâng cao · 28 MB'),$('handwritingAdvancedStatus'));
modelRow.append(modelInfo,$('handwritingAdvanced'));advanced.remove();
const handAiNote=[...handPanel.querySelectorAll(':scope > p.hint')].find(n=>n.textContent.startsWith('Nhận dạng AI cần mạng'));
const samples=el('details',undefined,'ink-data'),privacyInfo=handPanel.querySelector('.clean-disclosure');
samples.append(el('summary','Mẫu chữ & quyền riêng tư'),$('handwritingLearningStatus'),handPanel.querySelector('.handwriting-share'));
if(privacyInfo)samples.append(privacyInfo);
(privacyInfo||samples).append(handPanel.querySelector('.handwriting-credit'));
samples.append($('handwritingForget'));
text($('handwritingRecognize'),'Nhận dạng lại');text($('handwritingAI'),'Nhờ AI');
text($('handwritingMeaningSearch'),'Quay lại tra cứu');
inkBody.append(handPanel.querySelector('.handwriting-actions'));
if(handAiNote)inkBody.append(handAiNote);
inkBody.append($('handwritingCorrection'),modelRow,samples,$('handwritingMeaningSearch'));
handOptions.append(handTitle,inkBody);handPanel.append(handOptions);

// Keep the original action nodes and handlers. Only their position changes in focus mode.
const fixedBackdrop=el('div',undefined,'mobile-fixed-action-backdrop');fixedBackdrop.hidden=true;fixedBackdrop.setAttribute('aria-hidden','true');(main||area||body).append(fixedBackdrop);
const originalHomes=new WeakMap();function moveMobile(n,dest,mobile){if(!n||!dest)return;if(!originalHomes.has(n)){const a=document.createComment('mobile original position');n.before(a);originalHomes.set(n,a);}if(mobile&&n.parentElement!==dest)dest.append(n);else if(!mobile&&n.parentElement===dest)originalHomes.get(n).after(n);}
const account=$('accountPanel'),metrics=el('section',undefined,'mobile-profile-summary');metrics.id='mobileProfileSummary';metrics.setAttribute('aria-label','Tóm tắt học tập');const profileValues=[];for(const label of ['Chuỗi ngày','Từ đã thuộc','Đúng khi ôn từ']){const box=el('article'),value=el('strong','—');box.append(value,el('span',label));metrics.append(box);profileValues.push(value);}account.prepend(metrics);
function group(label,cls){const d=el('details',undefined,cls);d.append(el('summary',label));account.append(d);return d;}
const accountStats=group('Thống kê & tiến độ chi tiết','mobile-account-group'),accountAuth=group('Tài khoản & đồng bộ','mobile-account-group'),system=group('Cài đặt hệ thống','mobile-account-group'),accountPrivacy=group('Dữ liệu & quyền riêng tư','mobile-account-group');for(const [node,id] of [[accountStats,'mobileAccountStats'],[accountAuth,'mobileAccountAuth'],[system,'mobileAccountSystem'],[accountPrivacy,'mobileAccountPrivacy']])node.id=id;
const accountAuthNode=account.querySelector('.studio-account-settings'),accountStatsNode=account.querySelector('.studio-account-overview'),version=account.querySelector('.account-version'),pushReminder=document.querySelector('#srsPanel>.push-settings'),privacyNotes=[...account.querySelectorAll(':scope>p.hint')].filter(n=>!n.id);
const backup=el('div',undefined,'mobile-backup-tools');accountAuth.append(backup);
const errorSection=el('section',undefined,'mobile-error-profile'),errorHead=el('div'),errorRows=el('div');errorSection.id='mobileErrorProfile';const errorSheet=sheet('mobileErrorSheet','Hồ sơ lỗi & AI hỗ trợ');let errorSignature='';const coachPanel=document.querySelector('.ai-coach-panel');const coachHome=document.createComment('coach original');coachPanel.before(coachHome);errorHead.append(el('h3','Điểm cần luyện'),btn('Xem hồ sơ',()=>{errorSheet.node.append(coachPanel);errorSheet.open();}));errorSection.append(errorHead,errorRows);account.append(errorSection);errorSheet.node.addEventListener('close',()=>{if(coachPanel.parentElement===errorSheet.node)coachHome.after(coachPanel);});
const imageSearch=btn('Ảnh',()=>{if($('ocrChoose').disabled)return;if(window.HSKSearchTools)window.HSKSearchTools.open('image');else window.HSKStudio?.navigate('translator');$('ocrChoose').click();},'mobile-search-image');imageSearch.setAttribute('aria-label','Chọn ảnh để đọc và dịch');$('searchForm').append(imageSearch);new MutationObserver(schedule).observe($('ocrChoose'),{attributes:true,attributeFilter:['disabled']});
const wordPopup=el('div',undefined,'mobile-lesson-word');wordPopup.id='mobileLessonWord';wordPopup.setAttribute('popover','auto');wordPopup.setAttribute('role','dialog');wordPopup.setAttribute('aria-label','Tra từ trong bài');body.append(wordPopup);function closeWord(){if(typeof wordPopup.hidePopover==='function'&&wordPopup.matches(':popover-open'))wordPopup.hidePopover();}
let wordScrollTop=0;function openWord(w,trigger){if(!media.matches||window.getSelection()?.toString().trim())return;wordScrollTop=main.scrollTop;wordPopup.replaceChildren();const head=el('div');head.append(el('strong',w.han),btn('×',closeWord));head.lastElementChild.setAttribute('aria-label','Đóng tra từ');wordPopup.append(head,el('p',w.pin),el('p',w.mean));if(window.HSKSpeech)wordPopup.append(HSKSpeech.button(w.han,'Nghe '+w.han));if(window.HSKNotebook){const save=HSKNotebook.button(()=>w);save.addEventListener('click',closeWord,true);wordPopup.append(save);}wordPopup.showPopover();const r=trigger.getBoundingClientRect(),p=wordPopup.getBoundingClientRect();wordPopup.style.left=Math.max(12,Math.min(r.left,innerWidth-p.width-12))+'px';wordPopup.style.top=Math.max(12,Math.min(r.bottom+8,innerHeight-p.height-12))+'px';}
main.addEventListener('scroll',()=>{if(Math.abs(main.scrollTop-wordScrollTop)>1)closeWord();},{passive:true});window.addEventListener('hsk-account-ready',()=>{closeWord();closeDialog(errorSheet.node);errorSignature='';});
const imageOptions=el('details',undefined,'mobile-ocr-options clean-disclosure');imageOptions.id='mobileOCROptions';imageOptions.hidden=true;imageOptions.append(el('summary','Chỉ lấy chữ (OCR)'));$('ocrRead').parentElement.after(imageOptions);
const imageHint=document.querySelector('.ocr-panel > p.hint'),originalImageHint=imageHint.textContent,originalFastLabel=$('ocrFast').textContent,originalReadLabel=$('ocrRead').textContent;
const translateDrawer=document.querySelector('#drawer .drawer-route-nav [data-studio-go="translator"]:not([data-nav-action])'),translateDrawerLabel=translateDrawer?.querySelector('.di-lbl'),originalTranslateLabel=translateDrawerLabel?.textContent||'';
function refineMobile(mobile){
 moveMobile($('ocrRead'),imageOptions,mobile);hidden(imageOptions,!mobile);text($('ocrFast'),mobile?'Đọc và dịch ảnh':originalFastLabel);text($('ocrRead'),mobile?'Chỉ nhận dạng chữ':originalReadLabel);
 text(imageHint,mobile?'Chọn hoặc chụp ảnh có chữ tiếng Trung. Ảnh chỉ được gửi xử lý khi bạn bấm Đọc và dịch ảnh hoặc Chỉ nhận dạng chữ. Bạn có thể xem và sửa chữ sau khi nhận dạng.':originalImageHint);
 if(translateDrawer){text(translateDrawerLabel,mobile?'Dịch văn bản / ảnh':originalTranslateLabel);attr(translateDrawer,'aria-label',mobile?'Dịch văn bản / ảnh':originalTranslateLabel);}

 for(const [n,dest] of [[accountStatsNode,accountStats],[accountAuthNode,accountAuth],[$('accountBackup'),backup],[$('accountRestore'),backup],[accountSettings,system],[pushSettings,system],[pushReminder,system],...privacyNotes.map(n=>[n,accountPrivacy])])moveMobile(n,dest,mobile);
 for(const n of [$('accountBadge'),$('accountStatus')]){if(!originalHomes.has(n)){const a=document.createComment('account status original');n.before(a);originalHomes.set(n,a);}if(!mobile&&n.previousSibling!==originalHomes.get(n))originalHomes.get(n).after(n);}
 for(const n of [metrics,errorSection,accountStats,accountAuth,system,accountPrivacy])if(n.hidden!==!mobile)n.hidden=!mobile;
 if(mobile){if(metrics!==account.firstElementChild)account.prepend(metrics);const order=[metrics,$('accountBadge'),$('accountStatus'),accountAuth,errorSection,accountStats,system,accountPrivacy,version];for(let i=0;i<order.length-1;i++)if(order[i].nextElementSibling!==order[i+1])order[i].after(order[i+1]);}
 if(errorSheet.node.open&&(!mobile||!body.classList.contains('show-account')))errorSheet.node.close();if(!body.classList.contains('show-lessons'))closeWord();
 if(mobile&&body.classList.contains('show-account')){text(profileValues[0],$('studioStreak').textContent);let ws=[];try{ws=typeof words!=='undefined'?words:[];}catch{}const seen=new Set();let knownCount=0;for(const w of ws){const key=window.HSKLessons?.key(w);if(key&&!seen.has(key)){seen.add(key);if(HSKLessons.record(w)?.status==='known')knownCount++;}}text(profileValues[1],String(knownCount));let rows=[];try{rows=Object.values(JSON.parse(localStorage.getItem('hsk-adaptive-learning-v1')||'{}').stats||{});}catch{}let attempts=0,wrong=0;for(const r of rows)if(Number.isFinite(r.attempts)&&r.attempts>=0&&Number.isFinite(r.wrong)&&r.wrong>=0&&r.wrong<=r.attempts){attempts+=r.attempts;wrong+=r.wrong;}text(profileValues[2],attempts?Math.round((attempts-wrong)/attempts*100)+'%':'—');
 const cards=[...coachPanel.querySelectorAll('.coach-profile-card')],signature=JSON.stringify(cards.map(c=>[c.querySelector('strong')?.textContent,c.querySelector('p')?.textContent,[...c.querySelectorAll('button')].map(b=>[b.textContent,b.disabled])]));if(signature!==errorSignature){errorSignature=signature;errorRows.replaceChildren();if(!cards.length)errorRows.append(el('p','Chưa có nhóm lỗi. Làm bài luyện để xem điểm cần cải thiện.'));for(const c of cards){const item=el('article',undefined,'mobile-error-card');item.append(el('strong',c.querySelector('strong').textContent),el('p',c.querySelector('p').textContent));const original=[...c.querySelectorAll('button')].find(b=>b.textContent==='Luyện 5 câu nhóm này');if(original){const action=btn('Luyện 5 câu →',()=>original.click());action.disabled=original.disabled;item.append(action);}errorRows.append(item);}}
 }
 const meter=document.querySelector('.lesson-mastery'),nav=document.querySelector('.lesson-section-nav');if(meter&&nav){if(!originalHomes.has(meter)){const a=document.createComment('mastery original');meter.before(a);originalHomes.set(meter,a);}if(mobile&&meter.nextElementSibling!==nav)nav.before(meter);else if(!mobile&&meter.previousSibling!==originalHomes.get(meter))originalHomes.get(meter).after(meter);let detail=meter.querySelector('.mobile-mastery-details');if(!detail){detail=el('details',undefined,'mobile-mastery-details');detail.append(el('summary','Điều kiện đạt 100%'),meter.querySelector('.lesson-mastery-breakdown'),meter.querySelector('small'));meter.append(detail);}if(detail.dataset.mobile!==String(mobile)){detail.open=!mobile;detail.dataset.mobile=String(mobile);}}
 for(const term of document.querySelectorAll('.lesson-tap-word')){if(mobile){attr(term,'role','button');attr(term,'tabindex','0');}else{term.removeAttribute('role');term.removeAttribute('tabindex');}}
 const writingNext=[...document.querySelectorAll('.exam-stage>.exam-feedback>button')].find(b=>/^(Bài tiếp theo|Xem kết quả)$/.test(b.textContent));if(writingNext&&!writingNext.classList.contains('mobile-writing-next'))writingNext.classList.add('mobile-writing-next');
 const available=n=>n&&!n.hidden&&!n.closest('[hidden]'),targets=kind==='quiz'?[$('quizNext')]:kind==='exam'?(available($('examNext'))?[$('examNext')]:available(writingNext)?[writingNext]:[$('examCheck'),$('examWritingReview')]):kind==='srs'?(available($('srsRatings'))?[$('srsRatings')]:available($('srsBatchNext'))?[$('srsBatchNext')]:[$('srsReveal')]):[];
 const live=mobile?targets.filter(available):[];if(fixedBackdrop.hidden!==!live.length)fixedBackdrop.hidden=!live.length;let height=52;for(const n of live)height=Math.max(height,n.getBoundingClientRect().height);const value=Math.ceil(height)+'px';if(document.documentElement.style.getPropertyValue('--mobile-fixed-action-size')!==value)document.documentElement.style.setProperty('--mobile-fixed-action-size',value);
}
function mark(value){if(!visible($('learnPanel'))||window.HSKPassive?.state.running)return;const b=$('flashcard').querySelector(($('flashcard').classList.contains('flipped')?'.back ':'.front ')+'.mastery-btn.'+value)||$('flashcard').querySelector('.mastery-btn.'+value);b?.click();update();}
function exitFocus(){closeDialog(feedbackSheet.node);if(kind==='handwriting')$('handwritingClose').click();else if(kind==='placement')$('placementDialog').close();else if(kind==='writing')$('writingPractice').close();else{window.HSKSpeech?.stop();if(kind==='exam')window.HSKExam?.catalogue();if(kind==='quiz')window.HSKMobileQuiz?.exit();window.HSKStudio?.navigate('practice');}schedule();}
function dialogHead(dialog){let head=dialog.querySelector('.mobile-dialog-focushead');if(!head){head=el('div',undefined,'mobile-dialog-focushead');const title=el('strong'),close=btn('×',()=>dialog.close());close.setAttribute('aria-label','Thoát và quay lại');head.append(title,close);dialog.prepend(head);}text(head.querySelector('strong'),dialog.id==='placementDialog'?(dialog.querySelector('.placement-progress')?.textContent||'Đánh giá trình độ'):($('writingStatus')?.textContent||'Học viết'));}
function refreshFeedback(){if(!feedbackSheet.node.open||!feedbackSource?.isConnected)return;const controls=[...feedbackSource.querySelectorAll('button')].filter(b=>!b.closest('[hidden]')),labels=controls.map(b=>b.textContent.trim()),t=(feedbackSource.innerText||'').split('\n').filter(line=>!labels.includes(line.trim())).join('\n').trim().replace(/\\\\|\\r\\n|\\n|\\r|\\t/g,m=>m==='\\\\'?'\\\\':m==='\\t'?' ':m==='\\r'?'':'\n').replace(/\r\n?/g,'\n'),key=JSON.stringify([t,controls.map(b=>[b.textContent,b.disabled])]);if(feedbackBody.dataset.text===key)return;feedbackBody.dataset.text=key;feedbackBody.replaceChildren();const match=t.match(/Vì sao\s*:\s*([\s\S]*?)Ghi nhớ\s*:\s*([\s\S]*?)Ví dụ\s*:\s*([\s\S]*)/i);if(match){const list=el('ul');['Vì sao','Ghi nhớ','Ví dụ'].forEach((label,i)=>{const row=el('li');row.append(el('strong',label+': '),document.createTextNode(match[i+1].trim()));list.append(row);});feedbackBody.append(list);}else if(t)feedbackBody.append(el('p',t));else if(!controls.length)feedbackBody.append(el('p','Chưa có giải thích.'));for(const original of controls){const proxy=btn(original.textContent,()=>{original.click();refreshFeedback();});proxy.disabled=original.disabled;feedbackBody.append(proxy);}}
function feedbackControls(){for(const id of ['quizFeedback','examFeedback']){const source=$(id);if(!source||!source.textContent.trim()||!visible(source))continue;let button=source.nextElementSibling;if(!button?.classList.contains('mobile-feedback-open')){button=btn('Xem đáp án và giải thích',()=>{feedbackSource=source;feedbackBody.dataset.text='';feedbackSheet.open();refreshFeedback();},'mobile-feedback-open');source.after(button);}hidden(button,!media.matches);}}
function update(){frame=0;const mobile=media.matches;body.classList.toggle('mobile-ux',mobile);body.classList.toggle('mobile-mini-rail',mobile&&narrowRail.matches);const theme=$('themeToggle');if(theme){if(!themeAnchor){themeAnchor=document.createComment('theme home');theme.before(themeAnchor);}if(mobile&&theme.parentElement!==accountSettings)accountSettings.append(theme);else if(!mobile&&theme.previousSibling!==themeAnchor)themeAnchor.after(theme);}
 if(mobile&&outlineNode.nextSibling!==$('writingStage'))$('writingStage').before(outlineNode);else if(!mobile&&outlineNode.previousSibling!==outlineHome)outlineHome.after(outlineNode);
 if(mobile&&notebookSession.parentElement!==notebook)notebook.insertBefore(notebookSession,games.nextSibling);else if(!mobile&&notebookSession.parentElement===notebook)notebookSessionAnchor.after(notebookSession);
 if(!mobile&&!statsDetails.open)statsDetails.open=true;
 const ps=$('homePlanSettings');if(!planAnchor){planAnchor=document.createComment('plan settings home');ps.before(planAnchor);}if(mobile&&ps.parentElement!==planSheet.node)planSheet.node.append(ps);if(!mobile&&ps.parentElement===planSheet.node){closeDialog(planSheet.node);planAnchor.after(ps);}
 if(!mobile&&!optional.open)optional.open=true;
 if(!mobile&&!feedbackSheet.node.open)feedbackSource=null;
 const savedResult=[...($('placementEntry')?.querySelectorAll('button')||[])].some(b=>b.textContent==='Xem kết quả đánh giá');if(heroResult.hidden===savedResult)heroResult.hidden=!savedResult;
 const p=window.HSKPlanner?.plan;body.classList.toggle('mobile-has-plan',!!p);text(settings,p?'Chỉnh mục tiêu':'Đặt mục tiêu');heroGo.disabled=!window.HSKLessons;assess.disabled=!window.HSKPlacement;searchSubmit.disabled=!window.HSKDictionaryBridge;searchTools.firstElementChild.disabled=$('handwritingOpen').disabled;if(p){const key=new Date(Date.now()+7*3600000).toISOString().slice(0,10),seconds=Number(p.journal?.[key]?.seconds)||0,left=Math.max(0,Math.ceil(p.minutes-seconds/60));text(heroTitle,'Hôm nay · HSK '+p.target);text(heroMeta,left?`Khoảng ${left} phút còn lại`:'Đã đủ thời gian hôm nay · có thể học tiếp');const lessonDesc=$('planTasks')?.querySelectorAll('.plan-task')[2]?.querySelector('p')?.textContent||'';const nextLesson=lessonDesc.match(/^Bài\s+(\d+)/);text(heroGo,nextLesson?'Học tiếp · Bài '+nextLesson[1]:'Học tiếp · HSK '+p.target);}else{const start=[...($('placementEntry')?.querySelectorAll('button')||[])].find(b=>/Bắt đầu lộ trình/.test(b.textContent));text(heroTitle,start?'Lộ trình từ kết quả của bạn':'Bắt đầu học');text(heroMeta,start?'Mở bài đầu tiên theo kết quả đánh giá.':'Chọn bài HSK hoặc đánh giá để tìm mức phù hợp.');text(heroGo,start?'Bắt đầu lộ trình':'Chọn bài học');}
 const due=$('memoryDueStart')&&!$('memoryDueStart').hidden?Number($('memoryReminderText').textContent.match(/\d+/)?.[0])||0:0;hidden(dueReview,!due);if(due)text(dueReview,`Ôn ${due} từ đến hạn`);hidden(assess,!!p||savedResult);
 if(body.dataset.studioHub==='practice'&&!practiceEntered){practiceEntered=true;if(!$('studioReview').open&&!$('practiceGroup').open)(due?$('studioReview'):$('practiceGroup')).open=true;}if(body.dataset.studioHub!=='practice')practiceEntered=false;
 const remind=document.querySelector('.memory-reminder'),relevant=!!due&&!body.dataset.studioHub&&!/show-(?:account|lessons|translator|about|admin)/.test(body.className)&&visible($('learnPanel'));if(remind)remind.classList.toggle('clean-relevant',relevant);
 secondarySources();
 let nextKind='';const placement=$('placementDialog'),writing=$('writingPractice');if(mobile){if(writing?.open)nextKind='writing';else if(placement?.open&&placement.querySelector('.placement-answers'))nextKind='placement';else if(visible($('examPractice'))&&window.HSKExam?.question)nextKind='exam';else if(visible($('quizPanel'))&&$('quizOptions')?.children.length)nextKind='quiz';else if(visible($('srsPanel'))&&visible($('srsCard')))nextKind='srs';else if(visible($('learnPanel'))&&!body.dataset.studioHub&&!body.className.match(/show-(?:lessons|account|translator|about|admin)/)&&$('flashcard').querySelector('.mastery-btn'))nextKind='cards';}
 if(nextKind!==kind){if(!kind&&nextKind)lastFocus=document.activeElement;kind=nextKind;body.classList.toggle('mobile-focus',!!kind);if(kind)main?.getAnimations?.({subtree:true}).forEach(a=>{if(a.id==='ios-scene-transition')a.cancel();});if(!kind&&lastFocus?.isConnected){lastFocus.focus({preventScroll:true});lastFocus=null;}}
 for(const d of [placement,writing])if(d){const focused=mobile&&d.open&&(kind==='placement'||kind==='writing');d.classList.toggle('mobile-focused-dialog',focused);if(focused)dialogHead(d);}
 attr(body,'data-mobile-focus-kind',kind);hidden(bar,!kind||kind==='placement'||kind==='writing');if(!bar.hidden){const value=kind==='quiz'?$('quizProgress')?.textContent:kind==='exam'?document.querySelector('.exam-stage-header small')?.textContent:kind==='srs'?$('srsProgress').textContent:kind==='cards'?$('progress').textContent:'Vẽ chữ để tra';text(focusTitle,value||'Phiên học');const match=value?.match(/(\d+)\s*\/\s*(\d+)/);const fraction=match?Number(match[1])/Math.max(1,Number(match[2])):0;if(progress.value!==fraction)progress.value=fraction;}
 const learning=mobile&&visible($('learnPanel'))&&!body.dataset.studioHub&&!body.className.match(/show-(?:lessons|account|translator|about|admin)/);hidden(actions,!learning);body.classList.toggle('mobile-card-mode',learning);const running=window.HSKPassive?.state.running;for(const b of [unknown,known,next])b.disabled=!!running||!$('flashcard')?.querySelector('.mastery-btn');if(learning){for(const [b,status]of [[unknown,'unknown'],[known,'known']])attr(b,'aria-pressed',String($('flashcard').querySelector('.mastery-btn.'+status)?.getAttribute('aria-pressed')==='true'));}
 if(window.HSKPassive){const s=HSKPassive.state;passiveToggle.disabled=!window.HSKFlashcardBridge;attr(passiveToggle,'aria-pressed',String(s.running));attr(passiveToggle,'aria-label',s.running?'Tạm dừng học rảnh tay':s.total&&!s.finished?'Tiếp tục học rảnh tay':'Phát học rảnh tay');text(passiveToggle,s.running?'Ⅱ':'▶');if(s.running&&s.card)text($('passiveStatus'),`Đang phát: Từ ${s.position+1}/${s.total} (HSK ${s.card.level}) — Lặp lại ×${s.options.repeats}`);}
 // Center active lesson pill; completion dots refer only to actual overall evidence.
 if(mobile){document.querySelectorAll('.hub-group').forEach(d=>{if(d.open&&!d.dataset.mobileOpen){document.querySelectorAll('.hub-group').forEach(other=>{if(other!==d)other.open=false;delete other.dataset.mobileOpen;});d.dataset.mobileOpen='true';}else if(!d.open)delete d.dataset.mobileOpen;});}
 const chat=$('lessonChatButton');
 if(chat&&!chat.hasAttribute('data-chat-icon-only')){
  const chatLabel=mobile?'✨ Hỏi AI':'💬';
  if(chat.textContent!==chatLabel)chat.textContent=chatLabel;
 }
 imageSearch.disabled=$('ocrChoose').disabled;refineMobile(mobile);feedbackControls();refreshFeedback();
}
function schedule(){if(!frame)frame=requestAnimationFrame(update);}
new MutationObserver(records=>{
 // Music clocks, equalizers and loading text have their own renderers. Their
 // mutations must not rescan lessons, account stats and all study controls.
 if(records.some(record=>{const node=record.target.nodeType===1?record.target:record.target.parentElement;return !node?.closest('#musicPanel,#hskLoadingScreen');}))schedule();
}).observe(body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','class','open','aria-pressed','data-studio-hub']});
new MutationObserver(schedule).observe($('handwritingOpen'),{attributes:true,attributeFilter:['disabled']});
document.addEventListener('toggle',e=>{if(media.matches&&e.target.id==='notebookSaveDialog'&&e.target.open)optional.open=false;if(media.matches&&e.target.matches('#notebookFactory>details')&&e.target.open)for(const d of document.querySelectorAll('#notebookFactory>details'))if(d!==e.target)d.open=false;schedule();},true);document.addEventListener('click',e=>{if(!media.matches)return;if(e.target.closest('#planSettingsLink,#planGoSetup,#planEdit')){openPlan();}schedule();},true);
media.addEventListener('change',()=>{if(!media.matches){closeDialog(planSheet.node);closeDialog(feedbackSheet.node);}schedule();});narrowRail.addEventListener('change',schedule);for(const type of ['hsk-account-ready','hsk-lessons-ready','hsk-plan-change','hsk-flashcard-change','storage'])window.addEventListener(type,schedule);
window.addEventListener('hsk-account-ready',()=>{closeDialog(planSheet.node);closeDialog(feedbackSheet.node);});
// Horizontal gestures remain optional; vertical movement and controls are never captured.
const resetSwipeCard=()=>{const card=$('flashcard');if(!card)return;card.style.transition=reduce.matches?'none':'transform 220ms cubic-bezier(.22,1,.36,1)';card.style.transform='';setTimeout(()=>{if(!swipe&&card)card.style.transition='';},230);};
document.addEventListener('pointerdown',e=>{if(!media.matches||e.pointerType==='mouse'||e.target.closest('button,input,select,textarea,a')||!e.target.closest('#flashcard')||window.HSKPassive?.state.running)return;swipe={id:e.pointerId,x:e.clientX,y:e.clientY,time:Date.now()};},{passive:true});
document.addEventListener('pointermove',e=>{if(!swipe||e.pointerId!==swipe.id)return;const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;if(Math.abs(dy)>20&&Math.abs(dy)>Math.abs(dx)){swipe=null;body.classList.remove('mobile-swipe-known','mobile-swipe-unknown');resetSwipeCard();return;}body.classList.toggle('mobile-swipe-known',dx>35);body.classList.toggle('mobile-swipe-unknown',dx< -35);if(!reduce.matches&&Math.abs(dx)>12){const card=$('flashcard');if(card){const clamped=Math.max(-96,Math.min(96,dx)),rot=(clamped/18).toFixed(2);card.style.transition='none';card.style.transform='translateX('+Math.round(clamped*0.55)+'px) rotate('+rot+'deg)';}}},{passive:true});
document.addEventListener('pointerup',e=>{if(!swipe||e.pointerId!==swipe.id)return;const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y,valid=Math.abs(dx)>85&&Math.abs(dx)>Math.abs(dy)*2&&Date.now()-swipe.time<1200;swipe=null;body.classList.remove('mobile-swipe-known','mobile-swipe-unknown');resetSwipeCard();if(valid){suppressClick=true;mark(dx>0?'known':'unknown');setTimeout(()=>suppressClick=false,400);}},{passive:true});document.addEventListener('pointercancel',()=>{swipe=null;body.classList.remove('mobile-swipe-known','mobile-swipe-unknown');resetSwipeCard();},{passive:true});document.addEventListener('click',e=>{if(suppressClick&&e.target.closest('#flashcard')&&!e.target.closest('button')){e.preventDefault();e.stopImmediatePropagation();suppressClick=false;}},true);
$('planForm').addEventListener('submit',()=>{const before=window.HSKPlanner?.plan;setTimeout(()=>{if(window.HSKPlanner?.plan&&window.HSKPlanner.plan!==before)closeDialog(planSheet.node);},0);},true);
 const loadingScreen=el('aside',undefined,'hsk-loading-screen'),loadingCard=el('div',undefined,'hsk-loading-card'),loadingEmblem=el('div',undefined,'hsk-loading-emblem'),loadingTitle=el('div','Chức năng đang load...','hsk-loading-title'),loadingSub=el('div','Đang chuẩn bị nội dung...','hsk-loading-sub'),loadingBar=el('div',undefined,'hsk-loading-bar');
 loadingScreen.id='hskLoadingScreen';loadingScreen.hidden=true;loadingScreen.setAttribute('role','status');loadingScreen.setAttribute('aria-live','polite');loadingScreen.setAttribute('aria-atomic','true');loadingScreen.setAttribute('popover','manual');
 loadingEmblem.setAttribute('aria-hidden','true');loadingEmblem.append(el('span',undefined,'hsk-loading-spinner'),el('span','汉','hsk-loading-glyph'));
 loadingTitle.id='hskLoadingTitle';loadingSub.id='hskLoadingSub';
 loadingBar.setAttribute('aria-hidden','true');loadingBar.append(el('span',undefined,'hsk-loading-bar-fill'));
 loadingCard.append(loadingEmblem,loadingTitle,loadingSub,loadingBar);loadingScreen.append(loadingCard);body.append(loadingScreen);
 const activeLoads=new Map(),automated=!!(navigator.webdriver||/jsdom/i.test(navigator.userAgent||''));let loadSeq=0,flashTimer=0,hideTimer=0;
 function formatLoadLabel(feature){const raw=String(feature||'Chức năng').trim();return /đang\s+load/i.test(raw)?raw:raw.replace(/[.…]+$/,'')+' đang load...';}
 function promoteLoading(){try{if(typeof loadingScreen.hidePopover==='function'&&loadingScreen.matches?.(':popover-open'))loadingScreen.hidePopover();loadingScreen.showPopover?.();}catch{}}
 function renderLoadingState(label,sub){clearTimeout(hideTimer);hideTimer=0;const formatted=formatLoadLabel(label);text(loadingTitle,formatted);text(loadingSub,sub||'Đang chuẩn bị nội dung...');loadingScreen.hidden=false;attr(loadingScreen,'data-active','true');body.dataset.hskLoading=formatted;promoteLoading();}
 function settleLoading(immediate=false){if(activeLoads.size||flashTimer)return;clearTimeout(hideTimer);delete body.dataset.hskLoading;attr(loadingScreen,'data-active','false');const finish=()=>{if(activeLoads.size||flashTimer)return;loadingScreen.hidden=true;try{if(typeof loadingScreen.hidePopover==='function'&&loadingScreen.matches?.(':popover-open'))loadingScreen.hidePopover();}catch{}};if(immediate||reduce.matches||automated)finish();else hideTimer=setTimeout(finish,180);}
 const stageAnimations=new WeakMap();
  function animateStage(target){const node=typeof target==='string'?document.querySelector(target):target;if(!node||reduce.matches||(media.matches&&(body.classList.contains('mobile-focus')||node.matches?.('#srsPanel,#quizPanel,#examPractice'))))return;stageAnimations.get(node)?.cancel();node.classList.remove('hsk-stage-enter');if(typeof node.animate==='function')stageAnimations.set(node,node.animate([{opacity:.78},{opacity:1}],{duration:240,easing:'cubic-bezier(0.32,0.72,0,1)'}));else requestAnimationFrame(()=>node.classList.add('hsk-stage-enter'));}
 const HSKLoading={
  formatLabel:formatLoadLabel,
  show(feature,sub='Vui lòng đợi trong giây lát...',options={}){
   const id=++loadSeq,started=Date.now(),entry={feature:formatLoadLabel(feature),sub};
   const minimumMs=Number.isFinite(options.minimumMs)?Math.max(0,options.minimumMs):400;
   activeLoads.set(id,entry);clearTimeout(flashTimer);flashTimer=0;renderLoadingState(entry.feature,entry.sub);
   let closing=false;
   const release=()=>{if(!activeLoads.has(id))return;activeLoads.delete(id);const last=[...activeLoads.values()].at(-1);if(last)renderLoadingState(last.feature,last.sub);else settleLoading();};
   const stop=()=>{if(closing)return;closing=true;const wait=(!automated&&!reduce.matches)?Math.max(0,minimumMs-(Date.now()-started)):0;if(wait)setTimeout(release,wait);else release();};
   stop.update=next=>{if(closing||!activeLoads.has(id))return;entry.sub=String(next);if([...activeLoads.keys()].at(-1)===id)renderLoadingState(entry.feature,entry.sub);};
   return stop;
  },
  showAI(feature,{size=0,kind='text',detail='',signal}={}){
   // The overlay follows the real request lifetime; length is used for wording, never a fabricated countdown.
   const length=Math.max(0,Number(size)||0),complex=kind==='image'||kind==='story'||length>1200,medium=length>240;
   const subject=kind==='image'?'ảnh':kind==='handwriting'?'nét viết':kind==='story'?'10 từ đã chọn':kind==='study'?'dữ liệu học tập':'nội dung';
   const stop=HSKLoading.show(feature,detail||'Đang gửi '+subject+' đến AI...',{minimumMs:0});
   let ended=false;
   const stages=[
    [2500,complex?'Đang chờ AI xử lý yêu cầu có nhiều dữ liệu...':medium?'Đang chờ AI xử lý nội dung dài hơn...':'Đang chờ AI phản hồi...'],
    [10000,'Yêu cầu vẫn đang xử lý. Thời gian phụ thuộc độ dài, độ khó và kết nối.'],
    [25000,'Vẫn chưa có kết quả AI. Có thể tiếp tục chờ hoặc hủy yêu cầu ở chức năng đang dùng.']
   ];
   const timers=stages.map(([ms,message])=>setTimeout(()=>{if(!ended)stop.update(message);},ms));
   const finish=()=>{if(ended)return;ended=true;timers.forEach(clearTimeout);signal?.removeEventListener('abort',finish);stop();};
   if(signal){if(signal.aborted)finish();else signal.addEventListener('abort',finish,{once:true});}
   return finish;
  },
  flash(feature,sub='Đang chuẩn bị giao diện...',duration,stage){
   if(stage)animateStage(stage);
   if(activeLoads.size)return;
   clearTimeout(flashTimer);
   const ms=duration??(automated?140:reduce.matches?120:460);
   renderLoadingState(feature,sub);
   flashTimer=setTimeout(()=>{flashTimer=0;settleLoading();},ms);
  },
  hide(force=false){if(force){activeLoads.clear();clearTimeout(flashTimer);flashTimer=0;}settleLoading(force);},
  get active(){return !loadingScreen.hidden&&loadingScreen.getAttribute('data-active')==='true';},
  get label(){return loadingTitle.textContent;}
 };
 const bootStatus=$('appLoadStatus');
 if(bootStatus&&!bootStatus.hidden&&!window.HSKLessons&&!window.HSKMusic){
  const stopBoot=HSKLoading.show('Dữ liệu học HSK đang load...',bootStatus.textContent||'Đang nạp từ vựng và giáo trình HSK 1–6...');
  window.addEventListener('hsk-lessons-ready',()=>stopBoot(),{once:true});window.addEventListener('hsk-music-ready',()=>stopBoot(),{once:true});window.addEventListener('hsk-data-load-error',()=>stopBoot(),{once:true});
 }
 // Phase 3: iOS Navigation Stack, Push/Pop transitions, subpage Back bar, Edge-Swipe Back & Drawer swipe-close.
 const iosRoots=new Set(['home','lessons','practice','notebook','search']),iosMusic=new Set(['music','music-play']);
 const iosRouteLabels={home:'Trang chủ',lessons:'Bài học',practice:'Luyện & Ôn',notebook:'Sổ từ vựng',search:'Tra cứu',profile:'Hồ sơ',account:'Cài đặt',learn:'Flashcard',exam:'Bài tập',study4:'Đề thi thử'};
 const navStack=['home'];let currentRoute='home',navMotionTimer=0,isPopping=false;
 const subpageBar=el('div',undefined,'ios-subpage-bar');subpageBar.id='iosSubpageBar';subpageBar.hidden=true;
 const backBtn=btn('',()=>goBack(),'ios-back-btn');backBtn.id='iosBackBtn';backBtn.setAttribute('aria-label','Quay lại trang trước');
 const backChev=el('span','‹','ios-back-chevron');backChev.setAttribute('aria-hidden','true');
 const backText=el('span','Quay lại','ios-back-label');backBtn.append(backChev,backText);subpageBar.append(backBtn);
 const largeTitleWrap=el('div',undefined,'ios-large-title-wrap');largeTitleWrap.id='iosLargeTitleWrap';largeTitleWrap.hidden=true;
 const largeDate=el('div',undefined,'ios-large-date');largeDate.id='iosLargeDate';largeDate.hidden=true;
 const largeHeading=el('h2','Trang chủ','ios-large-title');largeHeading.id='iosLargeTitle';
 largeTitleWrap.append(largeDate,largeHeading);
 if(main){main.prepend(largeTitleWrap);main.prepend(subpageBar);}
 const edgeInd=el('div','‹','ios-edge-back-indicator');edgeInd.id='iosEdgeBackIndicator';edgeInd.setAttribute('aria-hidden','true');body.append(edgeInd);
 const iosLargeNames={home:'Hôm nay',lessons:'Bài học',practice:'Luyện tập',notebook:'Sổ từ',search:'Tra cứu'};
 function formatIosDate(){try{const d=new Date(),days=['Chủ nhật','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'];return days[d.getDay()]+', '+d.getDate()+' Thg '+(d.getMonth()+1);}catch{return '';}}
 // Direct iOS Prototype Home Shell (used verbatim on mobile-ux, wired to real app modules; desktop untouched).
 const protoHome=el('div',undefined,'ios-proto-home');protoHome.id='iosProtoHome';
 const protoChev='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="ios-proto-chev" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
 protoHome.innerHTML=`
  <div class="ios-proto-search" role="button" tabindex="0" aria-label="Tra cứu nhanh">
   <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"/><path d="m20 20-3.8-3.8"/></svg>
   <span class="ios-proto-search-ph">Tra chữ Hán, pinyin, nghĩa…</span>
   <button type="button" class="ios-proto-draw-btn" aria-label="Vẽ chữ Hán">Vẽ</button>
  </div>
  <section class="ios-proto-hero" aria-label="Học hôm nay">
   <div class="ios-proto-hero-top">
    <div class="ios-proto-hero-copy">
     <div class="ios-proto-hero-kicker">TIẾP TỤC LỘ TRÌNH</div>
     <div class="ios-proto-hero-title" id="iosProtoHeroTitle">Bắt đầu học HSK</div>
     <div class="ios-proto-hero-sub" id="iosProtoHeroSub">Từ vựng, hội thoại và bài tập theo bài</div>
    </div>
    <div class="ios-proto-ring" aria-hidden="true">
     <svg width="56" height="56" viewBox="0 0 56 56"><circle class="ios-proto-ring-track" cx="28" cy="28" r="22" fill="none" stroke-width="5"/><circle class="ios-proto-ring-fill" id="iosProtoRingFill" cx="28" cy="28" r="22" fill="none" stroke-width="5" stroke-linecap="round" stroke-dasharray="138.2" stroke-dashoffset="138.2"/></svg>
     <span class="ios-proto-ring-pct" id="iosProtoRingPct">0%</span>
    </div>
   </div>
   <div class="ios-proto-hero-actions">
    <button type="button" class="ios-proto-cta-main" id="iosProtoHeroGo">Học tiếp ngay</button>
    <button type="button" class="ios-proto-cta-sec" id="iosProtoHeroGoal">Mục tiêu</button>
   </div>
  </section>
  <section class="ios-proto-word" aria-label="Từ vựng hôm nay">
   <div class="ios-proto-word-tap" id="iosProtoWordTap" role="button" tabindex="0">
    <div class="ios-proto-word-han" id="iosProtoWordHan">你好</div>
    <div class="ios-proto-word-info">
     <div class="ios-proto-word-meta"><span class="ios-proto-word-pin" id="iosProtoWordPin">nǐ hǎo</span><span class="ios-proto-word-hsk" id="iosProtoWordHsk">HSK</span></div>
     <div class="ios-proto-word-mean" id="iosProtoWordMean">Xin chào</div>
    </div>
   </div>
   <div class="ios-proto-word-btns">
    <button type="button" class="ios-proto-ico-btn ios-proto-refresh" id="iosProtoWordNext" aria-label="Đổi từ"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.3-6.4L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.3 6.4L3 16"/><path d="M3 21v-5h5"/></svg></button>
    <button type="button" class="ios-proto-ico-btn ios-proto-speak" id="iosProtoWordSpeak" aria-label="Nghe phát âm"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 9 7.5 9 12.5 5 12.5 19 7.5 15 3 15 3 9"/><path d="M16 8.8a4.5 4.5 0 0 1 0 6.4"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></svg></button>
   </div>
  </section>
  <section class="ios-proto-squircles" aria-label="Lối tắt nhanh">
   <button type="button" class="ios-proto-sq" data-proto-go="srs"><span class="ios-proto-sq-ic is-srs"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.3-6.4L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.3 6.4L3 16"/><path d="M3 21v-5h5"/></svg></span><strong>Ôn SRS</strong><span class="ios-proto-sq-sub" id="iosProtoSrsSub">Đến hạn</span></button>
   <button type="button" class="ios-proto-sq" data-proto-go="quiz"><span class="ios-proto-sq-ic is-quiz"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg></span><strong>Trắc nghiệm</strong><span class="ios-proto-sq-sub">5 phút</span></button>
   <button type="button" class="ios-proto-sq" data-proto-go="ai-qa"><span class="ios-proto-sq-ic is-ai"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/></svg></span><strong>Gia sư AI</strong><span class="ios-proto-sq-sub">Hỏi đáp</span></button>
   <button type="button" class="ios-proto-sq" data-proto-go="notebook"><span class="ios-proto-sq-ic is-music"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg></span><strong>Sổ từ vựng</strong><span class="ios-proto-sq-sub">Từ đã lưu</span></button>
  </section>
  <section class="ios-proto-plan" aria-label="Kế hoạch hôm nay">
   <div class="ios-proto-plan-head"><span>KẾ HOẠCH HÔM NAY</span><button type="button" id="iosProtoPlanEdit">Chỉnh sửa</button></div>
   <div class="ios-proto-group" id="iosProtoPlanList"></div>
  </section>`;
 $('studioHome')?.prepend(protoHome);
 // Reuse the real quick-action buttons and media links; do not clone or disable feature entry points.
 const homeMediaGrid=$('studioHome')?.querySelector('.home-music-grid');
 const homeShortcutGrid=$('studioHome')?.querySelector('.shortcut-grid');
 const homeHero=$('mobileTodayHero');
 const protoSearch=protoHome.querySelector('.ios-proto-search');
 const protoShortcuts=protoHome.querySelector('.ios-proto-squircles');
 const home=$('studioHome');
 const homePrimary=home?.querySelector('.dashboard-primary');
 const homeDashboard=home?.querySelector('.dashboard-grid');
 const homePathwayHead=homePrimary?.querySelector('.pathway-head');
 const homePathway=homePrimary?.querySelector('.pathway');
 protoShortcuts?.remove();
 function placeHomeContent(){
  const homeWord=$('homeDailyWord');
  const homeSearchDetails=$('homeQuickSearch')?.closest('.overview-search');
  const homeCustomCard=$('homeCustomLesson');
  const inMusic=iosMusic.has(currentRoute)||iosMusic.has(body.dataset.studioHub||'');
  if(media.matches&&!narrowRail.matches&&!inMusic){
   homeShortcutGrid?.classList.add('ios-proto-shortcuts');
   if(homeSearchDetails&&homeSearchDetails.parentElement!==protoHome&&protoSearch)protoSearch.after(homeSearchDetails);
   if(homeWord&&homeWord.parentElement!==protoHome){const anchor=homeSearchDetails?.parentElement===protoHome?homeSearchDetails:protoSearch;if(anchor)anchor.after(homeWord);}
   if(homeSearchDetails&&homeWord&&homeSearchDetails.parentElement===protoHome&&homeWord.parentElement===protoHome&&homeSearchDetails.nextElementSibling!==homeWord)homeSearchDetails.after(homeWord);
   if(homeHero&&homeHero.parentElement!==protoHome){const anchor=homeWord?.parentElement===protoHome?homeWord:(homeSearchDetails?.parentElement===protoHome?homeSearchDetails:protoSearch);if(anchor)anchor.after(homeHero);}
   if(homeWord&&homeHero&&homeWord.parentElement===protoHome&&homeHero.parentElement===protoHome&&homeWord.nextElementSibling!==homeHero)homeWord.after(homeHero);
   if(homeCustomCard&&homeHero&&homeCustomCard.parentElement!==protoHome)homeHero.after(homeCustomCard);
   if(homeCustomCard&&homeHero&&homeCustomCard.parentElement===protoHome&&homeHero.nextElementSibling!==homeCustomCard)homeHero.after(homeCustomCard);
   const anchor=homeCustomCard?.parentElement===protoHome?homeCustomCard:(homeHero?.parentElement===protoHome?homeHero:homeWord);
   if(homeShortcutGrid&&anchor&&anchor.nextElementSibling!==homeShortcutGrid)anchor.after(homeShortcutGrid);
   if(homeMediaGrid&&homeShortcutGrid&&homeShortcutGrid.nextElementSibling!==homeMediaGrid)homeShortcutGrid.after(homeMediaGrid);
   if(homePathway&&homeMediaGrid&&homePathway.parentElement!==protoHome)homeMediaGrid.after(homePathway);
   if(homePathway&&homeMediaGrid&&homePathway.parentElement===protoHome&&homeMediaGrid.nextElementSibling!==homePathway)homeMediaGrid.after(homePathway);
  }else if(homePrimary){
   homeShortcutGrid?.classList.remove('ios-proto-shortcuts');
   const pathwayAnchor=homePathwayHead?.parentElement===homePrimary?homePathwayHead:homePrimary.querySelector('.pathway-head');
   if(homeShortcutGrid&&homeShortcutGrid.parentElement!==homePrimary){const anchor=homeMediaGrid?.parentElement===homePrimary?homeMediaGrid:pathwayAnchor;if(anchor)anchor.before(homeShortcutGrid);else homePrimary.prepend(homeShortcutGrid);}
   if(homeMediaGrid&&homeMediaGrid.parentElement!==homePrimary){const anchor=homePathwayHead?.parentElement===homePrimary?homePathwayHead:homePrimary.querySelector('.pathway-head');if(anchor)anchor.before(homeMediaGrid);else homePrimary.append(homeMediaGrid);}
   if(homePathway&&homePathway.parentElement!==homePrimary){if(homePathwayHead?.parentElement===homePrimary)homePathwayHead.after(homePathway);else homePrimary.append(homePathway);}
   if(homeHero&&homeHero.parentElement===protoHome)home.insertBefore(homeHero,homeDashboard||home.firstChild);
   const restoreMobile=media.matches&&(inMusic||narrowRail.matches);
   if(restoreMobile){
    if(homeWord&&homeWord.parentElement===protoHome)home.insertBefore(homeWord,homeHero||homeDashboard||null);
    if(homeSearchDetails&&homeSearchDetails.parentElement===protoHome)home.insertBefore(homeSearchDetails,homeWord||homeHero||homeDashboard||null);
    if(homeCustomCard&&homeCustomCard.parentElement===protoHome&&homeHero)homeHero.after(homeCustomCard);
   }else{
    const homeSide=home.querySelector('.dashboard-side');
    const sideNodes=[homeSearchDetails,homeWord].filter(node=>node?.parentElement===protoHome);
    if(homeSide&&sideNodes.length)homeSide.prepend(...sideNodes);
    if(homeCustomCard&&homeCustomCard.parentElement===protoHome&&homeSide)homeSide.append(homeCustomCard);
   }
  }
 }
 placeHomeContent();
 const homeOrderObserver=new MutationObserver(placeHomeContent);
 homeOrderObserver.observe(protoHome,{childList:true});
 homeOrderObserver.observe(home,{childList:true});
 media.addEventListener('change',placeHomeContent);narrowRail.addEventListener('change',placeHomeContent);
 // Wire prototype controls to real app modules
 protoHome.querySelector('.ios-proto-search')?.addEventListener('click',e=>{if(e.target.closest('.ios-proto-draw-btn'))return;window.HSKStudio?.navigate('search');setTimeout(()=>$('searchInput')?.focus(),50);});
 protoHome.querySelector('.ios-proto-draw-btn')?.addEventListener('click',e=>{e.stopPropagation();window.HSKStudio?.navigate('search');setTimeout(()=>$('handwritingOpen')?.click(),50);});
 $('iosProtoHeroGo')?.addEventListener('click',()=>{const real=$('mobileTodayHero')?.querySelector('.mobile-hero-cta');if(real)real.click();else window.HSKStudio?.navigate('lessons');});
 $('iosProtoHeroGoal')?.addEventListener('click',()=>openPlan());
 $('iosProtoPlanEdit')?.addEventListener('click',()=>openPlan());
 $('iosProtoWordNext')?.addEventListener('click',()=>$('homeDailyWord')?.querySelector('.overview-word-head button')?.click());
 $('iosProtoWordSpeak')?.addEventListener('click',()=>$('homeDailyWord')?.querySelector('.overview-word-sound button')?.click());
 $('iosProtoWordTap')?.addEventListener('click',()=>{const han=$('iosProtoWordHan')?.textContent?.trim();if(!han)return;window.HSKStudio?.navigate('search');if($('searchInput')){$('searchInput').value=han;$('searchForm')?.requestSubmit();}});
 protoHome.querySelectorAll('[data-proto-go]').forEach(b=>b.addEventListener('click',()=>window.HSKStudio?.navigate(b.dataset.protoGo)));
 function syncIosVisualIcons(){
  if(!media.matches||narrowRail.matches)return;
  const hub=body.dataset.studioHub||'';
  const inMusic=iosMusic.has(currentRoute)||iosMusic.has(hub);
  const streak=$('homeStreak'),pill=$('levelPill');
  if(inMusic){
   if(streak?.querySelector('.ios-flame-svg')){const num=streak.querySelector('.ios-streak-num')?.textContent||'0';streak.textContent='🔥 '+num;}
   pill?.querySelector('.ios-chev-svg')?.remove();
   return;
  }
  // 1. Keep optically centered SVG flame in #homeStreak
  if(streak&&!streak.querySelector('.ios-flame-svg')){
   const num=(streak.textContent||'0').replace(/[^\d]/g,'')||'0';
   streak.textContent='';
   streak.insertAdjacentHTML('beforeend','<svg class="ios-flame-svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.9 2.3c-.4-.4-1.1-.3-1.3.2-.6 1.8-1.7 3.2-3 4.5-1.9 1.9-3.6 3.7-3.6 7 0 4 3.1 7 7 7s7-3 7-7c0-2.6-1.2-5-2.9-6.6-.4-.4-1.1-.2-1.2.4-.2 1-.7 1.8-1.5 2.3.7-2.6.5-5.6-.5-7.8Z"/></svg><span class="ios-streak-num"></span>');
   text(streak.querySelector('.ios-streak-num'),num);
   if(!streak.dataset.iosObs){streak.dataset.iosObs='1';new MutationObserver(()=>syncIosVisualIcons()).observe(streak,{childList:true,characterData:true,subtree:true});}
  }
  // 2. Attach optically centered SVG chevron to #levelPill
  if(pill&&!pill.querySelector('.ios-chev-svg')){
   pill.insertAdjacentHTML('beforeend','<svg class="ios-chev-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
  }
  // 3. Sync real Hero progress & labels into #iosProtoHome
  const realHero=$('mobileTodayHero');
  if(realHero){
   const hTitle=realHero.querySelector('.mobile-hero-top h2')?.textContent?.trim();
   const hSub=(realHero.querySelector('.overview-lesson')?.textContent||realHero.querySelector('p')?.textContent||'').trim();
   const hCta=realHero.querySelector('.mobile-hero-cta')?.textContent?.trim();
   if(hTitle)text($('iosProtoHeroTitle'),hTitle);
   if(hSub)text($('iosProtoHeroSub'),hSub);
   if(hCta)text($('iosProtoHeroGo'),hCta);
   const meter=realHero.querySelector('progress');
   const ratio=meter&&meter.max>0?Math.max(0,Math.min(1,meter.value/meter.max)):0;
   $('iosProtoRingFill')?.setAttribute('stroke-dashoffset',(138.2*(1-ratio)).toFixed(1));
   text($('iosProtoRingPct'),Math.round(ratio*100)+'%');
  }
  // 4. Sync real Daily Word from #homeDailyWord
  const dw=$('homeDailyWord');
  if(dw){
   if(!dw.dataset.iosObs){dw.dataset.iosObs='1';new MutationObserver(()=>syncIosVisualIcons()).observe(dw,{childList:true,characterData:true,subtree:true});}
   const han=dw.querySelector('summary strong')?.textContent?.trim();
   const spans=[...dw.querySelectorAll('summary span')];
   const pin=spans[0]?.textContent?.trim()||'';
   const mean=spans[1]?.textContent?.trim()||'';
   if(han&&!han.includes('Đang tải')){
    text($('iosProtoWordHan'),han);
    text($('iosProtoWordPin'),pin);
    text($('iosProtoWordMean'),mean);
    const lv=$('studioLevelText')?.textContent?.trim()||'HSK';
    text($('iosProtoWordHsk'),/HSK\s*\d/.test(lv)?lv:'HSK');
   }
  }
  // 5. Sync SRS due count & Grouped Plan List
  const due=$('homeDueBadge')?.textContent?.trim();
  text($('iosProtoSrsSub'),due&&Number(due)>0?due+' từ':'Ôn thẻ');
  const planList=$('iosProtoPlanList');
  if(planList){
   const realTasks=[...document.querySelectorAll('#planTasks .plan-task')];
   const rowIcons=[
    {cls:'is-green',svg:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'},
    {cls:'is-purple',svg:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>'},
    {cls:'is-amber',svg:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>'}
   ];
   const items=realTasks.length?realTasks.slice(0,4).map((t,i)=>({
    title:t.querySelector('strong')?.textContent?.trim()||'Nhiệm vụ học',
    sub:t.querySelector('p')?.textContent?.trim()||'Nhấn để bắt đầu',
    ic:rowIcons[i%rowIcons.length],
    act:()=>t.querySelector('button')?.click()
   })):[
    {title:'Ôn thẻ đến hạn SRS',sub:(due&&Number(due)>0?due+' từ cần ôn hôm nay':'Luyện ghi nhớ ngắt quãng'),ic:rowIcons[0],act:()=>window.HSKStudio?.navigate('srs')},
    {title:'Giáo trình & Hội thoại HSK',sub:'Học từ vựng, nghe hội thoại theo bài',ic:rowIcons[1],act:()=>window.HSKStudio?.navigate('lessons')},
    {title:'Ôn câu hay làm sai',sub:'Tăng độ chính xác khi luyện thi',ic:rowIcons[2],act:()=>window.HSKStudio?.navigate('mistakes')}
   ];
   const sig=items.map(x=>x.title+'|'+x.sub).join('||');
   if(planList.dataset.sig!==sig){
    planList.dataset.sig=sig;planList.textContent='';
    items.forEach(item=>{
     const row=el('button',undefined,'ios-proto-row');row.type='button';
     row.innerHTML=`<span class="ios-proto-row-ic ${item.ic.cls}">${item.ic.svg}</span><span class="ios-proto-row-copy"><strong></strong><small></small></span>${protoChev}`;
     text(row.querySelector('strong'),item.title);text(row.querySelector('small'),item.sub);
     row.addEventListener('click',item.act);planList.append(row);
    });
   }
  }
 }
 function syncScrollGlass(){const y=Math.max(main?.scrollTop||0,area?.scrollTop||0,document.scrollingElement?.scrollTop||0,window.scrollY||0);const hdrB=$('studioHeader')?.getBoundingClientRect().bottom||56;const passed=!largeTitleWrap.hidden&&largeTitleWrap.getBoundingClientRect().bottom<hdrB+4;body.classList.toggle('ios-scrolled',media.matches&&(y>22||passed));}
 document.addEventListener('scroll',syncScrollGlass,{passive:true,capture:true});
 window.addEventListener('scroll',syncScrollGlass,{passive:true});
 function preserveMusicMenuGeometry(){
  const hub=body.dataset.studioHub||'';
  if(!iosMusic.has(currentRoute)&&!iosMusic.has(hub))return;
  $('musicMenuLibraryRow')?.style.setProperty('border-radius','var(--radius-none)','important');
  $('musicMenuSubCancel')?.style.setProperty('border-radius','var(--ios-radius-pill-btn)','important');
 }
 const musicMenuSheet=$('musicMenuSheet');
 if(musicMenuSheet&&!musicMenuSheet.dataset.iosGeometryBound){
  musicMenuSheet.dataset.iosGeometryBound='1';
  new MutationObserver(preserveMusicMenuGeometry).observe(musicMenuSheet,{childList:true,subtree:true});
 }
 function syncSubpageBar(){
  syncIosVisualIcons();
  placeHomeContent();
  const hub=body.dataset.studioHub||'';
  const inMusic=iosMusic.has(currentRoute)||iosMusic.has(hub);
  body.classList.toggle('ios-music-preserve',inMusic);
  preserveMusicMenuGeometry();
  const showBack=media.matches&&!body.classList.contains('mobile-focus')&&!iosRoots.has(currentRoute)&&!inMusic;
  const showLarge=media.matches&&!narrowRail.matches&&!body.classList.contains('mobile-focus')&&iosRoots.has(currentRoute)&&!inMusic&&!body.classList.contains('lesson-focus');
  hidden(subpageBar,!showBack);
  hidden(largeTitleWrap,!showLarge);
  body.classList.toggle('ios-has-large-title',showLarge);
  if(showBack){const prev=navStack.length>1?navStack[navStack.length-2]:'home';text(backText,iosRouteLabels[prev]||'Quay lại');}
  if(showLarge){
   text(largeHeading,iosLargeNames[currentRoute]||$('activeTitle')?.textContent||'Hôm nay');
   const isHome=currentRoute==='home';hidden(largeDate,!isHome);if(isHome)text(largeDate,formatIosDate());
  }
  syncScrollGlass();
 }
 function runNavMotion(dir){
  if(!media.matches||reduce.matches||automated||!main)return;
  main.getAnimations?.({subtree:true}).forEach(a=>{if(a.id==='ios-scene-transition')a.cancel();});
  clearTimeout(navMotionTimer);main.classList.remove('ios-nav-push','ios-nav-pop');
  void main.offsetWidth;main.classList.add(dir==='pop'?'ios-nav-pop':'ios-nav-push');
  navMotionTimer=setTimeout(()=>{main.classList.remove('ios-nav-push','ios-nav-pop');navMotionTimer=0;},260);
 }
 function goBack(){
  const prev=navStack.length>1?(navStack.pop(),navStack[navStack.length-1]):'home';
  isPopping=true;try{window.HSKStudio?.navigate(prev);}finally{isPopping=false;}
 }
 function hookStudioNav(){
  if(!window.HSKStudio||typeof window.HSKStudio.navigate!=='function'||window.HSKStudio.navigate._iosWrapped)return;
  const orig=window.HSKStudio.navigate;
  const wrapped=function(name,options={}){
   const prev=currentRoute,target=String(name||'home');
   const result=orig.call(this,name,options);
   currentRoute=target;
   if(iosRoots.has(target)&&options?.fromMobileDock){navStack.length=0;navStack.push(target);}
   else if(isPopping){if(!navStack.length||navStack[navStack.length-1]!==target)navStack.push(target);}
   else if(target!==prev){if(iosRoots.has(target)){navStack.length=0;navStack.push(target);}else{navStack.push(target);if(navStack.length>12)navStack.shift();}}
   syncSubpageBar();
   if(media.matches&&target!==prev&&!iosMusic.has(target)&&!iosMusic.has(prev)&&!options?.fromMobileDock){
    if(isPopping)runNavMotion('pop');
    else if(!iosRoots.has(target))runNavMotion('push');
   }
   return result;
  };
  wrapped._iosWrapped=true;window.HSKStudio.navigate=wrapped;syncSubpageBar();
 }
 hookStudioNav();setTimeout(hookStudioNav,0);window.addEventListener('DOMContentLoaded',hookStudioNav,{once:true});
 media.addEventListener('change',syncSubpageBar);
 new MutationObserver(syncSubpageBar).observe(body,{attributes:true,attributeFilter:['class','data-studio-hub']});
 // Edge-swipe from left screen edge to go back on mobile subpages.
 let edgeSwipe=null;
 const resetEdge=()=>{edgeSwipe=null;edgeInd.classList.remove('is-active','is-ready');edgeInd.style.transform='';edgeInd.style.opacity='';};
 document.addEventListener('touchstart',e=>{
  if(!media.matches||subpageBar.hidden||e.touches.length!==1||body.classList.contains('drawer-open')||document.querySelector('dialog[open]')||e.target?.closest?.('input,textarea,select,canvas'))return;
  const t=e.touches[0];if(t.clientX>26)return;
  edgeSwipe={x:t.clientX,y:t.clientY,dx:0,active:false};
 },{passive:true});
 document.addEventListener('touchmove',e=>{
  if(!edgeSwipe||e.touches.length!==1)return;
  const t=e.touches[0],dx=t.clientX-edgeSwipe.x,dy=t.clientY-edgeSwipe.y;
  if(!edgeSwipe.active){if(dx<10||Math.abs(dy)>dx*0.8){if(Math.abs(dy)>14||dx<-6)resetEdge();return;}edgeSwipe.active=true;edgeInd.classList.add('is-active');}
  edgeSwipe.dx=Math.max(0,dx);
  const progress=Math.min(1,edgeSwipe.dx/72);
  edgeInd.style.transform='translate3d('+Math.round(Math.min(28,edgeSwipe.dx*0.32))+'px,-50%,0) scale('+(0.8+progress*0.2).toFixed(2)+')';
  edgeInd.style.opacity=progress.toFixed(2);
  edgeInd.classList.toggle('is-ready',edgeSwipe.dx>=72);
 },{passive:true});
 document.addEventListener('touchend',()=>{if(!edgeSwipe)return;const trigger=edgeSwipe.active&&edgeSwipe.dx>=72;resetEdge();if(trigger)goBack();},{passive:true});
 document.addEventListener('touchcancel',resetEdge,{passive:true});
 // Swipe left on open mobile drawer to close it smoothly.
 const drawerNode=$('drawer');
 if(drawerNode){
  let dSwipe=null;
  drawerNode.addEventListener('touchstart',e=>{if(!media.matches||iosMusic.has(currentRoute)||iosMusic.has(body.dataset.studioHub)||!body.classList.contains('drawer-open')||e.touches.length!==1)return;const t=e.touches[0];dSwipe={x:t.clientX,y:t.clientY,dx:0};},{passive:true});
  drawerNode.addEventListener('touchmove',e=>{if(!dSwipe||e.touches.length!==1)return;const t=e.touches[0];dSwipe.dx=t.clientX-dSwipe.x;if(Math.abs(t.clientY-dSwipe.y)>Math.abs(dSwipe.dx)*1.2&&Math.abs(t.clientY-dSwipe.y)>16)dSwipe=null;},{passive:true});
  drawerNode.addEventListener('touchend',()=>{if(!dSwipe)return;const close=dSwipe.dx<-60;dSwipe=null;if(close)($('drawerClose')||$('drawerScrim'))?.click();},{passive:true});
  drawerNode.addEventListener('touchcancel',()=>{dSwipe=null;},{passive:true});
 }
 schedule();window.HSKLoading=HSKLoading;window.HSKMobileUX={refresh:schedule,openPlan,word:openWord,loading:HSKLoading,goBack};
})();


