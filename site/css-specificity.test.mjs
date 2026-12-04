// Feature: landing-realistic-lab, task 26.4 (Requirements 11.4, 11.10)
// A bare `.gb-sim button|textarea|summary` selector has specificity (0,1,1) and
// overrides single-class component rules. It must be written `:where(.gb-sim) button`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const siteDir = path.dirname(fileURLToPath(import.meta.url));
const files = [
  'css/simulator.css',
  'css/panel-mirror.css',
  'css/renderer-x.css',
  'css/renderer-atlantic.css',
  'css/renderer-uber.css'
];

function stripParens(selector, onlyWhere) {
  // Remove balanced (...) groups; when onlyWhere is false, remove every group.
  let out = '';
  for (let i = 0; i < selector.length; ) {
    const rest = selector.slice(i);
    const where = /^:where\(/.test(rest);
    if ((where || !onlyWhere) && (where || selector[i] === '(')) {
      let j = selector.indexOf('(', i);
      let depth = 0;
      for (; j < selector.length; j++) {
        if (selector[j] === '(') depth++;
        else if (selector[j] === ')' && --depth === 0) break;
      }
      i = j + 1;
      out += where ? ' ' : '';
    } else {
      out += selector[i++];
    }
  }
  return out;
}

// Returns the offending selectors found in a stylesheet's text.
export function findUnwrapped(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const offenders = [];
  const prelude = /([^{}]+)\{/g;
  let m;
  while ((m = prelude.exec(text))) {
    const head = m[1].trim();
    if (head.startsWith('@')) continue;
    for (const sel of head.split(',')) {
      // A `.gb-sim` inside :where() is neutral, so drop :where() groups first,
      // then drop the remaining groups (:is, :not) so only top-level type tokens count.
      const flat = stripParens(stripParens(sel, true), false);
      if (/\.gb-sim(?![\w-])[^]*?(?<![\w.#:\[-])(button|textarea|summary)(?![\w-])/.test(flat)) {
        offenders.push(sel.trim());
      }
    }
  }
  return offenders;
}

for (const file of files) {
  test(`${file}: .gb-sim button/textarea/summary selectors are wrapped in :where()`, () => {
    const css = fs.readFileSync(path.join(siteDir, file), 'utf8');
    assert.deepEqual(findUnwrapped(css), []);
  });
}

test('guard flags the unwrapped form and accepts the :where() form', () => {
  assert.equal(findUnwrapped('.gb-sim button { color: red }').length, 1);
  assert.equal(findUnwrapped('.gb-sim textarea,\n.gb-sim summary { font: inherit }').length, 2);
  assert.equal(findUnwrapped('.gb-sim .row button { x: y }').length, 1);
  assert.deepEqual(findUnwrapped(':where(.gb-sim) button, :where(.gb-sim) summary { x: y }'), []);
  assert.deepEqual(findUnwrapped('.gb-sim :is(button, textarea):focus-visible { x: y }'), []);
  assert.deepEqual(findUnwrapped('.gb-sim .gb-button { x: y }'), []);
});
