"""Exercise the local question bar, original citations and optional device check."""
import argparse
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from expanded_browser import MODEL, SOURCE


QUESTION = 'How many visitors attended the fair in June?'
JUNE = 'The report shows 41 visitors attended the fair in June.'
OTHER = 'The ledger shows 34 visitors attended the fair in June.'


def check(page, entry, shots=None):
    errors = []
    page.set_default_timeout(6500)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: errors.append('remote') if r.url.startswith(('https:', 'http:')) else None)
    page.on('download', lambda _: errors.append('download'))
    page.add_init_script(MODEL)
    page.goto(entry.resolve().as_uri())
    page.click('#evidence')

    def el(name):
        return page.locator('#review-'+name)

    def shot(name):
        if shots:
            shots.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=shots/(name+'.png'))

    def width(w):
        page.set_viewport_size(dict(width=w, height=865))
        assert el('dialog').evaluate('dialog=>dialog.scrollWidth<=dialog.clientWidth+1')

    def add():
        expect(el('add')).to_be_disabled()
        el('consent').check()
        el('add').click()
        expect(el('entry')).to_be_hidden()

    def clear():
        page.once('dialog', lambda d: d.accept())
        el('clear').click()
        expect(el('query')).to_be_hidden()
        expect(el('originals')).to_be_empty()
        expect(el('quick-state')).to_be_empty()
        expect(el('answer-text')).to_be_empty()
        expect(el('apply')).to_be_disabled()

    def ask(question=QUESTION):
        el('query').fill(question)
        el('query').press('Enter')
        expect(el('answer-title')).to_be_focused()

    width(1280)
    expect(el('query')).to_be_hidden()
    expect(el('drop')).to_be_visible()
    original = el('original').text_content()
    shot('add')
    # Start with a text file. No real browser model, clipboard or external service.
    el('file').set_input_files(dict(name='private-local.txt', mimeType='text/plain', buffer=JUNE.encode()))
    expect(el('file-preview')).to_contain_text(JUNE)
    add()
    expect(el('query')).to_be_focused()
    assert el('conversation').evaluate("e=>getComputedStyle(e).animationName")== 'reveal-question'
    expect(el('examples').locator('button')).to_have_count(2)
    el('examples').locator('button').first.press('Enter')
    expect(el('query')).to_be_focused()
    expect(el('query')).to_have_value('How many people attended in June?')
    ask()
    expect(el('answer')).to_have_attribute('data-kind','answer')
    expect(el('answer-text')).to_have_text(JUNE)
    expect(el('originals')).to_contain_text('Paragraph 1')
    expect(el('originals')).to_contain_text(JUNE)
    expect(el('quick-run')).to_be_hidden()
    expect(el('results').locator('input:checked')).to_have_count(0)
    expect(el('direct')).to_be_visible()
    assert page.evaluate('created===0')
    el('edit').click()
    expect(el('query')).to_have_value(QUESTION)
    el('query').fill('How much was spent in July?')
    expect(el('answer')).to_be_hidden()
    expect(el('answer-text')).to_be_empty()
    ask('How much was spent in July?')
    expect(el('answer')).to_have_attribute('data-kind','missing')
    expect(el('originals')).to_be_empty()
    expect(el('direct')).to_be_hidden()
    expect(el('apply')).to_be_disabled()
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("mode='available'")
    ask()
    expect(el('quick-run')).to_be_visible()
    shot('answer')
    el('quick-run').press('Enter')
    expect(el('quick-state')).to_contain_text('Possible match [1]')
    payload = json.loads(page.evaluate("calls[0].text.split('\\n\\n').at(-1)"))
    assert payload == {'question':QUESTION,'passages':[{'source':1,'text':JUNE}]}
    assert page.evaluate("!calls[0].text.includes('private-local') && created===destroyed")
    expect(el('apply')).to_be_disabled()
    expect(el('original')).to_have_text(original)
    page.evaluate('pauseModel=true')
    el('quick-run').click()
    page.wait_for_function("typeof finish==='function'")
    el('query').fill('Changed')
    assert page.evaluate('calls.at(-1).signal.aborted && created===destroyed')
    page.evaluate('finish(); pauseModel=false')
    expect(el('quick-state')).to_be_empty()
    ask()
    el('direct').click()
    expect(el('quote')).to_be_focused()
    el('use-quote').click()
    expect(el('verify')).not_to_be_checked()
    expect(el('apply')).to_be_disabled()
    el('verify').check()
    expect(el('apply')).to_be_enabled()
    page.once('dialog', lambda d: d.dismiss())
    el('apply').click()
    expect(el('apply')).to_be_disabled()
    expect(el('original')).to_have_text(original)
    clear()
    el('example').press('Enter')
    add()
    assert el('conversation').evaluate("e=>getComputedStyle(e).animationName") == 'none'
    expect(el('answer')).to_have_attribute('data-kind','conflict')
    expect(el('originals')).to_contain_text(JUNE)
    expect(el('originals')).to_contain_text(OTHER)
    expect(el('direct')).to_be_hidden()
    for w in (320, 390, 768, 1366):
        width(w)
        if w == 390:
            shot('mobile-conflict')
    clear()
    # An unselected, later paragraph must remain visible when it contradicts an early match.
    el('text').fill('\n\n'.join([JUNE]+[f'In June the museum displayed exhibit {i}.' for i in range(15)]+[OTHER]))
    add()
    ask()
    expect(el('answer')).to_have_attribute('data-kind','conflict')
    expect(el('steps')).to_contain_text('17 passages')
    expect(el('originals')).to_contain_text('Paragraph 17')
    expect(el('originals')).to_contain_text(OTHER)
    expect(el('apply')).to_be_disabled()
    el('sources').locator('button').click()
    expect(el('originals')).to_be_empty()
    expect(el('answer')).to_be_hidden()
    expect(el('query')).to_have_value('')
    el('text').fill('The June 2025 webinar recording received 736 views.')
    add()
    ask('How many views did the webinar recording get in June 2025?')
    expect(el('answer')).to_have_attribute('data-kind','check')
    expect(el('answer-text')).to_contain_text('736 views')
    expect(el('answer-text')).to_contain_text('viewing period')
    expect(el('direct')).to_be_hidden()
    expect(el('apply')).to_be_disabled()
    clear()
    page.keyboard.press('Escape')
    expect(page.locator('#evidence')).to_be_focused()
    assert page.evaluate('created===destroyed && !copies')
    assert not errors, errors
    print('Offline question reveal, original citations, later conflict, manual confirmation, stale device result, scope clearing and mobile fit passed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--entry', type=Path, default=SOURCE)
    parser.add_argument('--channel', default='msedge')
    parser.add_argument('--screenshots', type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel, headless=True)
        try:
            check(browser.new_page(offline=True, reduced_motion='no-preference'),args.entry,args.screenshots)
        finally:
            browser.close()
