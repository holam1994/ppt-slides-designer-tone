'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const base='../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/';
const {create}=require(base+'evidence.js');
const quick=require(base+'quick.js');

const examples=[
  ['How many subscriptions did the clover centre renew in March?',
    'The Clover centre renewed 41 subscriptions in February.',
    'The Clover centre ended 53 subscriptions in March.',
    'The Clover centre renewed 24 trial passes in March.',
    'The Maple centre renewed 39 subscriptions in March.'],
  ['¿Cuántos lectores de la biblioteca de Colina renovaron su tarjeta en abril?',
    'En marzo, 57 lectores de la biblioteca de Colina renovaron su tarjeta.',
    'En abril la biblioteca de Colina recibió a 95 nuevos lectores.',
    'En abril, 83 lectores de la biblioteca de Colina pidieron una tarjeta nueva.',
    'En abril, 14 lectores de la biblioteca de Jardín renovaron su tarjeta.'],
  ['नासिक में सितंबर में कितने किसानों ने ऋण पूरी तरह चुकाया?',
    'नासिक में सितंबर में 42 किसानों ने नया ऋण लिया।',
    'नासिक में सितंबर में 86 किसानों ने ऋण की पहली किस्त चुकाई।',
    'नासिक में अगस्त में 97 किसानों ने ऋण पूरी तरह चुकाया।',
    'सूरत में सितंबर में 19 किसानों ने ऋण पूरी तरह चुकाया।'],
  ['長野で3月に貸出自転車の修理が完了したのは何台ですか。',
    '長野では3月に貸出自転車を32台点検しました。',
    '長野では3月に貸出自転車の修理を58台受け付けました。',
    '長野では2月に貸出自転車の修理が27台完了しました。',
    '札幌では3月に貸出自転車の修理が98台完了しました。']
];
for(const [q,...records] of examples)test('A competing name blocks a direct quote — '+q,()=>{
  const db=create(),slide={id:'a',title:'Review',body:''};
  records.forEach((record,i)=>db.add('Source '+(i+1),record));
  // Direct selection before the first search must use the same veto.
  db.request(slide,q,['d4-1']);
  const {selection,checked}=db.selectQuote(slide,0);
  assert.equal(checked.canApply,false);
  assert.ok(checked.notes.some(n=>n.includes('different place or subject')));
  assert.equal(db.review(slide,selection).canApply,false);
  assert.throws(()=>db.accept(slide,selection));
  assert.equal(slide.body,'');
  db.cancel();
  assert.notEqual(quick.check(db,q,db.search(q)).kind,'answer');
  const ticket=db.prepareSemantic(q);
  const rows=db.applySemantic(q,{format:'tone-embedding-scores-v1',request:ticket.request,scores:[.6,.72,.76,.99]});
  assert.notEqual(quick.check(db,q,rows).kind,'answer');
});
test('A name check leaves genuine disagreements and time windows visible',()=>{
  const db=create(),q='How many library cards did the mobile branch renew in Whitby in March?';
  db.add('Main','In March the mobile branch renewed 63 library cards in Whitby.');
  db.add('Prior','In February the mobile branch renewed 73 library cards in Whitby.');
  db.add('Other','In March the fixed branch renewed 39 library cards in Whitby.');
  assert.equal(quick.check(db,q,db.search(q)).kind,'answer');
  db.add('Review','In March the mobile branch renewed 68 library cards in Whitby.');
  assert.equal(quick.check(db,q,db.search(q)).kind,'conflict');
});
