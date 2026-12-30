"""Offline gallery and cross-format integration tests using fictional chart data."""
from pathlib import Path
import argparse
import io
import re
import json
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from pptx import Presentation

ENTRY = Path(__file__).resolve().parents[1]/'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html'


def verify(page, entry):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: errors.append('network') if r.url.startswith(('https:', 'http:')) else None)
    page.set_default_timeout(9000)
    page.goto(entry.resolve().as_uri())
    loc = page.locator

    def download(button):
        with page.expect_download(timeout=20000) as ready:
            page.click(button)
        return ready.value.path().read_bytes()

    loc('#film .thumb').nth(1).click()
    page.click('#chart-open')
    loc('#story-who').fill('Private example audience')
    loc('#story-purpose').fill('Which group changed the most?')
    loc('#data-rows').fill('North | 8 | 14\nSouth | 6 | 7')
    loc('#data-title').fill('Total orders')
    loc('#data-unit').fill('orders')
    loc('#data-source').fill('Fictional log, April 2026')
    for width in [390, 1380]:
        page.set_viewport_size({'width': width, 'height': 940})
        page.click('#browse-charts')
        expect(loc('#chart-tiles canvas')).to_have_count(35)
        assert loc('#design-dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
        loc('#chart-search').fill('spider')
        expect(loc('#chart-tiles button[data-chart=radar]')).to_be_visible()
        page.keyboard.press('Escape')
        expect(loc('#browse-charts')).to_be_focused()
    page.click('#browse-charts')
    loc('#chart-family').select_option('Change')
    loc('#chart-tiles button[data-chart=slope]').click()
    expect(loc('#data-kind')).to_have_value('slope')
    expect(loc('#data-preview')).to_be_visible()
    expect(loc('#data-rows')).to_have_value('North | 8 | 14\nSouth | 6 | 7')
    loc('#data-kind').select_option('candlestick')
    expect(loc('#data-feedback')).to_contain_text('Open')
    expect(loc('#data-apply')).to_be_disabled()
    loc('#data-kind').select_option('dumbbell')
    expect(loc('#data-story')).to_be_enabled()
    loc('#data-story').select_option('row-0')
    loc('#data-claim').fill('North gained six orders')
    expect(loc('#data-preview')).to_be_visible()
    page.click('#data-apply')
    expect(loc('#slide')).to_have_attribute('aria-label',re.compile('Dumbbell.*North.*14'))
    data = download('#save')
    x = json.loads(data)['sections'][0]['slides'][1]['exhibit']
    assert x['rows'][0]=={'label':'North','value':[8,14]} and x['focus']=='North'
    page.set_input_files('#project', {'name':'sample.json','mimeType':'application/json','buffer':data})
    expect(loc('#count')).to_have_text('1 / 6')
    loc('#film .thumb').nth(1).click()
    page.click('#chart-open')
    expect(loc('#data-kind')).to_have_value('dumbbell')
    expect(loc('#data-rows')).to_have_value('North | 8 | 14\nSouth | 6 | 7')
    expect(loc('#data-preview')).to_be_visible()
    page.keyboard.press('Escape')
    raw = download('#pptx')
    prs = Presentation(io.BytesIO(raw))
    assert any(getattr(s,'text','')=='North gained six orders' or 'North gained' in getattr(s,'text','') for s in prs.slides[1].shapes)
    with ZipFile(io.BytesIO(raw)) as z:
        xml = z.read('ppt/slides/slide2.xml')
        assert b'Dumbbell' in xml and b'North \xc2\xb7 8' not in xml
        assert b'Private example audience' not in z.read('ppt/slides/slide2.xml')
        assert b'<p:grpSp>' in xml and b'<a:t>North</a:t>' in xml
        assert not any(n.startswith('ppt/media/') and n.endswith('.png') for n in z.namelist())
    page.click('#google-slides')
    page.click('#slides-native summary')
    single = download('#slides-one')
    assert b'Private example audience' not in single and b'North gained' in single
    page.keyboard.press('Escape')
    page.click('#chart-open')
    loc('#data-kind').select_option('pie')
    loc('#data-unit').fill('%')
    loc('#data-rows').fill('A | 40\nB | 40')
    expect(loc('#data-feedback')).to_contain_text('100%')
    loc('#data-rows').fill('A | 40\nB | 60')
    expect(loc('#data-story')).to_be_enabled()
    loc('#data-story').select_option('highest')
    expect(loc('#data-feedback')).to_contain_text('one whole')
    expect(loc('#data-apply')).to_be_disabled()
    loc('#data-whole').check()
    expect(loc('#data-apply')).to_be_enabled()
    loc('#data-kind').select_option('map')
    loc('#data-unit').fill('orders')
    loc('#data-rows').fill('Lima | -12.05 | -77.04 | 32\nTokyo | 35.68 | 139.69 | 39')
    expect(loc('#data-story')).to_be_enabled()
    loc('#data-story').select_option('row-0')
    expect(loc('#data-claim')).to_have_value('Lima · 32 orders')
    page.click('#data-apply')
    with ZipFile(io.BytesIO(download('#pptx'))) as z:
        xml = z.read('ppt/slides/slide2.xml')
        assert b'Map' in xml and b'Lima' in xml and b'-77.04' not in xml and b'139.69' not in xml
    assert not errors, errors
    print('Gallery, data preservation, mobile, selection, reload, chart PPTX and native script passed.')


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('--entry', type=Path, default=ENTRY)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge',headless=True)
        verify(browser.new_page(offline=True,reduced_motion='reduce'),cli.parse_args().entry)
        browser.close()
