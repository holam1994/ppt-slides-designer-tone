const assert = require('node:assert/strict');
const test = require('node:test');
const studio = '../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/';
global.window = {};
for (const name of ['charts','charts-compare','charts-series','charts-parts','plan']) require(studio+name+'.js');
const C = window.ToneCharts, P = window.TonePlan;
function make(kind, overrides={}) {
  const spec=C.get(kind);
  return P.exhibit({kind,unit:spec.unit,basis:'Observed',title:spec.label,source:'Example 2026',
    rows:C.parse(C.format(spec.sample),spec),...overrides});
}

test('the gallery has 35 distinct formats and nine purposes',()=>{
  assert.equal(C.list().length,35);
  assert.equal(new Set(C.list().map(s=>s.family)).size,9);
});
for (const {id,sample,columns} of C.list()) test('chart round trip '+id,()=>{
  const x=make(id,{focus:sample[0][0]});
  assert.deepEqual(x.rows.map(C.fields),sample);
  const copy=P.exhibit(JSON.parse(JSON.stringify(x)));
  assert.deepEqual(copy,x);
  assert.ok(P.findings(x).summary.length);
  assert.ok(P.messages(x).some(m=>m.focus===x.focus));
  if(columns.length>2) {
    copy.rows[0].value[0]=999998;
    assert.notEqual(x.rows[0].value[0],copy.rows[0].value[0]);
  }
  assert.throws(()=>make(id,{rows:[]}));
  assert.throws(()=>make(id,{rows:x.rows.map(r=>({...r,value:[1,2,3,4,5]}))}));
  assert.throws(()=>make(id,{focus:'not a row'}));
  assert.throws(()=>make(id,{basis:'Guess'}));
  assert.throws(()=>C.parse('Row | wrong',C.get(id)));
});
test('do not promote locations or raw complex columns to a slide',()=>{
  const m=P.messages(make('map'))[0];
  assert.match(m.title,/Lima.*32/);
  assert.doesNotMatch(JSON.stringify(m),/12\.05|77\.04/);
  assert.equal(P.messages(make('bubble'))[0].title,'');
  assert.match(P.messages(make('bullet'))[0].title,/6 units below target/);
});
test('check ranges, totals, stage order and numeric precision before rendering',()=>{
  for (const [id,invalid] of Object.entries({
    gauge:[102],waffle:[-1],radar:[99,120],range:[8,7],fan:[8,9,7],
    gantt:[2,2],candlestick:[5,4,1,3],histogram:[0,10,1.2],bubble:[1,2,0],
    map:[91,0,1],funnel:[12],treemap:[-1],line:[0.001]
  })) {
    const rows=make(id).rows;
    rows[0].value=invalid.length===1?invalid[0]:invalid;
    assert.throws(()=>make(id,{rows}),undefined,id);
  }
  for(const id of ['pie','doughnut','treemap','sunburst']) {
    const rows=make(id,{unit:'%',whole:true}).rows;
    rows[0].value-=1;
    assert.throws(()=>make(id,{rows,unit:'%'}),/100%/);
  }
});
