const { chromium } = require('playwright');
const { PNG } = require('pngjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

(async () => {
  const root = process.cwd();
  const mime = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.woff2': 'font/woff2'
  };
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://local').pathname));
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

  const checkContrast = async (page, label) => {
    const failures = await page.evaluate(() => {
      const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
      const blend = (f, b) => f.slice(0, 3).map((v, i) => v * (f[3] ?? 1) + b[i] * (1 - (f[3] ?? 1)));
      const lum = (c) => c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      const out = [];
      const rootEl = document.getElementById('srsPanel');
      if (!rootEl) return out;
      for (const el of rootEl.querySelectorAll('*')) {
        if (!el.getClientRects().length || getComputedStyle(el).visibility === 'hidden' || !Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim()) || el.closest('button:disabled,[aria-hidden=true]')) continue;
        const chain = [];
        for (let n = el; n; n = n.parentElement) chain.unshift(n);
        let bg = [255, 255, 255];
        for (const n of chain) bg = blend(rgb(getComputedStyle(n).backgroundColor), bg);
        const st = getComputedStyle(el);
        const fg = blend(rgb(st.color), bg);
        const ratio = (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05);
        const size = parseFloat(st.fontSize);
        const minimum = size >= 24 || (size >= 18.66 && Number(st.fontWeight) >= 700) ? 3 : 4.5;
        if (ratio < minimum) out.push({ sel: el.tagName + '.' + el.className, text: el.textContent.trim().slice(0, 40), ratio: +ratio.toFixed(2), minimum, color: st.color, bg });
      }
      return out;
    });
    assert.deepEqual(failures, [], `Contrast failure on ${label}: ${JSON.stringify(failures)}`);
  };

  const assertPaintedAboveBackdrop = async (page, selector, label, savePath = null) => {
    const buf = await page.screenshot(savePath ? { path: savePath } : undefined);
    const img = PNG.sync.read(buf);
    const box = await page.locator(selector).boundingBox();
    assert.ok(box && box.width > 20 && box.height > 20, `${label}: missing visible box for ${selector}`);
    const x0 = Math.max(0, Math.floor(box.x + 8));
    const x1 = Math.min(img.width - 1, Math.floor(box.x + box.width - 8));
    const y0 = Math.max(0, Math.floor(box.y + 8));
    const y1 = Math.min(img.height - 1, Math.floor(box.y + box.height - 8));
    const bg = await page.evaluate(() => {
      const m = getComputedStyle(document.querySelector('.mobile-fixed-action-backdrop') || document.body).backgroundColor.match(/[\d.]+/g);
      return m ? m.slice(0, 3).map(Number) : [255, 255, 255];
    });
    let nonBg = 0;
    let total = 0;
    for (let y = y0; y <= y1; y += 3) {
      for (let x = x0; x <= x1; x += 6) {
        const idx = (y * img.width + x) * 4;
        const dr = Math.abs(img.data[idx] - bg[0]);
        const dg = Math.abs(img.data[idx + 1] - bg[1]);
        const db = Math.abs(img.data[idx + 2] - bg[2]);
        total++;
        if (dr + dg + db > 40) nonBg++;
      }
    }
    assert.ok(total > 0 && nonBg / total > 0.35, `${label}: ${selector} appears occluded by backdrop (only ${nonBg}/${total} non-bg pixels)`);
  };

  try {
    for (const width of [320, 390, 1440]) {
      const mobile = width < 721;
      for (const theme of ['light', 'dark']) {
        const page = await browser.newPage({
          viewport: { width, height: width === 1440 ? 900 : 844 },
          isMobile: mobile,
          hasTouch: mobile,
          serviceWorkers: 'block'
        });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.route('https://**/*', (r) => r.abort());
        await page.route('**/account-config.json', (r) => r.fulfill({ contentType: 'application/json', body: '{"enabled":false}' }));
        await page.goto(`http://127.0.0.1:${server.address().port}/app-hoc-hsk.html`);
        await page.waitForFunction(() => window.HSKStudio && window.HSKMobileUX && window.HSKLessons && window.HSKSrsMethodsCore);

        await page.evaluate((t) => {
          document.documentElement.dataset.theme = t;
          document.querySelector('[data-filter="3"]')?.click();
          HSKStudio.navigate('srs');
        }, theme);
        await page.waitForTimeout(180);

        // Pre-session checks
        assert.equal(await page.locator('#srsMethodPicker .srs-method-chip').count(), 6);
        assert.equal(await page.locator('#srsRatings').isVisible(), false, 'ratings must be hidden pre-session');
        assert.equal(await page.locator('#srsPanel').evaluate((el) => el.scrollWidth > el.clientWidth + 2), false, `pre-session overflow ${width} ${theme}`);
        if (theme === 'dark') await checkContrast(page, `srs-pre-${width}`);

        // Seed 5 due HSK 3 words with examples
        await page.evaluate(() => {
          const picked = [];
          const seenMean = new Set();
          for (const w of words) {
            if (Number(w.hsk) !== 3) continue;
            if (!w.practice?.examples?.some((e) => e.cn && e.cn.includes(w.han) && e.vi && e.cn.length >= 5 && e.cn.length <= 20)) continue;
            const m = (w.mean || '').split(/[；;]/)[0].trim().toLowerCase();
            if (!m || seenMean.has(m)) continue;
            seenMean.add(m);
            picked.push(w);
            if (picked.length === 5) break;
          }
          window.__srsTestWords = picked;
          const recs = JSON.parse(localStorage.getItem('hsk-flashcards-progress-v1') || '{}');
          for (const w of picked) {
            recs[HSKLessons.key(w)] = { ease: 2.5, interval: 0, reps: 0, lapses: 0, due: Date.now() - 60000, status: 'unknown' };
          }
          localStorage.setItem('hsk-flashcards-progress-v1', JSON.stringify(recs));
        });
        await page.reload();
        await page.waitForFunction(() => window.HSKStudio && window.HSKMobileUX && window.HSKLessons && window.HSKSrsMethodsCore);
        await page.evaluate((t) => {
          document.documentElement.dataset.theme = t;
          HSKStudio.navigate('srs');
        }, theme);
        await page.waitForTimeout(180);

        // Start session in cloze_mcq
        await page.locator('#srsMethodButtons [data-srs-method="cloze_mcq"]').click();
        await page.evaluate(() => {
          const picked = [];
          const seenMean = new Set();
          for (const w of words) {
            if (Number(w.hsk) !== 3) continue;
            if (!w.practice?.examples?.some((e) => e.cn && e.cn.includes(w.han) && e.vi && e.cn.length >= 5 && e.cn.length <= 20)) continue;
            const m = (w.mean || '').split(/[；;]/)[0].trim().toLowerCase();
            if (!m || seenMean.has(m)) continue;
            seenMean.add(m);
            picked.push(w);
            if (picked.length === 5) break;
          }
          window.__srsTestWords = picked;
          HSKLessons.srs(picked);
        });
        await page.waitForTimeout(200);

        // Critical IMG_4859.png regression checks on mobile & desktop
        await page.waitForFunction(() => { const el = document.getElementById('hskLoadingScreen'); return !el || el.hidden; });
        assert.equal(await page.locator('#srsRatings').isVisible(), false, `ratings must be hidden before reveal (${width} ${theme})`);
        assert.equal(await page.locator('#srsReveal').isVisible(), true, `reveal must be visible (${width} ${theme})`);
        const hitReveal = await page.evaluate(() => {
          const btn = document.getElementById('srsReveal');
          if (!document.body.classList.contains('mobile-focus')) btn.scrollIntoView({ behavior: 'instant', block: 'center' });
          const r = btn.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!top && (top === btn || btn.contains(top));
        });
        assert.equal(hitReveal, true, `srsReveal must NOT be occluded by backdrop (${width} ${theme})`);

        const noOverlap = await page.evaluate(() => {
          const tag = document.getElementById('srsLevel').getBoundingClientRect();
          const dates = document.getElementById('memoryWordDates').getBoundingClientRect();
          return tag.bottom <= dates.top + 1 || tag.right <= dates.left + 1 || dates.right <= tag.left + 1;
        });
        assert.equal(noOverlap, true, `srsLevel must not overlap memoryWordDates (${width} ${theme})`);

        assert.equal(await page.locator('.srs-mcq-options button').count(), 4);
        assert.equal(await page.locator('.workspace').evaluate((n) => n.scrollWidth > n.clientWidth + 2), false, `cloze overflow ${width} ${theme}`);
        if (theme === 'dark') await checkContrast(page, `srs-cloze-${width}`);

        if (width === 390) {
          await assertPaintedAboveBackdrop(page, '#srsReveal', `srs-reveal-${width}-${theme}`, theme === 'light' ? '/tmp/srs-390-light-cloze.png' : null);
        }

        // Answer cloze MCQ and check reveal + suggested rating
        await page.locator('.srs-mcq-options button').first().click();
        assert.equal(await page.locator('#srsAnswer').isVisible(), true);
        assert.equal(await page.locator('#srsRatings').isVisible(), true);
        assert.equal(await page.locator('#srsRatings [data-suggested="true"]').count(), 1);
        if (theme === 'dark') await checkContrast(page, `srs-cloze-revealed-${width}`);

        // Switch mid-session to vocab_mcq (preserve session progress!)
        await page.locator('#srsActiveMethodSelect').selectOption('vocab_mcq');
        await page.waitForTimeout(100);
        assert.equal(await page.locator('#srsRatings').isVisible(), false);
        assert.equal(await page.locator('.srs-mcq-options button').count(), 4);
        await page.locator('#srsReveal').click();
        assert.equal(await page.locator('#srsRatings').isVisible(), true);
        await page.locator('#srsRatings [data-rating="good"]').click();

        // Now test match_pairs batch round with 4 remaining words (only on 390/1440 light to keep fast, also 320)
        await page.locator('#srsActiveMethodSelect').selectOption('match_pairs');
        await page.waitForTimeout(120);
        const leftCount = await page.locator('.srs-match-tile.is-han').count();
        assert.ok(leftCount >= 2 && leftCount <= 4);
        if (theme === 'dark') await checkContrast(page, `srs-match-${width}`);
        const matchBoxes = () => page.locator('.srs-match-tile').evaluateAll(tiles =>
          tiles.map(tile => [tile.offsetLeft, tile.offsetTop, tile.offsetWidth, tile.offsetHeight]));
        const initialBoxes = await matchBoxes();
        for (let i = 0; i < leftCount; i++) {
          const [, y, w, h] = initialBoxes[i];
          const [, ry, rw, rh] = initialBoxes[i + leftCount];
          assert.ok(Math.abs(w - rw) <= 1 && h === rh && y === ry, 'matching tiles must align');
        }
        assert.equal(await page.locator('.srs-match-pin:visible').count(), 0);
        // Deliberately pick one wrong pair if possible (different matchId)
        const wrongPicked = await page.evaluate(() => {
          const lefts = [...document.querySelectorAll('.srs-match-tile.is-han')];
          const rights = [...document.querySelectorAll('.srs-match-tile.is-mean')];
          const l = lefts[0];
          const r = rights.find((x) => x.dataset.matchId !== l.dataset.matchId);
          if (!r) return false;
          // Tap RIGHT first then LEFT to verify bidirectional matching!
          r.click();
          l.click();
          return true;
        });
        assert.equal(wrongPicked, true);
        await page.waitForTimeout(60);
        assert.deepEqual(await matchBoxes(), initialBoxes, 'wrong answer shifted tiles');
        // Match all pairs correctly
        await page.evaluate(() => {
          const lefts = [...document.querySelectorAll('.srs-match-tile.is-han')];
          const rights = [...document.querySelectorAll('.srs-match-tile.is-mean')];
          for (const l of lefts) {
            const r = rights.find((x) => x.dataset.matchId === l.dataset.matchId);
            l.click();
            r.click();
          }
        });
        await page.waitForTimeout(120);
        assert.deepEqual(await matchBoxes(), initialBoxes, 'revealing pinyin shifted tiles');
        assert.ok(await page.locator('.srs-match-pin:visible').count() > 0);
        assert.equal(await page.locator('#srsBatchNext').isVisible(), true);
        assert.equal(await page.locator('#srsRatings').isVisible(), false);
        assert.ok(await page.locator('.srs-batch-row').count() >= 2);
        // Wrong pair should suggest 'hard' (1 error)
        assert.ok(await page.locator('.srs-batch-row .srs-batch-rate[data-batch-rating="hard"][aria-pressed="true"]').count() >= 1);
        const hitBatchNext = await page.evaluate(() => {
          const btn = document.getElementById('srsBatchNext');
          if (!document.body.classList.contains('mobile-focus')) btn.scrollIntoView({ block: 'center' });
          const r = btn.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!top && (top === btn || btn.contains(top));
        });
        assert.equal(hitBatchNext, true, `srsBatchNext must be clickable and unoccluded (${width} ${theme})`);
        if (theme === 'dark') await checkContrast(page, `srs-match-summary-${width}`);
        if (width === 390) {
          await assertPaintedAboveBackdrop(page, '#srsBatchNext', `srs-batch-next-${width}-${theme}`, theme === 'light' ? '/tmp/srs-390-light-batch.png' : null);
        }
        await page.locator('#srsBatchNext').click();
        await page.waitForTimeout(120);

        // Now test single-word match_pairs companion padding does NOT write companion words to progress
        if (width === 390 && theme === 'light') {
          await page.evaluate(() => {
            const single = window.__srsTestWords[0];
            HSKLessons.mark(single, 'unknown');
            HSKLessons.srs([single]);
          });
          await page.waitForTimeout(120);
          const beforeKeys = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('hsk-flashcards-progress-v1') || '{}')));
          assert.equal(await page.locator('.srs-match-tile.is-han').count(), 4);
          await page.locator('#srsReveal').click();
          assert.equal(await page.locator('#srsRatings').isVisible(), true);
          await page.locator('#srsRatings [data-rating="good"]').click();
          const afterKeys = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('hsk-flashcards-progress-v1') || '{}')));
          assert.deepEqual(afterKeys.sort(), beforeKeys.sort(), 'companion padding words must NOT be written into SRS storage');

          // Test sentence_order
          await page.evaluate(() => {
            const w = window.__srsTestWords[0];
            HSKLessons.mark(w, 'unknown');
            HSKLessons.srs([w]);
          });
          await page.locator('#srsActiveMethodSelect').selectOption('sentence_order');
          await page.waitForTimeout(100);
          assert.ok(await page.locator('.srs-sentence-bank .srs-word-tile').count() >= 3);
          await page.locator('.srs-sentence-bank .srs-word-tile').first().click();
          assert.equal(await page.locator('.srs-sentence-slots .srs-word-tile.is-placed').count(), 1);
          await page.locator('.srs-sentence-slots .srs-word-tile.is-placed').first().click();
          assert.equal(await page.locator('.srs-sentence-slots .srs-word-tile.is-placed').count(), 0);
          await page.locator('#srsReveal').click();
          assert.equal(await page.locator('#srsRatings').isVisible(), true);
          await page.locator('#srsRatings [data-rating="again"]').click();

          // Test recall mode + Enter reveal
          await page.evaluate(() => {
            const w = window.__srsTestWords[0];
            HSKLessons.mark(w, 'unknown');
            HSKLessons.srs([w]);
          });
          await page.locator('#srsActiveMethodSelect').selectOption('recall');
          await page.waitForTimeout(100);
          assert.equal(await page.locator('#memoryRecall').isVisible(), true);
          const targetHan = await page.evaluate(() => window.__srsTestWords[0].han);
          await page.locator('#memoryRecall').fill(targetHan);
          await page.locator('#memoryRecall').press('Enter');
          assert.equal(await page.locator('#srsAnswer').isVisible(), true);
          assert.equal(await page.locator('#srsRatings').isVisible(), true);
          assert.equal(await page.locator('#srsRatings [data-rating="good"][data-suggested="true"]').count(), 1);
          await page.locator('#srsRatings [data-rating="good"]').click();

          // Test mix mode starts cleanly with single-word card
          await page.evaluate(() => {
            localStorage.setItem('hsk-memory-preferences-v1', JSON.stringify({ context: true, newWords: true, method: 'mix' }));
          });
          await page.reload();
          await page.waitForFunction(() => window.HSKStudio && window.HSKMobileUX && window.HSKLessons && window.HSKSrsMethodsCore);
          await page.evaluate(() => {
            HSKStudio.navigate('srs');
            const picked = [];
            for (const w of words) {
              if (Number(w.hsk) === 3 && w.practice?.examples?.some((e) => e.cn && e.cn.includes(w.han) && e.vi)) {
                picked.push(w);
                if (picked.length === 4) break;
              }
            }
            for (const w of picked) HSKLessons.mark(w, 'unknown');
            HSKLessons.srs(picked);
          });
          await page.waitForTimeout(150);
          assert.equal(await page.locator('.srs-match-tile').count(), 0, 'mix stepIndex 0 must not be match_pairs');
          assert.equal(await page.locator('#srsRatings').isVisible(), false);
          assert.equal(await page.locator('#srsReveal').isVisible(), true);
        }

        // IMG_4860.png regression: verify #quizNext and #examNext are painted above .mobile-fixed-action-backdrop and advance questions.
        if (width === 390) {
          await page.evaluate(() => HSKStudio.navigate('quiz'));
          await page.locator('#quizForm').evaluate((n) => n.requestSubmit());
          await page.locator('#quizOptions button').first().click();
          await page.locator('#quizNext').waitFor({ state: 'visible' });
          await page.waitForTimeout(150);
          assert.match(await page.locator('#quizProgress').innerText(), /Câu 1 \//);
          await assertPaintedAboveBackdrop(page, '#quizNext', `quiz-next-${width}-${theme}`, theme === 'light' ? '/tmp/verify-quiz-390-light.png' : null);
          await page.locator('#quizNext').click();
          await page.waitForTimeout(120);
          assert.match(await page.locator('#quizProgress').innerText(), /Câu 2 \//, 'clicking #quizNext must advance to question 2');

          await page.evaluate(() => {
            HSKStudio.navigate('exam');
            window.HSKExam?.catalogue?.();
          });
          await page.locator('#examLevel').selectOption('3');
          await page.locator('[data-exam-type="order"]').click();
          const nTok = await page.evaluate(() => window.HSKExam.question.tokens.length);
          for (let i = 0; i < nTok; i++) await page.locator(`.exam-token-pool [data-token-index="${i}"]`).click();
          await page.locator('#examCheck').click();
          await page.locator('#examNext').waitFor({ state: 'visible' });
          await page.waitForTimeout(150);
          await assertPaintedAboveBackdrop(page, '#examNext', `exam-next-${width}-${theme}`, theme === 'light' ? '/tmp/verify-exam-390-light.png' : null);
          const beforeExamId = await page.evaluate(() => window.HSKExam.question.id);
          await page.locator('#examNext').click();
          await page.waitForTimeout(120);
          const afterExamId = await page.evaluate(() => window.HSKExam.question?.id);
          assert.notEqual(afterExamId, beforeExamId, 'clicking #examNext must advance to next exam question');
        }

        assert.deepEqual(errors, [], `pageerrors on ${width} ${theme}`);
        await page.close();
      }
    }
    console.log('PASS: diverse SRS methods (mix, cloze_mcq, vocab_mcq, match_pairs batch & padding, sentence_order, recall), mobile unoccluded reveal/ratings fix, header non-overlap, overflow & dark contrast at 320/390/1440.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
