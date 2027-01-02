// Regression for active lookup subtab: selection follows the visible panel on mobile and desktop.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
(async()=>{
 const root=process.cwd(),server=http.createServer((req,res)=>{
  const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(file)]||'application/octet-stream');
  res.end(fs.readFileSync(file));
 });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
 try{
  // Optional integration test with the verified 28 MB assets, no external requests.
  if(process.env.HSK_INK_ASSETS){
   const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
   page.setDefaultTimeout(90000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const origin='http://127.0.0.1:'+server.address().port;
   await page.route('https://**/*',r=>r.abort());
   await page.route('**/account-config.json',r=>r.fulfill({json:{enabled:false}}));
   await page.route('**/test-assets/*',r=>r.fulfill({path:path.join(process.env.HSK_INK_ASSETS,path.basename(r.request().url()))}));
   let release;const gate=new Promise(r=>release=r);
   await page.route('**/handwriting-neural-characters.json',async r=>{await gate;await r.continue()});
   await page.goto(origin+'/app-hoc-hsk.html');
   await page.waitForFunction(()=>!!window.HSKStudio&&!!window.HSKLessons);
   await page.evaluate(async()=>{
    const cache=await caches.open('hsk-handwriting-neural-ppocrv5-ort122-v1');
    for(const {url} of Object.values((await (await fetch('./handwriting-neural-config.json')).json()).assets))
     await cache.put(url,await fetch('/test-assets/'+url.split('/').pop()));
    localStorage.removeItem('hsk-handwriting-neural-v1');
    window.HSKStudio.navigate('search');
   });
   await page.click('#handwritingOpen');
   await page.waitForFunction(()=>document.querySelector('#handwritingMode').textContent.includes('Đang'));
   let s=[[[349,1194],[358,1229],[370,1259],[382,1280]],[[296,1471],[312,1461],[335,1434],[382,1366],[382,1400],[356,1480],[334,1534],[314,1604],[302,1656],[302,1713],[319,1719],[340,1719],[365,1688],[412,1599]],[[550,1230],[585,1226],[673,1199]],[[568,1286],[568,1276],[596,1272],[642,1256],[689,1246]],[[628,1128],[626,1134],[627,1269]],[[560,1336],[544,1359],[583,1343],[677,1320]],[[563,1421],[559,1447],[559,1574],[546,1689],[541,1771]],[[541,1577],[533,1550],[533,1509],[552,1470],[588,1428],[619,1402],[649,1387],[683,1387],[703,1409],[717,1459],[722,1500],[722,1575],[715,1612],[691,1661],[683,1664]],[[576,1578],[584,1540],[624,1525],[675,1512],[691,1512]],[[614,1606],[610,1616],[678,1577]]];

   await page.locator('#handwritingCanvas').evaluate((c,s)=>{
    const r=c.getBoundingClientRect();
    c.setPointerCapture=()=>{};
    for(const line of s)for(const [i,[x,y]] of line.entries()){
    const evt=type=>c.dispatchEvent(new PointerEvent(type,{pointerId:3,clientX:r.left+(x-136)*r.width/898,clientY:r.top+(y-1024)*r.height/898,bubbles:true}));
    evt(i?'pointermove':'pointerdown');if(i===line.length-1)evt('pointerup');
    }
   },s);
   await page.waitForSelector('#handwritingCandidates button');
   assert.ok(!(await page.locator("#handwritingStatus").textContent()).includes("nâng cao"));
   release();
   await page.waitForFunction(()=>document.querySelector('#handwritingStatus').textContent.includes('nâng cao'),null,{timeout:90000});
   assert.equal(await page.locator('#handwritingCandidates button').first().textContent(),'请');
   await page.click('#handwritingClear');
   await page.click('#handwritingOptions>summary');
   await page.click('#handwritingAdvanced');
   await page.waitForFunction(()=>document.querySelector('#handwritingMode').textContent==='Cơ bản');
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('PASS cached model restores and refreshes 请 while offline');
  }
  for(const width of [320,390,1440]){
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width<721,hasTouch:width<721,serviceWorkers:'block'}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://**/*',r=>r.abort());
   await page.route('**/account-config.json',r=>r.fulfill({contentType:'application/json',body:'{"enabled":false}'}));
   const chatRequests=[];
   await page.route('**/translation-config.json',r=>r.fulfill({json:{enabled:true,endpoint:'https://chat-test.invalid/translate'}}));
   await page.route('https://chat-test.invalid/lesson-ask',r=>{
    chatRequests.push(r.request().postDataJSON());
    return r.fulfill({json:{answer:'Phản hồi theo ngữ cảnh của mục từ.'}});
   });
   await page.goto('http://127.0.0.1:'+server.address().port+'/app-hoc-hsk.html');
   await page.waitForFunction(()=>!!window.HSKStudio&&!!window.HSKLessons,{timeout:25000});
   for(const theme of ['light','dark']){
    await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;window.HSKStudio.navigate('search')},theme);
    async function check(mode){
     const selected='vocabulary';
     const panel='#'+(mode==='search'?'searchPanel':'translatorPanel');
     assert.equal(await page.locator(panel).isVisible(),true,mode+' panel visible');
     for(const tab of ['vocabulary','handwriting','image']){
      const button=page.locator(panel+' .studio-search-tabs [data-search-tool="'+tab+'"]');
      assert.equal(await button.getAttribute('aria-pressed'),String(tab===selected),mode+'/'+tab+' aria-pressed');
      assert.equal(await button.evaluate(el=>el.classList.contains('active')),tab===selected,mode+'/'+tab+' active class');
     }
     const buttons=page.locator(panel+' .studio-search-tabs button');
     await page.evaluate(()=>document.activeElement?.blur?.());
     // CSS color transitions may not settle at the same speed on headless Chrome/CI.
     // Wait for actual visual contrast rather than asserting in the first animation frame.
     const selectedIndex=0,otherIndex=2;
     await page.waitForFunction(({selector,selectedIndex,otherIndex})=>{
      const buttons=[...document.querySelectorAll(selector)];
      // Compare the exact two tabs asserted below. A third idle tab can
      // have a distinct background before the selected tab finishes painting.
      return buttons.length===3&&buttons[selectedIndex]?.getAttribute('aria-pressed')==='true'
       &&buttons[otherIndex]?.getAttribute('aria-pressed')==='false'
       &&getComputedStyle(buttons[selectedIndex]).backgroundColor!==getComputedStyle(buttons[otherIndex]).backgroundColor;
     },{selector:panel+' .studio-search-tabs button',selectedIndex,otherIndex},{timeout:5000});
     const colors=await buttons.evaluateAll(bs=>bs.map(el=>getComputedStyle(el).backgroundColor));
     assert.notEqual(colors[selectedIndex],colors[otherIndex],mode+' visually distinguishes chosen tab');
     const chosen=await buttons.nth(0).getAttribute('aria-current');
     assert.equal(chosen,'page',mode+' current');
     const nav=page.locator(width<721?'#mobileDock [data-studio-go="search"]':'.sidebar .side-nav [data-studio-go="search"]:not([data-nav-action])');
     assert.equal(await nav.evaluate(el=>el.classList.contains('active')),true,'parent search stays selected');
    }
    await check('search');
    const tabs=page.locator('#searchPanel .studio-search-tabs button'),boxes=await tabs.evaluateAll(bs=>bs.map(b=>{const r=b.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}));
    assert.deepEqual(await tabs.allTextContents(),['Tra cứu','Vẽ chữ','Đọc ảnh']);
    assert.equal(boxes.length,3);assert(boxes.every(b=>Math.abs(b.y-boxes[0].y)<1&&b.h>=44),'three compact buttons on one row');
    assert(boxes[2].x+boxes[2].w<=width,'tools fit the viewport');
    if(width<721){await page.locator('#menuBtn').click();assert.equal(await page.locator('#drawer').getAttribute('aria-hidden'),'false');assert.equal(await page.locator('#drawer [data-nav-action="image"]').isVisible(),false,'one combined text/image translation menu');assert.equal(await page.locator('#drawer .drawer-route-nav [data-studio-go="search"]').getAttribute('aria-label'),'Tra cứu & dịch');await page.locator('#drawerClose').click();}
    const field=page.locator('#searchInput'),sheet=page.locator('#handwritingPanel');
    await field.fill('你');
    await page.locator('#handwritingOpen').click();
    assert.equal(await sheet.evaluate(el=>el.matches(':modal')),true);
    assert.equal(await page.evaluate(()=>document.body.dataset.searchTool),'vocabulary');
    await sheet.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
    await page.locator('#handwritingClose').focus();
    const closeColors=await page.locator('#handwritingClose').evaluate(el=>({color:getComputedStyle(el).color,bg:getComputedStyle(el).backgroundColor}));
    assert.notEqual(closeColors.color,closeColors.bg,'Xong button stays legible when focused');
    if(width<721)assert.ok(Math.abs(await sheet.evaluate(el=>el.getBoundingClientRect().bottom-innerHeight))<2);
    assert.equal(await page.locator('#handwritingOptions').getAttribute('open'),null,'secondary controls collapsed');
    assert.equal(await page.locator('#handwritingCandidates').isVisible(),false,'empty results do not reserve a blank toolbar');
    if(width<721){assert.equal(await page.locator('.mobile-focus-bar progress').isVisible(),false,'drawing has no fake session progress');assert.equal(await page.locator('.handwriting-head').isVisible(),true,'drawing keeps its own compact close/title bar');assert.equal(await page.locator('.mobile-focus-bar').isVisible(),false,'no duplicate focus header');assert.equal(await page.locator('#studioHeader').isVisible(),true,'drawing retains the common header');assert.equal(await page.locator('#mobileDock').isVisible(),true,'drawing retains normal page navigation');}
    assert.equal(await page.locator('#handwritingCanvas').isVisible(),true);assert.equal(await page.locator('.dictionary-modes').isVisible(),false);assert.equal(await page.locator('#searchForm').isVisible(),true);
    assert.equal(await page.locator('#handwritingOpen').getAttribute('aria-expanded'),'true');
    if(process.env.HSK_SCREENSHOT_DIR&&width===390&&theme==='light'){fs.mkdirSync(process.env.HSK_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.HSK_SCREENSHOT_DIR,'search-three-tools.png')});}
    const canvas=await page.locator('#handwritingCanvas').boundingBox();assert(canvas.width<=300&&canvas.height<=300,'drawing canvas stays compact');
    await page.mouse.move(canvas.x+canvas.width*.25,canvas.y+canvas.height*.25);await page.mouse.down();await page.mouse.move(canvas.x+canvas.width*.7,canvas.y+canvas.height*.7,{steps:8});await page.mouse.up();
    assert.equal(await page.locator('#handwritingUndo').isDisabled(),false,'real stroke enables undo');await page.waitForFunction(()=>!document.getElementById('handwritingRecognize').disabled);assert.equal(await page.locator('#handwritingRecognize').isDisabled(),false);
    const candidate=page.locator('#handwritingCandidates button').first();
    await candidate.waitFor();
    if(width===390&&theme==='light'){
     // Uneven spacing and an open bottom box. Exercise the actual local worker.
     await page.locator('#handwritingClear').click();
     const lines=[
      [[13,0],[12,3],[12,5],[6,18],[3,26],[0,30]], [[8,17],[9,19],[9,26],[8,42],[7,54]],
      [[26,0],[30,3],[35,7]], [[24,13],[25,12],[31,12],[34,12],[38,12]],
      [[28,20],[29,21],[38,20]], [[26,29],[28,28],[31,28],[37,26]],
      [[25,36],[26,35],[28,35],[28,41],[30,48],[32,50]],
      [[31,35],[33,34],[41,34],[43,35],[44,37],[44,40],[43,42],[39,46],[38,48]]
     ];
     for(const line of lines){
      for(const [i,[x,y]] of line.entries()){
       await page.mouse.move(canvas.x+canvas.width*(x+15)/75,canvas.y+canvas.height*(y+10)/75);
       if(i===0)await page.mouse.down();
      }
      await page.mouse.up();
     }
     await candidate.waitFor();
     assert.equal(await candidate.textContent(),'信','rank an uneven handwritten character before unrelated shapes');
     // Non-standard 8-stroke 很 (hookless, vertical drawn before top-right corner).
     await page.locator('#handwritingClear').click();
     const henLines=[
      [[0.44,0.16],[0.25,0.41]],[[0.47,0.27],[0.31,0.52]],[[0.40,0.41],[0.40,0.56],[0.38,0.73],[0.39,0.81]],
      [[0.58,0.21],[0.60,0.21],[0.60,0.31],[0.57,0.58],[0.54,0.80]],
      [[0.61,0.26],[0.78,0.16],[0.81,0.21],[0.81,0.27],[0.78,0.35],[0.75,0.35]],
      [[0.63,0.32],[0.68,0.33],[0.80,0.26]],[[0.85,0.48],[0.77,0.60]],[[0.64,0.57],[0.73,0.62],[0.81,0.72]]
     ];
     for(const line of henLines){
      for(const [i,[x,y]] of line.entries()){
       await page.mouse.move(canvas.x+canvas.width*x,canvas.y+canvas.height*y);
       if(i===0)await page.mouse.down();
      }
      await page.mouse.up();
     }
     await candidate.waitFor();
     assert.equal(await candidate.textContent(),'很','rank hookless reordered 很 at position 1');
    }
    const chosenChar=await candidate.textContent();
    await candidate.click();
    assert.equal(await field.inputValue(),'你'+chosenChar);
    assert.equal(await sheet.isVisible(),true);
    await page.locator('#handwritingBackspace').click();
    assert.equal(await field.inputValue(),'你');
    await page.mouse.move(canvas.x+canvas.width*.2,canvas.y+canvas.height*.2);
    await page.mouse.down();await page.mouse.move(canvas.x+canvas.width*.8,canvas.y+canvas.height*.7,{steps:8});await page.mouse.up();
    await page.locator('#handwritingClear').click();assert.equal(await page.locator('#handwritingUndo').isDisabled(),true,'clear resets drawing state');
    await page.locator('#handwritingOptions>summary').click();
    assert.ok(await page.locator('#handwritingAdvanced').isVisible());
    assert.ok(await page.locator('#handwritingMode').isVisible());
    assert.ok(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    await page.locator('#handwritingOptions .ink-data>summary').click();
    assert.ok(await page.locator('#handwritingShare').isVisible());
    assert.ok(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    assert.equal(await page.locator('#handwritingForget').isVisible(),true,'sample controls remain reachable');await page.locator('#handwritingOptions>summary').click();
    await page.locator('#handwritingClose').click();await check('search');
    assert.equal(await field.inputValue(),'你');
    await page.locator('#handwritingOpen').click();
    await page.locator('#handwritingSubmit').click();
    await page.waitForFunction(()=>document.querySelector('#openDictionary .search-master-han')?.textContent==='你');
    assert.equal(await sheet.isVisible(),false);
    await page.locator('#handwritingOpen').click();
    await page.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});
    await page.locator('#searchPanel [data-search-tool="image"]').click();await page.waitForFunction(()=>document.body.dataset.searchTool==='image');
    assert.equal(await page.locator('#ocrChoose').isVisible(),true);assert.equal(await page.locator('#translationForm').isVisible(),false);
    if(width<721){assert.equal(await page.locator('#ocrFast').textContent(),'Đọc và dịch ảnh');assert.equal(await page.locator('#ocrRead').isVisible(),false,'OCR-only is secondary');await page.locator('#mobileOCROptions > summary').click();assert.equal(await page.locator('#ocrRead').isVisible(),true,'OCR-only remains reachable');await page.locator('#mobileOCROptions > summary').click();}else{assert.equal(await page.locator('#ocrFast').textContent(),'Dịch ảnh một lượt (thử nghiệm)');assert.equal(await page.locator('#ocrRead').isVisible(),true,'PC controls are unchanged');}

    assert.equal(await page.locator('#translatorPanel [data-search-tool="image"]').getAttribute('aria-pressed'),'true');
    const picker=page.waitForEvent('filechooser');await page.locator('#ocrChoose').click();await (await picker).setFiles([]);
    await page.evaluate(()=>{document.getElementById('ocrOutput').hidden=false;document.getElementById('ocrText').value='你好';});
    await page.locator('#ocrUse').click();await check('translator');
    assert.equal(await page.locator('#translationInput').inputValue(),'你好','OCR text still transfers into translation');

    assert.equal(await page.locator('#translationForm').isVisible(),true);assert.equal(await page.locator('.ocr-panel').isVisible(),false);
    await page.locator('#translatorPanel [data-search-tool="vocabulary"]').click();await check('search');
    await page.evaluate(()=>window.HSKSearchTools.open('translate'));
    await check('translator');
    await page.locator('#translatorPanel .studio-search-tabs [data-studio-go="search"]').click();
    await check('search');
    await page.evaluate(()=>window.HSKStudio.navigate('translator'));
    await check('translator');
   }
   if(width===1440){
    await page.evaluate(()=>{window.HSKStudio.navigate('search');});
    await page.locator('#searchInput').fill('学');
    await page.locator('#searchInput').press('Enter');
    const strip=page.locator('#openDictionary .result-grid[data-complete="true"] .search-candidate-strip');
    assert.equal(await page.locator('[data-search-scope]').count(),0,'search uses a single public mode');
    const chosen=strip.locator('[aria-selected="true"]');
    const initial=await chosen.getAttribute('aria-label');
    await strip.scrollIntoViewIfNeeded();
    const {x,y,height}=await strip.boundingBox();
    await page.mouse.move(x+150,y+height/3);
    await page.mouse.down();
    await page.mouse.move(x+45,y+height/3,{steps:8});
    await page.mouse.up();
    assert(await strip.evaluate(el=>el.scrollLeft>50),'mouse drag scrolls results horizontally');
    assert.equal(await chosen.getAttribute('aria-label'),initial,'drag does not select another word');
    const next=strip.locator('.search-master-item').nth(1);
    await next.click();
    assert.equal(await next.getAttribute('aria-selected'),'true','click still selects a word after dragging');
    await page.locator('#searchInput').fill('xin chào');
    await page.locator('#searchInput').press('Enter');
    await page.waitForFunction(()=>document.querySelector('#openDictionary .search-master-han')?.textContent==='你好');
    const hanziSizes=await page.evaluate(()=>[
     '#openDictionary .open-hanzii-active .dictionary-row-han',
     '#openDictionary .search-master-han',
     '#openDictionary .open-hanzii-active .search-example-cn'
    ].map(selector=>parseFloat(getComputedStyle(document.querySelector(selector)).fontSize)));
    assert(hanziSizes[0]>=34&&hanziSizes[1]>=18&&hanziSizes[2]>=19,'Chinese text remains readable across screen sizes and themes '+hanziSizes);
    const greetings=await page.locator('#openDictionary .search-master-han').allTextContents();
    assert(greetings[0]==='你好'&&greetings.indexOf('嗨')>0&&greetings.indexOf('致敬')>greetings.indexOf('你好'),'everyday greetings before informal or indirect alternatives');
    assert.equal(await page.locator('#openDictionary .open-hanzii-active .dictionary-ai').count(),0,'usage card removed from the entry');
    assert.equal(await page.locator('#openDictionary .open-dict-filters').getByText(/^(HSK|Hay tra) \(/).count(),0,'ranking stays out of the UI');
   }
   await page.waitForFunction(()=>!!window.HSKOpenDictionary,undefined,{timeout:25000});
   await page.evaluate(()=>{
    document.documentElement.dataset.theme='light';
    window.HSKStudio.navigate('search');
   });
   const query=page.locator('#searchInput');
   await query.fill('xin chào');
   await query.press('Enter');
   const launcher=page.locator('#lessonChatButton');
   await launcher.waitFor({state:'visible'});
   assert.equal(await launcher.textContent(),'💬');
   const entry=page.locator('#openDictionary .open-hanzii-active');
   const actions=entry.locator('.search-detail-actions');
   const entryActions=actions.locator('button');
   const badge=entry.locator('.search-hero-head .search-row-badge');
   assert.equal(await entry.locator('.dictionary-row-han').first().textContent(),'你好');
   await page.locator('#openDictionary .search-master-item').filter({hasText:'嗨'}).first().click();
   assert.equal(await badge.textContent(),'HSK 6');
   assert.equal(await entry.locator('.search-hero-head .search-hero-verified').count(),0,'HSK level already indicates membership');
   assert.equal(await entry.locator('.search-hero-meta .search-level-label').count(),0);
   const [actionBox,linkBox]=await Promise.all([actions.boundingBox(),entryActions.last().boundingBox()]);
   assert(actionBox&&linkBox&&Math.abs(actionBox.x+actionBox.width-linkBox.x-linkBox.width)<1,'card link aligns with the right side of the action row '+JSON.stringify({actionBox,linkBox}));
   assert.deepEqual(await entryActions.allTextContents(),['✓ Đã thuộc','× Chưa thuộc','Mở thẻ HSK']);
   const row=await entryActions.evaluateAll(buttons=>buttons.map(button=>{
    const {top,right,height}=button.getBoundingClientRect();
    return {top,right,height,overflows:button.scrollWidth>button.clientWidth+1};
   }));
   assert(row.every(button=>Math.abs(button.top-row[0].top)<1&&button.right<=width&&!button.overflows),'HSK actions fit on one row');
   if(width<721)assert(row.every(button=>button.height>=44),'HSK actions retain mobile touch height');
   const mastery=page.locator('#openDictionary .open-hanzii-active .mastery-tools button');
   assert.equal(await mastery.count(),2);
   assert.equal(await mastery.first().evaluate(b=>getComputedStyle(b).color),
    await mastery.last().evaluate(b=>getComputedStyle(b).color),'both unset states use the same neutral color');
   const [contextBox,meaningBox]=await Promise.all([
    page.locator('#openDictionary .dictionary-context').boundingBox(),
    page.getByRole('button',{name:'Tra nghĩa / Giải thích bằng AI',exact:true}).boundingBox(),
   ]);
   assert(contextBox&&meaningBox&&Math.abs(contextBox.y-meaningBox.y)<1,'AI lookup controls share one row');
   assert(contextBox.x+contextBox.width<=meaningBox.x&&meaningBox.x+meaningBox.width<=width,'AI lookup controls fit the viewport');
   if(width===390&&process.env.HSK_SCREENSHOT_DIR){
    fs.mkdirSync(process.env.HSK_SCREENSHOT_DIR,{recursive:true});
    await page.evaluate(()=>document.querySelector('.workspace').scrollTop=0);
    await page.screenshot({path:path.join(process.env.HSK_SCREENSHOT_DIR,'vocabulary-chat-launcher.png')});
   }
   const greeting=page.locator('#openDictionary .search-master-item').filter({hasText:'你好'}).first();
   await greeting.click();
   assert.equal(await badge.count(),0,'extended terms do not inherit the preceding HSK level');
   assert.match(await entry.locator('.search-hero-meta .search-row-badge').textContent(),/Từ mở rộng/);
   assert.equal(await launcher.getAttribute('aria-label'),'Hỏi AI về từ 你好');
   await page.evaluate(()=>{window.HSKAccountDashboard={user:{uid:'vocabulary-chat',getIdToken:async()=>'local-test-token'}};});
   await launcher.click();
   assert.equal(chatRequests.length,0,'opening the chat does not send a request');
   const chat=page.locator('#lessonChatPanel');
   const input=chat.locator('#lessonChatInput');
   assert.match(await chat.locator('#lessonChatTitle').innerText(),/你好/);
   await input.fill('Dùng trong tình huống nào?');
   await chat.locator('#lessonChatSend').click();
   await chat.getByText('Phản hồi theo ngữ cảnh của mục từ.').waitFor();
   const first=chatRequests[0];
   assert.equal(first.lesson.id,'open-dictionary');
   assert.equal(first.lesson.words[0].han,'你好');
   assert.match(first.lesson.words[0].pin,/hǎo/);
   assert.match(first.lesson.words[0].mean,/xin chào/);
   assert(first.hsk>=1&&first.hsk<=6,'non-HSK terms still satisfy transport validation');
   assert.equal(first.question,'Dùng trong tình huống nào?');
   await input.fill('Có dùng với người lớn tuổi không?');
   await chat.locator('#lessonChatSend').click();
   await chat.getByText('Phản hồi theo ngữ cảnh của mục từ.').nth(1).waitFor();
   assert.match(chatRequests[1].lesson.content.context,/Dùng trong tình huống nào/);
   if(width===390&&process.env.HSK_SCREENSHOT_DIR){
    await page.screenshot({path:path.join(process.env.HSK_SCREENSHOT_DIR,'vocabulary-chat-panel.png')});
   }
   await chat.locator('#lessonChatClose').click();
   await page.locator('#openDictionary .search-master-item').filter({hasText:'您好'}).first().click();
   await launcher.click();
   assert.match(await chat.locator('#lessonChatTitle').innerText(),/您好/);
   assert.equal(await chat.locator('.lesson-chat-message').count(),0,'another word starts a separate chat');
   await page.evaluate(()=>window.HSKStudio.navigate('home'));
   assert.equal(await chat.isVisible(),false);
   assert.equal(await launcher.isVisible(),false);
   await page.evaluate(()=>window.HSKStudio.navigate('search'));
   await query.fill('我');
   await query.press('Enter');
   await entry.locator('.search-hero-head .search-row-badge').filter({hasText:/^HSK 1$/}).waitFor();
   assert.equal(await badge.textContent(),'HSK 1');
   const translations=[];
   await page.route('https://chat-test.invalid/translate',async r=>{
    const payload=r.request().postDataJSON();
    translations.push(payload);
    if(payload.text==='你想去哪里？')await new Promise(resolve=>setTimeout(resolve,400));
    return r.fulfill({json:{hsk:payload.hsk,direction:payload.direction,chinese:'明天见。',vietnamese:'Hẹn gặp ngày mai.',pinyin:'Míngtiān jiàn.',explanation:'Lời hẹn',note:'',outOfVocabulary:[]}});
   });
   const inline=page.locator('#lookupTranslation');
   await query.fill('xin chào');await query.press('Enter');
   await page.waitForFunction(()=>document.querySelector('#openDictionary .search-master-han')?.textContent==='你好');
   assert.equal(translations.length,0);
   for(const [text,dir] of [['bánhxốpmây','vi-zh'],['Tôi muốn hẹn gặp bạn vào sáng mai ở nhà ga','vi-zh'],['今天下午你想跟我一起去买东西吗？','zh-vi'],['明天早上我们一起去公园散步吧','zh-vi']]){
    await query.fill(text);
    assert.equal(await inline.isVisible(),false);
    const before=translations.length;
    await query.press('Enter');
    await inline.locator('#translationResult').waitFor();
    assert.equal(translations.length,before+1);
    assert.equal(translations.at(-1).text,text);
    assert.equal(translations.at(-1).direction,dir);
    assert.equal(await query.inputValue(),text);
    assert.equal(await inline.locator('#translation-pinyin').textContent(),'Míngtiān jiàn.');
   }
   await query.fill('你想去哪里？');
   const sent=page.waitForRequest('https://chat-test.invalid/translate');
   await query.press('Enter');
   await sent;
   await query.fill('你好');await query.press('Enter');
   await page.waitForFunction(()=>document.querySelector('#openDictionary .search-master-han')?.textContent==='你好');
   assert.equal(await inline.isVisible(),false);
   assert.equal(await page.locator('#translationResult').isVisible(),false);
   await page.locator('#searchPanel [data-search-tool="image"]').click();
   assert.equal(await page.locator('#translatorPanel #translationResult').count(),1);
   assert.deepEqual(errors,[], 'no page script errors');
   console.log('PASS search subtabs '+width+'px both themes and navigation');
   await page.close();
  }
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
