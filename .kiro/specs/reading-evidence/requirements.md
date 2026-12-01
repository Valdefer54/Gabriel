# Reading evidence

Current behavior to preserve: automatic document classification, literal quotations on the claimed page, and a clear response when a question cannot be answered from the document.

## Proposed Kiro task for the next iteration

A reader sees “1,500” in a contract. Can a shortened quotation of “500” pass validation and misrepresent the amount?

- Reproduce the case with a synthetic document and the real verification function.
- Decide with the entrant how digits, separators and adjacent ordinary punctuation should be treated across supported languages.
- Preserve exact full amounts and existing whitespace normalization.
- Cover the reproduced failure, a valid amount and a nearby sentence-ending punctuation mark in regression tests.
- Review the resulting change in Kiro and check the regression tests.

This is a proposed investigation. Record execution separately.
