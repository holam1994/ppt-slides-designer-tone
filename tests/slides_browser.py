"""Check the fictional sample locally. Never open Google or run a cloud script."""
import argparse
import base64
import io
import json
import posixpath
import re
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image
from playwright.sync_api import sync_playwright, expect
from pptx import Presentation

STUDIO = Path(__file__).resolve().parents[1] / "plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html"


def check(page, evidence):
    failures = []
    page.on('request', lambda r: failures.append('External request') if r.url.startswith(('http:', 'https:')) else None)
    page.on('pageerror', lambda error: failures.append(str(error)))
    page.goto(STUDIO.as_uri())
    page.set_default_timeout(6000)
    page.click('#order-tab')
    page.get_by_text('Use order 2', exact=True).click()
    page.click('#next')
    active = page.locator('#slide').get_attribute('aria-label').split()[0]
    page.click('#google-slides')
    expect(page.locator('#slides-close')).to_be_focused()
    expect(page.locator('#slides-count')).to_have_text('Order 2 · 6 slides')

    def file(selector, name):
        with page.expect_download() as request:
            page.click(selector)
        downloaded = request.value
        assert downloaded.suggested_filename == name
        if evidence:
            downloaded.save_as(evidence / name)
        return downloaded.path().read_bytes()

    deck = file('#slides-pptx', 'presentation.pptx')
    presentation = Presentation(io.BytesIO(deck))
    assert len(presentation.slides) == 6
    assert presentation.slide_width * 9 == presentation.slide_height * 16
    assert any(active in getattr(shape, 'text', '') for shape in presentation.slides[1].shapes)
    with zipfile.ZipFile(io.BytesIO(deck)) as archive:
        assert archive.testzip() is None
        assert len([p for p in archive.namelist() if p.startswith('ppt/media/')]) == 10
        assert not any(p.startswith('docProps/') for p in archive.namelist())
        assert all(b'TargetMode="External"' not in archive.read(p) for p in archive.namelist() if p.endswith('.rels'))
        types = ET.fromstring(archive.read('[Content_Types].xml'))
        overrides = {t.get('PartName'): t.get('ContentType') for t in types.findall('{*}Override')}
        assert any(t.get('Extension') == 'jpg' and t.get('ContentType') == 'image/jpeg' for t in types)
        for n in range(1, 7):
            path = f'ppt/slides/slide{n}.xml'
            assert overrides['/' + path].endswith('presentationml.slide+xml')
            slide = ET.fromstring(archive.read(path))
            refs = ET.fromstring(archive.read(f'ppt/slides/_rels/slide{n}.xml.rels'))
            targets = {rel.get('Id'): posixpath.normpath('ppt/slides/' + rel.get('Target')) for rel in refs}
            assert len(targets) == len(refs) and all(part in archive.namelist() for part in targets.values())
            for image in slide.iterfind('.//{*}blip'):
                key = image.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed')
                assert targets[key].startswith('ppt/media/')
    page.click('#slides-native summary')
    expect(page.locator('#slides-one')).to_have_text('Slide 2 script (.txt)')

    def script(selector, name):
        code = file(selector, name).decode('utf-8')
        assert code.startswith('/** @OnlyCurrentDoc */')
        assert not re.search(r'UrlFetchApp|DriveApp|http[s]?://|openById|SECRET', code)
        data = code.split(',pages:[\n', 1)[1].split(',\n\n  ]};', 1)[0]
        return json.loads('[' + data + ']')

    full = script('#slides-all', 'tone-slides.txt')
    single = script('#slides-one', 'tone-slide-2.txt')
    assert len(full) == 6 and single == full[1:2]
    assert any(active in item.get('text', '') for item in single[0])
    pics = [item for row in full for item in row if item['kind'] == 'image']
    assert len(pics) == 10
    for pic in pics:
        image = Image.open(io.BytesIO(base64.b64decode(''.join(pic['jpeg']), validate=True)))
        assert image.format == 'JPEG' and image.size == (round(pic['w']), round(pic['h']))
        image.verify()
    page.keyboard.press('Escape')
    expect(page.locator('#google-slides')).to_be_focused()
    page.click('#share')
    expect(page.locator('#share-close')).to_be_focused()
    expect(page.locator('#share-count')).to_have_text('Order 2 · 6 slides')
    # Pause image encoding to check that cancelling cannot start a stale download.
    cancelled = []
    def record_download(event):
        cancelled.append(event.suggested_filename)
    page.on('download', record_download)
    page.evaluate("""() => {
        const orig = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function (...args) {
            HTMLCanvasElement.prototype.toBlob = orig;
            window.resumeExport = () => orig.apply(this,args);
        };
    }""")
    page.click('#share-download')
    expect(page.locator('#share-close')).to_have_text('Cancel')
    page.keyboard.press('Escape')
    page.wait_for_function('typeof window.resumeExport === "function"')
    page.evaluate('window.resumeExport()')
    expect(page.locator('#status')).to_have_text('Download cancelled.')
    page.remove_listener('download', record_download)
    assert not cancelled
    page.click('#share')
    share = file('#share-download', 'presentation-safe-share.pptx')
    flat = Presentation(io.BytesIO(share))
    assert len(flat.slides) == 6
    assert all(len(slide.shapes) == 1 and slide.shapes[0].image.ext == 'png' for slide in flat.slides)
    expect(page.locator('#share-status')).to_contain_text('Nothing was uploaded')
    page.keyboard.press('Escape')
    expect(page.locator('#share')).to_be_focused()
    for width in (1280, 960, 720, 414, 375, 320):
        page.set_viewport_size({'width': width, 'height': 760})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        page.tap('#share')
        expect(page.locator('#share-download')).to_be_in_viewport()
        assert page.locator('#share-dialog').evaluate('d => d.scrollWidth <= d.clientWidth'), width
        if evidence and width in (1280, 375):
            page.mouse.move(0, 0)
            page.screenshot(path=evidence / f'share-{width}.png')
        page.tap('#share-close')
        page.tap('#google-slides')
        page.tap('#slides-native summary')
        expect(page.locator('#slides-all')).to_be_in_viewport()
        expect(page.locator('#slides-one')).to_be_in_viewport()
        assert page.locator('#slides-dialog').evaluate('d => d.scrollWidth <= d.clientWidth'), width
        if evidence and width in (1280, 375):
            page.screenshot(path=evidence / f'export-{width}.png')
        page.tap('#slides-close')
    data = page.evaluate("() => ({brand: Tone.sample().brand, title: 'Fictional sheet'})")
    page.once('dialog', lambda d: d.accept() if d.message.startswith('Discard unsaved changes') else d.dismiss())
    page.set_input_files('#project', {'name': 'sheet.json', 'mimeType': 'application/json',
                                      'buffer': json.dumps(data).encode()})
    expect(page.locator('#title')).to_have_text('Fictional sheet')
    expect(page.locator('#google-slides')).to_be_hidden()
    expect(page.locator('#pptx')).to_be_hidden()
    expect(page.locator('#share')).to_be_hidden()
    assert not failures, failures
    print('Offline Google Slides handoff passed. Valid PowerPoint, deck and slide scripts, 7 foregrounds, 3 content backgrounds, 6 widths, keyboard and touch.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--channel', default='msedge')
    parser.add_argument('--evidence', type=Path)
    args = parser.parse_args()
    if args.evidence:
        args.evidence.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as automation:
        browser = automation.chromium.launch(channel=args.channel, headless=True)
        try:
            check(browser.new_page(offline=True, has_touch=True, reduced_motion='reduce'), args.evidence)
        finally:
            browser.close()
