"""Offline checks for the design panel and hidden image handling."""
import io
import json
import zipfile
import re
from pathlib import Path
from pptx import Presentation
from playwright.sync_api import sync_playwright, expect
from theme_browser import package, STUDIO


def verify(page):
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('request', lambda req: errors.append('unexpected network') if req.url.startswith(('http:', 'https:')) else None)
    page.goto(STUDIO.as_uri())
    loc = page.locator

    def saved():
        with page.expect_download() as action:
            page.click('#save')
        return json.loads(action.value.path().read_text('utf8'))

    loc('#film .thumb').nth(1).click()
    page.click('#design')
    page.click('#plan-apply')
    expect(loc('#brief-error')).to_contain_text('Who will see')
    loc('#story-who').fill('PRIVATE-AUDIENCE')
    page.click('#plan-apply')
    expect(loc('#brief-error')).to_contain_text('understand or decide')
    loc('#story-goal').select_option('approval')
    loc('#story-purpose').fill('PRIVATE-PLAN')
    loc('#plan-order').select_option('1')
    page.click('#plan-apply')
    expect(loc('#count')).to_have_text('6 / 6')
    page.click('#chart-open')
    loc('#data-title').fill('Share of places')
    loc('#data-unit').fill('%')
    loc('#data-source').fill('Fictional · April 2026')
    loc('#data-basis').select_option('Target')
    loc('#data-rows').fill('Cliffs | 37\nCliffs | 62')
    expect(loc('#data-feedback')).to_contain_text('different label')
    expect(loc('#data-apply')).to_be_disabled()
    loc('#data-rows').fill('Cliffs\t37\nBay\t62')
    expect(loc('#data-feedback')).to_contain_text('25 percentage points')
    expect(loc('#data-apply')).to_be_disabled()
    expect(loc('#whole-field')).to_be_hidden()
    loc('#data-story').select_option('neutral')
    expect(loc('#data-claim')).to_have_value('')
    expect(loc('#data-apply')).to_be_disabled()
    loc('#data-story').select_option('gap-0-1')
    expect(loc('#data-claim')).to_have_value('Target · Cliffs is 25 percentage points below Bay')
    expect(loc('#data-preview')).to_be_visible()
    loc('#data-rows').fill('Bay | 62\nCliffs | 37')
    expect(loc('#data-apply')).to_be_disabled()
    expect(loc('#data-story')).to_have_value('')
    expect(loc('#data-story')).to_be_enabled()
    loc('#data-story').select_option('gap-1-0')
    expect(loc('#data-preview')).to_be_visible()
    page.click('#data-apply')
    expect(loc('#slide')).to_have_attribute('aria-label', re.compile('Target.*Bay 62'))
    page.click('#design')
    page.click('#design-theme')
    loc('#theme-file').set_input_files({'name': 'fiction.potx', 'mimeType': 'application/octet-stream', 'buffer': package()})
    expect(loc('#theme-preview')).to_be_visible()
    expect(loc('#theme-details')).to_contain_text('#132B34')
    page.click('#theme-apply')
    p = saved()
    assert p['brand']['colors'][0].upper() == '#132B34'
    assert p['strategy']['goal'] == 'PRIVATE-PLAN'
    assert p['strategy']['who'] == 'PRIVATE-AUDIENCE'
    assert p['sections'][0]['slides'][1]['exhibit']['focus'] == 'Cliffs'
    assert 'PRIVATE"' not in json.dumps(p)
    assert p['sections'][0]['slides'][1]['exhibit']['rows'][0]['value'] == 62
    page.click('#design')
    page.click('#design-theme')
    page.click('#theme-undo')
    assert saved()['brand']['colors'][0] == '#103F42'
    page.set_input_files('#project', {'name':'deck.json','mimeType':'application/json','buffer':json.dumps(p).encode()})
    expect(loc('#open')).to_be_enabled()
    expect(loc('#count')).to_have_text('1 / 6')
    expect(loc('#film .thumb').nth(0)).to_contain_text('Field notes')
    loc('#film .thumb').nth(5).click()
    expect(loc('#chart-open')).to_have_text('Edit visual')
    with page.expect_download() as dl:
        page.click('#pptx')
    data = dl.value.path().read_bytes()
    deck = Presentation(io.BytesIO(data))
    text = '\n'.join(shape.text for shape in deck.slides[5].shapes if shape.has_text_frame)
    assert 'Target' in text and 'Bay' in text and '62%' in text and 'April 2026' in text and '25 pp vs Bay' in text
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        assert not any(marker in archive.read(n) for n in archive.namelist()
                       for marker in [b'PRIVATE-PLAN', b'PRIVATE-AUDIENCE'])
    page.click('#chart-open')
    expect(loc('#data-story')).to_have_value('saved')
    loc('#data-basis').select_option('Observed')
    loc('#data-title').fill('Course pass rate')
    loc('#data-rows').fill('Before | 62\nAfter | 77')
    expect(loc('#data-story')).to_be_enabled()
    loc('#data-story').select_option('gap-1-0')
    loc('#data-claim').fill('Study groups caused scores to rise')
    expect(loc('#data-feedback')).to_contain_text('other explanations')
    expect(loc('#data-feedback')).to_contain_text('15 percentage points')
    expect(loc('#data-claim')).to_have_value('Study groups caused scores to rise')
    page.click('#data-fact')
    expect(loc('#data-claim')).to_have_value('Course pass rate rose 15 percentage points')
    expect(loc('#data-preview')).to_be_visible()
    expect(loc('#data-feedback')).not_to_contain_text('other explanations')
    expect(loc('#data-fact')).to_have_count(0)
    loc('#data-unit').fill('bookings')
    loc('#data-rows').fill('Inlet | 108\nCliffs | 54\nEstuary | 38')
    expect(loc('#data-story')).to_be_enabled()
    expect(loc('#data-story option[value=share-0]')).to_have_count(0)
    loc('#data-whole').check()
    expect(loc('#data-story option[value=share-0]')).to_have_count(1)
    loc('#data-story').select_option('share-0')
    expect(loc('#data-feedback')).to_contain_text('108 of 200')
    loc('#data-source').fill('New test source, May 2026')
    expect(loc('#data-whole')).not_to_be_checked()
    expect(loc('#data-apply')).to_be_disabled()
    loc('#data-whole').check()
    loc('#data-rows').fill('Inlet | 107\nCliffs | 54\nEstuary | 38')
    expect(loc('#data-apply')).to_be_disabled()
    expect(loc('#data-whole')).not_to_be_checked()
    loc('#story-who').fill('')
    expect(loc('#data-feedback')).to_contain_text('Who will see')
    loc('#story-who').fill('Team')
    loc('#story-purpose').fill('')
    page.click('#find-message')
    expect(loc('#data-story')).to_be_enabled()
    loc('#data-kind').select_option('steps')
    loc('#data-rows').fill('Choose | Find a route\nWalk | Meet a guide')
    expect(loc('#data-feedback')).to_contain_text('2 steps')
    page.click('#data-apply')
    expect(loc('#slide')).to_have_attribute('aria-label', re.compile('Meet a guide'))
    page.click('#chart-open')
    page.click('#data-restore')
    expect(loc('#chart-open')).to_have_text('Chart or steps')
    # Old image deliberately contains a unique magenta marker. Neither the
    # sheet nor any motion mode may touch it, even when the file is valid.
    page.evaluate("""async () => {
      const p=Tone.sample(), sec=p.sections[0], s=sec.slides[1];
      const c=document.createElement('canvas'), ctx=c.getContext('2d');
      ctx.fillStyle='#ff00ff';ctx.fillRect(0,0,300,150);
      const hidden=c.toDataURL();
      s.slots[0].options[0].src=hidden;
      s.exhibit=TonePlan.exhibit({title:'Costs',basis:'Estimate',kind:'bars',unit:'HKD',source:'Test · June',
        rows:[{label:'Harbour',value:5},{label:'Beach',value:8}]});
      const stage=document.createElement('section');
      ToneSheet.render(stage,p);
      if([...stage.querySelectorAll('img')].some(i=>i.src===hidden))throw Error('hidden photo on sheet');
      const read=Tone.active;
      Tone.active=slot=>{if(read(slot)===hidden)throw Error('replaced image requested');return read(slot);};
      try {
        sec.storyboard=[{role:'Evidence',title:s.title,body:s.body,seconds:5,slideId:s.id}];
        const preview=document.createElement('canvas');
        await ToneExport.draw(preview,p,sec,s);
        const slide=preview.toDataURL();
        for (const mode of ['clean','noir','ai']) {
          sec.motion=mode;
          await ToneExport.frame(c,p,sec,2);
          if(c.toDataURL()!==slide)throw Error('Exhibit frame not faithful to slide');
        }
        sec.motion='clean';
        sec.storyboard.unshift({role:'Opening',title:sec.title,body:'',seconds:3,slideId:sec.slides[0].id});
        await ToneExport.frame(c,p,sec,0.1);
        await ToneExport.frame(c,p,sec,4);
        if(c.toDataURL()!==slide)throw Error('Mixed scene did not keep its exhibit');
      } finally {Tone.active=read;}
    }""")
    for width in [1440,768,390,320]:
        page.set_viewport_size({'width':width,'height':820})
        page.click('#design')
        for tab in ['plan','chart','theme']:
            page.click('#design-'+tab)
            assert page.evaluate('''() => {
                const d=document.querySelector('#design-dialog');
                return d.scrollWidth<=d.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1;
            }'''), (width,tab)
        page.keyboard.press('Escape')
    assert not errors,errors
    print('Design workflow passed offline. Strategy, charts, steps, theme, undo, reload, editable PPTX, sheet and motion privacy, four widths.')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge',headless=True)
        try:
            verify(browser.new_page(offline=True))
        finally:
            browser.close()
