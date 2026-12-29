'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/evidence.js');
const query='When is iOS launching in France?';
const wrong='The iOS app launched in Spain on 19 July.';
const other='Android is due in France on 28 July.';
const right='The iOS app launched in France on 3 June.';
function fresh(text=[wrong,other,right]){
  const db=create();
  db.add('Selected',text.join('\n\n'));
  const req=db.prepareSemantic(query);
  const res={format:'tone-embedding-scores-v1',request:req.request,scores:[1,.95,.89].slice(0,text.length)};
  return {db,req,res};
}
test('semantic search refuses both wrong markets and wrong platforms, even with high model scores',()=>{
  const {db,req,res}=fresh();
  assert.deepEqual(Object.keys(req).sort(),['approved','format','passages','query','request']);
  assert.equal(req.format,'tone-embedding-request-v1');
  assert.equal(req.approved,true);
  assert.deepEqual(req.passages,[wrong,other,right]);
  assert.deepEqual(db.applySemantic(query,res).map(x=>x.text),[right]);
  assert.throws(()=>db.applySemantic(query,res));
  const absent=fresh([wrong,other]);
  assert.deepEqual(absent.db.applySemantic(query,absent.res),[]);
});
test('a result is bound to the current question, section, source versions and latest request',()=>{
  for (const op of ['clear','remove','add','cancel','new','other','question','built-in']) {
    const {db,res}=fresh();
    let target=db,q=query;
    if(op==='clear') db.clear();
    if(op==='remove') db.remove(db.sources()[0].id);
    if(op==='add') db.add('More','A different source.');
    if(op==='cancel') db.cancel();
    if(op==='new') db.prepareSemantic(q);
    if(op==='other') target=fresh().db;
    if(op==='question') q='Where?';
    if(op==='built-in') db.search(q);
    assert.throws(()=>target.applySemantic(q,res),op);
  }
});
test('malformed scores, replacement text and extra fields are rejected',()=>{
  for(const patch of [{format:'other'},{query},{scores:[1,0]},{scores:[1,2,0]},{scores:[1,null,0]},
    {scores:[true,0,0]},{scores:[NaN,0,0]},{scores:[.1,.2,.3,.4]},{passages:[right]}]){
    const {db,res}=fresh();
    assert.throws(()=>db.applySemantic(query,{...res,...patch}));
  }
});
test('numeric scores only reorder existing authorized passages, with at most three hits',()=>{
  const db=create();
  assert.throws(()=>db.prepareSemantic(query));
  db.add('Four','Paper\n\nPencils\n\nStamps\n\nRulers');
  const req=db.prepareSemantic('郵票');
  assert.deepEqual(db.applySemantic('郵票',{format:'tone-embedding-scores-v1',request:req.request,scores:[0.71,0.76,0.8,0.75]}).map(r=>r.text),['Stamps','Pencils','Rulers']);
  const mixed=db.prepareSemantic('郵票');
  assert.deepEqual(db.applySemantic('郵票',{format:'tone-embedding-scores-v1',request:mixed.request,scores:[0.3,0.6,0.8,0.5]}).map(r=>r.text),['Stamps']);
  const another=db.prepareSemantic('objects');
  assert.deepEqual(db.applySemantic('objects',{format:'tone-embedding-scores-v1',request:another.request,scores:[0,-.1,-.2,0]}),[]);
});
test('market exclusions, negative claims and separate clauses cannot validate a positive launch',()=>{
  for(const [q,text] of [
    ['When did iOS launch in hk?','iOS launched in Singapore on 5 April.'],
    ['When did iOS launch in Canada?','The iOS app launched worldwide except Canada on 12 June.'],
    ['When did iOS launch in Canada?','The iOS app did not launch in Canada on 12 June.'],
    ['When did iOS launch in Canada?','The release covered non-iOS devices in Canada.'],
    ['When did iOS launch in Canada?','Canada ran a survey, while the iOS app launched elsewhere on 12 June.'],
    ['How much revenue did iOS earn in Canada?','Canadian iOS revenue has not been reported. Worldwide revenue was $80,000.'],
    ['iOS 何時在法國推出？','iOS 未在法國推出。'],
  ]){
    const db=create(),slide={id:'x',title:'Review',body:''};
    db.add('Update',text);
    assert.deepEqual(db.search(q),[],text);
    const req=db.prepareSemantic(q);
    assert.deepEqual(db.applySemantic(q,{format:'tone-embedding-scores-v1',request:req.request,scores:[1]}),[],text);
    assert.throws(()=>db.request(slide,q,['d1-1']),/search results/);
    db.cancel();
    assert.throws(()=>db.request(slide,q,['d1-1']),/search results/);
    db.clear();
    db.add('Direct source',text);
    const sample=JSON.parse(db.request(slide,q,['d2-1']).split('\n\n').at(-3));
    const reply={...sample,status:'supported',body:text,citations:[1],question:''};
    assert.equal(db.review(slide,reply).canApply,false);
    assert.throws(()=>db.accept(slide,reply));
  }
});
test('one relevant sentence can be quoted, but cannot borrow another sentence’s number',()=>{
  const q='How much revenue did iOS earn in Canada?', db=create(),slide={id:'x',title:'Revenue',body:''};
  const a='iOS revenue in Canada was $24.50.', b='Android revenue in Germany was $51.';
  db.add('Update',a+' '+b);
  assert.equal(db.search(q).length,1);
  const sample=JSON.parse(db.request(slide,q,['d1-1']).split('\n\n').at(-3));
  const reply={...sample,status:'supported',body:a,citations:[1],question:''};
  assert.equal(db.review(slide,reply).canApply,true);
  assert.equal(db.review(slide,{...reply,body:a+' '+b}).canApply,false);
});
