const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const root = process.cwd();
  const mime = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.woff2': 'font/woff2'
  };
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {})
  });
  const errors = [];

  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}/app-hoc-hsk.html`;

    for (const width of [1440, 390]) {
      for (const theme of ['light', 'dark']) {
        const context = await browser.newContext({
          viewport: { width, height: 844 },
          reducedMotion: 'no-preference',
          serviceWorkers: 'block'
        });
        const page = await context.newPage();
        page.on('pageerror', (e) => errors.push(`${width}/${theme}: ${e.message}`));
        await page.route('https://**/*', (r) => r.abort());
        await page.route('**/account-config.json', (r) =>
          r.fulfill({ contentType: 'application/json', body: '{"enabled":false}' })
        );
        await page.addInitScript((t) => {
          localStorage.setItem('hsk-theme-v1', t);
        }, theme);

        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => Boolean(window.HSKStudio && window.HSKLessons && document.body.dataset.studioHub === 'home'), undefined, {
          timeout: 60000
        });
        await page.waitForTimeout(150);

        // 1. iOS motion tokens & resting transforms
        const tokens = await page.evaluate(() => {
          const rootStyle = getComputedStyle(document.documentElement);
          const heroBtn = document.querySelector('.hero-button');
          const sidebar = document.querySelector('.sidebar');
          const topbar = document.querySelector('.topbar');
          return {
            spring: rootStyle.getPropertyValue('--ios-spring').trim(),
            pressDur: rootStyle.getPropertyValue('--ios-press-dur').trim(),
            releaseDur: rootStyle.getPropertyValue('--ios-release-dur').trim(),
            heroTransform: heroBtn ? getComputedStyle(heroBtn).transform : null,
            heroTransition: heroBtn ? getComputedStyle(heroBtn).transitionTimingFunction : null,
            sidebarFilter: sidebar ? getComputedStyle(sidebar).backdropFilter || getComputedStyle(sidebar).webkitBackdropFilter : '',
            topbarFilter: topbar ? getComputedStyle(topbar).backdropFilter || getComputedStyle(topbar).webkitBackdropFilter : ''
          };
        });

        assert.equal(tokens.spring, 'cubic-bezier(.32,.72,0,1)');
        assert.equal(tokens.pressDur, '110ms');
        assert.equal(tokens.releaseDur, '200ms');
        assert.equal(tokens.heroTransform, 'none');
        assert.ok(tokens.heroTransition.includes('cubic-bezier(0.32, 0.72, 0, 1)'), `Expected iOS spring timing, got ${tokens.heroTransition}`);

        if (width >= 721) {
          assert.ok(tokens.sidebarFilter.includes('blur('), `Expected PC sidebar backdrop blur, got ${tokens.sidebarFilter}`);
          assert.ok(tokens.topbarFilter.includes('blur('), `Expected PC topbar backdrop blur, got ${tokens.topbarFilter}`);
        }

        // 2. Tactile press scale during active pointer hold
        const pressTarget = width >= 721 ? '.hero-button' : '#mobileDock [data-studio-go="practice"]';
        const box = await page.locator(pressTarget).boundingBox();
        assert.ok(box && box.width > 0 && box.height > 0, `Target ${pressTarget} must be visible`);
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(60);
        const pressedTransform = await page.locator(pressTarget).evaluate((el) => getComputedStyle(el).transform);
        await page.mouse.up();
        assert.ok(pressedTransform && pressedTransform !== 'none', `Expected active scale transform on ${pressTarget}, got ${pressedTransform}`);
        const scaleMatch = pressedTransform.match(/matrix\(([^,]+)/);
        assert.ok(scaleMatch && Number(scaleMatch[1]) < 1, `Expected active scale < 1 on ${pressTarget}, got ${pressedTransform}`);

        // Wait for spring release back to rest
        await page.waitForTimeout(320);
        const releasedTransform = await page.locator(pressTarget).evaluate((el) => getComputedStyle(el).transform);
        assert.equal(releasedTransform, 'none', `Expected released transform to settle to none, got ${releasedTransform}`);

        // 3. Directional route transitions (push, lateral, pop) + no horizontal overflow
        const captureTransition = async (targetRoute) => {
          return page.evaluate((nextRoute) => {
            window.HSKStudio.navigate(nextRoute);
            const ws = document.querySelector('main.workspace');
            const anim = ws.getAnimations({ subtree: true }).find((a) => a.id === 'ios-scene-transition');
            if (!anim || !anim.effect) return null;
            const kf = anim.effect.getKeyframes();
            const timing = anim.effect.getTiming();
            return {
              firstClip: kf[0]?.clipPath || '',
              lastClip: kf.at(-1)?.clipPath || '',
              panelBounds: (() => {const r=anim.effect.target.getBoundingClientRect(); return [r.x,r.y,r.width,r.height];})(),
              settledBounds: (() => {const t=anim.currentTime; anim.currentTime=timing.duration; const r=anim.effect.target.getBoundingClientRect(); anim.currentTime=t; return [r.x,r.y,r.width,r.height];})(),
              duration: timing.duration,
              easing: timing.easing
            };
          }, targetRoute);
        };

        await page.evaluate(() => window.HSKStudio.navigate('home'));
        await page.waitForTimeout(60);
        const push = await captureTransition('profile');
        assert.ok(push, 'Expected push transition on home -> profile');
        assert.ok(push.firstClip.includes('16px'), `Expected 16px left-edge push reveal, got ${push.firstClip}`);
        assert.equal(push.easing, 'cubic-bezier(0.32, 0.72, 0, 1)');
        assert.deepEqual(push.panelBounds, push.settledBounds, 'push preserves live panel geometry');

        await page.evaluate(() => window.HSKStudio.navigate('lessons'));
        await page.waitForTimeout(60);
        const lateral = await captureTransition('practice');
        assert.ok(lateral, 'Expected lateral transition on lessons -> practice');
        assert.deepEqual(lateral.panelBounds, lateral.settledBounds, 'lateral preserves live panel geometry');
        assert.ok(lateral.firstClip.includes('8px'), `Expected 8px top-edge lateral reveal, got ${lateral.firstClip}`);

        const deeperPush = await captureTransition('learn');
        assert.ok(deeperPush && deeperPush.firstClip.includes('16px'), 'Expected push on practice -> learn');

        const pop = await captureTransition('practice');
        assert.ok(pop, 'Expected pop transition on learn -> practice');
        assert.deepEqual(pop.panelBounds, pop.settledBounds, 'pop preserves live panel geometry');
        assert.ok(pop.firstClip.includes('14px'), `Expected -14px pop start, got ${pop.firstClip}`);

        for (const r of ['home', 'lessons', 'practice', 'search', 'learn', 'account', 'profile']) {
          await page.evaluate((route) => window.HSKStudio.navigate(route), r);
          await page.waitForTimeout(40);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
          assert.equal(overflow, false, `Unexpected horizontal overflow on ${r} at ${width}/${theme}`);
        }

        await context.close();
      }
    }

    // 4. Reduced motion disables route transition animations
    const reducedContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block'
    });
    const reducedPage = await reducedContext.newPage();
    await reducedPage.route('https://**/*', (r) => r.abort());
    await reducedPage.route('**/account-config.json', (r) =>
      r.fulfill({ contentType: 'application/json', body: '{"enabled":false}' })
    );
    await reducedPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await reducedPage.waitForFunction(() => Boolean(window.HSKStudio && window.HSKLessons));
    const hasAnim = await reducedPage.evaluate(() => {
      window.HSKStudio.navigate('lessons');
      return document
        .querySelector('main.workspace')
        .getAnimations({ subtree: true })
        .some((a) => a.id === 'studio-route-transition' || a.id === 'ios-scene-transition');
    });
    assert.equal(hasAnim, false, 'prefers-reduced-motion: reduce must skip route and scene transitions');
    await reducedContext.close();

    assert.deepEqual(errors, [], `Page errors: ${errors.join('; ')}`);
    console.log('PASS check-ios-motion-ui (PC + Mobile, light + dark, press + directional transitions + reduced motion)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
