# Design a deck in Studio

Open a project and select **Design**. The tools work locally, with no separate skill, account or model to install.

## Story plan

1. Name the audience and enter the question they need to answer. If the main point is unclear, choose **Help me find the message**. Select the presentation type. Decision makers need a clear request, reviewers need the outcome and learners need a problem and a sequence.
2. Write one short sentence about the outcome the audience should take away. This is a private editorial note. It stays out of slide text, exported decks and animation briefs.
3. Compare the suggested sequence with the other permitted orders. Expand a section to read each slide title, the proposed layout and a transition into the next slide. Select the order you want before saving.
4. Choose whether to apply the layout suggestions to **Auto** slides. Slides with a manual layout keep it. If one decision or metric is missing, add it only when the evidence supports it.

The assistant should identify real page roles and prepare the permitted orders from the brief. The offline editor uses a small English and Chinese keyword list, digits and the visual type to estimate roles. It ranks the supplied orders by how many pairs of sections fall outside the suggested sequence. Ties favour the current order. It never rewrites the claims or changes the order without confirmation. Check the page labels yourself, especially for other languages. An optional project field records the chosen audience and note.

```json
{"strategy":{"who":"Route planners","audience":"approval","goal":"Decide whether to test a second departure."}}
```

The `audience` field selects a planning mode, `approval`, `results` or `explain`. Studio asks for a private `who` (up to 90 characters) and `goal` (up to 140). A question is enough to start. Older projects still open.

## Put the evidence first

Start with the question. Decide whether the graph will be explained live or read on its own. Ask for any missing context that changes the answer. Show two interpretations of the same figures if they could lead to different decisions. For each, say what the graph supports, what remains uncertain and what to highlight. The author chooses one. Keep essential context on a standalone slide. For a live talk, let the speaker explain the detail.

For example, suppose a fictional course recorded a pass rate of 62% before a change and 77% afterwards. A course leader can report a 15 percentage point increase. Someone deciding whether to fund the change needs to know whether the assessments and cohorts were comparable and what happened without the change. Show both rates. Avoid crediting the change on these figures alone.

Studio flags some English and Chinese causal wording in observed charts and tables. In the editor, **Use factual headline** previews the selected comparison when possible. It changes only the draft title. Check the slide body and source independently. The check can miss claims or flag legitimate wording. The author decides what to apply.

Before designing a graph, confirm who will see the slides. Start with the question they face. The private answers appear above the chart editor and carry across that project. Each graph gets its own visible slide headline. The two planning fields are excluded from the presentation. Keep the JSON private.

Enter the data, then choose the one message that answers the audience’s question. Studio calculates possible high and low values, ties and differences from the rows. It orders suggestions using simple cues in the question. A percentage gap is expressed in percentage points. Enable shares only for positive totals of mutually exclusive counts covering the whole group. Never add rates, averages, prices, overlapping groups or partial coverage as if they were a whole.

The same booking log can support different decisions. Scheduling staff might compare the 108 inlet bookings with 54 for the cliffs. A team reviewing access might care that the estuary had the fewest bookings. Neither result proves why people chose a route. Select the relevant message, edit the public title if needed and check the surrounding text. Changing the data requires a fresh selection. Use equal emphasis for an unresolved comparison.

In a plan, `focus` matches a row label exactly. An empty string keeps the whole visual neutral. The optional `annotation` is a visible one-line comparison of up to 44 characters. Set `whole` to true only after checking the denominator. A saved note is editable copy, so verify it against the source when importing or changing a project. Older visuals without emphasis remain neutral until edited. Image-only graphs require source values and rebuilding. The editor does not extract trustworthy numbers from pixels.

## Charts and steps

Select a content slide with one foreground image. Choose **Chart or steps** and fill in the following fields. The original picture remains available in **Edit visual → Restore picture**. It stays in private JSON. Its replacement is used in the deck, presenter and video. The sheet uses the chosen background for this slide.

- Use **Bar chart** for comparing magnitudes from zero, **Table** for exact lookup and **Process steps** for an ordered explanation. Arrange rows in the order the reader should see them.
- Select **Browse 35 more charts** for a searchable gallery with fictional examples. Filter by what your reader needs to see. Your figures stay in the editor as you switch. Check the new column meanings even if the row fits. See [chart formats and data](charts.md).
- For the original bar, table and step formats, separate one label and one value per line with a tab or a vertical bar. Use two to five rows for numbers or two to four steps. Use short, unique labels. Enter decimals with a point and leave currency symbols, percent signs and thousands separators out of the values.
- Label each visual **Observed**, **Estimate**, **Target** or **Plan**. Use one unit and one basis for the whole comparison. Provide a public-safe source label with the period. Both the source and basis will be visible in exports.
- Check the differences reported below the preview. A point difference between percentages is distinct from relative growth. The editor cannot verify the source document, compare denominators for you or establish statistical significance. Avoid combining groups with different time windows or event definitions.
- Choose **Use on this slide**. Check that the body and heading still agree with the rows. Click the visual to edit it again. Refresh any already saved storyboard and review its copy.

Here is an optional `exhibit` field on a content slide in the [project format](project.md). It uses the slide’s existing background and temporarily replaces one foreground placement. Keep that placement in the plan for restoration.

```json
{
  "exhibit": {
    "kind": "bars",
    "title": "Bookings by route",
    "unit": "bookings",
    "focus": "Inlet",
    "whole": true,
    "annotation": "108 of 200 bookings · 54%",
    "basis": "Observed",
    "source": "Booking log, April 2026",
    "rows": [
      {"label": "Inlet", "value": 108},
      {"label": "Cliffs", "value": 54},
      {"label": "Estuary", "value": 38}
    ]
  }
}
```

Use `bars` or `table` with values from 0 to 999999 at up to two decimal places. Use a table when all values are zero. Percentage bars up to 100 use a 100 baseline. Other bars scale to the largest value. For `steps`, omit the unit and supply an instruction as each value. Limits are 38 characters per heading, 48 for the source, 10 for the unit, 18 per label and 32 per instruction. Use single lines. Reserve vertical bars for separating columns.

## Apply a PowerPoint theme

Choose **Design → PowerPoint theme** and open an authorised PPTX or POTX on this device. The file limit is 32 MiB, with up to 64 MiB of expanded data, 32 slide masters and 128 layouts in total. If the file has several masters, choose one for the deck. Check the preview and expand the summary to inspect the colours, font names and placeholder diagrams. When both Chinese font variants are present, choose Traditional or Simplified. You can undo the last theme change until you reopen the project.

The preview uses dark ink, light paper, the first accent and the heading and body fonts. The editable PowerPoint theme retains up to 12 direct RGB or stored system colours and the supported script font names. Typeface files stay out of the deck. Missing fonts can change line breaks.

Leave **Include reusable layouts** checked to add the selected master’s supported layouts to PowerPoint’s **New Slide** menu. Studio scales visible, unrotated placeholder positions to widescreen. Existing slides keep their Studio composition. The generated layouts omit source text, logos, pictures, effects and links. Grouped shapes and custom artwork require manual work in PowerPoint. Clear the checkbox to keep just colours and fonts. Safe Share includes only composed slide pictures and a generic blank layout.

In the **Canva** and **Google Slides** dialogs, **Fonts in this copy** defaults to the project fonts. Optional alternatives use Montserrat and Open Sans for Canva, Roboto and Arial for Slides, and Noto families for supported scripts. This changes only the download. Studio cannot check an external app’s font library. Review the converted file for substitutions, mixed scripts and line wrapping.

## Retain full native master artwork in a private PowerPoint copy

The normal HTML workflow transfers approved style fields and supported placeholder geometry. For master artwork, grouped shapes, layout-specific effects and additional masters, use the optional local helper below with a trusted, reviewed PPTX or POTX. The file must have exactly the same slide dimensions as the new PowerPoint export. Keep all three files in a private folder outside sync. Ask the owner before doing this. Native layouts may include private names, hidden shapes, text, imagery, off-slide content and image metadata. Never offer this version as Safe Share or as a cloud handoff.

Run the [native master helper](../scripts/native_masters.py) with Python 3.11+, Pillow and lxml, also used by the presentation test environment. Choose a new output filename.

```text
python scripts/native_masters.py presentation.pptx approved-template.potx private-copy.pptx --reviewed-private-copy
```

It adds the template’s master families and layout artwork to **Home → New Slide**. Existing slides retain their design. Use **Layout** on an individual duplicate to try a different master. Check fonts, overlapping layers, brand permissions and private content in PowerPoint. Native font files are excluded. Use installed, licensed fonts.

The helper accepts master, layout and theme XML plus single-frame PNG, JPEG, BMP, TIFF, WebP and GIF artwork. It re-encodes still images to remove photo metadata. Check transparency, colour and sharpness after conversion. Hidden master text and artwork can remain. Review each layout privately. This is a limited [Open XML transfer](https://learn.microsoft.com/en-us/office/open-xml/presentation/how-to-apply-a-theme-to-a-presentation). External relationships, active content, embedded files and unsupported resources such as linked media stop the transfer. If the file is unsuitable, keep the original intact and use the source layouts in a separate local copy in PowerPoint.

## Present and review

Select **Present** to show the current page in order. Use the arrow keys, swipe or jump to a section. Exit with Escape. A fade is optional and respects reduced motion. Check each section’s opening image, evidence and next action. The section motion brief provides adjacent cuts within that section. An animated demonstration holds an exhibit still so the basis and labels stay readable.

Regular PowerPoint and the Google Slides script use separate text and shapes for visuals. They have no linked spreadsheet. Edit values in Studio to recalculate bar lengths. Safe Share flattens every visible slide to a picture. Check visible details including sources before distribution. Keep the full JSON private.
