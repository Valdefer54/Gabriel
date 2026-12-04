# Design Document

## Overview

The Landing_Page is a static, dependency-free site at `site/` in the repository root. It explains Gabriel's purpose and trust model as a scrollytelling Narrative, and it includes a Simulator that reproduces the extension's panel, loading phases, quotation verification and passage-highlighting against fictional Fixtures, entirely client-side.

The site opens directly from `file://`, from any static host, or from a disposable preview deploy, without a build step or server-side component. It is a separate deliverable from `src/` (the extension) and `server/` (the local service): it imports no code from either, and it leaves `src/`, `server/` and `dist/` untouched. Where behavior must match the real extension (panel labels, phrase text, categories, quote-containment semantics), the Simulator reimplements that behavior locally in `site/js/` rather than importing the extension's modules, to avoid coupling the static site to the extension's build or module resolution. A dedicated test (Requirement 17.4) keeps the reimplementation honest by running the same containment semantics as `server/analysis.mjs`'s `containsQuote`/`normalized` against the Fixtures, and a source comment points at `server/analysis.mjs` as the canonical behavior.

Because the page must open from `file://` (Requirement 17.2), it cannot rely on native ES module `import` of JSON or on `fetch` of local files, both of which are blocked or inconsistent under the `file:` scheme in Chrome/Firefox/Safari. The design therefore avoids `type="module"` script loading and `fetch`-based data loading for anything that must work offline from disk:

- All JavaScript is loaded via classic (non-module) `<script>` tags, in dependency order, writing to a single `window.Gabriel` namespace object instead of using `import`/`export`.
- Fixture data is defined as plain JS object literals assigned to `window.Gabriel.fixtures` in a `<script>` file, not fetched as JSON.
- Fonts and the logo are loaded as local files relative to the page; no network request leaves the machine (Requirement 14.4).

This keeps the `site/` directory openable by double-clicking `index.html` and equally servable by any static file host, satisfying Requirement 17.2 without a bundler.

## Architecture

```mermaid
graph TD
    A[index.html] --> B[css/tokens.css]
    A --> C[css/narrative.css]
    A --> D[css/simulator.css]
    A --> E[js/tokens-runtime.js]
    A --> F[js/fixtures.js]
    A --> G[js/quote-verifier.js]
    A --> H[js/narrative.js]
    A --> I[js/simulator.js]
    A --> J[js/panel.js]
    A --> K[js/app.js]
    F --> G
    I --> G
    I --> J
    K --> H
    K --> I
```

- `index.html` — single document holding all Scenes (server-renderable static content, Requirement 2.6) plus the Simulator markup.
- `css/tokens.css` — design tokens (color, type scale, spacing, motion durations) as custom properties, derived from the Brand_Palette.
- `css/narrative.css`, `css/simulator.css` — Scene layout/motion and Mock_Browser/Mock_Panel presentation respectively.
- `js/fixtures.js` — the four (or more) Fixture records (Requirement 4.1), each with page/post text, Findings, suggested questions and answers.
- `js/quote-verifier.js` — the Quote_Verifier: `normalize`, `containsQuote` (word-boundary aware, ported from `server/analysis.mjs`), `verifyQuotation(quote, sourceText)`, `findAllOccurrences` (for ambiguity detection, Requirement 8.6).
- `js/narrative.js` — IntersectionObserver-driven Scene progress tracking, progress-indicator updates, reduced-motion handling for scroll reveals (Requirements 2.2, 2.3, 13.8).
- `js/simulator.js` — Mock_Browser/Mock_Panel state machine: page selection, Start-analysis loading sequence, Findings rendering, verification log, passage highlighting/scrolling, Conversation.
- `js/panel.js` — small renderer for Mock_Panel DOM fragments shared by `simulator.js`, kept separate so panel markup/labels are defined once (Requirement 5.1).
- `js/app.js` — wires the above together on `DOMContentLoaded`; everything degrades to the static markup if scripts do not run (Requirement 2.6).

No build tool, bundler or transpiler is introduced. `npm run build` (which targets `src/` → `dist/`) is unaffected because `build.mjs` is not modified and `site/` is outside its input/output paths (Requirement 17.5).

### Why no module bundler and no framework

A framework (React, Vue, etc.) or a bundler would add a `package.json` runtime/dev dependency and a build step, which Requirement 17.2 (`file://`, no server-side component) and Requirement 16 (no added attack surface) do not require and the "no runtime dependency unless recorded" rule (17.6) discourages. Hand-written DOM code with small, named render functions is sufficient at this page's scope (one page, ~17 requirements, four Fixtures) and keeps the directory inspectable by a judge or reviewer without `node_modules`.

## Components and Interfaces

### Design tokens (`css/tokens.css`)

```css
:root {
  /* Brand_Palette, from src/panel.css */
  --gb-ink: #172335;
  --gb-muted: #526074;
  --gb-line: #bac4d0;
  --gb-paper: #f3f5f8;
  --gb-accent: #142337;
  --gb-tint: #e3e8ef;
  /* New token per Requirement 11.7: emphasis accent not in Brand_Palette */
  --gb-emphasis: #8a4b2b; /* warm highlight, used only for emphasis/underline/evidence marks */

  --gb-font-display: Georgia, 'Times New Roman', serif; /* consistent with panel.css headings */
  --gb-font-body: system-ui, -apple-system, Segoe UI, sans-serif;

  /* modular type scale, ratio 1.25, base 17px; main headline uses --gb-size-5 (ratio ≈2.6 over body) */
  --gb-size-0: 0.85rem;
  --gb-size-1: 1rem;
  --gb-size-2: 1.25rem;
  --gb-size-3: 1.75rem;
  --gb-size-4: 2.5rem;
  --gb-size-5: clamp(2.5rem, 6vw, 3.8rem);

  --gb-space-1: 0.5rem;
  --gb-space-2: 1rem;
  --gb-space-3: 1.5rem;
  --gb-space-4: 2.5rem;
  --gb-space-5: 4rem;

  --gb-motion-fast: 200ms;
  --gb-motion-base: 400ms;
  --gb-motion-slow: 650ms; /* all within the 150–700ms band of Requirement 12.6 */
  --gb-ease: cubic-bezier(.2,.7,.2,1);
}
@media (prefers-reduced-motion: reduce) {
  :root { --gb-motion-fast: 0ms; --gb-motion-base: 0ms; --gb-motion-slow: 0ms; }
}
```

All Scene and Simulator styling reads only these tokens for color, type, spacing and motion duration (Requirement 12.1); no ad hoc px/hex literals in component CSS. The reduced-motion override collapses every token-driven transition to 0ms in one place, which `narrative.js`/`simulator.js` also check via `matchMedia('(prefers-reduced-motion: reduce)')` before starting JS-driven animations (scroll reveal, loading orbit, parallax) (Requirement 13.8).

### Fixture shape (`js/fixtures.js`)

```js
window.Gabriel = window.Gabriel || {};
window.Gabriel.fixtures = [
  {
    id: 'news-en',
    kind: 'article',               // 'article' | 'thread' | 'document' | 'article' (non-English)
    title: 'Riverport Gazette — "Saturday Market Draws Record Crowd"',
    url: 'https://riverport-gazette.example/saturday-market-record',
    lang: 'en',
    pages: [
      { page: 1, label: 'Page 1', text: '…verbatim fictional article text, English…' }
    ],
    findings: [
      {
        id: 'amount-48',
        category: 'Possible fallacy',
        title: 'Attendance figure used to imply a trend',
        explanation: 'The article cites one count of 48 Saturday visits to support a claim about a rising trend without comparison data.',
        question: 'How many Saturday visits were counted?',
        evidence: [{ quote: '48 visits were logged', page: 1, valid: true }]
      },
      {
        id: 'bad-evidence',
        category: 'Possible bias',
        title: 'Misattributed claim (verification demo)',
        explanation: 'This finding is deliberately wrong so the Visitor can watch it get rejected.',
        question: null,
        evidence: [{ quote: '48 visits were logged on Friday', page: 1, valid: false, reason: 'altered wording' }]
      }
    ],
    answers: [
      { question: 'How many Saturday visits were counted?', answer: '48.', evidence: [{ quote: '48 visits were logged', page: 1 }] }
    ]
  },
  // thread (social), document (paginated ToS), non-English article — same shape
];
```

- `evidence[].valid` is authored intent used only by the Requirement 17.4 test (to assert the Quote_Verifier's actual, runtime-computed result matches the Fixture's claimed intent) and by `js/fixtures.js` itself — the Simulator never reads `valid` to decide what to show (Requirement 7.7); it always calls `quote-verifier.js` at runtime and only the **computed** Verification_Result controls rendering and the log.
- `kind: 'thread'` Fixtures use `posts: [{ index, author, text }]` instead of `pages` (Requirement 4.6); `kind: 'document'` Fixtures use multiple `pages` entries with visible `label`s (Requirement 4.5).
- The non-English Fixture's `evidence[].quote` stays in the source language (e.g. Spanish), while `title`/`explanation`/`question`/`answer` stay in English (Requirements 3.5, 8.7).

### Quote_Verifier (`js/quote-verifier.js`)

```js
window.Gabriel.quoteVerifier = {
  normalize(text) { /* text.replace(/\s+/gu, ' ').trim() — same as server/analysis.mjs */ },
  containsQuote(sourceText, quote) { /* word-boundary substring check, ported from server/analysis.mjs:containsQuote */ },
  countOccurrences(sourceText, quote) { /* for ambiguity detection, Requirement 8.6 */ },
  verify(quote, sourceText) {
    // returns { result: 'verified' | 'rejected', reason?: string }
  }
};
```

`normalize` and `containsQuote` are deliberately a line-for-line port of `server/analysis.mjs`'s `normalized`/`containsQuote` (collapse whitespace only; leave digits, punctuation, case, negation and language untouched; reject a match that only extends a word/number on either edge). A code comment in both files cross-references the other so a future change to one is easy to notice and mirror in the other.

### Mock_Panel renderer (`js/panel.js`)

Produces the Mock_Panel DOM using the same section/label structure as `src/panel.html`/`src/panel.js`:

- Header: Logo + "Reading this tab…"/source title (Requirement 5.2).
- "Start analysis" button and the DeepSeek-notice `<small>`, plus a second `<small>` stating the Simulator sends nothing (Requirement 5.3).
- Loading state: reuses the three phrases `Checking the wording` / `Looking for evidence` / `Reading in context`, cycling while stage markers for extraction/analysis/verification complete in order (Requirements 6.1, 6.2).
- "Reading notes" (`<h2>`) listing Findings; each verified quotation shown under a "View quote"/"View quotes" `<summary>` exactly as in `src/panel.js`, with "Show passage on page" when the match is unique (Requirements 5.1, 8.1).
- "Conversation" section, "Your question" textarea (1200 `maxlength`, matching `src/panel.html`) and "Ask" button (Requirements 9.1, 9.4).
- A collapsible "Verification log" region listing every proposed Quotation, its claimed page/post, its computed Verification_Result and, for a rejection, the reason (Requirement 7.6).
- File-mode Fixtures render a disabled, clearly labeled "Upload a file (illustration only)" control instead of a working input (Requirement 5.4).

### Simulator state machine (`js/simulator.js`)

States: `idle → loading(extraction) → loading(analysis) → loading(verification) → ready`. Transitions:

1. **Select Simulated_Page** → reset Mock_Panel to `idle`, clear Conversation, clear highlight, clear verification log (Requirement 4.4, 9.6).
2. **Start analysis** → enter `loading`; a single `setTimeout`-driven sequence advances through the three named phases, each capped so the whole sequence finishes within 6 seconds (Requirement 6.5); no `fetch`/`XMLHttpRequest` is ever constructed in this path (Requirement 6.6). The same Fixture always drives the same sequence, so repeating Start analysis on the same page reproduces the same Findings in the same order (Requirement 6.7) — state is derived fresh from the Fixture each run, not mutated.
3. **Verification pass** (part of the `loading` sequence, conceptually the "quotation verification" phase): for every proposed Finding's evidence, call `quoteVerifier.verify(quote, sourceTextForClaimedPage)`. Verified quotations attach a visible "Verified · <page/post id>" indicator (Requirement 7.3); rejected ones are withheld from "Reading notes" and appended to the verification log with a reason (Requirement 7.4). At least one Fixture finding is authored to fail this check (the `bad-evidence` example above) so the rejection path is observably exercised (Requirement 7.5).
4. **Show passage on page** → if `countOccurrences(quote) === 1`, scroll the Mock_Browser's content to the match, apply a highlight class (background color + underline/outline non-color cue, Requirement 8.4) and move focus to the highlighted element; if the match is on a different paginated page, switch pages first (Requirement 8.3); a prior highlight is cleared before a new one is applied (Requirement 8.5). If `countOccurrences(quote) > 1`, the "Show passage on page" control is omitted and the Quotation is labeled ambiguous instead (Requirement 8.6).
5. **Ask** → look up the submitted text against the active Fixture's `answers[].question` (simple normalized exact/substring match); on a hit, append question+answer+verified evidence to Conversation (Requirement 9.3); on a miss, append the fixed string "The available text does not answer that question." with no Quotation (Requirement 9.2). This matching is explicitly local/deterministic and is never presented as a live model call (Requirement 9.7).

All state changes that are meaningful to assistive technology (phase changes, Findings ready, verification log updates, highlight applied) update a single `role="status"` live region with a short text description (Requirement 13.6). Opening/closing the loading state keeps focus on the "Start analysis" button or the "Reading notes" heading, never losing focus to `<body>` (Requirement 13.7).

### Narrative/Scenes (`js/narrative.js`, `index.html`)

Six Scenes in document order (Requirement 2.1): Problem → What Gabriel does → How a reading works → Trust model → Simulator → Running Gabriel. An `IntersectionObserver` per Scene toggles a `.in-view`/progress class that CSS keys motion off (Requirement 2.2) and updates a `<nav aria-label="Narrative progress">` list's `aria-current` (Requirement 2.3). In-page anchor links (`<a href="#scene-trust-model">`) in that same nav satisfy Requirement 2.5. If JavaScript does not run, every Scene's markup is already present as normal flowing `<section>` content — no `display:none` gating on JS — satisfying Requirement 2.6.

## Data Models

```
Fixture
├── id: string
├── kind: 'article' | 'thread' | 'document'
├── title: string
├── url: string (fictional)
├── lang: 'en' | <ISO 639-1>
├── pages?: Array<{ page: number, label: string, text: string }>      // article/document
├── posts?: Array<{ index: number, author: string, text: string }>   // thread
├── findings: Array<Finding>
└── answers: Array<{ question: string, answer: string, evidence: Array<{ quote: string, page: number }> }>

Finding
├── id: string
├── category: string            // one of the extension's category lists, by kind
├── title: string
├── explanation: string
├── question: string | null     // suggested follow-up, may be absent
└── evidence: Array<{ quote: string, page: number, valid: boolean, reason?: string }>

VerificationLogEntry (computed at runtime, not authored)
├── quote: string
├── claimedPage: number
├── result: 'verified' | 'rejected'
└── reason?: string
```

`valid`/`reason` on authored `evidence` are design-time intent for the test in Requirement 17.4 and for Fixture authors; the Simulator's displayed `VerificationLogEntry` always comes from calling `quoteVerifier.verify` at runtime (Requirement 7.7), never from reading `valid` directly.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

PBT is applicable here specifically for the Quote_Verifier (`js/quote-verifier.js`): it is a pure function of `(sourceText, quote)` with a large input space (arbitrary strings, whitespace variants, digit suffixes), and Requirement 7 states three properties explicitly (invariant, idempotence, boundary). The rest of the feature (Narrative scrolling, Mock_Panel rendering, Simulator wiring, accessibility, visual tokens) is UI behavior validated by example-based/DOM tests, not property tests, per the workflow's PBT applicability rule.

### Property 1: Accepted quotations are contiguous substrings after whitespace collapsing

For all source texts `S` and quotations `Q`, if `quoteVerifier.verify(Q, S)` returns `verified`, then `normalize(Q)` occurs as a contiguous substring of `normalize(S)`.

**Validates: Requirements 7.8**

### Property 2: Verification is idempotent

For all source texts `S` and quotations `Q`, calling `quoteVerifier.verify(Q, S)` twice in succession yields the same result both times (same `result` value, same `reason` when rejected).

**Validates: Requirements 7.9**

### Property 3: Appending a digit can flip acceptance only when the text does not contain the extended string

For all source texts `S`, quotations `Q`, and digits `d` (`0`–`9`), if `quoteVerifier.verify(Q, S)` is `verified` and `S` (after whitespace collapsing) does not contain `normalize(Q) + d` as a contiguous substring, then `quoteVerifier.verify(Q + d, S)` is `rejected`.

**Validates: Requirements 7.10**

### Property 4: Verification result does not depend on incidental whitespace in the quotation

For all source texts `S` and quotations `Q` that verify, inserting or removing extra space/tab/newline characters inside `Q` (without changing its non-whitespace characters or their order) does not change the `verified` result, because `normalize` collapses whitespace before comparison, and digits/punctuation/case/negation/language remain significant and unchanged by this transformation.

**Validates: Requirements 7.2, 7.8**

*(Property reflection: an initial draft also proposed separate properties for "rejects when quote absent" and "rejects when attributed to wrong page" — both are subsumed by Property 1 stated as a biconditional-style invariant together with the Fixture-level test in Requirement 17.4, which exercises concrete absent/misattributed cases as examples rather than as a fifth universal property. A property for "case/punctuation/digits/negation are preserved" was merged into Property 4, since that is the same "normalize-then-compare" mechanism already covered there.)*

## Error Handling

- **Malformed or missing Fixture data**: `app.js` wraps Simulator initialization in a guard that, on any thrown error while rendering a Fixture, shows a static Mock_Panel message ("This example could not be loaded.") instead of leaving a half-rendered panel; this is a defensive fallback only, since Fixtures are static and type-checked by the Requirement 17.4 test, not a runtime data-validation layer.
- **Ambiguous quotation match**: handled as a defined state, not an error — Mock_Panel shows the "ambiguous passage" message rather than failing (Requirement 8.6).
- **Rejected quotation**: handled as a defined state — the Finding is withheld and logged with a reason; nothing throws (Requirement 7.4).
- **Unmatched follow-up question**: handled as a defined state — the fixed abstention string is shown (Requirement 9.2).
- **Reduced motion / no-JS**: both are presentation fallbacks already covered under Architecture and Components, not exceptions.
- **No network errors to handle**: the Simulator never performs network I/O, so there is no fetch-failure, timeout or retry logic to design (Requirements 6.6, 14.4).

## Testing Strategy

**Unit/property tests (Node's built-in `node:test`, run via the existing `npm test` → `node --test`, which auto-discovers `*.test.mjs` at the project root per Node's test runner globbing)**:

- `site/js/quote-verifier.test.mjs`:
  - Property tests for Properties 1–4 above, using a small hand-rolled generator (random strings composed of letters, digits, punctuation and whitespace runs) since the project has no existing PBT library dependency; generators run at least 100 iterations per property and are seeded with `Math.random` per run (no new dependency is introduced, consistent with Requirement 17.6 — if a PBT library such as `fast-check` is preferred instead, it must first be added to `package.json` as a dev dependency and recorded in `submission/THIRD-PARTY.md`; the simpler hand-rolled generator avoids that requirement and is the default choice).
  - Each property test is tagged in a comment, e.g. `// Feature: gabriel-landing-page, Property 1: Accepted quotations are contiguous substrings after whitespace collapsing`.
  - Example/edge-case unit tests: empty quote, quote equal to full text, quote at text boundary (start/end of string, no adjacent word character), multi-byte/accented characters, quote spanning a normalized newline (mirrors the existing `context.test.mjs` compaction cases).
- `site/js/fixtures.test.mjs` (implements Requirement 17.4 and Requirement 10.7):
  - Loads `js/fixtures.js` and, for every Finding's `evidence` entry across every Fixture, calls `quoteVerifier.verify(quote, sourceTextForClaimedPage)` and asserts the computed result matches the authored `valid`/`reason` intent — failing the test if a quotation marked `valid: true` is rejected or one marked `valid: false` is accepted.
  - Asserts every Fixture's evidence quote is a verbatim substring of that Fixture's own `pages`/`posts` text (catches a Fixture authoring mistake directly, independent of the Quote_Verifier) (Requirement 10.1).
  - Asserts at least one Finding concerns an amount and at least one concerns a negation, by checking Fixture metadata (`findings[].kind: 'amount' | 'negation'` tag added to Fixture authoring for this check) (Requirement 10.4).
- These new test files load `site/js/*.js` via `node:test`/plain `require`-free `import` of the classic-script files is not possible as-is (they attach to `window`); the test files therefore `vm`-evaluate each script against a minimal `{ window: {} }` sandbox (Node's `vm` module, no new dependency) before asserting against the resulting `window.Gabriel` object. This keeps `js/quote-verifier.js` and `js/fixtures.js` loadable unmodified by both the browser (`<script>` tag) and the test runner (`vm` sandbox).

**DOM/example-based tests** (`site/js/simulator.test.mjs`, using Node's built-in `node:test` plus a minimal DOM — the project currently has no `jsdom`/browser-test dependency installed, so this design scopes these tests to logic that does not require real layout):

- State-machine transitions (`idle → loading → ready`, page switch resets, Conversation clears on page switch) tested by driving `simulator.js`'s exported state-transition functions directly (not through real DOM events), keeping these tests dependency-free.
- Ask-matching logic (hit vs. miss) tested as pure functions.
- Visual/layout concerns (contrast, focus indicators, target sizes, CLS, responsive stacking, scroll-linked reveal) are **not** covered by automated unit tests in this design; they are verified manually against Requirements 12–14 before release, consistent with "UI rendering" being outside PBT/unit-test scope per the workflow's testing guidance. A short manual QA checklist is added to `site/README.md` covering: keyboard-only pass, 320px-width pass, reduced-motion pass, and a Lighthouse or axe DevTools contrast/landmark check.

**Project integration**:

- `npm test` (`node --test`) auto-discovers the new `site/js/*.test.mjs` files alongside the existing root-level `*.test.mjs` and `server/*.test.mjs`, so Requirement 17.4 is satisfied without changing the `test` script in `package.json`.
- `npm run build` is unmodified and continues to operate only on `src/` → `dist/` (Requirement 17.5); `site/` is not referenced by `build.mjs`.
- A `site/README.md` documents how to open `site/index.html` directly, how to deploy the static directory, and how to add or edit a Fixture in `site/js/fixtures.js` (Requirement 17.7).
