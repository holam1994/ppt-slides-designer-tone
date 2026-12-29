'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/evidence.js');

test('a weekday headcount must match in the same statement before AI review',()=>{
  const db=create(),slide={id:'walk',title:'Walk',body:''};
  const q='How many visitors joined the shore walk on Friday?';
  const correct='On Friday 18 visitors joined the shore walk.';
  const wrong='On Thursday 32 visitors visited a nearby museum.';
  db.add('Weekly',[correct,wrong,'On Friday and Thursday 50 visitors joined the shore walk.',
    'The walk was on Friday. On Thursday 32 visitors joined the shore walk.'].join('\n\n'));
  const hits=db.search(q);
  assert.deepEqual(hits.map(r=>r.text),[correct]);
  const prompt=db.request(slide,q,[hits[0].id]);
  const response={...JSON.parse(prompt.split('\n\n').at(-3)),body:correct,citations:[1],question:'',status:'supported'};
  assert.equal(db.review(slide,response).canApply,true);
  assert.equal(db.review(slide,{...response,body:wrong}).canApply,false);
  db.add('Disagreement','On Friday 22 visitors joined the shore walk.');
  const again=db.search(q);
  assert.equal(again.length,2);
  const second=db.request(slide,q,again.map(r=>r.id));
  assert.equal(db.review(slide,{...response,request:JSON.parse(second.split('\n\n').at(-3)).request,
    citations:[again.findIndex(r=>r.text===correct)+1]}).canApply,false);
});

const tourQuery='How many visitors joined the garden tour in May?';
function tour(){
  const db=create();
  db.add('Garden',Array.from({length:7},(_,i)=>'In May, '+(12+i)+' visitors joined the garden tour.').join('\n\n')+'\n\nThe souvenir shop is blue.');
  return db;
}
test('local comparison is distinct from the screened results, search changes and pins',()=>{
  const db=tour(),slide={id:'s',title:'Garden',body:''};
  assert.deepEqual(db.discover(tourQuery),[]);
  const hits=db.search(tourQuery),all=db.discover(tourQuery);
  assert.deepEqual(all.map(r=>r.kind),['match','match','match','eligible','eligible','eligible','eligible','inspect']);
  assert.deepEqual(db.discover('changed'),[]);
  const fourth=all[3].id;
  for(const ids of [[],[fourth,fourth],[fourth,all[4].id,all[5].id],[all[0].id],[fourth,all[7].id]]){
    assert.throws(()=>db.refocus(tourQuery,ids));
  }
  assert.throws(()=>db.refocus('different',[fourth]));
  for(const row of all.slice(3))assert.throws(()=>db.request(slide,tourQuery,[row.id]),/search results/);
  const text=db.request(slide,tourQuery,[hits[0].id]);
  const reply={...JSON.parse(text.split('\n\n').at(-3)),status:'supported',body:hits[0].text,citations:[1],question:''};
  all[3].text='Edited in comparison';
  assert.equal(db.review(slide,reply).canApply,false);
  const focused=db.refocus(tourQuery,[fourth,all[4].id]);
  assert.equal(focused.length,3);
  assert.equal(focused[0].id,fourth);
  assert(!focused[0].text.includes('Edited'));
  assert.throws(()=>db.review(slide,reply),/stale/);
  assert.throws(()=>db.request(slide,tourQuery,[hits[2].id]),/search results/);
  const next=db.request(slide,tourQuery,[fourth]);
  assert.deepEqual(JSON.parse(next.split('\n\n').at(-1)).passages.map(r=>r.text),[focused[0].text]);
  const check=db.review(slide,{...reply,request:JSON.parse(next.split('\n\n').at(-3)).request,body:focused[0].text});
  assert(!check.canApply);
  assert.equal(slide.body,'');
  assert.deepEqual(db.search(tourQuery),hits);
  db.remove('d1');
  assert.deepEqual(db.discover(tourQuery),[]);
  assert.throws(()=>db.refocus(tourQuery,[fourth]));
});
test('comparison respects named scope, canceled searches and weak local scores',()=>{
  const db=create(),q='When was the iOS launch in France?';
  db.add('Launch','The iOS launch in Spain was on 19 May.\n\nThe iOS launch in France was on 20 May.\n\nThe Android launch in France was on 22 May.');
  db.search(q);
  assert.deepEqual(db.discover(q).map(r=>r.id),['d1-2']);
  const request=db.prepareSemantic(q).request;
  assert.deepEqual(db.discover(q),[]);
  db.applySemantic(q,{format:'tone-embedding-scores-v1',request,scores:[0.99,0.1,0.98]});
  assert.deepEqual(db.discover(q).map(r=>r.id),['d1-2']);
  db.cancel();
  assert.deepEqual(db.discover(q),[]);
  db.clear();
  assert.deepEqual(db.discover(q),[]);
});
function probe(question,quote){
  const db=create(),slide={id:'q',title:'Review',body:''};
  db.add('Fictional example',quote);
  const search=create();
  search.add('Fictional example',quote);
  const found=search.search(question).length>0;
  if(!found)assert.throws(()=>search.request(slide,question,['d1-1']),/search results/);
  search.clear(); // The selection and the independent quote guard are tested separately.
  const template=JSON.parse(db.request(slide,question,['d1-1']).split('\n\n').at(-3));
  const result=db.review(slide,{...template,status:'supported',body:quote,citations:[1],question:''});
  db.clear();
  return {found,eligible:result.canApply};
}
test('scope details cannot be removed by a close topic match',()=>{
  const examples=[
    ['Which store had the highest return rate?', 'The store reported 24 returns.'],
    ['Which branch had the higher rate?', 'Branch A had the lowest rate of 5%.'],
    ['Which branch had the higher service rate?', 'The cost increased by 6% at branch A and revenue fell by 3% at branch B.'],
    ['Which branch had the higher service rate?', 'The refund rates were 6% at branch A and 3% at branch B.'],
    ['Which branch had the highest rate?', 'Branch A had a higher rate of 5%.'],
    ['一号线有多少次停机？','十一号线有三次停机。'],
    ['１號線有多少次停機？','１１號線有三次停機。'],
    ['What was the half-day weekend price?', '週末全日租金為 800 元。'],
    ['What was the full-day weekday price?', '週末全日租金為 800 元。'],
    ['三号线晚班有几个样品通过检测？','三号线早班有 48 个样品通过检测。'],
    ['三号线晚班有几个样品通过检测？','二号线晚班有 48 个样品通过检测。'],
    ['五月共收到幾宗投訴？','五月共收到 32 宗申請。']
  ];
  for(const [query,text] of examples)assert.deepEqual(probe(query,text),{found:false,eligible:false});
});
test('a different numbered production line is not counterevidence',()=>{
  const db=create(),slide={id:'s',title:'Service',body:''};
  const q='1号线有多少次停机？';
  db.add('Report','1号线有3次停机。\n\n2号线有7次停机。');
  const [hit]=db.search(q);
  const template=db.request(slide,q,[hit.id]).split('\n\n').at(-3);
  const reply={...JSON.parse(template),status:'supported',body:hit.text,citations:[1],question:''};
  assert.equal(db.review(slide,reply).canApply,true);
});
test('conflict checks cover other pins and a second statement in the cited passage',()=>{
  const q='What was the total for school desks repaired in July 2025?';
  const claim='The repair log lists 345 school desks repaired in July 2025.';
  const other='The logistics report shows 354 school desks repaired in July 2025.';
  for(const selection of ['one','both','combined']){
    const db=create(),slide={id:'s',title:'Furniture',body:''};
    db.add('Inventory',claim+(selection==='combined'?' ':'\n\n')+other);
    const hits=db.search(q);
    assert.equal(hits.length,selection==='combined'?1:2);
    const ids=selection==='both'?hits.map(r=>r.id):['d1-1'];
    const template=db.request(slide,q,ids).split('\n\n').at(-3);
    const reply={...JSON.parse(template),status:'supported',body:claim,citations:[ids.indexOf('d1-1')+1],question:''};
    assert.equal(db.review(slide,reply).canApply,false);
    assert.throws(()=>db.accept(slide,reply));
  }
});
test('totals attributed to different logs stay disputed even after an author moves a result',()=>{
  const db=create(),slide={id:'s',title:'Service',body:''};
  const q='How many bicycles were rented in June?';
  const lines=['sales','rental','dispatch','service'].map((label,i)=>
    'The '+label+' log lists a total of '+(i===2?44:43)+' bicycles rented in June.');
  db.add('Records',lines.join('\n\n'));
  db.search(q);
  const other=db.discover(q).find(r=>r.kind==='eligible');
  const [r]=db.refocus(q,[other.id]);
  const template=db.request(slide,q,[r.id]).split('\n\n').at(-3);
  const reply={...JSON.parse(template),status:'supported',body:r.text,citations:[1],question:''};
  assert.equal(db.review(slide,reply).canApply,false);
  assert.throws(()=>db.accept(slide,reply));
});
// Paired counterexamples guard both false exclusions and unsafe approvals.
for(const [q,yes,...no] of [
 ['What share of parcels were picked up within 48 hours?', 'Of the parcels, 63% were collected within 48 hours.', 'Of the parcels, 63% were selected for inspection within 48 hours.', 'Of the parcels, 63% were collected within 24 hours.'],
 ['How many wholesale customers bought fruit in June?', 'In June, 64 wholesale customers bought fruit.', 'In June, 64 retail customers bought fruit.'],
 ['How many reduced-price tickets were sold?', 'The venue sold 32 discounted tickets.', 'The venue sold 32 full-price tickets.'],
 ['How many monthly passes were sold?', 'Riders purchased 31 monthly passes.', 'Riders purchased 31 daily passes.', 'Riders were offered 31 monthly passes.'],
 ['How many repair bookings did customers cancel?', 'Customers cancelled 12 repair appointments.', 'Customers made 12 repair appointments.'],
 ['What was the average unit price of pillowcases purchased in the coastal district?', '滨海区采购的枕套平均单价为12元人民币。','内陆区采购的枕套平均单价为12元人民币。','滨海区采购的浴巾平均单价为12元人民币。'],
 ['How many bath towels were purchased in the coastal district?', '滨海区共购入78条浴巾。','内陆区共购入78条浴巾。','滨海区共购入78条床单。','滨海区共退回78条浴巾。'],
 ['东区订单平均需要多少分钟才能送达？','东区订单平均配送时长为32分钟。','东区订单平均等候时长为32分钟。','西区订单平均配送时长为32分钟。'],
 ['How many people requested a refund?', '共有52人申請退款。','共有52人報名。','共有52人收到退款。'],
 ['How many training classes started in March?', '三月開辦了7個培訓班。','三月培訓班共有7人報名。'],
 ['How many office chairs were repaired on the first visit?', 'Crews fixed 72 office chairs on the first visit.', 'Crews fixed 72 desks on the first visit.', 'Crews inspected 72 office chairs on the first visit.'],
 ['What was the goal for new annual subscriptions?', 'The plan called for 250 new annual subscriptions.', 'The team recorded 250 new annual subscriptions.', 'The plan called for 250 renewals.']
])pair('Meaning check · '+q,q,yes,...no);
test('distinguish the actor and the equipment from a location',()=>{
  assert(!probe('How many grants did German staff approve in May?',
    'The council approved 35 grants in Germany in May.').eligible);
  assert(!probe('What was the median repair time for Italian M8 machines?',
    'Italian technicians took a median of 12 days to repair M8 machines.').eligible);
});
test('planned, reserved and in-person demonstrations do not count as completed webinars',()=>{
  const q='How many online product demos did the team complete in June?';
  for(const text of ['六月預約了12場線上產品演示。','六月完成了22場現場產品演示。','六月計劃完成30場線上產品演示。'])
    assert(!probe(q,text).eligible);
});
pair('a collection deadline requires the collection action and the right weekday',
  'How late can guests pick up keys on Sundays?',
  'Guests can collect keys until 9 pm on Sundays.',
  'Guests can collect keys until 9 pm on Tuesdays.',
  'We processed 29 requests on Sundays.');
pair('charge questions require a fee with its currency',
  'How much does the agency charge for a home visit?',
  'The fee for a home visit is HK$350.',
  'The agency offers 12 home visits.',
  'The fee for a consultation is HK$350.');
pair('a duration cannot substitute for a price or a different time unit',
  'How many hours does the course take?',
  'The course takes 6 hours.',
  'The course takes 6 days.');
pair('an elapsed period follows the event',
  'How soon after completion are digital certificates issued?',
  '結業後三個工作日內發放電子證書。',
  '完成課程的學員共120人。');
pair('the issuing desk must be a place',
  '訪客在哪裡領取臨時門卡？',
  '訪客到接待處領取臨時門卡。',
  '訪客在本月登記了50次。');
pair('item count per bundle is different from an order quantity',
  'How many small cartons come in one bundle?',
  'The supplier packs small cartons in bundles of 42.',
  'A customer ordered 42 small cartons.');
pair('a reviewer is distinct from a recorded amount',
  '报损单由谁审核？','仓库主管审核报损单。','本月报损单有38份。');
test('scope and answer units still apply to plausible figures and authorities',()=>{
  for(const [q,text] of [
    ['How many new subscribers did the club gain?', 'The club gained 39 new monthly subscribers.'],
    ['Who approves urgent packaging orders?', 'The coordinator signs off on rush orders for equipment.'],
    ['Who approves urgent packaging orders?', 'The supervisor signs off on urgent packaging invoices.'],
    ["How long is the recipe club's free trial for new members?",'New members can try the sports club free for 10 days.'],
    ['What is the class size limit for the advanced customer service course?', '客服进阶课程每班限收20元。']
  ])assert.equal(probe(q,text).eligible,false,text);
});
pair('A timetable cannot establish travel duration even with an adjacent date',
  'How long does the museum shuttle ride take?',
  'The museum shuttle ride takes 18 minutes.',
  '美術館每天晚上九點開出當天最後一班車。');
pair('Frequency needs a schedule for the requested activity',
  'How often do staff clean the display cases?',
  'Staff clean the display cases twice a week.',
  'Staff cleaned 45 display cases in June.');
pair('Distinguish causes from counts and rankings from individual reasons',
  'What was the most common reason for leaving the program?',
  'The most common reason for leaving the program was relocation.',
  'The program reported 54 departures.',
  'One member cited relocation as a reason for leaving the program.');
pair('Do not offer an incident report as evidence of the packaging material',
  'Which packaging material did the warehouse test?',
  'The warehouse tested paper as a packaging material.',
  'The warehouse logged 41 returns.');
pair('A location must match the requested action',
  '客户在哪里提交延长租期的申请？',
  '客户可在服务台提交延长租期的申请。',
  '客户可在服务台领取备用设备。');
pair('A comparison between delivery and order units needs explicit evidence',
  'How many orders shipped in March?',
  'In March, 39 orders shipped.',
  'In March, 39 shipments left the depot.');
pair('Attach a category modifier only when it matches the counted orders',
  'How many furniture orders arrived damaged?',
  'The store received 24 furniture orders that arrived damaged.',
  'The store received 24 furniture orders in good condition.',
  'The store received 24 damaged appliances and some furniture orders.');
pair('Require the inspection outcome and its stage',
  'How many containers passed inspection after cleaning?',
  'After cleaning, 64 containers passed inspection.',
  'Before cleaning, 64 containers passed inspection.',
  'After cleaning, 64 containers failed inspection.');
pair('A service that costs nothing does not establish an additional charge',
  '租赁设备晚还一天要额外付多少钱？',
  '租赁设备逾期归还一天收取 50 元滞纳金。',
  '租赁设备租金一天 50 元。');
pair('A count of carry-on bags needs a free allowance',
  'How many bags can a visitor bring at no extra charge?',
  'Each visitor can bring two bags for free.',
  'Each visitor can bring two bags for an extra charge.');
pair('Free membership is different from paid acquisition',
  'How many people joined the art club as paying members in March?',
  'The March report lists 47 new paid art club members in total.',
  'The March report lists 47 new free art club members.',
  'The March report lists 47 existing paid art club members.');
pair('Require the pickup channel and completed orders',
  '門市完成了多少宗網上訂購到店領取的訂單？',
  '門市共完成了 65 宗網店自取訂單。',
  '門市共完成了 65 宗網店外送訂單。');
pair('Ordering lead times refer to days before collection',
  '取貨前多少天要提交訂單？',
  '顧客須在取貨前至少五天下單。',
  '顧客可在取貨後五天內退貨。');
pair('A frequency cannot supply a total amount spent on a different channel',
  'How much did the team spend on radio advertising in May?',
  'The team spent $350 on radio spots in May.',
  'The team spent $350 on television advertising in May.');
pair('An approved capital allocation is distinct from expenditure',
  'How much capital spending was approved for the depot?',
  'The finance committee recorded an approved capital budget of $810,000 for the depot.',
  'The depot spent $810,000 on operations.',
  'The proposed capital budget for the depot was $810,000.');
test('Repeated counts cannot crowd a competing figure out of the three choices',()=>{
  const rows=['The review shows 41 visitors attended the fair in June.',
    'The report shows 41 visitors attended the fair in June.',
    'The tally shows 41 visitors attended the fair in June.',
    'The ledger shows 34 visitors attended the fair in June.'];
  const q='How many visitors attended the fair in June?';
  for(const offset of [0,1,2,3]){
    const db=create(),slide={id:'f',title:'Fair',body:''};
    const input=rows.slice(offset).concat(rows.slice(0,offset));
    db.add('Records',input.join('\n\n'));
    const hits=db.applySemantic(q,{format:'tone-embedding-scores-v1',request:db.prepareSemantic(q).request,
      scores:input.map(r=>r.includes('34')?0.72:0.99)});
    assert.equal(hits.length,3);
    assert(hits.some(h=>h.text.includes('34')));
    const selected=hits.find(h=>h.text.includes('41'));
    const prompt=db.request(slide,q,[selected.id]);
    const parts=prompt.split('\n\n');
    assert.deepEqual(JSON.parse(parts.at(-1)).passages.map(p=>p.text),[selected.text]);
    const result=db.review(slide,{...JSON.parse(parts.at(-3)),status:'supported',body:selected.text,citations:[1],question:''});
    assert.equal(result.canApply,false);
    assert.equal(slide.body,'');
  }
});
pair('A departure interval cannot establish travel time',
  'How long does the museum shuttle ride take?',
  'A museum shuttle ride takes 16 minutes.',
  'The museum shuttle departs every 18 minutes.',
  '博物館接駁車每十分鐘一班。');
pair('A club membership cannot establish registration for a workshop',
  'How many people signed up for the art club workshop in March?',
  'In March, 36 people registered for the art club workshop.',
  'In March, 36 people joined the art club.');
pair('A media channel retains its scope across equivalent terms',
  'How much did the team spend on radio advertising in May?',
  'The team spent $350 on radio ads in May.',
  'The team spent $350 on radio equipment in May.');
test('Hold a cohort date or a defect subtype that cannot support the broader count',()=>{
  assert.equal(probe('五月把優惠碼分享給朋友的顧客有多少人？','五月有 89 名顧客取得優惠碼，其中 52 人曾把優惠碼分享給朋友。').eligible,false);
  assert.equal(probe('How many machines had an incorrectly fitted seal replaced in June?',
    '六月有 15 台机器更换了装反的密封圈。').eligible,false);
});
pair('A late fee must apply to the requested item and duration',
  '按租赁方案，一台相机晚还一天要额外付多少钱？',
  '租赁方案规定相机逾期归还一天收取 35 元滞纳金。',
  '租赁方案规定相机逾期归还三天收取 75 元滞纳金。');
pair('Require the item rather than just the price adjective',
  'What was the average replacement cost per damaged glass order?',
  'Replacing a damaged glass order cost an average of $18.',
  'The average cost per damaged food order was $18.');
test('Narrow equipment evidence stays visible while the broader claim is held',()=>{
  const text='三月工人在 17 台水泵上发现密封垫装反，其中 12 台当班完成密封垫更换。';
  const db=create(),slide={id:'s',title:'Inspection',body:''};
  db.add('Log',text);
  for(const [q,eligible] of [
    ['How many pumps had an incorrectly fitted gasket replaced during the same shift in March?',false],
    ['How many water pumps found with a reversed gasket in March had the gasket replaced during the same shift?',true]
  ]){
    const hits=db.applySemantic(q,{format:'tone-embedding-scores-v1',request:db.prepareSemantic(q).request,scores:[.95]});
    assert.equal(hits.length,1);
    const request=JSON.parse(db.request(slide,q,[hits[0].id]).split('\n\n').at(-3)).request;
    assert.equal(db.review(slide,{request,status:'supported',citations:[1],body:text,question:''}).canApply,eligible);
  }
});
pair('A historical frequency can be a count of events over the named month',
  'How often was the catalogue request form opened in March?',
  'Readers opened the catalogue request form 245 times in March.',
  'In March the catalogue request form had 245 subscribers.',
  'Staff deleted the catalogue request form three times in March.',
  'Readers opened the catalogue request form 245 times in April.');
function pair(name,question,direct,...related){
  test(name,()=>{
    assert.deepEqual(probe(question,direct),{found:true,eligible:true},direct);
    for(const quote of related)assert.equal(probe(question,quote).eligible,false,quote);
  });
}
pair('A cost share needs a funding source and the correct denominator',
  'What portion of autumn concert costs came from ticket sales?',
  'Box office receipts covered 25% of autumn concert expenditure.',
  'Box office receipts covered 25% of autumn concert revenue.',
  'Sponsorship covered 25% of autumn concert costs.',
  'Ticket sales covered 25% of the surplus after deducting autumn concert costs.',
  'Ticket sales and donations together covered 25% of autumn concert costs.',
  'The autumn concert spent 25% of ticket sales on costs.',
  'Box office receipts are projected to cover 25% of autumn concert costs.',
  'Box office receipts covered 25% of spring concert costs.');
pair('Expense requests preserve tax basis, item and reporting quarter',
  'What did the shop spend on wool in the final quarter, excluding tax?',
  'The shop paid GBP 480 before tax for wool in the final quarter.',
  'The shop paid GBP 480 including tax for wool in the final quarter.',
  'The shop paid GBP 480 for wool in the final quarter.',
  'The shop paid GBP 480 before tax for cotton in the final quarter.',
  'The shop paid GBP 480 before tax for wool in the first quarter.',
  'The shop budgeted GBP 480 before tax for wool in the final quarter.');
pair('Keep the complete purchase item and direction of payment',
  'What did the company spend on oat milk excluding tax?',
  'The company paid EUR 790 before tax for oat milk.',
  'The company paid EUR 790 before tax for tea.',
  'The contractor paid the company EUR 790 before tax for oat milk.',
  'The company paid EUR 790 before tax for oat biscuits.');
pair('Quarter labels and tax qualifiers refer to the same transaction',
  'What did the company spend on paint in the third quarter, including VAT?',
  'In Q3 the company spent EUR 500 on paint, VAT included.',
  'After the third quarter the company spent EUR 500 on paint, VAT included.',
  'In Q3 the company spent EUR 500 on paint, excluding VAT.');
pair('A restart in the named month does not establish the original pause month',
  'How many subscribers resumed deliveries after putting their plans on hold in June?',
  'Of the subscribers who paused in June, 17 resumed deliveries.',
  'In June, 17 subscribers resumed deliveries after a pause in May.',
  'Of the subscribers who paused in June, 17 resumed classes.');
pair('A pause cohort must count the people who restarted',
  'How many subscribers resumed service after putting their plans on hold in June?',
  'Of the subscribers who paused in June, 21 later resumed service.',
  'Of the subscribers who paused in June, 21 service centres resumed work.',
  'Of the subscribers who paused in June, 21 later resumed work.',
  'In June, 21 subscribers paused their plans.',
  'Of the subscribers who paused in May, 21 later resumed service.',
  'Of the subscribers who paused in June, 21 planned to resume service.');
pair('An explicit trigger can establish a start without a calendar date',
  'When does the review period start?',
  'The review period begins when a reviewer opens the file.',
  'The review period ends when a reviewer opens the file.',
  "The review period doesn't start when a reviewer opens the file.",
  'The review period is still under discussion.',
  'The warranty begins when a reviewer opens the file.');
pair('A modal may is not a date, but a named month still constrains the answer',
  'What is the latest time a customer may edit an order?',
  '顧客最遲可在當天下午 2 時修改訂單。',
  '訂單配送從當天下午 2 時開始。',
  'Customers may edit an order at any time.',
  'Customers cannot edit an order until 2 pm.',
  'Orders can be edited by managers at 5 pm.',
  'Orders submitted by 2 pm can be edited from 5 pm.',
  'Customers may edit an order beginning at 2 pm.');
pair('A coverage request is different from a fee amount',
  'Which delivery option is included in the basic service fee?',
  'The basic fee covers collection from a local pickup point.',
  'The basic fee is EUR 8.',
  'The basic fee does not include delivery.',
  "The basic fee doesn't include delivery.",
  'The basic fee includes packaging and the premium fee covers delivery.',
  'The basic fee covers packaging.',
  'Delivery is included in the premium fee.');
test('Keep a true calendar May, requested prices and cross-language reasons',()=>{
  assert(!probe('What was the cost in May?','The cost in April was USD 100.').eligible);
  assert(!probe('What is the delivery fee?','The basic fee covers delivery.').eligible);
  assert(probe('What was the labour cost for fitting chairs?','Installation labour cost GBP 850 in total.').eligible);
  assert(probe('工作坊為甚麼搬到室內？','The workshops moved indoors because rain was expected.').found);
});
pair('Cost allocation must be a share of expenditure in the right category',
  'What percentage of operating costs went towards equipment repairs?',
  'Equipment repairs accounted for 15% of operating expenses.',
  'Equipment repairs accounted for 15% of sales.',
  'Cleaning accounted for 15% of operating expenses.',
  'The company spent USD 425 on equipment repairs.');
pair('Chinese cost proportions are ratios even when the question contains 多少',
  '活動的總開支中，交通費佔了多少比例？',
  '交通費在活動全部開支中佔了 18%。',
  '活動的交通費合計為 3600 元。',
  '住宿費在活動全部開支中佔了 18%。');
pair('An event trigger needs a condition',
  'Which event starts the first week of the course?',
  'The first week of the course begins when the tutor releases the workbook.',
  'The first week of the course began on 9 May.');
pair('A relative deadline needs the right direction and reference',
  'How far ahead of departure must passengers request assistance?',
  '乘客須在出發前 12 小時申請協助。',
  '乘客須在購票後 12 小時申請協助。',
  '乘客須在購票前 12 小時申請協助。');
pair('Chinese business days keep the triggering event',
  '收到通知后，申请人须在多久内回复？',
  '申请人须在收到通知后的 3 个工作日内回复。',
  '申请人须在开课前 3 个工作日回复。');
pair('A lapsed membership differs from an on-time renewal',
  'How many former members rejoined in May after their membership lapsed?',
  'In May 15 former members returned after a lapse in membership.',
  'In May 45 members renewed before their membership expired.');
pair('A bilingual package question needs an included service',
  '基本套餐已包哪項服務？',
  'The basic package includes an inspection.',
  'The basic package is priced at HKD 950.');
pair('Do not treat sales tax as sales revenue',
  '工作室购买设备实际支付的含税金额是多少？',
  'The studio paid a total of USD 560 for equipment with sales tax included.',
  'The studio spent USD 500 on equipment before sales tax.');
pair('A narrower cost base changes the percentage',
  'What share of the event costs went to banner printing?',
  'Banner printing accounted for 12% of the event costs.',
  'Banner printing accounted for 12% of the event printing costs.');
pair('A refund percentage belongs to the named expense',
  'What percentage of the venue rental costs did the organiser reimburse?',
  'The organiser reimbursed 50% of the venue rental costs.',
  'The organiser reimbursed 50% of the venue cleaning costs.',
  'The organiser paid 50% of the venue rental costs.');
pair('At least establishes a lower bound, not an upper bound',
  'What is the minimum number of confirmed bookings needed?',
  'We require at least 6 confirmed bookings.',
  'We accept at most 6 confirmed bookings.');
pair('Keep a Chinese cohort qualifier between the number and the unit',
  '本月有多少名曾經停訂的會員恢復付費會籍？',
  '本月有 17 名曾經停訂的會員恢復了付費會籍。',
  '本月有 17 名會員恢復了付費會籍。');
pair('Check-in closing differs from opening across languages',
  '星期六最晚幾點可以報到？',
  'Check-in on Saturday closes at 11:30 am.',
  'Check-in on Saturday opens at 11:30 am.');
pair('Preserve version, trigger and tax qualifiers',
  'What is the deadline for the revised report?',
  'The revised report must be filed by 2 March.',
  'The first draft must be filed by 2 March.');
pair('Fee coverage must address tax when asked',
  'Does the package fee include sales tax?',
  'The package fee includes sales tax.',
  'The package fee includes training.');
pair('For rates, preserve the requested printed item',
  'What tax rate applies to printed programmes?',
  '印刷場刊適用 5% 的稅率。',
  '印刷海報適用 5% 的稅率。');
pair('Check the start of the event, not the end',
  '比賽必須等誰發出信號才能開始？',
  '比賽必須等裁判發出信號才能開始。',
  '比賽結束時由裁判發出信號。');
pair('A completed booking is distinct from finishing a class or a planned reservation',
  'How many completed class bookings were recorded in April?',
  'In April, we recorded 51 completed class bookings.',
  'In April, 51 students completed their classes.',
  'We aimed for 51 completed class bookings in April.');
pair('A modal verb does not supply a calendar month',
  'Who may authorise additional evening classes?',
  'The supervisor can approve additional evening classes.',
  'The supervisor reviews additional evening classes.');
pair('A Chinese rate needs a rate and a matching population',
  '網店訪客的轉換率是多少？','網店訪客的轉換率為5%。',
  '網店訪客人數為500人。','門市訪客的轉換率為5%。');
pair('Count paid orders only',
  '今年收到多少笔已付款订单？','今年收到65笔已付款订单。',
  '今年收到65笔未付款订单。','今年收到65笔订单。');
pair('Approval does not identify the number of requests processed',
  'How many requests were processed in June?',
  'The team processed 35 requests in June.',
  'The team approved 25 requests in June.');
pair('Distinguish a sales target from the final bill',
  'What was the final printing bill?',
  'Printing expenditure came to GBP 310.',
  'We printed 310 posters.');
pair('Keep sales channels distinct even when selling the same item',
  '網店售出多少本攝影集？','網店售出89本攝影集。',
  '門市售出89本攝影集。','網店售出89本小說。');

test('Local evidence does not enter the request when another source is pinned',()=>{
  const db=create(),slide={id:'a',title:'Draft',body:''};
  const question='Who alone can approve contract discounts?';
  const a='Only the director can approve contract discounts.';
  const b='The handbook assigns exclusive approval of contract discounts to the controller.';
  db.add('Source',[a,b].join('\n\n'));
  assert.equal(db.search(question).length,2);
  for(const both of [true,false]){
    const text=db.request(slide,question,both?['d1-1','d1-2']:['d1-1']);
    assert.equal(text.includes(b),both);
    const reply={...JSON.parse(text.split('\n\n').at(-3)),body:a,citations:[1],question:'',status:'supported'};
    const result=db.review(slide,reply);
    assert.equal(result.canApply,false);
    assert.deepEqual(result.conflicts,both?[2]:[]);
    assert.throws(()=>db.accept(slide,reply));
    assert.throws(()=>db.startMeaning(slide,reply));
  }
  assert.equal(slide.body,'');
});
test('Scoped exclusions stay local, expire and cannot justify a quote',()=>{
  const db=create(),slide={id:'b',title:'Scope',body:''};
  const q='What was net profit in April?',other='April revenue was USD 500.';
  db.add('Source','April net profit was USD 40.\n\n'+other);
  const hits=db.applySemantic(q,{request:db.prepareSemantic(q).request,format:'tone-embedding-scores-v1',scores:[.78,.95]});
  assert.equal(hits.length,1);
  const hidden=db.excluded(q);
  assert.equal(hidden.length,1);
  assert.equal(hidden[0].text,other);
  hidden[0].text='tampered';
  assert.equal(db.excluded(q)[0].text,other);
  assert.deepEqual(db.excluded('other'),[]);
  db.cancel(true);
  assert.throws(()=>db.request(slide,q,[hits[0].id,hidden[0].id]),/search results/);
  const prompt=db.request(slide,q,[hits[0].id]);
  assert(!prompt.includes(other));
  const reply={...JSON.parse(prompt.split('\n\n').at(-3)),body:hits[0].text,citations:[1],question:'',status:'supported'};
  const second=db.startMeaning(slide,reply);
  assert(!second.meaning.prompt.includes(other));
  db.cancel();
  assert.throws(()=>db.request(slide,q,[hits[0].id,hidden[0].id]),/search results/);
  db.prepareSemantic(q);
  assert.throws(()=>db.request(slide,q,[hidden[0].id]),/search results/);
  db.remove('d1');
  assert.deepEqual(db.excluded(q),[]);
  db.add('Launch','Spain launched iOS on 14 May.\n\nFrance launched Android on 12 May.');
  const launch='When did France launch iOS?';
  assert.deepEqual(db.search(launch),[]);
  assert.deepEqual(db.excluded(launch),[]);
});
test('The same day of two different months remains a conflict',()=>{
  const db=create(),slide={id:'c',title:'Dates',body:''};
  const lines=['The store opened on 14 July.','The store opened on 14 August.'];
  db.add('Dates',lines.join('\n\n'));
  const request=db.request(slide,'When did the store open?',['d1-1','d1-2']);
  const reply={...JSON.parse(request.split('\n\n').at(-3)),body:lines[0],citations:[1],question:'',status:'supported'};
  assert.deepEqual(db.review(slide,reply).conflicts,[2]);
});
pair('Permission must be granted to the named actor',
  'Who can approve refunds?', 'The manager can approve refunds.',
  'The clerk was denied permission to approve refunds.',
  'The clerk is awaiting approval for refunds.',
  'The manager submitted refunds for approval.');
pair('Receiving a form does not prove a response',
  'How many customers returned the survey?',
  '70 customers returned the survey.',
  '70 customers received the survey.');
pair('A final location supersedes the planned site and 地點 is a location',
  '最終安排在哪裏登船？','最終登船地點為南碼頭。','原定在北碼頭登船。');
pair('A rescheduled date needs evidence of the change',
  '延期後的截止日期是哪一天？','截止日期延至2026年8月14日。','原定於2026年8月10日截止。');
test('Do not settle disputes by selecting a single signatory, approver, venue, date or charge',()=>{
  for(const [q,a,b] of [
    ['Who signed the transfer?', 'Sam signed the transfer.', 'The sole signatory for the transfer was Jo.'],
    ['誰作最後批准？','最終批准交易的是陳先生。','最終批准交易的是李小姐。'],
    ['Which room hosted the meeting?', 'Room A hosted the meeting.', 'Room B hosted the meeting.'],
    ['安裝是哪天完成的？','安裝完成日期為2025年4月5日。','安裝完成日期為2025年4月6日。'],
    ['What was the total charge?', 'The final invoice lists a total charge of GBP 720.', 'The total charge was GBP 735.']
  ]){
    const db=create(),slide={id:'z',title:'Conflict',body:''};
    db.add('Test',a+'\n\n'+b);
    const hits=db.applySemantic(q,{request:db.prepareSemantic(q).request,format:'tone-embedding-scores-v1',scores:[.94,.95]});
    assert.equal(hits.length,2,q);
    for(const hit of hits){
      const text=db.request(slide,q,[hit.id]);
      const reply={...JSON.parse(text.split('\n\n').at(-3)),body:hit.text,citations:[1],question:'',status:'supported'};
      const review=db.review(slide,reply);
      assert.equal(review.canApply,false,q);
      assert.match(review.notes.join(' '),/unpinned/,q);
      assert.throws(()=>db.accept(slide,reply));
    }
  }
});

// Regressions for the meaning of the requested answer, including manual pins.
pair('A denominator definition does not require an invented percentage',
  '哪一組人是報名轉換率的分母？','報名轉換率的分母是所有參觀者。',
  '報名轉換率為34%。','購買完成率的分母是所有參觀者。');
pair('An actual fee requires a payment to the specified recipient',
  'How much did the school actually pay external instructors?',
  'The school paid external instructors a total of HK$7,200 for the weekend.',
  'The school budgeted HK$8,000 for external instructors.',
  'The school paid contractors HK$7,200 for repairs.',
  'There were 180 paid places in the workshop.');
pair('Employee assignments must address the requested work',
  '誰獲委派收集意見表？','大會委派了小林收集意見表。','大會委派小林開門。');
pair('A survey total can appear as the denominator of a subgroup',
  'How many weekday passengers took part in the July survey?',
  'In the July survey, 21 of the 67 weekday passengers surveyed cycled.',
  'The July survey invited 80 weekday passengers.',
  'The July survey counted 31 weekend passengers.');
pair('Reservations of tickets can describe inventory',
  'How many tickets did the office reserve for walk-ins?',
  'The office held back 31 tickets for walk-ins.',
  'The office sold 64 tickets to walk-ins.',
  'The office held back 31 tickets for sponsors.');
pair('Total due is distinct from returns received',
  'How many loans were due in April, including those returned late?',
  'Of the 315 loans due in April, 290 came back on time.',
  'In April borrowers returned 290 loans.');
pair('Attempts must match the requested round',
  'How many devices passed on the second attempt?',
  'On their second attempt, 14 devices passed.',
  'On their first attempt, 24 devices passed.');
pair('The event week cannot come from a forecast',
  'In which week did costs fall?',
  'Costs fell in week three.',
  'Costs were expected to fall in week two.',
  'In March, costs fell by 5%.');
pair('The refundable amount needs a deposit value',
  'What refundable amount is required for each rental?',
  'The refundable deposit is USD 20 for each rental.',
  'The first rental requires board approval.');
pair('Keep gross receipt counts distinct from inspection batches',
  '上月共收到了多少册图书？','上月实际回收图书11,200册。',
  '上月回收的图书有9,000册送检。','上月回收图书支付物流费300元。');
pair('Survey respondents and the assigned organisation are different answers',
  'Which organisation supplied volunteer electricians?',
  'The college supplied volunteer electricians.',
  'The college supplied volunteers for catering.',
  'The electricians served 92 visitors.');
pair('Completion of registration is not completion of a course',
  '截至報名結束，共有多少人完成實名登記？',
  '報名截止時共有560人完成實名登記。',
  '報名截止時共有560人完成課程。');
pair('An earlier population may define a rate, a different metric cannot',
  'What was the denominator for the attendance rate?',
  'The denominator for the attendance rate was all registered students.',
  'The denominator for the completion rate was all registered students.');
pair('Survey response alone does not establish attendance',
  'How many people attended the event according to the survey?',
  'According to the survey, 75 people attended the event.',
  '150 people responded to the survey about the event.');
pair('Web traffic is distinct from physical attendance',
  'How many visitors attended the festival?',
  'The organisers counted 800 distinct visitors at the festival.',
  'The festival recorded 800 unique visitors to its landing page.');
pair('Ticket quantities and currency allocations must stay separate',
  'How many tickets did the team reserve for walk-ins?',
  'The team reserved 50 tickets for walk-ins.',
  'The team reserved USD 50 for tickets for walk-ins.');
pair('An assigned collector may not have completed the pickup',
  'Which organization collected the parcel?',
  'West Centre collected the parcel at the gate.',
  'The team assigned West Centre to collect the parcel.');
pair('An explicit assignment can answer an assignment question across languages',
  'Hilltown 主辦方委派誰收集意見表？',
  'The Hilltown team assigned Kim to collect the feedback forms.',
  'The Hilltown team assigned Kim to distribute the feedback forms.');
pair('A scheduled break is a duration, not a start time',
  'How many minutes are scheduled for the workshop?',
  'The team scheduled 35 minutes for the workshop.',
  'The team scheduled the workshop for 10:30 a.m.');
pair('A final refund total is distinct from the approved budget',
  'How much did the club pay out in ticket refunds?',
  'The treasurer recorded a final ticket refund total of £320.',
  'The club budgeted £320 for ticket refunds.');
pair('Samples collected and samples passing a test are separate counts',
  '月湖的水样中有多少份通过了实验室初检？',
  '月湖的水样中有 29 份通过了实验室初检。',
  '调查组在月湖采集了 31 份水样。');

test('Inspect only a current exclusion without authorizing or altering a pending request',()=>{
  const db=create(),slide={id:'p',title:'Quarterly review',body:'Unchanged'};
  const question='What was net profit in April?';
  const correct='April net profit was USD 500.';
  const other='April revenue was USD 700.';
  db.add('Ledger',correct+'\n\n'+other+'\n\nMarch net profit was USD 400.');
  const [hit]=db.search(question);
  const rows=db.excluded(question);
  assert.equal(rows.length,2);
  const id=rows.find(x=>x.text===other).id;
  const template=db.request(slide,question,[hit.id]);
  const view=db.inspectExcluded(question,id);
  assert.equal(view.text,other);
  assert.match(view.reason,/metric|amount|currency/i);
  assert.match(db.inspectExcluded(question,rows.find(x=>x.id!==id).id).reason,/period|date/i);
  view.text='Overwritten';
  assert.equal(db.inspectExcluded(question,id).text,other);
  assert.equal(db.inspectExcluded(question,hit.id),null);
  assert.equal(db.inspectExcluded('Another question',id),null);
  assert(!template.includes(other));
  const answer={...JSON.parse(template.split('\n\n').at(-3)),body:correct,citations:[1],question:'',status:'supported'};
  assert(db.review(slide,answer).canApply);
  const second=db.startMeaning(slide,answer);
  assert(db.inspectExcluded(question,id));
  assert(!second.meaning.prompt.includes(other));
  assert.equal(db.review(slide,answer).canApply,false);
  assert.throws(()=>db.request(slide,question,[id]),/search results/);
  assert.equal(slide.body,'Unchanged');
  db.cancel();
  assert.equal(db.inspectExcluded(question,id),null);
  db.search(question);
  db.remove('d1');
  assert.equal(db.inspectExcluded(question,id),null);
});
test('Inspection respects language, market, minimum E5 score and a changed query',()=>{
  const db=create(),question='What was net profit in France in April?';
  db.add('Ledger','April revenue in France reached EUR 100.\n\nApril net profit in Spain was EUR 20.\n\nApril revenue in France reached EUR 70.');
  db.applySemantic(question,{request:db.prepareSemantic(question).request,format:'tone-embedding-scores-v1',scores:[.88,.98,.62]});
  const [item]=db.excluded(question);
  assert.equal(item.id,'d1-1');
  assert(db.inspectExcluded(question,item.id));
  assert.equal(db.inspectExcluded(question,'d1-2'),null);
  assert.equal(db.inspectExcluded(question,'d1-3'),null);
  db.search('What was revenue in France in April?');
  assert.equal(db.inspectExcluded(question,item.id),null);
  db.clear();
});

test('A fresh search invalidates the first reply and leaves the draft in its own prompt field',()=>{
  const db=create(),query='What was net profit in April?';
  const good='April net profit was USD 320.',hidden='April revenue was USD 950.';
  const slide={id:'p',title:'Review',body:hidden};
  db.add('Ledger',good+'\n\n'+hidden);
  const [hit]=db.search(query);
  assert.equal(db.excluded(query)[0].text,hidden);
  const parts=db.request(slide,query,[hit.id]).split('\n\n');
  const data=JSON.parse(parts.at(-1));
  assert.equal(data.slide.body,hidden);
  assert.deepEqual(data.passages,[{source:1,text:good}]);
  const answer={...JSON.parse(parts.at(-3)),body:good,citations:[1],question:'',status:'supported'};
  assert.equal(db.review(slide,answer).canApply,true);
  db.search('What was revenue in April?');
  assert.throws(()=>db.accept(slide,answer));
  assert.equal(slide.body,hidden);
  db.clear();
});

pair('The shipment action must come from the claim, not the report title',
  'What percentage of orders shipped on the day they were placed in week 7?',
  'The operations report shows 72% of orders left the warehouse on the day they were placed in week 7.',
  'The dispatch log shows 72% of orders were invoiced the day they were placed in week 7.',
  'The target for same-day dispatch was 72% of orders in week 7.',
  'In week 7 we shipped 72% of orders within three days.',
  'In week 8 we shipped 72% of orders on the day they were placed.');
pair('Switching billing periods has a direction and an effective date',
  'How many annual subscribers switched to a monthly plan at expiry in July?',
  'In July, 42 annual subscribers moved to monthly billing when their contracts expired.',
  'In July, 42 monthly subscribers moved to annual billing when their contracts expired.',
  'In July, 42 annual subscribers moved to monthly billing before expiry.');
pair('A return window applies to the requested price tier',
  'How long after delivery could a customer return a discounted jacket in April?',
  'In April we allowed 12 days from delivery for returns of discounted jackets.',
  'In April we allowed 21 days from delivery for returns of full-price jackets.');
pair('A missing document can explain a refusal when the count is reported',
  'How many incoming trucks were refused because documents were missing in week 5?',
  'The tally lists 18 inbound trucks turned away for missing paperwork in week 5.',
  '18 inbound trucks submitted paperwork late in week 5.',
  'The number of trucks turned away for missing paperwork in week 5 was not reported.');
pair('The base for a rate is distinct from a raw number',
  'Which population was used as the base for the June activation rate?',
  'The June activation rate used registered buyers as its denominator.',
  'In June we counted 500 buyers.',
  'The June completion rate used registered buyers as its denominator.');
pair('Adjusting revenue for credits is an accounting definition',
  'Did reported renewal revenue include account credits in May?',
  'In May the team measured renewal revenue after deducting account credits.',
  'In May the team measured renewal revenue after deducting refunds.',
  'The May statement lists account credits beside renewal revenue.');
pair('A prompt needs an explicit trigger',
  'What action caused the upgrade prompt to appear?',
  'A successful export triggered the upgrade prompt.',
  'The upgrade prompt appeared on Tuesday.',
  'A successful export triggered the billing email.');
pair('A numbered delivery bay is a location',
  'Which bay did the depot reserve for receiving chilled goods in week 6?',
  'The depot reserved bay 5 for incoming refrigerated cargo in week 6.',
  'The depot reserved bay 5 for outgoing refrigerated cargo in week 6.',
  'The depot reserved bay 5 for incoming bulk cargo in week 6.');

pair('A cost category needs the same explicit period and item',
  '工厂三季度新增的餐费补贴记在哪个费用科目下？',
  '工厂三季度新增的餐费补贴全部计入员工福利费。',
  '工厂二季度新增的餐费补贴全部计入员工福利费。',
  '工厂三季度新增的差旅补贴全部计入员工福利费。',
  '工厂三季度新增的餐费补贴拟计入员工福利费。',
  '工厂三季度新增的餐费补贴全部计入行政管理费的说法不实。');
test('Disagreeing account names block approval even when only one record is pinned',()=>{
  const q='工厂三季度新增的餐费补贴记在哪个费用科目下？';
  const body='工厂三季度新增的餐费补贴全部计入员工福利费。';
  const review=other=>{
    const db=create(),slide={id:'d',title:'Report',body:''};
    db.add('Ledger',body+'\n\n'+other);
    const text=db.request(slide,q,['d1-1']);
    const answer={...JSON.parse(text.split('\n\n').at(-3)),body,citations:[1],question:'',status:'supported'};
    const result=db.review(slide,answer);
    db.clear();
    return result;
  };
  const rejected=review('工厂三季度新增的餐费补贴全部计入行政管理费。');
  assert.equal(rejected.canApply,false);
  assert(!JSON.stringify(rejected).includes('行政管理费'));
  assert(review('工厂三季度新增的餐费补贴计入员工福利费。').canApply);
});
pair('A device subset cannot exceed the total',
  '三月所有设备合计为本地网站带来多少次点击？',
  '三月本地网站共取得 2,000 次点击，其中 1,999 次来自手机。',
  '三月本地网站共取得 32 次点击，其中 77 次来自手机。',
  '三月本地网站共取得 1,000 次点击，其中 1,001 次来自手机。');
test('A numbered quarter alone does not resolve this quarter',()=>{
  assert.equal(probe('工厂本季新增的餐费补贴记在哪个费用科目下？','工厂三季度新增的餐费补贴全部计入员工福利费。').eligible,false);
});
pair('An opening date belongs to the registration form',
  'When did the summer workshop registration form actually open for the first time?',
  '夏季工作坊報名表實際於2025年8月4日首次開放填寫。',
  '夏季工作坊表格實際於2025年8月4日首次開放填寫。');
pair('The charge per unit is different from a service time',
  'What did the shop charge per bicycle for a tyre change?',
  'The shop charged 25 dollars per bicycle for a tyre change.',
  'The repair took 25 minutes per bicycle.',
  'The shop charged 25 dollars per tyre.');
pair('Cash refunds are separate from credits and quantities',
  'What was the total amount refunded in cash for returns in April?',
  'The April report lists cash refunds of 640 dollars for returned products.',
  'The April report lists store credits of 640 dollars for returned products.',
  'The April report lists 640 returned products.');

test('An unpinned numeric contradiction outside the top three stops a single-sided response',()=>{
  const q='What percentage of orders shipped on the day they were placed in week 7?';
  const claim='72% of orders left the warehouse on the day they were placed in week 7.';
  const slide={id:'d',title:'Operations',body:''};
  const run=other=>{
    const db=create();
    [claim,claim,claim,other].forEach((s,i)=>db.add('Approved '+i,s));
    const hits=db.applySemantic(q,{request:db.prepareSemantic(q).request,format:'tone-embedding-scores-v1',scores:[.99,.98,.97,.1]});
    assert.equal(hits.length,3);
    assert(!hits.some(h=>h.id==='d4-1'));
    const template=db.request(slide,q,[hits[0].id]);
    assert(!template.includes(other));
    const reply={...JSON.parse(template.split('\n\n').at(-3)),body:claim,citations:[1],question:'',status:'supported'};
    const result=db.review(slide,reply);
    if(!result.canApply){
      assert.throws(()=>db.accept(slide,reply));
      assert.throws(()=>db.startMeaning(slide,reply));
    }
    db.clear();
    return result;
  };
  const conflict=run('The warehouse report shows that '+claim.replace('72%','75%'));
  assert(!conflict.canApply);
  assert(conflict.notes.some(n=>n.includes('section')));
  assert(!JSON.stringify(conflict).includes('75%'));
  assert(run('The warehouse report shows that '+claim).canApply);
  assert(run(claim.replace('72%','75%').replace('week 7','week 8')).canApply);
  assert(run('The target was '+claim.replace('72%','75%')).canApply);
  assert.equal(slide.body,'');
});
