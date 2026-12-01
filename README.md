# Gabriel

A desktop Chrome extension for Spanish-speaking readers. Open a news story, contract or terms of service and ask a question about the text in front of you. Each substantive answer comes with a passage you can check. In HTML, jump to a unique match on the page. In a text-based PDF, use the page number to find it.

The panel runs locally until you choose **Analizar documento** (Analyze document) or **Preguntar** (Ask). A Node.js service on your computer sends the prepared text and relevant conversation context to DeepSeek. It checks every returned quotation against the supplied text and page before displaying the answer. A reader still needs to decide whether the passage supports the interpretation. The application does not consult outside sources. Scanned PDFs require a copy with selectable text.

## Run from source

Use desktop Chrome 116 or later and Node.js 22.13 or later. From the folder containing this README run:

```sh
npm ci
npm test
npm run build
```

Copy `.env.example` to `.env`, set `DEEPSEEK_API_KEY` for local development and run `npm start`. Keep the terminal open. Enter `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select **dist**. Local development uses a funded DeepSeek account. For the hackathon, the entrant must provide free judging access. The published build link and access arrangements are pending.

## Try a reading

On X, open a post using its timestamp, then open the advisor. Preview the post and the replies loaded below it. Analyze it for reported news, possible hate speech and reasoning fallacies, or ask a question directly. The advisor also explains cues for memes, sarcasm and possible ragebait, using available text and image descriptions. Each finding includes supporting text. Evidence identifies the original post or the specific reply it came from.

Open an article and select **Gabriel** from Chrome's Extensions menu. **Ver texto preparado** previews the extracted text. **Tipo de documento** shows the detected document type when available. Choose **Analizar documento**. If the heading is ambiguous, classification takes place during that analysis. **Ver pasaje en la página** locates a unique match. Ask a follow-up in **Tu pregunta sobre este documento**.

For a repeatable test, open the included sample in Chrome. For local HTML files, enable **Allow access to file URLs** in the extension's Chrome details. Ask “How many Saturday visits were counted?” The source says 48. The interface and answers are in Spanish. [Original sample](submission/library-news.html) · [Spanish instructions](README.es.md)

## Kiroween 2026

The submission candidate is the contents of this folder, with `.kiro/` and `LICENSE` at the top level of the GitHub repository. The surrounding development workspace also contains an unrelated project. Prepare the test build and a clean source snapshot with `python3 scripts/package_demo.py` after building. The archives appear in `release/`.

[Release checklist](submission/CHECKLIST.md) · [Judge installation guide](submission/JUDGES.txt) · [Third-party notices](submission/THIRD-PARTY.md) · [MIT license](LICENSE)
