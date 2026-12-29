'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const studio='../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/';
const {create}=require(studio+'evidence.js');
const {compile}=require(studio+'alignment.js');

const samples=[
 ['How many crates of white tea did the meadow nursery ship in February?',
   'The meadow nursery shipped 28 white tea crates in February.',
   'The meadow nursery shipped 28 crates of white rice in February.',
   'In February the meadow nursery packed 28 crates of white tea for shipment.'],
 ['How many crates of spinach did the meadow nursery ship in February?',
   'The meadow nursery shipped 28 spinach crates in February.',
   'The meadow nursery packed 28 crates of spinach in February.',
   'The meadow nursery shipped 28 crates of beans in February.',
   'The abbey nursery shipped 28 crates of spinach in February.'],
 ['How many senior passes did the highland cinema renew in December?',
   'The highland cinema renewed 29 senior passes in December.',
   'The highland cinema renewed 29 family passes in December.',
   'The valley cinema renewed 29 senior passes in December.'],
 ['How many hardcover art books did the east plant bind in May?',
   '五月东厂装订了96本精装画册。','五月东厂印制了96本精装画册。',
   '五月东厂装订了96本平装画册。','五月东北厂装订了96本精装画册。'],
 ['How many adult one-way tickets did the north pier sell in May?',
   '五月北碼頭售出成人單程票96張。','五月北碼頭售出成人來回票96張。',
   '五月北碼頭售出兒童單程票96張。','五月東北碼頭售出成人單程票96張。'],
 ['三月西厂灌装了多少瓶橙汁？','三月西厂灌装了85瓶橙汁。','三月西厂灌装了85瓶奶茶。','三月东厂灌装了85瓶橙汁。'],
 ['三月北岸站租出了多少套炊具？','三月北岸站租出了27套炊具。','三月北岸站租出了27套雨衣。','三月南岸站租出了27套炊具。'],
 ['七月青山教室的平日翻譯班有幾人報名？','七月青山教室的平日翻譯班有13人報名。',
   '七月青山教室的週末翻譯班有13人報名。','七月山谷教室的平日翻譯班有13人報名。',
   '七月青山教室的平日翻譯班有13人到場。','七月青山教室的平日烹飪班有13人報名。'],
 ['三月北區倉收到多少把退回的傘？','三月北區倉收到31把傘退貨。','三月南區倉收到31把傘退貨。','三月北區倉送達31把傘。','三月北區倉收到31把扇子退貨。']
];
for(const [query,good,...others] of samples)test('Bind the measure and actor · '+query,()=>{
 const rule=compile(query.toLowerCase());
 assert.equal(rule.reason(good.toLowerCase()),'');
 for(const bad of others){
   assert.ok(rule.reason(bad.toLowerCase()),bad);
   const db=create(),slide={title:'Example',body:''};
   db.add('Selection',bad);
   const hits=db.applySemantic(query,{format:'tone-embedding-scores-v1',request:db.prepareSemantic(query).request,scores:[1]});
   for(const hit of hits){
     db.request(slide,query,[hit.id]);
     assert.equal(db.selectQuote(slide,0).checked.canApply,false,bad);
   }
   assert.equal(slide.body,'');
 }
});
test('A record of returns received cannot report new dispatches',()=>{
 const db=create(),slide={title:'Example',body:''};
 const question='五月東區倉收到多少把退回的搖椅？';
 const correct='五月東區倉收到10把搖椅退貨。';
 db.add('Record',correct+'\n\n五月東區倉發出40把搖椅。');
 const hits=db.search(question);
 assert.deepEqual(hits.map(h=>h.text),[correct]);
 db.request(slide,question,[hits[0].id]);
 assert.equal(db.selectQuote(slide,0).checked.canApply,true);
});

// Subject and action must agree even when the report reorders a date,
// uses a synonym, or places the unit after the product.
const bindings=[
 ['How many offers did the logistics team retract in January?',
   'The logistics team withdrew 51 offers in January.',
   'The finance team withdrew 51 offers in January.',
   'In January the logistics team issued 51 offers.'],
 ['How many abridged science audiobooks were released in September?',
   'The science imprint published 31 abridged audiobooks in September.',
   'The science imprint published 31 unabridged audiobooks in September.',
   'The sports imprint published 31 abridged audiobooks in September.'],
 ['How many empty pallets went back to suppliers from the timber depot in May?',
   'The timber depot returned 39 empty pallets to suppliers in May.',
   'In May the timber depot retired 39 empty pallets.',
   'The timber depot returned 39 damaged pallets to suppliers in May.'],
 ['三月木工組提前交付了多少筆訂單？',
   '木工組三月提早交付了56筆訂單。','三月手繪組提早交付了56筆訂單。','三月木工組取消了56筆訂單。'],
 ['五月有多少批燈罩獲採購組批准出貨？',
   '採購組五月批准了19批燈罩出貨。','五月採購組批准了19個燈罩出貨。',
   '五月採購組批准了19批燈泡出貨。','五月採購組退回了19批燈罩。'],
 ['二月北區倉為幾隻水壺重新包裝？',
   '二月北區倉重新包裝了67隻水壺。','二月北區倉重新包裝了67隻小碟。',
   '二月北區倉退回了67隻水壺。'],
 ['八月开始试用家庭版的企业有多少家？',
   '家庭版八月有17家企业开通试用。','八月家庭版有17家企业申请延长试用期。','八月共享版有17家企业开通试用。'],
 ['十二月有多少台除濕機通過驗收？',
   '十二月驗收合格的除濕機有77台。','十二月完成了77台除濕機的安裝。','十二月通過驗收的電風扇有77台。']
];
for(const [query,good,...bad] of bindings)test('Preserve the category, action and unit · '+query,()=>{
 const rule=compile(query.toLowerCase());
 assert.equal(rule.reason(good.toLowerCase()),'',good);
 for(const item of bad)assert.ok(rule.reason(item.toLowerCase()),item);
});
