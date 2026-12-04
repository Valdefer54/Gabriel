# Design Document

## Overview

This design implements `requirements.md` for the Gabriel side panel. The tabbed findings area becomes three stacked carousel cards that are visible at the same time, in this order: Possible fallacies, Possible biases, Other points. Each card has its arrows at its left and right edges, one finding in the middle, and a small label row above it. The Conversation form sits below the cards. The implementation language is JavaScript (ES modules, plain DOM, no dependency), matching the existing panel.

Scope of change:

| File | Change |
| --- | --- |
| `src/panel.html` | Replace the tablist/tabpanel markup with three carousel blocks and a wrapper; drop the "Reading notes" heading. |
| `src/panel.css` | Add the Design_System comment and tokens; replace tab and control styles; add the card, arrow, expanded-state and fit rules. |
| `src/panel.js` | Render, navigate and expand the three carousels; remove tab selection code. |
| `src/sections.js` | Add one export, `SECTION_DISPLAY`. Nothing existing changes. |
| tests | Update tab-pinned assertions; add a shared fake-DOM harness and new tests. |
| unchanged | `src/cache.js`, `src/background.js`, `src/extract.js`, `src/context.js`, `src/manifest.json`, `server/`. |

### Design process and impeccable context

- The skill launcher `.kiro/skills/impeccable/scripts/impeccable context` ran from the parent directory without installing anything. It reported no `PRODUCT.md` and no `DESIGN.md`. The skill's rule for a scoped change to existing code is to proceed on the incumbent implementation and offer `init` afterward, so this spec does not write either file. The design system below is recorded in this document and, at implementation time, in the top comment of `src/panel.css`.
- Mode: **Operate**. The Reader is in a task (checking a page) and returns often. Scanability, familiar affordances and restraint outrank expression. Brand shows in precise details, not in decoration.
- The craft floor (`reference/craft-floor.md`) was read. Its refusals that apply here are built into the design: no icon-plus-heading-plus-text card grid as structure, no nested cards, no kicker above a heading, no one-sided colored border on a rounded box, no hard offset shadow, no Unicode glyphs standing in for icons, no gradient text, no glass. The position text "1 / 3" is information the Reader needs, so it is not a decorative section number.
- Observation outside scope: the existing `#friendly` box uses a left border bar, which the craft floor refuses. It is not part of this feature and stays as is. A follow-up polish pass can address it.

### Key design decisions

| Decision | Choice | Reason |
| --- | --- | --- |
| Internal Section names | Unchanged (`Biases`, `Fallacies`, `Other points`). A new `SECTION_DISPLAY` list gives order, element key and visible label. | `cache.js` validates these names and tests pin them. A display-only list avoids touching the cache contract. |
| `viewState.selectedSection` | Kept in the Cache_Entry, written as a valid value, ignored on read. | `isValidEntry` requires it; old entries keep restoring; zero cache edits. |
| Expansion | The expanded carousel spans all three grid rows and covers the other two (made `inert`). Only its Slide scrolls, and only when needed. | Layout stays stable, the height budget is known without measuring, and arrows stay at the card edges. A growing card would push the Conversation out of view. |
| Where "Show more" lives | One Expand_Toggle per carousel, in the label row. | A per-card inline button needs its own row (about 24 px) that three cards cannot afford at a height of 600 px. |
| Section differentiation | Drawn SVG glyph plus label text plus count. Same neutral card for all three. | Color alone is not enough for accessibility, and three accent colors would be decoration. |
| Card height | `clamp(92px, (100dvh − K) / 3, 128px)` where K is a fixed-chrome constant, set per height band. | One formula fits 600 to 710 px without a media query per size. |
| Conversation with turns on short viewports | Below 700 px of height, browser page scroll applies. | Three cards cannot share 600 px with a useful turns region. This is assumption A7. |
| Detail clamp | CSS `line-clamp` driven by `--detail-lines` (2 below 660 px of height, 3 otherwise). The full text stays in the DOM. | Meets "never shorten stored text" and needs no measuring script. |

## Architecture

### Visual structure (360 px wide, top to bottom)

```text
┌────────────────────────────────────────┐ 
│          Page title, Georgia 22        │  #source (h1), centered, 2-line clamp
│                                        │
│ ◇ Possible fallacies  2      1 / 2  ⌄ │  carousel label row (glyph, label, count, position, toggle)
│ ┌────────────────────────────────────┐ │
│ │ ‹   Possible fallacy · Title…    › │ │  card: 44 px arrow columns at the edges
│ │     Detail text clamped to 2–3     │ │
│ │     lines …                        │ │
│ └────────────────────────────────────┘ │
│ ◇ Possible biases     1              ⌄ │
│ ┌────────────────────────────────────┐ │
│ │ ‹   Opinion · Title…             › │ │
│ └────────────────────────────────────┘ │
│ ◇ Other points        0                │
│ ┌────────────────────────────────────┐ │
│ │ ‹        Nothing flagged here    › │ │  disabled arrows, no toggle
│ └────────────────────────────────────┘ │
│ ──────────────────────────────────────  │  1 px divider
│ Conversation                           │
│ Your question                          │  sr-only below 660 px of height
│ [ textarea                           ] │
│ [               Ask                  ] │
│        Upload a file · PDF, DOCX …     │  footer
└────────────────────────────────────────┘
```

The glyph, count and toggle in the diagram are schematic. The toggle is a text button ("Show more"), not a chevron; the arrows `‹` `›` are drawn SVG icons.

### Rendering flow

```mermaid
flowchart TD
    A[renderFindings] --> B{findings.length == 0?}
    B -- yes --> C[show #empty-findings, hide #carousels, clear live region]
    B -- no --> D[partitionFindings]
    D --> E[for each entry of SECTION_DISPLAY]
    E --> F{section empty?}
    F -- yes --> G[note: Nothing flagged here, arrows disabled, toggle hidden]
    F -- no --> H[render every finding card, show one by position]
    G --> I[update count and position]
    H --> I
    I --> J[collapse any expanded carousel, clear inert]
```

### Layout mechanics

`#carousels` is a CSS grid with one column and three rows of equal fixed height. Each `.carousel` is placed in its row by `:nth-child`. The expanded carousel gets `grid-row: 1 / 4`, which overlaps the other two rows, so no element leaves the flow and the Analysis_View height does not change.

```text
#carousels            display:grid; grid-template-rows: repeat(3, var(--row-h)); row-gap: var(--space-2)
  .carousel           display:flex; flex-direction:column; min-height:0
    .carousel-head    label row, 20 px tall
    .carousel-card    grid-template-columns: 44px 1fr 44px; height: var(--card-h)
      .carousel-arrow (prev)   44 x 44, align-self:center
      .slide                   min-width:0; the current finding article
      .carousel-arrow (next)   44 x 44, align-self:center
  .carousel.is-expanded       grid-row: 1 / 4; z-index: 1; background: var(--paper)
                              .carousel-card height: auto; flex: 1 1 auto; min-height:0
```

`--row-h` is the label row (20 px) plus 4 px plus `--card-h`. The row gap of 8 px separates groups; the 4 px between a label and its card binds the label to its card by proximity.

### Height budget (CSS pixels, 360 px wide)

Two bands. Short is a viewport height below 660. Tall is 660 or more.

| Part | Short | Tall |
| --- | --- | --- |
| Main padding top and bottom | 8 + 4 | 8 + 4 |
| Title (22 px, up to 2 lines at 26 px) plus 4 px margin | 56 | 56 |
| Three label rows (20 px) plus three 4 px label gaps | 72 | 72 |
| Two 8 px row gaps | 16 | 16 |
| Divider and spacing above Conversation | 8 | 8 |
| Conversation heading (18) plus 4 px | 22 | 22 |
| "Your question" label (18) plus 4 px | 0 (sr-only) | 22 |
| Textarea | 44 | 56 |
| Ask button (44) plus 8 px gap | 52 | 52 |
| Footer | 28 | 28 |
| **Fixed total K** | **about 324** | **about 358** |

`--card-h: clamp(92px, calc((100dvh - var(--k)) / 3), 128px)` with `--k: 324px` in the short band and `--k: 358px` in the tall band.

| Viewport height | Band | Card height | Result |
| --- | --- | --- | --- |
| 600 | short | 92 (minimum; formula gives 92) | total 600, fits with 0 px spare |
| 659 | short | 111 | fits |
| 660 | tall | 100 | fits |
| 710 | tall | 117 | fits |
| 742 or more | tall | 128 (maximum) | fits |

The constants are measured values at design time. The rendering check task measures the real totals and adjusts `--k` (and nothing else) if the document overflows.

A one-line title leaves 26 px of slack at 600 px. A title longer than two lines is clamped with an ellipsis and carries the full text in a `title` attribute.

### Expanded state

- Activating the Expand_Toggle adds `is-expanded` to the carousel, sets `aria-expanded="true"` on the toggle, and sets `inert` plus `aria-hidden="true"` on the other two carousels.
- The expanded carousel is a full-height column: label row (toggle now reads "Show less"), then a card that fills the remaining height. At 600 px of height the stack is 3 × (20 + 4 + 92) + 2 × 8 = 364 px, so an expanded card has about 340 px for its Slide.
- Content order in an expanded Slide: category, title (no clamp), full detail (no clamp), the `details` element ("View quote" or "View quotes", collapsed by default, containing quotes and "Show passage on page"), then the suggested-question button.
- If the Slide content is taller than the card, the `.slide` element gets `expanded-scroll` (`overflow-y:auto`), `tabindex="0"`, `role="region"` and `aria-label="<label> finding details"`. The class is removed on collapse.
- Escape inside the carousel collapses it and focuses its toggle. Previous and next arrows stay on screen and collapse the card before moving.
- Nothing about the expanded state is written to the cache.

## Components and Interfaces

### `src/sections.js` (one addition)

```js
// Display metadata only. SECTIONS and every existing export stay as they are.
export const SECTION_DISPLAY = [
  { name: 'Fallacies',    key: 'fallacies', label: 'Possible fallacies', emptyNote: 'Nothing flagged here' },
  { name: 'Biases',       key: 'biases',    label: 'Possible biases',    emptyNote: 'Nothing flagged here' },
  { name: 'Other points', key: 'other',     label: 'Other points',       emptyNote: 'Nothing flagged here' }
];
```

`firstNonEmptySection` stays exported and tested. `panel.js` stops using it, because no section is "selected" any more.

### `src/panel.html`

The old id-scheme comment is replaced by the new one. The three blocks are written out in Display_Order and are identical except for the key and the glyph.

```html
<section id="results" hidden>
  <p id="empty-findings" hidden>Gabriel found no concrete points to flag in this text.</p>
  <div id="carousels">
    <section id="carousel-fallacies" class="carousel" role="group"
             aria-roledescription="carousel" aria-labelledby="label-fallacies"
             aria-describedby="position-text-fallacies">
      <div class="carousel-head">
        <h2 id="label-fallacies" class="carousel-label">
          <svg class="glyph" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">…</svg>
          <span>Possible fallacies</span>
          <span id="count-fallacies" class="carousel-count">0</span>
        </h2>
        <button id="more-fallacies" class="carousel-more" type="button"
                aria-expanded="false" aria-controls="slide-fallacies" hidden>Show more</button>
        <span id="position-fallacies" class="carousel-position" aria-hidden="true"></span>
        <span id="position-text-fallacies" class="sr-only"></span>
      </div>
      <div class="carousel-card">
        <button id="prev-fallacies" class="carousel-arrow" type="button"
                aria-label="Previous finding in Possible fallacies"><svg …aria-hidden="true"/></button>
        <div id="slide-fallacies" class="slide"></div>
        <button id="next-fallacies" class="carousel-arrow" type="button"
                aria-label="Next finding in Possible fallacies"><svg …aria-hidden="true"/></button>
      </div>
    </section>
    <!-- carousel-biases, carousel-other: same shape -->
  </div>
  <div id="carousel-live" class="sr-only" role="status" aria-live="polite" aria-atomic="true"></div>
</section>
```

Ids removed: `sections-tabs`, `tab-<key>`, `tab-<key>-count`, `panel-<key>`. Ids added: `carousels`, `label-<key>`, `count-<key>`, `more-<key>`, `position-text-<key>`. Ids kept: everything listed in Requirement 7.6. The Conversation section keeps its ids; its `<h2>` and form markup are unchanged except `rows` and the label class described under "Conversation".

Glyphs (authored SVG, 16 by 16, 1.5 stroke, `currentColor`, no fill):

| Section | Glyph idea | Meaning |
| --- | --- | --- |
| Possible fallacies | A path that forks and breaks (two segments with a gap) | A reasoning step that does not connect |
| Possible biases | A tilted balance beam on a post | A lean in one direction |
| Other points | A circle with a short vertical mark | A note |

The glyphs are small and neutral. Distinction does not depend on them alone, because the label text is always present.

### `src/panel.js` changes

Removed: `selectSection`, the tab click and keydown handlers, `shownSection`, `setSelectedSection`, the `panel-<key>` and `tab-<key>` references, and the `firstNonEmptySection` import and use.

Kept unchanged: `partitionFindings`, `carouselReducer`, `collapsedText`, `conversationRegionState`, `addShowMore` (still used by `turnCard`), `appendEvidence`, `locate`, the cache read and write helpers, and `restoreCached` (it still copies `selectedSection` into `viewState`).

```js
import { SECTION_DISPLAY, partitionFindings, carouselReducer, collapsedText, conversationRegionState } from './sections.js';

const keyOf = name => SECTION_DISPLAY.find(item => item.name === name).key;
let expandedName;   // Section name of the one expanded carousel, or undefined

function renderFindings() { /* described below */ }
function showSlides(name, announceChange) { /* one visible slide, position text, arrows */ }
function moveFinding(name, action) { /* collapse, reduce, save position, show, announce */ }
function setExpanded(name, on) { /* toggle class, aria-expanded, text, inert on the others, slide scroll */ }
```

`renderFindings()`:

1. Unhide `#results` and `#chat`. Call `clearSlides()`, which empties each `slide-<key>`, resets `count-<key>` to `0`, clears position text, hides `more-<key>`, and collapses any expanded carousel.
2. If `findings.length === 0`: show `#empty-findings`, hide `#carousels`, clear and hide `#carousel-live`. Return.
3. Otherwise hide `#empty-findings`, show `#carousels` and `#carousel-live`, and call `partitionFindings(findings)`.
4. For each entry of `SECTION_DISPLAY`: write the count to `count-<key>`. If the section is empty, append `<p class="empty-note">Nothing flagged here</p>` to the slide and disable both arrows. Otherwise append one `findingCard` per finding with `dataset.finding = '1'`, show the toggle, and call `showSlides`.

`findingCard(finding)` builds one `article`:

```text
article
  div.card-head            (h3 with span.cat "Possible bias" + " · " + span title; the category part is omitted when absent)
  p.detail                 full text, clamped by CSS while collapsed
  details.evidence         "View quote" / "View quotes" (existing appendEvidence, unchanged)
  button.suggestion        the suggested question (existing behavior)
```

`.evidence` and `.suggestion` are hidden by CSS unless the carousel has `is-expanded`, so they leave the tab order while collapsed. `findingCard` no longer calls `addShowMore`.

`showSlides(name, announceChange)`: clamp the stored position with `positionOf(name)`, mark exactly one card visible and the others `hidden`, `aria-hidden="true"` and `inert`, write `N / M` to `position-<key>` and `Finding N of M` to `position-text-<key>`, disable both arrows when the length is below two, and announce `"<label>: Finding N of M"` in `#carousel-live` when `announceChange` is true.

`moveFinding(name, action)`: if the section has fewer than two findings, return. Collapse the carousel if expanded. Compute the next position with `carouselReducer`, write it to `viewState.positions[name]`, call `setPosition` to save, and call `showSlides(name, true)`.

Event wiring, per `SECTION_DISPLAY` entry: click on `prev-<key>` and `next-<key>` calls `moveFinding`; keydown `ArrowLeft` and `ArrowRight` on either arrow does the same and calls `preventDefault`; click on `more-<key>` calls `setExpanded`; keydown `Escape` on the `carousel-<key>` group, when expanded, collapses it and focuses `more-<key>`.

`setExpanded(name, on)`: updates `expandedName`; toggles `is-expanded` on `carousel-<key>`; sets `aria-expanded` and the text on `more-<key>`; for the other two carousels, sets or clears `inert` and `aria-hidden`; and calls `refreshSlideScroll` so the Slide scrolls only when its content overflows. Turning one carousel on while another is expanded first collapses the other, which keeps at most one expanded.

`refreshSlideScroll(slide)` keeps its current role and name behavior, but the open test becomes "the carousel is expanded and `scrollHeight > clientHeight + 1`". The `toggle` listener on `details` stays so that opening a long quote list re-measures.

### Conversation section

The markup keeps its ids. Changes are CSS only, plus `rows="2"` staying as is. The label `Your question` is visible at 660 px of height or more and uses the `sr-only` pattern below that (a media query applies the same clip rules as `.sr-only`, so the label stays in the accessibility tree). `#turns-region` keeps `scrolls` once `conversationRegionState(turns.length).conversationScrolls` is true.

When `#turns-region.scrolls` exists and the viewport height is below 700 px, the fixed page height is released:

```css
@media (min-width:360px) and (max-height:699px) {
  :root:has(#turns-region.scrolls) body { height:auto; min-height:100dvh; overflow:visible }
}
```

At 700 px or more the turns region takes the remaining height (`flex:1 1 0; min-height:96px`) and the cards use their minimum height while turns exist (`:root:has(#turns-region.scrolls) { --card-h: 92px }`).

## Design System

This section is the source for the Design_System comment at the top of `src/panel.css`.

### Color tokens

Existing tokens stay. Two additions: a stronger control border and a card surface.

| Token | Value | Role |
| --- | --- | --- |
| `--ink` | `#172335` | Primary text |
| `--muted` | `#526074` | Secondary text, count, position, category |
| `--line` | `#bac4d0` | Dividers and card border (decorative, not a control boundary) |
| `--line-strong` (new) | `#7a889b` | Textarea border and any control boundary |
| `--paper` | `#f3f5f8` | Panel ground |
| `--surface` (new) | `#ffffff` | Card and textarea fill |
| `--accent` | `#142337` | Primary button, arrow icons, toggle text, focus ring |
| `--tint` | `#e3e8ef` | Hover and pressed backgrounds |

Computed contrast ratios (WCAG 2.1, relative luminance):

| Pair | Ratio | Requirement met |
| --- | --- | --- |
| `--ink` on `--surface` | 15.81 | AA text |
| `--ink` on `--paper` | 14.48 | AA text |
| `--muted` on `--surface` | 6.39 | AA text |
| `--muted` on `--paper` | 5.85 | AA text |
| `--muted` on `--tint` | 5.19 | AA text |
| `--accent` on `--surface` | 15.85 | AA text, icons |
| `--accent` on `--tint` | 12.87 | AA text, icons (hover) |
| `#ffffff` on `--accent` | 15.85 | Primary button text |
| `--line-strong` on `--surface` | 3.61 | 3:1 for the textarea boundary |
| `--line-strong` on `--paper` | 3.30 | 3:1 |
| `--line` on `--surface` | 1.77 | Not relied on: the card is not a control, and its edge is also carried by the shadow and the ground change |

The color is restrained: one dark accent, tints of one hue, no per-section colors. The only saturated color on the panel stays the accent button. The sketch's grey blocks are layout placeholders; the card fill is white on the `--paper` ground.

### Type scale

One sans family for UI and body, Georgia for the page title, the finding title, quotes and the large state titles. Fixed pixel values, no fluid type in the carousel area. The ratio between steps is about 1.15 to 1.4, with weight and tone doing part of the work.

| Role | Face | Size / line | Weight | Where |
| --- | --- | --- | --- | --- |
| State title (start, empty, loading) | Georgia | 36 / 40 | 400 | `#source` when `#results` is hidden (existing) |
| Page title | Georgia | 22 / 26 | 600 | `#source` while results are shown, balanced, 2-line clamp, tracking −0.02em |
| Finding title | Georgia | 16 / 20 | 600 | `.card-head` |
| Section label | system sans | 14 / 20 | 650 | `.carousel-label`, `#chat h2` (same role, same style) |
| Body, detail, form, buttons | system sans | 14 / 18 | 400 / 600 | `.detail`, textarea, buttons |
| Meta | system sans | 12 / 16 | 400 | category part of the head, count, position |
| Quote | Georgia | 14 / 20 | 400 | `blockquote` inside expanded cards |

The body size of 14 px is below the web default of 16 px. This is a dense Operate role in a side panel that has three cards at once. The floor for any text is 12 px, and nothing relies on 12 px text for essential content. Detail text uses `text-wrap: pretty`; headings use `text-wrap: balance`. Line length is bounded by the card width: a 232 px text column holds about 32 to 40 characters per line, far below the 75 character limit.

### Spacing, radii and elevation

| Token | Value | Use |
| --- | --- | --- |
| `--space-1` | 4px | Label to card, glyph to text |
| `--space-2` | 8px | Between carousels, card padding, field gaps |
| `--space-3` | 12px | Main horizontal padding at 360 px |
| `--space-4` | 16px | Above the Conversation divider |
| `--space-6` | 24px | Reserved for the start and empty states |
| `--radius-card` | 8px | Carousel_Card, textarea |
| `--radius-control` | 6px | Buttons (existing) |
| `--shadow-card` | `0 1px 2px rgb(23 35 53 / .10), 0 2px 6px rgb(23 35 53 / .06)` | Card elevation: offset plus blur, no hard edge |
| `--shadow-expanded` | `0 4px 12px rgb(23 35 53 / .16)` | Expanded carousel over the stack |

Spacing rhythm: tight inside a group (label to card 4 px, inside the card 8 px), generous between groups (8 px between carousels, a 1 px divider and 16 px above Conversation). Main horizontal padding becomes 12 px at 420 px of width or less (`clamp(12px, 3.5vw, 32px)`), so the card spans the full panel width of the sketch.

### Components and states

Carousel_Card: white `--surface`, `1px solid var(--line)`, `--radius-card`, `--shadow-card`, `padding: 0` (the arrow columns and the Slide set their own padding), grid `44px 1fr 44px`, height `var(--card-h)`. The Slide has `padding: 8px 0`, `overflow: hidden`, and the head and detail inside it.

Arrow button (`.carousel-arrow`):

| State | Style |
| --- | --- |
| Default | 44 × 44, transparent background, no border, `--accent` stroke icon (20 px, 2 px stroke, round caps), `align-self: center` |
| Hover | Background `--tint`, radius `--radius-control`, 120 ms ease-out background transition |
| Active | Background `#d3dbe6`, icon unchanged |
| Focus-visible | `outline: 2px solid var(--accent); outline-offset: -2px` (inside the card, so the card edge does not clip it) |
| Disabled | Icon at 40% opacity, `cursor: default`, no hover background. Disabled controls are exempt from contrast rules and the state is also exposed through `disabled` |

Expand_Toggle (`.carousel-more`): text button, 14 px weight 600, `--accent`, underline offset 3 px, min size 32 × 32, hover background `--tint`, same focus ring (offset 2 px). It sits at the right of the label row, before the position text.

Position (`.carousel-position`): 12 px, `--muted`, tabular numerals, right-aligned.

Carousel_Label (`.carousel-label`): flex row, 14 px weight 650, `--ink`. The glyph is `--muted`. The count is 12 px `--muted` with tabular numerals, preceded by a 4 px gap. No uppercase, no letter-spacing, no badge shape.

Title: transparent ground, `--ink`, centered. It is a quiet title, not a dark header: the panel has no header bar today, and a dark band would cost about 40 px that three cards need.

Textarea: `--surface`, `1px solid var(--line-strong)`, `--radius-card`, 14 px, `resize: none`, `min-height: 44px` (short band) or `56px` (tall band), `caret-color: var(--accent)`.

Ask button: the existing `.primary` style, full width.

Focus ring: one rule for the whole panel, `2px solid var(--accent)` with `outline-offset: 2px`, and `-2px` for controls inside clipped containers (arrows, `.slide`, `#turns-region`).

Motion: 120 ms ease-out on arrow hover background; 150 ms ease-out opacity (0 to 1) on the shown Slide; the expanded carousel appears without animation. All three are removed by `@media (prefers-reduced-motion: reduce)`. There is no autoplay and no entrance choreography.

Browser surfaces:

```css
::selection { background: var(--tint); color: var(--ink) }
textarea, input { caret-color: var(--accent); accent-color: var(--accent) }
#turns-region, .slide.expanded-scroll { scrollbar-color: var(--line-strong) transparent; scrollbar-width: thin }
```

These use standard properties, not custom scrollbar chrome.

### Section differentiation without color

Each label row has the same structure: glyph, label text, count. The glyph differs per section, the text differs per section, and the order is fixed. A Reader who cannot see color, or who sees the panel in grayscale, loses nothing. The cards use one neutral treatment so that the hierarchy is "three equal peers", which matches how the model's output is shaped.

### Density at 360 px

Center column width inside a card: 360 − 24 (main padding) − 88 (arrow columns) = 248 px, minus 8 px padding on each side = 232 px for text. At 14 px this is about 32 characters per line. A finding head with a 24-character title fits one line; a 40-character title uses two. The detail shows two lines (short band) or three lines (tall band), about 64 or 96 characters before the clamp. The Expand_Toggle is always available to read the rest.

## Data Models

No new stored data. The Cache_Entry is unchanged.

```text
viewState = {
  selectedSection: 'Biases',                      // written as a valid name, ignored when rendering
  positions: { Biases: n, Fallacies: n, 'Other points': n },   // 1-based, clamped on read
  draftQuestion: string
}
```

Panel memory (not stored): `expandedName: 'Biases' | 'Fallacies' | 'Other points' | undefined`.

Display metadata: `SECTION_DISPLAY` as defined above, with `name` as the key into `partitionFindings` and `viewState.positions`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The properties run against the real `src/panel.js` in a fake DOM (the style of `panel.empty.test.mjs`), with random findings lists generated from the nine model categories plus "no category". CSS rules, real layout, focus movement and the 44 pixel target size are not suitable for property tests; they are covered by static checks and by the rendering check.

**Reflection.** The prework produced these candidates: Display_Order, partition fidelity, count text, one visible Slide, hidden Slides inert, Empty_Carousel note, arrows disabled below two Findings, position text, wrap-around, arrow keys, live announcement, restore clamping, text fidelity, toggle state, inert-other, collapse on move, and at most one expanded. Merges: Display_Order, partition fidelity, count text and Empty_Carousel behavior are one property (render fidelity). One visible Slide, hidden Slides inert, disabled arrows and position text depend on the same render, so they join the same property. Wrap-around, arrow keys, position text after a move and the live announcement are one navigation property. Toggle state, inert-other, collapse on move and at most one expanded are one expansion property. Text fidelity stays separate because it varies over text content, not structure. Restore clamping stays separate because it varies over stored positions.

### Property 1: Render fidelity

*For any* list of findings with categories drawn from the nine model categories or omitted, after the Panel renders it with at least one finding, the three Carousels SHALL appear in Display_Order; each Carousel SHALL hold exactly the findings that `partitionFindings` assigns to its Section, in received order, and the sum across Carousels SHALL equal the input length; each Carousel's count text SHALL equal its finding count; each non-empty Carousel SHALL show exactly one Slide with every other Slide `hidden`, `aria-hidden="true"` and `inert`; each Empty_Carousel SHALL show the note "Nothing flagged here" with both arrows disabled and its Expand_Toggle hidden; and each non-empty Carousel with fewer than two findings SHALL have both arrows disabled.

**Validates: Requirements 1.1, 1.3, 1.4, 1.6, 2.9, 2.10, 3.1, 3.2**

### Property 2: Navigation wrap-around and bounds

*For any* Carousel with M findings (1 to 6) and any sequence of arrow-button clicks and ArrowLeft/ArrowRight key presses, the shown position SHALL stay between 1 and M, the visible text SHALL read "N / M" and the screen-reader text SHALL read "Finding N of M" for the shown position, the live region SHALL read "<label>: Finding N of M" after each move, and *for any* starting position and any N from 1 to M, N activations of next followed by N activations of previous SHALL return to the starting position.

**Validates: Requirements 2.5, 2.6, 2.7, 2.12**

### Property 3: Text fidelity

*For any* finding whose title, detail, category and question are arbitrary strings (including digits, negations, quotes, punctuation, newlines and non-ASCII characters), the text content of the rendered head, detail and suggested-question button SHALL equal the stored strings exactly, and the stored finding objects SHALL be unchanged after rendering, collapsing and expanding.

**Validates: Requirements 4.2**

### Property 4: Expansion exclusivity

*For any* sequence of Expand_Toggle activations, Escape presses and arrow moves across the three Carousels, at most one Carousel SHALL be expanded at any step; when one Carousel is expanded, the other two SHALL be `inert` with `aria-hidden="true"` and the expanded Carousel's toggle SHALL read "Show less" with `aria-expanded="true"`; when none is expanded, no Carousel SHALL be `inert` and every toggle SHALL read "Show more" with `aria-expanded="false"`; and any arrow move on an expanded Carousel SHALL leave it collapsed.

**Validates: Requirements 4.4, 4.8, 4.10, 4.11, 4.12, 4.15**

### Property 5: Restore clamps positions

*For any* valid Cache_Entry whose `viewState.positions` hold arbitrary integers of at least 1 and whose findings are arbitrary, restoring the entry SHALL show, for each non-empty Carousel, a position between 1 and that Carousel's length, equal to the stored position when it is in range and to the length when it exceeds it; and the restore SHALL succeed for any stored `selectedSection` value that `isValidEntry` accepts, without that value changing which Carousels are shown.

**Validates: Requirements 2.15, 7.4**

## Error Handling

- **Unknown or missing category.** `sectionFor` already sends it to "Other points". The head shows the title only when the category is absent.
- **Very long title or detail.** The head clamps to two lines and the detail to two or three lines in the Collapsed_State. The Expanded_State shows the full text and scrolls inside the Slide when it is taller than the stack.
- **Evidence without a page match.** `appendEvidence` behavior is unchanged: the quote stays visible and "Show passage on page" appears only where it works.
- **Stored position out of range.** `positionOf` clamps it on every render.
- **Old Cache_Entry.** An entry that holds a valid `selectedSection` restores normally, and the value is ignored.
- **Analysis replaced or forgotten while expanded.** `clearSlides()` collapses the expanded carousel and clears `inert` before new content renders, so no carousel is left inert.
- **Short viewport with turns.** Page scroll applies below 700 px of height (assumption A7), so no content is hidden.
- **Below the Supported_Viewport.** The fit rules sit in `@media (min-width:360px) and (min-height:600px)`, as today. Outside it the browser scrolls the page.
- **No `ResizeObserver`.** The panel already guards its use for follow-up answers; the carousel code does not depend on it.
- **No headless browser.** The rendering check task reports "no browser available" and the structural tests remain the evidence.

## Testing Strategy

**Fake-DOM harness.** The inline `FakeElement` and `installGlobals` of `panel.empty.test.mjs` move to a shared `panel.harness.mjs` (not matched by `node --test`). The harness gains: `querySelector` and `querySelectorAll` over the child tree for class and attribute selectors the panel uses, `classList.remove`, `contains` on the real tree, `dispatchEvent`-style helpers (`click()`, `key(name)`), a focus spy, and `inert` and `hidden` as plain properties. It builds the elements named in `panel.html` by reading the id list from the file, so a missing id fails the test.

**Unit and example tests.**

- `sections.display.test.mjs`: `SECTION_DISPLAY` lists each Section once, in the order Fallacies, Biases, Other points; its names equal `SECTIONS` as a set; labels contain no truth-claim words; `SECTIONS` order is unchanged.
- `panel-text.test.mjs` (updated): keep the DeepSeek notice, `<small>`, `scrollTop`, manifest, server and empty-text checks. Update the overflow allow-list test (selectors stay `#turns-region.scrolls` and `.slide.expanded-scroll`). Add static checks: no `role="tablist"`, `role="tab"` or `role="tabpanel"` in `panel.html`; each key has `carousel-`, `prev-`, `next-`, `more-`, `position-`, `slide-` and `label-` ids; the three keys appear in Display_Order; arrow buttons carry `aria-label` text and an `svg` with `aria-hidden="true"`; no Unicode arrow characters in the arrow buttons; `.carousel-arrow` declares 44 px width and height; the CSS has a first comment containing "Design system" and each token name; `prefers-reduced-motion` covers the new transitions; no `border-left` or `border-right` on `.carousel-card`, `.carousel-label` or `.slide`; no `background-clip:text`; every `box-shadow` has a non-zero blur.
- Contrast test: a small function computes WCAG ratios from the token values in `panel.css` and asserts the pairs in the Design System table.
- `panel.empty.test.mjs` (updated): zero-findings and non-zero tests use `#carousels` and `count-biases`; the transition test checks `#carousels` and `#empty-findings`.
- `panel.carousels.render.test.mjs`: examples for Display_Order, Empty_Carousel note, restore with positions, and Property 1, Property 3 and Property 5.
- `panel.carousels.nav.test.mjs`: examples for arrow-key handling, focus staying on the used control, and Property 2.
- `panel.carousels.expand.test.mjs`: examples for the toggle, Escape, suggested-question click, no stored expanded state, and Property 4.

**Property tests.** The project has no property-test library (`node_modules` holds `fflate` and `pdfjs-dist`), and the existing tests loop over random inputs by hand. These tests keep that convention: each property is a `node:test` case that runs at least 100 iterations with a seeded random generator (the seed is printed on failure), tagged with `Feature: panel-stacked-carousels, Property N: <title>`. No dependency is added.

**Rendering check.** `scripts/render-check.mjs` finds a headless browser in this order: `CHROME_BIN`, `chromium`, `chromium-browser`, `google-chrome`, `google-chrome-stable`, then the newest `~/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell`. On this machine the last one exists (Chrome for Testing 159) and runs. If none is found, the script prints "No browser available; rendering not verified" and exits with status 0 so it never blocks `npm test`. It is not part of `npm test`.

The script writes a harness page to the operating system's temp directory (never into the repository). The page links the real `src/panel.css` and `src/panel.js` by `file://` URL and defines a stub `chrome` object before the module loads (windows, tabs, scripting and `storage.session`), including a cached entry with sample findings, so the real `renderFindings` draws the cards. If module loading from `file://` is blocked, the script passes `--allow-file-access-from-files`; if the stub route still fails, it falls back to static sample markup copied from `panel.html` with cards filled in, and says so in its report. A small inline script writes measurements into the page, and the browser prints them with `--dump-dom`. The browser also writes a PNG per viewport with `--screenshot`.

For 360 × 600, 360 × 710 and 420 × 700 the report lists: `document.documentElement.scrollHeight` against `innerHeight`, `scrollWidth` against `innerWidth`, the height of each `.carousel-card`, the bounding box of each arrow (width and height at least 44), the order of the three labels, and whether `.carousel-card` heights stay within 92 and 128. Extra cases: one long-title finding, an empty Section, zero findings, and an expanded card with a long detail (the Slide must scroll and the arrows must stay visible).

After the UI is finished, run `.kiro/skills/impeccable/scripts/impeccable detect --json --changed` once from the parent directory (the launcher is available and needs no install; without git the three panel files are passed explicitly). Findings are inspected by hand and either fixed or recorded as an intentional exception. A clean result is not treated as proof of quality.

**Regression.** `npm test` must pass with all cache, context, section, server and site tests unchanged except the tests that pin the tab structure. `npm run build` must produce `dist/`. After building, reload the extension from `dist/` in `chrome://extensions`. Do not run the build inside `dist/`.
