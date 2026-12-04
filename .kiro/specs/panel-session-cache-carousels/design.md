# Design Document

## Overview

This design implements requirements.md for the Gabriel side panel: a window-scoped session cache keyed by window and tab, a notice removal, a no-scroll three-Section carousel layout with an optional scrolling Conversation region and a "Show more" detail toggle, and a local page-context detector that shows a Friendly_Comment on non-analyzable pages. `server/analysis.mjs` is unchanged (Requirement 9.3); no new category, no new mode.

All new logic is plain JavaScript functions with no DOM dependency where possible, so it is unit-testable with `node --test` the way `context.test.mjs` and `server/analysis.test.mjs` already are. The project has no property-based testing library installed (`node_modules` has `fflate` and `pdfjs-dist` only). `context.test.mjs` already expresses a property by hand (`compact(compact(text)) === compact(text)`, run across more than one input shape). This design keeps that convention: every Correctness Property below is implemented as a `node:test` case that loops a fixed number of times (≥100) over randomly generated inputs built from Node's own `crypto.randomInt`/`Math.random`, asserting the property on each iteration. No new dependency is added for this.

Four new browser-side modules are introduced:

- `src/cache.js` — pure functions for cache entry shape, key derivation, fingerprinting input (hashing itself uses `crypto.subtle`, which is async and browser/Node-both available), validation, and the window/tab cleanup set-difference logic. Imported by both `panel.js` and `background.js`.
- `src/sections.js` — pure functions for the category-to-Section partition and the per-Section Carousel position reducer.
- `src/context.js` — extended (not replaced) with the pure `classifyPageContext` function and the fixed Friendly_Comment table, alongside the existing `compact`, `detectDocumentType`, `extractPdf`.
- No new file for the "Show more" toggle; it is a small piece of panel.js state plus a reusable DOM helper, because it has no logic worth unit-testing beyond the property on text identity, which is tested as a pure function `collapsedText(text, expanded)` placed in `src/sections.js` next to the carousel helpers.

## Architecture

```mermaid
flowchart TD
    subgraph Tab_Switch["Tab activation (chrome.tabs.onActivated / onUpdated)"]
        A[panel.js: prepare] --> B{Cache_Entry for tab+URL?}
        B -- miss --> C[extractPage via scripting.executeScript]
        C --> D[classifyPageContext]
        D -->|non-analyzable, no cache override| E[Render Friendly_Comment]
        D -->|analyzable| F[Render Start analysis prompt]
        B -- hit --> G[fingerprint of fresh extract == stored fingerprint?]
        G -- no --> H[Discard entry, show 'page has changed']
        G -- yes --> I[Render cached Findings + Conversation + view state]
    end

    subgraph Analysis["Start analysis / Ask"]
        F --> J[submit to Analysis_Service]
        I --> K[Ask follow-up]
        J --> L[verifyOutput result]
        K --> L
        L --> M[partitionFindings into Sections]
        M --> N[Write Cache_Entry to chrome.storage.session]
    end

    subgraph Background["background.js (service worker)"]
        O[chrome.windows.onRemoved] --> P[cache.purgeWindow]
        Q[chrome.tabs.onRemoved] --> R[cache.purgeTab]
        S[chrome.tabs.onUpdated: url change] --> T[cache.purgeTabUrl]
        U[service worker onStartup] --> V[cache.purgeClosedWindows]
    end

    N -. chrome.storage.session .-> Background
```

### Why window+tab keying lives partly in background.js

`chrome.storage.session` has no native per-window or per-tab expiry; it only clears extension-wide at browser-session end or extension reload (confirmed assumption in requirements.md's Introduction). Window- and tab-scoped lifetime must therefore be implemented with explicit listeners in the background service worker, which is the only context guaranteed to receive `chrome.windows.onRemoved` and `chrome.tabs.onRemoved` regardless of which window's side panel is focused. `panel.js` only reacts to events for its own `windowId`, consistent with the existing `chrome.tabs.onActivated` filter.

## Components and Interfaces

### `src/cache.js`

```text
cacheKey(windowId, tabId) -> string                     // "w<windowId>:t<tabId>"
originPath(urlString) -> string                         // origin + pathname, no query/fragment
fingerprint(compactedText, originPathString) -> Promise<string>  // SHA-256 hex via crypto.subtle.digest
makeEntry({ findings, turns, detected, fingerprint, url, viewState }) -> CacheEntry
isValidEntry(value) -> boolean                           // shape + category closed-set check
purgeByWindow(entries, closedWindowId) -> entries'        // entries not belonging to closedWindowId
purgeByTab(entries, closedTabId) -> entries'
purgeByTabUrl(entries, tabId, newOriginPath) -> entries'   // drop entry if entries[key].tabId===tabId and originPath differs
purgeClosedWindows(entries, openWindowIds) -> entries'
withEvictedOldest(entries, windowId) -> entries'           // drop oldest entry (by storedAt) scoped to windowId
```

`fingerprint` is the only async primitive; everything else is a synchronous pure function over plain objects, so all of them (except `fingerprint`, which is tested with `await`) fit the project's existing synchronous-property-loop style.

**Cache_Entry shape** (see Data Models) is a plain JSON-serializable object, matching the requirement that `chrome.storage.session` entries must round-trip through structured values.

**Read/write boundary.** `panel.js` calls `chrome.storage.session.get`/`.set` directly with keys produced by `cacheKey`; `cache.js` has no `chrome.*` calls itself, keeping it importable from `context.test.mjs`-style Node tests without a `chrome` shim. `background.js` does the same for cleanup, calling `cache.js`'s pure `purge*` functions and writing the filtered result back.

### `src/sections.js`

```text
SECTIONS = ['Biases', 'Fallacies', 'Other points']
sectionFor(category) -> 'Biases' | 'Fallacies' | 'Other points'   // total function, category may be undefined
partitionFindings(findings) -> { 'Biases': Finding[], 'Fallacies': Finding[], 'Other points': Finding[] }
firstNonEmptySection(partition) -> SectionName                     // Biases if all empty
carouselReducer(position, length, action) -> number                // action: 'next' | 'previous', 1-based, wraps
collapsedText(fullText, expanded, maxLines=3) -> { visible: string, isTruncated: boolean }
```

`sectionFor` is total: every one of the ten known categories from `server/analysis.mjs` (`Possible bias`, `Opinion`, `Possible ragebait`, `Possible fallacy`, `Insufficient evidence`, `News`, `Meme or humor`, `Possible sarcasm`, `Possible hate speech`) and the "no category" case (`undefined`) map to exactly one of the three Sections, per Requirement 4.2–4.4. A category outside this closed set (which `server/analysis.mjs`'s `verifyOutput` should never produce, since it already validates against `tweetCategories`/`newsCategories`) also falls through to `Other points`, so `sectionFor` never throws; this keeps the Panel's rendering fail-soft even if validation in the server were ever loosened, while the server's own validation remains the enforcement point per Requirement 9.3/9.4.

`collapsedText` never truncates `fullText` itself — it returns the full text plus a flag; the caller (panel.js) decides whether to render the full string or a CSS-clamped preview. This is what lets Requirement 6.11 ("SHALL NOT shorten, rewrite or clip the stored detail") hold: the stored Finding/turn object is never mutated, only a derived view value.

### `src/context.js` additions

```text
PAGE_CONTEXT_KINDS = ['analyzable','tutorial','search','shopping','video','social-feed','webmail-or-app','blank']
FRIENDLY_COMMENTS = { tutorial: '...', search: '...', shopping: '...', video: '...', 'social-feed': '...', 'webmail-or-app': '...', blank: '...' }
classifyPageContext(signals) -> PageContextKind
```

`signals` is a plain object the caller builds from `location`, `document.title`, parsed `schema.org` JSON-LD types already partially read by `extractPage` for `newsArticle`, and simple text ratios — never raw page text beyond what `extractPage` already computes locally. `classifyPageContext` takes this precomputed signal object (not the live DOM) specifically so it is a pure function callable from Node tests, matching Requirement 8.11. The actual signal extraction (reading `location.hostname`, counting `pre`/`code` characters, etc.) happens inside `extractPage` in `src/extract.js`, which already runs injected into the tab and already gathers comparable signals for `newsArticle`/`readable`.

### `src/panel.js` changes

- `prepare()` no longer unconditionally calls `reset()`. New flow:
  1. Resolve `cacheKey(windowId, tab.id)`.
  2. Read `chrome.storage.session.get(key)`.
  3. If present and `isValidEntry`, re-extract the page (as today), compute the fresh fingerprint, and compare.
     - Match → render from cache (Findings, partition, Carousel/Section view state, Conversation turns), skip network call.
     - Mismatch → delete the entry, fall through to the existing extract-and-present flow with the "page has changed" message.
  4. If absent, run `classifyPageContext` on the freshly extracted signals.
     - Non-analyzable → render Friendly_Comment + "Analyze this page anyway" button (which calls the existing `present()` path).
     - Analyzable (or overridden) → existing `present()` flow, unchanged.
- `submit()` additionally writes/updates the Cache_Entry after a successful analysis or follow-up response, and stores the current view state (selected Section, Carousel position per Section, draft question text) on every relevant UI event, debounced to avoid excessive writes (e.g., write on Section/Carousel change and on `question` blur, not on every keystroke).
- Tab-switch cancellation: the existing `AbortController` pattern in `submit()` is reused; `prepare()` now also aborts any in-flight `request` for the previous tab before proceeding, but does **not** touch that previous tab's already-written Cache_Entry (Requirement 1.6) — only in-memory `request`/`findings`/`turns` for the newly active tab are reset.
- Rendering changes for Sections: `renderFindings` is replaced by `renderSections(partition, selected)`, building the tablist/tabpanel/Carousel DOM described below.
- Rendering changes for Conversation: turns render into a dedicated `#turns` container that is the Conversation_Region; it only becomes scrollable (via a CSS class) once it has at least one child, so Requirement 6.3/6.4 hold without JavaScript measuring scroll height.

### `src/background.js` changes

Adds four listeners, each delegating the actual entry filtering to `cache.js`:

```text
chrome.windows.onRemoved.addListener(windowId => purge via cache.purgeByWindow)
chrome.tabs.onRemoved.addListener(tabId => purge via cache.purgeByTab)
chrome.tabs.onUpdated.addListener((tabId, change, tab) => { if (change.url) purge via cache.purgeByTabUrl })
chrome.runtime.onStartup / self-registration at top level -> purge via cache.purgeClosedWindows using chrome.windows.getAll()
```

The existing `chrome.action.onClicked` listener is unchanged.

### `src/panel.html` / `src/panel.css` changes

- Remove the `<small>Starting an analysis sends the text to DeepSeek.</small>` element (Requirement 7.2).
- Replace the single `<section id="results"><div id="findings"></div></section>` with a tablist/tabpanel structure: a `<div role="tablist">` of three `<button role="tab">`, three `<div role="tabpanel">` (only one visible/not-`inert` at a time), each containing one Carousel (`role="group" aria-roledescription="carousel"`), previous/next buttons, a "Finding N of M" live region, and the current Slide.
- Layout becomes a CSS flex column with `main { display:flex; flex-direction:column; min-height:0 }` and the Analysis_View children using `flex: 0 0 auto` except the current Slide area which gets `flex: 1 1 auto; min-height:0` so it can host the one exceptional scrolling case (Requirement 6.15) via `overflow-y:auto` applied conditionally, with a class toggled only while a Slide is expanded and overflowing — never by default.
- `#turns` (Conversation_Region) gets `overflow-y:auto; max-height:` a flexible value, `tabindex="0"`, `role="region"`, `aria-label="Conversation"`, applied via a class added once turns.length > 0.
- Remove `pre { max-height:220px; overflow:auto }` (Requirement 6.16); `pre` content wraps via the existing `white-space:pre-wrap`.
- `html, body { height:100% }` plus `body { height:100dvh }` already effectively present via `min-height:100dvh`; tightened to prevent the whole document from scrolling except through the two designated regions.

### Component interaction: tab-switch sequence

```mermaid
sequenceDiagram
    participant User
    participant Chrome as chrome.tabs API
    participant Panel as panel.js
    participant Cache as chrome.storage.session
    participant Tab as extractPage (injected)

    User->>Chrome: activates tab B (was tab A, request in-flight)
    Chrome->>Panel: onActivated(tabId=B)
    Panel->>Panel: request?.abort() for tab A's in-flight call
    Note over Panel: Tab A's Cache_Entry already written before abort, if any; not modified
    Panel->>Cache: get(cacheKey(windowId, B))
    alt entry found
        Panel->>Tab: executeScript(extractPage) on B
        Tab-->>Panel: fresh text
        Panel->>Panel: fingerprint(fresh) == entry.fingerprint ?
        alt match
            Panel->>Panel: render cached Findings/Conversation/view state
        else mismatch
            Panel->>Cache: delete cacheKey(windowId, B)
            Panel->>Panel: render "page has changed" + Start prompt
        end
    else no entry
        Panel->>Tab: executeScript(extractPage) on B
        Tab-->>Panel: fresh text + signals
        Panel->>Panel: classifyPageContext(signals)
        Panel->>Panel: render Friendly_Comment or Start prompt
    end
```

## Data Models

### CacheEntry (stored at `chrome.storage.session` key `cacheKey(windowId, tabId)`)

```text
CacheEntry = {
  version: 1,
  windowId: number,
  tabId: number,
  originPath: string,          // "https://example.com/story" — no query/fragment
  fingerprint: string,         // hex SHA-256 of compacted text + originPath
  detected: string,            // one of the Analysis_Service modes, e.g. "noticia"
  findings: Finding[],         // exactly as received from verifyOutput, unmodified
  turns: { question: string, answer: string, evidence: Evidence[] }[],
  viewState: {
    selectedSection: 'Biases' | 'Fallacies' | 'Other points',
    positions: { Biases: number, Fallacies: number, 'Other points': number },
    draftQuestion: string
  },
  storedAt: number             // Date.now(), used only to pick the oldest entry on quota eviction
}

Finding = {
  category?: string,           // present only for noticia/tweet modes, one of the server's categories
  title: string,
  detail: string,
  question: string,
  evidence: { quote: string, page: number | null }[]
}
```

This is the same `Finding` shape `verifyOutput` already returns; the cache adds no transformation, satisfying Requirement 3.1. `Evidence` reuses the server's `{ quote, page }` shape.

### PageContextSignals (in-memory only, never cached, never sent to the Analysis_Service)

```text
PageContextSignals = {
  hostname: string,
  pathname: string,
  title: string,
  schemaTypes: string[],       // from JSON-LD script tags already scanned by extractPage
  codeRatio: number,            // 0..1, share of text inside <pre>/<code>
  hasSearchForm: boolean,
  hasCartOrPriceSignals: boolean,
  isKnownVideoHost: boolean,
  hasComposeOrInboxSignals: boolean,
  visibleTextLength: number
}
```

### Section partition (in-memory only, derived each render from `findings`, never stored separately)

```text
Partition = {
  Biases: Finding[],
  Fallacies: Finding[],
  'Other points': Finding[]
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection on the prework: several prework items collapse into the same property. The fingerprint-mismatch discard rule (1.5, 3.3, 3.4) is one property. The four cleanup rules (2.5, 2.6, 2.8; 2.7 is a variant keyed by URL instead of window/tab id) stay as separate properties because they filter on different keys and must not be merged into a single generic "set difference" test that would hide a key-selection bug. The "show every Finding" rule (4.5) is subsumed by the partition invariant (4.9) plus an order-preservation clause added to that same property. The Show-more round trip for Finding detail (6.8–6.11) and for Conversation answers (6.13) are the same underlying `collapsedText` function, so they are one property parameterized over "which text field," not two. The carousel bounds/round-trip (5.14) already explicitly combines wrap-around (5.6) and arrow-key movement (5.7) into one statement, so no further merge is needed there.

### Property 1: Cache round trip

*For any* valid CacheEntry (random window/tab ids, random Finding lists drawn from the closed category set plus uncategorized, random turn lists, random view state), writing the entry to the Session_Cache and reading it back SHALL produce a deeply equal entry.

**Validates: Requirements 3.7, 3.1, 3.2**

### Property 2: Fingerprint stability and mismatch discard

*For any* two text/URL pairs, `fingerprint` SHALL return the same digest for equal (compactedText, originPath) pairs and SHALL return a different digest for any pair that differs in text or in originPath (treated as a closed two-input domain for equality testing, not a cryptographic collision claim); and *for any* CacheEntry whose stored fingerprint does not equal the freshly computed one, the Panel's restore decision SHALL discard the entry and SHALL NOT display its Findings.

**Validates: Requirements 1.5, 3.3, 3.4**

### Property 3: Shape validation accepts exactly well-formed entries

*For any* CacheEntry generated as valid by `makeEntry`, `isValidEntry` SHALL return true; *for any* such entry with one field removed, type-corrupted, or its Finding `category` replaced by a string outside the closed category set, `isValidEntry` SHALL return false.

**Validates: Requirements 3.5**

### Property 4: Window cleanup removes exactly that window's entries

*For any* set of CacheEntries spanning several random window ids and a randomly chosen window id to close, `purgeByWindow` SHALL remove every entry whose `windowId` equals the closed id and SHALL leave every other entry unchanged.

**Validates: Requirements 2.5**

### Property 5: Tab cleanup removes exactly that tab's entries

*For any* set of CacheEntries spanning several random tab ids and a randomly chosen tab id to close, `purgeByTab` SHALL remove every entry whose `tabId` equals the closed id and SHALL leave every other entry unchanged.

**Validates: Requirements 2.6**

### Property 6: Navigation within a tab drops only that tab's stale entry

*For any* CacheEntry for a given tab and any new `originPath` that differs from the entry's stored `originPath`, `purgeByTabUrl` SHALL remove that tab's entry and SHALL leave entries for other tabs with the same or different URLs unchanged; *for any* new `originPath` equal to the stored one, the entry SHALL be kept.

**Validates: Requirements 2.7**

### Property 7: Startup cleanup keeps only entries whose window is open

*For any* set of CacheEntries with random window ids and any random subset of those ids reported as currently open windows, `purgeClosedWindows` SHALL return exactly the entries whose `windowId` is in the open set.

**Validates: Requirements 2.8**

### Property 8: Partition invariant with order preservation

*For any* list of Findings whose categories are drawn from the closed category set (the ten known categories) or omitted, `partitionFindings` SHALL place every Finding in exactly one Section, the total count across the three Sections SHALL equal the input length, and within each Section the relative order of its Findings SHALL match their relative order in the input list.

**Validates: Requirements 4.9, 4.5, 4.2, 4.3, 4.4**

### Property 9: Section selection follows non-empty priority

*For any* combination of empty/non-empty Finding lists for the three Sections, `firstNonEmptySection` SHALL return the first Section in the fixed order Biases, Fallacies, Other points that is non-empty, or Biases when all three are empty.

**Validates: Requirements 4.8**

### Property 10: Carousel bounds and round trip

*For any* Carousel length M (1 to 6, matching the server's finding caps) and any sequence of `next`/`previous` actions, the position returned by `carouselReducer` SHALL stay within [1, M] at every step, and for any starting position and any N, applying `next` N times followed by `previous` N times SHALL return to the starting position.

**Validates: Requirements 5.14, 5.6, 5.7**

### Property 11: Show more / Show less is a lossless round trip

*For any* text (short or exceeding the three-line collapse threshold) and for either target field (Finding detail or Conversation answer), collapsing then expanding `collapsedText` SHALL return the exact original text with no truncation, and expanding then collapsing SHALL return to the same truncated preview as the initial collapsed state.

**Validates: Requirements 6.8, 6.9, 6.10, 6.11, 6.13**

### Property 12: Conversation region gating by turn count

*For any* number of Conversation turns (0, 1, or many, randomly generated), the Conversation_Region SHALL be non-scrollable (no scrolling class/attribute) when turn count is 0 and SHALL be the designated scrollable region when turn count is at least 1, and the Analysis_View SHALL have no scrolling class/attribute regardless of turn count.

**Validates: Requirements 6.3, 6.4**

### Property 13: Page context classification is total and closed

*For any* randomly generated PageContextSignals object (random hostname patterns, random schema types, random code ratio, random boolean signals), `classifyPageContext` SHALL return exactly one value from the fixed eight-element kind set, and SHALL return `'analyzable'` whenever the generated signals do not clearly satisfy any single non-analyzable kind's matching rule (conflicting or sub-threshold signals default to `analyzable`).

**Validates: Requirements 8.12, 8.9, 8.3, 8.4**

### Property 14: Friendly_Comment lookup is deterministic and within the fixed table

*For any* non-analyzable kind, looking up its Friendly_Comment twice SHALL return the identical string, and that string SHALL be present in `FRIENDLY_COMMENTS`, non-empty, at most 120 characters, and composed of ASCII/English characters only.

**Validates: Requirements 8.6, 8.7**

### Property 15: Cache presence overrides context detection

*For any* tab that has a valid matching CacheEntry and any PageContextSignals for that same tab (including ones that would classify as non-analyzable), the Panel's render decision SHALL show the cached Findings and SHALL NOT show a Friendly_Comment.

**Validates: Requirements 8.10**

### Property 16: Question payload uses fresh text, not cached text

*For any* CacheEntry and any freshly extracted page text that differs from the text implied by the entry's fingerprint, the follow-up question payload built for the Analysis_Service SHALL contain the freshly extracted text and SHALL NOT contain any stored page text (none is stored, per Requirement 2.3) while still including the stored Findings and turns for context, within the existing 20,000-character limit.

**Validates: Requirements 3.6**

## Error Handling

- **Storage quota exceeded on write** (Requirement 2.9): `panel.js` catches the `chrome.storage.session.set` rejection, calls `cache.withEvictedOldest(entries, windowId)` to drop the single oldest entry scoped to the current window (by `storedAt`), retries the write once, and on a second failure leaves the in-memory `findings`/`turns`/view state displayed without re-throwing to the user — the analysis is not lost from the visible panel, only from the cache.
- **Malformed or stale Cache_Entry** (Requirement 3.5): `isValidEntry` runs before any cached data reaches the DOM; a failing entry is deleted from storage and treated identically to "no entry," falling through to `classifyPageContext` and the Start analysis prompt. No partial/unsafe render of a malformed entry is attempted.
- **Fingerprint mismatch** (Requirement 1.5): handled as in Property 2; the user-facing message is the exact string "This page has changed. Start a new analysis to read the updated text."
- **In-flight request during tab switch** (Requirement 1.6): `AbortController.abort()` on the previous tab's controller causes the pending `fetch` to reject; the existing `catch` block in `submit()` checks `request === controller` before touching shared state, so the aborted tab's partial response never overwrites another tab's `findings`/cache. The aborted tab's Cache_Entry (if any existed from a prior completed analysis) is untouched because `submit()` only ever writes a Cache_Entry for the tab it was invoked for, synchronously captured as `doc`/`activeId` at call time, not re-read after awaiting.
- **Extraction failure, PDF, permission errors**: unchanged from current `prepare()` behavior; these paths are orthogonal to caching and run before any cache lookup is attempted for a fresh (non-cached) tab.
- **Context detection edge cases** (Requirement 8.9): any signal combination that does not unambiguously match one non-analyzable kind's rule in `classifyPageContext` resolves to `'analyzable'`, so a detector bug can at worst show the existing Start-analysis flow, never silently hide a page the Reader could otherwise analyze.
- **Viewport smaller than 360×600** (Requirement 6.17): no JavaScript handling; this is a CSS fallback where the no-scroll rules are scoped to a `@media (min-width: 360px) and (min-height: 600px)` block (or equivalent container query), so below that size the browser's default document scrolling applies automatically.

## Testing Strategy

**Unit tests** (Node's built-in `node:test`, following the existing style in `context.test.mjs` and `server/analysis.test.mjs`):

- `cache.test.mjs`: `cacheKey`/`originPath` formatting examples; `makeEntry` shape; `fingerprint` example pairs (equal text → equal digest, one changed character → different digest); quota-eviction fallback example (two failed writes keep on-screen state).
- `sections.test.mjs`: fixed-table examples for each of the ten known categories plus "no category" mapping to its Section (exhaustive, since the domain is the closed category set); empty-Section message rendering; `firstNonEmptySection` examples for each all-empty/one-nonempty combination; ARIA structural examples (tablist/tabpanel roles, `aria-controls`/`aria-selected`, `aria-hidden`/`inert` on non-current slides, live region text format "Finding N of M").
- `context.test.mjs` (extended): signal-table examples for each non-analyzable kind (e.g., hostname containing `docs.`, schema.org `HowTo`, high `pre`/`code` ratio → `tutorial`); YouTube/Kick/generic-video regression examples; "needs access to this tab" message regression.
- `panel` DOM-level examples (new lightweight test file using the existing project convention, no new test framework): no-notice-text check on the built `panel.html`; static scan for removed `max-height`/`overflow:auto` in `panel.css` except the one scoped exception; static banned-term scan (`disinformation`, `misinformation`, `fact-check`, `false claim`, etc.) across `src/`, `site/`, `README.md`, `README.es.md`, `DEVELOPMENT.md`; presence check for the kept "sends text to DeepSeek only after Start/Ask" statement in the four documentation files; presence check that any verification-description text states it checks only that quoted words appear on the claimed page.
- `site/` tests: update the existing notice-related assertions in `site/js/panel.test.mjs`/`site/site.test.mjs` to the new no-notice expectation (Requirement 7.4).

**Property-based tests** (implemented as `node:test` cases with ≥100-iteration randomized loops, per the project's existing hand-rolled convention — no new PBT library dependency):

- One test per Correctness Property above (Properties 1–16), each tagged with a comment:
  **Feature: panel-session-cache-carousels, Property N: <title>**
- Each test generates random inputs with a small local helper (random ids via `crypto.randomInt`, random category picks via `Math.random` indexing into the closed category array, random text via concatenating random word fragments) and asserts the stated property holds on every one of ≥100 iterations, failing with the specific generated input on first failure (the loop stops and reports the counterexample, mirroring what a PBT library's shrinking report would show, since none is installed).

**Regression safety** (Requirement 9):

- `npm test` must keep passing for `context.test.mjs`, `server/analysis.test.mjs`, and all `site/` tests except the ones intentionally updated for the removed notice.
- No test touches `server/analysis.mjs`'s category lists, prompt text, or `verifyOutput`/`validateInput` logic; the new `sections.test.mjs` imports the server's exported category arrays only to build its exhaustive mapping-table test fixtures, not to modify them.
- `npm run build` is re-run manually after implementation to confirm `dist/` still loads, per Requirement 9.5; this is a manual/CI step, not a unit test.
