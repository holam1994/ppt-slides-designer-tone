"""Offline PowerPoint theme tests. Only generated fixtures are read."""
import argparse
from base64 import b64encode
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

from playwright.sync_api import sync_playwright
from pptx import Presentation

STUDIO = (Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone'
          / 'skills/html-to-ppt-google-slides-canva/studio/index.html')
THEME = """<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PRIVATE">
  <a:themeElements><a:clrScheme name="PRIVATE">
  <a:dk1><a:sysClr val="windowText" lastClr="132b34"/></a:dk1>
  <a:lt1><a:srgbClr val="fffcfa"/></a:lt1>
  <a:accent1><a:srgbClr val="902510"/></a:accent1></a:clrScheme>
  <a:fontScheme name="PRIVATE">
  <a:majorFont><a:latin typeface="Georgia"/></a:majorFont>
  <a:minorFont><a:latin typeface="Aptos"/></a:minorFont>
  </a:fontScheme></a:themeElements></a:theme>"""
RELS = """<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme"
  Id="rId2" Target="../theme/theme2.xml"/></Relationships>"""


def package(theme=THEME, rels=RELS, extra=None, compression=ZIP_DEFLATED, second=None):
    out = BytesIO()
    with ZipFile(out, 'w', compression) as archive:
        archive.writestr('[Content_Types].xml', '<Types/>')
        archive.writestr('ppt/presentation.xml', '<presentation/>')
        archive.writestr('ppt/slides/slide1.xml', 'PRIVATE')
        # These are deliberately invalid. A reader touching them would fail.
        archive.writestr('ppt/notesSlides/notesSlide1.xml', '<!DOCTYPE PRIVATE>')
        archive.writestr('ppt/theme/theme1.xml', 'PRIVATE')
        archive.writestr('ppt/slideMasters/slideMaster1.xml', '<master/>')
        if rels:
            archive.writestr('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels)
        if second:
            archive.writestr('ppt/slideMasters/slideMaster2.xml', '<master/>')
            archive.writestr('ppt/slideMasters/_rels/slideMaster2.xml.rels', second)
        if theme:
            archive.writestr('ppt/theme/theme2.xml', theme)
        if extra:
            archive.writestr(extra, 'PRIVATE')
    return out.getvalue()


def check(page):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda req: errors.append('external') if req.url.startswith(('http:', 'https:')) else None)
    page.goto(STUDIO.as_uri())
    assert page.evaluate('typeof window.ToneTheme?.read === "function"')

    def read(data, extension='.pptx', error=False):
        result = page.evaluate("""async ([name,raw]) => {
          const f=new File([Uint8Array.from(atob(raw), c=>c.charCodeAt(0))], name);
          try { return await ToneTheme.read(f); }
          catch(e) { return {error:e.message}; }
        }""", ['PRIVATE'+extension, b64encode(data).decode()])
        assert 'PRIVATE' not in str(result)
        assert error == ('error' in result), result
        return result

    # A real presentation with speaker notes and a separate notes master.
    stream = BytesIO()
    deck = Presentation()
    slide = deck.slides.add_slide(deck.slide_layouts[6])
    slide.notes_slide.notes_text_frame.text = 'PRIVATE'
    deck.save(stream)
    assert read(stream.getvalue())['primary'] == '#000000'
    expected = dict(primary='#132B34', paper='#FFFCFA', accent='#902510',
                    heading='Georgia', paragraph='Aptos', warnings=[])
    assert read(package()) == expected
    # A Studio export must preserve the exact selected colour and type roles.
    with page.expect_download() as exported:
        page.evaluate("""async roles => {
          const p=Tone.sample();
          p.brand.colors=[roles.primary,roles.paper,roles.accent];
          p.brand.heading=roles.heading;
          p.brand.paragraph=roles.paragraph;
          await ToneExport.pptx(p);
        }""", expected)
    assert read(exported.value.path().read_bytes()) == expected
    assert read(package(compression=ZIP_STORED), '.POTX') == expected
    assert read(package(second=RELS.replace('../theme/', '/ppt/theme/'))) == expected
    assert 'several' in read(package(second=RELS.replace('theme2', 'theme1')), error=True)['error']
    limited = read(package(THEME.replace('132b34', 'fffcfa').replace('902510', 'ffffff')
                           .replace('Georgia', 'PRIVATE&amp;?').replace('Aptos', '思源黑体')))
    assert limited['paragraph'] == '思源黑体' and limited['heading'] == 'Arial'
    assert len(limited['warnings']) == 3
    read(package(), '.pptm', True)
    for data in [
            b'PRIVATE', b'', package()[:-4], package(theme=None), package(rels=None),
            package(extra='ppt/vbaProject.bin'), package(extra='ppt/activeX/control.xml'),
            package(extra='PPT/THEME/THEME2.XML'), package(extra='../PRIVATE'),
            package(rels=RELS.replace('Target=', 'TargetMode="External" Target=')),
            package(rels=RELS.replace('../theme/', 'https://example.invalid/')),
            package('<!DOCTYPE x>'+THEME), package(THEME.replace('902510', 'ZZZZZZ')),
            package(THEME.replace('drawingml/2006/main', 'other')),
            package(THEME.replace('a:accent1', 'a:dk1')),
            package(THEME+' '*(512*1024)),
            package(compression=ZIP_STORED).replace(b'902510', b'903510')]:
        read(data, error=True)
    assert page.evaluate("""async () => {
      const oversized=new File([new Uint8Array(32*1024*1024+1)], 'file.pptx');
      try { await ToneTheme.read(oversized); }
      catch(e) { return e.message.includes('32 MiB'); }
    }""")
    assert not errors, errors
    print('Offline theme reading passed for PPTX/POTX, roles, font safeguards, multiple masters and rejected files.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--channel', default='msedge')
    with sync_playwright() as browser:
        app = browser.chromium.launch(channel=parser.parse_args().channel, headless=True)
        try:
            check(app.new_page(offline=True))
        finally:
            app.close()
