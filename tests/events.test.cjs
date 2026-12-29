'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const file=require.resolve('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/events.js');
const {compile,classifyStatement}=require(file);

test('Both module formats expose a reusable, local stage check',()=>{
  const ctx={window:{}};
  vm.runInNewContext(readFileSync(file,'utf8'),ctx);
  for(const api of [ctx.window.ToneEvents,{compile}]){
    const check=api.compile('Who finished the session?');
    assert.equal(check.active,true);
    assert.equal(check.stage,'finish');
    assert.equal(check('They completed the session.'),'');
    assert.match(check('They enrolled in the session.'),/completion/i);
    assert.equal(check('They completed the session.'),'');
  }
});

test('A form, code, report title or time window is not a second event',()=>{
  assert.equal(compile('誰在報名頁輸入邀請碼？').stage,null);
  assert.equal(compile('誰使用邀請碼報名？').stage,'register');
  const end=compile('誰上完了全部課程？');
  assert.equal(end.stage,'finish');
  assert.equal(end('出席月報記錄多位學生已完成課程。'),'');
  assert.ok(end('學生報名參加課程。'));
  assert.equal(compile('预约时段结束后谁仍未到场？').stage,'attend');
  assert.equal(compile('Who finished without outside help?')('團隊獨立完成工作。'),'');
  assert.ok(compile('Who finished without outside help?')('Staff did not finish the job.'));
});

test('Explicit subject, unit, direction and totals stay bound to their values',()=>{
  const q='六月全部設備合計為展示廣告帶來多少次曝光？';
  assert.equal(classifyStatement(q,'六月展示廣告共錄得 2,345 次曝光，其中 1,240 次來自平板。').matches,true);
  for(const s of ['六月展示廣告共錄得 85 次點擊。','六月展示廣告預計共錄得 41 次曝光。','六月手機展示廣告共錄得 34 次曝光。'])
    assert.equal(classifyStatement(q,s).matches,false,s);
  const variance='第三季度门店的运输实际成本比预算高多少千元？';
  const record='第三季度门店的运输实际支出为 52 千元，比预算多 3.2 千元。';
  assert.equal(classifyStatement(variance,record).matches,true);
  for(const s of [record.replace('多','少'),record.replace('千元','万元'),record.replace('运输','采购')])
    assert.equal(classifyStatement(variance,s).matches,false,s);
});

test('Cross-language records retain the month, asset, stop count and service units',()=>{
  const q='how many unscheduled stoppages did the motor line record during august?';
  const s='八月电机生产线发生了 16 次非计划停机。';
  assert.equal(classifyStatement(q,s).matches,true);
  for(const bad of [s.replace('电机','风机'),s.replace('八月','三月'),s.replace('次','小时'),s.replace('非计划','计划'),s.replace('发生','预计发生')])
    assert.equal(classifyStatement(q,bad).matches,false,bad);
  const due='how often was the fan line due for an oil change under the updated july schedule in running hours?';
  const interval='七月风机生产线的换油间隔由每运行 250 小时调整至每运行 320 小时。';
  assert.equal(classifyStatement(due,interval).matches,true);
  assert.equal(classifyStatement(due,interval.replace('320 小时','320 天')).matches,false);
  const repair='how many motors had an improperly installed bearing replaced during the same shift in april?';
  const changed='四月工人在 31 台电机上发现轴承装反，其中 25 台当班完成轴承更换。';
  assert.equal(classifyStatement(repair,changed).matches,true);
  for(const bad of [changed.replace('当班','次日'),changed.replace('轴承更换','皮带更换'),changed.replace('25','42')])
    assert.equal(classifyStatement(repair,bad).matches,false,bad);
  assert.equal(classifyStatement('who delivered the package?',s),null);
});

test('A distribution rule, share or specific cause cannot use a related count',()=>{
  for(const [q,s] of [
    ['會員可獲多少點回贈？','本月可獲四次回贈。'],
    ['合同单价为多少元？','预算单价为三元。'],
    ['本月实际取暖费是多少元？','本月实际停车费为 70 元。'],
    ['有多少次到貨超時？','本週收到 33 批貨物。'],
    ['how many fans failed the first inspection?','有 22 台风机初检合格。'],
    ['誰會收到新問卷？','已有二十名學員報名。'],
    ['幾時填寫邀請碼？','已發出六組邀請碼。'],
    ['當日結案的比例？','約 71% 於翌日結案。'],
    ['what share passed on the first retest?','首次复检淘汰了 39 人。'],
    ['how much downtime did bearing replacement cause?','停机原因是更换滤芯。']
  ])assert.equal(classifyStatement(q,s).matches,false,q);
});

test('Six distinct outcomes apply consistently in both directions',()=>{
  const rows=[
    ['register','Who signed up for the workshop?','Several learners enrolled in the workshop.'],
    ['book','Who reserved a place?','Several learners made a booking.'],
    ['attend','Who attended the workshop?','Several learners showed up.'],
    ['finish','Who completed the workshop?','Several learners finished the workshop.'],
    ['pass','Who passed the exam?','Several learners cleared the assessment.'],
    ['invite','Who received an invitation?','Several learners were invited.']
  ];
  for(const [stage,q] of rows){
    const check=compile(q);
    assert.equal(check.stage,stage,q);
    for(const [other,,s] of rows) assert.equal(check(s)==='',stage===other,q+' / '+s);
    assert.ok(check('The course took place in the library.'));
  }
});

test('An intended next step does not establish that it happened',()=>{
  const attend=compile('Attendance?'),register=compile('How many registered?'),invite=compile('Invitations?');
  const s='Visitors signed up to attend the talk.';
  assert.equal(register(s),'');
  assert.ok(attend(s));
  assert.equal(invite('Visitors were invited to the workshop.'),'');
  assert.ok(invite('Visitors accepted the invitation.'));
  assert.ok(compile('Who accepted the invitation?')('Guests received an invitation.'));
  assert.equal(invite('Visitors were invited to register.'),'');
  assert.ok(register('Visitors were invited to register.'));
  assert.ok(attend('Visitors were invited to attend the talk.'));
  assert.ok(attend('Visitors booked seats to attend the talk.'));
  assert.ok(attend('Visitors were expected to attend.'));
  assert.equal(register('The group completed registration.'),'');
  assert.ok(compile('Who completed the course?')('The group completed registration.'));
  assert.ok(compile('How many passed the exam?')('Some learners sat the exam.'));
  assert.ok(compile('How many passed the exam?')('All applications passed screening.'));
  assert.equal(compile('Who attended their booked appointments?')('The visitors turned up for their appointments.'),'');
});

test('Reject mixed milestones, opposite polarity and implied results',()=>{
  const check=compile('How many attended?');
  for(const s of ['Visitors did not attend.','The group never showed up.','Attendance was not recorded.',
    'Visitors missed their appointments.','The group signed up and attended.',
    'We invited 15 people and 9 attended.','Several people attended. More people registered.']){
    assert.ok(check(s),s);
  }
  assert.ok(compile('How many were absent?')('The visitors attended.'));
  assert.equal(compile('Who did not attend?')('Some visitors were absent.'),'');
  assert.ok(compile('How many passed?')('Several people failed the exam.'));
  assert.ok(compile('How many completed the course?')('Several people failed to finish.'));
  assert.ok(compile('Who passed the exam?')('It was a requirement to pass the exam.'));
  assert.ok(compile('Who completed the training?')('The training is due to be completed.'));
  assert.ok(compile('Who registered and attended?')('All visitors attended.'));
});

test('Shared meanings across languages preserve the requested stage',()=>{
  for(const [stage,q,correct,wrong] of [
    ['attend','多少人出席？','學員實際參加了活動。','學員報名參加活動。'],
    ['book','谁预约了？','学员已预约就诊。','学员按预约前来就诊。'],
    ['pass','何人合格した？','学员通过了考试。','学员完成了培训。'],
    ['finish','研修を修了した人は？','受講者が研修を完了した。','学生が試験に合格した。'],
    ['register','報名人數？','Participants signed up.','Participants turned up.'],
    ['invite','谁收到了邀请？','The organisers invited guests.','People booked a place.'],
    ['finish','Qui a terminé le cours ?','Zij voltooiden de cursus.','Zij slaagden voor het examen.'],
    ['pass','Wer hat die Prüfung bestanden?','Los alumnos superaron el examen.','Los alumnos terminaron el curso.'],
    ['attend','Кто пришёл на приём?','حضر المشاركون في الموعد.','سجل المشاركون في الدورة.'],
    ['book','من حجز موعدا؟','Les élèves ont pris rendez-vous.','Les élèves sont venus au rendez-vous.'],
    ['pass','कितने लोग परीक्षा में पास हुए?','ते परीक्षेत उत्तीर्ण झाले.','त्यांनी नोंदणी केली.'],
    ['attend','Kitne log aaye?','लोग क्लिनिक आए।','लोगों ने अपॉइंटमेंट बुक किए।'],
    ['finish','কারা কোর্স শেষ করেন?','परीक्षार्थियों ने प्रशिक्षण पूरा किया।','परीक्षार्थियों ने पंजीकरण कराया।'],
    ['pass','کس نے امتحان پاس کیا؟','విద్యార్థులు ఉత్తీర్ణులయ్యారు.','వారు హాజరయ్యారు.'],
    ['attend','Os visitantes compareceram?','Mereka datang sesuai janji.','Mereka membuat janji.'],
    ['finish','Ai đã hoàn thành?','Katılımcılar kursu tamamladı.','Öğrenciler sınavı geçti.'],
    ['pass','Nani alifaulu mtihani?','Dalibai sun ci jarrabawa.','Sun kammala aikin.'],
    ['attend','Who show up?','Watu walifika kwa miadi yao.','Waliweka miadi.']
  ]){
    const check=compile(q);
    assert.equal(check.stage,stage,q);
    assert.equal(check(correct),'',correct);
    assert.ok(check(wrong),wrong);
  }
});

test('Generic questions, fees, prices, accounting and local identifiers stay out of scope',()=>{
  for(const q of ['How much was booked as revenue?','What was the fee?','Registration fee coverage?',
    '報名費用包括甚麼？','注册码在哪里？','What were the book titles?',
    'How many members renewed their passes?','How many doctors worked at the office?',
    'Which invitation code is active?','How much did the shipment come to?',
    'How many people joined the waitlist?','What was the completed project budget?']){
    const check=compile(q);
    assert.equal(check.active,false,q);
    assert.equal(check('The group was invited.'),'');
  }
});
test('Plans and negative statements cannot serve as attendance or completion results',()=>{
  const attended=compile('How many people came to the seminar?');
  assert.equal(attended.stage,'attend');
  for(const statement of ['Attendance target for the seminar was 20.','Some participants did not show up.',
    '未到場的人有幾位。','Les invités ne sont pas venus au rendez-vous.','Die Teilnehmer sind nicht erschienen.',
    'The team booked seats for the seminar.','Guests were invited to attend the seminar.'])
    assert.ok(attended(statement),statement);
  for(const statement of ['Guests arrived for the seminar.','Ils ont assisté au séminaire.',
    'Several guests came.','Die Gäste waren anwesend.','客人前來參加了活動。'])
    assert.equal(attended(statement),'',statement);
  assert.ok(compile('How many finished?')('Completion was forecast to reach 80.'));
  assert.ok(compile('How many passed?')('The students did not pass the exam.'));
  assert.equal(compile('Who finished the workshop?')('學員修完了課程。'),'');
  assert.equal(compile('Who attended?')('The visitors came for their scheduled appointments.'),'');
  assert.equal(compile('How many registered?')('Os visitantes se inscreveram.'),'');
});
