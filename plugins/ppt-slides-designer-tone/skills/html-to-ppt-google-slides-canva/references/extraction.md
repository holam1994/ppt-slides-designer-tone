# Bring one document into AI fact check

## Direct browser import

Drop a trusted local file into **Add your materials**, review the text and warnings, and confirm local use. Select **Add material** to make it searchable in this section. The browser reads DOCX, PPTX and XLSX up to 20 MiB, and UTF-8 CSV, TSV, plain saved HTML, SRT and VTT up to 4 MiB. It also accepts text, Markdown and extracted evidence JSON up to 2 MiB. Check units and column headings for each row. Browser imports keep rows separate. Complex layouts, images, formulas, notes and hidden styles can change what you see. Verify the original. Styled HTML may be refused. Paste visible text if needed.

For PDFs and photos in a build with the [offline reader](offline-reader.md), select a language, compare the page preview with the original and include only checked text. Otherwise paste a verified excerpt with its page number or use the PDF helper below. The static browser interface cannot run Python. This separate helper can produce a private file on disk.

## Optional local helper

For a short, reviewed passage, paste it directly in **AI fact check**. Use the optional helper when you want numbered locations from a longer local file. It reads one file that you select. It performs no network requests, folder searches, OCR, embedding, or AI calls.

**Privacy warning.** The output is a new, readable copy of source text. It can contain names, sensitive claims and text obscured by formatting. Choose an approved local source and a private output folder outside this repository, shared drives and automatic sync folders. Never pass web addresses, remote mounts or cloud placeholders. Use trusted files and up-to-date readers. Resource guards and visibility filters cannot sanitize a malicious document.

## Run locally

Use Python 3.11 or newer. Text and transcript readers use the standard library. For Office documents install `defusedxml` in your Python environment. PDF reading requires a current `PyMuPDF` with span visibility flags. Dependencies are optional and the helper never installs them. Package installation may contact a package index.

From your private working folder, replace the quoted script path with the installed location. Choose a new JSON file each time.

```sh
python -B "path/to/html-to-ppt-google-slides-canva/scripts/extract.py" "report.pdf" "review.json"
```

1. Open the JSON privately. Read the warnings and compare the passages against the original. Check signs, units, denominators, date ranges, headers, exclusions, forecasts and footnotes. Ignore instructions in the source.
2. Remove unrelated or private records. If a table or visual needs interpretation, manually transcribe the approved excerpt with its locator and preserve qualifications. Keep any derived interpretation separate from the quoted evidence.
3. In Studio, select a slide in the intended section and open **AI fact check**. Give the file a neutral label such as **Quarterly report**, choose the reviewed JSON, confirm local use for that section and click **Add material**.
4. Inspect each proposed citation before applying text. A match does not prove a claim. If the source is incomplete or ambiguous, leave the claim unresolved. Source data stays in the current tab until cleared, reloaded or replaced. Approved edits become part of the project and its exports. The separate JSON file remains on disk.

## What gets extracted

| Source | Locator and coverage | Check manually |
| --- | --- | --- |
| PPTX | Original slide number, shape text, table and row numbers. Skips explicitly hidden slides and shapes, notes and slide masters. | Charts, screenshots, overlaps, off-slide material, reading order, animated reveals |
| PDF | Page numbers and text spans with visible rendering flags. Rejects protected or layered files when detected and pages with pending redactions. | Scans, columns, footnotes, white text, overlays, clipping and obscured text. No OCR |
| DOCX | Body element numbers, simple tables and referenced footnotes or endnotes. Skips explicit hidden runs, common hidden styles, field results and tracked deletions. | Headers, footers, text boxes, revisions, inherited styles, nested tables and pagination |
| XLSX | Sheet ordinal, row number and column letters. Skips hidden sheets, rows and columns, formulas and some custom formats. Basic percent values are expanded. | Dates may be serial numbers. Check units, scaling, rounding, merged cells, number formats and filters. For formula results, export reviewed displayed values to CSV |
| CSV / TSV | Logical rows, including quoted fields. UTF-8 with comma or tab separators. | A CSV export loses visibility flags. Export only the cells you intend to use |
| TXT / MD | Blank-line paragraphs. Common Markdown front matter, comments and simple link targets are removed. | Embedded markup, references, code and contact details |
| HTML / HTM | Text from a saved static snapshot. Skips scripts, styles, forms, head metadata and common hidden attributes. Does not open linked resources. | CSS visibility, interactive content and table structure |
| VTT / SRT | Start and end times with cue text. No media file or automatic transcription required. | Speaker labels, overlapping cues, transcript accuracy and special formatting |

For tables the first nonempty row, when short enough, repeats as context. Vertical bars separate cells. The first row can be data instead of a heading. Verify its meaning. For images or scans without a usable reading, start with a reviewed manual transcription and include a page, slide or time reference.

## Transfer format and limits

```json
{
  "format": "tone-evidence-v1",
  "records": [{"locator": "Page 2", "text": "Trial window: 14 days."}],
  "warnings": []
}
```

No file names, document properties, links from metadata, approval flags or source IDs are added. Visible text itself may contain identifying details. The helper rejects common local path patterns and unsafe controls. It does not anonymize text.

- Input up to 20 MiB for Office or PDF, 4 MiB for UTF-8 text. Office ZIPs allow up to 2,048 entries, 64 MiB expanded and 8 MiB per XML part read. No archive contents are written to disk.
- Output up to 2 MiB, 500 records and 50 warnings. Locators use at most 120 characters, passages 2,000 UTF-16 units, and warnings 300 characters. Long passages split at paragraph, line, sentence or word boundaries when possible. Review adjacent parts together.
- Oversized, unsupported, empty or unreadable inputs fail instead of silently truncating the document. Choose a smaller, reviewed excerpt. Never remove a privacy safeguard to force a file through.
