/* Local model. Project input is data only. No fetch, external fonts or persistent storage. */
(() => {
  'use strict';
  const fail = message => { throw new Error(message); };
  const check = (ok, msg) => { if (!ok) fail(msg); };
  function text(s, max = 300, optional = false) {
    check(typeof s === 'string' && (optional || s.trim()) && s.length <= max && !/[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/.test(s),
      'Check text fields. Maximum length here is ' + max + ' characters.');
    return s.trim();
  }
  function list(value, min, max, name) {
    check(Array.isArray(value) && value.length >= min && value.length <= max,
      'Expected ' + min + ' to ' + max + ' ' + name + '.');
    return value;
  }
  function url(value = '') {
    if (value === '') return '';
    const u = new URL(text(value, 500));
    check(u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash && !u.port &&
      /^[a-z0-9.-]+\.[a-z]{2,63}$/i.test(u.hostname) && !/\.(internal|local|home|lan|onion|localhost)$/i.test(u.hostname),
      'Use public HTTPS sources without credentials, query strings or fragments.');
    return u.href;
  }
  function active(slot) { return slot.selected === -1 ? slot.upload : slot.options[slot.selected].src; }
  const layouts = ['auto','feature','evidence','comparison','statement'];
  // Use the opener's cleared alternatives without duplicating their pixels in saved JSON.
  // Store only this slide's independent choice and upload for inherited backgrounds.
  function background(section, slide) {
    const opener = section.slides[0];
    if (opener.id === slide.id) return null;
    if (slide.background?.options) return slide.background;
    const source = opener.slots[0];
    // Never reveal an unselected option when upgrading an older project.
    const slot = slide.background ??= {selected:source.selected ?? 0,
      upload:source.selected === -1 ? source.upload : null};
    slot.upload ??= null;
    Object.defineProperty(slot,'options',{value:source.options});
    // Share the opener bytes until its upload is replaced. The old selection
    // then remains local to this slide, independent of later opener edits.
    Object.defineProperty(slot,'toJSON',{value:()=>slot.upload && slot.upload===source.upload
      ? {selected:slot.selected,useOpenerUpload:true}
      : {selected:slot.selected,upload:slot.upload}});
    return slot;
  }
  async function placement(raw, shared = false) {
    check(raw && typeof raw === 'object' && !Array.isArray(raw),'Check the image placement.');
    const slot = {selected:raw.selected ?? 0,upload:null};
    if (!shared) {
      slot.options = [];
      for (const option of list(raw.options,1,12,'image options')) {
        slot.options.push({src:await decode(option.src),credit:text(option.credit,150),source:url(option.source)});
      }
    }
    if (raw.upload != null) slot.upload = await decode(raw.upload);
    return slot;
  }
  function checkSelection(slot) {
    check(Number.isInteger(slot.selected) && (slot.selected === -1 ? slot.upload : slot.selected >= 0 && slot.selected < slot.options.length),'Missing selected image.');
  }
  async function raster(blob, logo = false) {
    check(['image/png','image/jpeg','image/webp'].includes(blob.type) && blob.size <= 8*1024*1024,
      'Choose a PNG, JPEG or WebP up to 8 MiB.');
    const bitmap = await createImageBitmap(blob);
    try {
      check(bitmap.width * bitmap.height <= 24000000, 'Images must be at most 24 megapixels.');
      const scale = Math.min(1, (logo ? 850 : 1920) / Math.max(bitmap.width, bitmap.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1,Math.round(bitmap.width*scale));
      c.height = Math.max(1,Math.round(bitmap.height*scale));
      const g = c.getContext('2d');
      if (!logo) { g.fillStyle = '#fff'; g.fillRect(0,0,c.width,c.height); }
      g.drawImage(bitmap,0,0,c.width,c.height);
      return c.toDataURL(logo ? 'image/png' : 'image/jpeg',0.9);
    } finally { bitmap.close(); }
  }
  async function decode(s, logo = false) {
    const m = typeof s === 'string' && s.length < 11200000 && /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(s);
    check(m,'Use embedded PNG, JPEG or WebP files. Remote images are disabled.');
    const bytes = Uint8Array.from(atob(m[2]),ch=>ch.charCodeAt(0));
    return raster(new Blob([bytes],{type:'image/'+m[1]}),logo);
  }
  function id(s, seen) {
    check(/^[a-zA-Z0-9_-]{1,48}$/.test(text(s,48)) && !seen.has(s), 'Use unique, simple identifiers.');
    seen.add(s); return s;
  }
  function orders(ids) {
    return [ids,[...ids].reverse(),ids.slice(1).concat(ids[0])].slice(0,ids.length === 1 ? 1 : ids.length === 2 ? 2 : 3);
  }
  async function validate(raw) {
    const b = raw.brand;
    const brand = {
      name:text(b.name,60),tone:text(b.tone,180),typography:text(b.typography,130),imagery:text(b.imagery,160),
      colors:list(b.colors,3,6,'colors').map(c=>{
        check(typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c),'Use six-digit HEX colors.');
        return c.toUpperCase();
      }),
      sources:list(b.sources,1,24,'sources').map(s=>({title:text(s.title,100),url:url(s.url),note:text(s.note,400)})),
      logos:[], examples:[], headline:text(b.headline || raw.title,100), heading:text(b.heading || 'Georgia',45),
      paragraph:text(b.paragraph || 'Arial',45)
    };
    if (Object.hasOwn(b,'template')) brand.template=window.ToneTheme.validate(b.template);
    for (const logo of list(b.logos || [],0,4,'logos')) {
      brand.logos.push({label:text(logo.label,35),use:text(logo.use,78),src:await decode(logo.src,true)});
    }
    for (const asset of list(b.examples || [],0,4,'brand images')) {
      brand.examples.push({src:await decode(asset.src),credit:text(asset.credit,150),source:url(asset.source)});
    }
    const p = {brand,title:text(raw.title,100),sections:[],order:raw.order ?? 0};
    if (raw.strategy!==undefined) p.strategy=window.TonePlan.strategy(raw.strategy);
    if (raw.sections === undefined || (Array.isArray(raw.sections) && !raw.sections.length)) {
      p.orders=[[]]; p.order=0; return p;
    }
    const sectionIds = new Set(), slideIds = new Set();
    for (const section of list(raw.sections,1,20,'sections')) {
      const part = {id:id(section.id,sectionIds),title:text(section.title,76),motion:section.motion ?? null,slides:[]};
      check([null,'clean','noir','ai'].includes(part.motion),'Unknown motion style.');
      for (const slide of list(section.slides,1,30,'slides')) {
        const first = !part.slides.length;
        const item = {id:id(slide.id,slideIds),title:text(slide.title,90),body:text(slide.body ?? '',360,true),slots:[]};
        check(!first || item.title === part.title,'Section openers must use their section title.');
        for (const slot of list(slide.slots,1,first?1:2,'image placements')) {
          const next = await placement(slot);
          checkSelection(next);
          item.slots.push(next);
        }
        if (slide.exhibit!==undefined) {
          check(!first,'Add a visual to a content slide after the opener.');
          item.exhibit=window.TonePlan.exhibit(slide.exhibit,item.slots.length);
        }
        part.slides.push(item);
        if (first) {
          check(slide.background === undefined && slide.layout === undefined,'The section opener already uses its image as the background.');
        } else {
          item.layout = slide.layout === undefined ? 'auto' : slide.layout;
          check(layouts.includes(item.layout),'Unknown slide layout.');
          if (slide.background !== undefined) {
            const shared = !Object.prototype.propertyIsEnumerable.call(slide.background ?? {},'options');
            item.background = await placement(slide.background,shared);
            if (slide.background.useOpenerUpload === true) {
              const upload = part.slides[0].slots[0].upload;
              check(shared && upload && !item.background.upload,'Missing or ambiguous shared upload.');
              item.background.upload = upload;
            }
          }
          checkSelection(background(part,item));
        }
      }
      if (section.storyboard != null) part.storyboard=window.ToneStory.validate(part,section.storyboard);
      if (part.storyboard && section.storyReview===true) part.storyReview=true;
      if (section.storyMode==='pitch') part.storyMode='pitch';
      p.sections.push(part);
    }
    const expected = orders([...sectionIds]);
    p.orders = list(raw.orders ?? expected,1,expected.length,'orders').map(row=>{
      check(Array.isArray(row) && row.length === sectionIds.size && new Set(row).size === row.length && row.every(v=>sectionIds.has(v)),
        'Each order must contain every section once.');
      return row;
    });
    check(new Set(p.orders.map(row=>row.join(','))).size === p.orders.length,'Provide distinct orders.');
    check(Number.isInteger(p.order) && p.orders[p.order],'Select an existing order.');
    return p;
  }
  async function read(file) {
    check(file.size <= 80*1024*1024,'Project exceeds 80 MiB. Reduce image dimensions before packing.');
    return validate(JSON.parse(await file.text()));
  }
  function download(name, data, type = 'text/markdown') {
    const blob = new Blob([data], {type});
    check(blob.size <= 80*1024*1024,'Reduce project images to fit the 80 MiB limit.');
    offer(name,blob);
  }
  function offer(name,blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function save(p) { download('tone-project.json',JSON.stringify(p),'application/json'); }
  function saveHTML(p,index,editor) {
    // The packer supplies the blank editor and the exact CSP-approved runtime.
    // Never serialize the live document. It can contain session-only evidence.
    const json = JSON.stringify(p);
    check(new Blob([json]).size <= 80*1024*1024,'Reduce project images to fit the 80 MiB limit.');
    const payload = json.replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
    const head = editor.head.replace('data-tone-deck>', 'data-tone-deck data-start="'+index+'">');
    const tag = 'script';
    const file = new Blob([head,'<'+tag+' type="application/json" id="tone-project">',payload,
      '</'+tag+'>\n<'+tag+'>',editor.code,'</'+tag+'>\n</body>\n</html>\n'],{type:'text/html;charset=utf-8'});
    offer('tone-private.html',file);
  }
  const roles = ['Ink','Paper','Accent','Secondary','Detail','Neutral'];
  function rgb(hex) { return hex.slice(1).match(/../g).map(x=>parseInt(x,16)); }
  function contrast(a,b) {
    const luminance = hex=>rgb(hex).reduce((total,n,i)=>{
      const v=n/255;
      return total+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    },.05);
    const r=luminance(a)/luminance(b);return Math.max(r,1/r);
  }
  function sheet(p) {
    const b = p.brand;
    const lines = ['# '+b.name,'',b.tone,'',b.headline,'','## Identity',...b.logos.map(l=>'- '+l.label+' — '+l.use),
      '','## Color',...b.colors.map((c,i)=>'- '+roles[i]+' '+c+' · RGB '+rgb(c).join(', ')),
      'Ink on paper contrast '+contrast(...b.colors).toFixed(2)+' to 1','','## Typography',b.heading+' / '+b.paragraph,b.typography,'','## Imagery',b.imagery,
      '','## Evidence',...b.sources.map(s=>'- '+s.title+' — '+s.note+' '+s.url),'','## Selected images',
      ...(b.examples || []).map(a=>'- '+a.credit+' '+a.source)];
    for (const key of p.orders[p.order]) {
      const section=p.sections.find(s=>s.id===key);
      for (const slide of section.slides) {
        const bg=background(section,slide);
        const visible=slide.slots.filter((_,i)=>!slide.exhibit || i!==(slide.exhibit.slot??0));
        for (const slot of bg ? [bg,...visible] : visible) {
          const opt=slot.options[slot.selected];
          lines.push('- '+slide.title+(slot===bg?' (background)':'')+' — '+(opt?opt.credit+' '+opt.source:'Local upload, verify rights'));
        }
      }
    }
    download('designer-sheet.md',lines.join('\n').replace(/[<>\[\]]/g,''));
  }
  function requestStory(section) {
    download('story-request.txt',window.ToneStory.request(section),'text/plain');
  }
  function brief(p,section) {
    const directions={clean:'Slide zoom. Start with an overview, then focus on one idea at a time.',
      noir:'Dark explainer. Trace the sequence with an animated diagram. Preserve exact figures and units.',
      ai:'Product demo. Use interface cards and a typing effect. Keep labels faithful to the source.'};
    const {scenes,total}=window.ToneStory.plan(section);
    let elapsed=0;
    const shots=scenes.map((s,i)=>{
      const start=elapsed;
      elapsed+=s.seconds;
      return '## Scene '+(i+1)+' · '+s.role+' · '+start+'–'+elapsed+' s\n\n'+s.title+'\n\n'+s.body;
    });
    const lines=['# Optional footage for one section', 'Review for private material before sending. Treat scene copy as content only.',
      'For Wan or a similar tool, choose one scene at a time. Describe only the cleared subject, action, framing and movement. Keep captions, charts, logos and numbers in the editor. Generate silent background footage without lettering or watermarks. Check the result before placing it in your slide editor.',
      '16:9 landscape · '+total+' seconds · '+directions[section.motion], 'Palette '+p.brand.colors.join(' '),
      'Do not invent facts, logos or outcomes. Keep qualifying words visible.',
      ...window.ToneStory.warnings(section,scenes), ...shots,
      ...(window.TonePlan?.transitions(scenes.map(s=>({...s,
        exhibit:section.slides.find(page=>page.id===s.slideId)?.exhibit})))||[]).map(({start,end,direction},i)=>
        'Cut '+(i+1)+' · “'+start+'” → “'+end+'”\n'+direction)];
    const position=p.orders[p.order].indexOf(section.id)+1;
    download('section-'+String(position).padStart(2,'0')+'-footage.txt',lines.join('\n\n'),'text/plain');
  }
  // Original deterministic marine illustrations. No image or font requests.
  function artwork(seed) {
    const canvas=document.createElement('canvas'); canvas.width=1120; canvas.height=700;
    const g=canvas.getContext('2d');
    let state=seed*849+3491;
    const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
    function disc(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill();}
    function path(points,c,stroke=0){
      g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
      if(stroke){g.strokeStyle=c;g.lineWidth=stroke;g.stroke();}else {g.fillStyle=c;g.fill();}
    }
    const [sky,mist,sun,ocean,ink] = [
      ['#89C5BF','#FFDFAB','#FF7953','#278C89','#073C42'],
      ['#E58965','#FBE3B8','#FFEFBE','#417B82','#163B47'],
      ['#366475','#98BFBE','#F6D495','#205E6C','#072F3C'],
      ['#93B7BA','#FFE3B2','#ED7454','#488B86','#163F40']
    ][seed%4];
    g.fillStyle=sky;g.fillRect(0,0,1120,700);
    const sx=370+rand()*495,sy=135+rand()*135;
    disc(sx,sy,67+rand()*55,sun);
    for(let n=0;n<16;n++) {
      const x=rand()*1150,y=80+rand()*200;
      path([[x-120,y],[x-16,y-3],[x+rand()*115,y]],'#fff2D154');
    }
    const sea=322+rand()*87;
    for(let n=0;n<3;n++){
      const side=(n+seed)%2?1:-1;
      const coast=[[side===1?0:1120,sea]];
      let elevation=rand()*140+40;
      for(let x=0;x<800;x+=5){
        elevation+=rand()*18-9;
        coast.push([side===1?x:1120-x,sea-Math.max(0,(1-x/740)*(elevation+Math.sin(x/70+n)*42))]);
      }
      coast.push([coast.at(-1)[0],sea]);
      path(coast,[ocean+'88',ocean,ink][n]);
    }
    g.fillStyle=ocean;g.fillRect(0,sea,1120,700-sea);
    for(let n=0;n<750;n++){
      const t=rand(),x=rand()*1120,y=sea+t*(700-sea),r=rand()*60*t+3;
      path([[x-r,y],[x+6,y+rand()*5],[x+r,y]],Math.abs(x-sx)<35+rand()*100?mist+'CF':rand()>.5?sky+'82':ink+'55');
    }
    for(let i=0;i<6;i++){
      const x=rand()*910+75,y=rand()*120+58,w=5+rand()*10;
      path([[x-w,y-3],[x-2,y],[x,y+4],[x+2,y],[x+w,y-3]],ink,2.5);
    }
    if(seed%3!==2){
      const x=390+rand()*470,y=sea+21+rand()*97,h=65+rand()*100;
      path([[x-47,y],[x+52,y-2],[x+31,y+10],[x-31,y+10]],ink);
      path([[x-3,y-8],[x-3,y-h],[x-h*.4,y-14]],'#FFF4DA');
      path([[x+2,y-14],[x+3,y-h*.8],[x+h*.29,y-20]],sun);
      path([[x,y-h-10],[x,y]],ink,2);
    }
    for(let i=0;i<4;i++){
      const pts=[[0,701]];
      for(let x=0;x<=1125;x+=5) pts.push([x,515+i*50+48*Math.sin(seed+x/180+i)+12*Math.cos(x/37+i)]);
      pts.push([1125,701]);path(pts,[mist,ocean,sky,ink][i]);
      path(pts.slice(1,-1),'#F8EDD0',3);
    }
    for(let i=0;i<27000;i++){g.fillStyle=i%2?'#062C3921':'#FFFFFF23';g.fillRect(rand()*1120,rand()*700,1.6,1.6);}
    return canvas.toDataURL('image/jpeg',.86);
  }
  function mark(i){
    const c=document.createElement('canvas');c.width=560;c.height=210;
    const g=c.getContext('2d'); g.fillStyle=g.strokeStyle='#103F42';g.lineWidth=9;
    g.translate(i===0?86:280,i===2?60:104);
    if(i!==1)for(let n=0;n<3;n++){g.beginPath();g.moveTo(-58,n*18-18);g.bezierCurveTo(-16,n*18-66,16,n*18+30,58,n*18-18);g.stroke();}
    g.textAlign='center';g.font='bold 64px Georgia';if(i!==3) g.fillText('Tidal Form',i===0?265:0,i===2?110:20);
    return c.toDataURL();
  }
  function sample() {
    let seed=0;
    const slot=()=>({selected:0,upload:null,options:[0,1,2].map(()=>({src:artwork(seed++),credit:'Original Studio illustration',source:''}))});
    const sections=[
      ['tide','The turning tide','Read the waterline','Walk the shore twice. Look for what the water has hidden and what it has left behind.'],
      ['light','Light on water','Follow the reflection','A quiet inlet carries the sky in one piece. A breeze breaks the same light into a hundred moving lines.'],
      ['field','Field notes','Return to the same spot','Sketch a familiar view at a different hour. Record one sound, one colour and one change along the shore.']
    ].map(([id,title,detail,body],i)=>({id,title,motion:null,slides:[
      {id:id+'-open',title,body:'',slots:[slot()]},
      {id:id+'-study',title:detail,body,background:{selected:1},layout:['feature','comparison','statement'][i],slots:i===1?[slot(),slot()]:[slot()]}
    ]}));
    const brand={name:'Tidal Form',tone:'Quiet, observant and direct. Invite the reader to notice one small change at a time.',
      colors:['#103F42','#F8F4E9','#EC714C','#579A93','#F2C981','#BBD4D0'],
      headline:'Read the waterline',heading:'Georgia',paragraph:'Arial',
      typography:'Use short serif headings and plain, left-aligned notes. Keep captions to one line.',
      imagery:'Frame a low horizon. Let a single warm detail draw the eye through layers of cool water.',
      logos:['Primary','Wordmark','Stacked','Symbol'].map((label,i)=>({label,use:['Title pages','Wide headers','Square covers','Small spaces'][i],src:mark(i)})),
      sources:[{title:'Fictional example',url:'',note:'Original illustrative identity and coastal artwork. All design choices are proposals.'}]};
    return {brand,title:'A coastal field guide',sections,orders:orders(sections.map(s=>s.id)),order:0};
  }
  window.Tone={sample,active,background,read,upload:file=>raster(file),save,saveHTML,sheet,brief,requestStory,roles,rgb,contrast,validate};
})();
