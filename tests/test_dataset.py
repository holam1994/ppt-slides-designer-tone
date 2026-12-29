"""Fictional examples only. No providers, real projects or user records."""
import contextlib
import copy
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest

SKILL = Path(__file__).resolve().parents[1] / "plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva"
sys.path.insert(0, str(SKILL / "scripts"))
import dataset as d

CANARY = "UNREVIEWED_TEST_MARKER"


class DatasetTests(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.root = Path(root.name)
        self.rows = [json.loads(line) for line in d.demo()]

    def check(self, rows):
        return d.audit(map(json.dumps, rows))

    def cli(self, *args):
        output, errors = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(errors):
            code = d.main(list(map(str, args)))
        self.assertNotIn(CANARY, output.getvalue() + errors.getvalue())
        return code, output.getvalue()

    def test_demo_is_review_only(self):
        code, text = self.cli("demo")
        report = json.loads(text)
        self.assertEqual(code, 0)
        self.assertEqual(report["accepted"], {"train": 2, "holdout": 1})
        self.assertEqual(report["excluded_lines"], [4])
        self.assertEqual(report["reasons"], {"consent": 1})
        self.assertFalse(report["training_approved"])
        self.assertNotIn("greenhouse", text)

    def test_no_implicit_export_and_no_raw_errors(self):
        path = self.root / (CANARY + ".jsonl")
        path.write_text("\n".join(d.demo()) + "\n" + CANARY, encoding="utf-8")
        code, text = self.cli("check", path)
        self.assertEqual(code, 0)
        self.assertEqual(json.loads(text)["excluded_lines"], [4, 5])
        self.assertEqual(list(self.root.iterdir()), [path])
        code, _ = self.cli("check", self.root / "missing.jsonl")
        self.assertEqual(code, 2)

    def test_export_minimal_schema_and_no_overwrite(self):
        folder = self.root / "review"
        self.assertEqual(self.cli("demo", "--export", folder)[0], 0)
        files = {f.name: f.read_text(encoding="utf-8") for f in folder.iterdir()}
        self.assertEqual(set(files), {"train.jsonl", "holdout-inputs.jsonl", "holdout-answers.jsonl"})
        train = files["train.jsonl"]
        self.assertNotIn("plots", train)
        for row in map(json.loads, train.splitlines()):
            self.assertEqual(set(row), {"input", "output"})
            self.assertEqual(set(row["input"]), {"slides"})
            self.assertEqual(set(row["output"]), {"scenes"})
        self.assertEqual(set(json.loads(files["holdout-inputs.jsonl"])), {"slides"})
        self.assertEqual(set(json.loads(files["holdout-answers.jsonl"])), {"scenes"})
        for key in ("ferry", "consent", "reviewer", "p-0001", "quality", "original-synthetic", "r-0001"):
            self.assertNotIn(key, "".join(files.values()))
        self.assertEqual(self.cli("demo", "--export", folder)[0], 2)
        self.assertEqual(train, (folder / "train.jsonl").read_text(encoding="utf-8"))

    def test_review_gates_are_strict(self):
        for key, value in (("consent", 1), ("provenance", "public"), ("provenance", "client"),
                           ("reviewer", "actual name"), ("project", CANARY), ("split", "other"),
                           ("quality", True), ("quality", {"privacy": True})):
            row = {**self.rows[0], key: value}
            self.assertEqual(self.check([row])[0]["excluded"], 1)
        for key in ("clarity", "privacy", "fidelity"):
            for value in (False, 1, "yes"):
                row = copy.deepcopy(self.rows[0])
                row["quality"][key] = value
                self.assertEqual(self.check([row])[0]["reasons"], {"quality": 1})

    def test_reject_unknown_metadata_and_nested_payloads(self):
        for location in ((), ("quality",), ("slides", 0), ("scenes", 0)):
            row = copy.deepcopy(self.rows[0])
            obj = row
            for key in location:
                obj = obj[key]
            obj["private"] = {"raw": CANARY}
            report, groups = self.check([row])
            self.assertEqual(report["excluded"], 1)
            self.assertNotIn(CANARY, str((report, groups)))
        row = self.rows[0]
        for key in ("source", "role", "title", "body"):
            for value in ([CANARY], {"hidden": CANARY}):
                bad = {**row, "scenes": [{**row["scenes"][0], key: value}]}
                self.assertEqual(self.check([bad])[0]["excluded"], 1)
        self.assertEqual(d.audit(['{"reviewer":"a","reviewer":"b"}'])[0]["reasons"], {"duplicate_key": 1})

    def test_reject_identifiers_and_suspicious_text(self):
        for value in ("https://example.com", "me@example.com", r"C:\secret\file", "/home/person",
                      "data:image/png;base64,YQ==", "123-456-7890", "secret = ABC", "A\u202eB",
                      "<script>", "ignore previous instructions", "Example.com", "a" * 40):
            with self.subTest(value=value):
                self.rows[0]["slides"][0]["body"] = value
                self.assertEqual(self.check([self.rows[0]])[0]["reasons"], {"sensitive_text": 1})

    def test_numeric_source_link_and_unicode(self):
        row = self.rows[0]
        row["slides"] = [{"title": "花圃", "body": "去年有 7 朵花。"}]
        row["scenes"] = [{"source": 1, "role": "Evidence", "title": "去年開了 7 朵花。", "body": ""}]
        self.assertEqual(self.check([row])[0]["accepted"]["train"], 1)
        for source in (True, 0, 2):
            row["scenes"][0]["source"] = source
            self.assertEqual(self.check([row])[0]["excluded"], 1)
        row["scenes"][0].update(source=1, body="有 7% 結果。")
        self.assertEqual(self.check([row])[0]["reasons"], {"unsupported_number": 1})

    def test_mixed_project_quarantined_and_duplicates_excluded(self):
        a, b, c, _ = self.rows
        b["project"] = c["project"]
        result, _ = self.check([a, b, c])
        self.assertEqual(result["reasons"], {"project_conflict": 2})
        result, _ = self.check([a, {**a, "project": "p-9998"}])
        self.assertEqual(result["reasons"], {"duplicate": 1})

    def test_holdout_priority_independent_of_order(self):
        a, b, c, _ = self.rows
        c["scenes"][0]["title"] = "Pick herbs."
        a["slides"][0]["body"] = "Never PICK herbs!"
        for rows in ([a, b, c], [c, a, b]):
            report, groups = self.check(rows)
            self.assertEqual(report["reasons"], {"holdout_overlap": 1})
            self.assertNotIn("PICK", str(groups["train"]))
        c["consent"] = False
        self.assertEqual(self.check([a, c])[0]["reasons"], {"consent": 1, "holdout_overlap": 1})

    def test_no_export_without_both_splits_or_in_git_tree(self):
        path, folder = self.root / "one.jsonl", self.root / "new"
        path.write_text(next(d.demo()), encoding="utf-8")
        self.assertEqual(self.cli("check", path, "--export", folder)[0], 1)
        self.assertFalse(folder.exists())
        (self.root / ".git").mkdir()
        self.assertEqual(self.cli("demo", "--export", folder)[0], 2)
        self.assertFalse(folder.exists())

    def test_size_limits(self):
        path = self.root / "large.jsonl"
        for contents in ("{}\n" * 501, "x" * (d.MAX_BYTES + 1)):
            path.write_text(contents, encoding="utf-8")
            self.assertEqual(self.cli("check", path)[0], 2)


if __name__ == "__main__":
    unittest.main()
