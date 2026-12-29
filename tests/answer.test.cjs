'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {create}=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/evidence.js');
const {session}=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/scripts/evidence-agent.cjs');
function setup(query,passages,citations=[1],body=passages[0]){
  const db=create(),slide={id:'s',title:'Review',body:'Original'};
  db.add('Approved',{format:'tone-evidence-v1',records:passages.map((text,i)=>({text,locator:'Page '+(i+1)})),warnings:[]});
  const pins=passages.map((_,i)=>'d1-'+(i+1));
  const request=JSON.parse(db.request(slide,query,pins).split('\n\n').at(-3)).request;
  const reply={request,status:'supported',question:'',body,citations};
  const result=db.review(slide,reply);
  if(!result.canApply){
    assert.throws(()=>db.accept(slide,reply));assert.equal(slide.body,'Original');
  }
  return {db,slide,reply,result};
}
function blocked(q,text,rank=true){
  const {result,db}=setup(q,[text]);
  assert.equal(result.canApply,false,q+' / '+text);
  if(rank){
    assert.deepEqual(db.search(q),[],text);
    const {request}=db.prepareSemantic(q);
    assert.deepEqual(db.applySemantic(q,{request,format:'tone-embedding-scores-v1',scores:[1]}),[],text);
  }
}
function valid(q,text){
  const {db,slide,reply,result}=setup(q,[text]);
  assert.equal(result.canApply,true,q+' / '+text+' / '+result.notes.join(' '));
  slide.body=db.accept(slide,reply);
  assert.equal(db.audit(slide).citations[0].locator,'Page 1');
}
test('A count must refer to the requested people even if both nouns occur',()=>{
  const q='How many doctors worked at the clinic in August?';
  for(const t of ['In August, the clinic visited 14 villages.','Doctors treated 18 patients in August.',
    'In August, 22 patients thanked the doctors.','In August, five nurses and doctors worked together.',
    'On August 12, doctors returned to work.'])blocked(q,t);
  valid(q,'In August, 23 physicians worked at the clinic.');
  valid(q,'In August, the number of doctors was 17.');
  valid(q,'八月有八名醫生在診所工作。');
  blocked('門診有多少名醫生？','門診醫生接診了24名病人。');
  blocked('How many nurses were on duty?','Six doctors were on duty.');
  blocked('How many stores did we open?','We opened 40 customer accounts.');
});
test('A quantity cannot borrow another unit, a percentage, an unrelated rate or a goal',()=>{
  blocked('How many visitors attended?','Our target is for 60 visitors to attend.');
  blocked('How many customers signed up?','A total of 20% of customers signed up.');
  blocked('What percentage of members renewed?','54 members renewed.');
  blocked('How many orders were delivered?','Delivery took 4 days for all orders.');
  blocked('How many new customers joined?','64 returning customers joined.');
  blocked('How many kilograms were shipped?','We shipped 12 boxes.');
  valid('How many customers signed up?','37 buyers registered.');
  valid('How many orders were delivered?','14 orders were delivered.');
  valid('How many new customers joined?','24 new buyers joined.');
  valid('What percentage of members renewed?','89% of members renewed.');
});
test('Quoted dates, durations and places must answer the requested question',()=>{
  blocked('How long did the workshop last?','The workshop attracted 20 people in May.');
  blocked('How long was the workshop?','The workshop attracted 18 people over several hours.');
  blocked('When did the app launch?','The app launched in France.',false);
  blocked('Where do visitors meet?','Visitors meet at 3 pm.',false);
  blocked('導賞團在哪裡集合？','導賞團下午三時集合。',false);
  valid('When did the app launch?','The app launched on Monday.');
  valid('Where do visitors meet?','Visitors meet at the north gate.');
  valid('How long was the workshop?','The workshop lasted two hours.');
});
test('A supporting source cannot be padded with an unrelated citation',()=>{
  const q='How many visitors attended?',t='42 visitors attended.';
  const bad=setup(q,[t,'Lunch was free.'],[1,2]);
  assert.equal(bad.result.canApply,false);
  assert.match(bad.result.notes.join(' '),/citation|cited/i);
  const good=setup(q,[t,'Doors opened at noon. '+t],[2,1]);
  assert.equal(good.result.canApply,true);
  assert.deepEqual(good.result.citations.map(c=>c.locator),['Page 2','Page 1']);
});
test('Conflicting pinned values cannot be bypassed by omitting the other citation',()=>{
  for(const [q,a,b] of [
    ['How many visitors attended?','42 visitors attended.','19 visitors attended.'],
    ['How many visitors attended in April?','42 visitors attended in April.','In April, 19 visitors attended.'],
    ['What was revenue in June?','June revenue was USD 350.','In June, revenue was USD 430.'],
    ['四月有多少人出席？','四月有62人出席。','四月有73人出席。']
  ]){
    const r=setup(q,[a,b]).result;
    assert.equal(r.canApply,false,q);
    assert.match(r.notes.join(' '),/passage 2|source 2/i);
  }
  const same=setup('How many visitors attended in May?',['In May 42 visitors attended.','In April 19 visitors attended.']);
  assert.equal(same.result.canApply,true);
  const other=setup('How many visitors attended?',['42 visitors attended.','We invited 100 visitors.']);
  assert.equal(other.result.canApply,true);
});
test('All evidence in one sentence must belong to the requested event',()=>{
  blocked('How many employees completed training?','38 employees enrolled in training.');
  blocked('How many employees completed training?','38 employees enrolled and 22 completed training.',false);
  blocked('How many employees finished training?','38 employees did not complete training.');
  valid('How many employees finished training?','38 employees completed the course.');
  valid('How many employees completed training?','有38名員工完成課程。');
});
test('Numerical conflicts include scale, currency, dates, words and units',()=>{
  for(const [q,a,b] of [
    ['What was annual revenue?','Annual revenue was USD 810.','Annual revenue was USD 810 million.'],
    ['What was annual revenue?','Annual revenue was USD 810.','Annual revenue was CAD 810.'],
    ['How long do transfers take?','Transfers take 3 days.','Transfers take 3 weeks.'],
    ['How many members joined?','12 members joined.','Ten members joined.'],
    ['When was the branch founded?','The branch was founded in 2018.','In 2017, the branch was founded.']
  ]){
    const r=setup(q,[a,b]).result;
    assert.deepEqual(r.conflicts,[2],q);
    assert.equal(r.canApply,false);
  }
  assert.equal(setup('What was annual revenue?',['Annual revenue was USD 8,100.','Annual revenue was USD 8100.']).result.canApply,true);
});
test('The requested metric, reporting group, units and interval must hold together',()=>{
  blocked('What was the CTR in June?','The conversion rate in June reached 6%.');
  blocked('What was the conversion rate in July?','The July churn rate was 4%.');
  blocked('What was the conversion rate in July?','July conversion rate was measured across 500 visitors.');
  blocked('How many orders came from search?','Email generated 22 orders.');
  blocked('How many members joined?','Ten members left.');
  blocked('What was the weekly rental rate?','The monthly rental rate was GBP 72.');
  blocked('How much did the east branch spend?','The west branch spent USD 490.');
  blocked('What was the largest contribution?','The total of all contributions was EUR 370.');
  blocked('How many customers joined last year?','This year 93 customers joined.');
  blocked('每公斤的運費是多少？','每箱的運費是港幣 35 元。');
  valid('What was the CTR in June?','June click-through rate reached 6%.');
  valid('What was the conversion rate in July?','The July conversion rate was 4%.');
  valid('How many members joined?','Ten members joined.');
});
test('Cross-language member counts keep the qualifier and cannot borrow the other group',()=>{
  const q='How many existing members renewed in May?';
  valid(q,'五月有 72 名現有會員續會。');
  blocked(q,'五月有 36 人首次成為付費會員。');
  blocked('How many staff joined?','8 staff left the project.');
  blocked('How many people joined the walk?','The organizer held 17 walks for people.');
});
test('A schedule, average or value alone cannot answer a different kind of question',()=>{
  blocked('Why were deliveries delayed?','Deliveries were 3 days late.',false);
  valid('Why were deliveries delayed?','Deliveries were delayed because the port closed.');
  blocked('Who is the intended audience?','The programme starts on Monday.',false);
  blocked('What was the median response time?','Average response time was 27 minutes.');
  blocked('What is the fee per kilogram?','The fee per box is USD 50.');
  blocked('How many additional days were granted?','The project lasted 26 days.');
});
test('An attached month ending cannot let an unrelated reporting month through',()=>{
  const q='जूनमध्ये किती कर्मचाऱ्यांनी प्रशिक्षण पूर्ण केले?';
  blocked(q,'Trong tháng Năm, 38 nhân viên hoàn thành khóa đào tạo.');
  valid(q,'Trong tháng Sáu, 24 nhân viên hoàn thành khóa đào tạo.');
  const {calendar}=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/qualifiers.js');
  assert.equal(calendar('जानेवारीमध्ये जूनसाठी मेमध्ये'),'january june may');
  assert.equal(calendar('कंपनीमध्ये'),'कंपनीमध्ये');
});
test('The host tool holds back a conflicting quote and supplies both locators for review',()=>{
  const step=session(),q='How many visitors attended?',a='42 visitors attended.';
  step({action:'begin',approved:true,slide:{title:'Review',body:''},evidence:a+'\n\n19 visitors attended.'});
  step({action:'search',query:q});
  const p=step({action:'select',sources:[1,2]});
  const request=JSON.parse(p.prompt.split('\n\n').at(-3)).request;
  const out=step({action:'verify',reply:{request,status:'supported',body:a,citations:[1],question:''}});
  assert.equal(out.canApply,false);
  assert.equal(out.excerpt,'');
  assert.equal(out.status,'needs_review');
  assert.deepEqual(out.conflictingLocators,['Paragraph 2']);
});
