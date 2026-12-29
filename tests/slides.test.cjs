// Execute the browser writer and its actual text download against a Slides mock.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const studio = path.resolve(__dirname,'../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio');

function project() {
  const slot = n => ({
    selected:1, upload:'SECRET-upload',
    options:[{src:'SECRET-option'}, {src:'data:image/jpeg;base64,'+btoa('picture-'+n),credit:'SECRET-credit'}]
  });
  const scene = (title,...slots) => ({id:title,title,body:'',slots});
  const sections = [
    {id:'a',title:'Cove',slides:[scene('Cove',slot(1))]},
    {id:'b',title:'湾',slides:[scene('湾',slot(2)),scene('Two',slot(3),slot(4))],storyboard:'SECRET-draft'}
  ];
  return {title:'SECRET-project',brand:{name:'Studio',colors:['#111111','#FFFFFF','#EE1100'],sources:['SECRET-source']},
    order:1,orders:[['a','b'],['b','a']],sections};
}

function writer(oversized=false) {
  const files=[],crops=[];
  const window = {Tone:{background:(section,s)=>s.background??section.slides[0].slots[0],active:s=>s.selected===-1?s.upload:s.options[s.selected].src}};
  const document = {createElement:tag=>tag==='a' ? {click(){files.at(-1).name=this.download;}} : {
    getContext() {
      return {fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},measureText:s=>({width:s.length*4}),drawImage:(img,...bounds)=>{
        crops.push(bounds);
        this.result = btoa('crop-'+atob(img.src.split(',')[1]));
      }};
    },
    toDataURL() {return 'data:image/jpeg;base64,'+(oversized?'A'.repeat(2097152):this.result);}
  }};
  class Image {naturalWidth=1280; naturalHeight=1280; async decode() {}}
  const URL = {createObjectURL:blob=>{files.push({blob});}};
  for(const file of ['exports.js','slides.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(studio,file),'utf8'),{window,document,Image,URL,Blob,setTimeout() {}});
  }
  return {...window.ToneSlides,files,crops};
}

function mock(code,height=405) {
  const original = Object.freeze(['existing']);
  const pages = [original];
  const presentation = {
    getPageWidth:()=>720,getPageHeight:()=>height,
    appendSlide() {
      const row=[];
      pages.push(row);
      return {
        insertImage(blob,...box){ row.push({kind:'image',...blob,box}); },
        insertShape(kind,...box) {
          const obj={kind,box}; row.push(obj);
          return {getFill:()=>({setSolidFill(color,alpha){Object.assign(obj,{color,alpha});}}),
            getBorder:()=>({setTransparent(){obj.stroke=false;}})};
        },
        insertTextBox(value,...box) {
          const obj={kind:'text',value,box}; row.push(obj);
          const style={};
          for(const key of ['FontFamily','FontSize','Bold','ForegroundColor','SpaceAbove','SpaceBelow','LineSpacing'])
            style['set'+key]=val=>{obj[key]=val;return style;};
          return {setContentAlignment(a){obj.align=a;},
            getText:()=>({getTextStyle:()=>style,getParagraphStyle:()=>style})};
        }
      };
    }
  };
  const env = {SlidesApp:{getActivePresentation:()=>presentation,ShapeType:{RECTANGLE:'rect'},ContentAlignment:{TOP:'top'}},
    Utilities:{base64Decode:atob,newBlob:(data,type)=>({data,type})}};
  vm.runInNewContext(code,env);
  assert.equal(pages.length,1,'loading the script should do nothing');
  return {run:env.appendToneSlides,pages};
}

test('selected order, editable shapes, visible image crops and current-only access', async()=>{
  const api=writer(),p=project(),snapshot=api.snapshot(p);
  p.order=0;
  p.orders[1].reverse();
  p.brand.colors[1]='#123456';
  p.sections[1].slides[0].slots[0].selected=0;
  assert.doesNotMatch(JSON.stringify(snapshot),/SECRET/);
  await api.download(snapshot);
  const file=api.files[0],code=await file.blob.text();
  assert.equal(file.name,'tone-slides.txt');
  assert.match(code,/^\/\*\* @OnlyCurrentDoc \*\//);
  assert.doesNotMatch(code,/SECRET|UrlFetchApp|DriveApp|ScriptApp|openBy|remove\(|onOpen|https?:|eval\(|Logger|console|data:image/);
  const {run,pages}=mock(code);
  run();
  assert.equal(pages.length,4);
  assert.deepEqual(pages[0],['existing']);
  assert.deepEqual(pages[1].find(o=>o.kind==='image').box,[0,0,720,405]);
  assert.equal(pages[1].find(o=>o.value==='湾').Bold,true);
  assert.equal(pages[1].find(o=>o.color==='#000000').alpha,0.56);
  assert.equal(pages[1][0].color,'#FFFFFF');
  assert.equal(pages[1].find(o=>o.kind==='rect').stroke,false);
  assert.equal(pages[2].find(o=>o.value==='Two').FontSize,55*720/1280);
  assert.equal(pages[3].find(o=>o.value==='Cove').align,'top');
  assert.deepEqual(pages.flat().filter(o=>o.kind==='image').map(o=>o.data),
    [2,2,3,4,1].map(n=>'crop-picture-'+n));
  assert.deepEqual(api.crops[0],[0,280,1280,720,0,0,1280,720]);
  const incompatible=mock(code,540);
  assert.throws(incompatible.run,/16:9/);
  assert.equal(incompatible.pages.length,1);
});

test('single updated slide, selected upload and hostile text remain data',async()=>{
  const api=writer(),p=project(),slide=p.sections[1].slides[1];
  slide.slots[0].selected=-1;
  slide.slots[0].upload='data:image/jpeg;base64,'+btoa('upload');
  slide.body='Test\u2028"; throw Error("bad"); // </script> @NotOnlyCurrentDoc \u2029 中文';
  await api.download(api.snapshot(p),1);
  const file=api.files[0],code=await file.blob.text();
  assert.equal(file.name,'tone-slide-2.txt');
  assert.doesNotMatch(code,/SECRET|@NotOnlyCurrentDoc|<\/script>|Cove/);
  const {run,pages}=mock(code);
  run();
  assert.equal(pages.length,2);
  assert.deepEqual(pages[1].filter(o=>o.kind==='image').map(o=>o.data),['crop-picture-2','crop-upload','crop-picture-4']);
  assert.ok(pages[1].some(o=>o.value===slide.body));
});

test('invalid assets, missing pages and large scripts stop before download',async()=>{
  const api=writer(true),p=project();
  await assert.rejects(api.download(api.snapshot(p)),/2 MiB/);
  await assert.rejects(api.download(api.snapshot(p),4),/Choose a slide/);
  p.sections[1].slides[0].slots[0].options[1].src='https://example.invalid/picture.jpg';
  await assert.rejects(api.download(api.snapshot(p)),/local/);
  assert.equal(api.files.length,0);
});
