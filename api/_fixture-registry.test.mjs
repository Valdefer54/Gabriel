// Fixture_Text_Registry drift test (Requirement 19.6).
// Loads site/js/fixtures.js in a node:vm sandbox and checks that each registry
// text equals the fixture text joined with '\n', as live.js registryText() will.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FIXTURE_IDS, registryEntry } from './_fixture-registry.mjs';

const siteJs = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const sandbox = { window: {} };
vm.createContext(sandbox);
for (const file of ['quote-verifier.js', 'fixtures.js']) {
  vm.runInContext(readFileSync(join(siteJs, file), 'utf8'), sandbox, { filename: file });
}
const { fixtures } = sandbox.window.Gabriel;

const LAB_ID = { atlantic: 'atlantic', x: 'x-post', uber: 'uber-terms' };
const MODE = { atlantic: 'noticia', x: 'tweet', uber: 'terminos' };

function units(fixture) {
  return fixture.kind === 'thread'
    ? [...fixture.posts].sort((a, b) => a.index - b.index).map((p) => ({ page: p.index, text: p.text }))
    : fixture.pages.map((p) => ({ page: p.page, text: p.text }));
}
const registryText = (fixture) => units(fixture).map((u) => u.text).join('\n');

test('FIXTURE_IDS lists the three registry ids', () => {
  assert.deepEqual([...FIXTURE_IDS], ['atlantic', 'x', 'uber']);
});

for (const id of ['atlantic', 'x', 'uber']) {
  test(`registry text for "${id}" equals the Lab_Fixture text joined with newline`, () => {
    const fixture = fixtures.find((f) => f.id === LAB_ID[id]);
    assert.ok(fixture, `Lab_Fixture ${LAB_ID[id]} exists`);
    const entry = registryEntry(id);
    assert.ok(entry);
    assert.equal(entry.text, registryText(fixture));
    // JSON compare: sandbox objects have a different realm's prototypes.
    assert.equal(
      JSON.stringify(entry.pages.map((p) => ({ page: p.page, text: p.text }))),
      JSON.stringify(units(fixture))
    );
  });

  test(`registry mode for "${id}" is ${MODE[id]}`, () => {
    assert.ok(['noticia', 'tweet', 'terminos'].includes(registryEntry(id).mode));
    assert.equal(registryEntry(id).mode, MODE[id]);
  });
}

test('unknown ids return undefined, including inherited property names', () => {
  for (const id of ['nope', '', 'ATLANTIC', 'constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    assert.equal(registryEntry(id), undefined, id);
  }
});
