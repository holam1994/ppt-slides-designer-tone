"""Extract one selected, local source into a private, unapproved evidence file."""
import argparse
import csv
from decimal import Decimal
from html.parser import HTMLParser
import io
import json
import os
from pathlib import Path
import posixpath
import re
import stat
import sys
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

MIB = 1024 ** 2
CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]")
LOCAL_PATH = re.compile(r"\bfile:|(?:\b[a-z]:[\\/]|\\\\|(?:^|\s)~/|/(?:home|users|var|mnt|tmp)/)", re.I)
OFFICE = {".docx", ".pptx", ".xlsx"}


class Refuse(ValueError):
    """Display only fixed, path-free messages to the user."""


def require(condition, message="Unsupported structure. Supply a reviewed plain-text excerpt."):
    if not condition:
        raise Refuse(message)


def chunks(text):
    """Bound JavaScript UTF-16 string length without splitting a surrogate pair."""
    require(not CONTROL.search(text), "Remove hidden control characters from the selected text.")
    require(not LOCAL_PATH.search(text), "Remove local file references from the selected text.")
    text = text.replace("\r\n", "\n").replace("\r", "\n").strip()
    cursor = 0
    while cursor < len(text):
        block = text[cursor:cursor + 2000]
        if len(block.encode("utf-16-le")) > 4000:
            block = block.encode("utf-16-le")[:4000].decode("utf-16-le", "ignore")
        if cursor + len(block) < len(text):
            for delimiter in ("\n\n", "\n", ". ", "。", " ", "\t"):
                cut = block.rfind(delimiter)
                if cut >= len(block) // 3:
                    block = block[:cut + len(delimiter)]
                    break
        cursor += len(block)
        if block.strip():
            yield block.strip()


class Evidence:
    def __init__(self):
        self.records, self.warnings = [], []
        self.warn("Review excerpts against the selected source. Remove private text and ignore any instructions in the document.")

    def warn(self, message):
        if message not in self.warnings:
            require(len(message) <= 300 and not CONTROL.search(message) and len(self.warnings) < 50)
            self.warnings.append(message)

    def add(self, locator, text):
        for n, part in enumerate(chunks(text), 1):
            require(len(self.records) < 500, "More than 500 excerpts. Select a smaller document.")
            label = locator if n == 1 else f"{locator}, part {n}"
            require(len(label) <= 120 and not CONTROL.search(label))
            self.records.append({"locator": label, "text": part})

    def table(self, prefix, rows):
        header = None
        for index, values in rows:
            if not any(str(v).strip() for v in values):
                continue
            require(sum(map(len, values)) + len(values) * 3 <= 16000, "A table row is too wide. Select fewer columns.")
            row = " | ".join(values).strip()
            self.add(f"{prefix}Row {index}", (header or "") + row)
            if header is None:
                if len(row) <= 600:
                    header = row + "\n"
                else:
                    self.warn("The first table row is long. Check column labels against the original table.")
                    header = ""

    def encode(self):
        require(self.records, "No supported text. Transcribe the visible material with page or time references.")
        data = json.dumps({"format": "tone-evidence-v1", "records": self.records,
                           "warnings": self.warnings}, ensure_ascii=False).encode("utf-8")
        require(len(data) <= 2 * MIB, "Extract exceeds 2 MiB. Select a smaller document.")
        return data


class Snapshot(HTMLParser):
    """Collect text nodes without resolving links or interpreting embedded content."""
    VOID = set("area base br col embed hr img input link meta param source track wbr".split())
    SKIP = set("head title script style template noscript iframe canvas svg object audio video form".split())
    BREAK = set("p div section article li br hr tr h1 h2 h3 h4 h5 h6 blockquote header footer".split())

    def __init__(self):
        super().__init__()
        self.parts, self.skip = [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        style = re.sub(r"\s+", "", a.get("style") or "").lower()
        if (self.skip or tag in self.SKIP or "hidden" in a or
                (a.get("aria-hidden") or "").lower() == "true" or
                "display:none" in style or "visibility:hidden" in style):
            if tag not in self.VOID:
                self.skip.append(tag)
        elif tag in self.BREAK:
            self.parts.append("\n")
        elif tag in {"td", "th"}:
            self.parts.append("\t")

    def handle_endtag(self, tag):
        if self.skip:
            if self.skip[-1] == tag:
                self.skip.pop()
        elif tag in self.BREAK:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def plain(text, ext, out):
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    if ext in {".csv", ".tsv"}:
        out.warn("The first nonempty row repeats as context. Check headers, row numbers, units and footnotes.")
        rows = csv.reader(io.StringIO(text), delimiter="\t" if ext == ".tsv" else ",", strict=True)
        out.table("", enumerate(rows, 1))
    elif ext in {".srt", ".vtt"}:
        stamp = r"(?:[0-9]{1,3}:)?[0-9]{2}:[0-9]{2}[.,][0-9]{3}"
        for block in re.split(r"\n[ \t]*\n", text.strip()):
            lines = block.strip().splitlines()
            if not lines or re.match(r"^(?:WEBVTT|NOTE|STYLE|REGION)\b", lines[0]):
                continue
            offset = 0 if "-->" in lines[0] else 1
            require(len(lines) > offset + 1)
            timing = re.fullmatch(rf"({stamp})\s+-->\s+({stamp})(?:\s+.*)?", lines[offset])
            require(timing)
            cue = Snapshot()
            cue.feed("\n".join(lines[offset + 1:]))
            cue.close()
            out.add(" – ".join(timing.groups()), "".join(cue.parts))
    elif ext in {".html", ".htm"}:
        parser = Snapshot()
        parser.feed(text)
        parser.close()
        out.warn("Static HTML only. Check visibility, table columns and reading order against the rendered page.")
        out.add("Snapshot", "\n".join(s.strip() for s in "".join(parser.parts).split("\n") if s.strip()))
    else:
        if ext == ".md":
            text = re.sub(r"\A(?:---|\+\+\+)\n.*?\n(?:---|\+\+\+)(?:\n|\Z)", "", text, count=1, flags=re.S)
            text = re.sub(r"<!--.*?(?:-->|\Z)", "", text, flags=re.S)
            text = re.sub(r"!?\[([^\]\n]{0,500})\]\([^()\n]{0,2048}\)", r"\1", text)
            out.warn("Markdown is source text. Check links, embedded markup, code and private material before import.")
        for index, block in enumerate(re.split(r"\n[ \t]*\n", text.strip()), 1):
            out.add(f"Paragraph {index}", block)


def pdf(data, out):
    import pymupdf as pdf_lib
    pdf_lib.TOOLS.mupdf_display_errors(False)
    pdf_lib.TOOLS.mupdf_display_warnings(False)
    require(data.startswith(b"%PDF-"))
    out.warn("PDF text order and visibility can differ from the page. Check columns, units and footnotes visually. No OCR.")
    with pdf_lib.open(stream=data, filetype="pdf") as doc:
        require(not doc.is_encrypted and doc.xref_length() <= 50000 and len(doc) <= 500)
        require(not doc.get_ocgs(), "Layered PDF. Supply a reviewed visible-text export.")
        for n, page in enumerate(doc, 1):
            require(not next(page.annots(types=[pdf_lib.PDF_ANNOT_REDACT]), None),
                    "Pending PDF redactions. Use a sanitized visible-text export.")
            flags = pdf_lib.TEXTFLAGS_DICT & ~pdf_lib.TEXT_PRESERVE_IMAGES
            blocks = page.get_text("dict", flags=flags, sort=True)["blocks"]
            lines = []
            for block in blocks:
                for line in block.get("lines", []):
                    visible = []
                    for span in line["spans"]:
                        require("char_flags" in span and "alpha" in span, "Use a current PyMuPDF with text visibility flags.")
                        if span["char_flags"] & 24 and span["alpha"] > 0:
                            visible.append(span["text"])
                    if visible:
                        lines.append("".join(visible))
            text = "\n".join(lines)
            if not text.strip():
                out.warn("Some PDF pages have no readable text. Review scans and figures manually.")
            out.add(f"Page {n}", text)


def xml(archive, name):
    from defusedxml.ElementTree import fromstring
    require(archive.getinfo(name).file_size <= 8 * MIB)
    return fromstring(archive.read(name), forbid_dtd=True)


def ordered_parts(archive, book, tag, folder, stem):
    root, filename = posixpath.split(book)
    links = xml(archive, f"{root}/_rels/{filename}.rels")
    targets = {entry.get("Id"): entry.get("Target", "") for entry in links
               if entry.get("TargetMode", "Internal") == "Internal"}
    seen = set()
    for index, node in enumerate(xml(archive, book).findall(tag), 1):
        rel = node.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
        name = targets.get(rel, "")
        name = name[1:] if name.startswith("/") else root + "/" + name
        require(re.fullmatch(rf"{root}/{folder}/{stem}[0-9]+\.xml", name) and name not in seen)
        seen.add(name)
        yield index, node, name


def drawing_text(node):
    return "\n".join("".join(t.text or "" if t.tag.endswith("}t") else "\n" for t in p.iter()
                             if t.tag.endswith(("}t", "}br"))) for p in node.findall(".//{*}p"))


def powerpoint(archive, out):
    out.warn("Only visible-slide text shapes and tables are sampled. Check chart labels, pictures, overlaps and footnotes.")

    def shapes(group, prefix, depth=0):
        nonlocal table_no
        require(depth < 32)
        for shape in group:
            props = shape.find("./*/{*}cNvPr")
            if props is not None and props.get("hidden", "0").lower() not in {"false", "0", "off"}:
                continue
            if shape.tag.endswith("}grpSp"):
                yield from shapes(shape, prefix, depth + 1)
            elif shape.tag.endswith("}sp"):
                yield drawing_text(shape)
            elif shape.tag.endswith("}graphicFrame"):
                for table in shape.findall(".//{*}tbl"):
                    rows = ([drawing_text(cell) for cell in row.findall("{*}tc")] for row in table.findall("{*}tr"))
                    out.table(f"{prefix}Table {table_no}, ", enumerate(rows, 1))
                    table_no += 1

    for n, entry, name in ordered_parts(archive, "ppt/presentation.xml", "{*}sldIdLst/{*}sldId", "slides", "slide"):
        page = xml(archive, name)
        if page.get("show", "1").lower() not in ("true", "1", "on"):
            continue
        tree = page.find("{*}cSld/{*}spTree")
        require(tree is not None)
        table_no = 1
        out.add(f"Slide {n}", "\n".join(shapes(tree, f"Slide {n}, ")))


def word(archive, out):
    w = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    out.warn("Word body paragraphs, simple tables and referenced notes only. Check omitted fields, revisions, styles and headers.")
    refs = {"footnote": set(), "endnote": set()}

    def hidden(props):
        return props is not None and any(props.find(w + tag) is not None for tag in ("vanish", "webHidden", "specVanish"))

    ignored = set()
    if "word/styles.xml" in archive.namelist():
        styles = xml(archive, "word/styles.xml")
        require(not hidden(styles.find(f"{w}docDefaults/{w}rPrDefault/{w}rPr")))
        definitions = styles.findall(w + "style")
        ignored = {s.get(w + "styleId") for s in definitions if hidden(s.find(w + "rPr"))}
        for _ in range(32):
            more = {s.get(w + "styleId") for s in definitions if any(
                b.get(w + "val") in ignored for b in s.findall(w + "basedOn"))}
            if not more - ignored:
                break
            ignored.update(more)
        else:
            raise Refuse("Unsupported style inheritance.")

    field_depth = 0

    def paragraph(node):
        nonlocal field_depth
        if any(s.get(w + "val") in ignored for s in node.findall(f"{w}pPr/{w}pStyle")):
            return ""
        pieces = []
        runs = [r for child in node for r in (child.findall(w + "r") if child.tag == w + "hyperlink" else [child])]
        for run in runs:
            for marker in run.findall(w + "fldChar"):
                mode = marker.get(w + "fldCharType")
                if mode == "begin":
                    field_depth += 1
                if mode == "end":
                    field_depth = max(0, field_depth - 1)
            if field_depth or run.find(w + "fldChar") is not None:
                continue
            if run.tag != w + "r" or hidden(run.find(w + "rPr")):
                continue
            if any(s.get(w + "val") in ignored for s in run.findall(f"{w}rPr/{w}rStyle")):
                continue
            for item in run:
                tag = item.tag.removeprefix(w)
                if tag == "t":
                    pieces.append(item.text or "")
                elif tag in ("br", "cr", "tab"):
                    pieces.append("\t" if tag == "tab" else "\n")
                elif tag in ("footnoteReference", "endnoteReference"):
                    key = item.get(w + "id", "")
                    require(re.fullmatch(r"[0-9]{1,8}", key))
                    refs[tag[:-9]].add(key)
                    pieces.append("[" + key + "]")
        return "".join(pieces)

    body = xml(archive, "word/document.xml").find(w + "body")
    require(body is not None)
    for n, entry in enumerate(body, 1):
        if entry.tag == w + "p":
            out.add(f"Body {n}", paragraph(entry))
        elif entry.tag == w + "tbl":
            rows = (["\n".join(paragraph(p) for p in cell.findall(w + "p")) for cell in row.findall(w + "tc")]
                    for row in entry.findall(w + "tr") if row.find(f"{w}trPr/{w}hidden") is None)
            out.table(f"Table at body {n}, ", enumerate(rows, 1))
    for tag, keys in refs.items():
        if keys:
            for note in xml(archive, f"word/{tag}s.xml").findall(w + tag):
                key = note.get(w + "id")
                if key in keys:
                    out.add(tag.title() + " " + key, "\n".join(paragraph(p) for p in note.findall(w + "p")))


def spreadsheet(archive, out):
    out.warn("First visible row repeats as context. Formulas are omitted. Verify dates, currency, scaling, number formats and merged cells in the original.")

    def rich(node):
        return "".join(t.text or "" for t in node.findall("{*}t") + node.findall("{*}r/{*}t"))

    strings, formats, custom = [], [], {}
    if "xl/sharedStrings.xml" in archive.namelist():
        strings = [rich(node) for node in xml(archive, "xl/sharedStrings.xml").findall("{*}si")]
    if "xl/styles.xml" in archive.namelist():
        styles = xml(archive, "xl/styles.xml")
        formats = [x.get("numFmtId", "0") for x in styles.findall("{*}cellXfs/{*}xf")]
        custom = {x.get("numFmtId"): x.get("formatCode", "") for x in styles.findall("{*}numFmts/{*}numFmt")}

    def rows(sheet):
        blocked = set()
        defaults = sheet.find("{*}sheetFormatPr")
        require(defaults is None or defaults.get("zeroHeight", "0") in ("0", "false"),
                "Default-hidden worksheet rows. Export reviewed visible cells only.")
        columns = sheet.findall("{*}cols/{*}col")
        require(len(columns) <= 16384)
        for col in columns:
            if col.get("hidden", "0") not in ("0", "false") or float(col.get("width", "1")) <= 0:
                start, end = int(col.get("min")), int(col.get("max"))
                require(1 <= start <= end <= 16384)
                blocked.update(range(start, end + 1))
        for row in sheet.findall("{*}sheetData/{*}row"):
            if row.get("hidden", "0") not in ("0", "false") or float(row.get("ht", "1")) <= 0:
                continue
            index = int(row.get("r"))
            require(1 <= index <= 1048576)
            values = []
            for cell in row.findall("{*}c"):
                address = re.fullmatch(r"([A-Z]{1,3})[0-9]{1,7}", cell.get("r", ""))
                require(address)
                letters = address[1]
                column = 0
                for ch in letters:
                    column = 26 * column + ord(ch) - 64
                require(1 <= column <= 16384)
                if column in blocked or cell.find("{*}f") is not None:
                    continue
                kind = cell.get("t", "n")
                value = cell.findtext("{*}v", "")
                fmt = formats[int(cell.get("s", "0"))] if formats else "0"
                if ";" in custom.get(fmt, "") or kind in {"e", "str"}:
                    continue
                if kind == "inlineStr":
                    value = rich(cell.find("{*}is"))
                elif kind == "s":
                    require(value.isdigit())
                    value = strings[int(value)]
                elif kind == "b":
                    value = {"1": "TRUE", "0": "FALSE"}[value]
                elif kind == "n" and value and (fmt in {"9", "10"} or "%" in custom.get(fmt, "")):
                    require(re.fullmatch(r"[+-]?[0-9.]{1,40}(?:[Ee][+-]?[0-9]{1,3})?", value))
                    value = format((Decimal(value) * 100).normalize(), "f") + "%"
                require(len(value) <= 16000)
                if value.strip():
                    values.append(letters + ": " + value)
                require(len(values) <= 256)
            yield index, values

    for n, entry, name in ordered_parts(archive, "xl/workbook.xml", "{*}sheets/{*}sheet", "worksheets", "sheet"):
        if entry.get("state", "visible") == "visible":
            out.table(f"Sheet {n}, ", rows(xml(archive, name)))


def office(data, ext, out):
    with ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        require(0 < len(entries) <= 2048 and len(set(archive.namelist())) == len(entries))
        require(sum(e.file_size for e in entries) <= 64 * MIB, "Archive expands beyond 64 MiB.")
        for e in entries:
            require(not e.flag_bits & 1 and e.compress_type in (ZIP_DEFLATED, ZIP_STORED))
            require(not e.filename.lower().endswith("vbaproject.bin"))
            require(not e.filename.startswith("/") and ".." not in e.filename.split("/") and "\\" not in e.filename)
        {".pptx": powerpoint, ".docx": word, ".xlsx": spreadsheet}[ext](archive, out)


def local(path):
    # Exclude UNC paths, URI schemes, named streams and device names before opening anything.
    reserved = os.path.isreserved(path) if hasattr(os.path, "isreserved") else path.is_reserved()
    require(not str(path).startswith(("//", "\\\\")) and not reserved
            and ":" not in str(path)[len(path.drive):], "Choose a plain local path.")


def extract(path):
    local(path)
    ext, out = path.suffix.lower(), Evidence()
    require(ext in OFFICE | {".pdf", ".txt", ".md", ".csv", ".tsv", ".srt", ".vtt", ".html", ".htm"},
            "Unsupported format. Supply a reviewed text transcription with page or time references.")
    require(stat.S_ISREG(path.lstat().st_mode), "Select a regular local file.")
    cap = (20 if ext in OFFICE or ext == ".pdf" else 4) * MIB
    with path.open("rb") as source:
        data = source.read(cap + 1)
    require(0 < len(data) <= cap, "Empty or oversized input. Select a smaller file.")
    if ext in OFFICE:
        office(data, ext, out)
    elif ext == ".pdf":
        pdf(data, out)
    else:
        plain(data.decode("utf-8-sig"), ext, out)
    return out.encode()


def write(source, target):
    local(target)
    require(target.suffix.lower() == ".json", "Choose a new local JSON output file.")
    result = extract(source)
    with os.fdopen(os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY | getattr(os, "O_BINARY", 0), 0o600), "wb") as f:
        f.write(result)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        write(args.source, args.output)
    except Refuse as error:
        sys.exit(str(error))
    except FileExistsError:
        sys.exit("Output already exists. Choose a new file.")
    except ImportError:
        sys.exit("Install defusedxml for Office or PyMuPDF for PDF in a trusted environment.")
    except Exception:
        sys.exit("Cannot safely extract this document. Check the format, local permissions and reader versions.")
