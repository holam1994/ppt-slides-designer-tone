/* Local, conservative checks for common qualifiers. These cannot prove entailment.
   No evidence text is stored globally. Each profile lives for one search. */
(() => {
  'use strict';
  const months = [
    'enero januar janvier januari gennaio janeiro январь января январе يناير जनवरी জানুয়ারি جنوری जानेवारी ocak',
    'febrero februar février februari febbraio fevereiro февраль февраля феврале فبراير फ़रवरी फरवरी ফেব্রুয়ারি فروری फेब्रुवारी şubat',
    'marzo märz mars maart março maret март марта марте مارس मार्च মার্চ مارچ మార్చి mart',
    'abril avril aprile апрель апреля апреле أبريل ابريل अप्रैल এপ্রিল اپریل एप्रिल ఏప్రిల్ nisan',
    'mayo mai mei maio maggio май мая мае مايو मई মে مئی మే మేలో mayıs mayısta mayu',
    'junio juni juin giugno junho июнь июня июне يونيو जून জুন জুনে جون జూన్ haziran haziranda',
    'julio juli juillet luglio julho июль июля июле يوليو जुलाई জুলাই جولائی जुलै జూలై temmuz',
    'agosto août augustus agustus август августа августе أغسطس अगस्त আগস্ট اگست ऑगस्ट ağustos',
    'septiembre setembro septembre сентябрь сентября сентябре سبتمبر सितंबर সেপ্টেম্বর ستمبر सप्टेंबर eylül',
    'octubre outubro oktober octobre октябрь октября октябре أكتوبر अक्टूबर অক্টোবর اکتوبر ऑक्टोबर ekim',
    'noviembre novembro novembre ноябрь ноября ноябре نوفمبر नवंबर নভেম্বর نومبر नोव्हेंबर kasım',
    'diciembre dezember dezembro décembre desember декабрь декабря декабре ديسمبر दिसंबर ডিসেম্বর دسمبر डिसेंबर aralık'
  ];
  const names='january february march april may june july august september october november december'.split(' ');
  const glossary=new Map();
  // Include inflected month forms and full Swahili and Hausa month names.
  const more=['januari janairu','februari fabrairu ఫిబ్రవరిలో फेब्रुवारीत ফেব্রুয়ারিতে',
    'machi maris మార్చిలో मार्चमध्ये मार्चसाठी মার্চে','aprili afrilu एप्रिलमध्ये এপ্রিলে',
    'mei mayu','juni yuni','julai yuli','agosti agusta ఆగస్టు','septemba satumba సెప్టెంబరు సెప్టెంబర్',
    'oktoba','novemba nuwamba','desemba disamba'];
  months.forEach((words,i)=>(words+' '+more[i]).split(' ').forEach(w=>glossary.set(w,names[i])));
  // Generate locatives only from known Turkish months, never arbitrary words.
  'ocak şubat mart nisan mayıs haziran temmuz ağustos eylül ekim kasım aralık'.split(' ').forEach((month,i)=>{
    const suffix=['ta','ta','ta','da','ta','da','da','ta','de','de','da','ta'][i];
    for(const joiner of ['',"'","’"])glossary.set(month+joiner+suffix,names[i]);
  });
  const viet='một hai ba tư năm sáu bảy tám chín mười'.split(' ');
  function calendar(s){
    return s.replace(/\b(first|second|third|fourth|1st|2nd|3rd|4th)[ -]+quarter\b/gu,(_,word)=>
      'q'+(parseInt(word,10)||['first','second','third','fourth'].indexOf(word)+1))
      .replace(/मे(?=\s+महिन)/gu,'may').replace(/tháng\s+(mười hai|mười một|một|hai|ba|tư|năm|sáu|bảy|tám|chín|mười)(?!\p{L})/gu,
      (_,m)=>names[m==='mười hai'?11:m==='mười một'?10:viet.indexOf(m)])
      // Inflections can attach directly to a month. Strip them only when
      // the remaining word is a known calendar term.
      .replace(/[\p{L}\p{M}]+(?:\u200cలో|['’](?:ta|te|da|de)(?!\p{L}))?/gu,w=>{
        if(glossary.has(w))return glossary.get(w);
        const month=w.replace(/(?:मध्ये|साठी|च्या|चा|ची|चे|ের|ে|তে|র|\u200c?లో)$/u,'');
        if(month===w)return w;
        return (month==='मे'?'may':glossary.get(month))||w;
      });
  }

  const patterns={
    cancellation:/\b(?:cancel\w*|discontinu\w*|churn\w*|terminat\w*|unsubscrib\w*|resign\w*|annul\w*|opgezegd|soke|iptal|batal\w*|membatal\w*|dieron de baja|dar de baja)\b|resili|résili|gekündigt|kündigung|opzeg|отказал|отмен|ألغ|إلغاء|الغاء|منسوخ|रद्द|বাতিল|రద్దు|取消|退訂|退订|解約|解约|hủy|huỷ|aliofuta|waliofuta/u,
    renewal:/\b(?:renew\w*|renov\w*|verleng\w*)\b|renouvel|verläng|[續续][期辦办]|續會|续会|續約|续约|續訂|续订|更新した|नवीनीकरण/u,
    paid:/\b(?:paying|paid|started paying|start paying|pay for|became subscribers?|payent|payants?|payantes?|pagantes?|betalende|berbayar|pey|dey pay|walianza kulipa)\b|de pago|zahlend|kostenpflicht|付費|付费|繳付|缴付|有料|收费|收費|платн|платит|платят|платив|مدفوع|فیس|शुल्क|भुगतान|ফি |রুপি|రుసుము|trả phí|biyan kuɗi|ücretli/u,
    trial:/\b(?:free trials?|trial signups?|trial sign-ups?|free signups?|free sign-ups?|prueba gratuita|essai gratuit|uji coba gratis|teste grátis)\b|kostenlos|gratuit|免費試|免费试|無料|бесплат|مجاني|मुफ्त|निःशुल्क|বিনামূল্য|miễn phí|ücretsiz/u,
    target:/\b(?:targets?|goals?|aims?|aimed|aiming|objectives?|objetivos?|objetifs?|metas?|doel|streefcijfer|soll|ziel|angestrebt|lengo|burin|niyyar|hedef\w*|plan to get)\b|visait|цель|هدف|ہدف|लक्ष्य|উদ্দেশ্য|লক্ষ্য|उद्दिष्ट|లక్ష్య|目標|目标|计划新增|計劃新增|mục tiêu|chỉ tiêu/u,
    forecast:/\b(?:forecasts?|predicted|prediction|projected|projection|estimated|estimate|expected)\b|預計|预计|預測|预测|估算|prévision|pronóstico/u,
    actual:/\b(?:actual|actually|observed|recorded|achieved|realized|realised|tatsächlich|realmente|réellement|werkelijk|actuals)\b|實際|实际|實測|实测|実際/u,
    approved:/\b(?:approved|sanctioned|aprobada?|aprobado|aprovad[ao]|goedgekeurd\w*|disetujui|onaylan\w*)\b|approuv|genehmigt|одобр|اعتمد|موافق|منظور|मंजूर|मंज़ूर|অনুমোদ|ఆమోద|獲批|获批|批准|核准|承認|phê duyệt|idhinish|amince/u,
    rejected:/\b(?:reject\w*|declined|denied|refused|unapproved|pending|not approved|awaiting approval|yet to be approved|abgelehnt|rechaz\w*|afgewezen|ditolak|redded\w*)\b|未獲批|未获批|未批准|尚待批准|否決|否决|却下|refusé|rejeitad|отклон|رفض|अस्वीकृत|rejeit|từ chối/u,
    duration:/\b(?:how long|duration|length of|how many (?:weeks?|days?|months?|hours?|minutes?)|hoelang|wie lange|combien de temps|quanto tempo|cuánto dura\w*|berapa lama|ne kadar sürecek)\b|多久|多長時間|多长时间|どのくらい|сколько времени|كم (?:مدة|تستغرق)|कितने समय|किती काळ|ఎంతకాలం|bao lâu|muda gani|tsawon wane lokaci/u,
    timeUnit:/\b(?:hours?|minutes?|days?|weeks?|months?|years?|wochen?|semaines?|semanas?|weken|minggu|hafta|wiki|makonni)\b|недел|أسابيع|أسوع|ہفت|सप्ताह|आठवड|সপ্তাহ|వారాల|週|周|星期|週間|tuần|分鐘|分钟|小時|小时|天|個月|个月/u,
    quantify:/\bhow (?:many|much|long)\b|what (?:was|is) the (?:amount|number|count|total)|多少|幾多|几多|何人|何件/u,
    unavailable:/\b(?:unknown|unavailable|undisclosed|withheld|unreported|missing|not (?:yet )?(?:disclosed|available|provided|reported|recorded|known|measured|collected|confirmed|stated|released|tracked|published)|no (?:figure|data|evidence)|cannot (?:determine|tell)|to be determined|tbd)\b|未公[開开布]|不詳|不详|未披露|尚未公|未提供|未報告|未报告/u
  };
  // These cues distinguish common stages of an event. Only require a stage
  // that the question actually names. A nearby count cannot establish it.
  const stages={
    resume:/\b(?:resum\w*|resumptions?|reopen\w*|restart\w*|(?:start|use|using|running|operate)\b.{0,48}\bagain)\b|復辦|复办|恢復|恢复|重新開放|重新开放|再開/u,
    finish:/\b(?:finished|finishing|completion|completed|complete|ended|closed)\b|完成|完工|竣工|結束|结束/u,
    begin:/\b(?:(?:begin|began|begun)(?!\s+(?:paying|to pay))|commence\w*|starting date|start date|kick off|opened|open for)\b|開放填寫|开放填写|開放報名|开放报名|動工|动工|開始施工|开始施工/u,
    arrival:/\b(?:arrive|arrived|arrival|unloaded|delivered|delivery date)\b|抵達|抵达|送達|送达|到貨|到货/u,
    purchased:/\b(?:ordered|purchase orders?|orders? placed|purchased|bought)\b|訂購|订购|下單|下单|採購量|采购量/u,
    sold:/\b(?:units sold|sold|sales volume)\b|售出|售票量|銷量|销量/u,
    occupancy:/\b(?:occupied|occupancy|stayed overnight)\b|入住|住了|入住房/u,
    attend:/\b(?:attend(?:ance|ed|ing)?|came to|showed up|checked in|present at)\b|出席|到場|到场|入場人數|入场人数|到訪人數|到访人数|来場/u,
    invite:/\b(?:invitations?|invited|invite|inviting)\b|邀請|邀请|受邀|招待状/u,
    accept:/\b(?:accepted|acceptance|admitted|admission offers?|accept as|selected for)\b|取錄|录取|錄取|獲選|获选/u,
    returned:/\b(?:sent .{1,54} back|brought back|bring back|returned|give back|gave back|handed back)\b|歸還|归还|退回|收到.{0,15}退[貨货]|還書|还书|返却/u,
    borrow:/\b(?:borrow(?:ed|ing)?|lent|checked out|emprunter|emprunte|empruntent)\b|(?<!\p{L})empruntée?s?(?!\p{L})|借用|借閱|借阅|借出|借過|借过/u
  };
  const seasons=[/\bspring\b|春季|春天|primavera|printemps/u,/\bsummer\b|夏季|夏天|verano|sommer|(?:en |l['’])été/u,
    /\b(?:autumn|fall)\b|秋季|秋天|otoño|herbst|automne/u,/\bwinter\b|冬季|冬天|invierno|hiver/u];
  function profile(s){
    const info={};
    for(const [name,re] of Object.entries(patterns)) info[name]=re.test(s);
    info.target ||= /\bplan called for\b|希望有多少/u.test(s);
    info.trial ||= /\btry (?:[a-z'-]+ ){0,6}free for \d+ (?:days?|weeks?|months?)\b/u.test(s);
    info.target ||= /\b(?:objectifs?|vise|visent)\b|планирова/u.test(s);
    if(/\bwohin soll\b/u.test(s))info.target=patterns.target.test(s.replace(/\bwohin soll\b/gu,''));
    info.target ||= /\b(?:se proponen?|pretendem?|ditargetkan|inalenga|manufar|sollen \d+|compte-t-elle|möchte (?:das|die|der)|wil (?:het|de)|(?:het team|de groep) wil)\b|планиру(?:ет|ют)|يعتزم|کرنا چاہت|目指し|\bke son\b/u.test(s);
    info.approved ||= /\b(?:approve|authori[sz]ed|aprobaron|aprovaram|menyetujui)\b|onaylad|وافق|मंजुरी/u.test(s);
    if(/\b(?:if approved|if the proposal|subject to approval|pending approval)\b/u.test(s)) info.approved=false;
    info.timeUnit ||= /\bhafte\b|haftal/u.test(s);
    info.timeUnit ||= /工作日|營業日|营业日|秒|\bseconds?\b/u.test(s);
    info.paid ||= /\b(?:betalend|kulipia|wanaolipa|started to pay|start to pay|began paying)\b/u.test(s);
    info.rejected ||= /\b(?:turn(?:ed)? down|declin(?:e|ed)|reject)\b/u.test(s);
    info.average=/\b(?:average|mean time|avg|on average)\b|平均/u.test(s);
    info.proposal=/\b(?:propos\w*|if approved|conditional|tentative)\b|建議|建议|提議|提议|提案|擬議|拟议/u.test(s);
    info.launch=/\b(?:ios|android|launch|release)\b|推出|上线|上線|リリース/u.test(s);
    // A subscription plan on hold describes the cohort, not a forecast.
    const intent=s.replace(/\bplans?\s+on hold\b|\b(?:monthly|weekly|annual|yearly|subscription) (?:(?:institutional|individual|corporate|family|student) )?plans?\b/gu,'');
    info.plan=/\b(?:plans?|planned|planning|scheduled|projected|intends?|intended|intending)\b|安排了?\s*\d+\s*(?:次|[場场]|[節节])|計劃|计划|規劃|规划|預定|预定|予定/u.test(intent);
    if(/\bsubscribers? continued their [a-z-]+ plans?\b/u.test(s)){
      info.plan=false;
      info.renewal=true;
    }
    // An overall count does not establish the count for a particular round.
    const ordinal=s.match(/\b(first|second|third|fourth|fifth|[1-9]\d*(?:st|nd|rd|th))\s+(?:attempt|round|session|audition|cohort|wave|batch|shift|event|trial|group|visit|show|class|stage|phase)s?\b/u);
    info.ordinal=ordinal&&(['first','second','third','fourth','fifth'].indexOf(ordinal[1])+1||parseInt(ordinal[1],10));
    const action=s.replace(/\b(?:how many|number of) resumes\b/gu,'applications').replace(/\b(?:quarter|month|year|q[1-4]) ended\b/gu,'')
      .replace(/\bcompleted (?=(?:[\w-]+ ){0,2}(?:bookings?|reservations?)\b)/gu,'')
      .replace(/\breturned (?=(?:[\w-]+ ){0,4}(?:survey|questionnaire|feedback form)s?\b)/gu,'');
    info.stage=Object.keys(stages).find(key=>stages[key].test(action));
    // An explicit mean delivery time is a reported duration. An expected
    // delivery date or a generic waiting time does not supply that measure.
    if(info.average&&/配送[時时][長长]|配送[時时][間间]/u.test(s)&&!info.stage)info.stage='arrival';
    info.passPeriod=s.match(/\b(monthly|annual|weekly|daily) (?:[a-z-]+ ){0,3}passes\b/u)?.[1];
    if(!info.stage&&/(?:[採采][購购](?:的|了|量)|[購购]入)/u.test(s))
      info.stage='purchased';
    // "When did costs fall?" uses a verb. "Costs in the fall" sets a season.
    const seasonal=s.replace(/\b(?:costs?|sales|prices?|profits?|rates?|revenue|orders?|expenses?) fall(?=[?.,!]|$| by | in | to | from )/gu,'');
    info.season=seasons.findIndex(re=>re.test(seasonal));
    info.payment=/(?:invoices?|expenses?|bills?|suppl(?:y|ies)|shipping|invoice payments?)\b|運費|运费|貨款|货款/u.test(s);
    return info;
  }
  function hasNumber(s){
    // Dates and quarter labels alone cannot answer a quantity question.
    const stripped=calendar(s).replace(/(?:星期|[週周]|禮拜|礼拜)[一二三四五六日天1-7]/gu,' ')
      .replace(/\b(?:19|20)\d\d[-/]\d{1,2}(?:[-/]\d{1,2})?\b|(?<![$€£\p{L}])(?:19|20)\d\d\s*年?|\bq[1-4]\b|[零〇一二三四五六七八九十\d]{1,4}\s*[年月日]/gu,' ')
      .replace(/\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\b/gu,' ')
      .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?=[,.]|\s+(?:of|we|the|was|is|on|in)\b|$)/gu,' ');
    return /[\p{Nd}零一二三四五六七八九十百千萬万億亿兩两]|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|hundred|thousand|none)\b/u.test(stripped)
      || /(?:[$£€¥₹]|(?:usd|hkd|eur|gbp|inr)\s*)\s*\d/iu.test(s);
  }
  function eventFits(want,source,text) {
    if(source.unavailable) return false;
    if(want.ordinal&&want.ordinal!==source.ordinal) return false;
    const passSale=want.stage==='sold'&&source.stage==='purchased'&&want.passPeriod&&want.passPeriod===source.passPeriod;
    if(want.stage&&want.stage!==source.stage&&!passSale) return false;
    if(want.season>=0&&source.season!==want.season) return false;
    if(want.average&&!source.average) return false;
    if(want.plan&&want.quantify&&!want.target&&!want.proposal&&!source.plan&&!source.target) return false;
    if((want.actual||want.quantify)&&!want.plan&&!want.target&&!want.forecast&&!want.launch&&!want.proposal&&!want.duration&&source.plan&&!(want.approved&&source.approved&&/\bapproved (?:capital )?budget\b/u.test(text))) return false;
    if((want.quantify||want.renewal||want.cancellation||want.paid)&&
       /\b(?:did not|have not|has not|never|failed to|unable to|was not|were not|not yet)\b|n['’]t\b|沒有|没有|並未|并未|未有|未能/u.test(text)) return false;
    if(want.quantify && /[%％]|\b(?:percent|percentage|per cent)\b/u.test(text)) return false;
    if(want.cancellation&&!source.cancellation || want.renewal&&(!source.renewal||!want.cancellation&&source.cancellation)) return false;
    if(want.duration&&(!source.timeUnit||/\bper (?:hour|day|week|month)|每(?:小時|小时|日|天|週|周|月)/u.test(text))) return false;
    if(want.approved&&!want.rejected&&(!source.approved||source.rejected)) return false;
    if(want.rejected&&!source.rejected) return false;
    if(!want.launch && (want.target&&!source.target || want.forecast&&!source.forecast)) return false;
    if(want.actual&&!want.target&&!want.forecast&&(source.target||source.forecast)) return false;
    if(want.trial&&!source.trial) return false;
    if(want.paid&&!want.trial&&!want.payment){
      if(!source.paid) return false;
      if(!want.cancellation&&source.cancellation || !want.renewal&&source.renewal) return false;
      if(!want.target&&!want.forecast&&(source.target||source.forecast)) return false;
    }
    if(want.quantify&&!hasNumber(text)) return false;
    return true;
  }
  const api={calendar,profile,eventFits,hasNumber};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else window.ToneQualifiers=api;
})();
