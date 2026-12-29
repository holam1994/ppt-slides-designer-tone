"""Verify an official Tone Studio release and its named ZIP with GitHub CLI."""
import argparse
from pathlib import Path
import re
import subprocess
import sys

REPO = "github.com/holam1994/ppt-slides-designer-tone"


def verify(tag, archive, run=subprocess.run):
    if not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag):
        raise ValueError("Use a numbered tag such as v0.3.1.")
    if tag == "v0.3.0":
        raise ValueError("This release predates signed attestations. See SECURITY.md.")
    name = f"ppt-slides-designer-tone-{tag}.zip"
    if archive.name != name or archive.is_symlink() or not archive.is_file():
        raise ValueError(f"Choose the official named download {name}.")
    # The CLI reads this local file and checks its digest against the release attestation.
    # Pin the official project even when run from a fork.
    run(["gh", "release", "verify", tag, "--repo", REPO], check=True)
    run(["gh", "release", "verify-asset", tag, str(archive.resolve(strict=True)),
         "--repo", REPO], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tag")
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    try:
        verify(args.tag, args.archive)
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        print("Verification incomplete. Do not use this ZIP.", file=sys.stderr)
        if isinstance(exc, ValueError):
            print(exc, file=sys.stderr)
        sys.exit(1)
    print("GitHub verified the release and its named ZIP.")
