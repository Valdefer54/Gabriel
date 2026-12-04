// Feature: landing-realistic-lab, Property 1: Every Lab_Fixture evidence quotation's computed verification matches authored intent
// Validates: Requirements 4.1, 4.4, 11.2, 11.3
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

// Every evidence entry across all fixtures. Answers carry no `valid` flag: authored as valid.
const entries = [];
for (const fx of fixtures) {
  for (const f of fx.findings) {
    for (const e of f.evidence) {
      entries.push({ where: `${fx.id}/finding ${f.id}`, fx, e, valid: e.valid });
    }
  }
  fx.answers.forEach((a, i) => {
    for (const e of a.evidence) {
      entries.push({ where: `${fx.id}/answer ${i}`, fx, e, valid: e.valid !== false });
    }
  });
}

// Seeded PRNG (mulberry32) so failures reproduce.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NEGATIONS = /\b(?:not|never|no|nobody|n't|ni|nunca|sin|tampoco)\b\s?/i;

function perturbations(quote, rand) {
  const out = [];
  const digits = [...quote.matchAll(/\d/g)];
  if (digits.length) {
    const d = digits[Math.floor(rand() * digits.length)];
    const swapped = String((Number(d[0]) + 1 + Math.floor(rand() * 8)) % 10);
    out.push({ kind: 'digit', text: quote.slice(0, d.index) + swapped + quote.slice(d.index + 1) });
  }
  const neg = quote.match(NEGATIONS);
  if (neg) out.push({ kind: 'negation', text: quote.replace(NEGATIONS, '') });
  const upper = quote.toUpperCase();
  const lower = quote.toLowerCase();
  if (upper !== quote) out.push({ kind: 'case', text: upper });
  else if (lower !== quote) out.push({ kind: 'case', text: lower });
  return out;
}

const collapse = (s) => String(s).replace(/\s+/gu, ' ').trim();

test('fixtures expose evidence entries to test', () => {
  assert.ok(entries.length > 0);
  assert.ok(entries.some((x) => x.valid === false), 'at least one rejected-by-intent quote');
});

test('Property 1: verifier result matches authored intent; perturbed verified quotes are rejected', () => {
  const rand = rng(20260101);
  let perturbed = 0;
  for (let i = 0; i < 300; i += 1) {
    const pick = entries[Math.floor(rand() * entries.length)];
    const { e, fx, where } = pick;
    const text = sourceText(fx, e.page !== undefined ? e.page : e.index);
    assert.equal(typeof text, 'string', `${where}: claimed unit has text`);
    const res = quoteVerifier.verify(e.quote, text);
    assert.equal(
      res.result,
      pick.valid ? 'verified' : 'rejected',
      `${where}: "${e.quote}" expected ${pick.valid ? 'verified' : 'rejected'}`
    );
    if (res.result !== 'verified') continue;
    const haystack = collapse(text);
    for (const p of perturbations(e.quote, rand)) {
      perturbed += 1;
      const r = quoteVerifier.verify(p.text, text);
      if (haystack.includes(collapse(p.text))) continue; // perturbed string still occurs
      assert.equal(r.result, 'rejected', `${where}: ${p.kind} perturbation "${p.text}" must be rejected`);
    }
  }
  assert.ok(perturbed > 0, 'at least one perturbation exercised');
});
