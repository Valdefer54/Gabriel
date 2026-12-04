# Design: quotation boundaries

## Current implementation

`server/analysis.mjs` normalizes runs of whitespace in both source and returned quote. `containsQuote` finds occurrences and rejects one when its first or last character is a Unicode letter, mark, number or underscore attached to the neighboring source character. This is a boundary check, not a locale-aware number parser. `verifyOutput` also requires the normalized quotation to occur on the exact claimed page.

The extension's `src/extract.js` uses a separate whitespace-tolerant match to navigate a verified HTML quotation. Keep verification semantics and page navigation semantics distinct; the server is the trust boundary.

## Investigation and change

1. Add a failing-or-passing characterization assertion against `verifyOutput` for source `The limit is 1,500.` and quote `500`.
2. Add positive controls for `1,500` and `1,500.` and a wrong-page negative control.
3. Decide the punctuation/separator cases from explicit examples. Do not parse a number into a numeric value: parsing could conflate locale conventions or alter the text being cited.
4. If a regression is demonstrated, make the smallest change near `containsQuote` and cover it with tests. If not, retain only useful regression coverage and state the limits of the current boundary rule.

## Verification

Run `npm test`. Do not use a live provider for these cases: the production verification function accepts synthetic input and is deterministic. Record actual command output in the Kiro evidence only after execution.
