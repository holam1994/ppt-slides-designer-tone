'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const root='../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/';
const {create}=require(root+'evidence.js');
const quick=require(root+'quick.js');
function lookup(query,documents,semantic=false){
  const db=create();
  db.add('Notes',documents.join('\n\n'));
  const rows=semantic?db.applySemantic(query,{format:'tone-embedding-scores-v1',
    request:db.prepareSemantic(query).request,scores:documents.map(()=>.99)}):db.search(query);
  return {rows,db,result:quick.check(db,query,rows)};
}
const q='How many visitors attended the fair in June?';
const line='The report shows 41 visitors attended the fair in June.';
const other='The ledger shows 34 visitors attended the fair in June.';
const video='How many views did the webinar recording get in April 2026?';
test('Dated recordings show the number with its time limitation and cannot silently change a slide',()=>{
  const {rows,db,result}=lookup(video,['The April 2026 webinar recording received 736 views.']);
  assert.equal(result.kind,'check');
  assert.match(result.text,/^736 views\..*period/i);
  assert.equal(db.previewQuote(video,rows[0].id).quotes[0].eligible,false);
  assert.equal(lookup(video,['The webinar recording had 815 views in April 2026.']).result.kind,'answer');
});
test('Viewing period, speaker role, product head and payer must stay attached to the figure',()=>{
 const cases=[
 [video,'The recording of the April 2026 webinar received 736 views in May 2026.'],
 [video,'The webinar recording had 736 views by April 2026.'],
 [video.replace('webinar','workshop'),'The seminar recording had 736 views in April 2026.'],
 ['七月江北的商场为橱窗预付了多少人民币？','七月江北的商场为橱窗收到了人民币 3,200 元预付款。'],
 ['How many teapots did the airport cafés return in January?','一月機場的咖啡店退回了 7 個茶壺蓋。'],
 ['How many teapots did the airport cafés return in January?','一月機場的咖啡店的供應商退回了 7 個茶壺。'],
 ['東部物流中心3月平均每天出貨多少箱？','北部物流中心3月平均每天出貨750箱。'],
 ['What was the customer satisfaction score for phone support in March?','3月，电话客服团队收到169张工单。']
 ];
 for(const [query,record] of cases)for(const semantic of [false,true]){
   const {rows,db,result}=lookup(query,[record],semantic);
   assert.notEqual(result.kind,'answer',record);
   if(rows.length){
     const slide={id:'f',body:'Unchanged',title:'Example'};
     db.request(slide,query,[rows[0].id]);
     assert.equal(db.selectQuote(slide,0).checked.canApply,false,record);
     assert.equal(slide.body,'Unchanged');
   }
 }
});
test('Repeated sentences and leading ellipses keep one citation without destroying a pending request',()=>{
  const {db,rows}=lookup(q,['... '+line+' '+line]);
  const slide={id:'f',body:'Before',title:'Example'};
  db.request(slide,q,[rows[0].id]);
  const r=quick.check(db,q,[{id:rows[0].id,text:'Untrusted text.'}]);
  assert.equal(r.kind,'answer');
  assert.equal(r.sources.length,1);
  assert.equal(r.text,line);
  assert.equal(db.selectQuote(slide,0).checked.canApply,true);
  assert.equal(slide.body,'Before');
  db.clear();
  assert.deepEqual(quick.check(db,q,rows).sources,[]);
});
test('Differences between sentences in one paragraph and across longer files stay visible',()=>{
  for(const docs of [[line+' '+other],[line,...Array(15).fill('A different note.'),other]]){
    const {result}=lookup(q,docs);
    assert.equal(result.kind,'conflict');
    assert.equal(result.sources.length,Math.min(docs.length,2));
    assert.equal(result.checked,docs.length);
  }
});
test('Language-specific marks and Arabic numerals remain searchable without stripping original text',()=>{
 for(const [query,other] of [['दिन','दीन'],['বিল','বল'],['పని','పనీ'],['٣١','٣٢'],['كِتاب','كُتاب']]){
   const {rows}=lookup(query,[other,query]); assert.equal(rows[0].text,query);
 }
 assert.equal(quick.labels('實際發了多少？','missing',1,1,0).lang,'zh-Hant');
 assert.equal(quick.labels('实际发了多少？','missing',1,1,0).lang,'zh-Hans');
 assert.equal(quick.labels('何人ですか','missing',1,1,0),null);
});
test('No protected passage is displayed in the quick answer',()=>{
  const {result}=lookup(q,[line+' Visit https://example.invalid/']);
  assert.equal(result.sources.length,0);
  assert.notEqual(result.kind,'answer');
});
