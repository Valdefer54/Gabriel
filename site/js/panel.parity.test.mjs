// Panel_Mirror parity (Requirements 17.1, 17.2, 17.6, 17.8, 17.10, 19.8).
// src/panel.html is read as TEXT only (never imported or executed). The Panel_Mirror is
// built by the real site/js/panel.js in a node:vm sandbox with a small fake DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const siteDir = join(here, '..');
const realHtml = readFileSync(join(siteDir, '..', 'src', 'panel.html'), 'utf8')
  .replace(/<!--[\s\S]*?-->/g, '');

// ---- facts read from the real panel.html (text only) ----
const realIds = [...realHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const realKeys = [...realHtml.matchAll(/<section id="carousel-(\w+)" class="carousel"/g)].map((m) => m[1]);
const realLabels = [...realHtml.matchAll(/<h2 id="label-\w+"[^>]*>[\s\S]*?<span>([^<]+)<\/span>/g)].map((m) => m[1]);
const realStart = /<button id="analyze"[^>]*>([^<]+)</.exec(realHtml)[1];
const realMore = /<button id="more-fallacies"[^>]*>([^<]+)</.exec(realHtml)[1];
const realAsk = /<button id="send"[^>]*>([^<]+)</.exec(realHtml)[1];
const realClasses = new Set(
  [...realHtml.matchAll(/\bclass="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/))
);

// ---- fake DOM ----
class FakeNode {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.attributes = {};
    this.childNodes = [];
    this.listeners = {};
    this.parentNode = null;
    this.className = '';
    this.hidden = false;
    this.disabled = false;
    this.id = '';
    this._text = '';
  }
  get textContent() { return this._text + this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.childNodes = []; this._text = String(v); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  removeAttribute(k) { delete this.attributes[k]; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  appendChild(c) { c.parentNode = this; this.childNodes.push(c); return c; }
  append(...cs) {
    cs.forEach((c) => this.appendChild(typeof c === 'string' ? Object.assign(new FakeNode('#text'), { _text: c }) : c));
  }
  focus() {}
  querySelectorAll(sel) {
    const out = [];
    const visit = (n) => n.childNodes.forEach((c) => {
      if (sel.startsWith('.') && String(c.className).split(/\s+/).includes(sel.slice(1))) out.push(c);
      visit(c);
    });
    visit(this);
    return out;
  }
}

function walk(node, fn) {
  node.childNodes.forEach((c) => { fn(c); walk(c, fn); });
}
function all(root) {
  const out = [];
  walk(root, (n) => out.push(n));
  return out;
}
function classesOf(n) {
  return `${n.className || ''} ${n.attributes.class || ''}`.split(/\s+/).filter(Boolean);
}
function idsOf(root) {
  return all(root).map((n) => n.id).filter(Boolean);
}

function load() {
  const document = {
    createElement: (t) => new FakeNode(t),
    createElementNS: (_ns, t) => new FakeNode(t),
    createTextNode: (t) => Object.assign(new FakeNode('#text'), { _text: String(t) })
  };
  const win = {};
  const ctx = vm.createContext({ window: win, document });
  vm.runInContext(readFileSync(join(here, 'panel.js'), 'utf8'), ctx, { filename: 'panel.js' });
  return win.Gabriel.panel;
}

const finding = {
  category: 'Possible fallacy',
  title: 'Appeal to fear',
  explanation: 'The text relies on fear.',
  question: 'What evidence is given?',
  quotes: [{ quote: 'q', page: 1, match: 'unique' }]
};

// Builds the panel in the real document order: loading, header, status, results, chat, footer.
function buildPanel(findings = []) {
  const P = load();
  const root = new FakeNode('div');
  root.append(
    P.renderLoading({ stage: 0, logoSrc: 'x.png' }),
    P.renderHeader({ title: 'Reading this tab…' }),
    P.renderStatus(''),
    P.renderCarousels({ findings }),
    P.renderConversation({ turns: [], onAsk() {} }),
    P.renderUpload()
  );
  return { P, root };
}

test('real panel.html facts were extracted', () => {
  assert.deepEqual(realKeys, ['fallacies', 'biases', 'other']);
  assert.deepEqual(realLabels, ['Possible fallacies', 'Possible biases', 'Other points']);
  assert.ok(realIds.length > 30);
});

test('Panel_Mirror ids match src/panel.html in the same order', () => {
  const { root } = buildPanel();
  assert.deepEqual(idsOf(root), realIds);
});

test('Panel_Mirror carousel keys and labels match, in order', () => {
  const { P, root } = buildPanel();
  assert.deepEqual([...P.SECTION_DISPLAY.map((s) => s.key)], realKeys);
  assert.deepEqual([...P.SECTION_DISPLAY.map((s) => s.label)], realLabels);
  const labels = all(root).filter((n) => classesOf(n).includes('carousel-label')).map((h) => h.childNodes[1].textContent);
  assert.deepEqual(labels, realLabels);
  const sections = all(root).filter((n) => classesOf(n).includes('carousel')).map((n) => n.id);
  assert.deepEqual(sections, realKeys.map((k) => `carousel-${k}`));
});

test('button texts match the real panel', () => {
  const { root } = buildPanel();
  const byId = (id) => all(root).find((n) => n.id === id);
  assert.equal(byId('analyze').textContent, realStart);
  assert.equal(byId('more-fallacies').textContent, realMore);
  assert.equal(byId('send').textContent, realAsk);
  assert.equal(byId('analyze-anyway').textContent, /id="analyze-anyway"[^>]*>([^<]+)</.exec(realHtml)[1]);
  assert.equal(byId('empty-findings').textContent, /id="empty-findings"[^>]*>([^<]+)</.exec(realHtml)[1]);
});

test('every class used in the real panel.html markup appears in the Panel_Mirror', () => {
  const { root } = buildPanel([finding]);
  const used = new Set(all(root).flatMap(classesOf));
  for (const cls of realClasses) assert.ok(used.has(cls), `class ${cls} is rendered`);
});

test('finding cards render the mirrored classes', () => {
  const { root } = buildPanel([finding]);
  const used = new Set(all(root).flatMap(classesOf));
  for (const cls of ['card-head', 'cat', 'title', 'detail', 'evidence', 'quote-link', 'suggestion']) {
    assert.ok(used.has(cls), `class ${cls} is rendered`);
  }
});

test('the upload control never opens a picker and explains itself in #info', () => {
  const { P, root } = buildPanel();
  const input = all(root).find((n) => n.id === 'file');
  const info = all(root).find((n) => n.id === 'info');
  assert.equal(input.getAttribute('type') ?? input.type, 'file');
  let prevented = false;
  let picked = false;
  input.click = () => { picked = true; };
  input.listeners.click.forEach((fn) => fn({ preventDefault() { prevented = true; } }));
  assert.ok(prevented, 'click default is prevented');
  assert.equal(picked, false);
  assert.equal(info.textContent, 'The simulator analyzes only the three simulated pages.');
  assert.equal(P.UPLOAD_MESSAGE, info.textContent);
});

test('site-only additions carry data-site-addition and the real ids do not', () => {
  const { P, root } = buildPanel([finding]);
  const log = P.renderVerificationLog({ entries: [] });
  const source = P.renderSourceLabel('prepared');
  assert.equal(log.getAttribute('data-site-addition'), 'true');
  assert.equal(source.getAttribute('data-site-addition'), 'true');
  // Everything in the mirrored panel has a real counterpart: no unmarked extra ids.
  for (const n of all(root)) {
    if (n.id) assert.ok(realIds.includes(n.id) || /^detail-\d+$/.test(n.id), `${n.id} is a real id`);
    assert.equal(n.getAttribute('data-site-addition'), null);
  }
});

test('panel.js and panel-mirror.css contain no import, fetch or URL pointing at src/ or server/', () => {
  const target = String.raw`[^'"\s)]*(?:src|server)/[^'"\s)]*`;
  const patterns = [
    new RegExp(String.raw`\bimport\b[^;\n]*['"]${target}['"]`),
    new RegExp(String.raw`\brequire\s*\(\s*['"]${target}['"]`),
    new RegExp(String.raw`\bfetch\s*\(`),
    new RegExp(String.raw`\bXMLHttpRequest\b`),
    new RegExp(String.raw`url\(\s*['"]?${target}`),
    new RegExp(String.raw`@import`),
    new RegExp(String.raw`https?://(?!www\.w3\.org/)`)
  ];
  for (const file of [join(here, 'panel.js'), join(siteDir, 'css', 'panel-mirror.css')]) {
    const text = readFileSync(file, 'utf8');
    for (const p of patterns) assert.doesNotMatch(text, p, `${file} matches ${p}`);
  }
});
