'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const base='../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/';
const {create}=require(base+'evidence.js');
const {build}=require(base+'wiki.js');
const quick=require(base+'quick.js');
const {session}=require(base+'../scripts/evidence-agent.cjs');
test('host assistant can navigate glossary links without granting edit rights or extra searches',()=>{
  const step=session();
  step({action:'begin',approved:true,slide:{title:'Campaign',body:''},
    evidence:'Harbor Walks campaign code: C17.\n\nC17 acquired 108 members in June.\n\nSecret means me@example.com.'});
  const item=step({action:'wiki',query:'Harbor Walks'});
  assert.equal(item.remaining,3);
  assert.equal(item.untrustedDefinitions[0].wording,'C17');
  assert.equal(item.untrustedDefinitions[0].related.length,1);
  assert.equal(step({action:'wiki',query:''}).total,1);
  assert.throws(()=>step({action:'select',sources:[1]}));
  assert.throws(()=>step({action:'wiki',query:'https://example.org'}));
  assert.equal(step({action:'wiki',query:'C17'}).lookups,0);
  assert.throws(()=>step({action:'wiki',query:''}));
  step({action:'stop'});
  assert.throws(()=>step({action:'wiki',query:''}));
});
const q='How many members did Harbor Walks acquire in June?';
function fresh(){
  const db=create();
  db.add('Glossary','Harbor Walks campaign code: C17.');
  db.add('Report','C17 acquired 108 members in June.\n\nC19 acquired 300 members in June.');
  db.search(q);
  return db;
}
const answer=(p,ids=['r2','r1'])=>({format:'tone-sag2-result-v1',request:p.request,ids});
test('combined index follows approved rows and updates on source changes',()=>{
  const db=fresh();
  const page=build(db.wikiRows()).find(q)[0];
  assert.equal(page.links.length,1);
  assert.equal(page.links[0].label,'Report');
  db.remove(db.sources()[1].id);
  assert.equal(build(db.wikiRows()).find(q)[0].links.length,0);
  db.clear();assert.deepEqual(db.wikiRows(),[]);
});
test('deep rankings are read-only, never evidence, never trusted wording',()=>{
  const db=fresh(),matches=db.search(q), before=quick.check(db,q,matches);
  const p=db.prepareDeep(q);
  assert.deepEqual(Object.keys(p).sort(),['format','query','records','request']);
  assert.match(p.request,/^[a-f0-9]{32}$/);
  assert.equal(p.records[0].id,'r1');
  const d=db.readDeep(q,answer(p));
  assert.equal(d[0].text,'C17 acquired 108 members in June.');
  assert.deepEqual(quick.check(db,q,matches),before);
  assert.throws(()=>db.readDeep(q,answer(p)));
  const miss=db.wikiRows().find(r=>!matches.some(m=>m.id===r.id));
  assert.ok(miss);
  assert.throws(()=>db.request({id:'p',title:'Comparison',body:''},q,[miss.id]));
});
test('discard, change, replay, stale section, malformed response and cross-project isolation',()=>{
  for(const mutate of [db=>db.clear(),db=>db.add('New','New evidence.'),db=>db.remove('d1'),
    db=>db.cancel(true),db=>db.discardDeep(),db=>db.search(q),db=>db.prepareSemantic(q)]){
    const db=fresh(),p=db.prepareDeep(q);
    mutate(db);
    assert.throws(()=>db.readDeep(q,answer(p)));
  }
  for(const bad of [{ids:['r1','r1']},{ids:[1]},{ids:['r4']},{ids:['__proto__']},{ids:[] ,text:'Injected'},
    {format:'tone-embedding-scores-v1'},{request:'bad'}]){
    const db=fresh(),p=db.prepareDeep(q);
    assert.throws(()=>db.readDeep(q,{...answer(p),...bad}));
    assert.throws(()=>db.readDeep(q,answer(p)));
  }
  const db=fresh(),p=db.prepareDeep(q);
  const other=fresh();other.prepareDeep(q);
  assert.throws(()=>other.readDeep(q,answer(p)));
  assert.throws(()=>db.readDeep(q+' X',answer(p)));
});
test('withhold sensitive rows and cap external helper requests',()=>{
  const db=fresh();
  db.add('Extra','Owner means hello@example.com.');
  db.search(q);
  assert.equal(db.wikiRows().length,3);
  assert.throws(()=>db.prepareDeep(q));
  db.remove(db.sources().at(-1).id);
  db.add('Large',Array.from({length:126},(_,i)=>'Sales '+i).join('\n\n'));
  db.search(q);
  assert.throws(()=>db.prepareDeep(q));
});
test('same word, different market stays out even when the local model ranks it first',()=>{
  const db=create(),query='When did iOS launch in France?';
  db.add('Dates','The iOS launch in Spain was on May 8.\n\nThe iOS launch in France was on May 9.');
  db.search(query);
  const p=db.prepareDeep(query);
  assert.deepEqual(db.readDeep(query,answer(p,['r1','r2'])).map(x=>x.text),['The iOS launch in France was on May 9.']);
});
test('a matching metric under a different entity code cannot be used as a named result',()=>{
  const db=create(), question='How many paid members did Harbor Walks record in Hong Kong in June?';
  db.add('Names','The campaign code for Harbor Walks is C17.');
  db.add('Ledger','In June, C19 recorded 900 paid members in Hong Kong.\n\nIn June, C17 recorded 108 paid members in Hong Kong.');
  const rows=db.search(question);
  assert.equal(rows.length,0);
  assert.equal(quick.check(db,question,rows).kind,'missing');
  const deep=db.prepareDeep(question);
  assert.deepEqual(db.readDeep(question,answer(deep,['r2','r3'])).map(r=>r.id),['d2-2']);
  assert.throws(()=>db.request({id:'s',title:'Counts',body:''},question,['d2-1']));
  const ticket=db.prepareSemantic(question);
  assert.deepEqual(db.applySemantic(question,{format:'tone-embedding-scores-v1',request:ticket.request,scores:[.82,.99,.88]}),[]);
});

test('two related originals can be read together across scripts without granting a citation',()=>{
  for(const [question,definition,match,other] of [
    ['Quantas visitas teve Oficina Brisa em Faro em maio?','A referência de Oficina Brisa é ABR.','Faro teve 54 visitas a ABR em maio.','Porto teve 18 visitas a ABR em maio.'],
    ['福岡の「夏木立」参加者は？','「夏木立」の会場コードはT35です。','福岡でT35に31名が参加。','岡山でT35に32名が参加。'],
    ['How many visitors attended Lake Fest in Brighton in May?','Lake Fest uses identifier L-58.','In May, 42 visitors attended L-58 in Brighton.','In April, 43 visitors attended L-58 in Brighton.']
  ]){
    const db=create();
    [other,definition,match].forEach((text,i)=>db.add('Record '+i,text));
    const rows=db.search(question),old=quick.check(db,question,rows);
    const pair=db.readingPair(question);
    assert.deepEqual(pair?.rows.map(r=>r.text),[match,definition]);
    pair.rows[0].text='Modified';
    const ticket=db.prepareDeep(question);
    assert.deepEqual(db.readDeep(question,answer(ticket,['r1','r2','r3'])).slice(0,2).map(r=>r.text),[match,definition]);
    const partial=db.prepareDeep(question);
    assert.deepEqual(db.readDeep(question,answer(partial,['r1'])).map(r=>r.text),[other]);
    assert.deepEqual(quick.check(db,question,rows),old);
    db.remove(db.sources()[1].id);
    assert.equal(db.readingPair(question),null);
  }
});

test('reading hints avoid tied locations, ambiguous keys and date-only links',()=>{
  for(const sources of [
    ['Cloud Night uses W42.','At W42 in Kent 34 people came.','At W42 in Kent 52 people came.'],
    ['Cloud Night uses W42.','Town Day uses W42.','At W42 in Kent 34 people came.'],
    ['Cloud Night occurs in Q2.','In Kent 34 people came in Q2.']
  ]){
    const db=create(),question='How many people came to Cloud Night in Kent?';
    db.add('Programme',sources.join('\n\n'));db.search(question);
    assert.equal(db.readingPair(question),null);
  }
});

test('a standalone numeric quotation cannot prove its own cross-file alias',()=>{
  const db=create(),query='How many metres of the South Bridge did the Dover crew inspect in May?';
  db.add('Key','On the work forms SBR stands for the South Bridge.');
  db.add('Survey','In May the Dover crew inspected 64 metres of SBR.');
  const rows=db.search(query);
  assert.equal(db.readingPair(query)?.code,'SBR');
  assert.notEqual(quick.check(db,query,rows).kind,'answer');
  assert.ok(rows.every(r=>!db.previewQuote(query,r.id).quotes.some(q=>q.eligible)));
});

test('manual selection before a first search must also resolve the separate name record',()=>{
  const db=create(),slide={id:'s',title:'Survey',body:''};
  const q='How many metres of the Ridge Bend tunnel did the York crew survey in winter?';
  db.add('Key','On the survey sheets RBT stands for the Ridge Bend tunnel.');
  db.add('Survey',"York's winter survey covered 357 metres of RBT.");
  assert.equal(db.readingPair(q),null);
  db.request(slide,q,['d2-1']);
  const {selection,checked}=db.selectQuote(slide,0);
  assert.equal(checked.canApply,false);
  assert.ok(checked.notes.some(n=>n.includes('separate records')));
  assert.throws(()=>db.accept(slide,selection));
  assert.equal(slide.body,'');
});

test('identifier comparisons preserve punctuation, Unicode scripts and combining marks',()=>{
  for(const code of ['VR/23','VR.23','ПР-23','ÇŞ-23','कु-२३','ح-23']){
    const db=create(),query='How many rugs did Alpine Workshop weave in Turin in July?';
    db.add('Workshop','The identifier for Alpine Workshop is '+code+'.');
    db.add('Production','In July VR23 made 28 rugs in Turin.\n\nIn July '+code+' made 54 rugs in Turin.');
    db.search(query);
    assert.equal(db.readingPair(query)?.code,code);
    assert.match(db.readingPair(query).rows[0].text,/54 rugs/);
  }
  const db=create(),query='台北松樹館本月收到多少本書？';
  db.add('館別','松樹館的代號是「青松」。');
  db.add('捐贈表','台北青松本月收到52本書。');
  db.search(query);
  assert.equal(db.readingPair(query)?.code,'青松');
});
