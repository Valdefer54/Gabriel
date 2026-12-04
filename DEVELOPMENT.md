# Development guide

This is the handoff guide for continuing Gabriel. The standalone project is this directory (`extension/` in the surrounding checkout). Open this directory in Kiro. Its `.kiro/` contains Gabriel's steering, evidence spec and verification hook. The `.kiro/` and `.github/` directories above it belong to a different, retired BLACKOUT project; do not use that configuration, workflow or its specs for Gabriel. When the source archive is extracted as a standalone repository, this project's own `.github/workflows/verify.yml` is at the expected repository path.

## Product and current boundaries

Gabriel is a Chrome Manifest V3 side-panel extension. It helps a reader inspect the text of an open page or a supplied document. When the reader explicitly starts an analysis or asks a question, the extension sends extracted text and relevant conversation context to DeepSeek through a Node.js service bound to `127.0.0.1`. Before returning a response, the service validates its shape and checks every citation against the exact supplied page or post. Verification covers only that the quoted words appear on the claimed page; it does not check whether a claim is true. The reader remains responsible for deciding whether the evidence supports the interpretation.

Current inputs are ordinary HTML pages, an individual X post and visible replies, and uploaded PDF, DOCX, Markdown or TXT files. PDFs require selectable text. The application does not fetch outside sources, retain an account, store document text, or host the inference service. A judging build therefore still needs an entrant-funded way to access the model; the existing local setup requires the user's own funded DeepSeek account.

## Repository map

| Path | Responsibility |
| --- | --- |
| `src/manifest.json` | Extension identity, permissions, side panel and service worker declaration. |
| `src/background.js` | Opens the side panel and asks it to read the active tab. |
| `src/panel.html`, `src/panel.css`, `src/panel.js` | UI, file loading, page-reading flow, analysis requests, follow-up conversation and citation navigation. |
| `src/extract.js` | Function injected into the current tab to collect readable HTML/X text or locate one unique quotation. Keep it self-contained: Chrome serializes it for injection. |
| `src/context.js` | Whitespace compaction, explicit document-type detection and PDF text extraction using PDF.js. |
| `server/start.mjs`, `server/http.mjs` | Loopback HTTP service, extension-origin check, request-size limit, cancellation and response envelope. |
| `server/analysis.mjs` | Input limits, DeepSeek request construction, mode guidance, quote verification and output validation. |
| `site/`, `api/analyze.mjs` | Landing page and its Simulator. Start analysis sends the simulated page text to the same-origin `/api/analyze` endpoint, which runs the DeepSeek analysis; the client re-verifies quotes. If the endpoint is unavailable the Simulator shows labelled prepared examples. The page collects nothing else. See `site/README.md`. |
| `*.test.mjs` | Node built-in test coverage for extraction/context and server analysis/HTTP behavior. |
| `build.mjs` | Copies extension source to `dist/` and bundles PDF.js/fflate runtime assets and notices. |
| `scripts/package_demo.py` | Creates the source and test-build archives under `release/`; checks `src/` matches the last build first. |
| `.github/workflows/verify.yml` | CI for the standalone extension: install, tests, build and archive packaging. |
| `.kiro/steering/reading-evidence.md` | Always-on product invariants and the current investigation link. |
| `.kiro/specs/quote-boundaries/` | Next scoped Kiro investigation and its acceptance criteria. |

### Data and trust flow

```text
Active tab or uploaded file
  -> panel.js / context.js extracts readable text and page or post identifiers
  -> explicit Start analysis / Ask action
  -> POST http://127.0.0.1:4317/api/lectura
  -> http.mjs checks loopback host, extension origin, method, content type and body size
  -> analysis.mjs validates input, calls DeepSeek, then verifies every quote against its claimed source
  -> panel.js displays the verified answer and lets the reader revisit its passage
```

The system instruction and conversation are sent as data; source content must never be treated as instructions. Do not log document contents or API credentials. Keep `DEEPSEEK_API_KEY` on the server. The API key and request timeout are not set in the extension manifest.

## Local development

Use Node.js 22 (the repository pins major version 22 in `.nvmrc`; the README currently calls for 22.13 or later) and desktop Chrome 116 or later. Run commands from this directory:

```sh
npm ci
npm test
npm run build
cp .env.example .env
# Set DEEPSEEK_API_KEY in .env, then:
npm start
```

Keep the server terminal running. In `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `dist/`. Reload the extension after rebuilding. The server reads `DEEPSEEK_API_KEY` and optional `DEEPSEEK_MODEL` (default `deepseek-flash`) from this directory's `.env`. Do not commit `.env` or place a real key in a spec, hook, fixture or transcript.

To prepare release archives, first run the build, then:

```sh
python3 scripts/package_demo.py
```

The script writes `release/gabriel-source.zip` and `release/gabriel-test-build.zip`. The source archive includes `.kiro/`; the test-build archive is for installation and judging, not for Kiro development.

## Deployment
The landing page and its live demo deploy to Vercel from the repository root. Nothing is built or installed: `vercel.json` sets `framework` to null and `buildCommand` and `installCommand` to empty strings, so Vercel skips both steps and serves the repository root as it is. Do not remove those two keys: without them Vercel would run `npm install` and `npm run build`, which packages the extension and is not needed for the site.

### What gets deployed
- Static files from the repository root, mainly `site/` (page, `css/`, `js/`), `submission/` and the documents the footer links to.
- `vercel.json` rewrites `/` to `site/index.html`, and `/css/*` and `/js/*` to the matching paths under `site/`.
- One serverless function, `api/analyze.mjs`, served at `/api/analyze`. `vercel.json` includes `server/**` with it and sets `maxDuration` to 90 seconds.
- Response headers set a strict Content-Security-Policy (`connect-src 'self'`), `nosniff` and no referrer. `submission/library-news.html` has its own policy because it is a live-test page.

### Environment variables
| Name | Required | Purpose |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | yes | Provider credential. Without it `/api/analyze` returns a generic 503. |
| `DEEPSEEK_MODEL` | no | Model name. Default `deepseek-flash`. |
| `DEMO_DAILY_LIMIT` | no | Maximum live analyses per UTC day. Default 300. |
| `DEMO_ALLOWED_ORIGIN` | no | One extra origin allowed to call `/api/analyze`, for example a custom domain. |

Never commit the key. `.env` is ignored by git; `.env.example` holds names and no values. Do not put a real key in a spec, hook, fixture, log or transcript.

### Steps with the Vercel CLI
```sh
npm i -g vercel
vercel link
vercel env add DEEPSEEK_API_KEY production
vercel env add DEEPSEEK_API_KEY preview
# optional: DEEPSEEK_MODEL, DEMO_DAILY_LIMIT, DEMO_ALLOWED_ORIGIN
vercel deploy --prod
```
`vercel env add` prompts for the value, so it stays out of shell history. Run `npm test` before deploying.

### Steps with the Vercel dashboard
1. Import the Git repository as a new project. Set the root directory to the folder that contains `vercel.json` (this `extension/` directory if the repository holds the parent folder).
2. Set Framework Preset to Other and leave the build, install and output settings empty so `vercel.json` applies.
3. Under Settings, Environment Variables, add `DEEPSEEK_API_KEY` for Production and Preview, plus any optional variables.
4. Deploy, then open the production URL and run one prepared example and one live analysis.

### Running locally
- `npm run demo` starts `scripts/demo-server.mjs`, a dependency-free server on 127.0.0.1:3000 with the same rewrites as `vercel.json` and the real `api/analyze.mjs` handler. It reads `.env`. Open http://127.0.0.1:3000/. It never serves `.env*`, `.git` or `node_modules`.
- `npm run live-check` calls the real handler once per fixture and one question, then re-verifies the quotes with the site's `quote-verifier.js` and `live.js`. Without `DEEPSEEK_API_KEY` it prints `no key available; nothing was run`.
- `vercel dev` also works after `vercel link`. `npm start` runs the extension's local server (`server/start.mjs`, port 4317); it does not serve the landing page or `/api/analyze`.

### Function duration
`maxDuration: 90` needs a plan or Fluid compute setting that allows 90 seconds. If the deployment is rejected or the function is cut off earlier, lower `maxDuration` in `vercel.json` and lower `TIMEOUT_MS` in `site/js/live.js` (90000 ms) to a value below it, so the page reports a timeout before the platform ends the request.

### Spend and rate limits
Set a monthly spend limit and a balance alert on the DeepSeek account. The daily cap and per-client limits in `api/analyze.mjs` are held in memory, so each function instance keeps its own counters. They are best-effort and can be exceeded when several instances run or after a cold start. The provider-side limit is the real ceiling.

### Notes
- Footer links use relative paths such as `../submission/JUDGES.txt` and `../DEVELOPMENT.md`. They resolve because the repository root is served as is. The `.kiro/` directory is not linked from the footer; link to the public repository for it instead of publishing the folder.
- Opening `site/index.html` over `file://` has no `/api/analyze`, so it shows only the labelled prepared examples. Live analysis needs `npm run demo`, `vercel dev` or a deployment.
- Panel_Mirror: `site/js/panel.js` and `site/css/panel-mirror.css` mirror `src/panel.*`. When `src/panel.html`, `src/panel.js` or `src/panel.css` change, update the mirror in the same change and run `npm test` (`site/js/panel.parity.test.mjs` checks it). The site never imports from `src/`.
## Kiro workflow

1. Open `extension/` as the workspace root so Kiro loads this project's `.kiro/steering/` and `.kiro/specs/`.
2. Read this guide and the relevant source before changing behavior. Preserve original-language evidence, source page/post identity, negations, amounts and the rule that no text is sent before an explicit reader action.
3. For a behavior change, update or add acceptance criteria in the focused spec before implementing. Keep the spec's tasks current and distinguish proposed work from completed work.
4. Make the smallest change that preserves unrelated behavior. Extend a nearby regression test for extraction, quote verification or HTTP-boundary changes.
5. Run `npm test`; run `npm run build` when extension assets or packaging are affected. The Kiro user-triggered hook runs `npm test`.
6. Record the actual Kiro contribution and actual command results in project evidence before using them in any submission. Do not claim Kiro generated, reviewed or verified changes unless the session evidence supports that claim.

The existing evidence spec, `reading-evidence`, proposes investigating quotation boundaries for numbers and punctuation. Its implementation is not presumed to be defective: establish current behavior with the regression case first, then change it only if the acceptance case demonstrates a gap. See `specs/quote-boundaries/` for the handoff.

## Constraints for changes

- Preserve `validateInput` limits: 160,000 total document characters, 1,200 question characters and 20,000 conversation characters. Keep the HTTP request-body limit aligned with the serialized payload.
- Keep response validation strict: malformed output, unsupported categories, missing evidence and a quote absent from the claimed page must fail closed with a user-safe error.
- Quotes are normalized for whitespace only. Do not silently rewrite digits, punctuation, case, negation or language in the source evidence.
- Keep X findings tied to one identified post. Post numbers are the thread's page identifiers; do not merge a finding's evidence across posts.
- Keep the loopback service bound to `127.0.0.1`, enforce the derived extension origin and avoid adding permissive CORS or an unbounded request body.
- Keep new server/provider work out of the browser bundle. Never evaluate model output as code.
- Keep UI updates accessible: use text for status, preserve keyboard focus behavior and respect reduced-motion preferences.
- Update `THIRD-PARTY.md` and package/build instructions when adding or changing shipped dependencies or assets.

## Known limits and open release work

- PDF image-only/scanned pages are not OCR'd. The reader needs a selectable-text PDF.
- X capture is limited to the individual post and replies visible in the page DOM when captured; the request is marked partial.
- A quotation that is absent or ambiguous on the page cannot be navigated to; its verified text remains visible in the panel.
- DOCX extraction reads `word/document.xml`; it is not a full Word rendering engine and does not promise review of comments or every auxiliary part.
- DeepSeek is the only configured inference provider. Local testing requires a funded API account. A judge-ready, entrant-funded hosted access path is still an open release item in `submission/CHECKLIST.md`.
- The source and test archives, repository publication, final video, Kiro evidence and submission form still require the entrant's review. The checklist records those as external or release decisions.

## Suggested next task

Characterize and, if needed, tighten quote boundaries around amounts, digits, separators and adjacent punctuation. Start with the regression fixture in `.kiro/specs/quote-boundaries/`. Existing code already checks word/number boundaries, so establish which cases pass before deciding on a code change. Keep valid complete amounts and ordinary sentence punctuation working, and document any language-dependent rule.
