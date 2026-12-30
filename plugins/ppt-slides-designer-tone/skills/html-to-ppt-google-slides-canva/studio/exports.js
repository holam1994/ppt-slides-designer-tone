// Slide composition, editable PowerPoint export and offline motion previews.
(() => {
  'use strict';
  const W = 1280, H = 720, EMU_PER_PIXEL=9525;
  const label = n => String(n).padStart(2, '0');
  const color = (v, fallback) => /^#[a-f0-9]{6}$/i.test(v) ? v : fallback;
  function palette(p) {
    const [ink,paper,accent] = p.brand.colors;
    return [color(ink,'#19232D'),color(paper,'#FFFFFF'),color(accent,'#FF6744')];
  }
  function loadImage(slot) {
    const src = window.Tone.active(slot);
    if (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(src)) {
      return Promise.reject(new Error('Choose a local PNG, JPEG or WebP for each image.'));
    }
    const img = new Image();
    img.src = src;
    return img.decode().then(() => img);
  }
  function cover(ctx, img, x, y, w, h, zoom = 1) {
    const scale = zoom * Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / scale, sh = h / scale;
    ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h);
  }
  function face(p,bold,value) {
    const name=window.ToneTheme?.family(p.brand,bold,value) || (bold ? p.brand.heading : p.brand.paragraph);
    return name && name.length<=45 && /^[\p{L}\p{M}\p{N} .-]+$/u.test(name) ? name : 'Arial';
  }
  function font(size,bold,family='Arial',faces) {
    const names=faces?[...new Set([faces.latin,faces.ea,faces.cs,family].filter(Boolean))]:[family];
    return (bold?'bold ':'')+size+'px "'+names.join('", "')+'", sans-serif';
  }
  const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
  function clusters(text) {
    return graphemes?Array.from(graphemes.segment(text),s=>s.segment):Array.from(text);
  }
  function linesFor(ctx, text, width) {
    const lines = [];
    for (const para of String(text || '').split(/\r?\n/)) {
      let line = '';
      let word='';
      const parts=[];
      for (const glyph of clusters(para)) {
        if (/^[\s\u3000-\u9fff\p{Script=Han}\p{Script=Hangul}]/u.test(glyph)) {
          if (word) parts.push(word);
          word='';
          parts.push(glyph);
        } else word+=glyph;
      }
      if (word) parts.push(word);
      for (const part of parts) {
        if (ctx.measureText(line + part).width > width) {
          if (line) lines.push(line.trimEnd());
          line = '';
        }
        if (!line && !part.trim()) continue;
        if (ctx.measureText(part).width > width) {
          for (const c of clusters(part)) {
            if (line && ctx.measureText(line+c).width > width) { lines.push(line); line = ''; }
            line += c;
          }
        } else line += part;
      }
      lines.push(line.trimEnd());
    }
    return lines;
  }
  function fit(ctx,text,w,h,max,bold,family,faces) {
    for (let size=max; size>=10; size--) {
      ctx.font = font(size,bold,family,faces);
      // Keep spare width for imported titles when another app substitutes a font.
      const lines = linesFor(ctx,text,w * (bold && max>=40 ? .91 : .97));
      if (lines.length * size * 1.22 <= h) return {lines,size};
    }
    throw new Error('Too much text for this slide. Shorten it or split it in two.');
  }
  // Layout choice is derived from the slide itself, independent of section ordering.
  function composition(section,slide) {
    const index=section.slides.findIndex(s=>s.id===slide.id);
    if (index===0) return 'opener';
    if (slide.exhibit) {
      if (slide.slots.length===2) return slide.exhibit.slot===1?'evidence':'reverse';
      if (slide.exhibit.kind==='table') return 'reverse';
      if (slide.exhibit.kind==='steps' && slide.body.length<135) return 'measure';
      return 'evidence';
    }
    if (slide.slots.length===2) return 'comparison';
    const manual=slide.layout && slide.layout!=='auto';
    const data=/\d|[%％]|\b(?:cost|leads?|budget|response|rate|spend|share|revenue|results?)\b|成本|報名|报名|比率|轉換|转化/i.test(slide.title);
    if (manual && slide.layout!=='evidence') return slide.layout;
    if (data || manual || slide.body.length>175) {
      if (/[%％]|\bshare\b|佔比|占比/i.test(slide.title)) return 'measure';
      if (/\b(?:more|fewer|less|higher|lower|than|vs\.?)\b|增加|減少|低於|高于|低于/i.test(slide.title)) return 'reverse';
      return index%2?'evidence':'reverse';
    }
    if (slide.title.length<=34 && slide.body.length<=112 && index%2===0) return 'statement';
    return 'feature';
  }
  function regions(section,slide) {
    const box=(x,y,w,h)=>({x,y,w,h});
    if (slide.exhibit && slide.slots.length===2) {
      return slide.exhibit.slot===1
        ? [box(50,280,386,174),box(534,79,698,562)]
        : [box(44,79,698,562),box(844,280,386,174)];
    }
    switch (composition(section,slide)) {
      case 'opener': return [box(0,0,W,H)];
      case 'measure': return slide.exhibit?[box(575,84,670,562)]:[box(612,139,610,476)];
      case 'evidence': return [box(534,79,698,562)];
      case 'reverse': return [box(44,79,698,562)];
      case 'comparison': return slide.slots.length===2
        ? [box(62,206,528,318),box(617,173,602,351)] : [box(64,189,1152,334)];
      case 'statement': return [box(51,112,482,491)];
      default: return [box(687,124,540,463)];
    }
  }
  // The paper edge separates type from the photograph. One shared raster
  // operation keeps the same print boundary in Studio, PPTX and Slides.
  function paperEdge(ctx,points,color) {
    if (typeof ctx.beginPath!=='function') throw new Error('A browser canvas is needed to render this background.');
    ctx.beginPath(); ctx.moveTo(...points[0]);
    let seed=47;
    for (let i=1;i<points.length;i++) {
      const [x,y]=points[i-1], dx=points[i][0]-x, dy=points[i][1]-y;
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/3));
      for (let j=1;j<=steps;j++) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const torn=j===steps?0:(seed/4294967296-.5)*6;
        ctx.lineTo(x+dx*j/steps+(Math.abs(dy)>Math.abs(dx)?torn:0),y+dy*j/steps+(Math.abs(dx)>=Math.abs(dy)?torn:0));
      }
    }
    ctx.closePath(); ctx.fillStyle=color; ctx.fill();
  }
  function paintImage(ctx,item) {
    const {x,y,w,h,img,backdrop,contain}=item;
    if(item.chart){ctx.drawImage(img,x,y,w,h);return;}
    if (contain) {
      const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
      const iw=img.naturalWidth*scale, ih=img.naturalHeight*scale;
      ctx.fillStyle=contain;ctx.fillRect(x,y,w,h);
      ctx.drawImage(img,0,0,img.naturalWidth,img.naturalHeight,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
    } else cover(ctx,img,x,y,w,h);
    if (!backdrop) return;
    const {mode,ink,paper}=backdrop;
    const wash=(fill,alpha)=>{ctx.fillStyle=fill;ctx.globalAlpha=alpha;ctx.fillRect(x,y,w,h);ctx.globalAlpha=1;};
    // Keep a visible full-frame photograph under each composition.
    if (mode==='statement') {
      wash(ink,.2);
      paperEdge(ctx,[[488,-10],[499,117],[469,222],[460,447],[486,534],[462,740],[1300,740],[1300,-10]],paper);
    } else if (mode==='comparison') {
      wash(ink,.76);
      paperEdge(ctx,[[-9,515],[185,505],[440,498],[687,504],[910,487],[1170,496],[1290,492],[1290,730],[-9,730]],paper);
    } else if (mode==='measure') {
      wash(ink,.76);
      paperEdge(ctx,[[-8,410],[138,397],[382,414],[568,406],[809,417],[1110,385],[1290,401],[1290,738],[-8,738]],paper);
    } else if (mode==='feature') {
      wash(ink,.76);
      paperEdge(ctx,[[672,115],[882,108],[1064,113],[1235,106],[1240,587],[1040,601],[843,596],[676,608]],paper);
    } else {
      wash(ink,.36);
      const edge=[[0,-8],[493,-8],[481,142],[501,293],[489,420],[504,546],[474,727],[0,727]];
      paperEdge(ctx,mode==='reverse'?edge.map(([a,b])=>[W-a,b]):edge,paper);
    }
  }
  function contrast(a,b) {
    const light=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255)
      .reduce((v,u,i)=>v+[.2126,.7152,.0722][i]*(u<=.04045?u/12.92:((u+.055)/1.055)**2.4),.05);
    const x=light(a),y=light(b);return Math.max(x/y,y/x);
  }
  // Darken pale brand accents in small steps for use on white. Keep the
  // same ink on the selected label, value and mark in all output formats.
  function emphasis(accent) {
    const channels=accent.slice(1).match(/../g).map(c=>parseInt(c,16));
    let shade=accent;
    for (let level=19; level>=0 && contrast(shade,'#FFFFFF')<4.5; level--) {
      shade='#'+channels.map(c=>Math.round(c*level/20).toString(16).padStart(2,'0')).join('').toUpperCase();
    }
    return shade;
  }
  // The same rows drive the bars, labels and exported shapes. Keeping every
  // string separate from the photo also preserves text in the Slides handoff.
  function exhibitScene(data,frame,rect,text,ink,accent) {
    const {kind,title,unit,rows,source}=data;
    const {x,y,w,h}=frame;
    const step=kind==='steps', bars=kind==='bars';
    const white='#FFFFFF', rule='#CBD3D3', quiet='#39494D', neutral='#849095';
    const mark=emphasis(accent);
    // Keep ties neutral unless the author explicitly names one category.
    // Matching by label (rather than position) survives sorting the data.
    const focus=!step && data.focus && rows.filter(row=>row.label===data.focus).length===1 ? data.focus : '';
    const note=step?'':data.annotation;
    const left=x+32, span=w-64;
    const top=y+(note?149:110), bottom=y+h-86, pitch=(bottom-top)/rows.length;
    const peak=bars ? Math.max(data.peak||0,...rows.map(row=>row.value)) : 0;
    const percent=/^(%|％|percent|pct|percentage|百分比)$/i.test(unit);
    const scale=percent && peak<=100 ? 100 : peak;
    const headingUnit=percent?'':unit;

    rect(x,y,w,h,white);
    const headingHeight=note?68:86;
    text(title,left,y+12,headingUnit?span-166:span,headingHeight,32,ink,true,'middle');
    if (headingUnit) text(headingUnit,left+span-150,y+12,150,headingHeight,22,ink,false,'middle',true);
    if (note) text(note,left,y+82,span,58,23,ink,false,'middle');
    if (!bars) rect(left,top-2,span,step?2:1,step?mark:rule);
    rows.forEach(({label:name,value},i)=>{
      const start=top+pitch*i;
      if (step) {
        // The broken vertical rule links successive numbers in reading order.
        text(label(i+1),left,start+6,62,pitch-12,39,ink,true,'middle');
        if (i+1<rows.length) rect(left+22,start+pitch/2+28,3,pitch-56,mark);
        text(name,left+78,start+6,184,pitch-12,25,ink,true,'middle');
        text(value,left+284,start+6,span-284,pitch-12,24,ink,false,'middle');
      } else {
        const barH=Math.min(23,pitch*0.22);
        const rowH=bars ? Math.min(pitch-barH-(rows.length>5?10:15),53) : pitch-(rows.length>7?6:12);
        const rowY=bars ? start+(pitch-rowH-barH-5)/2 : start+(pitch-rowH)/2;
        const selected=!!focus && name===focus;
        const colour=selected?mark:quiet;
        // Weight conveys the comparison even in a monochrome printout.
        text(name,left,rowY,span-200,rowH,26,colour,selected,'middle');
        text(String(value)+(percent?'%':''),left+span-188,rowY,188,rowH,28,colour,selected,'middle',true);
        // Always start at zero. A zero observation earns a label and no bar.
        // A positive value smaller than PowerPoint's precision gets one EMU.
        if (bars && value>0) rect(left,rowY+rowH+5,Math.max(1/EMU_PER_PIXEL,span*value/scale),barH,selected?mark:neutral);
        if (!bars && i>0) rect(left,start,span,1,rule);
      }
    });
    rect(left,bottom+4,span,1,rule);
    const basis=data.basis || (step ? 'Plan' : 'Observed');
    text([basis,source,data.pages>1?data.page+' / '+data.pages:''].filter(Boolean).join(' · '),
      left,bottom+12,span,61,18,ink,false,'middle');
  }
  // Use one geometry model so carousel targets, thumbnails and editable shapes line up.
  async function layout(p,section,slide,editable=false) {
    const [ink,paper,accent] = palette(p);
    const mode=composition(section,slide), opener=mode==='opener', frames=regions(section,slide);
    const exhibit=!opener && slide.exhibit;
    const plotSlot=exhibit ? exhibit.slot||0 : -1;
    const images=await Promise.all(slide.slots.map((slot,i)=>i===plotSlot?null:loadImage(slot)));
    const count = label(p.orders[p.order].indexOf(section.id)+1);
    const scene = [];
    const ctx = document.createElement('canvas').getContext('2d');
    const rect = (x,y,w,h,fill,alpha=1) => scene.push({kind:'rect',x,y,w,h,fill,alpha});
    const text = (value,x,y,w,h,max,fill,bold=false,anchor='top',right=false) => {
      if (!value) return;
      const family = face(p,bold,value);
      const faces = window.ToneTheme?.faces(p.brand,bold,value,face(p,bold));
      const {size,lines} = fit(ctx,value,w,h,max,bold,family,faces);
      const block = lines.length*size*1.22;
      const top = y + (anchor==='bottom' ? h-block : anchor==='middle' ? (h-block)/2 : 0);
      if (right) {
        const offset=Math.max(0,w-6-Math.max(...lines.map(line=>ctx.measureText(line).width)));
        x+=offset;
        w-=offset;
      }
      scene.push({kind:'text',x,y:top,w,h:block,lines,size,bold,fill,family,faces});
      return top + block;
    };
    rect(0,0,W,H,paper);
    if (opener) {
      scene.push({kind:'image',img:images[0],...frames[0]});
      rect(0,0,W,H,'#000000',0.56);
      text(p.brand.name,68,52,1040,58,24,'#FFFFFF',true);
      text(count,1146,48,83,60,29,'#FFFFFF',true);
      text(slide.title,64,138,1130,slide.body ? 320 : 506,89,'#FFFFFF',true,'bottom');
      text(slide.body,68,490,1050,168,32,'#FFFFFF');
      return scene;
    }
    const dark=contrast(ink,'#FFFFFF')>=10?ink:'#121A1E';
    const onPaper=contrast(ink,paper)>=5?ink:(contrast('#161616',paper)>=4.5?'#161616':'#FFFFFF');
    const bg=window.Tone.background(section,slide);
    scene.push({kind:'image',img:await loadImage(bg),x:0,y:0,w:W,h:H,backdrop:{mode,ink:dark,paper}});
    const folio=count+'   /   '+section.title;
    const page=label(slide.folio || section.slides.findIndex(s=>s.id===slide.id)+1);
    const caption=(x,y,w,fg)=>{
      text(folio,x,y,w-65,52,18,fg,true);
      const surface=fg==='#FFFFFF'?dark:paper;
      text(page,x+w-33,y,40,38,19,!exhibit && contrast(accent,surface)>=5?accent:fg,true);
    };
    const base=(x,w,max,low)=>{
      if (exhibit && frames.length===2) {
        text(slide.title,x,111,w,139,43,onPaper,true);
        text(slide.body,x,480,w,137,24,onPaper);
        return;
      }
      const end=text(slide.title,x,low?140:157,w,low?211:230,max,onPaper,true);
      // Multiline headings can occupy extra vertical space on Slides import.
      const start=Math.max(end+(scene.at(-1).lines?.length>=3?42:30),low?280:300);
      text(slide.body,x,start,w,613-start,low?26:29,onPaper);
    };
    if (exhibit && window.ToneCharts?.get(exhibit.kind)) {
      const charts=window.ToneCharts,spec=charts.get(exhibit.kind);
      const {x,y,w,h}=frames[plotSlot],left=x+(w-640)/2;
      rect(x,y,w,h,'#FFFFFF');
      text(exhibit.title,left,y+10,495,73,30,dark,true,'middle');
      text(exhibit.unit,left+503,y+10,137,73,20,dark,false,'middle',true);
      const recording=editable?window.ToneEditable.capture():null;
      const img=charts.render(spec,exhibit.rows.map(charts.fields),exhibit.unit,exhibit.focus,dark,emphasis(accent),2,recording?.observe);
      scene.push({kind:'image',chart:true,img,marks:recording?.marks,x:left,y:y+92,w:640,h:380,
        alt:[spec.label,exhibit.title,exhibit.basis,exhibit.unit].join(' · ')});
      rect(left,y+h-77,640,1,'#CBD3D3');
      text(exhibit.basis+' · '+exhibit.source,left,y+h-70,640,60,18,dark,false,'middle');
    } else if (exhibit) exhibitScene(exhibit,frames[plotSlot],rect,text,dark,accent);
    images.forEach((img,i)=>{
      if(!img) return;
      const contain=['measure','evidence','reverse','comparison'].includes(mode);
      scene.push({kind:'image',img,...frames[i],contain:contain?'#FFFFFF':null});
    });
    if (mode==='comparison') {
      text(folio,63,32,1120,43,18,'#FFFFFF',true);
      text(slide.title,60,83,1154,78,55,'#FFFFFF',true);
      text(slide.body,64,555,1072,133,29,onPaper);
      text(page,1180,645,60,42,19,onPaper,true);
    } else if (mode==='measure') {
      caption(60,52,478,'#FFFFFF');
      text(slide.title,55,114,522,236,72,'#FFFFFF',true);
      text(slide.body,59,467,500,154,28,onPaper);
      text(p.brand.name,60,647,482,44,17,onPaper);
    } else if (mode==='feature') {
      caption(59,55,540,'#FFFFFF');
      const end=text(slide.title,55,156,562,241,70,'#FFFFFF',true);
      const start=end+(scene.at(-1).lines?.length>=3?42:30);
      text(slide.body,60,start,536,630-start,28,'#FFFFFF');
      text(p.brand.name,60,643,540,44,17,'#FFFFFF');
    } else if (mode==='statement') {
      caption(574,53,638,onPaper);
      base(571,640,75,false);
      text(p.brand.name,575,647,620,44,17,onPaper);
    } else {
      const x=mode==='reverse'?844:50;
      caption(x,52,388,onPaper);
      base(x,386,50,true);
      text(p.brand.name,x,642,390,50,17,onPaper);
    }
    return scene;
  }
  function paint(ctx,scene) {
    for (const item of scene) {
      const {kind,x,y,w,h,img,fill,alpha,lines,size,bold} = item;
      if (kind === 'image') { paintImage(ctx,item); continue; }
      ctx.fillStyle = fill;
      if (kind === 'rect') {
        ctx.globalAlpha = alpha; ctx.fillRect(x,y,w,h); ctx.globalAlpha = 1;
      } else {
        ctx.font = font(size,bold,item.family,item.faces);
        ctx.textBaseline = 'top';
        lines.forEach((line,i)=>ctx.fillText(line,x,y+size*(0.07+1.22*i)));
      }
    }
  }
  const drawJobs = new WeakMap();
  async function draw(canvas,p,section,slide) {
    const job = Symbol();
    drawJobs.set(canvas,job);
    const scene = await layout(p,section,slide);
    if (drawJobs.get(canvas)!==job) return;
    canvas.width = W; canvas.height = H;
    paint(canvas.getContext('2d'),scene);
  }
  function download(blob,name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }


  // Compose every frame at an absolute timestamp. Recording, preview and scrubbing
  // share the same timeline, including the final frame of the last scene.
  const clamp = n=>Math.max(0,Math.min(1,n));
  const blend = (a,b,t)=>a+(b-a)*t;
  function ease(x,start,end) {
    const t=clamp((x-start)/(end-start));
    return t*t*(3-2*t);
  }
  function box(g,x,y,w,h,r,fill) {
    g.beginPath(); g.roundRect(x,y,w,h,r); g.fillStyle=fill; g.fill();
  }
  function dot(g,x,y,r,fill) {
    g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fillStyle=fill; g.fill();
  }
  function stroke(g,points,ink,width) {
    g.beginPath();
    for (const [i,[x,y]] of points.entries()) {
      if (i===0) g.moveTo(x,y); else g.lineTo(x,y);
    }
    g.lineWidth=width; g.lineCap='round'; g.lineJoin='round';
    g.strokeStyle=ink; g.stroke();
  }
  function shadow(g,opacity=0.13) {
    g.shadowColor='rgba(12,22,52,'+opacity+')'; g.shadowBlur=34; g.shadowOffsetY=12;
  }
  function photo(g,scene,x,y,w,h,r,zoom=1) {
    g.save();
    g.beginPath(); g.roundRect(x,y,w,h,r); g.clip();
    const unit=h/scene.images.length;
    scene.images.forEach((img,n)=>cover(g,img,x,y+n*unit,w,unit,zoom));
    g.restore();
  }
  function measureCopy(p) {
    const cache=new Map();
    return function copy(g,value,x,y,w,h,size,fill,bold=false,typed=1) {
      if (!value) return;
      const key=JSON.stringify([value,w,h,size,bold]);
      if (!cache.has(key)) {
        const family=face(p,bold,value);
        const faces=window.ToneTheme?.faces(p.brand,bold,value,face(p,bold));
        const fitted=fit(g,value.replace(/\s+/gu,' '),w,h,size,bold,family,faces);
        const rows=fitted.lines.map(clusters);
        cache.set(key,{rows,family,faces,size:fitted.size,count:rows.reduce((n,row)=>n+row.length,0)});
      }
      const entry=cache.get(key);
      g.font=font(entry.size,bold,entry.family,entry.faces);
      g.fillStyle=fill; g.textBaseline='middle';
      const leading=entry.size*1.22;
      const start=y+(h-leading*(entry.rows.length-1))/2;
      let left=Math.ceil(entry.count*typed);
      entry.rows.forEach((row,i)=>{
        if (left<=0) return;
        const line=row.slice(0,left).join('');
        g.fillText(line,x,start+leading*i);
        if (typed<1 && left<=row.length) {
          g.fillRect(x+g.measureText(line).width+3,start+leading*i-entry.size/2,3,entry.size);
        }
        left-=row.length;
      });
    };
  }
  function overview(g,story,scene,n,t) {
    const {scenes,copy,ink,paper,accent,brand}=story;
    const cols=scenes.length===1 ? 1 : scenes.length<=4 ? 2 : 3;
    const rows=Math.ceil(scenes.length/cols);
    const unit=Math.min(1000/cols,530/rows*2,742);
    const zoom=ease(t,0.02,0.15)*(1-ease(t,0.92,1));
    box(g,0,0,W,H,0,paper);
    copy(g,brand,58,25,730,52,27,ink,true);
    copy(g,label(n+1)+'   /   '+label(scenes.length),1108,25,128,52,20,ink);
    stroke(g,[[58,91],[1222,91]],ink+'37',2);
    const drawCard=(item,i)=>{
      const active=i===n, scale=active ? zoom : 0;
      const row=Math.floor(i/cols);
      const rowSize=Math.min(cols,scenes.length-row*cols);
      const x=W/2+((i%cols)-(rowSize-1)/2)*unit;
      const y=390+(row-(rows-1)/2)*unit/2;
      g.save();
      g.translate(blend(x,640,scale),blend(y,390,scale));
      const ratio=blend(unit/1230,1,scale);
      g.scale(ratio,ratio); g.translate(-580,-269);
      if (item.still) {
        // A neighbouring exhibit is already composed. Draw a full 16:9
        // thumbnail without reopening the discarded foreground image.
        const fit=538/H;
        g.translate((1160-W*fit)/2,0);
        g.scale(fit,fit);
        paint(g,item.still);
        g.restore();
        return;
      }
      if (!active) g.globalAlpha=0.85-zoom*0.82;
      g.save(); shadow(g);
      box(g,0,0,1160,538,30,paper); g.restore();
      if (active) {
        g.lineWidth=blend(9,2,zoom); g.strokeStyle=accent; g.stroke();
      }
      photo(g,item,665,20,475,498,20,1+scale*(0.02+t*0.06));
      box(g,44,40,14,29,6,accent);
      copy(g,label(i+1)+'    '+item.role,76,32,535,46,24,ink,true);
      copy(g,item.title,44,100,577,item.body?158:330,61,ink,true);
      copy(g,item.body,45,270,578,226,29,ink);
      g.restore();
    };
    scenes.forEach((item,i)=>{ if(i!==n) drawCard(item,i); });
    drawCard(scene,n);
  }
  function diagram(g,story,scene,n,t) {
    const {scenes,copy,brand}=story;
    const chalk='#F2F5FC',lime='#D6FF73',muted='#9EAAC5';
    const count=scenes.length, left=115, right=1165;
    const step=(right-left)/Math.max(1,count-1);
    const node=i=>count===1 ? W/2 : left+i*step;
    const cursor=blend(node(Math.max(0,n-1)),node(n),ease(t,0,0.22));
    const pulse=ease(t,0.10,0.32);
    const sky=g.createRadialGradient(cursor,230,15,cursor,230,920);
    sky.addColorStop(0,'#25334A'); sky.addColorStop(1,'#0B101E');
    box(g,0,0,W,H,0,sky);
    for(let x=12;x<W;x+=32) for(let y=20;y<270;y+=32) dot(g,x,y,1.25,'#FFFFFF19');
    copy(g,brand,62,27,830,42,23,chalk,true);
    copy(g,scene.role,1030,27,180,42,22,lime,true);
    if (count>1) {
      stroke(g,[[left,163],[right,163]],'#475572',5);
      stroke(g,[[left,163],[cursor,163]],lime,5);
    }
    scenes.forEach((s,i)=>{
      const x=node(i);
      if (i===n) dot(g,x,163,42+5*Math.sin(t*6.28),lime+'22');
      dot(g,x,163,30,i===n?lime:i<n?'#829C52':'#465169');
      dot(g,x,163,26,i===n?lime:'#111929');
      copy(g,label(i+1),x-14,139,42,48,22,i===n?'#101320':chalk,true);
      copy(g,s.role,x-49,202,120,34,17,i===n?lime:muted);
    });
    dot(g,cursor,163,5,(n>0 && t<0.22)?chalk:'#00000000');
    // Keep the complete original sentence visible alongside its exact numeric excerpt.
    const numeric=scene.numeric;
    const start=cursor<640?372:891;
    stroke(g,[[cursor,247],[cursor,259],[blend(cursor,start,pulse),259],[blend(cursor,start,pulse),259+31*pulse]],lime,3);
    g.save();
    g.translate(0,(1-pulse)*14);
    box(g,60,289,1160,363,26,'#1A2334');
    copy(g,scene.title,99,313,717,115,47,chalk,true);
    copy(g,scene.body,100,430,714,195,27,'#D9E0F2');
    if (numeric) {
      box(g,857,317,328,302,22,lime);
      copy(g,numeric,882,391,279,146,81,'#12202B',true);
      stroke(g,[[883,551],[883+260*pulse,551]],'#182F31',5);
    } else photo(g,scene,857,317,328,302,22,1+0.05*t);
    g.restore();
  }
  function product(g,story,scene,n,t) {
    const {scenes,copy,brand,accent}=story;
    const ink='#162243',muted='#526182';
    const progress=(n+t)/scenes.length;
    const click=ease(t,0.11,0.19);
    const show=ease(t,0.15,0.28);
    box(g,0,0,W,H,0,'#F7F6F1');
    const y=blend(240,50,show);
    g.save(); shadow(g,0.16); box(g,116,y,1048,232,32,'#FFFFFF'); g.restore();
    dot(g,164,y+44,10,accent);
    copy(g,brand,187,y+20,629,48,20,muted,true);
    copy(g,scene.role,933,y+20,185,48,20,muted,true);
    box(g,147,y+81,986,125,22,'#F1F4FA');
    copy(g,scene.title,175,y+90,824,106,39,ink,true,Math.min(1,0.04+t/0.14));
    const sendX=1067,sendY=y+143;
    dot(g,sendX,sendY,39-5*Math.sin(click*Math.PI),'#5145CE');
    stroke(g,[[1052,sendY],[1081,sendY],[1070,sendY-11],[1081,sendY],[1070,sendY+11]],'#FFFFFF',4);
    if (click>0 && click<1) {
      g.save(); g.globalAlpha=1-click;
      g.beginPath(); g.arc(sendX,sendY,40+44*click,0,2*Math.PI);
      g.strokeStyle='#5145CE'; g.lineWidth=5; g.stroke(); g.restore();
    }
    if (show<1) {
      g.save(); g.globalAlpha=1-show;
      g.translate(blend(1233,1074,ease(t,0.01,0.14)),blend(561,sendY+6,ease(t,0.01,0.14)));
      g.beginPath(); g.moveTo(0,0); g.lineTo(8,45); g.lineTo(19,29); g.lineTo(39,27); g.closePath();
      g.fillStyle=ink; g.fill(); g.strokeStyle='#FFFFFF'; g.lineWidth=3; g.stroke();
      g.restore();
    }
    if (show>0) {
      g.save();
      g.globalAlpha=show;
      g.translate(0,(1-show)*62);
      g.save(); shadow(g); box(g,116,302,1048,322,30,'#FFFFFF'); g.restore();
      if (scene.body) {
        photo(g,scene,136,322,339,282,17,1+0.06*show);
        copy(g,scene.body,506,329,621,268,31,ink);
      } else photo(g,scene,136,322,1008,282,17,1+0.03*show);
      g.restore();
    }
    const width=882/scenes.length;
    scenes.forEach((_,i)=>{
      const x=198+i*width;
      box(g,x,661,width-8,7,3,'#FFFFFFBF');
      const amount=clamp(n+t-i);
      if(amount>0) box(g,x,661,(width-8)*amount,7,3,'#5145CE');
    });
  }
  async function motion(p,section) {
    const plan=window.ToneStory.plan(section);
    const [ink,paper,accent]=palette(p);
    const sources=new Map(section.slides.map(s=>[s.id,s]));
    const loaded=new Map();
    let end=0;
    const scenes=await Promise.all(plan.scenes.map(async item=>{
      const slide=sources.get(item.slideId);
      if (!slide?.slots?.length) throw new Error('Choose a source slide with an image for each scene.');
      // Preserve source, basis and values as one still exhibit. The old
      // foreground is kept only for Restore and must never enter the video.
      if (!slide.exhibit && !loaded.has(item.slideId)) loaded.set(item.slideId,Promise.all(slide.slots.map(loadImage)));
      const start=end;
      end+=item.seconds;
      if (slide.exhibit) {
        const pages=window.TonePlan?.paginate?.(slide)||[slide];
        // One legible page per scene. The deck retains every continuation.
        const page=pages.find(v=>v.exhibit?.focus)||pages[0];
        const still=await layout(p,section,{...page,title:item.title,body:item.body||''});
        return {...item,start,still};
      }
      const numeric=window.ToneStory.highlight(item);
      return {...item,start,numeric,images:await loaded.get(item.slideId)};
    }));
    const story={scenes,ink,paper,accent,brand:p.brand.name,copy:measureCopy(p)};
    const drawFrame=section.motion==='noir'?diagram:section.motion==='ai'?product:overview;
    const total=plan.total*1000;
    function render(ctx,elapsed) {
      const s=Math.max(0,Math.min(elapsed,total))/1000;
      const index=scenes.findLastIndex(scene=>scene.start<=s);
      const scene=scenes[index];
      ctx.save();
      try {
        if (scene.still) paint(ctx,scene.still);
        else drawFrame(ctx,story,scene,index,clamp((s-scene.start)/scene.seconds));
      }
      finally {ctx.restore();}
    }
    return {render,total};
  }
  async function frame(canvas,p,section,seconds) {
    const {render}=await motion(p,section);
    canvas.width=W; canvas.height=H;
    render(canvas.getContext('2d'),seconds*1000);
  }
  function preview(canvas,p,section,onError = console.error) {
    let stopped=false, id;
    canvas.width=W; canvas.height=H;
    const ctx=canvas.getContext('2d');
    motion(p,section).then(({render,total})=>{
      const start=performance.now();
      function tick() {
        if (stopped) return;
        try {
          render(ctx,(performance.now()-start)%total);
          id=requestAnimationFrame(tick);
        } catch (error) { onError(error); }
      }
      tick();
    }).catch(error=>{ if (!stopped) onError(error); });
    return ()=>{stopped=true;cancelAnimationFrame(id);};
  }
  // A single silent VP8 track. All WebM timecodes are milliseconds. Cues go
  // before the media so a player can seek without scanning through the file.
  const fps=24;
  function webm(samples,duration) {
    function uint(n,width=Math.max(1,Math.ceil(Math.log2(n+1)/8))) {
      const data=new Uint8Array(width);
      for(let i=width-1;i>=0;i--) {
        data[i]=n%256;
        n=Math.floor(n/256);
      }
      return data;
    }
    function element(id,...parts) {
      const payload=new Blob(parts);
      let width=1;
      while (payload.size>=2**(7*width)-1) width++;
      return new Blob([uint(id),uint(2**(7*width)+payload.size,width),payload]);
    }
    const field=(id,n,width)=>element(id,uint(n,width));
    const header=element(0x1a45dfa3,field(0x4286,1),field(0x42f7,1),field(0x42f2,4),
      field(0x42f3,8),element(0x4282,'webm'),field(0x4287,2),field(0x4285,2));
    const length=new ArrayBuffer(8);
    new DataView(length).setFloat64(0,duration);
    const info=element(0x1549a966,field(0x2ad7b1,1000000),element(0x4489,length),
      element(0x4d80,'Tone'),element(0x5741,'Tone'));
    const tracks=element(0x1654ae6b,element(0xae,
      field(0xd7,1),field(0x73c5,1),field(0x83,1),field(0x9c,0),
      element(0x86,'V_VP8'),field(0x23e383,Math.round(1e9/fps)),
      element(0xe0,field(0xb0,W),field(0xba,H))));
    const groups=[];
    let group;
    for(const {ms,key,data} of samples) {
      if(key) {
        group={start:ms,blocks:[]};
        groups.push(group);
      }
      if(!group || ms-group.start>32767) throw new Error('Missing video keyframe.');
      const delta=ms-group.start;
      // SimpleBlock header = track 1, signed 16-bit relative timestamp, flags.
      const prefix=Uint8Array.of(0x81,delta>>8,delta&255,key?0x80:0);
      group.blocks.push(element(0xa3,prefix,data));
    }
    const clusters=groups.map(g=>element(0x1f43b675,field(0xe7,g.start),...g.blocks));
    function cues(offset) {
      return element(0x1c53bb6b,...groups.map((g,i)=>{
        const point=element(0xbb,field(0xb3,g.start),
          element(0xb7,field(0xf7,1),field(0xf1,offset,4)));
        offset+=clusters[i].size;
        return point;
      }));
    }
    // A fixed four-byte CueClusterPosition makes both passes the same size.
    const index=cues(info.size+tracks.size+cues(0).size);
    const segment=element(0x18538067,info,tracks,index,...clusters);
    return new Blob([header,segment],{type:'video/webm'});
  }

  // Submit frames at explicit presentation times. Bound the encoder queue so
  // device speed affects export time only, never the animation's playback rate.
  async function encodeOffline(canvas,ctx,render,total,onProgress) {
    if (!window.VideoEncoder?.isConfigSupported || !window.VideoFrame) return null;
    const config={codec:'vp8',width:W,height:H,framerate:fps,bitrate:4000000,latencyMode:'realtime'};
    const count=Math.round(total*fps/1000);
    const samples=[];
    let encoder,failed,timer,bytes=0,hidden=false;
    function visibility() {
      if(document.hidden) {
        hidden=true;
        if(encoder && encoder.state!=='closed') encoder.close();
      }
    }
    function visible() {
      if(hidden || document.hidden) throw new Error('Export stopped because the tab was hidden. Keep it visible and retry.');
    }
    async function bounded(work) {
      try {
        return await Promise.race([work,new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(new Error('Video encoder unavailable.')),6000);
        })]);
      } finally {clearTimeout(timer);}
    }
    document.addEventListener('visibilitychange',visibility);
    try {
      visible();
      const support=await bounded(VideoEncoder.isConfigSupported(config));
      visible();
      if (!support.supported) return null;
      encoder=new VideoEncoder({
        output(chunk) {
          if(failed) return;
          bytes+=chunk.byteLength;
          if(bytes>128*1024*1024) {
            failed=new Error('Video exceeds the offline encoding limit.');
            return;
          }
          const data=new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          samples.push({ms:Math.round(chunk.timestamp/1000),key:chunk.type==='key',data});
        },
        error(error) {failed=error;}
      });
      encoder.configure(config);
      onProgress(0,'fast');
      for(let i=0;i<count;i++) {
        visible();
        if(failed) throw failed;
        render(ctx,i*1000/fps);
        const timestamp=Math.round(i*1e6/fps);
        const frame=new VideoFrame(canvas,{timestamp,duration:Math.round((i+1)*1e6/fps)-timestamp});
        try {encoder.encode(frame,{keyFrame:i%(fps*2)===0});}
        finally {frame.close();}
        if((i+1)%8===0 || i===count-1) {
          await bounded(encoder.flush());
          visible();
          if(failed) throw failed;
          onProgress((i+1)/(count+1),'fast');
        }
      }
      if(samples.length!==count || samples.some((s,i)=>s.ms!==Math.round(i*1000/fps))) {
        throw new Error('Incomplete video output.');
      }
      return webm(samples,total);
    } catch {
      visible();
      // Unsupported or interrupted encoders discard partial output. The caller
      // can still record the whole timeline using a fresh MediaRecorder.
      return null;
    } finally {
      document.removeEventListener('visibilitychange',visibility);
      if (encoder && encoder.state!=='closed') encoder.close();
    }
  }
  async function video(p,section,onProgress=()=>{}) {
    const canvas=document.createElement('canvas');
    canvas.width=W; canvas.height=H;
    const ctx=canvas.getContext('2d');
    const number=p.orders[p.order].indexOf(section.id)+1;
    const filename='section-'+label(number);
    const {render,total}=await motion(p,section);
    const encoded=await encodeOffline(canvas,ctx,render,total,onProgress);
    if(encoded) {
      onProgress(1,'fast');
      download(encoded,filename+'.webm');
      return;
    }
    const mime = window.MediaRecorder && ['video/webm;codecs=vp8','video/webm','video/mp4']
      .find(type=>MediaRecorder.isTypeSupported(type));
    if (!mime || !canvas.captureStream) throw new Error('Video export needs a browser with canvas recording. Try a recent Chrome or Edge.');
    onProgress(0,'realtime');
    render(ctx,0);
    const stream=canvas.captureStream(fps);
    try {
      const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4000000});
      const chunks=[];
      await new Promise((resolve,reject)=>{
        let id, timer, start, last=-100, finished=false;
        function cleanup() {
          finished=true;
          clearTimeout(timer);
          cancelAnimationFrame(id);
          document.removeEventListener('visibilitychange',visibility);
        }
        function visibility() {
          if (document.hidden) fail(new Error('Recording stopped because the tab was hidden. Keep it visible and retry.'));
        }
        function fail(error) {
          cleanup();
          if(recorder.state!=='inactive') recorder.stop();
          reject(error);
        }
        recorder.ondataavailable=e=>{if(e.data.size) chunks.push(e.data);};
        recorder.onerror=e=>fail(e.error || new Error('Recording interrupted.'));
        recorder.onstop=()=>{cleanup();resolve();};
        recorder.onstart=()=>{
          if(finished) return;
          clearTimeout(timer);
          start=performance.now();
          tick();
        };
        recorder.start();
        document.addEventListener('visibilitychange',visibility);
        timer=setTimeout(()=>fail(new Error('Video recording did not start. Try another browser.')),6000);
        render(ctx,0);
        visibility();
        function tick() {
          try {
            if(finished) return;
            if(document.hidden) throw new Error('Keep the studio tab visible while recording, then try again.');
            const elapsed=performance.now()-start;
            if(elapsed-last>=1000/fps || elapsed>=total) {
              render(ctx,Math.min(total,elapsed));
              stream.getVideoTracks()[0]?.requestFrame?.();
              onProgress(Math.min(1,elapsed/total),'realtime');
              last=elapsed;
            }
            if(finished) return;
            if(elapsed < total) id=requestAnimationFrame(tick);
            else timer=setTimeout(()=>{if(recorder.state!=='inactive') recorder.stop();},1000/fps);
          } catch(error) {fail(error);}
        }
      });
      if(!chunks.length) throw new Error('The browser did not produce a video.');
      download(new Blob(chunks,{type:mime}),filename+(mime.startsWith('video/webm')?'.webm':'.mp4'));
    } finally {stream.getTracks().forEach(track=>track.stop());}
  }

  // OPC uses ZIP. Store records without compression because media is already compressed.
  function archive(files) {
    const encoder=new TextEncoder();
    function record(size,fields) {
      const b=new Uint8Array(size), view=new DataView(b.buffer);
      for(const [pos,value,wide] of fields) {
        if(wide) view.setUint32(pos,value,true);
        else view.setUint16(pos,value,true);
      }
      return b;
    }
    const table = Uint32Array.from({length:256},(_,i)=>{
      let c=i;
      for(let j=0;j<8;j++) c = (c>>>1) ^ (c&1 ? 0xedb88320 : 0);
      return c;
    });
    const data=[],central=[];
    let offset=0, size=0;
    for(const [path,source] of files) {
      const name=encoder.encode(path);
      const bytes=typeof source==='string'?encoder.encode(source):source;
      let crc=0xffffffff;
      for(const b of bytes) crc=(crc>>>8)^table[(crc^b)&255];
      const fields=[[4,20],[12,33],[14,~crc,true],[18,bytes.length,true],[22,bytes.length,true],[26,name.length]];
      data.push(record(30,[[0,0x04034b50,true],...fields]),name,bytes);
      central.push(record(46,[[0,0x02014b50,true],[4,20],...fields.map(([pos,v,w])=>[pos+2,v,w]),[42,offset,true]]),name);
      offset += 30+name.length+bytes.length;
      size += 46+name.length;
    }
    const end=record(22,[[0,0x06054b50,true],[8,files.size],[10,files.size],[12,size,true],[16,offset,true]]);
    return new Blob([...data,...central,end],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
  }
  const esc = v=>String(v).replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const base='http://schemas.openxmlformats.org/';
  const rel=base+'officeDocument/2006/relationships';
  const ns=' xmlns:p="'+base+'presentationml/2006/main" xmlns:a="'+base+'drawingml/2006/main" xmlns:r="'+rel+'"';
  const emu=v=>Math.round(v*EMU_PER_PIXEL);
  const rgb=v=>v.slice(1).toUpperCase();
  function fill(v,opacity=1) {
    return '<a:solidFill><a:srgbClr val="'+rgb(v)+'"><a:alpha val="'+Math.round(opacity*100000)+'"/></a:srgbClr></a:solidFill>';
  }
  const noStroke='<a:ln><a:noFill/></a:ln>';
  function transform({x,y,w,h}) {
    return '<a:xfrm><a:off x="'+emu(x)+'" y="'+emu(y)+'"/><a:ext cx="'+emu(w)+'" cy="'+emu(h)+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
  }
  function shape(s,id,google=false) {
    const isText=s.kind==='text';
    const head='<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="'+(isText?'Text ':'Fill ')+id+'"/><p:cNvSpPr'+(isText?' txBox="1"':'')+'/><p:nvPr/></p:nvSpPr><p:spPr>'+transform(s);
    if(!isText) return head+fill(s.fill,s.alpha)+noStroke+'</p:spPr></p:sp>';
    const faces=['latin','ea','cs'].map(script=>'<a:'+script+' typeface="'+esc(s.faces?.[script] || s.family)+'"/>').join('');
    const run='<a:rPr sz="'+Math.round(s.size*75)+'" b="'+(s.bold?1:0)+'">'+fill(s.fill,s.alpha)+faces+'</a:rPr>';
    // Google interprets point leading as a percentage of normal line height.
    const spacing=(google?'<a:lnSpc><a:spcPct val="100000"/></a:lnSpc>':
      '<a:lnSpc><a:spcPts val="'+Math.round(s.size*75*1.22)+'"/></a:lnSpc>')+
      '<a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft>';
    const lines=s.lines.map(line=>{
      const rtl=/^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(line)?' rtl="1"':'';
      return '<a:p><a:pPr algn="'+(s.align||'l')+'"'+rtl+'>'+spacing+'<a:buNone/></a:pPr><a:r>'+run+'<a:t>'+esc(line)+'</a:t></a:r></a:p>';
    }).join('');
    return head+'<a:noFill/>'+noStroke+'</p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" rIns="0" tIns="0" bIns="0" anchor="'+(s.middle?'ctr':'t')+'"><a:noAutofit/></a:bodyPr><a:lstStyle/>'+lines+'</p:txBody></p:sp>';
  }
  function picture(s,id,rId) {
    return '<p:pic><p:nvPicPr><p:cNvPr id="'+id+'" name="Image '+id+'"'+(s.alt?' descr="'+esc(s.alt)+'"':'')+'/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId'+rId+'"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>'+transform(s)+noStroke+'</p:spPr></p:pic>';
  }
  // Office crop instructions retain the source image. Encode just the visible
  // rectangle or, for Safe Share, the same composed pixels used in the preview.
  async function renderPicture(item) {
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(item.w*(item.chart?2:1));
    canvas.height=Math.round(item.h*(item.chart?2:1));
    const ctx=canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot render the slide image. Try a smaller deck.');
    if (item.scene) paint(ctx,item.scene);
    else {
      // Use the original (fractional) slot aspect ratio for the crop.
      ctx.scale(canvas.width/item.w,canvas.height/item.h);
      paintImage(ctx,{...item,x:0,y:0});
    }
    const type=(item.scene||item.chart)?'image/png':'image/jpeg';
    const blob=await new Promise(done=>canvas.toBlob(done,type,0.94));
    canvas.width=canvas.height=0;
    if (!blob || !blob.size || blob.type!==type) throw new Error('Slide image conversion failed. No deck was saved.');
    return blob;
  }
  function theme(p,template) {
    const [ink,paper,accent]=palette(p);
    const keys=['dk1','lt1','dk2','lt2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'];
    const values=[ink,paper,'#151515','#FAFAFA',accent,ink,'#424242','#696969','#949494','#D5D5D5',ink,ink];
    const colors=keys.map((k,i)=>'<a:'+k+'><a:srgbClr val="'+rgb(template?.extraColors[k] || values[i])+'"/></a:'+k+'>').join('');
    const scripts=template?.fonts || [];
    const fonts=['majorFont','minorFont'].map((k,i)=>{
      const role=i?'paragraph':'heading';
      const defaults=['ea','cs'].map(s=>'<a:'+s+' typeface="'+esc(scripts.find(f=>f.script===s)?.[role] || '')+'"/>').join('');
      const extras=scripts.filter(f=>f.script.length===4 && f[role]).map(f=>
        '<a:font script="'+f.script+'" typeface="'+esc(f[role])+'"/>').join('');
      return '<a:'+k+'><a:latin typeface="'+esc(face(p,!i))+'"/>'+defaults+extras+'</a:'+k+'>';
    }).join('');
    const solid='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    const strokes=[9525,19050,28575].map(w=>'<a:ln w="'+w+'">'+solid+'<a:prstDash val="solid"/></a:ln>').join('');
    return '<a:theme'+ns+' name="Tone"><a:themeElements><a:clrScheme name="Brand">'+colors+'</a:clrScheme><a:fontScheme name="Brand">'+fonts+'</a:fontScheme><a:fmtScheme name="Tone"><a:fillStyleLst>'+solid.repeat(3)+'</a:fillStyleLst><a:lnStyleLst>'+strokes+'</a:lnStyleLst><a:effectStyleLst>'+'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+solid.repeat(3)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
  }

  // Preserve the current composition on a blank layout. Additional layouts
  // appear in PowerPoint's New Slide menu for native authoring. Rebuild them
  // from approved types and coordinates, never from XML in the source file.
  function layoutShapes(boxes) {
    return boxes.map(({type,x,y,w,h},i)=>{
      const frame={x:x*W/100000,y:y*H/100000,w:w*W/100000,h:h*H/100000};
      const heading=type==='title'||type==='ctrTitle', role=heading?'mj':'mn';
      const font='<a:latin typeface="+'+role+'-lt"/><a:ea typeface="+'+role+'-ea"/><a:cs typeface="+'+role+'-cs"/>';
      return '<p:sp><p:nvSpPr><p:cNvPr id="'+(i+2)+'" name="Placeholder '+(i+1)+'"/>'+
        '<p:cNvSpPr/><p:nvPr><p:ph type="'+type+'" idx="'+i+'"/></p:nvPr></p:nvSpPr>'+
        '<p:spPr>'+transform(frame)+'</p:spPr><p:txBody><a:bodyPr/><a:lstStyle><a:lvl1pPr>'+
        '<a:defRPr sz="'+(heading?3400:2000)+'">'+font+'</a:defRPr></a:lvl1pPr></a:lstStyle><a:p/></p:txBody></p:sp>';
    }).join('');
  }
  async function buildDeck(p,mode,current,shapeCopy=false) {
    const flat=mode==='safe',editable=mode==='editable'||(shapeCopy===true && (mode==='google'||mode==='portable'));
    const files=new Map();
    let types='<Types xmlns="'+base+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>';
    const part=(path,type,content)=>{
      types+='<Override PartName="/ppt/'+path+'.xml" ContentType="application/vnd.openxmlformats-officedocument.'+(type==='theme'?'':'presentationml.')+type+'+xml"/>';
      files.set('ppt/'+path+'.xml',xml+content);
    };
    function relationships(path,items) {
      const links=items.map(([type,dst],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+dst+'"/>').join('');
      files.set(path+'.rels',xml+'<Relationships xmlns="'+base+'package/2006/relationships">'+links+'</Relationships>');
    }
    const tree=(shapes='',name='')=>'<p:cSld'+(name?' name="'+esc(name)+'"':'')+'><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>'+shapes+'</p:spTree></p:cSld>';
    const mapping='<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
    relationships('_rels/',[['officeDocument','ppt/presentation.xml']]);
    // Keep unused layouts, extra template colours and script fonts out of portable files.
    const template=mode==='editable' && p.brand.template?window.ToneTheme.validate(p.brand.template):null;
    const masterRels=[];
    const layoutIds=[[],...(template?.layouts || [])].map((boxes,i)=>{
      const file='slideLayout'+(i+1), type=i?'cust':'blank';
      masterRels.push(['slideLayout','../slideLayouts/'+file+'.xml']);
      relationships('ppt/slideLayouts/_rels/'+file+'.xml',[['slideMaster','../slideMasters/slideMaster1.xml']]);
      part('slideLayouts/'+file,'slideLayout','<p:sldLayout'+ns+' type="'+type+'" preserve="1">'+
        tree(layoutShapes(boxes),i?'Template layout '+i:'')+mapping+'</p:sldLayout>');
      return '<p:sldLayoutId id="'+(2147483649+i)+'" r:id="rId'+(i+1)+'"/>';
    }).join('');
    relationships('ppt/slideMasters/_rels/slideMaster1.xml',[...masterRels,['theme','../theme/theme1.xml']]);
    part('theme/theme1','theme',theme(flat?{brand:{colors:[]}}:p,template));
    part('slideMasters/slideMaster1','slideMaster','<p:sldMaster'+ns+'>'+tree()+'<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst>'+layoutIds+'</p:sldLayoutIdLst></p:sldMaster>');
    const deckRels=[['slideMaster','slideMasters/slideMaster1.xml']];
    let ids='', n=0, media=0, mediaBytes=0;
    for (const key of p.orders[p.order]) {
      const section=p.sections.find(s=>s.id===key);
      for (const slide of section.slides) {
        if (current && !current()) return false;
        const scene=await layout(p,section,slide,editable);
        const refs=[['slideLayout','../slideLayouts/slideLayout1.xml']];
        const items=flat?[{kind:'image',x:0,y:0,w:W,h:H,scene}]:scene;
        let shapes='',lastId=1;
        const nextId=()=>++lastId;
        for (const s of items) {
          if (s.kind!=='image') { shapes+=shape(s,nextId(),mode==='google'); continue; }
          if (editable && s.chart) {
            const faces=mark=>window.ToneTheme?.faces(p.brand,mark.bold,mark.lines.join(' '),mark.family);
            shapes+=window.ToneEditable.group(s,nextId,{emu,esc,shape,fill,faces,canva:mode==='portable'});
            continue;
          }
          const blob=await renderPicture(s);
          mediaBytes+=blob.size;
          if (mediaBytes>80*1024*1024) throw new Error('Slide images exceed 80 MiB. Split the deck into smaller presentations.');
          const ext=(flat||s.chart)?'png':'jpg';
          const name='media/image'+(++media)+'.'+ext;
          files.set('ppt/'+name,new Uint8Array(await blob.arrayBuffer()));
          refs.push(['image','../'+name]);
          shapes+=picture(s,nextId(),refs.length);
        }
        const name='slide'+(++n);
        relationships('ppt/slides/_rels/'+name+'.xml',refs);
        part('slides/'+name,'slide','<p:sld'+ns+'>'+tree(shapes)+mapping+'</p:sld>');
        deckRels.push(['slide','slides/'+name+'.xml']);
        ids+='<p:sldId id="'+(255+n)+'" r:id="rId'+deckRels.length+'"/>';
      }
    }
    if (!n) throw new Error('Add a section before exporting slides.');
    relationships('ppt/_rels/presentation.xml',deckRels);
    part('presentation','presentation.main','<p:presentation'+ns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+ids+'</p:sldIdLst><p:sldSz cx="'+emu(W)+'" cy="'+emu(H)+'"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
    files.set('[Content_Types].xml',xml+types+'</Types>');
    if (current && !current()) return false;
    download(archive(files),flat?'presentation-safe-share.pptx':'presentation.pptx');
    return true;
  }
  const pptx=(p,current)=>buildDeck(p,'editable',current);
  const portablePptx=(p,current,target,shapeCopy=false)=>buildDeck(p,target==='slides'?'google':'portable',current,shapeCopy);
  const safePptx=(p,current)=>buildDeck(p,'safe',current);
  window.ToneExport = {draw,preview,video,frame,pptx,portablePptx,safePptx,layout,regions,paintImage,cover,download,width:W,height:H};
})();
