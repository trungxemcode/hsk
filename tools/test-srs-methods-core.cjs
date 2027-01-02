const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/modules/practice/srs-methods-core.js');

function makeRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const sampleWords = [
  { han: '抱歉', pin: 'bào qiàn', hsk: 3, mean: 'xin lỗi; áy náy', practice: { examples: [{ cn: '抱歉，我忘记了！', pin: 'Bàoqiàn, wǒ wàngjì le!', vi: 'Xin lỗi, tôi quên mất rồi!' }] } },
  { han: '忘记', pin: 'wàng jì', hsk: 3, mean: 'quên', practice: { examples: [{ cn: '我忘记带钥匙了。', pin: 'Wǒ wàngjì dài yàoshi le.', vi: 'Tôi quên mang chìa khóa rồi.' }] } },
  { han: '担心', pin: 'dān xīn', hsk: 3, mean: 'lo lắng', practice: { examples: [{ cn: '你别担心他。', pin: 'Nǐ bié dānxīn tā.', vi: 'Bạn đừng lo lắng cho anh ấy.' }] } },
  { han: '准备', pin: 'zhǔn bèi', hsk: 3, mean: 'chuẩn bị', practice: { examples: [{ cn: '我在准备明天的会议。', pin: 'Wǒ zài zhǔnbèi míngtiān de huìyì.', vi: 'Tôi đang chuẩn bị cuộc họp ngày mai.' }] } },
  { han: '决定', pin: 'jué dìng', hsk: 3, mean: 'quyết định', practice: { examples: [{ cn: '我们决定明天出发。', pin: 'Wǒmen juédìng míngtiān chūfā.', vi: 'Chúng tôi quyết định ngày mai xuất phát.' }] } },
  { han: '习惯', pin: 'xí guàn', hsk: 3, mean: 'thói quen; quen với', practice: { examples: [{ cn: '我已经习惯这里的生活了。', pin: 'Wǒ yǐjīng xíguàn zhèlǐ de shēnghuó le.', vi: 'Tôi đã quen với cuộc sống ở đây rồi.' }] } },
  { han: '非常', pin: 'fēi cháng', hsk: 3, mean: 'rất; vô cùng', practice: { examples: [{ cn: '今天天气非常好。', pin: 'Jīntiān tiānqì fēicháng hǎo.', vi: 'Thời tiết hôm nay rất đẹp.' }] } },
  { han: '对不起', pin: 'duì bu qǐ', hsk: 1, mean: 'xin lỗi', practice: { examples: [{ cn: '对不起，我来晚了。', pin: 'Duìbuqǐ, wǒ lái wǎn le.', vi: 'Xin lỗi, tôi đến muộn rồi.' }] } }
];

const sensesOf = (w) => String(w.mean || '').split(/[；;]/).map((s) => s.trim()).filter(Boolean);
const nearSenses = (a, b) => a.toLowerCase() === b.toLowerCase();
const wordKey = (w) => `${w.han}|${w.pin}`;
const examplesOf = (w) => (w.practice?.examples || []).filter((e) => e.cn && e.cn.includes(w.han));

test('METHOD registry exports all 6 expected modes', () => {
  assert.deepEqual(C.METHOD_IDS, ['mix', 'cloze_mcq', 'vocab_mcq', 'match_pairs', 'sentence_order', 'recall']);
  for (const m of C.METHODS) {
    assert.ok(m.id && m.label && m.shortLabel && m.badge && m.desc);
  }
});

test('clozeExampleItem handles special multi-part patterns and standard words', () => {
  const multi = C.clozeExampleItem('愈……愈……', { cn: '雨愈下愈大。', pin: 'Yǔ yù xià yù dà.', vi: 'Mưa càng lúc càng to.' });
  assert.equal(multi.blank, '雨＿＿＿下＿＿＿大。');
  assert.equal(multi.answer, '愈……愈……');

  const alt = C.clozeExampleItem('哪里 (哪儿)', { cn: '你去哪儿？', pin: 'Nǐ qù nǎr?', vi: 'Bạn đi đâu?' });
  assert.equal(alt.blank, '你去＿＿＿？');
  assert.equal(alt.answer, '哪儿');

  const std = C.clozeExampleItem('抱歉', sampleWords[0].practice.examples[0]);
  assert.equal(std.blank, '＿＿＿，我忘记了！');
  assert.equal(std.answer, '抱歉');
});

test('buildClozeMcq builds 4 distinct options without synonyms', () => {
  const q = C.buildClozeMcq(sampleWords[0], {
    examples: examplesOf(sampleWords[0]),
    candidatePool: sampleWords,
    allWords: sampleWords,
    sensesOf,
    nearSenses,
    rng: makeRng(7)
  });
  assert.ok(q);
  assert.equal(q.kind, 'cloze_mcq');
  assert.equal(q.options.length, 4);
  assert.equal(q.options.filter((o) => o.correct).length, 1);
  assert.equal(new Set(q.options.map((o) => o.text)).size, 4);
  assert.equal(q.options.some((o) => o.text === '对不起'), false, 'synonym 对不起 must not be a distractor for 抱歉');
});

test('MCQ distractors stay within the target HSK level, including after same-level pools are exhausted', () => {
  const target = sampleWords[0];
  const hsk3Only = sampleWords.filter((w) => w.hsk === 3);
  const tooFew = [target];
  const cloze = C.buildClozeMcq(target, {
    examples: examplesOf(target),
    candidatePool: tooFew,
    allWords: [target,...sampleWords.filter(w=>w.hsk!==target.hsk)],
    sensesOf,
    nearSenses,
    rng: makeRng(8)
  });
  assert.equal(cloze, null, 'must not pad an HSK 3 cloze with HSK 1 words');

  const vocab = C.buildVocabMcq(target, {
    candidatePool: tooFew,
    allWords: [target,...sampleWords.filter(w=>w.hsk!==target.hsk)],
    sensesOf,
    nearSenses,
    rng: makeRng(9)
  });
  assert.equal(vocab, null, 'must not pad an HSK 3 vocabulary question with HSK 1 words');

  const enoughSameLevel = C.buildVocabMcq(target, {
    candidatePool: hsk3Only,
    allWords: [...hsk3Only, sampleWords[7]],
    sensesOf,
    nearSenses,
    rng: makeRng(10)
  });
  assert.ok(enoughSameLevel);
  assert.ok(enoughSameLevel.options.every((o) => Number(o.word.hsk) === 3));
});

test('buildVocabMcq supports both han_to_mean and mean_to_han', () => {
  const h2m = C.buildVocabMcq(sampleWords[1], {
    subkind: 'han_to_mean',
    candidatePool: sampleWords,
    allWords: sampleWords,
    sensesOf,
    nearSenses,
    rng: makeRng(11)
  });
  assert.equal(h2m.kind, 'vocab_mcq');
  assert.equal(h2m.subkind, 'han_to_mean');
  assert.equal(h2m.options.length, 4);
  assert.equal(h2m.options.filter((o) => o.correct).length, 1);
  assert.equal(new Set(h2m.options.map((o) => o.text)).size, 4);

  const m2h = C.buildVocabMcq(sampleWords[2], {
    subkind: 'mean_to_han',
    candidatePool: sampleWords,
    allWords: sampleWords,
    sensesOf,
    nearSenses,
    rng: makeRng(13)
  });
  assert.equal(m2h.kind, 'vocab_mcq');
  assert.equal(m2h.subkind, 'mean_to_han');
  assert.equal(m2h.options.find((o) => o.correct).text, '担心');
  assert.equal(new Set(m2h.options.map((o) => o.text)).size, 4);
});

test('buildMatchRound excludes synonyms, deranges columns, and marks companion padding', () => {
  const roundWithSyn = C.buildMatchRound([sampleWords[0], sampleWords[7], sampleWords[1], sampleWords[2], sampleWords[3]], {
    candidatePool: sampleWords,
    allWords: sampleWords,
    sensesOf,
    nearSenses,
    wordKey,
    maxPairs: 4,
    rng: makeRng(17)
  });
  assert.ok(roundWithSyn);
  assert.equal(roundWithSyn.pairs.length, 4);
  assert.equal(roundWithSyn.pairs.some((p) => p.han === '对不起'), false, 'must reject synonym of 抱歉');
  const aligned = roundWithSyn.rightOrder.filter((p, i) => p.id === roundWithSyn.leftOrder[i].id).length;
  assert.ok(aligned < 2, `columns should be shuffled, aligned=${aligned}`);

  const padded = C.buildMatchRound([sampleWords[0]], {
    candidatePool: sampleWords,
    allWords: sampleWords,
    sensesOf,
    nearSenses,
    wordKey,
    maxPairs: 4,
    rng: makeRng(19)
  });
  assert.ok(padded);
  assert.equal(padded.pairs.length, 4);
  assert.equal(padded.queueKeys.length, 1);
  assert.equal(padded.pairs.filter((p) => p.fromQueue).length, 1);
  assert.equal(padded.pairs.filter((p) => !p.fromQueue).length, 3);
});

test('buildMatchRound never pads with a different HSK level and keeps mixed queue entries intact', () => {
  const mixedQueue = [sampleWords[0], sampleWords[7]];
  const round = C.buildMatchRound(mixedQueue, {
    candidatePool: sampleWords,
    allWords: sampleWords,
    sensesOf,
    nearSenses,
    wordKey,
    maxPairs: 4,
    rng: makeRng(21)
  });
  assert.ok(round);
  assert.deepEqual(round.pairs.filter((p) => p.fromQueue).map((p) => p.word), [mixedQueue[0]]);
  assert.ok(round.pairs.every((p) => [3, 1].includes(Number(p.word.hsk))));
  assert.equal(round.pairs.length, 4, 'mixed queue may be completed from the first queued word\'s HSK level');
  assert.ok(round.pairs.every((p) => Number(p.word.hsk) === 3));
});

test('buildSentenceOrder produces shuffled tokens joining back to compact sentence', () => {
  const step = C.buildSentenceOrder(sampleWords[3], {
    examples: examplesOf(sampleWords[3]),
    segmentsFn: (cn) => cn.replace(/[。！]/g, '').split(/(?=准备|明天|的|会议)/).reduce((acc, s) => {
      if (s === '我在') acc.push('我', '在');
      else acc.push(s);
      return acc;
    }, []),
    rng: makeRng(23)
  });
  assert.ok(step);
  assert.equal(step.kind, 'sentence_order');
  assert.equal(step.tokens.join(''), step.answerCompact);
  const reordered = step.shuffledIndices.map((i) => step.tokens[i]).join('');
  assert.notEqual(reordered, step.answerCompact, 'shuffled indices should not match solved order');
});

test('pickAndBuildStep enforces single-word stepIndex 0, queue < 3 guard, and contextEnabled=false', () => {
  const firstMix = C.pickAndBuildStep({
    method: 'mix',
    queue: sampleWords.slice(0, 5),
    stepIndex: 0,
    contextEnabled: true,
    record: { reps: 0 },
    candidatePool: sampleWords,
    allWords: sampleWords,
    examplesOf,
    sensesOf,
    nearSenses,
    wordKey,
    rng: makeRng(31)
  });
  assert.notEqual(firstMix.kind, 'match_pairs');
  assert.notEqual(firstMix.kind, 'recall');

  const shortQueue = C.pickAndBuildStep({
    method: 'mix',
    queue: sampleWords.slice(0, 2),
    stepIndex: 2,
    contextEnabled: true,
    record: { reps: 1 },
    lastMethod: 'cloze_mcq',
    candidatePool: sampleWords,
    allWords: sampleWords,
    examplesOf,
    sensesOf,
    nearSenses,
    wordKey,
    rng: makeRng(37)
  });
  assert.notEqual(shortQueue.kind, 'match_pairs', 'queue < 3 must not pick match_pairs in mix mode');

  const noCtx = C.pickAndBuildStep({
    method: 'mix',
    queue: sampleWords.slice(0, 4),
    stepIndex: 0,
    contextEnabled: false,
    record: { reps: 0 },
    candidatePool: sampleWords,
    allWords: sampleWords,
    examplesOf,
    sensesOf,
    nearSenses,
    wordKey,
    rng: makeRng(41)
  });
  assert.equal(noCtx.kind, 'vocab_mcq');
});

test('pickAndBuildStep rotates methods and triggers match_pairs on stepIndex 2 with >=3 queue words', () => {
  const matchMix = C.pickAndBuildStep({
    method: 'mix',
    queue: sampleWords.slice(0, 4),
    stepIndex: 2,
    contextEnabled: true,
    record: { reps: 1 },
    lastMethod: 'vocab_mcq',
    candidatePool: sampleWords,
    allWords: sampleWords,
    examplesOf,
    sensesOf,
    nearSenses,
    wordKey,
    rng: makeRng(43)
  });
  assert.equal(matchMix.kind, 'match_pairs');
  assert.ok(matchMix.queueKeys.length >= 3);
});

test('suggestRating maps outcomes cleanly', () => {
  assert.equal(C.suggestRating({ correct: true, wrongAttempts: 0 }), 'good');
  assert.equal(C.suggestRating({ correct: true, wrongAttempts: 1 }), 'hard');
  assert.equal(C.suggestRating({ correct: true, wrongAttempts: 2 }), 'again');
  assert.equal(C.suggestRating({ correct: false, wrongAttempts: 0 }), 'again');
  assert.equal(C.suggestRating({ revealedWithoutAttempt: true }), 'again');
});
