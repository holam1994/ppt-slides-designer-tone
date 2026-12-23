// Slide composition, editable PowerPoint export and offline motion previews.
(() => {
  'use strict';
  const W = 1280, H = 720;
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
  function face(p,bold) {
    const name=bold ? p.brand.heading : p.brand.paragraph;
    return name && /^[\p{L}\p{N} .-]{1,45}$/u.test(name) ? name : 'Arial';
  }
  const font = (size, bold, family='Arial') => (bold ? 'bold ' : '') + size + 'px "'+family+'", sans-serif';
  function linesFor(ctx, text, width) {
    const lines = [];
    for (const para of String(text || '').split(/\r?\n/)) {
      let line = '';
      for (const part of para.match(/\s+|[\u3000-\u9fff]|[^\s\u3000-\u9fff]+/gu) || []) {
        if (ctx.measureText(line + part).width > width) {
          if (line) lines.push(line.trimEnd());
          line = '';
        }
        if (!line && !part.trim()) continue;
        if (ctx.measureText(part).width > width) {
          for (const c of part) {
            if (ctx.measureText(line+c).width > width) { lines.push(line); line = ''; }
            line += c;
          }
        } else line += part;
      }
      lines.push(line.trimEnd());
    }
    return lines;
  }
  function fit(ctx,text,w,h,max,bold,family) {
    for (let size=max; size>=10; size--) {
      ctx.font = font(size,bold,family);
      const lines = linesFor(ctx,text,w * 0.97);
      if (lines.length * size * 1.22 <= h) return {lines,size};
    }
    throw new Error('Too much text for this slide. Shorten it or split it in two.');
  }
  // Use one geometry model so carousel targets, thumbnails and editable shapes line up.
  async function layout(p,section,slide) {
    const [ink,paper,accent] = palette(p);
    const images = await Promise.all(slide.slots.map(loadImage));
    const opener = section.slides[0].id === slide.id;
    const count = label(p.orders[p.order].indexOf(section.id)+1);
    const scene = [];
    const ctx = document.createElement('canvas').getContext('2d');
    const rect = (x,y,w,h,fill,alpha=1) => scene.push({kind:'rect',x,y,w,h,fill,alpha});
    const text = (value,x,y,w,h,max,fill,bold=false,anchor='top') => {
      if (!value) return;
      const family = face(p,bold);
      const {size,lines} = fit(ctx,value,w,h,max,bold,family);
      const block = lines.length*size*1.22;
      const top = y + (anchor==='bottom' ? h-block : 0);
      scene.push({kind:'text',x,y:top,w,h:block,lines,size,bold,fill,family});
      return top + block;
    };
    rect(0,0,W,H,paper);
    images.forEach((img,i) => {
      const x = opener ? 0 : W*0.52, h = H/images.length;
      scene.push({kind:'image',img,x,y:i*h,w:W-x,h});
    });
    if (opener) {
      rect(0,0,W,H,'#000000',0.51);
      text(p.brand.name,68,52,1090,58,25,'#FFFFFF',true);
      text(count,1150,48,96,60,30,'#FFFFFF',true);
      text(slide.title,64,138,1120,slide.body ? 320 : 506,89,'#FFFFFF',true,'bottom');
      text(slide.body,68,490,1050,168,32,'#FFFFFF');
    } else {
      rect(57,54,18,18,accent);
      text(count + '   /   ' + section.title,89,49,522,72,19,ink,true);
      const end = text(slide.title,54,155,560,210,55,ink,true);
      text(slide.body,57,end+25,550,591-end,29,ink);
      text(p.brand.name,57,645,472,53,18,ink,true);
      text(label(section.slides.findIndex(s=>s.id===slide.id)+1),568,645,65,45,18,ink);
    }
    return scene;
  }
  function paint(ctx,scene) {
    for (const item of scene) {
      const {kind,x,y,w,h,img,fill,alpha,lines,size,bold} = item;
      if (kind === 'image') { cover(ctx,img,x,y,w,h); continue; }
      ctx.fillStyle = fill;
      if (kind === 'rect') {
        ctx.globalAlpha = alpha; ctx.fillRect(x,y,w,h); ctx.globalAlpha = 1;
      } else {
        ctx.font = font(size,bold,item.family);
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
      const family=face(p,bold);
      if (!cache.has(key)) {
        const fitted=fit(g,value.replace(/\s+/gu,' '),w,h,size,bold,family);
        const rows=fitted.lines.map(line=>Array.from(line));
        cache.set(key,{rows,size:fitted.size,count:rows.reduce((n,row)=>n+row.length,0)});
      }
      const entry=cache.get(key);
      g.font=font(entry.size,bold,family);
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
    const gradient=g.createLinearGradient(0,0,W,H);
    gradient.addColorStop(0,'#D7D9FF'); gradient.addColorStop(0.55,'#FDE8FC'); gradient.addColorStop(1,'#BBF4EB');
    box(g,0,0,W,H,0,gradient);
    dot(g,160+50*progress,95,310,'#FFFFFF55');
    dot(g,1150-170*progress,650,440,accent+'25');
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
      if (!loaded.has(item.slideId)) loaded.set(item.slideId,Promise.all(slide.slots.map(loadImage)));
      const start=end;
      end+=item.seconds;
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
      try { drawFrame(ctx,story,scene,index,clamp((s-scene.start)/scene.seconds)); }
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
  const emu=v=>Math.round(v*9525);
  const rgb=v=>v.slice(1).toUpperCase();
  function fill(v,opacity=1) {
    return '<a:solidFill><a:srgbClr val="'+rgb(v)+'"><a:alpha val="'+Math.round(opacity*100000)+'"/></a:srgbClr></a:solidFill>';
  }
  const noStroke='<a:ln><a:noFill/></a:ln>';
  function transform({x,y,w,h}) {
    return '<a:xfrm><a:off x="'+emu(x)+'" y="'+emu(y)+'"/><a:ext cx="'+emu(w)+'" cy="'+emu(h)+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
  }
  function shape(s,id) {
    const isText=s.kind==='text';
    const head='<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="'+(isText?'Text ':'Fill ')+id+'"/><p:cNvSpPr'+(isText?' txBox="1"':'')+'/><p:nvPr/></p:nvSpPr><p:spPr>'+transform(s);
    if(!isText) return head+fill(s.fill,s.alpha)+noStroke+'</p:spPr></p:sp>';
    const run='<a:rPr sz="'+(s.size*75)+'" b="'+(s.bold?1:0)+'">'+fill(s.fill)+'<a:latin typeface="'+esc(s.family)+'"/></a:rPr>';
    const lines=s.lines.map(line=>'<a:p><a:pPr algn="l"><a:lnSpc><a:spcPts val="'+Math.round(s.size*75*1.22)+'"/></a:lnSpc><a:buNone/></a:pPr><a:r>'+run+'<a:t>'+esc(line)+'</a:t></a:r></a:p>').join('');
    return head+'<a:noFill/>'+noStroke+'</p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" rIns="0" tIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>'+lines+'</p:txBody></p:sp>';
  }
  function picture(s,id,rId) {
    const aspect=s.img.naturalWidth/s.img.naturalHeight, target=s.w/s.h;
    const x=Math.max(0,Math.round(50000*(1-target/aspect)));
    const y=Math.max(0,Math.round(50000*(1-aspect/target)));
    return '<p:pic><p:nvPicPr><p:cNvPr id="'+id+'" name="Image '+id+'"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId'+rId+'"/><a:srcRect l="'+x+'" r="'+x+'" t="'+y+'" b="'+y+'"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>'+transform(s)+noStroke+'</p:spPr></p:pic>';
  }
  function theme(p) {
    const [ink,paper,accent]=palette(p);
    const keys=['dk1','lt1','dk2','lt2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'];
    const values=[ink,paper,'#151515','#FAFAFA',accent,...[3,4,5].map(i=>color(p.brand.colors[i],ink)),paper,ink,'#2564B9','#794090'];
    const colors=keys.map((k,i)=>'<a:'+k+'><a:srgbClr val="'+rgb(values[i])+'"/></a:'+k+'>').join('');
    const fonts=['majorFont','minorFont'].map((k,i)=>'<a:'+k+'><a:latin typeface="'+esc(face(p,!i))+'"/><a:ea typeface=""/><a:cs typeface=""/></a:'+k+'>').join('');
    const solid='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    const strokes=[9525,19050,28575].map(w=>'<a:ln w="'+w+'">'+solid+'<a:prstDash val="solid"/></a:ln>').join('');
    return '<a:theme'+ns+' name="Tone"><a:themeElements><a:clrScheme name="Brand">'+colors+'</a:clrScheme><a:fontScheme name="Brand">'+fonts+'</a:fontScheme><a:fmtScheme name="Tone"><a:fillStyleLst>'+solid.repeat(3)+'</a:fillStyleLst><a:lnStyleLst>'+strokes+'</a:lnStyleLst><a:effectStyleLst>'+'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+solid.repeat(3)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
  }

  async function pptx(p) {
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
    const tree=(shapes='')=>'<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>'+shapes+'</p:spTree></p:cSld>';
    const mapping='<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
    relationships('_rels/',[['officeDocument','ppt/presentation.xml']]);
    relationships('ppt/slideMasters/_rels/slideMaster1.xml',[['slideLayout','../slideLayouts/slideLayout1.xml'],['theme','../theme/theme1.xml']]);
    relationships('ppt/slideLayouts/_rels/slideLayout1.xml',[['slideMaster','../slideMasters/slideMaster1.xml']]);
    part('theme/theme1','theme',theme(p));
    part('slideMasters/slideMaster1','slideMaster','<p:sldMaster'+ns+'>'+tree()+'<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>');
    part('slideLayouts/slideLayout1','slideLayout','<p:sldLayout'+ns+' type="blank" preserve="1">'+tree()+mapping+'</p:sldLayout>');
    const deckRels=[['slideMaster','slideMasters/slideMaster1.xml']];
    let ids='', n=0, media=0;
    for (const key of p.orders[p.order]) {
      const section=p.sections.find(s=>s.id===key);
      for (const slide of section.slides) {
        const scene=await layout(p,section,slide);
        const refs=[['slideLayout','../slideLayouts/slideLayout1.xml']];
        const shapes=scene.map((s,i)=>{
          if (s.kind!=='image') return shape(s,i+2);
          const data=s.img.src;
          const ext=data.startsWith('data:image/png;')?'png':'jpg';
          const name='media/image'+(++media)+'.'+ext;
          files.set('ppt/'+name,Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0)));
          refs.push(['image','../'+name]);
          return picture(s,i+2,refs.length);
        }).join('');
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
    download(archive(files),'presentation.pptx');
  }
  window.ToneExport = {draw,preview,video,frame,pptx,layout,cover,download,width:W,height:H};
})();
