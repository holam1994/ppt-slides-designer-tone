# Read PDFs and photos on this device

This optional feature is available in private test builds that include the reader folder. A source checkout does not contain the third-party software, fonts or language files. Use a trusted local copy of Studio and keep the folder together.

## Check a page

1. Open the local Studio file, choose **AI fact check** and add one trusted PDF, PNG or JPEG. Choose English, Traditional Chinese with English, or Simplified Chinese with English. Select up to eight consecutive pages and choose **Read text**.
2. Compare the text with the original. Enlarge the preview if necessary. Watch for missing lines, punctuation, spaces inside numbers, symbols and transcription errors. Remove unrelated headers when needed. Keep dates, scope, negations, units and warnings with the claim. The preview is a rendering and may omit information.
3. Check **I checked this page** on each page to include. A change clears that page's approval and marks the passage as corrected. Unchecked pages stay out of search. Confirm local use and select **Add material**. Repeat for other ranges with a clear source name.
4. Ask a question. A search result can answer a different question. Inspect conflicting records before asking AI to check a proposed sentence. Check every quote against the original before approval.

Only selected text enters the section. Page numbers and correction labels remain local. AI requests can include slide text, the question and selected passages. Sharing one with an external assistant can disclose that text. Downloads and clipboard contents may sync. The reader has no API key, cloud OCR, model download or automatic upload. Closing the dialog discards the current file preview. Clear materials to remove sources already added to this section.

## Limits and fallback

- Use the local file version in a recent Chromium browser. Up to 20 MiB per file, 500 PDF pages per document, eight pages per reading and 20 megapixels per photo. The browser may require substantial additional memory. The selected text must fit the usual extraction limits.
- Each page is rendered, then read from the visible image. The PDF text layer is used only when it agrees with the reading after whitespace normalization. Image recognition can still make mistakes. For a dense table use the source spreadsheet when available. For unclear images use a sharper copy or paste a checked excerpt with its page number.
- Use trusted, noninteractive files. Detected restrictions, forms, scripting, optional layers and pending redactions on selected pages can prevent reading. Never use this feature to verify secure redaction. Avoid files with hidden or confidential content. Do not try to bypass a protected file.
- No automatic translation, handwriting guarantee, or general layout reconstruction. Multiple columns, embedded graphics, unusual fonts, unrecognized scripts and vertical text may be misread. If a page is unreadable, omit it.

## Private build procedure

The offline builder reads only pre-obtained inputs. Verify upstream archives and licensing independently before use or redistribution. Fetching public dependencies separately exposes a network address to their hosts. Keep all archives and generated assets outside the repository.

1. Make a separate copy of the Studio directory. Place the npm archives for pdfjs-dist 6.5.438 and tesseract.js-core 6.1.2 in a separate input folder as `pdf.tgz` and `ocr.tgz`. Copy `eng.traineddata`, `chi_tra.traineddata`, `chi_sim.traineddata` and `LICENSE` from [tessdata_fast revision 8741641](https://github.com/tesseract-ocr/tessdata_fast/tree/87416418657359cb625c412a48b6e1d6d41c29bd).
2. Extract the PDF archive's two build modules in an isolated working directory. Use esbuild 0.28.1 to produce the exact offline inputs. From the input directory, with the modules under `pdf/build`, use the commands below.

```sh
esbuild pdf/build/pdf.mjs --format=iife --target=es2023 --legal-comments=inline --minify --log-level=error --outfile=pdf.js
esbuild pdf/build/pdf.worker.mjs --format=iife --target=es2023 --legal-comments=inline --minify --log-level=error --outfile=pdf.worker.js
```

3. From the skill directory, run `python -B scripts/build_reader.py INPUT_FOLDER PRIVATE_STUDIO_COPY/reader`. The destination must be new. The builder checks SHA-256 digests before packaging and writes a self-contained frame and its notices. Investigate any mismatch before proceeding.
4. Review the notices and test the extracted folder offline. From the repository root run `python -B tests/scan_browser.py --entry PRIVATE_STUDIO_COPY/index.html` with PyMuPDF, Playwright and Edge installed. The test generates fictional material in a temporary folder. Review the generated frame independently of the source inventory checks.

The isolated frame uses a separate origin, a fixed script digest, local WebAssembly and a temporary worker. Its parent transfers one selected file through a dedicated message channel. The frame is discarded after reading. Keep the trusted package intact. A modified local application can change these protections.
