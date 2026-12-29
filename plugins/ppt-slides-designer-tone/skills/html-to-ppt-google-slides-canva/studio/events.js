/* One local predicate per question. The caller checks quantities, entities,
 * dates, duration and source boundaries. No training data or input is stored.
 * check.active indicates a recognized constraint. check.stage names the
 * requested stage, 'mixed' for overlapping outcomes, or null if unrestricted.
 */
(() => {
  'use strict';
  function normalize(s){
    return s.normalize('NFKC').toLowerCase().normalize('NFD')
      .replace(/(\p{Script=Latin})\p{M}+/gu,'$1')
      .replace(/[\u064b-\u065f\u0670]/gu,'').normalize('NFC')
      .replace(/[’‘]/gu,"'").replace(/ı/gu,'i').replace(/ƙ/gu,'k').replace(/đ/gu,'d')
      .replace(/ё/gu,'е').replace(/\s+/gu,' ').trim();
  }

  // Keep cues for a completed action separate from its object. An appointment
  // can be booked, attended or missed. An exam can be taken without being passed.
  const cues={
    register:[
      /\b(?:register(?:ed|ing|s)?|registrations?|registrants?|enrol(?:l|led|ed|ling|ing|ments?|lments?|s|ls)?|sign(?:ed|ing|s)?[ -]?ups?|inscrib\w*|inscri[tp]\w*|anmeld\w*|angemeldet|eingeschrieben|ingeschreven|inschri\w*|aangemeld|mendaftar\w*|pendaftaran|kaydol\w*|kayit|rajista\w*|[a-z]*jiandikish\w*)\b/u,
      /\b(?:meld\w* .{0,70}\ban|schrev\w* .{0,70}\bin|dang ky|inscrev\w*|registros?|matricul\w*)\b/u,
      /報名|报名|註冊|注册|登記參加|登记参加|申し込|申込|登録|зарегистр|записал|состоялась регистрация|سجل|تسجيل|نام لکھوا|رجسٹر|पंजीकरण|नोंदणी|नाम लिख|নাম লেখ|নিবন্ধন|నమోదు/u
    ],
    book:[
      /\b(?:booked|bookings?|reservations?|reserved|reserving|reservar\w*|reservier\w*|geboekt|boeken|buchen|gebucht|agendar\w*|memesan|pemesanan)\b/u,
      /\b(?:book (?:an? |the |their |your )?(?:appointment\w*|seat\w*|slot\w*|place\w*|ticket\w*|session\w*|table\w*|room\w*)|(?:ma[dk]e|schedul\w*|set up|arrang\w*|got|secured) .{0,38}\bappointments?|appointment\w* (?:book|banay\w*)|(?:pid\w*|solicit\w*|concert\w*) .{0,25}citas?|marcar\w* .{0,25}consultas?|vereinbart\w* .{0,45}termin\w*|(?:pris|prendre|prennent) .{0,12}rendez-vous|maak\w* .{0,40}afspraak|membuat janji|dat lich|randevu al\w*|[a-z]*weka miadi|yi alkawar\w*)\b/u,
      /[訂订]房|預約|预约|預訂|预订|予約|заброниров|записал\p{L}* на прием|حجز|وقت لیا|بک کی|बुक (?:कि|कर)|भेटीची वेळ ठरव|বুক কর|బుక్/u
    ],
    attend:[
      /\bwalk drew \d[\d,]* visitors?\b/u,
      /\bjoined (?:the |a |an )?(?:[a-z-]+ ){1,3}(?:tour|walk|workshop|session|class|meeting|event)\b|(?:[訪访]客|[遊游]客)(?:[參参]加了?|[參参][觀观])/u,
      /\b(?:(?:guests?|visitors?|people|employees?|customers?|attendees?|participants?|students?|many) (?:actually |really )?(?:came|arrived)(?! to (?:a total|[$£€]|\d))|(?:came|arrived|went|made it) (?:to|for|at) .{0,36}(?:seminar|conference|concert|festival|training|class|session|tour)|assiste\w* (?:a|au|aux)|anwesend\w*|gekommen|walked in|in person attendance)\b/u,
      /(?:前來|前来|現場|现场|到場|到场)[參参]加|[參参]加了|[0-9]\s*人[參参]加|到課|到课|報到|报到|出勤|出席者|参加者|참석/u,
      /\b(?:attend(?:ance|ed|ing|ees?|s)?|turnout|show(?:ed|ing|s)? up|turn(?:ed|ing|s)? up|checked[ -]in|check[ -]ins?|present at|were present|in attendance|took part|participated|participacion|asisti\w*|asistencia|acudi\w*|comparec\w*|teilgenommen|teilnahm\w*|opdagen|aanwezig\w*|hadir|datang|aay[ae]|aayi|[a-z]*lifika|[a-z]*hudhuria)\b/u,
      /\b(?:(?:came|come|arriv\w*) (?:to|for|at) .{0,46}(?:appointments?|class|course|meeting|clinic|sessions?|training|event|workshop|show|talk|venue|exhibition)|joined (?:the |a |an )?(?:class|sessions?|walks?|tour|workshop|event|meeting)|se (?:sont )?present\w*|(?:venu\w*|foram) .{0,35}(?:rendez-vous|consulta\w*)|(?:nahm\w* .{0,45}termin\w* wahr)|erschienen|kwamen .{0,54}afspraak|den kham|randevu\w* .{0,22}gel\w*|je asibiti\w*)\b/u,
      /全勤|出席|到場|到场|入場人數|入场人数|到訪人數|到访人数|到診|到诊|前來就診|前来就诊|赴約|赴约|簽到|签到|實際參加|实际参加|來場|来場|受診|参加した|пришл|пришел|явил|присутств|حضر|حضور|معاينے.* ايے|حاضر|क्लिनिक आए|उपस्थित|शामिल हुए|भेटीसाठी.*आले|অ্যাপয়েন্টমেন্ট.*(?:আসেন|এসেছি)|হাজির|హాజర|వచ్చారు/u
    ],
    finish:[
      /修完|完課|完课|結業人數|结业人数|履修済|수료|закончили/u,
      /\b(?:finish(?:es|ed|ing|ers?)?|complet(?:e[ds]?|ing|ions?)|ended|closed|termin(?:aron|ado\w*|ou|aram|e|ee?s?|aient)|completar\w*|conclui\w*|achev\w*|absolvier\w*|abgeschlossen|voltooi\w*|afgerond|menyelesaikan|menuntaskan|selesai|tamamla\w*|kammala\w*|[a-z]*maliza|[a-z]*kamilish\w*|poora|pura|hoan thanh)\b/u,
      /\b(?:schloss\w* .{0,75}\bab|rondd\w* .{0,65}\baf|suivi .{0,75}jusqu'au bout)\b/u,
      /完成|完工|竣工|結束|结束|修畢|修毕|修了|完了|заверш|окончил|закончил|прошл\p{L}* (?:обучен|курс|подготовк)|اكمل|اتم(?:\s|$)|انهى|مکمل|पूरा|पूरी|पूर्ण|শেষ কর|সম্পন্ন|పూర్తి/u
    ],
    pass:[
      /\b(?:passed|pass|passing|cleared|superaron|aprobaron|aprovad\w*|passaram|bestanden|reussi\w*|slaag\w*|geslaagd|lulus|gecti\w*|basarili|[a-z]*faulu|vuot qua|thi do|ci jarrab\w*)\b/u,
      /(?:通過|通过|考過|考过|及格|合格)|сдал|اجتاز|نجح|کامیاب|پاس|पास|उत्तीर्ण|পাস|উত্তীর্ণ|ఉత్తీర్ణ/u
    ],
    invite:[
      /\b(?:invit(?:e[ds]?|ing|ations?|ados?|ada\w*|ar\w*|ees?)|convite\w*|convid\w*|eingeladen|einladung\w*|uitgenodigd|uitnodiging\w*|undangan|diundang|davet\w*|[a-z]*alikwa|gayyat\w*|moi tham gia)\b/u,
      /邀請|邀请|受邀|招待|пригла[шс]|دعوة|دعوت|مدعو|आमंत्र|निमंत्र|আমন্ত্রণ|ఆహ్వాన/u
    ]
  };
  const exam=/\b(?:exam\w*|tests?|assessment\w*|prueba\w*|provas?|prufung\w*|abschlussprufung\w*|eindexamen|ujian|sinav\w*|mtihani|jarrab\w*|thi)\b|考試|考试|測驗|测验|試験|экзамен|اختبار|امتحان|परीक्षा|পরীক্ষা|పరీక్ష/u;
  const absence=/\b(?:absen(?:ce|t|tees?)|no[ -]?shows?|missed (?:their |the |an? )?(?:appointments?|class|session|training))\b|缺席|爽約|爽约|失約|失约|未到場|未到场|欠席/u;
  const failed=/\b(?:failed|flunked|failures?)\b|不合格|不及格|未及格|落第/u;
  const negation=/\b(?:not|never|didnt|wasnt|werent|failed to|unable to|without|unconfirmed|unknown|unreported|unavailable|no evidence|no data|no one|nicht|kein\w*|niet|geen|nunca|nao|pas de|nahi|tidak|belum|khong|no (?:se |han )?(?:asist|complet|termin|aprobar)\w*)\b|n't\b|n[' ]\w+ pas\b|沒有|没有|未能|未曾|未完成|未通過|未通过|未出席|未報名|未报名|並未|并未|無人|无人|しなかった|していない|(?:^|\s)не\s|لم |ليس |نہیں|नहीं|नाही|হয়নি|లేదు/u;
  const pending=/\b(?:expected|required|asked|scheduled|due|hoping|planning|intending) to\b|\b(?:must|should|would|could|might|plans? to|hopes? to|requirement to|targets?|goals?|forecasts?|forecasted|projected|anticipated|expected|planned)\b|預計|预计|尚待|有待|目標|目标|預測|预测/u;

  function classify(text){
    // A price, identifier, accountant's entry or title need not imply an event.
    const s=normalize(text)
      // The preposition in "spot-check in May" introduces a date.
      .replace(/\bspot[- ]check(?:ed|s|ing)?\b/gu,'inspection')
      .replace(/[結结][業业](?=[後后])/gu,'完成')
      .replace(/(?<![未沒没不])通[過过]首[檢检]/gu,'首检合格')
      // Source attributions do not describe an additional booking event.
      .replace(/\bbooking (?:log|report|ledger|register) (?=(?:lists?|records?|reports?|states?|shows?)\b)/gu,'')
      // A cancelled appointment identifies a booking even if the record
      // calls it an appointment. A visit alone remains a separate event.
      .replace(/\bcancel(?:led|ed) ((?:[\w-]+ ){0,7})appointments?\b/gu,'cancelled $1bookings')
      // A code or form may be issued, visited or shared without the person
      // having registered or been invited. Keep any separate verb in the text.
      .replace(/邀[請请](?:[碼码]|[鏈链][接結]|[編编][號号])|[報报]名(?:[頁页]面?|表[單单]?(?!.{0,28}[開开]放))/gu,' ')
      // A booking window is a time reference. A report title isn't an outcome.
      .replace(/[預预][約约](?:[時时]段|窗口)(?:[結结]束)?|出席(?:[週周月季年][報报]|[報报]告)/gu,' ')
      .replace(/上完(?=(?:了)?(?:第[一二三四五六七八九十\d]+堂|首堂|最後一堂|最后一堂)?.{0,6}[課课])/gu,'完成')
      // "Without assistance" qualifies how work was done, not whether it was done.
      .replace(/\bwithout (?:any )?(?:(?:outside|external|additional) )?(?:assistance|help|support)\b/gu,' ')
      // "Registration closed" sets a cutoff. It does not also report completion.
      .replace(/完成(?:實名|实名)登[記记]|[報报]名[結结]束/gu,'報名')
      // Finishing a booking is a booking event. Calendar boundaries are not attendance outcomes.
      .replace(/\bcompleted (?=(?:[\w-]+ ){0,2}(?:bookings?|reservations?)\b)/gu,'')
      .replace(/\b((?:quarter|month|year|q[1-4])) ended\b/gu,'$1')
      .replace(/\b(?:registration|booking|invitation|enrolment|enrollment) (?:codes?|fees?|prices?|ids?|links?)\b|(?:報名|报名|注册|註冊)(?:費用?|费用?|碼|码)/gu,' ')
      .replace(/\bbooked (?:as |a )?(?:revenue|expense|income|profit|cost|provision|loss)\b|\bcompleted (?=\w+ (?:budget|cost|price)\b)/gu,' ');
    const found=new Set();
    for(const [stage,patterns] of Object.entries(cues)){
      if(patterns.some(re=>re.test(s))) found.add(stage);
    }
    // A recorded headcount at an event can state attendance without the verb.
    if(/\b(?:door count|(?:distinct|unique|individual) visitors? (?:at|to|for) (?:the |a )?(?:[a-z-]+ ){0,2}(?:workshop|venue|festival|concert|theatre|theater|museum|exhibition|fair|event|conference)s?\b)/u.test(s)&&
       !/\b(?:forecast|planned|registered|invited|expected|projected|capacity|online|website|site|app|web|portal|page|digital|virtual|stream|traffic|clicks?|downloads?)\b/u.test(s))found.add('attend');
    const hasExam=exam.test(s),absent=absence.test(s),failure=failed.test(s)&&hasExam;
    if(absent) found.add('attend');
    if(failure) found.add('pass');
    // "Pass" also describes tickets, approvals and movement. Require exam
    // context outside a short, unqualified count of people who passed.
    if(!hasExam&&/[驗验]收(?:合格|通[過过])|通[過过][驗验]收/u.test(s))found.delete('pass');
    if(!hasExam&&/\b(?:student|family|monthly|daily|annual|season|weekly|adult|travel) pass (?:renewals?|sales|holders?|purchases?|prices?|fees?|costs?|tickets?)\b/u.test(s)) found.delete('pass');
    if(!hasExam&&!/\b(?:who|people|many|learners?|students?|candidates?|employees?|staff|participants?|workers?) (?:passed|pass)\b|\bpass rate\b|合格|及格|उत्तीर्ण|উত্তীর্ণ|ఉత్తీర్ణ/u.test(s))
      found.delete('pass');
    if(/(?:записал\p{L}* на прием)/u.test(s)) found.delete('register');
    if(/按(?:照)?[預预][約约].{0,8}(?:到|就)[診诊]|予約(?:通り|どおり)受診|\b(?:their|the|our|a|my|his|her|your) (?:booked|reserved|scheduled) (?:appointments?|slots?|places?|seats?)\b/u.test(s)&&found.has('attend'))
      found.delete('book');
    if(/\b(?:(?:closed|finished|completed) (?:the |their )?(?:registration|booking|enrolment|enrollment)|(?:registration|enrollment|enrolment) (?:ended|closed))\b|完成(?:報名|报名|登記|登记|預約|预约)/u.test(s))
      found.delete('finish');
    // A stated purpose is not evidence of reaching the next milestone.
    const purpose=/\bto (?:attend|participate|complete|finish|register|enrol\w*|sign up|book|pass)\b|報名參加|报名参加/u.test(s);
    if(purpose&&found.has('invite')){
      found.clear();
      found.add('invite');
    }
    if(purpose&&(found.has('register')||found.has('book'))){
      for(const key of ['attend','finish','pass']) found.delete(key);
    }
    const stage=found.size>1?'mixed':found.values().next().value||null;
    const reply=stage==='invite'?(
      /\baccept\w*\b|接受邀[請请]/u.test(s)?'accepted':
      /\b(?:declin\w*|reject\w*)\b|拒[絕绝]邀[請请]/u.test(s)?'declined':null):null;
    return {stage,reply,negative:absent||failure||negation.test(s),pending:pending.test(s)};
  }
  const labels={finish:'completion',pass:'exam pass',register:'registration',attend:'attendance',invite:'invitation',book:'booking'};
  // Match the action being measured, especially when one source mentions
  // several adjacent stages. A topic or shared unit alone is insufficient.
  const missed=/\b(?:no[- ]shows?|miss(?:ed)? (?:their )?(?:visits?|appointments?)?[^.!?]{0,36}without cancel\w*|missed without cancel\w*)\b|爽約|爽约|未到[場场]且未取消/u;
  const wait=/\b(?:wait(?:ing)? (?:time )?(?:at|for) (?:the )?(?:check[- ]in|reception|front desk)|check[- ]in wait)\b/u;
  const energy=/[發发](?:了|出|了多少|出多少)?(?:[幾几]度|多少度)?[電电]|(?:electricity|power|energy) (?:was )?(?:generated|generation)\b|\bgenerated (?:electricity|power|energy)\b/u;
  const energySold=/(?:[賣卖]給|[賣卖]给|售予|售出|[銷销]售|售[電电]).{0,25}[電电]|[電电](?:力|量)?.{0,16}(?:售予|售出|[賣卖][給给])|售[電电]量|\b(?:electricity|power|energy) (?:was )?sold\b/u;
  const deployment=/\b(?:deployed|put .{1,60}into service|entered service|commissioned)\b|投入(?:使用|服役|[營营][運运])/u;
  const voucher=/[券劵]|\b(?:coupons?|vouchers?)\b/u;
  const redeem=/核[銷销]|[兌兑][換换]|\bredeem(?:ed|ing)?\b|\bredemptions?\b/u;
  const issued=/派[發发]|[發发](?:出|放)|\b(?:issued|distributed)\b/u;
  const joined=/(?:新(?:增|[登註注][記记冊册]|加入)|新入[會会]).{0,18}[會会][員员]|[會会][員员].{0,10}新(?:增|加入)/u;
  const grid=/[併并][網网]|接入[電电][網网]|\b(?:grid connection|connected to the grid)\b/u;
  const onTime=/\b(?:on[- ]time|within (?:the )?(?:promised|agreed|scheduled) (?:delivery )?(?:time )?(?:window|deadline))\b|按[時时]送[達达]|準時送達|准时送达/u;
  const onTimeDelivery=q=>onTime.test(q)&&/\bdeliver(?:y|ies|ed)\b|送[達达]/u.test(q);
  const unloading=/卸(?:完|[貨货])|卸[貨货]完成/u;
  const arrivalToUnload=q=>unloading.test(q)&&/(?:抵[達达]|到[達达])/.test(q)&&/多久|耗[時时]|[時时][間间]/u.test(q);
  const response=/\bresponse rate\b|回[覆复]率|答[覆复]率/u;
  const opening=/\b(?:opening|first) day\b|首日|第一天/u;
  const uniqueEntry=/\b(?:distinct|unique) (?:visitors?|attendees?)\b|[獨独]立入[場场]人[數数]/u;
  const support=/\b(?:support |enterprise |urgent )tickets?\b|工[單单]/u;
  const firstReply=/\bfirst (?:reply|response)\b|首次(?:回[覆复]|[響响][應应])/u;
  const resolved=/\bresolved\b|解[決决]/u;
  const deadlines=/\b(?:within|met) (?:the )?(?:agreed |promised )?(?:deadline|time limit)\b|(?:[約约]定)?[時时]限[內内]/u;
  const change=/\b(?:percentage points?|pp|basis points?|(?:increased|improved|grew|decreased|rose|fell|dropped|declined|up|down|changed) by)\b|百分[點点]|(?:增加|下降|上升|下跌|提高|降低)(?!到|至)/u;
  const absentCount=/\d[\d,]* (?:no[- ]shows?\b|(?:appointments?|visits?|bookings?) (?:were |was )?(?:no[- ]shows?|missed without cancel\w*))|\b(?:no[- ]shows?|missed appointments?) (?:totalled|totaled|numbered|reached|were|was|accounted for) \d|\d+\s*(?:人|名|宗|次|個|个)(?:預約|预约)?爽[約约]/u;
  const memberCount=/\d[\d,]*\s*(?:(?:名|位)(?:新(?:增|[註注][冊册])?)?[會会][員员]|(?:人|位|名[顧顾]客)新(?:登[記记]|[註注][冊册])成[為为][會会][員员])|[會会][員员][人數数]{1,2}(?:[為为]|共|達|达)?\s*\d/u;
  const unfulfilled=/\b(?:never|without|yet to|not|cannot|pending|expired|scheduled|due to|waiting|awaiting|will|planned|expected|unredeemed)\b|(?:未|待|尚未|預計|预计|[計计][劃划]|[無无]法|沒有|没有|不能).{0,6}(?:核[銷销]|[兌兑][換换]|派[發发]|[發发]放)|[過过]期|失效/u;
  function measures(q){
    const rules=[];
    const need=(matches,reason)=>rules.push(s=>matches(s)?'':reason);
    if((response.test(q)||onTimeDelivery(q))&&!change.test(q))
      need(s=>!change.test(s),'A change in the rate does not establish its level.');
    if(arrivalToUnload(q))need(s=>/(?:抵[達达]|到[達达]).{0,18}(?:完成卸[貨货]|卸完[貨货]|卸[貨货]完成)/u.test(s),
      'Find the time from arrival to the end of unloading.');
    if(response.test(q)){
      need(s=>response.test(s),'Find the survey response rate rather than a headcount or score.');
      if(/\bsurvey\b|[調调]查/u.test(q))need(s=>/\bsurvey\b|[調调]查|[問问]卷/u.test(s),'Find the survey that was asked about.');
      if(/\bexhibitors?\b|[參参]展商/u.test(q))need(s=>/\bexhibitors?\b|[參参]展商/u.test(s),'Check who was invited to the survey.');
      if(/\breturning next year\b|[續续]展/u.test(q))need(s=>/\breturning next year\b|[續续]展/u.test(s),'Check the subject of the survey.');
    }
    if(uniqueEntry.test(q)&&opening.test(q))need(s=>uniqueEntry.test(s)&&opening.test(s)&&
      (!/\bexhibition\b|展[覽览]/u.test(q)||/\bexhibition\b|展[覽览]/u.test(s)),
      'Find the unique visitor count for the opening day.');
    if(support.test(q)){
      if(/\burgent\b|[緊紧]急/u.test(q))need(s=>/\burgent\b|[緊紧]急/u.test(s),'Check ticket priority.');
      if(/\benterprise\b|企[業业]客[戶户]/u.test(q))need(s=>/\benterprise\b|企[業业]客[戶户]/u.test(s),'Check the customer group.');
      if(firstReply.test(q))need(s=>support.test(s)&&firstReply.test(s),'Check first response time separately from resolution time.');
      if(resolved.test(q))need(s=>support.test(s)&&resolved.test(s)&&(!deadlines.test(q)||deadlines.test(s)),
        'Find resolved tickets for the same deadline.');
    }
    if(missed.test(q))need(s=>missed.test(s)&&(!/\bhow many\b|多少/u.test(q)||absentCount.test(s)),
      'Check the no-show count. A cancellation does not establish a missed appointment.');
    if(wait.test(q))need(s=>/\bwait(?:ed|ing)?\b/u.test(s)&&/\b(?:check[- ]in|reception|front desk)\b/u.test(s)&&/\d\s*(?:seconds?|minutes?|hours?)\b/u.test(s),
      'Find the waiting time at check-in.');
    if(voucher.test(q)&&(redeem.test(q)||issued.test(q))){
      const action=redeem.test(q)?redeem:issued;
      need(s=>voucher.test(s)&&action.test(s)&&!(redeem.test(s)&&issued.test(s))&&!unfulfilled.test(s),
        'Check whether the vouchers were issued or redeemed. Find a separate figure for the requested step.');
    }
    if(grid.test(q))need(s=>grid.test(s)&&!/(?:未|待|尚未|[計计][劃划]|即將|即将).{0,8}[併并][網网]|\b(?:awaiting|pending|planned)\b/u.test(s),
      'Check the connection to the grid separately from installation.');
    if(energy.test(q)||energySold.test(q)){
      const selling=energySold.test(q);
      need(s=>(selling?energySold:energy).test(s)&&!(energySold.test(s)&&energy.test(s))&&
        (!/[幾几]度|多少度/u.test(q)||/\d\s*度/u.test(s)),
        'Check whether the figure is electricity generated or electricity sold.');
    }
    if(joined.test(q))need(s=>joined.test(s)&&(!/多少|[幾几]名/u.test(q)||memberCount.test(s)),'Find new members. A first purchase or redemption is a different event.');
    if(onTimeDelivery(q))need(s=>onTimeDelivery(s)&&!/\b(?:not|never|missed|failed)\b|未按[時时]/u.test(s)&&
      !/(?:%|percent|fraction|share)\s+of (?:the |all )?on[- ]time deliveries\b|按[時时]送[達达].{0,8}(?:當中|当中|之中)/u.test(s),
      'Find the share of deliveries that arrived on time.');
    if(deployment.test(q)&&/\b(?:how many|number of)\b/u.test(q)){
      // Select a fixed noun from the vocabulary. Count and verb must be
      // adjacent to that noun, without a second subject in between.
      const vehicle=q.match(/\b(vans?|cars?|bus(?:es)?|trucks?|vehicles?|trains?|machines?|devices?|units?)\b/u)?.[1];
      const noun=vehicle==='bus'||vehicle==='buses'?'bus(?:es)?':vehicle?.replace(/s$/u,'')+'s?';
      const group='\\b\\d[\\d,]*\\s+(?:(?:new|electric|diesel|hybrid|additional|delivery) ){0,3}'+noun+'\\b';
      const count=vehicle&&new RegExp('(?:\\b(?:deployed|commissioned|put) '+group+'(?: into service)?|'+group+' (?:(?:were|was|have been|had been) )?(?:deployed|commissioned|put into service|entered service))\\b','u');
      need(s=>deployment.test(s)&&!/\b(?:approval|planned|will|due to|not|yet|pending|expected|could|awaiting|scheduled|to be deployed)\b/u.test(s)&&
        (!count||count.test(s)),
        'Find the number actually put into service. Check approval and deployment separately.');
    }
    return rules;
  }
  function compile(query){
    // Checking in an item before departure is a handling requirement.
    // It does not establish how many passengers attended an event.
    const baggage=/\bcheck[ -]in (?:their |a |the )?(?:bicycles?|bikes?|luggage|bags?|baggage)\b/u;
    const handling=baggage.test(query);
    const rules=measures(query);
    const wanted=classify(handling?query.replace(baggage,''):wait.test(query)?query.replace(/check[- ]in/gu,'reception'):query);
    const check=text=>{
      for(const rule of rules){
        const reason=rule(text);
        if(reason)return reason;
      }
      if(handling){
        const bike=/\b(?:bicycles?|bikes?)\b/u.test(query);
        const item=bike?/\b(?:bicycles?|bikes?)\b|[單单][車车]|自行[車车]/u:/\b(?:luggage|bags?|baggage)\b|行李/u;
        if(!item.test(text)||!/\bcheck(?:ed)?[ -]in\b|[辦办]理.{0,16}手[續续]|托[運运]/u.test(text)||
           /\b(?:never|not|no longer)\b|不用|[無无]需|不必/u.test(text))
          return 'Find check-in instructions for the requested item.';
      }
      if(!wanted.stage) return '';
      const actual=classify(text);
      // Only membership can use club enrolment as evidence of signing up.
      if(wanted.stage==='register'&&!actual.stage&&/\bsigned up\b/u.test(query)&&
        (/\b(?:who|when they) signed up\b/u.test(query)||/\bsigned up (?:for|to join) (?:the |a )?(?:[a-z-]+ ){0,3}club(?:$| at | in | on | during )/u.test(query))&&
        !/\b(?:workshop|class|session|course|event|meeting|seminar|trial|team|tournament)s?\b/u.test(query)&&
        /\bjoined (?:a |the )?(?:[a-z-]+ ){0,3}club\b/u.test(text)&&!actual.negative&&!actual.pending)return '';
      if(wanted.stage==='mixed') return 'Ask about one event stage at a time.';

      if(wanted.stage==='attend'&&!actual.stage&&/\b(?:took part|participated) in (?:the |a )?(?:[a-z-]+ ){0,3}survey\b/u.test(query)&&
        !/\b(?:attended?|attendance|visits?|showed up)\b/u.test(query)&&
        /\b(?:surveyed|survey respondents?|responded to (?:a |the )?survey)\b/u.test(text)&&!actual.negative&&!actual.pending)return '';
      if(actual.stage==='mixed') return 'Separate the event stages before using this passage.';
      if(actual.stage!==wanted.stage) return 'Find explicit evidence of '+labels[wanted.stage]+'.';
      if(actual.reply!==wanted.reply) return 'Distinguish invitations sent from responses received.';
      if(!!actual.negative!==!!wanted.negative) return 'Check whether this event actually took place.';
      if(actual.pending&&!wanted.pending) return 'An intended step does not confirm that it happened.';
      return '';
    };
    check.active=handling||wanted.stage!==null||rules.length>0;
    check.numeric=rules.length>0;
    check.noShow=missed.test(query);
    check.onTimeDelivery=onTimeDelivery(query);
    check.arrivalToUnload=arrivalToUnload(query);
    check.stage=wanted.stage;
    return check;
  }
  // A small bilingual lexicon for equipment records. Do not guess the
  // translation of an unknown subject, or infer a count from hours lost.
  const equipment=new Map([
    ['water pump',/^水泵$/u],
    ['pump',/^(?:水泵|泵浦|泵)$/u],['motor',/^(?:[電电][機机]|[馬马][達达])$/u],
    ['valve',/^[閥阀][門门]?$/u],['compressor',/^[壓压][縮缩][機机]$/u],
    ['fan',/^[風风][機机]$/u],['generator',/^[發发][電电][機机]$/u]
  ]);
  const components=new Map([
    ['gasket',/密封[墊垫]|[墊垫]片/u],['bearing',/[軸轴]承/u],
    ['filter',/[濾滤]芯|[過过][濾滤]器/u],['belt',/皮[帶带]/u],
    ['seal',/密封件/u],['sensor',/[傳传]感器/u]
  ]);
  const months='january february march april may june july august september october november december'.split(' ');
  const monthZH='一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ');
  function verdict(matches,reason){
    return {matches:!!matches,reason:matches?'':reason};
  }

  // Called after the common scope and date checks. Require the entire clause
  // to express the relation. Return null for other questions and languages.
  function classifyStatement(q,s,quote=false){
    q=q.normalize('NFKC').trim().replace(/\?$/u,'');
    s=s.normalize('NFKC').trim().replace(/[。.]$/u,'');
    // Negative checks only. Matching these cues still needs all regular checks.
    if(/多少(?:[點点]|[積积]分)(?:[獎奖][勵励]|回[贈赠])/u.test(q)&&
       !/(?:\d|[一二三四五六七八九十百千萬万])\s*(?:[點点]|[積积]分)|\d\s*(?:reward )?points?\b/u.test(s))
      return verdict(false,'Check the number of points per reward, not the number of awards.');
    if(/(?:[簽签][約约]|合[約约]|合同)/u.test(q)&&/[單单][價价]/u.test(q)&&
       !/(?:[簽签][約约]|合[約约]|合同|contract(?:ed|ual)?)/u.test(s))
      return verdict(false,'Find the agreed unit price in the contract.');
    const expense=q.match(/[實实][際际](\p{Script=Han}{1,8}[費费])(?:用)?是?多少[萬万千]?元$/u);
    if(expense&&/\p{Script=Han}/u.test(s)&&!s.includes(expense[1]))
      return verdict(false,'Find the requested expense category.');
    if(/到[貨货]超[時时]/u.test(q)&&!/(?:到[貨货]超[時时]|逾[時时]到[貨货]|late (?:deliveries|arrivals))/u.test(s))
      return verdict(false,'Check for an explicit late delivery record.');
    if(/\bfailed\b.{0,36}\b(?:first|initial)\b.{0,24}\binspection\b/u.test(q)&&/\p{Script=Han}/u.test(s)&&
       !/(?:首次|第一次|初[檢检]).{0,25}(?:不合格|未通[過过])/u.test(s))
      return verdict(false,'Find the failures recorded on the initial inspection.');
    if(/(?:問卷|问卷)/u.test(q)&&/(?:收到|寄[給给]|[發发][給给]|[傳传]送)/u.test(q)&&
      !/(?:[問问]卷|survey|questionnaire)/u.test(s))
      return verdict(false,'Find the survey distribution rule and its recipients.');
    if(/(?:[輸输]入|填[寫写])邀[請请][碼码]/u.test(q)&&
      !/(?:[輸输]入|填[寫写])邀[請请][碼码]|\b(?:enter|fill in)\b.{0,20}\b(?:invite|invitation) code\b/u.test(s))
      return verdict(false,'Check when the code must be entered.');
    if(/(?:多大比例|多少百分比|比例是?多少)/u.test(q)&&!/(?:\d\s*%|百分之|分之|[一二三四五六七八九十]成|\bpercent\b)/u.test(s))
      return verdict(false,'Find an explicit proportion for the requested population.');
    if(/(?:[當当]天|[當当]日)/u.test(q)&&/(?:[結结]案|[關关][閉闭])/u.test(q)&&
      !/(?:[當当]天|[當当]日).{0,10}(?:[結结]案|[關关][閉闭])|same day/u.test(s))
      return verdict(false,'Check that the work was closed the same day.');
    if(/\b(?:share|percentage|fraction)\b.*\bpassed\b.*\bfirst (?:retry|retest|reattempt)\b/u.test(q)&&
      (!/(?:\d\s*%|百分之|分之|\bpercent\b)/u.test(s)||
       !/(?:第一次|首次)[復复][檢检測测].{0,6}(?:通[過过]|合格)|\bpassed\b.*\bfirst (?:retry|retest|reattempt)\b/u.test(s)))
      return verdict(false,'Find the proportion passing on the first recheck.');
    const cause=q.match(/\bdowntime\b.*\b([a-z]+) replacement\b/u);
    if(cause&&components.has(cause[1])&&/\p{Script=Han}/u.test(s)&&
       (!components.get(cause[1]).test(s)||!/更[換换]/u.test(s)))
      return verdict(false,'Check which component replacement caused the downtime.');
    const total=q.match(/^([\p{Script=Han}\d]{1,12}[年月季])(?:所有|全部)(?:裝置|装置|[設设][備备])(?:合[計计]|[總总]共)(?:[為为])?(\p{Script=Han}{2,24})(?:[帶带][來来]|[產产]生|取得|[錄录]得)多少次([點点][擊击]|曝光|展示|[瀏浏][覽览]|下[載载])$/u);
    if(total&&/\p{Script=Han}/u.test(s)){
      // A subsequent "of which" is a subset, never the requested total.
      const n=s.match(/^([\p{Script=Han}\d]{2,40}?)(?:共|合[計计]|[總总][計计]|一共)(?:[錄录]得|取得|[產产]生|[獲获]得|有)?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*次([點点][擊击]|曝光|展示|[瀏浏][覽览]|下[載载])(?:,其中\s*(\d{1,3}(?:,\d{3})+|\d+)\s*次\p{Script=Han}{1,20})?$/u);
      const count=token=>Number(token.replaceAll(',',''));
      const consistent=n&&Number.isSafeInteger(count(n[2]))&&(!n[4]||count(n[4])<=count(n[2]));
      return verdict(consistent&&n[1]===total[1]+total[2]&&n[3]===total[3]&&!pending.test(s)&&!negation.test(s),
        'Find the overall count for this channel and measure, before any device breakdown.');
    }
    // Only a confirmed account name under an explicit period can resolve the category.
    const category=q.match(/^([\p{Script=Han}\d]{1,48}?)(?:[記记]在|[計计]入|[歸归]入)哪[個个一](?:[費费]用|[會会][計计])科目(?:下)?$/u);
    if(category){
      if(/本季|本季度|[這这][個个]?季度/u.test(category[1]))
        return verdict(false,'Specify the reporting quarter. A numbered quarter cannot establish what “this quarter” means.');
      const entry=s.match(/^([\p{Script=Han}\d]{1,48}?)(?:全部|全[額额])?(?:[計计]入|[記记]入|[歸归]入)([\p{Script=Han}]{2,20})$/u);
      const result=verdict(entry&&entry[1]===category[1]&&!pending.test(s)&&!negation.test(s)&&
        !/未定|待定|其他科目|未知|[預预]算|[擬拟]|[暫暂]定/u.test(s)&&
        !/本季|本月|本年|不[實实]|存疑|否[認认]|未核[實实]|[爭争][議议]|有[誤误]|[錯错][誤误]|[說说]法|待核/u.test(s)&&
        /(?:[費费](?:用)?|成本|支出|薪酬|福利|津[貼贴]|[補补][貼贴]|[開开]支|[獎奖]金)$/u.test(entry[2]),
        'Find a confirmed expense category for the same item and period.');
      if(result.matches)result.account=entry[2];
      return result;
    }
    // Compare an explicit variance, never the spend or budget in isolation.
    const delta=q.match(/^([\p{Script=Han}\d]{2,40})[實实][際际](?:花[費费]|支出|成本)比[預预]算(高|低|多|少)多少([萬万千]?元)$/u);
    if(delta&&/\p{Script=Han}/u.test(s)){
      const n=s.match(/^([\p{Script=Han}\d]{2,40})[實实][際际](?:花[費费]|支出|成本)(?:[為为]|是)?\s*\d+(?:\.\d+)?\s*([萬万千]?元),比[預预]算(高|低|多|少)(?:了)?\s*\d+(?:\.\d+)?\s*([萬万千]?元)$/u);
      return verdict(n&&n[1]===delta[1]&&n[2]===delta[3]&&n[4]===delta[3]&&
        /高|多/u.test(n[3])===/高|多/u.test(delta[2])&&!pending.test(s)&&!negation.test(s),
        'Find the stated difference from budget for this expense in the requested direction and units.');
    }
    if(!/\p{Script=Han}/u.test(s))return null;
    const stop=q.match(/^how many (?:unplanned|unscheduled) (?:stops|stoppages|shutdowns) did the ([a-z]+) (?:production )?line (?:experience|record|have|report) (?:in|during) ([a-z]+)$/u);
    const interval=q.match(/^how (?:often|frequently) was the ([a-z]+) (?:production )?line due for an oil change under the (?:revised|updated|new) ([a-z]+) schedule,? in (?:operating|running) hours$/u);
    const reversed=q.match(/^how many (water pumps|[a-z]+s) (?:found )?with (?:a |an )?reversed ([a-z]+) in ([a-z]+) had (?:the |their )?\2 replaced (?:within|during|in) the same shift$/u);
    const repair=reversed?[reversed[0],reversed[1].slice(0,-1),reversed[2],reversed[3]]:q.match(/^how many ([a-z]+)s had an? (?:incorrectly|improperly) (?:fitted|installed) ([a-z]+) replaced (?:within|during|in) the same shift (?:in|during) ([a-z]+)$/u);
    const request=stop||interval||repair;
    if(!request||!equipment.has(request[1])||!months.includes(request.at(-1)))return null;
    const month=months.indexOf(request.at(-1))+1;
    if(pending.test(s)||negation.test(s)||/[預预]算|[擬拟]|推算|估[計计]|暫定|暂定|演[練练]|模[擬拟]/u.test(s))
      return verdict(false,'Check whether this is an observed record or a proposal.');
    const record=s.replace(/^\p{Script=Han}{0,12}[年月季週周][報报](?:[顯显]示|[記记][載载]|[記记][錄录]|指出),/u,'');
    const dated=record.match(/^([一二三四五六七八九十]{1,2}|\d{1,2})月(.+)$/u);
    if(!dated||!(Number(dated[1])===month||dated[1]===monthZH[month-1]))
      return verdict(false,'Find the equipment record for the requested month.');
    const asset=equipment.get(request[1]);
    if(stop){
      // 非计划 describes the cause of a stop, not a prediction.
      const n=dated[2].match(/^(\p{Script=Han}{1,8}?)(?:生[產产]|[產产])[線线](?:共|[累合][計计])?(?:[發发]生|[記记][錄录](?:到|了)?|出[現现]|有)(?:了)?\s*\d+\s*次非[計计][劃划](?:性)?停(?:[機机]|[產产]|[線线])$/u);
      return verdict(n&&asset.test(n[1]),'Find an observed count of unscheduled stops for this line.');
    }
    if(interval){
      const n=dated[2].match(/^(\p{Script=Han}{1,8}?)(?:生[產产]|[產产])[線线](?:的|[將将])?(?:[潤润]滑油的?更[換换]|[換换]油)[間间]隔(?:由|[從从])每(?:[運运]行|工作)\s*([1-9]\d*)\s*小[時时](?:[調调]整|[縮缩]短|延[長长]|改)(?:至|[為为]|到)每(?:[運运]行|工作)\s*([1-9]\d*)\s*小[時时]$/u);
      return verdict(n&&asset.test(n[1])&&n[2]!==n[3],'Find the revised oil change interval in operating hours.');
    }
    if(!components.has(repair[2]))return null;
    const specificDefect=/[裝装]反/u.test(dated[2]);
    if(reversed&&!specificDefect)return verdict(false,'Check the specific installation defect.');
    if(quote&&!reversed&&specificDefect)
      return verdict(false,'A reversed part is one installation defect. Ask about that defect or verify the full count.');
    const n=dated[2].match(/^(?:(?:[檢检][驗验][員员]|工人|技[術术][員员])在)?\s*(\d+)\s*台(\p{Script=Han}{1,8}?)上?(?:[發发][現现]|查出)(\p{Script=Han}{1,8}?)(?:[裝装]反|安[裝装][錯错][誤误]),其中\s*(\d+)\s*台(?:在|於|于)?[當当]班(?:[內内])?(?:完成了?|已完成)(\p{Script=Han}{1,8})更[換换]$/u);
    return verdict(n&&asset.test(n[2])&&n[3].match(components.get(repair[2]))?.[0]===n[3]&&n[3]===n[5]&&Number(n[4])<=Number(n[1]),
      'Find the count for the same defect and component replaced within the shift.');
  }
  // These count expressions require adjacent headcounts. In languages with
  // noun-first counts, require a following verbal marker to disambiguate a
  // number attached to the next noun. Leave multi-quantity claims for review.
  function staffCount(text){
    const s=normalize(text);
    if((s.match(/\p{Nd}+/gu)||[]).length!==1||/[%‰$£€₹]/u.test(s))return false;
    return /(?<![\p{L}\p{N}.,+#/-])\p{Nd}+ (?:beschaftigte[nr]?|salari(?:e|ee)s?|medewerkers?|calisan(?:lar)?|कर्मचाऱ्यांनी|कर्मचारी)(?![\p{L}\p{M}\p{N}_-])/u.test(s)||
      /\b(?:wafanyakazi \p{Nd}+ wa[a-z]+|ma'aikata \p{Nd}+ (?:sun|suka|za su))\b/u.test(s);
  }
  // Topic and action must occur together to contribute a retrieval feature.
  // Dates, count units, polarity and approval are still checked independently.
  const training=/\b(?:courses?|training|curso[s]?|sicherheits(?:kurs|schulung)|kurs\w*|schulung|formation|veiligheids(?:training|cursus)|cursus|formacion|treinamento|pelatihan|mafunzo|kozi|horon|kwas|egitim\w*|tap huan)\b|[課课]程|培[訓训]|研修|курс|обучен|تدريب|دورة|تربیت|کورس|प्रशिक्षण|पाठ्यक्रम|अभ्यासक्रम|প্রশিক্ষণ|কোর্স|కోర్సు|శిక్షణ/u;
  const appointment=/\b(?:appointments?|citas?|termin\w*|rendez-vous|afspraak|consultas?|janji|miadi|alkawar\w*|randevu\w*|lich hen)\b|[預预][約约]|予約|прием|موعد|مواعيد|معاينے|अपॉइंटमेंट|भेटी|অ্যাপয়েন্টমেন্ট|అపాయింట్/u;
  const village=/\b(?:villages?|pueblos?|aldeas?|vilarejos?|dorfer|dorpen|desa|koy\w*|vijiji|lang|gaon|kauyuka)\b|村|дерев(?:н|ень)|قرية|गाँव|गाव|গ্রাম|دیہات|గ్రామ/u;
  const outreach=/\b(?:visits?|visited|reach|cover|llegar|visitar|besuchen|erreicht|visiter|desservir|bezoeken|bereiken|pahunch\w*|chegar|dikunjungi|menjangkau|den|kutembelea|kufikia|ziyarta|isa|ziyaret|ulasmak)\b|[到走][訪访]|訪問|посетить|охватить|زيار|الوصول|پہنچنا|دورہ|पहुँचने|जाने|भेट|पोहोच|যাওয়া|পৌঁছানো|సందర్శించ|చేరుకోవ/u;
  function concepts(text){
    const s=normalize(text),{stage,negative,pending}=classify(s);
    if(negative||stage&&pending)return [];
    if(stage==='pass'&&exam.test(s))return ['exam-pass'];
    if(stage==='finish'&&training.test(s))return ['course-completion'];
    if(stage==='attend'&&appointment.test(s))return ['appointment-attendance'];
    if(!stage&&village.test(s)&&outreach.test(s))return ['village-visit'];
    return [];
  }
  const api={compile,classifyStatement,concepts,staffCount};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else window.ToneEvents=api;
})();
