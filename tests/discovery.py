"""Inspect Codex discovery in disposable projects. No model turns or user prompts."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PLUGIN = "ppt-slides-designer-tone"
SKILL = "html-to-ppt-google-slides-canva"
NAME = PLUGIN + ":" + SKILL
PACKAGE = ROOT / "plugins" / PLUGIN
RULE = PACKAGE / "skills" / SKILL / "references" / "presentation-default.md"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def check_package():
    primary = json.loads((PACKAGE / "plugin.json").read_text("utf8"))
    extension = primary["extensions"]["com.openai"]
    compat = json.loads((PACKAGE / ".codex-plugin" / "plugin.json").read_text("utf8"))
    require(primary["name"] == compat["name"] == PLUGIN, "Unexpected plugin ID")
    require(extension["interface"] == compat["interface"], "Plugin choices disagree")
    setup = extension["onboardingSkill"]
    require(setup == compat["onboardingSkill"] == "./skills/set-up-tone-studio/SKILL.md",
            "Setup entry points disagree")
    require((PACKAGE / setup).is_file() and RULE.is_file(), "Missing setup instructions")
    guide = RULE.with_name("setup.md")
    for source, link in [(PACKAGE / setup, "../html-to-ppt-google-slides-canva/references/setup.md"),
                         (RULE.parents[1] / "SKILL.md", "references/setup.md")]:
        require(("](" + link + ")") in source.read_text("utf8") and
                (source.parent / link).resolve(strict=True) == guide.resolve(strict=True),
                "The setup entry points must use the same guide")
    require(NAME in RULE.read_text("utf8"), "Preference targets a different skill")
    # A development folder may contain untracked private media. Never install from it.
    require(not (ROOT / ".git").exists(), "Only run from a reviewed, extracted release")
    require(not any(f.is_symlink() or f.resolve() != f or f.suffix.lower() in
                    (".mp4", ".webm", ".zip", ".env") for f in PACKAGE.rglob("*")),
            "Review the extracted plugin before installation")


def main():
    check_package()
    codex = shutil.which("codex")
    git = shutil.which("git")
    require(codex and git, "Install a compatible Codex CLI and Git to run this check")
    with tempfile.TemporaryDirectory(prefix="tone-discovery-") as temp:
        base = Path(temp)
        home = base / "profile"
        home.mkdir()
        env = dict(os.environ, CODEX_HOME=str(home))
        for key in ("CODEX_API_KEY", "OPENAI_API_KEY", "CODEX_THREAD_ID", "GIT_DIR", "GIT_WORK_TREE"):
            env.pop(key, None)

        def run(folder, *args):
            result = subprocess.run(args, cwd=folder, env=env, stdin=subprocess.DEVNULL,
                                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=40)
            require(result.returncode == 0, "CLI check failed at " + args[1] + ". Check version and permissions.")
            return result.stdout

        def context(folder, prompt):
            # Keep raw model context in memory. Never print it or save it in the package.
            payload = json.loads(run(folder, codex, "debug", "prompt-input", prompt))
            return "\n".join(part.get("text", "") for entry in payload if entry.get("type") == "message"
                             for part in entry.get("content", []) if isinstance(part, dict))

        plain, project = base / "plain", base / "project"
        for folder in (plain, project):
            folder.mkdir()
            run(folder, git, "init", "--quiet")
        run(plain, codex, "plugin", "marketplace", "add", str(ROOT))
        run(plain, codex, "plugin", "add", PLUGIN + "@tone-studio")
        rule = RULE.read_text("utf8").strip()
        prompt = "Make a PowerPoint for our spring community event."
        baseline = context(plain, prompt)
        require(NAME in baseline and rule not in baseline, "Check plugin discovery or project isolation")
        target = project / "AGENTS.md"
        original = "# Test project\nKeep the original template."
        target.write_text(original + "\n\n" + rule + "\n", encoding="utf8")
        for request in (prompt, "Create Google Slides for our volunteer orientation.",
                        "Make a Canva presentation about our new walking tours."):
            text = context(project, request).replace("\r\n", "\n")
            require(original in text and text.count(rule) == 1 and request in text,
                    "Project guidance was missing, duplicated or replaced")
            require(NAME in text.replace(rule, ""), "Plugin missing from skill catalog")
        target.write_text(original + "\n", encoding="utf8")
        restored = context(project, prompt).replace("\r\n", "\n")
        require(original in restored and rule not in restored and NAME in restored,
                "Removing the preference should retain the installation and prior instructions")
        require(rule not in context(plain, prompt).replace("\r\n", "\n"), "Unexpected cross-project rule")
    print("CLI discovery, three project prompts, isolation and undo passed. No model response tested.")


if __name__ == "__main__":
    main()
