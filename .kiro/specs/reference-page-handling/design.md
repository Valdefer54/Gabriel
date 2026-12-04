# Design Document: Reference Page Handling

## Overview

Three independent, narrowly-scoped changes:

1. `src/context.js` gains a `reference` kind (ninth entry in `PAGE_CONTEXT_KINDS`) and detection rules keyed on URL/title words and new structural counts. `src/extract.js` computes the three new structural signals in `pageSignals()`.
2. `server/analysis.mjs` adds one sentence to the system message built by `makeMessages`, present for every mode including the `auto`/no-category path, forbidding document-summary findings.
3. `src/panel.js` shows a fixed message instead of the tabs/carousels when `findings.length === 0`, on both a fresh analysis and a restored cache entry, while leaving the Conversation form visible.

The language used throughout is JavaScript (ES modules, Node's built-in test runner), matching the existing codebase.

## Why a new `reference` kind instead of extending `tutorial`

`tutorial`'s Friendly_Comment ("I hope you learn a lot here.") assumes the reader is learning a skill. A dictionary/glossary visit is a lookup, not a tutorial session, and conflating them would misinform the reader and complicate the `codeRatio`-based tutorial heuristic (glossaries have no code). A separate `reference` kind keeps both heuristics simple and independently testable, at the cost of one more table entry — acceptable for a closed, exhaustively-tested set.

## Architecture

No new modules or runtime boundaries are introduced. The three changes stay inside the existing data/trust flow (page signals computed in-page by `src/extract.js`, classified locally by `src/context.js`, rendered by `src/panel.js`; the server-side prompt change in `server/analysis.mjs` stays behind the existing loopback HTTP boundary). No new network calls, storage or logging are added, and no document text crosses into `Page_Signals` or logs.

## Components and Interfaces

### 1. `src/context.js`

New regex/constants, same style as existing ones:

```js
const STRONG_REFERENCE_PATH = /(?:^|\/)(?:glossary|dictionary|encyclopedia|wiki|cheatsheet|definitions)(?:[\/\-_.]|$)/i;
const WEAK_REFERENCE_PATH = /(?:^|\/)(?:reference|guide|guides|faq)(?:[\/\-_.]|$)/i;
const STRONG_REFERENCE_TITLE = /\bglossary\b|\ba[\s-]?(?:to[\s-])?z\b|\bdictionary\b/i;
const WEAK_REFERENCE_TITLE = /\bterms\b/i;
```

`PAGE_CONTEXT_KINDS` becomes:

```js
Object.freeze(['analyzable', 'tutorial', 'reference', 'search', 'shopping', 'video', 'social-feed', 'webmail-or-app', 'blank']);
```

`FRIENDLY_COMMENTS.reference` = `'This looks like a glossary or reference page. Open a specific article and I will be here.'` (85 ASCII characters).

`classifyPageContext` changes:

- A new override check, alongside the existing `ANALYZABLE_SCHEMA` / `ANALYZABLE_PATH` / X-status checks: `if (s.publicationMetadata === true && !STRONG_REFERENCE_PATH.test(path) && !STRONG_REFERENCE_TITLE.test(title)) return 'analyzable';`. This runs before the `strong` array is built, same tier as the other hard overrides, so it dominates any reference signal.
- A `title` variable is derived the same defensive way as `host`/`path`: `typeof s.title === 'string' ? s.title : ''`.
- New structural helpers, coerced defensively like `codeRatio`:
  ```js
  const definitionEntries = Number.isFinite(s.definitionEntryCount) ? s.definitionEntryCount : 0;
  const linkRatio = Number.isFinite(s.internalLinkRatio) ? s.internalLinkRatio : 0;
  const structuralReference = definitionEntries >= 15 || (linkRatio >= 0.4 && definitionEntries >= 8);
  ```
- Push to `strong`: `if (STRONG_REFERENCE_PATH.test(path) || STRONG_REFERENCE_TITLE.test(title) || structuralReference || (WEAK_REFERENCE_PATH.test(path) || WEAK_REFERENCE_TITLE.test(title)) && structuralReference) strong.push('reference');`
  (The weak-word branch is redundant with the `structuralReference` disjunct already covering it; it is written out only for readability — functionally, any weak word without a structural signal does not add `'reference'` to `strong`, matching Requirement 1.7.)
- Conflict resolution: the existing line `return strong.length === 1 ? strong[0] : 'analyzable';` already sends any 2-element `strong` (e.g. `['reference','tutorial']`) to `'analyzable'`. Requirement 1.8 asks for `tutorial` to win that specific conflict, so add one line before the final return:
  ```js
  if (strong.length === 2 && strong.includes('tutorial') && strong.includes('reference')) return 'tutorial';
  ```
  Every other 2+ combination still falls through to `'analyzable'`.

### 2. `src/extract.js`

Inside `pageSignals()`, add alongside the existing `codeRatio` computation (same try/catch, same `empty` fallback object which must gain the three new fields at 0/false):

```js
let definitionEntryCount = document.querySelectorAll('dt').length;
for (const heading of document.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
  const next = heading.nextElementSibling;
  if (next && next.tagName === 'P' && (next.innerText || '').trim().length <= 300) definitionEntryCount++;
}
let internalLinkLength = 0;
for (const link of document.querySelectorAll('a[href]')) {
  try { if (new URL(link.href, location.href).origin === location.origin) internalLinkLength += (link.innerText || '').length; } catch { /* ignore */ }
}
const internalLinkRatio = bodyLength ? Math.min(1, internalLinkLength / bodyLength) : 0;
const publicationMetadata = !!document.querySelector('meta[property="article:published_time"], time[datetime]') &&
  !!document.querySelector('[rel="author"], meta[name="author"], [itemprop="author"]');
```

These three fields (`definitionEntryCount`, `internalLinkRatio`, `publicationMetadata`) are added to the returned object and to the `empty` fallback (`0`, `0`, `false`). No page text is added; the existing invariant that `pageSignals()` never includes extracted body text is preserved.

### 3. `server/analysis.mjs`

One new constant:

```js
const NO_SUMMARY = 'Do not summarize or describe the document. Return an empty findings list unless a concrete bias, fallacy, limited-evidence or material term applies and is supported by a verbatim quote.';
```

Added to the `system` message array in `makeMessages`, right after the existing `guidance` line (applies identically whether `input.mode === 'auto'` or a fixed mode, and whether or not `input.question` is set — it is simplest to always include it, which also satisfies Requirement 4.2 since a question-mode system message still benefits from the instruction, and nothing in the requirements asks to omit it for question mode):

```js
[
  '...You are a neutral reading guide...'
  , guidance, NO_SUMMARY,
  'Check claims against all passages...'
  , ...
].join('\n')
```

No other line changes. `categories`, `validateInput`, `verifyOutput`, `containsQuote` are untouched.

### 4. `src/panel.js`

In `renderFindings`, when `partitionFindings(findings)` yields zero items across all three sections (equivalently `findings.length === 0`), the function shows a fixed-text message instead of tabs/slides. `src/panel.html` gains one new element inside `#results`, e.g. `<p id="empty-findings" hidden>Gabriel found no concrete points to flag in this text.</p>`, and the existing tabs container and carousel wrapper get an id (`#sections-tabs` already exists) that `renderFindings` can hide/show as a group.

```js
function renderFindings(selected) {
  $('results').hidden = $('chat').hidden = false;
  clearSlides();
  const partition = partitionFindings(findings);
  const empty = findings.length === 0;
  $('empty-findings').hidden = !empty;
  $('sections-tabs').hidden = empty;
  $('carousel-live').hidden = empty; // carousel region, kept out of the way when unused
  if (empty) return;
  const shown = SECTIONS.includes(selected) ? selected : firstNonEmptySection(partition);
  ...
}
```

`$('chat').hidden = false` already runs unconditionally, so the Conversation form stays visible and usable in both branches — satisfying Requirement 5.3 without further change. The restore path (`decision === 'restore'`) already calls `renderFindings(viewState.selectedSection)` after setting `findings = entry.findings`, so a restored zero-finding entry naturally takes the same `empty` branch (Requirement 5.5). `partitionFindings` and the cache entry shape (`makeEntry`) are untouched.

## Data Models

`Page_Signals` (returned by `pageSignals()` in `src/extract.js`, consumed by `classifyPageContext` in `src/context.js`):

```text
{
  hostname: string, pathname: string, title: string, schemaTypes: string[],
  codeRatio: number, hasSearchForm: boolean, hasCartOrPriceSignals: boolean,
  isKnownVideoHost: boolean, hasComposeOrInboxSignals: boolean, visibleTextLength: number,
  definitionEntryCount: number,   // new
  internalLinkRatio: number,      // new
  publicationMetadata: boolean    // new
}
```

No field carries page text.

## Error Handling

- `classifyPageContext` keeps its existing contract: it never throws and always returns one of the nine `PAGE_CONTEXT_KINDS` values, for any input including `undefined`, non-objects, or objects with malformed fields (new fields are coerced via `Number.isFinite`/truthiness the same way `codeRatio` already is).
- `pageSignals()` keeps its existing try/catch: if DOM access throws, it returns the `empty` fallback object (now including the three new fields at their zero/false defaults).
- `makeMessages` and `verifyOutput` keep their existing error paths (`Problem` class, `invalidOutput()`); no new error path is introduced.
- `renderFindings` has no new failure mode: `findings` is always an array (initialized to `[]`), so `findings.length === 0` is always well-defined.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Totality and closure over nine kinds

For any input (including `undefined`, non-objects, malformed-field objects or well-formed signal objects), `classifyPageContext(input)` returns a string that is exactly one of the nine values in `PAGE_CONTEXT_KINDS`, and calling it again with the same input returns the same value.

**Validates: Requirements 1.1, 3.6**

### Property 2: Single strong reference signal yields `reference`

For any signals object with exactly one of the following true and every other kind's strong-signal condition false and no analyzable override active: a Strong_Reference_Word in the path, a Strong_Reference_Word in the title, or a Structural_Reference_Signal (`definitionEntryCount >= 15`, or `internalLinkRatio >= 0.4` with `definitionEntryCount >= 8`), `classifyPageContext` returns `reference`.

**Validates: Requirements 1.3, 1.4, 1.6**

### Property 3: Weak reference word requires a structural signal

For any signals object containing a Weak_Reference_Word in the path or title and no Strong_Reference_Word and no other kind's strong signal and no analyzable override, `classifyPageContext` returns `reference` if and only if a Structural_Reference_Signal is also present; otherwise it returns `analyzable`.

**Validates: Requirements 1.5, 1.7**

### Property 4: Analyzable overrides dominate reference signals

For any signals object combining an analyzable-override condition (a NewsArticle-family or LiveBlogPosting schema type, a terms/privacy/legal/contract path, or an X/Twitter host with a status path) with any reference signal (Strong_Reference_Word, Weak_Reference_Word, or Structural_Reference_Signal, alone or combined), `classifyPageContext` returns `analyzable`.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 5: Publication metadata overrides reference unless a strong word is present

For any signals object with `publicationMetadata` true and no Strong_Reference_Word in the path or title, `classifyPageContext` returns `analyzable` regardless of any Weak_Reference_Word or Structural_Reference_Signal present.

**Validates: Requirements 2.4**

### Property 6: Tutorial wins the tutorial/reference conflict; other conflicts stay analyzable

For any signals object where exactly two kinds have a strong signal, `classifyPageContext` returns `tutorial` when the two kinds are `{tutorial, reference}`, and returns `analyzable` for every other pair of two or more strong kinds.

**Validates: Requirements 1.8, 1.9**

### Property 7: Friendly_Comment table stays complete and bounded for all nine kinds

For any non-`analyzable` kind in PAGE_CONTEXT_KINDS, `FRIENDLY_COMMENTS` has exactly one entry for that kind, it is a non-empty string of at most 120 printable ASCII characters, and `FRIENDLY_COMMENTS.analyzable` is `undefined`.

**Validates: Requirements 1.2**

## Testing Strategy

**Unit/example tests** (`context.test.mjs`):
- `PAGE_CONTEXT_KINDS` lists nine kinds including `reference`, frozen.
- `FRIENDLY_COMMENTS.reference` exists, non-empty, ASCII, ≤120 chars.
- Regression: `{ hostname: 'www.nngroup.com', pathname: '/articles/ui-elements-glossary/', title: 'UI Elements Glossary — Common UI Terms', visibleTextLength: LONG }` → `'reference'`.
- Regression counter-examples: same title/structural signals but `schemaTypes: ['NewsArticle']` → `'analyzable'`; pathname `/terms/` → `'analyzable'`; X host with `/status/123` path → `'analyzable'`; `publicationMetadata: true` with no strong word → `'analyzable'`.
- `src/extract.js` structural signals: constructed DOM fixtures (via `jsdom`-free direct function extraction is not available since `pageSignals` is nested in `extractPage`; tests exercise it indirectly through fixtures already used by existing extract tests, or by extracting the logic into a small pure helper if the existing test harness does not already construct a DOM — follow whatever pattern `background.test.mjs`/existing extract tests use) for `definitionEntryCount`, `internalLinkRatio`, and `publicationMetadata`, plus one failure-path case defaulting to `0`/`0`/`false`.

**Property tests** (`context.property.test.mjs`): the 7 properties above, each ≥100 iterations (reusing the existing seeded `rng` helper), extending the existing "single strong signal", "conflicting strong signals" and "malformed signals" properties rather than duplicating their harness.

**Server tests** (`server/analysis.test.mjs`): loop over `['tweet', 'terminos', 'otro', 'noticia', 'contrato']` plus the `auto` mode and both with/without `question` set, asserting `makeMessages(...)[0].content` contains the exact `NO_SUMMARY` sentence. Existing assertions (category label checks, quote-verification tests) stay unchanged.

**Panel tests**: `panel-text.test.mjs` already pins fixed UI/server strings; add a pin for `'Gabriel found no concrete points to flag in this text.'` and keep the existing category/validateInput/verifyOutput/containsQuote pin untouched. Any jsdom-based or DOM-simulation test exercising `renderFindings` (if present) gets two cases: zero findings (message shown, tabs/carousels hidden, chat visible) and non-empty findings (message hidden, tabs/carousels shown).
