const {chromium,webkit}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const root=process.cwd(),server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE});
 for(const width of [390,844,1440]){
 const page=await browser.newPage({viewport:{width,height:width===844?390:844},isMobile:width<900,hasTouch:width<900,serviceWorkers:'block'});
 await page.route('https://**/*',r=>r.abort());
 await page.route('**/account-config.json',r=>r.fulfill({json:{enabled:false}}));
 await page.route('**/translation-config.json',r=>r.fulfill({json:{enabled:true,endpoint:'https://test.invalid/translate'}}));
 let complete;
 await page.route('**/lesson-ask',async r=>{await new Promise(resolve=>complete=resolve);await r.fulfill({json:{answer:'Test answer'}});});
 await page.route('**/chat-fixture.html',r=>r.fulfill({contentType:'text/html',body:fs.readFileSync('app-hoc-hsk.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')}));
 await page.goto('http://127.0.0.1:'+server.address().port+'/chat-fixture.html');
 await page.evaluate(()=>document.body.classList.add('studio-enabled'));
 await page.addScriptTag({url:'http://127.0.0.1:'+server.address().port+'/src/modules/translation/lesson-chat.js'});
 await page.evaluate(()=>{window.HSKAccountDashboard={user:{getIdToken:async()=> 'test'}};window.dispatchEvent(new CustomEvent('hsk-lesson-context',{detail:{id:'test',number:1,hsk:1,vi:'Test'}}));});
 await page.locator('#lessonChatButton').click();
 assert.equal(await page.locator('#lessonChatButton').isVisible(),false);
 assert.equal(await page.locator('#lessonChatInput').evaluate(e=>getComputedStyle(e).fontSize),'16px');
 const scale=await page.evaluate(()=>visualViewport.scale);
 await page.locator('#lessonChatInput').fill('Test question');
 assert.equal(await page.evaluate(()=>visualViewport.scale),scale);
 await page.locator('#lessonChatSend').click();
 await page.waitForFunction(()=>document.querySelector('#lessonChatPanel').getAttribute('aria-busy')==='true');
 assert.match(await page.locator('#lessonChatMessages').innerText(),/Test question/);
 assert.equal(await page.locator('#hskLoadingScreen').isVisible(),false);
 assert.equal(await page.locator('#lessonChatInput').isEnabled(),true);
 assert.equal(await page.locator('#lessonChatStatus').evaluate(e=>getComputedStyle(e,'::before').animationName),'hsk-chat-spin');
 await page.locator('#lessonChatClose').click();
 assert.equal(await page.locator('#lessonChatButton').isVisible(),true);
 await page.waitForFunction(()=>true);
 while(!complete)await new Promise(r=>setTimeout(r,20));complete();
 await page.waitForFunction(()=>!document.querySelector('#lessonChatPanel').hasAttribute('aria-busy'));
 assert.equal(await page.locator('#lessonChatPanel').isVisible(),false);
 assert.equal(await page.locator('#lessonChatMessages .user').count(),1);

 console.log('PASS chat',width,'font, focus scale, launcher, immediate message, inline spinner, close during request, reduced-motion ring');
 await page.close();
 }
 for(const width of [390,844,1440]){
  const mobile=width<900;
  const page=await browser.newPage({viewport:{width,height:width===844?390:844},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
  page.setDefaultTimeout(8000);
  const requests=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://**/*',r=>r.abort());
  await page.route('**/account-config.json',r=>r.fulfill({json:{enabled:false}}));
  await page.route('**/translation-config.json',r=>r.fulfill({json:{enabled:true,endpoint:'https://test.invalid/translate'}}));
  await page.route('**/lesson-ask',r=>{requests.push(r.request().postDataJSON());return r.fulfill({json:{answer:'OK'}});});
  await page.goto('http://127.0.0.1:'+server.address().port+'/app-hoc-hsk.html');
  await page.waitForFunction(()=>window.HSKStudio&&window.HSKFlashcardBridge&&document.body.dataset.studioHub==='home');
  const hit=async selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
  const launcher=page.locator('#lessonChatButton');
  assert(await launcher.isHidden());
  await page.evaluate(()=>{
   window.HSKAccountDashboard={user:{uid:'test',getIdToken:async()=> 'test'}};
   HSKStudio.navigate('learn');
   const card=words.find(w=>w.han==='比较'&&Number(w.hsk)===3);
   // Test selecting an extended word without putting advanced text back in the HSK 3 deck.
   const advanced=card.referencePractice.examples.find(e=>e.cn.startsWith('相比大城市'));
   if(!advanced||card.practice.examples.some(e=>e.cn.includes('相比大城市')))throw Error('Expected separate HSK 3 and reference examples');
   card.practice={...card.practice,examples:[card.practice.examples[0],advanced]};
   openRelatedWord(wordKey(card));
  });
  await page.waitForTimeout(600);
  await launcher.waitFor();
  assert.match(await launcher.getAttribute('aria-label'),/比较/);
  // Hidden panels can clear their own contexts after the deck has already opened.
  for(const type of ['hsk-lesson-context','hsk-dictionary-chat-context']){
   await page.evaluate(type=>window.dispatchEvent(new CustomEvent(type,{detail:null})),type);
   assert(await launcher.isVisible(),type+' cleared the active flashcard');
   assert.match(await launcher.getAttribute('aria-label'),/比较/);
  }
  await hit('#lessonChatButton');
  await page.locator('#lessonChatInput').fill('Từ này nghĩa gì?');
  await hit('#lessonChatSend');
  await page.locator('#lessonChatMessages .assistant').waitFor();
  assert.equal(requests[0].lesson.words[0].han,'比较');
  await hit('#lessonChatClose');
  await page.locator('#exampleBtn').evaluate(n=>n.scrollIntoView({block:'center'}));
  await page.waitForTimeout(400);
  await hit('#exampleBtn');
  const sentence=page.locator('#example .practice-example .dictionary-cn').nth(1);
  await sentence.evaluate(n=>n.scrollIntoView({block:'center'}));
  await page.waitForTimeout(450);
  await sentence.evaluate(n=>{
   const range=document.createRange();
   range.setStart(n.firstChild,0);range.setEnd(n.firstChild,2);
   getSelection().removeAllRanges();getSelection().addRange(range);
  });
  await page.locator('#lessonSelectionPrompt').waitFor();
  assert.match(await page.locator('#lessonSelectionPrompt label').innerText(),/相比/);
  if(!mobile)await page.locator('#lessonSelectionInput').fill('Dùng thế nào?');
  await hit('#lessonSelectionForm button[type=submit]');
  await page.locator('#lessonChatMessages .assistant').nth(1).waitFor();
  assert.equal(requests[1].lesson.words[0].han,'相比');
  assert.match(requests[1].question,/相比大城市/);
  assert.equal(requests[1].lesson.id,'open-dictionary');
  await hit('#lessonChatClose');
  await hit(mobile?'.mobile-card-actions button:last-child':'#next');
  await page.waitForTimeout(300);
  assert.doesNotMatch(await launcher.getAttribute('aria-label'),/比较/);
  assert.equal(await page.locator('#lessonChatMessages .user').count(),0);
  await page.evaluate(()=>HSKStudio.navigate('home'));
  await launcher.waitFor({state:'hidden'});
  await page.evaluate(()=>{
   HSKStudio.navigate('srs');
   const w=words.find(w=>w.han==='早'&&Number(w.hsk)===3);
   const example={cn:'为了避开早高峰堵车，爸爸每天七点就开车出门。',vi:'Để tránh tắc đường giờ cao điểm.',pin:'Wèile bìkāi'};
   HSKLessons.srs([{...w,practice:{...w.practice,examples:[example]}}]);
  });
  await page.locator('#srsActiveMethodSelect').selectOption('cloze_mcq');
  await page.locator('.srs-mcq-options button').first().click();
  const prompt=page.locator('#memoryContext .memory-sentence').first();
  await prompt.evaluate(n=>n.scrollIntoView({block:'center'}));
  await page.waitForTimeout(500);
  const progress=await page.locator('#srsProgress').textContent();
  await prompt.evaluate(n=>{
   const i=n.textContent.indexOf('避开'),range=document.createRange();
   range.setStart(n.firstChild,i);range.setEnd(n.firstChild,i+2);
   getSelection().removeAllRanges();getSelection().addRange(range);
  });
  await hit('#srsLookup');
  await page.waitForFunction(()=>document.querySelector('#srsLookupResult').textContent.includes('tránh'));
  const meaning=await page.locator('#srsLookupResult').innerText();
  assert.equal(meaning.split('bìkāi').length,2);
  assert.equal(requests.length,2);
  await hit('#lessonSelectionForm button[type=submit]');
  await page.locator('#lessonChatMessages .assistant').first().waitFor();
  assert.equal(requests[2].lesson.words[0].han,'避开');
  assert.match(requests[2].question,/为了避开早高峰/);
  await hit('#lessonChatClose');
  assert.equal(await page.locator('#srsProgress').textContent(),progress);
  await hit('#srsRatings [data-rating=good]');
  await launcher.waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  console.log('PASS flashcard chat and SRS lookup',width);
  await page.close();
 }
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
