/* Runs inside the private offline reader frame. Keep source bytes and OCR memory out of Studio. */
(() => {
  'use strict';
  const limit = 8, MiB = 1024 * 1024;
  class Stop extends Error {}
  function ensure(ok, reason) {
    if (!ok) throw new Stop(reason || 'This document could not be read safely. Paste a checked excerpt.');
  }
  function bytes(text) { return Uint8Array.from(atob(text), c=>c.charCodeAt(0)); }
  class LocalAssets {
    constructor() { this.fetch = this.lookup; }
    async lookup({kind,filename}) {
      ensure(['cMapUrl','standardFontDataUrl'].includes(kind) && Object.hasOwn(readerAssets,filename));
      return bytes(readerAssets[filename]);
    }
  }

  // This function is serialized with the pinned local recognition engine into an ephemeral worker.
  function recognizePages() {
    let core,api;
    self.onmessage = async ({data})=>{
      try {
        if (data.languages) {
          core = await TesseractCore({wasmBinary:data.binary,print(){},printErr(){}});
          for (const [code,file] of Object.entries(data.languages))
            core.FS.writeFile('/'+code+'.traineddata',file);
          api = new core.TessBaseAPI();
          if (api.Init('/',Object.keys(data.languages).join('+'),1)!==0) throw new Error();
          api.SetPageSegMode(6);
          self.postMessage({ready:true});
          return;
        }
        const {pixels,w,h}=data;
        const ptr=core._malloc(pixels.length);
        if (!ptr) throw new Error();
        try {
          core.HEAPU8.set(pixels,ptr);
          api.SetImage(ptr,w,h,1,w);
          if (api.Recognize(0)!==0) throw new Error();
          self.postMessage({text:api.GetUTF8Text(),confidence:api.MeanTextConf()});
        } finally {
          api.Clear();
          core._free(ptr);
        }
      } catch { self.postMessage({error:true}); }
    };
  }
  let worker;
  async function recognize(canvas,lang) {
    const invoke=(data,transfer=[])=>new Promise((resolve,reject)=>{
      const fail=()=>reject(new Stop('Could not read this scan. Use a clearer page or paste text instead.'));
      worker.onerror=fail;
      worker.onmessage=e=>e.data.error ? fail() : resolve(e.data);
      worker.postMessage(data,transfer);
    });
    if (!worker) {
      const url=URL.createObjectURL(new Blob([readerCore,'\n;(',recognizePages.toString(),')()'],{type:'text/javascript'}));
      try { worker = new Worker(url); }
      finally { URL.revokeObjectURL(url); }
      const languages = {};
      if (lang!=='eng') languages[lang]=bytes(readerLanguages[lang]);
      languages.eng=bytes(readerLanguages.eng);
      await invoke({languages,binary:bytes(readerBinary)});
    }
    const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d',{willReadFrequently:true});
    const rgba=ctx.getImageData(0,0,w,h).data, pixels=new Uint8Array(w*h);
    for (let i=0,j=0;i<pixels.length;i++,j+=4) pixels[i]=(77*rgba[j]+150*rgba[j+1]+29*rgba[j+2])>>8;
    return invoke({w,h,pixels},[pixels.buffer]);
  }

  function dimensions(raw,ext) {
    const view=new DataView(raw.buffer,raw.byteOffset,raw.length);
    if (ext==='png') {
      ensure(view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a && view.getUint32(12)===0x49484452);
      return [view.getUint32(16),view.getUint32(20)];
    }
    ensure(view.getUint16(0)===0xffd8);
    for(let p=2;p+9<raw.length;){
      ensure(raw[p++]===255);
      while(raw[p]===255)p++;
      const tag=raw[p++],size=view.getUint16(p);
      ensure(size>=2 && p+size<=raw.length && tag!==218);
      if ([192,193,194].includes(tag) && size>=8) return [view.getUint16(p+5),view.getUint16(p+3)];
      p+=size;
    }
    throw new Stop('Use a standard JPEG or PNG image.');
  }
  const scaleFor=(w,h)=>Math.min(3,2400/Math.max(w,h),Math.sqrt(4000000/(w*h)));
  function surface(w,h){
    const canvas=document.createElement('canvas');
    ensure(w>=1 && h>=1 && w*h<=4100000 && w<=2410 && h<=2410);
    canvas.width=Math.ceil(w);
    canvas.height=Math.ceil(h);
    return canvas;
  }
  async function image(raw,ext){
    const [w,h]=dimensions(raw,ext);
    ensure(w>0 && h>0 && w*h<=20000000 && Math.max(w,h)<=10000,'Use an image up to 20 megapixels.');
    const bitmap=await createImageBitmap(new Blob([raw],{type:ext==='png'?'image/png':'image/jpeg'}));
    const scale=Math.min(Math.max(bitmap.width,bitmap.height)<1000?2:1,scaleFor(bitmap.width,bitmap.height));
    const canvas=surface(bitmap.width*scale,bitmap.height*scale);
    const context=canvas.getContext('2d',{willReadFrequently:true});
    context.fillStyle='white';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    return {canvas,embedded:''};
  }
  async function render(doc,n){
    const page=await doc.getPage(n);
    try {
      const base=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:scaleFor(base.width,base.height)});
      const canvas=surface(viewport.width,viewport.height);
      const canvasContext=canvas.getContext('2d',{willReadFrequently:true});
      await page.render({canvas,canvasContext,viewport,background:'white',
        annotationMode:pdfjsLib.AnnotationMode.ENABLE}).promise;
      const content=await page.getTextContent();
      const lines=[];
      for (const item of content.items) {
        if(typeof item.str!=='string') continue;
        lines.push(item.str+(item.hasEOL?'\n':''));
      }
      return {canvas,embedded:lines.join('').trim()};
    } finally { page.cleanup(); }
  }
  let doc=null,raw,ext;
  async function open(data){
    raw=new Uint8Array(data.buffer);
    ext=data.ext;
    ensure(['pdf','jpg','jpeg','png'].includes(ext) && raw.length>0 && raw.length<=20*MiB);
    if(ext!=='pdf'){dimensions(raw,ext);return 1;}
    ensure(String.fromCharCode(...raw.subarray(0,5))==='%PDF-');
    const task=pdfjsLib.getDocument({data:raw,BinaryDataFactory:LocalAssets,useWorkerFetch:false,
      isEvalSupported:false,disableWorkerRendering:true,disableFontFace:true,useSystemFonts:false,
      useWasm:false,enableXfa:false,stopAtErrors:true,disableStream:true,disableAutoFetch:true,
      disableRange:true,maxImageSize:20000000,canvasMaxAreaInBytes:24000000,
      isImageDecoderSupported:false,verbosity:0});
    doc=await task.promise;
    ensure(doc.numPages>0 && doc.numPages<=500,'Choose a PDF with 1 to 500 pages.');
    const [permissions,layers,fields,actions]=await Promise.all([
      doc.getPermissions(),doc.getOptionalContentConfig(),doc.getFieldObjects(),doc.hasJSActions()]);
    ensure(!permissions && !layers.getOrder()?.length && !Array.from(layers).length && !fields && !actions,
      'Protected, layered or interactive PDF. Copy a reviewed excerpt from a safe version instead.');
    return doc.numPages;
  }
  async function processPages(port,{start,end,language}) {
    ensure(Number.isInteger(start)&&Number.isInteger(end)&&start>=1&&end>=start&&end<=(doc?.numPages||1)
      &&end-start<limit && Object.hasOwn(readerLanguages,language));
    // Refuse pending redactions anywhere in the requested range before emitting text.
    if (doc) for(let n=start;n<=end;n++){
      const page=await doc.getPage(n);
      const marks=await page.getAnnotations({intent:'any'});
      ensure(!marks.some(x=>x.subtype==='Redact'||x.annotationType===pdfjsLib.AnnotationType.REDACT),
        'This PDF contains pending redactions. Use a properly redacted copy.');
    }
    for(let n=start;n<=end;n++){
      port.postMessage({type:'progress',page:n});
      const {canvas,embedded}=doc?await render(doc,n):await image(raw,ext);
      const scan=await recognize(canvas,language);
      // Visible pixels are authoritative. Never forward an unmatched hidden PDF text layer.
      const normalized=s=>s.trim().replace(/\s+/gu,' ');
      const matches=!!embedded && normalized(embedded)===normalized(scan.text);
      const text=(matches ? embedded : scan.text).trim();
      ensure(text.length<=60000,'This page contains too much text. Paste the relevant paragraphs instead.');
      const preview=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.84));
      ensure(preview && preview.size<=4*MiB);
      const buffer=await preview.arrayBuffer();
      canvas.width=canvas.height=1;
      port.postMessage({type:'page',page:n,text,verifiedLayer:matches,confidence:scan.confidence,buffer},[buffer]);
    }
    port.postMessage({type:'complete'});
  }
  let connected=false;
  window.addEventListener('message',e=>{
    if(connected||e.source!==parent||e.data!=='tone-reader-v1'||e.ports.length!==1)return;
    connected=true;
    const port=e.ports[0];
    let phase='start';
    port.onmessage=async ({data})=>{
      try {
        if(phase==='start'&&data.type==='open'){
          phase='opening';
          const count=await open(data);
          phase='ready';
          port.postMessage({type:'ready',count});
        }else if(phase==='ready'&&data.type==='read'){
          phase='reading';
          await processPages(port,data);
          phase='done';
        }else throw new Stop();
      } catch (err) {
        phase='done';
        port.postMessage({type:'failed',message:err instanceof Stop ? err.message :
          'Could not read this file. Use an unprotected document or paste a checked excerpt.'});
      } finally {
        if(phase==='done'){ worker?.terminate(); doc?.loadingTask.destroy(); raw=null; }
      }
    };
    port.postMessage({type:'connected'});
  });
})();
