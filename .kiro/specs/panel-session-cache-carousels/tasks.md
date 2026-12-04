# Implementation Plan: Panel Session Cache and Carousels

## Overview

Implement the window-session cache, the notice removal, the three carousel Sections with a no-scroll Analysis_View, and the local page-context detector in the Gabriel side panel (JavaScript, ES modules, no new dependency). The plan builds the pure modules and their tests first (`src/cache.js`, `src/sections.js`, `classifyPageContext` in `src/context.js`), then the signal gathering in `src/extract.js`, then the manifest, the background cleanup, the panel markup and styles, the `panel.js` wiring, the landing-page simulator update and the static text scans. Each step ends wired into the previous ones.

Project constraints that apply to every task:

- Do not modify `server/analysis.mjs` (categories, prompt text, `verifyOutput`, `validateInput`, quote verification) or `server/analysis.test.mjs`.
- Keep quote text, page numbers, negations and amounts intact. Never store page text, uploaded file contents or the API key in the cache. Never write findings, quotes, conversation or page text to the console or any log.
- Use English for code, UI text, comments and documentation.
- No property-based testing library is installed and none is added. Each correctness property is a `node:test` case that loops at least 100 iterations over randomly generated inputs (`crypto.randomInt` and `Math.random`), asserts the property on every iteration and reports the failing input. Tag each with `// Feature: panel-session-cache-carousels, Property N: <title>`.
- New tests live at the project root next to `context.test.mjs` (for example `cache.test.mjs`, `sections.test.mjs`) so `npm test` (`node --test`) discovers them without changing `package.json`. Do not place test files in `src/`, because `build.mjs` copies `src/` into `dist/`.
- Pure modules have no `chrome.*` calls and no DOM access, so Node can import them.

## Tasks

- [x] 1. Implement the pure cache module `src/cache.js`
  - [x] 1.1 Create `src/cache.js` with key, entry and purge functions
    - Export `cacheKey(windowId, tabId)` returning `"w<windowId>:t<tabId>"`, `originPath(url)` (origin plus pathname, no query or fragment), `makeEntry(...)`, `isValidEntry(value)`, `purgeByWindow`, `purgeByTab`, `purgeByTabUrl`, `purgeClosedWindows` and `withEvictedOldest`.
    - Export `fingerprint(compactedText, originPathString)` returning a SHA-256 hex digest through `crypto.subtle.digest`.
    - Use the CacheEntry shape from the design (`version`, `windowId`, `tabId`, `originPath`, `fingerprint`, `detected`, `findings`, `turns`, `viewState`, `storedAt`). The entry has no field for page text or credentials.
    - `isValidEntry` checks field presence and types and accepts a Finding `category` only when absent or one of the nine categories listed in the requirements Introduction.
    - Add pure `restoreDecision({ entry, freshFingerprint })` returning `'restore'`, `'discard-changed'` or `'discard-invalid'`, and `contextOrCache({ entry, freshFingerprint, kind })` returning `'cached'`, or the Page_Context kind when no valid matching entry exists.
    - Add pure `buildQuestionPayload({ entry, freshText, question })` that uses the freshly extracted text with the existing 20,000-character context limit and the stored findings and turns, using the same slicing limits as `submit()` in `src/panel.js` (title 200, detail 1000, question 500, answer 2000, last three turns).
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 3.1, 3.3, 3.4, 3.5, 3.6, 8.10_
  - [x] 1.2 Write unit tests in `cache.test.mjs`
    - Cover `cacheKey` and `originPath` examples (query and fragment removed), `makeEntry` shape (no page text, no credential fields), `fingerprint` equal and one-character-different pairs, `withEvictedOldest` scoped to one window, and the quota-retry-then-keep-on-screen decision.
    - _Requirements: 2.3, 2.4, 2.9, 9.2_
  - [x] 1.3 Write property test for the cache round trip
    - **Property 1: Cache round trip**
    - Generate random valid entries and round-trip each through `JSON.parse(JSON.stringify(...))` and an in-memory store keyed by `cacheKey`; assert deep equality.
    - **Validates: Requirements 3.7, 3.1, 3.2**
  - [x] 1.4 Write property test for fingerprint stability and mismatch discard
    - **Property 2: Fingerprint stability and mismatch discard**
    - **Validates: Requirements 1.5, 3.3, 3.4**
  - [x] 1.5 Write property test for shape validation
    - **Property 3: Shape validation accepts exactly well-formed entries**
    - **Validates: Requirements 3.5**
  - [x] 1.6 Write property tests for the purge functions
    - **Property 4: Window cleanup removes exactly that window's entries**
    - **Property 5: Tab cleanup removes exactly that tab's entries**
    - **Property 6: Navigation within a tab drops only that tab's stale entry**
    - **Property 7: Startup cleanup keeps only entries whose window is open**
    - **Validates: Requirements 2.5, 2.6, 2.7, 2.8**
  - [x] 1.7 Write property tests for cache precedence and the question payload
    - **Property 15: Cache presence overrides context detection**
    - **Property 16: Question payload uses fresh text, not cached text**
    - **Validates: Requirements 8.10, 3.6**

- [x] 2. Implement the pure sections module `src/sections.js`
  - [x] 2.1 Create `src/sections.js` with the Section partition and carousel helpers
    - Export `SECTIONS = ['Biases', 'Fallacies', 'Other points']`, a total `sectionFor(category)`, `partitionFindings(findings)` (order preserving), `firstNonEmptySection(partition)`, `carouselReducer(position, length, action)` (1-based, wraps), `collapsedText(fullText, expanded, maxLines = 3)` returning `{ visible, isTruncated }` that never alters `fullText`, and `conversationRegionState(turnCount)` returning whether the Conversation_Region scrolls (true only when `turnCount >= 1`) and `analysisViewScrolls` (always false).
    - Mapping: `Possible bias`, `Opinion`, `Possible ragebait` to Biases; `Possible fallacy` to Fallacies; `Insufficient evidence`, `News`, `Meme or humor`, `Possible sarcasm`, `Possible hate speech`, no category and any unknown category to Other points. Do not import from or edit `server/analysis.mjs` in this module.
    - Use no label or message that implies fact-checking.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.8, 4.11, 5.6, 5.14, 6.3, 6.4, 6.8, 6.9, 6.10, 6.11, 6.13_
  - [x] 2.2 Write unit tests in `sections.test.mjs`
    - Exhaustive mapping table for the nine categories plus no category and one unknown category (import the server's exported category arrays in the test only, to build fixtures). Include `firstNonEmptySection` examples, the empty-Section message text, and "Finding N of M" position text examples.
    - _Requirements: 4.2, 4.3, 4.4, 4.7, 4.8, 5.8, 9.2_
  - [x] 2.3 Write property tests for partitioning and selection
    - **Property 8: Partition invariant with order preservation**
    - **Property 9: Section selection follows non-empty priority**
    - **Validates: Requirements 4.9, 4.5, 4.2, 4.3, 4.4, 4.8**
  - [x] 2.4 Write property test for carousel bounds and round trip
    - **Property 10: Carousel bounds and round trip**
    - Use lengths 1 to 6 and random `next` and `previous` sequences.
    - **Validates: Requirements 5.14, 5.6, 5.7**
  - [x] 2.5 Write property test for Show more and Show less
    - **Property 11: Show more / Show less is a lossless round trip**
    - Apply it to both Finding detail text and Conversation answer text.
    - **Validates: Requirements 6.8, 6.9, 6.10, 6.11, 6.13**
  - [x] 2.6 Write property test for Conversation_Region gating
    - **Property 12: Conversation region gating by turn count**
    - **Validates: Requirements 6.3, 6.4**

- [x] 3. Checkpoint - Ensure the pure cache and sections modules pass
  - Run `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 4. Implement the page-context detector in `src/context.js`
  - [x] 4.1 Add `PAGE_CONTEXT_KINDS`, `FRIENDLY_COMMENTS` and `classifyPageContext`
    - Keep `compact`, `detectDocumentType` and `extractPdf` unchanged.
    - Export `PAGE_CONTEXT_KINDS = ['analyzable','tutorial','search','shopping','video','social-feed','webmail-or-app','blank']` and a fixed `FRIENDLY_COMMENTS` table with one English sentence of at most 120 characters for each non-analyzable kind (for `tutorial`: "I hope you learn a lot here.").
    - `classifyPageContext(signals)` is pure and takes the PageContextSignals object from the design (`hostname`, `pathname`, `title`, `schemaTypes`, `codeRatio`, `hasSearchForm`, `hasCartOrPriceSignals`, `isKnownVideoHost`, `hasComposeOrInboxSignals`, `visibleTextLength`). It returns exactly one kind, returns `analyzable` for existing analyzable presentations (news, terms, contract, X thread, PDF, readable long-form text), and returns `analyzable` when signals conflict or no kind passes a conservative threshold.
    - Keep YouTube and Kick handling and extend it to the `video` kind.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.6, 8.7, 8.9, 8.11, 8.12, 8.13_
  - [x] 4.2 Extend `context.test.mjs` with detector unit tests
    - Add signal-table examples for each non-analyzable kind (for example a `docs.` hostname, schema.org `HowTo`, a high `codeRatio` giving `tutorial`), conflicting-signal examples giving `analyzable`, and YouTube and Kick regression examples. Existing assertions stay unchanged.
    - _Requirements: 8.4, 8.9, 8.13, 9.1, 9.2_
  - [x] 4.3 Write property tests for classification and comments
    - **Property 13: Page context classification is total and closed**
    - **Property 14: Friendly_Comment lookup is deterministic and within the fixed table**
    - **Validates: Requirements 8.12, 8.9, 8.3, 8.4, 8.6, 8.7**

- [x] 5. Gather detector signals in `src/extract.js`
  - [x] 5.1 Extend `extractPage` to return PageContextSignals
    - Compute the signal fields locally inside the self-contained injected function (hostname, pathname, title, JSON-LD `@type` values already scanned for `newsArticle`, `pre`/`code` text ratio, search-form presence, cart or price signals, known video hosts, compose or inbox signals, visible text length) and return them with the existing result.
    - Keep `extractPage` self-contained (no imports, since it is injected with `chrome.scripting.executeScript`). Send nothing over the network and do not add the signals to any Analysis_Service payload.
    - _Requirements: 8.1, 8.2, 8.11_

- [x] 6. Declare the permission and add background cleanup
  - [x] 6.1 Add the `storage` permission to `src/manifest.json`
    - Add only `storage` to the existing permissions. Add no other permission.
    - _Requirements: 2.12_
  - [x] 6.2 Add cleanup listeners to `src/background.js`
    - Import the purge functions from `src/cache.js`. On `chrome.windows.onRemoved`, `chrome.tabs.onRemoved`, `chrome.tabs.onUpdated` (only when `change.url` is present) and on service worker start (`chrome.windows.getAll()` then `purgeClosedWindows`), read entries from `chrome.storage.session`, apply the matching pure purge and write the result back.
    - Keep the existing `chrome.action.onClicked` listener unchanged. Use only `chrome.storage.session`.
    - _Requirements: 2.1, 2.2, 2.5, 2.6, 2.7, 2.8, 2.10_
  - [x] 6.3 Write unit tests for the background listeners in `background.test.mjs`
    - Stub a minimal `chrome` object in the test, register the listeners by importing the module, fire each event and assert the stored entries after each. Assert that only `chrome.storage.session` is touched.
    - _Requirements: 2.1, 2.2, 2.5, 2.6, 2.7, 2.8, 9.2_

- [x] 7. Update the panel markup and styles
  - [x] 7.1 Update `src/panel.html`
    - Remove the `<small>` element holding "Starting an analysis sends the text to DeepSeek."
    - Replace the `findings` container with a `role="tablist"` of three `role="tab"` buttons (Biases, Fallacies, Other points, each with a count) and three `role="tabpanel"` elements linked by `aria-controls` and `aria-selected`.
    - Add the Carousel scaffolding per Section (`role="group"`, `aria-roledescription="carousel"`, previous and next buttons with text labels for assistive technology, a "Finding N of M" polite live region), the Friendly_Comment container with an "Analyze this page anyway" button, and a Conversation_Region wrapper (`role="region"`, accessible name "Conversation", `tabindex="0"`).
    - _Requirements: 4.1, 4.6, 4.7, 5.1, 5.3, 5.4, 5.8, 6.5, 7.1, 7.2, 8.5, 8.8_
  - [x] 7.2 Update `src/panel.css`
    - Make the body a flex column that fits the viewport with no scrollbar for the Analysis_View at 360 by 600 and larger; scope the no-scroll rules to a `@media (min-width: 360px) and (min-height: 600px)` block so smaller viewports use default browser scrolling.
    - Remove `max-height` and `overflow:auto` rules from the Analysis_View, including the one on `pre`.
    - Make only the Conversation_Region scrollable (through a class added once it has turns). Add a Slide_Body scroll class used only while a Slide is expanded or its evidence is open and taller than the available space.
    - Clamp collapsed detail and answers to three lines. Give carousel buttons a minimum size of 44 by 44 CSS pixels, keep visible focus indicators, and remove Slide transitions inside `@media (prefers-reduced-motion: reduce)`.
    - _Requirements: 5.4, 5.12, 5.13, 6.1, 6.2, 6.3, 6.4, 6.5, 6.8, 6.15, 6.16, 6.17_

- [x] 8. Wire cache, Sections and detector into `src/panel.js`
  - [x] 8.1 Replace the unconditional reset with the cache-aware `prepare()`
    - Remove the unconditional `reset()` in `prepare()`. Abort any in-flight request for the previous tab without modifying that tab's stored Cache_Entry. Read `cacheKey(windowId, tab.id)` from `chrome.storage.session`, validate with `isValidEntry`, re-extract the page, compare fingerprints with `restoreDecision`, and on a match render the cached Findings, Conversation and view state without calling the Analysis_Service.
    - On mismatch, delete the entry and show "This page has changed. Start a new analysis to read the updated text." with the Start analysis prompt. On an invalid entry, delete it and show the Start analysis prompt.
    - Do not cache results for uploaded files. Keep the "Gabriel needs access to this tab" message and the PDF, YouTube and Kick handling.
    - Send nothing to the Analysis_Service until the Reader chooses Start analysis or Ask.
    - _Requirements: 1.3, 1.5, 1.6, 1.7, 2.7, 3.2, 3.3, 3.4, 3.5, 7.3, 8.10, 8.13_
  - [x] 8.2 Write cache results and view state from `submit()`
    - After a successful analysis or follow-up, write the Cache_Entry (findings exactly as received, turns including evidence, fingerprint, `originPath`, `detected`, `storedAt`) with `chrome.storage.session.set`. Capture the tab and window identifiers at call time, not after awaiting.
    - Persist view state (selected Section, per-Section positions, draft question) on Section change, Carousel change and question blur, not on every keystroke.
    - On a quota error, call `withEvictedOldest` for the current window, retry once, and on a second failure keep the on-screen results. Write nothing about findings, quotes, conversation or page text to the console.
    - Rebuild the follow-up payload with `buildQuestionPayload` from freshly extracted text.
    - _Requirements: 1.1, 1.2, 1.4, 2.9, 2.11, 3.1, 3.6_
  - [x] 8.3 Render the three Sections and Carousels
    - Replace `renderFindings` with `renderSections` using `partitionFindings`, `firstNonEmptySection` and `carouselReducer`. Show every Finding in order, each Section's count, and a text message in an empty Section.
    - Implement tab arrow-key navigation with wrapping, Carousel previous and next with wrapping, Left and Right Arrow keys on the Carousel, `aria-hidden="true"` and `inert` on non-current Slides, focus kept on the control used, no auto-advance, and the polite live region text "Finding N of M".
    - Keep each Slide's evidence quotes, "View quote" and "Show passage on page" controls and suggested question. Show each newly selected Slide collapsed.
    - _Requirements: 4.1, 4.5, 4.6, 4.7, 4.8, 4.10, 5.1, 5.2, 5.3, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 6.12, 6.14_
  - [x] 8.4 Implement Show more, Slide_Body scrolling and the Conversation_Region
    - Add "Show more" and "Show less" with `aria-expanded` for Finding details and for follow-up answers longer than three lines, using `collapsedText`. Never alter the stored text or font size.
    - Add the Slide_Body scroll class with `tabindex="0"` and an accessible name only while an expanded Slide or open evidence overflows, and remove it on collapse.
    - Append turns to the Conversation_Region, mark it scrollable once there is at least one turn, and scroll only that region to the newest answer. Remove every `scrollIntoView`, `scrollTo` and `scrollBy` call that targets an element outside the Conversation_Region.
    - _Requirements: 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.13, 6.15_
  - [x] 8.5 Show the Friendly_Comment and "Analyze this page anyway"
    - When there is no valid cache entry, call `classifyPageContext` on the signals from `extractPage`. For a non-analyzable kind, show `FRIENDLY_COMMENTS[kind]` in place of "Nothing to analyze here", hide the Start analysis button and show "Analyze this page anyway", which shows the Start analysis prompt for the page.
    - Show no Friendly_Comment when a cached entry is displayed.
    - _Requirements: 8.1, 8.5, 8.7, 8.8, 8.10_

- [x] 9. Checkpoint - Ensure all tests and the build pass
  - Run `npm test` and `npm run build`. Ensure all tests pass, ask the user if questions arise.

- [x] 10. Remove the notice from the landing-page simulator
  - [x] 10.1 Update `site/js/panel.js` and related `site/` tests
    - Remove the "Starting an analysis sends the text to DeepSeek." text from the simulator (around line 74 of `site/js/panel.js`).
    - Update the assertions in `site/site.test.mjs`, `site/js/simulator.test.mjs` and any other `site/` test that expects that text so they expect its absence. Do not change other site assertions.
    - _Requirements: 7.4, 9.1_

- [x] 11. Add static text scans
  - [x] 11.1 Write `panel-text.test.mjs` for the notice and layout rules
    - Assert `src/panel.html`, `src/panel.js`, `site/js/panel.js` and `site/index.html` do not contain "Starting an analysis sends the text to DeepSeek." and `src/panel.html` has no `<small>` element with that text.
    - Assert `src/panel.css` has no `overflow:auto` or `max-height` rule outside the Conversation_Region and Slide_Body selectors, and that `src/panel.js` has no `scrollIntoView`, `scrollTo` or `scrollBy` call outside the Conversation_Region code path.
    - Assert `src/manifest.json` permissions equal the previous permissions plus `storage`.
    - _Requirements: 6.7, 6.16, 7.1, 7.2, 2.12_
  - [x] 11.2 Write `wording.test.mjs` for disinformation wording and documentation statements
    - Scan `src/`, `site/`, `README.md`, `README.es.md` and `DEVELOPMENT.md` for banned terms (`disinformation`, `misinformation`, `fact-check`, `fact check`, `false claim`, `debunk`) and fail on any claim that Gabriel detects, flags, checks or verifies truth. Allow explicit negations such as "does not detect disinformation".
    - Assert `README.md`, `README.es.md`, `DEVELOPMENT.md` and `site/index.html` keep the statement that text is sent to DeepSeek only after the Reader chooses Start analysis or Ask (the Spanish file checks its own wording), and that any verification description says verification covers only that quoted words appear on the claimed page.
    - If a scan finds a violation, fix the offending text in the file.
    - _Requirements: 4.11, 7.5, 7.6, 7.7_
  - [x] 11.3 Confirm `server/analysis.mjs` is unchanged
    - Add a check in `panel-text.test.mjs` (or run `git diff --exit-code -- server/analysis.mjs`) confirming the category lists, prompt text and validation are untouched; do not edit that file.
    - _Requirements: 9.3, 9.4_

- [x] 12. Final checkpoint - Ensure all tests pass and the build loads
  - Run `npm test` and `npm run build`; confirm `dist/` contains `cache.js`, `sections.js` and the updated manifest, and that `git status` shows no change to `server/analysis.mjs`. Ensure all tests pass, ask the user if questions arise.

## Notes

- All tasks, including test sub-tasks, are required. No sub-task is optional.
- Each task references specific requirements for traceability.
- Property tests are hand-rolled `node:test` loops of at least 100 iterations, tagged `Feature: panel-session-cache-carousels, Property N`.
- Visual requirements (contrast, focus indicators, 44 by 44 pixel targets, no scrollbar at 360 by 600, reduced motion) and Chrome 116 loading (Requirement 9.5) are verified manually in Chrome after `npm run build`, in addition to the static scans.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "4.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "1.5", "1.6", "1.7", "2.2", "2.3", "2.4", "2.5", "2.6", "4.2", "4.3", "5.1", "6.1", "6.2"] },
    { "id": 2, "tasks": ["6.3", "7.1", "10.1"] },
    { "id": 3, "tasks": ["7.2"] },
    { "id": 4, "tasks": ["8.1"] },
    { "id": 5, "tasks": ["8.2"] },
    { "id": 6, "tasks": ["8.3"] },
    { "id": 7, "tasks": ["8.4"] },
    { "id": 8, "tasks": ["8.5"] },
    { "id": 9, "tasks": ["11.1", "11.2", "11.3"] }
  ]
}
```
