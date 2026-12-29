"""Offline browser check. Optional --evidence writes only fictional demo artifacts."""
import argparse
import json
import re
import tempfile
import zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pptx import Presentation

STUDIO = Path(__file__).resolve().parents[1] / "plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/index.html"


def check_story_review(page):
    """A retained figure without its month should prompt review and remain editable."""
    source = 'In April, the gallery welcomed 24 visitors.'
    caption = 'The gallery welcomed 24 visitors.'
    project = page.evaluate("""body => {
      const p = Tone.sample();
      const section = p.sections[0];
      const slide = section.slides[0];
      slide.title = section.title = 'Gallery attendance';
      slide.body = body;
      section.slides = [slide];
      section.storyboard = [{slideId:slide.id,role:'Evidence',title:slide.title,body,seconds:5}];
      return {brand:p.brand,title:'Fictional monthly review',sections:[section]};
    }""", source)
    page.set_input_files('#project', {'name':'attendance.json','mimeType':'application/json',
                                     'buffer':json.dumps(project).encode()})
    expect(page.locator('#title')).to_have_text(project['title'])
    page.click('#motion')
    expect(page.locator('#scene-body')).to_have_value(source)
    warning = page.locator('#scene-warnings li').filter(has_text=re.compile('time window', re.I))
    expect(warning).to_have_count(0)
    page.fill('#scene-body', caption)
    expect(warning.first).to_be_visible()
    page.fill('#scene-body', source)
    expect(warning).to_have_count(0)
    page.fill('#scene-body', caption)
    expect(warning.first).to_be_visible()
    page.click('#assistant-story summary')
    with page.expect_download() as request:
        page.click('#story-request')
    prompt = request.value.path().read_text(encoding='utf8')
    assert 'one visual change' in prompt and source in prompt
    expect(page.locator('#apply')).to_be_enabled()
    page.click('#apply')
    with page.expect_download() as saved:
        page.click('#save')
    section = json.loads(saved.value.path().read_text(encoding='utf8'))['sections'][0]
    assert section['slides'][0]['body'] == source
    assert section['storyboard'][0]['body'] == caption
    print('Time warning, assistant guidance and nonblocking storyboard save passed')


def check(page, dest):
    errors, external = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: external.append(r.url) if r.url.startswith(("https:", "http:")) else None)
    page.set_default_timeout(7000)
    page.goto(STUDIO.as_uri())
    page.wait_for_selector('#film .thumb canvas')
    assert page.locator('#film .thumb').count() == 6
    page.locator('.region').first.hover()
    page.wait_for_selector('#picker:not([hidden])')
    assert page.locator('#images .option').count() == 4
    download_demo = page.expect_download()
    with download_demo as request:
        page.evaluate('() => ToneExport.pptx(Tone.sample())')
    request.value.save_as(dest/'Tidal Form.pptx')
    page.wait_for_timeout(450)
    page.screenshot(path=dest/'studio.png', full_page=True)
    page.get_by_text('Option 2', exact=True).click()
    page.click('#sheet-tab')
    page.evaluate('() => Promise.all([...document.querySelectorAll("#tone-sheet img")].map(i => i.decode()))')
    page.locator('#tone-sheet').screenshot(path=dest/'designer-sheet.png')
    pdf = page.pdf(path=dest/'Designer Sheet.pdf',prefer_css_page_size=True,print_background=True)
    assert len(re.findall(rb'/Type\s*/Page\b', pdf)) == 1
    print('One-page print and carousel passed')

    def download(control, name):
        with page.expect_download(timeout=22000) as request:
            page.click(control)
        request.value.save_as(dest/name)
        return dest/name

    notes=download('#notes','notes.md')
    assert 'Tidal Form' in notes.read_text(encoding='utf8')
    page.click('#order-tab')
    assert page.locator('#orders article').count() == 3
    assert page.locator('#orders .thumb').count() == 18
    page.get_by_text('Use order 2',exact=True).click()
    page.click('#next')
    page.click('#next')
    assert page.locator('#dialog').is_visible()
    assert page.locator('#styles button').count() == 3
    for style in ('clean','ai','noir'):
        page.click('#styles button[value="'+style+'"]')
        page.wait_for_timeout(300)
        assert page.evaluate("document.querySelector('#preview').getContext('2d').getImageData(5,5,1,1).data[3]") > 0
    assert 'Dark explainer' in download('#brief','motion.md').read_text(encoding='utf8')
    page.screenshot(path=dest/'motion.png')
    movie=download('#video','demo.webm')
    assert movie.stat().st_size > 10000
    clip = page.evaluate("""async data => {
      const el = document.createElement('video');
      el.src=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:'video/webm'}));
      el.muted=true; await el.play();
      return new Promise((resolve,reject)=>{
        el.onended=()=>resolve([el.videoWidth,el.videoHeight,el.currentTime]);
        el.onerror=()=>reject(Error('Playback failed'));
        el.playbackRate=4;
        setTimeout(()=>reject(Error('Playback timeout')),12000);
      })
    }""", __import__('base64').b64encode(movie.read_bytes()).decode())
    print('Video playback',clip)
    expected_time = page.evaluate("ToneStory.generate(Tone.sample().sections[2]).total")
    assert clip[0:2] == [1280,720] and abs(expected_time-clip[2]) < 1.5
    expect(page.locator('#section-position')).to_have_text('Section 1 of 3')
    page.click('#assistant-story summary')
    req=download('#story-request','request.txt').read_text(encoding='utf8')
    assert 'Field notes' in req and 'Light on water' not in req and 'data:image' not in req
    assert 'The turning tide' not in req and 'Original Studio illustration' not in req
    reply=json.loads(req.split('\n\n')[-3])

    def load_reply():
        page.set_input_files('#story-response',{'name':'story.json','mimeType':'application/json',
                                                'buffer':json.dumps(reply).encode()})
    load_reply()
    expect(page.locator('#response-status')).to_contain_text('placeholder')
    reply['scenes']=[dict(source=2,role='Step',title='Return to the same spot',body='Record one sound.')]
    load_reply()
    expect(page.locator('#response-status')).to_contain_text('Draft loaded')
    expect(page.locator('#scene-seconds')).to_have_value('2')
    page.click('#pace-relaxed')
    expect(page.locator('#scene-seconds')).to_have_value('3')
    page.click('#pace-quick')
    page.fill('#scene-body','Sketch a familiar view at a different hour.')
    expect(page.locator('#scene-seconds')).to_have_value('4')
    page.fill('#scene-seconds','7')
    page.keyboard.press('Escape')  # Dismissed confirmation must leave the draft open.
    expect(page.locator('#dialog')).to_be_visible()
    page.click('#apply')
    expect(page.locator('#count')).to_have_text('3 / 6')
    page.click('#next')
    page.click('#next')
    expect(page.locator('#section-position')).to_have_text('Section 2 of 3')
    original=page.locator('#scene-title').input_value()
    page.click('#assistant-story summary')
    load_reply()
    expect(page.locator('#response-status')).to_contain_text('another section')
    expect(page.locator('#scene-title')).to_have_value(original)
    page.click('#skip')
    page.click('#next')
    page.click('#next')
    expect(page.locator('#section-position')).to_have_text('Section 3 of 3')
    page.click('#skip')
    expect(page.locator('#count')).to_have_text('6 / 6')
    page.locator('#film .thumb').first.click()
    page.click('#motion')
    expect(page.locator('#scene-seconds')).to_have_value('7')
    page.click('#pace-quick')
    page.click('#skip')
    print('Three separate section endings, timing, assistant round trip and cross-section rejection passed')
    page.locator('#film .thumb').nth(3).click()
    page.locator('.region').nth(1).focus()
    page.keyboard.press('Enter')
    page.keyboard.press('Escape')
    assert page.locator('#picker').is_hidden()
    page.locator('.region').nth(1).hover()
    with page.expect_file_chooser() as request:
        page.locator('.upload').click()
    request.value.set_files(dest/'designer-sheet.png')
    expect(page.locator('#credits')).to_contain_text('Local upload')
    saved=download('#save','review.json')
    p=json.loads(saved.read_text(encoding='utf8'))
    assert p['order'] == 1 and p['sections'][2]['motion']=='noir'
    assert p['sections'][2]['storyboard'][0]['seconds']==7
    assert all('storyboard' not in section for section in p['sections'][:2])
    assert p['sections'][0]['slides'][0]['slots'][0]['selected']==1
    assert [s['selected'] for s in p['sections'][1]['slides'][1]['slots']] == [0,-1]
    page.set_input_files('#project',saved)
    expect(page.locator('#count')).to_have_text('1 / 6')
    assert 'Field notes' in page.locator('#where').inner_text()
    path=download('#pptx','review.pptx')
    prs=Presentation(path)
    assert len(prs.slides)==6
    assert any('Field notes' in getattr(s,'text','') for s in prs.slides[0].shapes)
    with zipfile.ZipFile(path) as archive:
        assert archive.testzip() is None
        assert len([f for f in archive.namelist() if f.startswith('ppt/media/')])==10
        assert not any(b'TargetMode="External"' in archive.read(f) for f in archive.namelist() if f.endswith('.rels'))
    print('Six-slide editable PPTX, reordering, independent upload and reload passed')
    print('16-placement stress check')
    metrics=page.evaluate("""async () => {
      const p=Tone.sample();
      const seed=p.sections[0].slides[1];
      for(let i=0;i<9;i++){
        const extra=structuredClone(seed);extra.id='extra'+i;p.sections[0].slides.push(extra);
      }
      const slots=p.sections.flatMap(s=>s.slides.flatMap(a=>a.slots));
      const canvas=document.createElement('canvas'); canvas.width=80;canvas.height=50;
      const g=canvas.getContext('2d');
      let n=0;
      for (const slot of slots) for(const o of slot.options) {
        g.fillStyle='hsl('+7*n+++' 75% 45%)'; g.fillRect(0,0,80,50);o.src=canvas.toDataURL();
      }
      const checked=await Tone.validate(p);
      const arr=checked.sections.flatMap(s=>s.slides.flatMap(a=>a.slots));
      return [arr.length,new Set(arr.flatMap(a=>a.options.map(o=>o.src))).size];
    }""")
    assert metrics==[16,48],metrics
    page.set_viewport_size({'width':390,'height':844})
    page.locator('.region').first.tap()
    assert page.locator('#picker').is_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert page.evaluate("document.querySelector('#images').scrollWidth <= document.querySelector('#images').clientWidth + 1")
    page.screenshot(path=dest/'mobile.png',full_page=True)
    page.set_viewport_size({'width':1400,'height':980})
    result=page.evaluate("""async () => {
      const p=Tone.sample(), q=p.sections[0].slides[0].slots[0];
      q.options.pop(); p.orders=p.orders.slice(0,1);
      const accepted=await Tone.validate(p);
      q.options[0].src='https://example.com/untrusted.jpg';
      try { await Tone.validate(p); return false; }
      catch {return accepted.orders.length===1 && accepted.sections[0].slides[0].slots[0].options.length===2;}
    }""")
    assert result
    p['brand']['sources'][0].update({'note':'PRIVATE-CANARY','title':'HIDDEN-CANARY'})
    raw=json.dumps({'brand':p['brand'],'title':'Sheet only'}).encode()
    page.set_input_files('#project',{'name':'sheet.json','mimeType':'application/json','buffer':raw})
    expect(page.locator('#title')).to_have_text('Sheet only')
    assert 'CANARY' not in page.locator('#tone-sheet').inner_text()
    assert page.locator('#pptx').is_hidden()
    check_story_review(page)
    assert not errors, errors
    assert not external, 'Unexpected network request'
    print('Mobile, constrained orders, two options, remote rejection and sheet privacy passed. No external requests.')


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--channel',default='msedge')
    parser.add_argument('--evidence',type=Path)
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        dest=args.evidence or Path(tmp)
        dest.mkdir(exist_ok=True)
        browser=pw.chromium.launch(channel=args.channel,headless=True)
        page=browser.new_page(viewport={'width':1400,'height':980},offline=True,has_touch=True)
        try:
            check(page,dest)
        except Exception:
            page.screenshot(path=dest/'failure.png',full_page=True)
            print('Studio status',page.locator('#status').inner_text(),page.locator('#motion-status').inner_text())
            raise
        finally:
            browser.close()
