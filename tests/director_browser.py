"""Offline section planning. A simulated device model exercises the browser contract."""
import argparse
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

SOURCE = Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html'
MODEL = """
window.readiness='downloadable';
window.created=window.destroyed=0;
window.plans=[];
window.behaviour='normal';
Object.defineProperty(window,'LanguageModel',{configurable:true,value:{
  availability:async()=>readiness,
  create:async()=>{
    window.created++;
    return {
      async prompt(text){
        plans.push(text);
        if(behaviour==='late') return new Promise(resolve=>{window.releasePlan=resolve;});
        if(behaviour==='invalid') return '{"action":"export"}';
        if(plans.length===1) return JSON.stringify({action:'draft',slides:[1,2],pace:'quick',style:'clean'});
        return JSON.stringify({action:'finish'});
      },
      destroy(){window.destroyed++;}
    };
  }
}});
"""


def check(page, entry, shots=None):
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('request', lambda r: errors.append('external') if r.url.startswith(('https:', 'http:')) else None)
    page.set_default_timeout(6500)
    page.add_init_script(MODEL)
    page.goto(entry.resolve().as_uri())

    def el(name):
        return page.locator('#' + name)

    def layout(w, name=None):
        page.set_viewport_size({'width': w, 'height': 856})
        for modal in ('#coach', '#dialog'):
            assert page.locator(modal).evaluate('m=>m.scrollWidth<=m.clientWidth+1'), (w, modal)
        if shots and name:
            shots.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=shots / (name + '.png'))

    def save():
        with page.expect_download() as download:
            el('save').click()
        return json.loads(download.value.path().read_text(encoding='utf8'))

    def reopen(data, title):
        data['title'] = title
        el('project').set_input_files({
            'name':'sample.json', 'mimeType':'application/json', 'buffer':json.dumps(data).encode()
        })
        expect(el('title')).to_have_text(title)

    el('motion').click()
    el('plan-section').press('Enter')
    expect(el('coach-heading')).to_be_focused()
    expect(el('coach-device')).to_be_hidden()
    expect(el('coach-device-note')).to_contain_text('isn’t ready')
    layout(1260, 'goals')
    for w in [320, 540, 850, 390]:
        layout(w)
    el('coach-local').click()
    expect(el('coach-heading')).to_be_focused()
    expect(el('coach-summary')).to_contain_text('Offline plan')
    expect(el('coach-scenes')).to_contain_text('Slide 1')
    expect(el('coach-scenes')).not_to_contain_text('Follow the reflection')
    layout(390, 'short-plan')
    el('coach-back').click()
    page.locator('[name=coach-goal][value=pitch]').check()
    el('coach-local').click()
    expect(el('coach-preview')).to_be_visible()
    page.keyboard.press('Escape')
    expect(el('coach')).to_be_hidden()
    expect(el('plan-section')).to_be_focused()
    expect(el('coach-scenes')).to_be_empty()
    expect(el('draft-status')).to_be_empty()
    assert page.evaluate('!created && !plans.length')
    el('scene-title').fill('Preserve this draft')
    el('plan-section').click()
    page.locator('[name=coach-goal][value=explain]').check()
    el('coach-local').click()
    expect(el('coach-use')).to_have_text('Replace my edits')
    el('coach-close').click()
    expect(el('scene-title')).to_have_value('Preserve this draft')
    page.evaluate("readiness='available'")
    el('plan-section').click()
    expect(el('coach-device-note')).to_contain_text('every slide title and body')
    assert page.evaluate('!created')
    el('coach-device').click()
    expect(el('coach-summary')).to_contain_text('On-device AI')
    assert page.evaluate("plans.length===2 && created===destroyed && plans.every(s=>!s.includes('Light on water') && !s.includes('Original Studio illustration') && !s.includes('Preserve this draft'))")
    expect(el('coach-scenes')).to_contain_text('Read the waterline')
    expect(el('coach-scenes')).to_contain_text('Walk the shore twice.')
    expect(el('coach-scenes')).to_contain_text('Slide 2')
    layout(320)
    layout(1280, 'device-plan')
    el('coach-use').click()
    expect(el('coach')).to_be_hidden()
    expect(el('scene-title')).to_have_value('The turning tide')
    expect(page.locator('#scenes button').first).to_be_focused()
    el('skip').click()
    before = save()
    assert not any(section.get('storyboard') for section in before['sections'])
    el('motion').click()
    host_plan = {
        'revision':page.evaluate('(section)=>ToneStory.revision(section)',before['sections'][0]),
        'goal':'explain',
        'plan':{'action':'draft','slides':[2],'pace':'relaxed','style':'noir'}
    }

    def load_plan():
        el('assistant-story').locator('summary').click()
        el('story-response').set_input_files({
            'name':'plan.json', 'mimeType':'application/json', 'buffer':json.dumps(host_plan).encode()
        })

    load_plan()
    expect(el('coach-summary')).to_contain_text('Assistant plan')
    expect(el('coach-setup')).to_be_hidden()
    expect(el('coach-summary')).to_contain_text('Dark explainer')
    expect(el('coach-scenes')).to_contain_text('Slide 2')
    expect(el('coach-omitted')).to_contain_text('1')
    expect(el('coach-warnings')).to_contain_text('required step')
    expect(el('scene-title')).to_have_value('The turning tide')
    el('coach-back').click()
    expect(el('coach-local')).to_be_visible()
    expect(el('coach-goals').locator('input[value=explain]')).to_be_checked()
    el('coach-close').click()
    expect(el('scene-title')).to_have_value('The turning tide')
    page.evaluate("behaviour='late'")
    for stop in ('button', 'escape'):
        el('plan-section').click()
        el('coach-device').click()
        page.wait_for_function('window.releasePlan !== undefined')
        if stop == 'button':
            el('coach-stop').click()
            expect(el('coach-status')).to_contain_text('stopped')
        else:
            page.keyboard.press('Escape')
            expect(el('coach')).to_be_hidden()
            el('plan-section').click()
        el('coach-local').click()
        expect(el('coach-summary')).to_contain_text('Offline plan')
        page.evaluate("""() => {
          window.releasePlan('{"action":"draft","slides":[1],"pace":"quick","style":"ai"}');
          delete window.releasePlan;
        }""")
        page.wait_for_function('created===destroyed')
        expect(el('coach-summary')).to_contain_text('Offline plan')
        el('coach-close').click()
    page.evaluate("behaviour='invalid'")
    el('plan-section').click()
    el('coach-device').click()
    expect(el('coach-status')).to_contain_text('could not finish')
    expect(el('coach-use')).to_be_hidden()
    el('coach-local').click()
    el('coach-use').click()
    el('apply').click()
    after = save()
    assert after['sections'][0]['storyboard']
    assert before['sections'][1:] == after['sections'][1:]
    assert all(a['slides']==b['slides'] for a,b in zip(before['sections'],after['sections']))
    assert not any(marker in json.dumps(after) for marker in ('Preserve this draft','Offline plan','On-device AI'))
    # Reload a kept edit. The second section must start with an empty preview.
    reopen(after, 'Reloaded section')
    el('motion').click()
    expect(el('scene-title')).to_have_value(after['sections'][0]['storyboard'][0]['title'])
    el('skip').click()
    el('next').click()
    el('next').click()
    el('skip').click()
    el('motion').click()
    load_plan()
    expect(el('response-status')).to_contain_text('latest assistant plan')
    expect(el('coach')).to_be_hidden()
    el('plan-section').click()
    expect(el('coach-context')).to_have_text('Light on water')
    expect(el('coach-scenes')).to_be_empty()
    el('coach-local').click()
    expect(el('coach-scenes')).not_to_contain_text('The turning tide')
    el('coach-close').click()
    el('skip').click()
    first = before['sections'][0]
    first['title'] = first['slides'][0]['title'] = '繁體中文範例' * 10
    first['slides'][1].update(title='قراءة التعليمات',body='مثال واحد ' * 26)
    reopen(before,'Long names')
    el('motion').click()
    el('plan-section').click()
    layout(320)
    page.locator('[name=coach-goal][value=explain]').check()
    el('coach-local').tap()
    expect(el('coach-scenes')).to_contain_text('قراءة التعليمات')
    layout(320)
    el('coach-close').click()
    el('skip').click()
    for slide in first['slides']:
        slide['body'] = '長' * 330
    reopen(before,'Long captions')
    el('motion').click()
    el('plan-section').click()
    el('coach-local').click()
    expect(el('coach-status')).to_contain_text('320')
    expect(el('coach-use')).to_be_hidden()
    el('coach-close').click()
    el('skip').click()
    assert not errors, errors
    print('Passed offline planning, three goals, device simulation, stop, stale replies, scope, apply, keyboard and narrow screens.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--entry', type=Path, default=SOURCE)
    parser.add_argument('--channel', default='msedge')
    parser.add_argument('--screenshots', type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel, headless=True)
        try:
            check(browser.new_page(offline=True, reduced_motion='reduce', has_touch=True), args.entry, args.screenshots)
        finally:
            browser.close()
