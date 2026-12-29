"""Private, local scope prompts, including query changes and stale review cleanup."""
import argparse
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def exercise(page, entry):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: errors.append('remote') if r.url.startswith(('http:', 'https:')) else None)
    page.on('download', lambda d: errors.append('download'))
    page.set_default_timeout(6500)
    page.goto(entry.as_uri())
    page.click('#evidence')
    el = lambda name: page.locator('#review-'+name)
    query = 'How many orders shipped the same day in May?'
    el('text').fill('The dispatch log records 85 same-day shipments in May.\n\n'
                    'The dispatch summary records 58 same-day shipments in May.')
    el('consent').check()
    el('add').click()
    el('query').fill(query)
    el('search').click()
    expect(el('clarification')).to_be_visible()
    expect(el('clarify-text')).to_contain_text('orders or shipments')
    expect(el('request')).to_be_disabled()
    expect(el('clarification')).not_to_contain_text('85')
    for width in (375,1280):
        page.set_viewport_size({'width':width,'height':840})
        assert el('dialog').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        el('edit-question').click()
        expect(el('query')).to_have_value(query)
        expect(el('query')).to_be_focused()
    el('query').fill('How many same-day shipments were recorded in May?')
    expect(el('clarification')).to_be_hidden()
    expect(el('clarify-text')).to_be_empty()
    el('search').click()
    expect(page.locator('#review-results input')).to_have_count(2)
    expect(el('clarification')).to_be_hidden()
    el('query').fill(query)
    el('search').click()
    expect(el('clarification')).to_be_visible()
    # A locally generated tip must not echo a private passage or carry
    # over when the user switches questions, changes sources or closes.
    page.once('dialog', lambda dialog: dialog.accept())
    el('clear').click()
    el('text').fill('三月網店派發了 610 張優惠券。')
    el('consent').check()
    el('add').click()
    el('query').fill('三月網店核銷了多少張優惠券？')
    el('search').click()
    expect(el('clarify-text')).to_contain_text('核銷')
    expect(el('clarification')).not_to_contain_text('610')
    expect(el('request')).to_be_disabled()
    el('edit-question').click()
    el('query').fill('三月網店派發了多少張優惠券？')
    el('search').click()
    expect(el('clarification')).to_be_hidden()
    expect(el('results')).to_contain_text('610')
    el('query').fill('三月網店核銷了多少張優惠券？')
    el('search').click()
    expect(el('clarification')).to_be_visible()
    el('close').click()
    expect(el('clarify-text')).to_be_empty()
    assert not errors, errors
    print('Scope prompt, mobile fit, unchanged text, revision, both records and cleanup passed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--entry', type=Path, default=Path(__file__).resolve().parents[1] /
                        'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge', headless=True)
        exercise(browser.new_page(offline=True, reduced_motion='reduce'), parser.parse_args().entry.resolve())
        browser.close()
