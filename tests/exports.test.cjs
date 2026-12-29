// Run with node --test tests/exports.test.cjs. No network or browser dependencies.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
function fixture() {
  const slot = {src:image};
  const sections = ['One','Two & <three>'].map(id=>({
    id, title:id, slides:[
      {id:id+'-a',title:id,body:'',slots:[slot]},
      {id:id+'-b',title:'A point',body:'Supporting detail',slots:[slot,slot]}
    ]
  }));
  return {brand:{name:'Example',colors:['#111111','#FFFFFF','#CCAA00'],heading:'Georgia'},
    sections,orders:[sections.map(s=>s.id).reverse()],order:0};
}
function studio(encode=type=>new Blob(['rendered'],{type})) {
  const downloads=[];
  const filenames=[];
  const window = {Tone:{active:s=>s.src,background:(section,s)=>s.background??section.slides[0].slots[0]}};
  const document = {
    createElement: tag=>tag==='a' ? {click(){filenames.push(this.download);}} :
      {getContext:()=>({measureText:s=>({width:s.length*10}),drawImage(){},scale(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},fillText(){}}),
       toBlob: (done,type)=>done(encode(type))}
  };
  class Image {naturalWidth=1; naturalHeight=1; async decode() {}}
  const URL = {createObjectURL:blob=>downloads.push(blob)};
  const file=path.join(__dirname,'../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/exports.js');
  vm.runInNewContext(fs.readFileSync(file,'utf8'),{window,document,Image,URL,TextEncoder,Blob,atob,setTimeout() {}});
  return {downloads,filenames,...window.ToneExport};
}
function parts(buf) {
  const files = new Map();
  const end = buf.length-22;
  assert.equal(buf.readUInt32LE(end),0x06054b50);
  let offset = buf.readUInt32LE(end+16);
  while (offset < end) {
    assert.equal(buf.readUInt32LE(offset),0x02014b50);
    const n = buf.readUInt16LE(offset+28);
    const name = buf.toString('utf8',offset+46,offset+46+n);
    const start = buf.readUInt32LE(offset+42);
    assert.equal(buf.readUInt32LE(start),0x04034b50);
    const data = start+30+n;
    files.set(name,buf.subarray(data,data+buf.readUInt32LE(offset+24)));
    offset += 46+n;
  }
  assert.equal(files.size,buf.readUInt16LE(end+10));
  return files;
}
test('PPTX exports the selected order, editable text, and local images',async()=>{
  const api=studio();
  await api.pptx(fixture());
  const buf=Buffer.from(await api.downloads[0].arrayBuffer());
  const files=parts(buf);
  assert.match(files.get('ppt/slides/slide1.xml').toString(),/<a:t>Two &amp; &lt;three&gt;<\/a:t>/);
  assert.match(files.get('ppt/slides/slide3.xml').toString(),/<a:t>One<\/a:t>/);
  assert.match(files.get('ppt/theme/theme1.xml').toString(),/Georgia/);
  assert.equal([...files.keys()].filter(f=>f.startsWith('ppt/media/')).length,8);
  assert.equal(files.get('ppt/media/image1.jpg').toString(),'rendered');
  assert.doesNotMatch(files.get('ppt/slides/slide1.xml').toString(),/srcRect/);
  assert.deepEqual(api.filenames,['presentation.pptx']);
  for(const [name,bytes] of files) if (name.endsWith('.rels')) assert.doesNotMatch(bytes.toString(),/TargetMode="External"/);
});
test('PPTX never fetches a remote image',async()=>{
  const api=studio(), p=fixture();
  p.sections[0].slides[0].slots[0].src='https://example.invalid/image.png';
  await assert.rejects(api.pptx(p),/local/);
  await assert.rejects(api.safePptx(p),/local/);
  const alt=fixture();
  alt.sections[1].slides[1].background={src:'https://example.invalid/cover.png'};
  await assert.rejects(api.pptx(alt),/local/);
  await assert.rejects(api.safePptx(alt),/local/);
  assert.equal(api.downloads.length,0);
});

test('Safe Share uses one slide image and no project-specific XML per page',async()=>{
  const api=studio();
  await api.safePptx(fixture());
  const files=parts(Buffer.from(await api.downloads[0].arrayBuffer()));
  assert.deepEqual(api.filenames,['presentation-safe-share.pptx']);
  assert.equal([...files.keys()].filter(name=>name.startsWith('ppt/media/')).length,4);
  for(const [name,bytes] of files) {
    if (name.startsWith('ppt/media/')) assert.equal(bytes.toString(),'rendered');
    else assert.doesNotMatch(bytes.toString(),/Example|Georgia|Two &amp;|srcRect|<a:t>|TargetMode="External"/);
  }
});

test('image conversion failures and total media overflow never download the original',async()=>{
  for (const encode of [()=>null,()=>new Blob(['wrong format']),type=>({type,size:50*1024*1024,arrayBuffer:async()=>new ArrayBuffer(1)})]) {
    const api=studio(encode);
    for (const method of [api.safePptx,api.pptx]) {
      await assert.rejects(method(fixture()),/image|80 MiB/i);
    }
    assert.equal(api.downloads.length,0);
  }
});
