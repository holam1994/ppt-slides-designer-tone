"""Build a private, self-contained HTML editor from one packed Studio deck."""
import argparse
import base64
import hashlib
import json
import math
import re
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
PLUGIN = SKILL.parent.parent if (SKILL.parent.parent / ".codex-plugin/plugin.json").is_file() else SKILL
STUDIO = SKILL / "studio"
LIMIT = 80 * 1024 * 1024

# Refuse unexpected fields before embedding anything. The browser applies the
# complete Studio schema and decodes the images before showing a single slide.
FIELDS = {
    "deck": "brand title sections order strategy orders",
    "strategy": "audience goal who",
    "brand": "name tone typography imagery colors sources logos examples headline heading paragraph template",
    "template": "extraColors fonts layouts han",
    "extraColors": "dk2 lt2 accent2 accent3 accent4 accent5 accent6 hlink folHlink",
    "fonts": "script heading paragraph",
    "layouts": "type x y w h",
    "sources": "title url note",
    "logos": "label use src",
    "examples": "src credit source",
    "sections": "id title motion slides storyboard storyReview storyMode",
    "storyboard": "slideId role title body seconds",
    "slides": "id title body slots background layout exhibit",
    "slots": "selected upload options",
    "background": "selected upload options useOpenerUpload",
    "options": "src credit source",
    "exhibit": "kind title source basis unit rows focus whole annotation slot",
    "rows": "label value",
}


def _unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate field")
    return obj


def _check(value, kind):
    if isinstance(value, list):
        for item in value:
            _check(item, kind)
    elif isinstance(value, dict):
        if kind not in FIELDS or value.keys() - set(FIELDS[kind].split()):
            raise ValueError("Unexpected project field")
        for key, child in value.items():
            _check(child, key)
    elif kind in ("src", "upload") and value is not None:
        if not isinstance(value, str) or not value.startswith(
                ("data:image/jpeg;base64,", "data:image/png;base64,", "data:image/webp;base64,")):
            raise ValueError("Non-embedded image")
    elif isinstance(value, float) and not math.isfinite(value):
        raise ValueError("Non-finite number")


def _project(data):
    if len(data) > LIMIT:
        raise ValueError("Project too large")
    deck = json.loads(data.decode("utf-8-sig"), object_pairs_hook=_unique)
    if not (isinstance(deck, dict) and isinstance(deck.get("title"), str) and deck["title"].strip()
            and isinstance(deck.get("brand"), dict) and isinstance(deck.get("sections"), list)
            and 1 <= len(deck["sections"]) <= 20
            and all(isinstance(s, dict) and isinstance(s.get("slides"), list)
                    and 1 <= len(s["slides"]) <= 30 for s in deck["sections"])):
        raise ValueError("Expected a packed presentation")
    _check(deck, "deck")
    # A JSON data block, never executable code or parsed markup.
    content = json.dumps(deck, ensure_ascii=True, allow_nan=False, separators=(",", ":"))
    return content.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


BOOT = """(async () => {
    try {
      const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]').content;
      const digest = csp.match(/script-src '(sha256-[A-Za-z0-9+/]{43}=)'/)[1];
      privateEditor = {head:__TONE_EDITOR_HEAD__.replace('__TONE_DIGEST__',digest),
        code:document.currentScript.textContent};
      const block = document.getElementById('tone-project');
      const raw = JSON.parse(block.textContent);
      block.remove();
      const deck = await model.validate(raw);
      if (!deck.sections.length) throw new Error();
      open(deck,Number(document.documentElement.dataset.start));
      document.getElementById('tone-opening').remove();
      document.body.removeAttribute('inert');
    } catch {
      document.body.textContent = 'This presentation could not be opened. Check the original project in Studio and rebuild the HTML.';
      document.body.removeAttribute('inert');
    }
  })();"""


def _asset(name):
    path = STUDIO / name
    if path.resolve() != path or not path.is_file():
        raise ValueError("Expected an installed Studio asset")
    return path.read_text("utf-8")


def _replace(text, old, new):
    if text.count(old) != 1:
        raise ValueError("Unexpected Studio template")
    return text.replace(old, new)


def build(project: Path, output: Path):
    if project.suffix.lower() != ".json" or project.is_symlink() or not project.is_file() or project.stat().st_size > LIMIT:
        raise ValueError("Invalid project file")
    with project.open("rb") as source:
        data = source.read(LIMIT + 1)
    build_bytes(data, output)


def build_bytes(data: bytes, output: Path):
    """Write the packed deck directly, without an intermediate project file."""
    if output.suffix.lower() != ".html" or PLUGIN in output.resolve().parents:
        raise ValueError("Choose a private HTML file outside the plugin")
    payload = _project(data)
    template = _asset("index.html")
    styles = re.compile(r'<link rel="stylesheet" href="([a-z0-9-]+\.css)">')
    scripts = re.compile(r'<script defer src="([a-z0-9-]+\.js)"></script>')
    js = []
    for name in scripts.findall(template):
        source = _asset(name)
        if name == "studio.js":
            source = _replace(source, "open(model.sample());", BOOT)
        if name == "scan.js":
            # No sibling reader directory is trusted by a self-contained deck.
            source = """window.ToneScan=Object.freeze({
  clear(){},
  open(file,ext,{fail}){fail('Open the full Studio folder to read scans, or paste the text.');}
});"""
        js.append(source)
    script = "\n".join(js)
    css = "\n".join(_asset(name) for name in styles.findall(template))
    template = scripts.sub("", styles.sub("", template))
    if (BOOT not in script or not css or re.search(r"</?script\b", script, re.I)
            or re.search(r"</style\b|@import\b|url\s*\(", css, re.I)
            or re.search(r"<script\b|\s(?:src|href)=", template, re.I)):
        raise ValueError("Unexpected Studio dependency")
    template = _replace(template, "script-src 'self'", "script-src '__TONE_DIGEST__'")
    template = _replace(template, "style-src 'self' 'unsafe-inline'", "style-src 'unsafe-inline'")
    template = _replace(template, "frame-src 'self'", "frame-src 'none'")
    template = _replace(template, '<html lang="en">', '<html lang="en" data-tone-deck>')
    # Show progress before the browser parses the large payload. Keep the editor
    # disabled until validation finishes, including on slower mobile devices.
    template = _replace(template, "<body>",
                        '<body inert><div id="tone-opening" style="position:fixed;inset:0;z-index:10000;'
                        'display:grid;align-content:center;padding:2rem;text-align:center;'
                        'background:#fff;color:#103f42;font:18px/1.5 system-ui">'
                        '<strong>Opening your presentation…</strong>'
                        '<span>Checking the images on this device. Large decks may take a moment.</span>'
                        '<noscript>Open this private deck in a browser with JavaScript enabled.</noscript></div>')
    template = _replace(template, "PDF and photos with the offline reader",
                        "For PDFs and photos, paste the text or use the full Studio with its offline reader")
    template = _replace(template, '.vtt,.srt,.pdf,.jpg,.jpeg,.png"', '.vtt,.srt"')
    license_path = SKILL / "LICENSE"
    if not license_path.exists():
        license_path = PLUGIN / "LICENSE"
    if license_path.resolve() != license_path:
        raise ValueError("Expected a local license")
    license_text = license_path.read_text("utf-8")
    if "--" in license_text:
        raise ValueError("Check the license")
    template = _replace(template, "</head>", f"<!--\n{license_text}\n-->\n<style>{css}</style>\n</head>")
    before, after = template.split("</body>")
    # The reusable shell has no project content and no runtime state. Escape
    # HTML delimiters in this constant before signing the complete script.
    head = json.dumps(before, ensure_ascii=True).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    script = _replace(script, "__TONE_EDITOR_HEAD__", head)
    digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode("ascii")
    before = _replace(before, "__TONE_DIGEST__", f"sha256-{digest}")
    with output.open("xb") as stream:
        for piece in (before, '<script type="application/json" id="tone-project">', payload,
                      "</script>\n<script>", script, "</script>\n</body>", after):
            stream.write(piece.encode("utf-8"))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("project", type=Path)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    try:
        build(args.project, args.output)
    except FileExistsError:
        cli.error("File already exists. Choose a new private filename.")
    except (ValueError, OSError, RecursionError):
        cli.error("Check the packed Studio JSON (up to 80 MiB), installation and private .html output outside the plugin.")
    print("Private HTML created. Open it to verify the deck. It includes alternatives, uploads and planning notes.")


if __name__ == "__main__":
    main()
