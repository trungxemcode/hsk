/* Reminder metadata and Lock Screen vocab settings; learning history stays in existing local storage. */
(async function () {
  const KEY='hsk-push-preferences-v1', status=$('pushStatus'), enable=$('pushEnable'), disable=$('pushDisable'), hour=$('pushHour');
  const updateStatus=$('updatePushStatus'),updateEnable=$('updatePushEnable'),updateDisable=$('updatePushDisable');
  const lockBox=$('lockVocabSettings'),lockEnable=$('lockVocabEnable'),lockDisable=$('lockVocabDisable'),lockNext=$('lockVocabNext');
  const lockSource=$('lockVocabSource'),lockLevel=$('lockVocabLevel'),lockInterval=$('lockVocabInterval'),lockFrom=$('lockVocabFrom'),lockTo=$('lockVocabTo');
  const lockStatus=$('lockVocabStatus'),lockPoolInfo=$('lockVocabPoolInfo');
  const lockWidgetTap=$('lockWidgetTap'),lockWidgetDownload=$('lockWidgetDownload'),lockWidgetCopy=$('lockWidgetCopy'),lockWidgetStatus=$('lockWidgetStatus');
  const lockPreviewTitle=$('lockVocabPreviewTitle'),lockPreviewBody=$('lockVocabPreviewBody'),lockPreviewMeta=$('lockVocabPreviewMeta');
  const LockCore=window.HSKLockScreenVocabCore||null;
  const ownerUid=()=>{try{return JSON.parse(localStorage.getItem('hsk-account-meta-v1')||'{}').uid||'guest';}catch(_){return 'guest';}};
  const defaultLockPrefs=()=>LockCore?LockCore.normalizePrefs({}):{enabled:false,source:'mixed',level:'target',intervalMinutes:30,fromHour:6,toHour:22,widgetTapAction:'rotate'};
  let who=ownerUid();
  let prefs={enabled:false,updates:false,hour:20}, lockPrefs=defaultLockPrefs(), lockState=null, lockDeckKey='', sdk=null, config=null, timer, lockSyncChain=Promise.resolve();
  try { const value=JSON.parse(localStorage.getItem(KEY)||'null');if(value&&Number.isInteger(value.hour)&&value.hour>=0&&value.hour<=23)prefs={enabled:value.enabled===true,updates:value.updates===true,hour:value.hour}; } catch (_) {}
  function lockPrefsKey(){return (LockCore?LockCore.PREFS_KEY_PREFIX:'hsk-lockscreen-vocab-prefs-v1:')+who;}
  function loadLockPrefs(){
    if(!LockCore){lockPrefs=defaultLockPrefs();return;}
    try{lockPrefs=LockCore.normalizePrefs(JSON.parse(localStorage.getItem(lockPrefsKey())||'null'));}catch(_){lockPrefs=defaultLockPrefs();}
  }
  function saveLockPrefs(){
    try{localStorage.setItem(lockPrefsKey(),JSON.stringify(lockPrefs));}catch(_){if(lockStatus)lockStatus.textContent='Không lưu được cài đặt màn hình khoá trên thiết bị này.';}
  }
  function currentTargetLevel(){
    const planned=Number(window.HSKPlanner?.plan?.target);
    if(Number.isInteger(planned)&&planned>=1&&planned<=6)return planned;
    const domVal=Number($('studioTargetLevel')?.value);
    if(Number.isInteger(domVal)&&domVal>=1&&domVal<=6)return domVal;
    return 5;
  }
  function effectiveLockLevel(){
    if(LockCore)return LockCore.resolveLevelNumber(lockPrefs,currentTargetLevel());
    return lockPrefs.level==='target'?String(currentTargetLevel()):lockPrefs.level;
  }
  function applyLockControls(){
    if(!lockBox)return;
    if(lockSource)lockSource.value=lockPrefs.source;
    if(lockLevel)lockLevel.value=lockPrefs.level;
    if(lockInterval)lockInterval.value=String(lockPrefs.intervalMinutes);
    if(lockFrom)lockFrom.value=String(lockPrefs.fromHour);
    if(lockTo)lockTo.value=String(lockPrefs.toHour);
    if(lockWidgetTap)lockWidgetTap.value=lockPrefs.widgetTapAction||'rotate';
  }
  function openLockDB(){
    return new Promise((resolve,reject)=>{
      if(typeof indexedDB==='undefined'||!LockCore){resolve(null);return;}
      let req;
      try{req=indexedDB.open(LockCore.DB_NAME,LockCore.DB_VERSION);}catch(err){reject(err);return;}
      req.onupgradeneeded=()=>{
        const db=req.result;
        if(!db.objectStoreNames.contains(LockCore.STORE_NAME))db.createObjectStore(LockCore.STORE_NAME);
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error||Error('indexedDB'));
    });
  }
  async function readLockDB(){
    let db=null;
    try{
      db=await openLockDB();
      if(!db)return null;
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(LockCore.STORE_NAME,'readonly');
        const req=tx.objectStore(LockCore.STORE_NAME).get(LockCore.STATE_KEY);
        req.onsuccess=()=>resolve(req.result||null);
        req.onerror=()=>reject(req.error);
      });
    }catch(_){return null;}finally{try{db?.close();}catch(_){}}
  }
  async function writeLockDB(state){
    let db=null;
    try{
      db=await openLockDB();
      if(!db)return;
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(LockCore.STORE_NAME,'readwrite');
        tx.objectStore(LockCore.STORE_NAME).put(state,LockCore.STATE_KEY);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error);
      });
    }catch(_){}finally{try{db?.close();}catch(_){}}
  }
  function renderLockPreview(card,metaText){
    if(!lockBox||!LockCore)return;
    const fmt=LockCore.formatNotification(card);
    if(lockPreviewTitle)lockPreviewTitle.textContent=fmt.title;
    if(lockPreviewBody)lockPreviewBody.textContent=fmt.body;
    if(lockPreviewMeta&&metaText)lockPreviewMeta.textContent=metaText;
  }
  function queueLockSync(forceReset){
    lockSyncChain=lockSyncChain.then(()=>syncLockVocabStore(forceReset)).catch(()=>{});
    return lockSyncChain;
  }
  async function syncLockVocabStore(forceReset){
    if(!LockCore||!lockBox)return;
    const allWords=typeof words!=='undefined'&&Array.isArray(words)?words:[];
    const allRecords=typeof records!=='undefined'&&records?records:{};
    const deck=LockCore.buildCandidateDeck(allWords,allRecords,lockPrefs,currentTargetLevel());
    const nextDeckKey=[who,lockPrefs.source,deck.effectiveLevel].join('|');
    const existing=lockState||await readLockDB();
    const keepHistory=!forceReset&&existing&&existing.deckKey===nextDeckKey;
    const state={
      enabled:lockPrefs.enabled,
      owner:who,
      deckKey:nextDeckKey,
      prefs:lockPrefs,
      effectiveLevel:deck.effectiveLevel,
      cards:deck.cards,
      cursor:keepHistory&&Number.isInteger(existing.cursor)?existing.cursor:0,
      recentKeys:keepHistory&&Array.isArray(existing.recentKeys)?existing.recentKeys:[],
      lastShownKey:keepHistory&&typeof existing.lastShownKey==='string'?existing.lastShownKey:'',
      updatedAt:Date.now()
    };
    const previewCard=state.cards.find(c=>c.key===state.lastShownKey)||state.cards[0]||null;
    if(previewCard){
      if(!state.lastShownKey){
        state.lastShownKey=previewCard.key;
        state.cursor=state.cards.length>1?1:0;
        state.recentKeys=[previewCard.key];
      }
      renderLockPreview(previewCard,'Xem trước');
    }
    lockDeckKey=nextDeckKey;
    lockState=state;
    await writeLockDB(state);
    if(lockPoolInfo){
      const levelText=deck.effectiveLevel==='all'?'Tất cả HSK 1–6':'HSK '+deck.effectiveLevel;
      let note='Kho từ phù hợp: '+deck.counts.selected+' từ ('+deck.counts.learned+' đã học · '+deck.counts.new+' từ mới) · '+levelText+'.';
      if(deck.fallbackScope==='all-learned')note+=' Cấp này chưa có từ đã học; tạm dùng từ đã học ở cấp khác.';
      else if(deck.fallbackScope==='new-until-learned')note+=' Bạn chưa đánh dấu từ đã học; tạm hiện từ mới cho đến khi bạn học thêm.';
      else if(deck.fallbackScope==='learned-complete')note+=' Bạn đã học hết cấp này; đang xoay vòng lại từ đã học.';
      lockPoolInfo.textContent=note;
    }
  }
  async function rotateLockPreview(){
    if(!LockCore||!lockBox)return;
    await lockSyncChain;
    if(!lockState||!Array.isArray(lockState.cards)||!lockState.cards.length)await syncLockVocabStore(false);
    const picked=LockCore.pickNextCard(lockState||{cards:[]});
    if(!picked.card){
      if(lockStatus)lockStatus.textContent='Chưa có từ vựng nào sẵn sàng để hiển thị.';
      return;
    }
    lockState=picked.nextState;
    await writeLockDB(lockState);
    renderLockPreview(picked.card,'Vừa đổi từ');
    try{
      const swAllowed=typeof Notification!=='undefined'&&Notification.permission==='granted'&&navigator.serviceWorker;
      if(swAllowed){
        const reg=await navigator.serviceWorker.getRegistration();
        const worker=reg?.active;
        if(worker&&typeof MessageChannel!=='undefined'){
          await new Promise(resolve=>{
            const ch=new MessageChannel();
            const failSafe=setTimeout(()=>resolve(false),1200);
            ch.port1.onmessage=()=>{clearTimeout(failSafe);resolve(true);};
            try{worker.postMessage({type:'HSK_LOCK_VOCAB_PREVIEW_PUSH',card:picked.card},[ch.port2]);}catch(_){clearTimeout(failSafe);resolve(false);}
          });
        }
      }
    }catch(_){}
  }
  async function buildWidgetPayload(){
    if(!LockCore||!lockBox)return null;
    await lockSyncChain;
    if(!lockState||!Array.isArray(lockState.cards)||!lockState.cards.length)await syncLockVocabStore(false);
    const cards=Array.isArray(lockState?.cards)?lockState.cards:[];
    const level=lockState?.effectiveLevel||effectiveLockLevel();
    const appUrl=new URL('./app-hoc-hsk.html',location.href).href;
    const code=LockCore.buildScriptableWidgetCode({cards,effectiveLevel:level},lockPrefs,{appUrl,tapAction:lockPrefs.widgetTapAction});
    return {code,count:cards.length,level};
  }
  async function copyWidgetScript(){
    const payload=await buildWidgetPayload();
    if(!payload||!payload.count){
      if(lockWidgetStatus)lockWidgetStatus.textContent='Chưa có dữ liệu từ vựng để tạo Widget. Hãy chờ app tải xong rồi thử lại.';
      return;
    }
    let copied=false;
    try{
      if(navigator.clipboard?.writeText){
        await navigator.clipboard.writeText(payload.code);
        copied=true;
      }
    }catch(_){}
    if(!copied){
      try{
        const ta=document.createElement('textarea');
        ta.value=payload.code;
        ta.setAttribute('readonly','');
        ta.style.position='fixed';
        ta.style.left='-9999px';
        document.body.append(ta);
        ta.select();
        copied=document.execCommand('copy');
        ta.remove();
      }catch(_){}
    }
    const levelText=payload.level==='all'?'HSK 1–6':'HSK '+payload.level;
    if(lockWidgetStatus){
      lockWidgetStatus.textContent=copied
        ?'Đã sao chép mã Scriptable ('+payload.count+' từ · '+levelText+'). Mở Scriptable → bấm + → Dán và lưu tên HSK-LockScreen.'
        :'Không sao chép tự động được trên trình duyệt này. Hãy bấm Tải / Gửi sang Scriptable (.js).';
    }
  }
  async function downloadWidgetScript(){
    const payload=await buildWidgetPayload();
    if(!payload||!payload.count){
      if(lockWidgetStatus)lockWidgetStatus.textContent='Chưa có dữ liệu từ vựng để tạo Widget. Hãy chờ app tải xong rồi thử lại.';
      return;
    }
    const filename=LockCore?.SCRIPTABLE_FILENAME||'HSK-LockScreen.js';
    const levelText=payload.level==='all'?'HSK 1–6':'HSK '+payload.level;
    const canShareFiles=typeof File!=='undefined'&&typeof navigator.share==='function'&&typeof navigator.canShare==='function';
    if(canShareFiles){
      try{
        const file=new File([payload.code],filename,{type:'text/javascript'});
        if(navigator.canShare({files:[file]})){
          await navigator.share({files:[file],title:filename});
          if(lockWidgetStatus)lockWidgetStatus.textContent='Đã gửi '+filename+' ('+payload.count+' từ · '+levelText+'). Chọn Scriptable hoặc Lưu vào Tệp để cài Widget.';
          return;
        }
      }catch(err){
        if(err?.name==='AbortError'){
          if(lockWidgetStatus)lockWidgetStatus.textContent='Đã huỷ chia sẻ tệp '+filename+'.';
          return;
        }
      }
    }
    try{
      const blob=new Blob([payload.code],{type:'text/javascript;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;
      a.download=filename;
      a.style.display='none';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(()=>{try{URL.revokeObjectURL(url);}catch(_){}},1000);
      if(lockWidgetStatus)lockWidgetStatus.textContent='Đã tải tệp '+filename+' ('+payload.count+' từ · '+levelText+'). Mở tệp này bằng app Scriptable trên iPhone.';
    }catch(_){
      if(lockWidgetStatus)lockWidgetStatus.textContent='Không tải được tệp '+filename+'. Hãy thử nút Sao chép mã Scriptable.';
    }
  }
  // Surface unsupported/configuration states on Home and Lock Screen settings as well as in SRS.
  new MutationObserver(()=>{
    if(!sdk){
      if(updateStatus)updateStatus.textContent=status.textContent;
      if(lockStatus&&!lockPrefs.enabled)lockStatus.textContent=status.textContent;
    }
  }).observe(status,{childList:true,subtree:true,characterData:true});
  for(let h=0;h<24;h++){const o=document.createElement('option');o.value=h;o.textContent='Khoảng '+String(h).padStart(2,'0')+':00';hour.append(o);}hour.value=prefs.hour;
  if(lockFrom&&lockTo){
    for(let h=0;h<24;h++){const o=document.createElement('option');o.value=h;o.textContent=String(h).padStart(2,'0')+':00';lockFrom.append(o);}
    for(let h=1;h<=24;h++){const o=document.createElement('option');o.value=h;o.textContent=String(h).padStart(2,'0')+':00';lockTo.append(o);}
  }
  loadLockPrefs();
  applyLockControls();
  function save(){try{localStorage.setItem(KEY,JSON.stringify(prefs));}catch(_){status.textContent='Không lưu được thiết lập thông báo trên thiết bị này.';}}
  function tags(){
    let due=4102444800000;
    for(const [key,r] of Object.entries(records))if(wordByKey.has(key)&&Number.isFinite(r.due))due=Math.min(due,r.due);
    const out={hsk_push_on:prefs.enabled?'1':'0',hsk_update_on:prefs.updates?'1':'0',hsk_remind_hour:String(prefs.hour),hsk_due_at:String(Math.floor(due/1000))};
    if(lockBox||LockCore){
      out.hsk_lock_on=lockPrefs.enabled?'1':'0';
      out.hsk_lock_every=String(lockPrefs.intervalMinutes);
      out.hsk_lock_from=String(lockPrefs.fromHour);
      out.hsk_lock_to=String(lockPrefs.toHour);
      out.hsk_lock_level=effectiveLockLevel();
    }
    return out;
  }
  function sync(){if(!sdk)return;try{sdk.User.addTags(tags());}catch(_){status.textContent='Chưa cập nhật được lịch nhắc. Hãy mở lại app khi có mạng.';}}
  function queueSync(){clearTimeout(timer);timer=setTimeout(()=>{sync();queueLockSync(false);},400);}
  const previousSave=saveRecords;saveRecords=function(){previousSave();queueSync();};
  hour.onchange=()=>{prefs.hour=Number(hour.value);save();sync();show();};
  if(lockBox){
    const onLockChange=forceReset=>{
      const raw={
        enabled:lockPrefs.enabled,
        source:lockSource?lockSource.value:lockPrefs.source,
        level:lockLevel?lockLevel.value:lockPrefs.level,
        intervalMinutes:lockInterval?Number(lockInterval.value):lockPrefs.intervalMinutes,
        fromHour:lockFrom?Number(lockFrom.value):lockPrefs.fromHour,
        toHour:lockTo?Number(lockTo.value):lockPrefs.toHour,
        widgetTapAction:lockWidgetTap?lockWidgetTap.value:lockPrefs.widgetTapAction
      };
      lockPrefs=LockCore?LockCore.normalizePrefs(raw):raw;
      applyLockControls();
      saveLockPrefs();
      queueLockSync(forceReset);
      sync();
      show();
    };
    if(lockSource)lockSource.onchange=()=>onLockChange(true);
    if(lockLevel)lockLevel.onchange=()=>onLockChange(true);
    if(lockInterval)lockInterval.onchange=()=>onLockChange(false);
    if(lockFrom)lockFrom.onchange=()=>onLockChange(false);
    if(lockTo)lockTo.onchange=()=>onLockChange(false);
    if(lockWidgetTap)lockWidgetTap.onchange=()=>onLockChange(false);
    if(lockWidgetCopy)lockWidgetCopy.onclick=()=>{void copyWidgetScript();};
    if(lockWidgetDownload)lockWidgetDownload.onclick=()=>{void downloadWidgetScript();};
    if(lockNext)lockNext.onclick=()=>{void rotateLockPreview();};
  }
  function show(){
    if(!sdk)return;
    const subscribed=sdk.User.PushSubscription.optedIn===true&&!!sdk.User.PushSubscription.id;
    const allowed=sdk.Notifications.permission===true;
    disable.disabled=!prefs.enabled;
    if(!allowed)status.textContent=prefs.enabled||prefs.updates||lockPrefs.enabled?'Chưa có quyền Push. Trên iPhone, mở Cài đặt → Thông báo → HSK để cho phép rồi quay lại đăng ký.':'Chưa cấp quyền Push. Bấm Bật thông báo và đồng ý trên iPhone để nhận nhắc ôn.';
    else if((prefs.enabled||lockPrefs.enabled)&&!subscribed)status.textContent='Quyền đã cấp nhưng thiết bị chưa đăng ký OneSignal. Hãy bấm Bật thông báo lại khi có mạng.';
    else if(prefs.enabled){
      const due=Number(tags().hsk_due_at)*1000;
      const pending=due>Date.now();
      status.textContent=(config.schedulerEnabled?'Đã kết nối thông báo trên thiết bị. Nhắc khoảng '+prefs.hour+'h (giờ Việt Nam) khi có từ đến hạn.':'Đã đăng ký thiết bị; lịch gửi phía máy chủ chưa kích hoạt.')+(pending?' Hiện chưa có từ đến hạn nên sẽ không gửi nhắc ôn.':'');
    }else status.textContent=subscribed?'Thiết bị đã đăng ký. Bấm Bật thông báo nếu muốn nhận nhắc ôn.':'Nhắc ôn đang tắt. Bấm Bật thông báo để đăng ký thiết bị này.';
    if(updateStatus){
      updateStatus.textContent=prefs.updates&&subscribed?'Đã đăng ký nhận thông báo khi phát hành phiên bản mới.':prefs.updates?'Đã lưu lựa chọn nhưng chưa có đăng ký Push hợp lệ. Bấm Nhận thông báo cập nhật lại.':'Thông báo phiên bản mới đang tắt. Bấm Nhận thông báo cập nhật để bật.';
      updateDisable.disabled=!prefs.updates;
    }
    if(lockStatus){
      const fromText=String(lockPrefs.fromHour).padStart(2,'0')+':00';
      const toText=String(lockPrefs.toHour).padStart(2,'0')+':00';
      const everyText=lockPrefs.intervalMinutes>=60?(lockPrefs.intervalMinutes/60)+' giờ':lockPrefs.intervalMinutes+' phút';
      if(lockDisable)lockDisable.disabled=!lockPrefs.enabled;
      if(!allowed)lockStatus.textContent=lockPrefs.enabled?'Chưa có quyền Push. Mở Cài đặt → Thông báo → HSK để cho phép hiện trên Màn hình khoá.':'Bấm Bật thanh màn hình khoá để nhận từ vựng tự đổi theo chu kỳ.';
      else if(lockPrefs.enabled&&subscribed)lockStatus.textContent='Đã bật: đổi từ mỗi '+everyText+' ('+fromText+'–'+toText+', giờ Việt Nam), 1 thanh tự ghi đè từ cũ.';
      else if(lockPrefs.enabled)lockStatus.textContent='Đã lưu cài đặt nhưng chưa có đăng ký Push hợp lệ. Hãy bấm Bật thanh màn hình khoá lại khi có mạng.';
      else lockStatus.textContent='Thanh từ vựng màn hình khoá đang tắt. Bấm Bật thanh màn hình khoá để kích hoạt.';
    }
  }
  async function optIn(kind){
    if(!sdk)return;
    try{
      await sdk.Notifications.requestPermission();
      if(sdk.Notifications.permission!==true)throw Error('permission');
      await sdk.User.PushSubscription.optIn();
      if(kind==='lockVocab'){lockPrefs.enabled=true;saveLockPrefs();await queueLockSync(false);}
      else{prefs[kind]=true;save();}
      sync();show();
      if(!sdk.User.PushSubscription.id){
        const note='Đã cấp quyền nhưng đang chờ OneSignal hoàn tất đăng ký thiết bị. Giữ kết nối mạng, mở lại HSK và kiểm tra trạng thái.';
        status.textContent=note;if(updateStatus)updateStatus.textContent=note;if(lockStatus)lockStatus.textContent=note;
      }
    }catch(_){
      const note='Chưa đăng ký được Push. Trên iPhone phải mở HSK từ biểu tượng Màn hình chính và cho phép trong Cài đặt → Thông báo → HSK.';
      status.textContent=note;if(updateStatus)updateStatus.textContent=note;if(lockStatus)lockStatus.textContent=note;
    }
  }
  enable.onclick=()=>optIn('enabled');if(updateEnable)updateEnable.onclick=()=>optIn('updates');if(lockEnable)lockEnable.onclick=()=>optIn('lockVocab');
  async function optOut(kind){
    if(kind==='lockVocab'){lockPrefs.enabled=false;saveLockPrefs();await queueLockSync(false);}
    else{prefs[kind]=false;save();}
    sync();
    try{
      if(!prefs.enabled&&!prefs.updates&&!lockPrefs.enabled)await sdk.User.PushSubscription.optOut();
      show();
    }catch(_){
      status.textContent='Đã lưu yêu cầu tắt; chưa xác nhận với dịch vụ. Hãy thử lại khi có mạng.';
      if(updateStatus)updateStatus.textContent=status.textContent;
      if(lockStatus)lockStatus.textContent=status.textContent;
    }
  }
  disable.onclick=()=>optOut('enabled');if(updateDisable)updateDisable.onclick=()=>optOut('updates');if(lockDisable)lockDisable.onclick=()=>optOut('lockVocab');
  function openLockWord(key){
    if(!key||typeof wordByKey==='undefined'||!wordByKey.has(key))return;
    if(window.HSKStudio?.navigate)window.HSKStudio.navigate('learn');
    else if(typeof switchMode==='function')switchMode('learn');
    window.HSKFlashcardBridge?.show?.(key);
  }
  const params=new URLSearchParams(location.search);
  if(params.get('mode')==='srs')switchMode('srs');
  const lockWord=params.get('lockWord');
  if(lockWord)setTimeout(()=>openLockWord(lockWord),0);
  if(navigator.serviceWorker?.addEventListener){
    navigator.serviceWorker.addEventListener('message',event=>{
      const data=event.data;
      if(!data||typeof data!=='object')return;
      if(data.type==='HSK_LOCK_VOCAB_SHOWN'&&data.card)renderLockPreview(data.card,'Vừa cập nhật');
      else if(data.type==='HSK_OPEN_LOCK_VOCAB')openLockWord(data.key);
    });
  }
  function handleOwnerChange(){
    const next=ownerUid();
    if(next===who)return;
    who=next;
    loadLockPrefs();
    applyLockControls();
    queueLockSync(true);
    sync();
    show();
  }
  window.addEventListener('hsk-account-ready',handleOwnerChange);
  window.addEventListener('storage',e=>{if(e.key==='hsk-account-meta-v1')handleOwnerChange();});
  window.addEventListener('hsk-plan-change',()=>{if(lockPrefs.level==='target'){queueLockSync(true);sync();show();}});
  $('studioTargetLevel')?.addEventListener('change',()=>{if(lockPrefs.level==='target'){queueLockSync(true);sync();show();}});
  void queueLockSync(false);
  try{const response=await fetch('./push-config.json',{cache:'no-store'});if(!response.ok)throw Error();config=await response.json();}catch(_){status.textContent='Không tải được cấu hình thông báo. Thử tải lại khi có mạng.';return;}
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(config.appId||'')){status.textContent='Chưa kết nối OneSignal. Phần nhắc ôn đã chuẩn bị; cần hoàn tất tài khoản dịch vụ trước khi bật.';return;}
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(ios&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches){status.textContent='iPhone: mở trang HSK trong Safari → Chia sẻ → Thêm vào Màn hình chính, sau đó mở từ biểu tượng HSK (không mở trong ChatGPT hoặc tab Safari).';if(updateStatus)updateStatus.textContent=status.textContent;if(lockStatus)lockStatus.textContent=status.textContent;return;}
  if(!window.isSecureContext||!('serviceWorker' in navigator)||!('PushManager' in window)){status.textContent='Thiết bị chưa hỗ trợ thông báo web. Trên iPhone cần iOS 16.4 trở lên và mở app từ màn hình chính.';return;}
  window.OneSignalDeferred=window.OneSignalDeferred||[];
  window.OneSignalDeferred.push(async OneSignal=>{try{const scope=new URL('./',location.href).pathname;await OneSignal.init({appId:config.appId,safari_web_id:config.safariWebId,serviceWorkerPath:new URL('./OneSignalSDKWorker.js',location.href).pathname,serviceWorkerParam:{scope},notifyButton:{enable:false},promptOptions:{slidedown:{prompts:[{type:'push',autoPrompt:false}]}},welcomeNotification:{disable:true}});sdk=OneSignal;enable.disabled=false;if(updateEnable)updateEnable.disabled=false;if(lockEnable)lockEnable.disabled=false;sdk.User.PushSubscription.addEventListener('change',()=>{sync();show();});sync();show();}catch(_){status.textContent='Không khởi tạo được dịch vụ thông báo. Kiểm tra cấu hình OneSignal hoặc thử lại khi có mạng.';}});
  const script=document.createElement('script');script.src='https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';script.defer=true;script.onerror=()=>{status.textContent='Chưa tải được OneSignal. Thử lại khi có mạng.';};document.head.append(script);
  window.addEventListener('online',()=>{queueSync();show();});document.addEventListener('visibilitychange',()=>{if(!document.hidden){queueSync();show();}});window.addEventListener('pageshow',()=>{queueSync();show();});
})();
