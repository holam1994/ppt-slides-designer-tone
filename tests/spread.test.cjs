'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const window={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/plan.js'),'utf8'),{window});
const {findings,parseRows}=window.TonePlan;
const x={kind:'bars',basis:'Observed',title:'June scores',unit:'%',source:'Fictional 2026',rows:parseRows('Min|61\nAverage|82\nMax|96',false)};
const warnings=(s,data=x)=>findings(data,s).issues.filter(i=>i.startsWith('Check the stated range.'));
test('warn about a full spread stated with the wrong number, without rewriting the headline',()=>{
  const before=JSON.stringify(x);
  assert.match(warnings('June scores span 23 percentage points.')[0],/35 percentage points/);
  assert.equal(warnings('June scores span 35 percentage points.').length,0);
  assert.equal(warnings('Details. June scores span ２３ pp.').length,1);
  assert.equal(JSON.stringify(x),before);
});
test('percent changes, subgroups, forecasts and unrelated labels stay out of scope',()=>{
  for(const s of ['June scores rose 23 percentage points.','June scores span 23%.','May scores span 23 pp.','June scores span 23 pp for adults.','Last June scores span 23 pp.','June scores span 35 pp.']) assert.equal(warnings(s).length,0);
  for(const edit of [{unit:'people'},{unit:'pp'},{basis:'Target'}])assert.equal(warnings('June scores span 23 pp.',{...x,...edit}).length,0);
});
test('decimal spreads and Chinese script variants',()=>{
  const data={...x,rows:parseRows('Low|73.33\nHigh|93.45',false),kind:'table'};
  assert.equal(warnings('June scores span 20.12 pp.',data).length,0);
  assert.match(warnings('June scores span 20.11 pp.',data)[0],/20\.12/);
  for(const s of ['六月成績的極差為 23 個百分點。','六月成绩最高与最低相差23个百分点。'])
    assert.equal(warnings(s,{...x,title:s.slice(0,4)}).length,1);
});
