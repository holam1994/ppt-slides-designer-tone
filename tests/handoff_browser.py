"""Run the first-open and Canva import checks offline with the fictional sample."""
import argparse
import io
import json
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright, expect
from pptx import Presentation

STUDIO = Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html'


def check(page, entry, evidence):
    failures = []
    page.on('pageerror', lambda error: failures.append(str(error)))
    page.on('request', lambda r: failures.append('External request') if r.url.startswith(('http:', 'https:')) else None)
    page.goto(entry.resolve().as_uri())
    page.set_default_timeout(9000)
    loc = page.locator
    expect(loc('#state')).to_contain_text('HTML private')
    expect(loc('#export-choices')).to_be_visible()
    for selector in ['#pptx', '#google-slides', '#canva', '#share']:
        expect(loc(selector)).to_be_visible()
    for width in [1360, 960, 540, 390, 320]:
        page.set_viewport_size({'width': width, 'height': 924})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        expect(loc('#canva')).to_be_in_viewport()
        if evidence and width in (1360, 390):
            page.screenshot(path=evidence / f'choices-{width}.png')
        page.tap('#canva')
        expect(loc('#canva-close')).to_be_focused()
        assert loc('#canva-dialog').evaluate('d => d.scrollWidth <= d.clientWidth')
        expect(loc('#canva-privacy')).to_contain_text('permission')
        expect(loc('#canva-pptx')).to_be_in_viewport()
        if evidence and width in (1360, 390):
            page.screenshot(path=evidence / f'canva-{width}.png')
        page.keyboard.press('Escape')
        expect(loc('#canva')).to_be_focused()

    page.set_viewport_size({'width': 1360, 'height': 924})
    page.click('#order-tab')
    page.get_by_text('Use order 2', exact=True).click()
    expect(loc('#state')).to_contain_text('Save private JSON')
    active = loc('#slide').get_attribute('aria-label').split()[0]
    page.click('#canva')
    expect(loc('#canva-count')).to_contain_text('Order 2')
    files = []
    page.on('download', lambda d: files.append(d.suggested_filename))
    page.evaluate("""() => {
      const original = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (...args) {
        HTMLCanvasElement.prototype.toBlob = original;
        window.resumeExport = () => original.apply(this,args);
      };
    }""")
    page.click('#canva-pptx')
    page.wait_for_function('typeof window.resumeExport === "function"')
    page.keyboard.press('Escape')
    page.evaluate('window.resumeExport()')
    expect(loc('#status')).to_have_text('Download cancelled.')
    assert not files

    page.click('#canva')
    with page.expect_download() as request:
        page.click('#canva-pptx')
    deck = request.value.path().read_bytes()
    assert request.value.suggested_filename == 'presentation.pptx'
    slides = Presentation(io.BytesIO(deck)).slides
    assert len(slides) == 6 and any(active in getattr(shape, 'text', '') for shape in slides[0].shapes)
    with zipfile.ZipFile(io.BytesIO(deck)) as archive:
        assert archive.testzip() is None
        assert all(b'TargetMode="External"' not in archive.read(n) for n in archive.namelist() if n.endswith('.rels'))
    expect(loc('#canva-status')).to_contain_text('Nothing was sent to Canva')
    page.click('#canva-close')
    page.once('dialog', lambda d: d.accept() if d.message.startswith('Discard unsaved changes') else d.dismiss())
    brand = page.evaluate('Tone.sample().brand')
    page.set_input_files('#project', {'name':'sheet.json','mimeType':'application/json',
                                     'buffer':json.dumps({'title':'Fictional sheet','brand':brand}).encode()})
    expect(loc('#title')).to_have_text('Fictional sheet')
    expect(loc('#export-choices')).to_be_hidden()
    assert not failures, failures
    print('Passed offline export choices at five widths, keyboard, cancellation, ordered Canva PPTX and sheet-only state.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--entry', type=Path, default=STUDIO)
    parser.add_argument('--evidence', type=Path)
    args = parser.parse_args()
    if args.evidence:
        args.evidence.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge', headless=True)
        try:
            check(browser.new_page(offline=True, has_touch=True, reduced_motion='reduce'), args.entry, args.evidence)
        finally:
            browser.close()
