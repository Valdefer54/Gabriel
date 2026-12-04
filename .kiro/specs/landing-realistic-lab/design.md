# Design Document

## Overview

This design replaces the Landing_Page's header with a fixed Brand_Mark, scales up its Scene typography toward a Persuade-mode treatment, and rebuilds the Simulator around three realistic Lab_Fixtures rendered by dedicated Site_Renderers inside a Mock_Browser, next to a Mock_Panel restyled to match the real stacked-carousel side panel (`src/panel.html`, `src/panel.css`, `src/panel.js`, `src/sections.js`). Following user feedback, each Site_Renderer now imitates the full interface of its real site (Site_Chrome), and the Simulator Scene is a Full_Viewport_Stage: a browser-like frame fills the window, the replica page scrolls inside it, and the Mock_Panel is docked as a full-height right-hand side panel. The Closing Scene is reduced to a headline, one sentence and a single GitHub button. Every existing project invariant is preserved: classic `<script>` tags only, no bundler, no new `package.json` dependency, no third-party network request, no web font file, no raster image beyond the existing Gabriel PNGs, and the `site/`-cannot-import-`src/`-or-`server/` Repository_Boundary.

**Amendment (Requirements 13-19).** A later amendment makes the Simulator analyse the three Lab_Fixtures for real. A new same-origin Vercel serverless function, the Demo_Endpoint (`api/analyze.mjs`), reuses the existing `server/analysis.mjs` Analysis_Pipeline (`validateInput`, `makeMessages`, `verifyOutput`, `askDeepSeek`) so the Simulator calls the same prompt rules, JSON schema and server-side quote verification the real extension uses, without duplicating that logic. Because the endpoint is public and spends the maintainer's DeepSeek balance, it accepts only the exact page/post text of the three Lab_Fixtures (checked against a server-side Fixture_Text_Registry, not the request body) and applies a request-size cap, a best-effort per-IP rate limit, a best-effort global daily cap, and a same-origin check. `DEEPSEEK_API_KEY` stays server-side; it is never present in `site/`, in any response, or in a log line. A new classic script, `site/js/live.js`, calls the Demo_Endpoint with a 90-second timeout, re-verifies every returned quotation client-side with the existing `quote-verifier.js` before display, and falls back to the existing Prepared_Examples (the authored Lab_Fixture `findings`/`answers`, labelled "Prepared example, not a live analysis") whenever the request fails, is rate-limited, is unconfigured, or the page is opened from `file://`. The Mock_Panel is additionally rebuilt as a Panel_Mirror: its markup and CSS are adapted line-by-line from `src/panel.html`/`src/panel.css` (ids, classes, structure, states) rather than only approximating the look, while staying free of any `src/`/`server/` import. These amendments supersede the "sends nothing over the network" disclosures and the assumption that every Finding is authored, as detailed in the sections below; everything else in this document is unchanged.

### Design process and impeccable context

The skill launcher `.kiro/skills/impeccable/scripts/impeccable context --target extension/site/index.html` ran from the parent directory (`Hackathon KIROWEEN/`) without installing anything. It reported no `PRODUCT.md` and no `DESIGN.md`, but an incumbent visual implementation exists (`site/css/tokens.css`, `narrative.css`, `simulator.css`). Per the skill's `SCOPED_EXISTING_ALLOWED` / `EXISTING_VISUAL_SYSTEM` rule, this is a narrow refinement of an existing surface (remove header, enlarge type, rebuild the Simulator's content) rather than a brand-new surface or a replacement visual world, so the incumbent code and `src/panel.css`'s Design_System comment are treated as visual authority and this spec proceeds without blocking on `init`. The mode is **Persuade** (`reference/mode-persuade.md`): the opening must make the offer intelligible, expose a clear action (the simulator and, at the close, the GitHub link), and demonstrate something only this product can prove (verifiable quotations). `reference/craft-floor.md`'s checks (contrast, spacing rhythm, 65-75ch body measure, display type up to 6rem, refusal list: no kicker/eyebrow, no gradient text, no hard-offset shadows outside a neobrutalist world) are applied while building the tokens and Scene CSS in this design, and `reference/layout.md` / `reference/typeset.md` / `reference/polish.md` guide the hierarchy, measure and finishing passes respectively. After the UI is built, `impeccable detect --json --changed` (or the explicit file list, since this checkout has no git-tracked change set for `.kiro/`-external files) is run once from the parent directory per Task "Run the impeccable detector once" below; findings are inspected by hand and fixed or recorded as an intentional exception, matching the precedent in `.kiro/specs/panel-stacked-carousels/design.md`.

No `PRODUCT.md` or `DESIGN.md` is written by this spec: this is a scoped extension of the existing Landing_Page, not a new surface or a replacement visual world, and the skill's own rule is that a narrow refinement proceeds on the incumbent implementation and offers `init` only as a follow-up, which is out of scope for this feature.

## Architecture

```mermaid
graph TD
    A[index.html] --> B[css/tokens.css]
    A --> C[css/narrative.css]
    A --> D[css/simulator.css]
    A --> E[css/renderer-atlantic.css]
    A --> F[css/renderer-x.css]
    A --> G[css/renderer-uber.css]
    A --> PM[css/panel-mirror.css]
    A --> H[js/quote-verifier.js]
    A --> I[js/fixtures.js]
    A --> J[js/panel.js]
    A --> K[js/narrative.js]
    A --> L[js/simulator.js]
    A --> M[js/renderer-atlantic.js]
    A --> N[js/renderer-x.js]
    A --> O[js/renderer-uber.js]
    A --> LV[js/live.js]
    A --> P[js/app.js]
    I --> H
    L --> H
    L --> J
    L --> M
    L --> N
    L --> O
    LV --> H
    LV --> L
    LV -. "POST /api/analyze (same origin)" .-> EP[api/analyze.mjs]
    EP --> REG[api/_fixture-registry.mjs]
    EP --> SA["server/analysis.mjs\n(validateInput, verifyOutput, askDeepSeek)"]
    SA -. "server-side only" .-> DS[DeepSeek API]
    P --> K
    P --> L
    P --> LV
```

- `index.html` — restructured: the `<header class="site-header">` is removed; a fixed `<div class="brand-mark">` sibling of `<main>` replaces it; the Closing Scene markup is cut to headline/sentence/button; the footer gains the Trademark_Note.
- `css/tokens.css` — extended with two new display-scale steps and a `--gb-brand-*` token group for the fixed mark; no existing token is renamed (callers across `narrative.css` and `simulator.css` keep working).
- `css/narrative.css` — Scene and Brand_Mark layout rules; the header rules are deleted and replaced with `.brand-mark` rules; `.scene h1/h2` display rules are rewritten for full-width, larger type.
- `css/simulator.css` — keeps the shell class names (`gb-sim`, `gb-selector`, `gb-browser`, `gb-viewport`) and adds the stage layer (`gb-stage`, `gb-stage-bar`, `gb-stage-body`, `gb-panel-dock`, `gb-sheet-toggle`). The old `.gb-workspace` grid (`minmax(0,1fr) 360px` inside a max-width Scene) is removed. `.gb-panel` rules mirror `src/panel.css`'s stacked-carousel system.
- `css/renderer-atlantic.css`, `css/renderer-x.css`, `css/renderer-uber.css` — one per Site_Renderer, each reading only `var(--gb-*)` tokens plus literal layout lengths, matching the existing `simulator.css` convention. Each now also styles that site's Site_Chrome (see "Site_Chrome in the renderers").
- `js/fixtures.js` — rewritten: three Lab_Fixtures (`atlantic`, `x-post`, `uber-terms`) replace the four prior fixtures; shape extended with a `renderer` key.
- `js/panel.js` — rewritten to the stacked-carousel contract (three carousel sections, arrows, Show more/less, friendly empty states), mirroring `src/panel.js`'s pure rendering functions, but staying a classic script with no DOM-state ownership beyond what it already has (pure render functions that take data and callbacks).
- `js/renderer-atlantic.js`, `js/renderer-x.js`, `js/renderer-uber.js` — new, one per Site_Renderer; each exports a pure `render(fixture)` function returning a DOM fragment, called by `simulator.js`'s `buildBrowser()`.
- `js/simulator.js` — the pure core (state machine, `runAnalysis`, `matchQuestion`) is unchanged in shape but `buildBrowser()` now dispatches to the fixture's named renderer instead of building one generic paginated/threaded view; `buildPanel()` now assembles the three-carousel Mock_Panel instead of the single notes list.
- `js/narrative.js` — unchanged core logic (`selectCurrentScene`, IntersectionObserver wiring); a new small addition reveals/hides the optional side-dot progress affordance, still driven by the same Scene `id`s.
- `js/live.js` *(new, Requirements 13-16)* — classic script; owns the `fetch('/api/analyze', ...)` call, the 90-second timeout, the client-side re-verification pass, the `file://` detection, and the mapping of a live response or a failure onto the Simulator's state machine (see "`simulator.js` changes for live analysis" below).
- `css/panel-mirror.css` *(new, Requirement 17)* — the Panel_Mirror's adapted copy of `src/panel.css`'s panel-region rules (carousels, cards, arrows, Show more, loading, chat), scoped under `.gb-panel`.
- `js/app.js` — unchanged in responsibility; now also hands `live.js` the fixture/panel handles it needs, still wiring everything on `DOMContentLoaded`.
- `api/analyze.mjs` *(new, Requirements 13-14, 18)* — the Demo_Endpoint, a Vercel serverless function (Node.js runtime, default export `(req, res) => {...}`) in a top-level `api/` directory, sibling to `site/`, `server/` and `src/`, not inside any of them.
- `api/_fixture-registry.mjs` *(new, Requirement 14)* — the Fixture_Text_Registry: a small module exporting the exact page/post text of the three Lab_Fixtures, keyed by Fixture_Id, kept equal to `site/js/fixtures.js` by a dedicated test (see "Fixture_Text_Registry" below).

No build tool, bundler, framework or new dependency is introduced. `build.mjs` is not touched; `site/` stays outside its input/output paths. `api/` and `api/_fixture-registry.mjs` are likewise outside `build.mjs`'s input/output paths and add no `package.json` dependency (Requirement 10.8); the Vercel CLI is a development-only tool invoked directly (`npx vercel dev`), never added to `dependencies`.

## Components and Interfaces

### Design tokens (`css/tokens.css`)

Additive change only; every existing custom property keeps its name and value.

```css
:root {
  /* ...existing --gb-ink, --gb-muted, --gb-line, --gb-paper, --gb-accent,
     --gb-tint, --gb-emphasis, --gb-border-strong, font stacks unchanged... */

  /* New display steps for full-width Scene statements (Req 2.1). */
  --gb-size-6: clamp(3rem, 8vw, 5.5rem);   /* Scene 1 Display_Statement */
  --gb-size-7: clamp(2.75rem, 6.5vw, 4.5rem); /* Scene 2-4 Display_Statement */

  /* Brand_Mark surface: reuses --gb-accent (dark navy) as background, which
     already meets >=3:1 against the Gabriel PNG's light highlight pixels and
     >=14:1 against --gb-paper text, so no new color token is required. */
  --gb-brand-size: 2.75rem;   /* mark height/width at >=48rem */
  --gb-brand-size-sm: 2.25rem; /* mark height/width under 48rem, incl. 320px */
}
```

`--gb-size-6` and `--gb-size-7` follow the existing modular-scale convention (same `clamp()` shape as `--gb-size-5`) rather than introducing a different sizing mechanism.

### Brand_Mark (`index.html`, `css/narrative.css`)

```html
<div class="brand-mark">
  <span class="brand-mark-surface">
    <img class="brand-mark-logo" src="../src/icons/gabriel-48.png" srcset="../src/icons/gabriel-48.png 1x, ../src/icons/gabriel-128.png 2x" width="48" height="48" alt="Gabriel">
  </span>
  <span class="brand-mark-name">Gabriel</span>
</div>
```

- Placed as the first child of `<body>`, after the skip link, so it is first in both DOM and tab order; `position: fixed; top: var(--gb-space-2); left: var(--gb-space-2); z-index: 20;` keeps it in the corner the current `.site-header` brand occupies and visible at every scroll position (Req 1.2, 1.3).
- `gabriel-48.png`/`gabriel-128.png` (via `srcset`) are chosen over the SVG for this feature's requirement to use "a PNG" (Req 1.1); the SVG favicon link in `<head>` is unchanged.
- `.brand-mark-surface` keeps the existing dark `--gb-accent` background behind the icon (the pattern already in `.brand-surface` today), satisfying the Req 1.4 contrast rule; a 1px `--gb-paper` keyline plus `box-shadow: 0 1px 2px rgb(0 0 0 / .18)` separate the fixed mark from busy Scene backgrounds beneath it.
- `.brand-mark-name` uses `var(--gb-font-display)` at `var(--gb-size-2)`, matching the current `.brand-name` size, so the mark stays compact and never competes with Scene type.
- No `<nav>` is rendered. An optional side-dot progress affordance is a `<ol class="scene-dots" aria-hidden="true">` with one `<li>` per Scene, `position: fixed; right: var(--gb-space-2); top: 50%; transform: translateY(-50%);`, each dot a 0.5rem circle that fills with `--gb-emphasis` when `narrative.js` marks its Scene current. It carries `aria-hidden="true"` and no text, so it adds no screen-reader navigation and no horizontal band (Req 1.6); it is hidden entirely under `prefers-reduced-motion: reduce` has no bearing here (it has no motion itself, it is a static fill-state change), but it is hidden below `48rem` width to avoid crowding small viewports.
- `<main id="main">` keeps `padding-top` sized to clear the fixed Brand_Mark's height plus margin so Scene 1 content never sits under it.

### Scene typography (`css/narrative.css`)

- `.scene` keeps `max-width: 72rem; margin: 0 auto;` for outer gutters, but `.scene .display` (a new class applied to each Scene's headline/kicker statement) gets `max-width: none; width: 100%;` so it can span the full content width (Req 2.2), with `font-size: var(--gb-size-6)` on `#scene-problem`'s `h1` and `var(--gb-size-7)` on the other Scenes' `h2`, both with `text-wrap: balance` (Req 2.4).
- `.scene p:not(.display)`, `.scene li`, `.scene dd`, `.scene dt` keep the existing `max-width: 65ch` rule (Req 2.3); this constraint is untouched from the current CSS.
- Body text size stays `var(--gb-size-1)` (1rem) at minimum, per the existing `body { font-size: var(--gb-size-1); }` rule (Req 2.5).
- At `max-width: 40rem` for `.display` elements is removed; a `clamp()`-based size already prevents overflow, and `overflow-wrap: break-word` (already global on `body`) plus `text-wrap: balance` keep 320px rendering intact (Req 2.6), verified by the render-check task.

### Lab_Fixture shape (`js/fixtures.js`)

```js
window.Gabriel.fixtures = [
  {
    id: 'atlantic',
    kind: 'article',
    renderer: 'atlantic',
    fictional: true,
    title: 'The Atlantic: a fictional retelling of a diplomatic podcast episode',
    url: 'https://www.theatlantic.com/podcasts/2026/12/israel-government-netanyahu-eisenkot/689636/',
    lang: 'en',
    meta: { section: 'Podcasts', byline: 'A staff writer, as a fictional composite', listenLabel: 'Listen: 38 min' },
    pages: [ { page: 1, label: 'Page 1', text: '…original, invented article text…' } ],
    findings: [ /* amount, negation, altered-quote, ambiguous-quote Findings */ ],
    answers: [ /* at least one answer with verified evidence */ ]
  },
  {
    id: 'x-post',
    kind: 'thread',
    renderer: 'x',
    fictional: true,
    title: 'A fictional X post and replies',
    url: 'https://x.com/scthchen/status/2127738591954567500',
    lang: 'en',
    meta: { handle: '@fictional_observer', displayName: 'Fictional Observer' },
    posts: [ { index: 1, author: 'Fictional Observer (@fictional_observer)', text: '…invented post text…' },
             { index: 2, author: 'Reply One (@reply_one_example)', text: '…invented reply…' },
             /* more replies */ ],
    findings: [ /* ... */ ],
    answers: [ /* ... */ ]
  },
  {
    id: 'uber-terms',
    kind: 'document',
    renderer: 'uber',
    fictional: true,
    title: 'Uber Colombia: fictional terms-of-use excerpt (Spanish)',
    url: 'https://www.uber.com/co/es/legal/general-terms-of-use/',
    lang: 'es',
    meta: { toc: [ { page: 1, label: '1. Objeto' }, { page: 2, label: '2. Uso de la plataforma' }, { page: 3, label: '3. Pagos y tarifas' } ] },
    pages: [ { page: 1, label: 'Sección 1', text: '…texto legal en español, original e inventado…' },
             { page: 2, label: 'Sección 2', text: '…' },
             { page: 3, label: 'Sección 3', text: '…' } ],
    findings: [ /* ... */ ],
    answers: [ /* ... */ ]
  }
];
```

- `renderer` is the only new field relative to the pre-existing Fixture shape documented in `site/README.md`; `simulator.js`'s `buildBrowser()` reads it to pick `G.renderers[fixture.renderer].render(fixture, helpers)`.
- `meta` is a free-form, renderer-specific bag (byline/section for Atlantic, handle/displayName for X, table-of-contents entries for Uber); each Site_Renderer documents the `meta` keys it reads in its own file header comment, matching the existing fixture documentation convention.
- Every `evidence[].quote` continues to be authored as a verbatim substring of its `pages`/`posts` entry text, in the Lab_Fixture's own language; `title`/`explanation`/`question`/`answer` stay in English even for the Uber_Fixture (Spanish evidence, English findings — consistent with the project's existing rule and `wording.test.mjs`/README conventions).
- Across the three Lab_Fixtures: at least one Finding is tagged `kind: 'amount'`, at least one `kind: 'negation'`, at least one evidence entry has `valid: false` with a `reason` (an altered quote, kept rejected by the runtime Quote_Verifier, never by reading `valid`), and at least one evidence entry has `ambiguous: true` (occurs more than once on its page/post). These four properties may land on any of the three fixtures; placing the amount and negation findings on the Atlantic_Fixture (numeric claims and an official denial read naturally in a policy podcast article) and the altered/ambiguous pair on the Uber_Fixture (repeated legal boilerplate phrasing makes an ambiguous match natural) is the most realistic distribution, but the test suite checks the aggregate, not a specific fixture.
- `fictional: true` is preserved from the current fixtures for consistency, even though the per-Lab_Fixture Simulation_Label is now also rendered in the Mock_Browser chrome (Req 3.11), not only inferred from this flag.

**Amendment (Requirement 4.9, 13.7).** The authored `findings`/`answers` on each Lab_Fixture are unchanged in shape and remain what Requirement 4 criteria 2-7 are checked against, but they are now explicitly the Prepared_Examples: the fallback content `live.js` shows when the Demo_Endpoint is unavailable, still run through `runAnalysis`/`matchQuestion` exactly as before. A Live_Result instead comes from the Demo_Endpoint and is re-verified by `live.js` itself (see below) before any Finding reaches the panel, so Requirement 4's "verified at runtime, never from an authored `valid`" rule holds for both paths, just through two different call sites into the same `quote-verifier.js`.

### Simulation_Label and Trademark_Note

- `buildBrowser()` renders a `<span class="gb-sim-label">Simulation</span>` inside `.gb-browser-bar`, visually styled like the existing `.gb-fictional` "Fictional page" badge (dashed border, `--gb-emphasis` text) but with the literal text "Simulation" so the label reads unambiguously as a disclosure rather than a page feature. The existing `.gb-fictional` badge is kept alongside it (both convey the same fact in different wording for redundancy) — actually, to avoid duplicate badges crowding the bar at 320px, `.gb-fictional`'s text is changed to `"Simulation"` directly and no second badge is added; the existing class name `gb-fictional` is kept for the test/CSS contract but its text content changes (Req 3.11).
- `site/index.html`'s footer gains one `<p class="footer-note trademark-note">Simulation. Not affiliated with The Atlantic, X or Uber.</p>` immediately after the existing `.footer-note` sentence (Req 3.12, 9.2).
- The existing `#simulator-honesty` paragraph (outside the Mock_Browser, already present) continues to state that the demo sends nothing anywhere; its wording is kept, satisfying Req 9.3 without new markup. The closing Scene carries no separate disclosure paragraph; its one sentence states the simulation purpose and the install-for-real instruction (Req 8.1).

### Site_Renderer interface (`js/renderer-*.js`)

Each renderer file is a classic script following the exact pattern of `js/panel.js`: it reads nothing from `window` except `document`, writes one key onto a shared `window.Gabriel.renderers` registry, uses `textContent`/`el()` helpers only (never `innerHTML`), and returns a DOM fragment plus the map of per-unit text container nodes `simulator.js` needs for highlighting (the same `parts.texts` contract `simulator.js` already relies on).

```js
// js/renderer-atlantic.js
(function () {
  'use strict';
  var G = (window.Gabriel = window.Gabriel || {});
  function render(fixture, helpers) {
    // helpers: { el, make, plainButton } shared tiny DOM builders, passed in
    // by simulator.js so no renderer duplicates them.
    // Returns { node: <DOM fragment>, texts: { [unitId]: textContainerNode } }
  }
  G.renderers = G.renderers || {};
  G.renderers.atlantic = { render: render };
})();
```

- **Atlantic_Renderer** (`renderer-atlantic.js` / `.css`): builds `.gba-masthead` (wordmark "The Atlantic" set in `var(--gb-font-display)`, bold, letter-spaced, styled text only — Req 3.13), `.gba-section` ("Podcasts"), `.gba-headline` (`fixture.title`), `.gba-byline` (`fixture.meta.byline`), `.gba-hero` (a CSS-gradient/SVG abstract hero block, no raster image — Req 5.5), `.gba-listen` (a play-icon button drawn in inline SVG plus `fixture.meta.listenLabel`, non-functional/decorative — Req 5.2), and `.gba-article` holding the paginated body text container that `simulator.js` paints via the existing `parts.texts` mechanism.
- **X_Renderer** (`renderer-x.js` / `.css`): builds `.gbx-wordmark` ("X" glyph as styled text/SVG X-mark, not a loaded logo), `.gbx-post` card with `.gbx-avatar` (a CSS circle with an initials glyph, no raster image), `.gbx-handle` (`fixture.meta.handle`), `.gbx-counts` (reply/share/like counts as static invented numbers), and `.gbx-replies` (an `<ol>` of `.gbx-reply` items, one per `fixture.posts` entry after the first). Each reply's text container is registered in `texts[post.index]` exactly as the current threaded view does today, so highlighting and the Conversation flow are unaffected.
- **Uber_Renderer** (`renderer-uber.js` / `.css`): builds `.gbu-header` (Uber wordmark as styled text in a black bar, mirroring Uber's real header tone without copying its logotype glyph), `.gbu-layout` with `.gbu-toc` (an `<nav aria-label="Secciones">` list built from `fixture.meta.toc`, each item a button that calls the existing pager's `gotoPage`) beside `.gbu-legal-body` (the paginated Spanish body text, reusing the existing `.gb-pager`/`.gb-pager-button` markup and `simulator.js` pager logic unchanged).

All three renderer CSS files are appended as `<link>` tags in `index.html` after `simulator.css`, and all three renderer JS files are appended as `<script defer>` tags after `panel.js` and before `simulator.js` (so `window.Gabriel.renderers` exists when `simulator.js` runs).

### `simulator.js` changes

- `buildBrowser()` currently builds one of two generic views (`gb-page-paginated` / `gb-page-threaded`) directly. It is changed to: look up `G.renderers[fixture.renderer]`, call `.render(fixture, helpers)`, append the returned `node` into `.gb-viewport`, and assign the returned `texts` map onto `parts.texts` (keeping `parts.thread`/`parts.pagerStatus` detection by fixture `kind` exactly as today, since `getUnits`/`findUnit`/`paintUnit`/`paintPage`/`stepPage`/`showPassage` are pure functions over `parts.texts` and are otherwise untouched).
- If `fixture.renderer` is missing or `G.renderers[...]` is undefined, `buildBrowser()` throws, which the existing `select()` catch block already turns into the `FALLBACK_MESSAGE` empty state — no new error path is needed.
- `mount()` builds the stage (`gb-stage` > `gb-stage-bar` + `gb-stage-body` > browser + dock) instead of selector, workspace and status stacked in a card. It builds the sheet toggle for the Narrow_Layout, wires `aria-expanded`, and expands the sheet when Findings are ready. `select()` also resets `viewport.scrollTop`/`scrollLeft` to 0 and keeps focus on the pressed Fixture_Bar button.
- `helpers` passed to renderers gains `chrome` (`inert`, `icon`); `simulator.js` owns these two functions so renderers do not duplicate them.
- `buildPanel()` is rewritten to assemble the Panel_Mirror (see next section) instead of the flat notes list; `renderReady()`/`renderLoadingPhase()`/`renderLog()`/`renderConversation()` keep their existing responsibilities but call the new `P.renderCarousels(...)` instead of `P.renderNotes(...)`.

### Mock_Panel: the Panel_Mirror (`js/panel.js`, `css/panel-mirror.css`)

*This section supersedes the earlier "approximate the stacked-carousel look" design and replaces it with Requirement 17's "mirror the real interface" rule. `js/panel.js` keeps the pure helpers described below but its DOM-building functions are rewritten to emit the exact ids and classes of `src/panel.html`, and its visual rules move into the new `css/panel-mirror.css`, adapted line-by-line from `src/panel.css` instead of only reading the same design tokens.*

`js/panel.js` gains the same partition/carousel concepts as `src/sections.js` + `src/panel.js`, reimplemented locally (per the project's existing "no cross-import, reimplement and test against the canonical behavior" pattern already used for the Quote_Verifier):

```js
// Added to js/panel.js, mirroring src/sections.js's pure helpers.
var SECTION_DISPLAY = [
  { key: 'fallacies', label: 'Possible fallacies' },
  { key: 'biases', label: 'Possible biases' },
  { key: 'other', label: 'Other points' }
];
function sectionKeyFor(category) {
  if (category === 'Possible bias' || category === 'Opinion' || category === 'Possible ragebait') return 'biases';
  if (category === 'Possible fallacy') return 'fallacies';
  return 'other';
}
function partitionFindings(findings) { /* same partition as src/sections.js, keyed by sectionKeyFor */ }
function carouselReducer(position, length, action) { /* identical wrap-around arithmetic as src/sections.js */ }
```

#### What is copied from `src/panel.html`/`src/panel.css`, element by element

Reading `src/panel.html` top to bottom, the Panel_Mirror reproduces the following regions under a `.gb-panel` root, each carrying the same `id` `src/panel.html` uses (so the parity test in Requirement 19.8 can assert on ids directly) and, where the id would collide with the Landing_Page's own DOM (there are no collisions today since the Landing_Page has no `#results`/`#chat`/etc.), prefixed only if a future collision forces it — none is introduced here:

- `#loading` — the loading dialog region (`renderLoading`, Req 6.6, 13.5): `.composition`, `.orbit` (two concentric rings, reduced-motion-safe per the existing `tokens.css` rule), `#phase`, `#phrase`. The `<img src="icons/gabriel.svg">` is replaced by the Gabriel PNG (`../src/icons/gabriel-48.png`) per Requirement 17.4 (Requirement 10.5 admits no other image asset); every other attribute (`width`, `height`, `alt="Gabriel"`) is kept.
- `#source` — the intro heading, `aria-live="polite"`, text "Reading this tab…" replaced by the Lab_Fixture's title once selected, "Need a hand?" once ready to analyze, and the Lab_Fixture's title again once results are shown, mirroring `present()`'s and `submit()`'s `$('source').textContent` assignments in `src/panel.js`.
- `#analysis` / `#analyze` — the Start analysis form and primary button (Req 17.1, 17.5); `#analyze`'s click starts the live request (`live.js`) or, lacking that, the Prepared_Example path.
- `#info` — the muted status line under the intro (kept empty by default; the Mock_Panel does not simulate tab-access errors, so this node exists for structural parity and stays empty).
- `#friendly` / `#friendly-text` / `#analyze-anyway` — kept as inert, always-hidden structural parity nodes: the Simulator never shows a Friendly_Comment because every Lab_Fixture is always analyzable, so `#friendly` stays `hidden` for the life of the Mock_Panel, but the nodes exist so the parity test and any future reuse of `src/panel.js` logic see the same shape.
- `#status` — the one-line status text (`"Analyzing…"`, `"Analysis by Gabriel · AI"`, `"Live analysis"`, or the fallback message), `role="status"`.
- `#results` / `#empty-findings` — shown once a result (live or prepared) is ready; `#empty-findings` reuses its exact sentence from `src/panel.html` when a result has zero Findings.
- `#carousels` with `#carousel-fallacies`, `#carousel-biases`, `#carousel-other`, each with `label-<key>`, `count-<key>`, `more-<key>`, `position-<key>`, `position-text-<key>`, `prev-<key>`, `next-<key>`, `slide-<key>` — same ids, same `role="group"`/`aria-roledescription="carousel"`/`aria-labelledby`/`aria-describedby` wiring, same inline SVG glyph paths as `src/panel.html` (Req 17.1, 17.2).
- `#carousel-live` — the shared polite live region announcing `"<label>: Finding N of M"`, same as `src/panel.js`'s `announce()`.
- `#chat` with `#turns-region`, `#turns`, `#ask` (`<label for="question">`, `#question` textarea, `#send` button) — the Conversation section, same ids, same `scrolls` class toggle behavior as `conversationRegionState()` (Req 6.5).
- `#pick` / `#file` — the footer upload control, kept visually and structurally identical, but non-functional per Requirement 17.6: activating it shows a short message ("The simulator analyzes only the three simulated pages.") in `#info` and never opens a file picker that could read or send a file.

Classes carried over unchanged for visual and behavioral parity (Req 17.2, 17.3): `carousel`, `is-expanded`, `carousel-head`, `carousel-label`, `glyph`, `carousel-count`, `carousel-more`, `carousel-position`, `carousel-card`, `carousel-arrow`, `slide`, `expanded-scroll`, `card-head`, `cat`, `detail`, `empty-note`, `evidence`, `quote-link`, `suggestion`, `show-more`, `sr-only`, `primary`.

`css/panel-mirror.css` is `src/panel.css`'s panel-region rule set (from `[hidden]`/`#carousels` onward, plus the shared `--ink`/`--muted`/`--line`/`--paper`/`--surface`/`--accent`/`--tint`/spacing/radius custom properties and the `.composition`/`.orbit`/`#loading` block) copied in and then re-pointed at the `:root`-scoped `--gb-*` tokens already defined in `css/tokens.css` where an equivalent token exists (`--gb-ink` for `--ink`, `--gb-accent` for `--accent`, and so on), so colors, spacing and radii match `src/panel.css` numerically while staying inside the existing Design_System. Rules that only make sense panel-wide in the extension (`html, body { height:100dvh; overflow:hidden }`) are **not** copied, because the Panel_Mirror lives inside `.gb-panel-dock`, not the whole document; instead `.gb-panel` itself gets `height: 100%; overflow-y: auto; display:flex; flex-direction:column`, matching the intent (the panel scrolls within its own box) without claiming the whole viewport. Interaction states — hover, focus-visible, disabled, `.is-expanded`, loading, `#empty-findings`, error (`#status` text in the fallback case) — are copied with the same selectors and the same `:where(.gb-sim) button` specificity discipline already established for `simulator.css` (see "CSS specificity lesson" in Error Handling).

`renderCarousels(opts)` (`opts: { findings, onMove(key, action), onToggle(key), expandedKey, positions }`) builds, for each of the three `SECTION_DISPLAY` entries in fixed order (Req 6.1, 17.2):

- `#carousel-<key>` with `.carousel-head` (glyph, label, count) and a `.carousel-more` Show more/Show less `<button>` (hidden when the section is empty) (Req 6.3).
- `.carousel-card` with `.carousel-arrow` previous/next buttons at the left and right grid columns (`grid-template-columns: 44px minmax(0,1fr) 44px`, copied from `src/panel.css`'s `.carousel-card` rule) and a `.slide` middle column holding the current finding or, when the section has zero findings, an `.empty-note` friendly message (Req 6.2, 6.7).
- Moving to a different finding (`onMove`) always collapses that carousel back to the Show more state before navigating, matching `moveFinding()`'s `setExpanded(name, false)` call in `src/panel.js` (Req 6.4, 17.11).

`renderConversation` keeps its existing shape and renders after the carousels (Req 6.5); `renderLoading`'s `PHASES`/`STAGES` constants are unchanged (Req 6.6); `renderUpload`, `renderStatus`, `renderQuote` (now emitting `.quote-link`/`"Show passage on page"` exactly as `src/panel.js`'s `appendEvidence`), and the Verification_Log keep their current signatures.

Findings render with the real panel's field names (Req 17.7): `title`/`heading`, `explanation`/`detail` paragraph, `category` badge, `evidence`/quotations with a "Show passage on page" control only when `match === 'unique'` (Property 3, unchanged).

**Site-only additions (Req 17.8).** The Verification_Log and the "Prepared example, not a live analysis" label are appended after `#chat`, outside every mirrored region, each wrapped in a container carrying `data-site-addition="true"` and preceded by an HTML comment `<!-- site-only addition: not part of the mirrored extension panel -->`, so both the parity test and a future reader can tell mirrored markup from Landing_Page-only markup at a glance.

**Source comment (Req 17.9).** `site/js/panel.js` carries a header comment: `// Mirrors src/panel.html, src/panel.css, src/panel.js and src/sections.js. Keep ids/classes in sync; see DEVELOPMENT.md "Keeping the Panel_Mirror in sync".` `DEVELOPMENT.md` gains a matching subsection (see "Dev docs updates" below).

**Boundary (Req 17.10).** The Panel_Mirror is adapted by hand, not loaded, fetched or imported from `src/`; `site/boundary.test.mjs`'s existing walk already forbids any `import`/`require`/`fetch` of a `src/` or `server/` path and needs no change to also cover `panel.js`'s new markup.

### Full_Viewport_Stage layout (`index.html`, `css/simulator.css`, `css/narrative.css`)

This section supersedes the earlier `.gb-workspace` grid (Mock_Browser in `minmax(0,1fr)`, Mock_Panel in a fixed `360px` column, inside the 72rem Scene container). That rule and its tests are removed (Req 7, 11.11).

**Markup.** The Simulator Scene keeps its id, `aria-labelledby` and `data-scene="simulator"`, but its content is reordered so the stage is the Scene's first and only visual block:

```html
<section class="scene scene-stage" id="scene-simulator" aria-labelledby="simulator-title" data-scene="simulator">
  <h2 id="simulator-title" class="visually-hidden">Try it: a simulation on fictional pages</h2>
  <div id="simulator-root" class="simulator-root">
    <!-- simulator.js builds: -->
    <div class="gb-sim gb-stage">
      <div class="gb-stage-bar">          <!-- Fixture_Bar: the three fixture buttons -->
      <div class="gb-stage-body">
        <div class="gb-browser">          <!-- Browser_Frame: tab + address bar + Replica_Viewport -->
        <aside class="gb-panel-dock">     <!-- Mock_Panel; bottom sheet in Narrow_Layout -->
  </div>
  <p class="honesty" id="simulator-honesty">…unchanged text…</p>  <!-- after the stage, outside it -->
  <div id="simulator-status" class="visually-hidden" role="status" aria-live="polite"></div>
</section>
```

The visible `<h2>` becomes visually hidden (kept for the landmark name). The `#simulator-honesty` paragraph moves below the stage so nothing but the stage shares the viewport with it (Req 7.13, 9.3). The `<noscript>` paragraph stays inside `#simulator-root`.

**Stage sizing and grid.**

```css
#scene-simulator.scene-stage { max-width: none; margin: 0; padding: 0; } /* beats .scene's 72rem */
.gb-stage {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: var(--gb-stage-bar-h) minmax(0, 1fr);
  width: 100%;
  height: 100vh;
  height: 100dvh;
  max-width: none; margin: 0; padding: 0; border: 0; border-radius: 0;
  overflow: hidden;
}
.gb-stage-bar  { grid-row: 1; padding-left: calc(var(--gb-brand-size) * 3 + var(--gb-space-3)); }
.gb-stage-body { grid-row: 2; display: grid; min-height: 0; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 45rem) {
  .gb-stage-body { grid-template-columns: minmax(0, 1fr) clamp(340px, 28vw, 400px); }
}
```

- `--gb-stage-bar-h` is `max(var(--gb-brand-size), 3.5rem)` (new token). It is the top band: at least as tall as the Brand_Mark and at most 3.5rem at 45rem+ (Req 12.2, 12.4). The Brand_Mark stays `position: fixed` at the top-left with `z-index: 20`. The Fixture_Bar is left-padded past the Brand_Mark's width (mark + name, measured as a token), so their boxes never overlap, and the mark sits above the band without covering any control (Req 12.1, 12.7). Browser_Frame and panel begin in grid row 2, so the Brand_Mark never intersects Replica_Viewport content or the panel.
- The `100vh` line is the fallback and `100dvh` overrides it where supported (Req 7.1). No `max-width`, outer margin, border, radius or card padding on the stage (Req 7.2). Because `.gb-sim` currently carries card padding/border/radius from the previous layout, those declarations are removed from `.gb-sim` and moved to `.gb-panel` internals only.
- Panel width is `clamp(340px, 28vw, 400px)`, which is always inside the required 340-400px range; the Browser_Frame takes the rest (`1fr`), so its width is `viewport - panel width` (Req 7.6, 7.7).

**Browser_Frame and Replica_Viewport.**

```css
.gb-browser   { display: flex; flex-direction: column; min-height: 0; min-width: 0; border: 0; border-radius: 0; }
.gb-browser-bar { flex: none; min-height: 0; /* the old 5.5rem reservation is dropped; tab + address on one compact row */ }
.gb-viewport  { flex: 1 1 auto; min-height: 0; min-width: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; position: relative; }
```

The Replica_Viewport fills everything below the address bar and is the only scroller for the replica page, so the Landing_Page document does not scroll while the visitor reads the replica (Req 7.3-7.5). `overscroll-behavior: contain` stops scroll chaining into the document. The Simulation_Label stays in the bar.

**Mock_Panel dock.** `.gb-panel-dock` is the second grid column in row 2 with `overflow-y: auto; min-height: 0`, so a tall panel scrolls inside itself and never moves the Browser_Frame (Req 7.8). It has a left border instead of a card outline.

**Narrow_Layout (< 45rem).** `.gb-stage-body` stays one column: the Browser_Frame takes the full width and the dock becomes a bottom sheet:

```css
@media (max-width: 44.99rem) {
  .gb-stage-body { grid-template-rows: minmax(0, 1fr) auto; }
  .gb-panel-dock { max-height: 60dvh; border-top: 2px solid var(--gb-border-strong); }
  .gb-panel-dock[data-expanded='false'] .gb-panel { display: none; }  /* only the sheet toggle row shows */
}
@media (min-width: 45rem) { .gb-sheet-toggle { display: none; } }
```

`simulator.js` renders a `<button class="gb-sheet-toggle" aria-expanded="false" aria-controls="gb-panel">Gabriel panel</button>` as the dock's first child. Activating it (click, Enter, Space) flips `data-expanded` and `aria-expanded`. It starts collapsed so the replica is dominant at 320px, and expands automatically when Findings become ready (Req 7.9, 7.10). Document-level horizontal scroll is prevented by `min-width: 0` on every grid/flex child and `overflow-x: hidden` on the stage, and the Fixture_Bar scrolls horizontally inside itself (`overflow-x: auto; flex-wrap: nowrap`) (Req 7.11, 12.5).

**Fixture_Bar.** The existing `.gb-selector` becomes the content of `.gb-stage-bar`: three `<button aria-pressed>` controls with accessible names (the fixture titles shortened), the existing visible focus ring, in one row. Activation calls `select(id)`, which rebuilds the browser and panel inside the stage and sets focus on the pressed bar button only, never outside the stage (Req 12.3, 12.6).

**Aligning the Scene to the viewport (Req 7.13).** Three rules together make the stage fill the viewport once the visitor arrives:

1. `#scene-simulator { scroll-margin-top: 0; scroll-snap-align: start; }` and `html { scroll-snap-type: y proximity; }`. Proximity snapping only pulls the page into alignment when the visitor stops near the Scene, and it does not trap them (the replica scroller uses `overscroll-behavior: contain` and the other Scenes have no snap points requirement). Under `prefers-reduced-motion: reduce` the existing `scroll-behavior: auto` rule applies and no smooth animation runs.
2. `html { scroll-padding-top: var(--gb-space-5) }` currently offsets anchor jumps; the Simulator Scene overrides it with `scroll-margin-top: calc(-1 * var(--gb-space-5))` so an anchor or snap lands with the stage top flush to the viewport top.
3. The stage is exactly viewport-high and the Scene has no padding, so once aligned, no sibling Scene content is visible beside or inside it. The honesty paragraph lies below the fold of the aligned stage.

The Brand_Mark remains the only fixed element over the stage, inside the reserved top band.

### Scroll reset on fixture change (Req 7.12)

`select(id)` rebuilds `.gb-viewport` content and then sets `viewport.scrollTop = 0` (and `scrollLeft = 0`) after the new renderer's node is appended. A new test selects a fixture, sets a non-zero `scrollTop`, selects another, and asserts 0. `showPassage()`'s `mark.scrollIntoView({ block: 'center' })` keeps working: its nearest scrollable ancestor is now the Replica_Viewport, so only the replica scrolls, and the document does not jump. It is called with `{ block: 'center', inline: 'nearest' }` to avoid horizontal movement.

### Site_Chrome in the renderers

Each renderer's `render(fixture, helpers)` now returns a complete page whose root is the existing `.gba-page` / `.gbx-page` / `.gbu-page` and whose children are Site_Chrome regions around one main-content region.

```js
// Shared by all three renderers; passed in through helpers so nothing is duplicated.
helpers.chrome = {
  inert(btnOrLink) { /* sets type="button" on <button>, role/tabindex on faux links, preventDefault on click; no href, no form */ },
  icon(name)       { /* returns an inline <svg aria-hidden="true"> built with createElementNS from a small path table */ }
};
```

Rules that apply to every Site_Chrome element (Req 5.11-5.13):

- **Inert controls.** Chrome "links" are `<span role="link">`-free: they are `<button type="button">` elements (or plain `<span>` for non-interactive labels) with a click handler that calls `preventDefault()` and does nothing else. No chrome element has an `href`, `form`, or `action`, so activating it cannot navigate or issue a request. Because they are real buttons they stay keyboard-reachable and inherit the visible focus ring. The `:where(.gb-sim) button` rule (below) supplies base styling without overriding renderer classes.
- **No assets.** Wordmarks are styled text, icons are inline SVG built from `helpers.chrome.icon`, and avatars, hero images and illustrations are CSS shapes or SVG. The renderer files contain no `<img>`, `url(`, `@font-face`, `http` hosts other than the fixture's displayed address string, `fetch(` or `XMLHttpRequest` (Req 5.12, 11.10).
- **Original wording.** All labels, nav items, list items and banner sentences are authored paraphrases, not copied from the real sites (Req 5.11).
- **Highlight targets stay in main content.** `texts` is built only from the main-content containers (`.gba-article` paragraphs, `.gbx-reply` / post text, `.gbu-legal-body` page text). Chrome text (sidebar, nav, footer, banner) is never registered in `texts` and so is never highlighted; `findUnit()`/`paintUnit()` only see the registered containers (Req 5.16). Quotes in findings are authored only from `pages`/`posts` text, never from chrome strings.
- **Sticky vs scrolling chrome (Req 5.15).** Everything scrolls inside `.gb-viewport`. Bars the real site keeps fixed use `position: sticky; top: 0` relative to that scroller: the Atlantic utility bar plus masthead, the X left rail (`position: sticky; top: 0; height: 100%` / `align-self: start`) and the Uber top bar. The Atlantic bottom player bar uses `position: sticky; bottom: 0`. All other chrome (sidebars, footers, banners, breadcrumbs) is in normal flow. The X sign-up prompt bar is `sticky; bottom: 0`. Sticky positioning requires that no ancestor between the bar and `.gb-viewport` sets `overflow` other than visible; renderer roots therefore never set `overflow`.

**Atlantic_Renderer chrome (Req 5.8).** `.gba-utility` (search, sign-in, subscribe), `.gba-masthead` with `<nav aria-label="Sections">` of primary section items, `.gba-layout` as a two-column grid (article column + `.gba-sidebar` related-reading list; collapses to one column at <45rem inside the frame by a container-width rule, not a viewport media query, since the frame's width differs from the viewport's), `.gba-player` bottom bar (play, scrubber drawn with CSS, time labels), `.gba-footer` link columns, `.gba-consent` banner. Existing masthead/section/headline/byline/hero/listen module remain.

**X_Renderer chrome (Req 5.9).** `.gbx-shell` is a three-column grid: `.gbx-rail` (home, search, notifications, messages, profile, post button, all SVG icon + label), `.gbx-timeline` (post card, `.gbx-actions` engagement bar with reply/repost/like/share/view counts, replies `<ol>`), `.gbx-aside` (search field, "what's happening" list). `.gbx-signup` sticky bottom prompt bar and `.gbx-footer-links` row complete it. The rail collapses to icon-only below the frame's width threshold and the aside is hidden there.

**Uber_Renderer chrome (Req 5.10).** `.gbu-topbar` dark bar with primary nav list and sign-in / sign-up buttons, `.gbu-locale` language and region selector (a non-functional button), `.gbu-breadcrumb` trail, `.gbu-toc` legal sidebar (kept from the existing TOC, still driving the pager), `.gbu-legal-body`, `.gbu-footer` link columns, `.gbu-cookie` banner. All chrome text is Spanish.

**Frame-relative responsiveness.** The Replica_Viewport width is not the viewport width (the panel takes 340-400px). Each renderer root declares `container-type: inline-size` and uses `@container` queries for its column collapses, so layouts respond to the frame, not the window. This is plain CSS, no new dependency. At a 320px window the frame is 320px wide, the single column collapses, and no horizontal overflow occurs at the default state (Req 7.11, 11.13).

### Closing Scene (`index.html`, `css/narrative.css`)

```html
<section class="scene" id="scene-run" aria-labelledby="run-title" data-scene="run">
  <h2 id="run-title" class="display">Run the real Gabriel</h2>
  <p class="lede">This page is a simulation made to show how Gabriel works. To use it for real, open the repository and install it in Google Chrome.</p>
  <a class="button button-large" href="https://github.com/Valdefer54/Gabriel" target="_blank" rel="noopener">Open the GitHub repository</a>
</section>
```

- The numbered install-steps `<ol class="steps">`, the judging-access paragraph and the "judges' install guide" inline link are all removed from this Scene (Req 8.4); those documents move to the footer only (Req 9.1, already present there today as `../submission/JUDGES.txt`).
- The Scene contains only the headline, one sentence and one button; there is no separate `.honesty` paragraph. The single sentence is itself the simulation disclaimer: it states that the page is a simulation made to show how Gabriel works, and tells the visitor to open the repository and install Gabriel in Google Chrome to use it for real (Req 8.1, 8.5). The button is a direct child anchor, not wrapped in a `<p>`, so the Scene has exactly one `<p>` and exactly one `<a>`, and no list. The Simulator-side disclosure (that the demo sends nothing over the network) stays in the Simulator Scene's `#simulator-honesty` paragraph and in the footer (Req 9.3).
- `.button-large` is a new, additive CSS class (`font-size: var(--gb-size-2); padding: var(--gb-space-2) var(--gb-space-4); min-height: 3.5rem;`) layered on the existing `.button` rules, giving the sole closing action more visual weight befitting a one-button Scene.

### `narrative.js` changes

No change to `selectCurrentScene`'s logic or signature (Req-driven tests in `narrative.test.mjs` keep passing unmodified). `init()` gains an optional, defensively-guarded block: if a `.scene-dots li[data-scene-dot]` list exists in the document, its `aria-hidden` dots are toggled the same way `.progress-nav a[aria-current]` was toggled before, by delegating to the same `setCurrent(id)` closure (renamed internally to update both the removed nav, if absent, and the dots, if present). Because `.progress-nav` no longer exists in the markup, `linkFor()`'s `querySelector` simply returns `null` and the function no-ops for nav links while still updating dots — no behavior branch needs to know whether the header was removed.

## Live analysis through the Demo_Endpoint (Requirements 13-16, 18)

### Fixture_Text_Registry (`api/_fixture-registry.mjs`)

```js
// api/_fixture-registry.mjs
// Server-side allow-list. Kept equal to site/js/fixtures.js by
// api/_fixture-registry.test.mjs, which loads fixtures.js in a node:vm
// sandbox and compares joined page/post text per Fixture_Id.
export const FIXTURE_IDS = ['atlantic', 'x', 'uber'];

const registry = {
  atlantic: { mode: 'noticia', text: [/* fixture.pages text, source of truth: site/js/fixtures.js */].join('\n') },
  x:        { mode: 'tweet',   text: [/* fixture.posts text, in index order */].join('\n') },
  uber:     { mode: 'terminos', text: [/* fixture.pages text */].join('\n') }
};

export function registryEntry(fixtureId) {
  return Object.hasOwn(registry, fixtureId) ? registry[fixtureId] : undefined;
}
```

- `fixtureId` values are `atlantic`, `x`, `uber` — short, stable identifiers distinct from the Lab_Fixture `id`s already used in `site/js/fixtures.js` (`atlantic`, `x-post`, `uber-terms`); `site/js/live.js` is the single place that maps one to the other, so the Demo_Endpoint, the registry and the test never need to know about the `site/`-side naming.
- Each entry's `text` is the exact concatenation of that Lab_Fixture's `pages[].text` (joined the same way `docText()` joins pages in `src/panel.js`, `pages.map(p => p.text).join('\n')`) or, for the X_Fixture, `posts[].text` in `index` order. The Demo_Endpoint compares the request's submitted text against this value with strict string equality (Requirement 14.2) — not a normalized or whitespace-collapsed comparison — so the registry's text must be generated from, or kept byte-identical to, `site/js/fixtures.js`.
- `mode` is the server-chosen Analysis_Pipeline mode for that fixture (`noticia` for the Atlantic article, `tweet` for the X thread, `terminos` for the Uber document), never taken from the request (Requirement 14.3).
- **Keeping it in sync.** `api/_fixture-registry.test.mjs` loads `site/js/fixtures.js` in the same `node:vm` sandbox pattern `site/js/fixtures.test.mjs` already uses, computes each Lab_Fixture's joined text the same way, and asserts it equals `registryEntry(fixtureId).text` for all three ids (Requirement 19.6). This makes `api/_fixture-registry.mjs` a derived artifact in practice: the maintainer regenerates its `text` values whenever a Lab_Fixture's wording changes, and the test fails loudly if the two drift. `DEVELOPMENT.md` documents this pairing (Requirement 18.7).

### The `api/analyze.mjs` handler

```js
// api/analyze.mjs
import { Problem, validateInput, verifyOutput, askDeepSeek } from '../server/analysis.mjs';
import { FIXTURE_IDS, registryEntry } from './fixture-registry.mjs';

const ALLOWED_ORIGINS = [process.env.VERCEL_URL && 'https://' + process.env.VERCEL_URL, 'http://127.0.0.1:3000', 'http://localhost:3000']
  .filter(Boolean).concat((process.env.DEMO_ALLOWED_ORIGIN || '').split(',').filter(Boolean));
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_IP = 10;
const DAILY_LIMIT = () => Number(process.env.DEMO_DAILY_LIMIT) || 300;
const MAX_BODY_BYTES = 64 * 1024;

// In-memory, best-effort (Requirement 14.11): reset whenever the serverless
// instance is recycled. Not a durable or cross-instance limit.
const perIp = new Map();     // ip -> number[] (request timestamps within WINDOW_MS)
let dailyCount = 0;
let dailyDay = currentDay();
function currentDay() { return new Date().toISOString().slice(0, 10); }

export default async function handler(req, res, analyze = askDeepSeek) {
  const origin = req.headers.origin;
  const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); };
  try {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(405, { error: 'Only POST is accepted.' }); }
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return send(403, { error: 'Origin not allowed.' });
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
    const ip = clientIp(req);
    if (dailyDay !== currentDay()) { dailyDay = currentDay(); dailyCount = 0; }
    if (dailyCount >= DAILY_LIMIT()) return send(429, { error: 'The demo limit has been reached for today' });
    const retry = rateLimited(ip);
    if (retry) { res.setHeader('Retry-After', String(retry)); return send(429, { error: 'Too many requests. Please wait a moment and try again.' }); }
    const body = await readJsonBody(req, MAX_BODY_BYTES); // throws Problem(413) past the cap
    if (!FIXTURE_IDS.includes(body?.fixtureId)) return send(400, { error: 'Unknown Lab_Fixture.' });
    const entry = registryEntry(body.fixtureId);
    const submittedText = typeof body.text === 'string' ? body.text : (Array.isArray(body.pages) ? body.pages.map(p => p?.text).join('\n') : '');
    if (submittedText !== entry.text) return send(400, { error: 'This page text does not match a known simulated page.' });
    if (!process.env.DEEPSEEK_API_KEY) return send(503, { error: 'The live demo is not configured.' });
    const input = { mode: entry.mode, pages: entry.pages, thread: entry.mode === 'tweet' || undefined,
      question: typeof body.question === 'string' ? body.question : undefined,
      context: typeof body.context === 'string' ? body.context : undefined, partial: entry.mode === 'tweet' };
    // Client-supplied model/prompt/system/temperature/maxTokens/apiKey fields are never read (Requirement 13.9).
    validateInput(input);
    const result = verifyOutput(await analyze(input, AbortSignal.timeout(85000)), input);
    dailyCount++;
    send(200, result);
  } catch (error) {
    send(error?.status || 500, { error: error instanceof Problem ? error.message : 'The analysis could not be completed.' });
  }
}
```

- **Injectable analysis function (Requirement 13.11).** `handler(req, res, analyze)` takes `analyze` as its third parameter, defaulting to the real `askDeepSeek` export from `server/analysis.mjs`. `api/analyze.test.mjs` calls `handler(fakeReq, fakeRes, fakeAnalyze)` directly, so every test in Requirement 19.4 runs with no network access: `fakeAnalyze` is a plain async function returning a canned, schema-valid object (or throwing a `Problem`), and `verifyOutput`/`validateInput` run for real against it, exercising the same code path as `server/http.mjs`.
- **Reuse of `server/analysis.mjs`.** `Problem`, `validateInput`, `verifyOutput`, `askDeepSeek` are imported, unmodified, from `server/analysis.mjs`; `makeMessages` is used only indirectly through `askDeepSeek`. Nothing in `server/analysis.mjs` is touched by this feature — the design preserves it as the single Analysis_Pipeline shared by the extension's local server (`server/http.mjs`) and the Demo_Endpoint, so a future prompt or verification change made there automatically reaches both.
- **Request validation and the registry check (Requirement 14.1-14.3).** The Fixture_Id allow-list check and the exact-text-equality check against `registryEntry()` both run, and both fail closed with 400, strictly before `analyze()`/`askDeepSeek` is ever called; `input.pages`/`input.question`/`input.context` are built from `entry`/`body.question`/`body.context` only, never from a client-supplied `mode`, `pages` content, or document text beyond what already matched the registry verbatim. This is why `verifyOutput` still receives `entry.pages` (the registry's own, trusted copy of each Lab_Fixture's `{ page, text }` entries, mirrored next to `text` in the real file) rather than whatever the client sent.
- **Size cap (Requirement 14.4).** `readJsonBody(req, MAX_BODY_BYTES)` counts bytes while streaming the body (same pattern as `server/http.mjs`'s `for await (const chunk of req)` loop) and throws a `Problem(413, ...)` the moment the running total exceeds 64 KiB, before `JSON.parse` runs on untrusted, potentially huge input.
- **Rate limit and daily cap (Requirement 14.5-14.6, 14.11).** `perIp` is a `Map<ip, number[]>` of request timestamps pruned to the trailing 10-minute window on each check; more than 10 entries in that window yields 429 with a computed `Retry-After` (seconds until the oldest timestamp in the window expires). `dailyCount` resets when the UTC day (`currentDay()`) changes and is compared against `DEMO_DAILY_LIMIT` (default 300). Both counters live in module-level memory, so they reset whenever Vercel recycles the function instance; the design accepts this explicitly (Requirement 14.11) rather than pretending it is a durable limit, and `DEVELOPMENT.md` states the DeepSeek account's platform-level spend cap is the real hard limit.
- **Origin / CORS (Requirement 14.8).** `ALLOWED_ORIGINS` is the deployed origin (derived from Vercel's `VERCEL_URL` environment variable, which Vercel sets automatically per deployment) plus the local development origins (`http://127.0.0.1:3000`, `http://localhost:3000`, matching `vercel dev`'s default port) plus an optional operator-supplied `DEMO_ALLOWED_ORIGIN` for a custom domain. A request with a foreign `Origin` header gets 403 before any other work; `Access-Control-Allow-Origin` is only ever set to the exact matched origin, never `*` and never an origin the check rejected, so the browser's own same-origin policy backs up the server check for any cross-origin page that tries to call the endpoint.
- **Method restriction (Requirement 14.7).** Any method other than `POST` gets 405 with an `Allow: POST` header, checked first, before the Origin check, so a same-origin `GET`/`OPTIONS` probe is also rejected (Vercel's platform handles `OPTIONS` preflight only if the function opts in; this design does not add `OPTIONS` handling because `site/js/live.js`'s request is a simple same-origin `POST` with `Content-Type: application/json`, which is not a CORS-preflighted request from a same-origin page).
- **Missing key (Requirement 14.9).** Checked after the registry/text check (so an invalid request never leaks whether the key is configured) and before calling `analyze()`; the message is the fixed string "The live demo is not configured.", naming no environment variable or file path.
- **Error shape (Requirement 14.10, 19.5).** Every response, success or failure, is `send(status, body)` with `Content-Type: application/json`; every failure body is exactly `{ "error": "<message>" }` — no `stack`, no `cause`, no echoed request body, no document text. `api/analyze.test.mjs` asserts this shape for every case in Requirement 19.4 and additionally greps the full serialized response and any value passed to `console.*` (there are none in the success path; the catch block never logs) for the literal `DEEPSEEK_API_KEY` value and for a fixture's document text (Requirement 19.5).
- **No logging of document text (Requirement 13.10).** The handler contains no `console.log`/`console.error`/`console.debug` call that includes `input`, `body`, or any Lab_Fixture text; the only potential log output is the platform's own request/response line (method, path, status), which Vercel controls and which this design does not add to.
- **Ignoring client-supplied model/prompt fields (Requirement 13.9).** `body.model`, `body.prompt`, `body.system`, `body.temperature`, `body.maxTokens`, `body.apiKey` (or any other key) are never read; `input` is built explicitly field-by-field from `entry` and the two narrow, re-validated `question`/`context` strings, so an attacker-supplied object with extra fields has no effect, which the request-validation test (Requirement 19.4) also exercises directly by sending such fields and asserting they do not reach `analyze()`'s input.

### The client: `site/js/live.js`

```js
// site/js/live.js (classic script, no modules; loaded after quote-verifier.js and simulator.js, before app.js)
(function () {
  'use strict';
  var G = (window.Gabriel = window.Gabriel || {});
  var TIMEOUT_MS = 90000;
  var ENDPOINT_IDS = { atlantic: 'atlantic', 'x-post': 'x', 'uber-terms': 'uber' }; // site fixture.id -> server fixtureId

  function isFileProtocol() { return typeof location !== 'undefined' && location.protocol === 'file:'; }

  // Builds the exact text the Fixture_Text_Registry expects: pages[].text or
  // posts[].text joined with '\n', in source order. Pure, reused by a test.
  function registryText(fixture) {
    var units = Array.isArray(fixture.posts) ? fixture.posts : (fixture.pages || []);
    return units.map(function (u) { return u.text; }).join('\n');
  }

  // Re-verifies every Finding's every quote against the Lab_Fixture text with
  // the same quote-verifier.js the Prepared_Example path uses (Requirement 13.7, 15.7).
  function reverify(fixture, liveFindings) { /* calls G.quoteVerifier.verify per evidence item,
    drops a Finding if any quote is rejected, logs every attempt into a 'live' Verification_Log */ }

  function fetchLive(fixture, question, conversationContext) {
    var body = { fixtureId: ENDPOINT_IDS[fixture.id], text: registryText(fixture) };
    if (question) { body.question = question; body.context = conversationContext || ''; }
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
    return fetch('/api/analyze', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: controller.signal
    }).then(function (response) {
      clearTimeout(timer);
      return response.json().catch(function () { return {}; }).then(function (data) { return { response: response, data: data }; });
    }, function (error) {
      clearTimeout(timer);
      throw { kind: error && error.name === 'AbortError' ? 'timeout' : 'network' };
    });
  }

  // Maps a settled fetchLive() outcome to one of: { kind:'live', ... } | { kind:'fallback', reason, message }.
  function classify(outcome) { /* status 200 -> live (after reverify); 429 -> fallback 'limit';
    503 -> fallback 'unconfigured'; other non-2xx or JSON without findings/answer -> fallback 'error' */ }

  G.live = { isFileProtocol: isFileProtocol, registryText: registryText, reverify: reverify, fetchLive: fetchLive, classify: classify };
})();
```

- **Fetch with a 90-second timeout (Requirement 15.1).** `fetchLive` races the `fetch` against a `setTimeout`-driven `AbortController`; on abort, the caller's `.catch` receives `{ kind: 'timeout' }`, which `classify`/the caller map to the same "live analysis unavailable" fallback message as a network error, per Requirement 15.1 treating "fails to connect, times out after 90 seconds, or returns 5xx" as one fallback case.
- **Mapping the response onto the Simulator's state machine.** `live.js` does not reimplement `runAnalysis`; it produces a result shaped exactly like `runAnalysis`'s return value (`{ findings, log }`, Finding shape `{ id, category, title, explanation, question, origin, quotes }`) from the Demo_Endpoint's `{ findings: [...] }` or `{ answer, evidence }` JSON, then calls the existing `advance(state, fixture)` / a new `advanceWithResult(state, result)` entry point in `simulator.js`'s pure core (see "`simulator.js` changes for live analysis" below) so every rendering function downstream (`renderReady`, `renderCarousels`, `renderConversation`) is unaware whether its input came from `runAnalysis` or from a Live_Result — they only ever see the same `{ findings, log }` / `{ answer, evidence }` shapes.
- **Client-side re-verification (Requirement 13.7, 15.7).** `reverify(fixture, liveFindings)` runs `G.quoteVerifier.verify(quote, unitText)` for every evidence item of every returned Finding, exactly as `runAnalysis` already does for Prepared_Examples; a Finding is kept only if every one of its quotes verifies, and every attempt (verified or rejected, with reason) is appended to the Verification_Log, labelled `source: 'live'` so `renderLog` can show the "live" label (Requirement 13.8). This re-verification is necessary even though `server/analysis.mjs`'s `verifyOutput` already verified server-side, because Requirement 13.7 asks the Simulator itself, not only the server, to only display passing quotations — the same "never trust, always verify at the display layer" rule Requirement 4.1 already applies to Prepared_Examples.
- **Fallback to Prepared_Examples with a label (Requirement 15.1-15.5).** `classify()` turns a settled or failed `fetchLive()` outcome into one of four fallback reasons (`timeout`/`network`/`5xx` → "Live analysis is unavailable right now."; `429` → the Demo_Endpoint's own "The demo limit has been reached for today" or per-IP message; `503` → "The live demo is not configured."; none of the above but a malformed success body → the generic unavailable message) or `{ kind: 'live', ... }`. On any fallback, `live.js` calls the same `runAnalysis(fixture)` Prepared_Example path already in `simulator.js` and the panel renders the fixed label "Prepared example, not a live analysis" (Requirement 15.4); on `kind: 'live'`, that label is never rendered (Requirement 15.5). Pressing Start analysis again after a fallback simply re-invokes `fetchLive` (Requirement 15.6); there is no retry backoff beyond the rate limiter already enforced server-side.
- **`file://` detection (Requirement 15.9).** `isFileProtocol()` is checked by the caller before ever invoking `fetchLive`: when `location.protocol === 'file:'`, `live.js` short-circuits straight to the Prepared_Example path with a message that live analysis needs the deployed or locally served page, matching the existing project rule that the Landing_Page must still work when opened directly as a file.
- **Local operation (Requirement 15.8).** When served by `vercel dev` or (for the static assets only) `npm start`, `fetch('/api/analyze')` resolves against the same local origin that is serving `site/`, so no base URL or environment-specific endpoint needs to be configured in `live.js` itself.
- **No key, model or prompt field in the request (Requirement 19.3).** The request body built by `fetchLive` contains only `fixtureId`, `text`, and, for a question, `question`/`context` — the same four keys `api/analyze.mjs` reads and no others, which the test for Requirement 19.3 asserts directly against the body passed to a stubbed `fetch`.

### `simulator.js` changes for live analysis

- A new pure function `advanceWithResult(state, result, source)` (`source: 'live' | 'prepared'`) replaces the final `ready`-producing step of `advance()` when the result came from `live.js` rather than from the loading-phase timer calling `runAnalysis` directly; it performs the same state transition `advance()`'s last branch performs (`status: 'ready'`, `result`, `log`) but tags `next.resultSource = source` so `renderReady`/`renderLog` know whether to show the "live" label or the "Prepared example, not a live analysis" label. `advance()` itself is unchanged for the loading-phase timer sequence; the DOM wiring layer decides, once the three loading phases finish, whether to call `runAnalysis` synchronously (Prepared_Examples, or `file://`) or to await `live.js`'s `fetchLive`/`classify` and then call `advanceWithResult` with whichever outcome comes back, still only after the existing three-phase loading sequence has shown Extraction/Analysis/Verification (Requirement 13.5).
- `ask()` gains the same `source` tag on the appended turn (`matched` turns from `matchQuestion` are tagged `'prepared'`; a turn produced by a Live_Result's `answer`/`evidence` is tagged `'live'`), so the Conversation section can label a live answer the same way a live Finding set is labelled, keeping Requirement 13.4's "answer it through the same Analysis_Pipeline question behaviour" visible to the visitor.
- No change to `getUnits`, `findUnit`, `quoteInfo`, `matchQuestion`'s matching logic, or any Site_Renderer; `live.js` is strictly additive at the boundary between the network call and the existing state machine.

## Dev docs updates (Requirement 18)

- **`vercel.json`** (new, repository root):
  ```json
  {
    "buildCommand": false,
    "outputDirectory": "site",
    "rewrites": [{ "source": "/api/analyze", "destination": "/api/analyze" }]
  }
  ```
  `buildCommand: false` tells Vercel to skip the build step entirely (there is nothing to compile), `outputDirectory: "site"` serves the existing static files as-is, and function files under the top-level `api/` directory are picked up automatically by Vercel's filesystem-based routing without a `functions` block (Requirement 18.1). `api/analyze.mjs`'s `.mjs` extension is served by Vercel's Node.js runtime, which supports ESM `.mjs` functions without a `package.json` `"type": "module"` requirement at the root (the existing root `package.json` already declares `"type": "module"`, so this is consistent either way).
- **`DEVELOPMENT.md`** gains:
  - A short "Demo deployment" subsection listing `DEEPSEEK_API_KEY` (required), `DEEPSEEK_MODEL` (optional, existing default `deepseek-flash`), and `DEMO_DAILY_LIMIT` (optional, default 300) (Requirement 18.2).
  - Instructions to set `DEEPSEEK_API_KEY` on Vercel through Project Settings → Environment Variables, or `vercel env add DEEPSEEK_API_KEY`, for both the Production and Preview environments, with an explicit "never commit this key" note (Requirement 18.3).
  - Instructions to run the demo locally with `vercel dev` (reading a git-ignored `.env`), and a note that `npm start` continues to serve `server/http.mjs`'s existing local endpoint for the extension itself, unaffected by `api/analyze.mjs` (Requirement 18.4).
  - A note that the DeepSeek account backing the deployment should carry a platform-level spend limit, named as the real hard cap behind the best-effort in-memory counters (Requirement 18.6, 14.11).
  - A "Keeping the Panel_Mirror in sync" subsection (Requirement 17.9) pointing at `src/panel.html`/`src/panel.css`/`src/panel.js`/`src/sections.js` as the files `site/js/panel.js`/`site/css/panel-mirror.css` mirror, and at `site/js/panel.order.test.mjs`/the new panel-parity test as the check that catches drift.
  - A "Files to keep in sync" list naming `api/_fixture-registry.mjs` and `site/js/fixtures.js` (Requirement 18.7), cross-referencing `api/_fixture-registry.test.mjs`.
- **`.env.example`** gains `DEMO_DAILY_LIMIT=300` alongside the existing `DEEPSEEK_API_KEY=` (left empty, no real secret) and `DEEPSEEK_MODEL=deepseek-flash` lines (Requirement 18.5); the existing `.env.example` already omits a real key value, so only the new variable is appended.
- **README files, `#simulator-honesty`, footer (Requirement 16.1-16.3).** The sentence "The simulator sends nothing anywhere" (and `site/README.md`'s "It sends nothing over the network") is replaced, in `index.html`'s `#simulator-honesty`, in the footer disclosure, and in `README.md`/`README.es.md`/`site/README.md`, by one disclosure: "These pages are simulations. Pressing Start analysis sends the text of the simulated page to a server that runs the analysis. Nothing else is collected." (Spanish equivalent in `README.es.md`). The Closing_Scene keeps no disclosure paragraph of its own (Requirement 16.4, unchanged from Requirement 9.3). The existing no-truth-claim sentence in `DEVELOPMENT.md`/README files is untouched (Requirement 16.5); Requirement 16.6 (no storage/cookies/analytics) is already true of the Landing_Page and `live.js` introduces no `localStorage`/`sessionStorage`/cookie/analytics call, which `site.test.mjs`'s existing source scan already forbids project-wide.

## Data Models

No new persisted or server-exchanged data model is introduced; this feature is entirely client-side, static Lab_Fixture literals. The Lab_Fixture shape is documented above and in `site/README.md`'s "Edit a Fixture" section, which is updated to describe the three realistic Lab_Fixtures, the `renderer` field, and the `meta` bag instead of the four prior generic fixtures.

**Amendment (Requirements 13-14).** The Demo_Endpoint introduces one small, server-only, non-persisted data shape: the request body `{ fixtureId, text, question?, context? }` and the Fixture_Text_Registry entry `{ mode, text, pages }`. Neither is persisted to disk or a database; the registry is a static module and the rate-limit counters are transient, in-memory, best-effort state scoped to a single serverless instance's lifetime (Requirement 14.11). No document text or analysis result is written to any log, file or store by `api/analyze.mjs` (Requirement 13.10).

## Error Handling

- **Missing or unknown `fixture.renderer`**: `buildBrowser()` throws; `select()`'s existing `try/catch` renders the existing `FALLBACK_MESSAGE` empty state and calls `say(FALLBACK_MESSAGE)`. No new error path.
- **Renderer script fails to load** (e.g. a future edit breaks one file): `G.renderers` is `undefined` or missing the key; same fallback path as above, verified by a dedicated unit test that deletes the registry entry and asserts the fallback message renders.
- **A Lab_Fixture evidence quotation fails verification** (the intentional altered-quote Finding): `runAnalysis()` already omits any Finding with at least one rejected quotation and logs every proposed quotation (verified or rejected) with its reason; this is unchanged behavior, now exercised by new Lab_Fixture data (Req 4.4, 4.5).
- **Ambiguous quotation**: `quoteInfo()` already computes `match: 'unique' | 'ambiguous'` via `countOccurrences`; `renderQuote` already omits "Show passage on page" when `match !== 'unique'`. Unchanged behavior, now exercised by new Lab_Fixture data (Req 4.6, 4.7).
- **CSS specificity lesson (`.gb-sim button`).** A selector `.gb-sim button { font: inherit; color: inherit }` (specificity 0,1,1) overrode single-class component rules such as `.gb-selector-option` (0,1,0), so button colors and fonts silently reverted. The fix, already in `simulator.css`, is `:where(.gb-sim) button` (specificity 0,0,1), which keeps the reset but never beats a component class. New stage, sheet-toggle, Site_Chrome button and renderer CSS must follow the same rule: resets go through `:where()`, and component rules use one class selector. A test scans `simulator.css` and the renderer CSS for `.gb-sim button`/`.gb-sim textarea`/`.gb-sim summary` selectors outside `:where()`.
- **Reduced motion**: the Brand_Mark's box-shadow and the optional scene-dots' fill transition both already read `var(--gb-motion-*)`, which collapse to `0ms` under `prefers-reduced-motion: reduce` through the existing `tokens.css` media query; no new reduced-motion branch is needed.
- **Demo_Endpoint connection failure, timeout, or 5xx**: `live.js`'s `classify()` returns `{ kind: 'fallback', reason: 'error' }`; the Simulator shows "Live analysis is unavailable right now." and runs the existing Prepared_Example path, labelled (Requirement 15.1).
- **Demo_Endpoint 429 (rate or daily limit)**: `classify()` returns `{ kind: 'fallback', reason: 'limit', message: <body.error> }`; the Simulator shows the Demo_Endpoint's own message and falls back to Prepared_Examples (Requirement 15.2).
- **Demo_Endpoint 503 (missing key)**: `classify()` returns `{ kind: 'fallback', reason: 'unconfigured' }`; the Simulator shows "The live demo is not configured." and falls back (Requirement 15.3).
- **`file://` origin**: detected before any request is attempted; the Simulator never calls `fetch` and goes straight to the labelled Prepared_Example path with a message naming the deployed or locally served page as the requirement for live analysis (Requirement 15.9).
- **A Live_Result Finding with an altered or unverifiable quotation**: `reverify()` omits that Finding from what is rendered and records the rejection, with reason, in the Verification_Log; this is the same code path (`quote-verifier.js`'s `verify()`) Prepared_Examples already use, so no new verification mechanism is introduced (Requirement 13.7, 15.7).
- **Demo_Endpoint request failures**: handled entirely inside `api/analyze.mjs`'s single `try/catch`, mirroring `server/http.mjs`'s existing pattern — any thrown `Problem` yields its own status and message; any other thrown value yields 500 and the fixed message "The analysis could not be completed.", never the underlying error's `stack` or `message` (Requirement 14.10).
- **Demo_Endpoint receiving a client-supplied `model`/`prompt`/`apiKey` field**: silently ignored, never read into `input`; this is not treated as an error because Requirement 13.9 only requires such fields to have no effect, not that the request be rejected.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Every Lab_Fixture evidence quotation's computed verification matches authored intent

For any evidence entry across the three Lab_Fixtures, running the Quote_Verifier on its `quote` against the exact text of the page or post named by its `page`/`index` SHALL produce `result: 'verified'` when the entry's authored `valid` is `true`, and `result: 'rejected'` when `valid` is `false`.

**Validates: Requirements 4.1, 4.4, 11.2, 11.3**

### Property 2: Rejected quotations always carry a reason in the Verification_Log

For any Lab_Fixture and any evidence entry whose computed Quote_Verifier result is `rejected`, the Verification_Log entry produced by `runAnalysis` SHALL include a non-empty `reason` string.

**Validates: Requirements 4.5**

### Property 3: Ambiguous quotations never receive a "Show passage on page" control

For any quote object passed to `panel.renderQuote` whose `match` is `'ambiguous'`, the rendered DOM fragment SHALL contain no element with class `gb-show-passage`, and for any quote object whose `match` is `'unique'`, the rendered fragment SHALL contain exactly one such element.

**Validates: Requirements 4.7**

### Property 4: Runtime verification ignores the authored `valid` flag

For any Lab_Fixture evidence entry, flipping its authored `valid` field before calling `runAnalysis` SHALL NOT change the computed Verification_Result, because the result is derived solely from the Quote_Verifier applied to the Lab_Fixture's page/post text.

**Validates: Requirements 4.8, 6.9**

### Property 5: Carousel navigation always returns to the collapsed (Show more) state

For any carousel key, any finding count of 2 or more, any starting position, and any sequence of `next`/`previous` moves interleaved with an expand action, calling the panel's move handler after an expand SHALL leave that carousel's expanded flag `false` and its toggle label `"Show more"` before the new position is applied.

**Validates: Requirements 6.4**

### Property 6: Carousel position wraps and stays in bounds

For any carousel length of 1 or more and any starting position within `[1, length]`, repeatedly applying `carouselReducer` with action `'next'` exactly `length` times SHALL return to the starting position, and the result of any single application SHALL always be an integer within `[1, length]`.

**Validates: Requirements 6.1, 6.3**

### Property 7: Every non-empty carousel section exposes a working Show more/Show less toggle

For any partition of a non-empty, randomly generated Finding list across the three sections, each section whose partitioned Finding count is greater than 0 SHALL render a `gb-carousel-more` control, and each section whose count is 0 SHALL render a `gb-empty-note` element instead of a card.

**Validates: Requirements 6.3, 6.7**

### Property 8: Table-of-contents entries match Uber_Fixture page count

For the Uber_Fixture, the number of `.gbu-toc` navigation items rendered by the Uber_Renderer SHALL equal the number of entries in `fixture.meta.toc`, which SHALL equal the number of entries in `fixture.pages`.

**Validates: Requirements 5.4**

### Property 9: X_Renderer reply count matches fixture reply count

For the X_Fixture, the number of `.gbx-reply` items rendered by the X_Renderer SHALL equal `fixture.posts.length - 1` (every post after the first).

**Validates: Requirements 5.3**

### Property 10: Stage geometry is exact at every viewport

For any viewport in the render-check set (1440×900, 1024×768, 390×844, 320×640), the Full_Viewport_Stage height SHALL equal the viewport height, and the Browser_Frame width SHALL equal the viewport width minus the docked Mock_Panel width at 45rem and wider, and SHALL equal the viewport width in the Narrow_Layout, with the docked panel width between 340px and 400px.

**Validates: Requirements 7.1, 7.2, 7.6, 7.7, 7.9, 11.12**

### Property 11: Brand_Mark never overlaps replica or panel content

For any viewport in the render-check set and any scroll position of the Replica_Viewport, the Brand_Mark's bounding box SHALL NOT intersect the Replica_Viewport's content area, the Mock_Panel, or any Fixture_Bar control.

**Validates: Requirements 12.1, 12.2, 12.7, 11.12**

### Property 12: Fixture change resets replica scroll

For any Lab_Fixture selected and any prior Replica_Viewport scroll offset, selecting a (different) Lab_Fixture SHALL leave the Replica_Viewport `scrollTop` equal to 0.

**Validates: Requirements 7.12**

### Property 13: Site_Chrome is complete and inert for every Lab_Fixture

For any Lab_Fixture and any element in its rendered Site_Chrome, the element SHALL have no `href` and no form owner, activating it SHALL NOT change `location` or call a network API, and the rendered output SHALL contain every Site_Chrome region named in Requirement 5 criteria 8, 9 and 10 for that Lab_Fixture.

**Validates: Requirements 5.8, 5.9, 5.10, 5.12, 5.13, 5.14, 11.9, 11.10**

### Property 14: Highlight targets are main-content only

For any Lab_Fixture, every node in the renderer's returned `texts` map SHALL be a descendant of the main-content region and SHALL NOT be a descendant of any Site_Chrome region, and every verified evidence quotation SHALL be found only inside those containers.

**Validates: Requirements 5.16, 4.1**

### Property 15: The DeepSeek API key is never present in `site/` or in a Demo_Endpoint response

For any file under `site/`, and for any response body or response header produced by `api/analyze.mjs` across the full space of valid and invalid requests, the value of `process.env.DEEPSEEK_API_KEY` SHALL NOT appear as a substring.

**Validates: Requirements 13.6, 14.10, 19.5, 19.7**

### Property 16: The Demo_Endpoint's Fixture_Id and text allow-list is enforced before any model call

For any request body with a Fixture_Id outside `{atlantic, x, uber}`, or with a Fixture_Id in that set but with `text` that differs from `registryEntry(fixtureId).text` by at least one character, the handler SHALL respond with status 400 and SHALL NOT invoke the injected `analyze` function.

**Validates: Requirements 14.1, 14.2, 14.3, 19.4**

### Property 17: Only quotations verified against the Lab_Fixture's own text are ever shown for a Live_Result

For any Live_Result returned by a (possibly adversarial or malformed) `analyze` function and any Lab_Fixture, every Finding present in the Simulator's rendered output after `live.js`'s re-verification pass SHALL have every evidence quotation appear verbatim (after whitespace collapsing) in the text of the page or post its evidence names, and every Finding dropped by that pass SHALL appear in the Verification_Log with a rejection reason.

**Validates: Requirements 13.7, 13.8, 15.7, 4.9**

### Property 18: A result is labelled as a Prepared_Example whenever and only whenever it did not come from a successful Live_Result

For any outcome `live.js`'s `classify()` can produce (live success, rate-limited, unconfigured, network error, timeout, malformed response), the Mock_Panel SHALL render the "Prepared example, not a live analysis" label if and only if the outcome's `kind` is `'fallback'`, and the Verification_Log SHALL be labelled `'live'` if and only if the outcome's `kind` is `'live'`.

**Validates: Requirements 15.4, 15.5, 13.8**

### Property 19: The Panel_Mirror reproduces the real panel's carousel structure for every Finding set

For any partition of a randomly generated Finding list across the three sections, the Panel_Mirror's rendered markup SHALL contain the same ordered set of carousel ids (`carousel-fallacies`, `carousel-biases`, `carousel-other`) and section label texts ("Possible fallacies", "Possible biases", "Other points") that `src/panel.html` defines, regardless of how many Findings fall into each section.

**Validates: Requirements 17.1, 17.2, 19.8**

## Testing Strategy

### Unit and example-based tests

- **`site/js/fixtures.test.mjs`** (extended): still loads `quote-verifier.js` + `fixtures.js` in a `node:vm` sandbox with `{ window: {} }`. Adds assertions that `fixtures.length === 3`, that the three `id`s are exactly `atlantic`, `x-post`, `uber-terms`, that `atlantic.lang === 'en'`, `'x-post'.lang === 'en'`, `'uber-terms'.lang === 'es'`, and that the X_Fixture's `posts[0].author` does not match a small denylist of well-known real X handles tied to the requested URL's numeric ID (a static, example-based guard for Req 3.7/3.8; exhaustive real-name detection is explicitly out of scope per the prework, flagged `Testable: no` for the "not copied verbatim" criterion, which is an authoring discipline documented in this design rather than a runtime check).
- **`site/js/panel.test.mjs`** (new): loads `quote-verifier.js` + `panel.js` in a `node:vm` sandbox; unit-tests `sectionKeyFor`, `partitionFindings`, `renderCarousels` structure (three sections in fixed order, arrows present, Show more hidden on empty sections), and `renderQuote`'s ambiguous/unique branching (also covered by Property 3 below as a property test).
- **`site/js/renderer-atlantic.test.mjs`, `renderer-x.test.mjs`, `renderer-uber.test.mjs`** (new): each loads its renderer file (classic script, DOM-touching) under Node's built-in `node:test` with a minimal DOM shim already available in this project's `simulator.test.mjs` pattern (or, if the renderer needs a document, under the existing render-check's headless-browser pattern instead of `node:vm`); asserts the structural elements named in Requirement 5 exist (masthead/section/headline/byline/hero/listen module; post card/avatar/handle/counts/replies; header bar/TOC/legal body), and that no `<img>` element other than the existing Gabriel icon is present and no literal `fetch(`/`XMLHttpRequest`/remote `url(` string appears in the renderer source (mirrors `site.test.mjs`'s existing third-party-resource scan, extended to the three new files).
- **`site/site.test.mjs`** (extended): adds checks that `index.html` contains a `brand-mark` element and no `<header class="site-header">`/`<nav class="progress-nav">`; that `#scene-run` contains exactly one paragraph, exactly one anchor whose `href` is `https://github.com/Valdefer54/Gabriel`, no list, and a paragraph text mentioning "simulation" and "Google Chrome"; that the footer contains the Trademark_Note sentence; extends the existing script/third-party-resource/banned-string/file-size scans to automatically cover the three new renderer JS/CSS files (no path list to update, since it walks the directory).
- **`site/boundary.test.mjs`** (unchanged logic, automatically covers new files): continues to walk every file under `site/`, so the three new renderer files are checked for `src/`/`server/` imports with no test-file change required.
- **`wording.test.mjs`** (unchanged logic, automatically covers new files): continues to walk `site/`, so new renderer/fixture text is scanned for the banned disinformation/truth-detection phrasing with no test-file change required.
- **`site/js/simulator.test.mjs`** (extended): updates fixture-id references (`news-en` etc. become `atlantic`/`x-post`/`uber-terms`); keeps the existing state-machine, question-matching, and "no network/storage/console" source-scan tests, extended to also scan the three renderer files.
- **A contrast-computation unit test** (new, in `panel.test.mjs` or a small `brand.test.mjs`): computes the WCAG relative-luminance contrast ratio between `--gb-accent` (`#142337`) and the Gabriel PNG's lightest opaque pixel value (sampled once, hard-coded as a documented constant, since the PNG itself does not change), asserting it is `>= 3`.
- **`api/analyze.test.mjs`** (new, Requirement 19.4): imports `handler` and `registryEntry`/`FIXTURE_IDS`; builds a minimal fake `req` (`method`, `headers`, an async iterable body) and a fake `res` (`statusCode`, `setHeader`, `end` capturing the written JSON). Covers, each with an injected `analyze`: allowed fixture + exact registry text (asserts `analyze` was called once with `mode`/`pages` from the registry, not the request); unknown Fixture_Id (400, `analyze` not called); text differing by one character (400, not called); a body exceeding 64 KiB (413, not called); `GET`/`PUT` (405, `Allow: POST`); an `Origin` header outside the allow-list (403, no `Access-Control-Allow-Origin` echoing it); 11 requests from the same fake IP inside 10 minutes (the 11th gets 429 with `Retry-After`); `dailyCount` forced past `DEMO_DAILY_LIMIT` via a test-only reset hook or by exceeding a small injected limit through `DEMO_DAILY_LIMIT=1`; missing `DEEPSEEK_API_KEY` (503, generic message); and `analyze` rejecting with a plain `Error` (500, JSON body with no `stack` property and a generic message). Also asserts, across every case, that no response body or header contains the literal test `DEEPSEEK_API_KEY` value or any Lab_Fixture document text (Property 15, Requirement 19.5), and that extra request fields (`model`, `prompt`, `apiKey`) never reach the `input` object passed to `analyze` (Requirement 13.9).
- **`api/_fixture-registry.test.mjs`** (new, Requirement 19.6): loads `site/js/fixtures.js` in the existing `node:vm` sandbox pattern, computes each Lab_Fixture's joined page/post text the same way `site/js/live.js`'s `registryText()` does, and asserts equality against `registryEntry(fixtureId).text` for `atlantic`, `x`, `uber`.
- **`site/js/live.test.mjs`** (new, Requirement 19.2-19.3): stubs the global `fetch` per case and drives `live.js`'s exported functions plus the Simulator's DOM wiring (loaded the same way `simulator.test.mjs` already loads `simulator.js` under a minimal DOM shim) through: live success (a Finding and an altered-quote Finding in the same response — asserts the altered one is omitted and logged rejected, the valid one is shown, the panel is labelled live and shows no prepared-example label); status 429 (friendly message shown, Prepared_Examples shown, prepared-example label shown); status 503 (not-configured message, Prepared_Examples, label); a rejected/aborted fetch promise (unavailable message, Prepared_Examples, label); and a timer-advanced timeout past 90 seconds (same as a network error). Also asserts the request `fetch` was called with, exactly, `{ method: 'POST', ... }` to `'/api/analyze'` and a body whose keys are a subset of `{ fixtureId, text, question, context }` (Requirement 19.3).
- **`site/boundary.test.mjs` / `site/site.test.mjs`** (extended): the existing `src/`/`server/`-import walk and `DEEPSEEK_API_KEY`-string grep, already run project-wide, are extended (by construction, since they walk `site/`) to also cover `live.js` and `panel.js`; a new assertion confirms neither string appears in any `site/` file (Requirement 19.7).
- **`site/js/panel.parity.test.mjs`** (new, Requirement 19.8): reads `src/panel.html` as text only (no `import`, no execution) with `node:fs`, extracts the ordered carousel keys, section label texts, and button texts (`Start analysis`, `Show more`, `Ask`) with small regular expressions, and asserts `site/js/panel.js`'s rendered output (via the existing panel test harness) contains the same ordered keys, the same label texts, and elements carrying every id and class named in Requirement 17 criteria 1 and 2 (`#loading`, `#phase`, `#phrase`, `#source`, `#analysis`, `#analyze`, `#info`, `#friendly`, `#analyze-anyway`, `#status`, `#results`, `#empty-findings`, `#carousels`, `#carousel-live`, `#chat`, `#turns-region`, `#turns`, `#ask`, `#pick`, `#file`, `carousel`, `carousel-head`, `carousel-label`, `carousel-count`, `carousel-more`, `carousel-position`, `carousel-card`, `carousel-arrow`, `slide`, `sr-only`).
- **`site.test.mjs` disclosure checks** (extended, Requirement 19.9): asserts `#simulator-honesty` and the footer contain the Requirement 16.1 disclosure sentence and no longer contain the substring "sends nothing".
- **Deployment checks** (new, Requirement 19.10): a small test asserts `vercel.json` exists and parses as JSON with `outputDirectory: "site"`, that `.env.example` contains the three variable names `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL`, `DEMO_DAILY_LIMIT`, and that `package.json`'s `dependencies` object has the same keys before and after this feature (a fixed snapshot list, so an accidental new dependency fails the test).

### Property-based tests

Property-based tests are hand-rolled loops of at least 100 iterations with a small seeded pseudo-random generator, matching the existing convention in this repository (e.g. `context.property.test.mjs`); no new dependency is added.

- **Property 1 and Property 4** are exercised together by extending the existing `fixtures.test.mjs` loop (already iterates every evidence entry of every fixture) to also run the flipped-`valid` check from Property 4, both tagged with their property numbers in comments.
- **Property 2** is exercised in a new `simulator.renderer.test.mjs` (or an extension of `simulator.test.mjs`) that generates 100+ random evidence entries with random `valid`/`quote` combinations against a generated source text, runs them through `runAnalysis`, and asserts every rejected log entry has a `reason`.
- **Property 3** is exercised directly against `panel.js`'s pure `renderQuote` with 100+ randomly generated quote objects varying `match`.
- **Property 5 and Property 6** are exercised against `panel.js`'s `carouselReducer` and the panel's expand/collapse state helper with 100+ random `(length, position, actionSequence)` tuples.
- **Property 7** is exercised with 100+ randomly generated Finding lists (random categories, random lengths including 0) run through `partitionFindings` and `renderCarousels`.
- **Property 8 and Property 9** are small, fixed-cardinality checks (3 TOC entries, N replies for the one X_Fixture) and are implemented as example-based assertions against the actual Lab_Fixture data and renderer output rather than randomized loops, since the input space is the fixed, authored fixture content, not an arbitrary domain; they are listed as properties because they are universally quantified over "every TOC entry" / "every reply", not because their input is randomized.
- **Property 15** is exercised by `api/analyze.test.mjs` generating 100+ random request bodies (random Fixture_Ids including invalid ones, random extra fields, random malformed JSON) and a random fake `DEEPSEEK_API_KEY` value, asserting the fake key string never appears in any response body or header across all of them; `site/boundary.test.mjs` covers the static, non-randomized half of the property (the string never appears in `site/` source).
- **Property 16** is exercised by `api/analyze.test.mjs` generating 100+ random `(fixtureId, text)` pairs — a mix of the three valid ids with exact registry text, valid ids with a single random character flipped, and random strings as `fixtureId` — asserting the injected `analyze` spy is called only for the exact-match cases and that every other case returns 400.
- **Property 17** is exercised by `site/js/live.test.mjs` generating 100+ random Live_Result-shaped responses (random findings, each with 0-3 evidence entries, each quote randomly either a verbatim substring of the Lab_Fixture text or a mutated string), running them through `reverify()`, and asserting every surviving Finding's quotes are verbatim substrings and every dropped Finding's quotes are logged with a reason.
- **Property 18** is exercised by `site/js/live.test.mjs` generating 100+ random `classify()` outcomes (random status codes, random network/timeout failures, random well-formed and malformed bodies) and asserting the prepared-example label and the live label are raised on exactly the expected, mutually exclusive subset of cases.
- **Property 19** is exercised by extending the existing `panel.carousel.property.test.mjs` pattern: 100+ random Finding lists (random categories, random lengths including 0) are partitioned and rendered, and the rendered markup's carousel ids and label texts are compared against the fixed list parsed from `src/panel.html` by `panel.parity.test.mjs`, rather than against a hard-coded expectation in the test itself, so a future edit to `src/panel.html`'s wording is caught here too.

### Test changes for the full-viewport redesign

- **Remove/replace:** any assertion of the `3fr/2fr` or `minmax(0,1fr) 360px` `.gb-workspace` grid, a `max-width` Scene container around the simulator, or `.gb-sim` card border/padding (in `site.test.mjs` and any simulator CSS scan). Replace with Req 7 checks: `.gb-stage` has `height: 100vh` followed by `height: 100dvh`, no `max-width` other than `none`, and a docked panel width expressed as `clamp(340px, …, 400px)` whose min and max are within 340-400.
- **`renderer-*.test.mjs`:** extend each to assert every Site_Chrome element listed in Req 5.8, 5.9, 5.10 (by class), that no chrome element has `href`/`src`, that clicking each chrome control does not change the document and calls nothing on a stubbed `fetch`, that `texts` keys point only into main-content containers (Property 14), and that sticky regions carry the expected `position: sticky` rule in the renderer CSS. The source scan for `<img>`, `url(`, `@font-face`, remote hosts, `fetch(` and `XMLHttpRequest` covers the enlarged files.
- **`simulator.test.mjs`:** add tests for the stage structure (bar, browser, dock order), the sheet toggle's `aria-expanded` flip by click and keyboard, scroll reset on fixture change (Property 12), and focus staying on the Fixture_Bar after selection.
- **`site.test.mjs`:** the Simulator Scene has the visually hidden `<h2>`, the `#simulator-honesty` paragraph after `#simulator-root`, `#scene-simulator` without padding/max-width, and the `:where()` scan from "CSS specificity lesson".
- **Fixture tests:** unchanged; chrome strings are not fixture evidence.

### Rendering check (`scripts/render-check.mjs`)

A new case set is added to the existing headless-Chrome rendering check (same `spawnSync`/`--dump-dom`/`--screenshot` approach already used for the panel; now pointed at `site/index.html` via a `file://` URL) that screenshots the Landing_Page at 1440×900, 1024×768, 390×844 and 320×640 and asserts:

- the Brand_Mark element's bounding box has an identical `top`/`left` position before and after scrolling the document to its bottom (fixed/sticky verification, Req 1.3);
- at least one Scene's headline/display element has a measured font size `>= 48px` (3rem) at the 1440×900 and 1024×768 viewports (Req 2.1);
- no element's `scrollWidth` exceeds `document.documentElement.clientWidth` at 320×640 (no horizontal overflow, Req 2.6, 7.4, NFR Accessibility 6);
- after selecting each of the three Lab_Fixtures in turn, the Mock_Browser's address text equals the fixture's exact `url` string (Req 3.3-3.5);
- at 1440×900 and 1024×768 the Mock_Panel's rendered width is within a documented tolerance of 360px (Req 7.2). **Superseded** by the geometry assertions below.

The implemented script is `scripts/render-check-site.mjs` (same `spawnSync` + `--dump-dom` pattern, in-page `measure(cfg)` writing JSON into `data-rc`). Its geometry assertions are rewritten for Requirements 7, 11.12, 11.13 and 12, at 1440×900, 1024×768, 390×844 and 320×640, for each of the three fixtures:

- after aligning the Simulator Scene (`scrollIntoView` + wait), `.gb-stage` `getBoundingClientRect().height` equals `innerHeight` and its width equals `documentElement.clientWidth` (Req 7.1, 7.2);
- at ≥45rem, `.gb-panel-dock` width is within 340-400px and spans the stage's row-2 height, and `.gb-browser` width equals `clientWidth - dock width` ±1px; at <45rem, `.gb-browser` width equals `clientWidth` and the dock is below it (Req 7.6, 7.7, 7.9);
- `.gb-viewport` `scrollHeight > clientHeight` for each fixture, setting `scrollTop = 200` changes only the viewport (`window.scrollY` unchanged), and selecting another fixture returns `scrollTop` to 0 (Req 7.5, 7.12);
- the Brand_Mark rect does not intersect the viewport content rect, the dock rect or any `.gb-selector-option` rect, and the `.gb-stage-bar` height is ≤ 3.5rem at ≥45rem (Req 12.1, 12.4, 12.7);
- at 390 and 320 widths, the sheet toggle exists, `aria-expanded` flips on click, and `documentElement.scrollWidth <= clientWidth` and the viewport `scrollWidth <= clientWidth` at default state (Req 7.10, 7.11);
- for each fixture, every Site_Chrome selector listed for it in Req 5.8-5.10 matches at least one element with non-zero size, and sticky bars keep their `getBoundingClientRect().top` equal to the viewport top after `scrollTop = 400` (Req 5.14, 5.15, 11.13);
- existing checks stay: Brand_Mark fixed position across document scroll, display font size ≥ 48px, address text equals fixture `url`, and no document horizontal overflow at 320px.

`.kiro/skills/impeccable/scripts/impeccable detect --json --changed` (or the explicit changed-file list, run from the parent `Hackathon KIROWEEN/` directory) is run once after the UI is finished, per the design process note above; findings are inspected by hand, fixed when mechanical, or recorded as an intentional exception the way `.kiro/specs/panel-stacked-carousels/design.md` recorded its `.orbit::before` exception.

### Manual QA checklist

`site/README.md`'s existing manual QA checklist (keyboard-only, 320px, reduced motion, axe/Lighthouse, scripts-disabled, offline) is kept and extended with one line: "Brand_Mark stays visible and legible while scrolling through every Scene, at 320px and at 1440px."
