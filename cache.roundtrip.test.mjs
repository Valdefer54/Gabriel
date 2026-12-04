// Feature: panel-session-cache-carousels, Property 1: Cache round trip
// Validates: Requirements 3.7, 3.1, 3.2
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { makeEntry, isValidEntry, cacheKey, CATEGORIES, SECTION_NAMES, CACHE_VERSION } from './src/cache.js';

const ITERATIONS = 200;
const pick = list => list[randomInt(list.length)];
const maybe = () => randomInt(2) === 0;

const SNIPPETS = [
  'No hay evidencia de que el precio subiera 15,5 %',
  'La señal «nunca» fue emitida; ni mañana ni después',
  'El ministro NO dijo que gastaría $1.250.000 en 3 años',
  'Cuesta €49,99, aunque ñandú, canción y pingüino no son parte de la oferta',
  'There is no proof that 42% of voters were "undecided"',
  '¿Acaso nadie vio los 2.000 millones? Sí, pero tampoco los declaró',
  'Jamás se afirmó que fuera “inevitable”; solo el 7 % lo creyó'
];
const randomText = () => {
  const parts = [];
  for (let i = 0, n = 1 + randomInt(3); i < n; i++) parts.push(pick(SNIPPETS));
  if (maybe()) parts.push('\n');
  if (maybe()) parts.push(String(randomInt(1_000_000)));
  return parts.join(' ');
};
const randomEvidence = () => Array.from({ length: randomInt(4) }, () => ({
  quote: randomText(),
  page: maybe() ? null : 1 + randomInt(300)
}));
const randomFinding = () => ({
  ...(maybe() && { category: pick(CATEGORIES) }),
  title: randomText(),
  detail: randomText(),
  question: randomText(),
  evidence: randomEvidence()
});
const randomTurn = () => ({ question: randomText(), answer: randomText(), evidence: randomEvidence() });
const randomView = () => ({
  selectedSection: pick(SECTION_NAMES),
  positions: Object.fromEntries(SECTION_NAMES.map(name => [name, 1 + randomInt(6)])),
  draftQuestion: maybe() ? '' : randomText()
});
const randomInput = () => ({
  windowId: randomInt(1, 100000),
  tabId: randomInt(1, 100000),
  findings: Array.from({ length: randomInt(7) }, randomFinding),
  turns: Array.from({ length: randomInt(6) }, randomTurn),
  detected: pick(['news', 'article', 'opinion', 'document', 'social']),
  fingerprint: Array.from({ length: 64 }, () => randomInt(16).toString(16)).join(''),
  url: `https://example${randomInt(50)}.com/ruta/${randomInt(1000)}?q=${randomInt(9)}#frag`,
  viewState: randomView(),
  storedAt: randomInt(1, 2 ** 40)
});

test('Property 1: a valid entry survives write and read unchanged', () => {
  for (let i = 0; i < ITERATIONS; i++) {
    const input = randomInput();
    try {
      const entry = makeEntry(input);
      assert.equal(entry.version, CACHE_VERSION);
      assert.ok(isValidEntry(entry), 'made entry must be valid');

      // Write to a store keyed by cacheKey, read back through JSON (storage serialization).
      const store = { [cacheKey(entry.windowId, entry.tabId)]: JSON.parse(JSON.stringify(entry)) };
      const read = store[cacheKey(input.windowId, input.tabId)];
      assert.ok(read, 'entry must be found under its key');
      assert.ok(isValidEntry(read), 'read entry must be valid');
      assert.deepEqual(read, entry);

      // Re-normalizing a stored entry must not alter it either.
      const again = makeEntry({
        ...read,
        url: input.url,
        viewState: read.viewState
      });
      assert.deepEqual(again, entry);

      // Quotes and pages are preserved verbatim.
      input.findings.forEach((finding, n) => {
        assert.deepEqual(read.findings[n].evidence, finding.evidence);
      });
    } catch (error) {
      error.message = `Failing input: ${JSON.stringify(input)}\n${error.message}`;
      throw error;
    }
  }
});
