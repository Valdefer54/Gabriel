// Static integrity checks for the landing page. Files are read as text only.
// Requirements: 1.6, 2.1, 13.5, 14.3, 14.4, 16.1, 16.4, 17.2
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteDir = dirname(fileURLToPath(import.meta.url));

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

const allFiles = listFiles(siteDir);
const siteFiles = allFiles.filter((f) => !f.endsWith('.test.mjs'));
const html = readFileSync(join(siteDir, 'index.html'), 'utf8');

function tags(name) {
  return html.match(new RegExp('<' + name + '\\b[^>]*>', 'gi')) || [];
}
function attr(tag, name) {
  const m = tag.match(new RegExp('\\s' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'));
  return m ? (m[2] ?? m[3] ?? m[4]) : null;
}

test('index.html has exactly one h1', () => {
  assert.equal(tags('h1').length, 1);
});

test('every script has a relative src and none is a module', () => {
  const scripts = tags('script');
  assert.ok(scripts.length > 0);
  for (const s of scripts) {
    const src = attr(s, 'src');
    assert.ok(src, 'script without src: ' + s);
    assert.ok(!/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(src), 'non-relative src: ' + src);
    assert.notEqual((attr(s, 'type') || '').toLowerCase(), 'module', 'module script: ' + s);
  }
});

test('no script, link or img loads a third-party http(s) resource', () => {
  const loaders = [...tags('script'), ...tags('link'), ...tags('img')];
  for (const t of loaders) {
    for (const a of ['src', 'href']) {
      const v = attr(t, a);
      if (v) assert.ok(!/^(https?:)?\/\//i.test(v), 'third-party resource: ' + t);
    }
  }
  const css = siteFiles.filter((f) => f.endsWith('.css'));
  for (const f of css) {
    const text = readFileSync(f, 'utf8');
    assert.ok(!/@import\s+(url\()?["']?(https?:)?\/\//i.test(text), 'CSS import: ' + f);
    assert.ok(!/url\(\s*["']?(https?:)?\/\//i.test(text), 'CSS url(): ' + f);
  }
});

test('site files contain no analytics or key-like strings', () => {
  const banned = [
    /\bsk-[A-Za-z0-9_-]{8,}/,
    /DEEPSEEK_API_KEY/,
    /google-analytics|googletagmanager|gtag\(|\bga\(/i,
    /plausible\.io|segment\.com|mixpanel|hotjar|matomo|posthog|fullstory/i,
  ];
  for (const f of siteFiles) {
    const text = readFileSync(f, 'utf8');
    for (const re of banned) assert.ok(!re.test(text), f + ' matches ' + re);
  }
});

test('Scene ids appear in order', () => {
  const ids = ['scene-problem', 'scene-what', 'scene-trust', 'scene-simulator', 'scene-kiro', 'scene-run'];
  let last = -1;
  for (const id of ids) {
    const idx = html.indexOf('id="' + id + '"');
    assert.ok(idx > -1, 'missing ' + id);
    assert.ok(idx > last, id + ' is out of order');
    last = idx;
  }
});

test('total site file size is under 1 MB', () => {
  const total = siteFiles.reduce((sum, f) => sum + statSync(f).size, 0);
  assert.ok(total < 1024 * 1024, 'total bytes: ' + total);
});

// Requirements: 7.1, 7.2, 7.3, 7.4, 7.5
function stripComments(t) {
  return t.replace(/\/\*[\s\S]*?\*\//g, '');
}
function ruleBlocks(css, selectorRe) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    if (selectorRe.test(m[1].trim())) out.push(m[2]);
  }
  return out;
}
const simCss = stripComments(readFileSync(join(siteDir, 'css', 'simulator.css'), 'utf8'));

test('.gb-stage declares height 100vh followed by 100dvh and no max-width other than none', () => {
  const blocks = ruleBlocks(simCss, /^\.gb-sim\s*>\s*\.gb-stage$/);
  assert.ok(blocks.length > 0, '.gb-sim > .gb-stage rule not found');
  const body = blocks.join('\n');
  const heights = [...body.matchAll(/(^|[\s;])height:\s*([^;]+);/g)].map((m) => m[2].trim());
  const iv = heights.indexOf('100vh');
  const id = heights.indexOf('100dvh');
  assert.ok(iv > -1, 'height: 100vh missing');
  assert.ok(id > iv, 'height: 100dvh must follow height: 100vh');
  for (const m of body.matchAll(/max-width:\s*([^;]+);/g)) {
    assert.equal(m[1].trim(), 'none', 'max-width on stage must be none');
  }
});

test('wide-viewport panel column is clamp(min, vw, max) with min and max within 340-400px', () => {
  const m = simCss.match(/@media\s*\(\s*min-width:\s*45rem\s*\)\s*\{\s*\.gb-stage-body\s*\{([^}]*)\}/);
  assert.ok(m, 'wide-viewport .gb-stage-body rule not found');
  const col = m[1].match(/grid-template-columns:\s*([^;]+);/);
  assert.ok(col, 'grid-template-columns not set');
  const c = col[1].match(/clamp\(\s*(\d+)px\s*,\s*[^,]+,\s*(\d+)px\s*\)/);
  assert.ok(c, 'panel column is not clamp(Npx, X, Npx)');
  const min = Number(c[1]);
  const max = Number(c[2]);
  assert.ok(min >= 340 && min <= 400, 'min outside 340-400: ' + min);
  assert.ok(max >= 340 && max <= 400, 'max outside 340-400: ' + max);
  assert.ok(min <= max, 'min exceeds max');
  assert.ok(!/\.gb-workspace/.test(simCss), '.gb-workspace still styled');
});

test('#simulator-honesty and the footer carry the live-analysis disclosure, not "sends nothing"', () => {
  const honesty = html.match(/<p[^>]*id="simulator-honesty"[^>]*>([\s\S]*?)<\/p>/);
  const footer = html.match(/<footer\b[\s\S]*?<\/footer>/);
  assert.ok(honesty && footer, 'honesty paragraph or footer missing');
  const sentence = /These pages are simulations\. Pressing Start analysis sends the text of the simulated page to a server that runs the analysis\. Nothing else is collected/;
  assert.match(honesty[1], sentence);
  assert.match(footer[0], sentence);
  assert.doesNotMatch(html, /sends nothing|entirely in the browser|prepared examples/i);
});

test('Simulator Scene has a visually hidden h2 and the honesty note follows the simulator root', () => {
  const scene = html.match(/<section\b[^>]*id="scene-simulator"[^>]*>[\s\S]*?<\/section>/);
  assert.ok(scene, 'simulator scene not found');
  const h2 = scene[0].match(/<h2\b[^>]*>/);
  assert.ok(h2, 'Simulator Scene has no h2');
  assert.match(attr(h2[0], 'class') || '', /(^|\s)visually-hidden(\s|$)/);
  const root = html.indexOf('id="simulator-root"');
  const honesty = html.indexOf('id="simulator-honesty"');
  assert.ok(root > -1 && honesty > -1, 'simulator-root or simulator-honesty missing');
  assert.ok(honesty > root, '#simulator-honesty must come after #simulator-root');
});

// Requirements: 1.1, 1.5, 11.4
test('index.html has a Brand_Mark with the PNG icon and no header or progress nav', () => {
  assert.match(html, /class="brand-mark"/);
  const mark = html.match(/<div class="brand-mark">[\s\S]*?<\/div>/);
  assert.ok(mark, 'brand-mark block not found');
  assert.match(mark[0], /src="\.\.\/src\/icons\/gabriel-[0-9]+\.png"/);
  assert.match(mark[0], />Gabriel</);
  assert.ok(!/site-header/.test(html), 'site-header still present');
  assert.ok(!/progress-nav/.test(html), 'progress-nav still present');
  assert.equal(tags('header').length, 0, 'unexpected <header>');
  const nav = html.match(/<nav\b[^>]*>/gi) || [];
  assert.equal(nav.length, 0, 'unexpected <nav>');
});

// Requirements: 1.2, 11.4
test('narrative.css positions .brand-mark fixed or sticky', () => {
  const css = readFileSync(join(siteDir, 'css', 'narrative.css'), 'utf8');
  const m = css.match(/(^|\n)\.brand-mark\s*\{([^}]*)\}/);
  assert.ok(m, '.brand-mark rule not found');
  assert.match(m[2], /position:\s*(fixed|sticky)\s*;/);
  assert.ok(!/\.site-header|\.progress-nav/.test(css), 'old header rules remain');
});

// Requirements: 10.1, 10.3
test('the three renderer scripts and stylesheets are linked as classic relative files', () => {
  for (const n of ['atlantic', 'x', 'uber']) {
    assert.ok(html.includes('src="js/renderer-' + n + '.js"'), 'missing script for ' + n);
    assert.ok(html.includes('href="css/renderer-' + n + '.css"'), 'missing stylesheet for ' + n);
  }
});

// Requirements: 10.2
test('package.json dependencies are unchanged', () => {
  const pkg = JSON.parse(readFileSync(join(siteDir, '..', 'package.json'), 'utf8'));
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['fflate', 'pdfjs-dist']);
});
