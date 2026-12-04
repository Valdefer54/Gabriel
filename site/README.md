# Gabriel landing page

A static, dependency-free page that explains Gabriel and includes a Simulator. The site is separate from the Gabriel browser extension (`src/`) and the local service (`server/`). It imports no code from either. The Simulator runs on fictional retellings of three real-looking pages. Pressing **Start analysis** sends the text of the simulated page to a same-origin server endpoint (`/api/analyze`, in `api/`) that runs the analysis on DeepSeek. The browser then re-verifies each returned quotation against the page text. Nothing else from the visitor is collected: no storage, no cookies, no analytics. If the endpoint is unavailable (for example when the page is opened from `file://`), the Simulator shows prepared examples, labelled as such. Verification covers only that the quoted words appear on the page. It does not check whether a claim is true.

## Structure

- **Brand mark, no header.** There is no site header and no navigation bar. A fixed Brand Mark (the Gabriel PNG on a dark surface plus the name) sits in the top-left corner and stays visible while you scroll. A small decorative dot column on the right (`aria-hidden`) shows the current Scene.
- **Scenes.** Large full-width statements, one Scene at a time. The closing Scene (`#scene-run`) has a headline, one sentence and one GitHub button. The sentence says the page is a simulation and tells visitors to install Gabriel in Google Chrome to use it for real. The install steps and judges' guide live in the footer only.
- **Simulator.** A Mock Browser next to a Mock Panel (about 360px wide) that mirrors the real stacked-carousel side panel: Possible fallacies, Possible biases and Other points, then the Conversation. Below 45rem they stack.
- **Three replica pages**, each drawn by its own renderer (classic script plus CSS, DOM built with `textContent`, no `innerHTML`, no raster images):

| Fixture id | Renderer | Replicates |
| --- | --- | --- |
| `atlantic` | `js/renderer-atlantic.js`, `css/renderer-atlantic.css` | A podcast article page (masthead, byline, hero, listen button) |
| `x-post` | `js/renderer-x.js`, `css/renderer-x.css` | An X post with replies |
| `uber-terms` | `js/renderer-uber.js`, `css/renderer-uber.css` | A Spanish terms-of-use page with a table of contents |

- **Simulation disclaimer.** Every Mock Browser bar shows a "Simulation" label, and the footer says: "Simulation. Not affiliated with The Atlantic, X or Uber." The page text is original and fictional. Only the layout imitates the real sites, with styled text instead of logos.

## Open it locally

Open `site/index.html` in a browser, for example by double-clicking it or using File > Open. No build step and no server are needed. Scripts are classic `<script>` tags, so the page works from `file://`.

## Deploy

Upload the `site/` directory to any static host (GitHub Pages, Netlify, S3, a plain web server).

`index.html` links to files outside `site/` with relative paths:

- `../src/icons/` (logo and favicon)
- `../submission/` (judges' guide, third-party notices, the fictional library story)
- `../README.md`, `../DEVELOPMENT.md`, `../LICENSE` and `../.kiro/specs/quote-boundaries/`

If you deploy only `site/` as the host root, these links break. Either deploy the whole repository and serve from the `site/` path, or copy the referenced files next to the site (for example `site/assets/` and `site/submission/`) and edit the `href` and `src` values in `index.html` to match.

## Edit a Fixture

Fixtures live in `site/js/fixtures.js` and are assigned to `window.Gabriel.fixtures`. Use plain object literals, not JSON, so the page keeps working from `file://`. There are three: `atlantic`, `x-post` and `uber-terms`.

Shape of a Fixture:

- `id`, `kind` (`'article'`, `'thread'` or `'document'`), `renderer` (`'atlantic'`, `'x'` or `'uber'`), `title`, `url`, `lang`.
- `renderer` selects the Site Renderer in `window.Gabriel.renderers`. A missing or unknown value makes the Simulator show its fallback message.
- `meta`: a renderer-specific bag. Each renderer documents the keys it reads in its file header.
  - `atlantic`: `section`, `byline`, `listenLabel`.
  - `x`: `handle`, `displayName`.
  - `uber`: `toc`, a list of `{ page, label }` entries for the table of contents.
- `pages: [{ page, label, text }]` for articles and documents, or `posts: [{ index, author, text }]` for threads.
- `findings: [{ id, category, title, explanation, question, evidence, kind? }]`.
- `answers: [{ question, answer, evidence }]` for the Conversation.

Each `evidence` entry is `{ quote, page, valid, reason?, ambiguous? }`:

- `valid`: `true` if the quotation is meant to pass verification, `false` if it is meant to be rejected. Give a `reason` for `false`.
- `ambiguous: true` marks a valid quotation that occurs more than once on its page, so the Simulator omits "Show passage on page".
- On a Finding, `kind` is a test tag: `'amount'` or `'negation'`. Across the three Fixtures the tests require at least one of each, at least one rejected (altered) quotation and at least one ambiguous quotation.
- Quotations must be verbatim. Copy them from the Fixture text, keeping digits, punctuation, case, negation and language exactly. Keep quotes in their original language (the Uber Fixture is in Spanish) and write titles and explanations in English.
- The Simulator ignores `valid`. It runs the Quote Verifier on every quotation at runtime and shows only the computed result. `valid` is authored intent that the Fixture tests compare with that result.

To add or change a replica page, edit the renderer for it and keep the `texts` map it returns, which the Simulator uses to highlight passages.

After editing, run `npm test`.

## Run tests

From the repository root:

```
npm test
```

This runs `node --test` and picks up `site/js/*.test.mjs` along with the existing tests. Tests cover the Quote Verifier, Fixtures against the verifier, the renderers, the Mock Panel, the Simulator logic and Narrative logic. They do not cover layout, contrast or motion, so use the manual checklist below.

## Manual QA checklist

- [ ] Keyboard only: every control is reachable with Tab, has a visible focus indicator, and works with Enter or Space. Focus never falls back to `<body>` during loading or after "Show passage on page".
- [ ] 320px width: no horizontal scrolling, content and controls stay usable, the Mock Browser and Mock Panel stack.
- [ ] Brand Mark: the fixed mark stays visible in the top-left corner while scrolling through every Scene and never covers Scene text, including at 320px.
- [ ] Reduced motion: with `prefers-reduced-motion: reduce`, scroll reveals, loading animation and transitions are off, and all content stays readable.
- [ ] axe DevTools or Lighthouse: no contrast failures, one `<main>` landmark plus the footer landmark (there is no header or nav), labelled controls, no missing alt text.
- [ ] Scripts disabled: every Scene is still present as readable content.
- [ ] Network panel: the only request the page makes is `POST /api/analyze` when Start analysis is pressed, and it carries only the simulated page text. With the endpoint blocked or offline, the Simulator shows the labelled prepared examples.
