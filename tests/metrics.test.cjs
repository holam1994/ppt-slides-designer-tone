'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const file=require.resolve('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/metrics.js');
const {analyze,assess}=require(file);

function check(q,text,state){
  const result=assess(q,text);
  assert.equal(result.state,state,q+' / '+text+' / '+result.reason);
  assert.ok(typeof result.reason==='string'&&result.reason.length);
}
test('Browser and Node expose the same offline decision',()=>{
  const context={window:{}};
  vm.runInNewContext(readFileSync(file,'utf8'),context);
  const browser=context.window.ToneMetrics;
  assert.equal(browser.analyze('Media spend of HK$42').currency,'HKD');
  assert.equal(browser.assess('What was ad spend?','Sales revenue was USD 73.').state,'mismatch');
});
test('Identify concise labels while leaving unrelated questions alone',()=>{
  for(const [label,metric] of [
    ['April turnover','revenue'],['Sales revenue','revenue'],['四月廣告支出','ad_spend'],
    ['April media spend','ad_spend'],['Advertising costs','ad_spend'],['Net income','net_profit'],
    ['What was set aside for ads?','ad_budget'],['Rent expenses','cost'],['Available budget','budget']
  ]) assert.equal(analyze(label).metric,metric,label);
  for(const label of ['May forecast','What is the fee?','Conversion rate','Units sold',
    'Sales volume','How many paid members joined?','How many people viewed the ad?',
    'Return on ad spend','How much time did we spend on training?','Employee turnover',
    '銷量','轉換率','净推荐值','How much did conversion improve?']){
    check(label,'Attendance rose by 8%.','neutral');
  }
});
test('Use only matching financial categories for explicit money questions',()=>{
  const pairs=[
    ['What was the actual ad spend?','The team spent HKD 750 on ads.'],
    ['What was our ad budget?','We earmarked USD 64 for advertising.'],
    ['How much revenue?','Sales revenue totalled USD 35,800.'],
    ['What was the net profit?','Net profit was HK$21.'],
    ['Operating costs?','Operating expenses totalled EUR 46.']
  ];
  for(const [i,[q]] of pairs.entries()) for(const [j,[,source]] of pairs.entries())
    check(q,source,i===j?'match':'mismatch');
  check('Net profit?','Gross profit was USD 90.','mismatch');
  check('Net profit?','Profit amounted to USD 90.','unknown');
  check('Ad spend?','We spent HKD 750.','unknown');
  check('Ad budget?','The budget was HKD 750.','unknown');
});
test('Currency proof stays explicit and never implies an exchange rate',()=>{
  for(const [name,code] of [['HK$2','HKD'],['US$2','USD'],['港幣 12','HKD'],['美元 8','USD'],
    ['USD500','USD'],['9 EUR','EUR'],['₹20','INR'],['１２３　ＨＫＤ','HKD']])
    assert.equal(analyze(name).currency,code,name);
  check('Sales revenue in USD?','Revenue was 712 HKD.','mismatch');
  check('Sales revenue in USD?','Revenue was US$712.','match');
  check('Sales revenue in USD?','Revenue was $712.','unknown');
  check('Sales revenue in USD?','Revenue was 712.','unknown');
  check('Which amount in EUR?','The amount was USD 43.','mismatch');
  check('Ad spend in HKD?','Ad spend was HKD 720 or USD 92.','unknown');
  check('Ad spend?','Actual ad spend was 0.','match');
});
test('Amounts may use a generic dollar sign unless the question names a currency',()=>{
  check('How much revenue did iOS earn in Canada?','iOS revenue in Canada was $24.50.','match');
  check('Revenue in CAD?','iOS revenue in Canada was $24.50.','unknown');
  check('Revenue on April 4, 2026?','On 2026-04-04 sales reached HK$180.','match');
  check('Revenue?','Sales reached 180 units.','unknown');
  check('Revenue?','Sales volume was 180 units priced at HK$22 each.','unknown');
  check('Revenue?','Sales reached 180 units at HK$22 each.','unknown');
  check('Sales volume?','Sales reached HK$180.','neutral');
  check('Revenue?','Revenue increased by USD 75.','unknown');
});
test('No unsupported derivations, crossed clauses or projections can answer an actuals question',()=>{
  for(const source of ['The ad spend is unknown.','We did not spend HKD 60 on ads.',
    'We expect to spend USD 30 on ads.','Our ad spend target is USD 30.',
    'Ad spend in 2026 was not reported.','Ad spend in 2026.',
    'Ad spend rose 20%.','Ad spend per visitor was USD 1.','Return on ad spend was 5.',
    'Staff expenses were USD 60. Ad spend was discussed.',
    'Advertising rose. We spent USD 25 on equipment.',
    'Ad spend and sales revenue were USD 60 and USD 340.',
    'The budget was USD 16 and we spent USD 14 on ads.',
    'Ad spend was 2026-04-30.','Ad spend?']){
    check('Actual ad spend?',source,'unknown');
  }
  check('What was net profit?','Revenue was USD 100 less USD 20 in costs.','unknown');
  check('What was net profit?','Net profit equals sales revenue minus expenses.','unknown');
  check('Net profit?','Net profit margin was 20%.','unknown');
  check('Forecast revenue?','Revenue was USD 33.','unknown');
  check('Forecast revenue?','Projected revenue is USD 33.','match');
});
test('Local terminology can match across scripts without mixing plans with spending',()=>{
  for(const [q,source] of [
    ['廣告實際花了多少錢？','廣告費用為港幣 80 元。'],
    ['广告预算是多少？','团队为广告预留了 USD 27。'],
    ['広告予算はいくら？','広告用に確保した金額は 200 USD です。'],
    ['Publicidad, gasto real','Gastamos 61 EUR en anuncios.'],
    ['Budget publicitaire','Nous avons réservé 48 EUR pour la publicité.'],
    ['Werbeausgaben','Für Werbung wurden 83 EUR ausgegeben.'],
    ['إيرادات المبيعات','إيرادات المبيعات بلغت ٨٣ USD.'],
    ['विज्ञापन के लिए कितना बजट था?','विज्ञापन का बजट INR 550 था।'],
    ['Ad spend?','Reklam için 42 USD harcandı.'],
    ['Net profit?','O lucro líquido foi de 9 EUR.'],
    ['Net income?','Чистая прибыль составила 40 USD.']
  ]) check(q,source,'match');
  check('淨利潤？','銷售收入為 HKD 88。','mismatch');
  check('廣告開支？','廣告預算是 HKD 77。','mismatch');
  check('實際廣告支出？','廣告支出未披露，估算為 HKD 45。','unknown');
});
test('Report a stated figure only, without calculating, projecting or choosing between totals',()=>{
  check('Ad spend?','We plan to spend USD 950 on ads.','unknown');
  check('Net profit?','Net profit = HKD 550 − HKD 125.','unknown');
  check('Ad budget?','The ad budget was either USD 250 or USD 370.','unknown');
  check('Net profit?','Net profit was USD -2,400.','match');
  check('Ad budget?','The advertising budget was zero dollars.','unknown');
  check('Ad budget?','The approved advertising budget was HKD 0.','match');
  check('Budget?','A six-week trial was approved.','unknown');
  check('Revenue?','No revenue figure was supplied for 2026.','unknown');
  check('Ad spend?','No one spent USD 75 on ads.','unknown');
  check('Ad spend?','Ad spend is still unconfirmed at USD 75.','unknown');
});
