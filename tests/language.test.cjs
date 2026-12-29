'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const evidence=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/evidence.js');
const events=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/events.js');
const qualifiers=require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/qualifiers.js');

// Simulate paragraph records from the reader. Test every pin on its own so
// another result cannot be silently omitted to bypass a disagreement.
function check(question,sections,wanted,canApply=true){
  const db=evidence.create(),slide={id:'demo',title:'Snapshot',body:''};
  const records=sections.map((text,i)=>({locator:'Page '+(i+1),text}));
  db.add('Report',{format:'tone-evidence-v1',records,warnings:[]});
  const hits=db.search(question);
  assert.deepEqual(hits.map(h=>h.text).sort(),wanted.map(i=>sections[i]).sort(),question);
  for(const h of hits){
    const prompt=db.request(slide,question,[h.id]);
    const reply=JSON.parse(prompt.split('\n\n').at(-3));
    const result=db.review(slide,{...reply,status:'supported',body:h.text,citations:[1],question:''});
    assert.equal(result.canApply,canApply,h.text+' '+result.notes.join(' '));
  }
}
test('Renewal reminders and renewals cover different actions and periods',()=>{
  check('How many readers renewed quarterly subscriptions in March?',[
    'In March 37 readers were invited to renew quarterly subscriptions.',
    'In March 42 readers renewed weekly subscriptions.',
    'In March 26 readers renewed quarterly subscriptions.'],[2]);
  check('How many members received renewal reminders?',[
    '68 members received renewal reminders.',
    '58 members renewed their cards.'],[0]);
});
test('Return counts do not establish how many loans remain outstanding',()=>{
  check('六月有多少本書尚未歸還？',['六月有 84 本書歸還。','六月有 12 本書尚未歸還。'],[1]);
  check('九月有多少个头盔按时归还？',['九月有 93 个头盔仍未归还。','九月有 33 个头盔按时归还。'],[1]);
});
test('A directional facility and freight mode identify the right group',()=>{
  check('How many vehicles entered the East terminal in April?',[
    'In April 17 vehicles entered the West terminal.','In April 68 vehicles entered the East terminal.'],[1]);
  check('三月份空運包裹的平均配送時間是多少？',[
    '三月份海運包裹的平均配送時間為7天。','三月份空運包裹的平均配送時間為3天。'],[1]);
});
test('A named tour requires attendance rather than reservations',()=>{
  check('How many guests joined the canyon tour in January?',[
    'In January 31 guests booked the canyon tour.','In January 18 guests joined the canyon tour.'],[1]);
});
test('Directional names require whole words, including compound directions',()=>{
  check('How many vehicles entered the East terminal in April?',[
    'In April 17 vehicles entered the northeast terminal.',
    'In April 54 vehicles entered the south-east terminal.',
    'In April 16 vehicles entered the East terminal.',
    'In April 22 vehicles entered the East terminalyard.'],[2]);
  check('How many trucks entered the Northwest depot in May?',[
    'In May 31 trucks entered the West depot.',
    'In May 40 trucks entered the Northwest depot.'],[1]);
});
test('A refusal, failed attempt or intention does not count as an actual renewal',()=>{
  check('How many readers renewed quarterly subscriptions in March?',[
    'In March 30 readers declined to renew quarterly subscriptions.',
    'In March 14 readers refused to renew quarterly subscriptions.',
    'In March 10 readers failed to renew quarterly subscriptions.',
    'In March 25 readers intended to renew quarterly subscriptions.',
    'In March 41 readers renewed quarterly subscriptions.'],[4]);
  check('How many customers renewed their passes in June?',[
    'In June 17 customers refused renewal of their passes.',
    'In June 35 customers renewed their passes.'],[1]);
});
test('A fair and an exhibition on the same topic need separate evidence',()=>{
  check('How many visitors attended the science fair in July?',[
    'In July 57 visitors attended the science exhibition.',
    'In July 13 visitors attended the science fair.'],[1]);
  check('How many visitors attended the art exhibition in March?',[
    'In March 89 visitors attended the art fair.',
    'In March 83 visitors attended the art exhibition.'],[1]);
});
test('A translated event with ambiguous type can raise a conflict but cannot prove attendance alone',()=>{
  const question='How many visitors attended the history fair in May?';
  const translation='五月有53名遊客參觀歷史展。';
  check(question,[translation],[0],false);
  check(question,[translation,'In May 36 visitors attended the history fair.'],[0,1],false);
});
test('Translated visitor counts must share the event topic and date',()=>{
  check('How many visitors joined the museum tour on Monday?',[
    '星期一有66名游客参加了校园导览。','星期二有58名游客参加了博物馆导览。','星期一有33名游客参加了博物馆导览。'],[2]);
  check('三月份有多少名訪客參觀藝術展？',[
    'In March 23 visitors attended the art exhibition.','In March 80 visitors attended the history exhibition.'],[0]);
});
test('Different languages can reveal conflicting attendance totals',()=>{
  check('How many visitors joined the city tour in May?',[
    '五月有125名遊客參加了城市導覽。','In May 152 visitors joined the city tour.'],[0,1],false);
});
test('A rate requires the same metric and observed status',()=>{
  check('五月份培训班的实际完成率是多少？',[
    '五月份培训班的实际出席率为87%。','五月份培训班的实际完成率为75%。','五月份培训班的完成率目标为80%。'],[1]);
});
test('Financial change requires the same metric, basis, direction and units',()=>{
  check('三季度南区销售额环比下降了多少？',[
    '三季度南区销售额同比下降了5%。','三季度南区销售额环比增长了2%。','三季度南区销售额环比下降了8%。',
    '三季度南区销售额环比下降了7元。','三季度南区利润环比下降了9%。'],[2]);
  check('三季度南区销售额是多少？',['三季度南区销售额环比下降了8%。'],[]);
});
test('Walk attendance may put the event before the visitors',()=>{
  check('How many visitors joined the hill walk?',[
    'On Friday 14 visitors joined the hill walk.',
    'The hill walk drew 14 visitors on Friday.',
    'The valley walk drew 26 visitors on Friday.',
    'The hill walk drew 4 inquiries on Friday.'],[0,1]);
});
test('Brand colour matches a named shade in either Chinese script',()=>{
  check('品牌颜色',['海軍藍是主要品牌顏色。','工作服的顏色是海軍藍。'],[0]);
  check('品牌顏色',['主要品牌颜色是海军蓝。','包装的颜色是红色。'],[0]);
});
test('Travel time does not measure departure delay',()=>{
  check('How many minutes late did the morning shuttle depart?',[
    'The morning shuttle ride took 14 minutes.',
    'The morning shuttle departed 6 minutes late.'],[1]);
});
test('A material and a water source need the requested property',()=>{
  check('What material were the reusable crates made of?',[
    'The reusable crates cost 12 euros.',
    'The reusable crates were made of steel.'],[1]);
  check('What was the main source of water for the orchard?',[
    'The orchard used 97 cubic metres of water.',
    'The main source of water for the orchard was a well.'],[1]);
});
test('An inspection count must come from the same batch',()=>{
  check('How many plates did the lab sample for the colour check on batch B12?',[
    'For the colour check on batch B123 the lab sampled 80 plates.',
    'For the colour check on batch B12 the lab compared 31 plates with the reference sample.'],[1]);
});
test('Equipment types and application deadlines require direct evidence',()=>{
  check('Which furnace did the lab use for lot H45?',[
    'The lab used oven 7 for lot H45.',
    'The lab used furnace 2 for lot H45.'],[1]);
  check('What was the deadline to apply for the pass?',[
    'The pass included a discount in March.',
    'The deadline for applications for the pass was 20 March.'],[1]);
});
test('Replay windows and introductory lessons are separate from attendance',()=>{
  check('For how many days could viewers replay the introductory webinar?',[
    'The introductory webinar had 131 attendees.',
    'The advanced webinar was available for replay for 21 days.',
    'The introductory webinar was available for replay for 9 days.'],[2]);
});
test('A translated district preserves direction and excludes compound names',()=>{
  check('How many people signed up for classes in the eastern district in June 2025?',[
    '2025年6月，東區的課程共有29人報名。','2025年6月，東北區的課程共有35人報名。'],[0]);
  check('How many employees finished the course in the southern district in April 2025?',[
    '2025年4月，南区共有83名员工完成了课程。','2025年4月，西区共有72名员工完成了课程。'],[0]);
});
test('Known month inflections retain the reporting period across scripts',()=>{
  assert.equal(qualifiers.calendar('eylülde ağustosta mart’ta ekimde'),'september august march october');
  assert.equal(qualifiers.calendar('আগস্টে সেপ্টেম্বরে জুনের মার্চে'),'august september june march');
  assert.equal(qualifiers.calendar('ఆగస్టులో సెప్టెంబరులో జూన్‌లో जूनच्या'),'august september june june');
  assert.equal(qualifiers.calendar('martinez okulda जानेवारीतच'),'martinez okulda जानेवारीतच');
  check('How many people attended their appointments in August?',[
    'Eylülde 16 kişi randevusuna geldi.','Ağustosta 41 kişi randevu aldı.',
    'Ağustosta 17 kişi randevusuna geldi.'],[2]);
});
test('Translated staff counts bind the number to a person, including noun-first counts',()=>{
  for(const s of ['32 salariés','16 Beschäftigte','11 medewerkers','9 çalışan','17 कर्मचाऱ्यांनी',
      'wafanyakazi 12 walifaulu','ma’aikata 27 sun kammala'])assert.ok(events.staffCount(s),s);
  for(const s of ['32 heures pour les salariés','16 Kurse für Beschäftigte','9% çalışan',
      'wafanyakazi 12 saa','ma’aikata 27','11 medewerkers en 8 leerlingen','4.5 salariés'])
    assert.equal(events.staffCount(s),false,s);
  check('How many employees passed the exam in April?',[
    'En avril, 14 salariés ont réussi l’examen.',
    'En avril, les salariés ont réussi 16 examens.',
    'En mars, 24 salariés ont réussi l’examen.'],[0]);
});
test('Retrieval distinguishes completed actions, bookings and intended visits',()=>{
  assert.deepEqual(events.concepts('They failed the exam.'),[]);
  assert.deepEqual(events.concepts('They booked appointments.'),[]);
  assert.deepEqual(events.concepts('They completed the course.'),events.concepts('Sie haben den Kurs abgeschlossen.'));
  const plan=qualifiers.profile('¿cuántos pueblos se propone visitar el equipo?');
  assert.ok(plan.target);
  assert.equal(qualifiers.eventFits(plan,qualifiers.profile('visitó tres pueblos'),'visitó tres pueblos'),false);
  assert.equal(qualifiers.profile('wohin soll ich gehen?').target,false);
  assert.equal(qualifiers.profile('peut-on emprunter un vélo ?').stage,'borrow');
});
