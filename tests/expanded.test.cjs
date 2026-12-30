'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
global.window={};
const skill='../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/';
for(const name of ['story','charts','charts-series','borders','charts-parts','plan']) require(skill+name+'.js');
const {TonePlan:P,ToneCharts:C,ToneStory:S}=window;
function make(kind,rows) {
  return P.exhibit({kind,title:'Fictional data',unit:'orders',source:'Fictional 2026',basis:'Observed',
    rows:C.parse(C.format(rows),C.get(kind)),focus:rows[0][0]});
}
test('variable-width charts use a single width, preserve all series and never infer a combined headline',()=>{
  for(const id of ['line','step','stacked','panel']){
    for(const count of [2,3,4]){
      const rows=Array.from({length:60},(_,i)=>['Day '+i,...Array.from({length:count},(_,k)=>k+i)]);
      const x=make(id,rows);
      assert.deepEqual(x.rows.map(C.fields),rows);
      assert.ok(C.describe(x).includes(['A','B','C','D'].slice(0,count).join(', ')));
      assert.ok(!P.messages(x).some(option=>option.id==='highest'));
      assert.throws(()=>make(id,[...rows,rows[0]]));
      assert.throws(()=>make(id,[rows[0],['err',5]]));
    }
  }
});
test('reject mixed stages, non-leaf amounts and duplicate paths',()=>{
  for(const kind of ['sunburst','sankey']){
    const rows=Array.from({length:16},(_,i)=>['All > Trial > Region > Group '+i,1]);
    assert.deepEqual(make(kind,rows).rows.map(C.fields),rows);
    for(const label of ['A','','All > Trial','All > Trial > Region > Group 1','A > B > C > D > E','A >    > C > D'])
      assert.throws(()=>make(kind,[rows[1],[label,20]]));
  }
  assert.throws(()=>make('sankey',[['A > B',2],['C > D > E',1]]));
  assert.equal(make('sunburst',[['A > B',2],['C > D > E',1]]).rows.length,2);
});
test('maps preserve all public coordinates including date line and poles',()=>{
  assert.ok(window.ToneBorders.world.length>200&&window.ToneBorders.regions.length>500);
  const rows=Array.from({length:24},(_,i)=>['Town '+i,i%2?90:-90,i%2?180:-180,i+1]);
  assert.deepEqual(make('map',rows).rows.map(C.fields),rows);
  assert.throws(()=>make('map',[...rows,['extra',1,2,3]]));
  const context=new Proxy({},{get:()=> (...args)=>assert.ok(args.every(n=>typeof n!=='number'||Number.isFinite(n)))});
  for(const series of [rows,[['West',0,179,1],['East',1,-179,3]],rows.map(([a,,,v])=>[a,0,0,v])]){
    C.get('map').draw(context,series,{fmt:String,text:()=>{}});
  }
});
const warnings=(a,b)=>S.warnings({slides:[{title:a,id:'x',body:''}]},[{title:b,body:'',role:'Evidence',slideId:'x',seconds:15}]).join(' ');
test('localized forecasts stay separate from measured results',()=>{
  const cues=['target','projected target','lakshya','目標','目标','予測','objectif','Ziel','doel','objetivo','previsão','прогноз','الهدف','लक्ष्य','লক্ষ্য','ہدف','ध्येय','లక్ష్యం','sasaran','mục tiêu','tahmin','lengo','hasashe','we fit reach'];
  for(const word of cues){
    const title=word+' 25%';
    assert.equal(S.classify(title,'',false),'Step',word);
    assert.equal(P.role({title}),'Process',word);
    assert.match(warnings(title,'25%'),/forecast/,word);
    assert.ok(P.findings({...make('line',[['A',1],['B',2]]),title}).issues.some(i=>i.includes('Observed')),word);
  }
  assert.equal(P.role({title:'Aprobar el presupuesto'}),'Decision');
  assert.equal(P.role({title:'調査'}),'Evidence');
  assert.ok(P.suggestsCause({basis:'Observed',kind:'line'},'La campagne a entraîné une hausse.'));
  assert.match(warnings('La vente a progressé','La campagne a causé la hausse'),/causal/);
});
test('localized magnitude, date, percentage, negation and ratio edits require review',()=>{
  for(const pair of [['20 millions','20'],['٤٠ ألف مستخدم','٤٠ مستخدم'],['৪০ লাখ','৪০'],['१० लाख','१०'],['5.5 Millionen','5.5'],['1,5 millón','1,5'],['١٢٫٥٪','١٢٫٦٪'],['२०२६','२०२७'],['東京 50万','東京 50']])
    assert.match(warnings(...pair),/number or unit/,pair.join(' / '));
  assert.match(warnings('12 sur 25','12'),/denominator/);
  assert.match(warnings('تم البيع','لم يتم البيع'),/negation/);
  assert.doesNotMatch(warnings('١٢٫٥٪','12.5%'),/number or unit/);
});
