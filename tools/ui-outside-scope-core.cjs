const assert = require('node:assert/strict');
const ROUTES = ['home','lessons','practice','search','ai-qa','sentence-editor','learn','quiz','srs','mistakes','compare','notebook','match-game','sentence-game','study4','real-reading','exam','music','music-play','translator','account','profile','about','admin'];
function scope(config) {
  assert.ok(config && typeof config.request === 'string' && config.request.trim(), 'Scope needs the owner request');
  assert.ok(Array.isArray(config.excludedRoutes), 'excludedRoutes must be an array');
  assert.equal(new Set(config.excludedRoutes).size, config.excludedRoutes.length, 'Duplicate scope');
  const newRoutes=config.newRoutes||[];
  assert.ok(Array.isArray(newRoutes),'newRoutes must be an array');
  assert.equal(new Set(newRoutes).size,newRoutes.length,'Duplicate new routes');
  for(const route of newRoutes){assert.ok(ROUTES.includes(route),'Unknown new route: '+route);assert.ok(!config.excludedRoutes.includes(route),'New routes cannot be excluded');}
  for (const route of config.excludedRoutes) assert.ok(ROUTES.includes(route), 'Unknown excluded route: '+route);
  assert.ok(config.excludedRoutes.length < ROUTES.length, 'Cannot exclude every page');
  assert.ok(config.mobileOnly===undefined||typeof config.mobileOnly==='boolean','Mobile-only visual scope must be boolean');
  const mobileUnchangedRoutes=config.mobileUnchangedRoutes||[];
  assert.ok(Array.isArray(mobileUnchangedRoutes),'mobileUnchangedRoutes must be an array');
  assert.equal(new Set(mobileUnchangedRoutes).size,mobileUnchangedRoutes.length,'Duplicate mobile-unchanged route');
  for(const route of mobileUnchangedRoutes){
    assert.ok(ROUTES.includes(route),'Unknown mobile-unchanged route: '+route);
    assert.ok(!config.excludedRoutes.includes(route),'Mobile-unchanged routes must remain protected');
  }
  if(config.mobileOnly===true){
    assert.equal(config.excludedRoutes.length,0,'Mobile-only visual scope routes must remain visually protected on desktop');
    assert.ok(!config.sharedHeaderOnly&&!config.sharedSidebarOnly&&!config.sharedQuickNavOnly&&!config.sharedMobileDrawerOnly&&!config.sharedNavigationOnly&&!config.sharedPracticeNavigation,'Mobile-only visual scope cannot be combined with narrower shared scopes');
  }else assert.equal(mobileUnchangedRoutes.length,0,'mobileUnchangedRoutes requires mobileOnly:true');
  assert.ok(config.desktopOnly===undefined||typeof config.desktopOnly==='boolean','Desktop-only visual scope must be boolean');
  const desktopUnchangedRoutes=config.desktopUnchangedRoutes||[];
  assert.ok(Array.isArray(desktopUnchangedRoutes),'desktopUnchangedRoutes must be an array');
  assert.equal(new Set(desktopUnchangedRoutes).size,desktopUnchangedRoutes.length,'Duplicate desktop-unchanged route');
  for(const route of desktopUnchangedRoutes){
    assert.ok(ROUTES.includes(route),'Unknown desktop-unchanged route: '+route);
    assert.ok(!config.excludedRoutes.includes(route),'Desktop-unchanged routes must remain protected');
  }
  if(config.desktopOnly===true){
    assert.equal(config.excludedRoutes.length,0,'Desktop-only visual scope routes must remain visually protected on mobile');
    assert.ok(!config.mobileOnly&&!config.sharedHeaderOnly&&!config.sharedSidebarOnly&&!config.sharedQuickNavOnly&&!config.sharedMobileDrawerOnly&&!config.sharedNavigationOnly&&!config.sharedPracticeNavigation,'Desktop-only visual scope cannot be combined with mobile or narrower shared scopes');
  }else assert.equal(desktopUnchangedRoutes.length,0,'desktopUnchangedRoutes requires desktopOnly:true');
  const dataStableRoutes=config.dataStableRoutes||[];
  assert.ok(Array.isArray(dataStableRoutes),'dataStableRoutes must be an array');
  assert.equal(new Set(dataStableRoutes).size,dataStableRoutes.length,'Duplicate data-stable route');
  for(const route of dataStableRoutes){assert.ok(ROUTES.includes(route),'Unknown data-stable route: '+route);assert.ok(!config.excludedRoutes.includes(route),'Data-stable routes must remain visually protected');}
  const stableDataFiles=config.stableDataFiles||[];
  assert.ok(Array.isArray(stableDataFiles),'stableDataFiles must be an array');
  assert.equal(new Set(stableDataFiles).size,stableDataFiles.length,'Duplicate stable data asset');
  for(const file of stableDataFiles)assert.ok(typeof file==='string'&&file.length>0&&!file.startsWith('/')&&!file.split('/').includes('..')&&(/^(content\/data\/[^/]+\.js(?:\.gz)?|lesson-content-hsk[1-6]\.json|lesson-mini-data\.json)$/.test(file)),'Invalid stable data asset: '+file);
  assert.ok(!dataStableRoutes.length||stableDataFiles.length>0,'Data-stable routes require explicit baseline assets');
  const baselineScripts=config.baselineScripts||{};
  assert.ok(baselineScripts&&typeof baselineScripts==='object'&&!Array.isArray(baselineScripts),'baselineScripts must be a route map');
  for(const [route,files] of Object.entries(baselineScripts)){assert.ok(ROUTES.includes(route),'Unknown baseline-script route: '+route);assert.ok(!config.excludedRoutes.includes(route),'Baseline-script routes must remain visually protected');assert.ok(Array.isArray(files)&&files.length>0,'Baseline scripts must be a nonempty array');for(const file of files)assert.ok(['app.js','src/ui/dictionary-relations.js'].includes(file),'Unexpected baseline script: '+file);}
  const sharedContentOverrides=config.sharedContentOverrides||{};
  assert.ok(sharedContentOverrides&&typeof sharedContentOverrides==='object'&&!Array.isArray(sharedContentOverrides),'sharedContentOverrides must be a selector map');
  for(const [selector,mode] of Object.entries(sharedContentOverrides)){assert.ok(selector.trim(),'Shared content override selector is required');assert.ok(['innerHTML','textContent'].includes(mode),'Unsupported shared content override mode: '+mode);}
  const contentPanelOverrides=config.contentPanelOverrides||{};
  assert.ok(contentPanelOverrides&&typeof contentPanelOverrides==='object'&&!Array.isArray(contentPanelOverrides),'contentPanelOverrides must be a route map');
  for(const [route,overrides] of Object.entries(contentPanelOverrides)){assert.ok(ROUTES.includes(route),'Unknown content override route: '+route);assert.ok(!config.excludedRoutes.includes(route),'Content override routes must remain visually protected');assert.ok(overrides&&typeof overrides==='object'&&!Array.isArray(overrides),'Content overrides must be a selector map');for(const [selector,mode] of Object.entries(overrides)){assert.ok(selector.trim(),'Content override selector is required');assert.ok(['innerHTML','textContent'].includes(mode),'Unsupported content override mode: '+mode);}}
  assert.ok(config.sharedHeaderOnly === undefined || typeof config.sharedHeaderOnly === 'boolean','Shared header scope must be boolean');
  if(config.sharedHeaderOnly) assert.equal(config.excludedRoutes.length,0,'A shared header edit must preserve visual checks on every route');
  assert.ok(config.sharedSidebarOnly===undefined||typeof config.sharedSidebarOnly==='boolean');
  if(config.sharedSidebarOnly)assert.equal(config.excludedRoutes.length,0,'Sidebar edit must preserve every route');
  assert.ok(config.sharedQuickNavOnly === undefined || typeof config.sharedQuickNavOnly === 'boolean','Quick nav scope must be boolean');
  if(config.sharedQuickNavOnly) {
    assert.equal(config.excludedRoutes.length,0,'A shared quick-nav edit must preserve visual checks on every route');
    assert.ok(!config.sharedHeaderOnly,'Only one shared area may be normalized in a single PR');
  }
  assert.ok(config.sharedMobileDrawerOnly===undefined||typeof config.sharedMobileDrawerOnly==='boolean','Mobile drawer scope must be boolean');
  if(config.sharedMobileDrawerOnly){
    assert.equal(config.excludedRoutes.length,0,'Mobile drawer edit must preserve every route');
    assert.ok(!config.sharedHeaderOnly&&!config.sharedSidebarOnly&&!config.sharedQuickNavOnly,'Only the mobile drawer may be scoped');
  }
  assert.ok(config.sharedNavigationOnly===undefined||typeof config.sharedNavigationOnly==='boolean','Navigation scope must be boolean');
  if(config.sharedNavigationOnly){
    assert.ok(config.excludedRoutes.length===0||(config.excludedRoutes.length===1&&config.excludedRoutes.includes('account'))||(config.excludedRoutes.length===2&&config.excludedRoutes.includes('account')&&config.excludedRoutes.includes('profile')),'Navigation edit may only accompany Account settings or the explicit Profile/Account split');
    assert.ok(!config.sharedHeaderOnly&&!config.sharedQuickNavOnly&&!config.sharedSidebarOnly&&!config.sharedMobileDrawerOnly,'Scope only the sidebar and closed drawer');
  }
  assert.ok(config.sharedPracticeNavigation===undefined||typeof config.sharedPracticeNavigation==='boolean','Practice navigation scope must be boolean');
  if(config.sharedPracticeNavigation){
    assert.deepEqual(config.excludedRoutes,['practice'],'Practice navigation only permits the Practice hub as a changed page');
    assert.ok(!config.sharedHeaderOnly&&!config.sharedSidebarOnly&&!config.sharedQuickNavOnly&&!config.sharedMobileDrawerOnly&&!config.sharedNavigationOnly,'Do not combine Practice navigation scope with other shared scopes');
  }
  return ROUTES.filter(route=>!config.excludedRoutes.includes(route));
}
function addedRoutesFromNavigation(beforeHTML,afterHTML,config) {
  const links=html=>new Set([...html.matchAll(/data-studio-go="([^"]+)"/g)].map(match=>match[1]));
  const before=links(beforeHTML),after=links(afterHTML);
  const added=[...after].filter(route=>!before.has(route)&&route!=='review');
  const declared=config.newRoutes||[];
  assert.deepEqual(added.slice().sort(),declared.slice().sort(),'Every new navigation route must be explicitly declared');
  if(declared.length)assert.equal(config.sharedNavigationOnly,true,'New navigation entries require scoped sidebar/drawer comparison');
  for(const route of declared){
    assert.ok(ROUTES.includes(route),'New route missing from protected inventory: '+route);
    assert.ok(afterHTML.includes('data-studio-hub-panel="'+route+'"'),'New route must have a real app panel: '+route);
  }
  return declared;
}
function routeIsOpen(route, state) {
  if(route==='profile')return state.classes.includes('show-account')&&state.accountCurrent==='profile';
  if(route==='account')return state.classes.includes('show-account')&&state.accountCurrent==='settings';
  const alias=route==='music-play'?'music':route;
  return state.hub===alias||state.classes.includes('show-'+route)||state.active===route;
}
function pixels(a,b) {
  if(a.width!==b.width || a.height!==b.height) return {changed:Infinity, reason:'image dimensions changed'};
  let changed=0;
  for(let i=0;i<a.data.length;i+=4) if([0,1,2,3].some(k=>Math.abs(a.data[i+k]-b.data[i+k])>2)) changed++;
  return {changed};
}
// pixelmatch's documented per-pixel perceptual default, NOT a percentage budget.
// Exact computed geometry/colors/gradients/shadows are independently compared.
function visualPixels(a,b){
  if(a.width!==b.width||a.height!==b.height)return Infinity;
  const mask=new Uint8Array(a.data.length);
  let changed=require('pixelmatch')(a.data,b.data,mask,a.width,a.height,{threshold:0.1,includeAA:false,diffMask:true});
  if(!changed)return 0;
  const flags=new Uint8Array(a.width*a.height);
  for(let p=0;p<flags.length;p++)flags[p]=Number(mask[p*4]===255&&mask[p*4+1]===0&&mask[p*4+2]===0&&mask[p*4+3]===255);
  // Rounded gradient clips can evade pixelmatch's intensity-slope AA test.
  // Recognize ONLY an isolated edge sample bounded by its unchanged neighbours
  // in BOTH renders. A new solid-color pixel is not bounded and still fails.
  const edgeSample=(img,p)=>{
    const values=[];
    for(const dy of [-1,0,1])for(const dx of [-1,0,1])if(dx||dy)values.push((p+dy*a.width+dx)*4);
    let edge=false;
    for(let c=0;c<3;c++){
      const lo=Math.min(...values.map(i=>img.data[i+c])),hi=Math.max(...values.map(i=>img.data[i+c]));
      if(img.data[p*4+c]<lo||img.data[p*4+c]>hi)return false;
      if(hi-lo>16)edge=true;
    }
    return edge;
  };
  for(let y=1;y<a.height-1;y++)for(let x=1;x<a.width-1;x++){
    const p=y*a.width+x;if(!flags[p])continue;
    let isolated=true;
    for(const dy of [-1,0,1])for(const dx of [-1,0,1])if((dx||dy)&&flags[p+dy*a.width+dx])isolated=false;
    if(isolated&&edgeSample(a,p)&&edgeSample(b,p))changed--;
  }
  return changed;
}
// Serializable into page.evaluate; shared with the sabotage browser regression.
function measureDOM(options={}){
  return [...document.querySelectorAll('body *')].filter(n=>(!options.skipHeader||!n.closest('#studioHeader'))&&(!options.skipSidebar||!n.closest('.sidebar'))&&(!options.skipPracticeNavigation||!n.closest('.side-nav,.topbar-nav'))&&(!options.skipClosedMobileDrawerBody||!n.closest('#drawer[aria-hidden="true"] .drawer-body'))&&n.checkVisibility()&&!['SCRIPT','STYLE','LINK'].includes(n.tagName)).map(n=>{
    const r=n.getBoundingClientRect(),s=getComputedStyle(n);
    const rawText=[...n.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('');
    // New hidden panels can change only indentation in main's direct text nodes.
    // Normalize that invisible whitespace, never readable text or element geometry.
    const text=n.matches('main.workspace')&&!rawText.trim()?'':rawText;
    // The menu's height changes only the resolved auto margin of this empty flex spacer.
    const margin=options.skipPracticeNavigation&&n.matches('.sidebar > .sidebar-bottom:empty')?'auto 0px 0px':s.margin;
    const paintAttributes=Object.fromEntries(['d','points','fill','stroke','src','href'].map(k=>[k,(n.getAttribute(k)||'').replace(/http:\/\/127\.0\.0\.1:\d+/g,'LOCAL')]));
    return {key:n.id||n.tagName+'.'+n.getAttribute('class'),text,paintAttributes,x:Math.round(r.x*100)/100,y:Math.round(r.y*100)/100,w:Math.round(r.width*100)/100,h:Math.round(r.height*100)/100,font:s.fontSize,fontFamily:s.fontFamily,weight:s.fontWeight,align:s.textAlign,color:s.color,background:s.backgroundColor,backgroundImage:s.backgroundImage,shadow:s.boxShadow,border:s.border,borderRadius:s.borderRadius,padding:s.padding,margin,transform:s.transform,opacity:s.opacity};
  });
}
function scenarios(width,theme){
 if(width===undefined&&theme===undefined)return [390,1440].flatMap(width=>['light','dark'].map(theme=>({width,theme})));
 const n=Number(width);assert.ok([390,1440].includes(n)&&['light','dark'].includes(theme),'Invalid or incomplete UI scenario');
 return [{width:n,theme}];
}
function canRecaptureGeometryOnly(r){return !r.geometryEqual&&r.imageCountEqual&&r.changedPixels===0&&r.elementCountEqual;}
module.exports={ROUTES,scope,addedRoutesFromNavigation,routeIsOpen,pixels,visualPixels,measureDOM,scenarios,canRecaptureGeometryOnly};
