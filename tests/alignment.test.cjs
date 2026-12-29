'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {create}=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/evidence.js');

// Keep the same question when surrounding context is removed or added.
const cases=[
  ['七月電子報新增了多少名訂閱者？','七月電子報新增了 82 名訂閱者。','七月電子報寄出 900 封。','七月電子報新增了 38 名訂閱者。'],
  ['五月有多少名會員開啟過電子報？','五月有 64 名開啟過電子報的會員。','五月有 42 名會員按過電子報的連結。','五月有 53 名會員開啟過電子報。'],
  ['How many parcels did the east hub ship in March?','The east hub shipped 131 parcels in March.','The east hub received 17 returned parcels in March.','The March outbound volume at the east hub was 114 parcels.'],
  ['How many tonnes of plastic waste were recovered in May?','五月回收了 87 吨废塑料。','五月回收了 62 吨废纸。','五月回收了 38 吨废塑料。'],
  ['二月客服人员处理了多少次在线咨询？','二月客服人员处理了 88 次在线咨询。','二月有 64 名客服人员参加培训。','二月客服人员处理了 41 次在线咨询。'],
  ['What was the water use in cubic metres in Workshop 3 in July?','七月三号车间用水量为 430 立方米。','七月二号车间用水量为 310 立方米。','七月三号车间用水量为 256 立方米。'],
  ['三月门店更换了多少台打印机？','三月门店更换了 29 台打印机。','三月门店更换了 17 台扫描仪。','三月门店更换了 19 台打印机。'],
  ['How many feedback forms did guests fill out in May?','Guests completed 62 feedback forms in May.','In May, 46 guests attended the talk.','In May, guests completed 59 feedback forms.']
];
for(const [query,correct,other,conflict] of cases)test('Same measure with and without other records · '+query,()=>{
  for(const semantic of [false,true])for(const list of [[correct],[other],[other,correct],[conflict,correct]]){
    const db=create(),slide={id:'s',title:'Review',body:''};
    for(const [i,r] of list.entries())db.add('Report '+(i+1),r);
    const hits=semantic?db.applySemantic(query,{format:'tone-embedding-scores-v1',
      request:db.prepareSemantic(query).request,scores:list.map(()=>0.99)}):db.search(query);
    if(list.includes(correct))assert.ok(hits.some(h=>h.text===correct),'missing direct passage');
    if(list.includes(conflict))assert.equal(hits.length,2,'incomplete conflict');
    for(const h of hits){
      db.request(slide,query,[h.id]);
      assert.equal(db.selectQuote(slide,0).checked.canApply,h.text===correct&&!list.includes(conflict),h.text);
    }
    assert.equal(slide.body,'');
  }
});
test('Count the units and completed action on the same figure',()=>{
  const cases=[
    ['How many tonnes of plastic waste were recycled in May?','In May, 62 tonnes of plastic waste were collected for recycling.',false],
    ['How many tonnes of plastic waste were recycled in May?','In May, 31 tonnes of plastic waste were recycled.',true],
    ['How many parcels did the east hub ship in March?','The east hub shipped 23 boxes containing parcels in March.',false],
    ['How many tonnes of plastic waste were recycled in May?','五月有 45 吨废塑料完成了再生利用。',true],
    ['How many readers visited the library in May?','五月有 35 名讀者到訪圖書館。',true],
    ['七月多少間門市做了設備檢查？','七月有 16 間門市接受了設備檢查。',true]
  ];
  for(const [query,text,ok] of cases)for(const hybrid of [true,false]){
    const db=create(),slide={id:'a',title:'Operations',body:''};
    db.add('Log',text);
    const [r]=hybrid?db.applySemantic(query,{format:'tone-embedding-scores-v1',
      request:db.prepareSemantic(query).request,scores:[0.99]}):db.search(query);
    if(!r){assert.equal(ok,false,text);continue;}
    db.request(slide,query,[r.id]);
    assert.equal(db.selectQuote(slide,0).checked.canApply,ok,text);
  }
});
