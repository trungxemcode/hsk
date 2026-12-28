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
    return { enabled, source, level, intervalMinutes, fromHour, toHour };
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
    MAX_DECK_SIZE,
    RECENT_HISTORY_LIMIT,
    shortMeaning,
    isLearnedRecord,
    normalizePrefs,
    resolveLevelNumber,
    buildCandidateDeck,
    pickNextCard,
    formatNotification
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
