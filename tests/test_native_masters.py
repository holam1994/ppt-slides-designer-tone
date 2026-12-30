"""Closed, in-memory master transfer checks. No Office installation needed."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import sys
import unittest

from pptx import Presentation
from PIL import Image
from lxml import etree as ET

S = Path(__file__).resolve().parents[1]/'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/scripts'
sys.path.insert(0,str(S))
import native_masters as nm

MASTER = 'ppt/slideMasters/slideMaster1.xml'
LAYOUT = 'ppt/slideLayouts/slideLayout1.xml'


def archive(parts):
    f = BytesIO()
    with ZipFile(f, 'w') as z:
        for path, data in parts.items():
            z.writestr(path,data)
    return ZipFile(f)


class MasterTests(unittest.TestCase):
    def setUp(self):
        src=Presentation()
        src.slides.add_slide(src.slide_layouts[0]).shapes.title.text='PRIVATE SLIDE CONTENT'
        f=BytesIO()
        src.save(f)
        with ZipFile(f) as z:
            self.source={n:z.read(n) for n in z.namelist()}
        self.deck={k:v for k,v in self.source.items() if k in (nm.DOC,nm.TYPES,nm.rels(nm.DOC),MASTER)}
        self.deck[MASTER]=self.source[MASTER]

    def transfer(self):
        with archive(self.deck) as dest, archive(self.source) as src:
            return nm.transfer(dest,src)

    def test_complete_native_master(self):
        data,counts=self.transfer()
        self.assertEqual(counts,dict(slideMaster=1,slideLayout=11,theme=1,image=0))
        self.assertNotIn(b'PRIVATE SLIDE CONTENT',b''.join(data.values()))
        main=nm.parse(data[nm.DOC])
        self.assertEqual(len(main.find(nm.P+'sldMasterIdLst')),2)
        ids=[n.get('id') for part in [MASTER,'ppt/slideMasters/native1.xml']
             for n in nm.parse(data[part]).iter(nm.P+'sldLayoutId')]
        self.assertEqual(len(set(ids)),22)

    def test_artwork_requires_actual_reference(self):
        buf=BytesIO()
        Image.new('RGB',(8,8),'white').save(buf,format='PNG')
        self.source['ppt/media/picture.png']=buf.getvalue()
        r=nm.parse(self.source[nm.rels(MASTER)])
        ET.SubElement(r,nm.PACK+'Relationship',Type=nm.REL+'/image',Id='rIdPhoto',Target='../media/picture.png')
        self.source[nm.rels(MASTER)]=nm.xml(r)
        with self.assertRaisesRegex(ValueError,'unused image'):
            self.transfer()
        master=nm.parse(self.source[MASTER])
        ET.SubElement(master.find(nm.P+'cSld/'+nm.P+'spTree'),'{http://schemas.openxmlformats.org/drawingml/2006/main}blip',
                      {'{'+nm.REL+'}embed':'rIdPhoto'})
        self.source[MASTER]=nm.xml(master)
        data,counts=self.transfer()
        self.assertEqual(counts['image'],1)
        with Image.open(BytesIO(data['ppt/media/native1.png'])) as img:
            self.assertEqual((img.size,img.convert('RGB').getpixel((1,1))),((8,8),(255,255,255)))

    def test_flatten_supported_stills_without_metadata(self):
        for fmt in ('PNG','JPEG','BMP','TIFF','GIF','WEBP'):
            with self.subTest(fmt=fmt):
                out=BytesIO()
                Image.new('RGB',(8,10),'white').save(out,format=fmt)
                b,kind=nm.clean_image(out.getvalue()+b'PRIVATE TRAILER')
                self.assertNotIn(b'PRIVATE TRAILER',b)
                with Image.open(BytesIO(b)) as img:
                    self.assertEqual(kind,'JPEG' if fmt=='JPEG' else 'PNG')
                    self.assertEqual(img.size,(8,10))
                    self.assertFalse(img.getexif())

    def test_reject_animation_and_vector(self):
        out=BytesIO()
        Image.new('RGB',(3,3),'white').save(out,format='GIF',save_all=True,
            append_images=[Image.new('RGB',(3,3),'black')])
        with self.assertRaisesRegex(ValueError,'single-frame'):
            nm.clean_image(out.getvalue())
        with self.assertRaises(OSError):
            nm.clean_image(b'<svg/>')

    def test_clean_rotated_photo_and_transparent_art(self):
        out=BytesIO()
        exif=Image.Exif()
        exif[274]=6
        exif[315]='PRIVATE AUTHOR'
        Image.new('RGB',(5,10),'white').save(out,format='JPEG',exif=exif)
        b,fmt=nm.clean_image(out.getvalue())
        self.assertNotIn(b'PRIVATE AUTHOR',b)
        with Image.open(BytesIO(b)) as img:
            self.assertEqual(img.size,(10,5))
        out=BytesIO()
        Image.new('RGBA',(3,3),(1,2,3,120)).save(out,format='PNG')
        b,fmt=nm.clean_image(out.getvalue())
        with Image.open(BytesIO(b)) as img:
            self.assertEqual(img.getpixel((0,0)),(1,2,3,120))

    def test_refuse_broken_families_and_linked_data(self):
        for name,kind in [(MASTER,'theme'),(LAYOUT,'slideMaster'),(MASTER,'slideLayout')]:
            path=nm.rels(name)
            orig=self.source[path]
            r=nm.parse(orig)
            node=next(v for v in r if v.get('Type').endswith('/'+kind))
            r.remove(node)
            self.source[path]=nm.xml(r)
            with self.assertRaises(ValueError):
                self.transfer()
            self.source[path]=orig
        self.source[nm.rels(MASTER)]=self.source[nm.rels(MASTER)].replace(b'<Relationship ', b'<Relationship TargetMode="External" ',1)
        with self.assertRaises(ValueError):
            self.transfer()

    def test_duplicate_layout_target(self):
        rel=nm.rels(MASTER)
        r=nm.parse(self.source[rel])
        rows=[v for v in r if v.get('Type').endswith('/slideLayout')]
        rows[1].set('Target',rows[0].get('Target'))
        self.source[rel]=nm.xml(r)
        with self.assertRaisesRegex(ValueError,'Duplicate layout'):
            self.transfer()

    def test_reject_active_parts_and_dimension_mismatch(self):
        self.source['ppt/vbaProject.bin']=b'fake'
        with self.assertRaises(ValueError):
            self.transfer()
        del self.source['ppt/vbaProject.bin']
        root=nm.parse(self.source[nm.DOC])
        root.find(nm.P+'sldSz').set('cx','10')
        self.source[nm.DOC]=nm.xml(root)
        with self.assertRaises(ValueError):
            self.transfer()
