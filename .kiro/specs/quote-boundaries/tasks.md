# Tasks: quotation boundaries

- [ ] 1. Read `DEVELOPMENT.md`, `server/analysis.mjs`, and `server/analysis.test.mjs`.
- [ ] 2. Add a synthetic characterization case for `1,500` with the shortened quote `500`; record the baseline result.
- [ ] 3. Add positive controls for the complete amount and sentence-ending punctuation, plus a quote on the wrong page.
- [ ] 4. Decide and document behavior for adjacent digits, decimal/group separators, signs and ordinary punctuation without parsing locale-specific numeric values.
- [ ] 5. If a demonstrated false positive exists, fix `containsQuote` and add a regression assertion. Otherwise, make no redundant production change.
- [ ] 6. Run `npm test` and record the actual result and any limits.
- [ ] 7. Update `.kiro/steering/reading-evidence.md` or this spec if the invariant or follow-up changes.
