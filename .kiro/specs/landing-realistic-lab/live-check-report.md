# Live check report

Run: `npm run live-check` on 3 Dec 2026, with the real `DEEPSEEK_API_KEY` from `.env`
(model from `DEEPSEEK_MODEL`). The check calls the real `api/analyze.mjs` handler, then
re-verifies every returned quote in the client with `site/js/quote-verifier.js` and
`site/js/live.js`. The key and document text are never printed.

| Call | Result |
| --- | --- |
| atlantic | 200, 3 findings returned, 3 survive client re-verification (about 4 s) |
| x | first run: 502 "could not be verified against the document" (model quote did not verify); three repeat runs: 200, 6 findings, 6 survive |
| uber | 200, 3 findings returned, 3 survive (about 2 s) |
| atlantic question | 200, answer verified, 1 quote verified, 0 rejected (about 1 s) |

Notes
- The 502 on the first X run is the server-side verbatim check rejecting an unverifiable model
  quote, the same behaviour as the extension. It happened 1 time in 4 runs. The endpoint now retries
  once on that specific 502 (60 s first attempt, 25 s second, inside `maxDuration` 90).
- Not exercised here: the browser UI end to end, the Vercel deployment, the daily and per-IP limits
  under real traffic. The in-memory limits are per serverless instance and best-effort.
