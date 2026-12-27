/* Pure SRS multi-method exercise generators. Zero DOM access; deterministic with a custom rng. */
(function (root) {
  'use strict';

  const METHODS = [
    {
      id: 'mix',
      label: 'Trộn đa dạng',
      shortLabel: 'Trộn đa dạng',
      badge: 'Đa dạng thông minh',
      desc: 'Tự động luân phiên điền câu 4 đáp án, chọn từ/nghĩa, nối nghĩa và ghép câu theo mức độ nhớ.'
    },
    {
      id: 'cloze_mcq',
      label: 'Điền câu (4 đáp án)',
      shortLabel: 'Điền câu 4 đáp án',
      badge: 'Điền từ vào câu',
      desc: 'Chọn 1 trong 4 từ phù hợp nhất để điền vào chỗ trống trong câu ngữ cảnh.'
    },
    {
      id: 'vocab_mcq',
      label: 'Chọn từ / nghĩa',
      shortLabel: 'Chọn từ / nghĩa',
      badge: 'Trắc nghiệm 4 đáp án',
      desc: 'Luân phiên chọn nghĩa tiếng Việt từ chữ Hán và chọn chữ Hán từ nghĩa.'
    },
    {
      id: 'match_pairs',
      label: 'Nối nghĩa',
      shortLabel: 'Nối nghĩa',
      badge: 'Nối chữ Hán ↔ Nghĩa',
      desc: 'Ghép 3–4 cặp chữ Hán với nghĩa tiếng Việt tương ứng trong một lượt.'
    },
    {
      id: 'sentence_order',
      label: 'Ghép câu',
      shortLabel: 'Ghép câu',
      badge: 'Sắp xếp câu',
      desc: 'Chạm các mảnh từ để ghép thành câu hoàn chỉnh chứa từ đang ôn.'
    },
    {
      id: 'recall',
      label: 'Tự nhớ / Thẻ lật',
      shortLabel: 'Tự nhớ / Thẻ',
      badge: 'Tự nhớ chủ động',
      desc: 'Nhớ từ bị che trong câu (có ô tự nhập) hoặc xem chữ Hán rồi tự lật đáp án.'
    }
  ];

  const METHOD_IDS = METHODS.map((m) => m.id);
  const METHOD_MAP = Object.fromEntries(METHODS.map((m) => [m.id, m]));

  function methodMeta(id) {
    return METHOD_MAP[id] || METHOD_MAP.mix;
  }

  function text(v) {
    return String(v ?? '').trim();
  }

  function exact(s) {
    return text(s).toLowerCase().replace(/\s+/g, ' ');
  }

  function compact(v) {
    return text(v).replace(/[\s\u3000。，！？!?；;：:,、.“”‘’（）()\[\]{}]/gu, '');
  }

  function shuffled(items, rng = Math.random) {
    const a = Array.isArray(items) ? items.slice() : [];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function capText(value, limit = 72) {
    const s = text(value).replace(/\s+/g, ' ');
    if (s.length <= limit) return s;
    const cut = s.slice(0, limit - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return (lastSpace > limit * 0.55 ? cut.slice(0, lastSpace) : cut).trim() + '…';
  }

  function safeSenses(word, sensesOf) {
    if (typeof sensesOf === 'function') {
      const list = sensesOf(word);
      if (Array.isArray(list)) {
        const cleaned = list.map((s) => text(s)).filter(Boolean);
        if (cleaned.length) return cleaned;
      }
    }
    const raw = text(word?.mean);
    if (!raw) return [];
    const parts = raw.split(/[；;]/).map((s) => s.trim()).filter(Boolean);
    return parts.length ? parts : [raw];
  }

  function conciseMeaning(word, sensesOf) {
    const senses = safeSenses(word, sensesOf);
    if (senses.length) return capText(senses[0], 72);
    return capText(text(word?.mean).split(/[；;]/)[0], 72);
  }

  function sharesSense(a, b, sensesOf, nearSenses) {
    const sa = safeSenses(a, sensesOf);
    const sb = safeSenses(b, sensesOf);
    if (!sa.length || !sb.length) return false;
    const cmp = typeof nearSenses === 'function'
      ? nearSenses
      : (x, y) => exact(x) === exact(y);
    return sb.some((s) => sa.some((t) => cmp(s, t)));
  }

  function clozeSpans(han, cn) {
    const target = text(han);
    const sentence = text(cn);
    if (!target || !sentence) return [];
    if (target === '愈……愈……') {
      const spans = [...sentence.matchAll(/愈/g)].map((m) => [m.index, m.index + 1]);
      return spans.length >= 2 ? spans.slice(0, 2) : [];
    }
    const labels = target === '哪里 (哪儿)'
      ? ['哪里', '哪儿']
      : [target.split(/[（(]/)[0].trim()];
    for (const label of labels) {
      if (!label) continue;
      const spans = [];
      let from = 0;
      let idx;
      while ((idx = sentence.indexOf(label, from)) !== -1) {
        spans.push([idx, idx + label.length]);
        from = idx + label.length;
      }
      if (spans.length) return spans;
    }
    return [];
  }

  function clozeExampleItem(han, ex) {
    if (!ex || !ex.cn) return null;
    const spans = clozeSpans(han, ex.cn);
    if (!spans.length) return null;
    let blank = ex.cn;
    for (const [a, b] of [...spans].reverse()) {
      blank = blank.slice(0, a) + '＿＿＿' + blank.slice(b);
    }
    const [a, b] = spans[0];
    const matched = ex.cn.slice(a, b);
    return {
      cn: ex.cn,
      blank,
      answer: han === '愈……愈……' ? han : matched,
      pin: ex.pin || '',
      vi: ex.vi || '',
      sense: ex.sense || ex.meaning || ''
    };
  }

  function tieredPools(word, candidatePool, allWords) {
    const cand = Array.isArray(candidatePool) ? candidatePool : [];
    const all = Array.isArray(allWords) ? allWords : cand;
    const targetLevel = Number(word?.hsk);
    const targetLen = text(word?.han).length;
    const sameLevel = (pool) => pool.filter((w) => Number(w?.hsk) === targetLevel);
    const sameLength = (pool) => pool.filter((w) => text(w?.han).length === targetLen);
    return [
      sameLength(sameLevel(cand)),
      sameLevel(cand),
      sameLength(sameLevel(all)),
      sameLevel(all),
      cand,
      all
    ];
  }

  function buildClozeMcq(word, {
    examples = [],
    candidatePool = [],
    allWords = [],
    sensesOf,
    nearSenses,
    contextSeen = 0,
    rng = Math.random
  } = {}) {
    if (!word || !text(word.han)) return null;
    const validItems = (Array.isArray(examples) ? examples : [])
      .map((e) => clozeExampleItem(word.han, e))
      .filter((item) => item && item.cn && item.blank && text(item.vi));
    if (!validItems.length) return null;

    const idx = Math.max(0, Number(contextSeen) || 0) % validItems.length;
    const item = validItems[idx];
    const ownHan = text(word.han);
    const answer = text(item.answer) || ownHan;
    const seen = new Set([exact(ownHan), exact(answer)]);
    const distractors = [];

    for (const pool of tieredPools(word, candidatePool, allWords)) {
      if (distractors.length >= 3) break;
      for (const cand of shuffled(pool, rng)) {
        if (distractors.length >= 3) break;
        const candHan = text(cand?.han);
        if (!candHan || seen.has(exact(candHan))) continue;
        if (sharesSense(word, cand, sensesOf, nearSenses)) continue;
        seen.add(exact(candHan));
        distractors.push(cand);
      }
    }
    if (distractors.length < 3) return null;

    const options = shuffled([
      { text: answer, correct: true, word },
      ...distractors.map((d) => ({ text: text(d.han), correct: false, word: d }))
    ], rng);

    return {
      kind: 'cloze_mcq',
      word,
      item,
      answer,
      options
    };
  }

  function buildVocabMcq(word, {
    subkind = 'han_to_mean',
    candidatePool = [],
    allWords = [],
    sensesOf,
    nearSenses,
    rng = Math.random
  } = {}) {
    if (!word || !text(word.han)) return null;
    const ownSenses = safeSenses(word, sensesOf);
    const fallbackMean = conciseMeaning(word, sensesOf);
    const senses = ownSenses.length ? ownSenses : (fallbackMean ? [fallbackMean] : []);
    if (!senses.length) return null;

    const kind = subkind === 'mean_to_han' ? 'mean_to_han' : 'han_to_mean';
    const rawPromptSense = senses[Math.floor(rng() * senses.length)];
    const promptSense = capText(rawPromptSense, 72);
    const correctText = kind === 'han_to_mean' ? promptSense : text(word.han);
    const seen = new Set([exact(correctText)]);
    const seenHan = new Set([exact(word.han)]);
    const distractors = [];

    for (const pool of tieredPools(word, candidatePool, allWords)) {
      if (distractors.length >= 3) break;
      for (const cand of shuffled(pool, rng)) {
        if (distractors.length >= 3) break;
        const candHan = text(cand?.han);
        if (!candHan || seenHan.has(exact(candHan))) continue;
        if (sharesSense(word, cand, sensesOf, nearSenses)) continue;
        const label = kind === 'han_to_mean' ? conciseMeaning(cand, sensesOf) : candHan;
        if (!label || seen.has(exact(label))) continue;
        seen.add(exact(label));
        seenHan.add(exact(candHan));
        distractors.push({ text: label, correct: false, word: cand });
      }
    }
    if (distractors.length < 3) return null;

    const options = shuffled([
      { text: correctText, correct: true, word },
      ...distractors
    ], rng);

    return {
      kind: 'vocab_mcq',
      subkind: kind,
      word,
      promptSense,
      options
    };
  }

  function buildMatchRound(queue, {
    candidatePool = [],
    allWords = [],
    sensesOf,
    nearSenses,
    wordKey,
    maxPairs = 4,
    allowPadding = true,
    rng = Math.random
  } = {}) {
    const q = Array.isArray(queue) ? queue : [];
    const targetPairs = Math.max(2, Math.min(6, Number(maxPairs) || 4));
    const keyOf = typeof wordKey === 'function' ? wordKey : (w) => `${text(w?.han)}|${text(w?.pin)}`;
    const picked = [];
    const usedHan = new Set();
    const usedMean = new Set();
    const usedKeys = new Set();

    function canPick(w) {
      if (!w || !text(w.han)) return false;
      const key = keyOf(w);
      const han = exact(w.han);
      const mean = conciseMeaning(w, sensesOf);
      if (!mean || usedKeys.has(key) || usedHan.has(han) || usedMean.has(exact(mean))) return false;
      if (picked.some((p) => sharesSense(p.word, w, sensesOf, nearSenses))) return false;
      return true;
    }

    function addWord(w, fromQueue) {
      const mean = conciseMeaning(w, sensesOf);
      const key = keyOf(w);
      const entry = {
        id: picked.length,
        key,
        word: w,
        han: text(w.han),
        pin: text(w.pin),
        mean,
        fromQueue
      };
      picked.push(entry);
      usedKeys.add(key);
      usedHan.add(exact(entry.han));
      usedMean.add(exact(entry.mean));
    }

    for (const w of q.slice(0, 12)) {
      if (picked.length >= targetPairs) break;
      if (canPick(w)) addWord(w, true);
    }

    if (!picked.length) return null;

    if (allowPadding && picked.length < targetPairs) {
      const lead = picked[0].word;
      const targetLevel = Number(lead?.hsk);
      const cand = Array.isArray(candidatePool) ? candidatePool : [];
      const all = Array.isArray(allWords) ? allWords : cand;
      const sameLevelCand = cand.filter((w) => Number(w?.hsk) === targetLevel);
      const sameLevelAll = all.filter((w) => Number(w?.hsk) === targetLevel);
      const padPools = [sameLevelCand, sameLevelAll, cand, all];
      for (const pool of padPools) {
        if (picked.length >= targetPairs) break;
        for (const w of shuffled(pool, rng)) {
          if (picked.length >= targetPairs) break;
          if (canPick(w)) addWord(w, false);
        }
      }
    }

    if (picked.length < 2) return null;

    const leftOrder = shuffled(picked, rng);
    let rightOrder = shuffled(picked, rng);

    const alignedCount = () => rightOrder.reduce((n, p, idx) => n + (p.id === leftOrder[idx].id ? 1 : 0), 0);
    if (rightOrder.length >= 2) {
      const allAligned = alignedCount() === rightOrder.length;
      const tooAligned = rightOrder.length >= 3 && alignedCount() >= 2;
      if (allAligned || tooAligned) {
        for (let shift = 1; shift < rightOrder.length; shift++) {
          const rotated = rightOrder.slice(shift).concat(rightOrder.slice(0, shift));
          const hits = rotated.reduce((n, p, idx) => n + (p.id === leftOrder[idx].id ? 1 : 0), 0);
          if (hits === 0 || (rightOrder.length >= 3 && hits < 2)) {
            rightOrder = rotated;
            break;
          }
        }
        if (alignedCount() === rightOrder.length) {
          rightOrder = rightOrder.slice(1).concat(rightOrder[0]);
        }
      }
    }

    return {
      kind: 'match_pairs',
      pairs: picked,
      queueKeys: picked.filter((p) => p.fromQueue).map((p) => p.key),
      leftOrder,
      rightOrder
    };
  }

  function buildSentenceOrder(word, {
    examples = [],
    segmentsFn,
    contextSeen = 0,
    rng = Math.random
  } = {}) {
    if (!word || !text(word.han)) return null;
    const valid = [];
    const seenSentences = new Set();

    for (const ex of (Array.isArray(examples) ? examples : [])) {
      const cn = text(ex?.cn);
      const pin = text(ex?.pin);
      const vi = text(ex?.vi);
      if (!cn || !vi) continue;
      if (!/^[\p{Script=Han}0-9\s\u3000。，！？!?；;：:,、.“”‘’（）()]+$/u.test(cn)) continue;
      if (!/\p{Script=Han}/u.test(cn)) continue;
      const answerCompact = compact(cn);
      if (answerCompact.length < 4 || answerCompact.length > 22) continue;
      if (seenSentences.has(answerCompact)) continue;

      let tokens = typeof segmentsFn === 'function' ? segmentsFn(cn) : Array.from(answerCompact);
      if (!Array.isArray(tokens) || tokens.length < 3 || tokens.join('') !== answerCompact) {
        tokens = Array.from(answerCompact);
      }
      if (tokens.length < 3 || tokens.length > 12 || tokens.join('') !== answerCompact) continue;

      // Skip if every token is identical so shuffling always changes order.
      if (new Set(tokens).size < 2) continue;

      seenSentences.add(answerCompact);
      valid.push({ example: { cn, pin, vi }, tokens, answerCompact });
    }

    if (!valid.length) return null;
    const chosen = valid[Math.max(0, Number(contextSeen) || 0) % valid.length];
    const indices = chosen.tokens.map((_, i) => i);
    const shuffledIndices = shuffled(indices, rng);

    const sameTextOrder = (arr) => arr.every((tokIdx, pos) => chosen.tokens[tokIdx] === chosen.tokens[pos]);
    if (sameTextOrder(shuffledIndices)) {
      for (let i = 0; i < shuffledIndices.length; i++) {
        const j = shuffledIndices.findIndex((tokIdx, pos) => pos > i && chosen.tokens[tokIdx] !== chosen.tokens[shuffledIndices[i]]);
        if (j !== -1) {
          [shuffledIndices[i], shuffledIndices[j]] = [shuffledIndices[j], shuffledIndices[i]];
          break;
        }
      }
    }

    return {
      kind: 'sentence_order',
      word,
      example: chosen.example,
      tokens: chosen.tokens,
      shuffledIndices,
      answerCompact: chosen.answerCompact
    };
  }

  function pickAndBuildStep({
    method = 'mix',
    queue = [],
    stepIndex = 0,
    contextEnabled = true,
    record = null,
    lastMethod = '',
    candidatePool = [],
    allWords = [],
    examplesOf,
    sensesOf,
    nearSenses,
    wordKey,
    segmentsFn,
    rng = Math.random
  } = {}) {
    const q = Array.isArray(queue) ? queue : [];
    const word = q[0];
    if (!word) return null;

    const chosenMethod = METHOD_MAP[method] ? method : 'mix';
    const contextSeen = Number(record?.contextSeen) || 0;
    const reps = Number(record?.reps) || 0;
    const examples = typeof examplesOf === 'function' ? (examplesOf(word) || []) : (word.practice?.examples || []);

    function tryBuild(m, { allowMatchPadding = true, requireQueueMatchCount = 1 } = {}) {
      if (m === 'cloze_mcq') {
        return buildClozeMcq(word, { examples, candidatePool, allWords, sensesOf, nearSenses, contextSeen, rng });
      }
      if (m === 'vocab_mcq') {
        const subkind = ((stepIndex + reps) % 2 === 1) ? 'mean_to_han' : 'han_to_mean';
        return buildVocabMcq(word, { subkind, candidatePool, allWords, sensesOf, nearSenses, rng });
      }
      if (m === 'match_pairs') {
        const round = buildMatchRound(q, {
          candidatePool,
          allWords,
          sensesOf,
          nearSenses,
          wordKey,
          maxPairs: 4,
          allowPadding: allowMatchPadding,
          rng
        });
        if (!round || round.queueKeys.length < requireQueueMatchCount) return null;
        return round;
      }
      if (m === 'sentence_order') {
        return buildSentenceOrder(word, { examples, segmentsFn, contextSeen, rng });
      }
      if (m === 'recall') {
        return { kind: 'recall', word };
      }
      return null;
    }

    if (chosenMethod !== 'mix') {
      const direct = tryBuild(chosenMethod);
      if (direct) return direct;
      for (const fallback of ['cloze_mcq', 'vocab_mcq', 'recall']) {
        if (fallback === chosenMethod) continue;
        if (fallback === 'cloze_mcq' && !contextEnabled) continue;
        const step = tryBuild(fallback);
        if (step) return step;
      }
      return { kind: 'recall', word };
    }

    // Mix mode: never pick match_pairs on stepIndex 0 or when queue has fewer than 3 words.
    if (stepIndex >= 2 && q.length >= 3 && stepIndex % 4 === 2 && lastMethod !== 'match_pairs') {
      const matchStep = tryBuild('match_pairs', { allowMatchPadding: false, requireQueueMatchCount: 3 });
      if (matchStep) return matchStep;
    }

    let candidates;
    if (!record || reps === 0) {
      candidates = contextEnabled ? ['cloze_mcq', 'vocab_mcq'] : ['vocab_mcq'];
    } else if (reps === 1) {
      candidates = contextEnabled ? ['vocab_mcq', 'cloze_mcq', 'sentence_order'] : ['vocab_mcq', 'recall'];
    } else {
      candidates = contextEnabled ? ['cloze_mcq', 'sentence_order', 'vocab_mcq', 'recall'] : ['vocab_mcq', 'recall'];
    }

    // Only allow recall in mix at most once every 5 steps, never on stepIndex 0.
    const allowRecall = stepIndex > 0 && stepIndex % 5 === 4;
    if (!allowRecall) {
      candidates = candidates.filter((m) => m !== 'recall');
      if (!candidates.length) candidates = ['vocab_mcq'];
    }

    const rotated = [];
    const others = candidates.filter((m) => m !== lastMethod);
    if (others.length) {
      const startOffset = stepIndex % others.length;
      for (let i = 0; i < others.length; i++) {
        rotated.push(others[(startOffset + i) % others.length]);
      }
    }
    if (candidates.includes(lastMethod)) rotated.push(lastMethod);
    if (!rotated.includes('recall')) rotated.push('recall');

    for (const m of rotated) {
      const step = tryBuild(m);
      if (step) return step;
    }
    return { kind: 'recall', word };
  }

  function suggestRating({
    kind,
    correct,
    wrongAttempts = 0,
    revealedWithoutAttempt = false
  } = {}) {
    if (revealedWithoutAttempt || correct === false || wrongAttempts >= 2) return 'again';
    if (wrongAttempts === 1) return 'hard';
    return 'good';
  }

  const api = {
    METHODS,
    METHOD_IDS,
    methodMeta,
    conciseMeaning,
    clozeSpans,
    clozeExampleItem,
    buildClozeMcq,
    buildVocabMcq,
    buildMatchRound,
    buildSentenceOrder,
    pickAndBuildStep,
    suggestRating,
    shuffled,
    compact
  };

  root.HSKSrsMethodsCore = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis === 'object' ? globalThis : this);
