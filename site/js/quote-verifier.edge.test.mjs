import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { verifyOutput } from '../../server/analysis.mjs';

// Requirements 7.1, 7.2, 10.2.
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(
  readFileSync(fileURLToPath(new URL('./quote-verifier.js', import.meta.url)), 'utf8'),
  sandbox
);
const qv = sandbox.window.Gabriel.quoteVerifier;

const verified = (quote, text) => qv.verify(quote, text).result === 'verified';

// containsQuote in server/analysis.mjs is not exported, so the server rule is
// exercised through the exported verifyOutput, which throws on rejection.
function serverAccepts(quote, text) {
  const input = { mode: 'otro', question: 'q', pages: [{ page: null, text }] };
  try {
    verifyOutput({ answer: 'a', evidence: [{ quote, page: null }] }, input);
    return true;
  } catch {
    return false;
  }
}

function both(quote, text, expected, label) {
  assert.equal(verified(quote, text), expected, label + ' (site)');
  assert.equal(serverAccepts(quote, text), expected, label + ' (server)');
}

test('empty and whitespace-only quotes are rejected', () => {
  for (const q of ['', '   ', '\n\t ']) {
    const r = qv.verify(q, 'Some text.');
    assert.equal(r.result, 'rejected');
    assert.ok(r.reason);
    assert.equal(serverAccepts(q, 'Some text.'), false);
  }
});

test('a quote equal to the full text is accepted', () => {
  both('The board approved the plan.', 'The board approved the plan.', true, 'full text');
});

test('a quote at the start or end of the text is accepted', () => {
  const text = 'The board approved the plan on Monday.';
  both('The board approved', text, true, 'start');
  both('plan on Monday.', text, true, 'end');
});

test('accented and multi-byte characters are matched exactly', () => {
  const text = 'La reunión cerró el lunes. 東京で会議。 Ünïcödé 😀 ok.';
  both('La reunión cerró', text, true, 'accented');
  both('東京で会議。', text, true, 'CJK');
  both('😀 ok', text, true, 'emoji');
  both('La reunion cerro', text, false, 'accents stripped');
  both('reunió', text, false, 'accented word cut short');
  both('Ünï', text, false, 'accented word prefix inside a word');
});

test('a quote spanning a newline matches after whitespace collapsing', () => {
  const text = 'The board\napproved\r\n  the   plan.';
  both('board approved the plan', text, true, 'newline vs spaces');
  both('The board\n\napproved', text, true, 'quote with its own newlines');
});

test('negation change is rejected', () => {
  const text = 'The company did not renew the contract.';
  both('did not renew', text, true, 'negation kept');
  both('did renew', text, false, 'negation dropped');
  const spoken = 'The company did renew the contract.';
  both('did not renew', spoken, false, 'negation added');
});

test('amount change is rejected, including digits that extend the amount', () => {
  const text = 'The fee is $480 per month.';
  both('$480 per month', text, true, 'exact amount');
  both('$48 per month', text, false, 'amount shortened');
  both('The fee is $48', text, false, '48 inside 480');
  const small = 'The fee is 48 euros.';
  both('The fee is 480', small, false, 'amount extended');
  both('48 euros', small, true, 'exact small amount');
});

test('case change is rejected', () => {
  const text = 'The Board approved the plan.';
  both('The Board approved', text, true, 'same case');
  both('the board approved', text, false, 'lowercase');
  both('THE BOARD APPROVED', text, false, 'uppercase');
});

test('rejection reasons distinguish a partial word from an absent quote', () => {
  assert.match(qv.verify('48', 'It costs 480.').reason, /part of a word or number/);
  assert.match(qv.verify('free', 'It costs 480.').reason, /does not appear/);
});

test('site containsQuote agrees with the server on a mixed set of cases', () => {
  const text = 'He said: "No, we did not sign 480 copies." Ça va bien.';
  const quotes = ['did not sign', 'sign 480', 'sign 48', 'Ça va', 'a va', '480 copies.', 'He', 'e said', 'No, we', 'copies', 'copie'];
  for (const q of quotes) {
    assert.equal(verified(q, text), serverAccepts(q, text), JSON.stringify(q));
  }
});
