const {chromium}=require('playwright'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const root=process.cwd(),server=http.createServer((q,r)=>{const f=path.resolve(root,'.'+new URL(q.url,'http://local').pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end();}r.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f));});await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE});
 try{for(const width of [390,1440]){const page=await browser.newPage({viewport:{width,height:1000},serviceWorkers:'block'});await page.route('https://**/*',r=>r.abort());await page.route('**/account-config.json',r=>r.fulfill({contentType:'application/json',body:'{"enabled":false}'}));await page.goto('http://127.0.0.1:'+server.address().port+'/app-hoc-hsk.html',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.HSKStudio&&window.HSKMobileUX);await page.evaluate(()=>HSKStudio.navigate('account'));await page.locator('#accountPanel').waitFor({state:'visible'});


 if(width>720){
 const navAlignment=await page.evaluate(()=>{
   const buttons=[...document.querySelectorAll('.side-nav .nav-group-items > button')];
   return buttons.map(b=>{
    const svg=b.querySelector('i[data-icon] > svg'),label=b.querySelector('span');
    if(!svg||!label)return null;
    const i=svg.getBoundingClientRect(),t=label.getBoundingClientRect();
    return {route:b.dataset.studioGo,difference:Math.abs(i.y+i.height/2-t.y-t.height/2)};
   }).filter(Boolean);
 });
 assert.ok(navAlignment.length>=2,'submenu SVG icons and text are present');
 for(const sample of navAlignment)assert.ok(sample.difference<1.25,
   'navigation '+sample.route+' icon/label misaligned by '+sample.difference+'px');
 const groups=page.locator('.side-nav .nav-group');
 assert.deepEqual(await groups.nth(3).locator('[data-studio-go]').evaluateAll(ns=>ns.map(n=>n.dataset.studioGo)),['search','ai-qa','sentence-editor'],'tools group contains dictionary and AI tutor');assert.deepEqual(await groups.nth(1).locator('[data-studio-go]').evaluateAll(ns=>ns.map(n=>n.dataset.studioGo)),['practice','notebook','exam','study4'],'practice and exam routes share one group');
 assert.deepEqual(await groups.locator(':scope>summary').allTextContents(),['Học tập HSK','Ôn luyện & Thi HSK','Giải trí','Công cụ']);
 await groups.evaluateAll(ns=>ns.forEach(n=>n.open=false));await groups.nth(0).locator('summary').click();
 assert.equal(await groups.nth(0).getAttribute('open'),null,'expanded sidebar summary opens side flyout without inline toggle');
 await page.locator('.nav-flyout-side').first().waitFor({state:'visible'});
 await page.locator('.nav-flyout-side').first().locator('[data-studio-go="learn"]').click();assert(await page.locator('#learnPanel').isVisible());
 for(const [route,selector] of [['lessons','#lessonsPanel'],['notebook','#notebookPanel'],['practice','#studioPractice'],['exam','[data-studio-hub-panel=exam]'],['study4','#study4PracticePanel'],['real-reading','#realReadingPanel']]){
 const btn=page.locator('.side-nav [data-studio-go="'+route+'"]').first();await btn.evaluate(n=>n.closest('details').open=true);await btn.click();assert(await page.locator(selector).isVisible(),route);assert.equal(await btn.getAttribute('aria-current'),'page');
 }
 await page.locator('.side-nav [data-studio-go="home"]').click();
 for(const theme of ['light','dark']){await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;document.querySelectorAll('.side-nav details').forEach(n=>n.open=true);},theme);assert.equal(await page.locator('.nav-group-items button').evaluateAll(ns=>ns.some(n=>n.scrollWidth>n.clientWidth+1)),false);await page.screenshot({path:'/tmp/grouped-nav-'+width+'-'+theme+'.png',fullPage:true});}
 await groups.nth(0).locator('summary').focus();await page.keyboard.press('Enter');assert.equal(await groups.nth(0).getAttribute('open'),null);
 const sidebarToggle=page.locator('#sidebarToggle'),sidebar=page.locator('aside.sidebar');
 await sidebarToggle.click();
 assert.equal(await sidebarToggle.getAttribute('aria-expanded'),'false');
 await page.waitForFunction(()=>Math.round(document.querySelector('aside.sidebar').getBoundingClientRect().width)===60);
 assert.equal(await page.locator('.side-nav .nav-group-items').first().isVisible(),false,'collapsed sidebar hides inline sub-items');
 await page.locator('.side-nav .nav-group > summary').first().click();
 await page.locator('.nav-flyout-side').first().waitFor({state:'visible'});
 await page.locator('.topbar-nav-trigger').first().click();
 await page.locator('.nav-flyout-top').first().waitFor({state:'visible'});
 await page.locator('.nav-flyout-top').first().locator('[data-studio-go]').first().click();
 assert.equal(await page.locator('.nav-flyout-top').first().isVisible(),false);
 const combinedTrigger=page.locator('.topbar-nav-trigger').filter({hasText:'Ôn luyện & Thi HSK'});
 await combinedTrigger.click();
 const combinedFlyout=page.locator('.nav-flyout-top:not([hidden])');
 assert.deepEqual(await combinedFlyout.locator('[data-studio-go]').evaluateAll(ns=>ns.map(n=>n.dataset.studioGo)),['practice','notebook','exam','study4']);
 if(process.env.HSK_SCREENSHOT_DIR){
  fs.mkdirSync(process.env.HSK_SCREENSHOT_DIR,{recursive:true});
  await page.screenshot({animations:'disabled',path:path.join(process.env.HSK_SCREENSHOT_DIR,'practice-quick-menu-'+width+'.png')});
 }
 await page.keyboard.press('Escape');
 await sidebarToggle.click();
 assert.equal(await sidebarToggle.getAttribute('aria-expanded'),'true');
 await page.waitForFunction(()=>Math.round(document.querySelector('aside.sidebar').getBoundingClientRect().width)>=220);
 await page.waitForFunction(()=>!document.querySelector('.app-shell').classList.contains('sidebar-animating'));
 const motion=await page.evaluate(async()=>{
  const toggle=document.querySelector('#sidebarToggle'),sidebar=document.querySelector('aside.sidebar');
  const full=sidebar.getBoundingClientRect().width;
  toggle.click();
  const resize=sidebar.getAnimations().find(animation=>animation.transitionProperty==='width');
  if(!resize)return {full};
  resize.pause();
  resize.currentTime=100;
  const middle=sidebar.getBoundingClientRect().width;
  toggle.click();
  const reverse=sidebar.getAnimations().find(animation=>animation.transitionProperty==='width');
  if(reverse)await Promise.allSettled([reverse.finished]);

  const trigger=document.querySelector('.side-nav summary'),flyout=document.querySelector('.nav-flyout-side');
  trigger.click();
  const open=flyout.getAnimations().some(animation=>animation.transitionProperty==='translate');
  await Promise.allSettled(flyout.getAnimations().map(animation=>animation.finished));
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  const close=flyout.getAnimations().some(animation=>animation.transitionProperty==='translate');
  const closingInert=flyout.inert;
  await Promise.allSettled(flyout.getAnimations().map(animation=>animation.finished));
  return {full,middle,reverse:Boolean(reverse),final:sidebar.getBoundingClientRect().width,open,close,closingInert,hidden:getComputedStyle(flyout).display==='none'};
 });
 assert.ok(motion.middle>60&&motion.middle<motion.full,'sidebar passes through an intermediate width');
 assert.ok(motion.reverse&&motion.final===motion.full,'reversing mid-transition returns to full width');
 assert.ok(motion.open&&motion.close&&motion.closingInert&&motion.hidden,'side menu transitions both ways and blocks interaction while closing '+JSON.stringify(motion));
 await page.emulateMedia({reducedMotion:'reduce'});
 await sidebarToggle.evaluate(toggle=>toggle.click());
 assert.equal(await sidebar.evaluate(node=>node.getBoundingClientRect().width),60,'reduced motion collapses immediately');
 await sidebarToggle.evaluate(toggle=>toggle.click());
 await page.emulateMedia({reducedMotion:'no-preference'});
 }else assert(await page.locator('#menuBtn').isVisible());
 await require('./profile-account-fixture.cjs')(page,width);await page.close();}console.log('PASS grouped navigation: four groups, combined practice and exam, direct routes, keyboard');}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
