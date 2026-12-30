"""No actual network paths are accessed by these tests."""
import sys
import tempfile
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/scripts'))
import local_paths as lp

class LocalFiles(TestCase):
    def test_reject_alias_and_unc_before_stat(self):
        with patch('pathlib.Path.lstat',side_effect=AssertionError('unwanted filesystem access')):
            for name in (r'\\invalid.example\share\a.txt', '//invalid.example/share/b', 'tmp/../test', 'file.txt:alternate'):
                with self.assertRaises(ValueError):
                    lp.local(name)

    def test_reject_mapped_network_or_unknown_drives(self):
        for kind in (0,1,4,5):
            with patch.object(lp,'drive_kind',return_value=kind):
                with self.assertRaises(ValueError):
                    lp.windows_root('Z:\\new.txt')

    def test_allow_ordinary_local_and_reject_hardlink(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'new.txt'
            self.assertEqual(lp.local(p),p)
            p.write_text('demo')
            self.assertEqual(lp.local(p),p)
            alt=p.with_name('alt.txt')
            alt.hardlink_to(p)
            with self.assertRaises(ValueError):
                lp.local(alt)
