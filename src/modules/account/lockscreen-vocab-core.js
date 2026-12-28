/* Core logic for the single-bar Lock Screen vocabulary notification. */
(function (root) {
  'use strict';

  const NOTIFICATION_TAG = 'hsk-lockscreen-vocab';
  const DB_NAME = 'hsk-lockscreen-vocab-db';
  const DB_VERSION = 1;
  const STORE_NAME = 'state';
  const STATE_KEY = 'active';
  const PREFS_KEY_PREFIX = 'hsk-lockscreen-vocab-prefs-v1:';
  const VALID_SOURCES = ['mixed', 'learned', 'new'];
  const VALID_LEVELS = ['target', '1', '2', '3', '4', '5', '6', 'all'];
  const VALID_INTERVALS = [15, 30, 60, 120, 240];
  const VALID_TAP_ACTIONS = ['rotate', 'open'];
  const SCRIPTABLE_FILENAME = 'HSK-LockScreen.js';
  const MAX_DECK_SIZE = 300;
  const RECENT_HISTORY_LIMIT = 40;

  function shuffleWith(list, rng) {
    const arr = list.slice();
    const random = typeof rng === 'function' ? rng : Math.random;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function stripParenthetical(text) {
    let out = String(text || '');
    let prev;
    do {
      prev = out;
      out = out.replace(/\([^()]*\)|（[^（）]*）/g, ' ');
    } while (out !== prev);
    return out.replace(/\s+/g, ' ').trim();
  }

  function shortMeaning(word, maxSenses = 2, maxChars = 56) {
    const limit = Math.max(1, Number.isInteger(maxSenses) ? maxSenses : 2);
    const charLimit = Math.max(12, Number.isFinite(maxChars) ? maxChars : 56);
    let base = String(word?.primaryMean || word?.mean || '').trim();
    if (!base) return '';
    const hv = String(word?.hv || '').trim();
    if (hv) {
      const m = base.match(/^([^()]+)\(([^()]+)\)\s*$/);
      if (m && m[1].trim().toLocaleLowerCase('vi') === hv.toLocaleLowerCase('vi')) {
        base = m[2].trim();
      }
    }
    let cleaned = stripParenthetical(base);
    if (!cleaned) {
      cleaned = base.replace(/[()（）]/g, ' ').replace(/\s+/g, ' ').trim();
    }
    const rawParts = cleaned
      .split(/[;/,·|]+/)
      .map(part => part.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const kept = [];
    const seen = new Set();
    const leadWords = new Set();
    for (const part of rawParts) {
      const lower = part.toLocaleLowerCase('vi');
      if (seen.has(lower)) continue;
      if (!lower.includes(' ') && leadWords.has(lower)) continue;
      seen.add(lower);
      kept.push(part);
      const firstSpace = lower.indexOf(' ');
      if (firstSpace > 0) leadWords.add(lower.slice(0, firstSpace));
      if (kept.length >= limit) break;
    }
    if (!kept.length) return '';
    let result = kept.join(', ');
    if (result.length > charLimit) {
      if (kept.length > 1 && kept[0].length <= charLimit) {
        return kept[0];
      }
      const slice = result.slice(0, charLimit - 1);
      const boundary = slice.lastIndexOf(' ');
      result = (boundary > charLimit * 0.4 ? slice.slice(0, boundary) : slice).replace(/[\s,;:.·-]+$/, '') + '…';
    }
    return result;
  }

  function isLearnedRecord(record) {
    return Boolean(
      record && (
        record.status === 'known' ||
        (Number.isInteger(record.reps) && record.reps > 0) ||
        Number.isFinite(record.lastReview) ||
        Number.isFinite(record.firstLearned)
      )
    );
  }

  function normalizePrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const enabled = src.enabled === true;
    const source = VALID_SOURCES.includes(src.source) ? src.source : 'mixed';
    const rawLevel = String(src.level ?? 'target');
    const level = VALID_LEVELS.includes(rawLevel) ? rawLevel : 'target';
    const rawInterval = Number(src.intervalMinutes);
    const intervalMinutes = VALID_INTERVALS.includes(rawInterval) ? rawInterval : 30;
    const rawFrom = Number(src.fromHour);
    const rawTo = Number(src.toHour);
    let fromHour = Number.isInteger(rawFrom) && rawFrom >= 0 && rawFrom <= 23 ? rawFrom : 6;
    let toHour = Number.isInteger(rawTo) && rawTo >= 1 && rawTo <= 24 ? rawTo : 22;
    if (fromHour >= 24) {
      fromHour = 23;
      toHour = 24;
    } else if (toHour <= fromHour) {
      toHour = Math.min(24, fromHour + 1);
    }
    const widgetTapAction = VALID_TAP_ACTIONS.includes(src.widgetTapAction) ? src.widgetTapAction : 'rotate';
    return { enabled, source, level, intervalMinutes, fromHour, toHour, widgetTapAction };
  }

  function resolveLevelNumber(prefs, targetLevel) {
    const norm = normalizePrefs(prefs);
    if (norm.level === 'all') return 'all';
    if (norm.level === 'target') {
      const parsed = Number(targetLevel);
      const resolved = Number.isInteger(parsed) && parsed >= 1 && parsed <= 6 ? parsed : 5;
      return String(resolved);
    }
    return norm.level;
  }

  function wordKeyOf(word) {
    return word.learningKey || (word.hsk + '|' + word.han + '|' + word.pin);
  }

  function buildCandidateDeck(words, records, prefs, targetLevel, options = {}) {
    const allWords = Array.isArray(words) ? words : [];
    const recs = records && typeof records === 'object' ? records : {};
    const norm = normalizePrefs(prefs);
    const rng = typeof options.rng === 'function' ? options.rng : Math.random;
    const effectiveLevel = resolveLevelNumber(norm, targetLevel);
    const levelPool = effectiveLevel === 'all'
      ? allWords
      : allWords.filter(w => String(w.hsk) === effectiveLevel);
    const learnedPool = [];
    const newPool = [];
    for (const w of levelPool) {
      if (isLearnedRecord(recs[wordKeyOf(w)])) learnedPool.push(w);
      else newPool.push(w);
    }

    let chosen = [];
    let fallbackScope = null;
    if (norm.source === 'learned') {
      if (learnedPool.length > 0) {
        chosen = shuffleWith(learnedPool, rng).slice(0, MAX_DECK_SIZE);
      } else {
        const upToLevel = effectiveLevel === 'all'
          ? []
          : allWords.filter(w => Number(w.hsk) <= Number(effectiveLevel) && isLearnedRecord(recs[wordKeyOf(w)]));
        const anyLearned = upToLevel.length > 0
          ? upToLevel
          : allWords.filter(w => isLearnedRecord(recs[wordKeyOf(w)]));
        if (anyLearned.length > 0) {
          fallbackScope = 'all-learned';
          chosen = shuffleWith(anyLearned, rng).slice(0, MAX_DECK_SIZE);
        } else {
          fallbackScope = 'new-until-learned';
          chosen = shuffleWith(newPool.length ? newPool : allWords, rng).slice(0, MAX_DECK_SIZE);
        }
      }
    } else if (norm.source === 'new') {
      if (newPool.length > 0) {
        chosen = shuffleWith(newPool, rng).slice(0, MAX_DECK_SIZE);
      } else {
        fallbackScope = 'learned-complete';
        chosen = shuffleWith(learnedPool.length ? learnedPool : allWords, rng).slice(0, MAX_DECK_SIZE);
      }
    } else {
      const shLearned = shuffleWith(learnedPool, rng);
      const shNew = shuffleWith(newPool, rng);
      let li = 0;
      let ni = 0;
      while (chosen.length < MAX_DECK_SIZE && (li < shLearned.length || ni < shNew.length)) {
        if (li < shLearned.length) chosen.push(shLearned[li++]);
        if (chosen.length < MAX_DECK_SIZE && ni < shNew.length) chosen.push(shNew[ni++]);
      }
    }

    const cards = chosen.map(w => {
      const key = wordKeyOf(w);
      return {
        key,
        han: String(w.han || ''),
        pin: String(w.pin || ''),
        shortMean: shortMeaning(w),
        hsk: String(w.hsk || ''),
        kind: isLearnedRecord(recs[key]) ? 'learned' : 'new'
      };
    }).filter(card => card.han);

    return {
      cards,
      effectiveLevel,
      counts: { learned: learnedPool.length, new: newPool.length, selected: cards.length },
      fallbackScope
    };
  }

  function pickNextCard(state, rng) {
    const src = state && typeof state === 'object' ? state : {};
    const list = Array.isArray(src.cards) ? src.cards.filter(c => c && c.han) : [];
    if (!list.length) {
      return {
        card: null,
        nextState: { ...src, cards: [], cursor: 0, recentKeys: [], lastShownKey: '' }
      };
    }
    const random = typeof rng === 'function' ? rng : Math.random;
    const lastShownKey = typeof src.lastShownKey === 'string' ? src.lastShownKey : '';
    const recent = Array.isArray(src.recentKeys) ? src.recentKeys.filter(k => typeof k === 'string') : [];
    let cards = list.slice();
    let cursor = Number.isInteger(src.cursor) && src.cursor >= 0 ? src.cursor : 0;

    if (cursor >= cards.length) {
      cards = shuffleWith(cards, random);
      if (cards.length > 1 && lastShownKey && cards[0].key === lastShownKey) {
        const swap = cards[0];
        cards[0] = cards[1];
        cards[1] = swap;
      }
      cursor = 0;
    }

    let pickedIndex = -1;
    if (cards.length > 1) {
      const recentSet = new Set(recent.slice(-Math.min(RECENT_HISTORY_LIMIT, cards.length - 1)));
      if (lastShownKey) recentSet.add(lastShownKey);
      for (let offset = 0; offset < cards.length; offset++) {
        const idx = (cursor + offset) % cards.length;
        if (!recentSet.has(cards[idx].key)) {
          pickedIndex = idx;
          break;
        }
      }
      if (pickedIndex < 0) {
        for (let offset = 0; offset < cards.length; offset++) {
          const idx = (cursor + offset) % cards.length;
          if (cards[idx].key !== lastShownKey) {
            pickedIndex = idx;
            break;
          }
        }
      }
    }
    if (pickedIndex < 0) pickedIndex = cursor % cards.length;

    const card = cards[pickedIndex];
    const nextCursor = pickedIndex + 1;
    const nextRecent = recent.filter(k => k !== card.key);
    nextRecent.push(card.key);
    if (nextRecent.length > RECENT_HISTORY_LIMIT) {
      nextRecent.splice(0, nextRecent.length - RECENT_HISTORY_LIMIT);
    }

    return {
      card,
      nextState: {
        ...src,
        cards,
        cursor: nextCursor,
        recentKeys: nextRecent,
        lastShownKey: card.key
      }
    };
  }

  function formatNotification(card) {
    if (!card || !card.han) {
      return {
        title: 'HSK · Từ vựng hôm nay',
        body: 'Mở app để tiếp tục học từ vựng.',
        tag: NOTIFICATION_TAG,
        key: ''
      };
    }
    const kindLabel = card.kind === 'learned' ? ' · Đã học' : card.kind === 'new' ? ' · Từ mới' : '';
    const hskLabel = card.hsk ? ' · HSK ' + card.hsk : '';
    return {
      title: card.pin ? `${card.han} · ${card.pin}` : card.han,
      body: `${card.shortMean || 'Xem nghĩa trong app'}${hskLabel}${kindLabel}`,
      tag: NOTIFICATION_TAG,
      key: card.key || ''
    };
  }

  function buildScriptableWidgetCode(deckResult, prefs, options = {}) {
    const norm = normalizePrefs(prefs);
    const tapAction = VALID_TAP_ACTIONS.includes(options.tapAction) ? options.tapAction : norm.widgetTapAction;
    const scriptName = String(options.scriptName || 'HSK-LockScreen').replace(/["'\\\r\n]/g, '') || 'HSK-LockScreen';
    const appUrl = String(options.appUrl || 'https://trungxemcode.github.io/hsk/app-hoc-hsk.html');
    const refreshMinutes = Math.max(15, Number(norm.intervalMinutes) || 15);
    const maxCards = Math.max(1, Math.min(MAX_DECK_SIZE, Number(options.maxCards) || MAX_DECK_SIZE));
    const sourceCards = (Array.isArray(deckResult?.cards) ? deckResult.cards : []).filter(c => c && c.han).slice(0, maxCards);
    const effectiveLevel = String(deckResult?.effectiveLevel || norm.level);
    const levelLabel = effectiveLevel === 'all' ? 'HSK 1–6' : ('HSK ' + effectiveLevel);
    const sourceLabel = norm.source === 'learned' ? 'Từ đã học' : norm.source === 'new' ? 'Từ mới' : 'Trộn đã học & mới';
    const tuples = sourceCards.map(c => [
      String(c.han || ''),
      String(c.pin || ''),
      String(c.shortMean || ''),
      String(c.hsk || ''),
      c.kind === 'learned' ? 'L' : 'N',
      String(c.key || '')
    ]);
    const deckSig = [
      effectiveLevel,
      norm.source,
      tuples.length,
      tuples[0]?.[5] || '',
      tuples[tuples.length - 1]?.[5] || ''
    ].join('|');
    const cardsJson = JSON.stringify(tuples).replace(/<\//g, '<\\/');

    return [
      `// HSK Lock Screen Widget (Scriptable) — ${levelLabel} · ${sourceLabel} · ${tuples.length} từ`,
      `// Lưu script này với tên "${scriptName}" trong ứng dụng Scriptable trên iPhone.`,
      `const SCRIPT_NAME = ${JSON.stringify(scriptName)};`,
      `const APP_URL = ${JSON.stringify(appUrl)};`,
      `const TAP_ACTION = ${JSON.stringify(tapAction)};`,
      `const REFRESH_MINUTES = ${JSON.stringify(refreshMinutes)};`,
      `const DECK_SIG = ${JSON.stringify(deckSig)};`,
      `const RECENT_LIMIT = ${JSON.stringify(RECENT_HISTORY_LIMIT)};`,
      `const CARDS = ${cardsJson};`,
      ``,
      `function shuffleIndices(n) {`,
      `  const arr = [];`,
      `  for (let i = 0; i < n; i++) arr.push(i);`,
      `  for (let i = n - 1; i > 0; i--) {`,
      `    const j = Math.floor(Math.random() * (i + 1));`,
      `    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;`,
      `  }`,
      `  return arr;`,
      `}`,
      ``,
      `function statePath() {`,
      `  const fm = FileManager.local();`,
      `  return fm.joinPath(fm.documentsDirectory(), 'hsk-lockscreen-widget-state.json');`,
      `}`,
      ``,
      `function loadState() {`,
      `  try {`,
      `    const fm = FileManager.local();`,
      `    const p = statePath();`,
      `    if (fm.fileExists(p)) {`,
      `      const parsed = JSON.parse(fm.readString(p));`,
      `      if (parsed && parsed.sig === DECK_SIG && Array.isArray(parsed.order) && parsed.order.length === CARDS.length) {`,
      `        return parsed;`,
      `      }`,
      `    }`,
      `  } catch (_) {}`,
      `  return { sig: DECK_SIG, order: shuffleIndices(CARDS.length), cursor: 0, lastKey: '', recent: [] };`,
      `}`,
      ``,
      `function saveState(state) {`,
      `  try {`,
      `    const fm = FileManager.local();`,
      `    fm.writeString(statePath(), JSON.stringify(state));`,
      `  } catch (_) {}`,
      `}`,
      ``,
      `function pickNextCard() {`,
      `  if (!CARDS.length) return ['学习', 'xuéxí', 'học tập', '1', 'N', ''];`,
      `  const state = loadState();`,
      `  let order = state.order.slice();`,
      `  let cursor = Number.isInteger(state.cursor) && state.cursor >= 0 ? state.cursor : 0;`,
      `  const lastKey = typeof state.lastKey === 'string' ? state.lastKey : '';`,
      `  const recent = Array.isArray(state.recent) ? state.recent.slice() : [];`,
      `  if (cursor >= order.length) {`,
      `    order = shuffleIndices(CARDS.length);`,
      `    if (CARDS.length > 1 && lastKey && CARDS[order[0]][5] === lastKey) {`,
      `      const t = order[0]; order[0] = order[1]; order[1] = t;`,
      `    }`,
      `    cursor = 0;`,
      `  }`,
      `  let chosenPos = -1;`,
      `  if (CARDS.length > 1) {`,
      `    const recentSet = new Set(recent.slice(-Math.min(RECENT_LIMIT, CARDS.length - 1)));`,
      `    if (lastKey) recentSet.add(lastKey);`,
      `    for (let offset = 0; offset < order.length; offset++) {`,
      `      const pos = (cursor + offset) % order.length;`,
      `      if (!recentSet.has(CARDS[order[pos]][5])) { chosenPos = pos; break; }`,
      `    }`,
      `    if (chosenPos < 0) {`,
      `      for (let offset = 0; offset < order.length; offset++) {`,
      `        const pos = (cursor + offset) % order.length;`,
      `        if (CARDS[order[pos]][5] !== lastKey) { chosenPos = pos; break; }`,
      `      }`,
      `    }`,
      `  }`,
      `  if (chosenPos < 0) chosenPos = cursor % order.length;`,
      `  const card = CARDS[order[chosenPos]];`,
      `  const nextRecent = recent.filter(k => k !== card[5]);`,
      `  nextRecent.push(card[5]);`,
      `  if (nextRecent.length > RECENT_LIMIT) nextRecent.splice(0, nextRecent.length - RECENT_LIMIT);`,
      `  saveState({ sig: DECK_SIG, order, cursor: chosenPos + 1, lastKey: card[5], recent: nextRecent });`,
      `  return card;`,
      `}`,
      ``,
      `function cardUrl(card) {`,
      `  const key = card[5] || '';`,
      `  return APP_URL + (APP_URL.includes('?') ? '&' : '?') + 'mode=learn' + (key ? '&lockWord=' + encodeURIComponent(key) : '');`,
      `}`,
      ``,
      `function kindText(card) {`,
      `  return card[4] === 'L' ? 'Đã học' : 'Từ mới';`,
      `}`,
      ``,
      `function buildWidget(card) {`,
      `  const [han, pin, mean, hsk] = card;`,
      `  const meta = 'HSK ' + (hsk || '') + ' · ' + kindText(card);`,
      `  const w = new ListWidget();`,
      `  const family = typeof config !== 'undefined' && config.widgetFamily ? config.widgetFamily : 'accessoryRectangular';`,
      `  if (family === 'accessoryInline') {`,
      `    const line = w.addText((pin ? han + ' ' + pin : han) + ' · ' + mean);`,
      `    line.font = Font.mediumSystemFont(13);`,
      `    line.lineLimit = 1;`,
      `    line.minimumScaleFactor = 0.75;`,
      `  } else if (family === 'accessoryRectangular') {`,
      `    w.setPadding(2, 4, 2, 4);`,
      `    const row = w.addStack();`,
      `    row.layoutHorizontally();`,
      `    row.centerAlignContent();`,
      `    const hanEl = row.addText(han);`,
      `    hanEl.font = Font.boldSystemFont(16);`,
      `    hanEl.lineLimit = 1;`,
      `    hanEl.minimumScaleFactor = 0.7;`,
      `    if (pin) {`,
      `      row.addSpacer(5);`,
      `      const pinEl = row.addText(pin);`,
      `      pinEl.font = Font.mediumSystemFont(13);`,
      `      pinEl.textOpacity = 0.86;`,
      `      pinEl.lineLimit = 1;`,
      `      pinEl.minimumScaleFactor = 0.7;`,
      `    }`,
      `    w.addSpacer(2);`,
      `    const meanEl = w.addText(mean);`,
      `    meanEl.font = Font.regularSystemFont(12.5);`,
      `    meanEl.lineLimit = 2;`,
      `    meanEl.minimumScaleFactor = 0.78;`,
      `    w.addSpacer(2);`,
      `    const metaEl = w.addText(meta);`,
      `    metaEl.font = Font.systemFont(10);`,
      `    metaEl.textOpacity = 0.7;`,
      `    metaEl.lineLimit = 1;`,
      `  } else {`,
      `    const bg = new LinearGradient();`,
      `    bg.colors = [new Color('#1d1a33'), new Color('#121222')];`,
      `    bg.locations = [0, 1];`,
      `    w.backgroundGradient = bg;`,
      `    w.setPadding(14, 16, 14, 16);`,
      `    const badge = w.addText(meta);`,
      `    badge.font = Font.semiboldSystemFont(11);`,
      `    badge.textColor = new Color('#b8a8ff');`,
      `    w.addSpacer(6);`,
      `    const hanEl = w.addText(han);`,
      `    hanEl.font = Font.boldSystemFont(24);`,
      `    hanEl.textColor = Color.white();`,
      `    hanEl.lineLimit = 1;`,
      `    hanEl.minimumScaleFactor = 0.7;`,
      `    if (pin) {`,
      `      const pinEl = w.addText(pin);`,
      `      pinEl.font = Font.mediumSystemFont(14);`,
      `      pinEl.textColor = new Color('#d5d3e8');`,
      `      pinEl.lineLimit = 1;`,
      `    }`,
      `    w.addSpacer(6);`,
      `    const meanEl = w.addText(mean);`,
      `    meanEl.font = Font.regularSystemFont(14);`,
      `    meanEl.textColor = new Color('#f2f1fa');`,
      `    meanEl.lineLimit = 2;`,
      `    meanEl.minimumScaleFactor = 0.8;`,
      `  }`,
      `  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60 * 1000);`,
      `  w.url = TAP_ACTION === 'open' ? cardUrl(card) : ('scriptable:///run/' + encodeURIComponent(SCRIPT_NAME));`,
      `  return w;`,
      `}`,
      ``,
      `async function main() {`,
      `  let card = pickNextCard();`,
      `  const isWidget = typeof config !== 'undefined' && config.runsInWidget;`,
      `  const isSilentShortcut = (typeof config !== 'undefined' && config.runsWithSiri) || (typeof args !== 'undefined' && Boolean(args.shortcutParameter));`,
      `  if (isWidget) {`,
      `    Script.setWidget(buildWidget(card));`,
      `    Script.complete();`,
      `    return;`,
      `  }`,
      `  Script.setWidget(buildWidget(card));`,
      `  if (isSilentShortcut) {`,
      `    if (typeof Script.setShortcutOutput === 'function') {`,
      `      Script.setShortcutOutput(card[0] + ' · ' + card[1] + ' — ' + card[2]);`,
      `    }`,
      `    Script.complete();`,
      `    return;`,
      `  }`,
      `  while (true) {`,
      `    const alert = new Alert();`,
      `    alert.title = card[1] ? card[0] + ' · ' + card[1] : card[0];`,
      `    alert.message = card[2] + '\\nHSK ' + card[3] + ' · ' + kindText(card);`,
      `    alert.addAction('Đổi từ tiếp');`,
      `    alert.addAction('Mở trong HSK');`,
      `    alert.addCancelAction('Xong');`,
      `    const choice = await alert.presentAlert();`,
      `    if (choice === 0) {`,
      `      card = pickNextCard();`,
      `      Script.setWidget(buildWidget(card));`,
      `      continue;`,
      `    }`,
      `    if (choice === 1 && typeof Safari !== 'undefined') {`,
      `      Safari.open(cardUrl(card));`,
      `    }`,
      `    break;`,
      `  }`,
      `  Script.complete();`,
      `}`,
      ``,
      `await main();`,
      ``
    ].join('\n');
  }

  const api = {
    NOTIFICATION_TAG,
    DB_NAME,
    DB_VERSION,
    STORE_NAME,
    STATE_KEY,
    PREFS_KEY_PREFIX,
    VALID_SOURCES,
    VALID_LEVELS,
    VALID_INTERVALS,
    VALID_TAP_ACTIONS,
    SCRIPTABLE_FILENAME,
    MAX_DECK_SIZE,
    RECENT_HISTORY_LIMIT,
    shortMeaning,
    isLearnedRecord,
    normalizePrefs,
    resolveLevelNumber,
    buildCandidateDeck,
    pickNextCard,
    formatNotification,
    buildScriptableWidgetCode
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.HSKLockScreenVocabCore = api;
  }

  function bindToggle() {
    if (typeof document === 'undefined') return;
    const toggle = document.getElementById('lockVocabToggle');
    const body = document.getElementById('lockVocabBody');
    if (!toggle || !body || toggle.dataset.lockVocabBound === '1') return;
    toggle.dataset.lockVocabBound = '1';
    toggle.addEventListener('click', () => {
      const opening = body.hidden;
      body.hidden = !opening;
      toggle.setAttribute('aria-expanded', String(opening));
      toggle.textContent = opening ? 'Thu gọn cài đặt' : 'Mở cài đặt màn hình khoá';
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindToggle, { once: true });
    } else {
      bindToggle();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
