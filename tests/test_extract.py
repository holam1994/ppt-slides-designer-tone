"""Synthetic files only. No network, private samples or external models."""
from pathlib import Path
import json
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile, ZIP_DEFLATED

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/scripts"))
import extract as ex


class ExtractTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.enterContext(patch("socket.socket", side_effect=AssertionError("unexpected network access")))

    def source(self, suffix, text=None):
        p = self.root / ("PRIVATE" + suffix)
        if text is not None:
            p.write_text(text, encoding="utf-8")
        return p

    def rows(self, name):
        raw = ex.extract(name)
        self.assertLessEqual(len(raw), 2 * ex.MIB)
        self.assertNotIn(b"PRIVATE", raw)
        self.assertNotIn(b"https://", raw)
        data = json.loads(raw.decode())
        self.assertEqual(set(data), {"format", "records", "warnings"})
        self.assertEqual(data["format"], "tone-evidence-v1")
        self.assertLessEqual(len(data["warnings"]), 50)
        self.assertTrue(1 <= len(data["records"]) <= 500)
        for warning in data["warnings"]:
            self.assertIsNone(ex.CONTROL.search(warning))
            self.assertLessEqual(len(warning), 300)
        for record in data["records"]:
            self.assertEqual(set(record), {"locator", "text"})
            self.assertTrue(0 < len(record["locator"]) <= 120)
            self.assertTrue(0 < len(record["text"].encode("utf-16-le")) <= 4000)
            self.assertEqual(record["text"], record["text"].strip())
        return [(row["locator"], row["text"]) for row in data["records"]]

    def test_long_multilingual_text_and_markdown(self):
        values = "🌊" * 2011 + "海岸"
        p = self.source(".md", "---\nauthor: PRIVATE\n---\n# Tide\n\n" + values + "\n<!--PRIVATE-->")
        rows = self.rows(p)
        self.assertEqual(rows[0], ("Paragraph 1", "# Tide"))
        self.assertEqual("".join(t for _, t in rows[1:]), values)
        self.assertIn("part 3", rows[-1][0])

    def test_csv_quoted_units_footnote(self):
        rows = self.rows(self.source(".csv", 'Item,"Cost, USD"\n"Variant, A","-1.25*"\n*Excludes tax,\n'))
        self.assertEqual(rows[1], ("Row 2", "Item | Cost, USD\nVariant, A | -1.25*"))
        self.assertIn("*Excludes tax", rows[2][1])

    def test_snapshots(self):
        rows = self.rows(self.source(".html", """
        <head><title>PRIVATE</title><style>.PRIVATE{}</style></head><body>
        <h1>Tide &amp; Shore</h1><p>Read <a href="https://example.com/">this</a>.</p>
        <div hidden><b>PRIVATE</b></div><script>PRIVATE</script>
        <span aria-hidden=true>PRIVATE</span><div style="display: none;">PRIVATE</div>
        <img src="https://example.org/" alt="PRIVATE">
        <table><tr><th>Units</th><th>Rate</th></tr><tr><td>40</td><td>5%</td></tr></table></body>"""))
        self.assertEqual(rows[0][1], "Tide & Shore\nRead this.\nUnits\tRate\n40\t5%")

    def test_timestamps_and_cue_metadata(self):
        srt = self.source(".srt", "1\n00:00:01,100 --> 00:00:02,200\nOne <b>step</b>\n")
        self.assertEqual(self.rows(srt), [("00:00:01,100 – 00:00:02,200", "One step")])
        vtt = self.source(".vtt", "WEBVTT PRIVATE\n\nNOTE PRIVATE\n\n00:01.000 --> 00:02.500 align:start\n<v PRIVATE>Two steps\n")
        self.assertEqual(self.rows(vtt), [("00:01.000 – 00:02.500", "Two steps")])

    def test_real_workbook_hidden_content_and_formula(self):
        from openpyxl import Workbook
        book = Workbook()
        page = book.active
        page.title = "PRIVATE"
        page.append(["Measure", "% of cases", "PRIVATE", "Change"])
        page.append(["A", 0.125, "PRIVATE", '=HYPERLINK("https://example.org/","PRIVATE")'])
        page["B2"].number_format = "0.0%"
        page.append(["PRIVATE"])
        page.row_dimensions[3].hidden = True
        page.column_dimensions["C"].hidden = True
        for state in ["hidden", "veryHidden"]:
            other = book.create_sheet()
            other["A1"] = "PRIVATE"
            other.sheet_state = state
        p = self.source(".xlsx")
        book.save(p)
        rows = self.rows(p)
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[1][0], "Sheet 1, Row 2")
        self.assertIn("% of cases", rows[1][1])
        self.assertIn("12.5%", rows[1][1])

    def test_real_slides_hidden_objects_and_notes(self):
        from pptx import Presentation
        from pptx.util import Inches
        deck = Presentation()
        for i in range(3):
            slide = deck.slides.add_slide(deck.slide_layouts[6])
            if i == 1:
                slide._element.set("show", "0")
            for hidden in [False, True]:
                box = slide.shapes.add_textbox(0, 0, Inches(5), Inches(1))
                box.text = "PRIVATE" if hidden or i == 1 else f"Heading {i}"
                if hidden:
                    box._element.nvSpPr.cNvPr.set("hidden", "1")
            slide.notes_slide.notes_text_frame.text = "PRIVATE"
        table = slide.shapes.add_table(2, 2, 0, 0, Inches(6), Inches(2)).table
        for row, values in enumerate((("Name", "Mass (kg)"), ("A", "2.4*"))):
            for col, value in enumerate(values):
                table.cell(row, col).text = value
        p = self.source(".pptx")
        deck.save(p)
        rows = self.rows(p)
        self.assertIn(("Slide 1", "Heading 0"), rows)
        self.assertIn(("Slide 3", "Heading 2"), rows)
        self.assertIn(("Slide 3, Table 1, Row 2", "Name | Mass (kg)\nA | 2.4*"), rows)

    def test_word_runs_tables_notes_and_hidden_content(self):
        ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
        p = self.source(".docx")
        with ZipFile(p, "w") as archive:
            archive.writestr("word/document.xml", f"""<w:document {ns}><w:body><w:p>
            <w:r><w:t>Rate 5%</w:t><w:footnoteReference w:id="1"/></w:r>
            <w:r><w:rPr><w:vanish/></w:rPr><w:t>PRIVATE</w:t></w:r>
            <w:r><w:rPr><w:rStyle w:val="hidden"/></w:rPr><w:t>PRIVATE</w:t></w:r>
            <w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>AUTHOR</w:instrText></w:r>
            <w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>PRIVATE</w:t></w:r>
            <w:r><w:fldChar w:fldCharType="end"/></w:r>
            <w:del><w:r><w:t>PRIVATE</w:t></w:r></w:del></w:p>
            <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Unit</w:t></w:r></w:p></w:tc></w:tr>
            <w:tr><w:tc><w:p><w:r><w:t>kg</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
            </w:body></w:document>""")
            archive.writestr("word/styles.xml", f"""<w:styles {ns}><w:style w:styleId="hidden">
            <w:rPr><w:vanish/></w:rPr></w:style></w:styles>""")
            archive.writestr("word/footnotes.xml", f"""<w:footnotes {ns}>
            <w:footnote w:id="1"><w:p><w:r><w:t>Forecast</w:t></w:r></w:p></w:footnote>
            <w:footnote w:id="2"><w:p><w:r><w:t>PRIVATE</w:t></w:r></w:p></w:footnote></w:footnotes>""")
            archive.writestr("docProps/core.xml", "<author>PRIVATE</author>")
        rows = self.rows(p)
        self.assertIn(("Body 1", "Rate 5%[1]"), rows)
        self.assertIn(("Footnote 1", "Forecast"), rows)
        self.assertIn(("Table at body 2, Row 2", "Unit\nkg"), rows)

    def test_pdf_visibility_and_pending_redactions(self):
        import pymupdf
        p = self.source(".pdf")
        with pymupdf.open() as doc:
            doc.set_metadata({"author": "PRIVATE"})
            doc.new_page()
            page = doc.new_page()
            page.insert_text((25, 50), "12 kg*")
            page.insert_text((25, 80), "PRIVATE", render_mode=3)
            page.insert_text((25, 90), "PRIVATE", fill_opacity=0)
            page.insert_text((25, 100), "*Estimate")
            doc.save(p)
            self.assertEqual(self.rows(p), [("Page 2", "12 kg*\n*Estimate")])
            page.add_redact_annot((20, 20, 150, 100))
            other = self.root / "redaction.pdf"
            doc.save(other)
            with self.assertRaisesRegex(ex.Refuse, "redactions"):
                ex.extract(other)

    def test_reject_unsupported_malformed_and_oversized(self):
        for suffix, content in [
                (".jpg", "image"), (".txt", "a\u202eb"), (".txt", "a\x00b"), (".txt", ""),
                (".txt", "file:" + "///hidden"), (".txt", "x:" + "/private"),
                (".txt", "a\n\n" * 501), (".txt", "水" * 800000), (".txt", "a" * (4 * ex.MIB + 1)),
                (".srt", "timestamp missing")]:
            with self.subTest(suffix=suffix, length=len(content)):
                with self.assertRaises(ex.Refuse):
                    ex.extract(self.source(suffix, content))

    def test_archive_guards(self):
        from defusedxml.common import DTDForbidden
        p = self.source(".docx")
        with ZipFile(p, "w") as archive:
            archive.writestr("word/document.xml", '<!DOCTYPE root [<!ENTITY fake "PRIVATE">]><root>&fake;</root>')
        with self.assertRaises(DTDForbidden):
            ex.extract(p)
        for name, content in [("../outside", "unsafe"), ("word/vbaProject.bin", "macro"),
                              ("word/document.xml", "a" * (8 * ex.MIB + 1))]:
            with ZipFile(p, "w", ZIP_DEFLATED) as archive:
                archive.writestr(name, content)
            with self.assertRaises(ex.Refuse):
                ex.extract(p)

    def test_new_output_only(self):
        p = self.source(".txt", "A\n\nB")
        target = self.root / "out.json"
        ex.write(p, target)
        original = target.read_bytes()
        self.assertEqual(original, ex.extract(p))
        p.write_text("changed", encoding="utf-8")
        with self.assertRaises(FileExistsError):
            ex.write(p, target)
        self.assertEqual(target.read_bytes(), original)

    def test_only_local_paths(self):
        for name in ("https://example.org/anything.txt", "file:///example/text.txt", r"\\server\share\review.json"):
            with self.assertRaises(ex.Refuse):
                ex.local(Path(name))

    def test_tsv_and_plain_text(self):
        rows = self.rows(self.source(".tsv", "Trial\tLength\nA\t2 weeks"))
        self.assertEqual(rows[-1][1], "Trial | Length\nA | 2 weeks")
        rows = self.rows(self.source(".txt", "\ufeffOne\n\nTwo"))
        self.assertEqual(rows, [("Paragraph 1", "One"), ("Paragraph 2", "Two")])


if __name__ == "__main__":
    unittest.main()
