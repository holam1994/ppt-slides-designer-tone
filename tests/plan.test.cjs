'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const window={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/plan.js'),'utf8'),{window});
const api=window.TonePlan;
const slides=['Results for June','Why bookings slipped','Approve another walk'].map(title=>({title,body:'',slots:[{}]}));
const project={order:0,orders:[[0,1,2],[2,1,0],[1,0,2]],sections:slides.map((s,id)=>({id,slides:[s]}))};
test('suggestions use the allowed orders, protect authored text and retain existing choices on ties',()=>{
  const before=JSON.stringify(project);
  for(const [goal,index] of [['approval',1],['results',0],['explain',2]]) {
    assert.equal(api.outline(project,goal).best.index,index);
  }
  const tied={...project,order:2,sections:slides.map((s,id)=>({id,slides:[slides[0]]}))};
  assert.equal(api.outline(tied,'results').best.index,2);
  assert.equal(JSON.stringify(project),before);
  assert.equal(api.recommend({...slides[0],layout:'feature'}),'feature');
  assert.equal(api.recommend({...slides[0],slots:[{},{}]}),'comparison');
});
const visual={kind:'bars',basis:'Observed',title:'Change',unit:'%',source:'June 2026',rows:api.parseRows('North | 0\nSouth\t22.75',false)};
test('long exhibits keep every row, emphasis, scale and picture placement across continuations',()=>{
  const rows=Array.from({length:100},(_,i)=>({label:'Place '+i,value:i<10?0:i}));
  for(const [kind,limit] of [['bars',7],['table',10]]) {
    const x=api.exhibit({...visual,kind,rows,focus:'Place 99',annotation:'Peak',slot:1},2);
    assert.equal(x.slot,1);
    assert.throws(()=>api.exhibit({...x,rows:[...rows,{label:'Extra',value:1}]}));
    assert.throws(()=>api.exhibit(x,1));
    for(const slot of [-1,2,0.1,'0',false,null]) assert.throws(()=>api.exhibit({...x,slot},2));
    assert.ok(api.messages(x).length<110);
    const slide={id:'places',exhibit:x}, section={slides:[{id:'opening'},slide,{id:'final'}]};
    const before=JSON.stringify(section);
    const pages=api.frames(section).map(api.view);
    assert.equal(pages.length,Math.ceil(rows.length/limit)+2);
    pages.forEach((p,i)=>assert.equal(p.folio,i+1));
    const parts=pages.slice(1,-1).map(s=>s.exhibit);
    assert.equal(JSON.stringify(parts.flatMap(p=>p.rows)),JSON.stringify(rows));
    assert.equal(parts.filter(p=>p.focus||p.annotation).length,1);
    assert.equal(parts.at(-1).focus,'Place 99');
    parts.forEach((p,i)=>{
      assert.equal(p.slot,1);
      assert.equal(p.peak,99);
      assert.equal(p.page,i+1);
      assert.equal(p.pages,parts.length);
      assert.ok(p.rows.length<=limit && p.rows.length>1);
    });
    assert.equal(JSON.stringify(section),before);
  }
});
test('typed visual data rejects empty, ambiguous or unrepresentable inputs',()=>{
  assert.equal(api.exhibit(visual).rows[1].value,22.75);
  for(const input of ['A |', 'A | 2%','A | -1','A|5|2','A | 1e3','A | 1,200'])assert.throws(()=>api.parseRows(input,false));
  for(const patch of [{source:''},{basis:'Derived'},{title:'A\nB'},{kind:'line'},{unit:''},
    {rows:[{label:'North',value:1},{label:'NORTH',value:2}]},
    {rows:[{label:'A',value:0},{label:'B',value:0}]},
    {rows:[{label:'A',value:NaN},{label:'B',value:15}]},
    {rows:[{label:'A | B',value:23},{label:'B',value:15}]}]) assert.throws(()=>api.exhibit({...visual,...patch}));
});
test('numbers are described without inventing totals, confidence or direction',()=>{
  const a=api.findings(visual,'We expect 28%');
  assert.match(a.summary.join(' '),/22.75 percentage points/);
  assert.match(a.issues.join(' '),/calculation/);
  assert.match(api.findings({...visual,title:'Monthly target'}).issues.join(' '),/Observed/);
  assert.equal(api.findings(visual,'22.75%').issues.length,0);
});
test('transitions respect the two adjacent frames, steps and forecast labels',()=>{
  const first={title:'Welcome'}, second={title:'Walk with us',exhibit:{kind:'steps',basis:'Plan'}};
  const pairs=api.transitions([first,second,{title:'June',exhibit:{kind:'bars',basis:'Estimate'}}]);
  assert.equal(pairs.length,2);
  assert.match(pairs[0].direction,/step/);
  assert.match(pairs[1].direction,/projection/);
  assert.equal(pairs[1].start,second.title);
  assert.equal(api.transitions([first]).length,0);
});

test('the same rows support alternative takeaways, including smaller values',()=>{
  const x={...visual,unit:'bookings',rows:api.parseRows('Inlet | 108\nCliffs | 54\nEstuary | 38',false)};
  assert.throws(()=>api.checkBrief('', 'Which group?'));
  assert.throws(()=>api.checkBrief('Operations', ' '));
  const brief=api.checkBrief('Operations','Lowest bookings');
  const a=api.messages(x,false,brief.goal);
  assert.equal(a[0].focus,'Estuary');
  assert.equal(a.some(c=>c.id.startsWith('share-')),false);
  const b=api.messages(x,true,'Share');
  assert.match(b[0].title,/54%/);
  assert.match(b[0].annotation,/108 of 200/);
  assert.equal(b.find(c=>c.id==='gap-2-1').annotation,'−16 bookings vs Cliffs');
  assert.equal(api.exhibit({...x,focus:'Estuary'}).focus,'Estuary');
  assert.throws(()=>api.exhibit({...x,focus:'Another place'}));
  assert.throws(()=>api.exhibit({...x,focus:'',annotation:'a'.repeat(45)}));
});
test('rates and percentage points are separate from additive counts',()=>{
  for(const unit of ['%','％','pct','percent','percentage','百分比','pp']) {
    const x={...visual,unit,basis:'Target'};
    const choices=api.messages(x,true);
    assert.equal(choices.some(c=>c.id.startsWith('share-')),false);
    assert.match(choices.find(c=>c.id==='gap-1-0').title,/Target · South is 22.75 percentage points above North/);
    assert.match(api.findings(x).summary[1],/percentage points/);
    assert.throws(()=>api.exhibit({...x,whole:true,focus:'North'}));
  }
});
test('ties and zero totals never manufacture a winner or an invalid share',()=>{
  const x={...visual,kind:'table',unit:'items',rows:api.parseRows('West|0\nEast|0',false)};
  const choices=api.messages(x,true);
  assert.equal(choices[0].focus,'');
  assert.equal(choices.some(c=>c.id.startsWith('share-')),false);
  assert(!JSON.stringify(choices).includes('NaN'));
  assert.throws(()=>api.exhibit({...x,whole:true,focus:'East'}));
});
test('observed changes invite a challenge and a factual alternative without inventing a cause',()=>{
  const x={...visual,title:'Pass rate',rows:api.parseRows('Before | 62\nAfter | 77',false)};
  const claim='Study groups caused pass rates to rise';
  assert(api.findings(x,claim).issues.some(t=>t.includes('other explanations')));
  const rewrite=api.factualHeadline(x,'gap-1-0');
  assert.equal(rewrite,'Pass rate rose 15 percentage points');
  assert.equal(api.suggestsCause(x,rewrite),false);
  for (const copy of ['The change led to higher scores','新方法導致分數上升','新方法导致分数上升'])
    assert(api.suggestsCause(x,copy));
  for (const copy of ['A score rose after the change','The change did not cause the increase','新方法未必导致分数上升'])
    assert(!api.suggestsCause(x,copy));
  assert(!api.suggestsCause({...x,basis:'Target'},claim));
  assert(!api.suggestsCause({...x,kind:'steps'},claim));
  assert.equal(api.factualHeadline({...x,rows:api.parseRows('Before|71.5\nAfter|70.5',false)},'saved'),
    'Pass rate fell 1 percentage point');
});
test('a factual rewrite respects the comparison and never repeats a saved claim',()=>{
  const x={...visual,unit:'orders',rows:api.parseRows('West|52\nNorth|31\nEast|17',false),whole:true};
  assert.equal(api.messages(x,true,'Which team had the fewest orders?')[0].focus,'East');
  assert.equal(api.factualHeadline(x,'share-2'),'East accounts for 17% of the total');
  assert.equal(api.factualHeadline(x,'gap-1-0'),'North is 21 orders below West');
  assert.equal(api.factualHeadline({...x,focus:'East',annotation:'Private draft'},'saved'),'East · 17 orders');
  assert.equal(api.factualHeadline(x,'neutral'),'');
});
