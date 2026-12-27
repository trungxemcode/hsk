const {test}=require('node:test'),assert=require('node:assert/strict');
const {ROUTES,scope,pixels,visualPixels,canRecaptureGeometryOnly}=require('./ui-outside-scope-core.cjs');
test('only explicitly requested page is excluded; unknown/all-page bypass rejected',()=>{
  const protectedPages=scope({request:'Sửa A (Tài khoản)',excludedRoutes:['account']});
  assert.ok(!protectedPages.includes('account'));assert.ok(protectedPages.includes('lessons'));
  assert.equal(protectedPages.length,ROUTES.length-1);
  assert.throws(()=>scope({request:'',excludedRoutes:[]}));
  assert.throws(()=>scope({request:'test',excludedRoutes:['*']}));
  assert.throws(()=>scope({request:'test',excludedRoutes:ROUTES}));
});
test('mobile-only visual scope keeps every desktop route protected and names mobile routes that must remain unchanged',()=>{
  const config={request:'iOS mobile refresh through 720px',excludedRoutes:[],mobileOnly:true,mobileUnchangedRoutes:['music','music-play']};
  assert.deepEqual(scope(config),ROUTES);
  assert.throws(()=>scope({...config,excludedRoutes:['about']}),/must remain visually protected/);
  assert.throws(()=>scope({...config,mobileOnly:'true'}),/must be boolean/);
  assert.throws(()=>scope({...config,mobileUnchangedRoutes:['music','music']}),/Duplicate mobile-unchanged route/);
  assert.throws(()=>scope({...config,mobileUnchangedRoutes:['unknown']}),/Unknown mobile-unchanged route/);
  assert.throws(()=>scope({request:'Bad mobile scope',excludedRoutes:[],mobileUnchangedRoutes:['music']}),/requires mobileOnly:true/);
  assert.throws(()=>scope({...config,sharedHeaderOnly:true}),/cannot be combined/);
});
test('desktop-only visual scope keeps every mobile route protected and validates desktopUnchangedRoutes',()=>{
  const config={request:'PC iOS glass polish preserving layout',excludedRoutes:[],desktopOnly:true,desktopUnchangedRoutes:['admin']};
  assert.deepEqual(scope(config),ROUTES);
  assert.throws(()=>scope({...config,excludedRoutes:['about']}),/must remain visually protected/);
  assert.throws(()=>scope({...config,desktopOnly:'true'}),/must be boolean/);
  assert.throws(()=>scope({...config,desktopUnchangedRoutes:['admin','admin']}),/Duplicate desktop-unchanged route/);
  assert.throws(()=>scope({...config,desktopUnchangedRoutes:['unknown']}),/Unknown desktop-unchanged route/);
  assert.throws(()=>scope({request:'Bad desktop scope',excludedRoutes:[],desktopUnchangedRoutes:['admin']}),/requires desktopOnly:true/);
  assert.throws(()=>scope({...config,mobileOnly:true}),/cannot be combined/);
});
test('new AI Q&A navigation is declared and its real page is captured, never silently excluded',()=>{
  const {addedRoutesFromNavigation}=require('./ui-outside-scope-core.cjs');
  const base='<button data-studio-go="search"></button>';
  const head=base+'<button data-studio-go="ai-qa"></button><section data-studio-hub-panel="ai-qa"></section>';
  const config={request:'Add AI Q&A',excludedRoutes:[],newRoutes:['ai-qa'],sharedNavigationOnly:true};
  assert.deepEqual(addedRoutesFromNavigation(base,head,config),['ai-qa']);
  assert.ok(scope(config).includes('ai-qa'),'New page must stay in CI coverage');
  assert.throws(()=>addedRoutesFromNavigation(base,head,{...config,newRoutes:[]}));
  assert.throws(()=>addedRoutesFromNavigation(base,head.replace('data-studio-hub-panel','data-nothing'),config));
  assert.throws(()=>addedRoutesFromNavigation(base,head,{...config,sharedNavigationOnly:false}));
  assert.throws(()=>scope({...config,excludedRoutes:['ai-qa']}));
  assert.ok(!scope({...config,newRoutes:[],excludedRoutes:['account']}).includes('account'));
});

test('Profile and Account split are verified by actual account page, not only show-account CSS',()=>{
  const {routeIsOpen}=require('./ui-outside-scope-core.cjs');
  const state={hub:'',active:'learn',classes:'studio-enabled mobile-ux show-account',accountCurrent:'profile'};
  assert.equal(routeIsOpen('profile',state),true);
  assert.equal(routeIsOpen('account',state),false);
  assert.equal(routeIsOpen('profile',{...state,accountCurrent:'settings'}),false);
  assert.equal(routeIsOpen('account',{...state,accountCurrent:'settings'}),true);
  assert.equal(routeIsOpen('profile',{...state,classes:'studio-enabled show-lessons'}),false);
  assert.equal(routeIsOpen('lessons',{...state,classes:'studio-enabled show-lessons'}),true);
  assert.equal(routeIsOpen('home',{...state,hub:'home',classes:'studio-enabled'}),true);
  assert.equal(scope({request:'Only Account settings update buttons',excludedRoutes:['account']}).includes('profile'),true);
});
test('perceptual comparison rejects one real pixel change and dimensions; ignores raster rounding',()=>{
  const a={width:1,height:1,data:Buffer.from([255,255,255,255])};
  assert.equal(visualPixels(a,a),0);
  assert.equal(visualPixels(a,{...a,data:Buffer.from([254,254,255,255])}),0);
  assert.equal(visualPixels(a,{...a,data:Buffer.from([0,0,0,255])}),1);
  assert.equal(visualPixels(a,{...a,width:2}),Infinity);
});
test('a single altered pixel or image dimensions fails; identical image passes',()=>{
  const a={width:1,height:1,data:Buffer.from([255,255,255,255])};
  assert.equal(pixels(a,a).changed,0);
  assert.equal(pixels(a,{...a,data:Buffer.from([250,255,255,255])}).changed,1);
  assert.equal(pixels(a,{...a,width:2}).changed,Infinity);
});
test('rounded-edge raster sample differs from a real isolated pixel edit',()=>{
  const img=()=>({width:3,height:3,data:Buffer.from(Array.from({length:9},(_,i)=>[i%2?0:255,i%2?0:255,i%2?0:255,255]).flat())});
  const a=img(),b=img();a.data.set([85,85,85,255],16);b.data.set([120,120,120,255],16);
  assert.equal(visualPixels(a,b),0,'isolated mixed edge sample');
  const white={width:3,height:3,data:Buffer.alloc(36,255)},dot={...white,data:Buffer.from(white.data)};
  dot.data.set([0,0,0,255],16);assert.equal(visualPixels(white,dot),1,'real one-pixel edit must fail');
});

test('rerun replaces stale visual report artifacts rather than reusing failed snapshots',()=>{
  const workflow=require('node:fs').readFileSync('.github/workflows/ui-outside-scope.yml','utf8');
  const upload=workflow.split('    - name: Keep before, after, diff and report')[1]?.split('    strategy:')[0];
  assert.ok(upload?.includes('uses: actions/upload-artifact@v4'),'visual snapshots must be uploaded');
  assert.match(upload,/^        overwrite: true$/m,'retry uploads must replace artifacts from prior attempts');
});

test('only re-capture geometry-only mismatches; never retry true visual regressions',()=>{
  const mismatch={geometryEqual:false,imageCountEqual:true,changedPixels:0,elementCountEqual:true};
  assert.equal(canRecaptureGeometryOnly(mismatch),true);
  for(const bad of [{changedPixels:1},{geometryEqual:true},{imageCountEqual:false},{elementCountEqual:false}]){
    assert.equal(canRecaptureGeometryOnly({...mismatch,...bad}),false);
  }
});

test('shared header requests preserve ALL route visual comparisons',()=>{
 assert.deepEqual(scope({request:'Unify hamburger geometry everywhere',excludedRoutes:[],sharedHeaderOnly:true}),ROUTES);
 assert.throws(()=>scope({request:'Unify hamburger geometry everywhere',excludedRoutes:['account'],sharedHeaderOnly:true}));
 assert.throws(()=>scope({request:'Unify hamburger geometry everywhere',excludedRoutes:[],sharedHeaderOnly:'true'}));
});

test('shared header normalization leaves the route content geometry strict',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'check-ui-outside-scope.cjs'),'utf8');
 assert.ok(src.includes('page.evaluate(measureDOM,{skipHeader:config.sharedHeaderOnly===true,skipSidebar:config.sharedSidebarOnly===true||config.sharedNavigationOnly===true,skipClosedMobileDrawerBody:config.sharedMobileDrawerOnly===true||config.sharedNavigationOnly===true||config.sharedPracticeNavigation===true,skipPracticeNavigation:config.sharedPracticeNavigation===true})'));
 const fn=require('./ui-outside-scope-core.cjs').measureDOM;
 assert.match(fn.toString(),/options.skipHeader/);
});

test("sidebar scope protects every route and only allows a boolean flag",()=>{assert.equal(scope({request:"Regroup sidebar",excludedRoutes:[],sharedSidebarOnly:true}).length,ROUTES.length);assert.throws(()=>scope({request:"Regroup sidebar",excludedRoutes:["home"],sharedSidebarOnly:true}));assert.throws(()=>scope({request:"Regroup sidebar",excludedRoutes:[],sharedSidebarOnly:"true"}));const fn=require("./ui-outside-scope-core.cjs").measureDOM;assert.match(fn.toString(),/options.skipSidebar/);assert.match(fn.toString(),/closest\('\.sidebar'\)/);});

test('shared quick navigation scope compares all routes and validates narrow normalization',()=>{
 assert.deepEqual(scope({request:'Enlarge desktop quick navigation',excludedRoutes:[],sharedQuickNavOnly:true}),ROUTES);
 assert.throws(()=>scope({request:'Enlarge desktop quick navigation',excludedRoutes:['home'],sharedQuickNavOnly:true}));
 assert.throws(()=>scope({request:'Enlarge desktop quick navigation',excludedRoutes:[],sharedQuickNavOnly:'true'}));
 assert.throws(()=>scope({request:'Enlarge desktop quick navigation',excludedRoutes:[],sharedQuickNavOnly:true,sharedHeaderOnly:true}));
 const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'check-ui-outside-scope.cjs'),'utf8');
 assert.match(source,/config.sharedQuickNavOnly/);
 assert.match(source,/\.side-quick button svg\{width:16px!/);
 assert.match(source,/@media\(min-width:721px\)/);
});

test('mobile drawer scope preserves all routes and forbids unrelated exclusions',()=>{
 assert.deepEqual(scope({request:'Mobile drawer',excludedRoutes:[],sharedMobileDrawerOnly:true}),ROUTES);
 for(const value of ['true',1])assert.throws(()=>scope({request:'Mobile drawer',excludedRoutes:[],sharedMobileDrawerOnly:value}));
 assert.throws(()=>scope({request:'Mobile drawer',excludedRoutes:['home'],sharedMobileDrawerOnly:true}));
 assert.throws(()=>scope({request:'Mobile drawer',excludedRoutes:[],sharedMobileDrawerOnly:true,sharedSidebarOnly:true}));
});

test('combined navigation scope preserves every route and only the two navigation regions',()=>{
 assert.deepEqual(scope({request:'Simplify both menus',excludedRoutes:[],sharedNavigationOnly:true}),ROUTES);
 assert.throws(()=>scope({request:'Simplify menus',excludedRoutes:['search'],sharedNavigationOnly:true}));
 assert.throws(()=>scope({request:'Simplify menus',excludedRoutes:[],sharedNavigationOnly:'true'}));
 assert.throws(()=>scope({request:'Simplify menus',excludedRoutes:[],sharedNavigationOnly:true,sharedHeaderOnly:true}));
});

test('Profile/Account split scopes exactly the two pages plus navigation',()=>{assert.equal(scope({request:'Separate profile/account',excludedRoutes:['account','profile'],sharedNavigationOnly:true}).length,ROUTES.length-2);assert.throws(()=>scope({request:'Bad unrelated scope',excludedRoutes:['account','profile','home'],sharedNavigationOnly:true}));});

test('global owner approval pins original main, approved design and every route without exceptions',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const approval=JSON.parse(fs.readFileSync('.github/ui-global-approval.json','utf8'));
 const src=fs.readFileSync(path.join(__dirname,'check-ui-outside-scope.cjs'),'utf8');
 const workflow=fs.readFileSync('.github/workflows/ui-outside-scope.yml','utf8');
 const {needsVisualComparison,verifyVisual}=require('./ci-sharding-core.cjs');
 assert.equal(approval.pullRequest,449);assert.equal(approval.ownerApproved,true);
 assert.deepEqual(approval.routes,ROUTES);
 assert.deepEqual(approval.scenarios,['390-light','390-dark','1440-light','1440-dark']);
 assert.equal(needsVisualComparison(['.github/ui-global-approval.json']),true);
 assert.match(src,/originalBaselineChangedPixels/);
 assert.match(src,/approvedBefore/);
 assert.match(workflow,/hsk-ui-before/);assert.match(src,/worktree','add','--detach'/);
 assert.ok(!workflow.includes('ui-global-approval.json'),'Do not alter workflows or require workflow write scope');
 assert.throws(()=>verifyVisual([],approval.baseSHA,'new-head',['.github/ui-global-approval.json'],{request:'global design',excludedRoutes:[]},approval),'missing scenarios always fail');
});

test('Practice navigation permits only its own hub alongside the combined menus',()=>{
 const config={request:'Combine practice and exam navigation',excludedRoutes:['practice'],sharedPracticeNavigation:true};
 assert.deepEqual(scope(config),ROUTES.filter(route=>route!=='practice'));
 assert.throws(()=>scope({...config,excludedRoutes:['practice','exam']}),/only permits the Practice hub/);
 assert.throws(()=>scope({...config,sharedHeaderOnly:true}));
});

test('data-driven pages stay under strict visual comparison with shared baseline data fixtures',()=>{
 const fs=require('node:fs'),config=JSON.parse(fs.readFileSync('.github/ui-scope.json','utf8'));
 const protectedRoutes=scope(config);
 assert.deepEqual(protectedRoutes,ROUTES.filter(route=>!config.excludedRoutes.includes(route)),
  'Every route outside the declared scope must remain protected');
 for(const route of config.dataStableRoutes)assert.ok(protectedRoutes.includes(route),'Data fixture must not exclude '+route);
 assert.ok(config.stableDataFiles.includes('content/data/words.js'));
 assert.ok(config.stableDataFiles.includes('content/data/words.js.gz'));
 assert.ok(config.stableDataFiles.includes('content/data/wordRelationsData.js'));
 assert.ok(config.stableDataFiles.includes('lesson-mini-data.json'));
 const source=fs.readFileSync(require('node:path').join(__dirname,'check-ui-outside-scope.cjs'),'utf8');
 assert.match(source,/stableDataRoutes/);
 assert.match(source,/stableDataFiles/);
 assert.match(source,/r\.fallback\(\)/);
 assert.match(source,/Missing explicit main-branch UI fixture/);
 assert.throws(()=>scope({...config,dataStableRoutes:['not-a-route']}));
 assert.throws(()=>scope({...config,excludedRoutes:['lessons'],dataStableRoutes:['lessons']}),/must remain visually protected/);
 assert.throws(()=>scope({...config,stableDataFiles:['../../app.js']}));
});

test('only the exact about and compare copy panels are normalized; route geometry remains measured',()=>{
 const fs=require('node:fs'),config=JSON.parse(fs.readFileSync('.github/ui-scope.json','utf8'));
 assert.deepEqual(config.sharedContentOverrides,{'SMALL.studio-filter-count':'textContent'});
 // Only routes under visual comparison may use baseline fixtures.
 const protectedRoutes=scope(config);
 const protectedFixtures=fixtures=>Object.fromEntries(Object.entries(fixtures).filter(([route])=>protectedRoutes.includes(route)));
 assert.deepEqual(config.contentPanelOverrides,protectedFixtures({
  about:{'#aboutPanel':'innerHTML'},
  compare:{'#compareIntro':'textContent'},
  profile:{'#studioKnownCount':'textContent'}
 }));
 assert.deepEqual(config.baselineScripts,protectedFixtures({compare:['app.js','src/ui/dictionary-relations.js']}));
 const source=fs.readFileSync(require('node:path').join(__dirname,'check-ui-outside-scope.cjs'),'utf8');
 assert.match(source,/contentPanelOverrides/);
 assert.match(source,/baselineHTML/);
 assert.match(source,/querySelectorAll/);
 assert.match(source,/baselineTextFixture/);
 assert.match(source,/contentTextFixture/);
 assert.match(source,/runtime baseline text target count/);
 assert.match(source,/live.length!==baseline.length/);
 assert.match(source,/measureDOM/);
 assert.throws(()=>scope({...config,excludedRoutes:['lessons'],contentPanelOverrides:{lessons:{'#lessonsPanel':'innerHTML'}}}),/must remain visually protected/);
 assert.throws(()=>scope({...config,sharedContentOverrides:{'   ':'textContent'}}));
 assert.throws(()=>scope({...config,sharedContentOverrides:{'#x':'style'}}));
 assert.throws(()=>scope({...config,baselineScripts:{compare:['**/*']}}));
});
