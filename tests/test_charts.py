"""Check that the assistant packer accepts the exact gallery examples."""
import json
from pathlib import Path
import subprocess
import sys
import unittest

SKILL = Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva'
sys.path.insert(0, str(SKILL / 'scripts'))
import pack


class ChartValidation(unittest.TestCase):
    def test_browser_parity(self):
        script = """global.window={};
        for(const f of ['charts','charts-compare','charts-series','charts-parts']) require('./'+f+'.js');
        process.stdout.write(JSON.stringify(window.ToneCharts.list()));"""
        specs = json.loads(subprocess.check_output(['node', '-e', script], cwd=SKILL / 'studio'))
        self.assertEqual(set(pack.CHARTS), {s['id'] for s in specs})
        for spec in specs:
            kind = spec['id']
            with self.subTest(kind=kind):
                self.assertEqual(tuple(pack.CHARTS[kind]), (spec['min'], spec['max'], len(spec['columns']) - 1))
                rows = [dict(label=label, value=v[0] if len(v) == 1 else v) for label, *v in spec['sample']]
                data = dict(kind=kind, title=spec['label'], unit=spec['unit'], basis='Observed',
                            source='Example log 2026', rows=rows, focus=rows[0]['label'])
                self.assertEqual(pack.exhibit_fields(data), data)
                for bad in [[], [rows[0]]*(spec['max']+1), [dict(label='a', value=True), *rows[1:]]]:
                    with self.assertRaises(pack.PlanError):
                        pack.exhibit_fields(dict(data, rows=bad))
                if kind in ('pie', 'treemap', 'doughnut', 'sunburst'):
                    rows[0]['value'] -= 1
                    with self.assertRaises(pack.PlanError):
                        pack.exhibit_fields(dict(data, unit='%'))
