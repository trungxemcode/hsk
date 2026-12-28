/* Lock Screen vocabulary core, Playwright UI (PC/mobile, light/dark), and SW push harness test. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require('playwright');
const { indexedDB, IDBKeyRange } = require('fake-indexeddb');
const Core = require('../src/modules/account/lockscreen-vocab-core.js');

async function testCoreUnit() {
  const words = vm.runInNewContext(fs.readFileSync('content/data/words.js', 'utf8') + '\nwords');
  const byHan = new Map();
  for (const w of words) if (!byHan.has(w.han)) byHan.set(w.han, w);

  assert.equal(Core.shortMeaning(byHan.get('制定')), 'lập ra, thiết lập');
  assert.equal(Core.shortMeaning(byHan.get('缩短')), 'thu hẹp, rút ngắn');
  assert.equal(Core.shortMeaning(byHan.get('有点儿')), 'hơi, có chút');
  assert.equal(Core.shortMeaning(byHan.get('并')), 'và, đồng thời');
  assert.equal(Core.shortMeaning(byHan.get('爱')), 'yêu');
  for (const sample of words.slice(0, 300)) {
    const s = Core.shortMeaning(sample);
    assert.ok(s.length <= 56, `shortMeaning too long for ${sample.han}: ${s}`);
    assert.ok(!s.includes('(') && !s.includes(')'), `parenthetical leaked for ${sample.han}: ${s}`);
  }

  // Test prefs normalization including toHour > fromHour rule.
  const norm = Core.normalizePrefs({ enabled: true, source: 'bad', level: '99', intervalMinutes: 999, fromHour: 20, toHour: 5 });
  assert.deepEqual(norm, { enabled: true, source: 'mixed', level: 'target', intervalMinutes: 30, fromHour: 20, toHour: 21 });

  // Build learned, new, and mixed decks.
  const hsk1 = words.filter(w => String(w.hsk) === '1');
  const records = {};
  for (const w of hsk1.slice(0, 10)) {
    const k = `${w.hsk}|${w.han}|${w.pin}`;
    records[k] = { status: 'known', reps: 2, ease: 2.5, interval: 3, due: Date.now() + 86400000 };
  }
  const learnedDeck = Core.buildCandidateDeck(words, records, { source: 'learned', level: '1' }, 5);
  assert.equal(learnedDeck.counts.learned, 10);
  assert.equal(learnedDeck.cards.length, 10);
  assert.ok(learnedDeck.cards.every(c => c.kind === 'learned'));

  const newDeck = Core.buildCandidateDeck(words, records, { source: 'new', level: '1' }, 5);
  assert.ok(newDeck.cards.length > 0);
  assert.ok(newDeck.cards.every(c => c.kind === 'new'));

  const mixedDeck = Core.buildCandidateDeck(words, records, { source: 'mixed', level: '1' }, 5);
  assert.equal(mixedDeck.cards[0].kind, 'learned');
  assert.equal(mixedDeck.cards[1].kind, 'new');

  // Non-repeating rotation across wrap-around.
  let state = { cards: learnedDeck.cards.slice(0, 4), cursor: 0, recentKeys: [], lastShownKey: '' };
  const seen = [];
  for (let i = 0; i < 12; i++) {
    const step = Core.pickNextCard(state);
    if (seen.length) assert.notEqual(step.card.key, seen[seen.length - 1], 'must not repeat consecutive card');
    seen.push(step.card.key);
    state = step.nextState;
  }
  console.log('PASS core unit: concise meanings, normalization, learned/new/mixed decks, non-repeating rotation');
}

async function testServiceWorkerPush() {
  const swCode = fs.readFileSync('offline-worker.js', 'utf8');
  const listeners = { push: [], notificationclick: [], message: [], install: [], activate: [], fetch: [] };
  const shown = [];
  const posted = [];
  const opened = [];

  // Seed IndexedDB before launching SW harness.
  const seededCards = [
    { key: '1|爱|ài', han: '爱', pin: 'ài', shortMean: 'yêu', hsk: '1', kind: 'learned' },
    { key: '1|杯子|bēizi', han: '杯子', pin: 'bēizi', shortMean: 'cốc', hsk: '1', kind: 'learned' },
    { key: '1|北京|Běijīng', han: '北京', pin: 'Běijīng', shortMean: 'Bắc Kinh', hsk: '1', kind: 'new' }
  ];
  await new Promise((resolve, reject) => {
    const req = indexedDB.open(Core.DB_NAME, Core.DB_VERSION);
    req.onupgradeneeded = () => req.result.createObjectStore(Core.STORE_NAME);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(Core.STORE_NAME, 'readwrite');
      tx.objectStore(Core.STORE_NAME).put({
        enabled: true,
        cards: seededCards,
        cursor: 0,
        recentKeys: [],
        lastShownKey: ''
      }, Core.STATE_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  });

  const selfObj = {
    location: new URL('https://example.com/hsk/OneSignalSDKWorker.js'),
    registration: {
      scope: 'https://example.com/hsk/',
      async showNotification(title, opts) { shown.push({ title, opts }); }
    },
    clients: {
      async matchAll() { return [{ url: 'https://example.com/hsk/app-hoc-hsk.html', focus: async () => {}, postMessage: msg => posted.push(msg) }]; },
      async openWindow(url) { opened.push(url); }
    },
    addEventListener(type, fn) { if (listeners[type]) listeners[type].push(fn); }
  };
  const ctx = vm.createContext({
    self: selfObj,
    indexedDB,
    IDBKeyRange,
    URL,
    Response,
    Headers,
    AbortController,
    TextDecoder,
    TextEncoder,
    crypto: globalThis.crypto,
    caches: { async open() { return { async match() { return null; }, async put() {} }; }, async keys() { return []; }, async delete() {} },
    fetch: async () => new Response('ok'),
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math
  });
  vm.runInContext(swCode, ctx);

  async function firePush(payload) {
    let stopped = false;
    let waitPromise = Promise.resolve();
    const ev = {
      data: { json: () => payload },
      stopImmediatePropagation() { stopped = true; },
      waitUntil(p) { waitPromise = p; }
    };
    for (const fn of listeners.push) fn(ev);
    await waitPromise;
    return stopped;
  }

  // Non-lock_vocab push must NOT be intercepted (left for OneSignal).
  const srsStopped = await firePush({ headings: { en: 'HSK · Đến giờ ôn từ' }, contents: { en: 'Mở app' } });
  assert.equal(srsStopped, false, 'SRS push must pass through to OneSignal');
  assert.equal(shown.length, 0);

  // Two consecutive lock_vocab pushes must intercept, replace single tag, and rotate without repeat.
  const lockStopped1 = await firePush({ custom: { a: { hsk_kind: 'lock_vocab', han: 'fallback', pin: 'fb', mean: 'fallback', hsk: '5' } } });
  const lockStopped2 = await firePush({ data: { hsk_kind: 'lock_vocab', han: 'fallback', pin: 'fb', mean: 'fallback', hsk: '5' } });
  assert.equal(lockStopped1, true);
  assert.equal(lockStopped2, true);
  assert.equal(shown.length, 2);
  assert.equal(shown[0].opts.tag, 'hsk-lockscreen-vocab');
  assert.equal(shown[1].opts.tag, 'hsk-lockscreen-vocab');
  assert.equal(shown[0].opts.renotify, false);
  assert.equal(shown[1].opts.renotify, false);
  assert.equal(shown[0].opts.silent, true);
  assert.notEqual(shown[0].title, shown[1].title, 'consecutive lock screen notifications must rotate');
  assert.ok(seededCards.some(c => shown[0].title.startsWith(c.han)), 'must serve personalized card from IndexedDB');
  assert.equal(posted.filter(m => m.type === 'HSK_LOCK_VOCAB_SHOWN').length, 2);

  // Clicking the notification focuses existing client and routes to the exact word.
  let clickStopped = false;
  let clickPromise = Promise.resolve();
  for (const fn of listeners.notificationclick) {
    fn({
      notification: { tag: 'hsk-lockscreen-vocab', data: shown[0].opts.data, close() {} },
      stopImmediatePropagation() { clickStopped = true; },
      waitUntil(p) { clickPromise = p; }
    });
  }
  await clickPromise;
  assert.equal(clickStopped, true);
  assert.equal(posted.filter(m => m.type === 'HSK_OPEN_LOCK_VOCAB').length, 1);
  console.log('PASS service worker push: single tag, silent renotify:false, IDB rotation, SRS passthrough, click route');
}

async function testBrowserUI() {
  const root = process.cwd();
  const server = http.createServer((req, res) => {
    const f = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' })[path.extname(f)] || 'application/octet-stream');
    res.end(fs.readFileSync(f));
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}) });
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  try {
    for (const cfg of [
      { width: 390, height: 844, isMobile: true, hasTouch: true, userAgent: ua, theme: 'light' },
      { width: 390, height: 844, isMobile: true, hasTouch: true, userAgent: ua, theme: 'dark' },
      { width: 1440, height: 900, isMobile: false, hasTouch: false, theme: 'light' },
      { width: 1440, height: 900, isMobile: false, hasTouch: false, theme: 'dark' }
    ]) {
      const page = await browser.newPage({
        viewport: { width: cfg.width, height: cfg.height },
        isMobile: cfg.isMobile,
        hasTouch: cfg.hasTouch,
        serviceWorkers: 'block',
        ...(cfg.userAgent ? { userAgent: cfg.userAgent } : {})
      });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(theme => {
        try { localStorage.setItem('hsk-theme-v1', theme); } catch (_) {}
        Object.defineProperty(navigator, 'standalone', { configurable: true, value: true });
        Object.defineProperty(window, 'PushManager', { configurable: true, value: function () {} });
        const subscription = {
          optedIn: false,
          id: null,
          addEventListener() {},
          async optIn() { this.optedIn = true; this.id = 'mock-lock-sub'; },
          async optOut() { this.optedIn = false; this.id = null; }
        };
        window.__lockPushMock = { tags: null, subscription, optOuts: 0 };
        const origOptOut = subscription.optOut.bind(subscription);
        subscription.optOut = async () => { window.__lockPushMock.optOuts++; return origOptOut(); };
        const sdk = {
          Notifications: { permission: false, async requestPermission() { this.permission = true; } },
          User: { PushSubscription: subscription, addTags(t) { window.__lockPushMock.tags = t; } },
          async init() {}
        };
        window.OneSignalDeferred = { push(cb) { Promise.resolve().then(() => cb(sdk)); } };
      }, cfg.theme);
      await page.route('https://**/*', r => r.abort());
      await page.route('**/account-config.json', r => r.fulfill({ contentType: 'application/json', body: '{"enabled":false}' }));
      await page.goto('http://127.0.0.1:' + server.address().port + '/app-hoc-hsk.html');
      await page.waitForFunction(() => window.HSKStudio && window.HSKLessons && window.HSKLockScreenVocabCore && document.getElementById('lockVocabEnable') && !document.getElementById('lockVocabEnable').disabled, { timeout: 25000 });
      await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, cfg.theme);

      // Must NOT be visible on home or profile.
      assert.equal(await page.locator('#lockVocabSettings').isVisible(), false, 'hidden on home');
      await page.evaluate(() => HSKStudio.navigate('profile'));
      assert.equal(await page.locator('#lockVocabSettings').isVisible(), false, 'hidden on profile');

      // Open account settings.
      await page.evaluate(() => HSKStudio.navigate('account'));
      assert.equal(await page.locator('#lockVocabSettings').isVisible(), true, 'visible on account');
      assert.equal(await page.locator('#lockVocabBody').isVisible(), false, 'collapsed by default');

      // Expand card.
      await page.locator('#lockVocabToggle').click();
      assert.equal(await page.locator('#lockVocabBody').isVisible(), true, 'body expands');
      assert.equal(await page.locator('#lockVocabToggle').getAttribute('aria-expanded'), 'true');

      // Check zero horizontal overflow.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      assert.equal(overflow, false, `horizontal overflow at ${cfg.width} ${cfg.theme}`);

      // Switch source/level/interval/hours and verify tags <= 9.
      await page.selectOption('#lockVocabSource', 'new');
      await page.selectOption('#lockVocabLevel', '1');
      await page.selectOption('#lockVocabInterval', '15');
      await page.selectOption('#lockVocabFrom', '7');
      await page.selectOption('#lockVocabTo', '21');

      // Enable Lock Screen vocab channel.
      await page.locator('#lockVocabEnable').click();
      await page.waitForFunction(() => window.__lockPushMock.tags?.hsk_lock_on === '1', { timeout: 10000 });
      const tags = await page.evaluate(() => window.__lockPushMock.tags);
      assert.ok(Object.keys(tags).length <= 9, `exceeds OneSignal 10-tag limit: ${JSON.stringify(tags)}`);
      assert.equal(tags.hsk_lock_on, '1');
      assert.equal(tags.hsk_lock_every, '15');
      assert.equal(tags.hsk_lock_from, '7');
      assert.equal(tags.hsk_lock_to, '21');
      assert.equal(tags.hsk_lock_level, '1');
      assert.equal(tags.hsk_push_on, '0', 'must not auto-enable SRS reminders');

      // Rotate preview and verify word changes.
      const firstTitle = await page.locator('#lockVocabPreviewTitle').innerText();
      await page.locator('#lockVocabNext').click();
      await page.waitForFunction(prev => document.getElementById('lockVocabPreviewTitle').innerText !== prev, firstTitle, { timeout: 5000 });
      assert.equal(await page.locator('#lockVocabPreviewMeta').innerText(), 'Vừa đổi từ');

      // Enable SRS reminder, disable Lock Screen vocab -> must NOT unsubscribe OneSignal.
      await page.locator('#pushEnable').evaluate(n => n.click());
      await page.waitForFunction(() => window.__lockPushMock.tags?.hsk_push_on === '1');
      await page.locator('#lockVocabDisable').click();
      await page.waitForFunction(() => window.__lockPushMock.tags?.hsk_lock_on === '0');
      assert.equal(await page.evaluate(() => window.__lockPushMock.optOuts), 0, 'SRS still on, must not opt out');

      // Disable SRS reminder -> now all 3 channels off, must optOut once.
      await page.locator('#pushDisable').evaluate(n => n.click());
      await page.waitForFunction(() => window.__lockPushMock.optOuts === 1);

      // Verify mixed & learned modes render pool info cleanly.
      await page.selectOption('#lockVocabSource', 'learned');
      await page.selectOption('#lockVocabSource', 'mixed');
      const poolText = await page.locator('#lockVocabPoolInfo').innerText();
      assert.match(poolText, /Kho từ phù hợp:/);

      assert.deepEqual(errors, [], `page errors at ${cfg.width} ${cfg.theme}: ${errors.join('; ')}`);
      await page.close();
      console.log(`PASS browser UI ${cfg.width}x${cfg.height} ${cfg.theme}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

(async () => {
  await testCoreUnit();
  await testServiceWorkerPush();
  await testBrowserUI();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
