"""Offline presenter checks using Studio's fictional project."""
import argparse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

SOURCE = Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html'


def check(page, entry):
    errors = []
    page.on('request', lambda r: errors.append('Remote request') if r.url.startswith(('http:', 'https:')) else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(9000)
    page.goto(entry.resolve().as_uri())
    loc = page.locator
    present = loc('#present')
    dialog = loc('#tone-show')
    canvas = dialog.locator('canvas')
    count = dialog.locator('.show-count')
    expected = lambda n: expect(count).to_have_text(f'{n} / 6')
    page.click('#order-tab')
    page.get_by_text('Use order 2', exact=True).click()
    loc('#film .thumb').nth(1).click()
    expect(loc('#count')).to_have_text('2 / 6')
    present.click()
    expected(2)
    expect(dialog.locator('.show-stage')).to_be_focused()
    page.wait_for_function("""() => document.querySelector('#tone-show canvas').toDataURL()
        === document.querySelector('#slide').toDataURL()""")
    titles = loc('#film .thumb').all_text_contents()
    names = dialog.locator('option').all_text_contents()
    assert len(names) == 3 and all(title[2:].strip() in name for title, name in zip(titles[::2], names))

    for key, n in [('Home', 1), ('ArrowLeft', 1), ('Space', 2), ('PageDown', 3),
                   ('PageUp', 2), ('End', 6), ('ArrowRight', 6)]:
        page.keyboard.press(key)
        expected(n)
    expect(dialog.locator('.show-next')).to_have_attribute('aria-disabled', 'true')
    dialog.locator('select').select_option(index=1)
    expected(3)
    expect(dialog.locator('.show-stage')).to_be_focused()
    dialog.locator('.show-fade').click()
    dialog.locator('.show-next').click()
    expected(4)
    assert canvas.evaluate('el=>getComputedStyle(el).animationName') == 'tone-show-fade'
    page.emulate_media(reduced_motion='reduce')
    expect(dialog.locator('.show-fade')).to_be_hidden()
    assert canvas.evaluate('el=>getComputedStyle(el).animationName') == 'none'
    for width, height in [(1280, 720), (844, 390), (568, 320), (390, 844), (320, 568)]:
        page.set_viewport_size({'width': width, 'height': height})
        box = canvas.bounding_box()
        controls = dialog.locator('.show-controls').bounding_box()
        assert box['width'] > 0 and abs(box['width']/box['height'] - 16/9) < .01
        assert box['x'] >= -1 and box['y'] >= -1 and box['x']+box['width'] <= width + 1
        assert box['y'] + box['height'] <= controls['y'] + 1
        assert dialog.evaluate('el=>el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight')
    # Exercise the same pointer handlers as a real swipe without relying on OS gestures.
    session = page.context.new_cdp_session(page)
    for event, x in [('touchStart', 235), ('touchMove', 150), ('touchMove', 70), ('touchEnd', None)]:
        session.send('Input.dispatchTouchEvent', {
            'type': event, 'touchPoints': [] if x is None else [{'x': x, 'y': 220}]})
    expected(5)
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    expect(present).to_be_focused()
    expect(loc('#count')).to_have_text('5 / 6')
    present.click()
    expected(5)
    dialog.locator('.show-prev').click()
    expected(4)
    dialog.locator('.show-exit').click()
    expect(loc('#count')).to_have_text('4 / 6')
    expect(present).to_be_focused()
    assert not errors, errors
    print('Presenter matches the editor. Reordered sections, keys, simulated swipe, five sizes, reduced motion and exit passed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--entry', type=Path, default=SOURCE)
    parser.add_argument('--channel', default='msedge')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel, headless=True)
        try:
            check(browser.new_page(offline=True, has_touch=True, reduced_motion='no-preference'), args.entry)
        finally:
            browser.close()
