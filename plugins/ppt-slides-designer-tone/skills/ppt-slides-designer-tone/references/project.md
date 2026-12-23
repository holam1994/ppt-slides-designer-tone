# From a brief to a working Studio project

The Studio is local HTML. Open `studio/index.html` in a recent Chromium browser. To inspect a complete working example, save the fictional project. Never put private files in the plugin or a public checkout.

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

## What the packer keeps

The packer builds a new object from the fields below. It drops unlisted keys at every level, including nested metadata and drafts. It rejects malformed values in supported fields, including objects or arrays in place of text, numbers or flags. A missing required field stops packing.

| Object | Required fields | Optional fields |
| --- | --- | --- |
| Plan | `title`, `brand` | `sections`, `orders`, `order` |
| Brand | `name`, `tone`, `typography`, `imagery`, `colors`, `sources` | `headline`, `heading`, `paragraph`, `logos`, `examples` |
| Brand source | `title`, `note` | `url` |
| Logo | `label`, `use`, `file`, `cleared` | |
| Brand example or image option | `credit`, `file`, `cleared` | `source` |
| Section | `id`, `title`, `slides` | `motion`, `storyMode`, `storyboard` |
| Slide | `id`, `title`, `slots` | `body` |
| Slot | `options` | `selected` |
| Storyboard scene | `slideId`, `role`, `title`, `seconds` | `body` |

Use 1–24 brand sources. Keep the project title and source titles within 100 characters, notes within 400, brand name within 60, font names within 45, logo labels within 35, logo use within 78 and credits within 150. IDs allow up to 48 characters. As in Studio, emoji may count as two characters.

For [storyboards](storytelling.md), set `motion` to `null`, `clean`, `noir` or `ai`. The optional `storyMode` accepts `pitch` or the default `source`. The packer omits the default. Each of 1–8 scenes needs a supported role, a source slide ID from its own section and a whole duration of 2–15 seconds.

For a source’s `url` or an image’s `source`, supply a reviewed public HTTPS link up to 500 characters or leave it empty. Use a dotted ASCII domain with a letter-only final label. Use plain path segments made of letters, digits, periods, hyphens, underscores and tildes. The packer lowercases the domain and removes an explicit port 443. It rejects local paths, IP literals, common private suffixes and account paths, credentials, other ports, hidden path segments, doubled slashes, percent encoding, queries and fragments. For a more complex public URL, cite an appropriate public landing page and retain the exact reference in private research notes.

**Review the content before sharing.** The packer makes no network requests. Syntax checks cannot establish that a site is public or detect a secret inside an otherwise valid URL, note, credit, slide, storyboard, ID or image. All accepted alternatives and evidence notes travel in the project. Keep credentials and internal discussions out of the plan.

## Pack without a server

For brand imagery independent of the selected slides, provide an optional `brand.examples` list with up to four objects in the same format as image options, including file, cleared, credit and source. This also works for a sheet without slides.

With Python 3.11+ and a current Pillow installed in an isolated environment, run from the private folder, substituting the actual path to the script.

```sh
python -B "path/to/scripts/pack.py" plan.json art project.json
```

The helper reads a plan of up to 1 MiB and embeds still PNG, JPEG or WebP files from the specified directory. Use flat ASCII filenames with a letter or digit first, no paths. Maximum 8 MiB and 24 megapixels per image, 80 MiB per project. For each image it requires `cleared: true`, applies orientation and replaces the filename and rights flag with a new `src` without original metadata. Logos retain transparency. Other images use a white background. It refuses to overwrite an output, prints image counts and warns about repeated choices.

**Open saved Studio projects directly in Studio.** A plan cannot supply `src` in an image record, a non-null `upload` on a slot or image, or a negative selection. To reuse a local upload in a new plan, review its rights and add it to the image directory as a cleared option. You can also upload it in Studio after opening the packed project.

Open the project from the Studio. It validates the structure and re-encodes images for display. Save selections before closing. Reopening and resaving repeatedly may degrade JPEGs. Keep original artwork. Review the private notes and prepare a separate public credit list with only the required attributions. Add on-slide credits where required. PowerPoint embeds the complete chosen images. Remove confidential areas before packing. Disable print headers and footers to avoid local file paths. Keep the project and research notes private.
