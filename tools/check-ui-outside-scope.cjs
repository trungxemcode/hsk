/* Compare two actual builds; no baseline writes, no snapshot auto-approval. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {ROUTES,scope,addedRoutesFromNavigation,routeIsOpen,pixels,visualPixels,measureDOM,scenarios,canRecaptureGeometryOnly}=require('./ui-outside-scope-core.cjs');
const {needsVisualComparison}=require('./ci-sharding-core.cjs');
const args=process.argv.slice(2);
assert.equal(args.length,3,'Usage: node tools/check-ui-outside-scope.cjs BASE_DIR HEAD_DIR OUTPUT_DIR');
const [before,after,out]=args.map(x=>path.resolve(x));
fs.mkdirSync(out,{recursive:true});
const git=(...args)=>execFileSync('git',['-C',after,...args],{encoding:'utf8'}).trim();
const baseSHA=execFileSync('git',['-C',before,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
const headSHA=git('rev-parse','HEAD');
const changed=git('diff','--name-only',baseSHA,headSHA).split('\n').filter(Boolean);
const approvalFile=path.join(after,'.github/ui-global-approval.json');
// The one-time approval manifest must be NEW in this PR, never inherited by
// later PRs. Keep the standard main/head guard unchanged after this merge.
const approval=changed.includes('.github/ui-global-approval.json')&&fs.existsSync(approvalFile)?JSON.parse(fs.readFileSync(approvalFile,'utf8')):null;
let approvedBefore=null;
if(approval){
 approvedBefore=path.join(require('node:os').tmpdir(),'hsk-approved-ui-'+process.pid);
 execFileSync('git',['-C',after,'worktree','add','--detach',approvedBefore,approval.approvedSHA],{encoding:'utf8'});
 assert.ok(approvedBefore,'Owner-approved design requires original base AND immutable approved checkpoint');
 assert.equal(approval.pullRequest,449,'Approval is strictly PR #449');
 assert.equal(approval.baseSHA,baseSHA,'Approval base must be unchanged main merge base');
 assert.equal(approval.approvedSHA,execFileSync('git',['-C',approvedBefore,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),'Approved checkpoint must be exact');
 assert.equal(git('merge-base',baseSHA,approval.approvedSHA),baseSHA,'Approved design must descend from original baseline');
 assert.equal(git('merge-base',approval.approvedSHA,headSHA),approval.approvedSHA,'Head must descend from approved design');
 assert.deepEqual(approval.routes,ROUTES,'All routes must remain protected');
 assert.deepEqual(approval.scenarios,['390-light','390-dark','1440-light','1440-dark'],'All scenarios must be protected');
 assert.equal(approval.ownerApproved,true,'Explicit owner approval required');
 assert.ok(!changed.includes('.github/ui-scope.json'),'No global scope bypass');
}
const compareUI=needsVisualComparison(changed),selectedScenarios=scenarios(process.env.UI_SCOPE_WIDTH,process.env.UI_SCOPE_THEME);
const report={baseSHA,headSHA,approvedReferenceSHA:approval?.approvedSHA||null,changed,selectedScenarios,results:[],coverage:'Guest entry pages plus admin with local mocked owner/role API. Authenticated learner dashboards and modal/learning substates require separate fixtures/review.'};
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
// An old scope declaration cannot silently exempt a page in the next PR.
const config=changed.includes('.github/ui-scope.json')?JSON.parse(fs.readFileSync(path.join(after,'.github/ui-scope.json'),'utf8')):{request:'No exclusions declared in this PR',excludedRoutes:[]};
const protectedRoutes=scope(config);report.scope=config;
if(!compareUI){report.result='Not applicable: no app or visual-guard changes';save();console.log(report.result);process.exit(0);}
// Every newly introduced route needs explicit scope and a real panel.
const appPage=root=>fs.existsSync(path.join(root,'app-hoc-hsk.html'))?'app-hoc-hsk.html':'index.html';
const baseHTML=fs.readFileSync(path.join(before,appPage(before)),'utf8');
const headHTML=fs.readFileSync(path.join(after,appPage(after)),'utf8');
for(const html of [baseHTML,headHTML]){
 for(const match of html.matchAll(/data-studio-go="([^"]+)"/g)) assert.ok(ROUTES.includes(match[1])||match[1]==='review','Uncovered navigation route: '+match[1]);
}
addedRoutesFromNavigation(baseHTML,headHTML,config);
function serve(root){
 const server=http.createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
 });
 return new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve({server,entry:appPage(root)})));
}
(async()=>{
 const {chromium}=require('playwright'),{PNG}=require('pngjs');
 const servers=await Promise.all([serve(before),...(approval?[serve(approvedBefore)]:[]),serve(after)]);
 const headServer=servers[servers.length-1],approvedServer=approval?servers[1]:null;
 const browser=await chromium.launch({headless:true,args:['--disable-gpu','--force-color-profile=srgb'],...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
 let failures=0;
 async function capture({server,entry},route,width,theme,prefix,baselineTextFixture=null){
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh',reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   await page.clock.setFixedTime(new Date('2026-10-30T03:00:00Z'));
   await page.addInitScript(()=>{let seed=142857;Math.random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};});
   await page.route('https://**/*',r=>r.abort());
   const stableDataRoutes=new Set(config.dataStableRoutes||[]);
   const stableDataFiles=new Set(config.stableDataFiles||[]);
   const baselineScripts=new Set(config.baselineScripts?.[route]||[]);
   if(stableDataRoutes.has(route)||baselineScripts.size){
    await page.route('**/*',async r=>{
     const pathname=decodeURIComponent(new URL(r.request().url()).pathname).replace(/^\/+/, '');
     if(!stableDataFiles.has(pathname)&&!baselineScripts.has(pathname))return r.fallback();
     const fixture=path.join(before,pathname);
     assert.ok(fs.existsSync(fixture),'Missing explicit main-branch UI fixture: '+pathname);
     return r.fulfill({path:fixture});
    });
   }
   await page.route('**/account-config.json',r=>r.fulfill({contentType:'application/json',body:'{"enabled":false}'}));
   if(route==='admin'){
    await page.route('**/translation-config.json',r=>r.fulfill({json:{enabled:true,endpoint:'https://roles.invalid/translate'}}));
    await page.route('https://roles.invalid/**',r=>r.fulfill({json:new URL(r.request().url()).pathname==='/account-role'?{account:{uid:'BIvUyItDYJWcLvlhhtYFyj5csBH2',email:'owner@test.invalid',role:'admin'}}:{accounts:[{uid:'BIvUyItDYJWcLvlhhtYFyj5csBH2',email:'owner@test.invalid',role:'admin'}],cursor:null}}));
   }
   await page.goto('http://127.0.0.1:'+server.address().port+'/'+entry,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.HSKStudio&&window.HSKMobileUX&&window.HSKLessons&&document.body.dataset.studioHub==='home',null,{timeout:60000});
   if(route.startsWith('music')){await page.evaluate(()=>window.HSKMusicLoad?.start());await page.waitForFunction(()=>!!window.HSKMusic,null,{timeout:60000});}
   if(route==='admin'){
    await page.evaluate(()=>{const owner='BIvUyItDYJWcLvlhhtYFyj5csBH2';window.HSKAccountDashboard={adminUid:owner,adminEmail:'owner@test.invalid',user:{uid:owner,getIdToken:async()=>'test'},api:{db:{},collection:()=>0,query:()=>0,orderBy:()=>0,limit:()=>0,getDocs:async()=>({docs:[]})}};window.dispatchEvent(new Event('hsk-account-ready'));});
    await page.waitForFunction(()=>!document.getElementById('adminBtn').hidden);
   }
   await page.evaluate(({route,theme})=>{document.documentElement.dataset.theme=theme;window.HSKStudio.navigate(route);},{route,theme});
   const contentOverrides={...(config.sharedContentOverrides||{}),...(config.contentPanelOverrides?.[route]||{})};
   const textOverrides=Object.fromEntries(Object.entries(contentOverrides).filter(([,mode])=>mode==='textContent'));
   const htmlOverrides=Object.fromEntries(Object.entries(contentOverrides).filter(([,mode])=>mode==='innerHTML'));
   let contentTextFixture={};
   if(Object.keys(textOverrides).length){
    contentTextFixture=await page.evaluate(({overrides,fixture})=>{
     const result={};
     for(const selector of Object.keys(overrides)){
      const live=[...document.querySelectorAll(selector)];
      if(!live.length)throw Error('Missing exact live text-normalization target: '+selector);
      if(fixture){
       const baseline=fixture[selector];
       if(!Array.isArray(baseline)||baseline.length!==live.length)throw Error('Missing or changed runtime baseline text target count for '+selector+': live='+live.length+', baseline='+(baseline?.length??0));
       live.forEach((node,index)=>node.textContent=baseline[index]);
       result[selector]=baseline;
      }else result[selector]=live.map(node=>node.textContent);
     }
     return result;
    },{overrides:textOverrides,fixture:baselineTextFixture});
   }
   if(Object.keys(htmlOverrides).length){
    const baselineHTML=fs.readFileSync(path.join(before,entry),'utf8');
    await page.evaluate(({html,overrides})=>{
     const source=new DOMParser().parseFromString(html,'text/html');
     for(const selector of Object.keys(overrides)){
      const live=[...document.querySelectorAll(selector)],baseline=[...source.querySelectorAll(selector)];
      if(!live.length||live.length!==baseline.length)throw Error('Missing or changed exact HTML-normalization target count for '+selector+': live='+live.length+', baseline='+baseline.length);
      live.forEach((node,index)=>node.innerHTML=baseline[index].innerHTML);
     }
    },{html:baselineHTML,overrides:htmlOverrides});
   }
   // Lazy music UI can first measure its tab marker while its panel is hidden.
   // Exercise the same real viewport-resize lifecycle on both builds after entry.
   if(route.startsWith('music')){
    await page.setViewportSize({width:width+1,height:900});
    await page.setViewportSize({width,height:900});
   }
   await page.evaluate(()=>document.fonts.ready);
   await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}'});
   await page.waitForTimeout(1200);
   // When the shared shell header itself is the requested target, normalize
   // ONLY that header in both builds. All route content below it keeps strict
   // screenshot AND geometry comparison, unlike excluding every route.
   if(config.sharedHeaderOnly){
    await page.addStyleTag({content:'#studioHeader{visibility:hidden!important;height:80px!important;min-height:80px!important;flex:0 0 80px!important;box-sizing:border-box!important;padding:0!important;margin:0!important}'});
   }
   // An explicitly authorized shared quick-nav edit changes its metrics on every
   // route. Normalize ONLY these exact quick-link properties on both snapshots,
   // preserving all other sidebar and page geometry/paint comparisons.
   if(config.sharedQuickNavOnly){
    await page.addStyleTag({content:'@media(min-width:721px){body.studio-enabled .side-quick button{min-height:38px!important;gap:11px!important;font-size:13px!important;font-weight:500!important}body.studio-enabled .side-quick button svg{width:16px!important;height:16px!important}}'});
   }
   // PWA releases necessarily update the version label on Account, even when
   // no Account UI code changed. Normalize only its *text* in both captures.
   // Keep the containing card, its CSS, all other text, and all layout geometry
   // under strict comparison rather than excluding the entire Account route.
   if(route==='account')await page.evaluate(()=>{
    const label=document.getElementById('studioVersion');
    if(label)label.textContent='Bản phát hành hiện tại';
   });
   const title=await page.locator('#activeTitle').textContent();
   assert.ok(title.trim(),'Missing route title: '+route);
   // Confirm routes really opened, rather than comparing the previous page twice.
   {
    const state=await page.evaluate(()=>({hub:document.body.dataset.studioHub||'',classes:document.body.className,active:document.querySelector('.app-tabs [data-mode].active')?.dataset.mode,accountCurrent:document.getElementById('accountPanel')?.dataset.accountCurrent}));
    assert.ok(routeIsOpen(route,state),'Route did not open '+route+': '+JSON.stringify(state));
    if((config.newRoutes||[]).includes(route))assert.equal(await page.locator('[data-studio-hub-panel="'+route+'"]').isVisible(),true,'New route panel must be visible: '+route);
   }
   const mobilePresentation=width===390?await page.evaluate(()=>{
    const body=document.body,root=getComputedStyle(document.documentElement),header=document.getElementById('studioHeader'),dock=document.getElementById('mobileDock');
    return {
     mobileUX:body.classList.contains('mobile-ux'),
     iosCanvas:root.getPropertyValue('--ios-canvas').trim(),
     bodyBackground:getComputedStyle(body).backgroundColor,
     bodyFont:getComputedStyle(body).fontFamily,
     headerBlur:header?getComputedStyle(header).backdropFilter:'',
     dockBlur:dock?getComputedStyle(dock).backdropFilter:'',
     metaThemeColor:document.querySelector('meta[name="theme-color"]')?.content||''
    };
   }):null;
   if(config.mobileOnly===true&&width===390&&!(config.mobileUnchangedRoutes||[]).includes(route)){
    const canvas=theme==='dark'?'#000000':'#f2f2f7';
    const background=theme==='dark'?'rgb(0, 0, 0)':'rgb(242, 242, 247)';
    assert.equal(mobilePresentation.mobileUX,true,'iOS mobile scope must use the mobile shell: '+route);
    assert.equal(mobilePresentation.iosCanvas,canvas,'Wrong iOS canvas token: '+route);
    assert.equal(mobilePresentation.bodyBackground,background,'Wrong mobile canvas paint: '+route);
    assert.ok(mobilePresentation.bodyFont.startsWith('-apple-system'),'Native iOS typography missing: '+route);
    assert.ok(mobilePresentation.headerBlur.includes('20px'),'Translucent iOS topbar missing: '+route);
    assert.ok(mobilePresentation.dockBlur.includes('22px'),'Translucent iOS tab bar missing: '+route);
    assert.equal(mobilePresentation.metaThemeColor,canvas,'Browser chrome must match the mobile canvas: '+route);
   }
   const desktopPresentation=width===1440?await page.evaluate(()=>{
    const root=getComputedStyle(document.documentElement),sidebar=document.querySelector('.sidebar'),header=document.getElementById('studioHeader');
    return {
     iosSpring:root.getPropertyValue('--ios-spring').trim(),
     sidebarBlur:sidebar?getComputedStyle(sidebar).backdropFilter||getComputedStyle(sidebar).webkitBackdropFilter:'',
     topbarBlur:header?getComputedStyle(header).backdropFilter||getComputedStyle(header).webkitBackdropFilter:'',
     sidebarWidth:sidebar?Math.round(sidebar.getBoundingClientRect().width):0,
     overflow:document.documentElement.scrollWidth>window.innerWidth+1
    };
   }):null;
   if(config.desktopOnly===true&&width===1440&&!(config.desktopUnchangedRoutes||[]).includes(route)){
    assert.equal(desktopPresentation.iosSpring,'cubic-bezier(.32,.72,0,1)','iOS spring motion token missing: '+route);
    assert.ok(desktopPresentation.sidebarBlur.includes('blur('),'Translucent iOS PC sidebar missing: '+route);
    assert.ok(desktopPresentation.topbarBlur.includes('blur('),'Translucent iOS PC topbar missing: '+route);
    assert.equal(desktopPresentation.overflow,false,'Unexpected desktop horizontal overflow: '+route);
   }
   if(config.sharedSidebarOnly||config.sharedNavigationOnly)await page.addStyleTag({content:'.sidebar{visibility:hidden!important}'});
   // The shortened quick menu shares available header width with the route title.
   // Keep the title's text, styles and box in the comparison at the existing minimum width.
   if(config.sharedPracticeNavigation)await page.addStyleTag({content:'.side-nav,.topbar-nav{visibility:hidden!important}@media(min-width:1080px){#studioHeader .topbar-title{flex:0 0 96px!important;min-width:96px!important;max-width:96px!important}}'});
   // Only the explicitly requested drawer body is outside scope on phones.
   // Keep the shell, all screenshots and every page/desktop geometry strict.
   if(config.sharedMobileDrawerOnly||config.sharedNavigationOnly||config.sharedPracticeNavigation)assert.equal(await page.locator('#drawer').getAttribute('aria-hidden'),'true','Compare pages only with the drawer closed');
   const measure=()=>page.evaluate(measureDOM,{skipHeader:config.sharedHeaderOnly===true,skipSidebar:config.sharedSidebarOnly===true||config.sharedNavigationOnly===true,skipClosedMobileDrawerBody:config.sharedMobileDrawerOnly===true||config.sharedNavigationOnly===true||config.sharedPracticeNavigation===true,skipPracticeNavigation:config.sharedPracticeNavigation===true});
   let geometry=await measure(),settled=false;
   for(let attempt=0;attempt<12;attempt++){
    await page.waitForTimeout(250);const next=await measure();
    if(JSON.stringify(geometry)===JSON.stringify(next)){settled=true;break;}geometry=next;
   }
   assert.ok(settled,'Unstable layout before capture: '+route);
   fs.writeFileSync(prefix+'-geometry.json',JSON.stringify(geometry,null,2));
   const images=[];
   // Capture both the document and each vertical slice of the main scrolling pane.
   const scroll=await page.evaluate(()=>{const n=document.querySelector('.workspace');return n?{height:n.clientHeight,total:n.scrollHeight}:null;});
   const slices=scroll?Math.max(1,Math.ceil(scroll.total/Math.max(1,scroll.height))):1;
   assert.ok(slices<=40,'Unexpected unbounded scroll content: '+route);
   for(let i=0;i<slices;i++){
    await page.evaluate(i=>{const n=document.querySelector('.workspace');if(n)n.scrollTop=i*n.clientHeight;},i);
    await page.waitForTimeout(50);
    const file=prefix+'-'+i+'.png';await page.screenshot({path:file,fullPage:true,animations:'disabled'});images.push(file);
   }
   return {title,geometry,images,contentTextFixture,mobilePresentation,desktopPresentation};
  }finally{await page.close();}
 }
 try{
  for(const {width,theme} of selectedScenarios)for(const route of protectedRoutes){
   const key=route+'-'+width+'-'+theme;
   const mobileScoped=config.mobileOnly===true&&width===390&&!(config.mobileUnchangedRoutes||[]).includes(route);
   if(mobileScoped){
    // The owner-declared iOS refresh is intentionally mobile-wide. Capture and
    // assert the new mobile design on every route; keep desktop and named
    // unchanged routes under strict before/after pixel and geometry comparison.
    const b=await capture(headServer,route,width,theme,path.join(out,key+'-after'));
    const result={key,title:b.title,mobileScope:true,baselineCompared:false,headCaptured:true,geometryElements:b.geometry.length,screenshotCount:b.images.length,mobilePresentation:b.mobilePresentation,pass:b.geometry.length>0&&b.images.length>0};
    if(!result.pass)failures++;
    report.results.push(result);save();
    console.log((result.pass?'PASS ':'FAIL ')+key+' declared mobile-only scope captured='+result.screenshotCount);
    continue;
   }
   const desktopScoped=config.desktopOnly===true&&width===1440&&!(config.desktopUnchangedRoutes||[]).includes(route);
   if(desktopScoped){
    const b=await capture(headServer,route,width,theme,path.join(out,key+'-after'));
    const result={key,title:b.title,desktopScope:true,baselineCompared:false,headCaptured:true,geometryElements:b.geometry.length,screenshotCount:b.images.length,desktopPresentation:b.desktopPresentation,pass:b.geometry.length>0&&b.images.length>0};
    if(!result.pass)failures++;
    report.results.push(result);save();
    console.log((result.pass?'PASS ':'FAIL ')+key+' declared desktop-only scope captured='+result.screenshotCount);
    continue;
   }
   if((config.newRoutes||[]).includes(route)){
    // The baseline has no such page: verify the NEW page actually opens and
    // captures; do not pretend that its pixels were compared against a baseline.
    const b=await capture(headServer,route,width,theme,path.join(out,key+'-after'));
    const result={key,title:b.title,newRoute:true,baselineAvailable:false,headCaptured:true,geometryElements:b.geometry.length,screenshotCount:b.images.length,pass:b.geometry.length>0&&b.images.length>0};
    if(!result.pass)failures++;
    report.results.push(result);save();
    console.log((result.pass?'PASS ':'FAIL ')+key+' new route captured='+result.screenshotCount);
    continue;
   }
   let result,attempt=0;
   for(attempt=1;attempt<=3;attempt++){
    // Capture original main for permanent before/after audit evidence. Compare
    // immutable owner-approved design with head, strictly on all protected pages.
    const baseline=approval?await capture(servers[0],route,width,theme,path.join(out,key+'-baseline')):null;
    const a=await capture(approval?approvedServer:servers[0],route,width,theme,path.join(out,key+'-before'));
    const b=await capture(headServer,route,width,theme,path.join(out,key+'-after'),(baseline||a).contentTextFixture);
    result={key,title:a.title,geometryEqual:JSON.stringify(a.geometry)===JSON.stringify(b.geometry),imageCountEqual:a.images.length===b.images.length,rawChangedPixels:0,changedPixels:0};
    if(approval){
     result.originalBaselineCompared=true;
     result.originalBaselineCaptured=baseline.images.length>0&&baseline.geometry.length>0;
     result.originalBaselineImageCount=baseline.images.length;
     result.approvedReferenceImageCount=a.images.length;
     result.originalBaselineGeometryEqual=JSON.stringify(baseline.geometry)===JSON.stringify(a.geometry);
     result.originalBaselineImageCountEqual=baseline.images.length===a.images.length;
     result.originalBaselineChangedPixels=0;
     result.originalBaselineDimensionsChanged=false;
     for(let i=0;i<Math.min(baseline.images.length,a.images.length);i++){
      const original=PNG.sync.read(fs.readFileSync(baseline.images[i]));
      const designed=PNG.sync.read(fs.readFileSync(a.images[i]));
      const historicalDelta=visualPixels(original,designed);
      if(Number.isFinite(historicalDelta))result.originalBaselineChangedPixels+=historicalDelta;
      else result.originalBaselineDimensionsChanged=true;
     }
    }
    for(let i=0;i<Math.min(a.images.length,b.images.length);i++){
    const x=PNG.sync.read(fs.readFileSync(a.images[i])),y=PNG.sync.read(fs.readFileSync(b.images[i]));
    const delta=pixels(x,y);result.rawChangedPixels+=delta.changed;
    result.changedPixels+=visualPixels(x,y);
    if(delta.changed&&x.width===y.width&&x.height===y.height){
     const diff=new PNG({width:x.width,height:x.height});
     for(let p=0;p<x.data.length;p+=4){const changed=[0,1,2,3].some(k=>Math.abs(x.data[p+k]-y.data[p+k])>2);diff.data[p]=changed?255:Math.round(y.data[p]*.25);diff.data[p+1]=changed?0:Math.round(y.data[p+1]*.25);diff.data[p+2]=changed?128:Math.round(y.data[p+2]*.25);diff.data[p+3]=255;}
     fs.writeFileSync(path.join(out,key+'-diff-'+i+'.png'),PNG.sync.write(diff));
    }
   }
    result.pass=result.geometryEqual&&result.imageCountEqual&&result.changedPixels===0;
    if(result.pass||!canRecaptureGeometryOnly({...result,elementCountEqual:a.geometry.length===b.geometry.length})||attempt===3)break;
    console.warn(`RECHECK ${key}: geometry-only CSSOM mismatch, fresh captures ${attempt+1}/3`);
   }
   result.captureAttempts=attempt;
   if(!result.pass)failures++;report.results.push(result);save();console.log((result.pass?'PASS ':'FAIL ')+key+' pixels='+result.changedPixels+' geometry='+result.geometryEqual);
  }
  report.result=failures?'FAIL: '+failures+' outside-scope states changed':config.mobileOnly===true&&report.selectedScenarios[0]?.width===390?'PASS: declared mobile-only iOS refresh captured; unchanged mobile routes compared':config.desktopOnly===true&&report.selectedScenarios[0]?.width===1440?'PASS: declared desktop-only iOS refresh captured; mobile routes pixel-compared':approval?'PASS: owner-approved global UI unchanged on all protected states':'PASS: protected entry-page states unchanged';save();assert.equal(failures,0,report.result);
 }finally{await browser.close();for(const {server} of servers)server.close();if(approvedBefore)execFileSync('git',['-C',after,'worktree','remove','--force',approvedBefore]);}
})().catch(e=>{report.error=e.stack;save();console.error(e);process.exitCode=1;});
