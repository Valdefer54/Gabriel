# Requirements Document

## Introduction

This feature changes the Gabriel side panel (`src/panel.html`, `src/panel.css`, `src/panel.js`, `src/extract.js`, `src/context.js`, `src/background.js`, `src/manifest.json`) in four ways. `server/analysis.mjs` is not changed.

1. **Window-session cache.** Today `prepare()` calls `reset()` on every tab activation, so returning to an analyzed tab discards its findings and conversation. The panel will keep results for already analyzed pages for as long as the browser window stays open.
2. **Notice removal.** The text "Starting an analysis sends the text to DeepSeek." is removed from the panel.
3. **Three carousel sections without scrolling.** Findings appear in three Sections: Biases, Fallacies and Other points. Each Section is a carousel holding every point the model returned for it. The analysis view does not scroll. Only the follow-up Conversation may scroll, and long explanations use a "Show more" control instead of a scrollbar.
4. **Page-context detection.** The panel recognizes pages where Gabriel's job does not apply (for example a tutorial page) and shows a short, friendly comment instead of the analysis prompt.

Gabriel does not detect or verify disinformation. The model is a generic language model that cannot run its own lookups and can produce wrong output. Gabriel's server checks only that each quoted passage appears on the page it claims. No Section, label, message or document in this feature implies fact-checking.

The project invariants stay in force: source text, page numbers, negations and amounts are kept intact; the server verifies every quote against its claimed page; provider credentials stay on the server; no document content goes to logs; the API key is never stored; nothing is sent to the model before the reader chooses Start analysis or Ask. The existing `npm test` suite must keep passing. The landing page in `site/` is out of scope except where it repeats the removed notice.

Findings from reading the current code that shape these requirements:

- `chrome.storage.session` is held in memory and is cleared when the browser session ends or the extension reloads, not when a single window closes. Clearing on window close needs an explicit listener.
- The model's categories today (`server/analysis.mjs`) are `Possible bias`, `Possible fallacy` and `Insufficient evidence` for news, and seven tweet categories: `News`, `Opinion`, `Meme or humor`, `Possible sarcasm`, `Possible ragebait`, `Possible hate speech` and `Possible fallacy`. Contract, terms and other modes return no category. This feature does not change them.
- The server caps findings at three (six for threads), so a carousel is small, but a Section may be empty.
- The panel notice also appears in the landing-page simulator (`site/js/panel.js`, line 74).

## Glossary

- **Panel**: The Gabriel Chrome side-panel interface defined by `src/panel.html`, `src/panel.css` and `src/panel.js`.
- **Reader**: The person using the extension.
- **Analysis_Service**: The local Node.js service (`server/`) that calls DeepSeek and verifies that every quote appears on its claimed page.
- **Finding**: One result returned by the Analysis_Service whose quotes were verified to appear on their claimed pages, with title, detail, suggested question, evidence quotes and optional category.
- **Session_Cache**: Storage of per-page analysis state that lives only while the browser window that created it stays open.
- **Cache_Entry**: One Session_Cache record for one analyzed page: Findings, Conversation turns, detected document mode and a Page_Fingerprint.
- **Page_Fingerprint**: A one-way digest of the compacted page text and the page URL, used to decide whether a Cache_Entry still matches the open page. It is not reversible to the text.
- **Section**: One of three groups of Findings: Biases, Fallacies, Other points.
- **Carousel**: A control that shows one Finding of a Section at a time and lets the Reader move between Findings.
- **Slide**: The content of one Finding inside a Carousel: category, title, detail, evidence disclosure and suggested question.
- **Slide_Body**: The part of a Slide that holds the detail and the evidence disclosure, below the title.
- **Analysis_View**: The part of the Panel made of the source heading, the Section tabs and the current Slide. It excludes the Conversation and the footer.
- **Conversation**: The follow-up questions and answers shown under the Analysis_View.
- **Conversation_Region**: The single region of the Panel that holds the Conversation turns and may scroll.
- **Page_Context**: A local classification of the open page: `analyzable` or one of the non-analyzable kinds defined in Requirement 8.
- **Context_Detector**: The local component that produces the Page_Context from signals extracted from the page, without calling a model.
- **Friendly_Comment**: A short, fixed, English message shown for a non-analyzable Page_Context.

## Requirements

### Requirement 1: Keep results when switching tabs

**User Story:** As a reader, I want results for a page I already analyzed to be there when I switch back to its tab, so that I do not pay for or wait on the same analysis twice.

#### Acceptance Criteria

1. WHEN the Reader completes an analysis of a page, THE Panel SHALL store a Cache_Entry for that page in the Session_Cache.
2. WHEN the Reader completes a follow-up answer, THE Panel SHALL add the question and answer to the Cache_Entry of that page.
3. WHEN the Reader activates a tab whose current Page_Fingerprint matches a Cache_Entry, THE Panel SHALL display the stored Findings and Conversation without calling the Analysis_Service.
4. WHEN the Reader returns to a cached tab, THE Panel SHALL show the Section, Carousel position and unsent question text that were visible when the Reader left.
5. WHEN the Reader activates a tab whose Page_Fingerprint does not match its Cache_Entry, THE Panel SHALL discard that Cache_Entry and show the Start analysis prompt with the message "This page has changed. Start a new analysis to read the updated text."
6. WHILE an analysis request for tab A is in progress and the Reader activates tab B, THE Panel SHALL cancel the request, show tab B's state, and retain tab A's earlier Cache_Entry unchanged.
7. WHERE the Reader loads an uploaded file, THE Panel SHALL treat the file result as not cached across tab switches (assumption A1).

### Requirement 2: Scope the cache to the window session and protect privacy

**User Story:** As a reader, I want cached analysis to disappear when I close the browser window, so that nothing about what I read persists on my computer.

#### Acceptance Criteria

1. THE Session_Cache SHALL store Cache_Entries in `chrome.storage.session` only.
2. THE Session_Cache SHALL NOT use `chrome.storage.local`, `chrome.storage.sync`, IndexedDB, cookies or any other persistent store.
3. THE Session_Cache SHALL NOT store the page text, the uploaded file contents, the DeepSeek API key or any provider credential.
4. THE Session_Cache SHALL key each Cache_Entry by window identifier and tab identifier, and record the page URL origin and path without query string or fragment.
5. WHEN a browser window closes, THE background service worker SHALL remove every Cache_Entry belonging to that window.
6. WHEN a tab closes, THE background service worker SHALL remove every Cache_Entry belonging to that tab.
7. WHEN a tab navigates to a different URL, THE Panel SHALL remove the Cache_Entry stored for the previous URL of that tab.
8. WHEN the service worker starts, THE background service worker SHALL remove any Cache_Entry whose window identifier no longer belongs to an open window.
9. IF a write to the Session_Cache fails because the storage quota is exceeded, THEN THE Panel SHALL remove the oldest Cache_Entry of that window and retry once, and keep the current results on screen if the retry also fails.
10. THE Session_Cache SHALL restrict access to extension contexts and SHALL NOT expose Cache_Entries to content scripts or web pages.
11. THE Panel SHALL NOT write the Findings, quotes, conversation text or page text to the console or to any log.
12. THE manifest SHALL declare the `storage` permission and no other new permission for this feature.

### Requirement 3: Preserve evidence integrity when restoring from cache

**User Story:** As a reader, I want a restored finding to be as trustworthy as a fresh one, so that I can still rely on its quotes and page numbers.

#### Acceptance Criteria

1. THE Session_Cache SHALL store each Finding exactly as the Panel received it after the Analysis_Service verified its quotes, including quote text, page number, negations and amounts.
2. WHEN the Panel restores a Cache_Entry, THE Panel SHALL display quotes and page numbers without modification.
3. WHEN the Panel restores a Cache_Entry for an HTML page, THE Panel SHALL re-extract the current page text before display and compare its Page_Fingerprint with the stored one.
4. IF the re-extracted Page_Fingerprint differs from the stored one, THEN THE Panel SHALL discard the Cache_Entry as in Requirement 1, criterion 5.
5. IF a stored Cache_Entry fails shape validation (missing fields, wrong types, or a category that is neither absent nor one of the model's categories listed in the Introduction), THEN THE Panel SHALL discard it and show the Start analysis prompt.
6. WHEN the Reader asks a follow-up question on a restored page, THE Panel SHALL rebuild the question payload from the freshly extracted page text and the stored Findings and turns, using the existing 20,000-character context limit.
7. FOR ALL valid Cache_Entries, writing the entry to the Session_Cache and reading it back SHALL produce an equal entry (round-trip property).

### Requirement 4: Organize Findings into three carousel Sections

**User Story:** As a reader, I want findings grouped into biases, fallacies and other points, each browsable one point at a time, so that I can read everything without scrolling.

#### Acceptance Criteria

1. WHEN an analysis completes, THE Panel SHALL show three Sections labeled Biases, Fallacies and Other points (assumption A2).
2. THE Panel SHALL assign each Finding to exactly one Section using a fixed category-to-Section mapping: `Possible bias`, `Opinion` and `Possible ragebait` to Biases; `Possible fallacy` to Fallacies.
3. THE Panel SHALL assign to Other points every Finding whose category is `Insufficient evidence`, `News`, `Meme or humor`, `Possible sarcasm` or `Possible hate speech`.
4. THE Panel SHALL assign to Other points every Finding that has no category (contract, terms and other modes) and every Finding whose category is outside the mapping in criteria 2 and 3.
5. THE Panel SHALL show every Finding the Analysis_Service returned, in the order received, across the three Sections.
6. THE Panel SHALL show the number of Findings in each Section label.
7. WHEN a Section has no Findings, THE Panel SHALL keep that Section's tab and show a text message in its panel stating that Gabriel found no points of that type.
8. WHEN an analysis completes, THE Panel SHALL select the first Section that contains at least one Finding, or Biases if all are empty.
9. FOR ALL Finding lists, the number of Findings across the three Sections SHALL equal the number of Findings received, and each received Finding SHALL appear in exactly one Section (partition invariant).
10. THE Panel SHALL keep each Finding's evidence quotes, "View quote" control, "Show passage on page" control and suggested question available inside its Slide.
11. THE Panel SHALL NOT use a Section label, Finding label or message that states or implies Gabriel checked whether a claim is true, false or misleading.

### Requirement 5: Carousel behavior and accessibility

**User Story:** As a reader who uses a keyboard or assistive technology, I want the carousels to work without a mouse and without animation I cannot turn off, so that I can use Gabriel comfortably.

#### Acceptance Criteria

1. THE Panel SHALL expose the three Sections as a tab list with `role="tablist"`, `role="tab"` and `role="tabpanel"`, and associate each tab with its panel through `aria-controls` and `aria-selected`.
2. WHEN the Reader presses the Left or Right Arrow key while a tab has focus, THE Panel SHALL move focus and selection to the previous or next tab, wrapping at the ends.
3. THE Panel SHALL expose each Carousel with `role="group"`, `aria-roledescription="carousel"` and an accessible name containing the Section label.
4. THE Panel SHALL show previous and next buttons for each Carousel that are at least 44 by 44 CSS pixels, labeled with text for assistive technology.
5. WHILE a Carousel holds exactly one Finding, THE Panel SHALL disable or hide its previous and next buttons.
6. WHEN the Reader activates the next button on the last Finding, THE Panel SHALL move to the first Finding, and WHEN the Reader activates the previous button on the first Finding, THE Panel SHALL move to the last Finding.
7. WHEN the Reader presses the Left or Right Arrow key while a Carousel control has focus, THE Panel SHALL move to the previous or next Finding.
8. THE Panel SHALL show the position text "Finding N of M" for each Carousel and announce position changes through a polite live region.
9. THE Panel SHALL show only the current Slide to assistive technology and SHALL set `aria-hidden="true"` and `inert` on the other Slides.
10. WHEN the Reader moves to another Finding, THE Panel SHALL keep keyboard focus on the control the Reader used.
11. THE Panel SHALL NOT advance a Carousel automatically.
12. WHILE the `prefers-reduced-motion: reduce` media query matches, THE Panel SHALL change Slides without a transition or animation.
13. THE Panel SHALL keep every focus indicator visible and text contrast at WCAG 2.1 AA or better.
14. FOR ALL Carousels with M Findings and any sequence of next and previous activations, the displayed position SHALL stay between 1 and M (bounds invariant), and N consecutive activations of next followed by N activations of previous SHALL return to the starting position (round-trip property).

### Requirement 6: No scrolling in the analysis view, optional scrolling in the conversation

**User Story:** As a reader, I want to see everything Gabriel analyzed without scrolling, and I accept scrolling only when I keep talking with Gabriel, so that I never hunt for the findings or their controls.

#### Acceptance Criteria

1. THE Panel SHALL fit the Analysis_View within the side-panel viewport without a vertical or horizontal scrollbar, at a viewport of 360 by 600 CSS pixels or larger and at 100% browser zoom (assumption A5).
2. THE Panel SHALL lay out the source heading, Section tabs, current Slide and footer so that each stays within the viewport height.
3. WHILE the Conversation has no turns, THE Panel SHALL show the question form below the Analysis_View without a Conversation_Region scrollbar.
4. WHEN the Reader has asked at least one follow-up question, THE Panel SHALL show the Conversation turns in a Conversation_Region that MAY scroll vertically, and THE Analysis_View SHALL stay free of scrollbars.
5. THE Conversation_Region SHALL be the only scrolling region of the Panel while no Slide is expanded, SHALL be reachable by keyboard (`tabindex="0"`), and SHALL have `role="region"` and an accessible name.
6. WHEN a follow-up answer is added, THE Panel SHALL scroll the Conversation_Region, and no other element, so that the newest answer is visible.
7. THE Panel SHALL NOT call `scrollIntoView`, `scrollTo` or `scrollBy` on any element outside the Conversation_Region.
8. WHEN a Slide's detail is longer than its collapsed height of three lines, THE Panel SHALL show the first three lines of the detail and a "Show more" button for that Slide.
9. WHEN the Reader activates "Show more", THE Panel SHALL expand the full detail in place, change the button text to "Show less", and set `aria-expanded` on the button to `true`.
10. WHEN the Reader activates "Show less", THE Panel SHALL collapse the detail to three lines, change the button text to "Show more", and set `aria-expanded` to `false`.
11. THE Panel SHALL NOT shorten, rewrite or clip the stored detail, SHALL NOT reduce the font size to fit text, and SHALL NOT ask the Analysis_Service for shorter output.
12. WHEN the Reader moves to another Finding or Section, THE Panel SHALL show the newly selected Slide collapsed (assumption A8).
13. WHEN a follow-up answer is longer than its collapsed height of three lines, THE Panel SHALL apply criteria 8 to 10 to that answer.
14. THE Panel SHALL keep the existing "View quote" and "View quotes" disclosure inside each Slide, collapsed by default.
15. IF the Slide's expanded detail or open evidence disclosure is taller than the space available for the Slide, THEN THE Panel SHALL make that Slide_Body, and only it, scroll vertically, keep it reachable by keyboard with `tabindex="0"` and an accessible name, and return to the no-scrolling layout when the Slide is collapsed (assumption A8).
16. THE Panel SHALL remove the `max-height` and `overflow:auto` rules that create scrolling regions inside the Analysis_View, including the one on `pre`.
17. IF the viewport is smaller than the size in criterion 1, THEN THE Panel SHALL let the browser provide its default scrolling rather than hide content.

### Requirement 7: Remove the DeepSeek notice and avoid fact-checking claims

**User Story:** As a reader, I want a less cluttered start screen and honest wording about what Gabriel checks, so that I see only the action I can take and I do not expect fact-checking.

#### Acceptance Criteria

1. THE Panel SHALL NOT display the text "Starting an analysis sends the text to DeepSeek."
2. THE `src/panel.html` file SHALL NOT contain the `<small>` element that held that text.
3. WHEN the Reader has not chosen Start analysis or Ask, THE Panel SHALL NOT send page text to the Analysis_Service.
4. WHERE the landing-page simulator in `site/js/panel.js` reproduces the removed notice, THE site simulator SHALL remove that text and the related tests in `site/` SHALL be updated to match (assumption A7).
5. THE project documentation SHALL keep the statement, in `README.md`, `README.es.md`, `DEVELOPMENT.md` and `site/index.html`, that text is sent to DeepSeek only after the Reader chooses Start analysis or Ask.
6. THE Panel, the landing page and the project documentation SHALL NOT state or imply that Gabriel detects, flags, checks or verifies disinformation, misinformation or the truth of a claim.
7. WHERE the Panel, the landing page or the project documentation describes verification, THE text SHALL state that verification covers only that the quoted words appear on the claimed page, consistent with `README.md`.

### Requirement 8: Detect pages where Gabriel does not apply

**User Story:** As a reader, I want Gabriel to recognize a page that is not something it analyzes and say something kind, so that the panel feels aware of where I am instead of showing an empty state.

#### Acceptance Criteria

1. WHEN a tab becomes active or finishes loading, THE Context_Detector SHALL classify the open page into a Page_Context using only local signals from the page and its URL.
2. THE Context_Detector SHALL NOT send page text, title or URL to the Analysis_Service, DeepSeek or any network endpoint.
3. THE Context_Detector SHALL classify a page as `analyzable` WHEN the existing logic already presents it for analysis (news article, terms, contract, X thread, PDF, or readable long-form text).
4. THE Context_Detector SHALL classify a page as non-analyzable WHEN local signals match one of these kinds (assumption A3): `tutorial` (tutorial, how-to, course, documentation or code-heavy page), `search` (search results), `shopping`, `video`, `social-feed`, `webmail-or-app`, or `blank`.
5. WHEN a page is non-analyzable, THE Panel SHALL show the Friendly_Comment for its kind in place of "Nothing to analyze here" and SHALL hide the Start analysis button.
6. THE Friendly_Comment SHALL be one sentence of at most 120 characters, in English, chosen from a fixed list in the extension source (for example, for `tutorial`: "I hope you learn a lot here.").
7. WHEN the same page kind is shown repeatedly, THE Panel SHALL show the same Friendly_Comment for that kind (deterministic text).
8. WHERE the Context_Detector classifies a page as non-analyzable, THE Panel SHALL offer an "Analyze this page anyway" button that shows the Start analysis prompt for the page.
9. IF the signals conflict, or no kind scores above the confidence threshold (assumption A4), THEN THE Context_Detector SHALL classify the page as `analyzable`.
10. WHEN the Reader switches to a tab with a Cache_Entry, THE Panel SHALL show the cached Findings and SHALL NOT show a Friendly_Comment.
11. THE Context_Detector SHALL be included in the self-contained `extractPage` function or a separate pure function in `src/context.js` so that it can be unit tested without a browser.
12. FOR ALL pages classified by the Context_Detector, the Page_Context SHALL be exactly one of the kinds listed in criteria 3 and 4 (closed-set invariant).
13. THE Panel SHALL keep the existing handling of YouTube and Kick pages, extend it to the `video` kind, and keep the existing "Gabriel needs access to this tab" message for pages the extension cannot read.

### Requirement 9: Regression safety

**User Story:** As a developer, I want the change to keep existing behavior intact, so that evidence guarantees do not regress.

#### Acceptance Criteria

1. WHEN `npm test` runs after the change, THE existing test suites (`context.test.mjs`, `server/analysis.test.mjs`, and the `site/` tests) SHALL pass, except tests updated under Requirement 7, criterion 4.
2. THE feature SHALL add unit tests for cache key generation, cache cleanup on window and tab close, Page_Fingerprint comparison, category-to-Section partitioning, carousel position logic and Page_Context classification.
3. THE feature SHALL NOT change the categories, prompt text or output validation in `server/analysis.mjs`.
4. THE feature SHALL NOT change quote verification, `validateInput` limits, loopback binding or the extension-origin check.
5. THE feature SHALL keep the build (`npm run build`) producing a `dist/` that loads in Chrome 116 or later.

## Assumptions and Open Questions

Assumptions made so the requirements could be written without asking first. Each can be changed on review.

- **A1.** Uploaded-file results are not cached across tab switches, because caching them would require storing file text or asking the Reader to re-upload.
- **A2.** The user asked for three sections. The names "Biases" and "Fallacies" come from the model's real categories. The third Section, "Other points", and its contents (`Insufficient evidence`, `News`, `Meme or humor`, `Possible sarcasm`, `Possible hate speech` and uncategorized Findings from contract, terms and other modes) are Kiro's proposal. The name is deliberately neutral so that it does not imply fact-checking. **The user should confirm the name and contents.**
- **A3.** "Not a page to analyze" means the local kinds listed in Requirement 8, criterion 4. The detection signals (hostname patterns, URL path words such as `/tutorial`, `/docs`, `/course`, `/search`, `/cart`, `schema.org` types such as `HowTo`, `Course` and `Product`, and the share of `pre`/`code` text) will be set in the design.
- **A4.** The detector is conservative. A wrong "analyzable" verdict costs nothing, while a wrong "not analyzable" verdict hides the button, so the threshold favors `analyzable` and the override in Requirement 8, criterion 8 is always available.
- **A5.** The minimum supported side-panel size is 360 by 600 CSS pixels at 100% zoom. Chrome's side panel width is user-resizable and its height follows the window.
- **A7.** Removing the notice from the landing-page simulator is within scope only because it repeats the exact removed text.
- **A8.** Expanding a Slide ("Show more") or opening its evidence can make it taller than the viewport at 360 by 600. In that state only the Slide_Body scrolls, so the Reader never loses the tabs and the Carousel buttons. A Slide collapses when the Reader moves to another Finding or Section, so the no-scrolling layout is the default state. The expanded state is not stored in the Session_Cache. **The user should confirm this fallback.**

Resolved decisions (from the Reader's answers):

- **Q1 (closed).** No new category for disinformation. The model is generic, cannot run its own lookups and can hallucinate, so Gabriel makes no disinformation claim. The model's categories in `server/analysis.mjs` stay as they are.
- **Q2 and Q3 (closed by A2).** Tweet categories outside Biases and Fallacies, and uncategorized contract and terms Findings, go to "Other points".
- **Q5 (closed).** Long explanations use "Show more" and "Show less". There is no server length limit and no smaller font.
- **Scrolling (closed).** The Analysis_View never scrolls. Follow-up conversation may scroll.

Open questions for the Reader:

- **Q4.** Should page-type detection ever call a model? The default here is local-only, because a model call would send text before the Reader chooses Start analysis or Ask.
- **Q6.** Should "closed window" also clear the cache when the side panel is closed but the window stays open? The default here is no.
- **Q7.** Storage quota: `chrome.storage.session` holds about 10 MB in Chrome 112 and later. Findings plus conversation are small, so the eviction rule in Requirement 2, criterion 9 should rarely trigger.
