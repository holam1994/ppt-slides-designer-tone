"""Offline packer tests. All assets, identifiers and private markers are fictional."""
import base64
import contextlib
import copy
import io
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

SKILL = Path(__file__).resolve().parents[1] / "plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva"
sys.path.insert(0, str(SKILL / "scripts"))
from pack import PlanError, main, pack

CANARY = "PRIVATE_UNIT_TEST_SENTINEL"


def nodes(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from nodes(child)
    elif isinstance(value, list):
        for child in value:
            yield from nodes(child)


def leaves(value, path=()):
    if isinstance(value, (dict, list)):
        entries = value.items() if isinstance(value, dict) else enumerate(value)
        for key, child in entries:
            yield from leaves(child, path + (key,))
    else:
        yield path


class PackTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.assets = self.root / "art"
        self.assets.mkdir()
        self.item = {"file": "art.png", "cleared": True, "credit": "Original"}
        self.slot = {"options": [self.item], "selected": 0}
        self.slide = {"id": "shore-open", "title": "海岸", "body": "觀察潮水。", "slots": [self.slot]}
        self.scene = {"slideId": "shore-open", "role": "Opening", "title": "潮水", "body": "Observe", "seconds": 3}
        self.part = {"id": "shore", "title": "海岸", "slides": [self.slide], "motion": "noir",
                     "storyMode": "pitch", "storyboard": [self.scene]}
        self.brand = {
            "name": "Shore Lab", "heading": "Georgia", "paragraph": "Arial", "headline": "Follow the tide",
            "tone": "Calm", "typography": "Serif headings", "imagery": "Shoreline",
            "colors": ["#005566", "#FFFFFF", "#CC8833"],
            "logos": [{"label": "Mark", "use": "Opening", "file": "mark.png", "cleared": True}],
            "examples": [{**self.item, "source": "https://example.com/media/sand.jpg"}],
            "sources": [{"title": "Guide", "url": "https://example.com/press/", "note": "Original brief"}],
        }
        self.plan = {"brand": self.brand, "title": "The shoreline", "sections": [self.part],
                     "orders": [["shore"]], "order": 0}
        exif = Image.Exif()
        exif[315] = CANARY
        Image.new("RGB", (100, 125), "#776644").save(self.assets / "art.png", exif=exif)
        logo = Image.new("RGBA", (3, 2), (99, 55, 33, 0))
        logo.putpixel((1, 1), (4, 15, 100, 164))
        logo.save(self.assets / "mark.png", exif=exif)

    def build(self, plan=None):
        logs = io.StringIO()
        with contextlib.redirect_stderr(logs):
            result = pack(self.plan if plan is None else plan, self.assets)
        self.assertNotIn(CANARY, logs.getvalue())
        return result

    def test_focus_is_a_label_and_requires_real_row(self):
        self.plan['strategy'] = {'who':'Operations team','audience':'approval','goal':'Where is the highest cost?'}
        x = {'kind':'table','basis':'Observed','source':'April 2026','unit':'HKD','title':'Cost',
             'focus':'West','annotation':'50 HKD below East',
             'rows':[{'label':'East','value':150},{'label':'West','value':100}]}
        self.part['slides'].append({**self.slide,'id':'cost','exhibit':x})
        project=self.build()
        self.assertEqual('Operations team',project['strategy']['who'])
        self.assertEqual(x,project['sections'][0]['slides'][1]['exhibit'])
        x['focus']='North'
        with self.assertRaises(PlanError):
            self.build()
        x.update(focus='West',whole=True,unit='%')
        with self.assertRaises(PlanError):
            self.build()

    def test_long_table_on_either_side_requires_a_real_target(self):
        x = {'kind': 'table', 'basis': 'Observed', 'title': 'Visitors', 'source': 'April 2026',
             'unit': 'people', 'rows': [{'label': f'Bay {i}', 'value': i} for i in range(100)]}
        page = {**self.slide, 'id': 'two', 'exhibit': x, 'slots': [self.slot, self.slot]}
        self.part['slides'].append(page)
        for slot in [0, 1]:
            x['slot'] = slot
            self.assertEqual(x, self.build()['sections'][0]['slides'][1]['exhibit'])
        for slot in [2, -1, True, '0', 1.5]:
            x['slot'] = slot
            with self.assertRaises(PlanError):
                self.build()
        page['slots'] = [self.slot]
        x['slot'] = 1
        with self.assertRaises(PlanError):
            self.build()
        x['slot'] = 0
        x['rows'].append({'label': 'Extra', 'value': 1})
        with self.assertRaises(PlanError):
            self.build()

    def test_editable_visual_and_strategy(self):
        self.plan['strategy'] = {'audience': 'approval', 'goal': 'Choose a walk', 'secret': CANARY}
        x = {'kind': 'bars', 'basis': 'Target', 'source': 'April log', 'unit': 'people',
             'title': 'Bookings', 'rows': [{'label': 'Inlet', 'value': 17, 'hidden': CANARY},
                                            {'label': 'Hill', 'value': 25}]}
        slide = {**self.slide, 'id': 'details', 'exhibit': x}
        self.part['slides'].append(slide)
        built = self.build()
        self.assertNotIn(CANARY, json.dumps(built))
        self.assertEqual('Target', built['sections'][0]['slides'][1]['exhibit']['basis'])
        self.assertEqual('approval', built['strategy']['audience'])
        for invalid in [-1, 1.123, True, '19', float("inf"), float("nan")]:
            x['rows'][0]['value'] = invalid
            with self.assertRaises(PlanError):
                self.build()
        x.update(kind='steps', rows=[{'label': 'Book', 'value': 'Pick a route'},
                                     {'label': 'Go', 'value': 'Meet at the dock'}])
        self.assertEqual('', self.build()['sections'][0]['slides'][1]['exhibit']['unit'])
        self.slide['exhibit'] = x
        with self.assertRaises(PlanError):
            self.build()

    def test_pack_strips_metadata_and_preserves_logo_transparency(self):
        original = copy.deepcopy(self.plan)
        project = self.build()
        self.assertEqual(original, self.plan)
        option = project["sections"][0]["slides"][0]["slots"][0]["options"][0]
        self.assertEqual(set(option), {"credit", "src"})
        for item in [option, *project["brand"]["logos"], *project["brand"]["examples"]]:
            data = base64.b64decode(item["src"].split(",")[1], validate=True)
            self.assertNotIn(CANARY.encode(), data)
            with Image.open(io.BytesIO(data)) as image:
                if "label" in item:
                    self.assertEqual(image.format, "PNG")
                    self.assertEqual(image.getpixel((1, 1)), (4, 15, 100, 164))
                    self.assertEqual(image.getpixel((0, 0)), (0, 0, 0, 0))
                else:
                    self.assertEqual((image.format, image.size), ("JPEG", (100, 125)))

    def test_unknown_fields_are_omitted_at_every_object_depth(self):
        expected = self.build()
        records = list(nodes(self.plan))
        for i, obj in enumerate(records):
            obj["private-" + CANARY] = {"comments": [CANARY, {"token": CANARY}]}
            obj["__proto__"] = {"tag": CANARY}
            obj["debug"] = CANARY + str(i)
        actual = self.build()
        self.assertEqual(expected, actual)
        for token in [CANARY, "art.png", "mark.png", '"file"', '"cleared"', '"upload"']:
            self.assertNotIn(token, json.dumps(actual))
        self.assertIsNot(actual["orders"][0], self.plan["orders"][0])
        self.assertIsNot(actual["brand"]["colors"], self.brand["colors"])

    def test_objects_or_arrays_cannot_hide_in_any_scalar(self):
        for path in leaves(self.plan):
            for poison in ({"secret": CANARY}, [CANARY]):
                with self.subTest(path=path, kind=type(poison).__name__):
                    raw = copy.deepcopy(self.plan)
                    parent = raw
                    for key in path[:-1]:
                        parent = parent[key]
                    parent[path[-1]] = poison
                    with self.assertRaises(PlanError) as error:
                        self.build(raw)
                    self.assertNotIn(CANARY, str(error.exception))

    def test_injected_items_and_wrong_container_shapes_are_rejected(self):
        for array in (self.plan["sections"], self.plan["orders"], self.plan["orders"][0],
                      self.brand["colors"], self.brand["sources"], self.brand["logos"], self.brand["examples"],
                      self.part["slides"], self.part["storyboard"], self.slide["slots"], self.slot["options"]):
            array.append({"debug": CANARY})
            with self.assertRaises(PlanError):
                self.build()
            array.pop()
        for field in ("sources", "colors", "logos", "examples"):
            with self.subTest(field=field), self.assertRaises(PlanError):
                self.build({**self.plan, "brand": {**self.brand, field: {CANARY: []}}})

    def test_preserves_source_linked_storyboard_and_reordered_multi_slot_deck(self):
        other = copy.deepcopy(self.part)
        other["id"] = "reef"
        other["slides"][0]["id"] = "reef-open"
        other["storyboard"][0]["slideId"] = "reef-open"
        other["motion"] = None
        self.plan.update(sections=[self.part, other], orders=[["shore", "reef"], ["reef", "shore"]], order=1)
        self.part["slides"].append({"id": "study", "title": "Second visit", "slots": [
            {"options": [copy.deepcopy(self.item), {**self.item, "credit": "Alternate"}], "selected": 1},
            copy.deepcopy(self.slot)]})
        project = self.build()
        self.assertEqual(project["orders"], self.plan["orders"])
        self.assertEqual(project["order"], 1)
        part = project["sections"][0]
        self.assertEqual((part["motion"], part["storyMode"]), ("noir", "pitch"))
        self.assertEqual(part["storyboard"], [self.scene])
        self.assertEqual(part["slides"][0]["body"], self.slide["body"])
        self.assertEqual([s["selected"] for s in part["slides"][1]["slots"]], [1, 0])
        self.scene["slideId"] = "reef-open"
        with self.assertRaises(PlanError):
            self.build()

    def test_content_background_is_independent_and_uses_cleared_image_rules(self):
        bg = {"selected": 1, "options": [self.item, {**self.item, "credit": "Dawn", "draft": CANARY}]}
        content = {"id": "study", "title": "Morning tide", "slots": [self.slot], "background": bg}
        self.part["slides"].append(content)
        for layout in ("auto", "feature", "evidence", "comparison", "statement"):
            content["layout"] = layout
            result = self.build()["sections"][0]["slides"][1]
            self.assertEqual(result["layout"], layout)
            self.assertEqual(result["slots"][0]["selected"], 0)
            self.assertEqual(result["background"]["selected"], 1)
            choice = result["background"]["options"][1]
            self.assertEqual(choice["credit"], "Dawn")
            self.assertEqual(set(choice), {"credit", "src"})
            self.assertNotIn(CANARY.encode(), base64.b64decode(choice["src"].split(",")[1]))
            self.assertNotIn(CANARY, json.dumps(result))
        for bad in (None, [], "other", True):
            content["layout"] = bad
            with self.assertRaises(PlanError):
                self.build()
        del content["layout"]
        for bad in (None, {}, [], {"selected": 1}, {**bg, "selected": 2}, {**bg, "selected": True},
                    {**bg, "upload": CANARY}, {"options": [{**self.item, "cleared": False}]},
                    {"options": [{**self.item, "source": "file:///demo"}]},
                    {"options": [{**self.item, "src": CANARY}]}):
            content["background"] = bad
            with self.assertRaises(PlanError):
                self.build()
        del content["background"]
        legacy = self.build()["sections"][0]["slides"][1]
        self.assertNotIn("background", legacy)
        self.assertNotIn("layout", legacy)
        for key, value in (("layout", "feature"), ("background", bg)):
            self.slide[key] = value
            with self.assertRaises(PlanError):
                self.build()
            del self.slide[key]

    def test_brand_only_and_documented_example(self):
        project = self.build({"brand": self.brand, "title": "A sheet"})
        self.assertNotIn("sections", project)
        self.assertEqual(project["brand"]["sources"], self.brand["sources"])
        guide = (SKILL / "references/project.md").read_text(encoding="utf-8")
        example, content = [json.loads(block) for block in re.findall(r'```json\s+(.*?)\s+```', guide, re.S)[:2]]
        example["sections"][0]["slides"].append(content)
        for item in nodes(example):
            if "file" in item:
                self.assertRegex(item["file"], r"^[a-z-]+\.(png|jpg)$")
                Image.new("RGB", (20, 20), "#776644").save(self.assets / item["file"])
        opener, detail = self.build(example)["sections"][0]["slides"]
        self.assertEqual(len(opener["slots"][0]["options"]), 3)
        self.assertEqual(len(detail["background"]["options"]), 3)
        self.assertEqual(detail["background"]["selected"], 1)
        self.assertEqual(detail["layout"], "evidence")

    def test_rejects_private_or_ambiguous_citations_everywhere(self):
        invalid = (
            "file:///some/folder", "C:" + r"\Users\Somebody\image.png", r"\\host\art", "/" + "Users/name/doc",
            "http://example.com/", "https://127.0.0.1/", "https://[::1]/", "https://10.0.0.3/",
            "https://localhost/", "https://host.local/", "https://host.internal/", "https://host.home/",
            "https://host.lan/", "https://host.onion/", "https://" + "admin:pass@example.com/",
            "https://example.com:444/", "https://example.com?a=b", "https://example.com#x",
            "https://example.com/../x", "https://example.com/%2E%2E/x", "https://example.com/.hidden",
            "https://example.com/account/notes", "https://example.com/Users/name", "https://example.com//host",
            "https://example.com\\@example.org/", "https://example.com/a\nb", "data:image/png;base64,YQ==",
        )
        for obj, key in [(self.brand["sources"][0], "url"), (self.brand["examples"][0], "source"),
                         (self.item, "source")]:
            for url in invalid:
                with self.subTest(url=url, key=key), self.assertRaises(PlanError):
                    obj[key] = url
                    self.build()
            obj[key] = ""
        self.item["source"] = "https://WWW.Example.com:443/files/asset-1.png"
        option = self.build()["sections"][0]["slides"][0]["slots"][0]["options"][0]
        self.assertEqual(option["source"], "https://www.example.com/files/asset-1.png")

    def test_no_uploaded_or_preembedded_plan_images(self):
        self.slot["upload"] = None
        self.build()
        for obj, key in [(self.slot, "upload"), (self.item, "src"),
                         (self.brand["logos"][0], "src"), (self.brand["examples"][0], "src")]:
            obj[key] = "data:image/png;base64," + CANARY
            with self.assertRaises(PlanError):
                self.build()
            del obj[key]
        self.slot["selected"] = -1
        with self.assertRaises(PlanError):
            self.build()

    def test_denies_unknown_rights(self):
        for invalid in (False, 1, None, "true"):
            self.item["cleared"] = invalid
            with self.assertRaises(PlanError):
                self.build()

    def test_denies_paths(self):
        for file in ["../out.png", "other/art.png", "https://example.com/art.png", "art.svg", ".env", r"..\art.jpg"]:
            self.item["file"] = file
            with self.assertRaises(PlanError):
                self.build()

    def test_invalid_indices_durations_ids_and_copy(self):
        for obj, key, bad in (
            (self.plan, "order", True), (self.plan, "order", 1), (self.plan, "orders", [["unknown"]]),
            (self.slot, "selected", False), (self.slot, "selected", 1),
            (self.part, "motion", "unknown"), (self.part, "storyMode", "unknown"),
            (self.scene, "seconds", 1), (self.scene, "seconds", 16), (self.scene, "seconds", 2.5),
            (self.scene, "role", "unknown"), (self.scene, "title", "A\u202eB"),
            (self.slide, "title", "Different"), (self.slide, "body", "😀" * 181),
            (self.slide, "id", "../slide"), (self.brand, "colors", ["#fff", "#EEE", "#345"]),
        ):
            with self.subTest(field=key, value=bad):
                old = obj[key]
                obj[key] = bad
                with self.assertRaises(PlanError):
                    self.build()
                obj[key] = old

    def test_primary_output_is_standalone_private_html(self):
        plan = self.root / "plan.json"
        self.plan["title"] = "My spring review"
        plan.write_text(json.dumps(self.plan), encoding="utf-8")
        out = self.root / "Review.html"
        with patch.object(sys, "argv", ["pack.py", str(plan), str(self.assets), str(out)]), \
                contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            main()
            page = out.read_text(encoding="utf-8")
            self.assertIn('id="tone-project"', page)
            self.assertIn("My spring review", page)
            self.assertNotIn('src="studio.js"', page)
            for option in ("pptx", "google-slides", "canva"):
                self.assertIn('id="' + option + '"', page)
            self.assertEqual(list(self.root.glob("*.json")), [plan])
            with self.assertRaises(SystemExit):
                main()
            self.assertEqual(out.read_text(encoding="utf-8"), page)

    def test_cli_errors_do_not_disclose_input_or_overwrite(self):
        infile = self.root / (CANARY + ".json")
        outfile = self.root / ("out-" + CANARY + ".json")
        logs = io.StringIO()
        with patch.object(sys, "argv", ["pack.py", str(infile), str(self.assets), str(outfile)]), \
                contextlib.redirect_stderr(logs):
            with self.assertRaises(SystemExit):
                main()
            self.item["source"] = "file:///" + CANARY
            infile.write_text(json.dumps(self.plan), encoding="utf-8")
            with self.assertRaises(SystemExit):
                main()
            self.assertFalse(outfile.exists())
            del self.item["source"]
            infile.write_text(json.dumps(self.plan), encoding="utf-8")
            main()
            self.assertEqual(json.loads(outfile.read_text(encoding="utf-8")), self.build())
            outfile.write_text("Keep this output", encoding="utf-8")
            with self.assertRaises(SystemExit):
                main()
        self.assertNotIn(CANARY, logs.getvalue())
        self.assertEqual(outfile.read_text(encoding="utf-8"), "Keep this output")


if __name__ == "__main__":
    unittest.main()
