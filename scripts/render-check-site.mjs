// Rendering check for the Gabriel landing page (landing-realistic-lab, task 20.1).
// Loads site/index.html by file:// URL in a headless browser at four viewport sizes, measures
// layout rules from a --dump-dom run, saves PNG screenshots under render-output/site/ (git-ignored),
// and exits non-zero when a rule fails. Same spawnSync pattern as scripts/render-check.mjs.
// Run: npm run render-check-site
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
const SITE = join(ROOT, 'site');
const OUT = join(ROOT, 'render-output', 'site');
const VIEWPORTS = [[1440, 900], [1024, 768], [390, 844], [320, 640]];
const FIXTURES = [
  {
    id: 'atlantic', rootClass: 'gba-page',
    chrome: ['gba-utility', 'gba-util-search', 'gba-util-signin', 'gba-subscribe', 'gba-masthead', 'gba-nav', 'gba-layout',
      'gba-article', 'gba-sidebar', 'gba-sidebar-item', 'gba-player', 'gba-footer', 'gba-footer-col', 'gba-consent'],
    sticky: ['gba-utility', 'gba-masthead']
  },
  {
    id: 'x-post', rootClass: 'gbx-page',
    chrome: ['gbx-rail', 'gbx-rail-nav', 'gbx-rail-item', 'gbx-rail-post', 'gbx-timeline', 'gbx-aside', 'gbx-search', 'gbx-happening',
      'gbx-trend', 'gbx-actions', 'gbx-action-reply', 'gbx-action-repost', 'gbx-action-heart', 'gbx-action-chart', 'gbx-action-share',
      'gbx-signup', 'gbx-footer-links'],
    sticky: ['gbx-topbar', 'gbx-rail'],
    // Chrome the renderer hides by design when its own container (the Replica_Viewport) is this many rem wide or narrower.
    collapses: { 'gbx-aside': 56, 'gbx-search': 56, 'gbx-happening': 56, 'gbx-trend': 56 }
  },
  {
    id: 'uber-terms', rootClass: 'gbu-page',
    chrome: ['gbu-topbar', 'gbu-nav', 'gbu-signin', 'gbu-signup', 'gbu-locale', 'gbu-breadcrumb', 'gbu-toc', 'gbu-article',
      'gbu-footer', 'gbu-footer-col', 'gbu-cookie'],
    sticky: ['gbu-topbar'],
    collapses: { 'gbu-nav': 35 }
  }
];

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

// ------------------------------------------------------------------ in-page measurement
// Runs inside the browser. Receives the config as JSON and writes the result into data-rc.
async function measure(cfg) {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const out = {};
  try {
    const de = document.documentElement;
    const rect = el => { const b = el.getBoundingClientRect(); return { top: b.top, left: b.left, width: b.width, height: b.height }; };
    const brand = document.querySelector('.brand-mark');
    out.brandPresent = !!brand;
    if (brand) {
      out.brandPosition = getComputedStyle(brand).position;
      out.brandBefore = rect(brand);
      window.scrollTo({ top: de.scrollHeight, behavior: 'instant' });
      await sleep(300);
      out.scrolled = window.scrollY;
      out.brandAfter = rect(brand);
      window.scrollTo({ top: 0, behavior: 'instant' });
      await sleep(100);
    }
    out.innerWidth = innerWidth;
    out.clientWidth = de.clientWidth;
    out.scrollWidth = de.scrollWidth;
    out.bodyScrollWidth = document.body.scrollWidth;
    out.fixtures = {};
    out.vw = innerWidth;
    out.vh = innerHeight;
    // Align the Simulator Scene (the harness sets scroll-behavior:auto, so this is instant).
    const scene = document.querySelector('#scene-simulator');
    if (scene) { scene.scrollIntoView({ block: 'start', behavior: 'instant' }); await sleep(400); }
    out.alignedScrollY = window.scrollY;
    const frame = () => sleep(60);
    const hit = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
    const narrow = innerWidth < 720;
    for (const f of cfg.fixtures) {
      const button = document.querySelector('[data-fixture="' + f.id + '"]');
      const r = { button: !!button };
      if (button) {
        const prevView = document.querySelector('.gb-viewport');
        if (prevView) { prevView.scrollTop = 200; r.prevScroll = prevView.scrollTop; }
        button.click();
        await sleep(600);
        const root = document.querySelector('#simulator-root .' + f.rootClass);
        r.root = !!root;
        r.pressed = button.getAttribute('aria-pressed');
        r.others = cfg.fixtures.filter(o => o.id !== f.id && document.querySelector('#simulator-root .' + o.rootClass)).map(o => o.id);
        if (root) { const b = root.getBoundingClientRect(); r.width = b.width; r.height = b.height; }
        const view = document.querySelector('.gb-viewport');
        r.scrollAfterSelect = view ? view.scrollTop : null;

        // Property 10: stage, dock and browser geometry.
        const stage = document.querySelector('.gb-stage');
        const browserEl = document.querySelector('.gb-browser');
        const dock = document.querySelector('.gb-panel-dock');
        const bar = document.querySelector('.gb-stage-bar');
        if (stage && browserEl && dock && bar && view) {
          const sr = rect(stage), br = rect(browserEl), dr = rect(dock);
          r.geo = { stageW: sr.width, stageH: sr.height, browserW: br.width, dockW: dr.width, dockTop: dr.top, dockBottom: dr.top + dr.height, browserTop: br.top, browserBottom: br.top + br.height,
            browserLeft: br.left, clientWidth: de.clientWidth, innerHeight: innerHeight, barH: rect(bar).height, narrow };
          // Property 11: the Brand_Mark must not touch the replica, the dock or any Fixture_Bar control, at two scroll positions.
          const hits = [];
          for (const top of [0, 400]) {
            view.scrollTop = top;
            await frame();
            const bm = rect(brand);
            if (hit(bm, rect(view))) hits.push('viewport@' + top);
            if (hit(bm, rect(dock))) hits.push('dock@' + top);
            document.querySelectorAll('.gb-selector-option').forEach((o, i) => { if (hit(bm, rect(o))) hits.push('selector-option-' + i + '@' + top); });
          }
          r.brandHits = hits;
          view.scrollTop = 0;
        } else {
          r.geo = null;
          r.missing = ['stage', 'browser', 'dock', 'bar', 'viewport'].filter((n, i) => ![stage, browserEl, dock, bar, view][i]);
        }

        // Sheet toggle (Narrow_Layout only).
        const toggle = document.querySelector('.gb-sheet-toggle');
        r.toggle = toggle ? { visible: rect(toggle).width > 0 && rect(toggle).height > 0 } : null;
        if (toggle && r.toggle.visible) {
          const before = toggle.getAttribute('aria-expanded');
          toggle.click();
          await frame();
          const mid = toggle.getAttribute('aria-expanded');
          toggle.click();
          await frame();
          r.toggle.flow = [before, mid, toggle.getAttribute('aria-expanded')];
        }

        // Scroll behaviour (28.2).
        if (view) {
          r.scrollable = view.scrollHeight > view.clientHeight;
          r.viewportH = [view.scrollHeight, view.clientHeight];
          const y0 = window.scrollY;
          view.scrollTop = 200;
          await frame();
          r.innerScroll = view.scrollTop;
          r.windowMoved = window.scrollY - y0;
          // Sticky bars after scrollTop = 400.
          view.scrollTop = 400;
          await sleep(100);
          const vr = rect(view);
          r.sticky = [];
          for (const cls of f.sticky) {
            const el = view.querySelector('.' + cls);
            if (!el) { r.sticky.push({ cls, missing: true }); continue; }
            const cs = getComputedStyle(el);
            const rel = el.getBoundingClientRect().top - vr.top;
            r.sticky.push({ cls, position: cs.position, top: parseFloat(cs.top), rel, size: rect(el).height });
          }
          r.scrollAt400 = view.scrollTop;
          view.scrollTop = 0;
          await frame();
          // Site_Chrome selectors: every one must match an element with a real size.
          r.containerRem = root ? root.getBoundingClientRect().width / 16 : 0;
          r.chrome = f.chrome.map(cls => {
            const els = [...view.querySelectorAll('.' + cls)];
            return { cls, count: els.length, allowHidden: f.collapses && f.collapses[cls] !== undefined && r.containerRem <= f.collapses[cls], sized: els.some(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; }) };
          });
          r.docScrollWidth = de.scrollWidth;
          r.viewScroll = [view.scrollWidth, view.clientWidth];
        }
      }
      out.fixtures[f.id] = r;
    }
    const close = document.querySelector('#scene-run a.button-large, #scene-run .button-large');
    out.closing = !!close;
    if (close) { const b = close.getBoundingClientRect(); out.closingSize = { w: b.width, h: b.height }; out.closingText = close.textContent.trim(); }
    out.overflowers = [...document.querySelectorAll('body *')]
      .filter(el => el.getBoundingClientRect().right > de.clientWidth + 0.5 && getComputedStyle(el).position !== 'fixed')
      .slice(0, 5).map(el => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''));
  } catch (error) {
    out.error = String(error && error.message || error);
  }
  document.documentElement.setAttribute('data-rc', btoa(JSON.stringify(out)));
}

// ------------------------------------------------------------------ browser runs
const dir = mkdtempSync(join(tmpdir(), 'gabriel-site-render-'));
mkdirSync(OUT, { recursive: true });
function browserArgs(w, h, extra) {
  const shell = basename(browser).includes('headless-shell');
  return [...(shell ? [] : ['--headless=new']), '--no-sandbox', '--disable-gpu', '--hide-scrollbars=false',
    '--allow-file-access-from-files', '--force-device-scale-factor=1', '--virtual-time-budget=20000',
    `--user-data-dir=${join(dir, 'profile')}`, `--window-size=${w},${h}`, ...extra];
}
// The harness is a copy of site/index.html placed next to it (so relative URLs keep working)
// with the measurement script appended. It is deleted after the run.
function harness(w, h) {
  const file = join(SITE, `.render-check-${w}x${h}.html`);
  const html = readFileSync(join(SITE, 'index.html'), 'utf8')
    .replace('</body>', `<style>html{scroll-behavior:auto!important}</style><script>window.addEventListener('load', () => setTimeout(() => (${measure.toString()})(${JSON.stringify({ fixtures: FIXTURES })}), 500));</script></body>`);
  writeFileSync(file, html);
  return file;
}
function dump(w, h, file) {
  const run = spawnSync(browser, browserArgs(w, h, ['--dump-dom', pathToFileURL(file).href]), { encoding: 'utf8', timeout: 90000, maxBuffer: 64 * 1024 * 1024 });
  const match = /data-rc="([^"]*)"/.exec(run.stdout || '');
  if (!match) return { error: 'no measurement in DOM dump' + (run.stderr ? ': ' + run.stderr.slice(0, 200) : '') };
  return JSON.parse(Buffer.from(match[1], 'base64').toString('utf8'));
}
function shoot(w, h, hash, label, fixtureId) {
  const png = join(OUT, `site-${w}x${h}-${label}.png`);
  rmSync(png, { force: true });
  // Smooth scrolling would leave the shot mid-scroll, so use a copy that jumps to the scene instantly.
  const file = join(SITE, `.render-shot-${w}x${h}.html`);
  // Headless screenshots taken after a scroll can come out blank, so hide the other scenes instead.
  const only = hash ? `.scene:not(${hash}){display:none!important}${hash}.scene-stage{border-top:0!important}main{padding-top:0!important}` : '';
  // For fixture shots, pick the fixture and run the analysis so the panel shows its findings.
  const drive = fixtureId ? `<script>window.addEventListener('load', () => setTimeout(() => {
    const b = document.querySelector('[data-fixture="${fixtureId}"]'); if (b) b.click();
    setTimeout(() => { const s = document.querySelector('#analyze'); if (s) s.click(); }, 300);
  }, 400));</script>` : '';
  writeFileSync(file, readFileSync(join(SITE, 'index.html'), 'utf8')
    .replace('</body>', `<style>html{scroll-behavior:auto!important}${only}.js .scene>*{opacity:1!important;transform:none!important}</style>${drive}</body>`));
  spawnSync(browser, browserArgs(w, h, [`--screenshot=${png}`, pathToFileURL(file).href]), { encoding: 'utf8', timeout: 90000 });
  rmSync(file, { force: true });
  return existsSync(png) ? png : undefined;
}

// ------------------------------------------------------------------ rules
function check(m) {
  if (m.error) return [`measurement error: ${m.error}`];
  const fails = [];
  const rule = (ok, text) => { if (!ok) fails.push(text); };
  rule(m.brandPresent, 'brand mark (.brand-mark) not present');
  if (m.brandPresent) {
    rule(m.scrolled > 0, 'page did not scroll, so the brand mark check proves nothing');
    rule(m.brandPosition === 'fixed', `brand mark position is ${m.brandPosition}, not fixed`);
    const a = m.brandBefore, b = m.brandAfter;
    rule(Math.abs(a.top - b.top) < 0.5 && Math.abs(a.left - b.left) < 0.5, `brand mark moved on scroll: (${a.left}, ${a.top}) -> (${b.left}, ${b.top})`);
  }
  rule(m.scrollWidth <= m.clientWidth, `document scrollWidth ${m.scrollWidth} > clientWidth ${m.clientWidth}` + (m.overflowers.length ? ` (wide elements: ${m.overflowers.join(', ')})` : ''));
  rule(m.bodyScrollWidth <= m.clientWidth, `body scrollWidth ${m.bodyScrollWidth} > clientWidth ${m.clientWidth}`);
  const rem = 16;
  for (const f of FIXTURES) {
    const r = m.fixtures[f.id];
    const tag = `fixture ${f.id}`;
    rule(r.button, `no selector button for fixture ${f.id}`);
    if (!r.button) continue;
    rule(r.root, `${tag}: no .${f.rootClass} inside #simulator-root`);
    rule(r.pressed === 'true', `${tag}: selector button not pressed`);
    rule(!r.others.length, `${tag}: other renderers still present (${r.others.join(', ')})`);
    rule(!r.root || (r.width > 0 && r.height > 0), `${tag}: renderer root has no size`);
    // Property 10
    const g = r.geo;
    rule(!!g, `${tag}: stage parts missing (${(r.missing || []).join(', ')})`);
    if (g) {
      rule(Math.abs(g.stageH - g.innerHeight) <= 1, `${tag}: stage height ${g.stageH} != innerHeight ${g.innerHeight}`);
      rule(Math.abs(g.stageW - g.clientWidth) <= 1, `${tag}: stage width ${g.stageW} != clientWidth ${g.clientWidth}`);
      if (!g.narrow) {
        rule(g.dockW >= 340 - 0.5 && g.dockW <= 400 + 0.5, `${tag}: dock width ${g.dockW} outside 340-400`);
        rule(Math.abs(g.browserW - (g.clientWidth - g.dockW)) <= 1, `${tag}: browser width ${g.browserW} != clientWidth ${g.clientWidth} - dock ${g.dockW}`);
        rule(g.barH <= 3.5 * rem + 0.5, `${tag}: stage bar ${g.barH}px taller than 3.5rem`);
      } else {
        rule(Math.abs(g.browserW - g.clientWidth) <= 1, `${tag}: narrow browser width ${g.browserW} != clientWidth ${g.clientWidth}`);
        // Req 7.9 allows a full-width bottom sheet over the browser: it must span the width and rest on the stage's bottom edge.
        rule(Math.abs(g.dockW - g.clientWidth) <= 1, `${tag}: narrow dock width ${g.dockW} != clientWidth ${g.clientWidth}`);
        rule(Math.abs(g.dockBottom - g.browserBottom) <= 1 && g.dockTop > g.browserTop, `${tag}: narrow dock is not at the bottom of the stage (dock ${g.dockTop}-${g.dockBottom}, browser ${g.browserTop}-${g.browserBottom})`);
      }
    }
    // Property 11
    rule(!(r.brandHits || []).length, `${tag}: Brand_Mark overlaps ${(r.brandHits || []).join(', ')}`);
    // Sheet toggle
    if (m.vw < 720) {
      rule(r.toggle && r.toggle.visible, `${tag}: sheet toggle missing or hidden at ${m.vw}`);
      if (r.toggle && r.toggle.flow) {
        const [x, y, z] = r.toggle.flow;
        rule(x !== y && y !== z && x === z, `${tag}: sheet toggle aria-expanded did not flip (${r.toggle.flow.join(' -> ')})`);
      }
    } else {
      rule(!r.toggle || !r.toggle.visible, `${tag}: sheet toggle visible at ${m.vw}`);
    }
    // 28.2
    rule(r.scrollable, `${tag}: .gb-viewport does not scroll internally (${(r.viewportH || []).join('/')})`);
    rule(r.innerScroll === 200, `${tag}: viewport scrollTop ${r.innerScroll} after setting 200`);
    rule(r.windowMoved === 0, `${tag}: window.scrollY moved ${r.windowMoved} when the viewport scrolled`);
    rule(!(r.prevScroll > 0) || r.scrollAfterSelect === 0, `${tag}: viewport scrollTop ${r.scrollAfterSelect} after fixture change (was ${r.prevScroll})`);
    for (const c of r.chrome || []) rule(c.sized || c.allowHidden, `${tag}: chrome .${c.cls} ${c.count ? 'has no size' : 'not found'}`);
    for (const st of r.sticky || []) {
      if (st.missing) { fails.push(`${tag}: sticky .${st.cls} not found`); continue; }
      rule(st.position === 'sticky', `${tag}: .${st.cls} position ${st.position}`);
      rule(st.size > 0, `${tag}: .${st.cls} has no size`);
      rule(Math.abs(st.rel - st.top) <= 1, `${tag}: .${st.cls} at ${st.rel} after scrollTop 400, expected top ${st.top}`);
    }
    if (m.vw <= 320) {
      rule(r.docScrollWidth <= m.clientWidth, `${tag}: document scrollWidth ${r.docScrollWidth} > ${m.clientWidth} at 320`);
      rule(r.viewScroll && r.viewScroll[0] <= r.viewScroll[1], `${tag}: viewport scrollWidth ${r.viewScroll && r.viewScroll[0]} > clientWidth ${r.viewScroll && r.viewScroll[1]} at 320`);
    }
  }
  rule(m.closing, 'closing scene button (#scene-run .button-large) not present');
  rule(!m.closing || (m.closingSize.w > 0 && m.closingSize.h > 0), 'closing scene button has no size');
  return fails;
}

// ------------------------------------------------------------------ main
console.log(`Browser: ${browser}\nVersion: ${version}\nScreenshots: ${OUT}\n`);
let failed = 0;
try {
  for (const [w, h] of VIEWPORTS) {
    const file = harness(w, h);
    const m = dump(w, h, file);
    rmSync(file, { force: true });
    const fails = check(m);
    const shots = [shoot(w, h, '', 'top'), ...FIXTURES.map(f => shoot(w, h, '#scene-simulator', `simulator-${f.id}`, f.id)), shoot(w, h, '#scene-run', 'closing')];
    console.log(`${fails.length ? 'FAIL' : 'PASS'}  ${w}x${h}`);
    if (!m.error) {
      console.log(`      document width ${m.scrollWidth} in client width ${m.clientWidth}; brand ${m.brandPosition}, scrolled ${Math.round(m.scrolled)}px`);
      console.log('      fixtures: ' + FIXTURES.map(f => `${f.id}=${m.fixtures[f.id].root ? '.' + f.rootClass : 'missing'}`).join(', ') + `; closing button: ${m.closing ? JSON.stringify(m.closingText) : 'missing'}`);
    }
    for (const text of fails) console.log('      - ' + text);
    for (const png of shots) console.log('      screenshot: ' + (png || 'not created'));
    if (fails.length || shots.some(s => !s)) failed++;
  }
} finally {
  for (const [w, h] of VIEWPORTS) {
    rmSync(join(SITE, `.render-check-${w}x${h}.html`), { force: true });
    rmSync(join(SITE, `.render-shot-${w}x${h}.html`), { force: true });
  }
}
console.log(`\n${failed ? failed + ' viewport(s) failed' : 'All viewports passed'}`);
process.exit(failed ? 1 : 0);
