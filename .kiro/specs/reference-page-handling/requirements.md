# Requirements Document

## Introduction

Analyzing https://www.nngroup.com/articles/ui-elements-glossary/ produced an "Other points" finding titled "Glossary of UI terms" whose detail only describes the page. That is a page summary, not a bias, fallacy, limited-evidence or material-term finding. This feature fixes the problem at three layers: the page-context detector treats glossary and reference pages as non-analyzable, the server prompt forbids summary findings, and the panel shows a clear message when an analysis returns no findings.

Assumptions (the user chose "both fixes", so no questions were asked):

- A new `reference` kind is added to PAGE_CONTEXT_KINDS (nine kinds) instead of extending `tutorial`, because the tutorial comment ("I hope you learn a lot here.") does not fit a glossary or encyclopedia.
- Generic Article, BlogPosting and similar schema types alone do not block the reference kind when a strong glossary signal is present. NewsArticle-family schema, terms, contract and X status paths always stay analyzable.
- The existing "Analyze this page anyway" override is unchanged.
- The server change is limited to the instruction text in `makeMessages`. Categories, `validateInput`, `verifyOutput` and `containsQuote` are unchanged.
- Page text is never logged or stored by this feature.

## Glossary

- **Context_Detector**: The pure function `classifyPageContext` in `src/context.js`.
- **Page_Signals**: The object built by `pageSignals` in `src/extract.js` and passed to the Context_Detector.
- **Reference_Page**: A glossary, dictionary, encyclopedia, wiki, documentation, guide, FAQ, cheatsheet or definitions page.
- **Reference_Kind**: The `reference` value of PAGE_CONTEXT_KINDS.
- **Friendly_Comment**: The fixed text in FRIENDLY_COMMENTS shown for a non-analyzable kind.
- **Strong_Reference_Word**: One of glossary, dictionary, encyclopedia, wiki, cheatsheet, definitions in a URL path segment, or glossary, "A-Z" or dictionary in the page title.
- **Weak_Reference_Word**: One of reference, guide, faq, docs in a URL path segment, or "terms" in the page title.
- **Structural_Reference_Signal**: A definition entry count of at least 15, or an internal-link ratio of at least 0.4 together with a definition entry count of at least 8.
- **Analysis_Server**: The module `server/analysis.mjs`.
- **Message_Builder**: The exported function `makeMessages` in the Analysis_Server.
- **Panel**: The side-panel script `src/panel.js`.
- **Empty_Result**: A completed analysis whose findings list has zero items.

## Requirements

### Requirement 1: Detect reference pages

**User Story:** As a reader, I want glossary and reference pages recognized as pages with nothing to analyze, so that Gabriel does not invent findings from them.

#### Acceptance Criteria

1. THE Context_Detector SHALL include `reference` in PAGE_CONTEXT_KINDS, giving nine kinds.
2. THE FRIENDLY_COMMENTS table SHALL contain exactly one comment for `reference`, of at most 120 printable ASCII characters.
3. WHEN the pathname contains a Strong_Reference_Word as a path segment and no analyzable override applies, THE Context_Detector SHALL return `reference`.
4. WHEN the title contains a Strong_Reference_Word and no analyzable override applies, THE Context_Detector SHALL return `reference`.
5. WHEN the pathname or title contains a Weak_Reference_Word and the Page_Signals contain a Structural_Reference_Signal, THE Context_Detector SHALL return `reference`.
6. WHEN the Page_Signals contain a Structural_Reference_Signal and no analyzable override applies, THE Context_Detector SHALL return `reference`.
7. WHEN only a Weak_Reference_Word is present without a Structural_Reference_Signal, THE Context_Detector SHALL return `analyzable`.
8. WHEN `reference` and `tutorial` both have strong signals, THE Context_Detector SHALL return `tutorial`.
9. WHEN `reference` and any other non-tutorial kind both have strong signals, THE Context_Detector SHALL return `analyzable`.

### Requirement 2: Keep analyzable documents analyzable

**User Story:** As a reader, I want news, terms, contracts and X threads to stay analyzable, so that Gabriel keeps working on the documents it exists for.

#### Acceptance Criteria

1. WHEN the schema types include a NewsArticle-family type or LiveBlogPosting, THE Context_Detector SHALL return `analyzable` regardless of reference signals.
2. WHEN the pathname matches the existing terms, privacy, legal or contract pattern, THE Context_Detector SHALL return `analyzable` regardless of reference signals.
3. WHEN the host is X or Twitter and the pathname contains a status identifier, THE Context_Detector SHALL return `analyzable` regardless of reference signals.
4. WHEN the Page_Signals contain `publicationMetadata` set to true (a datePublished and an author), and no Strong_Reference_Word is present, THE Context_Detector SHALL return `analyzable`.
5. WHEN a page is classified as `reference`, THE Panel SHALL keep the "Analyze this page anyway" control available.

### Requirement 3: Supply structural reference signals

**User Story:** As a developer, I want the page to supply the structural signals, so that the detector can decide without reading page text.

#### Acceptance Criteria

1. THE Page_Signals SHALL include `definitionEntryCount`, a non-negative integer counting `dt` elements plus headings that are immediately followed by a paragraph of at most 300 characters.
2. THE Page_Signals SHALL include `internalLinkRatio`, a number from 0 to 1 equal to the text length of same-origin links divided by the visible text length.
3. THE Page_Signals SHALL include `publicationMetadata`, a boolean that is true when the page declares both a datePublished and an author.
4. IF collecting a structural signal fails, THEN THE Page_Signals SHALL use 0 for counts and ratios and false for `publicationMetadata`.
5. THE Page_Signals SHALL NOT contain page text, and THE Panel SHALL NOT send Page_Signals to any server.
6. IF a signal is missing, non-numeric or not finite, THEN THE Context_Detector SHALL treat it as 0 or false.

### Requirement 4: Forbid summary findings in the server prompt

**User Story:** As a reader, I want the model to avoid describing the document as a finding, so that every finding points to a real concern.

#### Acceptance Criteria

1. THE Message_Builder SHALL include the sentence "Do not summarize or describe the document. Return an empty findings list unless a concrete bias, fallacy, limited-evidence or material term applies and is supported by a verbatim quote." in the system message for every mode and for the `auto` mode.
2. WHEN the input has no question, THE Message_Builder SHALL include that sentence in the system message.
3. THE Analysis_Server SHALL keep the categories, `validateInput`, `verifyOutput` and `containsQuote` unchanged.
4. THE Analysis_Server SHALL keep the existing size limits and the existing validation error responses.

### Requirement 5: Show a clear empty-findings message

**User Story:** As a reader, I want a clear message when Gabriel finds nothing to flag, so that I do not see three empty carousels.

#### Acceptance Criteria

1. WHEN an analysis returns an Empty_Result, THE Panel SHALL display the text "Gabriel found no concrete points to flag in this text." in the results area.
2. WHILE the Empty_Result message is displayed, THE Panel SHALL hide the section tabs and the three carousels.
3. WHILE the Empty_Result message is displayed, THE Panel SHALL keep the Conversation form visible and usable.
4. WHEN an analysis returns one or more findings, THE Panel SHALL display the tabs and carousels and hide the Empty_Result message.
5. WHEN a cached analysis with zero findings is restored, THE Panel SHALL display the Empty_Result message.
6. THE Panel SHALL keep `partitionFindings` and the cache entry format unchanged.

### Requirement 6: Cover the change with tests

**User Story:** As a maintainer, I want the change covered by regression and property tests, so that the closed set of kinds stays valid.

#### Acceptance Criteria

1. THE test suite SHALL include a regression case with hostname `www.nngroup.com`, pathname `/articles/ui-elements-glossary/` and a title containing "Glossary" that expects `reference`.
2. THE test suite SHALL include cases showing that a NewsArticle page, a terms page, a contract page and an X status page stay `analyzable` with a glossary-like title.
3. THE property tests SHALL assert that classification is total and returns exactly one of the nine kinds.
4. THE property tests SHALL assert that every non-analyzable kind has one Friendly_Comment of at most 120 printable ASCII characters.
5. THE test suite SHALL assert that the Message_Builder output contains the instruction sentence in the `otro`, `auto`, `noticia`, `terminos`, `contrato` and `tweet` modes.
6. WHEN `npm test` runs, THE existing tests SHALL pass, including the pin on the unchanged server category functions in `panel-text.test.mjs`.
