# Requirements Document

## Introduction

This feature replaces the tabbed findings layout of the Gabriel side panel with three always-visible, vertically stacked carousels, following the Reader's wireframe sketch. The current layout (`#sections-tabs` with `role="tablist"`, three `role="tabpanel"` containers, and one set of previous/next controls shown at a time) is functionally correct but, in the Reader's words, not aesthetic. The new layout shows the source title, then three labeled carousel cards (Possible fallacies, Possible biases, Other points) at once, then the Conversation form, all inside the side panel without scrolling the analysis part.

The feature touches `src/panel.html`, `src/panel.css`, `src/panel.js` and, for display metadata only, `src/sections.js`. It does not change `src/cache.js`, `src/background.js`, `src/extract.js`, `src/context.js`, `src/manifest.json` or anything under `server/`.

The visual work follows the "impeccable" design skill in **Operate** mode: this is a tool UI where scanability and restraint outrank decoration. The existing brand palette and type families stay. The sketch's grey blocks are placeholders for cards, not a literal grey design.

The project invariants stay in force: source text, page numbers, negations and amounts are kept intact; the server verifies every quote against its claimed page; no text is sent before the Reader chooses Start analysis or Ask; no Finding text is logged. Verification covers only that quoted words appear on the claimed page. No label in the new layout implies that Gabriel checks whether a claim is true.

### Assumptions

- **A1.** The sketch's labels map to these visible labels: "Possible fallacies", "Possible biases", "Other points", "Conversation", "Your question", "Ask". The sketch's Spanish ("posibles falacias", "Posibles sesgos") is rendered in English because all extension UI text is English.
- **A2.** The internal Section names `Biases`, `Fallacies` and `Other points` do not change. They are pinned by `src/cache.js` (`SECTION_NAMES`, `isValidEntry`), by the stored `viewState.positions` keys, and by existing tests. Only the visible labels and the display order change. The display order (Fallacies, Biases, Other points) differs from the internal `SECTIONS` order (Biases, Fallacies, Other points), so a separate display-order list is added.
- **A3.** `viewState.selectedSection` in the Cache_Entry is kept and ignored. New entries keep writing a valid value, so `isValidEntry` and every cache test stay unchanged and entries stored by the previous version still restore.
- **A4.** The supported viewport is 360 by 600 CSS pixels or larger at 100% browser zoom (carried over from the earlier spec, assumption A5). The sketch is about 300 by 710; the design targets 360 by 600 through 710 and verifies 360 by 600, 360 by 710 and 420 by 700.
- **A5.** A Carousel_Card in the collapsed state is between 92 and 128 CSS pixels tall. The height follows the viewport height so that all three cards, the Conversation form and the footer fit at 600 pixels of height.
- **A6.** Expanding a card ("Show more") makes that card cover the whole carousel stack, scrolls inside the card only when its content is taller than the stack, and returns to the stacked layout on collapse. Moving to another Finding collapses the card. This carries over assumption A8 of the earlier spec.
- **A7.** Once the Conversation has at least one turn and the viewport is shorter than 700 CSS pixels, there is not enough height for three cards, a useful Conversation_Region and the form at the same time. In that state the browser's default page scrolling applies instead of squeezing the Conversation_Region to an unusable height. The no-scroll guarantee covers the analysis part before the first question and, at 700 pixels of height or more, after it.
- **A8.** The landing-page simulator under `site/` keeps its own markup and is not changed.
- **A9.** The page-level controls outside the carousel arrows (Show more, View quote, Show passage on page, the suggested-question button, the footer file picker) have a minimum target of 32 by 32 CSS pixels, which exceeds the WCAG 2.2 AA minimum of 24 by 24. Only the previous and next arrows are required to be 44 by 44. This trade-off is needed to fit three cards at a height of 600 pixels.
- **A10.** Rendering is verified in headless Chromium when one is installed (`chrome-headless-shell` was found under `~/.cache/ms-playwright/` on this machine). Where no browser is available, structural tests and static CSS checks are the only automated evidence, and the rendering check task reports that limit.

## Glossary

- **Panel**: The Gabriel Chrome side-panel interface defined by `src/panel.html`, `src/panel.css` and `src/panel.js`.
- **Reader**: The person using the extension.
- **Finding**: One verified result returned by the Analysis_Service, with optional category, title, detail, suggested question and evidence quotes.
- **Section**: One of three groups of Findings, with internal names `Biases`, `Fallacies` and `Other points`, assigned by the existing category-to-Section mapping in `src/sections.js`.
- **Display_Order**: The visible top-to-bottom order of the Carousels: Fallacies, Biases, Other points.
- **Carousel**: The block for one Section, made of a Carousel_Label row and a Carousel_Card. The Panel shows three Carousels at once.
- **Carousel_Label**: The row above a Carousel_Card holding the section glyph, the visible label, the Finding count, the Expand_Toggle and the position text.
- **Carousel_Card**: The surface under the Carousel_Label that holds the previous arrow at its left edge, the Slide in the middle and the next arrow at its right edge.
- **Slide**: The content of one Finding inside a Carousel_Card.
- **Collapsed_State**: The default state of a Carousel_Card: fixed height, head and clamped detail only.
- **Expanded_State**: The state in which one Carousel_Card covers the whole carousel stack and shows the full detail, the evidence disclosure and the suggested-question button.
- **Expand_Toggle**: The button in the Carousel_Label that switches the Carousel between Collapsed_State and Expanded_State. Its text is "Show more" or "Show less".
- **Empty_Carousel**: A Carousel whose Section holds no Findings while at least one other Section holds Findings.
- **Zero_Findings_State**: The state in which the analysis returned no Findings at all.
- **Analysis_View**: The part of the Panel made of the source title and the three Carousels. It excludes the Conversation section and the footer.
- **Conversation**: The follow-up section below the Analysis_View, with a heading, the turns, the question label, a textarea and the Ask button.
- **Conversation_Region**: The `#turns-region` element that holds the turns and scrolls once at least one turn exists.
- **Design_System**: The set of design tokens (color, type scale, spacing scale, radii, elevation, focus and state styles) documented in a comment at the top of `src/panel.css` and in `design.md`.
- **Supported_Viewport**: A viewport of 360 by 600 CSS pixels or larger at 100% browser zoom.
- **Cache_Entry**: One record in the window-session cache, validated by `isValidEntry` in `src/cache.js`.

## Requirements

### Requirement 1: Three stacked carousels replace the tabs

**User Story:** As a reader, I want to see fallacies, biases and other points at the same time, so that I can scan all findings without switching tabs.

#### Acceptance Criteria

1. WHEN the Panel renders an analysis with at least one Finding, THE Panel SHALL show three Carousels stacked vertically in Display_Order: Possible fallacies, Possible biases, Other points.
2. THE Panel SHALL NOT contain an element with `role="tablist"`, `role="tab"` or `role="tabpanel"` in the Analysis_View.
3. THE Panel SHALL show every Carousel at the same time, without a control that hides one Carousel to show another.
4. THE Panel SHALL show the Carousel_Label above each Carousel_Card, left-aligned, containing the visible label text and the count of Findings in that Section.
5. THE Panel SHALL place the source title in the `#source` heading above the Carousels, centered.
6. THE Panel SHALL keep the category-to-Section mapping and the partition invariant of `src/sections.js`: every Finding appears in exactly one Carousel, in the order received.
7. THE Panel SHALL keep the internal Section names `Biases`, `Fallacies` and `Other points` as the keys used by `partitionFindings`, `SECTIONS`, `SECTION_NAMES` and `viewState.positions`.
8. THE `src/sections.js` module SHALL export a Display_Order list that names each Section exactly once together with its element key and visible label.
9. THE Panel SHALL use labels that carry no claim that Gabriel checks truth: "Possible fallacies", "Possible biases" and "Other points".

### Requirement 2: Carousel card and controls

**User Story:** As a reader, I want each carousel to be a compact card with arrows at its edges, so that I can browse one finding at a time with a mouse, touch or keyboard.

#### Acceptance Criteria

1. THE Panel SHALL render each Carousel_Card at the full width of the Panel content area, with the previous arrow at its left edge, the next arrow at its right edge, and the Slide between them.
2. THE Panel SHALL size each arrow button to at least 44 by 44 CSS pixels and center it vertically in the Carousel_Card.
3. THE Panel SHALL give each arrow button an accessible name that states its direction and its Carousel, for example "Previous finding in Possible fallacies".
4. THE Panel SHALL draw each arrow as an inline SVG icon with `aria-hidden="true"`, and SHALL NOT use a Unicode arrow character or emoji as the icon.
5. THE Panel SHALL show the position of the current Finding in the Carousel_Label as "N / M" and SHALL provide the text "Finding N of M" to assistive technology.
6. WHEN the Reader activates the next arrow on the last Finding, THE Panel SHALL show the first Finding, and WHEN the Reader activates the previous arrow on the first Finding, THE Panel SHALL show the last Finding.
7. WHEN the Reader presses the Left Arrow or Right Arrow key while an arrow button of a Carousel has focus, THE Panel SHALL move that Carousel to the previous or next Finding.
8. WHEN the Reader moves a Carousel to another Finding, THE Panel SHALL keep keyboard focus on the control the Reader used.
9. WHILE a Carousel holds fewer than two Findings, THE Panel SHALL disable both arrow buttons of that Carousel.
10. THE Panel SHALL show one Slide at a time in each Carousel and SHALL set `hidden`, `aria-hidden="true"` and `inert` on every other Slide of that Carousel.
11. THE Panel SHALL expose each Carousel with `role="group"`, `aria-roledescription="carousel"` and an accessible name derived from its Carousel_Label.
12. WHEN the Reader moves a Carousel to another Finding, THE Panel SHALL announce "<label>: Finding N of M" through one shared polite live region.
13. THE Panel SHALL NOT advance any Carousel automatically.
14. WHILE the `prefers-reduced-motion: reduce` media query matches, THE Panel SHALL change Slides, expand cards and collapse cards without a transition or animation.
15. WHEN the Panel restores a Cache_Entry, THE Panel SHALL show each Carousel at the position stored in `viewState.positions` for its Section, clamped to the Carousel length.

### Requirement 3: Empty carousels and the zero-findings state

**User Story:** As a reader, I want a quiet note when nothing was flagged in a group, so that the three-card layout stays stable and I know the group was checked.

#### Acceptance Criteria

1. WHEN a Section holds no Findings while another Section holds at least one, THE Panel SHALL keep that Carousel visible and show the text "Nothing flagged here" inside its Carousel_Card.
2. WHILE a Carousel is an Empty_Carousel, THE Panel SHALL disable both arrow buttons, hide the Expand_Toggle and show the count 0 in the Carousel_Label.
3. WHEN the analysis returns zero Findings, THE Panel SHALL show the text "Gabriel found no concrete points to flag in this text." in `#empty-findings` and SHALL hide the container of the three Carousels.
4. WHILE the Panel is in the Zero_Findings_State, THE Panel SHALL keep the Conversation section visible.
5. WHEN the Panel moves between the Zero_Findings_State and a state with Findings, THE Panel SHALL show or hide `#empty-findings` and the container of the three Carousels accordingly each time.
6. THE Panel SHALL clear the carousel text, counts and expanded state when the analysis is forgotten or replaced.

### Requirement 4: Compact cards and in-place expansion

**User Story:** As a reader, I want each card to stay small until I ask for more, so that three findings fit on screen and I can still reach the evidence.

#### Acceptance Criteria

1. THE Panel SHALL show in the Collapsed_State only the category and title of the current Finding, in one head block of at most two lines, and the detail text clamped to two lines when the viewport height is below 660 CSS pixels and to three lines otherwise.
2. THE Panel SHALL NOT shorten, rewrite or truncate the stored text of a Finding. The clamp SHALL be a presentation rule on the full text.
3. WHILE a Carousel is in the Collapsed_State, THE Panel SHALL hide the evidence disclosure and the suggested-question button of its Slide from sight and from the tab order.
4. WHEN the Reader activates the Expand_Toggle of a Carousel, THE Panel SHALL switch that Carousel to the Expanded_State, change the toggle text to "Show less" and set `aria-expanded="true"` on the toggle.
5. WHEN a Carousel is in the Expanded_State, THE Panel SHALL show the full detail without a line clamp, the "View quote" or "View quotes" disclosure (collapsed by default), and the suggested-question button.
6. WHEN a Carousel is in the Expanded_State, THE Panel SHALL keep each quote's "Show passage on page" control inside the evidence disclosure, as it is today.
7. WHEN a Carousel is in the Expanded_State, THE Panel SHALL cover the area of all three Carousels with that Carousel's Carousel_Label and Carousel_Card, without changing the height of the Analysis_View.
8. WHILE one Carousel is in the Expanded_State, THE Panel SHALL set `inert` and `aria-hidden="true"` on the other two Carousels.
9. WHILE the content of an expanded Slide is taller than the space of the Expanded_State, THE Panel SHALL make that Slide, and only that Slide, scroll vertically, with `tabindex="0"`, `role="region"` and an accessible name.
10. WHEN the Reader activates "Show less", THE Panel SHALL return the Carousel to the Collapsed_State, set `aria-expanded="false"` and restore the toggle text "Show more".
11. WHEN the Reader presses the Escape key while focus is inside an expanded Carousel, THE Panel SHALL collapse that Carousel and move focus to its Expand_Toggle.
12. WHEN the Reader moves an expanded Carousel to another Finding, THE Panel SHALL collapse the Carousel before showing the new Slide.
13. WHEN the Reader activates the suggested-question button, THE Panel SHALL copy the Finding's suggested question into the question textarea and move focus to the textarea, as it does today.
14. THE Panel SHALL NOT store the expanded state in the Cache_Entry.
15. THE Panel SHALL keep at most one Carousel in the Expanded_State at any moment.

### Requirement 5: Layout and no-scroll fit

**User Story:** As a reader, I want the whole analysis to fit the side panel at once, so that I never scroll to find a finding or its arrows.

#### Acceptance Criteria

1. WHILE the viewport is a Supported_Viewport and the Conversation has no turns, THE Panel SHALL show the source title, three Carousel_Labels, three Carousel_Cards, the Conversation section and the footer without a vertical or horizontal scrollbar.
2. THE Panel SHALL size each Carousel_Card in the Collapsed_State between 92 and 128 CSS pixels tall, computed from the viewport height so that the stack, the Conversation section and the footer fit at a viewport height of 600 CSS pixels.
3. WHILE the viewport height is 660 CSS pixels or more, THE Panel SHALL show the "Your question" label above the textarea.
4. WHILE the viewport height is below 660 CSS pixels, THE Panel SHALL keep the "Your question" label available to assistive technology and SHALL hide it visually.
5. THE Panel SHALL reduce the `#source` title to 22 CSS pixels with a two-line clamp while results are shown, and SHALL keep the large centered title for the start, empty and loading states.
6. WHEN the Conversation has at least one turn, THE Panel SHALL make `#turns-region` scrollable with a minimum height of 96 CSS pixels and SHALL keep the Analysis_View free of scrollbars.
7. WHEN the Conversation has at least one turn and the viewport height is below 700 CSS pixels, THE Panel SHALL let the browser's default page scrolling apply, and no element other than `#turns-region` and an expanded Slide SHALL use `overflow:auto`.
8. IF the viewport is smaller than a Supported_Viewport, THEN THE Panel SHALL let the browser's default page scrolling apply instead of clipping content.
9. THE Panel SHALL NOT call `scrollIntoView`, `scrollTo` or `scrollBy`, and SHALL assign `scrollTop` only on `#turns-region`.
10. THE `src/panel.css` file SHALL use `overflow:auto` and `max-height` only on `#turns-region.scrolls` and `.slide.expanded-scroll`.

### Requirement 6: Conversation section follows the sketch

**User Story:** As a reader, I want the question form below the cards to match the sketch, so that asking a follow-up is obvious.

#### Acceptance Criteria

1. THE Panel SHALL show, in this order below the Carousels: the heading "Conversation", the turns, the label "Your question", a textarea and a full-width "Ask" button.
2. THE Panel SHALL keep the textarea `id="question"`, the form `id="ask"`, the button `id="send"` and the `maxlength` of 1200.
3. WHILE the Conversation has no turns, THE Panel SHALL show `#turns-region` without a scrollbar and without reserving height.
4. WHEN a follow-up answer is added, THE Panel SHALL scroll `#turns-region`, and no other element, so that the newest answer is visible.
5. THE Panel SHALL keep "Show more" and "Show less" on follow-up answers longer than three lines, with the existing behavior.

### Requirement 7: Existing behavior stays intact

**User Story:** As a developer, I want the redesign to leave every other feature working, so that nothing regresses.

#### Acceptance Criteria

1. THE Panel SHALL keep the loading dialog, the friendly comment with the "Analyze this page anyway" button, the empty and start states, the upload footer and the `#status` and `#info` messages with their current behavior.
2. THE Panel SHALL keep restoring a valid Cache_Entry without calling the Analysis_Service, and SHALL keep discarding an invalid or changed entry as today.
3. THE feature SHALL leave `src/cache.js`, `src/background.js`, `src/extract.js`, `src/context.js`, `src/manifest.json` and every file under `server/` unchanged.
4. THE Panel SHALL keep writing `viewState.selectedSection` with a valid Section name and SHALL ignore its stored value when rendering.
5. THE Panel SHALL keep writing `viewState.positions` when the Reader moves a Carousel, and SHALL keep the draft question in `viewState.draftQuestion`.
6. THE Panel SHALL keep the element ids `results`, `empty-findings`, `chat`, `turns-region`, `turns`, `question`, `ask`, `send`, `carousel-live`, and the per-Section ids `carousel-<key>`, `prev-<key>`, `next-<key>`, `position-<key>` and `slide-<key>` for the keys `fallacies`, `biases` and `other`.
7. THE feature SHALL NOT add a dependency, a font file or an image asset.

### Requirement 8: Visual design system

**User Story:** As a reader, I want the panel to look calm and finished, so that I can trust it and scan it quickly.

#### Acceptance Criteria

1. THE `src/panel.css` file SHALL begin with a comment that documents the Design_System: color tokens, type scale, spacing scale, radii, elevation, focus ring and state styles.
2. THE Panel SHALL keep the existing brand palette (`--ink:#172335`, `--muted:#526074`, `--line:#bac4d0`, `--paper:#f3f5f8`, `--accent:#142337`, `--tint:#e3e8ef`) and the Georgia display face with the system sans body face.
3. THE Panel SHALL use a fixed type scale of 12, 14, 16 and 22 CSS pixels for the carousel and conversation roles, with the existing 36 CSS pixel size reserved for the start, empty and loading titles.
4. THE Panel SHALL use a 4 CSS pixel spacing base with the steps 4, 8, 12, 16 and 24.
5. THE Panel SHALL draw each Carousel_Card as one surface with a 1 CSS pixel border, an 8 CSS pixel radius and a soft shadow with a vertical offset and a blur, and SHALL NOT nest a card inside a card.
6. THE Panel SHALL NOT use a one-sided colored border, a gradient text, a hard offset shadow or decorative glass blur on the cards or the Carousel_Labels.
7. THE Panel SHALL distinguish the three Carousels by a drawn SVG glyph and the label text in each Carousel_Label, and SHALL use the same neutral surface treatment for all three cards.
8. THE Panel SHALL style arrow buttons with default, hover, active, focus-visible and disabled states, using the accent color for the icon, a tint background on hover, and reduced contrast with a default cursor when disabled.
9. THE Panel SHALL show a 2 CSS pixel focus ring in the accent color with a 2 CSS pixel offset on every interactive element, and SHALL NOT remove it for mouse users.
10. THE Panel SHALL theme the browser surfaces it controls: `::selection`, `caret-color`, `accent-color` and `scrollbar-color` for the two scroll regions.
11. THE Panel SHALL keep the sketch's grey blocks as layout placeholders only and SHALL NOT use grey as a card fill; the card surface is white on the `--paper` ground.

### Requirement 9: Accessibility

**User Story:** As a reader who uses a keyboard or a screen reader, I want the redesigned panel to be fully usable, so that the new layout does not lose any access.

#### Acceptance Criteria

1. THE Panel SHALL keep text contrast at 4.5:1 or better for text up to 18 CSS pixels and 3:1 or better for large text, for every text and background pair in the Design_System.
2. THE Panel SHALL keep non-text interface boundaries that identify a control, such as the textarea border and the arrow icons, at 3:1 or better against the adjacent color.
3. THE Panel SHALL provide a text label for every control, including the arrow buttons, the Expand_Toggle and the glyphs, so that assistive technology never depends on an icon alone.
4. THE Panel SHALL follow the visual order in the DOM and tab order: title, Possible fallacies, Possible biases, Other points, Conversation, footer.
5. THE Panel SHALL give each Expand_Toggle `aria-controls` that names its Slide container and `aria-expanded` that reflects its state.
6. WHILE a Carousel is in the Expanded_State, THE Panel SHALL keep focus inside that Carousel or on its Expand_Toggle.
7. THE Panel SHALL keep the live region `#carousel-live` polite and atomic, and SHALL clear it in the Zero_Findings_State.

### Requirement 10: Tests and verification

**User Story:** As a developer, I want automated evidence for the new structure and a rendered check of the layout, so that the redesign can be trusted and maintained.

#### Acceptance Criteria

1. THE test suite SHALL replace every assertion that names `sections-tabs`, `tab-<key>`, `tab-<key>-count` or `panel-<key>` with assertions that describe the stacked structure.
2. THE test suite SHALL include a fake-DOM harness that runs the unmodified `src/panel.js` and covers: Display_Order, one visible Slide per non-empty Carousel, Empty_Carousel note and disabled arrows, Zero_Findings_State, arrow navigation with wrap-around, arrow-key navigation, the Expand_Toggle, Escape handling, inert state of the other Carousels, and restoring positions from a Cache_Entry.
3. THE test suite SHALL include property tests, each running at least 100 iterations, for the Correctness Properties in `design.md`.
4. THE test suite SHALL include static checks of `src/panel.html` and `src/panel.css` for the removed tab structure, the required ids and roles, the 44 by 44 arrow size, the scroll-selector allow-list and the Design_System comment.
5. THE `npm test` command SHALL pass after the change, with every existing test that is not tied to the tab structure unchanged.
6. THE verification SHALL include a rendering check in headless Chromium at 360 by 600, 360 by 710 and 420 by 700 that reports whether the document has a scrollbar, the card heights, the arrow sizes and a screenshot, and SHALL report plainly when no browser is available.
7. THE verification SHALL run the impeccable detector once over the changed panel files after the UI is finished, and SHALL treat its findings as evidence to inspect, not as proof of quality.
8. THE `npm run build` command SHALL produce a `dist/` that contains the new `panel.html`, `panel.css` and `panel.js`.
