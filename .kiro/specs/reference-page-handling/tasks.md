# Implementation Plan: Reference Page Handling

## Overview

Convert the feature design into a series of prompts for a code-generation LLM that will implement each step with incremental progress. Make sure that each prompt builds on the previous prompts, and ends with wiring things together. There should be no hanging or orphaned code that isn't integrated into a previous step. Focus ONLY on tasks that involve writing, modifying, or testing code.

Implementation language: JavaScript (ES modules, Node built-in test runner), matching the existing codebase.

## Tasks

- [x] 1. Add the `reference` kind, its Friendly_Comment and detection logic to `src/context.js`
  - [x] 1.1 Add `'reference'` to `PAGE_CONTEXT_KINDS` and `FRIENDLY_COMMENTS.reference`
    - `PAGE_CONTEXT_KINDS` gains `'reference'` as its ninth entry; `FRIENDLY_COMMENTS.reference` is non-empty, ASCII, at most 120 characters
    - _Requirements: 1.1, 1.2_

  - [x] 1.2 Implement reference-page detection logic in `classifyPageContext`
    - Add `STRONG_REFERENCE_PATH`, `WEAK_REFERENCE_PATH`, `STRONG_REFERENCE_TITLE`, `WEAK_REFERENCE_TITLE` regex constants
    - Derive a defensive `title` string the same way `host`/`path` are derived
    - Add defensive `definitionEntries`/`linkRatio`/`structuralReference` locals coerced with `Number.isFinite`
    - Add the `publicationMetadata` hard override before the `strong` array is built
    - Push `'reference'` into `strong` per the rules in the design (strong word in path/title, or a Structural_Reference_Signal; a weak word alone without a structural signal must not push `'reference'`)
    - Add the `tutorial`-wins-over-`reference` conflict-resolution line before the final return
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.1, 2.2, 2.3, 2.4, 3.6_

  - [x]* 1.3 Update the existing kinds-list and Friendly_Comments table tests in `context.test.mjs`
    - Update the nine-kind assertion and the frozen-table assertion to include `reference`
    - _Requirements: 1.1, 1.2_

  - [x]* 1.4 Write property test for the Friendly_Comment table
    - **Property 7: Friendly_Comment table stays complete and bounded for all nine kinds**
    - **Validates: Requirements 1.2**

  - [x]* 1.5 Write property test for single strong reference signal
    - **Property 2: Single strong reference signal yields `reference`**
    - **Validates: Requirements 1.3, 1.4, 1.6**

  - [x]* 1.6 Write property test for weak reference word requiring a structural signal
    - **Property 3: Weak reference word requires a structural signal**
    - **Validates: Requirements 1.5, 1.7**

  - [x]* 1.7 Write property test for analyzable overrides dominating reference signals
    - **Property 4: Analyzable overrides dominate reference signals**
    - **Validates: Requirements 2.1, 2.2, 2.3**

  - [x]* 1.8 Write property test for publication metadata overriding reference
    - **Property 5: Publication metadata overrides reference unless a strong word is present**
    - **Validates: Requirements 2.4**

  - [x]* 1.9 Write property test for the tutorial/reference conflict rule
    - **Property 6: Tutorial wins the tutorial/reference conflict; other conflicts stay analyzable**
    - **Validates: Requirements 1.8, 1.9**

  - [x]* 1.10 Extend the totality/closure and malformed-signals property tests to nine kinds and the new fields
    - **Property 1: Totality and closure over nine kinds**
    - **Validates: Requirements 1.1, 3.6**

  - [x]* 1.11 Add the nngroup glossary regression case and its analyzable counter-examples to `context.test.mjs`
    - `{ hostname: 'www.nngroup.com', pathname: '/articles/ui-elements-glossary/', title: 'UI Elements Glossary — Common UI Terms', visibleTextLength: <long> }` must classify as `reference`
    - The same signals with a NewsArticle schema type, a `/terms/` path, an X status path, or `publicationMetadata: true` must each classify as `analyzable`
    - _Requirements: 6.1, 6.2_

- [x] 3. Checkpoint - Ensure all `context.test.mjs` and `context.property.test.mjs` tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Compute the new structural Page_Signals in `src/extract.js`
  - [x] 4.1 Add `definitionEntryCount`, `internalLinkRatio` and `publicationMetadata` to `pageSignals()`
    - `definitionEntryCount`: count of `dt` elements plus headings immediately followed by a paragraph of at most 300 characters
    - `internalLinkRatio`: same-origin link text length divided by visible text length, capped at 1
    - `publicationMetadata`: boolean, true when a published-date element and an author element are both present
    - Add the three fields to the `empty` fallback object at their zero/false defaults so a DOM-access failure still returns a complete signals object
    - Ensure no page text is added to the returned signals object
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x]* 4.2 Write unit tests for the new structural signals
    - Cover `definitionEntryCount`, `internalLinkRatio` and `publicationMetadata` with constructed fixtures, plus one failure-path case defaulting to `0`/`0`/`false`
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 5. Checkpoint - Ensure all extraction tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Add the no-summary instruction to `server/analysis.mjs`
  - [x] 6.1 Add the `NO_SUMMARY` constant and insert it into `makeMessages`
    - Add the `NO_SUMMARY` constant with the exact sentence from the design
    - Insert it into the system message built by `makeMessages` for every mode, including `auto`, and regardless of whether `input.question` is set
    - Keep `categories`, `validateInput`, `verifyOutput` and `containsQuote` unchanged
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [x]* 6.2 Write tests asserting the instruction is present in built messages
    - Loop over `['tweet', 'terminos', 'otro', 'noticia', 'contrato', 'auto']` and both with/without `question`, asserting `makeMessages(...)[0].content` contains the exact `NO_SUMMARY` sentence
    - Do not modify or remove any existing assertion in `server/analysis.test.mjs`
    - _Requirements: 4.1, 4.2, 6.5_

- [x] 7. Checkpoint - Ensure all server analysis tests pass, including existing pins
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Show an empty-findings message in `src/panel.js` and `src/panel.html`
  - [x] 8.1 Add the `#empty-findings` element and update `renderFindings`
    - Add an `#empty-findings` element to `src/panel.html` inside `#results`, initially hidden, with the exact text "Gabriel found no concrete points to flag in this text."
    - Update `renderFindings` in `src/panel.js` to toggle `#empty-findings`, `#sections-tabs` and the carousel region based on `findings.length === 0`, returning early (skipping tab/slide population) in the empty case
    - Confirm `$('chat').hidden = false` still runs unconditionally so the Conversation form stays visible in both branches
    - Confirm the restore path (`decision === 'restore'`) reaches the same `renderFindings` call so a restored zero-finding cache entry shows the same message
    - Keep `partitionFindings` and the cache entry format (`makeEntry`) unchanged
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x]* 8.2 Add the empty-findings text pin to `panel-text.test.mjs`
    - Add a pin for the exact string "Gabriel found no concrete points to flag in this text."
    - Do not alter the existing pin on the server category/`validateInput`/`verifyOutput`/`containsQuote` text
    - _Requirements: 5.1, 6.6_

  - [x]* 8.3 Write unit tests covering both branches of `renderFindings`
    - Zero findings: message shown, tabs/carousels hidden, Conversation form visible
    - One or more findings: message hidden, tabs/carousels shown
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [x] 9. Final checkpoint - run the full test suite and build, then restart the local server and reload the extension
  - Run `npm test` from the project root and confirm it is green, including the unchanged `panel-text.test.mjs` pin on `categories`/`validateInput`/`verifyOutput`/`containsQuote`
  - Run `npm run build`
  - Remind the user to restart `npm start` (the local DeepSeek proxy) and reload the unpacked extension from `dist/` in `chrome://extensions` before manually re-testing the nngroup glossary URL
  - Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP; they are test-writing sub-tasks and are not implemented by this plan's automated executor beyond what is explicitly listed.
- No document text is ever added to `Page_Signals`, logs, or test fixtures beyond what already exists in the current test suite.
- The server-side prompt change in task 6 is the one change in this plan explicitly authorized to touch `server/analysis.mjs` beyond the prior project's constraints; every other file in `server/` stays untouched.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "4.1", "6.1", "8.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "1.9", "1.10", "1.11", "4.2", "6.2", "8.2", "8.3"] }
  ]
}
```
