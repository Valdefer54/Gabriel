# Implementation Plan: Panel Stacked Carousels

## Overview

Replace the tabbed findings area of the Gabriel side panel with three stacked, always-visible carousel cards (Possible fallacies, Possible biases, Other points) and restyle the panel under an Operate-mode design system. The work is JavaScript, HTML and CSS with no new dependency. Order: markup, styles, `panel.js`, tests, rendering check, final checkpoint. Every test task is required. `src/cache.js`, `src/background.js`, `src/extract.js`, `src/context.js`, `src/manifest.json` and `server/` stay unchanged.

Run commands from `/home/valdefer/Documents/Hackathon KIROWEEN/extension`. Do not run `npm run build` inside `dist/`.

## Tasks

- [x] 1. Markup and display metadata
  - [x] 1.1 Rewrite the findings markup in `src/panel.html`
    - Remove `#sections-tabs`, the three `role="tab"` buttons, the three `role="tabpanel"` wrappers, the `.carousel-controls` rows and the "Reading notes" heading
    - Keep `#results` with `#empty-findings` (same text, hidden at start), add `#carousels` holding three `<section class="carousel" role="group" aria-roledescription="carousel">` blocks in the order fallacies, biases, other, as specified in `design.md`
    - In each block add the label row (`h2.carousel-label` with an authored 16 by 16 SVG glyph, the label text and `#count-<key>`), `#more-<key>` (hidden, `aria-expanded="false"`, `aria-controls="slide-<key>"`), `#position-<key>` (`aria-hidden="true"`), `#position-text-<key>` (`sr-only`), and the card with `#prev-<key>`, `#slide-<key>`, `#next-<key>`
    - Give each arrow an `aria-label` such as "Previous finding in Possible fallacies" and an inline SVG chevron with `aria-hidden="true"`, no Unicode arrow characters
    - Keep `#carousel-live` as a polite, atomic `sr-only` status region; keep `#chat`, `#turns-region`, `#turns`, `#ask`, `#question`, `#send`, the loading dialog, `#friendly`, `#analysis` and the footer as they are
    - Replace the id-scheme comment with the new scheme
    - Confirm every id listed in Requirement 7.6 still exists
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.9, 2.1, 2.3, 2.4, 2.5, 2.11, 3.3, 6.1, 6.2, 7.1, 7.6, 9.3, 9.4, 9.5, 9.7_

  - [x] 1.2 Add `SECTION_DISPLAY` to `src/sections.js`
    - Export the three-entry list (`name`, `key`, `label`, `emptyNote`) in the order Fallacies, Biases, Other points
    - Leave `SECTIONS`, `sectionFor`, `partitionFindings`, `firstNonEmptySection`, `carouselReducer`, `collapsedText` and `conversationRegionState` unchanged
    - _Requirements: 1.6, 1.7, 1.8, 1.9, 3.1_

  - [x] 1.3 Write unit tests for the display metadata in `sections.display.test.mjs`
    - Assert `SECTION_DISPLAY` names each Section once and equals `SECTIONS` as a set
    - Assert the order is Fallacies, Biases, Other points and `SECTIONS` still equals `['Biases', 'Fallacies', 'Other points']`
    - Assert the labels are "Possible fallacies", "Possible biases", "Other points" and contain none of the words fact-check, true, false, verified, misinformation, disinformation
    - Assert every `key` is one of `fallacies`, `biases`, `other` and matches the ids in `src/panel.html`
    - _Requirements: 1.6, 1.7, 1.8, 1.9, 10.2_

- [x] 2. Styles and design system
  - [x] 2.1 Add the Design_System and component styles to `src/panel.css`
    - Start the file with a comment documenting color tokens (including new `--line-strong:#7a889b` and `--surface:#ffffff`), the type scale (12, 14, 16, 22, plus the existing 36), the 4 px spacing scale, radii, elevation, focus ring and state styles, as written in the "Design System" section of `design.md`
    - Add the tokens to `:root` and keep the existing palette values
    - Remove the tab styles (`[role=tablist]`, `[role=tab]`, `[role=tabpanel]` rules) and the `.carousel-controls` styles; remove tab and tabpanel names from the reduced-motion rule and the focus-visible rule
    - Add `.carousel-label`, `.carousel-count`, `.carousel-position`, `.carousel-more`, `.carousel-card` (white surface, 1 px `--line` border, 8 px radius, soft offset-and-blur shadow, three-column grid `44px 1fr 44px`), `.carousel-arrow` (44 by 44, centered, default, hover, active, focus-visible, disabled), `.card-head`, `.detail` clamp driven by `--detail-lines`, `.empty-note`, and hide `.evidence` and `.suggestion` unless the carousel has `is-expanded`
    - Style `#source` at 22 px with a two-line clamp and balanced wrapping while `#results` is visible, and keep the 36 px state title otherwise
    - Add the textarea border `--line-strong`, `::selection`, `caret-color` and `accent-color`
    - Use no one-sided colored border, gradient text, hard offset shadow or glass blur on the carousel parts
    - _Requirements: 2.2, 2.4, 4.1, 4.2, 4.3, 5.5, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 9.1, 9.2_

  - [x] 2.2 Add layout, expanded-state and fit rules to `src/panel.css`
    - Build `#carousels` as a one-column grid with three rows of height `var(--row-h)`, 8 px row gap, and `.carousel:nth-child` row placement
    - Add `.carousel.is-expanded` spanning `grid-row: 1 / 4`, with the `--paper` ground, `--shadow-expanded`, a card that fills the remaining height, and `.slide.expanded-scroll` as the only `overflow-y:auto` in the carousel area
    - Define `--card-h: clamp(92px, calc((100dvh - var(--k)) / 3), 128px)` with `--k: 324px` below 660 px of height and `--k: 358px` from 660 px; set `--detail-lines` to 2 and 3 for the same bands
    - Show the "Your question" label visibly from 660 px of height and with the `sr-only` clip rules below that; set the textarea height to 44 px (short) and 56 px (tall) with `resize:none`
    - Keep the fit rules inside `@media (min-width:360px) and (min-height:600px)`; keep `html, body` locked to `100dvh` with `overflow:hidden` only there
    - Add the turns rules: `#turns-region.scrolls { min-height:96px }`, the card height `92px` while turns exist, and the page-scroll release `:root:has(#turns-region.scrolls) body { height:auto; min-height:100dvh; overflow:visible }` for heights below 700 px
    - Keep `overflow:auto` and `max-height` only on `#turns-region.scrolls` and `.slide.expanded-scroll`
    - Cover the new transitions in the `prefers-reduced-motion: reduce` block
    - Add `scrollbar-color` and `scrollbar-width:thin` to the two scroll regions
    - _Requirements: 2.14, 3.2, 4.7, 4.8, 4.9, 5.1, 5.2, 5.3, 5.4, 5.6, 5.7, 5.8, 5.10, 6.3, 8.10_

  - [x] 2.3 Update `panel-text.test.mjs` for the new structure
    - Keep the DeepSeek notice, `<small>`, `scrollTop`, manifest, server-category and empty-text tests, and keep the overflow and `max-height` allow-list test with the two allowed selectors
    - Add static checks of `src/panel.html`: no `role="tablist"`, `role="tab"` or `role="tabpanel"`; the three keys in Display_Order; the ids `carousel-`, `prev-`, `next-`, `more-`, `position-`, `position-text-`, `slide-`, `label-` and `count-` for each key; each arrow button has an `aria-label` and an `svg` with `aria-hidden="true"` and no character from the Unicode arrows block; each carousel has `role="group"` and `aria-roledescription="carousel"`; the Conversation markup order (heading, turns region, label, textarea, `#send`)
    - Add static checks of `src/panel.css`: first comment contains "Design system" and the token names; `.carousel-arrow` declares 44 px width and height; the clamp for `--card-h` uses 92px and 128px; no `border-left` or `border-right` on `.carousel-card`, `.carousel-label` or `.slide`; no `background-clip:text`; every `box-shadow` value has a non-zero blur; the fit rules sit inside the `min-width:360px` and `min-height:600px` media query; the reduced-motion block names `.carousel-arrow`
    - Check that no file under `src/` outside `panel.css` mentions the removed `sections-tabs` id and that `panel.js` no longer references `tab-` or `panel-` ids
    - _Requirements: 1.2, 2.3, 2.4, 2.11, 5.2, 5.8, 5.9, 5.10, 6.1, 8.1, 8.5, 8.6, 10.1, 10.4_

  - [x] 2.4 Write the contrast test in `panel.contrast.test.mjs`
    - Parse the color tokens from `src/panel.css`, compute WCAG relative-luminance ratios, and assert at least 4.5 for `--ink`, `--muted` and `--accent` on `--surface`, `--paper` and `--tint` (where used), white on `--accent`, and at least 3 for `--line-strong` on `--surface` and `--paper`
    - _Requirements: 8.2, 9.1, 9.2, 10.4_

- [x] 3. Panel rendering and wiring in `src/panel.js`
  - [x] 3.1 Render the stacked carousels
    - Import `SECTION_DISPLAY` and stop importing `firstNonEmptySection`; remove `selectSection`, the tab click and keydown handlers, `shownSection`, `setSelectedSection`, and every `tab-<key>` and `panel-<key>` reference
    - Rewrite `clearSlides()` to reset `slide-<key>`, `count-<key>`, position text and the toggle for each entry of `SECTION_DISPLAY`, collapse any expanded carousel and clear `inert`
    - Rewrite `findingCard()` to build `.card-head` (category span plus title, category omitted when absent), `.detail` (full text), the evidence `details` through `appendEvidence`, and the suggestion button; stop calling `addShowMore` for findings, keep it for `turnCard`
    - Rewrite `renderFindings()` as in `design.md`: zero findings shows `#empty-findings`, hides `#carousels`, clears and hides `#carousel-live`; otherwise render every card per Section in received order, the "Nothing flagged here" note for an empty Section, counts, and call `showSlides` for each Section
    - Rewrite `showSlides(name, announceChange)`: clamp the position, show exactly one card, set `hidden`, `aria-hidden` and `inert` on the rest, write `N / M` and `Finding N of M`, disable both arrows below two findings, announce `"<label>: Finding N of M"` when requested
    - Stop writing `firstNonEmptySection` into `viewState.selectedSection` after an analysis; keep `freshViewState()` and keep copying `selectedSection` when restoring
    - Restore each carousel at its clamped stored position in `restoreCached`
    - _Requirements: 1.1, 1.3, 1.4, 1.6, 2.5, 2.9, 2.10, 2.12, 2.15, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.1, 4.2, 7.2, 7.4_

  - [x] 3.2 Wire navigation, expansion and keyboard handling
    - Per `SECTION_DISPLAY` entry, wire click on `prev-<key>` and `next-<key>` to `moveFinding`, ArrowLeft and ArrowRight on either arrow (with `preventDefault`), click on `more-<key>` to `setExpanded`, and Escape on `carousel-<key>` while expanded to collapse and focus `more-<key>`
    - Implement `moveFinding(name, action)`: return below two findings, collapse an expanded carousel, apply `carouselReducer`, store the position in `viewState.positions` and call `setPosition`, then `showSlides(name, true)`; keep focus on the control used
    - Implement `setExpanded(name, on)`: collapse any other expanded carousel first, toggle `is-expanded`, update `aria-expanded` and the toggle text ("Show more" and "Show less"), set or clear `inert` and `aria-hidden` on the other two carousels, and call `refreshSlideScroll`
    - Change `refreshSlideScroll` so the Slide gets `expanded-scroll`, `tabindex="0"`, `role="region"` and an accessible name only while its carousel is expanded and `scrollHeight > clientHeight + 1`; keep the `details` toggle listener
    - Keep the suggested-question handler, `locate`, `appendEvidence`, `submit`, cache writes and `viewState.positions` saving as they are; do not store the expanded state
    - Confirm `panel.js` assigns `scrollTop` only on `#turns-region` and calls no scroll method
    - _Requirements: 2.6, 2.7, 2.8, 2.12, 2.13, 4.4, 4.5, 4.6, 4.8, 4.9, 4.10, 4.11, 4.12, 4.13, 4.14, 4.15, 5.9, 7.5, 9.6_

- [x] 4. Tests for the new structure
  - [x] 4.1 Create the shared fake-DOM harness `panel.harness.mjs`
    - Move `FakeElement` and `installGlobals` out of `panel.empty.test.mjs` and extend them: tree-aware `querySelector` and `querySelectorAll` for the class and attribute selectors `panel.js` uses, `classList.remove` and `contains`, `click()` and `key(name)` helpers that call registered listeners with a minimal event object (`key`, `preventDefault`), a focus spy, `inert`, `hidden` and `disabled` as plain properties
    - Build the elements named in `src/panel.html` by reading its id list, so a missing id fails the test; export `loadPanel(storage)`, `entryWith(findings, positions)`, `finding(category, title, detail)` and a seeded random generator that prints its seed on failure
    - The harness is not named `*.test.mjs`, so `node --test` does not run it directly; later tasks must not edit it
    - _Requirements: 10.2_

  - [x] 4.2 Update `panel.empty.test.mjs` to use the harness and the new ids
    - Replace `sections-tabs` with `carousels` and `panel-<key>` or `tab-biases-count` with `count-<key>`; keep the three scenarios (zero findings, one or more findings, transition between them) and assert `#empty-findings`, `#carousels`, `#chat` and `#carousel-live` as in the zero-findings requirement
    - _Requirements: 3.3, 3.4, 3.5, 10.1_

  - [x] 4.3 Write example tests in `panel.carousels.render.test.mjs`
    - Display_Order of the three label texts, the "Nothing flagged here" note with disabled arrows and hidden toggle for an empty Section, count text, restore from a Cache_Entry with positions, and `viewState.selectedSection` ignored on restore (old value stays valid)
    - Zero findings after non-zero clears carousel text, counts and expanded state
    - _Requirements: 1.1, 1.4, 2.15, 3.1, 3.2, 3.6, 7.4, 10.2_

  - [x] 4.4 Write property test for render fidelity in `panel.carousels.fidelity.property.test.mjs`
    - **Property 1: Render fidelity**
    - At least 100 iterations of random findings lists over the nine categories and "no category"; assert Display_Order, partition per Carousel in received order, sum equals input length, count text, exactly one visible Slide with the rest `hidden`, `aria-hidden` and `inert`, Empty_Carousel note and disabled arrows, disabled arrows for a single finding
    - Tag: `Feature: panel-stacked-carousels, Property 1: Render fidelity`
    - **Validates: Requirements 1.1, 1.3, 1.4, 1.6, 2.9, 2.10, 3.1, 3.2**

  - [x] 4.5 Write example tests in `panel.carousels.nav.test.mjs`
    - Click on next at the last finding wraps to the first and click on previous at the first wraps to the last; ArrowLeft and ArrowRight on an arrow button move the carousel and call `preventDefault`; no focus call targets another element; no timer advances a carousel
    - _Requirements: 2.6, 2.7, 2.8, 2.13, 10.2_

  - [x] 4.6 Write property test for navigation in `panel.carousels.navigation.property.test.mjs`
    - **Property 2: Navigation wrap-around and bounds**
    - At least 100 iterations of M from 1 to 6 and random sequences of clicks and arrow keys; assert the position stays within 1 and M, visible text "N / M", screen-reader text "Finding N of M", live region text "<label>: Finding N of M", and N next then N previous returns to the start
    - Tag: `Feature: panel-stacked-carousels, Property 2: Navigation wrap-around and bounds`
    - **Validates: Requirements 2.5, 2.6, 2.7, 2.12**

  - [x] 4.7 Write example tests in `panel.carousels.expand.test.mjs`
    - Toggle text and `aria-expanded`, the other two carousels `inert` and `aria-hidden`, Escape collapses and focuses the toggle, the suggested-question click fills `#question` and focuses it, the Cache_Entry written after moving a carousel contains no expanded field and keeps a valid `selectedSection`, "Show passage on page" appears inside the evidence `details` when the page has a `documentId`
    - _Requirements: 4.4, 4.6, 4.8, 4.10, 4.11, 4.13, 4.14, 7.4, 10.2_

  - [x] 4.8 Write property test for expansion in `panel.carousels.expansion.property.test.mjs`
    - **Property 4: Expansion exclusivity**
    - At least 100 iterations of random sequences of toggle, Escape and arrow actions across the three Carousels; assert at most one expanded, `inert` and `aria-hidden` on the other two while one is expanded, none inert and all toggles "Show more" when none is expanded, and an arrow move leaves the Carousel collapsed
    - Tag: `Feature: panel-stacked-carousels, Property 4: Expansion exclusivity`
    - **Validates: Requirements 4.4, 4.8, 4.10, 4.11, 4.12, 4.15**

  - [x] 4.9 Write property test for text fidelity in `panel.carousels.text.property.test.mjs`
    - **Property 3: Text fidelity**
    - At least 100 iterations of findings with arbitrary strings (digits, negations, quotes, punctuation, newlines, non-ASCII); assert the rendered head, detail and suggestion text equal the stored strings and the stored objects are unchanged after rendering, collapsing and expanding
    - Tag: `Feature: panel-stacked-carousels, Property 3: Text fidelity`
    - **Validates: Requirements 4.2**

  - [x] 4.10 Write property test for restore clamping in `panel.carousels.restore.property.test.mjs`
    - **Property 5: Restore clamps positions**
    - At least 100 iterations of random findings and random `viewState.positions` (integers of at least 1, including values above the length) and random valid `selectedSection`; assert each non-empty Carousel shows a position in range, equal to the stored value when in range and to its length otherwise, and `selectedSection` does not change which Carousels appear
    - Tag: `Feature: panel-stacked-carousels, Property 5: Restore clamps positions`
    - **Validates: Requirements 2.15, 7.4**

- [x] 5. Checkpoint - Ensure all tests pass
  - Run `npm test`; ensure all tests pass, ask the user if questions arise.

- [x] 6. Rendering check and detector
  - [x] 6.1 Add the rendering check script
    - Create `scripts/render-check.mjs` and a `render-check` entry in `package.json` (`"render-check": "node scripts/render-check.mjs"`); do not add it to the `test` script
    - Find a browser in this order: `CHROME_BIN`, `chromium`, `chromium-browser`, `google-chrome`, `google-chrome-stable`, then the newest `~/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell`; when none is found print "No browser available; rendering not verified" and exit 0
    - Write a harness page into the operating system temp directory only. Preferred route: link the real `src/panel.css` and `src/panel.js` by `file://` URL, define a stub `chrome` object (windows, tabs, scripting, `storage.session`) with a cached entry holding sample findings, and pass `--allow-file-access-from-files`. Fallback route: copy the markup of `src/panel.html` and fill sample cards statically, and state in the report which route ran
    - For 360 by 600, 360 by 710 and 420 by 700, run the browser with `--dump-dom` and an inline measuring script, and with `--screenshot`; report `scrollHeight` against `innerHeight`, `scrollWidth` against `innerWidth`, the height of each `.carousel-card` (between 92 and 128), the width and height of each arrow (at least 44 by 44), and the label order
    - Add extra cases: a long title, an empty Section, zero findings, and an expanded card with a long detail where the Slide scrolls and both arrows stay visible
    - Exit with a non-zero status when a measured rule fails
    - _Requirements: 2.2, 4.9, 5.1, 5.2, 10.6_

  - [x] 6.2 Run the rendering check and tune the layout
    - Run `npm run render-check`, inspect the PNG screenshots (read them as images), and compare them with the sketch: centered title, three labeled cards with arrows at the edges, Conversation below, no scrollbar
    - If the document overflows at 360 by 600, adjust `--k` or the title clamp in `src/panel.css` and rerun; change nothing else
    - Write the measured numbers, the route used and the browser version into `.kiro/specs/panel-stacked-carousels/render-report.md`; if no browser was available, write that plainly and keep the structural tests as the only evidence
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 9.1, 10.6_

  - [x] 6.3 Run the impeccable detector once and resolve findings
    - From `/home/valdefer/Documents/Hackathon KIROWEEN`, run `.kiro/skills/impeccable/scripts/impeccable detect --json --changed` once (without git history, pass `extension/src/panel.html`, `extension/src/panel.css` and `extension/src/panel.js`); do not install anything
    - Fix real defects in the panel files; record each intentional exception and the reason in `render-report.md`; if the launcher is unavailable, say so there and continue
    - Treat the result as evidence, not as proof of quality, and look again at the screenshots after any change
    - _Requirements: 8.6, 8.9, 10.7_

- [x] 7. Final checkpoint - Ensure all tests pass and the build works
  - Run `npm test` and `npm run build`; confirm `dist/panel.html`, `dist/panel.css` and `dist/panel.js` contain the carousel markup
  - Run `git status` and `git diff --stat` and confirm `src/cache.js`, `src/background.js`, `src/extract.js`, `src/context.js`, `src/manifest.json` and `server/` are unchanged
  - Remind the user to reload the extension from `dist/` in `chrome://extensions` after the build, and not to run the build inside `dist/`
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 7.3, 10.5, 10.8_

## Notes

- Every test task is required; none is marked optional.
- Property tests are hand-rolled loops of at least 100 iterations with a seeded generator, matching the existing tests. No library is added.
- CSS, real layout, focus movement and target size are covered by static checks and the rendering check, not by property tests.
- The harness `panel.harness.mjs` is complete after task 4.1; later test tasks add their own files.
- Assumptions to confirm on review: A6 (expanded card covers the stack and collapses on move), A7 (page scroll below 700 px of height once a turn exists), A9 (32 px minimum target for non-arrow controls).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "2.1", "4.1"] },
    { "id": 2, "tasks": ["2.2", "3.1"] },
    { "id": 3, "tasks": ["2.3", "2.4", "3.2"] },
    { "id": 4, "tasks": ["4.2", "4.3", "4.4", "4.5", "4.6", "4.7", "4.8", "4.9", "4.10", "6.1"] },
    { "id": 5, "tasks": ["6.2"] },
    { "id": 6, "tasks": ["6.3"] }
  ]
}
```
