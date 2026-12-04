import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');

const NOTICE = 'Starting an analysis sends the text to DeepSeek.';
const SCROLL_SELECTORS = new Set(['#turns-region.scrolls', '.slide.expanded-scroll']);

function cssRules(css) {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(stripped))) {
    rules.push({
      selectors: m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean),
      body: m[2],
    });
  }
  return rules;
}

const allowedSelectors = (rule) => rule.selectors.every((s) => SCROLL_SELECTORS.has(s));

test('the DeepSeek notice sentence appears in no panel or site file (6.7, 6.16)', () => {
  for (const f of ['src/panel.html', 'src/panel.js', 'site/js/panel.js', 'site/index.html']) {
    assert.ok(!read(f).includes(NOTICE), `${f} contains the removed notice`);
  }
});

test('src/panel.html has no <small> carrying the notice (6.7)', () => {
  const html = read('src/panel.html');
  for (const m of html.matchAll(/<small\b[^>]*>([\s\S]*?)<\/small>/gi)) {
    assert.ok(!m[1].includes(NOTICE), `<small> contains the notice: ${m[0]}`);
  }
});

test('src/panel.css limits overflow:auto and max-height to the scroll selectors (7.1, 7.2)', () => {
  const rules = cssRules(read('src/panel.css'));
  assert.ok(rules.length > 0);
  for (const rule of rules) {
    const sel = rule.selectors.join(', ');
    if (/overflow(-y)?\s*:\s*auto/i.test(rule.body)) {
      assert.ok(allowedSelectors(rule), `overflow:auto not allowed on "${sel}"`);
    }
    const mh = rule.body.match(/max-height\s*:\s*([^;]+)/i);
    if (mh && mh[1].trim() !== 'none') {
      assert.ok(allowedSelectors(rule), `max-height:${mh[1].trim()} not allowed on "${sel}"`);
    }
  }
});

test('src/panel.css gives pre no max-height or overflow (7.2)', () => {
  for (const rule of cssRules(read('src/panel.css'))) {
    if (rule.selectors.some((s) => /(^|[\s>+~])pre\b/.test(s))) {
      assert.ok(!/max-height|overflow/i.test(rule.body), `pre rule limits height: ${rule.selectors.join(', ')}`);
    }
  }
});

test('src/panel.js scrolls only by assigning scrollTop on #turns-region (2.12)', () => {
  const js = read('src/panel.js');
  assert.ok(!/scrollIntoView|scrollTo\s*\(|scrollBy\s*\(/.test(js), 'forbidden scroll call found');
  for (const m of js.matchAll(/^.*\.scrollTop\s*=(?!=).*$/gm)) {
    assert.match(m[0], /\$\(\s*['"]turns-region['"]\s*\)\.scrollTop/, `scrollTop assigned off turns-region: ${m[0].trim()}`);
  }
});

test('src/manifest.json permissions are exactly activeTab, scripting, sidePanel, storage', () => {
  const manifest = JSON.parse(read('src/manifest.json'));
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'sidePanel', 'storage']);
});

test('server/analysis.mjs keeps categories, validation and quote-boundary check (spec does not change it)', () => {
  const src = read('server/analysis.mjs');
  const list = (name) => {
    const m = src.match(new RegExp(`const ${name} = \\[([^\\]]*)\\]`));
    assert.ok(m, `${name} defined`);
    return m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, ''));
  };
  assert.deepEqual(list('newsCategories'), ['Possible bias', 'Possible fallacy', 'Insufficient evidence']);
  assert.deepEqual(list('tweetCategories'), ['News', 'Opinion', 'Meme or humor', 'Possible sarcasm', 'Possible ragebait', 'Possible hate speech', 'Possible fallacy']);
  assert.match(src, /export function validateInput\(/);
  assert.match(src, /export function verifyOutput\(/);
  assert.match(src, /function containsQuote\(/);
});

const EMPTY_TEXT = 'Gabriel found no concrete points to flag in this text.';

test('src/panel.html has a hidden #empty-findings element with the exact empty-findings text', () => {
  const html = read('src/panel.html');
  const m = html.match(/<([a-z0-9]+)\b([^>]*\bid="empty-findings"[^>]*)>([\s\S]*?)<\/\1>/i);
  assert.ok(m, '#empty-findings element present');
  assert.match(m[2], /\bhidden\b/, '#empty-findings is initially hidden');
  assert.equal(m[3].trim(), EMPTY_TEXT);
  assert.equal(html.split(EMPTY_TEXT).length - 1, 1, 'text appears exactly once');
});

test('src/panel.js references empty-findings', () => {
  assert.match(read('src/panel.js'), /['"]empty-findings['"]/);
});

// ---- Stacked carousels: static structure checks (panel.html) ----

const KEYS = ['fallacies', 'biases', 'other'];
const html = () => read('src/panel.html');

test('src/panel.html has no tab roles (1.2)', () => {
  assert.doesNotMatch(html(), /role\s*=\s*["'](tablist|tab|tabpanel)["']/i);
});

test('src/panel.html lists the carousels in Display_Order: fallacies, biases, other (1.2)', () => {
  const found = [...html().matchAll(/<section\b[^>]*\bid="carousel-([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(found, KEYS);
});

test('src/panel.html has the full id set for each key (2.3, 2.4)', () => {
  const h = html();
  for (const key of KEYS) {
    for (const prefix of ['carousel', 'prev', 'next', 'more', 'position', 'position-text', 'slide', 'label', 'count']) {
      assert.ok(h.includes(`id="${prefix}-${key}"`), `missing id ${prefix}-${key}`);
    }
  }
});

test('src/panel.html: each carousel is a group with roledescription "carousel" (2.11)', () => {
  const h = html();
  for (const key of KEYS) {
    const m = h.match(new RegExp(`<section\\b[^>]*\\bid="carousel-${key}"[^>]*>`));
    assert.ok(m, `carousel-${key} present`);
    assert.match(m[0], /\brole="group"/);
    assert.match(m[0], /\baria-roledescription="carousel"/);
  }
});

test('src/panel.html: arrow buttons have aria-label, an aria-hidden svg and no Unicode arrow characters (2.3, 2.4)', () => {
  const h = html();
  for (const key of KEYS) {
    for (const dir of ['prev', 'next']) {
      const m = h.match(new RegExp(`<button\\b[^>]*\\bid="${dir}-${key}"[^>]*>([\\s\\S]*?)</button>`));
      assert.ok(m, `${dir}-${key} button present`);
      assert.match(m[0], /\baria-label="[^"]+"/, `${dir}-${key} aria-label`);
      assert.match(m[1], /<svg\b[^>]*\baria-hidden="true"/, `${dir}-${key} svg aria-hidden`);
      assert.doesNotMatch(m[0], /[\u2190-\u21FF]/, `${dir}-${key} has a Unicode arrow`);
    }
  }
});

test('src/panel.html Conversation order: heading, turns region, label, textarea, #send', () => {
  const h = html();
  const chat = h.slice(h.indexOf('<section id="chat"'));
  const at = (s) => {
    const i = chat.indexOf(s);
    assert.ok(i >= 0, `${s} present in #chat`);
    return i;
  };
  const order = [at('<h2>Conversation</h2>'), at('id="turns-region"'), at('<label for="question">'), at('<textarea id="question"'), at('id="send"')];
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

// ---- Stacked carousels: static checks (panel.css) ----

const css = () => read('src/panel.css');

// Returns the body of each at-rule block whose prelude matches `re` (brace matching).
function atBlocks(src, re) {
  const text = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const starts = /@media[^{]*\{/g;
  let m;
  while ((m = starts.exec(text))) {
    if (!re.test(m[0])) continue;
    let depth = 1;
    let i = starts.lastIndex;
    while (i < text.length && depth) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') depth--;
      i++;
    }
    out.push(text.slice(starts.lastIndex, i - 1));
  }
  return out;
}

test('src/panel.css opens with a Design system comment naming the tokens (8.1)', () => {
  const first = css().match(/\/\*([\s\S]*?)\*\//);
  assert.ok(first, 'a comment exists');
  assert.match(first[1], /Design system/i);
  for (const t of ['--ink', '--muted', '--line', '--line-strong', '--paper', '--surface', '--accent', '--tint']) {
    assert.ok(first[1].includes(t), `comment names ${t}`);
  }
});

test('src/panel.css .carousel-arrow is 44px by 44px (2.4)', () => {
  const rules = cssRules(css()).filter((r) => r.selectors.includes('.carousel-arrow'));
  assert.ok(rules.length > 0);
  const body = rules.map((r) => r.body).join(';');
  assert.match(body, /(^|[;\s])width\s*:\s*44px/);
  assert.match(body, /(^|[;\s])height\s*:\s*44px/);
});

test('src/panel.css --card-h clamps between 92px and 128px (5.2)', () => {
  assert.match(css(), /--card-h\s*:\s*clamp\(\s*92px\s*,[^;]*,\s*128px\s*\)/);
});

test('src/panel.css has no side borders on .carousel-card, .carousel-label or .slide (8.5)', () => {
  const targets = new Set(['.carousel-card', '.carousel-label', '.slide']);
  for (const rule of cssRules(css())) {
    if (rule.selectors.some((s) => targets.has(s))) {
      assert.doesNotMatch(rule.body, /border-(left|right)\s*:/i, `side border on ${rule.selectors.join(', ')}`);
    }
  }
});

test('src/panel.css has no background-clip:text (8.6)', () => {
  assert.doesNotMatch(css(), /background-clip\s*:\s*text/i);
});

test('src/panel.css: every shadow has a non-zero blur (8.6)', () => {
  const text = css().replace(/\/\*[\s\S]*?\*\//g, '');
  const values = [...text.matchAll(/(?:box-shadow|--shadow-[a-z-]+)\s*:\s*([^;}]+)/gi)].map((m) => m[1].trim());
  assert.ok(values.length > 0);
  for (const value of values) {
    if (/^(none|var\()/i.test(value)) continue;
    for (const shadow of value.split(/,(?![^(]*\))/)) {
      const lengths = shadow.replace(/rgba?\([^)]*\)/gi, '').match(/-?\d*\.?\d+(?:px)?/g) || [];
      assert.ok(lengths.length >= 3, `shadow needs a blur: ${shadow.trim()}`);
      assert.ok(parseFloat(lengths[2]) > 0, `zero blur: ${shadow.trim()}`);
    }
  }
});

test('src/panel.css fit rules sit inside the min-width:360px and min-height:600px media query (5.8)', () => {
  const src = css();
  const fit = atBlocks(src, /min-width\s*:\s*360px\)\s*and\s*\(\s*min-height\s*:\s*600px/);
  assert.ok(fit.length > 0, 'fit media query present');
  assert.ok(fit.some((b) => /html,\s*body\s*\{[^}]*height\s*:\s*100dvh[^}]*overflow\s*:\s*hidden/.test(b)), 'html, body lock is inside the query');
  const outside = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const top = cssRules(outside).filter((r) => !fit.some((b) => b.includes(r.body)));
  for (const rule of top) {
    assert.ok(!(/height\s*:\s*100dvh/.test(rule.body) && /overflow\s*:\s*hidden/.test(rule.body)), `viewport lock outside the query: ${rule.selectors.join(', ')}`);
  }
});

test('src/panel.css reduced-motion block names .carousel-arrow (8.8)', () => {
  const blocks = atBlocks(css(), /prefers-reduced-motion\s*:\s*reduce/);
  assert.ok(blocks.length > 0);
  assert.ok(blocks.some((b) => b.includes('.carousel-arrow')));
});

// ---- Removed tab scheme ----

test('no src file other than panel.css mentions sections-tabs; panel.js has no tab-/panel- ids (1.2)', () => {
  for (const f of ['src/panel.html', 'src/panel.js', 'src/sections.js', 'src/background.js', 'src/cache.js', 'src/context.js', 'src/extract.js']) {
    assert.ok(!read(f).includes('sections-tabs'), `${f} mentions sections-tabs`);
  }
  assert.doesNotMatch(read('src/panel.js'), /\btab-|\bpanel-/);
});
