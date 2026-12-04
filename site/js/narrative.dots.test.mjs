// Unit tests for scene-dot wiring in site/js/narrative.js. Requirements: 1.6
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
  vm.runInContext(src, vm.createContext({ window: win }));
  return win.Gabriel.narrative;
}
const { init } = load();

const ids = ['scene-1', 'scene-2', 'scene-3'];

function el(id) {
  const classes = new Set();
  const attrs = {};
  return {
    id, classes, attrs,
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
    setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: (k) => { delete attrs[k]; },
  };
}

function fixture({ withDots = true } = {}) {
  const scenes = ids.map(el);
  const dots = {};
  if (withDots) ids.forEach((id) => { dots[id] = el('dot-' + id); });
  const doc = {
    scenes, dots,
    querySelectorAll: () => scenes,
    querySelector: (sel) => {
      const m = /^\[data-scene-dot="(.+)"\]$/.exec(sel);
      return m ? dots[m[1]] || null : null; // no .progress-nav in markup
    },
  };
  return doc;
}

function observerWin() {
  const win = { matchMedia: () => ({ matches: false }) };
  win.IntersectionObserver = function (cb) {
    win.fire = (entries) => cb(entries);
    this.observe = () => {};
  };
  return win;
}

const entry = (scene, ratio) => ({
  target: scene, isIntersecting: ratio > 0, intersectionRatio: ratio,
});

test('current scene dot gets is-current and aria-current', () => {
  const doc = fixture();
  const win = observerWin();
  init(doc, win);
  win.fire([entry(doc.scenes[1], 0.8)]);
  assert.ok(doc.dots['scene-2'].classes.has('is-current'));
  assert.equal(doc.dots['scene-2'].attrs['aria-current'], 'true');
  for (const id of ['scene-1', 'scene-3']) {
    assert.ok(!doc.dots[id].classes.has('is-current'));
    assert.equal(doc.dots[id].attrs['aria-current'], undefined);
  }
});

test('marking moves to the new current scene and clears the previous', () => {
  const doc = fixture();
  const win = observerWin();
  init(doc, win);
  win.fire([entry(doc.scenes[0], 0.9)]);
  assert.ok(doc.dots['scene-1'].classes.has('is-current'));
  win.fire([entry(doc.scenes[0], 0.1), entry(doc.scenes[2], 0.7)]);
  assert.ok(!doc.dots['scene-1'].classes.has('is-current'));
  assert.equal(doc.dots['scene-1'].attrs['aria-current'], undefined);
  assert.ok(doc.dots['scene-3'].classes.has('is-current'));
  assert.equal(doc.dots['scene-3'].attrs['aria-current'], 'true');
});

test('missing dots and progress nav are tolerated', () => {
  const doc = fixture({ withDots: false });
  const win = observerWin();
  init(doc, win);
  assert.doesNotThrow(() => win.fire([entry(doc.scenes[0], 0.9)]));
  assert.ok(doc.scenes[0].classes.has('in-view'));
});

test('no dot is marked when no scene is visible', () => {
  const doc = fixture();
  const win = observerWin();
  init(doc, win);
  win.fire([entry(doc.scenes[0], 0)]);
  assert.ok(ids.every((id) => !doc.dots[id].classes.has('is-current')));
});
