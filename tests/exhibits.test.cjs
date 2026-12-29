// Offline scene and file checks. The browser suite separately covers real font metrics.
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const vm=require('node:vm');
const studio=path.join(__dirname,'../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio');

function fixture(kind='bars') {
  const source='June visitor report & <log>';
  const exhibit={kind,title:'Visitors by route',unit:'%',source,
    rows:[{label:'West',value:0},{label:'East',value:25.5},{label:'South',value:51}]};
  if(kind==='steps') Object.assign(exhibit,{unit:'',title:'How to enrol',
    rows:[{label:'Choose a route',value:'Check the tide.'},{label:'Book a place',value:'Reserve a ticket.'}]});
  // A replaced foreground must never reach the decoder or output.
  const cover={id:'start',title:'Coastal walks',body:'',slots:[{src:'data:image/png;base64,AAAA'}]};
  const slide={id:'result',title:'South drew 51% of visitors',body:'June',slots:[{src:'PRIVATE'}],exhibit};
  const section={id:'coast',title:cover.title,slides:[cover,slide]};
  const project={brand:{name:'Walks',colors:['#143333','#F6F5EF','#A03814']},
    sections:[section],orders:[['coast']],order:0};
  const blobs=[];
  const window={Tone:{active:slot=>slot.src || slot.options[0].src,background:(s,page)=>page.background || s.slides[0].slots[0]}};
  const ctx={measureText(line){return {width:[...line].length*parseInt(this.font.match(/\d+/)[0])*.84};},
    drawImage(){},scale(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},fillText(){}};
  const canvas={getContext:()=>ctx,toBlob:(cb,type)=>cb(new Blob(['view'],{type})),toDataURL:()=>'data:image/jpeg;base64,dmlldw=='};
  const document={createElement:tag=>tag==='a'?{click(){}}:canvas};
  class Image {naturalWidth=1280;naturalHeight=720;async decode(){}}
  const URL={createObjectURL:blob=>blobs.push(blob)};
  for(const file of ['exports.js','slides.js']) vm.runInNewContext(fs.readFileSync(path.join(studio,file),'utf8'),
    {window,document,Image,Blob,TextEncoder,URL,atob,setTimeout(){}});
  const output=window.ToneExport;
  const scene=async()=>output.layout(project,section,slide);
  return {output,slides:window.ToneSlides,project,section,slide,exhibit,scene,blobs};
}
const textOf=scene=>scene.filter(i=>i.kind==='text').map(i=>i.lines.join(' ')).join('\n');
const bars=scene=>scene.filter(i=>i.kind==='rect'&&i.h>2&&i.h<=23);
const byLabel=(scene,label)=>scene.find(i=>i.kind==='text'&&i.lines.join(' ')===label);

test('bars preserve zero and decimals, share one scale and identify an aim as a target',async()=>{
  const {scene,exhibit}=fixture();
  exhibit.basis='Target';
  const chart=await scene(), values=bars(chart);
  assert.equal(values.length,2);
  assert.equal(values[0].w*2,values[1].w);
  assert.equal(values[0].x,values[1].x);
  assert.ok(Math.abs(values[1].w-634*.51)<1e-5);
  assert.match(textOf(chart),/West\n0%\nEast\n25\.5%\nSouth\n51%/);
  assert.match(textOf(chart),/Target · June visitor report/);
  exhibit.rows.forEach(r=>r.value=0);
  assert.equal(bars(await scene()).length,0);
  exhibit.unit='HKD';
  exhibit.rows[0].value=0.01;
  exhibit.rows[1].value=999998.99;
  const spread=await scene();
  assert.equal(Math.round(bars(spread)[0].w*9525),1);
  assert.match(textOf(spread),/West\n0\.01\nEast\n999998\.99/);
});

test('only the selected category gets emphasis, independent of rank, order, ties or zero',async()=>{
  for(const kind of ['bars','table']) {
    const {scene,exhibit}=fixture(kind);
    const plain=await scene();
    const neutral=byLabel(plain,'South').fill;
    assert.equal(byLabel(plain,'51%').bold,false);
    assert.ok(bars(plain).every(mark=>mark.fill!=='#A03814'));
    exhibit.focus='East';
    const selected=await scene();
    for (const name of ['East','25.5%']) {
      const item=byLabel(selected,name);
      assert.equal(item.bold,true);
      assert.equal(item.fill,'#A03814');
    }
    assert.equal(byLabel(selected,'South').fill,neutral);
    if(kind==='bars') {
      assert.equal(bars(selected)[0].fill,'#A03814');
      assert.equal(bars(selected)[1].fill,bars(plain)[1].fill);
      assert.deepEqual(bars(selected).map(r=>r.w),bars(plain).map(r=>r.w));
    }
    exhibit.rows[1].value=51;
    exhibit.rows.reverse();
    const tied=await scene();
    assert.equal(byLabel(tied,'East').bold,true);
    assert.equal(byLabel(tied,'South').bold,false);
    if(kind==='bars') assert.equal(bars(tied)[1].fill,'#A03814');
    exhibit.focus='West';
    const zero=await scene();
    assert.equal(byLabel(zero,'0%').bold,true);
    assert.ok(bars(zero).every(mark=>mark.fill!=='#A03814'));
    for (const absent of ['','East side','east']) {
      exhibit.focus=absent;
      const unfocused=await scene();
      assert.ok(exhibit.rows.every(row=>byLabel(unfocused,row.label).fill===neutral));
    }
  }
});

test('pale brand accents are darkened and all percent spellings get the same scale',async()=>{
  const {project,exhibit,scene}=fixture();
  project.brand.colors[2]='#FFEEEE';
  exhibit.focus='East';
  for(const unit of ['%','％','Percent','Pct','percentage','百分比']) {
    exhibit.unit=unit;
    const chart=await scene();
    const colour=byLabel(chart,'East').fill;
    assert.equal(byLabel(chart,'25.5%').fill,colour);
    assert.equal(bars(chart)[0].fill,colour);
    assert.ok(Math.abs(bars(chart)[0].w-634*.255)<1e-5);
    const luminance=colour.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
      .reduce((total,u,i)=>total+[.2126,.7152,.0722][i]*(u<=.04045?u/12.92:((u+.055)/1.055)**2.4),0);
    assert.ok(1.05/(luminance+.05)>=4.5);
  }
  exhibit.unit='pp';
  const points=await scene();
  assert.equal(bars(points)[1].w,634);
  assert.ok(byLabel(points,'25.5'));
  assert.ok(byLabel(points,'pp'));
});

test('all project limits fit the exhibit region without text collisions',async()=>{
  for(const kind of ['bars','table','steps']) {
    const {output,scene,section,slide,exhibit}=fixture(kind);
    exhibit.title='表'.repeat(38);
    exhibit.source='數'.repeat(48);
    exhibit.unit='位'.repeat(10);
    exhibit.rows=Array.from({length:kind==='steps'?4:5},(_,n)=>({label:'步'.repeat(17)+n,
      value:kind==='steps'?'人'.repeat(32):999998.99}));
    exhibit.focus=exhibit.rows[2].label;
    exhibit.annotation='對'.repeat(44);
    const [frame]=output.regions(section,slide);
    const items=await scene(), texts=items.filter(e=>e.kind==='text'&&e.x>=frame.x&&e.x<frame.x+frame.w);
    assert.equal(items.filter(i=>i.kind==='image').length,1);
    assert.equal(textOf(items).replace(/\s/g,'').includes(exhibit.annotation),kind!=='steps');
    assert.ok(texts.length>=exhibit.rows.length*2+3);
    for(const [idx,t] of texts.entries()){
      assert.ok(t.x+t.w<=frame.x+frame.w+.01&&t.y>=frame.y&&t.y+t.h<=frame.y+frame.h);
      for(const other of texts.slice(idx+1))
        assert.ok(t.x+t.w<=other.x||other.x+other.w<=t.x||t.y+t.h<=other.y||other.y+other.h<=t.y);
    }
    if(kind==='steps') assert.match(textOf(items),/Plan ·/);
    if(kind==='table') assert.equal(bars(items).length,0);
  }
});

test('download freezes only visible data and delivers editable PPTX and Slides text',async()=>{
  const {project,exhibit,blobs,slides,output}=fixture('table');
  exhibit.basis='Estimate';
  exhibit.focus='East';
  exhibit.annotation='East · one in four';
  project.strategy={goal:'PRIVATE',audience:'PRIVATE'};
  exhibit.privateNote='PRIVATE';
  exhibit.rows[1].note='PRIVATE';
  const copy=slides.snapshot(project);
  exhibit.rows[1].value=694;
  exhibit.annotation='PRIVATE';
  exhibit.focus='South';
  assert.equal(copy.sections[0].slides[1].exhibit.focus,'East');
  assert.doesNotMatch(JSON.stringify(copy),/PRIVATE/);
  await output.pptx(copy);
  // The local exporter writes uncompressed XML directly into ZIP entries.
  const raw=await blobs[0].text();
  assert.match(raw,/<a:t>25\.5%<\/a:t>/);
  assert.match(raw,/<a:t>East · one in four<\/a:t>/);
  assert.match(raw,/<a:rPr [^>]+ b="1"><a:solidFill><a:srgbClr val="A03814"[^<]*.*?<\/a:rPr><a:t>East<\/a:t>/);
  assert.match(raw,/Estimate · June visitor report &amp; &lt;log&gt;/);
  assert.doesNotMatch(raw,/PRIVATE|TargetMode="External"|ppt\/embeddings/);
  await slides.download(copy,1);
  const script=await blobs[1].text();
  assert.match(script,/"text": "25\.5%"/);
  assert.match(script,/one in four/);
  assert.match(script,/"fill": "#A03814",\s*"text": "East",[^}]*"bold": true/);
  assert.match(script,/"text": "Estimate/);
  assert.doesNotMatch(script,/PRIVATE|data:image/);
  await output.safePptx(copy);
  assert.doesNotMatch(await blobs[2].text(),/PRIVATE|visitor report|<a:t>/);
});
