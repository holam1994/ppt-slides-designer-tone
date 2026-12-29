'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/evidence.js');

function check(query,passages,expected,scores=passages.map((p,i)=>.98-i*.02)){
  const db=create();
  db.add('Approved passages',passages.join('\n\n'));
  const local=db.search(query);
  const req=db.prepareSemantic(query);
  const combined=db.applySemantic(query,{format:'tone-embedding-scores-v1',request:req.request,scores});
  for (const results of [local,combined]){
    if(expected===null) assert.deepEqual(results,[],query);
    else assert.deepEqual(results.map(r=>r.text),[passages[expected]],query);
  }
}
test('a high similarity cannot substitute a different amount, currency, month or measure',()=>{
  const data=['July ad budget was HKD 900.','July ad spend was USD 240.','June ad spend was HKD 400.','July ad spend was HKD 810.'];
  check('How much was spent on ads in July in HKD?',data,3);
  check('What was the net profit in July?',data,null);
  check('What was the advertising budget in August?',data,null);
  check('How much revenue was reported in July?',data,null);
});
test('a quantity must describe the requested event, outcome and period',()=>{
  const list=['In September 60 people started free trials.','The September target was 20 paying members.',
    'In August 15 people became paying members.','In September 17 people became paying members.'];
  check('How many paying members cancelled in September?',list,null);
  check('How many new paying members did we target in September?',list,1);
  check('How many people actually started paying in September?',list,3);
  check('How many memberships were renewed in September?',list,null);
});
test('no borrowing a metric, value or target from another sentence',()=>{
  check('What was the budget in February?',[
    'The budget was set in January. February advertising spend was HKD 75.',
    'The February budget was not disclosed. Revenue hit HKD 32.',
    'February revenue alone cannot tell us the budget.'],null);
  check('How much profit did we make in February?',['February profit figures are missing. New members reached 63.'],null);
});
test('an approved duration cannot be based on a rejected proposal or number of stores',()=>{
  check('How long was the approved pilot?',[
    'The 12-week pilot was rejected.','The team proposed expanding to 28 stores.',
    'The board approved a 5-week pilot.'],2);
});
test('a source without evidence cannot be pinned manually to bypass the check',()=>{
  for(const [query,text] of [
    ['How much was spent on ads in May?','Our May ad budget was HKD 300.'],
    ['How many people cancelled in March?','In March 400 people joined.'],
    ['What was the net profit?','The team earned HKD 250 in revenue.'],
    ['How many paying members joined?','The target is 27 new paying members.'],
  ]){
    const db=create(),slide={id:'a',title:'Update',body:''};
    db.add('Approved',text);
    const p=JSON.parse(db.request(slide,query,['d1-1']).split('\n\n').at(-3));
    const reply={...p,status:'supported',body:text,citations:[1],question:''};
    assert.equal(db.review(slide,reply).canApply,false,query);
    assert.throws(()=>db.accept(slide,reply));
  }
});
test('blending promotes a strong lexical match above a near-tie, while preserving translated suggestions',()=>{
  const db=create();
  db.add('Source','The orchard is open on Sunday.\n\nThe gallery opens on Monday.\n\n果園星期日開放。');
  const q='orchard Sunday', req=db.prepareSemantic(q);
  const hits=db.applySemantic(q,{format:'tone-embedding-scores-v1',request:req.request,scores:[.88,.881,.875]});
  assert.equal(hits[0].id,'d1-1');
  assert(hits.some(r=>r.id==='d1-3'));
});
test('unsupported weak similarity with no other signal should not force a result',()=>{
  check('Where do otters sleep?',['The orchard grows pears.','The lagoon is open.'],null,[.3,.18]);
});
test('unit, clause and event checks also apply to manually supplied quotations',()=>{
  for(const [q,t] of [
    ['What was September revenue in USD?','September was the opening month, while October revenue was USD 950.'],
    ['What was September revenue in USD?','September revenue was discussed, and rent was USD 900.'],
    ['What was September revenue in USD?','September revenue in USD was reported for 62 boats.'],
    ['How much did we spend on ads in September?','September ad spend covered 28 days.'],
    ['How many members renewed in September?','In September, 17 members did not renew.'],
    ['How many members renewed in September?','On 5 September, members renewed their passes.'],
    ['How many people became paying members in September?','In September, 54 people downloaded the brochure.'],
    ['How many members cancelled?','Three members did not cancel.'],
    ['What was April revenue?','In April revenue rose by USD 150.'],
    ['What was the ad spend?','Ad spend was EUR 40 per day.'],
    ['What was April revenue?','April revenue was unknown, but rent was USD 490.']
  ]){
    check(q,[t],null);
    const db=create(),slide={id:'a',title:'Proof',body:''};
    db.add('Local',t);
    const example=JSON.parse(db.request(slide,q,['d1-1']).split('\n\n').at(-3));
    const reply={...example,status:'supported',body:t,citations:[1],question:''};
    assert.equal(db.review(slide,reply).canApply,false,q);
    assert.throws(()=>db.accept(slide,reply));
  }
});
test('direct, qualified statements can still be used',()=>{
  check('How many members renewed in September?',['On 5 September, 36 members renewed their passes.'],0);
  check('What was April revenue in USD?',['In April revenue was USD 2,500.'],0);
  check('What was April revenue in US dollars?',['In April revenue was USD 2,500.'],0);
  check('What was April revenue in Hong Kong dollars?',['In April revenue was HKD 2,500.'],0);
  check('How much did we spend on ads in October?',['October ad spend was HKD 845.'],0);
});
test('a plan, an invitation and a finished event each answer different questions',()=>{
  const events=['In June we invited 90 visitors.','In June 74 visitors attended.','We planned for 100 visitors in June.'];
  check('How many visitors attended in June?',events,1);
  check('How many visitors were invited in June?',events,0);
  check('How many visitors attended in June?',[events[0]],null);
  check('How many visitors were planned for June?',[events[1]],null);
  check('How many visitors actually attended in June?',['六月計劃有100人到場。'],null);
  check('When did construction begin?',['Construction finished in July.'],null);
  check('How many riders returned their bikes?',['The shop lent bicycles to 25 riders.'],null);
  check('How many singers were accepted?',['The choir invited 50 singers.'],null);
});
test('distinguish seasons, invoices and payment status',()=>{
  check('夏季的銷售額是多少？',['春季的銷售額為港幣 400 元。'],null);
  check('How much was spent in summer?',['Summer invoices were paid in full for EUR 980.'],0);
  check('What was the actual shipping cost?',['We approved EUR 500 in shipping fees.'],null);
  check('What was the actual shipping cost?',['Shipping expenses were EUR 450.'],0);
  check('What shipping cost was approved in EUR?',['The board approved EUR 800 for a shipment to Milan.'],0);
  check('How much did we actually spend on shipping?',['The board approved EUR 800 for a shipment to Milan.'],null);
  check('How many visitors attended the third session?',['In all, 62 visitors attended.'],null);
  check('How many visitors attended the third session?',['In all, 62 visitors attended.','15 visitors attended the 3rd session.'],1);
  check('How many visits does the group intend to make?',['The group planned 8 visits.'],0);
});
test('written quarters, reporting changes and localisation remain distinct',()=>{
  check('Q2 operating profit?',['Operating profit for the first quarter was CAD 250.',
    'Our second-quarter operating profit was CAD 320.'],1);
  check('What was operating profit for the third quarter?',['Q2 operating profit was GBP 60.'],null);
  check('What was the supplier’s final charge in pounds?',['The supplier quoted GBP 300.'],null);
  check('What was the approved spending ceiling?',['The board approved a maximum of EUR 890.'],0);
  check('What was the average time until approval?',['We received 23 applications.'],null);
  check('How many applications were rejected?',['We reviewed 53 applications.'],null);
  check('How many hours did the run last?',['The site produced 12 samples per hour.'],null);
  check('What date did the shipment arrive?',['A shipping quote was received in June.'],null);
  check('How many customers began paying in May?',['7 customers became paying subscribers in May.'],0);
});
test('cash received, provisions, invoices and amounts written off are different facts',()=>{
  const payments=['In Q3 we booked a provision for bad debts of USD 390.',
    'Q3 cash receipts from customers totalled USD 3250.',
    'We wrote off USD 47 of bad debt in the third quarter.'];
  check('How much did we collect in Q3?',payments,1);
  check('How much debt was written off in Q3?',payments,2);
  check('How much debt was written off in Q3?',payments.slice(0,2),null);
  check('What were Q3 cash receipts?',[payments[0]],null);
  check('What was the approved allowance for materials?',['The board approved EUR 800 for materials.'],0);
  check('What was the allowance for doubtful accounts?',['The board approved EUR 800 for materials.'],null);
  check('What was the maximum permitted duration?',['The duration will be reviewed after six weeks.'],null);
});
