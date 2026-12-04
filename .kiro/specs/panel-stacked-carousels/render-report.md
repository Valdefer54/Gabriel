# Render report: panel stacked carousels

- Command: `npm run render-check` (exit 0, all 7 cases pass after the fixes below)
- Browser: Google Chrome for Testing 159.0.8154.6 (chrome-headless-shell, from `~/.cache/ms-playwright`)
- Route: real. `src/panel.js` and `src/panel.css` loaded by `file://` URL with a stubbed `chrome` object and cached sample findings.
- Screenshots are written to a temp directory (`/tmp/gabriel-render-*/shot-*.png`), not kept in the repo.

## Measured numbers

| Case | Viewport | Document | Card heights | Arrows | Title height |
| --- | --- | --- | --- | --- | --- |
| sample | 360x600 | 360x600 (no overflow) | 92, 92, 92 | 44x44 all | 26 |
| sample | 360x710 | 360x710 | 115.3 x3 | 44x44 all | 26 |
| sample | 420x700 | 420x700 | 112 x3 | 44x44 all | 26 |
| long titles | 360x600 | 360x600 | 92 x3 | 44x44 all | 26 (one-line clamp) |
| empty section | 360x600 | 360x600 | 92 x3 | 44x44 all | 26 |
| zero findings | 360x600 | 360x600 | no cards | none | 26 |
| expanded, long detail | 360x600 | 360x600 | 340, 92, 92 | 44x44, visible and hittable | 26 |

Label order in every carousel case: Possible fallacies > Possible biases > Other points.

Manual geometry at 360x600 (sample): carousels 62 to 426, Conversation block starts at 427, Ask button ends at 561, footer 564 to 600. No overlap. At 360x710: carousels end 496, Conversation starts 500.

## Defects found and fixed (all in `src/panel.css`)

1. **Expanded carousel had zero width** (label as a vertical column of letters, card 2 px wide, overlapping Conversation). Cause: `.carousel.is-expanded` spans `grid-row: 1 / 4` while the other two carousels sit in rows 2 and 3 with an automatic column, so the grid created an implicit column and the expanded item got width 0. Fix: `grid-column: 1` on `.carousel`. The expanded card now fills the width and height, label row is horizontal, arrows sit at the card edges, "Show less" shows, and only the slide scrolls.
2. **Third card overlapped the Conversation heading in the normal state.** The fixed-chrome budget in `design.md` was short: the "Analysis by Gabriel · AI" line (`#status`, 16 + 20 px margins) and the footer file picker (52 px, 44 px target) were not counted, so `#results` shrank and clipped. Fixes: `#status` is now 16 px line height, 8 px bottom margin, centered; footer padding 0 and picker min height 36 px (the 32 px minimum from assumption A9); Conversation block compacted (chat top margin 4, heading margin 0, textarea bottom margin 8, ask margin 4 0 0); `#carousels` is `flex:none`.
3. **Two-line page title at 600 px of height did not fit.** Below 660 px of height the title now clamps to one line (the full text stays in the DOM). Tall band `--k` changed from 358 to 364 px so cards shrink by 2 px at 710 px instead of overlapping.
4. **Finding head wrapped badly** ("Insufficient evidence · No / source for the figure"): `text-wrap: balance` replaced by `pretty` on `.card-head`.

## What each screenshot shows

- **sample 360x600**: centered title, small centered disclosure line, three labeled cards (glyph, label, count, Show more, position) with chevrons at the card edges, a 1 px divider, "Conversation", textarea (placeholder), full-width Ask (disabled grey), footer. No scrollbar.
- **sample 360x710**: same layout, cards 115 px, detail text three lines, "Your question" label visible, textarea 56 px.
- **sample 420x700**: same, wider text column, detail two full lines.
- **long titles**: page title ellipsized on one line, long finding title clamped with an ellipsis, layout identical in size.
- **empty section**: Other points shows "Nothing flagged here", disabled arrows, no Show more toggle.
- **zero findings**: the empty-findings sentence, Conversation, Ask. Cards hidden.
- **expanded long detail**: Possible fallacies fills the stack with "Show less", full category, title and long detail, arrows at both edges, text scrolls inside the card only, Conversation below untouched.

## Judgment

Calm and finished at all sizes. Hierarchy reads in order: title, three equal cards, Conversation. Remaining notes, not changed:

- The render check measures `scrollHeight` of a document that has `overflow:hidden`, so it did not catch the overlap in defect 2. A check that compares the bottom of `#carousels` with the top of `#chat` would. This needs a change in `scripts/render-check.mjs`, which was out of scope here.
- The expanded case only shows the detail text; evidence (View quote) and the suggested question sit below the long detail inside the scrolling slide and were not visible in the screenshot. The JS-driven check does not scroll the slide to them.
- The `#friendly` left border and the `#analysis` rules are unchanged (outside this task).
- Footer picker target is 36 px tall (was 44); accepted under A9.

## Tests

`npm test`: 274 pass, 0 fail (includes `panel-text.test.mjs` and `panel.contrast.test.mjs`).

## Task 6.3: impeccable detector and follow-up checks
- Command (from the parent directory, nothing installed): `.kiro/skills/impeccable/scripts/impeccable detect --json extension/src/panel.html extension/src/panel.css extension/src/panel.js`. The launcher was available. Exit code 2 with three warnings. The detector is evidence, not proof of quality.
### Findings and triage
1. **side-tab, `src/panel.css` line 143 and `src/panel.html` line 24 (`#friendly`)**: real. A 4 px accent left border on a rounded box, outside the carousels but inside the panel. Fixed: full 1 px accent border, `--radius-card`, `--tint` ground. The html finding points at the same element.
2. **border-accent-on-rounded, `src/panel.css` line 73 (`.orbit::before`)**: intentional exception, not changed. The loading animation is a rotating circular arc (a 3 px lighter top segment on a 1 px ring), not a card or box. The arc is the spinner itself. It is also unchanged by this spec.
- Not flagged: `blockquote { border-left:3px }` (quote marker, square box, no radius).
### New render-check rules (scripts/render-check.mjs)
- Every case: `#carousels` bottom <= `#chat` top (skipped when carousels are hidden), `#chat` bottom <= footer top, footer bottom <= viewport height.
- Expanded case: the script sets `slide.scrollTop = scrollHeight`, then requires "View quote" and the suggested-question button to exist and lie fully inside the slide rect; it opens the details and requires "Show passage on page" to exist and be inside the slide rect.
- Result: all 7 cases pass. Expanded case: scrollTop 514, View quote, suggestion and Show passage all reachable. The layout overlap checks found no overlap.
### Defect found by the new check and fixed
- The suggested-question button was appended inside the closed evidence `details` (`src/panel.js`, `findingCard`: `(card.querySelector('details') || card).append(suggested)`), so it was hidden until the reader opened "View quote". Now it is appended to the card, so it is always reachable in an expanded carousel. `npm test`: 274 pass, 0 fail.
### Screenshots re-read
- Sample 360x600: unchanged, three cards, no overlap, no scrollbar. Expanded: the slide scrolled to its end shows detail text, open "View quote" with quote, "Show passage on page" and the suggested question, arrows at both edges, Conversation below intact.
