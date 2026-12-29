"""Offline cross-section and download safeguards on fictional text only."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

def check(page,entry):
    page.set_default_timeout(4000)
    issues=[]
    page.on('request',lambda req: issues.append('network') if req.url.startswith(('http:','https:')) else None)
    page.on('download',lambda _:issues.append('download'))
    page.on('pageerror',lambda e:issues.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto(entry.resolve().as_uri())
    def load(label):
        payload=page.evaluate("""label=>{
          const p=Tone.sample();
          for(const [i,n] of [38,83,21].entries()){
            const slide=p.sections[i].slides[1];
            slide.title='Site '+String(i+1);
            slide.body='In June the fair received '+n+' visitors.';
          }
          return {brand:p.brand,title:label,sections:p.sections};
        }""",label)
        page.set_input_files('#project',dict(name='sample.json',mimeType='application/json',buffer=json.dumps(payload).encode()))
        expect(page.locator('#title')).to_have_text(label)
    def control(name):
        return page.locator('#review-'+name)
    load('Summer draft')
    deck=control('deck')
    page.click('#evidence')
    deck.locator('summary').click()
    expect(deck).not_to_contain_text('83 visitors')
    expect(deck.locator('button').first).to_be_disabled()
    deck.locator('input').first.check()
    deck.locator('button').first.click()
    expect(deck.locator('article')).to_have_count(4)
    expect(deck).to_contain_text('83 visitors')
    expect(deck).not_to_contain_text('21 visitors')
    expect(deck.locator('[role=status]')).to_contain_text('2 slides have similar claims')
    deck.locator('input').nth(1).check()
    expect(deck.locator('article')).to_have_count(0)
    deck.locator('button').first.click()
    expect(deck.locator('article')).to_have_count(6)
    expect(deck).to_contain_text('21 visitors')
    page.set_viewport_size(dict(width=390,height=844))
    assert page.locator('#review-dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
    deck.locator('button').last.click()
    expect(deck.locator('article')).to_have_count(0)
    control('example').click()
    control('consent').check()
    control('add').click()
    control('search').click()
    page.click('#review-tools > summary')
    control('scan-section').locator('summary').click()
    expect(control('figure-summary')).to_contain_text('2 of 2')
    expect(control('figure-list')).to_contain_text('41')
    expect(control('figure-list')).to_contain_text('34')
    deck.locator('summary').click()
    deck.locator('input').first.check()
    deck.locator('button').first.click()
    expect(deck).not_to_contain_text('41 visitors')
    expect(deck).not_to_contain_text('34 visitors')
    expect(control('results')).not_to_contain_text('83 visitors')
    expect(control('request')).to_be_disabled()
    control('query').fill('June ticket count')
    expect(control('figure-list')).to_have_text('')
    expect(deck.locator('article')).to_have_count(0)
    control('another').click()
    control('text').fill('{"access_token":"private-test-only"}')
    control('consent').check()
    control('add').click()
    control('semantic').locator('summary').click()
    control('semantic-prepare').click()
    expect(control('status')).to_contain_text('Download blocked')
    page.keyboard.press('Escape')
    expect(deck).to_have_text('')
    page.locator('#film .thumb').nth(2).click()
    page.click('#evidence')
    expect(control('dialog')).not_to_contain_text('private-test-only')
    expect(control('dialog')).not_to_contain_text('Sample reports ·')
    page.keyboard.press('Escape')
    load('Autumn draft')
    page.click('#evidence')
    expect(deck.locator('article')).to_have_count(0)
    expect(control('dialog')).not_to_contain_text('private-test-only')
    expect(control('dialog')).not_to_contain_text('83 visitors')
    assert not issues,issues
    page.close()
    print('Cross-section selection, clearing, reload, scope, mobile, local figures and E5 download block passed.')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--entry',type=Path,default=Path(__file__).resolve().parents[1]/'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge',headless=True)
        check(browser.new_page(offline=True,reduced_motion='reduce'),parser.parse_args().entry)
        browser.close()
