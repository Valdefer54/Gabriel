// Unit tests for site/js/narrative.js. Requirements: 2.3
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'narrative.js'),
  'utf8'
);

function load() {
  const win = {};
  const sandbox = { window: win };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return win.Gabriel.narrative;
}

const { selectCurrentScene, init } = load();
const order = ['scene-1', 'scene-2', 'scene-3'];

test('map of ratios: highest ratio wins', () => {
  assert.equal(selectCurrentScene({ 'scene-1': 0.2, 'scene-2': 0.7, 'scene-3': 0.4 }, order), 'scene-2');
});

test('array input with ratio and intersectionRatio', () => {
  assert.equal(
    selectCurrentScene([{ id: 'scene-1', ratio: 0.3 }, { id: 'scene-3', intersectionRatio: 0.6 }], order),
    'scene-3'
  );
});

test('ties go to the earlier scene', () => {
  assert.equal(selectCurrentScene({ 'scene-3': 0.5, 'scene-2': 0.5 }, order), 'scene-2');
});

test('none visible returns null', () => {
  assert.equal(selectCurrentScene({ 'scene-1': 0, 'scene-2': 0 }, order), null);
  assert.equal(selectCurrentScene({}, order), null);
  assert.equal(selectCurrentScene([], order), null);
  assert.equal(selectCurrentScene(null, order), null);
});

test('isIntersecting false counts as not visible', () => {
  assert.equal(
    selectCurrentScene({ 'scene-1': { isIntersecting: false, intersectionRatio: 0.9 }, 'scene-2': { isIntersecting: true, intersectionRatio: 0.1 } }, order),
    'scene-2'
  );
  assert.equal(selectCurrentScene([{ id: 'scene-1', isIntersecting: false, ratio: 1 }], order), null);
});

test('unknown ids are ignored', () => {
  assert.equal(selectCurrentScene({ 'scene-x': 1, 'scene-2': 0.1 }, order), 'scene-2');
  assert.equal(selectCurrentScene({ 'scene-x': 1 }, order), null);
});

function stubDoc(ids) {
  const scenes = ids.map((id) => {
    const classes = new Set();
    return { id, classes, classList: { add: (c) => classes.add(c) } };
  });
  return {
    scenes,
    querySelectorAll: () => scenes,
    querySelector: () => null,
  };
}

test('init reveals all scenes under reduced motion', () => {
  const doc = stubDoc(order);
  const win = {
    matchMedia: () => ({ matches: true }),
    IntersectionObserver: function () { this.observe = () => {}; },
  };
  init(doc, win);
  assert.ok(doc.scenes.every((s) => s.classes.has('in-view')));
});

test('init reveals all scenes without IntersectionObserver', () => {
  const doc = stubDoc(order);
  init(doc, { matchMedia: () => ({ matches: false }) });
  assert.ok(doc.scenes.every((s) => s.classes.has('in-view')));
});
