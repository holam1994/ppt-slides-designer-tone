# Edit selected chart values in PowerPoint

This optional offline helper makes a new **private PPTX** with a separate embedded Excel workbook for each selected plot. In desktop PowerPoint, select the chart and choose **Chart Design → Edit Data**. Editing the cells changes the native chart. The Studio project, captions, totals in headlines and surrounding slide text stay unchanged. Review them after every data change.

**Sharing risk.** Anyone receiving this PowerPoint can inspect the embedded cells, including values previously shown only as plotted positions. Confirm the audience may receive those numbers. Keep the project JSON and this working deck outside shared or synchronized storage. For a presentation without embedded workbooks use Studio’s original export or Safe Share. Never upload a private project to a conversion service.

## Make the copy

1. In Studio save the private project JSON and export the editable PowerPoint from the same project, order and revision. Use the untouched downloads. Avoid cloud import, Safe Share and re-saved copies.
2. Choose the numbered pages in the exported PowerPoint. Count section openers and continuation slides. The helper leaves unselected pages intact.
3. From the skill folder use a local Python environment with Python 3.11+, python-pptx 1.0.2, XlsxWriter, lxml and Pillow. The helper runs offline. Choose a new output filename. Use ordinary local paths without shortcuts, parent traversal or mapped network drives.

```sh
python -B scripts/native_charts.py presentation.pptx tone-project.json chart-review.pptx --slides 2 4 --embed-selected-data
```

4. Open the copy in desktop PowerPoint and verify the category order, cells, units, scale, focus, legend, values and text. Excel stores 64% as 0.64. If a claim or denominator changes, update the authoritative project and export again.

## Which plots work

| Studio exhibit | Limit per selected page |
|---|---|
| Bars | 2–7 categories, one page |
| Column | 2–8 categories, nonnegative |
| Line | 2–8 periods with 1–4 equally spaced series |
| Stacked column | 2–8 periods with 2–4 nonnegative series |
| Pie and doughnut | 2–6 strictly positive amounts |
| Radar / Spider | 3–8 categories with Actual and Goal on a 0–100 scale |

Up to 32 selected pages per run. Compact series labels use A–D in their original order. Identify them in the visible text. Native charts use PowerPoint layout, a contrast-adjusted accent from the exported theme and neutral comparisons. Label placement, focus, axis limits and legend appearance may differ. Pie labels show amounts, and a native doughnut has no static centre total.

If a page cannot be verified the conversion stops before writing. Check the page numbers, source, title, units and rows. Truncated or missing category labels, very small differences, dense or paginated plots, unrecognized image profiles, extra file parts, external relationships, formula-like labels and edited decks can all prevent matching. Keep those pages in the original shape format or select fewer pages. Use only a trusted local Studio export. These checks cannot sanitize arbitrary presentations.

Zero columns stay in their original categories. The helper checks plotted positions and, for a stack, the order and colours of the legend. Identical series colours can prevent matching. It also rejects line and stacked charts when the exported drawing is too coarse to distinguish differences of 0.01. Leave those charts editable as shapes to preserve their original appearance.

This workflow creates an embedded workbook with the selected plot data. It never links to a source Excel file or updates it. It provides no guarantee of native chart editability after import into Google Slides or Canva.
