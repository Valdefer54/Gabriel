# Requirements Document

## Introduction

The Gabriel landing page (`site/`) currently presents a header with a nav bar, moderate-scale body-driven typography, and a Simulator built from four small fictional fixtures rendered in a generic Mock_Browser. This feature redesigns the page's persuasive shell and rebuilds the Simulator into a realistic test lab: a fixed, always-visible brand mark with no header or nav bar, large display typography per Scene, and a Simulator that recreates three real-looking pages (an Atlantic-style podcast article, an X-style post with replies, and an Uber Colombia terms-of-use page) inside a mock browser, paired with a Mock_Panel that matches the real stacked-carousel side panel (`src/panel.html`, `src/panel.css`, `src/panel.js`, `src/sections.js`). The closing Scene is reduced to a headline, one sentence, and a single GitHub link. Following user feedback, each replica page imitates the full interface of its real site (site chrome, navigation, side regions, engagement bars, footer and consent-style banners, all in original wording), and the Simulator scene takes over the whole viewport: a browser-like frame fills the window, the replica page fills and scrolls inside that frame, and the Mock_Panel sits as a full-height right-hand side panel beside it. A later amendment makes the demo work for real: pressing Start analysis sends the text of the selected simulated page to a same-origin Vercel serverless endpoint that reuses the existing server analysis pipeline (`server/analysis.mjs`, DeepSeek), so the Simulator behaves like the real Chrome extension applied to the simulated page. The `DEEPSEEK_API_KEY` stays on the server. Because the endpoint is public and spends the owner's money, it only accepts the three Lab_Fixtures' own text and is rate limited. When the endpoint is unavailable, the Simulator falls back to clearly labelled prepared examples. The Mock_Panel is also rebuilt to mirror the real extension panel as faithfully as possible. The feature preserves every existing project invariant: classic scripts only, no build step, no new runtime dependency, the `site/`-cannot-import-`src/`-or-`server/` boundary, and the rule that the model proposes findings while the Quote_Verifier checks each quotation against its claimed page at runtime. The earlier invariant of "no network requests from the Landing_Page" is superseded as described in Requirements 10 and 16: the browser makes no third-party request, and its only network call is same-origin to the Demo_Endpoint.

**Amendment notice.** The following earlier statements are superseded by Requirements 13 to 18 and SHALL be rewritten in code, copy and tests: the "sends nothing over the network" and "entirely prepared examples" wording (Requirement 6 criterion 8, Requirement 9 criterion 3, `#simulator-honesty`, the README files, the footer and the Accessibility/Performance notes that mention it), the "no third-party request from the Landing_Page" rule (Requirement 10 criterion 3), and the sample-only Simulator behaviour (Requirements 4 and 6 where they assume every Finding is authored). Everything not named here is unchanged.

## Glossary

- **Landing_Page**: The static site at `site/index.html` plus `site/css/*.css` and `site/js/*.js`.
- **Brand_Mark**: The fixed/sticky lockup of the Gabriel PNG icon plus the word "Gabriel", rendered at the position the current header occupies.
- **Scene**: One `<section data-scene>` of the Landing_Page's single-page narrative (problem, what, how, trust, simulator, run).
- **Display_Statement**: The one large, dominant headline or short statement a Scene exists to deliver, set in large type that may span the full content width.
- **Simulator**: The client-side demonstration at Scene `scene-simulator` that lets a visitor pick a fictional page and watch Gabriel's findings appear, entirely in the browser, sending nothing over the network.
- **Lab_Fixture**: One of the three realistic fictional pages the Simulator ships after this feature (Atlantic_Fixture, X_Fixture, Uber_Fixture), replacing the previous four generic fixtures.
- **Atlantic_Fixture**: A Lab_Fixture styled as an Atlantic-style podcast article page, address `https://www.theatlantic.com/podcasts/2026/12/israel-government-netanyahu-eisenkot/689636/`.
- **X_Fixture**: A Lab_Fixture styled as an X-style single post with replies, address `https://x.com/scthchen/status/2127738591954567500`.
- **Uber_Fixture**: A Lab_Fixture styled as an Uber Colombia terms-of-use page in Spanish, address `https://www.uber.com/co/es/legal/general-terms-of-use/`.
- **Mock_Browser**: The Simulator's chrome-less browser-window illustration: a tab, an address bar showing the Lab_Fixture's address, and a viewport that renders a Site_Renderer.
- **Site_Renderer**: The per-Lab_Fixture rendering module/stylesheet that paints the "page inside the page" look (Atlantic_Renderer, X_Renderer, Uber_Renderer).
- **Mock_Panel**: The Simulator's reimplementation of the Gabriel side panel, restyled in this feature to match the real stacked-carousel panel defined by `src/panel.html`, `src/panel.css`, `src/panel.js` and `src/sections.js`.
- **Quote_Verifier**: `site/js/quote-verifier.js`, which checks a claimed quotation against the exact text of the Lab_Fixture page or post it names, collapsing only whitespace.
- **Verification_Log**: The Mock_Panel's visible list of every proposed quotation and its computed verified/rejected result.
- **Simulation_Label**: Visible text inside the Mock_Browser identifying the rendered page as a simulation, not the real site.
- **Trademark_Note**: A footer sentence naming that the Landing_Page is not affiliated with The Atlantic, X or Uber.
- **Closing_Scene**: The last Scene (`scene-run`), reduced by this feature to a headline, one sentence and one GitHub button.
- **Site_Chrome**: Every part of a replica page's interface other than its main content: top navigation or masthead, search, login and subscribe controls, side or bottom navigation, sidebars, engagement or reply bars, footer, and consent-style banners.
- **Full_Viewport_Stage**: The Simulator's layout region that spans the full viewport width and full viewport height (`100vh` with a `100dvh` override), with no `max-width` container and no outer margin or card padding.
- **Browser_Frame**: The Mock_Browser's window frame, consisting of a tab strip, an address bar and a Replica_Viewport.
- **Replica_Viewport**: The scrollable area inside the Browser_Frame that holds the rendered replica page and fills all space below the address bar.
- **Fixture_Bar**: The compact control row inside the Full_Viewport_Stage that lets a visitor choose among the three Lab_Fixtures.
- **Narrow_Layout**: The layout used on viewports narrower than 45rem.
- **Demo_Endpoint**: The same-origin Vercel serverless function at `/api/analyze`, implemented in a top-level `api/` directory outside `site/`, that analyses a Lab_Fixture's text.
- **Analysis_Pipeline**: The existing server logic in `server/analysis.mjs` (input validation, prompt construction, DeepSeek call, JSON findings, server-side verbatim quote verification against the claimed page).
- **Fixture_Id**: The stable identifier of a Lab_Fixture (`atlantic`, `x`, `uber`) sent by the browser to the Demo_Endpoint.
- **Fixture_Text_Registry**: The server-side allow-list mapping each Fixture_Id to the exact page or post text of that Lab_Fixture, kept in a file the Demo_Endpoint can import and generated or checked against the `site/` fixture data by a test.
- **Live_Result**: A Finding set returned by the Demo_Endpoint for the current request.
- **Prepared_Example**: A Finding authored in the Lab_Fixture data and shown only in fallback mode, always labelled as a prepared example.
- **Demo_Limit**: Any of the Demo_Endpoint's protections: request size cap, per-IP rate limit, global daily cap.
- **Panel_Mirror**: The `site/` copy of the real extension panel's markup and styles (adapted from `src/panel.html` and `src/panel.css`), which mirrors the extension without importing or loading any file from `src/`.
- **Repository_Boundary**: The existing rule, enforced by `site/boundary.test.mjs`, that no file under `site/` imports or loads code from `src/` or `server/`.

## Requirements

### Requirement 1: Fixed brand mark replaces the header and nav bar

**User Story:** As a visitor, I want to always see what site I am on without a header competing for space, so that the page feels focused and I never lose my orientation while scrolling.

#### Acceptance Criteria

1. THE Landing_Page SHALL render a Brand_Mark containing a PNG Gabriel icon from `src/icons/` and the text "Gabriel".
2. THE Landing_Page SHALL position the Brand_Mark with CSS `position: fixed` or `position: sticky` so it occupies the same corner the current `.site-header` occupies.
3. WHILE a visitor has scrolled to any position in the document, THE Landing_Page SHALL keep the Brand_Mark visible.
4. THE Landing_Page SHALL render the Brand_Mark on a surface whose contrast ratio against the Gabriel PNG icon's opaque pixels is at least 3:1.
5. THE Landing_Page SHALL NOT render a `<nav>` element containing links to every Scene in the style of the current `.progress-nav`.
6. WHERE a scene-progress affordance is present, THE Landing_Page SHALL render it as dots or marks that occupy no horizontal band across the full page width and that do not reintroduce a row of text navigation labels.
7. THE Landing_Page SHALL keep exactly one `<h1>` element.
8. THE Landing_Page SHALL keep a `<main>` landmark and a skip-to-content link that targets it.

### Requirement 2: Large display typography fills each Scene

**User Story:** As a visitor, I want the page's statements to read like a confident, considered piece of writing rather than a dense brochure, so that the one idea of each screen is unmistakable.

#### Acceptance Criteria

1. THE Landing_Page SHALL render each Scene's Display_Statement at a font size of at least 3rem on viewports of 48rem width or wider.
2. THE Landing_Page SHALL allow a Scene's Display_Statement to span the full content width of the Scene rather than being constrained to a measure under 45 characters.
3. THE Landing_Page SHALL constrain body paragraph text (`<p>` elements that are not a Display_Statement) to a measure of 45 to 75 characters.
4. THE Landing_Page SHALL set `text-wrap: balance` or an equivalent manual line break on every Display_Statement.
5. THE Landing_Page SHALL render body text at a font size of at least 1rem.
6. IF the viewport width is 320px, THEN THE Landing_Page SHALL render every Display_Statement without horizontal overflow or clipped text.

### Requirement 3: Three realistic Lab_Fixtures replace the generic fixtures

**User Story:** As a visitor evaluating Gabriel, I want to see Gabriel's findings against pages that look like the real sites I read, so that I can judge whether the tool would be useful to me in practice.

#### Acceptance Criteria

1. THE Simulator SHALL offer exactly three Lab_Fixtures as primary selector options: the Atlantic_Fixture, the X_Fixture and the Uber_Fixture.
2. THE Landing_Page SHALL NOT include the four Lab_Fixtures that existed before this feature as selector options.
3. THE Mock_Browser SHALL display the address `https://www.theatlantic.com/podcasts/2026/12/israel-government-netanyahu-eisenkot/689636/` when the Atlantic_Fixture is selected.
4. THE Mock_Browser SHALL display the address `https://x.com/scthchen/status/2127738591954567500` when the X_Fixture is selected.
5. THE Mock_Browser SHALL display the address `https://www.uber.com/co/es/legal/general-terms-of-use/` when the Uber_Fixture is selected.
6. THE Landing_Page SHALL render every word of body text inside the Atlantic_Fixture, the X_Fixture and the Uber_Fixture as original wording authored for this feature, not copied verbatim from the real pages those addresses belong to.
7. THE Landing_Page SHALL NOT attribute an invented quotation to a real, named, identifiable individual inside any Lab_Fixture.
8. WHERE the X_Fixture presents a post author, THE Landing_Page SHALL use a fictional account handle for that author.
9. THE Atlantic_Fixture and the X_Fixture SHALL present body text in English.
10. THE Uber_Fixture SHALL present body text in Spanish.
11. THE Landing_Page SHALL render a Simulation_Label inside the Mock_Browser for every Lab_Fixture.
12. THE Landing_Page SHALL render a Trademark_Note in the footer stating that the Landing_Page is not affiliated with The Atlantic, X or Uber.
13. THE Landing_Page SHALL NOT load a bitmap or vector logo asset belonging to The Atlantic, X or Uber; wordmarks SHALL be recreated as styled text.

### Requirement 4: Evidence quotations stay verifiable across the three Lab_Fixtures

**User Story:** As a visitor, I want the demonstrated findings to be checked against the simulated page text the same way the real extension checks them, so that the demo is honest about what verification means.

#### Acceptance Criteria

1. THE Quote_Verifier SHALL check every Lab_Fixture evidence quotation against the exact text of the page or post it claims, at runtime, collapsing only whitespace.
2. THE Landing_Page SHALL include at least one Finding across the three Lab_Fixtures tagged as an amount Finding.
3. THE Landing_Page SHALL include at least one Finding across the three Lab_Fixtures tagged as a negation Finding.
4. THE Landing_Page SHALL include at least one Finding whose evidence quotation is altered from the Lab_Fixture's source text so that the Quote_Verifier rejects it.
5. THE Verification_Log SHALL display the rejected Finding from Acceptance Criterion 4 together with its rejection reason.
6. THE Landing_Page SHALL include at least one evidence quotation marked ambiguous because it occurs more than once in its claimed page or post.
7. WHEN a Finding's evidence is marked ambiguous, THE Mock_Panel SHALL omit a "Show passage on page" control for that quotation.
8. THE Landing_Page SHALL NOT read an authored `valid` field to decide what the Simulator displays; the Simulator SHALL compute every Verification_Result at runtime.
9. *(Amended)* Criteria 2 to 7 of this requirement SHALL apply to the Prepared_Examples shown in fallback mode. For Live_Results, THE Simulator SHALL re-verify every returned quotation with the Quote_Verifier and SHALL show only Findings whose quotation passes, per Requirement 13 criterion 7.

### Requirement 5: Mock_Browser Site_Renderers imitate the three real sites

**User Story:** As a visitor, I want the simulated pages to visually resemble the real Atlantic, X and Uber pages, so that the demonstration feels grounded in real reading contexts instead of a generic mockup.

#### Acceptance Criteria

1. THE Atlantic_Renderer SHALL render a masthead, a section label, a headline, a byline, a hero area and an article column in a typeface stack that imitates editorial serif/sans conventions.
2. THE Atlantic_Renderer SHALL render a listen/play module associated with the podcast article.
3. THE X_Renderer SHALL render a post card with an avatar placeholder, the fictional handle, engagement counts and a reply thread of several replies.
4. THE Uber_Renderer SHALL render an Uber-style header bar and a legal-page layout with a table of contents or section list alongside paginated Spanish legal body text.
5. THE Landing_Page SHALL draw every avatar, hero image and decorative illustration inside a Site_Renderer using CSS or inline SVG, not a loaded raster image file.
6. THE Landing_Page SHALL NOT issue a network request to a remote host from any Site_Renderer.
7. EACH Site_Renderer SHALL be implemented in its own JavaScript file and its own CSS file, separate from the other two Site_Renderers.
8. THE Atlantic_Renderer SHALL render Site_Chrome consisting of a top utility bar (with search, sign-in and subscribe controls), a masthead with a primary section navigation list, a sidebar of related-reading items, a bottom player bar for the podcast, a footer with link columns, and a consent-style banner.
9. THE X_Renderer SHALL render Site_Chrome consisting of a left navigation rail (home, search, notifications, messages, profile and a post button), a center timeline column holding the post and its replies, a right column with a search field and a "what's happening" list, a per-post engagement bar (reply, repost, like, share, view counts), a sign-up prompt bar, and a footer links row.
10. THE Uber_Renderer SHALL render Site_Chrome consisting of a dark top bar with a primary navigation list and sign-in and sign-up controls, a language and region selector, a breadcrumb trail, a legal table-of-contents sidebar, a footer with link columns, and a cookie-consent-style banner, all in Spanish.
11. THE Landing_Page SHALL write every label, link title, list item and banner sentence inside the Site_Chrome in original or paraphrased wording, not copied verbatim from the real sites.
12. THE Landing_Page SHALL render every wordmark, icon, avatar and illustration inside the Site_Chrome as styled text, CSS shapes or inline SVG.
13. THE Landing_Page SHALL render every control in the Site_Chrome as non-functional, so that activating it neither navigates away from the Landing_Page nor issues a network request.
14. WHILE a Lab_Fixture is selected, THE Replica_Viewport SHALL show the Site_Chrome of that Lab_Fixture around its main content so that the rendered page reads as a complete page.
15. WHEN a visitor scrolls inside the Replica_Viewport, THE Site_Renderer SHALL keep the page's top bar or masthead visible when the real site keeps it fixed or sticky, and SHALL scroll all other Site_Chrome with the content.
16. THE Landing_Page SHALL keep the evidence quotations, Findings and highlight behavior of Requirement 4 working with the full Site_Chrome present, with the main-content text containers remaining the only highlight targets.

### Requirement 6: Mock_Panel matches the real stacked-carousel panel

**User Story:** As a visitor, I want the panel shown in the Simulator to look and behave like the panel I would actually use, so that trying the demo tells me what using the real extension feels like.

#### Acceptance Criteria

1. THE Mock_Panel SHALL render three stacked carousels in the order Possible fallacies, Possible biases, Other points, matching `src/panel.html`.
2. THE Mock_Panel SHALL render navigation arrows at the left and right edges of each carousel's card, matching the arrow placement in `src/panel.css`.
3. THE Mock_Panel SHALL render a Show more / Show less toggle for each non-empty carousel.
4. WHEN a visitor moves to a different finding in a carousel, THE Mock_Panel SHALL collapse that carousel to its Show more state.
5. THE Mock_Panel SHALL render a Conversation section below the three carousels.
6. THE Mock_Panel SHALL render the three loading phases (Extraction, Analysis, Verification) before showing Findings, matching the phase labels in `site/js/panel.js` and `src/panel.js`.
7. WHEN a Lab_Fixture's selected carousel has no Findings, THE Mock_Panel SHALL render a friendly empty-state message for that carousel instead of an empty card.
8. *(Superseded by Requirements 13 to 16.)* THE Mock_Panel SHALL write nothing to storage and produce no console output. Its only network call is the same-origin request to the Demo_Endpoint defined in Requirement 13.
9. THE Mock_Panel SHALL compute every Verification_Result shown through the Quote_Verifier rather than through a value authored on the Lab_Fixture.
10. *(Amended)* The structure and visual details of the Mock_Panel are defined by Requirement 17; criteria 1 to 7 above remain in force and Requirement 17 adds to them.

### Requirement 7: Simulator takes over the whole viewport with a full-height side panel

**User Story:** As a visitor, I want the simulated site to fill my whole window with Gabriel's panel docked at the right like the real Chrome side panel, so that the demo feels like using the real extension on a real page.

*This requirement supersedes the earlier side-by-side layout criteria (Mock_Browser in a wider grid column next to a Mock_Panel in a fixed `360px` grid column inside a max-width Scene container). Existing tests that assert that grid template or container size must be rewritten to the criteria below.*

#### Acceptance Criteria

1. THE Simulator Scene SHALL render as a Full_Viewport_Stage whose height is `100vh`, overridden by `100dvh` where supported, and whose width equals the viewport width.
2. THE Full_Viewport_Stage SHALL have no `max-width` constraint, no horizontal outer margin and no card border, radius or padding that reduces the area available to the Browser_Frame and the Mock_Panel.
3. THE Browser_Frame SHALL fill the full height of the Full_Viewport_Stage below the Fixture_Bar and SHALL contain a tab, an address bar showing the selected Lab_Fixture's address, and the Replica_Viewport.
4. THE Replica_Viewport SHALL fill the full remaining width and height of the Browser_Frame below the address bar.
5. WHEN the selected replica page is taller than the Replica_Viewport, THE Replica_Viewport SHALL scroll its content vertically inside the Browser_Frame without scrolling the Landing_Page document.
6. WHEN the viewport is 45rem wide or wider, THE Landing_Page SHALL dock the Mock_Panel at the right edge of the Full_Viewport_Stage at the full height of the stage, with a width between 340px and 400px.
7. WHEN the viewport is 45rem wide or wider, THE Browser_Frame SHALL occupy all width of the Full_Viewport_Stage not used by the Mock_Panel.
8. WHILE the Mock_Panel content is taller than the panel's height, THE Mock_Panel SHALL scroll its content vertically inside its own region without moving the Browser_Frame.
9. WHEN the viewport is narrower than 45rem, THE Landing_Page SHALL keep the Replica_Viewport at the full viewport width and SHALL place the Mock_Panel either below the Browser_Frame or in a bottom sheet that spans the full viewport width.
10. WHERE the Mock_Panel is a bottom sheet in the Narrow_Layout, THE Landing_Page SHALL provide a keyboard-operable control that expands and collapses the bottom sheet and SHALL expose its expanded state through `aria-expanded`.
11. AT a viewport width of 320px, THE Landing_Page SHALL render the Full_Viewport_Stage without horizontal scrolling of the document and without horizontal scrolling inside the Replica_Viewport at its default state.
12. WHEN a visitor selects a different Lab_Fixture, THE Replica_Viewport SHALL reset its scroll position to the top.
13. WHILE a visitor scrolls the Landing_Page from the previous Scene into the Simulator Scene, THE Landing_Page SHALL let the Full_Viewport_Stage occupy the viewport once the Scene is aligned, so that no other Scene content shows beside or inside the stage.

### Requirement 12: Brand_Mark and Fixture_Bar coexist with the full-viewport replica

**User Story:** As a visitor, I want the Gabriel mark and the page selector to stay available without covering the simulated page, so that I can read the whole replica and still switch pages.

#### Acceptance Criteria

1. WHILE the Full_Viewport_Stage is in view, THE Landing_Page SHALL keep the Brand_Mark visible and SHALL leave the Brand_Mark's bounding box outside the bounding boxes of the Replica_Viewport's page content and of the Mock_Panel.
2. THE Full_Viewport_Stage SHALL reserve a top band at least as tall as the Brand_Mark, containing the Fixture_Bar, so that the Browser_Frame and the Mock_Panel begin below that band.
3. THE Fixture_Bar SHALL list the three Lab_Fixtures as keyboard-operable controls, each with an accessible name and a visible focus indicator.
4. THE Fixture_Bar SHALL occupy a single row of at most 3.5rem in height at viewport widths of 45rem and wider.
5. WHEN the viewport is narrower than 45rem, THE Fixture_Bar SHALL remain a single row that scrolls horizontally inside itself or wraps to at most two rows, without scrolling the document horizontally.
6. WHEN a visitor activates a Fixture_Bar control, THE Simulator SHALL select the matching Lab_Fixture and move focus to no element outside the Full_Viewport_Stage.
7. THE Brand_Mark's z-index SHALL place it above the Fixture_Bar's band but SHALL NOT overlap any Fixture_Bar control.

### Requirement 8: Closing Scene is reduced to one statement and one GitHub button

**User Story:** As a visitor who has reached the end of the page, I want one clear next step, so that I am not asked to perform a multi-step local install just to understand the project.

#### Acceptance Criteria

1. THE Closing_Scene SHALL render a headline, one sentence of supporting text, and exactly one button, WHERE the sentence states that the Landing_Page is a simulation made to show how Gabriel works and instructs the visitor to open the repository and install Gabriel in Google Chrome to use it for real.
2. THE Closing_Scene's button SHALL link to `https://github.com/Valdefer54/Gabriel`.
3. THE Closing_Scene's button SHALL open its link in a new browsing context with `rel="noopener"`.
4. THE Closing_Scene SHALL NOT render the numbered local-install steps list that existed in the Landing_Page before this feature.
5. THE Closing_Scene SHALL NOT render content other than the headline, the one sentence and the one button.

### Requirement 9: A minimal footer keeps judging documents and required notices

**User Story:** As a judge, I want to still find the install guide and legal notices after the closing Scene is simplified, so that evaluating the submission does not depend on content that was removed from the main flow.

#### Acceptance Criteria

1. WHERE a footer is present, THE Landing_Page SHALL list the judges' install guide, the repository README, the development guide, the third-party notices and the license among its links.
2. THE Landing_Page SHALL render the Trademark_Note in the footer.
3. *(Amended)* THE Landing_Page SHALL render a Simulation_Label-equivalent disclosure outside the Mock_Browser, in the Simulator Scene's `#simulator-honesty` paragraph and in the footer, and not in the Closing_Scene. The disclosure wording is defined by Requirement 16 (the simulated page text is sent to a server that runs the analysis); the earlier "sends nothing over the network" wording is superseded.

### Requirement 10: No architecture or dependency changes

**User Story:** As the maintainer, I want this redesign to stay inside the project's existing technical boundaries, so that the site keeps opening from `file://` and keeps its security properties.

#### Acceptance Criteria

1. THE Landing_Page SHALL load every script as a classic, non-module `<script>` tag.
2. THE Landing_Page SHALL NOT add an entry to `package.json` dependencies.
3. *(Amended)* THE Landing_Page SHALL NOT issue a request from the browser to any host other than its own origin. The only network call the browser makes is the same-origin `POST /api/analyze` to the Demo_Endpoint; the Demo_Endpoint's server-side call to DeepSeek is not a browser request.
4. THE Landing_Page SHALL NOT load a web font file; type SHALL use system font stacks and the existing Georgia-based stack.
5. THE Landing_Page SHALL NOT load a raster image file other than the Gabriel PNG icons already present under `src/icons/`.
6. THE Repository_Boundary SHALL hold: no file under `site/` SHALL import or load code from `src/` or `server/`.
7. THE Landing_Page SHALL NOT claim, in any visible or source text, that Gabriel detects disinformation or verifies the truth of a claim.
8. THE project SHALL add no entry to `package.json` `dependencies` for the Demo_Endpoint; the Vercel CLI MAY be used as a development tool outside `dependencies`.

### Requirement 11: Automated tests cover the redesign

**User Story:** As the maintainer, I want the existing automated test suite to exercise the new fixtures, renderers and layout rules, so that a regression is caught before it reaches a reviewer.

#### Acceptance Criteria

1. WHEN `npm test` runs after this feature is implemented, THE test suite SHALL pass with zero failures.
2. THE test suite SHALL verify that the three Lab_Fixtures contain at least one amount Finding, one negation Finding, one rejected (altered) quotation and one ambiguous quotation, matching Requirement 4.
3. THE test suite SHALL verify that every Lab_Fixture's valid evidence quotation is a verbatim substring of that Lab_Fixture's page or post text.
4. THE test suite SHALL verify that the Brand_Mark markup and its fixed/sticky positioning rule are present in the Landing_Page's HTML and CSS.
5. THE test suite SHALL verify that the Closing_Scene contains no local-install steps list and exactly one link to `https://github.com/Valdefer54/Gabriel`.
6. THE test suite SHALL verify the Repository_Boundary continues to hold after the Site_Renderer files are added.
7. THE test suite SHALL verify that no Landing_Page file contains a claim that Gabriel detects disinformation or verifies the truth of a claim.
8. THE test suite SHALL verify that the Mock_Panel markup produced by the Simulator contains the three stacked-carousel section labels in the order Possible fallacies, Possible biases, Other points.
9. THE test suite SHALL verify that each Site_Renderer's output contains every Site_Chrome element listed in Requirement 5 criteria 8, 9 and 10.
10. THE test suite SHALL verify that no Site_Chrome control navigates away from the Landing_Page or issues a network request, and that no Site_Renderer file references a remote host, raster image or web font.
11. THE test suite SHALL replace any assertion of the previous `360px` grid column or max-width container with assertions of Requirement 7: a `100vh`/`100dvh` stage, no `max-width` on the stage, and a docked panel width between 340px and 400px.
12. THE render-check SHALL, at 1440×900, 1024×768, 390×844 and 320×640, assert that the Browser_Frame's width equals the viewport width minus the docked Mock_Panel width (or equals the viewport width in the Narrow_Layout), that the stage height equals the viewport height, that the Replica_Viewport scrolls internally, and that the Brand_Mark's bounding box does not intersect the Replica_Viewport's content area.
13. THE render-check SHALL assert, for each Lab_Fixture, that the rendered page shows its Site_Chrome elements and exposes no horizontal overflow at 320px.

### Requirement 13: Live analysis through the Demo_Endpoint

**User Story:** As a visitor, I want the Simulator to analyse the simulated page for real, as the Chrome extension would, so that I see what Gabriel actually does and not a recording.

#### Acceptance Criteria

1. WHEN a visitor activates Start analysis in the Mock_Panel, THE Simulator SHALL send one `POST` request to the same-origin path `/api/analyze` with a JSON body containing the Fixture_Id of the selected Lab_Fixture, the mode, and the page text of that Lab_Fixture.
2. THE Demo_Endpoint SHALL be implemented as a Vercel serverless function in a top-level `api/` directory outside `site/`.
3. WHEN the Demo_Endpoint receives an accepted request, THE Demo_Endpoint SHALL pass the input to the Analysis_Pipeline from `server/analysis.mjs` and SHALL return the pipeline's findings, so that the prompt rules, JSON schema, and server-side verbatim quote verification are those of the real extension, including the rule that Gabriel does not claim to detect disinformation or verify truth.
4. WHEN a visitor submits a question through the Conversation section, THE Simulator SHALL send it to the Demo_Endpoint together with the Fixture_Id, the page text and the visitor's question, and THE Demo_Endpoint SHALL answer it through the same Analysis_Pipeline question behaviour used by the real extension.
5. WHILE a request to the Demo_Endpoint is pending, THE Mock_Panel SHALL show the three loading phases (Extraction, Analysis, Verification) from Requirement 6 criterion 6.
6. THE Demo_Endpoint SHALL read `DEEPSEEK_API_KEY` only from the server environment, and THE Landing_Page SHALL NOT contain the key in any `site/` file, any response body, any response header, any log line or any client-side code.
7. WHEN the Simulator receives a Live_Result, THE Simulator SHALL re-verify every returned quotation with the Quote_Verifier against the selected Lab_Fixture's text and SHALL display only Findings whose quotation passes.
8. WHEN the Simulator receives a Live_Result, THE Verification_Log SHALL list each returned quotation with its computed verified or rejected result and rejection reason, and SHALL label the log as live.
9. THE Demo_Endpoint SHALL accept no client-supplied model name, prompt text, system message, temperature, token limit or API key; THE Demo_Endpoint SHALL ignore such fields if present in the request body.
10. THE Demo_Endpoint SHALL write no document text to logs and SHALL store no document text.
11. THE Demo_Endpoint handler SHALL accept its analysis function as an injectable dependency, so that a test can run the handler without network access.

### Requirement 14: Demo_Endpoint safeguards

**User Story:** As the project owner, I want the public endpoint to be unusable as a free general-purpose language model, so that the demo cannot spend my API budget on someone else's requests.

#### Acceptance Criteria

1. IF the submitted Fixture_Id is not one of `atlantic`, `x` or `uber`, THEN THE Demo_Endpoint SHALL respond with status 400 and SHALL NOT call the Analysis_Pipeline.
2. IF the submitted page text is not exactly equal to the Fixture_Text_Registry text for the submitted Fixture_Id, THEN THE Demo_Endpoint SHALL respond with status 400 and SHALL NOT call the Analysis_Pipeline.
3. WHEN the Demo_Endpoint calls the Analysis_Pipeline, THE Demo_Endpoint SHALL use the Fixture_Text_Registry text and a server-defined mode, not values taken from the request.
4. IF a request body exceeds 64 KiB, THEN THE Demo_Endpoint SHALL respond with status 413 and SHALL NOT call the Analysis_Pipeline.
5. IF the same client IP address has made more than 10 analysis requests within a 10-minute window, THEN THE Demo_Endpoint SHALL respond with status 429 and a Retry-After header and SHALL NOT call the Analysis_Pipeline.
6. IF the Demo_Endpoint has served more than a configured global daily number of analysis requests (environment variable `DEMO_DAILY_LIMIT`, default 300), THEN THE Demo_Endpoint SHALL respond with status 429 and the message "The demo limit has been reached for today" and SHALL NOT call the Analysis_Pipeline.
7. THE Demo_Endpoint SHALL accept only `POST` requests and SHALL respond with status 405 to any other method.
8. WHEN a request carries an `Origin` header that differs from the deployed origin or the local development origin, THE Demo_Endpoint SHALL respond with status 403 and SHALL NOT call the Analysis_Pipeline; THE Demo_Endpoint SHALL NOT send an `Access-Control-Allow-Origin` header that allows another origin.
9. IF `DEEPSEEK_API_KEY` is missing from the server environment, THEN THE Demo_Endpoint SHALL respond with status 503 and a message that does not reveal configuration details beyond "the live demo is not configured".
10. THE Demo_Endpoint SHALL return error responses as JSON of the form `{ "error": "<friendly message>" }` containing no stack trace, no key and no document text.
11. WHERE the hosting platform keeps rate-limit counters only per function instance, THE Demo_Endpoint documentation SHALL state that the per-IP and daily counters are best-effort per instance and SHALL name the platform-level spend limit on the DeepSeek account as the hard cap.

### Requirement 15: Honest fallback to prepared examples

**User Story:** As a visitor, I want the demo to tell me plainly when live analysis is not available, so that I never mistake a prepared example for a real analysis.

#### Acceptance Criteria

1. IF the request to the Demo_Endpoint fails to connect, times out after 90 seconds, or returns status 5xx, THEN THE Simulator SHALL show a message stating that live analysis is unavailable and SHALL show the Prepared_Examples for the selected Lab_Fixture.
2. IF the Demo_Endpoint returns status 429, THEN THE Simulator SHALL show the friendly message returned by the Demo_Endpoint ("demo limit reached") and SHALL show the Prepared_Examples.
3. IF the Demo_Endpoint returns status 503 because the key is missing, THEN THE Simulator SHALL show a message that the live demo is not configured and SHALL show the Prepared_Examples.
4. WHILE the Mock_Panel shows Prepared_Examples, THE Mock_Panel SHALL display a visible label "Prepared example, not a live analysis" adjacent to the carousels and in the Verification_Log.
5. WHILE the Mock_Panel shows a Live_Result, THE Mock_Panel SHALL NOT display the prepared-example label.
6. WHEN a visitor presses Start analysis again after a fallback, THE Simulator SHALL attempt a new live request.
7. IF a Live_Result contains a Finding whose quotation fails the client-side Quote_Verifier, THEN THE Simulator SHALL omit that Finding and SHALL record the rejection in the Verification_Log.
8. WHEN the Landing_Page is opened locally through `npm start` or `vercel dev`, THE Simulator SHALL reach the Demo_Endpoint on the same origin and SHALL run live analysis when `DEEPSEEK_API_KEY` is set locally.
9. WHEN the Landing_Page is opened from `file://`, THE Simulator SHALL show the Prepared_Examples with the prepared-example label and a message that live analysis needs the deployed or locally served page.

### Requirement 16: Honest disclosure wording for live analysis

**User Story:** As a visitor, I want to know what happens to the simulated page text I analyse, so that I can trust the demo.

*This requirement supersedes the "sends nothing over the network" disclosures in Requirement 6 criterion 8, Requirement 9 criterion 3, `#simulator-honesty`, the footer and the README files.*

#### Acceptance Criteria

1. THE `#simulator-honesty` paragraph SHALL state that the pages shown are simulations, that pressing Start analysis sends the text of the simulated page to a server that runs the analysis, and that nothing else from the visitor is collected.
2. THE Landing_Page footer SHALL contain the same disclosure as criterion 1.
3. THE README files SHALL replace the sentence that the Simulator sends nothing over the network with the disclosure of criterion 1.
4. THE Closing_Scene SHALL keep containing no disclosure paragraph (Requirement 9 criterion 3 remains in force for the Closing_Scene).
5. THE Landing_Page SHALL NOT claim, in any visible or source text, that Gabriel detects disinformation or verifies the truth of a claim.
6. THE Landing_Page SHALL NOT use browser storage, cookies, analytics or any other collection of visitor data.

### Requirement 17: Mock_Panel mirrors the original extension interface

**User Story:** As a visitor, I want the panel in the demo to be the real Gabriel panel interface, so that what I try is what I would get in Chrome.

#### Acceptance Criteria

1. THE Panel_Mirror SHALL reproduce the real panel's structure from `src/panel.html`: the loading dialog (`#loading`, `#phase`, `#phrase`), the intro with the source heading (`#source`), the Start analysis form (`#analysis`, `#analyze`), the `#info` message, the `#friendly` block with its Analyze this page anyway button, the `#status` line, the `#results` section with `#empty-findings`, the `#carousels` container with three carousel sections, `#carousel-live`, the `#chat` section with `#turns-region`, `#turns` and the `#ask` form, and the footer upload area (`#pick`, `#file`).
2. THE Panel_Mirror SHALL present the three carousels in the order Possible fallacies, Possible biases, Other points, each with the same glyph, label, count, Show more toggle, position indicator, previous and next arrows and slide container, using the same ids and classes as `src/panel.html` (`carousel`, `carousel-head`, `carousel-label`, `carousel-count`, `carousel-more`, `carousel-position`, `carousel-card`, `carousel-arrow`, `slide`, `sr-only`).
3. THE Panel_Mirror SHALL use the same typography, spacing scale, colours, border radii and interaction states (hover, focus, disabled, expanded, collapsed, loading, empty, error) as `src/panel.css`, adapted into a `site/` stylesheet and scoped so that it does not alter the rest of the Landing_Page.
4. THE Panel_Mirror SHALL load the Gabriel PNG icon from `src/icons/` in the loading dialog in place of `gabriel.svg`, because Requirement 10 criterion 5 admits no other image asset.
5. WHEN the Mock_Panel is first shown for a Lab_Fixture, THE Mock_Panel SHALL show the source heading and the Start analysis button, and SHALL show no Findings until analysis completes.
6. THE Mock_Panel SHALL render the upload area as an illustrative control; WHEN a visitor activates it, THE Mock_Panel SHALL show a short message that the Simulator analyses only the three simulated pages and SHALL NOT read or send a file.
7. THE Mock_Panel SHALL render Findings as the real panel's cards render them (headline, explanation, evidence quotation, Show passage on page control where the quotation is unique), using the field names the Analysis_Pipeline returns.
8. THE Mock_Panel MAY add the Verification_Log and the prepared-example label as site-only additions, placed outside the mirrored regions and labelled as additions in the markup comments.
9. THE `site/` source of the Panel_Mirror SHALL contain a comment naming `src/panel.html`, `src/panel.css`, `src/panel.js` and `src/sections.js` as the files it mirrors, and `DEVELOPMENT.md` SHALL document how to keep it in sync.
10. THE Panel_Mirror SHALL NOT import, fetch or reference any file under `src/` or `server/`, other than the PNG icons permitted by Requirement 10 criterion 5.
11. WHEN a visitor moves to a different finding in a carousel, THE Mock_Panel SHALL behave as Requirement 6 criterion 4 states.

### Requirement 18: Deployment and local operation

**User Story:** As the maintainer, I want clear deployment instructions, so that I can publish the demo on Vercel and run it locally without exposing my key.

#### Acceptance Criteria

1. THE repository SHALL contain a `vercel.json` that serves `site/` as the static output directory and routes `/api/analyze` to the Demo_Endpoint, with no build step.
2. THE documentation (`DEVELOPMENT.md`) SHALL list the environment variable names `DEEPSEEK_API_KEY` (required), `DEEPSEEK_MODEL` (optional, existing default) and `DEMO_DAILY_LIMIT` (optional, default 300).
3. THE documentation SHALL state how to set `DEEPSEEK_API_KEY` on Vercel (Project Settings, Environment Variables, or `vercel env add DEEPSEEK_API_KEY`) for the Production and Preview environments, and that the key is never committed.
4. THE documentation SHALL state how to run the demo locally with `vercel dev` using a git-ignored `.env`, and how `npm start` serves the same endpoint behavior.
5. THE `.env.example` file SHALL list `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` and `DEMO_DAILY_LIMIT` with empty or default values and no real secret.
6. THE documentation SHALL state that the DeepSeek account used by the deployment carries a platform-level spend limit, per Requirement 14 criterion 11.
7. THE documentation SHALL list the files that must be kept in sync: the Fixture_Text_Registry and the `site/` fixture data.

### Requirement 19: Tests for live analysis, safeguards and panel parity

**User Story:** As the maintainer, I want automated tests for the live path, so that regressions in honesty, safeguards or panel fidelity are caught before release.

*This requirement amends Requirement 11. Existing tests that assert the "sends nothing over the network" wording or sample-only Simulator behaviour SHALL be updated to the criteria of Requirements 13 to 17.*

#### Acceptance Criteria

1. WHEN `npm test` runs, THE test suite SHALL pass with zero failures and SHALL need no network access and no `DEEPSEEK_API_KEY`.
2. THE test suite SHALL test the Simulator with a stubbed `fetch` for these cases: live success (findings shown, Verification_Log labelled live, no prepared-example label), a returned Finding with an altered quotation (omitted and logged as rejected), status 429 (friendly message and prepared examples), status 503 (not-configured message and prepared examples), a network error (unavailable message and prepared examples), and a timeout.
3. THE test suite SHALL verify that the Simulator calls `fetch` only with the same-origin path `/api/analyze` and that the request body contains no key, model, or prompt field.
4. THE test suite SHALL test the Demo_Endpoint handler with an injected analysis function for: allowed fixture and exact text (analysis called with the registry text), unknown Fixture_Id (400, not called), altered text (400, not called), oversized body (413, not called), non-POST (405), foreign Origin (403), per-IP limit exceeded (429 with Retry-After), daily limit exceeded (429), missing key (503), and analysis function failure (error JSON without stack trace).
5. THE test suite SHALL verify that the handler's responses and its logging calls never contain the value of `DEEPSEEK_API_KEY` or the document text.
6. THE test suite SHALL verify that the Fixture_Text_Registry text of each fixture equals the text in the `site/` fixture data.
7. THE test suite SHALL verify that no `site/` file contains the string `DEEPSEEK_API_KEY` or imports from `src/` or `server/`.
8. THE test suite SHALL read `src/panel.html` as text only and verify that the Panel_Mirror contains the same ordered carousel keys (fallacies, biases, other), the same section label texts (Possible fallacies, Possible biases, Other points, Conversation), the same Start analysis, Show more and Ask button texts, and every id and class named in Requirement 17 criteria 1 and 2.
9. THE test suite SHALL verify that the `#simulator-honesty` paragraph and the footer contain the Requirement 16 disclosure and no longer contain the phrase "sends nothing".
10. THE test suite SHALL verify that `vercel.json` exists, that `.env.example` lists the three variable names, and that `package.json` `dependencies` gained no entries.
11. THE test suite SHALL keep the earlier assertions for classic scripts, no web fonts, no raster images other than `src/icons/*.png`, and the no-truth-claim rule.

## Non-Functional Requirements

### Accessibility

1. THE Landing_Page SHALL keep exactly one `<h1>` element across the document.
2. THE Landing_Page SHALL keep a `<main>` landmark, a skip-to-content link and a `<footer>` landmark.
3. THE Landing_Page SHALL keep every interactive control reachable by keyboard with a visible focus indicator.
4. THE Landing_Page SHALL honor `prefers-reduced-motion: reduce` by disabling scroll-reveal, loading animation and transition effects.
5. THE Landing_Page SHALL maintain a text contrast ratio of at least 4.5:1 for body and placeholder text and at least 3:1 for large text and UI component boundaries.
6. AT a viewport width of 320px, THE Landing_Page SHALL render without horizontal scrolling.

### Performance

1. THE Landing_Page SHALL keep its total file size, across `site/` plus the referenced `src/icons/` PNGs, under a reasonable static-site budget consistent with the project's existing under-1MB `site/` size check.
