# Implementation Plan: landing-realistic-lab

## Overview

Convert the feature design into incremental coding steps: design tokens and the fixed Brand_Mark/large-type layout shell first, then Scene copy, then the three realistic Lab_Fixtures, then the three Site_Renderers, then the Simulator/Mock_Panel restyle to the real stacked-carousel panel, then the Closing Scene button, then tests, then the render check and final checkpoint. Every test task is required; none is marked optional. All test tasks are implemented, not skipped.

## Tasks

- [x] 1. Extend design tokens and remove the header in favor of a fixed Brand_Mark
  - In `site/css/tokens.css`, add `--gb-size-6`, `--gb-size-7`, `--gb-brand-size`, `--gb-brand-size-sm` additively; do not rename or remove any existing token
  - In `site/index.html`, delete `<header class="site-header">` and `<nav class="progress-nav">`; add `<div class="brand-mark">` as the first child of `<body>` after the skip link, using `src/icons/gabriel-48.png` with a `gabriel-128.png` `srcset` 2x entry, plus the text "Gabriel"
  - Add an `<ol class="scene-dots" aria-hidden="true">` with one `<li data-scene-dot="scene-...">` per Scene id, placed near the Brand_Mark markup
  - In `site/css/narrative.css`, delete the `.site-header`, `.brand`, `.brand-surface`, `.brand-logo`, `.brand-name`, `.progress-nav` rule blocks and add `.brand-mark`, `.brand-mark-surface`, `.brand-mark-logo`, `.brand-mark-name`, `.scene-dots` rules per the design (fixed position, contrast surface, hidden below 48rem for the dots)
  - Adjust `<main id="main">`'s top padding so Scene 1 content clears the fixed Brand_Mark
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

- [x] 2. Enlarge Scene typography to full-width display statements
  - In `site/css/narrative.css`, add a `.display` class read by Scene headlines; apply `var(--gb-size-6)` to `#scene-problem h1.display` and `var(--gb-size-7)` to the other Scenes' `h2.display`, both with `text-wrap: balance` and `max-width: none; width: 100%;`
  - Keep `.scene p:not(.display)`, `.scene li`, `.scene dd`, `.scene dt` at the existing `max-width: 65ch` rule unchanged
  - Remove the now-redundant `#scene-problem h1 { max-width: 18ch; ... }` and `#scene-what h2 { max-width: 16ch; ... }` narrow-width rules, replacing them with the new `.display` rule
  - In `site/index.html`, add the `display` class to the `<h1>` in `#scene-problem` and the `<h2>` headings in `#scene-what`, `#scene-how`, `#scene-trust`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [~] 3. Checkpoint — layout shell review
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Author the three realistic Lab_Fixtures
  - [x] 4.1 Replace `site/js/fixtures.js` with the three Lab_Fixtures (`atlantic`, `x-post`, `uber-terms`)
    - Write original, invented body text for each (Atlantic podcast article in English, X post plus several replies in English with a fictional handle, Uber Colombia terms excerpt in Spanish across at least 3 pages), following the shape in design.md including the new `renderer` and `meta` fields
    - Across the three fixtures, include at least one Finding tagged `kind: 'amount'`, one tagged `kind: 'negation'`, one evidence entry with `valid: false` and a `reason` (altered quote), and one evidence entry with `ambiguous: true` (occurs more than once on its page/post)
    - Keep every evidence `quote` a verbatim substring of its page/post text, in the fixture's own language; keep `title`/`explanation`/`question`/`answer` in English for all three fixtures
    - Give every fixture at least one `answers` entry with at least one verified quotation
    - _Requirements: 3.1, 3.2, 3.6, 3.7, 3.8, 3.9, 3.10, 4.2, 4.3, 4.4, 4.6_
  - [x] 4.2 Write unit tests for the Lab_Fixtures
    - Update `site/js/fixtures.test.mjs`: assert exactly 3 fixtures with ids `atlantic`, `x-post`, `uber-terms`; assert languages (`en`, `en`, `es`); assert the amount/negation/altered/ambiguous properties exist across the set; keep the existing verbatim-substring and verifier-matches-authored-intent checks (now Property 1)
    - Add the X_Fixture fictional-handle guard assertion (denylist of well-known real handles)
    - _Requirements: 3.1, 3.2, 3.7, 3.8, 3.9, 3.10, 4.2, 4.3, 4.4, 4.6, 11.2, 11.3_
  - [x] 4.3 Write property test for quotation verification matching authored intent
    - **Property 1: Every Lab_Fixture evidence quotation's computed verification matches authored intent**
    - **Validates: Requirements 4.1, 4.4, 11.2, 11.3**
  - [x] 4.4 Write property test for runtime verification ignoring the authored `valid` flag
    - **Property 4: Runtime verification ignores the authored `valid` flag**
    - **Validates: Requirements 4.8, 6.9**

- [~] 5. Checkpoint — fixture data review
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Build the Atlantic_Renderer
  - [x] 6.1 Create `site/js/renderer-atlantic.js` and `site/css/renderer-atlantic.css`
    - Implement `window.Gabriel.renderers.atlantic.render(fixture, helpers)` returning a DOM fragment with masthead, section label, headline, byline, hero block (CSS/SVG only), listen/play module and the paginated article body container registered into the returned `texts` map
    - Style with `var(--gb-*)` tokens only, plus literal layout lengths; no raster image, no remote `url()`, no `<img>` other than the Gabriel icon
    - _Requirements: 5.1, 5.2, 5.5, 5.6, 5.7, 10.3, 10.4, 10.5_
  - [x] 6.2 Write unit tests for the Atlantic_Renderer
    - Create `site/js/renderer-atlantic.test.mjs`: assert masthead/section/headline/byline/hero/listen-module elements exist; assert no `<img>` other than the Gabriel icon and no network-call strings in the source
    - _Requirements: 5.1, 5.2, 5.5, 5.6_

- [x] 7. Build the X_Renderer
  - [x] 7.1 Create `site/js/renderer-x.js` and `site/css/renderer-x.css`
    - Implement `window.Gabriel.renderers.x.render(fixture, helpers)` returning a DOM fragment with wordmark, post card, CSS-drawn avatar placeholder, handle, invented engagement counts, and a reply thread built from `fixture.posts` (one `.gbx-reply` per post after the first), each reply's text container registered into `texts`
    - _Requirements: 5.3, 5.5, 5.6, 5.7, 10.3, 10.4, 10.5_
  - [x] 7.2 Write unit and property tests for the X_Renderer
    - Create `site/js/renderer-x.test.mjs`: unit-test the static chrome (wordmark, avatar, handle, counts present, no raster image, no network-call strings)
    - **Property 9: X_Renderer reply count matches fixture reply count**
    - **Validates: Requirements 5.3**

- [x] 8. Build the Uber_Renderer
  - [x] 8.1 Create `site/js/renderer-uber.js` and `site/css/renderer-uber.css`
    - Implement `window.Gabriel.renderers.uber.render(fixture, helpers)` returning a DOM fragment with the Uber-style header bar, a table-of-contents nav built from `fixture.meta.toc`, and the paginated Spanish legal body reusing the existing pager markup contract, with per-page text containers registered into `texts`
    - _Requirements: 5.4, 5.5, 5.6, 5.7, 10.3, 10.4, 10.5_
  - [x] 8.2 Write unit and property tests for the Uber_Renderer
    - Create `site/js/renderer-uber.test.mjs`: unit-test the header bar and legal-layout structure, no raster image, no network-call strings
    - **Property 8: Table-of-contents entries match Uber_Fixture page count**
    - **Validates: Requirements 5.4**

- [~] 9. Checkpoint — renderers review
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Wire `simulator.js` to dispatch to the three Site_Renderers
  - Change `buildBrowser()` to look up `G.renderers[fixture.renderer]`, call `.render(fixture, helpers)`, append the returned node into `.gb-viewport`, and assign the returned `texts` map onto `parts.texts`, keeping `parts.thread`/`parts.pagerStatus` detection by fixture `kind` unchanged
  - Add the Simulation_Label: change `.gb-fictional`'s rendered text to `"Simulation"` in the bar-building code
  - Add `<script defer src="js/renderer-atlantic.js">`, `renderer-x.js`, `renderer-uber.js` tags to `site/index.html` after `panel.js` and before `simulator.js`; add the three renderer `<link rel="stylesheet">` tags after `simulator.css`
  - _Requirements: 3.3, 3.4, 3.5, 3.11, 5.6, 5.7_
  - [x] 10.1 Write unit tests for the renderer dispatch and fallback path
    - Extend `site/js/simulator.test.mjs`: selecting each of the three fixtures renders the matching Mock_Browser address text; deleting a registry entry (or using an unknown `renderer` value) falls back to `FALLBACK_MESSAGE`
    - _Requirements: 3.3, 3.4, 3.5_

- [x] 11. Rebuild `js/panel.js` as the stacked-carousel Mock_Panel
  - [x] 11.1 Add `SECTION_DISPLAY`, `sectionKeyFor`, `partitionFindings`, `carouselReducer` pure helpers to `site/js/panel.js`, mirroring `src/sections.js`'s semantics without importing it
    - _Requirements: 6.1, 6.9_
  - [x] 11.2 Implement `renderCarousels(opts)` in `site/js/panel.js`
    - Render the three carousel sections in the fixed order Possible fallacies, Possible biases, Other points, each with a head (glyph, label, count), a Show more/Show less toggle (hidden when empty), and a card with left/right arrow buttons flanking the current finding or a friendly empty-state note when the section has zero findings
    - _Requirements: 6.1, 6.2, 6.3, 6.7_
  - [x] 11.3 Implement the expand/collapse-on-move behavior
    - Ensure the move handler always collapses the active carousel's expanded state before applying a new position, matching `src/panel.js`'s `moveFinding` behavior
    - _Requirements: 6.4_
  - [x] 11.4 Write unit tests for the carousel helpers and renderer
    - Create `site/js/panel.test.mjs`: unit-test `sectionKeyFor`, `partitionFindings`, the fixed section order, arrow presence, Show more visibility, and `renderQuote`'s ambiguous/unique branching
    - _Requirements: 6.1, 6.2, 6.3, 6.5, 6.7_
  - [x] 11.5 Write property tests for carousel navigation and toggling
    - **Property 3: Ambiguous quotations never receive a "Show passage on page" control**
    - **Validates: Requirements 4.7**
    - **Property 5: Carousel navigation always returns to the collapsed (Show more) state**
    - **Validates: Requirements 6.4**
    - **Property 6: Carousel position wraps and stays in bounds**
    - **Validates: Requirements 6.1, 6.3**
    - **Property 7: Every non-empty carousel section exposes a working Show more/Show less toggle**
    - **Validates: Requirements 6.3, 6.7**

- [x] 12. Restyle `css/simulator.css` to match the real panel and resize the workspace
  - Add `.gb-carousel`, `.gb-carousel-head`, `.gb-carousel-more`, `.gb-carousel-card`, `.gb-carousel-arrow`, `.gb-slide`, `.gb-empty-note`, `.is-expanded` rules mirroring `src/panel.css`'s grid/arrow/expanded system, reading `var(--gb-*)` tokens
  - Change `.gb-workspace`'s wide-viewport column template from the current ratio to `minmax(0, 1fr) 360px`
  - _Requirements: 6.2, 7.1, 7.2, 7.3, 7.4_
  - [x] 12.1 Write a static CSS assertion test for the workspace column width
    - Add an assertion (in `site/site.test.mjs` or a new small test) that `css/simulator.css` sets the wide-viewport `.gb-workspace` second column to `360px`
    - _Requirements: 7.2_

- [~] 13. Checkpoint — Simulator and Mock_Panel review
  - Ensure all tests pass, ask the user if questions arise.

- [x] 14. Rewrite the Closing Scene and footer notices
  - In `site/index.html`, replace `#scene-run`'s content with a headline (`class="display"`), one `<p class="lede">` sentence, and one `<a class="button button-large" href="https://github.com/Valdefer54/Gabriel" target="_blank" rel="noopener">` button; remove the numbered install-steps list and the judging-access paragraph
  - Use the sentence "This page is a simulation made to show how Gabriel works. To use it for real, open the repository and install it in Google Chrome." as the one `<p class="lede">`; it is the simulation disclaimer, so add no separate `.honesty` paragraph and place the button anchor directly in the section (not inside a `<p>`)
  - Add the Trademark_Note sentence to `<footer class="site-footer">`
  - In `site/css/narrative.css`, add `.button-large` additively
  - _Requirements: 3.12, 8.1, 8.2, 8.3, 8.4, 8.5, 9.1, 9.2, 9.3_
  - [x] 14.1 Write unit tests for the Closing Scene and footer
    - Extend `site/site.test.mjs`: assert `#scene-run` has exactly one `<p>` and exactly one `<a>` whose `href` is `https://github.com/Valdefer54/Gabriel` with `target="_blank"` and `rel` containing `noopener`, and no `<ol>`, `<ul>` or `<li>` inside `#scene-run`; assert the paragraph text mentions "simulation" and "Google Chrome"; assert the footer contains the Trademark_Note text and the existing judging-document links
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 9.1, 9.2_

- [x] 15. Update `narrative.js` for the removed nav and the optional scene dots
  - Adjust `init()`'s `setCurrent(id)` closure so it updates `.scene-dots li[data-scene-dot]` fill state when present, and no-ops harmlessly now that `.progress-nav a` no longer exists in the markup
  - _Requirements: 1.5, 1.6_
  - [x] 15.1 Write unit tests for the updated narrative wiring
    - Extend `site/js/narrative.test.mjs` to cover the dot-update path with a minimal DOM fixture containing `.scene-dots li[data-scene-dot]` elements
    - _Requirements: 1.6_

- [x] 16. Update the Brand_Mark fixed-position and contrast rules, and verify accessibility invariants
  - Confirm the Brand_Mark keeps a visible focus indicator path (no interactive element inside it needs a new one, since it contains no link/button) and that `<main>`'s skip link still targets it correctly
  - Add the WCAG contrast computation unit test comparing `--gb-accent` against the Gabriel PNG's lightest opaque pixel
  - _Requirements: 1.4, NFR Accessibility 1, 2, 3, 5_
  - [x] 16.1 Write the contrast computation unit test
    - Create or extend a small test file computing the relative-luminance contrast ratio and asserting it is at least 3:1
    - _Requirements: 1.4_

- [~] 17. Checkpoint — closing scene and accessibility review
  - Ensure all tests pass, ask the user if questions arise.

- [x] 18. Update site-wide integrity tests for the new structure
  - [x] 18.1 Extend `site/site.test.mjs`
    - Assert `index.html` contains a `brand-mark` element and no `.site-header`/`.progress-nav`; keep the existing h1-count, script-type, third-party-resource, banned-string, Scene-order and file-size checks (the latter now also covering the three renderer JS/CSS files automatically)
    - _Requirements: 1.1, 1.5, 10.1, 10.2, 10.3, 11.4, 11.6_
  - [x] 18.2 Confirm `site/boundary.test.mjs` passes unchanged against the new renderer files
    - Run the existing boundary test and confirm it still walks and clears the three new renderer files with no `src/`/`server/` import
    - _Requirements: 10.6, 11.6_
  - [x] 18.3 Confirm `wording.test.mjs` passes unchanged against the new fixture and renderer text
    - Run the existing wording scan and confirm no disinformation/truth-detection claim appears in any new file
    - _Requirements: 10.7, 11.7_
  - [x] 18.4 Write a Mock_Panel markup order test
    - Add an assertion that the Simulator's rendered Mock_Panel DOM contains the three carousel section labels in the order Possible fallacies, Possible biases, Other points
    - _Requirements: 11.8_
  - [x] 18.5 Update `site/README.md`
    - Rewrite "Edit a Fixture" for the three realistic Lab_Fixtures, the `renderer` field and the `meta` bag; note the removed header/nav and the fixed Brand_Mark; add the manual QA checklist line about the Brand_Mark staying visible while scrolling
    - _Requirements: 9.1_

- [~] 19. Checkpoint — full test suite
  - Run `npm test` from the repository root and confirm zero failures across the full suite (existing extension/server tests plus every `site/` test)
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 11.1_

- [ ] 20. Add the Landing_Page render-check cases
  - [x] 20.1 Extend `scripts/render-check.mjs` (or add a sibling script following its existing `spawnSync`/`--dump-dom`/`--screenshot` pattern) with cases that load `site/index.html` via a `file://` URL at 1440x900, 1024x768, 390x844 and 320x640
    - Assert the Brand_Mark's bounding box position is unchanged before and after scrolling to the document bottom
    - Assert at least one Scene headline's computed font size is >= 48px at 1440x900 and 1024x768
    - Assert no element's `scrollWidth` exceeds the document's `clientWidth` at 320x640
    - Assert the Mock_Browser's address text equals each Lab_Fixture's exact `url` after selecting it
    - Assert the Mock_Panel's rendered width is within a documented tolerance of 360px at 1440x900 and 1024x768
    - _Requirements: 1.3, 2.1, 2.6, 3.3, 3.4, 3.5, 7.2, 7.4, NFR Accessibility 6_

- [x] 23. Build the Full_Viewport_Stage for the Simulator Scene
  - [x] 23.1 Restructure the Simulator Scene markup in `site/index.html`
    - Make `#scene-simulator` a `scene scene-stage` section; make its `<h2 id="simulator-title">` visually hidden (keep it as the landmark name); keep `#simulator-root` as the first visual block; move `#simulator-honesty` below the stage; keep the `<noscript>` text inside `#simulator-root`
    - _Requirements: 7.1, 7.2, 7.13, 9.3_
  - [x] 23.2 Rebuild `mount()`/`select()` in `site/js/simulator.js` around the stage
    - Build `gb-stage` > `gb-stage-bar` (Fixture_Bar: three `aria-pressed` buttons with accessible names) + `gb-stage-body` > `gb-browser` + `gb-panel-dock`; keep the tab, address bar and "Simulation" label in the browser bar
    - Add the Narrow_Layout `<button class="gb-sheet-toggle" aria-expanded="false" aria-controls="gb-panel">` as the dock's first child; toggle `data-expanded`/`aria-expanded` on click, Enter and Space; start collapsed and expand automatically when Findings become ready
    - In `select(id)`, reset `viewport.scrollTop` and `scrollLeft` to 0 after appending the renderer node, and keep focus on the pressed Fixture_Bar button only; call `scrollIntoView({ block: 'center', inline: 'nearest' })` in `showPassage()`
    - _Requirements: 7.3, 7.5, 7.9, 7.10, 7.12, 12.2, 12.3, 12.6_
  - [x] 23.3 Write the stage layout CSS in `site/css/simulator.css`
    - Add the `--gb-stage-bar-h` token to `site/css/tokens.css`; add `.gb-stage` (`100vh` then `100dvh`, no max-width, margin, border, radius or padding, `overflow: hidden`), `.gb-stage-bar` (single row, at most 3.5rem at 45rem+, left padding clearing the Brand_Mark, horizontal scroll inside itself), `.gb-stage-body` grid with a panel column of `clamp(340px, 28vw, 400px)` at 45rem+, `.gb-browser`, `.gb-viewport` (`overflow-y: auto`, `overscroll-behavior: contain`, `min-width: 0`), `.gb-panel-dock` (own vertical scroll, left border)
    - Add the Narrow_Layout rules below 45rem: one column, dock as bottom sheet (`max-height: 60dvh`, `[data-expanded='false']` hides `.gb-panel`), `.gb-sheet-toggle` hidden at 45rem+
    - Delete the old `.gb-workspace` grid and the `.gb-sim` card border and padding; route every button, textarea and summary reset through `:where(.gb-sim)`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.6, 7.7, 7.8, 7.9, 7.11, 12.2, 12.4, 12.5, 12.7_
  - [x] 23.4 Align the stage to the viewport in `site/css/narrative.css`
    - Add `#scene-simulator.scene-stage { max-width: none; margin: 0; padding: 0; scroll-snap-align: start; scroll-margin-top: calc(-1 * var(--gb-space-5)); }` and `html { scroll-snap-type: y proximity; }`; keep `scroll-behavior: auto` under `prefers-reduced-motion: reduce`; keep the Brand_Mark z-index above the stage bar and never over a Fixture_Bar control
    - _Requirements: 7.13, 12.1, 12.7, NFR Accessibility 4_
  - [ ]* 23.5 Write property test for scroll reset on fixture change
    - **Property 12: Fixture change resets replica scroll**
    - **Validates: Requirements 7.12**
  - [x] 23.6 Write unit tests for the stage structure and sheet toggle
    - Extend `site/js/simulator.test.mjs`: stage children order (bar, browser, dock), three Fixture_Bar buttons with accessible names, `aria-expanded` flips on click and keyboard activation, focus stays on the Fixture_Bar after selection
    - _Requirements: 7.3, 7.10, 12.3, 12.6_

- [x] 24. Add the shared `helpers.chrome` utilities
  - [x] 24.1 Implement `helpers.chrome.inert(el)` and `helpers.chrome.icon(name)` in `site/js/simulator.js`
    - `inert` sets `type="button"` on buttons, adds a click handler that calls `preventDefault()` and does nothing else, and never sets `href`, form or action; `icon` returns an inline `<svg aria-hidden="true">` built with `createElementNS` from a small path table (search, home, bell, mail, user, play, share, heart, repost, reply, chart, globe, menu)
    - Pass `chrome` to each renderer inside `helpers`
    - _Requirements: 5.12, 5.13_
  - [x] 24.2 Write unit tests for `helpers.chrome`
    - Create `site/js/chrome.test.mjs`: `inert` buttons have no `href` and no form owner and a click leaves `location` unchanged and calls a stubbed `fetch` zero times; `icon` returns an `svg` with `aria-hidden="true"` and no `<image>` or `href`
    - _Requirements: 5.12, 5.13_

- [x] 25. Build the full Site_Chrome in each renderer
  - [x] 25.1 Extend `site/js/renderer-atlantic.js` and `site/css/renderer-atlantic.css`
    - Add `.gba-utility` (search, sign-in, subscribe), `.gba-masthead` with a primary section nav, `.gba-layout` article column plus `.gba-sidebar` related reading, `.gba-player` bottom bar, `.gba-footer` link columns and `.gba-consent` banner; use `chrome.inert`/`chrome.icon`, original wording, and register only article paragraphs in `texts`
    - Make the utility bar and masthead `position: sticky; top: 0` and the player `position: sticky; bottom: 0`; declare `container-type: inline-size` on the root, collapse to one column with `@container`, and never set `overflow` on the renderer root
    - _Requirements: 5.8, 5.11, 5.12, 5.13, 5.14, 5.15, 5.16_
  - [x] 25.2 Extend `site/js/renderer-x.js` and `site/css/renderer-x.css`
    - Add `.gbx-shell` three-column grid with `.gbx-rail` (home, search, notifications, messages, profile, post button), `.gbx-timeline`, `.gbx-aside` (search field, "what's happening" list), `.gbx-actions` engagement bar (reply, repost, like, share, view), sticky bottom `.gbx-signup` bar and `.gbx-footer-links`; rail collapses to icons and the aside hides under a container-width threshold; the rail is sticky; keep the `.gbx-reply` texts as the only registered containers
    - _Requirements: 5.9, 5.11, 5.12, 5.13, 5.14, 5.15, 5.16_
  - [x] 25.3 Extend `site/js/renderer-uber.js` and `site/css/renderer-uber.css`
    - Add a sticky dark `.gbu-topbar` with a primary nav list and sign-in/sign-up buttons, `.gbu-locale` selector button, `.gbu-breadcrumb`, `.gbu-toc` sidebar (still driving the pager), `.gbu-footer` link columns and `.gbu-cookie` banner, all in Spanish; register only the legal body page texts
    - _Requirements: 5.10, 5.11, 5.12, 5.13, 5.14, 5.15, 5.16_

- [x] 26. Rewrite and add tests for the stage and the chrome
  - [x] 26.1 Rewrite the old grid and container assertions in `site/site.test.mjs`
    - Remove the assertion from task 12.1 that `.gb-workspace` has a `360px` second column and any `max-width` container or `.gb-sim` card assertion; add Req 7 checks: `.gb-stage` has `height: 100vh` followed by `height: 100dvh`, no `max-width` other than `none`, and a panel column `clamp(340px, …, 400px)` whose min and max lie within 340-400; the Simulator Scene has a visually hidden `<h2>` and `#simulator-honesty` after `#simulator-root`
    - _Requirements: 7.1, 7.2, 7.6, 9.3, 11.11_
  - [x] 26.2 Add chrome-presence tests to the three `renderer-*.test.mjs` files
    - Assert every Site_Chrome class listed in Req 5.8, 5.9 and 5.10 exists in each renderer's output; assert the sticky rules exist in each renderer CSS; assert Property 14: every `texts` node lies inside the main-content region and none inside chrome
    - _Requirements: 5.8, 5.9, 5.10, 5.15, 5.16, 11.9_
  - [x] 26.3 Add inertness and asset-scan tests to the three `renderer-*.test.mjs` files
    - Assert no chrome element has `href`, `src` or a form owner; clicking each chrome control leaves `location` unchanged and calls a stubbed `fetch` zero times; each renderer JS and CSS file contains no `<img`, `url(`, `@font-face`, `fetch(`, `XMLHttpRequest` or remote host string
    - _Requirements: 5.5, 5.6, 5.12, 5.13, 11.10_
  - [x] 26.4 Write the CSS specificity guard test
    - Create `site/css-specificity.test.mjs`: scan `simulator.css` and the three renderer CSS files and fail on any `.gb-sim button`, `.gb-sim textarea` or `.gb-sim summary` selector that is not wrapped in `:where()`
    - _Requirements: 11.4, 11.10_
  - [ ]* 26.5 Write property test for Site_Chrome completeness and inertness
    - **Property 13: Site_Chrome is complete and inert for every Lab_Fixture**
    - **Validates: Requirements 5.8, 5.9, 5.10, 5.12, 5.13, 5.14, 11.9, 11.10**
  - [ ]* 26.6 Write property test for main-content-only highlight targets
    - **Property 14: Highlight targets are main-content only**
    - **Validates: Requirements 5.16, 4.1**

- [ ] 27. Checkpoint — stage, chrome and tests review
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 28. Extend `scripts/render-check-site.mjs` with the geometry assertions
  - [x] 28.1 Add stage, panel and Brand_Mark geometry checks
    - At 1440x900, 1024x768, 390x844 and 320x640, for each of the three fixtures, after aligning the Simulator Scene: assert Property 10 (stage height equals `innerHeight`, stage width equals `clientWidth`; at 45rem+ the dock is 340-400px wide and `.gb-browser` width equals `clientWidth` minus dock width within 1px; below 45rem the browser is full width and the dock sits below it)
    - Assert Property 11 (the Brand_Mark rect does not intersect the viewport content rect, the dock or any `.gb-selector-option`; `.gb-stage-bar` is at most 3.5rem tall at 45rem+); replace the old 360px panel-width assertion from task 20.1 with these checks
    - Assert the sheet toggle exists at 390 and 320 and its `aria-expanded` flips on click
    - _Requirements: 7.1, 7.2, 7.6, 7.7, 7.9, 7.10, 11.12, 12.1, 12.4, 12.7_
  - [x] 28.2 Add scroll, chrome and overflow checks
    - Assert `.gb-viewport` `scrollHeight > clientHeight` per fixture, that setting `scrollTop = 200` leaves `window.scrollY` unchanged, and that selecting another fixture returns `scrollTop` to 0
    - Assert each fixture's Site_Chrome selectors from Req 5.8-5.10 match non-zero-size elements, sticky bars keep their `top` after `scrollTop = 400`, and `documentElement.scrollWidth` and the viewport `scrollWidth` do not exceed `clientWidth` at 320x640
    - _Requirements: 5.14, 5.15, 7.4, 7.5, 7.11, 7.12, 11.13_

- [x] 29. Run the render check and read the screenshots
  - [x] 29.1 Run the extended render check
    - Run `npm run render-check` (or the site script); fix any failing rule in the implementation, not the check, and re-run until it passes
  - [x] 29.2 Read the screenshots and write the render report
    - Open and read the screenshots at 1440x900, 1024x768, 390x844 and 320x640 for all three fixtures, checking for clipped text, overlaps with the Brand_Mark, empty regions and an unreadable panel; fix defects and re-run
    - Save the findings at `.kiro/specs/landing-realistic-lab/render-report.md`, in the style of `.kiro/specs/panel-stacked-carousels/render-report.md`

- [x] 32. Add the Fixture_Text_Registry
  - [x] 32.1 Create `api/fixture-registry.mjs`
    - Export `FIXTURE_IDS = ['atlantic', 'x', 'uber']` and `registryEntry(fixtureId)` (using `Object.hasOwn`, returning `undefined` for unknown ids)
    - Each entry holds the server-chosen `mode` (`noticia`, `tweet`, `terminos`), the `pages` array (`{ page, text }`) and `text`, the exact join with `'\n'` of the matching Lab_Fixture's `pages[].text` (or `posts[].text` in `index` order for the X_Fixture) from `site/js/fixtures.js`
    - Add no `package.json` dependency and do not import from `site/`
    - _Requirements: 13.1, 14.1, 14.2, 14.3, 18.7_
  - [x] 32.2 Write `api/fixture-registry.test.mjs`
    - Load `site/js/fixtures.js` in the `node:vm` sandbox pattern used by `site/js/fixtures.test.mjs`, compute each fixture's joined text the way `live.js` `registryText()` will, and assert strict equality with `registryEntry(fixtureId).text` for `atlantic`, `x` and `uber`; assert unknown ids return `undefined`; assert each `mode` is one of the three expected values
    - _Requirements: 19.6_

- [x] 33. Build the Demo_Endpoint `api/analyze.mjs`
  - [x] 33.1 Implement the handler core
    - Create `api/analyze.mjs` with `export default async function handler(req, res, analyze = askDeepSeek)`; import `Problem`, `validateInput`, `verifyOutput`, `askDeepSeek` unmodified from `server/analysis.mjs`
    - Build `input` field by field from the registry entry plus the re-validated `question`/`context` strings; never read `model`, `prompt`, `system`, `temperature`, `maxTokens`, `apiKey` or any other client field; call `validateInput`, then `verifyOutput(await analyze(input, AbortSignal.timeout(85000)), input)`; reply with `Content-Type: application/json` and `Cache-Control: no-store`
    - Wrap everything in one `try/catch` that replies `{ error }` with a `Problem`'s own status and message, or 500 with the fixed message "The analysis could not be completed."; never include `stack`, `cause`, the request body or document text
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.9, 13.11, 14.10_
  - [x] 33.2 Implement the safeguards
    - Method check first (405 with `Allow: POST`); Origin check against the deployed origin (from `VERCEL_URL`), `http://127.0.0.1:3000`, `http://localhost:3000` and optional `DEMO_ALLOWED_ORIGIN` (403, and set `Access-Control-Allow-Origin` only to a matched origin, never `*`); Fixture_Id allow-list and strict text equality with `registryEntry(...).text` (400, before any model call); byte-counting body reader that throws a 413 `Problem` past 64 KiB before `JSON.parse`
    - In-memory per-IP limit of 10 requests per 10 minutes (429 with `Retry-After`) and a daily cap from `DEMO_DAILY_LIMIT` (default 300, 429 with "The demo limit has been reached for today"), both documented in code comments as best-effort and per-instance; missing `DEEPSEEK_API_KEY` returns 503 "The live demo is not configured." after the registry check
    - Contain no `console.*` call that touches `input`, `body` or fixture text, and never put the key in any response or header
    - _Requirements: 13.6, 13.10, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10, 14.11_
  - [x] 33.3 Write `api/analyze.test.mjs`
    - Use fake `req`/`res` objects and an injected fake `analyze` so no test touches the network; cover: allowed fixture with exact registry text (spy called once with registry-derived `mode`/`pages`); unknown Fixture_Id (400, spy not called); text differing by one character (400, not called); body over 64 KiB (413, not called); `GET`/`PUT` (405 with `Allow: POST`); foreign Origin (403, no echoed `Access-Control-Allow-Origin`); 11th request from one IP within the window (429 with `Retry-After`); daily cap exceeded via `DEMO_DAILY_LIMIT=1` (429); missing key (503 generic message); `analyze` rejecting with a plain `Error` (500, body has only `error`, no `stack`); extra `model`/`prompt`/`apiKey` fields never reach `analyze`'s input
    - Across every case assert the response body and headers contain neither a fake `DEEPSEEK_API_KEY` value nor any fixture document text, and that every failure body is exactly `{ error: <string> }`
    - _Requirements: 13.9, 13.11, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10, 19.4, 19.5_
  - [ ]* 33.4 Write property tests for the Demo_Endpoint
    - **Property 15: The DeepSeek API key is never present in `site/` or in a Demo_Endpoint response**
    - **Validates: Requirements 13.6, 14.10, 19.5, 19.7**
    - **Property 16: The Demo_Endpoint's Fixture_Id and text allow-list is enforced before any model call**
    - **Validates: Requirements 14.1, 14.2, 14.3, 19.4**
    - Hand-rolled seeded loops of at least 100 iterations (random Fixture_Ids, one-character text mutations, extra fields, random fake key), following `context.property.test.mjs`

- [x] 34. Build the live client `site/js/live.js`
  - [x] 34.1 Implement `site/js/live.js`
    - Classic script exposing `window.Gabriel.live = { isFileProtocol, registryText, reverify, fetchLive, classify }`; map site fixture ids to endpoint ids (`atlantic`, `x-post` to `x`, `uber-terms` to `uber`); `registryText` joins `pages`/`posts` text with `'\n'`
    - `fetchLive` POSTs to same-origin `/api/analyze` with a body of only `fixtureId`, `text` and, for questions, `question`/`context`; uses an `AbortController` with a 90-second timeout and rejects with `{ kind: 'timeout' }` or `{ kind: 'network' }`
    - `reverify` runs `quote-verifier.js` over every evidence quotation of every returned Finding, keeps a Finding only if all its quotations verify, and records every attempt (with reason) in a Verification_Log labelled `live`
    - `classify` returns `{ kind: 'live', ... }` for a valid 200 and `{ kind: 'fallback', reason }` for 429 (with the endpoint's message), 503, other non-2xx, network error, timeout and malformed bodies; add no storage, cookie, analytics or third-party request
    - _Requirements: 13.1, 13.5, 13.7, 13.8, 15.1, 15.2, 15.3, 15.7, 15.8, 15.9, 16.6, 19.3_
  - [x] 34.2 Write `site/js/live.test.mjs` with a stubbed `fetch`
    - Cover: live success where one Finding has an altered quotation (it is omitted and logged as rejected, the valid one is kept, log labelled `live`); 429 (endpoint message, fallback); 503 (not-configured message, fallback); rejected fetch (unavailable message, fallback); timeout past 90 seconds using fake timers; `file://` protocol (`fetch` never called, fallback with an explanatory message); malformed 200 body (fallback)
    - Assert the request goes to `/api/analyze` with method `POST` and a body whose keys are a subset of `fixtureId`, `text`, `question`, `context`
    - _Requirements: 15.1, 15.2, 15.3, 15.7, 15.9, 19.2, 19.3_
  - [ ]* 34.3 Write property tests for live results
    - **Property 17: Only quotations verified against the Lab_Fixture's own text are ever shown for a Live_Result**
    - **Validates: Requirements 13.7, 13.8, 15.7, 4.9**
    - **Property 18: A result is labelled as a Prepared_Example whenever and only whenever it did not come from a successful Live_Result**
    - **Validates: Requirements 15.4, 15.5, 13.8**

- [x] 35. Integrate live analysis into the Simulator
  - [x] 35.1 Update `site/js/simulator.js`
    - Add pure `advanceWithResult(state, result, source)` (`'live'` or `'prepared'`) that performs the final `ready` transition and sets `resultSource`; keep `advance()` and the three-phase loading sequence unchanged
    - Make the Start analysis button (`#analyze`) run the three loading phases and then call `G.live.fetchLive`/`classify` (skipping straight to `runAnalysis` on `file://`); on `kind: 'live'` show the re-verified Findings and the `live` Verification_Log; on any fallback show the friendly message and the Prepared_Examples with the label "Prepared example, not a live analysis" (never shown for live results); pressing Start analysis again retries live
    - Make Ask go live the same way (send `question` and conversation `context`, tag the turn `live`/`prepared`), falling back to `matchQuestion` with the same label on any failure
    - Leave `getUnits`, `findUnit`, `quoteInfo`, `matchQuestion` logic and every Site_Renderer untouched; add no network call outside `live.js`
    - _Requirements: 4.9, 13.1, 13.4, 13.5, 13.7, 13.8, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.9_
  - [x] 35.2 Wire `live.js` into `site/index.html`
    - Add `<script defer src="js/live.js">` after `quote-verifier.js` and `simulator.js` and before `app.js`; update `site/js/app.js` only if it must pass handles to `live.js`
    - _Requirements: 13.1, 15.8_
  - [x] 35.3 Extend `site/js/simulator.test.mjs`
    - Cover: `advanceWithResult` tagging; Start analysis with a stubbed live success shows the `live` label and no prepared label; each failure kind shows the matching message plus the prepared label and Prepared_Examples; retry after fallback calls `fetch` again; Ask uses live then falls back; the source scan (no storage, console, cookie or network call outside `live.js`) still passes
    - _Requirements: 13.4, 15.4, 15.5, 15.6, 19.2_

- [x] 36. Rebuild the Mock_Panel as the Panel_Mirror
  - [x] 36.1 Rewrite the markup and logic in `site/js/panel.js`
    - First read `src/panel.html`, `src/panel.css`, `src/panel.js` and `src/sections.js` in full (read only, never import or fetch them) and mirror them by hand: header (`#source`, `#analysis`/`#analyze`, `#info`), loading dialog (`#loading`, `.composition`, `.orbit`, `#phase`, `#phrase`, Gabriel PNG), friendly message (`#friendly`, `#friendly-text`, `#analyze-anyway`, kept hidden), `#status`, `#results`/`#empty-findings`, the three carousels (`#carousel-fallacies`, `#carousel-biases`, `#carousel-other` with the same `label-`, `count-`, `more-`, `position-`, `position-text-`, `prev-`, `next-`, `slide-` ids, ARIA wiring and SVG glyphs), `#carousel-live`, conversation (`#chat`, `#turns-region`, `#turns`, `#ask`, `#question`, `#send`) and the upload area (`#pick`, `#file`, non-functional: shows "The simulator analyzes only the three simulated pages." in `#info` and never opens a file picker)
    - Keep the real class names (`carousel`, `is-expanded`, `carousel-head`, `carousel-label`, `glyph`, `carousel-count`, `carousel-more`, `carousel-position`, `carousel-card`, `carousel-arrow`, `slide`, `expanded-scroll`, `card-head`, `cat`, `detail`, `empty-note`, `evidence`, `quote-link`, `suggestion`, `show-more`, `sr-only`, `primary`), the same `SECTION_DISPLAY`, `sectionKeyFor`, `partitionFindings`, `carouselReducer` semantics, and collapse-on-move; keep `renderQuote` rules (no "Show passage on page" unless `match === 'unique'`)
    - Append the Verification_Log and the "Prepared example, not a live analysis" label after `#chat`, each wrapped in `data-site-addition="true"` with the comment `<!-- site-only addition: not part of the mirrored extension panel -->`; add the header comment naming the mirrored `src/` files; use `textContent` only, no `innerHTML`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 17.10_
  - [x] 36.2 Create `site/css/panel-mirror.css` and link it
    - Adapt the panel-region rules of `src/panel.css` (carousels, cards, arrows, Show more, loading composition and orbit, chat, upload footer, hover, focus-visible, disabled, `.is-expanded`, loading and error states) under `.gb-panel`, re-pointing the extension's custom properties at the existing `--gb-*` tokens with matching values; do not copy `html, body { height; overflow }`; give `.gb-panel` `height: 100%; overflow-y: auto; display: flex; flex-direction: column`; route any `button`/`textarea`/`summary` reset through `:where(.gb-sim)`; no web font, no remote `url()`
    - Add `<link rel="stylesheet" href="css/panel-mirror.css">` to `site/index.html` after `simulator.css`
    - _Requirements: 17.2, 17.3, 17.4, 10.3, 10.4_
  - [x] 36.3 Update `site/js/simulator.js` `buildPanel()` and the stage CSS
    - Make `buildPanel()` assemble the Panel_Mirror (calling `P.renderCarousels`, the loading dialog, status, conversation and upload area) and keep the sheet toggle and `aria-controls="gb-panel"` working; remove the now-obsolete card rules from `site/css/simulator.css` (`.gb-carousel*`, `.gb-slide`, `.gb-empty-note` and related) in favor of `panel-mirror.css`, and confirm the dock still scrolls on its own, the panel column stays `clamp(340px, 28vw, 400px)` and the stage geometry from Requirement 7 is unchanged
    - _Requirements: 6.1, 6.5, 7.6, 7.8, 7.9, 17.1, 17.2_
  - [x] 36.4 Write `site/js/panel.parity.test.mjs`
    - Read `src/panel.html` as text only with `node:fs` (no `import`, no execution), extract the ordered carousel keys, the section label texts and the button texts (Start analysis, Show more, Ask), and assert the rendered Panel_Mirror contains the same ordered keys and labels and an element for every id and class listed in Requirement 17 criteria 1 and 2; assert the upload control never opens a picker; assert site-only additions carry `data-site-addition`; assert `panel.js` and `panel-mirror.css` contain no `src/` or `server/` import, fetch or URL
    - _Requirements: 17.1, 17.2, 17.6, 17.8, 17.10, 19.8_
  - [x] 36.5 Update existing panel tests and guards
    - Adjust `site/js/panel.test.mjs`, the Mock_Panel order test from task 18.4, `site/site.test.mjs` and `site/css-specificity.test.mjs` for the new ids, classes and the added `panel-mirror.css` (specificity scan must cover it; asset scan must cover it); keep every previous assertion that still applies
    - _Requirements: 6.1, 6.5, 11.8, 17.2, 19.8_
  - [ ]* 36.6 Write property test for Panel_Mirror structure
    - **Property 19: The Panel_Mirror reproduces the real panel's carousel structure for every Finding set**
    - **Validates: Requirements 17.1, 17.2, 19.8**
    - 100+ random Finding lists (including empty sections), compared against the ids and labels parsed from `src/panel.html`

- [x] 37. Rewrite the disclosure wording for live analysis
  - [x] 37.1 Update `site/index.html`
    - Replace the "sends nothing" text in `#simulator-honesty` and the footer with: "These pages are simulations. Pressing Start analysis sends the text of the simulated page to a server that runs the analysis. Nothing else is collected."; keep the Closing Scene to one sentence, one button and no disclosure paragraph; keep the Trademark_Note; make no claim of detecting truth, lies or disinformation
    - _Requirements: 9.3, 16.1, 16.2, 16.3, 16.4, 16.5_
  - [x] 37.2 Update the docs wording
    - Replace the "sends nothing" sentences in `site/README.md`, `README.md`, `README.es.md` (Spanish equivalent) and `DEVELOPMENT.md` with the same disclosure; leave the existing no-truth-claim sentences untouched; update `site/README.md`'s fixture and QA sections to mention Prepared_Examples, the live path and the Panel_Mirror
    - _Requirements: 16.1, 16.2, 16.3, 16.5_
  - [x] 37.3 Update the tests for the disclosure
    - Extend `site/site.test.mjs`: `#simulator-honesty` and the footer contain the disclosure and no longer contain "sends nothing"; `#scene-run` still has one paragraph, one anchor and no extra disclosure; confirm `wording.test.mjs` passes unchanged over the new text in `site/`, `api/` and the docs (no disinformation or truth-detection claim)
    - _Requirements: 16.1, 16.4, 16.5, 19.9_

- [x] 38. Add deployment configuration and docs
  - [x] 38.1 Create `vercel.json` at the repository root
    - `{ "buildCommand": false, "outputDirectory": "site", "rewrites": [...] }` as designed, so `site/` is served as-is and `api/analyze.mjs` is picked up as a function; do not touch `build.mjs`
    - _Requirements: 18.1, 10.8_
  - [x] 38.2 Update `.env.example`
    - Append `DEMO_DAILY_LIMIT=300`; keep `DEEPSEEK_API_KEY=` empty and `DEEPSEEK_MODEL=deepseek-flash`; never write a real key into any tracked file
    - _Requirements: 18.2, 18.5_
  - [x] 38.3 Add a DEPLOYMENT section to `DEVELOPMENT.md`
    - Document: the variables `DEEPSEEK_API_KEY` (required), `DEEPSEEK_MODEL` and `DEMO_DAILY_LIMIT`; setting the key with `vercel env add DEEPSEEK_API_KEY` (Production and Preview) or Project Settings, with a "never commit this key" note; running locally with `vercel dev` (reads the git-ignored `.env`) while `npm start` keeps serving the extension's own server; the DeepSeek platform-level spend limit as the real hard cap behind the best-effort in-memory limits; the pairing of `api/fixture-registry.mjs` with `site/js/fixtures.js`; the "Keeping the Panel_Mirror in sync" subsection pointing at `src/panel.html`, `src/panel.css`, `src/panel.js`, `src/sections.js` and the parity test
    - _Requirements: 17.9, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7_

- [x] 39. Add the deployment and boundary checks
  - [x] 39.1 Write `site/deploy.test.mjs` (or `deploy.test.mjs` at the root)
    - Assert `vercel.json` parses as JSON with `outputDirectory: "site"`; `.env.example` names `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` and `DEMO_DAILY_LIMIT` and holds no key value; `package.json` `dependencies` and `devDependencies` equal a fixed snapshot list (no new dependency); `build.mjs` input and output paths do not include `site/` or `api/`
    - _Requirements: 10.8, 18.1, 18.5, 19.10_
  - [x] 39.2 Extend the boundary and secret scans
    - Confirm `site/boundary.test.mjs` still passes over `live.js`, `panel.js` and `panel-mirror.css`; add an assertion that the string `DEEPSEEK_API_KEY` and any `sk-` style key pattern appear in no file under `site/`, and that `api/` files do not import from `src/`
    - _Requirements: 10.6, 13.6, 19.7_

- [x] 40. Run a real end-to-end live check
  - [x] 40.1 Write `scripts/live-check.mjs`
    - Load `.env` (never print or log the key), exit with a clear "no DEEPSEEK_API_KEY available, live check skipped" message when it is absent, and otherwise call the real `api/analyze.mjs` handler (the same code `vercel dev` runs) with fake `req`/`res` for each of `atlantic`, `x` and `uber`, then a question for one fixture; run `reverify`-equivalent quote verification on the output and print per fixture: status, Finding count, how many quotations verified or were rejected, and elapsed time, with no document text and no key in the output
    - _Requirements: 13.1, 13.4, 13.5, 13.7, 15.8_
  - [x] 40.2 Run it and record the results honestly
    - Run `node scripts/live-check.mjs`; write the outcome to `.kiro/specs/landing-realistic-lab/live-check-report.md` (date, which fixtures returned live Findings, counts, failures, or the statement that no key was available and nothing was run); do not claim live behavior that was not observed; if `vercel dev` is not available say so and state that the handler was exercised directly instead
    - _Requirements: 13.1, 15.8_

- [ ] 41. Re-run the render check after the Panel_Mirror and live changes
  - [x] 41.1 Run `npm run render-check` (and the site script), fixing implementation defects rather than the check, until it passes
    - _Requirements: 7.1, 7.9, 11.12, 11.13, 17.2_
  - [ ] 41.2 Read the new screenshots and update the render report
    - Read the screenshots at 1440x900, 1024x768, 390x844 and 320x640 for all three fixtures, comparing the Mock_Panel with the real extension panel (header, loading, three carousels, conversation, upload area); fix defects, re-run, and append an "Panel_Mirror and live labels" section to `.kiro/specs/landing-realistic-lab/render-report.md`
    - _Requirements: 17.2, 17.3, 11.12_

- [ ] 42. Checkpoint — live analysis, Panel_Mirror and deployment review
  - Run `npm test` from the repository root and confirm zero failures
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 30. Run the impeccable detector once
  - From the parent `Hackathon KIROWEEN/` directory, run `.kiro/skills/impeccable/scripts/impeccable detect --json --changed` (or pass the explicit list of changed `site/` files if no git change set is available) over the finished Landing_Page files
  - Inspect findings by hand; fix mechanical issues directly; record any intentional exception with its reasoning in the render report from task 29.2

- [ ] 31. Final checkpoint
  - Run `npm test` from the repository root a final time and confirm zero failures
  - Remind the user how to open the page: open `site/index.html` directly in a browser (double-click or File > Open), no build step or server required
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 11.1_

## Notes

- Every test task in tasks 1-22 is required and was kept as is; in the new tasks, property tests (23.5, 26.5, 26.6) are optional and marked with `*`, while unit and render-check tasks are required.
- Former tasks 20.2, 21 and 22 were pending and are now tasks 29, 30 and 31, placed after the full-viewport work. Task 20.1 stays completed; its 360px panel-width assertion is replaced in task 28.1.
- Tasks that edit the same file are kept in separate waves below to avoid merge conflicts within a single file.
- Tasks 32-42 cover Requirements 13-19 (live analysis, Demo_Endpoint, Panel_Mirror, disclosure, deployment). They are numbered after the existing tasks but sit before tasks 30 and 31 so the detector run and the final checkpoint stay last; no existing task's status or text was changed.
- Task 40 needs a real `DEEPSEEK_API_KEY` in `.env`; if none is present the report must say the live check was not run.
- Assumptions to confirm on review: the amount/negation/altered/ambiguous Finding properties may land on any of the three Lab_Fixtures; this plan places amount+negation on the Atlantic_Fixture and altered+ambiguous on the Uber_Fixture per the design's realism note, but the authoring task (4.1) and its test (4.2) check only the aggregate across all three.
- The X_Fixture's fictional-handle guard (task 4.2) uses a small, documented denylist rather than an exhaustive check; this is a deliberate, scoped test per the design's testing strategy.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "4.1"] },
    { "id": 1, "tasks": ["2", "4.2", "4.3", "4.4"] },
    { "id": 2, "tasks": ["6.1", "7.1", "8.1"] },
    { "id": 3, "tasks": ["6.2", "7.2", "8.2", "11.1"] },
    { "id": 4, "tasks": ["10", "11.2"] },
    { "id": 5, "tasks": ["10.1", "11.3", "12"] },
    { "id": 6, "tasks": ["11.4", "11.5", "12.1"] },
    { "id": 7, "tasks": ["14", "15", "16"] },
    { "id": 8, "tasks": ["14.1", "15.1", "16.1", "18.1", "18.2", "18.3", "18.4", "18.5"] },
    { "id": 9, "tasks": ["20.1"] },
    { "id": 10, "tasks": ["23.1", "23.3", "23.4", "24.1"] },
    { "id": 11, "tasks": ["23.2", "25.1", "25.2", "25.3"] },
    { "id": 12, "tasks": ["23.5", "24.2", "26.1", "26.2", "26.4"] },
    { "id": 13, "tasks": ["23.6", "26.3", "26.5", "28.1"] },
    { "id": 14, "tasks": ["26.6", "28.2"] },
    { "id": 15, "tasks": ["29.1"] },
    { "id": 16, "tasks": ["29.2"] },
    { "id": 17, "tasks": ["32.1", "36.1", "36.2", "38.1", "38.2"] },
    { "id": 18, "tasks": ["32.2", "33.1", "34.1", "36.3", "36.4"] },
    { "id": 19, "tasks": ["33.2", "34.2", "35.1", "36.5", "36.6"] },
    { "id": 20, "tasks": ["33.3", "33.4", "34.3", "35.2", "35.3", "37.2"] },
    { "id": 21, "tasks": ["37.1", "38.3"] },
    { "id": 22, "tasks": ["37.3", "39.1", "39.2"] },
    { "id": 23, "tasks": ["40.1"] },
    { "id": 24, "tasks": ["40.2"] },
    { "id": 25, "tasks": ["41.1"] },
    { "id": 26, "tasks": ["41.2"] }
  ]
}
```
