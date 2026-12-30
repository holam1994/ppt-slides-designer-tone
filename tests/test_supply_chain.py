"""Offline checks for distribution changes. No package downloads or live advisory lookups."""
import ast
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PLUGIN = ROOT / 'plugins' / 'ppt-slides-designer-tone'
# External modules are allowed only where reviewed. Versions and licenses still need review.
PYTHON = {'pack.py': {'PIL', 'html_deck'}, 'extract.py': {'defusedxml', 'pymupdf'},
          'native_masters.py': {'PIL', 'lxml', 'local_paths'},
          'native_charts.py': {'PIL', 'pptx', 'native_masters', 'local_paths'},
          'local_section.py': {'numpy', 'onnxruntime', 'local_paths'},
          'semantic.py': {'numpy', 'onnxruntime', 'tokenizers'}}
MANIFESTS = re.compile(
    r'(?i)^(?:package(?:-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|'
    r'pyproject\.toml|Pipfile(?:\.lock)?|requirements.*\.(?:txt|in)|uv\.lock|'
    r'poetry\.lock|setup\.(?:cfg|py)|.*\.(?:whl|tgz|dll|exe|so|pyd|dylib))$')


def external(source):
    found = set()
    for item in ast.walk(ast.parse(source)):
        if isinstance(item, ast.Import):
            found.update(alias.name.split('.')[0] for alias in item.names)
        elif isinstance(item, ast.ImportFrom):
            found.add((item.module or '').split('.')[0])
        elif isinstance(item, ast.Call):
            if getattr(item.func, 'id', '') == '__import__' or getattr(item.func, 'attr', '') == 'import_module':
                raise ValueError('Review dynamic imports.')
    return found - sys.stdlib_module_names


def check_text(text):
    # Flag common private material. Never print a matching line.
    if re.search(r'(?i)(?:[a-z]:[\\/](?:users|documents and settings)[\\/]|'
                 r'(?<![\w./])/(?:Users|home)/[\w.-]+/|-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|'
                 r'\bgh[pousr]_[a-z0-9]{30,}|\bgithub[_]pat_[a-z0-9_]{40,}|'
                 r'\bAKIA[A-Z0-9]{16}\b|https?://[\w.%+-]+:[^/\s@]+@)', text):
        raise ValueError('Possible private data. Inspect this file locally.')


class Release(unittest.TestCase):
    def test_runtime_imports(self):
        self.assertEqual(external('import pathlib\nfrom example import Item'), {'example'})
        with self.assertRaises(ValueError):
            external("__import__('example')")
        # The packer imports this reviewed sibling in addition to Pillow.
        self.assertEqual(len(list(PLUGIN.rglob('scripts/html_deck.py'))), 1)
        for file in PLUGIN.rglob('*.py'):
            with self.subTest(file=file.name):
                self.assertEqual(external(file.read_text('utf8')), PYTHON.get(file.name, set()))

    def test_license_in_standalone_plugin(self):
        self.assertEqual((ROOT / 'LICENSE').read_text('utf8'), (PLUGIN / 'LICENSE').read_text('utf8'))

    def test_manifest_versions(self):
        docs = [json.loads((PLUGIN / p).read_text('utf8')) for p in ['plugin.json', '.codex-plugin/plugin.json']]
        self.assertEqual(docs[0]['version'], docs[1]['version'])
        self.assertRegex(docs[0]['version'], r'^\d+\.\d+\.\d+$')

    def test_distribution(self):
        if (ROOT / '.git').exists():
            raw = subprocess.check_output(['git', '-c', 'core.excludesFile=' + ('NUL' if sys.platform == 'win32' else '/dev/null'),
                                           'ls-files', '--cached', '--others', '--exclude-standard', '-z'], cwd=ROOT)
            # Before staging a skill rename, Git also lists the old tracked paths.
            # Require the matching new entry. Never ignore existing files.
            files = [ROOT / p for p in raw.decode('utf8').split('\0') if p]
            former = PLUGIN / 'skills' / PLUGIN.name
            current = PLUGIN / 'skills' / 'html-to-ppt-google-slides-canva'
            files = [p for p in files if not (p.is_relative_to(former) and not p.exists()
                     and not p.is_symlink() and current / p.relative_to(former) in files)]
        else:
            files = [p for p in ROOT.rglob('*') if p.is_file() or p.is_symlink()]
        self.assertIn(ROOT / 'tools/verify_release.py', files)
        self.assertIn(ROOT / 'tests/safe_share_browser.py', files)
        self.assertIn(ROOT / 'tests/background_browser.py', files)
        self.assertIn(PLUGIN / 'LICENSE', files)
        for p in files:
            with self.subTest(file=p.relative_to(ROOT).as_posix()):
                self.assertTrue(p.is_file() and p.resolve() == p and not p.is_symlink())
                self.assertFalse(MANIFESTS.fullmatch(p.name), 'Review new dependencies or executables.')
                if p in (ROOT / 'docs/studio.png', ROOT / 'docs/designer-sheet.png'):
                    with Image.open(p) as picture:
                        self.assertEqual(picture.format, 'PNG')
                        self.assertFalse(picture.getexif() or picture.text or picture.info.get('icc_profile'))
                else:
                    check_text(p.read_text('utf8'))

    def test_synthetic_checks(self):
        for name in ['requirements-dev.txt', 'package-lock.json', 'plugin.whl', 'setup.py']:
            self.assertTrue(MANIFESTS.fullmatch(name))
        for text in ['ghp_' + '0' * 36, '-----BEGIN ' + 'PRIVATE KEY-----', 'C:' + '/' + 'Users/example/data']:
            with self.assertRaises(ValueError):
                check_text(text)

    def test_verifier_requires_attestation_and_asset_match(self):
        spec = importlib.util.spec_from_file_location('verify_release', ROOT / 'tools/verify_release.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with tempfile.TemporaryDirectory() as tmp:
            zipfile = Path(tmp) / 'ppt-slides-designer-tone-v0.3.1.zip'
            zipfile.write_bytes(b'fictional')
            run = Mock()
            for tag in ['v0.3.0', 'other', 'v0.3.2']:
                with self.assertRaises(ValueError):
                    module.verify(tag, zipfile, run)
            run.assert_not_called()
            module.verify('v0.3.1', zipfile, run)
            self.assertEqual([x.args[0][2] for x in run.call_args_list], ['verify', 'verify-asset'])
            for call in run.call_args_list:
                self.assertTrue(call.kwargs['check'])
                self.assertEqual(call.args[0][-1], 'github.com/holam1994/ppt-slides-designer-tone')
            self.assertEqual(run.call_args.args[0][4], str(zipfile.resolve()))
            failure = subprocess.CalledProcessError(1, 'gh')
            for outcomes in [[failure], [None, failure]]:
                with self.assertRaises(subprocess.CalledProcessError):
                    module.verify('v0.3.1', zipfile, Mock(side_effect=outcomes))


if __name__ == '__main__':
    unittest.main()
