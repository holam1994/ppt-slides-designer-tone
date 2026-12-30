"""Add complete supported native master families to a new private Tone PPTX.

No upload, macro execution, drawing conversion, or changes to input files.
Only the master, layout, theme and their approved visual assets can cross.
"""
import argparse
from io import BytesIO
from pathlib import Path
import posixpath
import re
from zipfile import ZipFile, ZIP_DEFLATED
from lxml import etree as ET
from PIL import Image, ImageOps
import sys
if __name__ == '__main__' and sys.flags.isolated:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
from local_paths import local

P = '{http://schemas.openxmlformats.org/presentationml/2006/main}'
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
RID = '{' + REL + '}id'
PACK = '{http://schemas.openxmlformats.org/package/2006/relationships}'
CT = '{http://schemas.openxmlformats.org/package/2006/content-types}'
DOC = 'ppt/presentation.xml'
TYPES = '[Content_Types].xml'
PARTS = {'slideMaster': ('slideMasters', P+'sldMaster'), 'slideLayout': ('slideLayouts', P+'sldLayout'),
         'theme': ('theme', '{http://schemas.openxmlformats.org/drawingml/2006/main}theme')}


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def inventory(z, source=False):
    entries = z.infolist()
    check(len(entries) <= 4096 and sum(i.file_size for i in entries) <= 180*1024**2, 'Deck too large')
    names = {i.filename.lower() for i in entries}
    check(len(names) == len(entries), 'Duplicate parts')
    for n in names:
        if source and re.fullmatch(r'ppt/printersettings/printersettings[0-9]+\.bin',n):
            continue  # Local print preferences are never copied.
        check(not re.search(r'\\|^/|(^|/)\.\.(/|$)|activex|customui|vbaproject|embeddings/|\.bin$', n),
              'Unsupported active or embedded content')


def parse(data):
    check(len(data) <= 8*1024**2, 'XML part too large')
    parser = ET.XMLParser(resolve_entities=False, no_network=True, load_dtd=False,
                          remove_pis=True, remove_comments=True, huge_tree=False)
    root = ET.fromstring(data, parser=parser)
    check(not root.getroottree().docinfo.doctype, 'Document types are unsupported')
    return root


def xml(root):
    return ET.tostring(root, encoding='UTF-8', xml_declaration=True, standalone=True)


def rels(name):
    folder, file = posixpath.split(name)
    return posixpath.join(folder, '_rels', file+'.rels')


def links(z, name):
    if rels(name) not in z.namelist():
        return {}
    result = {}
    for r in parse(z.read(rels(name))):
        target = r.get('Target', '')
        check(r.tag == PACK+'Relationship' and r.get('TargetMode', 'Internal') == 'Internal'
              and re.fullmatch(r'[\w./ -]+', target) and not target.startswith('//')
              and r.get('Type', '').startswith(REL+'/'), 'Unsupported or external relationship')
        path = posixpath.normpath(posixpath.join(posixpath.dirname(name), target)).lstrip('/')
        check(path.startswith('ppt/') and path in z.namelist(), 'Unresolved relationship')
        key = r.get('Id')
        check(key and key not in result, 'Invalid relationship identifier')
        result[key] = (r.get('Type')[len(REL)+1:], path)
    return result


def clean_image(raw):
    # A master can reference hidden artwork. Decode only known still formats,
    # bound expansion, and encode fresh pixels without EXIF or trailing payloads.
    allowed = ('PNG', 'JPEG', 'BMP', 'TIFF', 'WEBP', 'GIF')
    with Image.open(BytesIO(raw), formats=allowed) as pic:
        check(pic.width*pic.height <= 20000000 and getattr(pic, 'n_frames', 1) == 1,
              'Use single-frame artwork up to 20 megapixels')
        fmt = 'JPEG' if pic.format == 'JPEG' else 'PNG'
        mode = 'RGBA' if 'A' in pic.getbands() or 'transparency' in pic.info else 'RGB'
        image = ImageOps.exif_transpose(pic).convert(mode)
        image.info.clear()
        out = BytesIO()
        image.save(out, format=fmt, **({'quality': 95, 'subsampling': 0} if fmt=='JPEG' else {}))
        check(out.tell() <= 32*1024**2, 'Reduce master artwork size')
        return out.getvalue(), fmt


def transfer(deck, template):
    inventory(deck)
    inventory(template, source=True)
    main, source = [parse(f.read(DOC)) for f in (deck, template)]
    def size(doc):
        node = doc.find(P+'sldSz')
        return tuple(int(node.get(k)) for k in ('cx','cy'))
    check(size(main) == size(source), 'Use a copy with the exact slide size of the Tone export')
    masters = main.find(P+'sldMasterIdLst')
    roots = source.findall(P+'sldMasterIdLst/'+P+'sldMasterId')
    check(masters is not None and 1 <= len(roots) <= 32, 'Expected 1–32 masters')
    # Require an unmodified Studio file. Other presentation packages can contain
    # hidden notes, custom parts or linked objects that this tool cannot assess.
    paths = deck.namelist()
    for name in paths:
        check(name in (TYPES, '_rels/.rels', DOC, rels(DOC)) or
              re.fullmatch(r'ppt/(?:(?:slides|slideMasters|slideLayouts|theme)/(?:_rels/)?(?:slide|slideMaster|slideLayout|theme)\d+\.xml(?:\.rels)?|media/image\d+\.(?:jpg|png))',name),
              'Start from a fresh Studio export')
        if name.endswith('.rels'):
            check(all(r.get('TargetMode','Internal')=='Internal' for r in parse(deck.read(name))),
                  'Linked deck content is unsupported')
    data = {name:deck.read(name) for name in paths}
    content, index = parse(data[TYPES]), parse(data[rels(DOC)])
    existing = [int(x.get('id')) for x in masters]
    for n in paths:
        if re.fullmatch(r'ppt/slideMasters/slideMaster\d+\.xml', n):
            existing.extend(int(v.get('id')) for v in parse(data[n]).iter(P+'sldLayoutId'))
    ids = iter(range(max(existing)+1, 2**32))
    copied, counters = {}, {k:0 for k in [*PARTS, 'image']}
    source_links = links(template, DOC)

    def add_part(kind, old, owner=None):
        check(kind in counters, 'Master uses unsupported content. Use a native copy.')
        if old in copied:
            check(kind != 'slideLayout', 'Duplicate layout target')
            check(copied[old][0] == kind, 'Mismatched reference')
            return copied[old][1]
        counters[kind] += 1
        check(counters['slideLayout'] <= 128 and counters['image'] <= 256 and
              counters['theme'] <= 32 and counters['slideMaster'] <= len(roots), 'Template is too complex')
        raw = template.read(old)
        if kind == 'image':
            check(old.startswith('ppt/media/'), 'Image outside media folder')
            raw, fmt = clean_image(raw)
            name = 'ppt/media/native'+str(counters[kind])+('.png' if fmt=='PNG' else '.jpg')
            mime = 'image/'+fmt.lower()
            check(sum(len(b) for b in data.values())+len(raw) <= 180*1024**2, 'Master artwork too large')
            data[name] = raw
            copied[old] = (kind, name)
        else:
            folder, tag = PARTS[kind]
            check(old.startswith('ppt/'+folder+'/'), 'Unexpected master part')
            root = parse(raw)
            check(root.tag == tag, 'Unexpected XML root')
            check(not root.xpath('//*[@action]') and not any(ET.QName(n).localname in
                  ('oleObj','control','hlinkClick','hlinkHover','snd','videoFile','audioFile')
                  for n in root.iter()), 'Remove interactive or embedded objects from the source master')
            name = 'ppt/'+folder+'/native'+str(counters[kind])+'.xml'
            copied[old] = (kind, name)
            mime = 'application/vnd.openxmlformats-officedocument.'+('theme' if kind=='theme' else 'presentationml.'+kind)+'+xml'
            refs = links(template, old)
            used = set(root.xpath('//@r:embed', namespaces={'r':REL}))
            image_keys = {key for key,(part,_) in refs.items() if part=='image'}
            check(used == image_keys, 'Missing image or unused image relationship')
            other = {key:pair for key,pair in refs.items() if key not in used}
            if kind == 'slideMaster':
                root.set('preserve','1')
                layouts = list(root.iter(P+'sldLayoutId'))
                layout_keys = {v.get(RID) for v in layouts}
                check(len(layout_keys)==len(layouts)>0 and
                      layout_keys=={k for k,(part,_) in other.items() if part=='slideLayout'}
                      and len(other)==len(layouts)+1
                      and sum(t=='theme' for t,_ in other.values())==1,
                      'Missing layout or unsupported master relationship')
                for entry in layouts:
                    entry.set('id', str(next(ids)))
            elif kind == 'slideLayout':
                check(list(other.values())==[('slideMaster',owner)], 'Layout parent does not match its master')
                root.set('preserve','1')
            else:
                check(not other, 'Unsupported theme relationship')
            if refs:
                table = ET.Element(PACK+'Relationships',nsmap={None:PACK[1:-1]})
                for key,(child,target) in refs.items():
                    dest = add_part(child, target, old)
                    ET.SubElement(table, PACK+'Relationship', Id=key, Type=REL+'/'+child,
                                  Target=posixpath.relpath(dest, posixpath.dirname(name)))
                data[rels(name)] = xml(table)
            data[name] = xml(root)
        ET.SubElement(content,CT+'Override',PartName='/'+name,ContentType=mime)
        return name

    for i, master in enumerate(roots,1):
        key = 'rIdNative'+str(i)
        info = source_links.get(master.get(RID))
        check(info and info[0]=='slideMaster' and info[1] not in copied, 'Invalid master family')
        target = add_part(*info)
        ET.SubElement(index,PACK+'Relationship',Id=key,Type=REL+'/slideMaster',Target=target[4:])
        ET.SubElement(masters,P+'sldMasterId',{'id':str(next(ids)),RID:key})
    check(counters['slideMaster']==len(roots) and counters['slideLayout']>0, 'Missing native masters or layouts')
    data[DOC],data[rels(DOC)],data[TYPES] = xml(main),xml(index),xml(content)
    return data, counters


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('deck', type=Path)
    cli.add_argument('template', type=Path)
    cli.add_argument('output', type=Path)
    cli.add_argument('--reviewed-private-copy', action='store_true',
                     help='I accept that masters can include private text, art and image metadata.')
    args = cli.parse_args()
    if not args.reviewed_private_copy:
        cli.error('Review template privacy first. Master text, art and image metadata will remain in the copy.')
    check(args.deck.suffix.lower()==args.output.suffix.lower()=='.pptx'
          and args.template.suffix.lower() in ('.potx','.pptx'),'Choose PPTX files or a POTX template')
    args.deck, args.template, args.output = (local(p) for p in (args.deck,args.template,args.output))
    for path in (args.deck,args.template):
        check(path.is_file() and not path.is_symlink() and path.stat().st_size<=96*1024**2,'Check local input size')
    with ZipFile(args.deck) as deck, ZipFile(args.template) as template:
        data, counts = transfer(deck, template)
    with args.output.open('xb') as file, ZipFile(file,'w',ZIP_DEFLATED) as out:
        for path,raw in data.items():
            out.writestr(path,raw)
    print('Private copy saved.', counts, 'Inspect in PowerPoint before sharing.')


if __name__=='__main__':
    main()
