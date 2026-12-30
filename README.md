# HTML to PowerPoint, Google Slides & Canva

Give your AI assistant a website, a brief or the files you already have. **Tone Studio** turns them into one interactive HTML presentation you can open in a browser. Present it as it is, change the details, or export a copy.

![Start with past images, data, websites, brochures or a brand guide. Get an interactive HTML deck, then choose PowerPoint, Google Slides or Canva.](docs/workflow.svg)

**Want to start with “Make a PowerPoint”?** In Codex, choose **Set up Tone Studio** if offered and select the project preference. Or [set up the project once](#choose-when-tone-studio-opens). For a single request, type `$` and select **HTML to PowerPoint, Google Slides & Canva**.

## Start with your sources

**AI fact check** now builds a temporary index of terms from the sources you approve for a section. Choose **Try linked sources** for a fictional walkthrough. Read the definition beside the original passages, compare conflicting records and clarify an ambiguous question before using a quote. The HTML page works offline.

For questions that connect multiple files, **Search across sources** can use a separately installed local SAG2 helper. The HTML download does not contain model weights or a Python runtime. [Learn how the section wiki, source checks and optional search work](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/section-wiki.md).

Choose **Do it for me** to have your assistant research public sources, check claims, select images, write the slides and finish the design. Choose **Review with me** to compare the main ideas and visual choices. You can start with one source. Tell the assistant who will see the deck and what they need to decide. If the message is unclear, ask it to find the strongest takeaway in the data.

> Use $html-to-ppt-google-slides-canva. Do it for me. Use the attached brief and our official website to prepare a presentation for our programme directors. Find the most important result and explain what we should test next.

Your assistant does the research and creation before delivery, using tools it has permission to use. The downloaded HTML opens offline with your slides already loaded. It never sends your files to an AI service. Public images still need permission for reuse. Unverified facts and missing assets should be flagged.

## Open your HTML and choose an export

| Destination | What you get |
| --- | --- |
| **PowerPoint** | An editable PPTX with your chosen images, text and slide order. **Safe Share** makes a separate picture-only copy. |
| **Google Slides** | Download a PPTX for [conversion in Drive](https://support.google.com/drive/answer/9406611) or use the optional [append script](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/google-slides.md). |
| **Canva** | Download the selected slides as a PPTX and [import it into Canva](https://www.canva.com/help/powerpoint-import/). |

**Keep the author HTML private.** It includes unused images, uploads, source notes and planning details. Share a reviewed export with your audience. Only upload a file to Google or Canva if you have permission. Check fonts, line breaks and crops after conversion. Interactive controls stay in HTML. Section videos download separately.

Choose **Save private HTML** in a generated deck. Reopen the new file to resume on the same slide with the saved order, images and edits. The original file remains unchanged. The source-folder editor also supports **Save private JSON** and **Open JSON**. Both private formats contain material that can be absent from the final slides.

![Offline editor with the export choices, original coastal artwork and slide controls](docs/studio.png)

## Design options

### Tell one story with each graph

Start with **who will see the slides** and **what they need to decide**. Enter the figures under **Chart or steps**. Compare calculated takeaways, select the strongest supported message and review the public headline. Studio highlights the chosen row in bars and tables using colour and weight. It can show a low value, a gap or a confirmed share. Planning notes remain in private project JSON.

### Design and present offline

Choose **Chart or steps → Browse 35 more charts** on a content slide with one or two pictures. Select which picture to replace. Search by name or narrow the gallery by what you need to show. Try a **bullet** for performance against a target, a **waterfall** to explain a change or a **Sankey** to follow a flow. Preview the same figures in a compatible view before applying. [See all formats and required columns](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/charts.md).

PowerPoint exports all 35 gallery plots as editable groups of shapes and labels. To recalculate the plot, change the data in Studio and export it again. Google Slides and Canva downloads offer a choice of chart pictures or editable shapes. Inspect labels and fine details after import. Both keep the slide text editable. Large bar charts and tables split up to 100 rows across pages. Lines and steps support four series across 60 periods. Scatter and bubble charts take up to 120 points. Keep precise locations private.

The optional [native chart helper](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/native-charts.md) makes a private copy with embedded Excel data for supported chart types. Recipients can inspect those cells. Leave it off for general distribution. The [offline regional map guide](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/regions.md) lists coverage and limits.

For English briefs and pitches, the optional [local section planner](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/local-section.md) ranks the slides in one approved section using a small downloadable model. It preserves your text. Check the decision, facts and omissions before accepting.

For PowerPoint templates, choose a master and preview the theme. Transfer supported placeholder layouts to the PowerPoint New Slide menu. The slides you already designed keep their composition. Use a copy of the original template in PowerPoint to preserve brand artwork and unsupported effects. The Google Slides and Canva downloads offer alternative fonts.

Choose **Design** to compare section orders for a decision, a results review or an explanation. Preview colours and typography from a PowerPoint theme before applying them. Select a content slide with one picture and choose **Chart or steps** to build editable bars, tables or process diagrams. **Present** opens the current order with keyboard, swipe and section navigation.

See the [design guide](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/design.md) for inputs and limits. The planner offers rule-based suggestions. The theme reader transfers three colours and two font names. The diagrams use editable shapes without spreadsheets. Full project JSON contains private drafts and replaced pictures. No extra presentation skills or hosted services are required.

**Costs.** Built-in search, slide export and code-based animation run locally. Studio requires no paid API key. An assistant or video tool that you use separately may have its own costs. No project-funded cloud fallback is provided. If an optional service would charge you, keep the local workflow.

**AI fact check.** Search within one section, review the suggested passages and approve the wording yourself. Local checks cover selected differences in events, units and rates, including some English and Chinese expressions. They can miss contradictions or hold back a valid paraphrase. Check the original for translations, denominators and dates before using any quote.

## Try it in a minute

1. Download the named ZIP from the [official releases](https://github.com/holam1994/ppt-slides-designer-tone/releases). [Verify the release](SECURITY.md#verify-a-release) before extracting it. Keep the folders together.
2. Open [the Studio](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html) from the **extracted folder** in a current Edge or Chrome browser. GitHub's file viewer displays source. No account, server or package installation is needed to try the sample.
3. Hover over a picture, focus it with the keyboard or tap. Choose a numbered alternative or use **+** to supply a local file. On slide two choose **Background** below the preview, change the scene, then select the foreground picture independently. Try both placements on slide four. Select **Section order** to compare the three sequences.
4. Open **Designer sheet** and print to PDF. Choose **Save private JSON** if you want to work on the project again. This includes all image options, uploads and source notes.
5. Choose **PowerPoint**, **Google Slides** or **Canva** in the export bar. **Safe Share** gives you picture-only slides.

## Design each page

Every slide has an image background. Openers use the full slide. Later pages have one or two foreground pictures with their own choices. Use **Background** or hover over an exposed part of the backdrop. Choose a numbered picture or **+** for your own file. The current selection stays with this page when you reorder sections. Use the keyboard with Tab, Enter and Escape.

**Layout** lets you choose how the takeaway sits beside the artwork. Auto considers the text and number of images. Feature pairs a subject with a headline. Evidence fits the complete chart or table, including footnotes. Comparison places two images together or gives one wide visual more room. Statement places the subject beside a large takeaway. Two-picture slides use Comparison. Always check image edges before sharing. See [project examples](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/project.md) to supply separate background choices. Older projects reuse section artwork with an independent selection on each page.

The picker runs in Studio. PowerPoint, Google Slides and Canva get the chosen still images. A chart provided as a picture remains a picture. Safe Share flattens the whole slide.

## Before sharing a deck

**Safe Share** creates a new 16:9 PowerPoint with one 1280 × 720 picture of each slide in the chosen order. It omits private project notes, unused images and areas outside the visible crop. Check for sensitive details on every slide. Anyone can still read and copy the visible content. For selectable text or assistive reading, use the editable export instead. Both exports stop if the embedded images exceed 80 MiB. Split a large deck into smaller projects.

The editable export also renders each image to its slot before embedding it. It retains editable objects, including text that may sit behind other elements. Check old decks separately. Updating Studio does not change files you already exported.

## Plan one animation per section

Choose **Animate section → Plan with assistant**. Pick a short overview, a case for approval or a step-by-step explanation. **Plan offline** works with no AI model. If a browser model is already ready, you can ask it to select and revise a plan for the current section. The planner keeps your slide wording and shows the proposed order, timing, omitted slides and review notes. **Use draft** opens the editor. Only **Keep storyboard** saves the choice in the current project.

The optional [section assistant tool](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/section-agent.md) lets an approved assistant try up to three drafts and inspect the checks. It cannot publish, edit slides or approve its own proposals.

## Check a claim before presenting

**Experimental.** Check the original source before using any answer. Wrong matches, missed conflicts and incomplete answers are possible, including across languages. You can design and export a presentation without using this feature.

Open **AI fact check** and add a trusted file or paste text. Confirm local use, choose **Add material**, then ask a question. The first answer uses local text matching. It shows the passages, their locations and how many were checked. If the records disagree or do not answer the question, leave the slide unchanged. To try it without a file, choose **Use sample reports** and compare the counts of 41 and 34 visitors.

Choose **Review quote for slide** to inspect a single supported sentence, or open **Choose passages for a slide edit or AI review**. For longer documents, open **Compare sources and refine search**. The result remains a suggestion. Search can miss a translation, a location or a contradictory record. A date in the title of a recording need not be the period when people viewed it.

For your own work, choose a trusted file or paste text. Studio reads common Word, Excel and PowerPoint files, CSV, TSV, simple saved HTML, subtitles, text, Markdown and extracted evidence JSON on this device. Check the extracted text against the original. Private builds with the [optional offline reader](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/offline-reader.md) can also read PDFs, PNGs and JPEGs. Select a language, read up to eight pages, compare each page and include only checked text. In a source checkout, paste the relevant text or use the [optional local extractor](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/extraction.md). Add up to ten questions to search together. Open one result at a time and select up to three passages, including any conflicting records.

**Check with on-device AI** appears only if the browser reports a ready model. Studio does not request model installation. Otherwise use **Copy for AI** only for approved material. Paste into a fresh conversation with an approved free or offline assistant. Paste its complete reply back and choose **Check reply**. Clipboard history and downloaded files can sync across devices. No account, service key or automatic upload is part of this workflow. A local answer quotes the source in its original language. English, Traditional Chinese and Simplified Chinese have additional answer guidance. Other writing systems can be searched but coverage varies.

Compare the suggested sentence with its sources. **Replace slide text** requires your confirmation and replaces only the current slide body. It never appends a list of answers. With a single passage you can also use **Review a quote myself** to check an exact sentence. If information is missing or inconsistent, keep the slide unchanged. Save the project separately.

**Check other figures in this section** compares amounts in your local materials. Review the scope, units and dates. It can miss differently worded claims. **Compare slides across sections** lets you choose other sections in the same deck to compare visible titles and slide text. It never searches their private files or uses their slides as citations.

**Check more passages on this device** appears after a search if the browser already has an available local AI model. Review one group of up to eight passages, or use **Preview all groups** for 9–128 screened passages. Check the full preview and confirm before starting. The reader compares candidates across groups and flags unresolved comparisons. For larger sets use the group controls and the local figure comparison. No source is pinned and no slide is changed. Use **Compare passages side by side** without a model. Studio never starts a model download.

**Privacy.** The optional E5 and SAG2 searches read the question and every approved passage in the section, including unselected ones. SAG2 also uses labels and locations. The desktop helper receives this information locally after confirmation. In standalone HTML, saving a search request writes it to disk. Keep requests and results private, avoid synced folders and delete the files after use. Studio blocks many sensitive fields, links and suspicious instructions. Screening can miss private information.

**Prepare second opinion** is optional. If the browser model is ready, **Get a second opinion on this device** starts a fresh session. It may be the same model, so review its judgment yourself. If a quote passes local checks, you can preview a separate request asking whether it actually answers the question. The preview includes every pinned passage. Keep it private. Studio sends nothing, calls no paid API and requires no second service. Use an approved offline or free assistant in a fresh conversation only if you can share that material. Once started, this step requires a matching positive response before you can confirm the quote yourself. See [how to check an answer](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/evidence.md#optional-second-opinion).

The source collection stays in this tab and disappears on reload. Downloaded requests and approved text persist. Review the saved project for private data. Search combines keywords with a multilingual concept dictionary. It can miss unfamiliar wording and cannot verify factual meaning by itself.

**Clear materials** removes the sources, question and pending request for that section. It keeps the slide text and any files you downloaded. Delete private downloads separately.

**Advanced search settings** can rank passages written in a different language. See the [offline model instructions](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/evidence.md). Studio can export the question and all approved passages for that section to a private file. A separate Python helper calculates scores locally. This experiment requires an optional model download and manual review. A suggestion can appear even when no passage answers the question.

**Check the evidence.** Studio combines local E5 and word rankings when you import E5 scores. Both search modes screen for recognised conflicts in the measure, currency, time period, market, platform and event. A budget cannot establish actual spend. An invitation cannot establish attendance. If no passage qualifies, choose **Add missing evidence** or leave the claim out. The checks can miss unfamiliar wording and can hide valid evidence. Inspect original sources before using any figure.

**Check excluded passages** shows up to three related passages that failed screening. Choose **Compare with slide** to see the screening note, question and current slide together. **Refine question** returns you to the search box. Editing the question clears the current pins and pending review. No excluded passage becomes a pin through inspection.

Use **Compare passages side by side** to look beyond the first three results without changing the slide. Filter within the approved section and compare two records. Check the entity, dates, measure and any disagreements. **Read only** passages stay local. For an **Other match**, confirm the checks and choose **Move to search results**. This clears existing pins and any pending reply. Pin again and review the new request. Automated checks can miss a distinction, especially across languages. Leave the slide unchanged if the source is uncertain.

When Studio offers a quote for approval, it also shows these local exclusions beside the verification step. Both assistants can agree on the wrong figure if a conflicting record was filtered out. Choose **Keep slide unchanged** to discard the proposal and compare originals. Only pinned sources enter the evidence list. Check the question and draft slide too, since the first request includes them and they can repeat excluded text. The separate optional local E5 search file contains the entire approved section. Keep it private.

Before accepting a numeric quote, Studio also checks the current section for nearly identical statements with different figures, including records outside the results. A warning leaves the slide unchanged. Compare the original sources to resolve it. Use explicit reporting dates when a phrase like “this quarter” could refer to more than one period. The checks use wording patterns. They can miss paraphrases and hold valid comparisons.

For example, a survey of 100 people can include 30 who attended an event. Confirm which count the question asks for before using a quote. The checker recognizes some role, population, payment and date distinctions in English and Chinese. Unfamiliar wording and cross-language questions can still produce incorrect suggestions. A person must verify the source before updating a slide.

In offline tests, both modes sometimes suggested an unrelated number when the requested fact was absent. Even a word-for-word quotation can pass the automated checks while answering a different question. Before replacing slide text, check what the figure counts and which event it describes. If the source counts registrations and you need completions, ask for the completion record.

**Review a quotation.** Studio shows the question, the proposed sentence highlighted in its source and all pinned passages, including those omitted from the reply. Each cited passage must contain the sentence. Studio checks common event, unit, scope and rate mismatches and flags some competing numbers across pins. For example, a count of trial registrations cannot establish paying customers. Resolve any disagreement against the original files. Confirm your check in Studio before replacing slide text. A new reply resets the check. Citations stay private in the active tab and expire when the source or slide changes.

- [Review evidence or use the bounded assistant tool](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/evidence.md)
- [Extract one local presentation, document, spreadsheet, saved web page or transcript](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/extraction.md)
- [Evaluate and prepare fictional examples without training a model](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/evaluation.md)

## Use with Codex

Install from a reviewed, extracted release. A development folder can include private files excluded from Git. Keep the MIT license with any redistributed copies.

For a local installation, run the following from the extracted repository root in a Codex CLI that supports plugins. In PowerShell and POSIX shells, replace the example path with the full path to the extracted folder.

```sh
codex plugin marketplace add "/path/to/ppt-slides-designer-tone"
codex plugin add ppt-slides-designer-tone@tone-studio
```

Start a new session. For a skill-only installation instead, copy the complete [skill directory](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva) to your host's skills directory. Copy its supporting folders too. Avoid installing both variants into the same profile.

> Use $html-to-ppt-google-slides-canva to make an HTML presentation first. Use my sources and handle the design for me. Then offer PowerPoint, Google Slides and Canva.

### Choose when Tone Studio opens

A generic slide request can match several installed skills. Installing a plugin gives Codex an option. It cannot force every host to choose that option.

- **For one deck**, pick the presentation skill from the Codex skill menu or use the prompt above. Keep the existing plugin ID when installing.
- **For a project**, choose the setup action when available, or ask “Use $html-to-ppt-google-slides-canva to make Tone Studio the default for presentations in this project.” Confirm the folder. This adds one visible, removable preference to the project's Codex instructions. In a shared repository that choice may affect teammates. Choose a private project for personal use.
- **By hand**, review the [presentation preference](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/presentation-default.md) and append it once to the intended project's effective instructions. Keep any existing rules. Do not replace the file or copy the development repository's maintainer instructions. See [how Codex discovers project instructions](https://developers.openai.com/codex/guides/agents-md/).
- **To check**, open a new conversation in that folder and ask “Make a PowerPoint for our spring community event.” Look for the HTML-first explanation, a question about missing sources, audience and purpose, and a choice between delegation and review. A request to correct a typo in an existing deck should stay in the existing deck.
- **To undo**, remove only the added “Presentation requests” section and start a new conversation. If a nearer rule or a different host selects another workflow, use the skill picker. [How skill selection works](https://developers.openai.com/codex/skills/).

## What the workflow produces

<img src="docs/designer-sheet.png" alt="Tidal Form Designer Sheet showing four logos, six swatches, typography, imagery and two slide applications" width="570">

| Stage | What works | Limits |
| --- | --- | --- |
| Research | The assistant reviews supplied material and searches public sources. An optional [Python collector](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/research.md) extracts evidence from an explicit public HTTPS site. | Access depends on available tools. Dynamic pages, private social feeds, gated content and unlicensed imagery may be unavailable. |
| Designer Sheet | One-page visual reference, colour contrast, logo use, font specimens, art direction and a Markdown record. | Use approved assets. Check fonts and print preview for long content. |
| Images | Three candidates per placement by default, up to 12, plus a local upload. Images are embedded. | An agent or author must prepare the choices. Missing choices are reported. A public image URL does not confer reuse rights. |
| Order | All-slide thumbnails for up to three orders. Each section starts with a full-image title. | One or two sections support only one or two distinct section orders. |
| Motion | Give each section its own optional video. Edit the script, compare three styles, set Quick or Relaxed timing and export locally. | Fast WebM encoding depends on the browser. Real-time recording is the fallback. New footage needs a separate model. |
| Export | Open the finished HTML and choose PowerPoint, Google Slides or Canva. | Google Slides and Canva require import. Check the converted slides. |

## Bring your own brand

To keep additional PowerPoint masters, layout artwork and effects, see the optional [private master copy](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/design.md#retain-full-native-master-artwork-in-a-private-powerpoint-copy). A template can carry private text and image metadata. Review the original and keep the resulting file local.

Each section ends with its own animation prompt, including the final section. Choose **Skip animation** to move on. For a local draft, use the source order or choose **Draft a pitch** for a decision. **Quick** is the default for new drafts. Review the source behind each scene, edit the wording and duration, and keep the storyboard before saving your project. Export each video separately. Changing the story leaves the slide order intact.

As you edit, Studio flags possible changes to figures, comparison periods, denominators, uncertainty and conditions. It also highlights possible new causal claims and dense three-second scenes. Use **View source slide** to check the wording. These reminders allow you to keep your own edits. A clean warning list cannot establish factual accuracy.

**Use my AI assistant** downloads a request containing the current section’s slide text. Review it for private details before sharing it. Load a JSON reply in that same section to edit the result. **Footage brief** is a separate text download for optional video tools such as Wan. Studio makes no automatic AI calls. Read [the storytelling guide](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/storytelling.md) for the two workflows and their limits.

Read [the authoring guide](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/project.md). Ask the assistant to make a plan and prepare cleared images, then use the included packer. Deliver the HTML file first. A saved project and the HTML both contain alternatives, uploaded images and source notes. Keep it private. Do not upload client material to issues, discussions or public forks.

## Contribute

Developers, designers, translators and first-time users are welcome. Report a problem with the sample, suggest clearer wording or submit a pull request. Read the [contributor guide](CONTRIBUTING.md) for examples, local tests and privacy precautions. Use fictional material in public issues.

## Development

From a reviewed, extracted release, `python -B tests/discovery.py` can check both manifests and the Codex CLI prompt context using a disposable profile. It requires Codex CLI with `debug prompt-input` and Git. It makes no model request. Check the actual first reply separately with the example prompts above.

- The runtime is under `plugins/ppt-slides-designer-tone`. The marketplace entry is under `.agents/plugins`. The numbered release is shared by the portable and compatibility manifests.
- See [team roles and task accounting](docs/agents.md) for the optional project-specific development agents. These are separate from the plugin users install.
- For offline unit tests, use Python 3.11 or newer with Pillow, defusedxml, PyMuPDF, openpyxl and python-pptx. Run `python -B -m unittest discover -s tests`. Use Node.js 22 or newer for `node --test "tests/*.test.cjs"`. For the browser check, install Playwright for Python and Edge or Chrome, then run `python -B tests/browser.py` (Edge) or add `--channel chrome`. The tests use fictional data.
- For the complete suite use Node.js 22 or later and add defusedxml, PyMuPDF, openpyxl, python-pptx and Playwright to the test environment. Run `node --test tests/evidence.test.cjs`, `node tests/evaluation.cjs` and `python -B tests/review_browser.py` alongside the tests above. The browser tests run offline.
- Read [the privacy and release notes](SECURITY.md) before distributing changes. The source package is MIT licensed. Third-party imagery, fonts and brands retain their own rights.
- Run `node --test tests/cost.test.cjs`, `python -B tests/test_supply_chain.py`, `python -B tests/safe_share_browser.py`, `python -B tests/background_browser.py` and `python -B tests/slides_browser.py` before distribution. Keep paid services, shared keys, model weights, Git LFS and hosted automation outside the project.
- Run `node --test tests/semantic.test.cjs` and `python -B tests/test_semantic.py` for offline semantic checks. The tests simulate scores and do not require a model.
- Include `node --test tests/metrics.test.cjs tests/hybrid.test.cjs tests/intent.test.cjs tests/meaning.test.cjs` for metrics, periods, combined ranking, question interpretation and the optional second opinion.
- Run `node --test tests/events.test.cjs tests/answer.test.cjs` for quotation, stage, conflict and rate checks. The offline review browser suite also exercises human confirmation, stale replies and citation privacy.
