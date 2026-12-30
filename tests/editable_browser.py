"""Offline gallery checks against actual OOXML using fictional data only."""
import argparse
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from playwright.sync_api import sync_playwright
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE

ENTRY = (Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone'
         / 'skills/html-to-ppt-google-slides-canva/studio/index.html')
NS = {'p': 'http://schemas.openxmlformats.org/presentationml/2006/main',
      'a': 'http://schemas.openxmlformats.org/drawingml/2006/main'}


def check(page, entry, evidence):
    failures = []
    page.on('request', lambda req: failures.append('Network access')
            if req.url.startswith(('http:', 'https:')) else None)
    page.on('pageerror', lambda exc: failures.append(str(exc)))
    page.goto(entry.resolve().as_uri())
    expected = page.evaluate(r"""async () => {
      const c=ToneCharts,p=Tone.sample(),section=p.sections[0],first=section.slides[0];
      p.brand.heading='Georgia';
      p.brand.paragraph='Arial';
      p.order=0;p.orders=[[section.id]];p.sections=[section];
      const canvas=document.createElement('canvas');
      canvas.width=64;canvas.height=36;
      const g=canvas.getContext('2d');
      g.fillStyle='#1D4E52';g.fillRect(0,0,64,36);
      const image={selected:0,options:[{src:canvas.toDataURL()}]};
      const removed={selected:0,options:[{src:'PRIVATE-REMOVED'}]};
      first.slots=[image];section.slides=[first];
      const expected=[];
      for (const spec of c.list()) {
        const rows=c.parse(c.format(spec.sample),spec);
        if (spec.id==='dumbbell') {
          rows[0].label='A & <B>';
          rows[1].label='مبيعات';
        }
        const labels=[],focus=rows[0].label;
        // Observe the unmodified preview's actual labels independently.
        const original=CanvasRenderingContext2D.prototype.fillText;
        try {
          CanvasRenderingContext2D.prototype.fillText=function(value,...args) {
            if (value && !(args[2]<=0)) labels.push(String(value));
            return original.call(this,value,...args);
          };
          c.render(spec,rows.map(c.fields),spec.unit,focus);
        } finally {CanvasRenderingContext2D.prototype.fillText=original;}
        const slot=spec.id==='pie'?1:0;
        const pair=slot===1||spec.id==='doughnut';
        const slide={id:spec.id,title:'Three\nlines of\ninsight',body:'A separate paragraph.',
          slots:pair?(slot?[image,removed]:[removed,image]):[removed],background:image,
          exhibit:{kind:spec.id,title:spec.label,unit:spec.unit,source:'Fictional survey & notes',
            basis:'Observed',rows,slot,focus,draft:'PRIVATE-DRAFT'}};
        section.slides.push(slide);
        const scene=await ToneExport.layout(p,section,slide);
        const title=scene.find(i=>i.lines?.[0]==='Three');
        const body=scene.find(i=>i.lines?.[0]==='A separate paragraph.');
        if (title.lines.length!==3 || body.y-title.y-title.h<40) throw Error('Title clearance '+spec.id);
        const f=ToneExport.regions(section,slide);
        if (pair && !(f[0].x+f[0].w<f[1].x && f[slot].w===698)) throw Error('Wrong slot');
        expected.push({kind:spec.id,labels,pair,slot});
      }
      window.testProject=p;
      return expected;
    }""")
    assert len(expected) == 35
    for method in ('pptx', 'portablePptx', 'safePptx'):
        with page.expect_download(timeout=90000) as event:
            page.evaluate('method=>ToneExport[method](testProject)', method)
        path = event.value.path()
        if evidence:
            evidence.mkdir(parents=True, exist_ok=True)
            event.value.save_as(evidence / (method+'.pptx'))
        deck = Presentation(path)
        assert len(deck.slides) == 36
        assert (deck.slide_width, deck.slide_height) == (12192000, 6858000)
        with ZipFile(path) as z:
            assert z.testzip() is None
            assert not any(n.startswith(('ppt/embeddings/', 'docProps/', 'ppt/notes', 'customXml/')) for n in z.namelist())
            content = b''.join(z.read(n) for n in z.namelist() if n.endswith(('.xml', '.rels')))
            assert not any(s in content for s in (b'PRIVATE-', b'TargetMode="External"', b'NaN', b'Infinity'))
            if method == 'safePptx':
                assert b'<a:t>' not in content and b'Georgia' not in content
            for i, spec in enumerate(expected, start=2):
                root = ET.fromstring(z.read(f'ppt/slides/slide{i}.xml'))
                shapes = deck.slides[i-1].shapes
                ids = [e.get('id') for e in root.findall('.//p:cNvPr', NS)]
                assert len(ids) == len(set(ids)), spec['kind']
                pics = root.findall('.//p:pic', NS)
                group = root.find('.//p:grpSp', NS)
                if method == 'safePptx':
                    assert group is None and len(shapes) == len(pics) == 1
                    continue
                assert len(pics) == 1 + spec['pair'] + (method == 'portablePptx')
                for p in root.findall('.//a:pPr', NS):
                    assert p.find('a:spcAft/a:spcPts', NS).get('val') == '0'
                if method == 'portablePptx':
                    assert group is None
                    continue
                assert group is not None
                native = next(s for s in shapes if s.shape_type == MSO_SHAPE_TYPE.GROUP)
                assert native.width == 640*9525 and native.height == 380*9525
                assert native.left == (73 if spec['kind'] == 'doughnut' else 563)*9525
                labels = [s.text for s in native.shapes if s.has_text_frame and s.text]
                assert labels and labels == spec['labels'], (spec['kind'], labels, spec['labels'])
                assert len(native.shapes) > len(labels)+1, spec['kind']
                assert not group.findall('.//p:pic', NS)
                if spec['kind'] == 'dumbbell':
                    assert group.find('.//a:pPr[@rtl="1"]', NS) is not None
                if spec['kind'] in ('gauge', 'sankey', 'pie', 'doughnut'):
                    assert group.find('.//a:cubicBezTo', NS) is not None
    assert not failures, failures
    print('All 35 gallery plots passed editable, portable and Safe Share checks.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--entry', type=Path, default=ENTRY)
    parser.add_argument('--evidence', type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge', headless=True)
        check(browser.new_page(offline=True, reduced_motion='reduce'), args.entry, args.evidence)
        browser.close()
