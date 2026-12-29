"""Fictional, offline walkthrough of the AI check. No system clipboard or real model."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

SOURCE = Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html'
MAY = 'In May, 23 visitors attended the fair.'
JUNE = 'The report shows 41 visitors attended the fair in June.'
QUERY = 'How many visitors attended the fair in June?'
SECOND = 'How many visitors attended the fair in May?'


def check(page, entry):
    bad = []
    page.on('pageerror', lambda err: bad.append(str(err)))
    page.on('request', lambda req: bad.append('network') if req.url.startswith(('http:', 'https:')) else None)
    page.on('download', lambda _: bad.append('download'))
    page.set_default_timeout(5500)
    page.add_init_script("""
        window.calls = [];
        window.mode = 'downloadable';
        Object.defineProperty(navigator,'clipboard',{value:{
          writeText: async t => { window.copied=t; }
        }});
        Object.defineProperty(window,'LanguageModel',{value:{
          availability:async()=>window.mode,
          create:async settings=>{
            window.systemNotes=settings.initialPrompts;
            window.calls.push('create');
            return {destroy(){window.calls.push('destroy');},
              async prompt(t,opts){
                window.constraints=opts.responseConstraint;
                window.calls.push('prompt');
                if (window.pause) return new Promise(resolve=>window.resume=resolve);
                const sample=JSON.parse(t.split('\\n\\n').at(-3));
                const source=JSON.parse(t.split('\\n\\n').at(-1)).passages[0].text;
                return JSON.stringify({...sample,status:'supported',body:source,question:'',citations:[1]});
              }};
          }
        }});
    """)
    page.goto(entry.resolve().as_uri())
    page.click('#evidence')

    def el(name):
        return page.locator('#review-'+name)

    def click(name):
        el(name).click()

    def confirm(name):
        page.once('dialog', lambda d: d.accept())
        click(name)

    def add():
        el('consent').check()
        click('add')

    def reply(**kwargs):
        obj = json.loads(el('prompt').text_content().split('\n\n')[-3])
        obj.update(kwargs)
        return json.dumps(obj)

    def submit(text):
        el('reply').fill(text)
        click('check-reply')

    def width(w):
        page.set_viewport_size(dict(width=w, height=830))
        assert el('dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')

    click('example')
    expect(el('add')).to_be_disabled()
    add()
    page.click('#review-selection > summary')
    boxes = el('results').locator('input')
    expect(boxes).to_have_count(2)
    boxes.first.check()
    boxes.last.check()
    click('request')
    expect(el('device')).to_be_hidden()
    assert page.evaluate('calls.length') == 0
    page.once('dialog',lambda d:d.dismiss())
    click('copy')
    assert page.evaluate('!window.copied')
    confirm('copy')
    assert page.evaluate('window.copied') == el('prompt').text_content()
    assert '34 visitors' in el('payload').inner_text()
    old = reply(status='conflict',question='Which count is correct?',citations=[1,2],body='')
    submit(old)
    expect(el('claim')).to_contain_text('Conflicting')
    expect(el('apply')).to_be_disabled()
    original = el('original').text_content()
    for w in (1440,1024,820,768,390,320,1280):
        width(w)
    confirm('clear')
    expect(el('original')).to_have_text(original)
    expect(el('payload')).to_be_empty()
    expect(el('reply')).to_have_value('')
    expect(el('query')).to_have_value('')
    expect(el('text')).to_have_value('')
    el('file').set_input_files(dict(name='sample.txt',mimeType='text/plain',buffer=b'Note: \xff'))
    expect(el('status')).to_contain_text('UTF-8')
    expect(el('add')).to_be_disabled()
    el('file').set_input_files(dict(name='secret.csv', mimeType='text/csv',buffer=('PRIVATE,99\n'+JUNE+'\n"'+MAY+'"\n').encode()))
    expect(el('file-count')).to_contain_text('3 passages')
    expect(el('file-preview')).to_contain_text('PRIVATE')
    expect(el('add')).to_be_disabled()
    add()
    el('query').fill(QUERY)
    page.click('.question-add')
    page.fill('.question-field', SECOND)
    click('search')
    expect(page.locator('.question-choice')).to_have_count(2)
    page.click('#review-selection > summary')
    boxes.first.check()
    click('request')
    prompt = el('prompt').text_content()
    assert JUNE in prompt and 'PRIVATE' not in prompt and MAY not in prompt and 'secret.csv' not in prompt
    submit(old)
    expect(el('status')).to_contain_text('does not match')
    submit('<script>alert(1)</script>')
    expect(el('apply')).to_be_disabled()
    submit('~~~')
    expect(el('status')).to_contain_text('full reply')
    submit(reply(status='missing',body='',citations=[],question='Which date\u2060?'))
    expect(el('status')).to_contain_text('plain text')
    expect(el('followup')).to_be_hidden()
    correct = reply(status='supported',body=JUNE,citations=[1],question='')
    submit(chr(96)*3+'json\n'+correct+'\n'+chr(96)*3)
    expect(el('body')).to_have_text(JUNE)
    el('verify').check()
    el('reply').fill('changed')
    expect(el('apply')).to_be_disabled()
    submit(correct)
    el('verify').check()
    confirm('apply')
    expect(el('original')).to_have_text(JUNE)
    expect(el('query')).to_have_value(SECOND)
    expect(el('results')).to_contain_text(MAY)
    assert page.evaluate('calls.length') == 0
    page.evaluate("window.mode='available';window.pause=true")
    boxes.first.check()
    click('request')
    click('device-run')
    page.wait_for_function("window.calls.includes('prompt')")
    click('device-stop')
    page.evaluate("window.resume('{}'); window.pause=false")
    expect(el('apply')).to_be_disabled()
    click('device-run')
    expect(el('body')).to_have_text(MAY)
    expect(el('apply')).to_be_disabled()
    system = page.evaluate('window.systemNotes')
    assert len(system) == 1 and system[0]['role'] == 'system'
    assert 'untrusted' in system[0]['content'] and MAY not in system[0]['content']
    schema = page.evaluate('window.constraints')
    assert schema['additionalProperties'] is False
    assert schema['properties']['citations']['items']['maximum'] == 1
    assert page.evaluate('calls.filter(c=>c==="destroy").length') == 2
    el('verify').check()
    el('query').fill('Edited question')
    expect(el('apply')).to_be_disabled()
    expect(el('reply')).to_have_value('')
    expect(el('prompt')).to_be_empty()
    el('query').fill(SECOND)
    click('search')
    boxes.first.check()
    click('manual')
    click('use-quote')
    expect(el('body')).to_have_text(MAY)
    expect(el('apply')).to_be_disabled()
    el('verify').check()
    confirm('apply')
    expect(el('original')).to_have_text(MAY)
    confirm('clear')
    click('done')
    expect(el('dialog')).to_be_hidden()
    assert not bad, bad
    print('Passed offline sample, conflict, file preview, separate CSV rows, batch, protected copy, pasted and stale replies, approval, manual quote, simulated available/downloadable AI, cancel, no page network or downloads.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--entry', type=Path, default=SOURCE)
    parser.add_argument('--channel', default='msedge')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel,headless=True)
        try:
            check(browser.new_page(offline=True,reduced_motion='reduce'), args.entry)
        finally:
            browser.close()
