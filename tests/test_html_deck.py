"""A private HTML deck must work without links to any local or remote asset."""
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import tempfile
import unittest
from contextlib import redirect_stderr
from unittest.mock import patch

SKILL = Path(__file__).resolve().parents[1] / "plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva"
sys.path.insert(0, str(SKILL / "scripts"))
import html_deck


def example():
    art = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGMUN3diwAaYsIoOWgkAdj0AoOAz5FAAAAAASUVORK5CYII="
    slot = {"selected": 0, "options": [{"src": art, "credit": "Example"}]}
    return {
        "title": 'Fictional </script><script>alert(1)</script> & 香港',
        "brand": {"name": "Studio", "tone": "Friendly", "typography": "Serif", "imagery": "Clear",
                  "colors": ["#121212", "#FFFFFF", "#A13E25"],
                  "sources": [{"title": "Guide", "note": "Fictional"}]},
        "sections": [{"id": "sec", "title": "Places",
                      "slides": [{"id": "opener", "title": "Places", "slots": [slot]}]}],
    }


class HtmlTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.input = Path(temp.name) / "private.json"
        self.output = Path(temp.name) / "deck.html"
        self.write(example())

    def write(self, data):
        self.input.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")

    def test_portable_content_and_script_policy(self):
        html_deck.build(self.input, self.output)
        html = self.output.read_text(encoding="utf-8")
        block, script = re.findall(r"<script\b[^>]*>(.*?)</script>", html, re.S)
        self.assertEqual(json.loads(block), example())
        self.assertNotIn("<", block)
        self.assertNotIn(str(self.input.parent), html)
        self.assertLess(html.index('id="tone-opening"'), html.index('id="tone-project"'))
        self.assertLess(script.index("await model.validate(raw)"), script.index("getElementById('tone-opening').remove()"))
        self.assertNotIn("open(model.sample())", script)
        self.assertIn("await model.validate(raw)", script)
        self.assertNotIn("document.title = deck.title", script)
        self.assertIn("For PDFs and photos, paste the text", html)
        self.assertNotIn('.srt,.pdf,.jpg', html)
        self.assertIn("MIT License", html)
        self.assertIn("connect-src 'none'", html)
        self.assertIn("frame-src 'none'", html)
        self.assertNotIn("reader/frame.html", html)
        self.assertNotRegex(html, r'(?i)<(?:script|link)\b[^>]*\s(?:src|href)=')
        digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
        self.assertIn(f"script-src 'sha256-{digest}';", html)

    def test_protect_output_and_plugin(self):
        self.output.write_text("untouched", encoding="utf-8")
        with self.assertRaises(FileExistsError):
            html_deck.build(self.input, self.output)
        self.assertEqual(self.output.read_text(encoding="utf-8"), "untouched")
        for path in (self.output.with_suffix(".js"), SKILL / "studio" / "index.html"):
            with self.assertRaises(ValueError):
                html_deck.build(self.input, path)

    def test_in_memory_handoff_preserves_saved_upload(self):
        data = example()
        slot = data["sections"][0]["slides"][0]["slots"][0]
        slot.update(selected=-1, upload=slot["options"][0]["src"])
        html_deck.build_bytes(json.dumps(data).encode(), self.output)
        html = self.output.read_text(encoding="utf-8")
        block = re.search(r'<script type="application/json" id="tone-project">(.*?)</script>', html, re.S)
        self.assertEqual(json.loads(block[1]), data)

    def test_reject_non_decks_extra_fields_and_remote_media(self):
        project = example()
        option = project["sections"][0]["slides"][0]["slots"][0]["options"][0]
        option["src"] = "https://example.org/image.jpg"
        for invalid in (project, {**example(), "sections": []}, {**example(), "privateNotes": "secret"},
                        {**example(), "order": float("nan")}):
            self.write(invalid)
            with self.assertRaises(ValueError):
                html_deck.build(self.input, self.output)
            self.assertFalse(self.output.exists())
        self.input.write_text('{"title":"Private","title":"Duplicate"}', encoding="utf-8")
        with self.assertRaises(ValueError):
            html_deck.build(self.input, self.output)
        with patch.object(html_deck, "LIMIT", 10), self.assertRaises(ValueError):
            html_deck.build(self.input, self.output)

    def test_cli_omits_data_and_paths_from_errors(self):
        self.input.write_text("private-file-content", encoding="utf-8")
        log = io.StringIO()
        args = ["html_deck.py", str(self.input), str(self.output)]
        with patch.object(sys, "argv", args), redirect_stderr(log), self.assertRaises(SystemExit):
            html_deck.main()
        self.assertNotIn(str(self.input.parent), log.getvalue())
        self.assertNotIn("private-file-content", log.getvalue())


if __name__ == "__main__":
    unittest.main()
