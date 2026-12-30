/* Read a local PowerPoint theme without importing slide content or assets. */
(() => {
  'use strict';
  const drawing = new Set(['http://schemas.openxmlformats.org/drawingml/2006/main',
                           'http://purl.oclc.org/ooxml/drawingml/main']);
  const invalid = 'Could not read the PowerPoint design. Try a macro-free copy with up to 32 masters and 128 layouts.';
  const extraKeys=['dk2','lt2','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'];
  const types=new Set(['title','ctrTitle','subTitle','body','obj','pic','chart','tbl','dgm','media']);
  const validFace=name=>typeof name==='string' && name.length<=45 && name===name.trim() &&
    /^[\p{L}\p{M}\p{N} .-]+$/u.test(name) && /\p{L}/u.test(name);
  const validScript=script=>typeof script==='string' && /^(?:[A-Z][a-z]{3}|ea|cs)$/.test(script);
  function requireField(ok) {
    if (!ok) throw new Error(invalid);
  }
  function child(parent,name,optional=false) {
    const found=[...parent.children].filter(x=>x.namespaceURI===parent.namespaceURI && x.localName===name);
    requireField(found.length===1 || optional && !found.length);
    return found[0];
  }
  function colour(scheme,key) {
    const role=child(scheme,key), node=role.firstElementChild;
    requireField(role.children.length===1 && node.namespaceURI===role.namespaceURI && !node.children.length);
    // A system colour uses the stored value, never the current device theme.
    const hex=node.localName==='srgbClr' ? node.getAttribute('val') :
              node.localName==='sysClr' ? node.getAttribute('lastClr') : '';
    requireField(/^[0-9a-f]{6}$/i.test(hex));
    return '#'+hex.toUpperCase();
  }
  // Keep only explicit, bounded fields in a project. No XML, master names,
  // editable source text, notes, URLs, artwork or presentation identifiers.
  function validate(raw) {
    const record=x=>x && typeof x==='object' && !Array.isArray(x);
    const integer=(v,min,max)=>Number.isInteger(v) && v>=min && v<=max;
    requireField(record(raw) && record(raw.extraColors) && Array.isArray(raw.fonts) && raw.fonts.length<=128 &&
      Array.isArray(raw.layouts) && raw.layouts.length<=128 && ['Hans','Hant'].includes(raw.han));
    const extraColors={}, scripts=new Set();
    for (const [k,v] of Object.entries(raw.extraColors)) {
      requireField(extraKeys.includes(k) && typeof v==='string' && /^#[\da-f]{6}$/i.test(v));
      extraColors[k]=v.toUpperCase();
    }
    const fonts=raw.fonts.map(item=>{
      requireField(record(item) && validScript(item.script) && !scripts.has(item.script));
      scripts.add(item.script);
      const entry={script:item.script};
      for (const key of ['heading','paragraph']) if (Object.hasOwn(item,key)) {
        requireField(validFace(item[key]));
        entry[key]=item[key];
      }
      requireField(entry.heading || entry.paragraph);
      return entry;
    });
    const layouts=raw.layouts.map(list=>{
      requireField(Array.isArray(list) && list.length>0 && list.length<=32);
      return list.map(box=>{
        requireField(record(box));
        const {type,x,y,w,h}=box;
        requireField(types.has(type) && integer(x,0,99999) && integer(y,0,99999) &&
          integer(w,1,100000-x) && integer(h,1,100000-y));
        return {type,x,y,w,h};
      });
    });
    return {extraColors,fonts,layouts,han:raw.han};
  }
  function candidate(root,extended=false) {
    requireField(root.localName==='theme' && drawing.has(root.namespaceURI));
    const parts=child(root,'themeElements'), scheme=child(parts,'clrScheme');
    const primary=colour(scheme,'dk1'), paper=colour(scheme,'lt1'), accent=colour(scheme,'accent1');
    const fonts=child(parts,'fontScheme',true), warnings=[];
    function face(key) {
      const group=fonts && child(fonts,key,true);
      const name=group && child(group,'latin',true)?.getAttribute('typeface')?.trim();
      // Match ToneExport's font grammar and the project model's UTF-16 limit.
      if (validFace(name)) return name;
      warnings.push((key==='majorFont'?'Heading':'Body')+' font unavailable in the theme. Using Arial.');
      return 'Arial';
    }
    const heading=face('majorFont'), paragraph=face('minorFont');
    if (window.Tone.contrast(primary,paper)<4.5) warnings.push('Ink and paper have low contrast. Review text before sharing.');
    if (window.Tone.contrast(accent,paper)<3) warnings.push('The accent is faint on paper. Check charts and labels.');
    const token={primary,paper,accent,heading,paragraph,warnings};
    if (!extended) return token;
    const extraColors={}, byScript=new Map();
    for (const key of extraKeys) {
      if (!child(scheme,key,true)) continue;
      try { extraColors[key]=colour(scheme,key); }
      catch { warnings.push('Unsupported '+key+' colour. The export will use its default.'); }
    }
    for (const [key,role] of [['majorFont','heading'],['minorFont','paragraph']]) {
      const group=fonts && child(fonts,key,true);
      if (!group) continue;
      for (const node of group.children) {
        if (node.namespaceURI!==group.namespaceURI || !['ea','cs','font'].includes(node.localName)) continue;
        const script=node.localName==='font'?node.getAttribute('script'):node.localName;
        const name=node.getAttribute('typeface')?.trim();
        if (!name || !validScript(script) || !validFace(name)) continue;
        if (!byScript.has(script)) byScript.set(script,{script});
        const entry=byScript.get(script);
        requireField(byScript.size<=128 && !entry[role]);
        entry[role]=name;
      }
    }
    token.template={extraColors,fonts:[...byScript.values()],layouts:[],han:byScript.has('Hant')?'Hant':'Hans'};
    return token;
  }

  // Resolve absent layout transforms against their master. Save only plain,
  // unrotated, on-slide placeholders, in hundred-thousandths of the slide.
  function slots(root,size,inherited) {
    const width=Number(size?.getAttribute('cx')), height=Number(size?.getAttribute('cy'));
    if (!(width>0 && height>0 && Number.isSafeInteger(width) && Number.isSafeInteger(height))) return [];
    const p=root.namespaceURI;
    if (!['http://schemas.openxmlformats.org/presentationml/2006/main',
      'http://purl.oclc.org/ooxml/presentationml/main'].includes(p)) return [];
    const find=(parent,tag,draw=false)=>parent && [...parent.children].find(n=>
      n.localName===tag && (draw?drawing.has(n.namespaceURI):n.namespaceURI===p));
    const tree=find(find(root,'cSld'),'spTree'), boxes=[];
    for (const shape of tree?.children || []) {
      if (shape.namespaceURI!==p || !['sp','pic'].includes(shape.localName)) continue;
      const nv=find(shape,shape.localName==='sp'?'nvSpPr':'nvPicPr');
      if (['true','1','on'].includes(find(nv,'cNvPr')?.getAttribute('hidden'))) continue;
      const ph=find(find(nv,'nvPr'),'ph');
      if (!ph) continue;
      const type=ph.getAttribute('type')||'obj', idx=ph.getAttribute('idx')||'0';
      if (!types.has(type)) continue;
      const xf=find(find(shape,'spPr'),'xfrm',true);
      let box;
      if (xf) {
        if (Number(xf.getAttribute('rot'))!==0) continue;
        const off=find(xf,'off',true), ext=find(xf,'ext',true);
        const scale=(node,key,length)=>node?.hasAttribute(key)?Math.round(Number(node.getAttribute(key))*100000/length):NaN;
        const x=scale(off,'x',width),y=scale(off,'y',height),w=scale(ext,'cx',width),h=scale(ext,'cy',height);
        if (!(x>=0 && y>=0 && w>0 && h>0 && x+w<=100001 && y+h<=100001 && x<100000 && y<100000)) continue;
        box={x,y,w:Math.min(w,100000-x),h:Math.min(h,100000-y)};
      } else if (inherited) {
        const kind=type==='ctrTitle'?'title':type==='subTitle'||type==='obj'?'body':type;
        const match=inherited.find(b=>b.type===kind && b.idx===idx) || inherited.find(b=>b.type===kind);
        if (match) box=match.box;
      }
      if (box) boxes.push(inherited?{type,...box}:{type,idx,box});
      requireField(boxes.length<=32);
    }
    return boxes;
  }
  function combine(token,layouts,total) {
    const template=validate({...token.template,layouts});
    return {...token,template,skipped:total-layouts.length};
  }
  function checkFile(file) {
    if (!(file instanceof Blob) || !/\.(?:pptx|potx)$/i.test(file.name) || !file.size || file.size>32*1024*1024)
      throw new Error('Choose a PowerPoint file (.pptx or .potx) up to 32 MiB.');
  }
  async function masters(file) {
    checkFile(file);
    try { return await window.ToneImports.themePart(file,{theme:root=>candidate(root,true),slots,combine}); }
    catch { throw new Error(invalid); }
  }
  async function read(file) {
    checkFile(file);
    let root;
    // Never surface part names, parser errors or user-supplied text on failure.
    try { root=await window.ToneImports.themePart(file); }
    catch { throw new Error(invalid); }
    if (root===null) throw new Error('This file has several slide themes. Select a master in the Design panel.');
    return candidate(root);
  }
  // Use the same script choices for measurement, painting and exported text.
  // Kana or Hangul takes precedence over shared Han characters. Let the
  // author resolve the Traditional / Simplified ambiguity explicitly.
  const scripts=[
    ['Jpan',/[\p{Script=Hiragana}\p{Script=Katakana}]/u,'JP'],
    ['Hang',/\p{Script=Hangul}/u,'KR'],
    ['Arab',/\p{Script=Arabic}/u,'Arabic'],['Hebr',/\p{Script=Hebrew}/u,'Hebrew'],
    ['Thai',/\p{Script=Thai}/u,'Thai'],['Deva',/\p{Script=Devanagari}/u,'Devanagari'],
    ['Beng',/\p{Script=Bengali}/u,'Bengali'],['Guru',/\p{Script=Gurmukhi}/u,'Gurmukhi'],
    ['Gujr',/\p{Script=Gujarati}/u,'Gujarati'],['Taml',/\p{Script=Tamil}/u,'Tamil'],
    ['Telu',/\p{Script=Telugu}/u,'Telugu'],['Knda',/\p{Script=Kannada}/u,'Kannada'],
    ['Mlym',/\p{Script=Malayalam}/u,'Malayalam'],['Khmr',/\p{Script=Khmer}/u,'Khmer'],
    ['Mymr',/\p{Script=Myanmar}/u,'Myanmar'],['Laoo',/\p{Script=Lao}/u,'Lao'],
    ['Cyrl',/\p{Script=Cyrillic}/u,''],['Grek',/\p{Script=Greek}/u,'']
  ];
  const mapped=new Map(scripts.map(([code,,suffix])=>[code,'Noto Sans'+(suffix?' '+suffix:'')]));
  mapped.set('Hant','Noto Sans TC'); mapped.set('Hans','Noto Sans SC');
  function lookup(brand,bold,code) {
    const {fonts}=brand.template;
    const role=bold?'heading':'paragraph';
    const name=key=>fonts.find(f=>f.script===key)?.[role];
    const fallback=['Jpan','Hang','Hant','Hans'].includes(code)?'ea':['Cyrl','Grek'].includes(code)?'':'cs';
    const selected=name(code) || name(fallback);
    return validFace(selected)?selected:undefined;
  }
  function family(brand,bold,value) {
    if (!brand.template || !value) return;
    const code=scripts.find(([,pattern])=>pattern.test(value))?.[0] ||
      (/\p{Script=Han}/u.test(value)?brand.template.han:null);
    return code?lookup(brand,bold,code):undefined;
  }
  function faces(brand,bold,value,latin) {
    if (!brand.template || !value) return;
    const found={};
    for (const [code,pattern] of scripts) {
      if (!pattern.test(value)) continue;
      const key=['Jpan','Hang'].includes(code)?'ea':['Cyrl','Grek'].includes(code)?'latin':'cs';
      if (!found[key]) found[key]=lookup(brand,bold,code);
    }
    if (!found.ea && /\p{Script=Han}/u.test(value)) found.ea=lookup(brand,bold,brand.template.han);
    if (!Object.values(found).some(Boolean)) return;
    if (!found.latin) found.latin=validFace(latin)?latin:'Arial';
    return found;
  }
  const targets={canva:['Montserrat','Open Sans'],slides:['Roboto','Arial']};
  function fontMenu(project,target) {
    const [heading,body]=targets[target], select=document.getElementById(target+'-fonts');
    const han=project.brand.template?.han || 'Hant';
    const chinese=project.sections.some(s=>s.slides.some(page=>
      /\p{Script=Han}/u.test([page.title,page.body,JSON.stringify(page.exhibit)].join(' '))));
    const choices=chinese?[han,han==='Hant'?'Hans':'Hant']:[han];
    select.replaceChildren(new Option('Keep project fonts','original'), ...choices.map(key=>
      new Option((chinese?(key==='Hant'?'Traditional':'Simplified')+' · ':'')+heading+' / '+body,key)));
    select.value='original';
  }
  // Apply substitutions on the export snapshot only. These are suggestions,
  // never a live font availability check or a request to download fonts.
  function handoff(snapshot,target) {
    const han=document.getElementById(target+'-fonts').value;
    if (!['Hant','Hans'].includes(han)) return snapshot;
    const [heading,paragraph]=targets[target];
    const fonts=[...mapped].map(([script,name])=>({script,heading:name,paragraph:name}));
    const template={extraColors:{},layouts:[],...snapshot.brand.template,fonts,han};
    return {...snapshot,brand:{...snapshot.brand,heading,paragraph,template}};
  }
  window.ToneTheme=Object.freeze({read,masters,validate,family,faces,fontMenu,handoff});
})();
