"""Offline checks for the browser readers. All inputs are generated in memory."""
import argparse
from base64 import b64encode
from io import BytesIO
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

from openpyxl import Workbook
from pptx import Presentation
from playwright.sync_api import sync_playwright

STUDIO = (Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone'
          / 'skills/html-to-ppt-google-slides-canva/studio')


def word(compression=ZIP_DEFLATED, prefix='', extra=None):
    ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    payload = BytesIO()
    with ZipFile(payload, 'w', compression=compression) as archive:
        archive.writestr('word/document.xml', prefix + f"""<w:document {ns}><w:body>
        <w:p><w:r><w:t>Visits grew 12%.</w:t></w:r>
        <w:r><w:rPr><w:vanish/></w:rPr><w:t>PRIVATE</w:t></w:r>
        <w:r><w:rPr><w:rStyle w:val="s2"/></w:rPr><w:t>PRIVATE</w:t></w:r>
        <w:del><w:r><w:t>PRIVATE</w:t></w:r></w:del></w:p>
        <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Unit</w:t></w:r></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:r><w:t>kg</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
        </w:body></w:document>""")
        archive.writestr('word/styles.xml', f"""<w:styles {ns}>
        <w:style w:styleId="s1"><w:rPr><w:vanish/></w:rPr></w:style>
        <w:style w:styleId="s2"><w:basedOn w:val="s1"/></w:style></w:styles>""")
        if extra:
            archive.writestr(extra, 'PRIVATE')
    return payload.getvalue()


def slides():
    deck = Presentation()
    for i in (1, 2):
        slide = deck.slides.add_slide(deck.slide_layouts[6])
        slide.notes_slide.notes_text_frame.text = 'PRIVATE'
        if i == 1:
            slide._element.set('show', '0')
        slide.shapes.add_textbox(0, 0, 100, 100).text = 'PRIVATE' if i == 1 else '第二頁'
        box = slide.shapes.add_textbox(0, 0, 100, 100)
        box.text = 'PRIVATE'
        box._element.nvSpPr.cNvPr.set('hidden', '1')
    table = slide.shapes.add_table(2, 1, 0, 0, 100, 100).table
    table.cell(0, 0).text = 'Month'
    table.cell(1, 0).text = 'June'
    payload = BytesIO()
    deck.save(payload)
    return payload.getvalue()


def sheets():
    book = Workbook()
    sheet = book.active
    sheet.title = 'PRIVATE'
    sheet.append(['City', 'Share', 'PRIVATE'])
    sheet.append(['East', 0.125, 'PRIVATE', '="PRIVATE"'])
    sheet['B2'].number_format = '0.0%'
    sheet.append(['PRIVATE'])
    sheet.column_dimensions['C'].hidden = True
    sheet.row_dimensions[3].hidden = True
    other = book.create_sheet()
    other['A1'] = 'PRIVATE'
    other.sheet_state = 'veryHidden'
    payload = BytesIO()
    book.save(payload)
    return payload.getvalue()


def run(page):
    traffic = []
    page.on('request', lambda req: traffic.append(req.resource_type))
    for name in ('metrics', 'qualifiers', 'alignment', 'events', 'answers', 'evidence', 'imports'):
        page.add_script_tag(path=STUDIO / (name + '.js'))

    def read(ext, source, valid=True):
        raw = source if isinstance(source, bytes) else source.encode('utf8')
        packet = page.evaluate("""async ([ext,b64])=>{
          const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
          const file=new File([bytes],'PRIVATE'+ext);
          let packet;
          try {packet=await ToneImports.read(file);}
          catch (e) {return {error:e.message};}
          ToneEvidence.create().add('Materials',packet);
          return packet;
        }""", [ext, b64encode(raw).decode('ascii')])
        assert 'PRIVATE' not in json.dumps(packet)
        if not valid:
            assert packet.get('error'), ext
            return packet['error']
        assert packet.get('format') == 'tone-evidence-v1', packet
        assert packet['warnings'] and 0 < len(packet['records']) <= 500
        return [(item['locator'], item['text']) for item in packet['records']]

    for mode in (ZIP_DEFLATED, ZIP_STORED):
        rows = read('.DOCX', word(mode))
        assert ('Body 1', 'Visits grew 12%.') in rows
        assert ('Table at body 2, Row 2', 'kg') in rows
    rows = read('.pptx', slides())
    assert ('Slide 2', '第二頁') in rows and ('Slide 2, Table 1, Row 2', 'June') in rows
    rows = read('.xlsx', sheets())
    assert len(rows) == 2 and rows[1][0] == 'Sheet 1, Row 2' and '12.5%' in rows[1][1]
    assert read('.csv', 'City,Visits\n"North, A",120\n')[1] == ('Row 2', 'North, A | 120')
    assert read('.tsv', 'City\tVisits\nEast\t12\n')[1][1].endswith('East | 12')
    rows = read('.html', """<head><title>PRIVATE</title></head><body>
    <script>if(a<b)x='PRIVATE';</script><span aria-hidden="true">PRIVATE</span>
    <img src="https://example.org/PRIVATE"><iframe src="https://example.org">PRIVATE</iframe>
    <p>Report &amp; <a href="https://example.org/">findings</a></p></body>""")
    assert rows[0][1] == 'Report & findings'
    assert read('.html', '<p>'+'😀'*1001+'</p>')[1][1] == '😀'
    assert 'payroll' not in read('.csv','payroll,January\nTickets,12')[1][1]
    for styles in ['<style>.note{display:none}</style>', '<link rel=stylesheet href="test.css">','<div style="opacity:0">']:
        assert 'Styles' in read('.html',styles+'<p class="note">Secret</p>',False)
    assert read('.htm', '<p>Sample</p>')[0][1] == 'Sample'
    assert read('.htm','<p>Visible</p><dialog>PRIVATE</dialog><details>PRIVATE</details>') == [('Page excerpt 1','Visible')]
    assert read('.htm','<details open><p>Visible</p></details>') == [('Page excerpt 1','Visible')]
    assert read('.srt', '1\n00:01:10,000 --> 00:01:11,000\nOne <b>minute</b>')[0][1] == 'One minute'
    assert read('.vtt', 'WEBVTT\n\n00:01.000 --> 00:04.000\nHeading')[0][1] == 'Heading'
    for ext, source in [
            ('.csv', 'private\u202e'), ('.csv', b'\xff'), ('.csv', 'X\n'*501),
            ('.csv', 'hidden\u2060value'), ('.csv', 'hidden\U000e0061value'),
            ('.docx', word(extra='WORD/document.xml')), ('.docx', word(extra='ppt/presentation.xml')),
            ('.docx', word(extra='word/activeX/activeX1.bin')),
            ('.docx', word(extra='word/embeddings/oleObject1.bin')),
            ('.csv', '"open'), ('.csv', r'C:\private'), ('.vtt', 'bad timing'),
            ('.docx', word(prefix='<!DOCTYPE document>')), ('.docx', word(extra='../foo')),
            ('.docx', word(extra='word/vbaProject.bin')), ('.docx', word()[:-4]),
            ('.docx', word(ZIP_STORED).replace(b'12%', b'13%')),
            ('.xlsx', b''), ('.pptx', 'malformed')]:
        read(ext, source, False)
    assert 'PDF' in read('.pdf', 'unreadable', False)
    assert not traffic, traffic
    print('Passed nine browser file extensions, hidden text, size and format checks, PDF guidance and no page requests.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--channel', default='msedge')
    with sync_playwright() as browser:
        app = browser.chromium.launch(channel=parser.parse_args().channel, headless=True)
        try:
            run(app.new_page(offline=True))
        finally:
            app.close()
