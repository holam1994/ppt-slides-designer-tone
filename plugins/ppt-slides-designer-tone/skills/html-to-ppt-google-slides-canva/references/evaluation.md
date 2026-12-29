# Evaluate storyboards before considering fine-tuning

The offline checker prepares **fictional section-to-storyboard examples**. It never reads Studio projects or research folders automatically, trains a model, contacts a provider or approves training. The demo is much too small for a training decision. Treat its reviewer and consent labels as simulated test fixtures.

## Try the checker

Use Python 3.11 or later from the skill directory. No third-party packages are required.

```sh
python -B scripts/dataset.py demo
python -B scripts/dataset.py check /private/work/reviewed.jsonl
python -B scripts/dataset.py check /private/work/reviewed.jsonl --export /private/work/review-01
```

Replace the paths with your own local paths. Choose a new folder beneath an existing private directory outside Git, the installed skill and shared or synced storage. Only an explicit `--export` writes files. You can exercise that option with `demo` too.

The demo accepts two training projects and holds out a garden survey. It excludes the fourth row, a ferry timetable, because consent is false. When scoring the garden case, check that the answer keeps the previous spring, seven plots out of twelve and herbs. A claim that seven plots were newly planted would add an unsupported event.

The JSON report gives accepted row and project counts, reason totals and excluded line numbers. It never prints supplied content. Exit status 0 means both splits have at least one eligible row. **Inspect exclusions even when the command succeeds.** Status 1 means a split is empty and no files were written. Status 2 means a usage, file or permission problem. Discard any partial folder from a failed write. Existing files are never replaced.

## Create a reviewed input

Write one complete JSON object per UTF-8 line. Start from original fiction. Never use a client example, an anonymized real case, online content, a private reference, a screen capture or an exported Studio project. A reviewer must verify each example and record permission for this specific use separately. Never copy reviewer identities or evidence files into a row.

```json
{"project":"p-0021","split":"train","provenance":"original-synthetic","consent":true,"reviewer":"r-0008","quality":{"fidelity":true,"clarity":true,"privacy":true},"slides":[{"title":"The lantern route","body":"Turn left after the bridge."}],"scenes":[{"source":1,"role":"Step","title":"Cross the bridge before turning left.","body":""}]}
```

- Use opaque `p-` and `r-` codes followed by four to eight digits. Keep the key outside the dataset. Assign `train` or `holdout` per project before writing variants. Keep translations, paraphrases, related narratives and revisions in that same project. A mixed assignment quarantines the project.
- Require actual boolean approval for consent and each review item. **Fidelity** covers claim support, dates, units, scope and uncertainty. **Clarity** covers legibility, order and useful compression. **Privacy** covers independent synthetic origin and absence of private content.
- Supply 1–8 slides and 1–8 scenes. Both require plain `title` and `body` fields. Titles allow 90 UTF-16 units, slide bodies 360 and scene bodies 320. Bodies may be empty. Each scene cites one slide by its one-based `source` number. Roles are Opening, Context, Step, Evidence, Outcome and Takeaway. Use the [storyboard guide](storytelling.md) for editorial decisions.
- Limits are 1 MiB per file, 500 lines and 32,768 characters per line. Unknown keys, duplicate keys, invalid types, suspect text, obvious identifiers and unsupported numeric tokens can cause exclusion. The checker compares normalized inputs and answers, ignores case and punctuation, and rejects training overlaps with held-out fields and shared 24-character spans. A short shared phrase can trigger a conservative exclusion.
- These checks cannot verify permission, catch every sensitive string, detect semantic duplicates or establish that claims follow from their source. Review the full set manually. Keep all splits in **one input file** so overlap checks see the entire batch. Recheck the complete corpus across revisions.

## Keep the evaluation blind

The export contains three private JSONL files. `train.jsonl` contains only `input` with numbered slides and `output` with source-linked scenes. `holdout-inputs.jsonl` and `holdout-answers.jsonl` contain matching lines in the same order. Give the candidate and baseline only the inputs. Keep answers with the evaluator. Never place evaluation answers in prompts, retrieval indexes, tuning data or examples. Private directory permissions depend on the operating system. A local export does not grant permission to share.

1. Freeze an independent holdout spanning the intended languages, section types, lengths and difficult cases. Reserve a fresh final test set if prior results guide revisions. Agree on the minimum worthwhile improvement and acceptable cost before scoring.
2. Compare the existing Studio draft and current assistant instructions against a revised prompt on the same inputs. Keep settings and source access fixed. For retrieval problems first run `node tests/evaluation.cjs` from the repository root. Its fictional passage checks measure retrieval coverage and missing-answer risk separately from writing quality.
3. Blind the output labels. For each case record valid structure, correct source links, preserved figures and qualifications, supported meaning, clarity, edit time and reviewer preference. Report counts and denominators by project and language, including ties. Review disagreements with a second reader. Treat disclosure or fabricated facts as blockers.
4. Keep the simpler baseline if it meets requirements. Improve source selection when evidence is missing. Consider a separately authorized fine-tuning experiment only for consistent writing or formatting failures that persist after prompt changes, with sufficient independent reviewed examples and a protected benchmark. Retest against the frozen baseline. Decline adoption if safety, factual grounding or any essential language regresses, or the agreed benefit is absent.

`training_approved` always remains false. The checker reports data preparation status only.
