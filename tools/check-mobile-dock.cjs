const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
(async()=>{const root=process.cwd(),server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json'})[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));});await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE});
try{const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());await page.route('**/account-config.json',r=>r.fulfill({contentType:'application/json',body:'{"enabled":false}'}));await page.goto('http://127.0.0.1:'+server.address().port+'/app-hoc-hsk.html');await page.waitForFunction(()=>window.HSKStudio&&window.HSKLessons&&window.HSKLessonNav&&document.body.dataset.studioHub==='home');const cdp=await context.newCDPSession(page);
// Rapid switches should select each destination during the click and paint without a full-page fade.
const routeSwitch=await page.evaluate(async()=>{
 const dock=document.getElementById('mobileDock'),workspace=document.querySelector('.workspace');
 const week=document.getElementById('studioWeek');
 let deferredUpdates=0;
 const deferredStats=new MutationObserver(records=>{deferredUpdates+=records.length;});
 deferredStats.observe(week,{childList:true});
 const steps=[];
 for(const [route,panel] of [['lessons','lessonsPanel'],['practice','studioPractice'],['notebook','notebookPanel'],['search','searchPanel'],['home','studioHome']]){
  const button=dock.querySelector('[data-studio-go="'+route+'"]');
  button.click();
  steps.push({selected:button.getAttribute('aria-current')==='page',visible:document.getElementById(panel).getClientRects().length>0,fading:workspace.getAnimations().some(a=>a.id==='studio-route-transition')});
 }
 const immediateUpdates=deferredStats.takeRecords().length;
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 deferredStats.disconnect();
 return {steps,immediateUpdates,deferredUpdates};
});
assert.ok(routeSwitch.steps.every(step=>step.selected&&step.visible&&!step.fading),JSON.stringify(routeSwitch.steps));
assert.equal(routeSwitch.immediateUpdates,0,'dock clicks avoid synchronous stats rendering');
assert.ok(routeSwitch.deferredUpdates>0,'stats refresh after navigation');
const swipe=async(x,y,dy)=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dy*i/8}]});await page.waitForTimeout(25);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(350);};
const metrics=()=>page.evaluate(()=>{const main=document.querySelector('.workspace'),dock=document.querySelector('#mobileDock'),r=dock.getBoundingClientRect();return {top:main.scrollTop,height:main.clientHeight,full:main.scrollHeight,dockTop:r.top,dockBottom:r.bottom,viewport:innerHeight,windowY:scrollY,mainDisplay:getComputedStyle(main.parentElement).display};});
for(const size of [{width:390,height:844},{width:320,height:640},{width:844,height:390}]){await page.setViewportSize(size);await page.waitForFunction(rail=>document.body.classList.contains('mobile-mini-rail')===rail,size.width>720);if(size.width>720){assert.equal(await page.locator('#mobileDock').isVisible(),true);const rail=await page.locator('#mobileDock').boundingBox();assert.ok(rail.width<=64&&rail.height>=size.height-1);continue;}
for(const mode of ['home','practice','notebook','lessons','search']){await page.locator('.bottom-nav [data-studio-go="'+mode+'"]').tap();await page.waitForTimeout(150);if(mode==='practice'){assert.equal(await page.locator('#studioReview').isVisible(),false);assert.equal(await page.locator('#practiceGroup').isVisible(),false);const picker=page.locator('#practiceModeDisclosure');if(!await picker.evaluate(d=>d.open))await picker.locator('summary').tap();assert.equal(await picker.evaluate(d=>d.open),true);}if(mode==='practice'){await page.locator('#coachDisclosure').evaluate(d=>d.open=true);await page.waitForTimeout(150);}let before=await metrics();assert.ok(before.height>100&&before.height<size.height,'finite content viewport '+mode);assert.equal(before.mainDisplay,'flex');assert.ok(Math.abs(before.dockBottom-before.viewport)<1,'dock at screen bottom');if(before.full<=before.height){await swipe(size.width/2,Math.min(size.height-120,420),-180);const short=await metrics();assert.equal(short.top,0);assert.equal(short.dockBottom,before.dockBottom);continue;}
await swipe(size.width/2,Math.min(size.height-120,420),-220);let after=await metrics();assert.ok(after.top>Math.min(30,(before.full-before.height)*.4),'touch scroll works on cards '+mode+' '+JSON.stringify({before,after}));assert.equal(after.windowY,0);assert.equal(after.dockTop,before.dockTop);assert.equal(after.dockBottom,before.dockBottom);
await page.evaluate(()=>{const m=document.querySelector('.workspace');m.scrollTop=m.scrollHeight;});await swipe(size.width/2,size.height-150,-150);after=await metrics();assert.equal(after.dockBottom,before.dockBottom);await page.evaluate(()=>document.querySelector('.workspace').scrollTop=0);await swipe(size.width-3,Math.min(size.height-130,420),-180);after=await metrics();assert.ok(after.top>Math.min(20,(after.full-after.height)*.4),'touch scroll works on padding '+mode);}
await page.screenshot({path:'/tmp/studio-mobile-dock-'+size.width+'.png'});}
assert.deepEqual(errors,[]);await context.close();console.log('PASS: actual touch swipes over cards and padding; mobile content scrolls; dock fixed at viewport bottom through end overscroll; all four tabs; desktop unchanged.');}finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exit(1);});
