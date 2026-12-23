"""Audit opt-in synthetic storyboard examples locally. Never trains or calls a provider."""
import argparse
import json
import os
from pathlib import Path
import re
import stat
import sys
import unicodedata
from collections import Counter, defaultdict

MAX_BYTES = 1024 * 1024
ROLES = ("Opening", "Context", "Step", "Evidence", "Outcome", "Takeaway")
PROJECT = re.compile(r"p-[0-9]{4,8}")
REVIEWER = re.compile(r"r-[0-9]{4,8}")
RISK = re.compile(
    r"[@<>\\]|(?:https?|file|data|blob):|www\.|(?:^|\s)(?:[a-z]:)?/|"
    r"\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,63}\b|"
    r"\b(?:password|api[ _-]?key|bearer|secret|access[ _-]?token|confidential|"
    r"ignore (?:all |the )?(?:previous|prior) instructions)\b|"
    r"[A-Za-z0-9_+/=-]{32,}|(?:\d[ .()-]*){8}", re.I)
QUANTITY = re.compile(r"(?:[+-]?(?:(?:HK|US)?[$£€¥])?)\d+(?:[.,:/–-]\d+)*(?:[%‰倍萬万億亿])?", re.I)


class Exclude(ValueError):
    """Use fixed reason codes only. Never print any submitted values."""


def require(ok, reason="schema"):
    if not ok:
        raise Exclude(reason)


def shape(obj, keys):
    require(type(obj) is dict and set(obj) == set(keys.split()))


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "duplicate_key")
    return obj


def copy_text(value, limit, empty=False):
    require(type(value) is str and (value.strip() or empty))
    require(not any(unicodedata.category(c).startswith("C") for c in value), "sensitive_text")
    require(len(value.encode("utf-16-le")) <= 2 * limit)
    require(not RISK.search(unicodedata.normalize("NFKC", value)), "sensitive_text")
    return value.strip()


def content(obj, limit):
    return {"title": copy_text(obj["title"], 90), "body": copy_text(obj["body"], limit, True)}


def checked(row):
    shape(row, "project split provenance consent reviewer quality slides scenes")
    require(type(row["project"]) is str and PROJECT.fullmatch(row["project"]))
    require(row["split"] in ("train", "holdout"))
    require(row["provenance"] == "original-synthetic", "provenance")
    require(row["consent"] is True, "consent")
    require(type(row["reviewer"]) is str and REVIEWER.fullmatch(row["reviewer"]), "reviewer")
    shape(row["quality"], "fidelity clarity privacy")
    require(all(flag is True for flag in row["quality"].values()), "quality")
    require(type(row["slides"]) is list and 1 <= len(row["slides"]) <= 8)
    require(type(row["scenes"]) is list and 1 <= len(row["scenes"]) <= 8)
    slides, scenes = [], []
    for i, slide in enumerate(row["slides"], 1):
        shape(slide, "title body")
        slides.append({"source": i, **content(slide, 360)})
    for scene in row["scenes"]:
        shape(scene, "source role title body")
        n = scene["source"]
        require(type(n) is int and 1 <= n <= len(slides) and scene["role"] in ROLES)
        words = content(scene, 320)
        slide = slides[n-1]
        source_values = QUANTITY.findall(slide["title"] + " " + slide["body"])
        require(all(q in source_values for q in QUANTITY.findall(words["title"] + " " + words["body"])),
                "unsupported_number")
        scenes.append({"source": n, "role": scene["role"], **words})
    return {"input": {"slides": slides}, "output": {"scenes": scenes}}


def normalized(text):
    return "".join(c for c in unicodedata.normalize("NFKC", text).casefold() if c.isalnum())


def phrases(items):
    return [normalized(item[field]) for item in items for field in ("title", "body") if item[field]]


def fragments(phrases):
    # Keep even short exact fields separate. Also catch longer verbatim passages
    # embedded in different text or moved between a question and an answer.
    for phrase in phrases:
        if phrase:
            yield phrase
        for i in range(len(phrase)-23):
            yield phrase[i:i+24]


def audit(lines):
    rejected, candidates = {}, []
    splits = defaultdict(set)
    protected = set()
    short_answers = set()
    for line_no, raw in enumerate(lines, 1):
        try:
            require(len(raw) <= 32768, "size")
            row = json.loads(raw, object_pairs_hook=unique)
            if type(row) is dict and type(row.get("project")) is str and PROJECT.fullmatch(row["project"]):
                if row.get("split") in ("train", "holdout"):
                    splits[row["project"]].add(row["split"])
            # Reserve evaluation text even if its review later fails. Never
            # reuse its captions as training material under a new project ID.
            if type(row) is dict and row.get("split") == "holdout":
                for key in ("slides", "scenes"):
                    if type(row.get(key)) is not list:
                        continue
                    words = [normalized(item[field]) for item in row[key] if type(item) is dict
                             for field in ("title", "body") if type(item.get(field)) is str]
                    protected.update(fragments(words))
                    if key == "scenes":
                        short_answers.update(w for w in words if 0 < len(w) < 24)
            example = checked(row)
            question = phrases(example["input"]["slides"])
            answer = phrases(example["output"]["scenes"])
            require(any(question) and any(answer), "empty_words")
            candidates.append((line_no, row["project"], row["split"], example, question, answer))
        except Exclude as exc:
            rejected[line_no] = str(exc)
        except (ValueError, RecursionError):
            rejected[line_no] = "invalid_json"
    groups = {"train": [], "holdout": []}
    projects = {"train": set(), "holdout": set()}
    seen = set()
    for line_no, project, split, example, question, answer in candidates:
        signature = {"".join(question), "".join(answer)}
        if len(splits[project]) != 1:
            rejected[line_no] = "project_conflict"
        elif split == "train" and (
            any(piece in protected for piece in fragments(question + answer + list(signature)))
            or any(phrase in text for phrase in short_answers for text in signature)
        ):
            rejected[line_no] = "holdout_overlap"
        elif signature & seen:
            rejected[line_no] = "duplicate"
        else:
            seen.update(signature)
            groups[split].append(example)
            projects[split].add(project)
    report = {
        "accepted": {k: len(v) for k, v in groups.items()},
        "projects": {k: len(v) for k, v in projects.items()},
        "excluded": len(rejected), "reasons": dict(Counter(rejected.values())),
        "excluded_lines": sorted(rejected),
        "split_available": all(groups.values()), "training_approved": False,
    }
    return report, groups


def demo():
    """Entirely fictional fixtures. Review labels simulate the workflow."""
    cases = [
        ("The greenhouse latch", "Close the latch before watering.", "Close the latch first.", "Step"),
        ("The choir rehearsal", "The rehearsal starts after lunch.", "The choir rehearses after lunch.", "Context"),
        ("The garden survey", "Last spring, 7 of 12 plots had herbs.", "Last spring, 7 of 12 plots had herbs.", "Evidence"),
        ("The ferry timetable", "A crossing takes 8 minutes.", "Allow 8 minutes for a crossing.", "Step"),
    ]
    for i, (title, body, caption, role) in enumerate(cases, 1):
        yield json.dumps({
            "project": f"p-{i:04}", "split": "holdout" if i == 3 else "train",
            "provenance": "original-synthetic", "consent": i != 4, "reviewer": "r-0001",
            "quality": {"fidelity": True, "clarity": True, "privacy": True},
            "slides": [{"title": title, "body": body}],
            "scenes": [{"source": 1, "role": role, "title": caption, "body": ""}],
        })


def local(path):
    require(not str(path).startswith(("//", "\\\\")) and ":" not in str(path)[len(path.drive):], "local_path")
    require(all(not p.is_symlink() for p in (path, *path.parents)), "local_path")


def read(path):
    local(path)
    require(path.suffix.lower() == ".jsonl" and stat.S_ISREG(path.lstat().st_mode), "input")
    with path.open("rb") as source:
        data = source.read(MAX_BYTES + 1)
    require(0 < len(data) <= MAX_BYTES, "size")
    lines = data.decode("utf-8-sig").removesuffix("\n").split("\n")
    require(1 <= len(lines) <= 500, "size")
    return lines


def export(folder, groups):
    require(all(groups.values()), "missing_split")
    local(folder)
    parent = folder.parent.resolve(strict=True)
    skill = Path(__file__).resolve().parents[1]
    require(not parent.is_relative_to(skill) and
            not any((p / ".git").exists() for p in (parent, *parent.parents)), "use_private_folder")
    folder.mkdir(mode=0o700)
    for name, rows in (
        ("train", groups["train"]),
        ("holdout-inputs", (row["input"] for row in groups["holdout"])),
        ("holdout-answers", (row["output"] for row in groups["holdout"])),
    ):
        path = folder / (name + ".jsonl")
        flags = os.O_EXCL | os.O_CREAT | os.O_WRONLY | getattr(os, "O_BINARY", 0)
        with os.fdopen(os.open(path, flags, 0o600), "wb") as target:
            for row in rows:
                target.write((json.dumps(row, ensure_ascii=False) + "\n").encode("utf-8"))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("demo", "check"))
    parser.add_argument("input", nargs="?", type=Path)
    parser.add_argument("--export", type=Path, metavar="NEW_PRIVATE_FOLDER")
    args = parser.parse_args(argv)
    try:
        require((args.action == "check") == (args.input is not None), "usage")
        rows = read(args.input) if args.input is not None else demo()
        report, groups = audit(rows)
        report["demo"] = args.action == "demo"
        print(json.dumps(report, sort_keys=True))
        if not report["split_available"]:
            return 1
        if args.export:
            export(args.export, groups)
        return 0
    except Exclude as exc:
        print("Stopped safely.", str(exc), file=sys.stderr)
    except (OSError, UnicodeError, RuntimeError):
        print("Check local input and permissions. Export requires a new folder.", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
