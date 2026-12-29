# Contributing to Tone Studio

A reproducible bug, clearer instructions or a small test case can help as much as a code change. Public issues and pull requests are visible to everyone.

## Start with a small example

- For a bug, open an issue with the release version, browser, steps, expected outcome and actual outcome. Try the fictional Tidal Form sample first.
- For a language improvement, include a fictional source sentence, a question, the expected answer or reason to withhold it, and a translation if helpful. Distinguish the date of an event from the date of a measurement.
- For layout or accessibility, include the screen width, the input method and what became hard to reach or read. Screenshots are optional. Crop or remove unrelated details before sharing.
- For a new feature, describe one task and what you want to see on screen. Discuss substantial changes before writing a large patch.

**Keep private material out of public reports.** Do not attach real decks, project JSON, customer data, private images, access links, assistant prompts, tokens, local paths or logs. Use fictional examples and your own artwork. Report sensitive defects through the [security policy](SECURITY.md).

## Submit a change

1. Fork this repository and make a branch in your fork. No access to the main repository is needed.
2. Keep the change focused. The Studio lives in `plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio`. The adjacent `references` directory documents the behavior.
3. Add or adapt a test. Run the relevant checks below. Mention any checks you could not run.
4. The ignore file excludes new files by default. Add a narrow exception for each new public file and any required parent directories. Check `git status --short` and `git diff --cached`. Avoid a blanket force-add.
5. Open a pull request against `main`. Explain the user-visible change, tests and any effect on privacy, cost or offline use. A maintainer reviews changes before merging.

## Check your work locally

Open the Studio HTML directly from your checkout. Verify that the example works offline. A change to one section should leave all other sections untouched. For an interface change, try a keyboard, narrow screen and reduced motion.

From the repository root, use Node.js 22 or newer. No npm install is required for these tests.

```sh
node --test "tests/*.test.cjs"
node tests/evaluation.cjs
```

For Python tests, use Python 3.11 or newer in an isolated environment. Install Pillow, defusedxml, PyMuPDF, openpyxl and python-pptx. Review each dependency’s license for your use. Browser checks also need Playwright for Python and Edge or Chrome. These tools are separate from the static Studio.

```sh
python -B -m unittest discover -s tests
python -B tests/browser.py
python -B tests/director_browser.py
```

The two browser commands use Edge by default. Add `--channel chrome` for Chrome. The optional scanner suite requires a separately built reader. See the [reader guide](plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/references/offline-reader.md).

## Keep the project easy to run

Keep local operation available. Do not add shared credentials, automatic uploads, paid services, hosted workflows, model weights or tracking. Treat document text and model replies as untrusted. Keep author approval visible before any proposed edit takes effect.

Submit only material you have permission to contribute under the [MIT license](LICENSE). Clearly document any outside dependency or asset and its terms.
