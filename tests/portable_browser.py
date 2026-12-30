"""Offline save, repeat save, pagination and picture replacement on fictional slides."""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import tempfile
from zipfile import ZipFile

from PIL import Image
from playwright.sync_api import expect, sync_playwright
from pptx import Presentation

from test_html_deck import example, html_deck


def fixture():
    data = example()
    section = data['sections'][0]

    def option(rgb):
        out = io.BytesIO()
        Image.new('RGB', (48, 28), rgb).save(out, 'PNG')
        return dict(credit='Swatch '+rgb, src='data:image/png;base64,'+base64.b64encode(out.getvalue()).decode())

    left = {'options': [option(c) for c in ['#007477', '#56AA10', '#CC5500', '#666666']]}
    right = {'options': [option(c) for c in ['#AA00A0', '#363636', '#1A41DC']]}
    section['slides'].append(dict(id='tide', title='A day at the shore', body='Fictional figures.',
                                   layout='comparison', slots=[left, right]))
    data['sections'].append(dict(id='other', title='Other',
                                 slides=[dict(id='intro', title='Other', slots=[left])]))
    return data


def check(page, work):
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('request', lambda req: errors.append('network') if req.url.startswith(('http:', 'https:')) else None)
    page.on('dialog', lambda dialog: (errors.append('unexpected dialog'), dialog.dismiss()))
    page.set_default_timeout(7000)
    loc = page.locator

    def download(button):
        with page.expect_download(timeout=15000) as action:
            loc(button).click()
        return action.value.path().read_bytes()

    source = work / 'start.html'
    html_deck.build_bytes(json.dumps(fixture()).encode(), source)
    page.goto(source.as_uri())
    expect(loc('#title')).to_have_text(fixture()['title'])
    expect(loc('#save-html')).to_be_visible()
    for width in [320, 390, 768, 1360]:
        page.set_viewport_size({'width': width, 'height': 924})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        expect(loc('#save-html')).to_be_in_viewport()
    loc('#order-tab').click()
    page.get_by_text('Use order 2', exact=True).click()
    loc('#film .thumb').last.click()
    loc('#chart-open').click()
    loc('#story-who').fill('Fictional audience')
    loc('#story-purpose').fill('Which site had the most visitors?')
    loc('#data-slot').select_option('1')
    loc('#data-kind').select_option('table')
    loc('#data-title').fill('Visitors')
    loc('#data-unit').fill('people')
    loc('#data-source').fill('July 2026')
    rows = '\n'.join(f'Site {i:03d} 香港\t{i}' for i in range(1, 101))
    loc('#data-rows').fill(rows+'\nOverflow\t123')
    expect(loc('#data-feedback')).to_contain_text('2 to 100 rows')
    expect(loc('#data-apply')).to_be_disabled()
    loc('#data-rows').fill(rows)
    expect(loc('#data-page option')).to_have_count(10)
    loc('#data-story').select_option('highest')
    expect(loc('#data-apply')).to_be_enabled()
    loc('#data-page').select_option('9')
    expect(loc('#data-preview')).to_have_attribute('aria-label', re.compile('Site 100 香港'))
    for width in [320, 1360]:
        page.set_viewport_size({'width': width, 'height': 924})
        assert loc('#design-dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
    loc('#data-apply').click()
    expect(loc('#count')).to_have_text('12 / 12')
    expect(loc('#slide')).to_have_attribute('aria-label', re.compile('Page 10 of 10'))
    loc('#regions .region').first.focus()
    loc('#images .option').nth(3).press('Enter')
    expect(loc('#credits')).to_contain_text('Swatch #666666')
    expect(loc('#credits')).not_to_contain_text('Swatch #AA00A0')
    expect(loc('#state')).to_contain_text('Save private HTML')
    page.wait_for_function('!document.body.inert')
    loc('#slide').screenshot(path=work/'right-table.png')
    loc('#present').click()
    expect(loc('.show-count')).to_have_text('12 / 12')
    page.keyboard.press('ArrowLeft')
    expect(loc('#tone-show canvas')).to_have_attribute('aria-label', re.compile('Site 090 香港'))
    page.keyboard.press('Escape')
    expect(loc('#count')).to_have_text('11 / 12')

    # Session-only review material must never be copied from the live DOM.
    page.evaluate("document.getElementById('review-results').textContent='SESSION_ONLY_SENTINEL'")
    original = re.findall(r'<script\b[^>]*>(.*?)</script>', source.read_text('utf8'), re.S)[1]

    def reopen(name, expected):
        saved = download('#save-html')
        assert b'SESSION_ONLY_SENTINEL' not in saved
        doc = saved.decode('utf8')
        block, code = re.findall(r'<script\b[^>]*>(.*?)</script>', doc, re.S)
        assert '<' not in block and json.loads(block)['title'] == fixture()['title']
        assert code == original
        digest = base64.b64encode(hashlib.sha256(code.encode()).digest()).decode()
        assert f"script-src 'sha256-{digest}';" in doc and "connect-src 'none'" in doc
        assert not re.search(r'<(?:script|link)\b[^>]*\s(?:src|href)=', doc, re.I)
        path = work / name
        path.write_bytes(saved)
        page.goto(path.as_uri())
        expect(loc('#count')).to_have_text(expected)
        expect(loc('#change-order')).to_contain_text('Order 2')
        expect(loc('#save-html')).to_be_enabled()

    reopen('updated.html', '11 / 12')
    expect(loc('#credits')).to_contain_text('Swatch #666666')
    saved = json.loads(download('#save'))
    assert len(saved['sections'][0]['slides']) == 2
    slide = saved['sections'][0]['slides'][1]
    assert len(slide['exhibit']['rows']) == 100 and slide['exhibit']['slot'] == 1
    assert slide['slots'][0]['selected'] == 3 and len(slide['slots'][1]['options']) == 3
    loc('#sheet-tab').click()
    images = loc('#tone-sheet img').evaluate_all('items=>items.map(i=>i.src)')
    assert slide['slots'][0]['options'][3]['src'] in images
    assert slide['slots'][1]['options'][0]['src'] not in images
    loc('#deck-tab').click()
    pptx = download('#pptx')
    output = Presentation(io.BytesIO(pptx))
    assert len(output.slides) == 12
    for i in range(10):
        shapes = output.slides[i+2].shapes
        text = ' '.join(s.text for s in shapes if s.has_text_frame)
        assert f'Site {10*(i+1):03d}' in text
        assert len([s for s in shapes if hasattr(s, 'image')]) == 2
    with ZipFile(io.BytesIO(pptx)) as archive:
        assert all(b'Fictional audience' not in archive.read(n) for n in archive.namelist())
    loc('#regions .region').last.click()
    expect(loc('#data-slot')).to_have_value('1')
    expect(loc('#data-story')).to_have_value('saved')
    loc('#data-slot').select_option('0')
    loc('#data-kind').select_option('bars')
    loc('#data-rows').fill('North | 10\nSouth | 20\nEast | 30\nWest | 40\nLake | 50\nSea | 60\nBay | 70\nHill | 80')
    expect(loc('#data-page option')).to_have_count(2)
    loc('#data-story').select_option('highest')
    loc('#data-page').select_option('1')
    loc('#data-apply').click()
    expect(loc('#count')).to_have_text('4 / 4')
    expect(loc('#credits')).to_contain_text('Swatch #AA00A0')
    expect(loc('#credits')).not_to_contain_text('Swatch #666666')
    loc('#slide').screenshot(path=work/'left-bars.png')
    reopen('again.html', '4 / 4')
    loc('#google-slides').click()
    loc('#slides-native summary').click()
    script = download('#slides-one').decode()
    assert 'Hill' in script and 'Fictional audience' not in script and 'North' not in script
    loc('#slides-close').click()
    loc('#regions .region').first.click()
    expect(loc('#data-slot')).to_have_value('0')
    loc('#data-restore').click()
    expect(loc('#count')).to_have_text('3 / 3')
    expect(loc('#credits')).to_contain_text('Swatch #666666')
    expect(loc('#credits')).to_contain_text('Swatch #AA00A0')
    loc('#chart-open').click()
    loc('#data-slot').select_option('1')
    loc('#data-title').fill('Visitors')
    loc('#data-unit').fill('people')
    loc('#data-source').fill('July 2026')
    for kind in ('scatter', 'bubble'):
        loc('#data-kind').select_option(kind)
        points = '\n'.join(f'Fictional {i:03d}\t{i}\t{i*i%103}'+('\t4' if kind=='bubble' else '')
                           for i in range(120))
        loc('#data-rows').fill(points)
        expect(loc('#data-story')).to_be_enabled()
        loc('#data-story').select_option('row-119')
        loc('#data-claim').fill('Visitors at the shore')
        expect(loc('#data-apply')).to_be_enabled()
        expect(loc('#data-preview')).to_have_attribute('aria-label', re.compile('Fictional 119'))
    loc('#data-apply').click()
    reopen('bubbles.html', '3 / 3')
    expect(loc('#credits')).to_contain_text('Swatch #666666')
    expect(loc('#slide')).to_have_attribute('aria-label', re.compile('Fictional 119'))
    with ZipFile(io.BytesIO(download('#pptx'))) as archive:
        assert b'<p:grpSp>' in archive.read('ppt/slides/slide3.xml')
    loc('#canva').click()
    with ZipFile(io.BytesIO(download('#canva-pptx'))) as archive:
        assert archive.read('ppt/slides/slide3.xml').count(b'<p:pic>') == 3
    loc('#canva-close').click()
    for dlg,trigger in [('canva','#canva'),('slides','#google-slides')]:
        loc(trigger).click()
        selector=loc(f'#{dlg}-plots')
        expect(selector).to_have_value('picture')
        selector.select_option('shapes')
        with ZipFile(io.BytesIO(download(f'#{dlg}-pptx'))) as archive:
            page3=archive.read('ppt/slides/slide3.xml')
            assert b'<p:grpSp>' in page3 and page3.count(b'<p:pic>') == 2
            assert not any('embeddings' in s or 'notesSlides' in s for s in archive.namelist())
            assert b'Template layout' not in b''.join(archive.read(n) for n in archive.namelist() if n.endswith('.xml'))
        loc(f'#{dlg}-close').click()
        loc(trigger).click()
        expect(selector).to_have_value('picture')
        loc(f'#{dlg}-close').click()
    loc('#next').click()
    expect(loc('#dialog')).to_be_visible()
    page.keyboard.press('Escape')
    expect(loc('#dialog')).to_be_hidden()
    assert not errors, errors
    print('Offline repeat saves, CSP, privacy, two slots, 100 rows, 120 points, presentation, PPTX, Canva file and script passed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--evidence', type=Path)
    target = parser.parse_args().evidence
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        work = Path(folder)
        if target:
            target.mkdir(parents=True, exist_ok=True)
            work = Path(tempfile.mkdtemp(dir=target))
        browser = pw.chromium.launch(channel='msedge', headless=True)
        try:
            check(browser.new_page(offline=True, has_touch=True, reduced_motion='reduce'), work)
        finally:
            browser.close()
