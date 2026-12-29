/* Local question/quotation checks. Only fixed language patterns are compiled.
   A match means eligible for a human review. Nothing here applies an edit. */
(() => {
  'use strict';
  const number=/(?:\p{Nd}+(?:[.,]\p{Nd}+)*|[零〇一二三四五六七八九十百千萬万億亿兩两]+|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)\b)/gu;
  const count=/\b(?:how many|number of|count of|wie viele|hoeveel|cuánt[oa]s|quant[oa]s|combien de|berapa|kitne|bao nhiêu|wangapi|nawa)\b|(?<!\p{L})kaç(?!\p{L})|多少|幾多|几多|[幾几](?=[所度張张輛辆家筆笔名位件台份組组間间])|何人|何件|сколько|كم |कितने|किती|কত|کتنے|ఎంత మంది/u;
  const duration=/\b(?:how long|duration|dura(?:tion|ción)|durée|cuánto (?:tiempo|dur)|quanto tempo|hoelang|hoe lang|wie lang|berapa lama|kitn[ae] (?:samay|din|der|time)|bao lâu|muda gani|tsawon|ne kadar|kaç saat)\b|多久|多長時間|多长时间|どのくらい|сколько времени|كم (?:مدة|استغرق|دام)|कितना समय|कितने समय|किती काळ|किती वेळ|কত সম[য়য়]+|کتنا وقت|ఎంతసేపు|ఎంత సమయం/u;
  const timeUnits=/\b(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?|semanas?|heures?|horas?|jours?|días?|dias?|semaines?|wochen?|stunden?|tage[n]?|weken|dagen|uur|minggu|jam|hafta|saat|wiki|makonni)\b|分鐘|分钟|小時|小时|天|週|周|星期|個月|个月|時間|週間|недел|час[ао]?|أسابيع|ساعة|ہفت|سप्ताह|घंटे|आठवड|সপ্তাহ|వారాల|tuần/u;
  const percent=/[%％]|\b(?:percent(?:age)?|per cent|proportion|share of|pourcentage|porcentaje|prozent)\b|百分之|百分比|佔比|占比/u;
  const calendarTime=/\b(?:montags?|dienstags?|mittwochs?|donnerstags?|freitags?|samstags?|sonntags?|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?|noon|midnight|yesterday|tomorrow|today|next (?:week|month|year)|last (?:week|month|year))\b|\d{1,2}(?::\d\d|\s*[ap]\.?m\b|\s+uhr\b)|星期[一二三四五六日天]|週[一二三四五六日]|周[一二三四五六日]|[點点時时]|上午|下午|中午/u;
  const role=/\b(?:doctors?|physicians?|clinicians?|medics?|médecins?|médic[oa]s?|arzt|arts(?:en)?|doktor\w*|dokter|bác sĩ|madaktari|daktari|likitoci)\b|ärzt(?:e|in|innen)|醫生|医生|醫師|医师|医師|врач|طبيب|أطباء|ڈاکٹر|डॉक्टर|चिकित्सक|চিকিৎসক|వైద్యు|bác sĩ/u;
  const visitor=/住客|旅客|\b(?:visitors?|guests?|visiteurs?|visitantes?|besucher\w*)\b|[獨独]立入[場场]人[數数]|訪客|访客|遊客|游客|來賓|来宾|參觀者|参观者|来場者|訪問者/u;
  const person=/\b(?:people|persons?|applicants?|attendees?|participants?|individuals?|men|women|adults?|children|residents?|guests?|visitors?|members?|students?|workers?|personas?|personen|personnes|pessoas|mensen|orang|watu|mutane|log)\b|人|名|位|человек|شخص|لوگ|लोग|জন|మంది|افراد|जण|جاء|người|kişi/u;
  const units=[
    /\b(?:bags?|suitcases?|luggage)\b|行李/u,
    role, /\bnurses?\b|護士|护士|護理師|护理师|infirmi[eè]r|enfermer[oa]/u,
    /\bpatients?\b|病人|患者|病患|pacientes?/u,
    /\b(?:villages?|pueblos?|aldeas?|vilarejos?|dörfer|dorpen|desa|köy\w*|villages|vijiji|làng|gaon)\b|村|дерев(?:н|ень)|قرية|गाँव|गाव|গ্রাম|دیہات|గ్రామ|ƙauyuka/u,
    /\b(?:employees?|staff(?: members?)?|workers?|personnel|team members?|emplead[oa]s?|mitarbeiter\w*|employés?|karyawan|werknemers?|funcionários?)\b|員工|员工|僱員|雇员|職員|職工|职工|社員|従業員|сотрудник|موظف|कर्मचार|কর্মী|ملازم|ఉద్యోగ|nhân viên/u,
    visitor,
    /\b(?:customers?|buyers?|clients?|purchasers?|shoppers?|clientes?|kunden)\b|顧客|顾客|客戶|客户|買家|买家|新客|舊客|老客/u,
    /\b(?:members?|subscribers?|miembros?|membres?|mitglieder)\b|會員|会员|訂戶|订户|[訂订][閱阅]者/u,
    /\b(?:stores?|shops?|retailers?|outlets?|retail locations?|tiendas?|magasins?)\b|門店|门店|店舖|店铺|分店/u,
    /\b(?:orders?|purchases?|pedidos?|commandes?)\b|訂單|订单/u,
    /\b(?:tickets?|billets?|entradas?)\b|門票|门票|[團团][體体]票|退票|售票量|[來来]回票|往返票|[單单]程票/u,
    /\b(?:kilograms?|kg|kilos?)\b|公斤|千克/u, /\b(?:miles?|mi)\b|英里/u,
    /\b(?:kilomet(?:er|re)s?|km)\b|公里|千米/u,
    /\b(?:units?|items?|products?)\b|件商品|產品|产品/u,
    /\b(?:students?|pupils?|learners?|alumnos?|élèves?)\b|學生|学生|學員|学员/u,
    /\b(?:mentors?|tutors?|instructors?|teachers?|trainers?)\b|導師|导师|老師|老师|教師|教师/u,
    /\b(?:photos?|photographs?|pictures?|images?)\b|照片|相片|圖像|图像/u,
    /\b(?:reports?|documents?)\b|報告|报告|文件/u,
    /\b(?:interviewees?|respondents?|survey participants?)\b|受訪者|受访者|問卷受訪人|問卷受访人/u,
    /\b(?:pallets?|palettes?|palés?)\b|棧板|托盤|托盘/u,
    /\b(?:accounts?|cuentas?|comptes?)\b|賬戶|帳戶|账户/u,
    /\b(?:downloads?|installs?|installations?)\b|下載|下载|安裝|安装/u,
    /\b(?:clicks?|clics?)\b|點擊|点击/u, /\bimpressions?\b|曝光|展示次數|展示次数/u,
    /\b(?:leads?|prospects?)\b|潛在客戶|潜在客户|商機|商机/u
  ];

  const future=/\b(?:targets?|goals?|aims?|aimed|aiming|wants? to|hopes? to|projections?|forecasts?|forecasted|estimates?|estimated|expected|intends? to|propos\w*|would|will|could|might)\b|目標|目标|打算|預計|预计|估計|估计|預測|预测|計劃|计划/u;
  const newGroup=/\b(?:first[- ]time|new(?:ly acquired)?) (?:paying |paid )?(?:buyers?|customers?|clients?|members?|subscribers?)\b|新客|新增會員|新增会员|新會員|新会员|首次付[費费]/u;
  const repeat=/\b(?:returning|existing|repeat|retained|previous|current) (?:paying |paid )?(?:buyers?|customers?|clients?|members?|subscribers?)\b|舊客|老客|現有會員|现有会员|原有會員|原有会员/u;
  const countReason='The number may describe something else. Ask for a count of the group or unit in the question.';
  const productDemo=/\bproduct demos?\b|[產产]品演示/u;
  function subject(q){
    if(/\bhow many (?:[\w’'-]+ ){0,4}trial accounts?\b/u.test(q))return /\btrial accounts?\b|[試试]用[帳賬账][戶户號号]/u;
    if(/\bhow many (?:[\w’'-]+ ){0,3}tickets? (?:coupons?|vouchers?)\b/u.test(q))return /\b(?:coupons?|vouchers?)\b|[優优]惠券|代金券/u;
    if(/\bhow many tickets\b.*\bsupport team\b/u.test(q))return /\btickets?\b|工[單单]/u;
    // Restrict the noun to the question's counted group. The agent in
    // "how many patients did doctors treat?" is not the requested unit.
    if(/幾多人|几多人/u.test(q))return person;
    // In a conversion question the unit before the transition is the cohort.
    if(/(?:多少|[幾几])家(?:企[業业]|公司)(?:由|[轉转]|成[為为])/u.test(q))return /企[業业]|公司/u;
    if(/多少名[試试]用者/u.test(q))return /[試试]用者/u;
    const tail=q.split(/(?:how many|number of|count of|多少|幾多|几多)/u)[1];
    const phrase=tail===undefined?q:tail.split(/\b(?:can|could|did|do|have|has|is|are|were|was|will|who|at|in|for|from|with|of|to)\b/u)[0].slice(0,45);
    if(/^\s*(?:people|persons?|individuals?)\b|^人(?!民|次|手|員|员)/u.test(phrase))return person;
    // A source or referrer later in the predicate is not the counted group.
    if(/^[位名]新生/u.test(phrase))return /新生/u;
    // Membership, recruitment and company names can modify an event or
    // application. Bind the count to its head, never to the modifier.
    if(/^[場场節节](?:[\p{Script=Han}]{0,6})(?:活[動动]|[課课]程|晚宴|婚宴)/u.test(phrase))return null;
    if(/^\s*(?:hires|job offers|requests to (?:pause|suspend|freeze)|(?:online )?information sessions)\b/u.test(phrase))return null;
    if(productDemo.test(phrase))return productDemo;
    const matches=units.map(re=>[re,phrase.search(re)]).filter(([,at])=>at!==-1);
    return matches.sort((a,b)=>a[1]-b[1])[0]?.[0];
  }
  function counted(s,unit,q){
    if(/\bhow many (?:[\w’'-]+ ){0,4}trial accounts?\b/u.test(q))
      return /\d[\d,]*\s+(?:new )?trial accounts?\b|\bnumber of (?:new )?trial accounts? (?:in [a-z]+ )?(?:at|was|reached|totalled|totaled) \d/u.test(s);
    if(/\bhow many tickets\b.*\bsupport team\b/u.test(q)&&/\d[\d,]*\s*[張张筆笔宗]?工[單单]/u.test(s))return true;
    if(/\b(?:coupon|voucher)s?\b/u.test(q)&&/\d[\d,]*\s*[張张](?:船票|車票|车票|[門门]票)?(?:[優优]惠券|代金券)/u.test(s))return true;
    if(/多少次[點点][擊击]/u.test(q)&&/\d[\d,]*\s*次[點点][擊击]/u.test(s))return true;
    if(/新[訂订][戶户]/u.test(q)&&/\d[\d,]*\s*[名位]?新[訂订][戶户]/u.test(s))return true;
    // A category may sit between a number and the noun. Only accept a
    // modifier that also occurs in the question, never a free span.
    const orderType=q.match(/(?:多少|[幾几])[張张筆笔宗]([\p{Script=Han}]{1,6}[訂订][單单])/u)?.[1];
    if(orderType&&unit.test('orders')&&Array.from(s.matchAll(/\d[\d,]*\s*[張张筆笔宗]/gu))
      .some(m=>s.slice(m.index+m[0].length).startsWith(orderType)))return true;
    if(unit.test('subscribers')&&/\bnew channel subscribers?\b|新[頻频]道[訂订][閱阅]者/u.test(q))
      return /\d[\d,]*\s*(?:[名位]?新[頻频]道[訂订][閱阅]者|[名位]?[頻频]道新[訂订][閱阅]者|new channel subscribers?\b)/u.test(s);
    if(unit.test('tickets')&&/\bgroup tickets?\b/u.test(q)&&
       /(?:\d[\d,]*\s*[張张][團团][體体]票|[團团][體体]票(?:合[計计]|共|共[計计]|[為为])?\s*\d[\d,]*\s*[張张])/u.test(s))return true;
    if(unit.test('students')&&/候[補补][學学][員员]/u.test(q)&&/\d[\d,]*\s*名候[補补][學学][員员]/u.test(s))return true;
    if(unit.test('企業')&&/\d[\d,]*\s*家(?:企[業业]|公司)/u.test(s))return true;
    if(unit.test('tickets')&&/\b(?:return|round[- ]trip|one[- ]way|single)\b/u.test(q)&&
       /(?:[來来]回|往返|[單单]程)票(?:售出|共售出|合[計计]|共[計计]|[為为])?\s*\d[\d,]*\s*[張张]/u.test(s))return true;
    if(unit.test('tickets')&&/[張张].{0,3}[門门]票/u.test(q)&&/(?:\d[\d,]*\s*[張张](?:[早午晚夜][場场])?(?:[門门]|退)票|售票量[為为]\s*\d)/u.test(s))return true;
    if(unit===person&&/\blive\b/u.test(q)&&/\d[\d,]* live (?:attendees|participants|viewers)\b/u.test(s))return true;
    if(unit.test('orders')&&/\d[\d,]*\s*[筆笔張张宗個个]?(?:海外|境外|本地|[國国][內内]|[國国][際际]|企[業业]|[網网]店|[線线]上)[訂订][單单]/u.test(s)&&
       /(?:海外|境外|本地|[國国][內内]|[國国][際际]|企[業业]|[網网]店|[線线]上)[訂订][單单]|\b(?:domestic|local|overseas|international|online|web|corporate|business) orders?\b/u.test(q))return true;
    if(unit.test('clients')&&/企[業业]客[戶户]|(?:corporate|business) clients?/u.test(q)&&/\d[\d,]*\s*家新?企[業业]客[戶户]/u.test(s))return true;
    if(unit.test('tickets')&&/\b(?:e-?mail) tickets\b/u.test(q)&&/\d[\d,]* e-?mail tickets\b/u.test(s))return true;
    const passType=q.match(/\bhow many ((?:[a-z-]+ ){0,3}passes)\b/u)?.[1];
    if(passType==='monthly passes'&&/\d[\d,]*\s*[張张]?月票/u.test(s))return true;
    if(passType)return new RegExp('\\b\\d[\\d,]* '+passType+'\\b','u').test(s);
    const category=q.match(/\bhow many ([a-z-]+) orders?\b/u)?.[1];
    if(category&&unit.test('orders')&&
       new RegExp('\\b\\d[\\d,]* '+category+' orders?\\b','u').test(s))return true;
    const group=q.match(/\b(?:the |a )?([a-z-]+ club)\b/u)?.[1];
    if(group&&unit===person){
      const membership='new (?:paid|paying) '+group+' members?';
      const countedGroup=new RegExp('\\b\\d[\\d,]* '+membership+'\\b','u');
      const reportedTotal=new RegExp('\\b(?:total number|number|count) of '+membership+
        '(?: in [a-z]+)? (?:at|was|is|of) \\d[\\d,]*\\b','u');
      if(countedGroup.test(s)||reportedTotal.test(s))return true;
    }

    if(/[會会][員员]/u.test(q)&&/\d[\d,]*\s*(?:人|名[顧顾]客)新(?:登[記记]|[註注][冊册])成[為为][會会][員员]/u.test(s))return true;
    if(/[會会][員员]/u.test(q)&&/\d[\d,]*\s*名(?:[開开][啟启]|打[開开])[過过]?([電电]子[報报]|[郵邮]件)的[會会][員员]/u.test(s))return true;
    if(unit===person&&/\b(?:invited|asked to)\b/u.test(q)&&/\binvited \d[\d,]* (?:applicants|participants|people) to\b/u.test(s))return true;
    if(unit.test('villages')&&/\d+\s*の村/u.test(s))return true;
    if(unit.test('會員')&&/\d[\d,]*\s*[戶户]新[訂订][戶户]/u.test(s))return true;
    if(/多少宗/u.test(q)&&/[訂订][單单]/u.test(q)&&/\d[\d,]*\s*宗(?:[網网]店|[線线]上)?(?:自取|外送)?[訂订][單单]/u.test(s))return true;
    if(/\b(?:bags?|suitcases?)\b/u.test(q)&&/[\d兩两一二三四五六七八九十]+件(?:大[型件]|小[型件])?行李/u.test(s))return true;
    if(unit===productDemo&&/\d+\s*[場场](?:[線线]上|[現现][場场]|[線线]下)?[產产]品演示/u.test(s))return true;
    for(const m of s.matchAll(number)){
      const before=s.slice(Math.max(0,m.index-96),m.index),after=s.slice(m.index+m[0].length,m.index+m[0].length+96);
      if(/^\s*(?:%|[年月日]|(?:percent|per cent)\b)/u.test(after))continue;
      const a=unit.exec(after),left=Array.from(before.matchAll(new RegExp(unit,'gu'))).at(-1);
      if(a&&/^\s*(?:位|名|個|个)?(?:曾經|曾经|曾)?(?:停訂|停订|暫停|暂停)的\s*$/u.test(after.slice(0,a.index)))return true;
      // In "Of the members who paused, 15 restarted", the subject is
      // earlier in the sentence. Require the number to govern the verb.
      if(left&&/\b(?:of|among) (?:the )?$/u.test(before.slice(0,left.index))&&
         /^\s+(?:who |that )?(?:paused|suspended|put (?:their )?plans? on hold)(?: in [a-z]+)?[,]?\s*$/u.test(before.slice(left.index+left[0].length))&&
         /^\s+(?:(?:later|subsequently|then|eventually) )?(?:resumed|restarted|reactivated|returned)\b/u.test(after))return true;
      if(a && /^\s*(?:[位個个名條条家間间筆笔張张件所組组戶户]|現有|现有|付費|付费|已付款|已付|首次購物的|首次购物的|新增|新加入|既有|原有|(?:new|existing|active|team|returning|former|paid|paying|registered|trained|full[- ]time|part[- ]time|local|distinct|individual|unduplicated|unique|additional|eligible|first[- ]time|newly|acquired|more|qualified|annual|yearly|monthly|wholesale|retail|discounted|reduced[- ]price|full[- ]price|total|repeat|staff|of (?:our|the))\s+){0,4}\s*$/u.test(after.slice(0,a.index)))return true;
      if(left && /^\s*(?:[:=：]|(?:was|were|is|are|totalled|totaled|numbered|reached|stood at|came to|rose to|fell to|total|count)\s+|(?:人數|人数|共計|共计|合計|合计|共有|總數|总数|達|达|為|为|有|共|是){1,3})?\s*$/u.test(before.slice(left.index+left[0].length)))return true;
    }
    return false;
  }
  function explicitDuration(s){
    for(const m of s.matchAll(number)){
      const rest=s.slice(m.index+m[0].length,m.index+m[0].length+36);
      // A recurring service interval is not a travel duration.
      if(/(?:\bevery|\beach|每(?:隔)?)\s*$/u.test(s.slice(0,m.index))||
         /^(?:分[鐘钟]|小[時时])(?:一班|一趟)/u.test(rest))continue;
      if(/^\s*(?:(?:个|個)?(?:工作日|營業日|营业日)|(?:business|working) days?\b)/u.test(rest))return true;
      // In Chinese, a unit must immediately follow the number. A clock
      // followed later by 當天 or 星期 does not supply an elapsed time.
      if(/^\s*(?:秒|分[鐘钟]|小[時时]|天|[週周]|星期|[個个]月|時間|週間)/u.test(rest))return true;
      if(!/^\s*[-–]?\s*[\p{Script=Han}]/u.test(rest)&&timeUnits.test(rest.replace(/^\s*[-–]?\s*/u,'').split(/[\s,.]/u,1)[0]))return true;
    }
    return false;
  }
  // Require named measurements and qualifiers in the same statement as the
  // value. A related total cannot answer a question about an extreme or delta.
  const measures=[
    [/\b(?:highest|largest|ceiling|maximum|most expensive|greatest)\b|最高|最大|最多|上限|最早可|\bup to\b/u,'maximum'],
    [/\b(?:lowest|smallest|minimum|cheapest|at least|no fewer than)\b|最低|最小|至少/u,'minimum'],
    [/\b(?:median|mediana|médiane)\b|中位數|中位数/u,'median'],
    [/\b(?:additional|extra|incremental|extended by|extension of|more minutes|more hours)\b|額外|额外|[滯滞][納纳]金|延長了|延长了/u,'additional amount'],
    [/\b(?:unique|distinct|deduplicated|unduplicated)\b|[獨独]立(?:[訪访]客|入[場场]人[數数])|去重|不重複|不重复/u,'unique count'],
    [/\b(?:invoice[ds]?|billed|factures?|facturas?|rechnung)\b|發票|发票/u,'invoice'],
    [/\b(?:download(?:ed|s)?|descarg\w*|heruntergeladen)\b|下載|下载/u,'download'],
    [/\b(?:reject\w*|discard\w*|scrap(?:ped)?|elimina\w*|rechaza\w*|descart\w*)\b|淘汰|拒絕|拒绝|剔除|[報报][廢废]/u,'rejection'],
    [/\b(?:produced?|producing|manufacture[ds]?|production|produjo|produjeron|fabric\w*)\b|生產|生产|製造|制造/u,'production'],
    [/\b(?:per (?:buyer|customer|client|purchaser)|customer acquisition cost|cac)\b|每位客戶|每位客户|獲客成本|获客成本/u,'cost per buyer'],
    [/\b(?:redeem(?:ed|ing)?|redemptions?|canje\w*|einlös\w*)\b|兌換|兑换/u,'redemption'],
    [/\b(?:subtitles?|captions?|sous-titres?|subtítulos?|untertitel)\b|字幕/u,'subtitle or caption'],
    [/\b(?:voice[ -]?overs?|narration|doublage|doblaje)\b|旁白|配音/u,'narration'],
    [/\b(?:guaranteed|promised|committed|verbindlich|zugesagt)\b|保證|保证|承諾|承诺/u,'commitment'],
    [/\b(?:cash received|received (?:cash|payments?)|cash .{0,45}receive[ds]?|collected payment|receipts?)\b|收款|收到款項|收到款项/u,'receipt of funds'],
    [/\b(?:deposit|security deposit|refundable bond|caution|down payment)\b|按金|押金|保證金|保证金|[訂订定]金|首付/u,'deposit'],
    [/\b(?:unload(?:ed|ing)?|offload(?:ed|ing)?)\b|卸貨|卸货/u,'unloading'],
    [/\b(?:verified?|validated?|confirmed?|proof that|evidence that|corroborated?|cross[- ]?checked?)\b|核實|核实|查證|查证|驗證|验证|[確确][認认]/u,'verification'],
    [/\b(?:chosen|selected|decided on|picked(?! up\b))\b|選定|选定|選擇了|选择了/u,'selection'],
    [/\b(?:judges?|jury|panel of experts)\b|評審|评审/u,'judging panel']
  ];
  // For mutually exclusive labels, require the same one in the statement.
  // Requiring only the first word would pair totals from separate branches.
  const authorityAction=/\b(?:approv(?:e[ds]?|al|ing)|authori[sz](?:e[ds]?|ation|ing)|signs?[- ]off|authority|permission|can (?:extend|approve|authori[sz]e))\b|批准|核准|審批|审批|有權|有权/u;
  const grant=/\b(?:(?:can|may|shall|must|allowed to|authori[sz]ed to|entitled to|empowered to|authority to|permission to) (?:\w+ ){0,2}(?:approve|authori[sz]e|sign off|extend)|(?:assigns?|grants?|holds?|has|have) (?:\w+ ){0,3}(?:authority|approval|permission)|(?:approves|signs off on|authori[sz]es)|(?:sole|exclusive|final) (?:approval|authority))\b|(?:最終|最终|最後|最后)(?:批准|核准|審批|审批).{0,48}(?:的是|者為|者为|人[是為为])|有權|有权|可(?:以)?(?:批准|核准|審批|审批)/u;
  const noGrant=/\b(?:denied|refused|pending|awaiting|rejected|requested|revoked|proposed|seeking|seek|applied|if|unauthori[sz]ed|lacks?)\b|尚待|待批|等候|申請|申请|無法|无法|未[經经]|未(?:批准|核准)|尚未|無權|无权|未獲|未获|拒[絕绝]/u;
  const sole=/\b(?:alone|sole(?:ly)?|only|exclusive(?:ly)?|single|sole discretion)\b|唯一|獨自|独自|僅限|仅限/u;
  // Explicit distinctions often share the same date, unit or amount. Keep
  // the cue with the proposed evidence and with every competing statement.
  const subjectCues=[
    /\b(?:urgent|rush|emergency)\b|緊急|紧急/u,
    /\b(?:small cartons?|small boxes)\b|小型[紙纸]箱/u,
    /(?<!ticket )\b(?:parcels?|packages?)\b|包裹/u,
    /\boffice chairs?\b|[辦办]公椅/u,
    /\b(?:refund requests?|(?:ask(?:ed)? for|request(?:ed)?) (?:a )?refunds?)\b|申[請请]退款/u,
    /\b(?:wholesale (?:customers?|buyers?|clients?))\b|批[發发]客[戶户]/u,
    /\b(?:retail (?:customers?|buyers?|clients?))\b|零售客[戶户]/u,
    /\b(?:lockers?)\b|[儲储]物[櫃柜]/u,
    /\b(?:rescheduled?|rescheduling)\b|改期/u,
    /[儲储]值卡/u, /停[機机]/u, /洗衣[機机]/u, /烘衣[機机]/u,
    /[賣卖]出|售出|售票量|[銷销]量/u, /新添|增[設设]/u,
    /\bnights?\b|晚[上間间]|夜[間间班]/u,
    /\b(?:tool )?kits?\b|套件|工具[組组]/u,
    /\b(?:coupons?|vouchers?)\b|[優优]惠券|代金券/u,
    /\b(?:certified|certification|accredited)\b|[認认][證证]/u,
    /\b(?:fitted|installed|installations?)\b|安裝|安装/u,
    /\b(?:cumplieron los requisitos|eligible|qualified|eligibility check)\b|符合資格|符合资格/u,
    /\b(?:primera tirada|first print run)\b|首批印刷/u,
    /\b(?:segunda tirada|second print run)\b|第二批印刷/u,
    /(?:提交|遞交|递交|交了)(?:了)?(?:學習|学习)(?:計劃|计划)|\bsubmitted (?:a |their )?study plans?\b/u,
    /\b(?:first[- ]time|for the first time|newcomers?)\b|首次|初次/u,
    /\b(?:pre[- ]?orders?|advance orders?)\b|預訂|预订|預購|预购|預售|预售/u,
    /\b(?:dispatch(?:ed|es)?|shipped|sent|shipments?|left (?:the )?(?:depot|warehouse|facility|distribution cent(?:er|re)))\b|寄出|發貨|发货/u,
    /\b(?:general public|opened? to (?:the )?public|public launch)\b|公眾|公众|公開發[布佈]|公开发布/u,
    /\b(?:inspect(?:ed|ion|ions|ing)?|examin(?:e|ed)|sample[ds]?)\b|\bcompared \d+ [a-z-]+ with (?:a |the )?(?:master swatch|reference sample)\b|抽[樣样查驗验]|[質质][檢检]|送[檢检]|首[檢检]|[檢检][驗验查]/u,
    /\b(?:misaligned|defective|faulty|defects?)\b|瑕疵|缺陷/u,
    /\b(?:discounts?|rebates?)\b|折扣|折讓|折让|[優优]惠[碼码]/u,
    /\b(?:recommend(?:ed|ing)?|recommendations?)\b|推薦|推荐/u,
    /\b(?:clicks?|clicked)\b|[點点][擊击]/u,
    /\b(?:claims?|claimed|collected)\b.{0,25}\b(?:coupons?|vouchers?)\b|[領领](?:取)?了?.{0,10}[優优]惠券/u
  ];
  const dimensions=[
    ['item',[
      /\bpillow ?cases?\b|枕套/u, /\bbath towels?\b|浴巾/u, /\bbed ?sheets?\b|床[單单]/u
    ]],
    ['ticket price',[
      /\b(?:discounted|reduced[- ]price|marked[- ]down) tickets?\b/u,
      /\b(?:full[- ]price|undiscounted) tickets?\b/u
    ]],
    ['demonstration format',[
      /\bonline (?:product )?demos?\b|[線线]上(?:[產产]品)?演示/u,
      /\bin[- ]person (?:product )?demos?\b|(?:[現现][場场]|[線线]下)(?:[產产]品)?演示/u
    ]],
    ['pass duration',[
      /\bmonthly (?:[a-z-]+ ){0,3}passes\b|月票/u, /\bdaily (?:[a-z-]+ ){0,3}passes\b/u,
      /\bweekly (?:[a-z-]+ ){0,3}passes\b/u, /\bannual (?:[a-z-]+ ){0,3}passes\b/u
    ]],
    ['product tier',[
      /\b(?:entry[- ]level|beginner|starter) (?:kits?|tools?|products?)\b|入[門门](?:款|版|工具)/u,
      /\badvanced (?:kits?|tools?|products?)\b|[進进][階阶](?:款|版|工具)/u
    ]],
    ['sales channel',[
      /\b(?:online (?:store|shop)s?|webshops?)\b|網店|网店|[網网]上[訂订][購购]|線上商店|线上商店/u,
      /\b(?:physical|neighbou?rhood|brick[- ]and[- ]mortar) (?:store|shop)s?\b|門市|门市|實體店|实体店/u
    ]],
    ['order status',[
      /\b(?:paid|settled) orders?\b|已付(?:款|費|费)(?:的)?[訂订][單单]/u,
      /\bunpaid orders?\b|未付(?:款|費|费)(?:的)?[訂订][單单]/u
    ]],
    ['user group',[
      /\bactive (?:team )?(?:accounts?|users?)\b|活[躍跃](?:用[戶户]|[賬帳账][戶户])/u,
      /\b(?:newly registered|new) users?\b|新(?:增.{0,10})?(?:[註注][冊册])?用[戶户]/u
    ]],
    ['rate',[
      /\b(?:click[- ]?through rate|ctr)\b|點擊率|点击率/u,
      /\b(?:conversion rate|cvr|tasa de conversión|taux de conversion)\b|轉換率|轉化率|转化率/u,
      /\b(?:churn|attrition) rate\b|流失率/u, /\bretention rate\b|留存率/u,
      /\brenewal rate\b|續[約會]率|续[约会]率/u, /\bcompletion rate\b|完成率/u,
      /\breturn rate\b|退貨率|退货率/u, /\bopen rate\b|開信率|开信率/u,
      /\b(?:bounce|abandonment) rate\b|跳出率/u
    ]],
    ['acquisition channel',[
      /\b(?:from |through |via |by )?(?:e-?mail|newsletter)(?: marketing| campaigns?)?\b|電郵|电子邮件|[郵邮]件客服/u,
      /\b(?:from |through |via |by )(?:paid |organic )?search\b|\b(?:paid search|organic search|search ads?)\b|搜尋廣告|搜索广告/u,
      /\b(?:paid social|social media|social ads?)\b|社交媒體|社交媒体/u,
      /\b(?:display ads?|display advertising)\b|展示廣告|展示广告/u
    ]],
    ['reporting period',[
      /\b(?:last year|previous year|prior year|año pasado|an dernier|vorjahr|letztes jahr)\b|去年|上年度/u,
      /\b(?:this year|year to date|ytd|este año|lo que va de año|cette année|dieses jahr)\b|今年|本年度/u,
      /\b(?:last month|previous month|prior month|mes pasado|le mois dernier|vormonat)\b|上[個个]?月/u,
      /\b(?:this month|current month|este mes|ce mois)\b|本月|這個月|这个月/u
    ]],
    ['time unit',[
      /\b(?:weekly|per week|a week|each week|semanal|hebdomadaire|wöchentlich)\b|每[週周]/u,
      /\b(?:monthly|per month|a month|each month|mensual|mensuel|monatlich)\b|每月|月票|月[費费]方案/u,
      /\b(?:daily|per day|a day|each day|diario|quotidien|täglich)\b|每日|每天/u,
      /\b(?:annual(?:ly)?|yearly|per year|a year|each year)\b|每年|年[費费]方案/u,
      /\b(?:hourly|per hour|an hour|each hour)\b|每[小時时]{2}/u
    ]],
    ['unit price',[
      /\bper (?:kg|kilograms?|kilos?)\b|\/kg\b|每(?:公斤|千克)/u,
      /\bper (?:roll|reel)\b|每卷/u, /\bper (?:item|piece|unit)\b|每件/u,
      /\bper (?:box|carton)\b|每箱/u, /\bper (?:lit(?:er|re)|l)\b|每[公]?升/u
    ]],
    ['part of the day',[
      /\b(?:before noon|before midday|in the morning)\b|中午前|上午/u,
      /\b(?:after noon|after midday|in the afternoon)\b|中午後|下午/u,
      /\b(?:at closing|end of (?:the |each )?(?:day|shift))\b|閉店時|关店时/u,
      /\b(?:at opening|start of (?:the |each )?(?:day|shift))\b|開店時|开店时/u
    ]],
    ['area',[
      /\bwest(?:ern)? (?:branch|region|office|warehouse|district|zone|division|store|site)\b|[華华]西|西(?:[區区]|[倉仓])/u,
      /\beast(?:ern)? (?:branch|region|office|warehouse|district|zone|division|store|site)\b|[華华][東东]|[東东](?:[區区]|[倉仓])/u,
      /\bnorth(?:ern)? (?:branch|region|office|warehouse|district|zone|division|store|site)\b|[華华]北|北(?:[區区]|[倉仓])/u,
      /\bsouth(?:ern)? (?:branch|region|office|warehouse|district|zone|division|store|site)\b|[華华]南|南(?:[區区]|[倉仓])/u,
      /\bcoastal (?:region|area|district|zone)\b|沿海地?[區区]|[濱滨]海[區区]/u,
      /\binland (?:region|area|district|zone)\b|[內内][陸陆]地?[區区]/u,
      /\bcentral (?:region|district|area|zone)\b|中[央心]?[區区]/u,
      /港[區区]/u, /山[區区]/u
    ]],
    ['employment group',[
      /\b(?:interns?|trainees?|stagiaires?|practicantes?)\b|實習生|实习生/u,
      /\b(?:executives?|cadres|directivos?)\b|管理人員|管理人员/u,
      /\b(?:contractors?|freelancers?)\b|承包商|自由工作者/u
    ]]
  ];
  // A high lexical score can describe the right business but supply a
  // count instead of a time, charge, location or responsible person.
  function answerForm(q){
    const requirements=[];
    const add=(re,reason)=>requirements.push([re,reason]);
    // Bind the answer type to the action. Similarity alone can return an
    // unrelated quantity, a timetable instead of a duration, or a wrong unit.
    if(/\bhow often\b|多久一次|每隔多久|[頻频]率/u.test(q)){
      const schedule=/\b(?:daily|nightly|weekly|fortnightly|monthly|annually|weekdays?|every (?:\w+ ){0,2}(?:day|night|week|month|hour|minute|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?|(?:once|twice|\d+ times?) (?:a|per|each) (?:day|week|month|year|hour))\b|每(?:隔)?(?:[\d一二三四五六七八九十兩两]+[個个]?)?(?:天|日|[周週]|月|年|小[時时]|分[鐘钟])|(?:每天|每日|每[周週]).{0,12}次/u;
      // Retrospective frequency questions can count occurrences over a period.
      const occurrences=/\b(?:once|twice|(?:[\d,]+|two|three|four|five|six|seven|eight|nine|ten) times?)\b/u;
      const past=/\bhow often (?:was|were|did|has|have|had)\b/u.test(q);
      if(past&&/\bopen(?:ed)?\b/u.test(q))add(/\b(?:open(?:ed|ings?)?|views?)\b/u,'Check the event being counted.');
      add(past?new RegExp(schedule.source+'|'+occurrences.source,'u'):schedule,
        'Find a schedule or a count of occurrences in the requested period.');
      if(/\bempty\b|清空/u.test(q))add(/\bempt(?:y|ies|ied|ying)\b|清空|清[運运]|[收取]走/u,'Check the collection schedule.');
      if(/\bclean\b|清[潔洁洗]/u.test(q))add(/\bclean(?:ing|ed|s)?\b|清[潔洁洗]/u,'Check the cleaning schedule.');
    }
    if(/\b(?:most common|leading|top|main|primary) (?:reason|cause)\b|最常[見见]的?原因/u.test(q))
      add(/\b(?:most (?:common|frequent|cited)|leading|top|main|primary|chief) (?:reason|cause)|\b(?:most (?:often|frequently) cited|cited most often|more (?:often|frequently) than any other)\b|(?:最常[見见]|首要|主要)的?原因/u,
        'Look for an explicitly ranked cause.');
    if(/\b(?:packaging|packing) materials?\b|包[裝装]材料/u.test(q))
      add(/\b(?:packaging|packing|wrapped in|packed in|made (?:from|of)|cardboard|paperboard|bubble wrap|foam|(?:pulp|paper|plastic) (?:inserts?|film)|plastic film)\b|包[裝装]材料|紙板|纸板/u,'Check the packaging material.');
    if(/\b(?:which|what) (?:packaging|packing) material\b/u.test(q))
      add(/\b(?:materials? (?:was|is|were|are)|made (?:from|of)|(?:packed|wrapped) (?:in|with)|paper|cardboard|paperboard|bubble wrap|foam|plastic|glass|wood|metal|fibre|fiber|fabric|pulp)\b|紙板|纸板/u,'Name the actual material.');
    if(/哪[裡裏里兒儿]|何[處处]/u.test(q)&&/申[請请]/u.test(q)){
      add(/申[請请]|[遞递]交|提交|[辦办]理/u,'Find the place to apply.');
      if(/延[長长]|[續续]租/u.test(q))add(/延[長长]|[續续]租|延期/u,'Match the extension request.');
    }
    if(/\b(?:arrived?|delivered) damaged\b/u.test(q))
      add(/\b(?:arrived?|delivered|received) (?:already )?damaged\b|\bdamaged (?:on|upon|at) (?:arrival|delivery)\b/u,'Check the condition on arrival.');
    if(/\b(?:passed?|passing) (?:the )?inspection\b/u.test(q)){
      add(/\bpass(?:ed|ing|es)? (?:the )?inspection\b|通[過过].{0,10}(?:[質质][檢检]|[檢检][驗验查])/u,'Confirm that the items passed inspection.');
      if(/\bafter (?:washing|cleaning)\b/u.test(q))add(/\b(?:after (?:washing|cleaning)|post[- ](?:wash|cleaning))\b|(?:清洗|洗[滌涤])[後后]/u,'Match inspection after cleaning.');
    }
    if(/(?:[領领]取|取[貨货]|自取)/u.test(q)&&/[訂订][單单購购]/u.test(q)){
      add(/[領领]取|取[貨货件]|自取/u,'Check pickup separately from delivery.');
      if(/到店|分店|[門门]市/u.test(q))add(/到店|自取|分店|[門门]市/u,'Match the pickup channel.');
      if(/[網网]上/u.test(q))add(/[網网](?:店|上)|[線线]上/u,'Check for an online order.');
      if(/得知|通知/u.test(q))add(/通知|短[訊信]|[郵邮]件|提醒|[電电][話话]/u,'Find how the customer is notified.');
      if(/前多少天/u.test(q))add(/(?:[領领]取|取[貨货]|自取)前.{0,6}[\d一二三四五六七八九十兩两]+天/u,'Find the number of days before pickup.');
    }
    if(/(?:晚[還还]|逾期[歸归]?[還还])/u.test(q)){
      add(/逾期|晚[還还]|超期/u,'Check the late return charge.');
      if(/一天|1天/u.test(q))add(/(?:一|1|每)天|每日/u,'Match the daily charge.');
    }
    if(/\b(?:large|oversized) (?:bags?|suitcases?|luggage)\b/u.test(q))
      add(/\b(?:large|oversized) (?:bags?|suitcases?|luggage)\b|大[型件]行李/u,'Match the luggage size.');
    if(/\b(?:each|per) (?:hotel )?(?:guest|visitor|person|passenger)\b/u.test(q)&&/\b(?:bags?|suitcases?|luggage)\b/u.test(q))
      add(/\b(?:each|per|every) (?:hotel )?(?:guest|visitor|person|passenger)\b|每(?:人|位|名)/u,'Find the allowance per person.');
    if(/\b(?:at no extra (?:charge|cost)|free of charge|for free)\b/u.test(q))
      add(/\b(?:free|no (?:extra )?(?:charge|cost)|without (?:a |an )?(?:extra )?(?:charge|fee))\b|免[費费]|不另收[費费]/u,'Find the free allowance.');
    if(/\b(?:join|joined|joining)\b.*\b(?:paid|paying) members?\b/u.test(q))
      add(/\b(?:new(?:ly)? (?:paying|paid)|joined .{0,32}(?:paying|paid)|became (?:paying|paid))\b/u,'Check the new paid member count.');
    if(/\b(?:how many|number of) orders?\b/u.test(q))
      add(/\borders?\b|[訂订][單单]/u,'Check orders independently of shipment counts.');
    if(/\bunclaimed\b/u.test(q))add(/\bunclaimed\b|uncollected (?:after|past|by)|逾期未取/u,'A pickup window alone does not establish unclaimed volume.');
    if(/\b(?:how far|total distance)\b/u.test(q)&&/\b(?:travel|travelled|traveled|ride|rode)\b/u.test(q))
      add(/(?:\d|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:km|miles?|kilomet(?:er|re)s?|公里|千米)/u,'Find the distance traveled.');
    if(/送[達达][後后].{0,10}退[貨货]/u.test(q))add(/送[達达][後后].{0,12}退[貨货]|退回.{0,8}已送[達达]/u,'Check returns after delivery.');
    if(/\b(?:led to|resulted in) (?:a )?paid subscriptions?\b/u.test(q))
      add(/\b(?:led to|resulted in|converted to) (?:a )?paid subscriptions?\b|[轉转].{0,6}付[費费][訂订][閱阅]/u,'Check confirmed paid conversions.');
    // Never substitute a particular billing period for an overall count.
    if(/\b(?:how many|number of)\b.{0,42}\bsubscribers?\b/u.test(q)){
      const billing=/\b(?:annual|yearly|weekly|monthly)\b/u;
      const plan=q.match(billing)?.[0];
      if(!plan)add(/^(?!.*\b(?:annual|yearly|weekly|monthly) (?:[a-z-]+ ){0,2}subscribers?\b)/u,'Find the total across billing periods.');
      else if(!/\b(?:switch|changed?|moved?|convert)/u.test(q))
        add(plan==='monthly'?/\bmonthly\b|月[費费]方案/u:plan==='weekly'?/\bweekly\b/u:/\b(?:annual|yearly)\b|年[費费]方案/u,'Match the requested billing period.');
    }
    if(/\bclass size (?:limit|cap)\b/u.test(q))
      add(/\d+\s*(?:人|名|位|(?:participants?|students?|learners?|trainees?|people|attendees?|seats?)\b)/u,'Check the headcount unit for this class size.');
    if(/\b(?:who|whose|which)\b.*\b(?:approv\w*|signs? off|authori[sz]\w*)\b/u.test(q)){
      const object=q.match(/\b([a-z-]+) (orders?|invoices?|requests?|claims?)\b/u);
      if(object){
        const [,kind,noun]=object;
        const key=noun.replace(/s$/u,'');
        const subject=/^(?:urgent|rush|the|these|all|an|a|approves?|on)$/u.test(kind)?'':kind;
        // Both captures contain only bounded ASCII word characters.
        if(subject&&subject.length<=48)add(new RegExp('\\b(?:'+subject+' '+key+'s?|'+key+'s? for '+subject+')\\b','u'),
          'Verify the exact type of document covered by this authority.');
      }
    }
    const trial=q.match(/\b([a-z-]+ (?:club|service|plan|app|membership))['’]s free trial\b/u);
    if(trial&&trial[1].length<=60)add(new RegExp('\\b'+trial[1]+'\\b','u'),'Verify the product or service offering the trial.');
    const cutoff=/\b(?:how late|what (?:is|was) the deadline|latest (?:time|hour))\b/u.test(q);
    if(cutoff){
      add(/(?:\b(?:by|before|until|deadline|no later than|closes? at|due)\b|前|截至|截止|最[遲迟晚])/u,'Find an explicit cutoff for this action.');
      add(/(?:\b(?:noon|midnight|closing|[a-z]+day|tomorrow|today)\b|\d|[一二三四五六七八九十]+[時时點点日月])/u,'The cutoff needs a time or date.');
      if(/\breturn\b/u.test(q))add(/\b(?:return(?:ed|ing)?|bring back|drop off)\b|[歸归]還|归还|交還|交还/u,'Find the return deadline.');
      if(/\b(?:pick up|collect)\b/u.test(q))add(/\b(?:pick[ -]?up|collect(?:ion)?)\b|[領领]取|自取/u,'Find the collection deadline.');
      const day=q.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b/u);
      if(day)add(new RegExp('\\b'+day[1]+'s?\\b','u'),'Check the day of the week.');
    }
    if(/\bhow soon after\b/u.test(q)){
      add(/\b(?:after|within|following)\b|[後后].{0,18}[內内]/u,'Find the time elapsed after the event.');
      add(/(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|[一二三四五六七八九十]+)\s*(?:[個个])?(?:business |working |工作)?(?:hours?|minutes?|days?|weeks?|日|天|週|周|小時|小时|分鐘|分钟)/u,'Find an explicit elapsed duration.');
    }
    if(/\bhow many hours\b/u.test(q))add(/\bhours?\b|小[時时]/u,'Check the requested duration in hours.');
    if(/\bhow much\b.{0,80}\bcharge\b/u.test(q)){
      add(/\b(?:charg(?:es?|ed)|fee|costs?|price|free)\b|收費|收费|費用|费用/u,'Find the actual fee or a statement that it is free.');
      add(/[$€£¥₹]\s*\d|\b(?:(?:usd|cad|hkd|sgd|eur|gbp|aud|inr|jpy|cny) \d+|\d+ (?:dollars?|euros?|pounds?|usd|hkd)|free|no charge)\b|\d\s*[元圓圆]|免[費费]/u,'Find the price with currency or explicit no-charge terms.');
    }
    if(/\bwhere\b|哪[裡裏里兒儿]|哪一[層层]/u.test(q)){
      if(/\b(?:drop off|return)\b/u.test(q))add(/\b(?:drop[ -]?off|return(?:ed)?|leave|bring back)\b|[歸归]還|归还|(?:放[入進进]|投入|送至).{0,24}回收(?:[櫃柜箱站處处]|點|点)/u,'Check the return location.');
      if(/拿|[領领]取/u.test(q))add(/拿|[領领]取|取件|\bcollect\b/u,'Check the pickup location.');
      if(/哪一[層层]/u.test(q))add(/(?:[上下中底頂顶一二三四五六七八九十\d])[層层]|(?:top|middle|bottom) shelf/u,'Find the shelf or level.');
      if(/\bfor free\b/u.test(q))add(/\b(?:free|no charge|no cost)\b|免[費费]/u,'Check whether the service is free.');
    }
    if(/[誰谁]/u.test(q)&&/[審审]核/u.test(q))
      add(/(?:[經经]理|[員员]|主任|主管|人|部[門门]|[負负][責责]|[辦办]公室).{0,20}[審审]核|[審审]核.{0,15}(?:[經经]理|主任|主管|[責责]任人)/u,'Identify who reviews the record.');
    if(/\blongest\b.*\bon hold\b/u.test(q)){
      add(/\b(?:on hold|pause|suspend)\b/u,'Find the maximum pause duration.');
      add(/\b(?:up to|maximum|at most|no more than)\b/u,'Find a limit on the pause.');
    }
    const topics=[
      /\b(?:bikes?|bicycles?)\b|[單单]車|单车|自行[車车]/u, /\b(?:locks?|padlocks?)\b|[鎖锁]/u,
      /\bcertificates?\b|[證证][書书]/u, /\b(?:home visits?|house calls?)\b/u,
      /\b(?:pallets?)\b|棧板|栈板|托盤|托盘/u, /(?:臨時|临时)?[門门]卡/u,
      /[報报][損损][單单]/u, /果汁/u, /\b(?:advanced|upper[- ]level) (?:[a-z-]+ ){0,3}course\b|[進进][階阶][課课]程/u
    ];
    for(const topic of topics)if(topic.test(q))add(topic,'Check that the source describes the same item.');
    if(/\b(?:per|in (?:one|a|each)) bundle\b/u.test(q))
      add(/\b(?:bundles? of \d+|\d+ (?:[a-z-]+ ){1,4}(?:per|in (?:one|a|each)) bundle|each bundle (?:has|contains|holds) \d+)\b/u,
        'Check the quantity in each bundle. An order total alone cannot answer this.');
    return requirements;
  }
  function limits(q){
    return dimensions.flatMap(([label,types])=>{
      const wanted=types.filter(re=>re.test(q));
      if(!wanted.length)return [];
      return [{label,allows:s=>wanted.length===1&&wanted[0].test(s)&&!types.some(re=>re!==wanted[0]&&re.test(s))}];
    });
  }
  const language=/\b(?:which language|what language|qué idioma|quelle langue|welcher sprache)\b|哪種語言|哪种语言/u;
  const languageName=/\b(?:english|welsh|irish|scottish gaelic|chinese|mandarin|cantonese|spanish|german|french|hindi|japanese|portuguese|italian|arabic|korean|dutch|russian|vietnamese|turkish|bengali|bangla|marathi|urdu|telugu|swahili|hausa|nigerian pidgin|hinglish|indonesian|inglés|español|francés|alemán|anglais|français|allemand|portugais|espagnol|arabe|japonais|chinois|deutsch|englisch)\b|(?:西班牙|法|德|意大利|葡萄牙|俄|阿拉伯|韓|韩|日|英|越南|荷蘭|荷兰)[語语文]|中文|英文|普通話|普通话|粵語|粤语|日語|日语/u;
  const price=/\b(?:costing|fee|price|rental rate|montant|cuánto (?:se )?cobr|cuánto dinero|combien coûte)\b|收費多少|收费多少|要多少錢|要多少钱/u;
  const format=/\b(?:(?:file|image|document|export) formats?|bestandsformaat|dateiformat)\b|檔案格式|文件格式/u;
  const extension=/\b(?:jpe?g|png|tiff?|pdf|webp|svg|gif|pptx?|docx?|xlsx?|csv|json|mp[34]|mov|wav|heic|zip|format|extension|bestandsformaat|dateiformat)\b|格式/u;
  const closing=/\b(?:deadlines?|cut[- ]?off|closes?|ferme|fin des inscriptions)\b|截止|截[止至]日|結束報名|结束报名/u;
  const shut=/\b(?:deadlines?|cut[- ]?off|clos(?:e[ds]?|ing)|until|latest|by|before|ferme|fin des inscriptions)\b|截止|之前|前一[天日]|截至|最遲|最迟/u;
  const charges=/\b(?:budget|allocated|earmarked|allocation|reserved|set aside)\b|預算|预算|撥款|拨款/u;
  const action=/\b(?:costing|cost|spent|spend|paid|charged|incurred|expense)\b|花費|花费|已付|支付/u;
  const costBase=/\b(?:costs?|expenses?|expenditure|outlays?)\b|開支|开支|成本/u;
  function costBasis(text){
    // Preserve modifiers between "of" and the expense. A part of a
    // campaign's printing costs is not the same share of all campaign costs.
    return text.replace(/[’']/gu,"'").match(/\bof (?:the )?([a-z' -]{1,80}?)\s+(?:costs?|expenses?|expenditure|outlays?)\b/u)?.[1]
      .replace(/\b(?:total|overall)\b/gu,'').replace(/\s+/gu,' ').trim();
  }
  // An allocation and an income source have opposite roles in a statement of costs.
  function expenseCategory(q){
    const category=q.match(/\b(?:went (?:to|towards?)|spent on|allocated to|attributable to|was for|were for) (?:the )?([a-z -]+)/u)?.[1];
    if(category)return category.split(/ (?:last|this|in|during|for|over) /u)[0].trim();
    return q.match(/(?:^|[，,中])([\p{Script=Han}]{1,8}[費费])(?=[佔占])/u)?.[1];
  }
  function allocation(s,category){
    if(future.test(s)||denied.test(s)||!costBase.test(s)||!s.includes(category))return false;
    const ratio=s.search(/\d\s*(?:%|percent\b|per cent\b)|百分之/u);
    if(ratio<0)return false;
    const item=s.indexOf(category),base=s.search(costBase);
    if(/[佔占]/u.test(s))return item<s.search(/[佔占]/u)&&base<ratio;
    if(!/^\d\s*(?:%|percent\b|per cent\b)\s+of\b/u.test(s.slice(ratio,base)))return false;
    return item<ratio&&/\b(?:accounted for|represented|made up|constituted|consumed)\b/u.test(s.slice(item,ratio))||
      base<item&&/\b(?:went (?:to|towards?)|spent on|allocated to|attributable to)\b/u.test(s.slice(base,item));
  }
  const funding=[
    /\b(?:ticket (?:sales|revenue|receipts)|box office(?: receipts| revenue)?)\b|票房|售票收入/u,
    /\b(?:donations?|gifts?)\b|捐款/u,
    /\b(?:grants?|subsidies)\b|補助|补助/u,
    /\b(?:sponsors?|sponsorships?)\b|贊助|赞助/u
  ];
  function coversCosts(s,source){
    if(!source.test(s)||!costBase.test(s)||future.test(s)||denied.test(s)||
       funding.some(other=>other!==source&&other.test(s))||
       /\b(?:budget|combined|together|jointly|projected|targeted|surplus|deficit|profit|income|revenue after)\b/u.test(s))return false;
    const ratio=s.search(/\d\s*(?:%|percent\b|per cent\b)|百分之/u);
    if(ratio<0)return false;
    const from=s.search(source),base=s.search(costBase);
    // Funding -> fraction of expense or fraction of expense -> source.
    const denominator=s.slice(ratio,base);
    if(!/^\d\s*(?:%|percent\b|per cent\b)\s+of\b/u.test(denominator)||
       /\b(?:after|before|deducting|excluding|including|remaining|minus|revenue|sales)\b/u.test(denominator))return false;
    return from<ratio&&/\b(?:cover(?:ed|s)?|met|paid for|funded|financed|accounted for)\b/u.test(s.slice(from,ratio))||
      base<from&&/\b(?:came from|funded by|covered by|paid for by|financed by)\b/u.test(s.slice(base,from));
  }
  const denied=/\b(?:not|never|cannot|unable|except|excluded)\b|n['’]t\b|不可|不能|並非|并非|不得|無法|无法/u;
  const inclusion=/\b(?:cover(?:age|s|ed)?|include[ds]?|comes? with|bundled with)\b|包括|包含|已包/u;
  const delivery=/\b(?:deliver(?:y|ies)|shipping|pick[- ]?up|collection|courier)\b|配送|自取|取[貨货]/u;
  const latest=/\b(?:latest (?:time|hour)|last (?:time|chance)|how late|cut[- ]?off|no later than)\b|最[遲迟晚]/u;
  const editing=/\b(?:edit(?:s|ed|ing)?|modif(?:y|ies|ied|ying)|amend(?:s|ed|ing)?|chang(?:e|es|ed|ing)|updat(?:e|es|ed|ing))\b|修改|更改/u;
  const cutoff=/\b(?:until|by|no later than|before)\s+(?:(?:the|about|approximately) )?(?:\d|noon|midnight|close of|end of)|\b(?:deadline|cut[- ]?off|latest)\b|最[遲迟晚]|截止|前可/u;
  const opening=/\b(?:start|starts|begins?|commences?|trigger(?:s|ed)?)\b|開始|开始|起算/u;
  const interval=/\b(?:period|window|clock|countdown|timer)\b|期限|計時|计时/u;
  const hold=/\b(?:paus(?:e|ed)|suspended|on hold)\b|暫停|暂停/u;
  const triggerQuestion=/\b(?:what|which) (?:specific )?(?:event|action|step|condition|trigger)\b|(?:什麼|什么|哪個|哪个)(?:事件|動作|动作|條件|条件).*?(?:觸發|触发|開始|开始)/u;
  const condition=/\b(?:when|once|upon|as soon as|triggered by|after|triggers?)\s+\S|當.+時|当.+时|自.+起|[後后][，,即就]|觸發|触发/u;
  const departure=/\b(?:sailing|departure|departing|flight)\b|出[發发]|[開开]船|[啟启]航/u;
  const lapsed=/\b(?:laps(?:e|ed)|expired|expiry)\b|失效|到期/u;
  const returning=/\b(?:rejoin\w*|return\w*|reactivat\w*|resum\w*)\b|重新加入|回歸|回归/u;
  function sameReturn(q,s,periods){
    if(!hold.test(s)||denied.test(s))return false;
    const activity=q.match(/\b(?:resume|restart)\w* (?:their )?(deliveries|delivery|subscriptions?|membership|service|classes|work)\b/u)?.[1];
    if(activity&&!s.split(/[^a-z]+/u).includes(activity))return false;
    // A date following "paused in" qualifies the original cohort.
    const periodAfterPause=text=>periods(text.slice(text.search(hold)).split(/[,;]|\b(?:later|subsequently|resumed|restarted)\b/u)[0]);
    const required=periodAfterPause(q),supplied=periodAfterPause(s);
    return required.every(p=>supplied.some(v=>(!p.unit||p.unit===v.unit)&&(!p.year||p.year===v.year)&&(!p.day||p.day===v.day)));
  }
  // The verb matters when two parties, channels or versions share a topic.
  // Only activate a role rule if the question asks for the actor or recipient.
  const actorQuestion=/^(?:which|what) (?:\w+ ){0,2}(?:organisation|organization|institution|agency|provider|carrier|company|team|department|partner|person|group|supplier)\b|^who\b|哪[個个家一](?:機構|机构|單位|单位|公司|部門|部门)|[誰谁]/u;
  const actorActions=[
    [/\b(?:collected|picked up)\b|領取|领取/u,/\b(?:collected|picked up|gathered)\b|收集|領取|领取/u],
    [/\b(?:processed|handled)\b|處理|处理/u,/\b(?:processed|handled|processing by)\b|處理|处理/u],
    [/\b(?:tour guide|led|lead)\b|[帶带][領领]|[領领][隊队]/u,/\b(?:tour guide|led|lead|guided)\b|[帶带][領领]|[領领][隊队]/u],
    [/\b(?:reviewed|double-checked)\b|[覆复]核/u,/\b(?:reviewed|checked|verified)\b|[覆复]核/u],
    [/\b(?:provid(?:ed|es?)|suppl(?:ied|ies|y)|sent|send)\b|提供|派出/u,/\b(?:provided|supplied|sent|furnished|provided by|deployed)\b|提供|派出/u],
    [/\b(?:assigned|appointed|designated|tasked)\b|委派|指派|任命/u,/\b(?:assigned|appointed|designated|tasked|responsible for)\b|委派|指派|任命|[負负][責责]/u],
    [/\b(?:maintain|repair|service[ds])\b|[維维][修護护]|[檢检]修/u,/\b(?:maintenance|maintain(?:s|ed)?|repairs?|repaired|serviced)\b|[維维][修護护]|[檢检]修/u],
    [/\b(?:pay|paid|funded|covered)\b|支付|承[擔担]/u,/\b(?:paid|covered|funded|bore|settled)\b|支付|承[擔担]|[繳缴]付/u],
    [/\b(?:received?|recipient)\b|接收|收受/u,/\b(?:received|recipient|donated to|delivered to)\b|接收|收受|捐[給给]|[贈赠][予給给]/u],
    [/\b(?:choose|chosen|select(?:ed)?|picked(?! up\b)|hired)\b|選擇|选择|選定|选定/u,/\b(?:chose|chosen|selected|picked(?! up\b)|hired|appointed|awarded)\b|選擇|选择|選定|选定/u]
  ];
  const contextTerms=[
    /\bovernight\b|隔夜|次日/u,
    /\bexternal (?:instructors?|teachers?|trainers?|tutors?)\b|外聘(?:導師|导师|教[師师])/u,
    /\b(?:feedback forms?|feedback surveys?)\b|意[見见]表|[反回][饋馈]表/u,
    /\b(?:electricians?|electrical contractors?)\b|電工|电工/u,
    /\b(?:volunteers?|voluntary)\b|義工|志[願愿]者/u,
    /\bservice fees?\b|服[務务][費费]/u,
    /\b(?:donations?|donated|donate)\b|捐[贈赠給给]/u
  ];
  const denominatorTerm=/\bdenominator\b|分母/u;
  // The population named in a definition can be earlier in the funnel. Match
  // the rate itself, even when the population uses a different stage name.
  const rates=[
    /\b(?:hotel |room )?occupancy rate\b|(?:住[房宿]|入住|客房出租)率/u,
    /\bresponse rate\b|回[覆复]率|回收率/u,
    /\bactivation rate\b/u,
    /\battendance rate\b|出席率|到[場场]率/u,
    /\b(?:sign[- ]?up|registration|enrolment|enrollment) rate\b|[註注][冊册]率|[報报]名率/u,
    /\bcompletion rate\b|完成率/u, /\bpass rate\b|合格率|通[過过]率/u,
    /\b(?:conversion rate|cvr)\b|[轉转][換换化]率/u,
    /\b(?:click[- ]through rate|ctr)\b|[點点][擊击]率/u
  ];
  const pay=/\b(?:pay|paid|settled|disbursed)\b|支付|[繳缴]付|已付款/u;
  const allocationOnly=/\b(?:budget(?:ed)?|estimate[ds]?|forecast|allocated?|ceiling|cap|unpaid|due|outstanding)\b|預算|预算|上限|未付|[預预][計计]|尚未/u;
  const colour=/\b(?:black|white|purple|yellow|orange|violet|pink|red|blue|navy|green|gold|silver|grey|gray|brown|indigo|teal|turquoise|maroon|beige|ivory|cream|crimson|magenta|coral|cyan|amber|ochre)\b|[黑白灰紅红橙黃黄綠绿藍蓝紫金銀银褐]色|海[軍军][藍蓝]/u;
  const finalSay=/\b(?:last word|final say|final approval|final authority)\b/u;
  function relationship(q){
    const actor=actorQuestion.test(q);
    const decision=actor&&finalSay.test(q);
    const seats=/^who\b.*\b(?:row|seats?|tables?)\b.*\bset aside for\b/u.test(q);
    const rules=decision?[finalSay]:actor?actorActions.filter(([trigger])=>trigger.test(q)).map(([,answer])=>answer):[];
    if(/品牌[顏颜]色/u.test(q))rules.push(/品牌[顏颜]色/u);
    const assignment=/\b(?:assigned|appointed|designated|tasked)\b|委派|指派|任命/u.test(q);
    if(actor&&(/\bcollect\b/u.test(q)&&assignment||/收集/u.test(q)))
      rules.push(assignment?/\bcollect(?:ed)?\b|收集/u:/\b(?:collected|picked up|gathered)\b|收集/u);
    if(seats){
      rules.push(/\b(?:reserved|set aside|held) .{1,54} for\b/u);
      const place=q.match(/\b(?:(?:front|back|first|last|second|third) )?(?:row|seats?|tables?)\b/u)?.[0];
      if(place)rules.push(new RegExp('\\b'+place+'\\b','u'));
    }
    const editorial=decision&&/\b(?:clips?|excerpts?|footage)\b/u.test(q)&&/\b(?:broadcast|on air)\b/u.test(q);
    if(editorial)rules.push(/\b(?:clips?|excerpts?|footage)\b/u,/\b(?:broadcast|on air|aired)\b/u);
    if(/^(?:which|what) channel\b/u.test(q))rules.push(/\b(?:channel|platform|via|through)\b|渠道|平台|頻道|频道/u);
    const fields=[
      [/哪[家個个][實实][驗验]室|\bwhich laborator(?:y|ies)\b/u,/[實实][驗验]室|\blab(?:orator(?:y|ies))?\b/u],
      [/\b(?:what|which) vehicle\b/u,/\b(?:vehicle|truck|van|tanker|bicycle|bike|car|bus|coach|cart|train|motorcycle|lorry|boat)s?\b/u],
      [/\b(?:what|which) (?:song|piece|track)\b.*\bfirst\b/u,/\b(?:opened|first|opening (?:piece|song|track))\b/u],
      [/^which .{1,35}did .{1,40}\b(?:pick|choose|select)\b/u,/\b(?:chose|chosen|selected|picked|winner)\b/u],
      [/\b(?:what|which) colou?r\b|[顏颜]色/u,colour],
      [/\bwhich island\b|哪(?:座|個|个)[島岛]/u,/\bisland\b|[島岛]/u],
      [/\bwhich (?:pier|dock|wharf)\b|哪[個个]?[碼码][頭头]/u,/\b(?:pier|dock|wharf)\b|[碼码][頭头]/u],
      [/\b(?:form|method|type) of payment\b|付款方式/u,/\b(?:cash|cards?|cheques?|checks?|bank transfer|wallet)\b|[現现]金|信用卡|[轉转][帳账]/u],
      [/哪[種种]方式.{0,35}提[問问]/u,/\b(?:submit|accept|send|ask)\b.{0,25}\bquestions?\b|提[問问]/u]
    ];
    for(const [field,cue] of fields)if(field.test(q))rules.push(cue);
    const moderator=actor&&/\b(?:host|moderator|moderated)\b|主持/u.test(q);
    if(moderator)rules.push(/\b(?:host|hosted|moderator|moderated|chairperson)\b|主持/u);
    const method=/哪[種种]方式/u.test(q);
    const tender=/\b(?:form|method|type) of payment\b|付款方式/u.test(q);
    // A phrase such as "what did they use to seal..." asks for a named
    // material. Keep the action in the same statement as the proposed answer.
    const material=q.match(/^what did .{1,60} use to ([a-z]{3,24})\b/u)?.[1];
    const colourItem=q.match(/^(?:what|which) colou?r (?:is|are|was|were) (?:the )?(?:[a-z-]+ ){0,3}([a-z-]+)\??$/u)?.[1];
    const named=!!material||rules.length>0;
    const payment=/\bhow much\b|多少(?:[費费]用|[金款]額|金额|錢|钱|元)/u.test(q)&&pay.test(q)&&!future.test(q)&&!allocationOnly.test(q);
    const refundTotal=payment&&/\brefunds?\b|退款/u.test(q);
    if(actor||payment)for(const term of contextTerms)if(term.test(q))rules.push(term);
    const basis=(denominatorTerm.test(q)||/\b(?:population|group)\b.*\bbase (?:of|for)\b/u.test(q))&&!/\b(?:how many|what (?:was|is) the (?:value|number))\b|多少/u.test(q);
    const rateNames=basis?rates.filter(term=>term.test(q)):[];
    if(basis)rules.push(denominatorTerm,...rateNames);
    if(basis&&/\bpayment\b|付款/u.test(q))rules.push(/\bpayment\b|付款/u);
    const check=s=>{
      if(material&&!s.split(/[^a-z]+/u).includes(material))return 'Find the requested process and material together.';
      if(colourItem){
        const words=s.split(/[^a-z-]+/u);
        // Require the colour to modify the requested object.
        if(!words.some((word,i)=>word===colourItem&&(colour.test(words[i-1]||'')||
           /^(?:are|were|was|is)$/u.test(words[i+1])&&colour.test(words[i+2]||''))))
          return 'Check which object the colour describes.';
      }
      if(rules.some(re=>!re.test(s)))return 'The statement must establish the requested role, action and subject.';
      // "Had final approval over which clips could air" states a past authority.
      // Keep proposed or conditional appointments subject to the normal check.
      if(editorial&&!/\b(?:final (?:approval|authority|say)|last word) (?:on|over|of) (?:which |the )?(?:clips?|excerpts?|footage)\b/u.test(s))
        return 'Check what the person had approval over.';
      const statement=editorial&&/\b(?:had|held|was given) final (?:approval|authority|say) (?:on|over) which (?:clips?|excerpts?|footage) could (?:go on air|be (?:aired|broadcast)|air)\b/u.test(s)
        ?s.replace(/\bcould (?:go on air|be (?:aired|broadcast)|air)\b/u,'air'):tender?s.replace(/\bcould pay\b/gu,'pay'):(moderator||method)?s.replace(/\bwill\b/gu,''):s;
      if((named||basis||payment)&&(denied.test(s)||future.test(statement)||/尚未|[擬拟]由|並未|并未|待定|未定|\b(?:pending|planned|proposed|unknown|awaiting)\b/u.test(s)))
        return 'Find an explicit statement for the requested action or definition.';
      // A recorded final refund total expresses payment without a separate pay verb.
      const settledRefund=refundTotal&&/\b(?:recorded|reported|confirmed)\b.{0,30}\bfinal\b.{0,32}\brefund total\b/u.test(s);
      if(payment&&((!pay.test(s)&&!settledRefund)||allocationOnly.test(s)))return 'Find the amount actually paid to the requested recipient.';
      if(basis&&rateNames.length&&rates.some(term=>!rateNames.includes(term)&&term.test(s)))
        return 'Check which rate the denominator belongs to.';
      if(basis&&!/\b(?:includes?|included|comprised|consists?|used|defined|counts?|were|was|is|as)\b|採用|采用|[為为]|[計计]入|包括|包含|是/u.test(s))
        return 'Find an explicit definition of the denominator.';
      return '';
    };
    return {named,seats,decision,payment,basis,check};
  }
  function compile(q,want,periods,hasNumber,metrics,staffCount){
    const advance=/\bhow (?:far|long|much time) (?:ahead|before|in advance)\b/u.test(q);
    const length=advance||/多少天/u.test(q)||want.duration||duration.test(q);
    const switchBilling=/\b(?:switch(?:ed)?|moved?|changed?|convert(?:ed)?) to (?:a |an )?(?:monthly|annual|yearly) (?:plan|billing)\b/u.test(q);
    // An online order can be collected in a physical store. The pickup
    // checks in answerForm require both actions instead of excluding one.
    const onlinePickup=/[網网]上[訂订][購购]/u.test(q)&&/(?:[領领]取|取[貨货]|自取)/u.test(q);
    const scope=limits(q).filter(rule=>!(switchBilling&&rule.label==='time unit'||onlinePickup&&rule.label==='sales channel'));
    const proportion=costBase.test(q)&&/(?:\b(?:portion|fraction|proportion|share|percentage|what percent)\b|百分比|佔比|占比|比例)/u.test(q);
    const shareSource=proportion&&funding.find(re=>re.test(q));
    const category=proportion&&!shareSource&&expenseCategory(q);
    const basis=proportion&&costBasis(q);
    const reimbursement=basis&&/\breimburs\w*\b/u.test(q);
    const costShare=!!(shareSource||category||reimbursement);
    const relation=relationship(q);
    const dueTotal=/\bhow many (?:\w+ ){0,2}(?:loans?|items?|books?|rentals?) (?:were |are )?due(?: back)?\b/u.test(q)&&
      !/\b(?:overdue|still outstanding|remain(?:ed)?|only (?:late|early))\b/u.test(q);
    const week=/\b(?:which|what) week\b/u.test(q);
    const plannedDate=/\b(?:original(?:ly)?|proposed|planned|intended)\b/u.test(q)&&/\bdate\b/u.test(q);
    const deposit=/\brefundable (?:amount|sum|fee)\b/u.test(q);
    const growth=metrics.changeQuestion(q);
    const requestedRate=rates.find(pattern=>pattern.test(q));
    const rate=!relation.basis&&(costShare||percent.test(q)||/多少比例|多大比例|\b(?:survey )?response rate\b|回[覆复]率|回收率|(?:[準准][時时](?:出[貨货]|送[達达]|[發发][貨货])|解[決决])率|\bresolution rate\b/u.test(q)||scope.some(rule=>rule.label==='rate')||
      (count.test(q)&&!!requestedRate)||!!growth);
    const quantity=!relation.payment&&!rate&&!length&&count.test(q);
    const unit=quantity?subject(q.replace(/\b(?:[\w]+)-(?:mile|kilometer|kilometre|metre|meter)\b/gu,' ')):null;
    const location=/\b(?:where|which (?:place|venue|location|address)|dónde|wo)\b|^où\s|哪[個个]地方|哪[裡裏里兒儿]|甚麼地方|什么地方|何處|何处|邊度|集合地[點点]/u.test(q);
    const time=plannedDate||/^(?:when|cuándo|wann)\b|\b(?:what (?:time|date|day|month|year)|which (?:month|day|date|year))\b|哪天|哪一天|[幾几]月[幾几][日號号]|何時|何时|幾點|几点|什麼時候|什么时候/u.test(q);
    const benefit=(price.test(q)||/\b(?:package|bundle|service|plan|hire)\b|套餐|服務|服务/u.test(q))&&inclusion.test(q)&&!want.quantify&&!/\b(?:amount|how much|cost of)\b/u.test(q);
    const money=price.test(q.replace(/\bfull[- ]price\b/gu,''))&&!benefit&&!/\bwaived\b/u.test(q);
    const trigger=time&&opening.test(q)&&interval.test(q);
    const asksEvent=triggerQuestion.test(q);
    const confirmation=asksEvent&&/\b(?:confirmed|verified|proved)\b/u.test(q);
    const creditBasis=/^did\b.*\brevenue\b.*\b(?:include|exclude|deduct)\b.*\bcredits?\b/u.test(q);
    const cancelledBase=/\bcancelled (?:bookings?|appointments?)\b.*\b(?:base|denominator)\b/u.test(q);
    const bay=/^(?:which|what) (?:loading )?bay\b/u.test(q);
    const documentRefusal=quantity&&/\b(?:truck|lorry|lorrie)s?\b/u.test(q)&&/\b(?:refuse[ds]?|turned away|reject(?:ed)?)\b/u.test(q)&&/\b(?:documents?|paperwork)\b/u.test(q);
    const nonAmount=creditBasis||bay;
    const cashRefund=/\b(?:refund(?:ed|s)? in cash|cash refunds?)\b/u.test(q);
    const pricePer=q.match(/\b(?:charge|cost|pay|paid|price) per ([a-z]+)\b/u)?.[1];
    const perItem=q.match(/\b(?:cost|price) per ((?:[a-z-]+ ){1,3}(?:order|item|unit|ticket))\b/u)?.[1];
    const amendDeadline=editing.test(q)&&/\b(?:until what|what (?:local )?time|cutoff|deadline)\b/u.test(q);
    const calendarWeek=q.match(/\bweek (\d{1,2})\b/u)?.[1];
    const shipmentRate=rate&&/\borders?\b/u.test(q)&&/\b(?:shipped|dispatch(?:ed)?)\b/u.test(q);
    const deadline=latest.test(q)&&editing.test(q);
    const reason=/\b(?:why|what (?:caused|led to|convinced|prompted)|reason for|(?:most common|main|primary) reason|what (?:is|was) the cause)\b|為什麼|为什麼|為甚麼|为什么|原因/u.test(q);
    const keyboard=/\b(?:keyboard shortcut|key combination|hotkey)\b|快捷鍵|快捷键/u.test(q);
    const audience=/\b(?:intended audience|target audience|intended for|aimed at)\b|目標受眾|目标受众/u.test(q);
    const measurement=q.replace(/\bno extra (?:charge|cost)\b/gu,'');
    const requested=relation.decision?[]:measures.filter(([re])=>re.test(measurement));
    const authority=/\b(?:who|whose|which (?:person|role|officer|team|department|manager))\b|誰|谁|何人|哪個部門|哪个部门/u.test(q)
      && authorityAction.test(q);
    const exclusive=authority&&sole.test(q);
    const extra=[];
    const requiredForm=answerForm(q);
    const continued=q.match(/\bsubscribers? continued their ([a-z-]+) plans?\b/u)?.[1];
    if(continued&&/\bacross the chain\b/u.test(q))
      extra.push(/\b(?:chain[- ]wide|across the chain|all (?:\w+ )?stores|stores combined)\b/u);
    const pickup=/\bpicked up\b/u.test(q)&&/\b(?:parcels?|packages?|orders?)\b/u.test(q);
    const window=pickup&&q.match(/\bwithin \d+ (?:hours?|days?|minutes?)\b/u)?.[0];
    if(pickup)extra.push(/\b(?:collected|picked up)\b/u);
    if(/\boffice chairs?\b/u.test(q)&&/\b(?:repair(?:ed)?|fix(?:ed)?)\b/u.test(q)&&
        !/\b(?:for repair|repair (?:appointments?|bookings?))\b/u.test(q))
      extra.push(/\b(?:repaired|fixed)\b|修[復复好]/u);
    if(/\b(?:unit price|price per unit)\b/u.test(q))extra.push(/\b(?:unit price|price per unit)\b|[單单][價价]/u);
    if(quantity&&/\b(?:how many|number of)\b.*\b(?:purchase[ds]?|buy|bought)\b/u.test(q.replace(/\bday of purchase\b/gu,'')))
      extra.push(/\b(?:purchased|bought|ordered)\b|[購购][入買买]|[採采][購购]了|[買买]入/u);
    if(/第一次[申辦办]|首次申[辦办]/u.test(q))extra.push(/(?:首次|第一次)(?:申[辦办]|[辦办])/u);
    if(/\bseats?\b.{0,35}\b(?:on sale|for sale)\b/u.test(q))
      extra.push(/\bseats?\b.{0,24}\b(?:on sale|for sale)\b/u);
    if(/\b(?:how many|number of)\b.*\bclasses\b.*\b(?:started|opened|began)\b/u.test(q))
      extra.push(/\b(?:started|opened|began|launched)\b|開辦|开办|開設|开设|開課|开课/u);
    if(/\b(?:new )?(?:[a-z-]+ ){0,2}subscriptions?\b/u.test(q)&&want.target)
      extra.push(/\bsubscriptions?\b|[訂订][閱阅]/u);
    if(/送[檢检]|送.{0,21}去[檢检][驗验]/u.test(q))extra.push(/送[檢检]|送.{0,21}去[檢检][驗验]/u);
    if(/\bdemos?\b/u.test(q)&&/\b(?:deliver|complete)\b/u.test(q)&&!want.target)
      extra.push(/\b(?:delivered|completed|ran|gave)\b|完成|[舉举][辦办]/u);
    if(/\b(?:training classes|training courses)\b/u.test(q))extra.push(/\btraining\b|培[訓训]/u);
    if(quantity&&/多少[度攝摄].{0,4}度|[攝摄]氏度/u.test(q))extra.push(/(?:°\s*c\b|[攝摄]氏度)/u);
    if(quantity&&/\brunners?\b/u.test(q))extra.push(/\brunners?\b/u);
    if(quantity&&/\btools?\b/u.test(q)&&!/\bkits?\b/u.test(q))extra.push(/\btools?\b/u);
    if(quantity&&/成人/u.test(q))extra.push(/成人|\badults?\b/u);
    if(time&&/\bwhat time\b/u.test(q))extra.push(/\b\d{1,2}(?::\d\d|\s*[ap]\.?m\b)|noon|midnight|[早晚]上|上午|下午|\d\s*[時时點点]/u);
    if(dueTotal)extra.push(/\b(?:loans?|items?|books?|rentals?) (?:were |are )?due\b/u);
    if(time&&/\b(?:last|final)\b/u.test(q)&&!/\blast (?:week|month|year)\b/u.test(q))extra.push(/\b(?:last|final)\b/u);
    if(time&&/\breceive\b/u.test(q))extra.push(/\b(?:received|arrived|delivered|receipt of)\b/u);
    if(week)extra.push(/\bweek (?:no\.? )?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b|\b(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|[0-9]+(?:st|nd|rd|th)) week\b/u);
    if(week&&/\b(?:drop|fall|fell|decline|decrease)\b/u.test(q))extra.push(/\b(?:dropped|fell|declined|decreased)\b/u);
    if(week&&/\b(?:rise|grow|increase|rose|grew)\b/u.test(q))extra.push(/\b(?:increased|grew|rose)\b/u);
    if(plannedDate)extra.push(/\b(?:original(?:ly)?|planned|proposed|intended|scheduled|initially)\b/u);
    if(deposit)extra.push(/\brefundable (?:deposit|fee|amount|sum)\b/u);
    if(quantity&&/\bwalk[- ]ins?\b/u.test(q)){
      extra.push(/\b(?:walk[- ]ins?|without (?:a |an )?(?:prior )?(?:booking|reservation|appointment))\b/u);
      if(/\breserve\b/u.test(q))extra.push(/\b(?:reserved|set aside|held back|kept|earmarked)\b/u);
    }
    if(quantity&&/\bweekday\b/u.test(q))extra.push(/\bweekdays?\b|平日|工作日/u);
    if(quantity&&/\bsurvey\b/u.test(q))extra.push(/\b(?:survey|surveyed|respondents?)\b/u);
    if(quantity&&/\bindividual visitors?\b/u.test(q))extra.push(/\b(?:unique|distinct|individual|unduplicated) visitors?\b/u);
    if(quantity&&/實名登記|实名登记/u.test(q))extra.push(/實名登記|实名登记/u);
    const service=q.match(/^(?:what|how much) (?:does|did|do) .{1,42} charge for (?:an? |the )?([a-z-]+(?: [a-z-]+){0,3})(?=[?!.]|$)/u)?.[1];
    if(service)extra.push(new RegExp('\\b'+service+'s?\\b','u'),/\b(?:charg(?:es?|ed)|costs?|fees?|price[ds]?)\b/u);
    const charge=/\b(?:total|final|installation) charge\b/u.test(q);
    const sessions=quantity&&/多少[節节場场堂](?:[週周]末)?(?:課|课|工作坊|講座|讲座)/u.test(q);
    if(location&&/最[終终]|最後確定|最后确定/u.test(q))
      extra.push(/最[終终]|最後確定|最后确定|確定[為为]|确定[为為]|\bfinal(?:ly)?\b/u);
    if(/\bhow much\b/u.test(q)&&/\b(?:coupons?|vouchers?)\b/u.test(q))
      extra.push(/\b(?:coupons?|vouchers?)\b|[優优]惠券|代金券/u);
    if(time&&/延期[後后]|延[長长][後后]|\b(?:extended|rescheduled|postponed)\b/u.test(q))
      extra.push(/延至|延期|延[長长]|\b(?:extended|rescheduled|postponed)\b/u);
    if(sessions)
      extra.push(/(?:\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[\d,]+)\s+(?:[\w-]+ ){0,2}(?:sessions?|classes|lectures?)\b|[\d一二三四五六七八九十]+\s*[節节場场堂])/u);
    if(quantity&&/多少份/u.test(q))extra.push(/[\d一二三四五六七八九十百千]\s*份/u);
    if(quantity&&/多少份.*通[過过]/u.test(q))extra.push(/份.{0,8}通[過过]/u);
    if(quantity&&/[採采]集|收集/u.test(q))extra.push(/[採采]集|收集|\bcollected\b/u);
    if(quantity&&/\bby (?:noon|midday)\b/u.test(q))extra.push(/\bby (?:noon|midday|12[:.]00)\b/u);
    if(length&&/全程/u.test(q))extra.push(/全程|[船航車车路旅]程|全段|全[部線线]|\b(?:entire|whole|total|trip duration)\b/u);
    if(quantity&&/實收|实收/u.test(q))
      extra.push(/實收|实收|入[帳账]|款[項项]到[帳账]|\b(?:cash received|receipts?)\b/u);
    // These questions can have two different answers with no digits at all.
    const named=[
      [/\b(?:who signed(?![ -]up)|which signatory|whose signature)\b|誰簽署|谁签署/u,
        /\b(?:signed|signatory|signature)\b|簽署|签署|簽字|签字/u],
      [/\b(?:who|which (?:body|committee|board))\b.*\b(?:final decision|final say)\b/u,
        /\bfinal (?:decision|authority|say)\b/u],
      [/\b(?:which|what) (?:meeting )?room\b|哪[個个間间]房[間间]/u,
        /\b(?:room|hall|auditorium|studio)\b|房[間间]|室|[禮礼]堂/u]
    ].filter(([question])=>question.test(q));
    for(const [,evidence] of named)extra.push(evidence);
    if(charge)
      extra.push(/\b(?:charges?|invoice|billed|fee|cost)\b/u);
    if(quantity&&/\breturned\b.{0,40}\b(?:survey|questionnaire|feedback form)s?\b/u.test(q))
      extra.push(/\b(?:returned|submitted|sent back|respondents to)\b.{0,40}\b(?:survey|questionnaire|feedback form)s?\b/u);
    if(quantity&&/\b(?:initial|first) shift\b/u.test(q))extra.push(/\b(?:initial|first) shift\b/u);
    const bill=/\b(?:final|total|printing|repair|rental|utility|electricity|heating|phone|hospital|medical|tax) bill\b/u.test(q);
    const refund=/\b(?:refund(?:s|ed)?|refunded amount)\b|退款/u.test(q)&&/\bhow much\b|多少(?:錢|钱|費用|费用|金額|金额|元)/u.test(q);
    const afterNotice=length&&/\bafter (?:receiving|receipt of) (?:a |an |the )?(?:[\w-]+ )?notice\b/u.test(q);
    if(bill)extra.push(/\b(?:bill|price|costs?|expenses?|expenditure|charged|paid|invoice)\b|成本|支出|費用|费用/u);
    if(refund)extra.push(/\brefund(?:s|ed)?\b|退款/u);
    if(/\b(?:which|what)\b.{0,60}\brevision\b/u.test(q))extra.push(/\brevision\b|版本|修訂|修订/u);
    if(/\b(?:demonstration|demo)\b/u.test(q))extra.push(/\b(?:demonstration|demo)\b|演示|示範|示范/u);
    if(/\breminders?\b/u.test(q))extra.push(/\breminders?\b|提醒/u);
    // Only bind a named item after a written counter, never a free-standing
    // character such as 本 in 日本. Keep the noun when word order changes.
    const item=quantity&&q.match(/多少[本套盒卷包箱冊册]([\p{Script=Han}]{2,12})[？?。]?$/u)?.[1];
    const counter=quantity&&q.match(/多少([本套盒份卷包箱冊册])(?:[？?。]|$)/u)?.[1];
    const completed=quantity&&/\bcompleted (?:[\w-]+ ){0,2}(?:bookings?|reservations?)\b/u.test(q);
    const processed=quantity&&/\brequests?\b/u.test(q)&&/\bprocess(?:ed)?\b/u.test(q);
    if(authority)extra.push(authorityAction);
    if(exclusive)extra.push(sole);
    if(quantity||time||rate||authority)for(const term of subjectCues)if(term.test(q)){
      if(term.test('inspect')&&/\bsample packs?\b/u.test(q)&&!/\binspect\w*\b/u.test(q))continue;
      extra.push(term);
    }
    // Scope qualifiers must travel with the claim across both search and review.
    const requiredTerms=[
      [/\b(?:revised|updated|corrected)\b|修訂版|修订版/u,/\b(?:revised|updated|corrected)\b|修訂版|修订版/u],
      [/停訂|停订/u,/停訂|停订|(?:paused|suspended|lapsed) (?:their )?subscriptions?/u],
      [/才能開始|才能开始/u,/開始|开始|\b(?:start|begin)\w*\b/u],
      [/(?:最遲|最迟|最晚).{0,15}(?:報到|报到)/u,shut],
      [/\b(?:sales tax|vat|tax rate)\b|稅率|税率/u,/\b(?:tax|vat)\b|稅|税/u],
      [/\bprinted (?:programmes?|programs?)\b|場刊|场刊/u,/\bprogrammes?\b|\bprograms?\b|場刊|场刊/u]
    ].filter(([term])=>term.test(q));

    // An explicit product or channel in a revenue question narrows the claim.
    // Never interpolate text from the query into a regular expression.
    const product=q.match(/\b(?:revenue|sales|income|profit|generate[ds]?) (?:from|on) (?:the )?([a-z][a-z-]{2,30})(?=\s+(?:in|for|at|during|last|this|by)\b|[.?!]|$)/u)?.[1];
    const directed=requiredForm.length>0||nonAmount||cancelledBase||calendarWeek||relation.basis||relation.payment||relation.named||!!item||!!counter||completed||processed||extra.length>0||scope.length>0||quantity||length||rate||money||benefit||trigger||asksEvent||deadline||requested.length>0||requiredTerms.length>0||format.test(q);
    function check(s,quote=false){
      // Surface the exact figure but hold the quote until the viewing
      // period, separately from the recording date, has been established.
      if(quote&&/\b(?:views|plays)\b/u.test(q)&&/\b(?:recording|video|replay)\b/u.test(q)&&
         /\b(?:in|during|on) \w+/u.test(q)){
        const requested=periods(q,true);
        const match=p=>requested.some(n=>(!n.year||n.year===p.year)&&(!n.unit||n.unit===p.unit)&&(!n.day||n.day===p.day));
        const viewing=s.replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (?:\d{4} )?(?:\w+ ){0,3}(?:recording|video|replay|workshop|webinar|seminar|conference|lecture|interview|tutorial|keynote)\b/gu,' ')
          .replace(/\b(?:released|published|recorded|uploaded|filmed|posted|held|aired|launched) (?:on |in )?[\w]+(?: \d{4})?/gu,' ');
        const measured=periods(viewing);
        if(requested.length&&(/\b(?:by|as of|through|since|until|lifetime|to date|cumulative)\b/u.test(s)||
          !measured.length||!measured.every(match)))
          return 'Check the date of the views. A recording date alone does not date its views.';
      }
      if(/\bregistration form\b.*\bopen\b/u.test(q)&&!/\bregistration form\b.*\bopen(?:ed)?\b|[報报]名表.{0,30}[開开]放/u.test(s))
        return 'Check when the registration form opened.';
      if(cashRefund&&(!/\b(?:refund(?:ed|s)? in cash|cash refunds?)\b/u.test(s)||future.test(s)||
        !metrics.analyze(s).hasAmount&&!/\d\s*(?:dollars?|euros?|pounds?)\b/u.test(s)))
        return 'Find the cash amount refunded. Store credit and numbers of returns are different measures.';
      if(quote&&!recipientCohort(q)&&/(?:分享|[傳传][給给])/u.test(q)&&/月/u.test(q)&&
         /(?:取得|[領领]取|收到).{0,40}曾.{0,20}(?:分享|[傳传][給给])/u.test(s))
        return 'Confirm when sharing occurred and include earlier recipients.';
      if(quote&&/\b(?:incorrectly|improperly) (?:fitted|installed)\b/u.test(q)&&
         /[裝装]反|反[裝装]|\b(?:reversed|backwards|upside down)\b/u.test(s)&&
         !/\bincorrectly (?:fitted|installed)\b|[安裝装]不[當当]|[裝装]錯/u.test(s))
        return 'The passage describes one defect. Check the full population or ask about that defect.';
      const singular=perItem&&s.includes('a '+perItem+' ')&&/\b(?:replacing|repairing)\b/u.test(s);
      if(perItem&&!singular&&!s.includes('per '+perItem))return 'Check the full unit of the quoted cost.';
      if(pricePer&&(!singular&&s.match(/\bper ([a-z]+)\b/u)?.[1]!==pricePer||!/\b(?:paid|cost|charged|price|fee)\b/u.test(s)||
        !metrics.analyze(s).hasAmount&&!/\d\s*(?:dollars?|euros?|pounds?)\b/u.test(s)))
        return 'Match the item and price per unit.';
      if(/\bfee waived\b/u.test(q)&&(!/\bwaiv(?:e|ed|er)\b/u.test(s)||!/\b(?:when|upon|if|provided|showed|presented)\b/u.test(s)))
        return 'Find the conditions for the waiver.';
      if(/\b(?:group|population)\b.*\bsurvey\b/u.test(q)&&!/\b(?:survey(?:ed)?|questionnaire|respondents?)\b/u.test(s))
        return 'Check who took part in the survey.';
      if(location&&/\b(?:route|queue)\b/u.test(q)&&!/\b(?:routed|sent|queue(?:d)?|assigned|directed|placed (?:on|in) (?:the|a|an))\b/u.test(s))
        return 'Check the destination and routing action.';
      if(/\b(?:cutoff|cut-off) time\b/u.test(q)&&(!calendarTime.test(s)||!/\b(?:cut[- ]?off|deadline|by|until)\b/u.test(s)))
        return 'Check the stated cutoff time.';
      if(amendDeadline&&(!editing.test(s)||!calendarTime.test(s)||!/\b(?:stopped|closed|by|until|before|deadline|cut[- ]?off)\b/u.test(s)))
        return 'Check the deadline for changes, not initial orders.';
      if(calendarWeek&&s.match(/\bweek (\d{1,2})\b/u)?.[1]!==calendarWeek)
        return 'Check the calendar week in the source.';
      if(/\bdiscounted\b/u.test(q)&&!/\b(?:discounted|marked[- ]down|reduced[- ]price)\b/u.test(s)||
         /\bfull[- ]price\b/u.test(q)&&!/\bfull[- ]price\b/u.test(s))
        return 'Match the pricing tier of the item.';
      if(asksEvent&&/\bprompt\b/u.test(q)&&(!/\bprompt\b/u.test(s)||/\bupgrade\b/u.test(q)&&!/\bupgrade\b/u.test(s)))
        return 'Check which prompt the action triggered.';
      if(confirmation&&/\bdeparture\b/u.test(q)&&!/\b(?:departure|left the|departed)\b/u.test(s))
        return 'Check the event that confirmed departure.';
      if(switchBilling){
        const monthly=/\bto (?:a )?monthly\b/u.test(q);
        const direction=monthly?/\b(?:annual|yearly)\b.{0,70}\b(?:moved|switched|changed|converted) to (?:a )?monthly\b/u:
          /\bmonthly\b.{0,70}\b(?:moved|switched|changed|converted) to (?:an? )?(?:annual|yearly)\b/u;
        if(!direction.test(s)||denied.test(s)||future.test(s)||
          /\bat expiry\b/u.test(q)&&!/\bat (?:expiry|expiration)|\bwhen .{0,32}\bexpired\b/u.test(s))
          return 'Verify the previous plan, the new billing period and when the change took effect.';
      }
      if(creditBasis&&(!/\brevenue\b/u.test(s)||!/\b(?:includ(?:es?|ed|ing)|exclud(?:es?|ed|ing)|deduct(?:ed|ing)|net of|before deduction of)\b.{0,24}\bcredits?\b/u.test(s)||future.test(s)))
        return 'Find how the reported revenue treats credits.';
      if(bay&&(!/\bbay [a-z]?\d+\b/u.test(s)||!/\b(?:reserved|assigned|allocated)\b/u.test(s)||denied.test(s)||future.test(s)||
        /\breceiving\b/u.test(q)&&!/\b(?:incoming|receiving|inbound)\b/u.test(s)||
        /\b(?:chilled|refrigerated)\b/u.test(q)&&!/\b(?:chilled|refrigerated)\b/u.test(s)))
        return 'Find the assigned bay for the requested cargo and direction.';
      if(cancelledBase&&(!/\b(?:base|denominator)\b/u.test(s)||!/\bcancelled (?:bookings?|appointments?)\b/u.test(s)||
        !/\b(?:excluded|included|counted|removed|kept)\b/u.test(s)||/\bpunctuality\b/u.test(q)&&!/\bpunctuality\b/u.test(s)))
        return 'Check how cancellations affect the denominator.';
      if(documentRefusal&&(!/\b\d[\d,]* (?:incoming |inbound )?(?:trucks?|lorries)\b/u.test(s)||
        !/\b(?:turned away|refused|rejected)\b/u.test(s)||!/\bmissing (?:paperwork|documents?|documentation)\b|\bdocuments? (?:were |was )?missing\b/u.test(s)))
        return 'Check the refusal count and stated reason.';
      if(shipmentRate){
        // A report name can mention dispatch even when the claim concerns billing.
        const claim=s.replace(/\b(?:dispatch|shipment|shipping) (?:log|report|register|dashboard|summary|ledger|record)s?\b/gu,'');
        if(!/\borders?\b/u.test(claim)||!/\b(?:shipped|dispatched|dispatch|left (?:the )?(?:depot|warehouse|facility|distribution cent(?:er|re)))\b/u.test(claim)||
          /\bsame[- ]day\b|\bday (?:they|the orders) were placed\b/u.test(q)&&!/\bsame[- ]day\b|\bday (?:they|the orders) were placed\b/u.test(claim)||
          !future.test(q)&&(future.test(claim)||denied.test(claim)))
          return 'Find the order shipment rate for the requested time window.';
      }
      if(week&&(!future.test(q)&&future.test(s)||denied.test(s)))return 'Find the observed week and keep it separate from forecasts.';
      if(plannedDate&&!periods(s).length)return 'Find the original date in the plan.';
      if(deposit&&(!metrics.analyze(s).hasAmount||denied.test(s)))return 'Check the deposit amount and whether it is refundable.';
      if(dueTotal&&!/\b(?:of (?:the )?|total (?:of )?)?[\d,]+ (?:loans?|items?|books?|rentals?) (?:were |are )?due\b/u.test(s))
        return 'Find the total due, including items already returned.';
      if(quantity&&item&&/收[到取]|回收/u.test(q)){
        const bound=Array.from(s.matchAll(number)).some(m=>s.slice(m.index+m[0].length).trimStart().startsWith(q.match(/多少(.)/u)[1]));
        if(!bound||/送[檢检]|[篩筛][選选]|[運运][費费]|[合通]格|退回/u.test(s))
          return 'Find the count received before inspection or returns.';
      }
      const issue=relation.check(s);
      if(issue)return issue;
      if(relation.payment&&!metrics.analyze(s).hasAmount)return 'Find a payment with an amount and currency.';
      if(item&&!s.includes(item)||counter&&!Array.from(s.matchAll(number)).some(m=>s.slice(m.index+m[0].length).trimStart().startsWith(counter)))
        return 'Check which item was counted and its unit.';
      if(completed&&!/\bcompleted (?:[\w-]+ ){0,2}(?:bookings?|reservations?)\b/u.test(s))
        return 'Find a count of completed bookings.';
      if(processed&&(!/\brequests?\b/u.test(s)||!/\bprocess(?:ed)?\b/u.test(s)))
        return 'Check for the processed requests, including their status.';
      for(const [term,reason] of requiredForm)if(!term.test(s))return reason;
      if(window&&!s.includes(window))return 'Check the exact collection window.';
      if(extra.some(term=>!term.test(s)))return 'Check the requested event, audience and authority against the source.';
      if(named.length&&(denied.test(s)||noGrant.test(s)||future.test(s)))
        return 'Find the confirmed name or location for the requested event.';
      if(charge&&!metrics.analyze(s).hasAmount)
        return 'Find the final charge with its currency.';
      if(authority&&(denied.test(s)||noGrant.test(s)||!grant.test(s)))return 'Find explicit permission for this action.';
      if(requiredTerms.some(([,term])=>!term.test(s)))return 'Check the requested qualifier, stage or item against the source.';
      if(costShare&&basis&&basis!==costBasis(s))return 'Check the expense base used for the percentage.';
      if(reimbursement&&(!/\breimbursed\b/u.test(s)||future.test(s)||denied.test(s)))
        return 'Look for the reimbursed share of the expense.';
      if(shareSource&&!coversCosts(s,shareSource))return 'Find the share of expenses paid by the requested funding source.';
      if(category&&!allocation(s,category))return 'Find the percentage attributed to the requested expense category.';
      if(asksEvent&&(!(confirmation?/\b(?:proof|confirmed|verified|proved|evidence)\b/u.test(s):condition.test(s)||/\btriggered\b/u.test(s))||denied.test(s)))return 'Find the event that starts the process. A date alone is insufficient.';
      if(advance&&(!/\b(?:before|ahead of|in advance)\b|前/u.test(s)||departure.test(q)&&!departure.test(s)))
        return 'Check how far in advance of the requested event the action is due.';
      if(length&&/通知[後后]/u.test(q)&&!/通知[後后]|after (?:receipt|receiving|notification)/u.test(s))
        return 'Measure the interval from notification.';
      if(quantity&&lapsed.test(q)&&returning.test(q)&&(!returning.test(s)||!lapsed.test(s)||/\bbefore (?:expiry|.*expired)\b/u.test(s)))
        return 'Check returns after expiry separately from renewals.';
      if(quantity&&/本[屆届期]/u.test(q)&&/上[屆届期]/u.test(q)&&!/(?:連續|连续)[兩两2][屆届期]|本[屆届期].*上[屆届期]|上[屆届期].*本[屆届期]/u.test(s))
        return 'Find the group that participated in both periods.';
      if(benefit){
        const tier=q.match(/\b(basic|standard|premium)\b/u)?.[0];
        const tiers=new Set(s.match(/\b(?:basic|standard|premium)\b/gu));
        const extras=s.replace(/\b(?:at |for )?no (?:extra|additional) (?:cost|charge)\b/gu,'');
        if(!inclusion.test(s)||denied.test(s)||/\b(?:extra|additional|separately)\b|另收|不含|不包括/u.test(extras)||
           tiers.size>1||(tier&&!tiers.has(tier))||(delivery.test(q)&&!delivery.test(s)))
          return 'Find what the requested fee includes, with the correct service and tier.';
      }
      if(deadline&&(!editing.test(s)||!calendarTime.test(s)||denied.test(s)||!cutoff.test(s)||
          /\b(?:starting|beginning|from|opens?|after)\s+(?:at\s+)?(?:\d|noon|midnight)|開始|开始/u.test(s)||
          (/\borders?\b|訂單|订单/u.test(q)&&!/\borders?\b|訂單|订单/u.test(s))))
        return 'Find the cut-off time for the requested change.';
      if(trigger){
        const kind=q.match(/\b([a-z]+) (?:period|window)\b/u)?.[1];
        if(!opening.test(s)||!interval.test(s)||(kind&&!s.split(/[^a-z]+/u).includes(kind))||denied.test(s))
          return 'Find what starts the requested period.';
      }
      if(quantity&&want.stage==='resume'&&hold.test(q)&&!sameReturn(q,s,periods))
        return 'Check that the returning customers previously paused.';
      if(quote && (/[?？؟]/u.test(s)||/^(?:q|question)\s*:/u.test(s)))return 'A question cannot establish a result. Ask for a direct statement.';
      if(product&&!s.split(/[^a-z-]+/u).includes(product))return 'Check the product or channel that generated the amount.';
      for(const {label,allows} of scope)if(!allows(s))return 'Find one statement with the requested '+label+'.';
      if(quote&&reason&&!/\b(?:(?:chose|selected|picked)\b.{1,65}\bfor (?:its|their|the)|because|reason|due to|caus(?:e|ed|es)|led to|driven by|attribut\w*|prompted|forced|cited|as a result|owing to|pourquoi|car|parce que)\b|\b(?:descart\w*|rechaz\w*)\b.{1,64}\bpor \p{L}+|所以|因此|由於|由于|因為|因为|導致|导致|原因/u.test(s))
        return 'A result alone cannot explain its cause. Ask for the stated reason.';
      if(quote&&keyboard&&!/\b(?:ctrl|control|shift|cmd|command|alt|option|escape|press|f\d{1,2})\b|⌘|⌥|⇧|按鍵|按键/u.test(s))
        return 'Find the actual keys or shortcut in the source.';
      if(quote&&audience&&!/\b(?:for|designed|targets?|audience|aimed|readers?|viewers?|intended)\b|受眾|受众|讀者|读者/u.test(s))
        return 'The passage needs to identify the intended audience.';
      if(quote&&rate&&/\b(?:respondents?|participants?|interviewees?)\b/u.test(q)&&/\b(?:of (?:the )?(?:addresses|emails|households|accounts|invitations))\b/u.test(s))
        return 'The denominator differs from the requested population.';
      if(language.test(q)&&!languageName.test(s))return 'Ask for an explicit language in the source.';
      for(const [re,name] of requested)if(!re.test(s))return 'Find evidence for the requested '+name+' in the same statement as the figure.';
      if((bill||refund)&&!metrics.analyze(s).hasAmount)return 'Use the amount with the relevant charge or refund.';
      if(afterNotice&&!/\b(?:after (?:receiving|receipt of)|from receipt of|of receiving) (?:a |the )?(?:[\w-]+ )?notice\b/u.test(s))
        return 'Find the interval measured from receipt of the notice.';
      if(service){
        const fee=metrics.analyze(s);
        if(!fee.hasAmount||!fee.hasCurrency||fee.negated||fee.indirect||fee.qualifier||
           /\b(?:discount|deposit|budget|estimate|waiv\w*)\b/u.test(s))
          return 'Find the price charged for this specific service.';
      }
      if(money&&(!metrics.analyze(s).hasAmount&&!metrics.dailyRent(q,s)||action.test(q)&&charges.test(s)&&!action.test(s)))
        return 'Find a direct amount with its currency. A budget does not establish the expense.';
      if(format.test(q)&&!extension.test(s))return 'Find a source that states the file format.';
      if(quote&&time&&closing.test(q)&&!shut.test(s))return 'A closing date or deadline is missing.';
      const hasTrigger=trigger&&/(?:\b(?:when|once|upon|as soon as|triggered by|after)\s+\S|當.+時|当.+时|自.+起)/u.test(s);
      if(quote && time && !length && !hasTrigger&&!periods(s).length&&!calendarTime.test(s))
        return 'The quotation needs a date or time for the requested event.';
      if(quote&&location&&!/\b(?:at|near|in|outside|inside|beside|behind|opposite|next to|from|upstairs|downstairs|north|south|east|west|location|gate|pier|entrance|reception|au|aux|chez|dans|sur|im|am|en)\b|接待[處处]|服務台|服务台|[上下中頂顶底一二三四五六七八九十\d][層层]|地點|地点|入口|大廳|大堂|正門|正门|設於|设于|位於|位于|在/u.test(s))
        return 'Ask for the place where the event happens.';
      if(quote && location && calendarTime.test(s) && !/\b(?:entrance|station|gate|hall|venue|street|road|avenue|office|pier|lobby|park|desk|outside|inside|beside)\b|地點|地点|碼頭|码头|門|门|入口|出口|車站|车站|大堂|大廳|大厅/u.test(s))
        return 'A time alone cannot establish a place. Ask for the location.';
      if(rate&&!/\b(?:one (?:half|quarter|third)|three quarters|two thirds) of\b/u.test(s)&&!/(?:\p{Nd}\s*(?:%|percent(?:age)?\b|per cent\b|pour cent\b|prozent\b)|百分之[\p{Nd}一二三四五六七八九十]|(?:^|\s)0[.,]\d+\b|\d+ (?:out of|of) \d+)/u.test(s))
        return 'The question asks for a rate. Look for a percentage or ratio for the same metric.';
      if(rate&&requestedRate&&!requestedRate.test(s))return 'Check which rate the source measures.';
      if(growth&&metrics.changeStatement(s)!==growth)
        return 'Check the metric, period and direction of the percentage change.';
      if(rate&&!hasNumber(s))return 'Find an explicit value for the rate.';
      if(length&&!explicitDuration(s))return 'Ask for a duration with a number and a unit of time.';
      if(!quantity)return '';
      if(/\bjoined\b/u.test(q)&&/\b(?:left|quit|resigned|cancelled|churned)\b/u.test(s))return 'Check whether people joined or left.';
      if(!hasNumber(s)||percent.test(s))return countReason;
      if(!want.target&&!want.plan&&!want.forecast&&!want.proposal&&!future.test(q)&&future.test(s))
        return 'A plan or estimate cannot establish the requested count. Ask for the observed value.';
      if(newGroup.test(q)&&repeat.test(s)||repeat.test(q)&&newGroup.test(s))
        return 'The quotation refers to a different customer group.';
      if(unit){
        // The final quote needs the requested population even if a matching
        // headcount was suggested during an earlier cross-language lookup.
        // Keep translated attendance suggestions available for human review.

        if(!quote&&unit===visitor&&/[\p{Nd}一二三四五六七八九十]+人.{0,6}(?:参加|參加|出席|到場|到场)/u.test(s))return '';
        const staff=unit.test('employees')&&staffCount?.(s);
        if(!staff&&!unit.test(s))return countReason;
        // Direct number to noun binding for English and Chinese. For a
        // translated clause, other languages use the vocabulary check above.
        const checkBinding=/[\p{Script=Han}]/u.test(s)||/\b(?:the|was|were|in|of|at|to|for|by|on|with|treated|worked|visited|reported|doctors?|physicians?|nurses?|customers?|buyers?|employees?|members?|stores?|patients?|visitors?|orders?|retailers?|people|learners?|mentors?|subscribers?|students?|guests?|workers?|staff|units?|tickets?)\b/u.test(s);
        // A frequency and product name can precede the counted subscriber.
        const subscription=switchBilling&&/\bsubscribers?\b/u.test(q)&&
          /\b\d[\d,]* (?:annual|yearly|monthly) (?:[a-z-]+ )?subscribers?\b/u.test(s);
        if(continued){
          const product=s.match(/\b\d[\d,]* (?:existing )?([a-z-]+) subscribers? (?:renewed|continued)\b/u);
          if(!product||product[1]!==continued)return countReason;
        }else if(!staff&&checkBinding&&!subscription&&!counted(s,unit,q))return countReason;
      }
      return '';
    }
    return {seats:relation.seats,decision:relation.decision,active:directed||language.test(q)||cashRefund||!!pricePer||amendDeadline,week,documentRefusal,nonAmount,dueTotal,check,time,rate,cashRefund,authority,basis:relation.basis||cancelledBase,named:relation.named||relation.basis||named.length>0,costShare};
  }
  // Flag differences for review. Never convert units, add amounts or
  // arbitrarily pick a source. Keep scale and sign attached to the number.
  const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  function signature(text,metrics){
    const s=text.replace(/\b(\d{1,3}(?:,\d{3})+)(?=$|[^\d,]|,(?!\d))/gu,m=>m.replaceAll(',',''));
    const values=[];
    for(const m of s.matchAll(number)){
      const token=m[0],digit=words.indexOf(token);
      const tail=s.slice(m.index+token.length,m.index+token.length+28);
      const magnitude=tail.match(/^\s*(billion|million|thousand|hundred|bn|mn|k|m|b)\b|^\s*([萬万億元亿千百])/u);
      const time=tail.match(/^\s*[-–]?\s*(second|minute|hour|day|week|month|year)s?\b|^\s*(分鐘|分钟|小時|小时|天|週|周|個月|个月)/u);
      const sign=/[-−]\s*(?:[a-z]{3}|[$£€¥])?\s*$/u.test(s.slice(0,m.index))?'-':'';
      values.push([sign+(digit>=0?digit:token),magnitude?.[1]||magnitude?.[2]||'',time?.[1]||time?.[2]||'']);
    }
    if(!values.length)return '';
    const amount=metrics.analyze(s);
    return JSON.stringify([values,amount.currency||s.match(/[$£€¥]/u)?.[0]||'',percent.test(s)]);
  }
  function recipientCohort(q){
    // The month qualifies receipt only. A second time window must remain explicit.
    return /月(?:份)?(?:取得|[領领]取|收到)[^月。！？]{0,20}(?:中|當中|当中)[^月。！？]{0,18}曾[^月。！？]{0,16}(?:分享|[傳传][給给])/u.test(q)&&
      (q.match(/月/gu)||[]).length===1&&!/當月|当月|同月|期[間间]|之前|之後|之后/u.test(q);
  }
  const api={compile,signature,authorityAction,recipientCohort};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.ToneAnswers=api;
})();
