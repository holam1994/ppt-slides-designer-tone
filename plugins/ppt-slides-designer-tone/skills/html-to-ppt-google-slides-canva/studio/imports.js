/* Read one user-selected source in memory. Return unapproved, plain text
   with locations. No pages are rendered and no links are opened. */
(() => {
  'use strict';
  const MiB=1024*1024;
  const office=['.docx','.pptx','.xlsx'];
  const extensions=Object.freeze([...office,'.csv','.tsv','.html','.htm','.srt','.vtt']);
  class Refusal extends Error {}
  const fallback='Could not read this file. Paste the text you can verify from the original.';
  function check(ok, message=fallback) {
    if (!ok) throw new Refusal(message);
  }
  const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);

  function excerpts() {
    const records=[], warnings=[];
    function add(locator, raw) {
      const text=raw.replace(/\r\n?/g,'\n').trim();
      check(!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\u{e0000}-\u{e007f}]/u.test(raw),
        'This file contains hidden characters. Paste the visible text only.');
      check(!/\bfile:|(?:\b[a-z]:[\\/]|\\\\|(?:^|\s)~\/|\/(?:home|users|var|mnt|tmp)\/)/i.test(text),
        'Remove private file paths before adding this material.');
      let part=0;
      for (let i=0;i<text.length;) {
        let block=text.slice(i,i+2000);
        if (i+block.length<text.length) {
          if (/[\ud800-\udbff]$/.test(block)) block=block.slice(0,-1);
          for (const sep of ['\n','. ','。',' ','\t']) {
            const cut=block.lastIndexOf(sep);
            if (cut>=1000) {block=block.slice(0,cut+sep.length); break;}
          }
        }
        i+=block.length;
        if (!block.trim()) continue;
        check(records.length<500,'Over 500 passages. Choose a smaller file or paste only the relevant part.');
        part++;
        records.push({locator:part===1?locator:locator+', part '+part,text:block.trim()});
      }
    }
    function table(prefix) {
      return (index,values)=>{
        if (!values.some(x=>x.trim())) return;
        const row=values.join(' | ').trim();
        check(row.length<=16000,'A row is too long. Choose fewer columns.');
        // A headerless table may have sensitive data in row 1. Keep rows independent.
        add(prefix+'Row '+index,row);
      };
    }
    function finish() {
      check(records.length,'No readable text found. Paste the relevant text with its page, slide or time.');
      const data={format:'tone-evidence-v1',records,warnings};
      check(new TextEncoder().encode(JSON.stringify(data)).length<=2*MiB,
        'Extracted text exceeds 2 MiB. Choose a smaller file or paste the relevant part.');
      return data;
    }
    return {add,table,finish,warn:message=>warnings.push(message)};
  }

  function csv(text,separator,out) {
    out.warn('Rows are separate. Check headings and units in the original before using a value.');
    const append=out.table('');
    let cells=[],row=1;
    for (let i=0;i<text.length;) {
      let value='';
      if (text[i]==='"') {
        i++;
        for (;;) {
          const end=text.indexOf('"',i);
          check(end>=0);
          value+=text.slice(i,end);
          i=end+1;
          if (text[i]!=='"') break;
          value+='"';
          i++;
        }
        check(i===text.length||text[i]===separator||text[i]==='\n');
      } else {
        const start=i;
        while (i<text.length && text[i]!==separator && text[i]!=='\n') i++;
        value=text.slice(start,i);
      }
      check(cells.length<256 && value.length<=16000,'Choose a smaller range of rows or columns.');
      cells.push(value);
      const delimiter=text[i++];
      if (delimiter!==separator || i===text.length) {
        if (delimiter===separator) cells.push('');
        append(row++,cells);
        cells=[];
      }
    }
  }

  // A text-only scanner avoids instantiating HTML elements, even in a detached
  // document. No user HTML enters a DOM. Skip ambiguous or hidden sections.
  const omitted=new Set('head title script style template noscript iframe canvas svg object audio video form textarea select'.split(' '));
  const rawElements=new Set(['script','style','title','textarea','iframe']);
  const empty=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
  const block=new Set('p div section article li br hr tr h1 h2 h3 h4 h5 h6 blockquote header footer'.split(' '));
  function visible(text) {
    const parts=[],skip=[];
    let pos=0;
    while (pos<text.length) {
      let a=text.indexOf('<',pos);
      if (a<0) a=text.length;
      if (!skip.length) parts.push(text.slice(pos,a));
      pos=a;
      if (a===text.length) break;
      if (text.startsWith('<!--',a)) {
        const end=text.indexOf('-->',a+4);
        check(end>=0);
        pos=end+3;
        continue;
      }
      if (!/[a-z/!?]/i.test(text[a+1]||'')) {
        if (!skip.length) parts.push('<');
        pos++;
        continue;
      }
      let quote='';
      for (pos=a+1;pos<text.length;pos++) {
        const c=text[pos];
        if (quote) {if(c===quote) quote='';}
        else if (c==='"'||c==="'") quote=c;
        else if (c==='>') break;
      }
      check(pos<text.length);
      const token=text.slice(a+1,pos++).toLowerCase();
      const tag=token.match(/^\/?([a-z][\w:-]*)/i)?.[1];
      if (!tag) continue;
      // Ignore closed disclosures, dialogs and popovers rather than mixing
      // their contents with the main text. Attribute values cannot open them.
      const attrs=token.replace(/"[^"]*"|'[^']*'/g,'""');
      const closed=(tag==='dialog'||tag==='details') && !/\sopen(?:\s|=|$)/.test(attrs);
      if (token[0]!=='/' && rawElements.has(tag)) {
        // Ignore markup-like strings and comparison signs in raw text.
        const end=new RegExp('</'+tag+'\\s*>','ig');
        end.lastIndex=pos;
        check(end.test(text));
        pos=end.lastIndex;
      } else if (token[0]==='/') {
        if (skip.length && skip[skip.length-1]===tag) skip.pop();
        else if (!skip.length && block.has(tag)) parts.push('\n');
      } else if (skip.length || omitted.has(tag) || closed || /\s(?:hidden|popover)(?:\s|=|$)|\saria-hidden\s*=\s*["']?true|display\s*:\s*none|visibility\s*:\s*hidden/.test(token)) {
        if (!empty.has(tag)) skip.push(tag);
        check(skip.length<256);
      } else if (block.has(tag)) parts.push('\n');
      else if (tag==='td'||tag==='th') parts.push('\t');
    }
    check(!skip.length,'Some content is hidden or unreadable. Copy the visible text from the page.');
    const entities={amp:'&',lt:'<',gt:'>',apos:"'",quot:'"',nbsp:' ',ndash:'–',mdash:'—'};
    return parts.join('').replace(/&(#[0-9]{1,7}|#x[\da-fA-F]{1,6}|\w{2,10});/g,(full,key)=>
      key[0]==='#'?String.fromCodePoint(Number(key.slice(1).replace(/^x/,'0x'))):
        Object.hasOwn(entities,key)?entities[key]:full).trim();
  }

  function plain(text,ext,out) {
    text=text.replace(/\r\n?/g,'\n');
    if (ext==='.csv'||ext==='.tsv') return csv(text,ext==='.csv'?',':'\t',out);
    if (ext==='.html'||ext==='.htm') {
      // Never try to resolve styles or fetch subresources when deciding what is visible.
      check(!/<\s*(?:style|link)\b|\sstyle\s*=/i.test(text),
        'Styles can hide text on this page. Copy only the visible text you need and paste it here.');
      out.warn('Saved page text only. Verify visibility and reading order in the original.');
      const rows=visible(text).split('\n');
      let n=0;
      for (const line of rows) if (line.trim()) out.add('Page excerpt '+(++n),line);
      return;
    }
    out.warn('Check subtitle timing, speaker names and wording against the recording.');
    const time=/^((?:\d{1,3}:)?\d{2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d{1,3}:)?\d{2}:\d{2}[.,]\d{3})(?:\s+.*)?$/;
    for (const cue of text.trim().split(/\n[ \t]*\n/)) {
      const lines=cue.trim().split('\n');
      if (!lines[0]||/^(?:WEBVTT|NOTE|STYLE|REGION)\b/.test(lines[0])) continue;
      if (!lines[0].includes('-->')) lines.shift();
      const match=time.exec(lines.shift());
      check(match && lines.length);
      out.add(match[1]+' – '+match[2],visible(lines.join('\n')));
    }
  }

  // Check directory entries before reading a single Office part. Keep only
  // internal names in memory. No paths are ever resolved against a filesystem.
  const crcTable=Uint32Array.from({length:256},(_,x)=>{
    for (let k=0;k<8;k++) x=(x>>>1)^((x&1)?0xedb88320:0);
    return x;
  });
  function archive(buffer,ext) {
    const view=new DataView(buffer);
    const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
    const slice=(start,len)=>new Uint8Array(buffer,start,len);
    const end=buffer.byteLength-22;
    check(end>=0 && u32(end)===0x06054b50 && !u32(end+4) && !u16(end+20));
    const count=u16(end+10),start=u32(end+16);
    check(count>0 && count<=2048 && count===u16(end+8) && start+u32(end+12)===end);
    const files=new Map(), names=new Set(), intervals=[];
    let pos=start,total=0;
    for (let i=0;i<count;i++) {
      check(u32(pos)===0x02014b50);
      const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16);
      const size=u32(pos+20),raw=u32(pos+24),len=u16(pos+28),local=u32(pos+42);
      check(len>0 && len<=1024 && !(flags&~0x80e) && !u16(pos+34));
      check((method===0&&raw===size)||method===8);
      total+=raw;
      check(total<=64*MiB,'This Office file expands beyond 64 MiB. Choose a smaller document.');
      const name=decode(slice(pos+46,len));
      const normalized=name.toLowerCase();
      check(!names.has(normalized) && !/(?:^\/|[\\:\x00-\x1f]|(?:^|\/)\.\.?(?:\/|$))/i.test(name));
      names.add(normalized);
      check(!/(?:^|\/)(?:activex\/|macrosheets\/|vbaproject\.bin$|embeddings\/[^/]*\.bin$)/i.test(name),
        'This file includes macros or embedded controls. Paste the visible text you need instead.');
      check(u32(local)===0x04034b50 && u16(local+6)===flags && u16(local+8)===method);
      // Without a trailing data descriptor the local header must agree.
      if (!(flags&8)) check(u32(local+14)===crc && u32(local+18)===size && u32(local+22)===raw);
      check(u16(local+26)===len && decode(slice(local+30,len))===name);
      const offset=local+30+len+u16(local+28);
      check(offset+size<=start);
      intervals.push([local,offset+size]);
      files.set(name,{offset,method,size,raw,crc});
      pos+=46+len+u16(pos+30)+u16(pos+32);
    }
    check(pos===end);
    const roots={'.docx':'word/document.xml','.pptx':'ppt/presentation.xml','.xlsx':'xl/workbook.xml'};
    check(files.has(roots[ext]) && Object.values(roots).filter(name=>names.has(name)).length===1,
      'This file does not match one Office format. Save a fresh copy or paste the text.');
    intervals.sort((a,b)=>a[0]-b[0]);
    for (let i=1;i<count;i++) check(intervals[i-1][1]<=intervals[i][0]);

    async function xml(name,limit=8*MiB) {
      const item=files.get(name);
      check(item && item.raw>0 && item.raw<=limit && !item.read);
      item.read=true;
      const compressed=slice(item.offset,item.size);
      let bytes=compressed;
      if (item.method===8) {
        check(typeof DecompressionStream==='function','Open in a current browser or paste the original text.');
        const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const reader=stream.getReader();
        bytes=new Uint8Array(item.raw);
        let cursor=0;
        try {
          for (;;) {
            const {done,value}=await reader.read();
            if (done) break;
            check(cursor+value.length<=item.raw);
            bytes.set(value,cursor);
            cursor+=value.length;
          }
        } finally {await reader.cancel();}
        check(cursor===item.raw);
      }
      let crc=0xffffffff;
      for (const b of bytes) crc=crcTable[(crc^b)&255]^(crc>>>8);
      check(((~crc)>>>0)===item.crc);
      const src=decode(bytes).replace(/^<\?xml\s+[^?]*\?>/,'');
      check(!/<[!?]/.test(src) && src.split('<',200001).length<=200000);
      const doc=new DOMParser().parseFromString(src,'application/xml');
      check(!doc.doctype && !doc.getElementsByTagNameNS('*','parsererror').length);
      return doc.documentElement;
    }
    return {xml,has:name=>files.has(name),names:()=>files.keys()};
  }

  // Use slide-master relationships, never the first numbered theme. The notes
  // and handout masters can point to entirely different colour schemes.
  async function themePart(file,reader) {
    check(file instanceof Blob && file.size>0 && file.size<=32*MiB);
    const bytes=await file.arrayBuffer();
    check(bytes.byteLength===file.size);
    const zip=archive(bytes,'.pptx');
    check(zip.has('[Content_Types].xml'));
    let masters=[...zip.names()].filter(n=>/^ppt\/slideMasters\/[^/]+\.xml$/.test(n));
    check(masters.length>0 && masters.length<=32);
    // Follow only the three internal part types needed by the theme picker.
    // Never resolve a relationship as a URL, open a slide or load its media.
    function links(root,kind) {
      check(root.localName==='Relationships' &&
        root.namespaceURI==='http://schemas.openxmlformats.org/package/2006/relationships');
      const map=new Map();
      for (const x of root.children) {
        if (x.localName!=='Relationship' || x.namespaceURI!==root.namespaceURI ||
          !['http://schemas.openxmlformats.org/officeDocument/2006/relationships/'+kind,
            'http://purl.oclc.org/ooxml/officeDocument/relationships/'+kind].includes(x.getAttribute('Type'))) continue;
        const id=x.getAttribute('Id'), target=x.getAttribute('Target');
        check(id && !map.has(id) && [null,'Internal'].includes(x.getAttribute('TargetMode')));
        const match=kind==='slideMaster' ? /^(?:\/ppt\/)?(slideMasters\/slideMaster\d+\.xml)$/.exec(target) :
          kind==='slideLayout' ? /^(?:\.\.\/|\/ppt\/)(slideLayouts\/slideLayout\d+\.xml)$/.exec(target) :
          /^(?:\.\.\/|\/ppt\/)(theme\/theme\d+\.xml)$/.exec(target);
        check(match && zip.has('ppt/'+match[1]));
        map.set(id,'ppt/'+match[1]);
      }
      return map;
    }
    function orderedParts(xml,kind,map) {
      const list=child(xml,kind+'IdLst');
      if (!list) return [...map.values()];
      const paths=children(list,kind+'Id').map(el=>map.get(
        el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id') ||
        el.getAttributeNS('http://purl.oclc.org/ooxml/officeDocument/relationships','id')));
      check(paths.every(Boolean) && new Set(paths).size===paths.length);
      return paths;
    }
    const themes=new Map(), results=[];
    let size, count=0;
    if (reader) {
      const presentation=await zip.xml('ppt/presentation.xml',1024*1024);
      size=child(presentation,'sldSz');
      if (child(presentation,'sldMasterIdLst')) {
        const rels=await zip.xml('ppt/_rels/presentation.xml.rels',512*1024);
        masters=orderedParts(presentation,'sldMaster',links(rels,'slideMaster'));
        check(masters.length>0 && masters.length<=32);
      }
    }
    for (const path of masters) {
      check(/^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(path));
      const root=await zip.xml(path.replace('/slideMasters/','/slideMasters/_rels/')+'.rels',64*1024);
      const refs=links(root,'theme');
      check(refs.size===1);
      const name=[...refs.values()][0];
      if (!themes.has(name)) themes.set(name,reader ? reader.theme(await zip.xml(name,512*1024)) : null);
      if (!reader) continue;
      const master=await zip.xml(path,512*1024);
      const layouts=orderedParts(master,'sldLayout',links(root,'slideLayout'));
      count+=layouts.length;
      check(count<=128);
      const slots=reader.slots(master,size), shapes=[];
      for (const layout of layouts) {
        const boxes=reader.slots(await zip.xml(layout,512*1024),size,slots);
        if (boxes.length) shapes.push(boxes);
      }
      results.push(reader.combine(themes.get(name),shapes,layouts.length));
    }
    if (reader) return results;
    if (themes.size!==1) return null;
    return zip.xml([...themes.keys()][0],512*1024);
  }

  const children=(node,tag)=>node?[...node.children].filter(x=>!tag||x.localName===tag):[];
  const child=(node,tag)=>children(node,tag)[0];
  const attr=(node,key,other='')=>node?.getAttribute(key)??other;
  const flag=(node,key)=>!/^(?:false|0|off)$/i.test(attr(node,key,'0'));

  // The presentation/workbook relationships determine the actual slide/sheet
  // order. Only expected internal targets can be looked up in the archive.
  async function ordered(zip,ppt) {
    const root=ppt?'ppt/':'xl/', file=ppt?'presentation.xml':'workbook.xml';
    const book=await zip.xml(root+file);
    const rels=await zip.xml(root+'_rels/'+file+'.rels');
    const links=new Map(),seen=new Set();
    for (const item of children(rels,'Relationship')) {
      const id=attr(item,'Id');
      check(id && !links.has(id));
      if (attr(item,'TargetMode','Internal')==='Internal') links.set(id,attr(item,'Target'));
    }
    const list=child(book,ppt?'sldIdLst':'sheets');
    check(list);
    return children(list,ppt?'sldId':'sheet').map((node,i)=>{
      const id=node.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
      const target=links.get(id);
      check(target);
      const name=target.startsWith('/')?target.slice(1):root+target;
      const pattern=ppt?/^ppt\/slides\/slide[0-9]+\.xml$/:/^xl\/worksheets\/sheet[0-9]+\.xml$/;
      check(pattern.test(name) && !seen.has(name));
      seen.add(name);
      return {node,n:i+1,name};
    });
  }

  function drawing(node) {
    return children(child(node,'txBody'),'p').map(p=>children(p).map(item=>{
      if (item.localName==='br') return '\n';
      return item.localName==='r'?child(item,'t')?.textContent:'';
    }).join('')).join('\n');
  }
  async function slides(zip,out) {
    out.warn('Read slide text and tables only. Check pictures, charts and reading order. Notes and hidden slides are excluded.');
    for (const {n,name} of await ordered(zip,true)) {
      const doc=await zip.xml(name);
      if (!/^(?:true|1|on)$/i.test(attr(doc,'show','1'))) continue;
      const prefix='Slide '+n,lines=[];
      let tableNo=0;
      function shapes(tree,depth) {
        check(tree && depth<=32);
        for (const shape of children(tree)) {
          if (children(shape).some(x=>flag(child(x,'cNvPr'),'hidden'))) continue;
          if (shape.localName==='grpSp') shapes(shape,depth+1);
          if (shape.localName==='sp') lines.push(drawing(shape));
          if (shape.localName==='graphicFrame') {
            const table=child(child(child(shape,'graphic'),'graphicData'),'tbl');
            if (!table) continue;
            const append=out.table(prefix+', Table '+(++tableNo)+', ');
            children(table,'tr').forEach((row,i)=>append(i+1,children(row,'tc').map(drawing)));
          }
        }
      }
      shapes(child(child(doc,'cSld'),'spTree'),0);
      out.add(prefix,lines.join('\n'));
    }
  }

  async function word(zip,out) {
    out.warn('Check the original for styles, revisions and qualifications in footnotes. Only body paragraphs and simple tables are included.');
    const w=(el,key)=>el?.getAttributeNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main',key);
    const hidden=node=>children(node).some(x=>['vanish','webHidden','specVanish'].includes(x.localName));
    const excluded=new Set();
    if (zip.has('word/styles.xml')) {
      const styles=await zip.xml('word/styles.xml');
      check(!hidden(child(child(child(styles,'docDefaults'),'rPrDefault'),'rPr')));
      const definitions=children(styles,'style');
      for (let i=0;i<33;i++) {
        const before=excluded.size;
        for (const style of definitions) {
          if (hidden(child(style,'rPr')) || excluded.has(w(child(style,'basedOn'),'val'))) {
            const id=w(style,'styleId');
            check(id);
            excluded.add(id);
          }
        }
        if (before===excluded.size) break;
        check(i<32);
      }
    }
    let fields=0;
    function paragraph(p) {
      const props=child(p,'pPr'),parts=[];
      const skip=excluded.has(w(child(props,'pStyle'),'val')) || hidden(child(props,'rPr'));
      for (const el of children(p)) {
        for (const run of el.localName==='hyperlink'?children(el,'r'):[el]) {
          if (run.localName!=='r') continue;
          const style=child(run,'rPr');
          const omit=skip||hidden(style)||excluded.has(w(child(style,'rStyle'),'val'));
          for (const item of children(run)) {
            const type=item.localName;
            if (type==='fldChar') {
              const marker=w(item,'fldCharType');
              if (marker==='begin') fields++;
              if (marker==='end') fields=Math.max(0,fields-1);
            }
            if (omit||fields) continue;
            if (type==='t') parts.push(item.textContent);
            if (type==='tab') parts.push('\t');
            if (type==='br'||type==='cr') parts.push('\n');
          }
        }
      }
      return parts.join('');
    }
    const doc=await zip.xml('word/document.xml');
    check(doc.namespaceURI==='http://schemas.openxmlformats.org/wordprocessingml/2006/main');
    children(child(doc,'body')).forEach((el,i)=>{
      if (el.localName==='p') out.add('Body '+(i+1),paragraph(el));
      if (el.localName==='tbl') {
        const append=out.table('Table at body '+(i+1)+', ');
        children(el,'tr').forEach((row,index)=>{
          if (!child(child(row,'trPr'),'hidden'))
            append(index+1,children(row,'tc').map(cell=>children(cell,'p').map(paragraph).join('\n')));
        });
      }
    });
  }

  // Shift the decimal point as text to avoid introducing binary rounding.
  function percent(value) {
    const match=/^([+-]?)(\d{0,40})(?:\.(\d{0,40}))?(?:[Ee]([+-]?\d{1,3}))?$/.exec(value);
    check(match && (match[2]||match[3]));
    const digits=match[2]+(match[3]||''), point=match[2].length+2+Number(match[4]||0);
    const integer=point>0?digits.slice(0,point).padEnd(point,'0'):'0';
    const fraction=('0'.repeat(Math.max(-point,0))+digits.slice(Math.max(0,point))).replace(/0+$/,'');
    return match[1]+integer.replace(/^0+(?=\d)/,'')+(fraction?'.'+fraction:'')+'%';
  }
  async function sheets(zip,out) {
    out.warn('Check headers, dates, currencies and scales. Formulas and hidden rows, columns and sheets are skipped. For calculated totals, paste displayed values.');
    const rich=entry=>children(entry).map(x=>x.localName==='r'?child(x,'t')?.textContent:
      x.localName==='t'?x.textContent:'').join('');
    const shared=zip.has('xl/sharedStrings.xml')?
      children(await zip.xml('xl/sharedStrings.xml'),'si').map(rich):[];
    const custom=new Map();
    let formats=[];
    if (zip.has('xl/styles.xml')) {
      const styles=await zip.xml('xl/styles.xml');
      for (const item of children(child(styles,'numFmts'),'numFmt')) custom.set(attr(item,'numFmtId'),attr(item,'formatCode'));
      formats=children(child(styles,'cellXfs'),'xf').map(x=>attr(x,'numFmtId','0'));
    }
    for (const {n,node,name} of await ordered(zip,false)) {
      if (attr(node,'state','visible')!=='visible') continue;
      const sheet=await zip.xml(name);
      check(!flag(child(sheet,'sheetFormatPr'),'zeroHeight'),'Paste only visible cells from this sheet.');
      const blocked=new Int32Array(16386);
      for (const group of children(sheet,'cols')) for (const col of children(group,'col')) {
        if (!flag(col,'hidden') && Number(attr(col,'width','1'))>0) continue;
        const start=Number(attr(col,'min')),end=Number(attr(col,'max'));
        check(Number.isInteger(start)&&Number.isInteger(end)&&start>=1&&end>=start&&end<=16384);
        blocked[start]++;
        blocked[end+1]--;
      }
      for (let i=1;i<=16384;i++) blocked[i]+=blocked[i-1];
      const append=out.table('Sheet '+n+', ');
      for (const row of children(child(sheet,'sheetData'),'row')) {
        if (flag(row,'hidden')||Number(attr(row,'ht','1'))<=0) continue;
        const index=Number(attr(row,'r')),values=[];
        check(Number.isInteger(index)&&index>0&&index<=1048576);
        for (const cell of children(row,'c')) {
          const ref=/^([A-Z]{1,3})([0-9]{1,7})$/.exec(attr(cell,'r'));
          check(ref && Number(ref[2])===index);
          let column=0;
          for (const ch of ref[1]) column=column*26+ch.charCodeAt(0)-64;
          check(column<=16384);
          if (blocked[column] || child(cell,'f')) continue;
          const kind=attr(cell,'t','n'),fmt=formats.length?formats[Number(attr(cell,'s','0'))]:'0';
          const code=custom.get(fmt)||'';
          if (typeof fmt!=='string'||code.includes(';')||kind==='e'||kind==='str') continue;
          let v=child(cell,'v')?.textContent||'';
          if (kind==='inlineStr') v=rich(child(cell,'is'));
          else if (kind==='s') {
            check(/^\d+$/.test(v));
            v=shared[Number(v)];
          } else if (kind==='b') {
            check(v==='1'||v==='0');
            v=v==='1'?'TRUE':'FALSE';
          } else if (kind==='n' && v && (fmt==='9'||fmt==='10'||code.includes('%'))) v=percent(v);
          check(typeof v==='string' && v.length<=16000);
          if (v.trim()) values.push(ref[1]+': '+v);
          check(values.length<=256,'Choose fewer columns for this sheet.');
        }
        append(index,values);
      }
    }
  }

  async function read(file) {
    try {
      const ext=file.name.toLowerCase().match(/\.[^.]+$/)?.[0];
      if (ext==='.pdf') throw new Refusal('Copy the relevant text from your PDF and paste it here, or use the local document extractor.');
      check(extensions.includes(ext),'Choose a supported file or paste the text here.');
      const isOffice=office.includes(ext),limit=isOffice?20:4;
      check(file.size>0 && file.size<=limit*MiB,'Choose a nonempty file up to '+limit+' MiB.');
      const data=await file.arrayBuffer(),out=excerpts();
      check(data.byteLength===file.size);
      if (isOffice) {
        const parse={'.docx':word,'.pptx':slides,'.xlsx':sheets}[ext];
        await parse(archive(data,ext),out);
      } else plain(decode(data),ext,out);
      return out.finish();
    } catch (err) {
      if (err instanceof Refusal) throw err;
      throw new Refusal(fallback);
    }
  }
  function scanned(pages) {
    const out=excerpts();
    out.warn('Check the original page before quoting scanned or corrected text.');
    for (const p of pages) out.add('Page '+p.page+(p.original!==p.text?' (corrected)':p.matched?' (PDF)':' (scan)'),p.text);
    return out.finish();
  }
  window.ToneImports=Object.freeze({extensions,read,scanned,themePart});
})();
