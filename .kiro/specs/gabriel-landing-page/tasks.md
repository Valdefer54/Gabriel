# Implementation Plan: Gabriel Landing Page

## Overview

Build a static, dependency-free landing page in `site/` (JavaScript, classic `<script>` tags, one `window.Gabriel` namespace, no bundler, no `fetch`), so it opens from `file://`. The plan starts with the Quote_Verifier and the Fixtures, because the tests and the Simulator depend on them. It then adds the design tokens and page markup, the Narrative, the Simulator, and the documentation. Every step ends wired into `site/index.html`.

Project constraints that apply to every task:
- Do not modify `src/`, `server/`, `dist/`, `build.mjs` or `demo/index.html`.
- All site text, examples and documentation are in English. Evidence quotations keep their source language.
- Write no Fixture text or Visitor input to the console, cookies, local storage or session storage. Ship no credentials.
- New tests are `site/js/*.test.mjs` files so the existing `npm test` (`node --test`) discovers them without changing `package.json`.
- Record the license of any added font or other asset in `submission/THIRD-PARTY.md`. Prefer system fonts so no asset is needed.

## Tasks

- [x] 1. Create the site skeleton and the Quote_Verifier
  - [x] 1.1 Create `site/` structure and `site/js/quote-verifier.js`
    - Create `site/css/`, `site/js/` and a placeholder `site/index.html`.
    - Implement `window.Gabriel.quoteVerifier` with `normalize`, `containsQuote`, `countOccurrences` and `verify(quote, sourceText)` returning `{ result: 'verified' | 'rejected', reason? }`.
    - Port `normalized` and `containsQuote` from `server/analysis.mjs` (whitespace collapsing only; digits, punctuation, case, negation and language unchanged; reject matches that only extend a word or number at an edge). Read that file first and add a comment cross-referencing it. Do not edit it.
    - Use a classic script that works in a browser and in a `vm` sandbox, with no `import`/`export`.
    - _Requirements: 7.1, 7.2, 7.7, 17.1, 17.2_

  - [x] 1.2 Write property tests for the Quote_Verifier
    - Create `site/js/quote-verifier.test.mjs`. Load the script in a `node:vm` sandbox (`{ window: {} }`). Use a hand-rolled generator with at least 100 iterations per property and no new dependency.
    - **Property 1: Accepted quotations are contiguous substrings after whitespace collapsing**
    - **Property 2: Verification is idempotent**
    - **Property 3: Appending a digit can flip acceptance only when the text does not contain the extended string**
    - **Property 4: Verification result does not depend on incidental whitespace in the quotation**
    - Tag each test with `// Feature: gabriel-landing-page, Property N: ...`.
    - **Validates: Requirements 7.2, 7.8, 7.9, 7.10**

  - [x] 1.3 Write unit tests for Quote_Verifier edge cases
    - Cover an empty quote, a quote equal to the full text, a quote at the start or end of the text, accented and multi-byte characters, a quote spanning a newline, a negation change ("did" vs "did not"), an amount change ("48" vs "480") and a case change.
    - Compare behavior with `containsQuote` from `server/analysis.mjs` on the same inputs by importing it in the test only.
    - _Requirements: 7.1, 7.2, 10.2_

- [x] 2. Author the Fixtures
  - [x] 2.1 Create `site/js/fixtures.js`
    - Assign `window.Gabriel.fixtures` as plain object literals (no JSON fetch).
    - Add four fictional Fixtures: an English news story (`news-en`), a social thread with numbered posts and author names, a multi-page terms-of-service document with page numbers, and a non-English news story with English Finding text and source-language quotations.
    - Use only the extension's categories: "Possible bias", "Possible fallacy", "Insufficient evidence" for news; the post categories for the thread.
    - Include a Finding about an amount (tag `kind: 'amount'`) and one about a negation (tag `kind: 'negation'`).
    - In `news-en`, include the suggested question "How many Saturday visits were counted?" with the answer 48 and a quotation that contains 48.
    - Include at least one Finding whose quotation is altered or attributed to the wrong page (`valid: false`, with a `reason`).
    - Use only fictional organizations, people and events, and copy no real text.
    - _Requirements: 4.1, 4.3, 4.5, 4.6, 4.7, 6.4, 7.5, 8.7, 9.5, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_

  - [x] 2.2 Write the Fixture integrity test
    - Create `site/js/fixtures.test.mjs`. Load `quote-verifier.js` and `fixtures.js` in a `node:vm` sandbox.
    - For every Finding and answer quotation, run the Quote_Verifier against the claimed page or post and fail when a `valid: true` quotation is rejected or a `valid: false` quotation is accepted.
    - Assert each valid quotation is a verbatim substring of its own Fixture text, using a plain `includes` check independent of the verifier.
    - Assert at least one `amount` and one `negation` Finding exists, at least four Fixtures exist, every answer has at least one verified quotation, and the `news-en` answer contains "48".
    - _Requirements: 10.1, 10.4, 10.7, 17.4, 9.3, 9.5_

- [x] 3. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Build design tokens, page markup and static narrative content
  - [x] 4.1 Create `site/css/tokens.css`
    - Define the design tokens from the design document: Brand_Palette colors from `src/panel.css`, the one emphasis token `--gb-emphasis`, font stacks (Georgia-based display face, system body face), the modular type scale (headline-to-body ratio at least 2), spacing and motion durations within 150 ms to 700 ms.
    - Zero the motion tokens under `prefers-reduced-motion: reduce`.
    - Check that text and boundary colors meet 4.5:1 and 3:1 contrast and record the ratios in a CSS comment.
    - _Requirements: 11.1, 11.5, 11.7, 12.1, 12.2, 12.6, 13.1, 13.8_

  - [x] 4.2 Write `site/index.html` with all six Scenes as static content
    - Include one `h1`, semantic landmarks (`header`, `nav`, `main`, `section`, `footer`) and ordered headings.
    - Write the Scenes in order: the problem, what Gabriel does, how a reading works, the trust model, the Simulator, how to run Gabriel. Add the first-viewport headline, the one-sentence definition, the "desktop Chrome extension" statement and a control linking to the Simulator.
    - Write the Narrative statements required by Requirements 1.4, 1.5 and 3.1 to 3.6: supported inputs; passage the reader can check; model proposes, server verifies, reader evaluates; DeepSeek only after Start analysis or Ask; a verified quotation does not prove the interpretation; no outside sources and scanned PDFs need selectable text; English findings with source-language quotes; the data flow, no more detailed than `DEVELOPMENT.md`.
    - Add the progress navigation with in-page anchor links to every Scene.
    - Add the honesty statements (simulation, fictional pages, prepared examples, local service) and the installation summary (Chrome 116+, Node.js 22.13+, start the service, load the unpacked `dist` folder) based on `submission/JUDGES.txt`.
    - Add links to `submission/JUDGES.txt`, `README.md`, `submission/THIRD-PARTY.md`, `LICENSE`, `submission/library-news.html` and `DEVELOPMENT.md`. Link the quote-boundary investigation only as a repository document and make no claim about a defect or fix. Read `submission/CHECKLIST.md` first and state that judging access is provided by the entrant, with no claim of a hosted service or free access. Make no claim that Kiro generated, reviewed or verified anything.
    - Use the Logo on a dark brand surface in the header. Reference `../src/icons/gabriel.svg` read-only, or copy it into `site/` unaltered if relative paths break a standalone deploy. Use `../src/icons/gabriel-32.png` or a copy as the favicon. Give the Logo a text alternative. Load no third-party resource and include no analytics.
    - Make all Scene text readable with scripts disabled (no JS-gated `display:none`).
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 11.2, 11.3, 11.4, 11.6, 13.5, 13.9, 14.4, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 16.1, 16.4, 17.1, 17.9_

  - [x] 4.3 Create `site/css/narrative.css`
    - Style the header, progress navigation, Scenes and footer using only tokens. Give each Scene one dominant visual element and one primary message, with body line length between 45 and 75 characters.
    - Add reveal transitions of 150 ms to 700 ms keyed to an `.in-view` class, and reduced-motion overrides that remove scroll-linked animation and parallax.
    - Add a visible focus indicator with at least 3:1 contrast, 44 by 44 pixel targets, no horizontal scroll from 320 to 1920 pixels, and no generic card grids or stock gradients.
    - Do not hide Scene content until JavaScript adds a class; use a `js` class on `html` set by script to gate reveal styles.
    - _Requirements: 2.2, 2.4, 2.6, 12.1, 12.3, 12.4, 12.5, 12.6, 12.7, 13.2, 13.3, 13.4, 13.8, 14.1_

- [x] 5. Implement the Narrative behavior
  - [x] 5.1 Create `site/js/narrative.js`
    - Use an `IntersectionObserver` per Scene to add `.in-view` and set `aria-current="true"` on the matching progress link. Skip reveal and scroll-linked effects when `matchMedia('(prefers-reduced-motion: reduce)')` matches.
    - Do nothing harmful when `IntersectionObserver` is missing; leave all content visible.
    - Log nothing to the console.
    - _Requirements: 2.2, 2.3, 13.8, 16.5_

  - [x] 5.2 Write unit tests for Narrative logic
    - Create `site/js/narrative.test.mjs`. Test the progress-selection function (which Scene is current for given intersection entries) as a pure function exported on `window.Gabriel.narrative`, with a stubbed `window`.
    - _Requirements: 2.3_

- [x] 6. Build the Mock_Panel renderer
  - [x] 6.1 Create `site/js/panel.js`
    - Define `window.Gabriel.panel` render functions that build DOM nodes with `createElement` and `textContent` (never `innerHTML` with Fixture or Visitor text).
    - Render the header with the Logo, the source title, the "Start analysis" control, the DeepSeek notice and a notice that the Simulator sends nothing.
    - Render the loading state with the three phrases "Checking the wording", "Looking for evidence", "Reading in context", the three stage markers and the Logo.
    - Render "Reading notes" with category, title, explanation and suggested question, and each Quotation under "View quote" or "View quotes" with a text "Verified" indicator naming the page or post, plus "Show passage on page" for unique matches or an "ambiguous passage" message otherwise.
    - Render the "Conversation" section, the "Your question" textarea (`maxlength="1200"`), the "Ask" button, the collapsible verification log, and a disabled "Upload a file" control labelled as illustration only for file Fixtures.
    - Keep the layout usable at 320 CSS pixels and mark verified, rejected and highlighted states with text or shape as well as color.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.3, 7.3, 7.6, 8.1, 8.6, 8.7, 9.1, 9.4, 11.4, 13.10_

  - [x] 6.2 Create `site/css/simulator.css`
    - Style the Mock_Browser (tab title, fictional address, "Fictional page" label), the paginated and threaded Simulated_Page views, the Mock_Panel with the Brand_Palette, the loading state, the verification log and the highlight (background color plus an outline or underline cue). Use tokens only.
    - Stack the page and panel vertically below 720 CSS pixels. Reserve space for state changes so cumulative layout shift stays below 0.1. Replace the loading animation with a static state under reduced motion.
    - _Requirements: 4.2, 4.3, 5.5, 8.4, 12.8, 13.8, 14.2, 14.6_

- [x] 7. Implement the Simulator
  - [x] 7.1 Create `site/js/simulator.js` with testable state logic
    - Implement the state machine `idle → loading(extraction) → loading(analysis) → loading(verification) → ready`, with pure, exported helpers on `window.Gabriel.simulator` for: selecting a page (reset panel, Conversation, highlight and log), running the analysis (compute Verification_Results by calling `quoteVerifier.verify` at runtime, never reading `valid`), and matching a question to a Fixture answer.
    - Finish the loading sequence within 6 seconds (use about 4.5 seconds) and make a second run on the same page produce the same Findings in the same order.
    - Withhold rejected Findings from "Reading notes" and add them to the verification log with the claimed page or post, the result and the reason. Show a Finding only when all its evidence is verified.
    - Answer an unmatched question with "The available text does not answer that question." and no Quotation. Match asked text after whitespace collapsing and case-insensitive comparison. Cap the question at 1,200 characters. Never present the answer as a live model result.
    - Use no `fetch`, `XMLHttpRequest`, `sendBeacon`, cookie, `localStorage` or `sessionStorage`, and no console output.
    - _Requirements: 4.4, 6.1, 6.2, 6.3, 6.5, 6.6, 6.7, 7.1, 7.4, 7.6, 7.7, 9.1, 9.2, 9.3, 9.4, 9.6, 9.7, 16.2, 16.3, 16.5_

  - [x] 7.2 Add DOM wiring, passage location and accessibility to `simulator.js`
    - Render the page selector, the Mock_Browser and the Mock_Panel with `panel.js`. Wire Start analysis, suggested questions, Ask, "Show passage on page" and the verification log.
    - On "Show passage on page", switch to the page that holds the passage, scroll to it, apply the highlight with its non-color cue, move focus to it, and clear any previous highlight. Use `countOccurrences` against the displayed page or post to detect ambiguity.
    - Render Simulated_Page text with a method that preserves the exact characters of the Fixture, and locate passages with the same normalized matching as the verifier.
    - Update a single `role="status"` live region on each state change (phase change, notes ready, log update, highlight applied). Keep keyboard focus on a visible control or heading when the loading state opens and closes. Respect reduced motion by switching phases instantly and showing no loading animation.
    - Guard rendering with a fallback message ("This example could not be loaded.") if a Fixture fails to render.
    - _Requirements: 4.2, 4.4, 5.2, 6.1, 6.2, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 9.1, 9.6, 13.2, 13.6, 13.7, 13.8, 13.10_

  - [x] 7.3 Write unit tests for the Simulator state logic
    - Create `site/js/simulator.test.mjs`. Load the scripts in a `node:vm` sandbox and drive the exported pure helpers directly.
    - Test that selecting a page resets state, that repeated analysis gives identical ordered Findings, that the rejected Fixture Finding is withheld and logged with a reason, that results come from runtime verification (mutate a Fixture quote in the sandbox and see it rejected despite `valid: true`), that a matched question returns a verified answer, that an unmatched question returns the abstention text with no quotation, and that the total scheduled loading time is at most 6 seconds.
    - Test that the source of `simulator.js` and `panel.js` contains no `fetch`, `XMLHttpRequest`, `localStorage`, `sessionStorage`, `document.cookie` or `console.` references.
    - _Requirements: 4.4, 6.5, 6.6, 6.7, 7.4, 7.7, 9.2, 9.3, 9.6, 16.3, 16.5_

- [x] 8. Wire everything together
  - [x] 8.1 Create `site/js/app.js` and finish `site/index.html`
    - On `DOMContentLoaded`, set the `js` class on `html`, initialize the Narrative and the Simulator, and select the first Fixture.
    - Load scripts as classic `<script defer>` tags in dependency order: `quote-verifier.js`, `fixtures.js`, `panel.js`, `narrative.js`, `simulator.js`, `app.js`. Link the three stylesheets in `<head>` and use no module scripts.
    - Confirm the page makes no request to a third-party origin and no resource over 1 MB in total.
    - _Requirements: 2.6, 14.3, 14.4, 17.2_

  - [x] 8.2 Write a static integrity test for the site
    - Create `site/site.test.mjs`. Read `site/index.html` and the site files as text. Assert exactly one `<h1>`, that every `<script>` has a relative `src` and none uses `type="module"`, that no `http(s)://` resource is loaded from a third-party origin (links to the repository documents are allowed as `href` only), that the file contains no analytics or key-like strings (such as `sk-` or `DEEPSEEK_API_KEY`), that all Scene ids appear in order, and that total site file size is under 1 MB.
    - _Requirements: 1.6, 2.1, 13.5, 14.3, 14.4, 16.1, 16.4, 17.2_

- [x] 9. Document and confirm the integration
  - [x] 9.1 Create `site/README.md`
    - State how to open `site/index.html` from the file system, how to deploy the directory to any static host, how to edit a Fixture (including the `valid` and `kind` fields and the rule that quotations must be verbatim), and how to run the tests with `npm test`.
    - Add the manual QA checklist: keyboard-only pass, 320 pixel pass, reduced-motion pass, an axe or Lighthouse contrast and landmark check, and a scripts-disabled pass.
    - State that the site is separate from the extension and that it is a simulation on fictional pages.
    - _Requirements: 17.7, 15.1_

  - [x] 9.2 Update `submission/THIRD-PARTY.md` if needed
    - Add an entry for any font file, image or dependency added under `site/`. If only system fonts and the existing Gabriel icons are used, add a one-line note that the site adds no third-party asset. Do not change `package.json` dependencies.
    - _Requirements: 17.6, 17.8_

  - [x] 9.3 Write a repository-boundary test
    - Create `site/boundary.test.mjs`. Assert that `site/` files do not import from `src/` or `server/`, that `build.mjs` does not mention `site`, and that `demo/index.html` still exists.
    - _Requirements: 17.1, 17.3, 17.5_

- [x] 10. Final checkpoint - Ensure all tests pass
  - Run `npm test` and `npm run build`; confirm the new site tests run, `git status` shows no change under `src/`, `server/`, `dist/` or `demo/`, and the build output is unchanged. Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP.
- Each task references specific requirements for traceability.
- Property tests cover only the Quote_Verifier (Properties 1 to 4); the rest of the page uses unit tests and the manual QA checklist in `site/README.md`.
- Visual requirements (contrast, focus, target size, layout shift, responsive stacking) are checked manually, as the design states.
- The "impeccable" design skill is not installed; Requirements 11 to 14 define the design intent as testable criteria.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "4.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "2.1", "4.2"] },
    { "id": 2, "tasks": ["2.2", "4.3", "5.1", "6.1"] },
    { "id": 3, "tasks": ["5.2", "6.2", "7.1"] },
    { "id": 4, "tasks": ["7.2", "7.3"] },
    { "id": 5, "tasks": ["8.1"] },
    { "id": 6, "tasks": ["8.2", "9.1", "9.2", "9.3"] }
  ]
}
```
