"""Offline per-slide background checks with fictional source material only."""
import argparse
import io
import json
from pathlib import Path

from PIL import Image
from playwright.sync_api import expect, sync_playwright

SOURCE = Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html'


def check(page, entry, evidence=None):
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('request', lambda req: errors.append('External request') if req.url.startswith(('https:', 'http:')) else None)
    page.set_default_timeout(8000)
    page.goto(entry.as_uri())
    loc = page.locator
    background = loc('#background')
    picker = loc('#picker')
    caption = loc('#picker-label')

    def goto(n):
        loc('#film .thumb').nth(n - 1).click()
        expect(loc('#count')).to_have_text(str(n) + ' / 6')

    def save():
        with page.expect_download() as out:
            page.click('#save')
        return json.loads(out.value.path().read_text(encoding='utf8'))

    def load(project):
        page.set_input_files('#project', {
            'name': 'test.json', 'mimeType': 'application/json',
            'buffer': json.dumps(project).encode('utf8')})
        expect(loc('#count')).to_have_text('1 / 6', timeout=20000)
        expect(loc('#open')).to_be_enabled()

    # A legacy deck should never reveal a previously unused image.
    page.evaluate("""async () => {
      for (const choice of [2,-1]) {
        const raw=Tone.sample(), [opener,body]=raw.sections[0].slides;
        delete body.background;
        const source=opener.slots[0];
        source.selected=choice;
        if (choice===-1) source.upload=body.slots[0].options[2].src;
        const p=await Tone.validate(raw), sec=p.sections[0], detail=sec.slides[1];
        const bg=Tone.background(sec,detail), expected=Tone.active(sec.slides[0].slots[0]);
        const layers=await ToneExport.layout(p,sec,detail);
        if (Tone.active(bg)!==expected || layers.find(o=>o.backdrop).img.src!==expected)
          throw Error('Legacy background changed');
        const saved=JSON.parse(JSON.stringify(p));
        if (choice===-1 && !saved.sections[0].slides[1].background.useOpenerUpload)
          throw Error('Upload duplicated');
        const copy=(await Tone.validate(saved)).sections[0];
        // Validation re-encodes each JPEG. Compare against the same decode pass.
        const restored=Tone.active(copy.slides[0].slots[0]);
        copy.slides[0].slots[0].selected=0;
        if (Tone.active(Tone.background(copy,copy.slides[1]))!==restored || copy.slides[1].background.selected!==choice)
          throw Error('Reload changed the background');
      }
    }""")
    expect(background).to_be_hidden()
    expect(loc('#layout')).to_be_hidden()
    goto(2)
    expect(loc('#layout option')).to_have_text(['Auto', 'Feature', 'Evidence', 'Comparison', 'Statement'])
    loc('#layout').select_option('feature')
    frame = loc('.region').first.bounding_box()
    loc('#layout').select_option('statement')
    assert loc('.region').first.bounding_box()['x'] != frame['x']
    expect(loc('#state')).to_contain_text('Unsaved')
    goto(4)
    expect(loc('#layout option')).to_have_text(['Auto', 'Comparison'])
    expect(background).to_be_visible()
    expect(loc('#regions .region')).to_have_count(2)
    page.wait_for_function("""() => {
        const c = document.querySelector('#film .thumb[aria-current] canvas');
        return c.getContext('2d').getImageData(10,10,1,1).data[3] > 0;
    }""")
    page.evaluate("""() => {
        window.previewBefore = document.querySelector('#slide').toDataURL();
        window.thumbBefore = document.querySelector('#film .thumb[aria-current] canvas').toDataURL();
    }""")

    # Hover an exposed area and move the pointer onto its controls.
    area = loc('#regions')
    point = area.evaluate("""el => {
        const bounds = el.getBoundingClientRect();
        for (let y=8; y<bounds.height; y+=20) for (let x=8; x<bounds.width; x+=20)
          if (document.elementFromPoint(x+bounds.left,y+bounds.top) === el) return {x,y};
    }""")
    assert point
    area.hover(position=point)
    expect(caption).to_have_text('Slide background')
    expect(loc('#images .option')).to_have_count(4)
    page.keyboard.press('Escape')
    expect(background).to_be_focused()
    expect(picker).to_be_hidden()
    page.keyboard.press('Enter')
    expect(loc('#images [aria-pressed=true]')).to_be_focused()
    expect(background).to_have_attribute('aria-expanded', 'true')
    expect(loc('#images .upload')).to_be_visible()
    assert picker.bounding_box()['y'] >= area.bounding_box()['y'] + area.bounding_box()['height']
    choice = loc('#images .option').nth(2)
    if choice.get_attribute('aria-pressed') == 'true':
        choice = loc('#images .option').nth(1)
    choice.focus()
    selected = int(choice.inner_text().split()[-1]) - 1
    choice.press('Enter')
    expect(background).to_be_focused()
    expect(picker).to_be_hidden()
    page.wait_for_function("""() =>
        document.querySelector('#slide').toDataURL() !== window.previewBefore &&
        document.querySelector('#film .thumb[aria-current] canvas').toDataURL() !== window.thumbBefore""")
    data = save()
    opener, detail = data['sections'][1]['slides']
    assert opener['slots'][0]['selected'] == 0
    assert detail['background']['selected'] == selected
    assert [slot['selected'] for slot in detail['slots']] == [0, 0]

    # Crossing a patch of background en route to a photo choice keeps the original target.
    loc('.region').first.hover()
    expect(caption).to_have_text('Image 1')
    option = loc('#images .option').nth(1).bounding_box()
    page.mouse.move(option['x'] + option['width']/2,option['y'] + option['height']/2,steps=24)
    expect(caption).to_have_text('Image 1')
    page.keyboard.press('Escape')

    # A deliberate selection is stable even when a route to the picker crosses a photo.
    background.click()
    loc('.region').last.hover()
    expect(caption).to_have_text('Slide background')
    loc('.region').last.click()
    expect(caption).to_have_text('Image 2')
    loc('#images .option').nth(1).click()
    background.click()
    expect(loc('#images .option').nth(selected)).to_have_attribute('aria-pressed', 'true')
    expect(loc('#credits')).to_contain_text('Background')

    for width in (1366, 940, 720, 390, 320):
        page.set_viewport_size({'width': width, 'height': 840})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        assert loc('#images').evaluate('el => el.scrollWidth <= el.clientWidth + 1'), width
        expect(loc('#images .option').first).to_be_visible()
        expect(loc('#background')).to_be_visible()
        if evidence and width in (1366, 390):
            loc('#stage').screenshot(path=evidence / f'background-{width}.png')
    page.tap('#close-picker')
    page.tap('#background')
    with page.expect_file_chooser() as uploaded:
        page.tap('#images .upload')
    image = io.BytesIO()
    Image.new('RGB', (640, 360), '#842840').save(image, format='PNG')
    uploaded.value.set_files({'name': 'sample.png', 'mimeType': 'image/png', 'buffer': image.getvalue()})
    expect(loc('#credits')).to_contain_text('Background · Local upload')
    saved = save()
    assert saved['sections'][0]['slides'][1]['layout'] == 'statement'
    detail = saved['sections'][1]['slides'][1]
    assert detail['background']['selected'] == -1 and detail['background']['upload'].startswith('data:image/')
    assert [slot['selected'] for slot in detail['slots']] == [0, 1]
    load(saved)
    goto(4)
    page.tap('#background')
    expect(loc('#images [aria-pressed=true]')).to_have_text('Yours')
    page.tap('#close-picker')
    goto(2)
    expect(loc('#layout')).to_have_value('statement')
    expect(loc('#credits')).not_to_contain_text('Local upload')
    goto(1)
    expect(background).to_be_hidden()
    assert not errors, errors
    print('Offline layout, background hover, keyboard, touch, 5 widths, independent choices, thumbnail, upload and reload passed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--entry', type=Path, default=SOURCE)
    parser.add_argument('--channel', default='msedge')
    parser.add_argument('--evidence', type=Path)
    args = parser.parse_args()
    if args.evidence:
        args.evidence.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel, headless=True)
        try:
            check(browser.new_page(viewport={'width': 1366, 'height': 970}, offline=True,
                                   reduced_motion='reduce', has_touch=True), args.entry, args.evidence)
        finally:
            browser.close()
