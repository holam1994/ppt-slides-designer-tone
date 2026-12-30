"""Run the browser round trip with TONE_CHART_BROWSER=1 and installed Edge."""
import copy
from io import BytesIO
import json
import os
from pathlib import Path
import sys
import unittest
from zipfile import ZipFile
from unittest.mock import patch
from contextlib import redirect_stderr
from io import StringIO

from pptx import Presentation

SKILL = Path(__file__).resolve().parents[1]/'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva'
sys.path.insert(0,str(SKILL/'scripts'))
import native_charts as nc


class GuardTests(unittest.TestCase):
    def test_express_permission(self):
        with patch.object(sys,'argv',['native_charts.py','deck.pptx','project.json','copy.pptx','--slides','2']):
            with redirect_stderr(StringIO()), self.assertRaises(SystemExit) as error:
                nc.main()
            self.assertEqual(error.exception.code,2)

    def test_local_paths_first(self):
        base = ['source.pptx','project.json','output.pptx']
        for index in range(3):
            paths = base.copy()
            paths[index] = '../' + paths[index]
            with self.subTest(index=index), patch.object(sys,'argv',['native_charts.py',*paths,'--slides','2','--embed-selected-data']), \
                    patch.object(nc, 'local', wraps=nc.local) as validator, patch.object(Path,'is_file') as touched, \
                    redirect_stderr(StringIO()), self.assertRaises(SystemExit):
                try:
                    nc.main()
                finally:
                    touched.assert_not_called()
                    self.assertEqual(validator.call_count,index+1)

    def test_reject_duplicate_fields(self):
        with self.assertRaises(ValueError):
            json.loads('{"sections":[],"sections":[]}',object_pairs_hook=nc.unique)

    def test_reject_active_labels(self):
        for s in ('=A1',' @a','-123','+7','{=a}','https://example.invalid','mailto:example','a\nb','_x000D_'):
            with self.subTest(s=s), self.assertRaises(ValueError):
                nc.safe_label(s)
        self.assertEqual(nc.safe_label('香港區'),'香港區')

    def test_wrong_shape_or_value(self):
        for val in (False,'4',{},float('nan'),float('inf'),-2,1.002,[2,3]):
            with self.subTest(value=val), self.assertRaises(ValueError):
                nc.values({'kind':'bars','rows':[{'label':'A','value':val},{'label':'B','value':5}]})

    def test_pagination(self):
        data = {'sections':[{'id':'x','slides':[{}, {'exhibit':{'kind':'bars','rows':[{}]*8}},
                                      {'exhibit':{'kind':'table','rows':[{}]*24}},
                                      {'exhibit':{'kind':'line'}}]}],'orders':[['x']],'order':0}
        result = nc.pages(data)
        self.assertEqual(len(result),7)
        self.assertFalse(any(item[1] for item in result[:-1]))
        self.assertEqual(result[-1][1]['kind'],'line')


@unittest.skipUnless(os.environ.get('TONE_CHART_BROWSER')=='1','Enable the offline browser test')
class RoundTrip(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from playwright.sync_api import sync_playwright
        network = []
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='msedge',headless=True)
            page = browser.new_page(offline=True)
            page.on('request',lambda r: network.append(1) if r.url.startswith(('http:', 'https:')) else None)
            page.goto((SKILL/'studio/index.html').as_uri())
            cls.project = page.evaluate(r'''() => {
      const c=ToneCharts,p=Tone.sample(),section=p.sections[0],first=section.slides[0];
      p.brand.heading='Georgia';p.brand.paragraph='Arial';
      p.order=0;p.orders=[[section.id]];p.sections=[section];
      const canvas=document.createElement('canvas');canvas.width=64;canvas.height=36;
      const g=canvas.getContext('2d');g.fillStyle='#1D4E52';g.fillRect(0,0,64,36);
      const image={selected:0,options:[{src:canvas.toDataURL()}]};
      const removed={selected:0,options:[{src:'PRIVATE-REMOVED'}]};
      first.slots=[image];section.slides=[first];
      for (const [id,title,body,focus] of [
        ['bars','The bay led in ticket sales','The bay sold 18 more tickets than the harbour.','Bay'],
        ['column','The museum drew 79 visitors','The station came second with 57.','Museum'],
        ['line','Orders rose from 46 to 79','Only March recorded a dip.','Jun'],
        ['doughnut','Direct orders led with 42%','Search made up a further 31%.','Direct'],
        ['pie','Direct orders led with 42%','Search made up a further 31%.','Direct'],
        ['stacked','May reached 89 orders','Group A contributed 44.','May'],
        ['radar','Speed fell 22 points short','Retention also missed its goal.','Speed'],
        ['bars','The bay reached 64%','The harbour followed at 46%.','Bay']
      ]) {
        const spec=c.list().find(x=>x.id===id);
        const rows=spec?c.parse(c.format(spec.sample),spec):[{label:'Bay',value:64},{label:'Harbour',value:46},{label:'Station',value:30}];
        const unit=spec?spec.unit:section.slides.length>2?'%':'tickets';
        section.slides.push({id:id+section.slides.length,title,body,slots:[removed],background:image,exhibit:{kind:id,title:spec?spec.label:'Weekend visits',unit,source:'Fictional example',basis:'Observed',rows,slot:0,focus,draft:'PRIVATE-DRAFT'}});
      }
      window.testProject=p;return p;
    }''')
            with page.expect_download() as event:
                page.evaluate('ToneExport.pptx(testProject)')
            cls.raw = event.value.path().read_bytes()
            cls.multi = page.evaluate("""() => {
              const slide = testProject.sections[0].slides[3];
              slide.title='All four teams grew';
              slide.body='Team C finished on nine orders.';
              slide.exhibit.rows=[
                {label:'Jan',value:[2,1,5,3]},
                {label:'Feb',value:[3,2,6,5]},
                {label:'Mar',value:[5,4,9,8]}];
              slide.exhibit.focus='Mar';
              return testProject;
            }""")
            with page.expect_download() as event:
                page.evaluate('ToneExport.pptx(testProject)')
            cls.multi_raw = event.value.path().read_bytes()
            cls.zero = page.evaluate("""() => {
              const slides=testProject.sections[0].slides;
              const column=slides[2].exhibit, stack=slides[6].exhibit;
              column.rows=[{label:'A',value:0},{label:'B',value:10},{label:'C',value:20}];
              column.focus='C';
              stack.rows=[{label:'Jan',value:[0,10]},{label:'Feb',value:[20,0]},{label:'Mar',value:[0,0]}];
              stack.focus='Feb';
              return testProject;
            }""")
            with page.expect_download() as event:
                page.evaluate('ToneExport.pptx(testProject)')
            cls.zero_raw = event.value.path().read_bytes()
            cls.rounding = page.evaluate("""() => {
              testProject.sections[0].slides[3].exhibit.rows=[
                {label:'Jan',value:0},{label:'Feb',value:50000.01},{label:'Mar',value:100000}];
              return testProject;
            }""")
            with page.expect_download() as event:
                page.evaluate('ToneExport.pptx(testProject)')
            cls.rounding_raw = event.value.path().read_bytes()
            browser.close()
        if network:
            raise AssertionError('Unexpected HTTP request')

    def test_native(self):
        output,kinds = nc.export(self.raw,self.project,list(range(2,10)))
        self.assertEqual(set(kinds),set(nc.KINDS))
        deck = Presentation(BytesIO(output))
        self.assertEqual(len(deck.slides),9)
        for i,(slide,kind) in enumerate(zip(list(deck.slides)[1:],kinds),1):
            graphs = [s.chart for s in slide.shapes if s.has_chart]
            self.assertEqual(len(graphs),1)
            chart = graphs[0]
            self.assertEqual(chart.chart_type,nc.KINDS[kind][1])
            x = self.project['sections'][0]['slides'][i]['exhibit']
            labels,data = nc.values(x)
            self.assertEqual([category.label for category in chart.plots[0].categories],labels)
            self.assertEqual(len(chart.series),len(data[0]))
            for j,series in enumerate(chart.series):
                self.assertEqual(list(series.values),[r[j]/100 if x['unit']=='%' else r[j] for r in data])

    def test_four_lines(self):
        output,_ = nc.export(self.multi_raw,self.multi,[4])
        chart = next(s.chart for s in Presentation(BytesIO(output)).slides[3].shapes if s.has_chart)
        self.assertEqual(len(chart.series),4)
        self.assertEqual([s.name for s in chart.series],list('ABCD'))
        self.assertEqual(list(chart.series[2].values),[5,6,9])
        stale = copy.deepcopy(self.multi)
        stale['sections'][0]['slides'][3]['exhibit']['rows'][1]['value'][3] += 1
        with self.assertRaises(ValueError):
            nc.export(self.multi_raw,stale,[4])

    def test_zero_column_category(self):
        output,_ = nc.export(self.zero_raw,self.zero,[3])
        chart = next(s.chart for s in Presentation(BytesIO(output)).slides[2].shapes if s.has_chart)
        self.assertEqual(list(chart.series[0].values),[0,10,20])
        stale = copy.deepcopy(self.zero)
        rows = stale['sections'][0]['slides'][2]['exhibit']['rows']
        rows[0]['value'],rows[1]['value'] = 10,0
        with self.assertRaises(ValueError):
            nc.export(self.zero_raw,stale,[3])

    def test_zero_stacked_series(self):
        output,_ = nc.export(self.zero_raw,self.zero,[7])
        chart = next(s.chart for s in Presentation(BytesIO(output)).slides[6].shapes if s.has_chart)
        self.assertEqual([list(s.values) for s in chart.series],[[0,20,0],[10,0,0]])
        for change in ('swap-series','swap-categories','extra-zero-series'):
            stale = copy.deepcopy(self.zero)
            rows = stale['sections'][0]['slides'][6]['exhibit']['rows']
            if change=='swap-series':
                rows[0]['value'] = [10,0]
            elif change=='swap-categories':
                rows[1]['value'],rows[2]['value'] = [0,0],[20,0]
            else:
                for row in rows:
                    row['value'].append(0)
            with self.subTest(change=change),self.assertRaises(ValueError):
                nc.export(self.zero_raw,stale,[7])

    def test_ambiguous_stacked_palette(self):
        with ZipFile(BytesIO(self.zero_raw)) as raw:
            files = {p:raw.read(p) for p in raw.namelist()}
        slide = 'ppt/slides/slide7.xml'
        self.assertIn(b'66767A',files[slide])
        files[slide] = files[slide].replace(b'66767A',b'103F42')
        temp = BytesIO()
        with ZipFile(temp,'w') as out:
            for k,v in files.items():
                out.writestr(k,v)
        with self.assertRaises(ValueError):
            nc.export(temp.getvalue(),self.zero,[7])

    def test_line_precision(self):
        stale = copy.deepcopy(self.rounding)
        stale['sections'][0]['slides'][3]['exhibit']['rows'][1]['value']=50000
        with self.assertRaises(ValueError):
            nc.export(self.rounding_raw,stale,[4])

    def test_bar_label_boundaries(self):
        stale = copy.deepcopy(self.project)
        stale['sections'][0]['slides'][1]['exhibit']['rows'][1]['label']='Har bour'
        with self.assertRaises(ValueError):
            nc.export(self.raw,stale,[2])

    def test_missing_leading_category(self):
        for number in (5,6,8):
            stale = copy.deepcopy(self.project)
            chart = stale['sections'][0]['slides'][number-1]['exhibit']
            chart['rows'].pop(0)
            chart['focus'] = ''
            with self.subTest(slide=number),self.assertRaises(ValueError):
                nc.export(self.raw,stale,[number])

    def test_minimum_embedded_data(self):
        output,_ = nc.export(self.raw,self.project,[3])
        with ZipFile(BytesIO(output)) as converted, ZipFile(BytesIO(self.raw)) as raw:
            embedded = [k for k in converted.namelist() if k.endswith('.xlsx')]
            self.assertEqual(len(embedded),1)
            for part in raw.namelist():
                if part not in (nc.TYPES,'ppt/slides/slide3.xml','ppt/slides/_rels/slide3.xml.rels'):
                    self.assertEqual(converted.read(part),raw.read(part))
            with ZipFile(BytesIO(converted.read(embedded[0]))) as workbook:
                data = b''.join(workbook.read(n) for n in workbook.namelist())
                self.assertIn(b'Museum',data)
                for forbidden in (b'Bay',b'PRIVATE-',b'Tidal Form',b'Fictional example',b'TargetMode="External"',b'<f>'):
                    self.assertNotIn(forbidden,data)
                sheet = nc.parse(workbook.read('xl/worksheets/sheet1.xml'))
                cells = sheet.xpath('//*[local-name()="c" and starts-with(@r,"B") and @r!="B1"]/*[local-name()="v"]/text()')
                self.assertEqual(list(map(float,cells)),[38,57,45,79])

    def test_wrong_deck_or_rows(self):
        for i in range(1,9):
            project = copy.deepcopy(self.project)
            row = project['sections'][0]['slides'][i]['exhibit']['rows'][1]
            if isinstance(row['value'],list):
                row['value'][0]+=1
            else:
                row['value']+=1
            with self.subTest(i=i), self.assertRaises(ValueError):
                nc.export(self.raw,project,[i+1])

    def test_bad_selection(self):
        for choice in ([],[False],[1],[2,2],[0],[10]):
            with self.subTest(slides=choice),self.assertRaises(ValueError):
                nc.export(self.raw,self.project,choice)

    def test_reject_unexpected_content(self):
        with ZipFile(BytesIO(self.raw)) as raw:
            files = {p:raw.read(p) for p in raw.namelist()}
        rels = 'ppt/slides/_rels/slide1.xml.rels'
        for name,blob in [('ppt/vbaProject.bin',b'no'),('docProps/core.xml',b'<x/>'),
                          ('../bad',b''),('ppt/embeddings/data.xlsx',b''),
                          (rels,files[rels].replace(b' Target=',b' TargetMode="External" Target=')),
                          (rels,files[rels].replace(b'../media/image1.jpg',b'https://example.invalid')),
                          ('ppt/slides/slide1.xml',files['ppt/slides/slide1.xml'].replace(b'<p:sld ',b'<p:sld show="0" '))]:
            temp = BytesIO()
            with ZipFile(temp,'w') as changed:
                for key,data in {**files,name:blob}.items():
                    changed.writestr(key,data)
            with self.subTest(name=name), self.assertRaises(ValueError):
                nc.export(temp.getvalue(),self.project,[2])


if __name__=='__main__':
    unittest.main()
