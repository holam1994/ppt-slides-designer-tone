"""Exercise a local Studio build with its optional reader. All materials are fictional."""
import argparse
import json
from pathlib import Path
import tempfile
import pymupdf as fitz
from playwright.sync_api import expect, sync_playwright


def fixtures(root):
    def sheet(text, font='helv'):
        doc = fitz.open()
        page = doc.new_page(width=630, height=235)
        page.insert_text((28, 55), text, fontsize=21, fontname=font, lineheight=1.5)
        return doc

    doc = sheet('June attendance report\nThe report shows 41 visitors attended the fair in June.')
    doc[0].get_pixmap(matrix=fitz.Matrix(2, 2)).save(root/'report.png')
    scan = sheet('June attendance register\nThe ledger shows 34 visitors attended the fair in June.')
    image = scan[0].get_pixmap(matrix=fitz.Matrix(2, 2))
    image.save(root/'register.jpg')
    page = doc.new_page(width=630, height=235)
    page.insert_image(page.rect, stream=image.tobytes('png'))
    doc.save(root/'mixed.pdf')
    for name, font, phrase in [('chi_tra', 'china-t', '六月訪客紀錄\n六月共有 41 人參加展覽。'),
                               ('chi_sim', 'china-s', '六月访客记录\n六月共有 41 人参加展览。')]:
        doc = sheet(phrase, font)
        doc[0].get_pixmap(matrix=fitz.Matrix(2, 2)).save(root/(name+'.png'))
    doc = sheet('The report shows 41 visitors attended the fair in June.')
    doc[0].insert_text((30, 115), 'HIDDEN CANARY 999', render_mode=3, fontsize=22)
    doc.save(root/'hidden.pdf')
    doc = sheet('Sensitive canary 917')
    doc[0].add_redact_annot(fitz.Rect(20, 20, 430, 85))
    doc.save(root/'redact.pdf')
    doc = sheet('Sealed document')
    doc.save(root/'protected.pdf', encryption=fitz.PDF_ENCRYPT_AES_256,
             user_pw='test-only', owner_pw='fictional')
    doc = fitz.open()
    for n in range(9):
        page = doc.new_page(width=630, height=235)
        page.insert_text((28, 55), 'Monthly record for page '+str(n+1), fontsize=22)
    doc.save(root/'nine.pdf')
    (root/'bad.png').write_bytes(b'not a picture')


def check(page, entry, root):
    errors = []
    page.set_default_timeout(12000)
    page.on('request', lambda r: errors.append('remote') if r.url.startswith(('http:', 'https:')) else None)
    page.on('pageerror', lambda e: errors.append(str(e)[:120]))
    page.on('download', lambda d: errors.append('unexpected download'))
    page.goto(entry.as_uri())
    page.click('#evidence')
    loc = page.locator

    def choose(name):
        page.set_input_files('#review-file', root/name)

    def read(lang='eng'):
        page.select_option('#scan-language', lang)
        page.click('#scan-read')
        loc('#scan-review').wait_for(timeout=30000)
        expect(loc('iframe')).to_have_count(0)
        expect(loc('#review-add')).to_be_disabled()
        expect(loc('#scan-use')).not_to_be_checked()
        return page.input_value('#scan-text')

    def add():
        page.check('#review-consent')
        page.click('#review-add')
        expect(loc('#review-scan')).to_be_hidden()
        expect(loc('#scan-text')).to_have_value('')
        expect(loc('#scan-image')).to_have_count(0)
        page.fill('#review-query', 'How many visitors attended the fair in June?')
        page.click('#review-search')
        page.click('#review-selection > summary')

    def reset():
        page.once('dialog', lambda d: d.accept())
        page.click('#review-clear')

    choose('mixed.pdf')
    assert '41 visitors' in read()
    page.click('#scan-zoom')
    expect(loc('#scan-zoom')).to_have_attribute('aria-pressed', 'true')
    page.check('#scan-use')
    page.click('#scan-next')
    assert '34 visitors' in page.input_value('#scan-text')
    page.check('#scan-use')
    add()
    for value in ['41 visitors', '34 visitors', 'Page 1', 'Page 2']:
        expect(loc('#review-results')).to_contain_text(value)
    loc('#review-results input').first.check()
    page.click('#review-request')
    prompt = loc('#review-prompt').text_content()
    reply = json.loads(prompt.split('\n\n')[-3])
    quote = json.loads(prompt.split('\n\n')[-1])['passages'][0]['text']
    reply.update(status='supported', body=quote, citations=[1], question='')
    page.fill('#review-reply', json.dumps(reply))
    page.click('#review-check-reply')
    expect(loc('#review-apply')).to_be_disabled()
    reset()
    print('Mixed PDF and both citations passed.', flush=True)

    choose('mixed.pdf')
    read()
    page.check('#scan-use')
    page.check('#review-consent')
    page.fill('#scan-text', 'The report shows 41 visitors attended the fair in June.')
    expect(loc('#scan-use')).not_to_be_checked()
    expect(loc('#review-consent')).not_to_be_checked()
    expect(loc('#review-add')).to_be_disabled()
    page.check('#scan-use')
    add()
    expect(loc('#review-results')).to_contain_text('41 visitors')
    expect(loc('#review-results')).to_contain_text('corrected')
    expect(loc('#review-results')).not_to_contain_text('34 visitors')
    loc('#review-results input').first.check()
    page.click('#review-request')
    prompt = loc('#review-prompt').text_content()
    assert '34 visitors' not in prompt and 'mixed.pdf' not in prompt and '41 visitors' in prompt and 'Page 1' not in prompt
    reply = json.loads(prompt.split('\n\n')[-3])
    quote = 'The report shows 41 visitors attended the fair in June.'
    reply.update(status='supported', body=quote, citations=[1], question='')
    page.fill('#review-reply', json.dumps(reply))
    page.click('#review-check-reply')
    expect(loc('#review-body')).to_have_text(quote)
    expect(loc('#review-apply')).to_be_disabled()
    reset()

    for file, target in [('hidden.pdf', '41 visitors'), ('report.png', '41 visitors'), ('register.jpg', '34 visitors')]:
        choose(file)
        text = read()
        assert target in text and '999' not in text and 'HIDDEN' not in text
        page.click('#scan-remove')
    for lang in ('chi_tra', 'chi_sim'):
        choose(lang+'.png')
        text = read(lang)
        print(lang, ascii(text), flush=True)
        assert '41' in text and '六月' in ''.join(text.split())
        page.click('#scan-remove')

    choose('nine.pdf')
    page.fill('#scan-to', '9')
    page.click('#scan-read')
    expect(loc('#scan-status')).to_contain_text('1 to 8')
    page.fill('#scan-first', '9')
    assert 'page 9' in read().lower()
    expect(loc('#scan-page')).to_have_text('Page 9')
    page.click('#scan-change')
    expect(loc('#scan-options')).to_be_visible()
    page.click('#scan-remove')
    for file in ('bad.png', 'protected.pdf', 'redact.pdf'):
        choose(file)
        if file == 'redact.pdf':
            page.click('#scan-read')
        expect(loc('#review-scan')).to_be_hidden(timeout=18000)
        expect(loc('#review-add')).to_be_disabled()
        expect(loc('#scan-text')).to_have_value('')
        expect(loc('#review-dialog')).not_to_contain_text('917')
        expect(loc('iframe')).to_have_count(0)

    page.set_viewport_size({'width': 375, 'height': 760})
    choose('report.png')
    read()
    assert loc('#review-dialog').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    page.screenshot(path=str(root/'mobile.png'))
    page.click('#scan-remove')
    choose('mixed.pdf')
    page.click('#scan-read')
    page.click('#review-close')
    page.click('#evidence')
    expect(loc('iframe')).to_have_count(0)
    expect(loc('#review-scan')).to_be_hidden()
    expect(loc('#review-sources')).to_be_empty()
    assert not errors, errors
    print('Passed corrections, page selection, privacy, images, languages, mobile width and cancellation.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--entry', type=Path, required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        fixtures(Path(temp))
        browser = pw.chromium.launch(channel='msedge', headless=True)
        check(browser.new_page(offline=True, reduced_motion='reduce'), args.entry.resolve(), Path(temp))
        browser.close()
