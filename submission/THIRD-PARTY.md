# Third-party components and provenance

| Component | Role and rights |
| --- | --- |
| PDF.js / pdfjs-dist 6.5.438 | Parses PDFs. The build copies the modules, character maps, standard fonts and accompanying license notices into `dist/pdf/`. PDF.js is Apache-2.0. The bundled maps and fonts carry additional notices in their own directories. |
| DeepSeek API | Provides inference over submitted document text. The application calls it through the local server. Provider access and charges are separate from the source license. The entrant must confirm authorization and fund any judging usage. |
| Chrome extension APIs and Node.js | Browser and server runtimes. Users install these separately. |
| library-news.html | Fictional example prepared for this project. The test build includes the text used for the judging walkthrough. |
| Landing page (`site/`) | Adds no third-party asset or dependency. It uses system fonts and the existing Gabriel icons from `src/icons`. |

Development assistance included Codex. The entrant will document actual Kiro contributions before submitting. Before submission the entrant should identify any other pre-existing code, templates, assets or assistance actually incorporated and confirm rights to distribute them. The product source is provided under the root MIT license. [PDF.js project](https://github.com/mozilla/pdf.js) · [DeepSeek platform](https://platform.deepseek.com/)
