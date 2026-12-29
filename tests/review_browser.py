"""Offline end-to-end Evidence Review. Fictional text only."""
import argparse
import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva'
sys.path.insert(0, str(ROOT / 'scripts'))
from extract import write


def check_semantic(page, quote, marker, label):
    """Replay synthetic local scores. No model or service is contacted."""
    query = 'How many visitors joined?'
    other = '金曜日の海岸散歩には18人が参加しました。'
    page.click('#review-another')
    page.fill('#review-text', other)
    page.check('#review-consent')
    page.click('#review-add')
    page.fill('#review-query', query)
    page.click('#review-search')
    expect(page.locator('#review-results label').first).to_contain_text(quote)
    page.click('#review-tools > summary')
    page.click('#review-semantic summary')
    chooser = page.locator('#review-semantic-file')
    page.once('dialog', lambda d: d.dismiss())
    page.click('#review-semantic-prepare')
    expect(chooser).to_be_disabled()
    expect(page.locator('#review-results label').first).to_contain_text(quote)

    def prepare():
        page.once('dialog', lambda d: d.accept())
        with page.expect_download() as saved:
            page.click('#review-semantic-prepare')
        assert saved.value.suggested_filename == 'tone-search.json'
        raw = saved.value.path().read_text(encoding='utf8')
        doc = json.loads(raw)
        assert set(doc) == {'format', 'request', 'query', 'approved', 'passages'}
        assert doc['format'] == 'tone-embedding-request-v1' and doc['approved'] is True
        assert doc['query'] == query and doc['passages'] == [quote, marker, other]
        assert label not in raw and 'private-file-name' not in raw
        expect(page.locator('#review-results input')).to_have_count(0)
        expect(chooser).to_be_enabled()
        return doc['request']

    def scores(key):
        payload = {'format':'tone-embedding-scores-v1', 'request':key, 'scores':[0.2,-0.5,0.96]}
        chooser.set_input_files({'name':'tone-scores.json','mimeType':'application/json',
                                 'buffer':json.dumps(payload).encode()})

    old = prepare()
    page.fill('#review-query', 'Different question')
    expect(chooser).to_be_disabled()
    page.fill('#review-query', query)
    prepare()
    scores(old)
    expect(page.locator('#review-status')).to_contain_text('does not match')
    expect(page.locator('#review-results input')).to_have_count(0)
    expect(page.locator('#review-request')).to_be_disabled()
    prepare()
    chooser.set_input_files({'name':'large.json','mimeType':'application/json','buffer':b' ' * 32769})
    expect(page.locator('#review-status')).to_contain_text('32 KiB')
    expect(chooser).to_be_disabled()
    key = prepare()
    scores(key)
    expect(page.locator('#review-semantic-results')).to_be_visible()
    expect(chooser).to_be_disabled()
    # Word matching can change the order even when a model score is highest.
    candidates = page.locator('#review-results label')
    page.click('#review-selection > summary')
    ranked = candidates.all_text_contents()
    translated = candidates.filter(has_text=other).locator('input')
    translated.check()
    page.click('#review-request')
    prompt = page.locator('#review-prompt').text_content()
    assert other in prompt and all(x not in prompt for x in (quote, marker, key, label))
    expect(page.locator('#review-apply')).to_be_disabled()
    page.click('#review-close')
    page.click('#evidence')
    expect(candidates).to_have_text(ranked)
    expect(translated).to_be_checked()
    # Keep uncited pins visible under the same numbers sent to the assistant.
    candidates.filter(has_text=quote).locator('input').check()
    page.click('#review-request')
    request = page.locator('#review-prompt').text_content().split('\n\n')
    pins = [p['text'] for p in json.loads(request[-1])['passages']]
    assert len(pins) == 2 and set(pins) == {quote, other}
    answer = dict(json.loads(request[-3]), status='supported', body=quote,
                  citations=[pins.index(quote)+1], question='')
    page.set_input_files('#review-response', {
        'name':'two-pins.json','mimeType':'application/json','buffer':json.dumps(answer).encode()})
    shown = page.locator('#review-citations .review-passage')
    expect(shown).to_have_count(2)
    for i,text in enumerate(pins):
        state = 'Cited' if text == quote else 'Pinned only'
        expect(shown.nth(i).locator('small')).to_have_text(f'Source {i+1} · {state}')
        expect(shown.nth(i).locator('span')).to_have_text(text)
    expect(page.locator('#review-apply')).to_be_disabled()
    page.click('#review-tools > summary')
    page.click('#review-semantic summary')
    page.click('#review-semantic-discard')
    expect(page.locator('#review-response')).to_be_disabled()
    expect(page.locator('#review-results input')).to_have_count(0)
    prepare()
    page.click('#review-close')
    page.click('#evidence')
    expect(chooser).to_be_disabled()
    page.fill('#review-query', query)
    page.click('#review-tools > summary')
    page.click('#review-semantic summary')
    prepare()
    page.locator('#review-sources button').last.click()
    expect(chooser).to_be_disabled()
    page.click('#review-semantic summary')
    return key


def check_missing_proof(page):
    """Related April amounts cannot support a claim about April net profit."""
    passages = ['April revenue reached HKD 2000.', 'April ad spend reached HKD 900.']
    query = 'What was net profit in April?'
    original = page.locator('#review-original').text_content()
    expect(page.locator('#review-sources li')).to_have_count(0)
    page.fill('#review-text', '\n\n'.join(passages))
    page.check('#review-consent')
    page.click('#review-add')
    page.fill('#review-query', query)
    page.click('#review-search')

    def abstains():
        expect(page.locator('#review-empty')).to_be_visible()
        expect(page.locator('#review-results input')).to_have_count(0)
        for control in ('#review-request', '#review-response', '#review-apply'):
            expect(page.locator(control)).to_be_disabled()
        expect(page.locator('#review-original')).to_have_text(original)
        page.click('#review-more')
        expect(page.locator('#review-label')).to_be_focused()
        expect(page.locator('#review-query')).to_have_value(query)

    abstains()
    page.click('#review-tools > summary')
    page.click('#review-semantic summary')
    page.once('dialog', lambda d: d.accept())
    with page.expect_download() as saved:
        page.click('#review-semantic-prepare')
    doc = json.loads(saved.value.path().read_text(encoding='utf8'))
    assert doc['query'] == query and doc['passages'] == passages
    payload = {'format':'tone-embedding-scores-v1', 'request':doc['request'], 'scores':[0.99, 0.98]}
    page.set_input_files('#review-semantic-file', {
        'name':'tone-scores.json', 'mimeType':'application/json', 'buffer':json.dumps(payload).encode()})
    expect(page.locator('#review-status')).to_contain_text('No supporting passage found with E5')
    excluded = page.locator('#review-excluded')
    expect(excluded).to_be_visible()
    page.click('#review-excluded-title')
    expect(excluded.locator('input')).to_have_count(0)
    opener = excluded.locator('button').first
    opener.press('Enter')
    comparison = excluded.locator('.review-comparison').first
    expect(comparison).to_be_visible()
    expect(comparison).to_contain_text(query)
    expect(comparison).to_contain_text('Screening note')
    expect(comparison).to_contain_text(original or 'No body text yet.')
    comparison.locator('button').press('Enter')
    expect(page.locator('#review-query')).to_be_focused()
    expect(page.locator('#review-query')).to_have_value(query)
    opener.press('Space')
    expect(comparison).to_be_empty()
    expect(comparison).to_be_hidden()
    for text in passages:
        expect(excluded).to_contain_text(text)
    expect(page.locator('#review-prompt')).to_be_empty()
    expect(page.locator('#review-semantic-results')).to_be_hidden()
    abstains()
    page.click('#review-semantic summary')
    page.once('dialog', lambda d: d.dismiss())
    page.click('#review-clear')
    expect(page.locator('#review-query')).to_have_value(query)
    expect(page.locator('#review-sources li')).to_have_count(1)
    page.once('dialog', lambda d: d.accept())
    page.click('#review-clear')
    expect(page.locator('#review-empty')).to_be_hidden()
    expect(page.locator('#review-query')).to_have_value('')
    expect(page.locator('#review-sources li')).to_have_count(0)
    expect(page.locator('#review-original')).to_have_text(original)
    expect(page.locator('#review-excluded')).to_be_hidden()
    expect(page.locator('#review-excluded-list')).to_be_empty()
    page.fill('#review-text', 'A new source about Saturday visits.')
    page.check('#review-consent')
    page.click('#review-add')
    expect(page.locator('#review-query')).to_have_value('')
    expect(page.locator('#review-status')).to_contain_text('Enter a question')
    expect(page.locator('#review-results input')).to_have_count(0)
    page.once('dialog', lambda d: d.accept())
    page.click('#review-clear')


def check_discovery(page):
    """Local comparison never pins, authorizes, or reuses an old request."""
    for width in (320, 390, 1366):
        page.set_viewport_size({'width':width, 'height':900})
        page.goto((ROOT / 'studio/index.html').as_uri())
        page.click('#evidence')
        query = 'How many visitors joined the garden tour in May?'
        examples = [f'In May, 12 visitors joined the garden tour. Source {n}.' for n in range(7)]
        page.fill('#review-text', '\n\n'.join([*examples, 'The souvenir shop is blue.']))
        page.check('#review-consent')
        page.click('#review-add')
        page.fill('#review-query',query)
        page.click('#review-search')
        page.click('#review-selection > summary')
        page.locator('#review-results input').first.check()
        page.click('#review-request')
        prompt = page.locator('#review-prompt').text_content()
        assert 'Source 0.' in prompt and 'Source 3.' not in prompt and 'souvenir' not in prompt
        page.click('#review-tools > summary')
        page.click('#review-discover-title')
        expect(page.locator('#review-discover-list label')).to_have_count(6)
        page.click('#review-discover-next')
        page.locator('#review-discover-list [data-kind=inspect] input').check()
        expect(page.locator('#review-compare')).to_contain_text('souvenir')
        page.click('#review-discover-prev')
        page.locator('#review-discover-list [data-kind=eligible] input').first.check()
        expect(page.locator('#review-discover-list input:disabled')).to_have_count(5)
        expect(page.locator('#review-compare-confirm')).to_be_hidden()
        expect(page.locator('#review-compare-list .review-passage')).to_have_count(2)
        assert page.locator('#review-dialog').evaluate('e => e.scrollWidth <= e.clientWidth + 1')
        page.click('#review-revise')
        expect(page.locator('#review-query')).to_be_focused()
        assert page.locator('#review-prompt').text_content() == prompt
        page.locator('#review-compare-list button').first.click()
        page.fill('#review-discover-filter','Source 3.')
        expect(page.locator('#review-discover-list label')).to_have_count(1)
        expect(page.locator('#review-refocus')).to_be_hidden()
        page.check('#review-compare-confirm')
        page.click('#review-refocus')
        expect(page.locator('#review-results label').first).to_contain_text('Source 3.')
        expect(page.locator('#review-results input:checked')).to_have_count(0)
        expect(page.locator('#review-request')).to_be_disabled()
        expect(page.locator('#review-prompt')).to_be_empty()
        expect(page.locator('#review-compare-list')).to_be_empty()
        page.click('#review-discover-title')
        page.locator('#review-discover-list input').first.check()
        page.fill('#review-query','Changed question')
        expect(page.locator('#review-discover')).to_be_hidden()
        expect(page.locator('#review-discover-list')).to_be_empty()
        expect(page.locator('#review-compare-query')).to_be_empty()
        page.click('#review-search')
        page.click('#review-discover-title')
        page.fill('#review-discover-filter','souvenir')
        expect(page.locator('#review-discover-list label')).to_have_count(1)
        page.once('dialog',lambda d:d.accept())
        page.click('#review-clear')
        expect(page.locator('#review-discover-list')).to_be_empty()
        expect(page.locator('#review-discover-filter')).to_have_value('')
        page.click('#review-close')


def check_inspection(page):
    """Only an author sees excluded records, including after a second review."""
    page.goto((ROOT / 'studio/index.html').as_uri())
    page.click('#evidence')
    original = page.locator('#review-original').text_content()
    good = 'April net profit was USD 500.'
    excluded = 'April revenue was USD 700.'
    page.fill('#review-text', good+'\n\n'+excluded)
    page.check('#review-consent')
    page.click('#review-add')
    page.fill('#review-query', 'What was net profit in April?')
    page.click('#review-search')
    page.click('#review-selection > summary')
    page.locator('#review-results input').check()
    page.click('#review-request')
    text = page.locator('#review-prompt').text_content()
    assert good in text and excluded not in text
    page.click('#review-tools > summary')
    page.click('#review-excluded-title')
    page.locator('#review-excluded-list button').first.press('Enter')
    expect(page.locator('.review-comparison')).to_contain_text('metric')
    expect(page.locator('#review-results input')).to_be_checked()
    assert text == page.locator('#review-prompt').text_content()
    for width in (320, 390, 1366):
        page.set_viewport_size({'width':width, 'height':900})
        assert page.locator('#review-dialog').evaluate('el=>el.scrollWidth<=el.clientWidth+1')

    def submit(selector, row):
        page.set_input_files(selector, {'name':'reply.json','mimeType':'application/json',
                                        'buffer':json.dumps(row).encode()})

    first = dict(json.loads(text.split('\n\n')[-3]), status='supported', body=good,
                 citations=[1], question='')
    submit('#review-response',first)
    panel = page.locator('#review-other')
    expect(panel).to_be_visible()
    expect(panel).to_contain_text(excluded)
    page.click('#review-meaning-start')
    expect(panel).to_be_hidden()
    second = page.locator('#review-meaning-prompt').text_content()
    assert good in second and excluded not in second
    key = json.loads(second.split('\n\n')[-3])['request']
    submit('#review-meaning-response',dict(request=key,verdict='supported',citations=[1],
                                           reason='This is the net profit for April.',question=''))
    expect(panel).to_be_visible()
    expect(panel).to_contain_text(excluded)
    expect(page.locator('#review-verify')).not_to_be_checked()
    expect(page.locator('#review-apply')).to_be_disabled()
    page.locator('#review-keep').press('Enter')
    expect(page.locator('#review-excluded-title')).to_be_focused()
    expect(page.locator('#review-other-list')).to_be_empty()
    expect(page.locator('#review-apply')).to_be_disabled()
    expect(page.locator('#review-meaning-prompt')).to_be_empty()
    expect(page.locator('#review-original')).to_have_text(original)
    page.fill('#review-query','What was revenue in April?')
    expect(page.locator('#review-excluded-list')).to_be_empty()
    page.click('#review-search')
    expect(page.locator('#review-results')).to_contain_text(excluded)
    expect(page.locator('#review-results input:checked')).to_have_count(0)
    expect(page.locator('#review-request')).to_be_disabled()
    page.click('#review-close')
    expect(page.locator('#review-excluded-list')).to_be_empty()


def check_second_opinion(page):
    """Use fictional replies only. No assistant, model or account is involved."""
    page.goto((ROOT / 'studio/index.html').as_uri())
    page.click('#evidence')
    query = 'How many visitors joined the shore walk?'
    quote = 'On Friday 18 visitors joined the shore walk.'
    other = 'The shore walk drew 18 visitors on Friday.'
    label = 'Private local heading'
    original = page.locator('#review-original').text_content()
    expect(page.locator('#review-query')).to_have_value('')
    page.fill('#review-label',label)
    page.fill('#review-text',quote+'\n\n'+other+'\n\nUnpinned cedar specimen.')
    page.check('#review-consent')
    page.click('#review-add')
    page.fill('#review-query',query)
    page.click('#review-search')
    page.click('#review-selection > summary')
    for text in (quote, other):
        page.locator('#review-results label').filter(has_text=text).locator('input').check()
    verify = page.locator('#review-verify')
    apply = page.locator('#review-apply')
    response = page.locator('#review-response')
    second = page.locator('#review-meaning-response')
    prompt = page.locator('#review-meaning-prompt')
    state = page.locator('#review-meaning-state')
    downloads = []
    page.on('download',lambda item: downloads.append(item.suggested_filename))

    def submit(field, value):
        data = value if isinstance(value,bytes) else json.dumps(value).encode()
        field.set_input_files({'name':'reply.json','mimeType':'application/json','buffer':data})

    def locked():
        expect(verify).to_be_disabled()
        expect(verify).not_to_be_checked()
        expect(apply).to_be_disabled()
        expect(response).to_be_disabled()
        expect(page.locator('#review-request')).to_be_disabled()
        expect(page.locator('#review-original')).to_have_text(original)

    def prepare(stale=None):
        page.click('#review-request')
        parts = page.locator('#review-prompt').text_content().split('\n\n')
        pins = [p['text'] for p in json.loads(parts[-1])['passages']]
        assert len(pins)==2 and set(pins)=={quote, other}
        first = dict(json.loads(parts[-3]),status='supported',body=quote,
                     citations=[pins.index(quote)+1],question='')
        if stale:
            assert stale['request'] != first['request']
            submit(response,stale)
            expect(page.locator('#review-status')).to_contain_text('does not match')
            expect(verify).to_be_disabled()
        submit(response,first)
        verify.check()
        expect(apply).to_be_enabled()
        page.locator('#review-meaning-start').press('Enter')
        expect(state).to_contain_text('Waiting')
        locked()
        text = prompt.text_content()
        key = json.loads(text.split('\n\n')[-3])['request']
        assert len(key)==32 and key!=first['request'] and int(key,16)>=0
        assert all(t in text for t in (query,quote,other))
        assert all(t not in text for t in (label, 'Unpinned cedar', first['request']))
        return first,dict(request=key,verdict='supported',question='',citations=first['citations'],
                          reason='The cited sentence gives the attendance for this walk.')

    def reopen():
        page.keyboard.press('Escape')
        page.click('#evidence')

    def discard():
        page.once('dialog',lambda d:d.accept())
        page.click('#review-meaning-discard')
        expect(page.locator('#review-results input:checked')).to_have_count(2)
        expect(page.locator('#review-request')).to_be_enabled()
        expect(response).to_be_disabled()
        expect(verify).to_be_disabled()
        expect(prompt).to_have_text('')

    first, previous = prepare()
    page.once('dialog',lambda d:d.dismiss())
    page.locator('#review-meaning-download').press('Enter')
    expect(page.locator('#review-meaning-discard')).to_be_focused()
    assert not downloads
    discard()
    first, active = prepare(first)
    for width in (320,390,1366):
        page.set_viewport_size({'width':width,'height':900})
        assert page.locator('#review-dialog').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    page.once('dialog',lambda d:d.accept())
    with page.expect_download() as saved:
        page.click('#review-meaning-download')
    assert downloads==['second-opinion.txt']
    assert saved.value.path().read_text(encoding='utf8') == prompt.text_content()
    reopen()
    locked()
    assert active['request'] in prompt.text_content()
    submit(response,first)
    verify.dispatch_event('change')
    locked()
    submit(second,previous)
    expect(page.locator('#review-status')).to_contain_text('matching second opinion')
    locked()
    submit(second,b' ' * 32769)
    expect(page.locator('#review-status')).to_contain_text('32 KiB')
    locked()
    submit(second,b'{"verdict":"missing",'+json.dumps(active).encode()[1:])
    expect(page.locator('#review-status')).to_contain_text('valid JSON')
    locked()
    submit(second,dict(active,reason='\u200b'))
    expect(page.locator('#review-status')).to_contain_text('plain reason')
    locked()
    submit(second,dict(active,reason='The date\u2060 matches.'))
    expect(page.locator('#review-status')).to_contain_text('plain reason')
    locked()
    submit(second,dict(active,reason='<b>Bad markup</b>'))
    expect(page.locator('#review-status')).to_contain_text('plain reason')
    locked()
    missing = dict(active,verdict='missing',reason='The report omits the registration rule.',
                   question='Who counted the walkers?',citations=[])
    submit(second,missing)
    expect(state).to_contain_text('missing evidence')
    expect(page.locator('#review-meaning-reason')).to_have_text(missing['reason'])
    expect(page.locator('#review-meaning-question')).to_have_text(missing['question'])
    expect(second).to_be_disabled()
    submit(second,active)
    reopen()
    expect(state).to_contain_text('missing evidence')
    locked()
    discard()
    first, active = prepare(first)
    submit(second,dict(active,verdict='conflict',question='Were the same groups counted?',
                       reason='The two passages describe different populations.',citations=[1,2]))
    expect(state).to_contain_text('conflicting evidence')
    expect(page.locator('#review-meaning-citations')).to_contain_text('1, 2')
    locked()
    discard()
    first, active = prepare(first)
    submit(second,active)
    expect(state).to_contain_text('Assistant agrees')
    expect(verify).to_be_enabled()
    expect(verify).not_to_be_checked()
    expect(apply).to_be_disabled()
    verify.press('Space')
    reopen()
    expect(state).to_contain_text('Assistant agrees')
    expect(verify).not_to_be_checked()
    expect(apply).to_be_disabled()
    verify.press('Space')
    page.once('dialog',lambda d:d.dismiss())
    apply.press('Enter')
    expect(verify).not_to_be_checked()
    expect(apply).to_be_disabled()
    verify.check()
    page.once('dialog',lambda d:d.accept())
    apply.press('Enter')
    expect(page.locator('#review-original')).to_have_text(quote)
    expect(page.locator('#review-meaning')).to_be_hidden()
    expect(page.locator('#review-query')).to_have_value('')
    original = quote
    page.fill('#review-query',query)
    page.click('#review-search')
    for text in (quote,other):
        page.locator('#review-results label').filter(has_text=text).locator('input').check()
    prepare()
    page.click('#review-sources button')
    expect(second).to_be_disabled()
    expect(verify).to_be_disabled()
    expect(prompt).to_have_text('')
    expect(apply).to_be_disabled()
    assert downloads==['second-opinion.txt']


def check(page, dest):
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: requests.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    page.set_default_timeout(6500)
    page.goto((ROOT / 'studio/index.html').as_uri())
    page.wait_for_selector('#film .thumb canvas')
    page.click('#motion')
    page.click('#apply')
    page.click('#evidence')
    quote = 'On Friday 18 visitors joined the shore walk.'
    context = 'The route started at the pier. '+quote+' The walk ended at the lighthouse.'
    marker = 'HIDDEN-CANARY'
    label = 'PRIVATE-LABEL'
    source = dest / 'private-file-name.md'
    source.write_text(context+'\n\n'+marker, encoding='utf8')
    write(source, dest/'input.json')
    page.fill('#review-label', label)
    page.set_input_files('#review-file', dest/'input.json')
    expect(page.locator('#review-add')).to_be_disabled()
    page.check('#review-consent')
    page.click('#review-add')
    expect(page.locator('#review-sources')).to_contain_text(label)
    semantic_key = check_semantic(page, context, marker, label)
    page.fill('#review-query', 'How many visitors joined?')
    page.click('#review-search')
    page.click('#review-selection > summary')
    page.locator('#review-results input').first.check()
    page.click('#review-request')
    expect(page.locator('#review-preview')).to_be_visible()

    def download(selector, filename):
        with page.expect_download() as d:
            page.click(selector)
        d.value.save_as(dest/filename)
        return dest/filename

    cancelled = []
    page.once('dialog', lambda d:(cancelled.append(d.message),d.dismiss()))
    page.click('#review-download')
    assert len(cancelled)==1 and 'private' in cancelled[0]
    expect(page.locator('#review-status')).to_contain_text('Nothing downloaded')
    page.once('dialog', lambda d:d.accept())
    text = download('#review-download', 'handoff.txt').read_text(encoding='utf8')
    assert text == page.locator('#review-prompt').text_content()
    assert quote in text and all(x not in text for x in (marker, label, 'private-file-name'))
    def template():
        return json.loads(page.locator('#review-prompt').text_content().split('\n\n')[-3])

    def respond(row):
        page.set_input_files('#review-response', {
            'name':'reply.json', 'mimeType':'application/json', 'buffer':json.dumps(row).encode()})

    first = template()
    verify = page.locator('#review-verify')
    apply = page.locator('#review-apply')
    original = page.locator('#review-original').text_content()
    respond(dict(first, status='missing', question='How many visitors joined?', citations=[1]))
    expect(page.locator('#review-followup')).to_be_visible()
    expect(verify).to_be_disabled()
    expect(page.locator('#review-apply')).to_be_disabled()
    page.click('#review-followup')
    expect(page.locator('#review-response')).to_be_disabled()
    page.locator('#review-results input').first.check()
    page.click('#review-request')
    stale = dict(first, status='supported', body=quote, question='', citations=[1])
    respond(stale)
    expect(page.locator('#review-status')).to_contain_text('does not match')
    current = dict(stale, request=template()['request'])
    respond(dict(current, body=quote.replace('18','28')))
    expect(page.locator('#review-claim')).to_contain_text('Needs review')
    expect(verify).to_be_disabled()
    expect(apply).to_be_disabled()
    page.click('#review-add-proof')
    expect(page.locator('#review-label')).to_be_focused()
    page.click('#review-return')
    expect(page.locator('#review-query')).to_be_focused()
    expect(page.locator('#review-query')).to_have_value('How many visitors joined?')
    respond(current)
    expect(page.locator('#review-claim')).to_have_text('Check this quotation')
    expect(page.locator('#review-original-question')).to_have_text('How many visitors joined?')
    expect(page.locator('#review-body')).to_have_text(quote)
    citation = page.locator('#review-citations .review-passage')
    expect(citation.locator('small')).to_have_text('Source 1 · Cited')
    expect(citation.locator('strong')).to_have_text(label+' · Paragraph 1')
    expect(citation.locator('mark')).to_have_text(quote)
    expect(citation.locator('span')).to_have_text(context)
    expect(verify).not_to_be_checked()
    expect(apply).to_be_disabled()
    # A direct event must still be refused by the handler while unchecked.
    unexpected = []
    def reject_dialog(d):
        unexpected.append(d.type)
        d.dismiss()
    page.on('dialog',reject_dialog)
    apply.dispatch_event('click')
    page.remove_listener('dialog',reject_dialog)
    assert not unexpected
    for width in (320,390,1366):
        page.set_viewport_size({'width':width,'height':900})
        assert page.locator('#review-dialog').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    verify.press('Space')
    expect(apply).to_be_enabled()
    page.once('dialog',lambda d:d.dismiss())
    apply.press('Enter')
    expect(verify).not_to_be_checked()
    expect(apply).to_be_disabled()
    expect(page.locator('#review-original')).to_have_text(original)
    verify.check()
    respond(current)
    expect(verify).not_to_be_checked()
    expect(apply).to_be_disabled()
    verify.check()
    respond(stale)
    expect(page.locator('#review-status')).to_contain_text('does not match')
    expect(verify).to_be_disabled()
    expect(verify).not_to_be_checked()
    expect(apply).to_be_disabled()
    respond(current)
    verify.check()
    page.locator('#review-results input').first.uncheck()
    expect(verify).to_be_disabled()
    expect(verify).not_to_be_checked()
    expect(apply).to_be_disabled()
    page.locator('#review-results input').first.check()
    page.click('#review-request')
    current = dict(current, request=template()['request'])
    respond(current)
    verify.check()
    page.keyboard.press('Escape')
    page.click('#evidence')
    expect(verify).not_to_be_checked()
    expect(apply).to_be_disabled()
    respond(current)
    expect(verify).not_to_be_checked()
    verify.check()
    expect(apply).to_be_enabled()
    page.once('dialog', lambda d: d.accept())
    page.click('#review-apply')
    expect(page.locator('#review-original')).to_have_text(quote)
    expect(page.locator('#review-audit')).to_contain_text('Linked')
    page.click('#review-audit summary')
    expect(page.locator('#review-audit strong')).to_have_text(label+' · Paragraph 1')
    expect(page.locator('#review-audit .review-passage span')).to_have_text(context)
    expect(verify).not_to_be_checked()
    expect(apply).to_be_disabled()
    page.click('#review-sources button')
    expect(page.locator('#review-audit')).to_contain_text('changed')
    assert marker not in page.locator('#review-dialog').inner_text()
    page.fill('#review-text', marker)
    page.check('#review-consent')
    page.click('#review-add')
    page.click('#review-close')
    page.locator('#film .thumb').nth(2).click()
    page.click('#evidence')
    expect(page.locator('#review-sources li')).to_have_count(0)
    check_missing_proof(page)
    expect(page.locator('#review-query')).to_be_hidden()
    page.click('#review-example')
    page.check('#review-consent')
    page.click('#review-add')
    page.click('#review-tools > summary')
    for w in (320, 390, 768, 1366):
        page.set_viewport_size({'width':w, 'height':900})
        if w == 320:
            page.click('#review-semantic summary')
        assert page.locator('#review-dialog').evaluate('el=>el.scrollWidth<=el.clientWidth+1'), w
        assert page.locator('#review-search').evaluate("""button => {
            const range = document.createRange()
            range.selectNodeContents(button)
            return range.getClientRects().length === 1 && button.scrollWidth <= button.clientWidth + 1
        }"""), w
    page.click('#review-close')
    saved = download('#save','private.json')
    raw = saved.read_text(encoding='utf8')
    assert quote in raw and all(x not in raw for x in (label, marker, 'private-file-name', current['request'], semantic_key))
    assert json.loads(raw)['sections'][0]['storyReview'] is True
    pptx = download('#pptx', 'sample.pptx')
    with ZipFile(pptx) as archive:
        data = b''.join(archive.read(path) for path in archive.namelist())
        assert quote.encode() in data
        assert all(x.encode() not in data for x in (label, marker, current['request'], semantic_key))
    page.set_input_files('#project',saved)
    expect(page.locator('#count')).to_have_text('1 / 6')
    expect(page.locator('#story-review')).to_be_visible()
    page.click('#evidence')
    expect(page.locator('#review-sources li')).to_have_count(0)
    page.click('#review-close')
    page.click('#motion')
    expect(page.locator('#motion-review')).to_be_visible()
    for selector in ['#video','#brief']:
        expect(page.locator(selector)).to_be_disabled()
    page.click('#reset-scenes')
    page.once('dialog',lambda d: d.accept())
    page.click('#apply')
    page.click('#motion')
    expect(page.locator('#video')).to_be_enabled()
    assert quote in download('#brief','brief.txt').read_text(encoding='utf8')
    check_second_opinion(page)
    check_inspection(page)
    check_discovery(page)
    assert not errors and not requests,(errors,requests)
    print('Passed offline import, consent, synthetic E5 handoff, missing proof, follow-up, stale response, numbered pins, manual quote checks, second opinion locks, cancellation, revocation, isolated projects, JSON/PPTX privacy, storyboard recheck and mobile widths.')


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--channel',default='msedge')
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        browser=pw.chromium.launch(channel=parser.parse_args().channel,headless=True)
        page=browser.new_page(offline=True, reduced_motion='reduce',viewport={'width':1400,'height':960})
        try:
            check(page,Path(tmp))
        finally:
            browser.close()
