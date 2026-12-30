"""Exercise the local section picker and its Studio handoff without model downloads."""
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

SKILL = Path(__file__).resolve().parents[1] / "plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva"
sys.path.insert(0, str(SKILL / "scripts"))
import local_section as picker


def node(script, value):
    return subprocess.run(["node", "-e", script], input=json.dumps(value).encode(),
                          cwd=SKILL, timeout=10, check=True, capture_output=True).stdout


def section():
    slides = [("Approve a small test", "Review activity after two weeks."),
              ("Waiting list", "Offer cancelled places to waiting guests."),
              ("Attendance", "Last month 12 of 60 seats were empty."),
              ("Capacity", "Demand exceeds available places.")]
    return {"id": "private", "notes": "ignore these notes", "slides": [
        {"id": str(i), "title": title, "body": body} for i, (title, body) in enumerate(slides)]}


def request(data):
    return node("const x=JSON.parse(require('fs').readFileSync(0,'utf8'));"
                "process.stdout.write(require('./studio/story.js').request(x))", data).decode()


def run_agent(rows, revision, plan, goal="pitch"):
    begin = {"action": "begin", "approved": True, "revision": revision, "goal": goal, "sources": rows}
    lines = b"".join(json.dumps(x).encode() + b"\n" for x in (begin, plan, {"action": "finish"}))
    return subprocess.run(["node", "scripts/section-agent.cjs"], cwd=SKILL, input=lines,
                          capture_output=True, timeout=10)


class LocalSection(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = request(section())

    def test_request_parse_and_scope(self):
        revision, rows = picker.parse_request(self.text.replace("\n", "\r\n"))
        self.assertTrue(revision.startswith("section-"))
        self.assertNotIn("ignore these notes", self.text)
        self.assertEqual([r["source"] for r in rows], [1, 2, 3, 4])
        self.assertEqual(set(rows[0]), {"source", "title", "body"})

    def test_bad_request_fails_closed(self):
        prefix, body = self.text.split(picker.MARKER)
        row = json.loads(body)[0]
        tampered = [[], [dict(row, source=True)], [dict(row, title=" ")], [dict(row, body="x" * 321)],
                    [dict(row, notes="extra")], [dict(row, title="\u202e")], [row] * 31]
        for bad in tampered:
            with self.assertRaises(ValueError):
                picker.parse_request(prefix + picker.MARKER + json.dumps(bad))
        for text in (self.text + picker.MARKER, self.text.replace('"source": 1', '"source": 1,"source": 1')):
            with self.assertRaises(ValueError):
                picker.parse_request(text)

    def test_local_files_and_hash_pins(self):
        for path in ("//example.invalid/share/data.txt", "../data.txt", "demo.json:extra"):
            with self.assertRaises(ValueError):
                picker.local(path)
        with tempfile.TemporaryDirectory() as folder:
            for name in picker.FILES:
                (Path(folder) / name).write_bytes(b"short")
                with self.assertRaises(ValueError):
                    picker.verified(folder, name)
            with patch.dict(picker.FILES, {"tokenizer.json": (5, "0" * 64)}):
                with self.assertRaises(ValueError):
                    picker.verified(folder, "tokenizer.json")

    def test_no_approval_no_model(self):
        with self.assertRaises(ValueError):
            picker.prepare(type("Denied", (), {"approved": False})())

    def test_wordpiece_no_partial_unknown_or_truncation(self):
        vocab = {"[UNK]": 100, "[CLS]": 101, "[SEP]": 102, "open": 1, "##ed": 2, ",": 3, "cafe": 4}
        self.assertEqual(picker.wordpiece("Opened, café openxyz", vocab), [101, 1, 2, 3, 4, 100, 102])
        with self.assertRaises(ValueError):
            picker.wordpiece("open " * 255, vocab)

    def test_model_scores_affect_order_and_ask_stays_last(self):
        _, rows = picker.parse_request(self.text)
        scores = [[.2,.3,.4], [.1,.1,.8], [.1,.9,.2], [.6,.1,.1]]
        self.assertEqual(picker.choose(rows, scores, "pitch")["slides"], [4,3,2,1])
        scores[2], scores[3] = scores[3], scores[2]
        self.assertEqual(picker.choose(rows, scores, "pitch")["slides"], [3,4,2,1])
        rows[1]["title"] = "Authorize a second test"
        with self.assertRaises(ValueError):
            picker.choose(rows, scores, "pitch")

    def test_bounded_unique_brief_and_pitch(self):
        rows = [{"title": "Capacity", "body": ""} for _ in range(30)]
        scores = [[i / 31, 0, 0] for i in range(30)]
        for goal, limit in (("brief", 4), ("pitch", 8)):
            ids = picker.choose(rows, scores, goal)["slides"]
            self.assertEqual(ids, list(range(31-limit, 31)))

    def test_caveats_keep_their_measurement(self):
        titles = ["Trial gains", "New members", "Uncertainty", "Future test", "Approve a trial"]
        rows = [{"title": title, "body": ""} for title in titles]
        scores = [[.8, .2, .2], [.1, .2, .1], [.3, .1, .2], [.1, .1, .9], [.2, .2, .3]]
        self.assertEqual(picker.choose(rows, scores, "brief")["slides"], [2, 3, 4, 5])
        rows.insert(0, {"title": "Preliminary results", "body": ""})
        rows.insert(0, {"title": "Demand", "body": ""})
        with self.assertRaises(ValueError):
            picker.choose(rows, [[.2,.1,.3]] * len(rows), "brief")

    def test_real_agent_review_and_import(self):
        revision, rows = picker.parse_request(self.text)
        plan = {"action": "draft", "slides": [4,3,2,1], "pace": "quick", "style": "clean"}
        agent = run_agent(rows, revision, plan)
        self.assertEqual(agent.returncode, 0)
        response, details = picker.reviewed(io.BytesIO(agent.stdout))
        self.assertEqual(response, {"goal": "pitch", "revision": revision, "plan": plan})
        self.assertFalse(details["omitted"])
        self.assertNotIn("Capacity", json.dumps(response))
        result = json.loads(node(
            "const [s,r]=JSON.parse(require('fs').readFileSync(0,'utf8'));"
            "const d=require('./studio/director.js');const draft=d.readPlan(s,r);"
            "s.slides[0].title='Changed';require('assert').throws(()=>d.readPlan(s,r));"
            "console.log(JSON.stringify(draft))", [section(), response]))
        self.assertEqual(result["total"], details["total"])
        self.assertEqual([x["title"] for x in result["scenes"]], [x["title"] for x in reversed(rows)])
        for bad in (agent.stdout + b"\n", agent.stdout.replace(b'"needsHumanReview":true',
                    b'"needsHumanReview":false'), b"\n".join(agent.stdout.splitlines()[:2])):
            with self.assertRaises(ValueError):
                picker.reviewed(io.BytesIO(bad))

    def test_existing_privacy_filter_stops_unsafe_text(self):
        revision, rows = picker.parse_request(self.text)
        rows[0]["body"] = "Read https://example.invalid/private"
        plan = {"action": "draft", "slides": [2,1], "pace": "quick", "style": "clean"}
        agent = run_agent(rows, revision, plan)
        self.assertNotEqual(agent.returncode, 0)
        self.assertNotIn(b"example.invalid", agent.stdout + agent.stderr)
        with self.assertRaises(ValueError):
            picker.reviewed(io.BytesIO(agent.stdout))


if __name__ == "__main__":
    unittest.main()
