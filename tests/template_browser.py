"""Test local templates in memory. Optional evidence goes in a fresh private directory."""
import argparse
import json
import re
import sys
from base64 import b64encode
from copy import deepcopy
from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZIP_DEFLATED

from playwright.sync_api import sync_playwright, expect
from pptx import Presentation
from theme_browser import STUDIO, THEME

sys.path.insert(0, str(STUDIO.parents[1] / 'scripts'))
import html_deck
import pack

REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
NS = f'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="{REL}" ' \
     'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'


def relationships(*pairs):
    return '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(
        f'<Relationship Id="rId{i}" Type="{REL}/{kind}" Target="{path}"/>' for i, (kind, path) in enumerate(pairs, 1)
    ) + '</Relationships>'


def placeholder(kind, index, size='', hidden=0):
    return f'''<p:sp><p:nvSpPr><p:cNvPr id="{index+2}" name="PRIVATE" hidden="{hidden}"/>
      <p:cNvSpPr/><p:nvPr><p:ph type="{kind}" idx="{index}"/></p:nvPr></p:nvSpPr>
      <p:spPr>{size}</p:spPr><p:txBody><a:p><a:r><a:t>PRIVATE</a:t></a:r></a:p></p:txBody></p:sp>'''


def template(bad=False):
    buf = BytesIO()
    colors = ''.join(f'<a:{k}><a:srgbClr val="2244{i:02}"/></a:{k}>' for i, k in enumerate(
        'dk2 lt2 accent2 accent3 accent4 accent5 accent6 hlink folHlink'.split()))
    theme = THEME.replace('</a:clrScheme>', colors + '</a:clrScheme>').replace(
        '</a:majorFont>', '''<a:ea typeface="Fiction EA"/><a:cs typeface="Fiction CS"/>
        <a:font script="Hant" typeface="Fiction TC"/><a:font script="Hans" typeface="Fiction SC"/>
        <a:font script="Jpan" typeface="Fiction JP"/><a:font script="Arab" typeface="Fiction AR"/>
        <a:font script="Thai" typeface="PRIVATE&amp;?"/></a:majorFont>''')
    box = '<a:xfrm><a:off x="100" y="20"/><a:ext cx="800" cy="40"/></a:xfrm>'
    with ZipFile(buf, 'w', ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', '<Types/>')
        z.writestr('ppt/presentation.xml', f'''<p:presentation {NS}><p:sldMasterIdLst>
            <p:sldMasterId r:id="rId2"/><p:sldMasterId r:id="rId1"/></p:sldMasterIdLst>
            <p:sldSz cx="1000" cy="500"/></p:presentation>''')
        z.writestr('ppt/_rels/presentation.xml.rels', relationships(
            ('slideMaster', 'slideMasters/slideMaster1.xml'), ('slideMaster', 'slideMasters/slideMaster2.xml')))
        z.writestr('ppt/notesSlides/notesSlide1.xml', '<!DOCTYPE PRIVATE>')
        z.writestr('ppt/slides/slide1.xml', 'PRIVATE')
        z.writestr('ppt/media/image1.jpeg', 'PRIVATE')
        z.writestr('ppt/theme/theme1.xml', theme)
        z.writestr('ppt/theme/theme2.xml', THEME.replace('Georgia', 'Other Master'))
        z.writestr('ppt/slideMasters/slideMaster2.xml', f'<p:sldMaster {NS}/>')
        z.writestr('ppt/slideMasters/_rels/slideMaster2.xml.rels', relationships(('theme', '../theme/theme2.xml')))
        z.writestr('ppt/slideMasters/slideMaster1.xml', f'''<p:sldMaster {NS}>
            <p:cSld name="PRIVATE"><p:spTree>{placeholder('title',0,box)}</p:spTree></p:cSld>
            <p:sldLayoutIdLst><p:sldLayoutId r:id="rId2"/></p:sldLayoutIdLst></p:sldMaster>''')
        z.writestr('ppt/slideMasters/_rels/slideMaster1.xml.rels', relationships(
            ('theme', '../theme/theme1.xml'), ('slideLayout', 'https://example.invalid/' if bad else '../slideLayouts/slideLayout1.xml')))
        z.writestr('ppt/slideLayouts/slideLayout1.xml', f'''<p:sldLayout {NS}><p:cSld name="PRIVATE">
            <p:spTree>{placeholder('ctrTitle',0)}{placeholder('pic',1,box.replace('y="20"', 'y="120"'))}
            {placeholder('body',2,box,1)}{placeholder('ftr',3,box)}{placeholder('obj',4,box.replace('800','9999'))}
            </p:spTree></p:cSld></p:sldLayout>''')
    return buf.getvalue()


def check(page, evidence=None):
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('request', lambda req: errors.append('external') if req.url.startswith(('https:', 'http:')) else None)
    page.goto(STUDIO.as_uri())
    loc = page.locator

    def read(data):
        return page.evaluate("""async raw=>ToneTheme.masters(new File(
          [Uint8Array.from(atob(raw), c=>c.charCodeAt(0))], 'PRIVATE.potx'))""", b64encode(data).decode())

    def download(button):
        with page.expect_download(timeout=12000) as item:
            page.click(button)
        return item.value.path().read_bytes()

    def upload(data):
        loc('#theme-file').set_input_files({'name': 'PRIVATE.potx', 'mimeType': 'application/octet-stream', 'buffer': data})

    real = BytesIO()
    native = Presentation()
    native.slides.add_slide(native.slide_layouts[6]).notes_slide.notes_text_frame.text = 'PRIVATE'
    native.save(real)
    standard = read(real.getvalue())
    assert 'PRIVATE' not in str(standard)
    assert len(standard[0]['template']['layouts']) >= 6
    deck = page.evaluate('Tone.sample()')
    deck['sections'][0]['title'] = deck['sections'][0]['slides'][0]['title'] = 'Coast 海岸觀察 العربية'
    loc('#project').set_input_files({'name': 'fiction.json', 'mimeType': 'application/json', 'buffer': json.dumps(deck).encode()})
    expect(loc('#open')).to_be_enabled()
    expect(loc('#slide')).to_have_attribute('aria-label', re.compile('海岸觀察'))
    page.click('#design')
    page.click('#design-theme')
    upload(template(bad=True))
    expect(loc('#theme-status')).to_contain_text('Could not read')
    expect(loc('#theme-apply')).to_be_disabled()
    upload(template())
    expect(loc('#theme-master')).to_be_visible()
    expect(loc('#theme-apply')).to_be_disabled()
    loc('#theme-master').select_option('0')
    expect(loc('#theme-details')).to_contain_text('Other Master')
    expect(loc('#theme-layout-field')).to_be_hidden()
    loc('#theme-master').select_option('1')
    expect(loc('#theme-preview')).to_be_visible()
    expect(loc('#theme-details')).to_contain_text('12 colours')
    expect(loc('#theme-han')).to_have_value('Hant')
    loc('#theme-han').select_option('Hans')
    expect(loc('#theme-preview')).to_be_visible()
    loc('#theme-details summary').click()
    expect(loc('#theme-details canvas')).to_be_visible()
    for width in [320, 1360]:
        page.set_viewport_size({'width': width, 'height': 890})
        assert loc('#design-dialog').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        if evidence:
            loc('#design-dialog').screenshot(path=evidence / f'theme-{width}.png')
    if evidence:
        loc('#theme-details canvas').scroll_into_view_if_needed()
        loc('#theme-apply').scroll_into_view_if_needed()
        loc('#design-dialog').screenshot(path=evidence / 'layout.png')
    page.click('#theme-apply')
    saved = json.loads(download('#save'))
    t = saved['brand']['template']
    assert 'PRIVATE' not in str(t) and 'Other Master' not in str(t)
    assert len(t['extraColors']) == 9 and len(t['fonts']) == 6
    assert t['han'] == 'Hans'
    assert t['layouts'] == [[dict(type='ctrTitle', x=10000, y=4000, w=80000, h=8000),
                             dict(type='pic', x=10000, y=24000, w=80000, h=8000)]]
    assert pack.template_fields(t) == t
    assert json.loads(html_deck._project(json.dumps(saved).encode()))['brand']['template'] == t
    assert page.evaluate("""async d=>{
      const p=await Tone.validate(d), b=p.brand;
      return ['海岸','海辺で','العربية','ไทย'].map(x=>ToneTheme.family(b,true,x));
    }""", saved) == ['Fiction SC', 'Fiction JP', 'Fiction AR', 'Fiction CS']
    for changes in [(('layouts', 0, 0, 'x'), 60000), (('layouts', 0, 0, 'type'), 'bad'),
                    (('fonts', 0, 'script'), '"'), (('fonts', 1, 'heading'), '<PRIVATE>'),
                    (('extraColors', 'accent2'), 'bad')]:
        bad = deepcopy(t)
        path, value = changes
        target = bad
        for key in path[:-1]:
            target = target[key]
        target[path[-1]] = value
        assert page.evaluate('x=>{try {ToneTheme.validate(x);return false;} catch {return true;}}', bad)
        try:
            pack.template_fields(bad)
        except pack.PlanError:
            pass
        else:
            raise AssertionError(path)
    data = download('#pptx')
    with ZipFile(BytesIO(data)) as archive:
        assert archive.testzip() is None
        text = '\n'.join(archive.read(name).decode() for name in archive.namelist() if name.endswith(('.xml', '.rels')))
        assert 'PRIVATE' not in text and 'Other Master' not in text
        slide = archive.read('ppt/slides/slide1.xml').decode()
        assert ('<a:latin typeface="Georgia"/><a:ea typeface="Fiction SC"/>' +
                '<a:cs typeface="Fiction AR"/>') in slide
        assert '224408' in archive.read('ppt/theme/theme1.xml').decode()
        assert all(ET.fromstring(archive.read(name)) is not None for name in archive.namelist() if name.endswith('.xml'))
    output = Presentation(BytesIO(data))
    assert len(output.slide_layouts) == 2
    assert len(output.slide_layouts[1].placeholders) == 2
    added = output.slides.add_slide(output.slide_layouts[1])
    assert added.shapes.title is not None and len(added.placeholders) == 2
    assert added.shapes.title.left == output.slide_width // 10
    assert read(data)[0]['template']['layouts'] == t['layouts']
    for button, key, latin, cjk in [('canva', 'canva', 'Montserrat', 'Noto Sans TC'),
                                    ('google-slides', 'slides', 'Roboto', 'Noto Sans SC')]:
        page.click('#'+button)
        expect(loc('#'+key+'-fonts')).to_have_value('original')
        loc('#'+key+'-fonts').select_option('Hant' if key == 'canva' else 'Hans')
        with ZipFile(BytesIO(download('#'+key+'-pptx'))) as z:
            assert 'ppt/slideLayouts/slideLayout2.xml' not in z.namelist()
            assert b'Fiction SC' not in z.read('ppt/theme/theme1.xml')
            assert latin in z.read('ppt/theme/theme1.xml').decode()
            assert cjk in z.read('ppt/slides/slide1.xml').decode()
            assert (b'<a:spcPct val="100000"/>' in z.read('ppt/slides/slide1.xml')) == (key == 'slides')
        page.click('#'+key+'-close')
    assert json.loads(download('#save'))['brand'] == saved['brand']
    page.click('#share')
    with ZipFile(BytesIO(download('#share-download'))) as z:
        assert 'ppt/slideLayouts/slideLayout2.xml' not in z.namelist()
        assert b'Fiction SC' not in z.read('ppt/theme/theme1.xml')
        assert b'224408' not in z.read('ppt/theme/theme1.xml')
    page.click('#share-close')
    if evidence:
        html = evidence / 'fictional-author.html'
        html_deck.build_bytes(json.dumps(saved).encode(), html)
        page.goto(html.as_uri())
        expect(loc('#slide')).to_have_attribute('aria-label', re.compile('海岸觀察'))
        assert json.loads(download('#save'))['brand']['template'] == t
        rendered = download('#pptx')
        assert read(rendered)[0]['template']['layouts'] == t['layouts']
        (evidence / 'fictional-theme.pptx').write_bytes(rendered)
    page.click('#design')
    page.click('#design-theme')
    upload(template())
    expect(loc('#theme-master')).to_be_visible()
    loc('#theme-master').select_option('1')
    loc('#theme-layouts').uncheck()
    page.click('#theme-apply')
    assert not json.loads(download('#save'))['brand']['template']['layouts']
    assert not errors, errors
    print('Offline master choice, 12 colours, script fonts, reusable placeholders, native slide creation, '
          'validation, font handoffs and Safe Share passed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--evidence', type=Path)
    args = parser.parse_args()
    if args.evidence:
        args.evidence = args.evidence.resolve()
        if Path(__file__).resolve().parents[1] in args.evidence.parents:
            parser.error('Use a fresh private directory outside the checkout')
        args.evidence.mkdir(parents=True, exist_ok=False)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge', headless=True)
        try:
            check(browser.new_page(offline=True), args.evidence)
        finally:
            browser.close()
