# Gabriel

A desktop Chrome extension with English reading notes. Open a news story, contract or terms of service and ask a question about the text in front of you. Each substantive answer comes with a passage you can check. In HTML, jump to a unique match on the page. In a text-based PDF, use the page number to find it.

The panel runs locally until you choose **Start analysis** or **Ask**. A Node.js service on your computer sends the prepared text and relevant conversation context to DeepSeek. It checks every returned quotation against the supplied text and page before displaying the answer. Verification covers only that the quoted words appear on the claimed page. It does not check whether a claim is true. A reader still needs to decide whether the passage supports the interpretation. The application does not consult outside sources. Scanned PDFs require a copy with selectable text.

The landing page Simulator (`site/`) uses simulated pages. Pressing **Start analysis** there sends the text of the simulated page to a same-origin server endpoint that runs the analysis on DeepSeek, and the page re-verifies each quotation against that text. Nothing else from the visitor is collected. If the endpoint is unavailable, labelled prepared examples are shown instead. See [site/README.md](site/README.md).

## Run from source

Use desktop Chrome 116 or later and Node.js 22.13 or later. From the folder containing this README run:

```sh
npm ci
npm test
npm run build
```

Copy `.env.example` to `.env`, set `DEEPSEEK_API_KEY` for local development and run `npm start`. Keep the terminal open. Enter `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select **dist**. Local development uses a funded DeepSeek account. For the hackathon, the entrant must provide free judging access. The published build link and access arrangements are pending.

For the component map, request flow, safe change boundaries, Kiro setup and next investigation, see [the development guide](DEVELOPMENT.md). Open this `extension/` directory itself as the Kiro workspace so its project steering and specs are active.

## Try a reading

Open an article and click **Start analysis**. Gabriel explains possible bias, reasoning gaps and claims with limited evidence. Open **View quote** or **View quotes**, then **Show passage on page** to locate a unique match. Use **Your question** to ask a follow-up. Findings and answers are in English. Evidence stays in the source language so you can check the exact words.

On X, open an individual post to analyze its text and the visible replies. Each quote identifies its post. For a document, choose **Upload a file** and select a PDF, DOCX, Markdown or TXT file. PDFs need selectable text.

Open the [interactive walkthrough](demo/index.html) in a browser for two simulated readings. For a live test, open the [fictional library story](submission/library-news.html), enable **Allow access to file URLs** in the extension details, and ask “How many Saturday visits were counted?” The story records 48.

## Kiroween 2026

The submission candidate is the contents of this folder, with `.kiro/` and `LICENSE` at the top level of the GitHub repository. The surrounding development workspace also contains an unrelated project. Prepare the test build and a clean source snapshot with `python3 scripts/package_demo.py` after building. The archives appear in `release/`.

[Release checklist](submission/CHECKLIST.md) · [Judge installation guide](submission/JUDGES.txt) · [Third-party notices](submission/THIRD-PARTY.md) · [MIT license](LICENSE)
