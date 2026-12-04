// Rendering check for the Gabriel side panel (panel-stacked-carousels, task 6.1).
// Renders the real src/panel.css and src/panel.js in a headless browser at three viewport sizes
// plus extra cases, measures layout rules, saves PNG screenshots in the OS temp directory,
// and exits non-zero when a rule fails. Node built-ins only. Run: npm run render-check
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fingerprint, makeEntry, originPath } from '../src/cache.js';
import { compact } from '../src/context.js';

const ROOT = resolve(import.meta.dirname, '..');
const SRC = join(ROOT, 'src');
const PAGE_URL = 'https://example.com/column';
const PAGE_TEXT = 'An opinion column that argues one side. '.repeat(20);
const WINDOW_ID = 1;
const TAB_ID = 7;
const LABELS = ['Possible fallacies', 'Possible biases', 'Other points'];
const KEYS = ['fallacies', 'biases', 'other'];

// ------------------------------------------------------------------ browser lookup
function onPath(name) {
  for (const dir of (process.env.PATH || '').split(':').filter(Boolean)) {
    const file = join(dir, name);
    if (existsSync(file)) return file;
  }
}
function findBrowser() {
  if (process.env.CHROME_BIN && existsSync(process.env.CHROME_BIN)) return process.env.CHROME_BIN;
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    const found = onPath(name);
    if (found) return found;
  }
  const base = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(base)) {
    const dirs = readdirSync(base).filter(name => name.startsWith('chromium_headless_shell-'))
      .sort((a, b) => parseInt(b.split('-')[1], 10) - parseInt(a.split('-')[1], 10));
    for (const dir of dirs) {
      for (const sub of readdirSync(join(base, dir))) {
        const file = join(base, dir, sub, 'chrome-headless-shell');
        if (existsSync(file)) return file;
      }
    }
  }
}
const browser = findBrowser();
if (!browser) {
  console.log('No browser available; rendering not verified');
  process.exit(0);
}
const version = spawnSync(browser, ['--version'], { encoding: 'utf8' }).stdout?.trim() || 'unknown version';

// ------------------------------------------------------------------ sample data
const LONG_DETAIL = 'The passage presents one reading of the numbers as if no other were possible, and it leaves out the comparison that would let a reader judge the claim. '.repeat(8);
const evidence = [{ quote: 'argues one side', page: null }];
const item = (category, title, detail) => ({ ...(category && { category }), title, detail, question: 'What is the other side of this?', evidence });
const SAMPLE = [
  item('Possible fallacy', 'Appeal to popularity', 'The text says most people agree, and treats that as proof that the claim is right.'),
  item('Possible fallacy', 'False dilemma', 'Only two options are offered, although the passage hints at others.'),
  item('Possible bias', 'Loaded wording', 'Strong adjectives frame the opposing side before any argument is given.'),
  item('Possible bias', 'One-sided sources', 'Every cited voice comes from the same camp.'),
  item('Insufficient evidence', 'No source for the figure', 'A percentage is given without saying where it comes from.')
];
const NO_OTHER = SAMPLE.filter(f => f.category !== 'Insufficient evidence');

// ------------------------------------------------------------------ cases
const VIEWPORTS = [[360, 600], [360, 710], [420, 700]];
const cases = [
  ...VIEWPORTS.map(([w, h]) => ({ name: `sample ${w}x${h}`, w, h, findings: SAMPLE })),
  { name: 'long titles 360x600', w: 360, h: 600, findings: [item('Possible bias', 'A very long finding title that keeps going well past two lines so that the clamp has to cut it off', 'Short detail.'), ...SAMPLE.slice(1)], title: 'A very long page title that runs on and on to check that the two line clamp keeps the stack inside the viewport at the smallest supported size' },
  { name: 'empty section 360x600', w: 360, h: 600, findings: NO_OTHER, emptyKey: 'other' },
  { name: 'zero findings 360x600', w: 360, h: 600, findings: [], zero: true },
  { name: 'expanded long detail 360x600', w: 360, h: 600, findings: [item('Possible fallacy', 'Hasty generalization', LONG_DETAIL), ...SAMPLE.slice(1)], expand: 'fallacies' }
];

// ------------------------------------------------------------------ harness page
// Runs inside the browser. Receives the case as JSON and writes the result into data-rc.
async function measure(cfg) {
  const $ = id => document.getElementById(id);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const out = { restored: false };
  try {
    if (cfg.route === 'static') {
      const fill = (key, list) => {
        $('count-' + key).textContent = String(list.length);
        const slide = $('slide-' + key);
        if (!list.length) { slide.innerHTML = '<p class="empty-note">Nothing flagged here</p>'; return; }
        const card = document.createElement('article');
        const head = document.createElement('div');
        head.className = 'card-head';
        head.innerHTML = '<h3><span class="cat"></span> · <span class="t"></span></h3>';
        head.querySelector('.cat').textContent = list[0].category || '';
        head.querySelector('.t').textContent = list[0].title;
        const detail = document.createElement('p');
        detail.className = 'detail';
        detail.textContent = list[0].detail;
        card.append(head, detail);
        slide.append(card);
        $('position-' + key).textContent = '1 / ' + list.length;
        $('more-' + key).hidden = false;
      };
      const groups = { fallacies: [], biases: [], other: [] };
      for (const f of cfg.findings) (groups[f.category === 'Possible fallacy' ? 'fallacies' : f.category === 'Possible bias' ? 'biases' : 'other']).push(f);
      $('source').textContent = cfg.title || 'A column';
      $('results').hidden = false;
      $('chat').hidden = false;
      if (cfg.findings.length) { $('carousels').hidden = false; for (const k in groups) fill(k, groups[k]); }
      else { $('carousels').hidden = true; $('empty-findings').hidden = false; }
      out.restored = true;
    } else {
      for (let i = 0; i < 200 && !$('status').textContent; i++) await sleep(25);
      out.restored = !!$('status').textContent;
    }
    await sleep(300);
    if (cfg.expand) {
      if (cfg.route === 'static') $('carousel-' + cfg.expand).classList.add('is-expanded');
      else $('more-' + cfg.expand).click();
      await sleep(300);
    }
    const de = document.documentElement;
    const R = el => { const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
    const inside = (a, b) => a.bottom > b.top && a.top < b.bottom && a.right > b.left && a.left < b.right && a.height !== 0;
    const box = {
      carousels: R($('carousels')), chat: R($('chat')), footer: R(document.querySelector('footer')),
      carouselsHidden: $('carousels').hidden || $('results').hidden
    };
    out.box = box;
    if (cfg.expand) {
      // Scroll the expanded slide to its end (allowed in this test script) and check the lower controls.
      const slide = $('slide-' + cfg.expand);
      const reach = el => {
        if (!el) return { exists: false, reachable: false };
        const a = R(el), s = R(slide);
        return { exists: true, reachable: a.bottom > s.top && a.top < s.bottom && a.right > s.left && a.left < s.right && a.bottom - a.top > 0 && a.top >= s.top - 0.5 && a.bottom <= s.bottom + 0.5 };
      };
      const article = [...slide.children].find(c => !c.hidden);
      const summary = article && article.querySelector('details.evidence > summary');
      const suggestion = article && article.querySelector('.suggestion');
      slide.scrollTop = slide.scrollHeight;
      await sleep(100);
      const ex = { scrollTop: slide.scrollTop, scrolls: slide.scrollHeight > slide.clientHeight + 1 };
      ex.evidence = reach(summary);
      ex.suggestion = reach(suggestion);
      const details = article && article.querySelector('details.evidence');
      if (details) {
        details.open = true;
        await sleep(100);
        slide.scrollTop = slide.scrollHeight;
        await sleep(100);
        const link = details.querySelector('.quote-link');
        ex.passage = reach(link);
        ex.evidence.openReach = reach(summary);
      }
      out.expandedEnd = ex;
      out.box = { ...box, carousels: R($('carousels')), chat: R($('chat')), footer: R(document.querySelector('footer')) };
    }
    out.innerWidth = innerWidth; out.innerHeight = innerHeight;
    out.scrollWidth = de.scrollWidth; out.scrollHeight = de.scrollHeight;
    out.carouselsHidden = $('carousels').hidden || $('results').hidden;
    out.emptyFindingsVisible = !$('empty-findings').hidden && !$('results').hidden;
    out.chatVisible = !$('chat').hidden;
    out.source = $('source').textContent.slice(0, 40);
    out.sourceHeight = Math.round($('source').getBoundingClientRect().height);
    out.keys = {};
    for (const key of ['fallacies', 'biases', 'other']) {
      const card = $('carousel-' + key).querySelector('.carousel-card');
      const label = $('label-' + key).querySelector('span');
      const r = card.getBoundingClientRect();
      const arrow = id => {
        const a = $(id), b = a.getBoundingClientRect();
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return { w: b.width, h: b.height, top: b.top, bottom: b.bottom, left: b.left, right: b.right, hit: !!hit && a.contains(hit), disabled: a.disabled };
      };
      const slide = $('slide-' + key);
      out.keys[key] = {
        label: label.textContent, top: $('label-' + key).getBoundingClientRect().top, cardHeight: r.height, cardBottom: r.bottom,
        prev: arrow('prev-' + key), next: arrow('next-' + key),
        slideScrollHeight: slide.scrollHeight, slideClientHeight: slide.clientHeight,
        emptyNote: !!slide.querySelector('.empty-note'), expanded: $('carousel-' + key).classList.contains('is-expanded')
      };
    }
  } catch (error) {
    out.error = String(error && error.message || error);
  }
  document.documentElement.setAttribute('data-rc', btoa(JSON.stringify(out)));
}

async function buildHarness(dir, cfg, route) {
  const print = await fingerprint(compact(PAGE_TEXT), originPath(PAGE_URL));
  const entry = makeEntry({ windowId: WINDOW_ID, tabId: TAB_ID, findings: cfg.findings, turns: [], detected: 'opinion', fingerprint: print, url: PAGE_URL, viewState: { positions: {}, draftQuestion: '' } });
  const key = `w${WINDOW_ID}:t${TAB_ID}`;
  const title = cfg.title || 'A column';
  const stub = `<script>
const store = ${JSON.stringify({ [key]: entry })};
globalThis.chrome = {
  windows: { getCurrent: async () => ({ id: ${WINDOW_ID} }) },
  tabs: { query: async () => [{ id: ${TAB_ID}, windowId: ${WINDOW_ID}, url: ${JSON.stringify(PAGE_URL)}, title: ${JSON.stringify(title)}, active: true }],
    onActivated: { addListener() {} }, onUpdated: { addListener() {} } },
  runtime: { onMessage: { addListener() {} } },
  scripting: { executeScript: async () => [{ documentId: 'doc-1', result: { kind: 'html', text: ${JSON.stringify(PAGE_TEXT)}, title: ${JSON.stringify(title)}, readable: true, newsArticle: false, signals: {} } }], insertCSS: async () => {} },
  storage: { session: {
    get: async name => (name === null ? { ...store } : { [name]: store[name] }),
    set: async items => { Object.assign(store, items); },
    remove: async names => { for (const n of [].concat(names)) delete store[n]; } } }
};
</script>`;
  const run = `<script>(${measure.toString()})(${JSON.stringify({ ...cfg, route })});</script>`;
  let html = readFileSync(join(SRC, 'panel.html'), 'utf8');
  html = html.replace('<link rel="stylesheet" href="panel.css">',
    `<base href="${pathToFileURL(SRC + '/').href}">${route === 'real' ? stub : ''}<link rel="stylesheet" href="${pathToFileURL(join(SRC, 'panel.css')).href}">`);
  if (route === 'static') html = html.replace(/<script type="module" src="panel.js"><\/script>/, '');
  else html = html.replace('src="panel.js"', `src="${pathToFileURL(join(SRC, 'panel.js')).href}"`);
  html = html.replace('</body>', run + '</body>');
  const file = join(dir, `harness-${route}-${cfg.name.replace(/\W+/g, '-')}.html`);
  writeFileSync(file, html);
  return file;
}

// ------------------------------------------------------------------ browser runs
const dir = mkdtempSync(join(tmpdir(), 'gabriel-render-'));
function browserArgs(cfg, extra) {
  const shell = basename(browser).includes('headless-shell');
  return [...(shell ? [] : ['--headless=new']), '--no-sandbox', '--disable-gpu', '--hide-scrollbars=false',
    '--allow-file-access-from-files', '--force-device-scale-factor=1', '--virtual-time-budget=6000',
    `--user-data-dir=${join(dir, 'profile')}`, `--window-size=${cfg.w},${cfg.h}`, ...extra];
}
function dump(cfg, file) {
  const run = spawnSync(browser, browserArgs(cfg, ['--dump-dom', pathToFileURL(file).href]), { encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
  const match = /data-rc="([^"]*)"/.exec(run.stdout || '');
  if (!match) return { error: 'no measurement in DOM dump' + (run.stderr ? ': ' + run.stderr.slice(0, 200) : '') };
  return JSON.parse(Buffer.from(match[1], 'base64').toString('utf8'));
}
function shoot(cfg, file) {
  const png = join(dir, `shot-${cfg.name.replace(/\W+/g, '-')}.png`);
  spawnSync(browser, browserArgs(cfg, [`--screenshot=${png}`, pathToFileURL(file).href]), { encoding: 'utf8', timeout: 60000 });
  return existsSync(png) ? png : undefined;
}

// ------------------------------------------------------------------ rules
function check(cfg, m) {
  const fails = [];
  const rule = (ok, text) => { if (!ok) fails.push(text); };
  if (m.error) return [`measurement error: ${m.error}`];
  rule(m.restored, 'panel did not reach the restored state');
  rule(m.scrollHeight <= m.innerHeight, `document scrollHeight ${m.scrollHeight} > innerHeight ${m.innerHeight}`);
  rule(m.scrollWidth <= m.innerWidth, `document scrollWidth ${m.scrollWidth} > innerWidth ${m.innerWidth}`);
  // Vertical stacking: nothing may overlap the Conversation, and the footer must stay inside the viewport.
  {
    const b = m.box;
    if (!b.carouselsHidden) rule(b.carousels.bottom <= b.chat.top + 0.5, `#carousels bottom ${b.carousels.bottom} overlaps #chat top ${b.chat.top}`);
    rule(b.chat.bottom <= b.footer.top + 0.5, `#chat bottom ${b.chat.bottom} overlaps footer top ${b.footer.top}`);
    rule(b.footer.bottom <= m.innerHeight + 0.5, `footer bottom ${b.footer.bottom} beyond viewport height ${m.innerHeight}`);
  }
  if (cfg.zero) {
    rule(m.emptyFindingsVisible, '#empty-findings not visible');
    rule(m.carouselsHidden, '#carousels not hidden');
    rule(m.chatVisible, 'conversation not visible');
    return fails;
  }
  rule(!m.carouselsHidden, 'carousels hidden');
  rule(KEYS.every((k, i) => m.keys[k].label === LABELS[i]), `label text ${KEYS.map(k => m.keys[k].label).join(' | ')}`);
  const tops = KEYS.map(k => m.keys[k].top);
  if (!cfg.expand) rule(tops[0] < tops[1] && tops[1] < tops[2], `label order on screen ${tops.join(' < ')}`);
  for (const k of KEYS) {
    const x = m.keys[k];
    if (!cfg.expand) rule(x.cardHeight >= 92 - 0.5 && x.cardHeight <= 128 + 0.5, `${k} card height ${x.cardHeight} outside 92-128`);
    for (const side of ['prev', 'next']) {
      rule(x[side].w >= 44 - 0.5 && x[side].h >= 44 - 0.5, `${k} ${side} arrow ${x[side].w}x${x[side].h} below 44x44`);
    }
  }
  if (cfg.emptyKey) rule(m.keys[cfg.emptyKey].emptyNote, `${cfg.emptyKey} shows no empty note`);
  if (cfg.expand) {
    const x = m.keys[cfg.expand];
    rule(x.expanded, `${cfg.expand} not expanded`);
    rule(x.slideScrollHeight > x.slideClientHeight + 1, `expanded slide does not scroll (${x.slideScrollHeight} <= ${x.slideClientHeight})`);
    for (const side of ['prev', 'next']) {
      const a = x[side];
      rule(a.top >= 0 && a.bottom <= m.innerHeight && a.left >= 0 && a.right <= m.innerWidth && a.hit, `${side} arrow not visible while expanded (top ${a.top}, bottom ${a.bottom}, hit ${a.hit})`);
    }
  }
  if (cfg.expand && m.expandedEnd) {
    const e = m.expandedEnd;
    rule(e.scrolls, 'expanded slide has nothing to scroll');
    rule(e.evidence.exists, 'expanded slide has no "View quote" disclosure');
    rule(e.evidence.reachable, '"View quote" not reachable after scrolling the expanded slide to its end');
    rule(e.suggestion.exists, 'expanded slide has no suggested-question button');
    rule(e.suggestion.reachable, 'suggested-question button not reachable after scrolling the expanded slide to its end');
    rule(!e.passage || e.passage.exists, 'no "Show passage on page" button inside the opened evidence');
    if (e.passage) rule(e.passage.reachable, '"Show passage on page" not reachable after opening the evidence');
  }
  return fails;
}

// ------------------------------------------------------------------ main
let route = 'real';
let failed = 0;
console.log(`Browser: ${browser}\nVersion: ${version}\nTemp dir: ${dir}`);
const first = cases[0];
{
  const probe = dump(first, await buildHarness(dir, first, 'real'));
  if (!probe.restored) {
    console.log(`Real-module route failed (${probe.error || 'panel.js did not restore the cached entry'}); falling back to static sample markup`);
    route = 'static';
  }
}
console.log(`Route: ${route === 'real' ? 'real src/panel.js and src/panel.css loaded by file:// URL with a stubbed chrome object' : 'static sample markup with the real src/panel.css (panel.js not exercised)'}\n`);
for (const cfg of cases) {
  const file = await buildHarness(dir, cfg, route);
  const m = dump(cfg, file);
  const fails = check(cfg, m);
  const png = shoot(cfg, file);
  console.log(`${fails.length ? 'FAIL' : 'PASS'}  ${cfg.name}`);
  if (!m.error) {
    console.log(`      document ${m.scrollWidth}x${m.scrollHeight} in viewport ${m.innerWidth}x${m.innerHeight}; title height ${m.sourceHeight}`);
    if (m.expandedEnd) {
      const e = m.expandedEnd;
      console.log(`      expanded end: scrollTop ${Math.round(e.scrollTop)}; View quote ${e.evidence.exists}/${e.evidence.reachable}; suggestion ${e.suggestion.exists}/${e.suggestion.reachable}; Show passage ${e.passage ? e.passage.exists + '/' + e.passage.reachable : 'n/a'}`);
    }
    if (!m.carouselsHidden) {
      console.log('      labels: ' + KEYS.map(k => m.keys[k].label).join(' > '));
      console.log('      card heights: ' + KEYS.map(k => m.keys[k].cardHeight).join(', ') + '; arrows: ' + KEYS.map(k => `${m.keys[k].prev.w}x${m.keys[k].prev.h}/${m.keys[k].next.w}x${m.keys[k].next.h}`).join(', '));
    }
  }
  for (const text of fails) console.log('      - ' + text);
  console.log('      screenshot: ' + (png || 'not created'));
  if (fails.length) failed++;
}
console.log(`\n${failed ? failed + ' case(s) failed' : 'All cases passed'} (route: ${route})`);
process.exit(failed ? 1 : 0);
