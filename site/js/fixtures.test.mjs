// Fixture integrity test (Requirements 10.x, 17.4).
// Loads the classic scripts into a node:vm sandbox and checks every Finding
// and answer quotation against the page or post it claims.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const sandbox = { window: {} };
vm.createContext(sandbox);
for (const file of ['quote-verifier.js', 'fixtures.js']) {
  vm.runInContext(readFileSync(join(here, file), 'utf8'), sandbox, { filename: file });
}
const { fixtures, quoteVerifier } = sandbox.window.Gabriel;

function sourceText(fixture, page) {
  const units = fixture.kind === 'thread' ? fixture.posts : fixture.pages;
  const unit = (units || []).find((u) => (fixture.kind === 'thread' ? u.index : u.page) === page);
  return unit ? unit.text : undefined;
}

// Independent of the verifier: collapse whitespace, then plain includes.
const collapse = (s) => String(s).replace(/\s+/g, ' ').trim();

function allQuotes(fixture) {
  const list = [];
  for (const f of fixture.findings) {
    for (const e of f.evidence) list.push({ where: `${fixture.id}/finding ${f.id}`, e, valid: e.valid });
  }
  fixture.answers.forEach((a, i) => {
    for (const e of a.evidence) list.push({ where: `${fixture.id}/answer ${i}`, e, valid: true, answer: true });
  });
  return list;
}

// Mirrors src/sections.js sectionFor (display grouping only).
const BIAS = ['Possible bias', 'Opinion', 'Possible ragebait'];
const FALLACY = ['Possible fallacy'];
const sectionFor = (c) => (BIAS.includes(c) ? 'Biases' : FALLACY.includes(c) ? 'Fallacies' : 'Other points');

const byId = (id) => fixtures.find((f) => f.id === id);

test('there are exactly three fixtures: atlantic, x-post, uber-terms', () => {
  assert.ok(Array.isArray(fixtures));
  assert.equal(fixtures.length, 3);
  assert.deepEqual(Array.from(fixtures, (f) => f.id), ['atlantic', 'x-post', 'uber-terms']);
});

test('fixture languages and exact urls', () => {
  assert.deepEqual(Array.from(fixtures, (f) => f.lang), ['en', 'en', 'es']);
  assert.equal(byId('atlantic').url, 'https://www.theatlantic.com/podcasts/2026/12/israel-government-netanyahu-eisenkot/689636/');
  assert.equal(byId('x-post').url, 'https://x.com/scthchen/status/2127738591954567500');
  assert.equal(byId('uber-terms').url, 'https://www.uber.com/co/es/legal/general-terms-of-use/');
  for (const f of fixtures) assert.equal(f.fictional, true, `${f.id} not marked fictional`);
});

test('X fixture uses fictional handles, not a denylist of well-known real ones', () => {
  const denylist = ['elonmusk', 'realdonaldtrump', 'barackobama', 'potus', 'x', 'twitter', 'nytimes', 'cnn', 'bbcworld', 'theatlantic', 'uber', 'scthchen'];
  const x = byId('x-post');
  const handles = [x.meta.handle, ...x.posts.map((p) => (p.author.match(/@([A-Za-z0-9_]+)/) || [])[1])];
  for (const h of handles) {
    assert.ok(h, 'post author without a handle');
    const bare = h.replace(/^@/, '').toLowerCase();
    assert.ok(!denylist.includes(bare), `real-looking handle: ${h}`);
  }
  assert.match(x.meta.handle, /fictional|example/i);
  assert.ok(x.posts.length >= 2, 'thread needs replies');
});

for (const fixture of fixtures) {
  test(`${fixture.id}: verifier result matches authored intent for every quotation`, () => {
    for (const { where, e, valid } of allQuotes(fixture)) {
      const text = sourceText(fixture, e.page);
      const verdict = quoteVerifier.verify(e.quote, text);
      const label = `${where}: "${e.quote}" on page/post ${e.page}`;
      if (valid === true) {
        assert.equal(verdict.result, 'verified', `valid quotation rejected (${verdict.reason}) - ${label}`);
      } else if (valid === false) {
        assert.equal(verdict.result, 'rejected', `invalid quotation accepted - ${label}`);
      } else {
        assert.fail(`missing boolean valid flag - ${label}`);
      }
    }
  });

  test(`${fixture.id}: valid quotations are verbatim substrings of their page or post`, () => {
    for (const { where, e, valid } of allQuotes(fixture)) {
      if (!valid) continue;
      const text = sourceText(fixture, e.page);
      assert.equal(typeof text, 'string', `${where}: no text for page/post ${e.page}`);
      assert.ok(collapse(text).includes(collapse(e.quote)), `${where}: not verbatim - "${e.quote}"`);
    }
  });

  test(`${fixture.id}: ambiguous quotations occur more than once`, () => {
    for (const { where, e } of allQuotes(fixture)) {
      if (!e.ambiguous) continue;
      const text = collapse(sourceText(fixture, e.page));
      const count = text.split(collapse(e.quote)).length - 1;
      assert.ok(count > 1, `${where}: marked ambiguous but occurs ${count} time(s)`);
    }
  });

  test(`${fixture.id}: every answer has at least one verified quotation`, () => {
    assert.ok(fixture.answers.length >= 1, 'no answers');
    fixture.answers.forEach((a, i) => {
      assert.ok(a.evidence.length >= 1, `answer ${i} has no evidence`);
      const verified = a.evidence.filter(
        (e) => quoteVerifier.verify(e.quote, sourceText(fixture, e.page)).result === 'verified'
      );
      assert.ok(verified.length >= 1, `answer ${i} has no verified quotation`);
    });
  });
}

test('amount, negation, altered and ambiguous properties exist across the set', () => {
  const findings = fixtures.flatMap((f) => f.findings);
  const kinds = findings.map((x) => x.kind);
  assert.ok(kinds.includes('amount'), 'no finding tagged amount');
  assert.ok(kinds.includes('negation'), 'no finding tagged negation');
  const evidence = findings.flatMap((x) => x.evidence);
  assert.ok(evidence.some((e) => e.valid === false && e.reason), 'no altered quotation with a reason');
  assert.ok(evidence.some((e) => e.ambiguous === true), 'no ambiguous quotation');
});

test('at least two fixtures place findings in all three panel sections', () => {
  const full = fixtures.filter((f) => {
    const sections = new Set(f.findings.map((x) => sectionFor(x.category)));
    return sections.size === 3;
  });
  assert.ok(full.length >= 2, `only ${full.length} fixture(s) fill all three sections`);
});
