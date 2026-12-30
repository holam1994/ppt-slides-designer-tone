// Build a text download locally. Only the user can paste and run it in Google Slides.
(() => {
  'use strict';
  const output = window.ToneExport;
  const sizeLimit = 2 * 1024 * 1024;

  // Only the selected foreground leaves Studio. In particular, an exhibit
  // replaces its source picture, including any upload or alternate choices.
  function foreground(slide) {
    const slots=slide.slots.map((picture,i)=>slide.exhibit && i===(slide.exhibit.slot??0)
      ? {} : {selected:0,options:[{src:window.Tone.active(picture)}]});
    if (!slide.exhibit) return {slots};
    const {kind,title,unit,source,basis,rows,focus,annotation,slot,page,pages,peak}=slide.exhibit;
    const exhibit={kind,title,unit,source,basis,rows:rows.map(({label,value})=>({label,value:Array.isArray(value)?[...value]:value}))};
    if (slot!==undefined) exhibit.slot=slot;
    if (pages) Object.assign(exhibit,{page,pages,peak});
    if (kind!=='steps') {
      if (focus && rows.some(row=>row.label===focus)) exhibit.focus=focus;
      if (annotation) exhibit.annotation=annotation;
    }
    return {slots,exhibit};
  }

  // Capture the visible selection before asynchronous image decoding starts.
  function snapshot(p) {
    const {name,colors,heading,paragraph} = p.brand;
    const sections = p.sections.map(section => ({
      id:section.id, title:section.title,
      slides:(window.TonePlan ? window.TonePlan.frames(section).map(window.TonePlan.view) : section.slides).map(slide => ({
        id:slide.id, title:slide.title, body:slide.body, layout:slide.layout, folio:slide.folio,
        ...(slide.id===section.slides[0].id?{}:{
          background:{selected:0,options:[{src:window.Tone.active(window.Tone.background(section,slide))}]}
        }),
        ...foreground(slide)
      }))
    }));
    const template=p.brand.template ? {template:window.ToneTheme.validate(p.brand.template)} : {};
    return {brand:{name,colors:[...colors],heading,paragraph,...template},sections,orders:p.orders.map(ids=>[...ids]),order:p.order};
  }

  function element(item) {
    const {kind,x,y,w,h,fill,alpha,lines,family,bold,size} = item;
    const frame = {kind,x,y,w,h};
    if (kind==='rect') return {...frame,fill,alpha};
    if (kind==='text') return {...frame,fill,text:lines.join('\n'),family,bold,size};
    // Encode only the visible pixels. Never include the source or another candidate.
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w);
    canvas.height = Math.round(h);
    output.paintImage(canvas.getContext('2d'),{...item,x:0,y:0});
    const jpeg = canvas.toDataURL('image/jpeg',item.backdrop?0.74:0.87);
    if (!jpeg.startsWith('data:image/jpeg;base64,')) throw new Error('Image conversion failed. Try the PPTX download.');
    return {...frame,jpeg:jpeg.split(',')[1].match(/.{1,4096}/g)};
  }

  // This fixed function is emitted as source, never run by Studio.
  function appendToneSlides() {
    const presentation = SlidesApp.getActivePresentation();
    if (!presentation) throw new Error('Open Apps Script from your presentation.');
    const {width,height,pages} = toneSlideData_();
    const scale = presentation.getPageWidth()/width;
    if (Math.abs(presentation.getPageHeight()-height*scale)>0.5) {
      throw new Error('Choose a widescreen 16:9 presentation before running.');
    }
    for (const page of pages) {
      const slide = presentation.appendSlide();
      for (const item of page) {
        const x = item.x*scale, y = item.y*scale, w = item.w*scale, h = item.h*scale;
        if (item.kind==='image') {
          const bytes = Utilities.base64Decode(item.jpeg.join(''));
          slide.insertImage(Utilities.newBlob(bytes,'image/jpeg','picture.jpg'),x,y,w,h);
        } else if (item.kind==='rect') {
          const shape = slide.insertShape(SlidesApp.ShapeType.RECTANGLE,x,y,w,h);
          shape.getFill().setSolidFill(item.fill,item.alpha);
          shape.getBorder().setTransparent();
        } else if (item.text) {
          // Approximate the Slides editor's internal text margins in points.
          const box = slide.insertTextBox(item.text,x-7.2,y-3.6,w+14.4,h+7.2);
          box.setContentAlignment(SlidesApp.ContentAlignment.TOP);
          const text = box.getText();
          text.getTextStyle().setFontFamily(item.family).setFontSize(item.size*scale)
            .setBold(item.bold).setForegroundColor(item.fill);
          text.getParagraphStyle().setSpaceAbove(0).setSpaceBelow(0).setLineSpacing(100);
        }
      }
    }
  }

  async function download(p,index) {
    const pages = p.orders[p.order].flatMap(id => {
      const section = p.sections.find(s => s.id===id);
      return section.slides.map(slide => ({section,slide}));
    });
    if (!pages.length || (index!==undefined && !pages[index])) throw new Error('Choose a slide to export.');
    const selection = index===undefined ? pages : [pages[index]];
    const {width,height} = output;
    const source = [
      '/** @OnlyCurrentDoc */\n',
      '// Private slide data below. Run once in a new 16:9 Google presentation. Each run appends slides.\n',
      appendToneSlides.toString(),
      '\n\nfunction toneSlideData_() {\n  return {width:'+width+',height:'+height+',pages:[\n'
    ];
    const tail = '\n  ]};\n}\n';
    let length = source.join('').length + tail.length;
    for (const {section,slide} of selection) {
      const scene = await output.layout(p,section,slide);
      // All variable content is JSON data. Escape scope annotations, code-like
      // method names and non-ASCII characters, including line separators.
      const data = JSON.stringify(scene.map(element),null,2)
        .replace(/[<>@\u007f-\uffff]|\.(?=[a-z_])/gi,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
      length += data.length+2;
      if (length>sizeLimit) throw new Error('The script exceeds 2 MiB. Download the PPTX or try a single slide.');
      source.push(data,',\n');
    }
    source.push(tail);
    output.download(new Blob(source,{type:'text/plain;charset=utf-8'}),
      index===undefined ? 'tone-slides.txt' : 'tone-slide-'+(index+1)+'.txt');
  }
  window.ToneSlides = {snapshot,download};
})();
