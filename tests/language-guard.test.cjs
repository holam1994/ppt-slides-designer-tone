'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/evidence.js');

// Test unrelated material alone as well as in a batch. A very high
// similarity score should not make a related statement eligible to quote.
function review(question,texts,semantic){
  const db=create(),slide={id:'s',title:'Report',body:''};
  db.add('Local notes',texts.join('\n\n'));
  const hits=semantic?db.applySemantic(question,{
    format:'tone-embedding-scores-v1',request:db.prepareSemantic(question).request,
    scores:texts.map(()=>0.99)
  }):db.search(question);
  return hits.map(hit=>{
    db.request(slide,question,[hit.id]);
    const result=db.selectQuote(slide,0).checked;
    assert.equal(slide.body,'');
    return {text:hit.text,allowed:result.canApply,reason:result.notes[0]};
  });
}
const checks=[
  ['How many steel latches did the marina office order in August?',
    'In August, the marina office ordered 62 steel latches.',
    'In August, the marina office received 37 steel latches.',
    'In August, the marina office ordered 51 brass latches.',
    'In August, the dock office ordered 29 steel latches for the marina office.',
    'In August, the marina office ordered 19 bags of steel latches.'],
  ['How many shirts did the south factory’s quality team spot-check in May?',
    '五月南厂的质检团队抽查了 63 件衬衫。',
    '五月南厂的质检团队抽查了 77 件制服。',
    '五月南厂的生产团队抽查了 25 件衬衫。',
    '五月南厂的质检团队收到了 45 件衬衫。'],
  ['How many teapots did the airport cafés return in January?',
    '一月機場的咖啡店退回了 7 個茶壺。',
    '一月機場的咖啡店訂購了 18 個茶壺。',
    '一月機場的餐廳退回了 23 個茶壺。'],
  ['三月北區的劇院為音響付了多少港幣的訂金？',
    '三月北區的劇院為音響支付了港幣 8,100 元訂金。',
    '三月北區的劇院為音響支付了港幣 9,100 元尾款。',
    '三月北區的俱樂部為音響支付了港幣 1,300 元訂金。'],
  ['七月江北的商场为橱窗预付了多少人民币？',
    '七月江北的商场为橱窗支付了人民币 3,200 元预付款。',
    '七月江北的商场为橱窗支付了人民币 5,400 元安装费。',
    '七月江北的商场为橱窗应支付人民币 4,900 元预付款。'],
  ['四月有多少名新生是通过校友推荐报名舞蹈课的？',
    '四月有 27 名新生通过校友推荐报名舞蹈课。',
    '四月有 38 名新生通过广告报名舞蹈课。',
    '四月有 56 名新生通过校友推荐报名美术课。'],
  ['五月有多少人透過廣播加入會員？',
    '五月透過廣播加入會員的有 87 人。',
    '五月透過廣播報名導覽的有 67 人。',
    '五月透過報章加入會員的有 77 人。']
];
for(const [question,good,...others] of checks)test('Preserve subject and action · '+question,()=>{
  for(const semantic of [false,true]){
    for(const other of others){
      assert.deepEqual(review(question,[other],semantic).filter(x=>x.allowed),[],other);
      const hits=review(question,[other,good],semantic);
      assert.deepEqual(hits.filter(x=>x.allowed).map(x=>x.text),[good],JSON.stringify(hits));
    }
  }
});
test('Conflicting costs in one currency keep both figures on hold',()=>{
  const question='八月製作電視廣告花了多少港幣？';
  const first='八月電視廣告製作費為港幣 6,260 元。';
  const second='八月電視廣告製作費為港幣 8,910 元。';
  const other='八月電視廣告播放費為港幣 2,850 元。';
  for(const semantic of [false,true]){
    assert.deepEqual(review(question,[other,first],semantic).filter(x=>x.allowed).map(x=>x.text),[first]);
    for(const rows of [[first,other,second],[second,first,other]]){
      const hits=review(question,rows,semantic);
      assert.deepEqual(new Set(hits.map(x=>x.text)),new Set([first,second]));
      assert.ok(hits.every(x=>!x.allowed));
    }
  }
});
test('Surface the reported views without transferring the recording date to them',()=>{
  const question='How many views did the webinar recording get in March 2025?';
  const record='The March 2025 webinar recording received 973 views.';
  const direct='The webinar recording received 412 views in March 2025.';
  for(const semantic of [false,true]){
    const [held]=review(question,[record],semantic);
    assert.equal(held.text,record);
    assert.equal(held.allowed,false);
    assert.match(held.reason,/date of the views/);
    assert.equal(review(question,[direct],semantic)[0].allowed,true);
    assert.deepEqual(review(question,['The March 2025 webinar received 56 live views.'],semantic),[]);
  }
});
