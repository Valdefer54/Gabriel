# Requirements Document

## Introduction

Gabriel is a desktop Chrome extension that helps a reader inspect the text of a web page or a supplied document. The reader asks a question or starts an analysis. A model proposes findings, each backed by a verbatim quotation. A local server verifies every quotation against the claimed page or post. The reader then judges whether the passage supports the interpretation.

Hackathon judges cannot be expected to install a local Node.js service, supply a provider key and load an unpacked extension before they understand the product. This feature is a single landing page that explains why Gabriel exists, what it does, and how it behaves. The page presents the explanation as a scrollytelling narrative and includes an interactive simulation of the extension working on several realistic web pages.

The simulation is a simulation. It runs entirely in the visitor's browser on fictional fixtures. It does not call DeepSeek, the local Gabriel server or any other network service. It does reproduce the real flow: extraction, explicit start, analysis, quotation verification, passage location and follow-up questions.

The user asked for the "impeccable" design skill (impeccable.style) to guide the visual design. No such skill is installed in this workspace, so the design requirements below state its intent as testable criteria: a distinctive, high-craft interface, deliberate typography, spacing and motion, and accessibility as a baseline.

Existing material to reuse and not to overwrite: `README.md`, `DEVELOPMENT.md`, `submission/JUDGES.txt`, `submission/CHECKLIST.md`, the existing `demo/index.html` walkthrough, the `src/panel.css` palette and the `src/icons/gabriel.svg` logo. The landing page is a separate deliverable from the extension in `src/`, so `npm run build` output in `dist/` remains unchanged. The user will request content changes after the first version.

## Glossary

- **Landing_Page**: The static web page, written in English, that this feature produces.
- **Visitor**: A person viewing the Landing_Page, primarily a hackathon judge.
- **Narrative**: The ordered sequence of scroll-driven sections that explains the problem, the product and its trust model.
- **Scene**: One section of the Narrative whose content or visual state changes as the Visitor scrolls through the section.
- **Simulator**: The interactive component of the Landing_Page that imitates Gabriel running on simulated web pages.
- **Mock_Browser**: The Simulator's imitation of a browser window containing a Simulated_Page and the Mock_Panel.
- **Simulated_Page**: A fictional web page, document or social thread rendered inside the Mock_Browser from a Fixture.
- **Mock_Panel**: The Simulator's imitation of the Gabriel side panel, visually consistent with `src/panel.html` and `src/panel.css`.
- **Fixture**: A static data record holding a Simulated_Page's text, its page or post identifiers, the findings a model would propose, and the answers to its suggested questions.
- **Finding**: A reading note with a category, a title, a plain-English explanation, a suggested question and one or more quotations.
- **Quotation**: A verbatim passage from a Simulated_Page, kept in its original language, with the page or post identifier it claims.
- **Quote_Verifier**: The Simulator's function that checks a proposed Quotation against the claimed page or post text of its Fixture.
- **Verification_Result**: The outcome of the Quote_Verifier for one Quotation, either verified or rejected.
- **Brand_Palette**: The Gabriel colors defined in `src/panel.css`: ink `#172335`, muted `#526074`, line `#bac4d0`, paper `#f3f5f8`, accent `#142337` and tint `#e3e8ef`, plus the logo colors in `src/icons/gabriel.svg`.
- **Logo**: The artwork in `src/icons/gabriel.svg`, a bearded figure with round glasses and a tilted beret.
- **Reduced_Motion_Preference**: The Visitor's `prefers-reduced-motion: reduce` browser setting.
- **Install_Guide**: The document `submission/JUDGES.txt`, which describes the local test build.

## Requirements

### Requirement 1: Opening context and purpose

**User Story:** As a Visitor, I want the page to open with why Gabriel exists and what it does, so that I understand the product before I read any detail.

#### Acceptance Criteria

1. WHEN the Landing_Page loads, THE Landing_Page SHALL display, within the first viewport, a headline stating the problem Gabriel addresses and a one-sentence statement of what Gabriel is.
2. WHEN the Landing_Page loads, THE Landing_Page SHALL identify Gabriel as a desktop Chrome extension within the first viewport.
3. THE Landing_Page SHALL provide, within the first viewport, a control that moves the Visitor to the Simulator.
4. THE Narrative SHALL state that Gabriel supports ordinary HTML pages, individual X posts with visible replies, and uploaded PDF, DOCX, Markdown and TXT files.
5. THE Narrative SHALL state that every substantive finding comes with a passage the reader can check.
6. THE Landing_Page SHALL write all site text in English.

### Requirement 2: Scrollytelling narrative

**User Story:** As a Visitor, I want the explanation to unfold as I scroll, so that each idea is introduced in order and I can follow the product's logic.

#### Acceptance Criteria

1. THE Narrative SHALL present, in this order, the Scenes: the problem, what Gabriel does, how a reading works, the trust model, the Simulator and how to run Gabriel.
2. WHILE the Visitor scrolls through a Scene, THE Landing_Page SHALL update that Scene's visual state to match the portion of the Scene in view.
3. WHEN a Scene enters the viewport, THE Landing_Page SHALL mark the matching entry in a visible progress indicator as current.
4. THE Landing_Page SHALL keep each Scene's text readable without requiring the Visitor to complete any interaction.
5. THE Landing_Page SHALL provide in-page links that move the Visitor directly to each Scene.
6. WHERE the browser does not execute scripts, THE Landing_Page SHALL display every Scene's text in reading order as static content.

### Requirement 3: Trust model explanation

**User Story:** As a judge, I want to see who does what in Gabriel's trust model, so that I can judge whether its answers are reliable.

#### Acceptance Criteria

1. THE Narrative SHALL state that the model proposes findings, the server verifies each quotation against its claimed page, and the reader evaluates the interpretation.
2. THE Narrative SHALL state that Gabriel sends text to DeepSeek only after the reader chooses Start analysis or Ask.
3. THE Narrative SHALL state that a verified quotation proves the words appear on the claimed page and does not prove the interpretation is correct.
4. THE Narrative SHALL state that Gabriel consults no outside sources and that scanned PDFs need a copy with selectable text.
5. THE Narrative SHALL state that findings and answers are in English while evidence quotations remain in the source language.
6. THE Landing_Page SHALL describe the data flow from the open page through the local Node.js service on `127.0.0.1` to the model provider and back, using no more detail than `DEVELOPMENT.md` documents.

### Requirement 4: Simulated pages

**User Story:** As a Visitor, I want to choose among several realistic pages, so that I can see Gabriel handle different kinds of text.

#### Acceptance Criteria

1. THE Simulator SHALL offer at least four Simulated_Pages: a news story, a social thread with replies, a multi-page terms-of-service document with page numbers, and a news story whose source language is not English.
2. THE Simulator SHALL render each Simulated_Page inside the Mock_Browser with browser chrome that shows a tab title and a fictional address.
3. THE Simulator SHALL label each Simulated_Page as fictional.
4. WHEN the Visitor selects a Simulated_Page, THE Simulator SHALL replace the displayed page and reset the Mock_Panel to its initial state.
5. THE Simulator SHALL present the terms-of-service Simulated_Page as a paginated document in which each page has a visible page number.
6. THE Simulator SHALL present the social thread Simulated_Page as a numbered sequence of posts, each with a visible author name.
7. THE Simulator SHALL take every Simulated_Page's text from its Fixture and not from a live web address.

### Requirement 5: Simulated extension interface

**User Story:** As a Visitor, I want the extension's panel shown on top of the page, so that I can see what the real interface looks like and how to use it.

#### Acceptance Criteria

1. THE Simulator SHALL render the Mock_Panel beside or over the Simulated_Page, using the Brand_Palette, the Logo, the panel heading style and the labels "Start analysis", "Reading notes", "View quote", "Show passage on page", "Your question" and "Ask" as they appear in the extension.
2. WHEN a Simulated_Page is displayed, THE Mock_Panel SHALL show the page's source title and a Start analysis control.
3. THE Mock_Panel SHALL display the notice that starting an analysis sends the text to DeepSeek, together with a notice that the Simulator itself sends nothing.
4. WHERE the Simulated_Page is a file, THE Mock_Panel SHALL show the "Upload a file" control as a non-functional illustration labelled as such.
5. THE Mock_Panel SHALL keep its text, controls and layout usable when the Mock_Browser is 320 CSS pixels wide.

### Requirement 6: Simulated analysis flow

**User Story:** As a Visitor, I want to run the analysis myself and watch each stage, so that I understand the full flow from extraction to verified findings.

#### Acceptance Criteria

1. WHEN the Visitor activates Start analysis, THE Simulator SHALL show a loading state that names the current phase, using the extension's phrases "Checking the wording", "Looking for evidence" and "Reading in context".
2. WHILE the loading state is displayed, THE Simulator SHALL show the stages extraction, analysis and quotation verification in order, each marked complete when the next begins.
3. WHEN the loading state ends, THE Mock_Panel SHALL list the Fixture's Findings under the heading "Reading notes", each with its category, title, explanation and suggested question.
4. THE Simulator SHALL use only the categories the extension uses: "Possible bias", "Possible fallacy" and "Insufficient evidence" for news, and "News", "Opinion", "Meme or humor", "Possible sarcasm", "Possible ragebait", "Possible hate speech" and "Possible fallacy" for posts.
5. THE Simulator SHALL end the loading state within 6 seconds of the Visitor activating Start analysis.
6. THE Simulator SHALL perform no network request when the Visitor activates Start analysis.
7. WHEN the Visitor activates Start analysis a second time on the same Simulated_Page, THE Simulator SHALL display the same Findings in the same order.

### Requirement 7: Quotation verification

**User Story:** As a judge, I want to watch quotations being checked against the page, so that I can see why Gabriel's evidence is trustworthy.

#### Acceptance Criteria

1. WHEN the Simulator prepares a Finding for display, THE Quote_Verifier SHALL check each Quotation against the text of the claimed page or post of the Fixture, after collapsing whitespace only.
2. THE Quote_Verifier SHALL treat digits, punctuation, case, negation and language as significant and SHALL leave them unchanged.
3. WHEN a Quotation is found in its claimed page or post, THE Mock_Panel SHALL display it with a visible verified indicator that also states the page or post identifier as text.
4. IF a Quotation is absent from its claimed page or post, THEN THE Simulator SHALL withhold that Finding from "Reading notes" and SHALL record the rejection in a visible verification log.
5. THE Simulator SHALL include in at least one Fixture a proposed Finding whose Quotation is altered or attributed to the wrong page, so that the Visitor can see the Quote_Verifier reject it.
6. WHEN the Visitor opens the verification log, THE Simulator SHALL show, for each proposed Quotation, the claimed page or post, the Verification_Result and the reason for a rejection.
7. THE Simulator SHALL derive each Verification_Result by executing the Quote_Verifier against Fixture text at runtime and not by reading a stored outcome.
8. FOR ALL Quotations accepted by the Quote_Verifier, the Quotation, after whitespace collapsing, SHALL occur as a contiguous substring of the claimed page or post text (invariant).
9. FOR ALL Fixtures, running the Quote_Verifier twice on the same input SHALL yield the same Verification_Result (idempotence).
10. FOR ALL Quotations accepted by the Quote_Verifier, appending a digit to the Quotation SHALL cause the Quote_Verifier to reject it when the page text does not contain the extended string (boundary behavior).

### Requirement 8: Locating the passage on the page

**User Story:** As a Visitor, I want to jump from a quotation to its place on the page, so that I can see the evidence in context as the extension does.

#### Acceptance Criteria

1. WHEN the Visitor opens "View quote" or "View quotes", THE Mock_Panel SHALL reveal each Quotation with the label "Show passage on page" for a unique match.
2. WHEN the Visitor activates "Show passage on page", THE Simulator SHALL scroll the Simulated_Page to the matching passage, highlight the passage and move keyboard focus to it.
3. WHEN the matching passage is on another page of a paginated Simulated_Page, THE Simulator SHALL display that page before highlighting the passage.
4. WHILE a passage is highlighted, THE Simulator SHALL convey the highlight with both a background color and a non-color cue.
5. WHEN the Visitor activates "Show passage on page" for a different Quotation, THE Simulator SHALL remove the previous highlight.
6. IF a Quotation matches more than one passage on the Simulated_Page, THEN THE Mock_Panel SHALL display the Quotation without the "Show passage on page" control and SHALL state that the passage is ambiguous.
7. WHERE a Fixture has a Quotation in a language other than English, THE Mock_Panel SHALL display the Quotation in that language and SHALL display the Finding's text in English.

### Requirement 9: Follow-up questions

**User Story:** As a Visitor, I want to ask a question about the simulated page, so that I can see how a follow-up answer carries its own evidence.

#### Acceptance Criteria

1. WHEN the Visitor selects a Finding's suggested question, THE Mock_Panel SHALL add that question and its Fixture answer to a "Conversation" section.
2. WHEN the Visitor submits text in "Your question" that matches no Fixture question, THE Mock_Panel SHALL answer "The available text does not answer that question." and SHALL show no Quotation.
3. THE Mock_Panel SHALL show the answer to every matched question with at least one verified Quotation.
4. THE Mock_Panel SHALL limit the "Your question" field to 1,200 characters, matching the extension.
5. THE Fixture for the news story SHALL answer the question "How many Saturday visits were counted?" with 48 and a Quotation containing the amount 48.
6. WHEN the Visitor opens a different Simulated_Page, THE Mock_Panel SHALL clear the Conversation section.
7. THE Simulator SHALL present the answer to an unmatched question as a deterministic Fixture behavior and SHALL NOT present it as the result of a live model.

### Requirement 10: Evidence fidelity in examples

**User Story:** As a maintainer, I want demo examples to keep source words, page numbers, negations and amounts intact, so that the page does not misrepresent how Gabriel treats evidence.

#### Acceptance Criteria

1. THE Fixtures SHALL store each Quotation as a verbatim substring of the Simulated_Page text, in the original language of that text.
2. THE Fixtures SHALL keep every number, amount, negation and expression of doubt that appears in a Quotation identical to the Simulated_Page text.
3. THE Fixtures SHALL assign each Quotation the page or post number on which the text appears.
4. THE Fixtures SHALL contain a Finding about an amount and a Finding about a negation.
5. THE Fixtures SHALL contain only fictional organizations, people and events.
6. THE Fixtures SHALL NOT include text copied from a real news article, real social media post or real contract.
7. THE project test suite SHALL run the Quote_Verifier over every Fixture quotation and fail when any quotation that the Fixture marks as valid is rejected or any quotation that the Fixture marks as invalid is accepted.

### Requirement 11: Brand identity and logo

**User Story:** As a Gabriel maintainer, I want the page to look like Gabriel, so that judges recognize the product they will install.

#### Acceptance Criteria

1. THE Landing_Page SHALL derive its colors from the Brand_Palette.
2. THE Landing_Page SHALL display the Logo from `src/icons/gabriel.svg` without altering its proportions or its colors.
3. WHERE the Logo is displayed on a background lighter than `#d9e2ec`, THE Landing_Page SHALL place it on a dark brand surface so that the Logo's light keyline stays visible.
4. THE Landing_Page SHALL use the Logo in the page header, in the Simulator's Mock_Panel header and in the loading state.
5. THE Landing_Page SHALL use a serif display face for headings and quotations, consistent with the Georgia-based headings in `src/panel.css`.
6. THE Landing_Page SHALL use the page's favicon from the existing icons in `src/icons/`.
7. WHEN the Landing_Page needs an accent color that the Brand_Palette lacks, THE Landing_Page SHALL define it once as a named design token and SHALL use it only for emphasis and highlight.

### Requirement 12: Design quality

**User Story:** As a Visitor, I want a page that looks deliberately designed and not templated, so that I take the product seriously.

#### Acceptance Criteria

1. THE Landing_Page SHALL define typography, spacing, color and motion as named design tokens and SHALL use only those tokens for such values.
2. THE Landing_Page SHALL use a modular type scale with a heading-to-body size ratio of at least 2 for the main headline.
3. THE Landing_Page SHALL limit body text line length to between 45 and 75 characters.
4. THE Landing_Page SHALL give every Scene one dominant visual element and one primary message.
5. THE Landing_Page SHALL omit generic template patterns: unmodified stock gradients, interchangeable icon-and-heading card grids and stock illustrations.
6. WHEN a Scene's content enters the viewport, THE Landing_Page SHALL reveal it with a motion that lasts between 150 ms and 700 ms.
7. THE Landing_Page SHALL use motion only to show sequence, state change or the location of evidence.
8. THE Landing_Page SHALL render the Simulator's panel, page and highlight states with the same visual craft as the rest of the page.

### Requirement 13: Accessibility

**User Story:** As a Visitor using assistive technology or a keyboard, I want the page and the Simulator to be fully usable, so that no Visitor is excluded.

#### Acceptance Criteria

1. THE Landing_Page SHALL give body text a contrast ratio of at least 4.5:1 against its background and large text and interface boundaries a ratio of at least 3:1.
2. THE Landing_Page SHALL make every interactive control reachable and operable by keyboard alone.
3. THE Landing_Page SHALL show a visible focus indicator with a contrast ratio of at least 3:1 on every interactive control.
4. THE Landing_Page SHALL give every interactive control a target size of at least 44 by 44 CSS pixels.
5. THE Landing_Page SHALL use semantic landmarks and a single `h1`, with headings in a logical order.
6. WHEN the Simulator changes state, THE Simulator SHALL announce the new state to assistive technology with a status region written in text.
7. WHEN the Visitor opens or closes the loading state, THE Simulator SHALL keep keyboard focus on a control or heading that is visible.
8. WHILE the Visitor has the Reduced_Motion_Preference, THE Landing_Page SHALL replace scroll-linked animation, parallax and the loading animation with static or instant state changes.
9. THE Landing_Page SHALL provide text alternatives for the Logo and for every informative image.
10. THE Landing_Page SHALL convey meaning such as verified, rejected and highlighted with text or shape in addition to color.

### Requirement 14: Responsiveness and performance

**User Story:** As a Visitor on any device, I want the page to load fast and fit my screen, so that I can evaluate Gabriel without friction.

#### Acceptance Criteria

1. THE Landing_Page SHALL display without horizontal scrolling at viewport widths from 320 to 1920 CSS pixels.
2. WHILE the viewport is narrower than 720 CSS pixels, THE Simulator SHALL stack the Simulated_Page and the Mock_Panel vertically.
3. THE Landing_Page SHALL transfer no more than 1 MB of data on first load, including the Logo, the Fixtures and the fonts.
4. THE Landing_Page SHALL request no resource from a third-party origin.
5. WHEN the Landing_Page loads on a connection of 10 Mbit/s, THE Landing_Page SHALL display its first viewport within 2 seconds.
6. THE Landing_Page SHALL keep cumulative layout shift below 0.1 during load and during the Simulator's state changes.
7. THE Landing_Page SHALL render in the current versions of Chrome, Firefox and Safari.

### Requirement 15: Honest representation and judging access

**User Story:** As a judge, I want the page to be clear about what is simulated and how to run the real product, so that I am not misled and can proceed to a live test.

#### Acceptance Criteria

1. THE Landing_Page SHALL state next to the Simulator that the demo is a simulation on fictional pages and that Gabriel itself runs as an extension with a local service.
2. THE Landing_Page SHALL state that the Simulator's findings are prepared examples and that live findings come from a model and are verified by the local service.
3. THE Landing_Page SHALL summarize the installation steps from the Install_Guide: Chrome 116 or later, Node.js 22.13 or later, starting the local service, and loading the unpacked `dist` folder.
4. THE Landing_Page SHALL link to the Install_Guide, the repository README, the third-party notices and the MIT license.
5. WHILE the entrant's free judging access arrangement is pending in `submission/CHECKLIST.md`, THE Landing_Page SHALL state that judging access is provided by the entrant and SHALL NOT claim that a hosted service or free access exists.
6. THE Landing_Page SHALL NOT state that Kiro generated, reviewed or verified any change unless session evidence supports the statement.
7. THE Landing_Page SHALL link to the fictional library story at `submission/library-news.html` as the live-test page.

### Requirement 16: Privacy and credentials

**User Story:** As a maintainer, I want the landing page to hold no credentials and collect no data, so that it respects the project's privacy rules.

#### Acceptance Criteria

1. THE Landing_Page SHALL contain no provider credential, API key or reference to `.env` contents in any shipped file.
2. THE Landing_Page SHALL store no Visitor input from "Your question" outside the browser tab's memory.
3. THE Landing_Page SHALL set no cookie and SHALL write nothing to local storage or session storage.
4. THE Landing_Page SHALL include no analytics or tracking script.
5. THE Landing_Page SHALL log no Fixture text or Visitor input to the browser console.

### Requirement 17: Project integration

**User Story:** As a maintainer, I want the landing page to fit the repository's build and test conventions, so that it can be reviewed, tested and released with the project.

#### Acceptance Criteria

1. THE Landing_Page SHALL reside in its own directory at the project root and SHALL leave `src/`, `server/` and `dist/` unchanged.
2. THE Landing_Page SHALL open from the file system and from any static file host without a server-side component.
3. THE existing `demo/index.html` SHALL remain in place and keep working.
4. WHEN `npm test` runs, THE test suite SHALL execute the Quote_Verifier tests required by Requirement 7 and Requirement 10.
5. WHEN `npm run build` runs, THE build SHALL produce the same extension output in `dist/` as it did before this feature.
6. THE Landing_Page SHALL add no runtime dependency to `package.json` unless the dependency is recorded in `submission/THIRD-PARTY.md`.
7. THE Landing_Page directory SHALL contain a short README that states how to open and deploy the Landing_Page and how to edit a Fixture.
8. IF a font file or other asset is added, THEN THE project SHALL record its license in `submission/THIRD-PARTY.md`.
9. THE Landing_Page SHALL link to the quote-boundary investigation only as a repository document and SHALL NOT claim a defect in or a fix to quotation boundary handling.
