"""Turn selected fresh Tone Studio plots into private PowerPoint charts.

The recipient of this separate PPTX can read the selected Excel workbooks.
Never use this for Safe Share copies. No network, automation or Office required.
"""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from math import ceil, isfinite
from pathlib import Path
import posixpath
import re
from zipfile import BadZipFile, ZipFile, ZIP_DEFLATED

from PIL import Image
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE as CT, XL_LEGEND_POSITION, XL_DATA_LABEL_POSITION, XL_MARKER_STYLE
from pptx.enum.shapes import MSO_SHAPE_TYPE
from pptx.util import Pt

from local_paths import local
from native_masters import (PACK, REL, DOC, TYPES, check, inventory, parse, rels)

PX = 9525
KINDS = {
    'bars': ('Bars', CT.BAR_CLUSTERED),
    'column': ('Column', CT.COLUMN_CLUSTERED),
    'line': ('Line', CT.LINE_MARKERS),
    'stacked': ('Stacked column', CT.COLUMN_STACKED),
    'pie': ('Pie', CT.PIE),
    'doughnut': ('Doughnut', CT.DOUGHNUT),
    'radar': ('Radar / Spider', CT.RADAR_MARKERS),
}
PART = re.compile(r'ppt/(?:(?:slides/slide|slideMasters/slideMaster|slideLayouts/slideLayout|theme/theme)[1-9]\d*\.xml|media/image[1-9]\d*\.(?:jpg|png))')
BAD = 'Use a fresh editable Studio PowerPoint export with no added content'
STALE = 'Wrong or unsupported slide. Export the deck and the matching private JSON together'
RATE = {'%','％','percent','pct','percentage','百分比'}


def inspect_deck(z):
    """Only allow the fresh, passive Studio package structure."""
    inventory(z)
    names = set(z.namelist())
    mains = {n for n in names if PART.fullmatch(n) or n == DOC}
    check({TYPES, DOC, '_rels/.rels', rels(DOC)} <= names, BAD)
    owners = {rels(n): n for n in mains if n.endswith('.xml')}
    owners['_rels/.rels'] = ''
    check(names <= mains | owners.keys() | {TYPES} and not z.comment, BAD)
    linked = set()
    for member in z.infolist():
        n = member.filename
        check(member.orig_filename == n and not member.flag_bits & 1 and not member.comment and not member.extra, BAD)
        raw = z.read(member)
        if n.endswith(('.jpg','.png')):
            with Image.open(BytesIO(raw)) as img:
                check(img.format == ('PNG' if n.endswith('.png') else 'JPEG')
                      and img.width * img.height <= 8_000_000
                      and not any(k in img.info for k in ('exif','comment','xmp','photoshop'))
                      and ('icc_profile' not in img.info or sha256(img.info['icc_profile']).hexdigest()
                           == '12afb4d9953adee0607d347daee5b78b18d6b3cab2d572b88970703f5edb37bc')
                      and not getattr(img,'text',{}), BAD)
                img.verify()
            continue
        check(b'<!' not in raw and b'<?' not in raw[5:] and b'\x00' not in raw, BAD)
        root = parse(raw)
        if n in owners:
            check(root.tag == PACK+'Relationships', BAD)
            ids = set()
            for link in root:
                key = link.get('Id','')
                target = link.get('Target','')
                kind = link.get('Type','')
                check(link.tag == PACK+'Relationship' and re.fullmatch(r'rId[1-9]\d*',key)
                      and key not in ids and set(link.attrib) == {'Id','Target','Type'}
                      and kind in {REL+'/'+t for t in ('officeDocument','slide','slideMaster','slideLayout','theme','image')}
                      and re.fullmatch(r'(?:\.\./)?[a-zA-Z0-9]+/[a-zA-Z0-9]+\.(?:xml|jpg|png)',target), BAD)
                path = posixpath.normpath(posixpath.join(posixpath.dirname(owners[n]),target))
                check(path in mains, BAD)
                linked.add(path)
                ids.add(key)
        elif n == TYPES:
            allowed = {'application/vnd.openxmlformats-officedocument.'+t+'+xml' for t in
                       ('presentationml.presentation.main','presentationml.slide','presentationml.slideMaster',
                        'presentationml.slideLayout','theme')}
            allowed.update(('application/vnd.openxmlformats-package.relationships+xml','application/xml','image/jpeg','image/png'))
            check(all(x.get('ContentType') in allowed for x in root), BAD)
        else:
            check(not root.xpath('//*[@action or @macro or @show="0" or @hidden="1" or @*[local-name()="link"]]'), BAD)
            check(not any(el.tag.rsplit('}',1)[-1] in {'oleObj','control','graphicFrame','extLst','hlinkClick','hlinkMouseOver','AlternateContent','contentPart','timing'} for el in root.iter()), BAD)
    check(mains == linked, BAD)


def pages(project):
    by_id = {s['id']: s for s in project['sections']}
    order = project['orders'][project['order']]
    check(len(order) == len(set(order)) == len(by_id) == len(project['sections']) and set(order)==set(by_id), STALE)
    result = []
    for key in order:
        for idx, slide in enumerate(by_id[key]['slides']):
            x = slide.get('exhibit') or {}
            limit = {'bars':7,'table':10}.get(x.get('kind'))
            count = len(x['rows']) if limit else 0
            check(count <= 100, STALE)
            parts = ceil(count/limit) if count else 1
            for _ in range(parts):
                result.append((slide,x if idx and parts == 1 else {}))
    return result


def safe_label(v):
    check(isinstance(v,str) and 0 < len(v) <= 40 and v.strip()==v and
          not re.search(r'^[=+\-@{]|[\x00-\x1f\x7f]|://|(?:mailto|internal|external):|_x[0-9a-f]{4}_',v,re.I),
          'Review your chart labels. Formulas, links and control characters are unsupported')
    return v


def values(x):
    kind = x.get('kind')
    check(kind in KINDS, 'Choose supported single-page charts only')
    rows = x['rows']
    check(2 <= len(rows) <= {'bars':7,'pie':6,'doughnut':6}.get(kind,8), STALE)
    labels = [safe_label(row['label']) for row in rows]
    check(len(set(labels)) == len(rows) and (not x.get('focus') or x['focus'] in labels), STALE)
    data = [r['value'] if type(r['value']) is list else [r['value']] for r in rows]
    n = len(data[0])
    limits = {'stacked':(2,4),'line':(1,4),'radar':(2,2)}
    low,high = limits.get(kind,(1,1))
    check(low<=n<=high and all(len(row)==n for row in data), 'Unsupported series count')
    check(all(type(v) in (int,float) and abs(v)<=10**10 and isfinite(v) and round(v,2)==v
              and (v>=0 or kind=='line') for row in data for v in row), STALE)
    check(kind not in ('pie','doughnut') or all(r[0]>0 for r in data), STALE)
    check(kind != 'radar' or (len(data)>=3 and max(map(max,data)) <= 100), STALE)
    return labels, data


def compact(text):
    return ''.join(text.split())


def read_number(label):
    return float(label.replace(',','').replace('−','-').rstrip('%％'))


def verify_columns(marks,data,scale,baseline):
    """Zero values have no rectangle. Match each nonzero cell to its position and series."""
    rectangles = [s for s in marks if s.name.startswith('Plot rect ')]
    keys = [s for s in rectangles if s.top==9*PX and s.height==14*PX and s.width==21*PX]
    series = len(data[0])
    check(len(keys)==(series if series>1 else 0), STALE)
    palette = []
    for j,key in enumerate(keys):
        check(key.left==(84+54*j)*PX, STALE)
        following = marks[marks.index(key)+1]
        check(following.has_text_frame and following.text=='ABCD'[j], STALE)
        palette.append(str(key.fill.fore_color.rgb))
    check(len(set(palette))==len(palette), STALE)
    cells = [s for s in rectangles if s.top>=55*PX]
    pitch = 530/len(data)
    index = 0
    for i,row in enumerate(data):
        total = 0
        for j,value in enumerate(row):
            if not value:
                continue
            check(index<len(cells), STALE)
            rect = cells[index]
            index += 1
            center = (rect.left+rect.width/2)/PX
            check(abs(center-(84+(i+.5)*pitch))<.001 and
                  abs(rect.width/PX-min(83,pitch*.62))<.001, STALE)
            if series>1:
                check(str(rect.fill.fore_color.rgb)==palette[j], STALE)
            total += value
            check(abs(rect.top/PX-(baseline-total*scale))<.002 and
                  abs(rect.height/PX-value*scale)<min(.002,scale*.0049), STALE)
    check(index==len(cells) and index>0, STALE)


def group_region(shapes,x,labels,data):
    """Compare categories and values, including unlabeled points on the line."""
    kind = x['kind']
    name = ' · '.join([KINDS[kind][0],x['title'],x['basis'],x['unit']])
    groups = [s for s in shapes if s.shape_type==MSO_SHAPE_TYPE.GROUP and s.name==name]
    check(len(groups)==1, STALE)
    g = groups[0]
    check(g.width==640*PX and g.height==380*PX, STALE)
    marks = list(g.shapes)
    texts = [s.text for s in marks if s.has_text_frame and s.text]
    if kind in ('pie','doughnut','radar'):
        width = 4 if kind=='radar' else 3
        # A matching suffix is insufficient. Dropping an initial category changes the chart.
        prefix = {'pie':0,'doughnut':2,'radar':len(labels)+3}[kind]
        check(len(texts)==prefix+width*len(labels), STALE)
        rows = texts[prefix:]
        for i,(label,row) in enumerate(zip(labels,data)):
            start = i*width+(kind=='radar')
            check(rows[start]==label and [read_number(t) for t in rows[start+1:start+1+len(row)]]==row, STALE)
    else:
        axis_ticks = [s for s in marks if s.has_text_frame and s.text and s.left<78*PX and 40*PX<s.top<320*PX]
        categories = [s.text for s in marks if s.has_text_frame and s.text and s.top>327*PX]
        check(categories == labels and len(axis_ticks)>=2, STALE)
        def y(s):
            return (s.top+s.height/2)/PX
        lo,hi = axis_ticks[0],axis_ticks[-1]
        v0,v1 = read_number(lo.text),read_number(hi.text)
        check(v1>v0 and y(lo)>y(hi), STALE)
        scale = (y(lo)-y(hi))/(v1-v0)
        # A coordinate and its group origin are independently rounded. At
        # sub-EMU separations a different cent can have the exact same path.
        if kind=='column':
            check([read_number(t) for t in texts[-len(labels):]]==[r[0] for r in data], STALE)
        else:
            check(scale*.01*PX>2, 'Use a smaller range. The plot cannot distinguish adjacent hundredths')
        if kind=='line':
            paths = [s for s in marks if s.name.startswith('Plot path ') and s.left==111*PX and s.width==476*PX]
            check(len(paths)==len(data[0]), STALE)
            actual = []
            for shape in paths:
                points = shape._element.xpath('./p:spPr/a:custGeom/a:pathLst/a:path/*/a:pt')
                check(len(points)==len(labels), STALE)
                for i,point in enumerate(points):
                    check(abs(int(point.get('x'))/PX-i*476/(len(labels)-1))<.001, STALE)
                    actual.append((shape.top+int(point.get('y')))/PX)
            expected = [y(lo)-(v-v0)*scale for column in zip(*data) for v in column]
            # Reject values that cannot be distinguished at the export's drawing precision.
            check(len(actual)==len(expected) and len(actual)>0
                  and all(abs(a-b)<min(0.002, scale*0.0049) for a,b in zip(actual,expected)), STALE)
        else:
            verify_columns(marks,data,scale,y(lo)+v0*scale)
    return [g],(g.left,g.top,g.width,g.height)


def bars_region(shapes,x,labels,data):
    unit = x['unit']
    texts = [s.text if s.has_text_frame else '' for s in shapes]
    heads = [i for i,t in enumerate(texts) if compact(t)==compact(x['title'])]
    check(len(heads)==1, STALE)
    i = heads[0]+1
    if unit.lower() not in RATE:
        check(texts[i]==unit, STALE)
        i += 1
    if x.get('annotation'):
        check(compact(texts[i])==compact(x['annotation']), STALE)
        i += 1
    start = i
    for label,row in zip(labels,data):
        check(texts[i].split()==label.split() and read_number(texts[i+1])==row[0]
              and texts[i+1].endswith('%')==(unit.lower() in RATE), STALE)
        i += 2
        if row[0]:
            check(shapes[i].name.startswith('Fill ') and shapes[i].height<=23*PX, STALE)
            i += 1
    first,last = shapes[start],shapes[i]
    check(last.name.startswith('Fill ') and last.height==PX and first.left==last.left and
          compact(texts[i+1])==compact(x['basis']+' · '+x['source']), STALE)
    return shapes[start:i],(first.left,first.top,last.width,last.top-first.top)


def accent_color(theme):
    color = parse(theme).find('.//{*}clrScheme/{*}accent1/{*}srgbClr').get('val')
    check(re.fullmatch('[a-fA-F0-9]{6}',color), BAD)
    rgb = bytes.fromhex(color)
    def linear(v):
        return v/12.92 if v<=0.04045 else ((v+0.055)/1.055)**2.4
    for factor in range(20,-1,-1):
        tone = bytes(round(c*factor/20) for c in rgb)
        if sum(w*linear(c/255) for c,w in zip(tone,(.2126,.7152,.0722)))<=.18:
            return tone.hex().upper()


def plot(slide,record,accent):
    source,x = record
    labels,data = values(x)
    kind = x['kind']
    shapes = list(slide.shapes)
    texts = {compact(s.text) for s in shapes if s.has_text_frame}
    check({compact(t) for t in [source['title'],x['title'],x['basis']+' · '+x['source']]}<=texts, STALE)
    remove, box = (bars_region if kind=='bars' else group_region)(shapes,x,labels,data)
    check(all(v>=0 for v in box) and box[0]+box[2]<=1280*PX and box[1]+box[3]<=720*PX, STALE)
    # The selected plot alone determines the embedded cells. Excel percentages are fractions.
    series = CategoryChartData()
    series.categories = labels
    percent = x['unit'].lower() in RATE
    fmt = ('0.00' if any(v!=int(v) for row in data for v in row) else '0')+('%' if percent else '')
    for j,column in enumerate(zip(*data)):
        title = ('Actual','Goal')[j] if kind=='radar' else 'ABCD'[j] if len(data[0])>1 else safe_label(x['unit'])
        series.add_series(title,[v/100 if percent else v for v in column],number_format=fmt)
    frame = slide.shapes.add_chart(KINDS[kind][1],*box,series)
    chart = frame.chart
    # Preserve z-order and the original surrounding text, notes and pictures.
    remove[0]._element.addprevious(frame._element)
    for s in remove:
        s._element.getparent().remove(s._element)
    chart.has_title = False
    chart.font.name = 'Arial'
    chart.font.size = Pt(14)
    chart.font.color.rgb = RGBColor.from_string('243337')
    circle = kind in ('pie','doughnut')
    chart.has_legend = circle or len(chart.series)>1
    if chart.has_legend:
        chart.legend.position = XL_LEGEND_POSITION.BOTTOM
        chart.legend.include_in_layout = False
        chart.legend.font.size = Pt(13)
    multi = kind=='line' and len(chart.series)>1
    if not circle:
        chart.value_axis.tick_labels.number_format = fmt
        if kind in ('bars','column','line') and not multi:
            chart.value_axis.has_major_gridlines = False
            chart.value_axis.visible = False
        elif kind=='stacked' or multi:
            chart.value_axis.major_gridlines.format.line.color.rgb = RGBColor.from_string('DBE2E4')
        if kind!='line':
            chart.value_axis.minimum_scale = 0
        if kind=='radar' or (kind=='bars' and percent and max(map(max,data))<=100):
            chart.value_axis.maximum_scale = 1 if percent else 100
        if kind=='radar':
            chart.value_axis.major_unit = .5 if percent else 50
            chart.value_axis.tick_labels.font.size = Pt(11)
        if kind=='bars':
            chart.category_axis.reverse_order = True
    if kind not in ('stacked','radar') and not multi:
        chart.plots[0].has_data_labels = True
        dl = chart.plots[0].data_labels
        dl.show_value = True
        dl.number_format = fmt
        dl.font.size = Pt(13)
        dl.font.bold = True
        dl.font.color.rgb = RGBColor.from_string('14282D')
        if kind=='line':
            dl.position = XL_DATA_LABEL_POSITION.ABOVE
    for j,trace in enumerate(chart.series):
        if kind in ('line','radar'):
            tone = (accent,'334B50','7D9094','536D76')[j] if multi else ('334B50' if kind=='line' or j else accent)
            if multi:
                trace.marker.style = (XL_MARKER_STYLE.DIAMOND,XL_MARKER_STYLE.SQUARE,
                                      XL_MARKER_STYLE.TRIANGLE,XL_MARKER_STYLE.CIRCLE)[j]
            trace.format.line.color.rgb = RGBColor.from_string(tone)
            trace.format.line.width = Pt(2.5)
            for i,point in enumerate(trace.points):
                color = accent if kind=='line' and not multi and labels[i]==x.get('focus') else tone
                marker = point.marker
                if multi:
                    marker.style = trace.marker.style
                marker.size = 9 if color==accent else 6
                marker.format.fill.solid()
                marker.format.fill.fore_color.rgb = RGBColor.from_string(color)
                marker.format.line.color.rgb = RGBColor.from_string(color)
        elif kind=='stacked':
            tone = (accent,'5D7379','A4B6BB','D0D9DA')[j]
            trace.format.fill.solid()
            trace.format.fill.fore_color.rgb = RGBColor.from_string(tone)
        else:
            for i,point in enumerate(trace.points):
                chosen = labels[i]==x.get('focus')
                if circle:
                    tint = bytes(round(0.45*c+0.55*255) for c in bytes.fromhex(accent)).hex().upper()
                    color = tint if chosen else ('ABC1C6','D7E1E3','889FA4','BACCCE','E9EEEF','9AB1B7')[i]
                else:
                    color = accent if chosen else '748489'
                point.format.fill.solid()
                point.format.fill.fore_color.rgb = RGBColor.from_string(color)
    return kind


def export(raw,project,selected):
    check(0<len(raw)<=96*1024**2, BAD)
    with ZipFile(BytesIO(raw)) as source:
        inspect_deck(source)
        deck = Presentation(BytesIO(raw))
        records = pages(project)
        check(len(records)==len(deck.slides) and deck.slide_width==1280*PX and deck.slide_height==720*PX, STALE)
        check(1<=len(selected)<=32 and len(selected)==len(set(selected)) and
              all(type(i) is int and 1<=i<=len(records) for i in selected), 'Choose 1–32 unique slide numbers')
        changed = {TYPES}
        accent = accent_color(source.read('ppt/theme/theme1.xml'))
        kinds = []
        for number in selected:
            slide = deck.slides[number-1]
            path = 'ppt/slides/slide%d.xml'%number
            check(str(slide.part.partname)=='/'+path, STALE)
            kinds.append(plot(slide,records[number-1],accent))
            changed.update((path,rels(path)))
        temp = BytesIO()
        deck.save(temp)
        output = BytesIO()
        with ZipFile(temp) as made, ZipFile(output,'w',ZIP_DEFLATED) as result:
            for name in source.namelist():
                result.writestr(name,(made if name in changed else source).read(name))
            extra = set(made.namelist())-set(source.namelist())
            check(len(extra)==3*len(selected), 'Unexpected chart data')
            for name in sorted(extra):
                check(re.fullmatch(r'ppt/(?:charts/(?:_rels/)?chart\d+\.xml(?:\.rels)?|embeddings/[a-zA-Z0-9_]+\.xlsx)',name), BAD)
                contents = made.read(name)
                if name.endswith('.xlsx'):
                    with ZipFile(BytesIO(contents)) as workbook:
                        for part in workbook.namelist():
                            root = parse(workbook.read(part))
                            check(not root.xpath('//*[local-name()="f" or local-name()="hyperlink" or @TargetMode="External"]'), 'Unsafe workbook')
                result.writestr(name,contents)
    return output.getvalue(),kinds


def unique(pairs):
    obj = dict(pairs)
    check(len(obj)==len(pairs),'Repeated JSON fields')
    return obj


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('deck',type=Path)
    parser.add_argument('project',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--slides',required=True,type=int,nargs='+',help='One-based PowerPoint slide numbers')
    parser.add_argument('--embed-selected-data',action='store_true')
    args = parser.parse_args()
    if not args.embed_selected_data:
        parser.error('Confirm the recipient may inspect these rows with --embed-selected-data')
    try:
        check(args.deck.suffix.lower()==args.output.suffix.lower()=='.pptx' and args.project.suffix.lower()=='.json',STALE)
        args.deck,args.project,args.output = (local(path) for path in (args.deck,args.project,args.output))
        for path in (args.deck,args.project):
            check(path.is_file() and not path.is_symlink() and path.stat().st_size<=96*1024**2, BAD)
        project = json.loads(args.project.read_bytes(),object_pairs_hook=unique)
        data,kinds = export(args.deck.read_bytes(),project,args.slides)
        with args.output.open('xb') as dst:
            dst.write(data)
    except FileExistsError:
        parser.error('Choose a new destination. Existing files are never replaced')
    except Exception:
        parser.error('No verified output. Check the slide numbers, fresh export, selected rows and file permissions')
    print('Private native charts written:',', '.join(kinds))
    print('Verify the embedded rows and every surrounding claim before sharing.')


if __name__=='__main__':
    main()
