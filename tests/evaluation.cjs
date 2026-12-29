/* An offline diagnostic of retrieval, not of the host model. No user inputs. */
'use strict';
const {create}=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/evidence.js');
const check=require('node:assert/strict');
const fixtures=[
  {name:'walks',text:[
    'Last month 12 of 60 booked places went unused. Visitors still asked to join.',
    'Proposed pilot duration is four weeks for Saturday guided walks.',
    'On cancellation the next visitor has 30 minutes to accept the offer.',
    'The proposed target is to refill six places during the trial.',
    'At the review, compare places refilled with staff time before expanding.',
    'The proposed meeting point for Saturday walks is the east pier.',
    '集合地點設於碼頭東側，請提早到達。','報名費用包括導賞服務及保險。'],
    questions:[
      ['How many booked places went unused last month?',0],['What is the pilot duration?',1],
      ['How many minutes to accept the offer?',2],['What is the proposed refill target?',3],
      ['Which labour metric should managers monitor?',4],['Where is the meeting point?',5],
      ['集合地點',6],['報名費用',7],['保險',7],
      ['How many booked places were cancelled early enough to refill?',null],
      ['What is the maximum acceptable staff time before expanding?',null]]},
  {name:'bookshop',text:[
    'April revenue was HK$20,000 in the bookshop.','April media spend reached HK$2,400.',
    'The forecast for May sales revenue is HK$23,000.',
    '四月的網站轉換率為 3.2%。','四月份銷量為 208 本。','June workshops were held upstairs.'],
    questions:[['April turnover',0],['四月廣告支出',1],['May forecast',2],['四月转化率',3],
      ['April units sold',4],['May actual revenue',null],['How many June workshops were held?',null]]},
  {name:'museum',text:[
    'The gallery logo is a line drawing of a moth.','The approved heading typeface is Georgia.',
    '海軍藍是主要品牌顏色。','Admission fees cover the permanent exhibition.','No refunds after opening.'],
    questions:[['标志',0],['Heading font',1],['品牌颜色',2],['Admission price coverage',3],
      ['Money back after opening',4],['How many visitors paid admission?',null]]}
];
const modes=['direct','keyword','concept','hybrid'];
function run(mode){
  const out={mode,answerable:0,top1:0,found:0,missing:0,missingWithHits:0,passages:0,misses:[]};
  for(const section of fixtures){
    const db=create();
    const records=section.text.map((text,i)=>({locator:'Row '+(i+1),text}));
    db.add('Fictional sample',{format:'tone-evidence-v1',warnings:[],records});
    for(const [query,i] of section.questions){
      const hits=mode==='direct'?records:db.search(query,mode);
      out.passages+=hits.length;
      if(i===null){
        out.missing++;
        if(hits.length) out.missingWithHits++;
      }else{
        out.answerable++;
        const position=hits.findIndex(r=>r.locator===records[i].locator);
        if(position===0 && mode!=='direct') out.top1++;
        if(position>=0) out.found++;
        else out.misses.push(section.name+' / '+query);
      }
    }
  }
  if(mode==='direct')out.top1=null;
  return out;
}
const result=modes.map(run);
console.log(JSON.stringify(result,null,2));
check.equal(result[0].answerable,result[0].found);
check.ok(result[3].found>=result[1].found,'Investigate hybrid retrieval regression.');
check.ok(result[3].passages<result[0].passages);
