"""Offline PowerPoint crop and Safe Share regression checks with fictional data."""
import argparse
import base64
import io
import zipfile
from pathlib import Path

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
from pptx import Presentation

STUDIO = (Path(__file__).resolve().parents[1] / 'plugins/ppt-slides-designer-tone'
          / 'skills/html-to-ppt-google-slides-canva/studio/index.html')


def check(page):
    failures = []
    page.on('request', lambda r: failures.append('Unexpected network request')
            if r.url.startswith(('http:', 'https:')) else None)
    page.on('pageerror', lambda error: failures.append(str(error)))
    page.goto(STUDIO.as_uri())
    # Cover crops hide red edges. Comparison must show both edges and the green centre.
    # Each slot also has a solid red alternative that must never reach the deck.
    page.evaluate("""() => {
      const project = Tone.sample();
      project.order = 1;
      project.brand.sources[0].note = 'PRIVATE-MARKER';
      project.brand.heading = 'Example Face';
      const c = document.createElement('canvas');
      c.width = 1600; c.height = 400;
      const g = c.getContext('2d');
      g.fillStyle = '#ff0000'; g.fillRect(0,0,1600,400);
      const other = c.toDataURL();
      g.fillStyle = '#00ff00'; g.fillRect(400,0,800,400);
      const image = c.toDataURL();
      for (const section of project.sections) {
        for (const slide of section.slides) for (const slot of slide.slots) {
          slot.options = [{src:other},{src:image,credit:'PRIVATE-MARKER'}];
          slot.selected = 1;
        }
      }
      for (const section of project.sections) {
        section.slides[1].background={selected:1,options:[{src:other},{src:image,credit:'PRIVATE-MARKER'}]};
      }
      const upload = project.sections[0].slides[0].slots[0];
      upload.upload = image;
      upload.selected = -1;
      upload.options = [{src:other}];
      window.fixture = project;
    }""")
    for method, name in [('pptx', 'presentation.pptx'), ('safePptx', 'presentation-safe-share.pptx')]:
        with page.expect_download() as event:
            page.evaluate('method => ToneExport[method](window.fixture)', method)
        assert event.value.suggested_filename == name
        path = event.value.path()
        deck = Presentation(path)
        flat = method == 'safePptx'
        assert len(deck.slides) == 6
        with zipfile.ZipFile(path) as archive:
            assert archive.testzip() is None
            media = [n for n in archive.namelist() if n.startswith('ppt/media/')]
            assert len(media) == (6 if flat else 10)
            assert not any(n.startswith(('docProps/', 'ppt/notes', 'customXml/')) for n in archive.namelist())
            xml = b''.join(archive.read(n) for n in archive.namelist() if n.endswith(('.xml', '.rels')))
            assert all(x not in xml for x in (b'PRIVATE-MARKER', b'srcRect', b'TargetMode="External"'))
            if flat:
                assert all(x not in xml for x in (b'Example Face', b'<a:t>', b'Tidal Form'))
            else:
                assert b'Tidal Form' in xml
                backgrounds = comparisons = 0
                for n in media:
                    image = Image.open(io.BytesIO(archive.read(n)))
                    assert image.format == 'JPEG' and not image.getexif()
                    assert image.size in {(1280,720),(540,463),(528,318),(602,351),(482,491)}
                    if image.size == (1280,720) and image.getpixel((80,80))[1] < 250:
                        backgrounds += 1
                        # Left of the torn paper. The selected green centre must
                        # still dominate even after the tint is applied.
                        red, green, blue = image.getpixel((80,80))
                        assert green > red+40
                    elif image.size in {(528,318),(602,351)}:
                        comparisons += 1
                        w,h = image.size
                        # Both edges of a fitted chart must survive export. The
                        # solid-red unselected alternative has no green centre.
                        for x in (w//8,7*w//8):
                            red, green, blue = image.getpixel((x,h//2))
                            assert red > 250 and green < 5 and blue < 5
                        red, green, blue = image.getpixel((w//2,h//2))
                        assert red < 5 and green > 250 and blue < 5
                        assert min(image.getpixel((w//2,5))) > 250
                    else:
                        red, green, blue = image.getextrema()
                        assert red[1] < 5 and green[0] > 250 and blue[1] < 5
                assert backgrounds == 3 and comparisons == 2
        if flat:
            for index, slide in enumerate(deck.slides):
                assert len(slide.shapes) == 1
                image = Image.open(io.BytesIO(slide.shapes[0].image.blob))
                assert image.size == (1280, 720) and image.format == 'PNG'
                preview = page.evaluate("""async n => {
                  const p = window.fixture;
                  const section = p.sections.find(s => s.id === p.orders[p.order][Math.floor(n/2)]);
                  const c = document.createElement('canvas');
                  await ToneExport.draw(c,p,section,section.slides[n%2]);
                  return c.toDataURL().split(',')[1];
                }""", index)
                expected = Image.open(io.BytesIO(base64.b64decode(preview)))
                assert ImageChops.difference(expected.convert('RGB'), image.convert('RGB')).getbbox() is None
    assert not failures, failures
    print('Offline PPTX passed. 8 crops exclude hidden edges and both fitted images retain visible edges. 6 Safe Share images match preview pixels.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--channel', default='msedge')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel, headless=True)
        try:
            check(browser.new_page(offline=True))
        finally:
            browser.close()

