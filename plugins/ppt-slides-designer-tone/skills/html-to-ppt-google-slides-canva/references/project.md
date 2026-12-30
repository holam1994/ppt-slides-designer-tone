# From a brief to a working Studio project

The assistant delivers one private HTML deck preloaded with the user's presentation. Opening it requires a recent Chromium browser. The separate `studio/index.html` starts a fictional example. Never put private material in the plugin or a public checkout.

## Author the plan

In a **private** folder, create `plan.json` and a separate `art` directory containing only approved raster images. An agent should create this plan from its research. The following is an abbreviated fictional example, with one placement. Replace the filenames and verify rights. Do not mark unverified files cleared.

```json
{
  "title": "Listening to the shore",
  "brand": {
    "name": "Shore Lab",
    "headline": "Follow the tide",
    "tone": "Observant, warm and practical.",
    "colors": ["#153832", "#FFFFF5", "#E47751", "#5F9783"],
    "heading": "Georgia",
    "paragraph": "Arial",
    "typography": "Short headings and plain instructions.",
    "imagery": "Use low horizons and leave room on the left.",
    "sources": [{"title":"Approved brief", "url":"", "note":"Fictional example. Colours are proposals."}],
    "logos": [{"label":"Primary", "use":"Opening pages", "file":"mark.png", "cleared":true}]
  },
  "sections": [
    {
      "id": "shore", "title": "An hour by the sea",
      "slides": [{
        "id": "shore-open", "title":"An hour by the sea", "body":"",
        "slots":[{"options":[
          {"file":"bay.jpg","cleared":true,"credit":"Original bay photo","source":""},
          {"file":"sand.jpg","cleared":true,"credit":"Original sand photo","source":""},
          {"file":"dunes.jpg","cleared":true,"credit":"Original dune photo","source":""}
        ]}]
      }]
    }
  ]
}
```

- Brand-only requests can omit sections. If no approved logos exist, omit logos. Include up to four, in primary, secondary, stacked and mark order when available. Supply three to six six-digit colours in ink, paper, accent, secondary, detail and neutral order. Font specimens depend on locally installed fonts. Choose short names, a headline up to 100 characters, tone up to 180, typography up to 130 and imagery up to 160. Keep notes short and check the printed page.
- Use one to 20 sections with one to 30 slides each. Use unique alphanumeric IDs with optional hyphens and underscores. The first slide has the section title and one image. Other slides take one or two slots. Aim for short titles and a supporting sentence. The maximum title is 76 characters for sections and 90 for other slides. Body is capped at 360. Reduce copy when the rendering needs it.
- Supply 3–12 choices per placement when possible. One or two work for a documented shortage. Include an accurate credit with any required license and a clean public HTTPS source or an empty string for private art. The first option is selected unless you set a zero-based `selected`. The upload is separate.
- For three sections you can provide `"orders":[["a","b","c"],["b","c","a"],["c","a","b"]]` at the top level. Supply only approved sequences. Each must contain every section exactly once and differ from the other sequences. Omit `orders` for up to three automatic permutations. A single section has one feasible sequence and two sections have two. The optional `order` selects a zero-based index.

Add one optional `exhibit` to any slide after the section opener. The [chart guide](charts.md) gives the field order, limits and units for each chart. Keep the original picture in its slot for restoration. On a two-picture slide, set `"slot": 0` inside the exhibit to replace the left picture or `"slot": 1` to replace the right. The default is 0. The other picture stays visible and can still be changed.

Bars and tables accept 2–100 labelled values. Paste a label and a number per row, separated by a tab or a vertical bar, without column headings. Studio spreads the rows over consecutive slides, up to seven bars or ten table entries per slide. Bar lengths use one scale across the whole list. Choose **Preview page** to review any group of rows before applying. Edit the full list from any page. The pages share one headline, body, background and remaining picture. Keep one authored slide and one ID in the plan.

## Choose a background and layout for each content slide

Keep the section opener full bleed. Its only slot supplies its background. For subsequent slides, keep one or two foreground placements in `slots` and provide a separate `background` when the topic needs its own imagery. For example, add this slide to the section above after the opener.

```json
{
  "id": "shore-depth",
  "title": "The tide reached higher at dawn.",
  "body": "The wet line runs above yesterday’s mark on the pier.",
  "layout": "evidence",
  "background": {
    "options": [
      {"file":"inlet.jpg","cleared":true,"credit":"Original inlet photo"},
      {"file":"pier.jpg","cleared":true,"credit":"Original pier photo"},
      {"file":"sea.jpg","cleared":true,"credit":"Original sea photo"}
    ],
    "selected": 1
  },
  "slots": [{"options":[
    {"file":"tide-mark.jpg","cleared":true,"credit":"Original close-up"},
    {"file":"pier-post.jpg","cleared":true,"credit":"Original post photo"},
    {"file":"waterline.jpg","cleared":true,"credit":"Original waterline photo"}
  ]}]
}
```

Choose a background with space for text. Let the foreground supply the specific evidence or subject. Start with the takeaway. Use `feature` for a focal subject, `evidence` for a chart or supporting detail, `comparison` for a contrast, or `statement` for a concise point. Omit `layout` or choose `auto` to let Studio arrange the slide. With two foreground pictures, Studio keeps both uncropped. Adding an exhibit gives it the larger area. Choose **Chart position** to switch sides or **Restore picture** to return to both pictures. Both `layout` and `background` apply only to content slides.

When `background` is omitted, Studio reuses the section opener’s available options. This also works for older projects. It starts with the selected opener image, including a selected upload. Unused alternatives stay out of exports until chosen. Each slide remembers its own selection and upload. Changing the background leaves the opener and foreground choices intact. Saved JSON stores each inherited selection and any upload while keeping the shared options on the opener. An inherited upload can use `useOpenerUpload` in Studio’s saved JSON to avoid storing its bytes twice. In a new plan, supply a full cleared option list for an explicit background.

## What the packer keeps

The packer builds a new object from the fields below. It drops unlisted keys at every level, including nested metadata and drafts. It rejects malformed values in supported fields, including objects or arrays in place of text, numbers or flags. A missing required field stops packing.

| Object | Required fields | Optional fields |
| --- | --- | --- |
| Plan | `title`, `brand` | `sections`, `orders`, `order` |
| Brand | `name`, `tone`, `typography`, `imagery`, `colors`, `sources` | `headline`, `heading`, `paragraph`, `logos`, `examples`, `template` |
| Template | `extraColors`, `fonts`, `layouts`, `han` | |
| Script font | `script` and at least one of `heading`, `paragraph` | |
| Layout placeholder | `type`, `x`, `y`, `w`, `h` | |
| Brand source | `title`, `note` | `url` |
| Logo | `label`, `use`, `file`, `cleared` | |
| Brand example or image option | `credit`, `file`, `cleared` | `source` |
| Section | `id`, `title`, `slides` | `motion`, `storyMode`, `storyboard` |
| Slide | `id`, `title`, `slots` | `body`, plus `layout`, `background` and `exhibit` on content slides |
| Exhibit | `kind`, `basis`, `title`, `source`, `rows`, `unit` (except steps) | `slot`, `focus`, `whole`, `annotation` where supported |
| Slot or explicit background | `options` | `selected` |
| Storyboard scene | `slideId`, `role`, `title`, `seconds` | `body` |

Use 1–24 brand sources. Keep the project title and source titles within 100 characters, notes within 400, brand name within 60, font names within 45, logo labels within 35, logo use within 78 and credits within 150. IDs allow up to 48 characters. As in Studio, emoji may count as two characters.

The easiest way to supply `brand.template` is to [choose a master in Studio](design.md#apply-a-powerpoint-theme) and save the private project. Keep the first three brand colours for ink, paper and accent. The `extraColors` object accepts six-digit hex values for `dk2`, `lt2`, `accent2` through `accent6`, `hlink` and `folHlink`. Use `Hant` or `Hans` for `han`. The `fonts` array holds up to 128 unique script entries such as `{"script":"Hant","heading":"Noto Sans TC"}`. Use a four-letter script code or the `ea` and `cs` defaults.

The `layouts` array holds up to 128 lists of 1–32 placeholders each. For each box, use integer positions and dimensions on a 0–100000 scale per axis. Keep the whole box on the slide with positive width and height. Supported types are `title`, `ctrTitle`, `subTitle`, `body`, `obj`, `pic`, `chart`, `tbl`, `dgm` and `media`. Empty `layouts` and `fonts` arrays and an empty `extraColors` object are valid.

For [storyboards](storytelling.md), set `motion` to `null`, `clean`, `noir` or `ai`. The optional `storyMode` accepts `pitch` or the default `source`. The packer omits the default. Each of 1–8 scenes needs a supported role, a source slide ID from its own section and a whole duration of 2–15 seconds.

For a source’s `url` or an image’s `source`, supply a reviewed public HTTPS link up to 500 characters or leave it empty. Use a dotted ASCII domain with a letter-only final label. Use plain path segments made of letters, digits, periods, hyphens, underscores and tildes. The packer lowercases the domain and removes an explicit port 443. It rejects local paths, IP literals, common private suffixes and account paths, credentials, other ports, hidden path segments, doubled slashes, percent encoding, queries and fragments. For a more complex public URL, cite an appropriate public landing page and retain the exact reference in private research notes.

**Review the content before sharing.** The packer makes no network requests. Syntax checks cannot establish that a site is public or detect a secret inside an otherwise valid URL, note, credit, slide, storyboard, ID or image. All accepted alternatives and evidence notes travel in the project. Keep credentials and internal discussions out of the plan.

## Pack without a server

For brand imagery independent of the selected slides, provide an optional `brand.examples` list with up to four objects in the same format as image options, including file, cleared, credit and source. This also works for a sheet without slides.

With Python 3.11+ and a current Pillow installed in an isolated environment, run from the private folder, substituting the actual path to the script.

```sh
python -B "path/to/scripts/pack.py" plan.json art Presentation.html
```

**Give the author the HTML first.** Open it directly on disk. Confirm the expected title, section count, image choices and all three export destinations. No server or separate project import is needed. The file embeds the editor, images, unused alternatives and private planning details. Keep it private. Source material for evidence review is added separately per session. A separately installed optional scan reader requires the full Studio folder.

In the self-contained presentation, choose **Save private HTML** after editing. Open the new download to continue from the selected slide. The original stays unchanged. Each copy includes unselected pictures, uploads and planning notes. Keep it in a private folder. Temporary fact-check materials stay in the current tab.

**Save private JSON** and **Open JSON** also work in the separate Studio folder and support sheet-only projects. To turn saved presentation JSON into a self-contained editor, run the following command with the Python standard library.

```sh
python -B "path/to/scripts/html_deck.py" project.json Updated.html
```

The legacy `pack.py plan.json art project.json` form is available for a private project, including sheet-only work.

The helper reads a plan of up to 1 MiB and embeds still PNG, JPEG or WebP files from the specified directory. Use flat ASCII filenames with a letter or digit first, no paths. Maximum 8 MiB and 24 megapixels per image, 80 MiB per project. For each image it requires `cleared: true`, applies orientation and replaces the filename and rights flag with a new `src` without original metadata. Logos retain transparency. Other images use a white background. It refuses to overwrite an output, prints image counts and warns about repeated choices.

**Open saved Studio projects directly in Studio.** A plan cannot supply `src` in an image record, a non-null `upload` on a slot or image, or a negative selection. To reuse a local upload in a new plan, review its rights and add it to the image directory as a cleared option. You can also upload it in Studio after opening the packed project.

The embedded editor validates the structure and re-encodes images for display. Save selections before closing. Reopening and resaving repeatedly may degrade JPEGs. Keep original artwork. Review the private notes and prepare a separate public credit list with only the required attributions. Add on-slide credits where required. Remove confidential areas before packing. The editable PowerPoint includes the rendered image crops, including portions behind text or other objects. Use Safe Share for one flattened picture per slide. Check all visible details before sharing. Disable print headers and footers to avoid local file paths. Keep the project and research notes private.
