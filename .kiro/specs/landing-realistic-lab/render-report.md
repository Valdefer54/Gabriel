# Render report: landing realistic lab

- Command: `npm run render-check-site` (exit 0, "All viewports passed" at 1440x900, 1024x768, 390x844, 320x640 after the fixes below). `npm test`: 371 pass, 0 fail.
- Route: real. `site/index.html` loaded by `file://` URL in headless Chrome. The Simulator was run to the ready state for each fixture.
- Screenshots: `render-output/site/site-<w>x<h>-simulator-<fixture>.png` (not kept in the repo).

## Defects found by the previous pass and fixed

1. **Scene dots overlapped the docked panel at 1440.** `narrative.js` now adds `.is-hidden` (`visibility: hidden`) to `.scene-dots` while `#scene-simulator` is the current Scene. Dots reappear for every other Scene.
2. **Carousel excerpts cut mid-line in the dock.** The collapsed card was too short for origin + 2-line head + 2-line detail. `--gb-card-h` is now `clamp(128px, 16vh, 144px)` and the collapsed detail clamps to one line with an ellipsis. The expanded state still shows the full text.
3. **Header read "Reading this tab…" / "Start analysis" after findings.** Real state bug: the header was built once and never updated. `simulator.js` now calls `setHeaderState`: after a run the title reads "Reading notes" and the button "Analyze again"; both revert when a new run starts. A fixture change rebuilds the panel, so it returns to the initial wording.
4. **Uber pager read "Page 0 of 4".** Real bug: `units.indexOf(unit)` compared fresh objects returned by `findUnit`. `paintPage` and `stepPage` now use `unitIndex(units, id)`, which compares by id. Regression test added in `site/js/simulator.test.mjs` (status starts at "Page 1 of N", Prev disabled, Next advances to "Page 2 of N", last page disables Next).
5. **Open bottom sheet covered too much at 390x844.** `.gb-panel-dock` max-height is now `45dvh` in the Narrow_Layout.
6. **Brand_Mark crowded the 3.5rem bar.** `--gb-brand-size` went from 2.75rem to 2.5rem and the mark's `top` from 1rem to 0.25rem, so its bottom edge sits inside the bar instead of touching the browser tab row. The bar stays at 3.5rem (Req 12.4).

## What was seen

- **1440x900, Atlantic, X, Uber**: stage fills the viewport, dock 400px wide, no dots over the panel. Header shows "Reading notes / Analyze again". Three carousels show origin, category and title, and a one-line excerpt ending in an ellipsis. Uber pager reads "Sección 1: Objeto · Page 1 of 4". Brand_Mark now sits clear of the tab row, with a small gap before the bar's selector.
- **1024x768, X**: dock 340px+ beside the browser; all three cards show origin and 2-line head. A first capture at card height 112px had lost the excerpt line; the 128px minimum was set after that. I did not re-open that 1024 image after the final change (the viewer returned the earlier capture), so the excerpt line at 768px height is unconfirmed by eye. The render-check geometry assertions pass.
- **390x844, Uber**: sheet open, replica header, breadcrumb, title and the start of the table of contents remain visible above it. The fixture bar scrolls horizontally inside itself. This capture was read before the 128px card change.
- **320x640, Uber**: no horizontal overflow; the Uber nav wraps onto two rows; the sheet toggle and panel header are readable. Little of the page text remains above the open sheet because the cookie banner takes the lower part of the replica. This capture was read before the 128px card change.

## What remains

- Re-read the 1024x768 and 320x640 captures after the final card-height change.
- At 320x640 the replica's own cookie banner plus the open sheet leave a small reading area. This is replica chrome, not a defect in the stage, and was left as is.
- The `impeccable detect` run (task 30) is not part of this task.
