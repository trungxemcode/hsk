/* Regression test: app-wide spacing, box rhythm, disclosure chevrons & text alignment. */
const {chromium}=require('playwright'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');

(async()=>{
  const root=process.cwd();
  const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
  const server=http.createServer((req,res)=>{
    const f=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);
    if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end();}
    res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');
    res.end(fs.readFileSync(f));
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await chromium.launch({headless:true,...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
  const base='http://127.0.0.1:'+server.address().port+'/app-hoc-hsk.html';
  const routes16=['home','lessons','practice','learn','quiz','srs','mistakes','compare','notebook','match-game','sentence-game','exam','translator','account','profile','about'];

  try{
    for(const width of [390,1440]){
      const mobile=width<721;
      const page=await browser.newPage({viewport:{width,height:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('https://**/*',r=>r.abort());
      await page.route('**/account-config.json',r=>r.fulfill({contentType:'application/json',body:'{"enabled":false}'}));
      await page.goto(base,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.HSKStudio&&window.HSKLessons&&window.HSKPracticeSelection&&window.HSKNotebook,{timeout:25000});

      const nav=async r=>{await page.evaluate(x=>HSKStudio.navigate(x),r);await page.waitForTimeout(160);};

      // Zero horizontal overflow across all 16 authorized routes in light & dark
      for(const theme of ['light','dark']){
        await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
        for(const route of routes16){
          await nav(route);
          const ov=await page.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:window.innerWidth}));
          assert.ok(ov.sw<=ov.iw+1,`Horizontal overflow ${width} ${theme} ${route}: ${ov.sw}>${ov.iw}`);
        }
      }
      await page.evaluate(()=>document.documentElement.dataset.theme='light');

      // 1. Mobile disclosure chevrons (no mask clipping, border chevron visible)
      if(mobile){
        for(const [route,sel] of [
          ['practice','#coachDisclosure > summary'],
          ['account','#mobileAccountAuth > summary'],
          ['profile','#mobileAccountStats > summary']
        ]){
          await nav(route);
          const info=await page.locator(sel).evaluate(el=>{
            const ps=getComputedStyle(el,'::after');
            return {mask:ps.maskImage||ps.webkitMaskImage,bg:ps.backgroundColor,w:parseFloat(ps.width),h:parseFloat(ps.height),br:parseFloat(ps.borderRightWidth),bb:parseFloat(ps.borderBottomWidth),transform:ps.transform};
          });
          assert.equal(info.mask,'none',`${route} chevron mask should be none: ${JSON.stringify(info)}`);
          assert.ok(info.w>=7&&info.h>=7&&info.br>=1&&info.bb>=1,`${route} chevron geometry: ${JSON.stringify(info)}`);
          assert.notEqual(info.transform,'none',`${route} chevron should be rotated: ${JSON.stringify(info)}`);
        }
      }

      // 2. Desktop .field-row vertical center alignment
      if(!mobile){
        for(const route of ['quiz','srs','mistakes','compare']){
          await nav(route);
          const spreads=await page.evaluate(r=>{
            const map={quiz:'#quizPanel',srs:'#srsPanel',mistakes:'#mistakesPanel',compare:'#comparePanel'};
            const root=document.querySelector(map[r]);
            return [...root.querySelectorAll('.field-row')].filter(fr=>fr.checkVisibility()).map(fr=>{
              const kids=[...fr.children].filter(k=>k.checkVisibility()&&k.getBoundingClientRect().height>0);
              if(kids.length<2)return 0;
              const cys=kids.map(k=>{const b=k.getBoundingClientRect();return b.top+b.height/2;});
              return Math.max(...cys)-Math.min(...cys);
            });
          },route);
          for(const s of spreads)assert.ok(s<=3,`${route} desktop .field-row centerY spread too large: ${s}px`);
        }
      }

      // 3. match-game & sentence-game intro gap + match-game 3-column row alignment
      for(const route of ['match-game','sentence-game']){
        await nav(route);
        const g=await page.evaluate(r=>{
          const panel=document.getElementById(r==='match-game'?'matchGamePanel':'sentenceGamePanel');
          const intro=panel.querySelector('.pg-intro').getBoundingClientRect();
          const content=panel.querySelector('.pg-content').getBoundingClientRect();
          return content.top-intro.bottom;
        },route);
        assert.ok(g>=10,`${route} ${width}pg-intro->pg-content gap too small: ${g}`);
      }
      await nav('match-game');
      const rows=await page.evaluate(()=>{
        const cols=[...document.querySelectorAll('#matchGamePanel .pg-match-column')];
        if(cols.length!==3)return {ok:false,cols:cols.length};
        const tiles=cols.map(c=>[...c.querySelectorAll('.pg-match-tile')]);
        const n=Math.min(...tiles.map(t=>t.length));
        const diffs=[];
        for(let i=0;i<n;i++){
          const tops=tiles.map(t=>t[i].getBoundingClientRect().top);
          const hs=tiles.map(t=>t[i].getBoundingClientRect().height);
          diffs.push({i,topSpread:Math.max(...tops)-Math.min(...tops),hSpread:Math.max(...hs)-Math.min(...hs)});
        }
        return {ok:true,n,diffs};
      });
      assert.ok(rows.ok&&rows.n>0,'match-game columns rendered');
      for(const d of rows.diffs){
        assert.ok(d.topSpread<=2&&d.hSpread<=2,`match-game ${width} row ${d.i} misaligned: ${JSON.stringify(d)}`);
      }

      // 4. practice 4-box gaps & mobile Study4 subtitle visible
      await nav('practice');
      const prac=await page.evaluate(()=>{
        const cards=[
          document.querySelector('#practiceModeDisclosure'),
          document.querySelector('#reviewModeDisclosure'),
          document.querySelector('#practiceStudy4Entry'),
          document.querySelector('#coachDisclosure')
        ].filter(Boolean);
        const gaps=cards.slice(1).map((c,i)=>Math.round(c.getBoundingClientRect().top-cards[i].getBoundingClientRect().bottom));
        const sub=document.querySelector('#practiceStudy4Entry .ps-copy small');
        return {gaps,subVisible:sub?sub.checkVisibility():false};
      });
      assert.ok(prac.subVisible,`practice ${width} Study4 subtitle must be visible`);
      assert.ok(prac.gaps.length===3&&prac.gaps.every(g=>Math.abs(g-12)<=2),`practice ${width} gaps should be ~12px: ${JSON.stringify(prac.gaps)}`);

      // 5. about centered stat labels
      await nav('about');
      const aboutInfo=await page.evaluate(()=>{
        const d=document.querySelector('#aboutPanel .mobile-home-stats');
        if(d)d.open=true;
        const cells=[...document.querySelectorAll('#aboutPanel .stats-stack > div')].filter(c=>c.checkVisibility());
        return cells.map(c=>{
          const cr=c.getBoundingClientRect(),lr=c.querySelector('small')?.getBoundingClientRect();
          return lr?Math.abs((lr.left+lr.width/2)-(cr.left+cr.width/2)):0;
        });
      });
      for(const dx of aboutInfo)assert.ok(dx<=2,`about ${width} stat label not centered: dx=${dx}`);

      // 6. translator status gap & mobile 3-column segmented tabs
      await nav('translator');
      const tr=await page.evaluate(()=>{
        const f=document.getElementById('translationForm').getBoundingClientRect();
        const s=document.getElementById('translationStatus').getBoundingClientRect();
        const tabs=document.querySelector('#translatorPanel > .studio-search-tabs');
        const cols=tabs?getComputedStyle(tabs).gridTemplateColumns.split(' ').filter(Boolean).length:0;
        return {gap:s.top-f.bottom,cols};
      });
      assert.ok(tr.gap>=10,`translator ${width} #translationStatus gap too small: ${tr.gap}`);
      if(mobile)assert.equal(tr.cols,3,`translator mobile tabs should be 3-column segmented control, got ${tr.cols}`);

      // 7. notebook desktop width, factory summary alignment, mobile row alignment
      await nav('notebook');
      await page.evaluate(()=>HSKNotebook.importRows([{han:'准备',mean:'chuẩn bị',pin:'zhǔn bèi',example:'我准备好了。'}],'LayoutTest'));
      await page.waitForTimeout(150);
      const nb=await page.evaluate(isMob=>{
        const p=document.getElementById('notebookPanel').getBoundingClientRect();
        const sum=document.querySelector('#notebookFactory summary');
        const row=document.querySelector('#notebookPanel .dictionary-row-summary');
        let rowInfo=null;
        if(row&&isMob){
          const han=row.querySelector('.dictionary-row-han').getBoundingClientRect();
          const pin=row.querySelector('.dictionary-row-pinyin').getBoundingClientRect();
          const sr=row.getBoundingClientRect();
          rowInfo={pinRightOfHan:pin.left>=han.right-2,pinTopDelta:Math.abs((han.top+han.height/2)-(pin.top+pin.height/2)),rowW:sr.width};
        }
        return {w:p.width,sumDisplay:sum?getComputedStyle(sum).display:null,rowInfo};
      },mobile);
      if(!mobile){
        assert.ok(nb.w>=1080,`notebook desktop width should match other panels: ${nb.w}`);
        assert.equal(nb.sumDisplay,'flex',`notebookFactory summary should be flex: ${nb.sumDisplay}`);
      }else if(nb.rowInfo){
        assert.ok(nb.rowInfo.pinRightOfHan&&nb.rowInfo.pinTopDelta<=12,`notebook mobile row misaligned: ${JSON.stringify(nb.rowInfo)}`);
      }

      // 8. learn tool-card full width on mobile & select full width on desktop
      await nav('learn');
      const lrn=await page.evaluate(()=>{
        const lp=document.getElementById('learnPanel').getBoundingClientRect();
        const mf=document.getElementById('masteryFilter');
        const tc=mf.closest('.tool-card').getBoundingClientRect();
        return {lpW:lp.width,tcW:tc.width,mfW:mf.getBoundingClientRect().width,tcPad:parseFloat(getComputedStyle(mf.closest('.tool-card')).paddingLeft)+parseFloat(getComputedStyle(mf.closest('.tool-card')).paddingRight)};
      });
      if(mobile)assert.ok(Math.abs(lrn.tcW-lrn.lpW)<=2,`learn mobile tool-card should span full panel width: ${JSON.stringify(lrn)}`);
      else assert.ok(lrn.mfW>=lrn.tcW-lrn.tcPad-6,`learn desktop #masteryFilter should span inner card width: ${JSON.stringify(lrn)}`);

      // 9. lessons desktop width
      if(!mobile){
        await nav('lessons');
        const lw=await page.locator('#lessonsPanel').evaluate(el=>el.getBoundingClientRect().width);
        assert.ok(lw>=1110,`lessons desktop width should match other panels: ${lw}`);
      }

      // 10. mistakes #adaptiveAnalysis row top spread (multi-column desktop)
      if(!mobile){
        await nav('mistakes');
        const adSpread=await page.evaluate(()=>{
          const kids=[...document.querySelectorAll('#adaptiveAnalysis > *')].filter(c=>c.checkVisibility());
          if(kids.length<2)return 0;
          const tops=kids.map(k=>k.getBoundingClientRect().top);
          return Math.max(...tops)-Math.min(...tops);
        });
        assert.ok(adSpread<=2,`mistakes ${width} #adaptiveAnalysis top spread: ${adSpread}`);
      }

      // 11. exam desktop .exam-type-meta right-aligned single-line
      if(!mobile){
        await nav('exam');
        await page.locator('#examLevel').selectOption('5');
        await page.waitForTimeout(100);
        const metaInfo=await page.evaluate(()=>[...document.querySelectorAll('#examPractice .exam-type-meta')].filter(m=>m.checkVisibility()).slice(0,4).map(m=>({ta:getComputedStyle(m).textAlign,ws:getComputedStyle(m).whiteSpace,h:m.getBoundingClientRect().height})));
        for(const m of metaInfo){
          assert.equal(m.ta,'right',`exam desktop meta textAlign: ${JSON.stringify(m)}`);
          assert.equal(m.ws,'nowrap',`exam desktop meta whiteSpace: ${JSON.stringify(m)}`);
        }
      }

      assert.deepEqual(errors,[],`JS errors at ${width}px`);
      console.log(`PASS layout spacing & alignment ${width}px`);
      await page.close();
    }
  }finally{
    await browser.close();
    server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
