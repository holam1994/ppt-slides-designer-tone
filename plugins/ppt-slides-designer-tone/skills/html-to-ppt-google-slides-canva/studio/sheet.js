(() => {
  'use strict';
  function render(container, p) {
    const b=p.brand, [ink,paper,accent]=b.colors;
    container.replaceChildren();
    const add=(parent,tag,cls,content)=>{
      const node=document.createElement(tag);
      node.className='ts-'+cls;
      if(content) node.textContent=content;
      parent.append(node); return node;
    };
    const image=(parent,src,alt)=>{
      const img=add(parent,'img','image');
      img.alt=alt; img.src=src; return img;
    };
    const title=(parent,num,label)=>add(parent,'h3','label',num+'  /  '+label);
    const font=(name,fallback)=>/^[\p{L}\p{N} -]{1,45}$/u.test(name)?'"'+name+'", '+fallback:fallback;
    const page=add(container,'article','page');
    for(const [name,value] of Object.entries({ink,paper,accent,head:font(b.heading,'Georgia, serif'),body:font(b.paragraph,'Arial, sans-serif')}))
      page.style.setProperty('--ts-'+name,value);
    const hero=add(page,'div','hero');
    add(hero,'span','kicker','Designer Sheet    /    Visual identity');
    add(hero,'h2','name',b.name);
    add(hero,'p','tone',b.tone);
    title(page,'01','Logo suite');
    const logos=add(page,'div','logos');
    if(!b.logos.length) add(logos,'p','empty','Approved logo files pending. Use plain text for the brand name until supplied.');
    for(const l of b.logos) {
      const tile=add(logos,'div','logo');
      image(tile,l.src,l.label);
      add(tile,'strong','caption',l.label);
      add(tile,'p','small',l.use);
    }
    title(page,'02','Colour system');
    const swatches=add(page,'div','swatches');
    b.colors.forEach((c,i)=>{
      const tile=add(swatches,'div','chip');
      tile.style.backgroundColor=c;
      tile.style.color=Tone.contrast(c,'#FFFFFF')>=4.5?'white':'black';
      add(tile,'strong','caption',Tone.roles[i]);
      add(tile,'span','hex',c);
      add(tile,'span','rgb','RGB '+Tone.rgb(c).join(' '));
    });
    const ratio=Tone.contrast(ink,paper);
    add(page,'p','meter','Ink on paper   '+ratio.toFixed(2)+' to 1    /    '+(ratio<4.5?'Review contrast before using for body text':'Suitable for body text at normal size'));
    title(page,'03','Type & voice');
    const type=add(page,'div','type');
    const head=add(type,'div','typebox');
    add(head,'strong','caption','Heading   /   '+b.heading);
    add(head,'div','specimen',b.headline);
    const body=add(type,'div','typebox');
    add(body,'strong','caption','Paragraph   /   '+b.paragraph);
    add(body,'p','paragraph',b.typography);
    title(page,'04','Art direction');
    const mood=add(page,'div','mood');
    add(mood,'p','direction',b.imagery);
    const sections=p.orders[p.order].map(id=>p.sections.find(s=>s.id===id));
    const slides=sections.flatMap(s=>s.slides);
    // A replaced picture stays private. Use the other visible picture when
    // available and the selected background when the chart fills its slot.
    const artwork=slide=>Tone.active(slide.slots.find((_,i)=>!slide.exhibit || i!==(slide.exhibit.slot??0))
      || Tone.background(sections.find(section=>section.slides.includes(slide)),slide));
    if (b.examples?.length) {
      for (const a of b.examples) image(mood,a.src,a.credit);
    } else for(const slide of slides.slice(0,4)) image(mood,artwork(slide),slide.title);
    if (!slides.length) {
      if (!b.examples?.length) mood.querySelector('p').style.flexBasis='100%';
      add(page,'div','foot',b.sources.length+' references reviewed. Evidence and credits are in the private notes.');
      return;
    }
    title(page,'05','In the deck');
    const applications=add(page,'div','applications');
    const opener=add(applications,'div','opener');
    image(opener,Tone.active(slides[0].slots[0]),'Opening artwork');
    add(opener,'strong','open-title',slides[0].title);
    const detail=add(applications,'div','detail');
    const second=slides[1] || slides[0];
    const copy=add(detail,'div','mock-copy');
    add(copy,'span','rule');
    add(copy,'strong','mock-title',second.title);
    add(copy,'small','mock-line',b.name);
    image(detail,artwork(second),second.title);
    const footer=add(page,'div','foot');
    add(footer,'span','source',b.name);
    add(footer,'span','source',b.sources.length+' source'+(b.sources.length===1?'':'s')+'   /   See notes for evidence & credits');
  }
  window.ToneSheet={render};
})();
