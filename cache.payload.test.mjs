import test from 'node:test';
import assert from 'node:assert/strict';
import { contextOrCache, restoreDecision, buildQuestionPayload, makeEntry, fingerprint, CONTEXT_LIMIT, CATEGORIES } from './src/cache.js';
import { classifyPageContext, PAGE_CONTEXT_KINDS } from './src/context.js';

const ITERATIONS = 150;
const rnd = n => Math.floor(Math.random() * n);
const pick = list => list[rnd(list.length)];
const str = (max, alphabet = 'abcdefghij klmnop"\\\n{}é') =>
  Array.from({ length: rnd(max + 1) }, () => alphabet[rnd(alphabet.length)]).join('');
const word = () => 'w' + Math.random().toString(36).slice(2, 10);

const HOSTS = ['', 'example.com', 'news.example.org', 'www.youtube.com', 'mail.google.com', 'www.amazon.com',
  'www.reddit.com', 'developer.mozilla.org', 'www.google.com', 'x.com', 'docs.example.com'];
const PATHS = ['/', '/search', '/cart', '/docs/intro', '/article/1', '/status/123', '/terms', '/watch'];
const SCHEMAS = [[], ['NewsArticle'], ['Product'], ['VideoObject'], ['HowTo'], ['Article']];

function randomSignals() {
  return {
    hostname: pick(HOSTS),
    pathname: pick(PATHS),
    schemaTypes: pick(SCHEMAS),
    codeRatio: pick([0, 0.05, 0.2, 0.5, 0.9]),
    visibleTextLength: pick([0, 5, 19, 100, 2999, 5000, 40000]),
    hasSearchForm: Math.random() < 0.3,
    hasCartOrPriceSignals: Math.random() < 0.3,
    hasComposeOrInboxSignals: Math.random() < 0.2,
    isKnownVideoHost: Math.random() < 0.2
  };
}

function randomEvidence() {
  return Array.from({ length: rnd(3) }, () => ({ quote: str(60), page: Math.random() < 0.3 ? null : 1 + rnd(50) }));
}

async function randomEntry({ big = false } = {}) {
  const findingCount = big ? 5 + rnd(40) : rnd(5);
  const turnCount = rnd(6);
  const scale = big ? 1500 : 150;
  const url = `https://${pick(HOSTS.filter(Boolean))}${pick(PATHS)}`;
  return makeEntry({
    windowId: rnd(100), tabId: rnd(1000),
    detected: pick(['noticia', 'tweet', 'articulo', 'contrato']),
    fingerprint: await fingerprint(word() + str(50), url),
    url,
    findings: Array.from({ length: findingCount }, () => ({
      ...(Math.random() < 0.5 && { category: pick(CATEGORIES) }),
      title: word() + str(scale / 5), detail: word() + str(scale), question: word() + str(scale / 3), evidence: randomEvidence()
    })),
    turns: Array.from({ length: turnCount }, () => ({
      question: word() + str(scale / 5), answer: word() + str(big ? 2500 : 200), evidence: randomEvidence()
    })),
    storedAt: Date.now() - rnd(100000)
  });
}

// Feature: panel-session-cache-carousels, Property 15: Cache presence overrides context detection
test('Property 15: a valid matching cache entry overrides any classified page context', async () => {
  const seen = new Set();
  for (let i = 0; i < ITERATIONS * 2; i++) {
    const entry = await randomEntry();
    const signals = randomSignals();
    const kind = classifyPageContext(signals);
    assert.ok(PAGE_CONTEXT_KINDS.includes(kind), `unknown kind for ${JSON.stringify(signals)}`);
    seen.add(kind);
    const input = { entry, freshFingerprint: entry.fingerprint, kind };
    assert.equal(restoreDecision(input), 'restore', `input: ${JSON.stringify(input)}`);
    assert.equal(contextOrCache(input), 'cached', `kind ${kind} not overridden; signals: ${JSON.stringify(signals)}`);
  }
  assert.ok([...seen].some(k => k !== 'analyzable'), 'generator never produced a non-analyzable kind');

  // Without a valid matching entry the detected kind is kept (guards against a constant 'cached').
  for (let i = 0; i < ITERATIONS; i++) {
    const entry = await randomEntry();
    const kind = pick(PAGE_CONTEXT_KINDS);
    const mismatch = { entry, freshFingerprint: entry.fingerprint + 'x', kind };
    assert.equal(contextOrCache(mismatch), kind, `mismatch input: ${JSON.stringify(mismatch)}`);
    const invalid = { entry: { ...entry, version: 99 }, freshFingerprint: entry.fingerprint, kind };
    assert.equal(contextOrCache(invalid), kind, `invalid input: ${JSON.stringify(invalid)}`);
  }
});

// Feature: panel-session-cache-carousels, Property 16: Question payload uses fresh text, not cached text
test('Property 16: payload carries fresh text, stored findings and turns, no stored page text, within limit', async () => {
  for (let i = 0; i < ITERATIONS; i++) {
    const big = i % 3 === 0;
    const entry = await randomEntry({ big });
    const storedText = 'STORED_PAGE_' + word() + word();
    const freshText = 'FRESH_PAGE_' + word() + str(300);
    const question = word() + str(80);
    const partial = Math.random() < 0.5;
    const input = { entry, freshText, question, partial };
    const label = () => `input: ${JSON.stringify(input).slice(0, 2000)}`;

    const payload = buildQuestionPayload(input);

    assert.equal(payload.pages.length, 1, label());
    assert.equal(payload.pages[0].text, freshText, label());
    assert.equal(payload.question, question, label());
    assert.equal(payload.partial, partial, label());
    assert.equal(payload.mode, entry.detected, label());

    // No stored page text: the entry holds none, so the stored marker and fingerprint never appear.
    assert.ok(!JSON.stringify(payload).includes(storedText), label());
    assert.ok(!payload.context.includes(entry.fingerprint), label());
    assert.ok(!payload.context.includes(freshText) || freshText === '', label());

    assert.ok(payload.context.length <= CONTEXT_LIMIT, `context length ${payload.context.length}; ${label()}`);
    const parsed = JSON.parse(payload.context);

    if (!big) {
      // Small entries fit within the limit, so every finding and the last three turns must survive.
      assert.equal(parsed.findings.length, entry.findings.length, label());
      entry.findings.forEach((f, index) => {
        assert.equal(parsed.findings[index].title, f.title.slice(0, 200), label());
        assert.equal(parsed.findings[index].question, f.question.slice(0, 500), label());
      });
      const lastTurns = entry.turns.slice(-3);
      assert.equal(parsed.conversation.length, lastTurns.length, label());
      lastTurns.forEach((t, index) => {
        assert.equal(parsed.conversation[index].question, t.question, label());
        assert.equal(parsed.conversation[index].answer, t.answer.slice(0, 2000), label());
      });
    } else {
      // Trimmed entries keep a prefix of findings and a suffix of the last three turns.
      parsed.findings.forEach((f, index) => assert.equal(f.title, entry.findings[index].title.slice(0, 200), label()));
      const lastTurns = entry.turns.slice(-3);
      const kept = parsed.conversation.length;
      parsed.conversation.forEach((t, index) =>
        assert.equal(t.question, lastTurns[lastTurns.length - kept + index].question, label()));
    }
  }
});
