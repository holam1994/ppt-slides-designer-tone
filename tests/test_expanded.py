"""Match the editor's flexible width, path and row validation."""
import sys
import unittest
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva'
sys.path.insert(0, str(SKILL / 'scripts'))
import pack


def chart(kind, rows):
    return pack.exhibit_fields(dict(kind=kind, title='Orders', unit='orders', basis='Observed',
        source='Fictional log 2026', focus=rows[0]['label'], rows=rows))


class ExpandedChartTests(unittest.TestCase):
    def test_widths(self):
        for kind in ('line', 'step', 'panel', 'stacked'):
            for count in (2, 3, 4):
                rows = [dict(label=str(i), value=[i] * count) for i in range(60)]
                self.assertEqual(chart(kind, rows)['rows'], rows)
                for invalid in (rows + [dict(label='other', value=[2]*count)],
                                [rows[0], dict(label='x', value=1)],
                                [dict(label=str(i), value=[1]*5) for i in (1, 2)]):
                    with self.assertRaises(pack.PlanError):
                        chart(kind, invalid)

    def test_dimensions(self):
        for kind, length, values in [('map', 24, [90, -180, 1]), ('scatter', 120, [-1, 2]), ('bubble', 120, [2, 4, 8])]:
            rows = [dict(label=str(i), value=values) for i in range(length)]
            self.assertEqual(chart(kind, rows)['rows'], rows)
            with self.assertRaises(pack.PlanError):
                chart(kind, rows + [dict(label='extra', value=values)])

    def test_hierarchy(self):
        for kind in ('sunburst', 'sankey'):
            rows = [dict(label='All > Trial > Region > Team '+str(i), value=1) for i in range(16)]
            self.assertEqual(chart(kind, rows)['rows'], rows)
            for label in ('All > Trial', 'A > B > C > D > E', 'All > Trial > Region > Team 0', 'A > > C'):
                with self.assertRaises(pack.PlanError):
                    chart(kind, [rows[0], dict(label=label, value=1)])
        with self.assertRaises(pack.PlanError):
            chart('sankey', [dict(label='A > B', value=1), dict(label='X > Y > Z', value=1)])
