'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/evidence.js');

function probe(query,record,expected){
  for(const semantic of [false,true]){
    const db=create(), slide={title:'Review',body:''};
    db.add('Report',record);
    const hits=semantic?db.applySemantic(query,{format:'tone-embedding-scores-v1',
      request:db.prepareSemantic(query).request,scores:[0.99]}):db.search(query);
    if(expected)assert.equal(hits.length,1,record);
    if(hits.length){
      db.request(slide,query,[hits[0].id]);
      const result=db.selectQuote(slide,0).checked;
      assert.equal(result.canApply,expected,record+' '+result.notes.join(' '));
    }
    assert.equal(slide.body,'');
  }
}
test('A seat reservation needs the requested row and an identified beneficiary',()=>{
  const q='Who was the front row set aside for?';
  probe(q,'The organizers reserved the front row for visiting teachers.',true);
  probe(q,'The organizers reserved the back row for visiting teachers.',false);
  probe(q,'The budget reserved USD 300 for visiting teachers.',false);
});
test('An editorial decision is distinct from hypothetical authority and other approvals',()=>{
  const q='Who had final approval over which clips could be broadcast?';
  probe(q,'The producer held final authority over which clips could be broadcast.',true);
  probe(q,'The producer could have final approval over which clips could be broadcast.',false);
  probe(q,'The producer had final approval of the music before any clips could be broadcast.',false);
});
test('The daily rate cannot stand in for revenue, a different tax basis, a deposit or another currency',()=>{
  const r='The projector rental cost was USD 250 per day before tax.';
  probe('What was the daily projector rental cost in USD before tax?',r,true);
  probe('What was the daily projector rental revenue in USD?',r,false);
  probe('What was the daily projector rental cost in USD including tax?',r,false);
  probe('What was the daily projector rental cost in EUR?',r,false);
  probe('What was the daily projector rental fee?','The daily projector rental deposit was USD 150.',false);
  probe('What was the total projector rental cost in USD?',r,false);
});
test('Translated room names need confirmation and equipment prices need the correct item',()=>{
  const row='五月租用竹廳時，投影機的租金為每日新台幣 900 元。';
  probe('What was the daily projector rental fee for 竹廳 in May?',row,true);
  probe('What was the daily projector rental fee for Bamboo Hall in May?',row,false);
  probe('What was the daily projector rental fee for 梅廳 in May?',row,false);
  probe('How much did it cost to rent 竹廳 for a full weekend day in May?',row,false);
});
test('Placement, payment and approval can occur on different days',()=>{
  const q='How many orders placed in June were shipped the same day?';
  probe(q,'In June, 52 orders were shipped the same day as payment.',false);
  probe(q,'In June, 52 orders shipped on the day they were placed.',true);
  probe('What percentage of orders placed in May were dispatched the same day?',
    'In May, 68% of orders were dispatched the same day as approval.',false);
});
test('The date of receiving an invitation and the date of sharing are distinct',()=>{
  const row='五月有 85 名讀者取得邀請碼，其中 24 人曾分享給朋友。';
  probe('五月取得邀請碼的讀者中，有多少人曾分享給朋友？',row,true);
  probe('五月分享給朋友的讀者有多少人？',row,false);
  probe('五月取得邀請碼的讀者中，有多少人曾在六月分享給朋友？',row,false);
});
test('Hint does not authorize a quote or survive a changed question or source',()=>{
  const db=create(), q='How long after receiving a renewal notice can an account owner request a revised quote?';
  const slide={title:'Review',body:''};
  db.add('Source','Account owners have 14 days from receipt of the notice to request a revised quote.');
  const [hit]=db.search(q);
  assert.ok(hit);
  assert.match(db.clarification(q),/notice/);
  assert.equal(db.clarification(q+' changed'),'');
  const p=db.request(slide,q,[hit.id]);
  assert(!p.includes(db.clarification(q)));
  assert.equal(db.selectQuote(slide,0).checked.canApply,false);
  db.clear();
  assert.equal(db.clarification(q),'');
  assert.deepEqual(db.search(q),[]);
  assert.equal(db.clarification(q),'');
});
test('A claim approval in a location cannot establish who submitted it',()=>{
  const q='How many claims did Irish customers submit in April?';
  probe(q,'The April register lists 39 claims approved in Ireland.',false);
  probe(q,'In April Irish customers submitted 38 claims.',true);
  probe(q,'In April 25 claims were submitted by Irish customers.',true);
});
test('Time questions need the named weekday and the right direction of travel',()=>{
  const q='What time did the last bus leave on Monday?';
  probe(q,'The last bus departed at 7:10 p.m. on Monday.',true);
  probe(q,'The last bus departed at 7:10 p.m. on Tuesday.',false);
  probe(q,'The last bus arrived at 7:10 p.m. on Monday.',false);
  probe('What time does the Sunday ferry leave?','星期六的渡輪於上午八時開出。',false);
});
test('A named weekday is not a quantity and a different size is not the same capacity',()=>{
  probe('读书会的报名通知发了多少条？','读书会在周三发出了报名通知。',false);
  probe('大号烘衣机最多能装多少公斤衣物？','小号烘衣机最多能装 7 公斤衣物。',false);
});
test('A service price needs both the amount and the matching service',()=>{
  const q='What does the store charge for a battery check?';
  probe(q,'The store charges USD 24 for a battery check.',true);
  probe(q,'The store charges USD 24 for a screen replacement.',false);
  probe(q,'The store performed 24 battery checks last week.',false);
});
test('Bicycle check-in is distinct from attendance and from baggage check-in',()=>{
  const q='How many minutes before departure must riders check in their bicycles?';
  probe(q,'旅客須於開船前 20 分鐘辦理自行車登船手續。',true);
  probe(q,'旅客須於開船前 20 分鐘辦理行李托運手續。',false);
});
test('Conflicting sales counts remain blocked across word order and terminology',()=>{
  const db=create(),slide={title:'Review',body:''},q='書店星期一共售出多少本小說？';
  db.add('Reports','書店星期一售出 52 本小說。\n\n店長在星期一的報表上填寫的小說銷量是 57 本。');
  const hits=db.search(q);
  assert.equal(hits.length,2);
  for(const h of hits){
    db.request(slide,q,[h.id]);
    assert.equal(db.selectQuote(slide,0).checked.canApply,false);
  }
});
test('A reported rate requires a level with the requested denominator',()=>{
  const response='What was the response rate for the survey?';
  probe(response,'The survey response rate fell by 45 percentage points.',false);
  probe(response,'The survey response rate improved by 15%.',false);
  probe(response,'The survey response rate was 45%.',true);
  const delivery='What percentage of deliveries were on time?';
  probe(delivery,'75% of on-time deliveries were international.',false);
  probe(delivery,'The courier completed 75% of its deliveries within the promised time window.',true);
  probe(delivery,'75% of deliveries were on time.',true);
});
test('Pending and negated events do not establish a completed count',()=>{
  const q='How many coupons were redeemed in June?';
  probe(q,'In June, 28 coupons expired without being redeemed.',false);
  probe(q,'In June, 28 coupons were yet to be redeemed.',false);
  probe(q,'In June, 38 coupons were redeemed.',true);
  probe('六月核销了多少张优惠券？','六月有 40 张优惠券待核销。',false);
  probe('六月核销了多少张优惠券？','六月共核销了 51 张优惠券。',true);
});
test('The count must refer to the same subject and completed action',()=>{
  const vans='How many vans were deployed in April?';
  probe(vans,'In April, 24 vans were decommissioned and 8 buses deployed.',false);
  probe(vans,'In April, 24 vans were due to be deployed.',false);
  probe(vans,'In April, the team deployed 18 vans.',true);
  const absent='How many appointments were no-shows in April?';
  probe(absent,'In April, no-shows affected 5 clinics.',false);
  probe(absent,'In April, 9 appointments were no-shows.',true);
  probe('五月門市新增了多少名會員？','五月門市新增了42個會員專享折扣。',false);
});
test('Do not infer a calendar year from the edition of an event',()=>{
  probe('How many businesses exhibited this year?','本屆展會有 26 家企業參展。',false);
  probe('五月平均從車輛抵達要多久才能卸完貨？','五月從車輛到達至完成卸貨平均耗時 19 分鐘。',true);
  probe('五月平均從車輛抵達要多久才能卸完貨？','五月從車輛到達至開始卸貨平均耗時 10 分鐘。',false);
});
test('An absence without cancellation, a cancellation and a check-in wait are different events',()=>{
  probe('How many visits were missed without cancelling in April?',
    'In April, guests cancelled 20 visits.',false);
  probe('How many visits were missed without cancelling in April?',
    'In April, 13 visits were missed without cancelling.',true);
  probe('What was the median wait at check-in in April?',
    'The median wait at reception in April was 15 minutes.',true);
  probe('What was the median wait at check-in in April?',
    'The median walk to reception in April was 15 minutes.',false);
});
test('Issuing a voucher, redeeming it and reporting a redemption rate require different evidence',()=>{
  const q='三月核銷了多少張優惠券？';
  probe(q,'三月共派發了 690 張優惠券。',false);
  probe(q,'三月共核銷了 92 張優惠券。',true);
  probe('网店有多少比例的订单使用了优惠券？','网店有 24% 的订单使用了优惠券。',true);
  probe('网店有多少比例的订单使用了优惠券？','网店有 84 笔订单使用了优惠券。',false);
});
test('Energy generated, sold and connected capacity cannot substitute for one another',()=>{
  probe('四月完成并网的学校有几所？','四月有 7 所学校完成设备安装。',false);
  probe('四月完成并网的学校有几所？','四月有 6 所学校完成并网。',true);
  probe('五月一共發了幾度電？','五月的發電量為 4,500 度。',true);
  probe('五月一共發了幾度電？','五月售予電力公司 4,500 度電。',false);
  probe('五月賣給電力公司的電有幾度？','五月的發電量為 4,500 度。',false);
  const db=create(),slide={title:'Energy',body:''},q='五月一共發了幾度電？';
  db.add('Meter','五月的發電量為 4,500 度。');
  db.add('Audit','營運報告顯示五月發電量是 4,350 度。');
  const rows=db.search(q);
  assert.equal(rows.length,2);
  for(const hit of rows){
    db.request(slide,q,[hit.id]);
    assert.equal(db.selectQuote(slide,0).checked.canApply,false);
  }
});
test('Response rates need responses, with a rate rather than the size of the audience',()=>{
  const q='What was the response rate for the survey?';
  probe(q,'本次調查共收到 321 份答卷。',false);
  probe(q,'本次調查的回覆率為 75%。',true);
  probe(q,'本次調查的滿意度達 98%。',false);
});
test('A new member is not necessarily someone making their first redemption',()=>{
  const q='五月門市新增了多少名會員？';
  probe(q,'五月門市有 86 名會員首次兌換禮物。',false);
  probe(q,'五月門市有 43 人新登記成為會員。',true);
});
test('Approval is not deployment, and distance is not a fleet count',()=>{
  const q='How many vans were deployed in April?';
  probe(q,'In April, capital approval covered 42 vans.',false);
  probe(q,'In April, the team put 38 vans into service.',true);
  probe(q,'In April, vans covered 981 kilometres.',false);
});
test('A weekday question requires a weekday tied to the task',()=>{
  const q='會員星期幾可以進場佈置？';
  probe(q,'會員最多可獲 5 張通行證。',false);
  probe(q,'會員星期四可到場登記。',false);
  probe(q,'會員星期二可以進場佈置。',true);
});
test('Keep temperature zones and client groups distinct',()=>{
  probe('冷冻区每天几点开始收货？','冷藏区每天早上七点开始收货。',false);
  probe('How many minutes did the corporate client webinar last?',
        '個人客戶說明會長達 38 分鐘。',false);
});
test('Different figures for a layout and inventory cannot silently resolve a count',()=>{
  const db=create(),slide={title:'Review',body:''},q='How many desks are in the west wing?';
  db.add('Report','The floor plan shows 36 desks in the west wing.\n\nThe inventory lists 37 desks in the west wing.');
  const hits=db.search(q);
  assert.equal(hits.length,2);
  for(const h of hits){
    db.request(slide,q,[h.id]);
    assert.equal(db.selectQuote(slide,0).checked.canApply,false);
  }
});
