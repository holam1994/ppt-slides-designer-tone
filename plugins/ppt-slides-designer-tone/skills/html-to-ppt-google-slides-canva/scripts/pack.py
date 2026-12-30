"""Turn an authored plan and a dedicated folder of cleared images into a private interactive HTML deck or Studio JSON."""
import argparse
import base64
import io
import json
import math
import unicodedata
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

LIMIT = 80 * 1024 * 1024
LABEL = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
CITATION = re.compile(
    rf"https://((?:{LABEL}\.)+[a-z]{{2,63}})(?::443)?(/[a-z0-9._~/-]*)?", re.ASCII | re.I
)
PRIVATE_SUFFIX = (
    ".localhost", ".internal", ".local", ".home", ".lan", ".onion", ".arpa",
    ".localdomain", ".intranet", ".corp", ".private", ".test", ".invalid", ".example",
)
PRIVATE_PATH = re.compile(
    r"/(?:users|home|private|root|etc|var|tmp|mnt|volumes|admin|account|auth|login|"
    r"dashboard|token|reset-password|sign[-_]?in|api|checkout|cart|unsubscribe)\b", re.I
)
ROLES = ("Opening", "Context", "Step", "Evidence", "Outcome", "Takeaway")
LAYOUTS = ("auto", "feature", "evidence", "comparison", "statement")


class PlanError(ValueError):
    """Only fixed validation messages are safe to print."""


def record(value):
    if type(value) is not dict:
        raise PlanError("Expected a JSON object")
    return value


def items(value, minimum, maximum):
    if type(value) is not list or not minimum <= len(value) <= maximum:
        raise PlanError(f"Expected an array with {minimum} to {maximum} entries")
    return value


def number(value, minimum, maximum):
    # JSON true and false are not valid indices or scene durations.
    if type(value) is not int or not minimum <= value <= maximum:
        raise PlanError(f"Expected a whole number from {minimum} to {maximum}")
    return value


def text(value, limit, required=True):
    # Studio measures string lengths in UTF-16 code units.
    if (type(value) is not str or (required and not value.strip())
            or re.search(r"[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069\ud800-\udfff]", value)
            or len(value.encode("utf-16-le")) > 2 * limit):
        raise PlanError(f"Expected plain text up to {limit} characters")
    return value.strip()


def identifier(value, seen):
    if type(value) is not str or not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", value) or value in seen:
        raise PlanError("Use unique, simple section and slide IDs up to 48 characters")
    seen.add(value)
    return value


def citation(value):
    """Conservative syntax check only. Never resolve a host or contact a site."""
    if value == "":
        return ""
    match = CITATION.fullmatch(value) if type(value) is str and len(value) <= 500 else None
    if match:
        host, path = match[1].lower(), match[2] or ""
        if (len(host) <= 253 and not host.endswith(PRIVATE_SUFFIX)
                and "//" not in path and not PRIVATE_PATH.search(path)
                and all(not segment.startswith(".") for segment in path.split("/"))):
            return "https://" + host + path
    raise PlanError("Use a clean public HTTPS citation or an empty string for a private source")


def artwork(raw, logo=False):
    item = record(raw)
    if "src" in item or item.get("upload") is not None:
        raise PlanError("Plans require a cleared file for every image. Open saved projects directly in Studio")
    name = item.get("file")
    if type(name) is not str or not re.fullmatch(
            r"[a-zA-Z0-9_-][a-zA-Z0-9 _.-]{0,95}\.(?:jpe?g|png|webp)", name, re.ASCII | re.I):
        raise PlanError("Use a simple raster filename with no paths or URLs")
    if item.get("cleared") is not True:
        raise PlanError("Confirm reuse rights for every file before marking it cleared")
    # This temporary field is consumed by embed() before any JSON is returned.
    result = {"file": name}
    if logo:
        result["label"] = text(item.get("label"), 35)
        result["use"] = text(item.get("use"), 78)
    else:
        result["credit"] = text(item.get("credit"), 150)
        if "source" in item:
            result["source"] = citation(item["source"])
    return result


def template_fields(raw):
    """A chosen theme and its reusable placeholder geometry. No source XML."""
    template = record(raw)
    if template.get("han") not in ("Hant", "Hans"):
        raise PlanError("Choose Hant or Hans for Han text")
    result = {"han": template["han"], "extraColors": {}, "fonts": [], "layouts": []}
    roles = "dk2 lt2 accent2 accent3 accent4 accent5 accent6 hlink folHlink".split()
    for key, value in record(template.get("extraColors")).items():
        if key not in roles or type(value) is not str or not re.fullmatch(r"#[a-fA-F0-9]{6}", value):
            raise PlanError("Expected a theme color role and six-digit hex color")
        result["extraColors"][key] = value.upper()
    scripts = set()
    for entry in items(template.get("fonts"), 0, 128):
        script = record(entry).get("script")
        if (type(script) is not str or not re.fullmatch(r"[A-Z][a-z]{3}|ea|cs", script)
                or script in scripts or not ("heading" in entry or "paragraph" in entry)):
            raise PlanError("Expected one pair of font names per script")
        scripts.add(script)
        pair = {"script": script}
        for key in ("heading", "paragraph"):
            if key in entry:
                name = text(entry[key], 45)
                if (not any(c.isalpha() for c in name) or name != entry[key]
                        or any(c not in " .-" and unicodedata.category(c)[0] not in "LMN" for c in name)):
                    raise PlanError("Invalid theme font")
                pair[key] = name
        result["fonts"].append(pair)
    types = "title ctrTitle subTitle body obj pic chart tbl dgm media".split()
    for layout in items(template.get("layouts"), 0, 128):
        slots = []
        for box in items(layout, 1, 32):
            if record(box).get("type") not in types:
                raise PlanError("Unsupported layout placeholder")
            x, y = number(box.get("x"), 0, 99999), number(box.get("y"), 0, 99999)
            slots.append({"type": box["type"], "x": x, "y": y,
                          "w": number(box.get("w"), 1, 100000 - x),
                          "h": number(box.get("h"), 1, 100000 - y)})
        result["layouts"].append(slots)
    return result


def brand_fields(raw):
    brand = record(raw)
    result = {field: text(brand.get(field), limit)
              for field, limit in (("name", 60), ("tone", 180), ("typography", 130), ("imagery", 160))}
    for field, limit in (("headline", 100), ("heading", 45), ("paragraph", 45)):
        if field in brand:
            result[field] = text(brand[field], limit)
    if "template" in brand:
        result["template"] = template_fields(brand["template"])
    result["colors"] = []
    for color in items(brand.get("colors"), 3, 6):
        if type(color) is not str or not re.fullmatch(r"#[a-fA-F0-9]{6}", color):
            raise PlanError("Use six-digit hex colors")
        result["colors"].append(color)
    result["sources"] = []
    for raw_source in items(brand.get("sources"), 1, 24):
        source = record(raw_source)
        result["sources"].append({"title": text(source.get("title"), 100),
                                  "url": citation(source.get("url", "")),
                                  "note": text(source.get("note"), 400)})
    for field in ("logos", "examples"):
        if field in brand:
            result[field] = [artwork(img, field == "logos") for img in items(brand[field], 0, 4)]
    return result


def placement(raw):
    slot = record(raw)
    if slot.get("upload") is not None:
        raise PlanError("Upload images in Studio or explicitly clear them as regular file choices")
    options = [artwork(item) for item in items(slot.get("options"), 1, 12)]
    return {"options": options, "selected": number(slot.get("selected", 0), 0, len(options) - 1)}


def scene_fields(raw, slide_ids):
    scene = record(raw)
    source, role = scene.get("slideId"), scene.get("role")
    if type(source) is not str or source not in slide_ids or role not in ROLES:
        raise PlanError("Use a supported scene role and a slide ID from the same section")
    return {"slideId": source, "role": role, "title": text(scene.get("title"), 90),
            "body": text(scene.get("body", ""), 320, False), "seconds": number(scene.get("seconds"), 2, 15)}


def single_line(value, limit, required=True):
    clean = text(value, limit, required)
    if re.search(r"[\r\n\t]", value):
        raise PlanError("Use one line of plain text")
    return clean


# Minimum and maximum rows, then the numeric columns after the label.
# The parity test passes the live JavaScript registry through this validator.
CHARTS = {
    "column": (2, 8, 1),
    "dot": (2, 9, 1),
    "dumbbell": (2, 8, 2),
    "lollipop": (2, 9, 1),
    "radar": (3, 7, 2),
    "range": (2, 8, 2),
    "tornado": (2, 8, 2),
    "arrow": (2, 8, 2),
    "slope": (2, 6, 2),
    "waterfall": (2, 7, 1),
    "bullet": (1, 8, 2),
    "burndown": (2, 12, 2),
    "gauge": (1, 1, 1),
    "candlestick": (2, 12, 4),
    "fan": (2, 12, 3),
    "gantt": (1, 8, 2),
    "line": (2, 60, 1),
    "panel": (2, 60, 3),
    "step": (2, 60, 1),
    "doughnut": (2, 6, 1),
    "mekko": (2, 5, 2),
    "pie": (2, 6, 1),
    "stacked": (2, 60, 3),
    "sunburst": (2, 16, 1),
    "treemap": (2, 6, 1),
    "waffle": (1, 1, 1),
    "diverging": (1, 7, 4),
    "histogram": (2, 10, 3),
    "pyramid": (2, 10, 2),
    "bubble": (2, 120, 3),
    "scatter": (2, 120, 2),
    "surface": (2, 6, 4),
    "funnel": (2, 6, 1),
    "sankey": (2, 16, 1),
    "map": (1, 24, 3),
}


def chart_fields(data, kind, basis):
    minimum, maximum, count = CHARTS[kind]
    label_limit = 60 if kind in ("sankey", "sunburst") else 18
    flex_min = {"line": 1, "step": 1, "panel": 2, "stacked": 2}.get(kind)
    rows, labels, paths, series = [], set(), set(), []
    unit = single_line(data.get("unit"), 10)
    rate = unit.lower() in ("%", "％", "percent", "pct", "percentage", "百分比")
    if kind in ("gauge", "waffle") and not rate:
        raise PlanError("Gauge and waffle need percentages")
    for row in items(data.get("rows"), minimum, maximum):
        label = single_line(record(row).get("label"), label_limit)
        key = unicodedata.normalize("NFKC", label).lower()
        if key in labels or "|" in label:
            raise PlanError("Use unique labels without separators")
        labels.add(key)
        v = row.get("value")
        if flex_min and not rows:
            count = len(v) if isinstance(v, list) else 1
            if not flex_min <= count <= 4:
                raise PlanError("Check the number of series")
        values = [v] if count == 1 else items(v, count, count)
        if any(type(n) not in (int, float) or not -999999 <= n <= 999999 or
               not math.isfinite(n) or round(n, 2) != n for n in values):
            raise PlanError("Check numeric chart fields and decimal places")
        if kind in ("sunburst", "sankey"):
            path = tuple(part.strip() for part in key.split(">"))
            if (not 2 <= len(path) <= 4 or not all(path) or path in paths or values[0] <= 0
                    or any(len(part) > 18 for part in path)):
                raise PlanError("Use distinct positive paths of two to four names")
            if kind == "sankey" and any(len(p) != len(path) for p in paths):
                raise PlanError("Match the number of stages in every flow")
            if any(path[:len(p)] == p or p[:len(path)] == path for p in paths):
                raise PlanError("Enter leaf amounts only")
            paths.add(path)
        rows.append({"label": label, "value": list(values) if count > 1 else v})
        series.append(values)
    nums = [n for row in series for n in row]
    valid = True
    if kind in ("gauge", "waffle", "radar"):
        valid = min(nums) >= 0 and max(nums) <= 100
    elif kind in ("pyramid", "tornado", "bullet", "diverging", "pie", "doughnut", "treemap"):
        valid = min(nums) >= 0 and max(nums) > 0
    elif kind in ("burndown", "stacked"):
        valid = min(nums) >= 0
    elif kind == "waterfall":
        valid = any(nums)
    elif kind == "range":
        valid = all(a <= b for a, b in series)
    elif kind == "gantt":
        valid = all(a < b for a, b in series)
    elif kind == "mekko":
        valid = min(nums) >= 0 and all(a+b > 0 for a, b in series)
    elif kind == "map":
        valid = all(abs(lat) <= 90 and abs(lon) <= 180 and amount > 0 for lat, lon, amount in series)
    elif kind == "funnel":
        valid = nums[0] > 0 and all(a >= b >= 0 for a, b in zip(nums, nums[1:]))
    elif kind == "fan":
        valid = all(a <= b <= c for a, b, c in series)
    elif kind == "candlestick":
        valid = all(lo <= min(o, c) and max(o, c) <= hi for o, hi, lo, c in series)
    elif kind == "histogram":
        width = round(series[0][1] - series[0][0], 2)
        valid = width > 0 and all(round(hi-lo, 2) == width and n >= 0 and n == int(n)
                                  and (i == 0 or series[i-1][1] == lo)
                                  for i, (lo, hi, n) in enumerate(series))
    elif kind == "bubble":
        valid = all(r[2] > 0 for r in series)
    shares = kind in ("pie", "doughnut", "treemap", "sunburst")
    if rate and shares and sum(round(n * 100) for n in nums) != 10000:
        raise PlanError("The shares must add up to 100%")
    if rate and kind in ("mekko", "funnel"):
        raise PlanError("Enter counts or amounts")
    if not valid:
        raise PlanError("Check the column order, units and ranges for " + kind)
    result = {"kind": kind, "basis": basis, "title": single_line(data.get("title"), 38),
              "source": single_line(data.get("source"), 48), "unit": unit, "rows": rows}
    if shares and data.get("whole") is True:
        result["whole"] = True
    focus = single_line(data.get("focus", ""), label_limit, False)
    if focus and not any(r["label"] == focus for r in rows):
        raise PlanError("Choose an existing row to highlight")
    result["focus"] = focus
    return result


def exhibit_fields(raw, slot_count=2):
    data = record(raw)
    result = _visual_fields(data)
    if "slot" in data:
        slot = data["slot"]
        if type(slot) is not int or not 0 <= slot < slot_count:
            raise PlanError("Choose an existing picture to replace")
        result["slot"] = slot
    return result


def _visual_fields(data):
    kind, basis = data.get("kind"), data.get("basis")
    if isinstance(kind, str) and kind in CHARTS and basis in ("Observed", "Target", "Estimate", "Plan"):
        return chart_fields(data, kind, basis)
    if kind not in ("bars", "steps", "table") or basis not in ("Observed", "Target", "Estimate", "Plan"):
        raise PlanError("Check the visual format and evidence label")
    steps = kind == "steps"
    rows, labels = [], set()
    for item in items(data.get("rows"), 2, 4 if steps else 100):
        row = record(item)
        label = single_line(row.get("label"), 18)
        key = unicodedata.normalize("NFKC", label).lower()
        if key in labels or "|" in label:
            raise PlanError("Use unique row labels without separators")
        labels.add(key)
        value = row.get("value")
        if steps:
            value = single_line(value, 32)
            if "|" in value:
                raise PlanError("Use step instructions without separators")
        elif (type(value) not in (int, float) or not 0 <= value <= 999999
              or not math.isfinite(value) or round(value, 2) != value):
            raise PlanError("Use a nonnegative number up to 999999 with at most two decimal places")
        rows.append({"label": label, "value": value})
    if kind == "bars" and not any(row["value"] for row in rows):
        raise PlanError("Use a table for all-zero values")
    result = {"kind": kind, "basis": basis, "title": single_line(data.get("title"), 38),
              "unit": "" if steps else single_line(data.get("unit"), 10),
              "source": single_line(data.get("source"), 48), "rows": rows}
    if not steps and "focus" in data:
        focus = single_line(data["focus"], 18, False)
        if focus and not any(row["label"] == focus for row in rows):
            raise PlanError("Choose the exact label of one row to highlight")
        result["focus"] = focus
        if data.get("whole") is True:
            if (result["unit"].lower() in ("%", "％", "percent", "percentage", "pct", "pp", "百分比")
                    or not any(row["value"] for row in rows)):
                raise PlanError("Use additive counts with a nonzero total for shares")
            result["whole"] = True
        if data.get("annotation"):
            result["annotation"] = single_line(data["annotation"], 44)
    return result


def section_fields(raw, section_ids, slide_ids):
    section = record(raw)
    part = {"id": identifier(section.get("id"), section_ids),
            "title": text(section.get("title"), 76), "slides": []}
    if "motion" in section:
        if section["motion"] not in (None, "clean", "noir", "ai"):
            raise PlanError("Choose a supported motion style")
        part["motion"] = section["motion"]
    if section.get("storyMode", "source") not in ("source", "pitch"):
        raise PlanError("Use source or pitch for storyMode")
    if section.get("storyMode") == "pitch":
        part["storyMode"] = "pitch"
    for index, raw_slide in enumerate(items(section.get("slides"), 1, 30)):
        slide = record(raw_slide)
        title = text(slide.get("title"), 90)
        if not index and title != part["title"]:
            raise PlanError("The first slide title must match its section title")
        page = {
            "id": identifier(slide.get("id"), slide_ids), "title": title,
            "body": text(slide.get("body", ""), 360, False),
            "slots": [placement(s) for s in items(slide.get("slots"), 1, 2 if index else 1)],
        }
        if not index and ("background" in slide or "layout" in slide):
            raise PlanError("The section opener already uses its image as the background")
        if "layout" in slide:
            if slide["layout"] not in LAYOUTS:
                raise PlanError("Use a supported content slide layout")
            page["layout"] = slide["layout"]
        if "background" in slide:
            page["background"] = placement(slide["background"])
        if "exhibit" in slide:
            if not index:
                raise PlanError("Add a visual to a content slide after the opener")
            page["exhibit"] = exhibit_fields(slide["exhibit"], len(page["slots"]))
        part["slides"].append(page)
    if section.get("storyboard") is not None:
        local_ids = {slide["id"] for slide in part["slides"]}
        part["storyboard"] = [scene_fields(s, local_ids) for s in items(section["storyboard"], 1, 8)]
        if section.get("storyReview") is True:
            part["storyReview"] = True
    return part


def plan_fields(raw):
    """Build a fresh tree. No input object or array is reused in the result."""
    plan = record(raw)
    result = {"title": text(plan.get("title"), 100), "brand": brand_fields(plan.get("brand"))}
    if "strategy" in plan:
        strategy = record(plan["strategy"])
        if strategy.get("audience") not in ("approval", "results", "explain"):
            raise PlanError("Choose a presentation goal")
        result["strategy"] = {"audience": strategy["audience"], "goal": single_line(strategy.get("goal", ""), 140, False)}
        if "who" in strategy:
            result["strategy"]["who"] = single_line(strategy["who"], 90)
    section_ids, slide_ids = set(), set()
    if "sections" in plan:
        result["sections"] = [section_fields(s, section_ids, slide_ids) for s in items(plan["sections"], 0, 20)]
    count = len(section_ids)
    limit = max(1, min(count, 3))
    if "orders" in plan:
        rows = []
        for row in items(plan["orders"], 1, limit):
            values = items(row, count, count)
            if (any(type(v) is not str for v in values) or set(values) != section_ids or values in rows):
                raise PlanError("Use distinct orders with every section ID exactly once")
            rows.append(list(values))
        result["orders"] = rows
        limit = len(rows)
    if "order" in plan:
        result["order"] = number(plan["order"], 0, limit - 1)
    return result


def pack(plan, assets):
    out = plan_fields(plan)
    root = assets.resolve(strict=True)
    if not root.is_dir():
        raise PlanError("Expected a dedicated image folder")
    seen = set()
    budget = 0

    def embed(item, logo=False):
        nonlocal budget
        path = root / item.pop("file")
        if path.is_symlink() or path.resolve().parent != root or not path.is_file() or path.stat().st_size > 8 * 1024**2:
            raise PlanError("Expected a regular image file up to 8 MiB inside the image folder")
        with Image.open(path, formats=["JPEG", "PNG", "WEBP"]) as original:
            if original.width * original.height > 24_000_000 or getattr(original, "is_animated", False):
                raise PlanError("Use still images up to 24 megapixels")
            image = ImageOps.exif_transpose(original).convert("RGBA")
            size = 850 if logo else 1600
            image.thumbnail((size, size), Image.Resampling.LANCZOS)
            clean = Image.new("RGBA" if logo else "RGB", image.size, (0, 0, 0, 0) if logo else "white")
            if logo:
                clean.alpha_composite(image)
            else:
                clean.paste(image, (0, 0), image.getchannel("A"))
            data = io.BytesIO()
            clean.save(data, format="PNG" if logo else "JPEG", quality=87)
        encoded = base64.b64encode(data.getvalue()).decode("ascii")
        budget += len(encoded)
        if budget > LIMIT:
            raise PlanError("Project too large. Downsize the images")
        item["src"] = ("data:image/png;base64," if logo else "data:image/jpeg;base64,") + encoded

    for logo in out["brand"].get("logos", []):
        embed(logo, True)
    for asset in out["brand"].get("examples", []):
        embed(asset)
    placements = 0
    alternatives = 0
    for section in out.get("sections", []):
        for slide in section["slides"]:
            slots = slide["slots"]
            if "background" in slide:
                slots = [slide["background"], *slots]
            for slot in slots:
                placements += 1
                if len(slot["options"]) < 3:
                    print(f"Placement {placements} has fewer than three choices", file=sys.stderr)
                for choice in slot["options"]:
                    embed(choice)
                    alternatives += 1
                    if choice["src"] in seen:
                        print(f"Repeated image in placement {placements}", file=sys.stderr)
                    seen.add(choice["src"])
    print(f"{placements} placements, {alternatives} choices, {len(seen)} distinct images", file=sys.stderr)
    return out


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("plan", type=Path)
    cli.add_argument("assets", type=Path)
    cli.add_argument("output", type=Path, help="Presentation.html (recommended) or a private .json project")
    args = cli.parse_args()
    try:
        if args.plan.stat().st_size > 1024**2:
            raise PlanError("Keep the plan below 1 MiB")
        plan = json.loads(args.plan.read_text(encoding="utf-8-sig"))
        packed = json.dumps(pack(plan, args.assets), ensure_ascii=False).encode()
        if len(packed) > LIMIT:
            raise PlanError("Reduce the project to 80 MiB")
        if args.output.suffix.lower() == ".html":
            from html_deck import build_bytes
            build_bytes(packed, args.output)
            print("Open your private HTML in a browser. It includes unused images and planning notes. "
                  "Export for PowerPoint, Google Slides or Canva from there.")
            return
        if args.output.suffix.lower() != ".json":
            raise PlanError("Choose .html for a presentation or .json for a private Studio project")
        with args.output.open("xb") as target:
            target.write(packed)
    except PlanError as exc:
        cli.error(str(exc))
    except FileExistsError:
        cli.error("Output already exists. Choose a new filename")
    except (ValueError, OSError, RecursionError, Image.DecompressionBombError):
        cli.error("Check the JSON, image files, output location and access permissions")


if __name__ == "__main__":
    main()
