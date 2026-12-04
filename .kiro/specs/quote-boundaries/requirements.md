# Requirements: quotation boundaries

## Context

Gabriel accepts a quotation only when it appears on the page the model cites. The current verifier normalizes whitespace and checks Unicode letter/mark/number/underscore boundaries before accepting a substring. The proposed concern is whether shortening an amount or a word can still produce misleading evidence. This spec begins with characterization; a code change is conditional on a demonstrated gap.

## User story

As a reader checking a model's evidence, I want a quote to preserve the complete relevant number or word so that a matching substring cannot change its meaning.

## Acceptance criteria

1. Establish the baseline with the production `verifyOutput` function and synthetic source text containing `1,500`. Record whether the shortened quote `500` is accepted. Do not assume it is a failure before running the case.
2. A complete quote containing `1,500` is accepted on the correct source page after existing whitespace normalization.
3. A quote ending at an ordinary sentence boundary, such as `1,500.` in `The limit is 1,500.`, is accepted when the source and quote include the same punctuation.
4. If the baseline accepts a misleading partial amount, change the verifier so the shortened quote is rejected without rejecting the complete amount or its sentence-ending punctuation.
5. If the baseline already rejects the shortened amount, preserve that behavior with a regression test and do not add redundant production logic.
6. The rules for adjacent digits, decimal/group separators, signs, and punctuation are written down with examples. Ask for a product decision if supported-language behavior is ambiguous; do not silently invent locale-specific number parsing.
7. A quote on the wrong page remains rejected. Existing whitespace-only normalization and original source spelling remain intact.
8. Automated tests use synthetic text only, contain no API credential, make no network calls, and run with `npm test`.

## Out of scope

OCR, translation, external fact checking, locale-specific numeric interpretation, model prompt redesign and changes to the UI are outside this investigation.
