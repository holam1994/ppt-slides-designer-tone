"""Turn an authored plan and a dedicated folder of cleared images into a private Studio project."""
import argparse
import base64
import io
import json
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


def brand_fields(raw):
    brand = record(raw)
    result = {field: text(brand.get(field), limit)
              for field, limit in (("name", 60), ("tone", 180), ("typography", 130), ("imagery", 160))}
    for field, limit in (("headline", 100), ("heading", 45), ("paragraph", 45)):
        if field in brand:
            result[field] = text(brand[field], limit)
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
        part["slides"].append({
            "id": identifier(slide.get("id"), slide_ids), "title": title,
            "body": text(slide.get("body", ""), 360, False),
            "slots": [placement(s) for s in items(slide.get("slots"), 1, 2 if index else 1)],
        })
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
            for slot in slide["slots"]:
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
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    try:
        if args.plan.stat().st_size > 1024**2:
            raise PlanError("Keep the plan below 1 MiB")
        plan = json.loads(args.plan.read_text(encoding="utf-8-sig"))
        packed = json.dumps(pack(plan, args.assets), ensure_ascii=False).encode()
        if len(packed) > LIMIT:
            raise PlanError("Reduce the project to 80 MiB")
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
