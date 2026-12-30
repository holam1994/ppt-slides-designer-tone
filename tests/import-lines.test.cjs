'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const window={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/editable.js'),'utf8'),{window});
function xml(marks,canva){
  let i=0;
  return window.ToneEditable.group({x:10,y:20,w:640,h:380,marks,alt:'Test'},()=>++i,{
    emu:x=>Math.round(x*9525),esc:x=>x,fill:c=>'<solid>'+c+'</solid>',canva});
}
const stroke={width:2,color:'#123456',alpha:1,dash:[]};
test('A Canva slope has a filled outline but original PowerPoint retains its line',()=>{
  const lines=[{kind:'path',path:[['moveTo',20,25],['lnTo',120,85]],stroke}];
  const before=xml(lines,false),out=xml(lines,true);
  assert.match(before,/fill="none"/);
  assert.match(out,/fill="norm"/);
  assert.match(out,/<a:close\/>/);
  assert.doesNotMatch(out,/NaN|Infinity/);
  assert.equal(xml(lines,false),before);
});
test('Broken lines retain four separate runs and a usable centreline across a vertex',()=>{
  const x=xml([{kind:'path',path:[['moveTo',0,0],['lnTo',7,0],['lnTo',20,0]],stroke:{...stroke,dash:[3,2]}}],true);
  assert.equal((x.match(/<a:moveTo>/g)||[]).length,5);
  assert.doesNotMatch(x,/custDash/);
  assert.match(x,/190500/);
});
test('Curves, frames, closed outlines and unaffected filled areas have bounded geometry',()=>{
  const marks=[{kind:'rect',x:2,y:2,w:4,h:6,stroke},{kind:'ellipse',x:2,y:4,w:30,h:30,stroke},
    {kind:'path',path:[['moveTo',10,10],['cubicBezTo',12,11,13,1,19,5],['close']],stroke}];
  const x=xml(marks,true);
  assert.doesNotMatch(x,/NaN|Infinity|fill="none"/);
  assert.equal((x.match(/<p:sp>/g)||[]).length,3);
  const filled=[{...marks[0],fill:{color:'#ff0000',alpha:1}}];
  assert.equal(xml(filled,true),xml(filled,false));
});
