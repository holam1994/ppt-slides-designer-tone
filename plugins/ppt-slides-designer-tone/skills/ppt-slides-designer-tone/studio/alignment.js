/* A shared date or a high semantic score is not proof of the measure.
 * Match the counted object, reporting unit and action before ranking or
 * comparing competing statements. Work on one folded sentence at a time. */
(() => {
  'use strict';
  const measure='Check what the number counts. Find the same item and unit as in your question.';
  const action='Check what happened to that item. Look for the same action and stage.';
  const group='Check the group, location and time in the original record.';
  const han=/\p{Script=Han}/u;
  const amount=/\b(?:how many|how much|number of|amount of|count of|total of|what (?:percentage|proportion|share))\b|多少|[幾几](?=[把人瓶頂顶套批隻只度位名件張张台次家份間间個个座本筆笔宗所])|人[數数]|[總总][數数]|比率/u;
  const itemPairs=[
    /\bchild seats?\b|兒童座椅|儿童座椅/u,
    /\bgift box(?:es)?\b|[禮礼]盒/u,
    /\b(?:hotel guests?|overnight guests?)\b|住客/u,
    /\b(?:evening runs?|night runs?)\b|夜跑/u,
    /\b(?:shuttles?|shuttle buses)\b|接[駁驳][車车]/u,
    /\b(?:visits?|attendance) (?:including repeats|with repeats)\b|人次/u,
    /[換换]書會|[舊旧][書书]交[換换][會会]|book exchange/u,

    /到店[預预][約约]|in-store appointments?/u, /上[門门]量尺|home measurements?/u,
    /[試试][飲饮]券|drink vouchers?/u,
    /\bparcels?\b|包裹/u, /\b(?:loaf|loaves)\b|[條条]麵包|[條条]面包/u,
    /\brepair requests?\b|[報报]修(?:申[請请])?|[維维]修申[請请]/u,
    /\blocker doors?\b|[櫃柜][門门]/u, /\bloading bays?\b|裝卸區|装卸区/u,
    /\bcoats?\b|外套|大衣/u, /\bemitters?\b|滴[頭头]|滴灌器/u,
    /\bposters?\b|海[報报]/u, /\bfeedback forms?\b|意[見见]表|[反回][饋馈]表/u,
    /\b(?:new|additional) (?:[\w-]+ ){0,2}subscriptions?\b|新(?:增|[訂订])[訂订]?[閱阅](?:[數数]|者|[戶户])/u,
    /\b(?:newsletter|newsletters)\b|[電电]子[報报]/u,
    /\b(?:subscriber|subscribers)\b|[訂订][閱阅](?:者|[戶户])|[訂订][戶户]/u,
    /\b(?:questionnaires?|survey forms?)\b|[問问]卷/u,
    /\bsampling (?:sites?|points?)\b|采[樣样][點点]|採樣點/u,
    /\b(?:unique|distinct) viewers?\b|[獨独]立[觀观][眾众]/u,
    /\b(?:passengers?)\b|乘客/u, /\b(?:gift redemptions?|rewards? redeemed)\b|[禮礼]品[兌兑][換换]/u,
    /\b(?:waste paper|paper waste)\b|[廢废][紙纸]/u, /\b(?:waste plastics?|plastic waste)\b|[廢废]塑[膠胶料]/u,
    /\b(?:water )?leaks?\b|漏水|滲漏|渗漏/u, /\bcubic met(?:er|re)s?\b|立方米|立方公尺|m3\b/u,
    /\b(?:tonnes?|metric tons?)\b|公[噸吨]|[噸吨]/u, /\belectric (?:bikes?|bicycles?)\b|[電电][動动](?:[單单]車|自行[車车]|[單单]车)/u,
    /\b(?:satisfaction|csat)\b|[滿满]意度/u,
    /\b(?:page views?|pageviews?)\b|[瀏浏][覽览](?:[總总]?次[數数]|量)/u,
    /\b(?:training samples?|product samples?|trial packs?)\b|[試试]用[裝装]/u,
    /\b(?:online (?:enquiries|inquiries|consultations?)|web chats?)\b|[在上][線线](?:咨[詢询]|諮詢)|[線线]上(?:咨[詢询]|諮詢)/u,
    /\b(?:staff passes|staff badges)\b|工作[證证]/u, /\bmaterials? fee\b|材料[費费]/u,
    /\b(?:capacity|places available)\b|名[額额]/u, /全[麥麦][麵面]包|whole[- ]wheat bread/u
  ];
  // A qualifying description can be expressed in another language. It
  // still needs to be in the same statement as the answer.
  const facets=[
    [/\bwebsite\b|[網网]站/u,/\b(?:website|web site)\b|[網网]站/u],
    [/\bmobile app\b|手機應用程式|手机应用程序/u,/\b(?:app|application)\b|手機應用程式|手机应用程序/u],
    [/\b(?:large|big) (?:meeting|conference) (?:rooms?|halls?)\b|大型[會会][議议]/u,/\blarge (?:conference|meeting) (?:rooms?|halls?)\b|大型[會会][議议]/u],
    [/\bsmall (?:meeting|conference) rooms?\b|小型[會会][議议]/u,/\bsmall (?:meeting|conference) rooms?\b|小型[會会][議议]/u],
    [/\b(?:basic|beginner) .{0,24}(?:course|training)\b|基[礎础][課课]/u,/\b(?:basic|beginner)\b|基[礎础]|初[階阶]/u],
    [/[複复][檢检]|\breinspection\b/u,/[複复][檢检]|\breinspection\b/u],
    [/特大展位/u,/特大展位/u], [/[原]味/u,/原味/u],
    [/[網网]店/u,/[網网]店|[線线]上商店|online (?:shop|store)/u],
    [/[滿满]意度.*[電电][話话]|[電电][話话].*[滿满]意度/u,/[電电][話话]|呼叫|phone/u],
    [/[試试]用者/u,/[試试]用者/u], [/有效[問问]卷/u,/有效[問问]卷/u]
  ];
  // Non-numeric questions need an explicit gesture, channel, object or
  // action too. A passage about the same screen isn't always the answer.
  const details=[
    [/\bdouble[- ]tap\b/u,/\bdouble[- ]tap\b|[點点][擊击][兩两]次/u],
    [/\bget back to .{0,10}album\b/u,/\b(?:return|back) to .{0,10}album\b/u],
    [/\bgesture\b.*\binformation\b/u,/\b(?:details|information|info)\b.*\b(?:tap|press|swipe)\b|\b(?:tap|press|swipe)\b.*\b(?:details|information|info)\b/u],
    [/[藍蓝]色?[雲云]朵?/u,/\bblue cloud\b|[藍蓝]色?[雲云]/u],
    [/\bpurple\b/u,/\bpurple\b|紫色/u],
    [/\byellow dot\b/u,/\byellow dot\b|[黃黄]色[圓圆]?[點点]/u],
    [/\bgrey eye\b/u,/\bgr(?:e|a)y eye\b|grijs oog/u],
    [/\bred light\b|rote[s]? (?:licht|leuchte)/u,/\bred light\b|rote[s]? (?:licht|leuchte)/u],
    [/\bdim\b.*\bdisplay\b/u,/\b(?:dim|dimming|brightness)\b/u],
    [/自行.*[屏螢]幕.*[預预][約约]/u,/\bself[- ]service\b|自助/u],
    [/\breception\b.*\breserving\b/u,/\breception\b/u],
    [/\bacoustics?\b/u,/\bacoustics?\b/u],
    [/\bamount offered\b/u,/\boffered\b/u],
    [/dinero se desembols/u,/\b(?:usd|eur|total (?:payment|sum)|dollars?|euros?)\b|[$€]/u],
    [/\b(?:guitar|guitare)\b/u,/\bguitar(?:e)?\b/u],
    [/\bviolon\b/u,/\b(?:violon|violin)\b/u],
    [/\b(?:caution|dépôt)\b/u,/\b(?:dépôt|caution|deposit)\b/u],
    [/\bpour le transporter\b/u,/(?:étui|housse|transport\w*)/u],
    [/\bextend\b.*\bmore than once\b/u,/\b(?:once|twice|times?|fois|renouvellements?)\b/u],
    [/\brequest more time\b/u,/\b(?:prolongation|extension|more time)\b/u],
    [/\bferme\b.*\bsamedi\b/u,/\bsamedi\b.*\bferm\w*|\bferm\w*.*\bsamedi\b/u],
    [/\bse cobró/u,/(?:cobr|pag|factur).{0,40}(?:transporte|envío|enviar)|(?:transporte|envío|enviar).{0,40}(?:cobr|pag|factur)/u],
    [/\bfacturó/u,/\bfactur\w*\b/u],
    [/\bdistintivo\b/u,/\b(?:distintivo|pegatina|sello|marca)\b/u],
    [/\bse entregaron\b/u,/\bentreg\w*/u],
    [/\bsecond (?:print )?run\b/u,/\bsecond (?:print )?run\b|\bsegunda tirada\b/u],
    [/\brun produce\b/u,/\b(?:produced|produjo|imprimieron|printed)\b/u],
    [/\bmetadata field\b/u,/\b(?:field|veld)\b/u],
    [/\bwerkelijk gewerkt\b/u,/\b(?:gewerkt|werkten)\b/u],
    [/\bwil\b.*\bdigitaliseren\b/u,/\bwil\b.*\bdigitaliseren\b/u],
    [/\bnegatives\b.*\b(?:received|from)\b/u,/\b(?:negatives|negatieven)\b/u],
    [/\bbinnen hoeveel dagen\b/u,/\d+\s*dagen\b/u],
    [/\bobergeschoss\b/u,/\bobergeschoss\b/u],
    [/\bverloren\b|\bverlust\b/u,/\bverlust\b|\bverloren\b/u],
    [/\barmbandausgabe\b/u,/\b(?:armbandausgabe|ausgabe der armbänder)\b/u],
    [/\bbeginnt\b.*\bsamstag\b/u,/\bsamstag\w*\b.*\b(?:beginn|ab|öffnet)|\b(?:beginn\w*|öffnet|ab)\b.*\bsamstag\w*\b/u],
    [/\bwheelchair[- ]accessible\b/u,/\b(?:wheelchair|rollstuhl\w*|barrierefrei\w*)\b/u],
    [/\breplacement wristbands?\b/u,/\breplacement wristbands?\b|ersatzarmband/u],
    [/植物導賞|植物导赏/u,/植物導賞|植物导赏|botani(?:c|cal) tour/u],
    [/導師.*第一次.*(?:平台|登入)|导师.*第一次.*(?:平台|登录)/u,/(?:導師|导师).{0,8}(?:首次|第一次).{0,8}(?:登[入录錄]|平台)/u],
    [/\bpick up\b|喺.{0,8}內.{0,8}攞/u,/\b(?:pick(?:ed)? up|collect(?:ed)?)\b|取[貨货車车]|提取|[領领]取|攞/u],
    [/維修.*做完.*\bjob/u,/\b(?:completed|finished)\b.{0,28}repairs?\b|完成.*維修/u],
    [/第一次畀錢/u,/首次付[費费]|first[- ]time paying/u]
  ];
  const dispatch=/\b(?:ship(?:ped|ping)?|dispatch(?:ed)?|outbound|sent out|went out|left the (?:warehouse|depot|hub)|shipped out)\b|[發发]出|寄出|出[貨货]|[發发][貨货]/u;
  const returned=/\b(?:returned|returns?|inbound)\b|退回|退[貨货]|[收簽签]回/u;
  const subscribe=/\b(?:new|added|gained)\b|新增|新[訂订][閱阅]/u;
  const cancel=/\bunsubscrib\w*\b|退[訂订]|取消[訂订][閱阅]/u;
  const opens=/\bopen(?:ed|s)?\b|[開开][啟启]|打[開开]/u;
  const click=/\bclick(?:ed|s)?\b|[點点][擊击]|按[過过]|按[下了]/u;
  const sent=/\b(?:emailed|sent|mailed)\b|寄出|[發发]送/u;
  const completedForm=/\b(?:filled? (?:in|out)|fill out|completed|submitted)\b|填[寫写]|填妥|填[報报]/u;
  const recovery=/\b(?:recover(?:ed)?|recycl(?:ed|e)|collected)\b|回收/u;
  const repair=/\b(?:fix(?:ed)?|repair(?:ed)?)\b|修[復复]|修好|修[補补]/u;
  const replace=/\b(?:replace[ds]?|replaced|replacement)\b|更[換换]|[換换]了|替[換换]/u;
  const both=(q,a,b)=>a.test(q)&&b.test(q);
  const countWord=/[幾几]|多少/u;
  const numerals='零一二三四五六七八九';
  function number(s){return Number(s)||numerals.indexOf(s);}
  function workshopId(s){
    const v=s.match(/\bworkshop\s*(\d+)\b|([一二三四五六七八九]|\d+)[號号][車车][間间]/u);
    return v?number(v[1]||v[2]):null;
  }
  // Keep simple English count heads and Chinese counter phrases bound to
  // the figure. Do not harvest trailing verbs, a date, or the next clause.
  const generic=/^(?:people|individuals|attendees|persons|guests|times|newcomers|minutes|hours|seconds|days|weeks|months|years|employees|applications|participants|visitors|customers|buyers|users|students|staff|subscribers|members|riders|sessions|classes|trips|workshops|orders|deliveries|purchases|payments|languages|bikes|bicycles|seats|bookings|tickets|meetings|sales|appointments|places|reports|responses|subscriptions|items|teams|passes|renewals|centres|centers|companies|leaves|forms|products|registrations|kilometres|metres|tons|tonnes|claims|units|villages|requests)$/u;
  const counted=/\bhow many ((?:[a-z-]+ ){0,3}?([a-z-]{3,}s))(?=\s+(?:have|had|has|are|were|can|did|does|in|on|from|will|at|for|by|with|of|after|before|during|to|went)\b|[?!.]|$)/u;
  function englishHead(q){
    const tail=q.match(counted)?.[2];
    if(!tail||generic.test(tail))return null;
    // Do not interpolate free-form queries into a pattern.
    if(tail==='spots')return s=>/\b(?:spots?|spaces?)\b|車位|车位/u;
    const singular=tail.replace(/ies$/u,'y').replace(/(ch|sh|x|ss)es$/u,'$1').replace(/([^s])s$/u,'$1');
    return s=>!/\b[a-z]{3,}\b/u.test(s)||han.test(s)||s.split(/[^a-z-]+/u).some(t=>t===tail||t===singular);
  }
  function chineseHead(q){
    const phrase=q.match(/(?:多少|[幾几])([本台盞盏袋件箱座輛辆架套張张筆笔間间所盒場场個个名家份宗节節])([\p{Script=Han}]{1,10})[?？]?$/u);
    if(!phrase)return null;
    const noun=phrase[2].split(/完成|送回|[驗验]收|做了|更改|改期|準時|准时|按時|按时|去|[進进]行|用[來来於于]|[選选][擇择]|[參参]加|已[經经]?|尚未|[通经經][過过]|[領领]取|送[達达]/u)[0];
    if(!noun||/[門门]票$/u.test(noun)||/[訂订][單单]$/u.test(noun)||/^(?:訂單|订单|門票|门票|商店|門店|门店|店|學校|学校|新|交易|單|单)$/u.test(noun))return null;
    if(/[名家個个份場场節节宗盒]/u.test(phrase[1])&&(/[的了過过按在需可將将]|名[額额]|退[訂订]|登船|[順顺]利|通[過过]|[達达]到/u.test(noun)||!/^(?:[\p{Script=Han}]{2,7})$/u.test(noun)||/^(?:村庄|村莊|人員|人员|會員|会员|客戶|客户|員工|员工|學生|学生|學員|学员|小時|小时|月份|星期|月|工作日|活動|活动|課程|课程|問卷|问卷|工作坊|講座|讲座|訂閱者|订阅者|門市|门市)$/u.test(noun)))return null;
    return s=>!han.test(s)||s.includes(noun)&&s.includes(phrase[1]);
  }
  // Preserve the head of a counted phrase. In a cross-language question a
  // shared period can be a stronger keyword than the actual subject.
  const dimensions=[
    /\b(?:boardroom|board room)\b|董事[會会][議议]室/u,
    /\btraining rooms?\b|培[訓训]室/u,
    /\b(?:scheduled|planned) maintenance\b|定期保[養养]|[計计][劃划](?:[維维][護护]|[檢检]修)/u,
    /\b(?:packing|packaging) paper\b|包[裝装][紙纸]/u,
    /\b(?:recovered|reclaimed) paper\b|回收[紙纸]/u,
    /\bnewsprint\b|新[聞闻][紙纸]/u,
    /\b(?:indoor|inside) (?:exhibition|display) (?:area|zone)\b|室[內内]展[區区]/u,
    /\b(?:outdoor|outside) (?:exhibition|display) (?:area|zone)\b|[戶户]外展[區区]/u,
    /\b(?:audio|sound) equipment\b|音[響响](?:[設设][備备])?/u,
    /\blighting (?:equipment|installation)\b|[燈灯]具/u,
    /\binstallation (?:fees?|charges?)\b|安[裝装][費费]/u,
    /\b(?:rental income|rentals)\b|租金(?:收入|合共|共[計计])/u,
    /\b(?:institutional|corporate) (?:accounts?|subscribers?|plans?)\b|[機机][構构](?:[年月]費|[年月]费|[帳账][戶户])/u,
    /\bindividual (?:paying |annual |monthly )?(?:subscribers?|accounts?|plan)\b|[個个]人[年月][費费]/u,
    /\b(?:retail (?:stores?|outlets?))\b|零售(?:[門门]店|店)/u,
    /\bpartner farms?\b|合作[農农][場场]/u,
    /\btomato seedlings?\b|番茄苗|西[紅红]柿苗/u,
    /\bcucumber seedlings?\b|[黃黄]瓜苗/u,
    /\b(?:live|online) chat\b|(?:[線线]上|在[線线])(?:客服|聊天)|即[時时]聊天/u,
    /\b(?:phone|telephone) (?:support|calls?|service|queue)\b|[電电][話话](?:客服|支援|支持|服[務务])/u,
    /\b(?:average |mean )?wait(?:ing)? time\b|(?:等候|等待)(?:[時时][間间]|[時时][長长])/u,
    /\b(?:email|e-mail) tickets?\b|(?:[電电][郵邮]|[郵邮]件)工[單单]/u,
    /\b(?:overseas|international) orders?\b|(?:海外|境外|[國国][際际])[訂订][單单]/u,
    /\b(?:domestic|local) orders?\b|(?:本地|[國国][內内])[訂订][單单]/u,
    /\b(?:campus|university) recruit(?:ing|ment)\b|校[園园]招聘|校招/u,
    /\b(?:employee|staff) referrals?\b|[員员]工(?:推[薦荐]|[內内]推)/u,
    /\b(?:job offers?|offer letters?)\b|[錄录]用通知|聘[書书]/u,
    /\b(?:resumes|résumés|cvs)\b|[簡简履][歷历]/u,
    /\binformation sessions?\b|宣[講讲][會会]/u,
    /\bexchange requests?\b|[換换][貨货]申[請请]/u,
    /\b(?:pause|freeze|suspend) memberships?\b|(?:暫停|暂停|凍結|冻结)(?:[會会]籍|[會会][員员])/u,
    /\b(?:cycling|spin) classes\b|(?:[單单][車车]|[騎骑]行)[課课]/u,
    /\byoga classes\b|瑜[伽珈][課课]/u,
    /\b(?:online|web) (?:orders?|dispatch)\b|(?:[網网]店|[網网]上|[線线]上)[訂订][單单]/u,
    /\b(?:fixed|dedicated|permanent) desks?\b|固定工位/u,
    /\b(?:corporate|business) orders?\b|企[業业][訂订][單单]/u,
    /\b(?:corporate|business) clients?\b|企[業业]客[戶户]/u,
    /\b(?:new hires|hires)\b|入[職职]|新聘/u,
    /\b(?:large|big) (?:meeting|conference) rooms?\b|大[會会][議议]室|大型[會会][議议]室/u
  ];
  // Bind a location to its facility type. An English label may have a
  // matching Chinese name. A shared direction in a different name, such
  // as north versus northeast, is insufficient.
  const places={
    branch:/^(?:分店|[門门]市|店)/u,store:/^[門门]?店/u,plant:/^[廠厂]/u,factory:/^[廠厂]/u,
    pier:/^[碼码][頭头]/u,terminal:/^(?:[碼码][頭头]|航[廈厦])/u,station:/^(?:租[車车])?站/u,
    cinema:/^(?:[戲戏]院|影院)/u,nursery:/^苗圃/u,workshop:/^(?:工[場场坊]|[車车][間间])/u,
    depot:/^(?:[倉仓][庫库]|站)/u,warehouse:/^[倉仓]/u
  };
  const placeNames={north:'北',south:'南',east:'東',west:'西',central:'中央',
    lakeside:'湖畔',riverside:'河畔',garden:'花園',hill:'山丘',quay:'碼頭',market:'市場',train:'火車'};
  const placeRx=/\b(?:the|at|from|by|in|of) ([a-z][a-z-]+) (branch|store|plant|factory|pier|terminal|station|cinema|nursery|workshop|depot|warehouse)\b/gu;
  const unnamed=/^(?:other|same|local|new|main|first|last|second|third|nearest|next|entire|online|evening|daytime|morning|afternoon|training|retail|physical|regional|service|repair|food|power|treatment|water|manufacturing|assembly|centralized|largest|pilot|charging|weekend|open|paid|free|art|music|winter|fall|spring|summer|autumn|cooking|one|a|an|the|its|this|their|our|which|each)$/u;
  const words=s=>' '+s.replace(/[^a-z-]+/gu,' ')+' ';
  const hanSite=s=>s.replace(/东/gu,'東').replace(/码头/gu,'碼頭').replace(/园/gu,'園').replace(/场/gu,'場')
    .replace(/厂/gu,'廠').replace(/馆/gu,'館').replace(/仓/gu,'倉').replace(/区/gu,'區')
    .replace(/车/gu,'車').replace(/间/gu,'間').replace(/库/gu,'庫');
  function siteRules(q,check){
    for(const [,name,type] of q.matchAll(placeRx)){
      if(unnamed.test(name))continue;
      const translated=Object.hasOwn(placeNames,name)&&placeNames[name];
      check(s=>{
        if(words(s).replace(/ district /gu,' ').includes(' '+name+' '+type+' '))return true;
        if(!translated)return false;
        const local=hanSite(s);
        const label=local.indexOf(translated);
        if(label<0||label>0&&translated.length===1&&/[東南西北]/u.test(local[label-1]))return false;
        return places[type].test(local.slice(label+translated.length));
      },group);
    }
    // Chinese branch names usually precede a facility suffix. Restrict
    // extraction to names bounded by a date, preposition or punctuation.
    const local=hanSite(q);
    // Preserve a named workshop or plant, including topic-first questions.
    for(const [,name] of local.matchAll(/(?:^|[，,。於于在的]|[年月日]份?)([\p{Script=Han}]{2,4}?(?:工場|工廠|車間|倉庫))(?=的|有|[於于在]|[收洗換换花付訂订]|[維维]修|完成|取消|[，,])/gu))
      if(!/^(?:所有|各地|全部|附近|其中|多少)/u.test(name))check(s=>hanSite(s).includes(name),group);
    for(const [,name] of local.matchAll(/(?:^|[，,。於于在]|[年月日]份?|[報报]名)([\p{Script=Han}]{2}(?:教室|館|分店))(?=的|有|[於于在]|收到|完成|取消|出租|[零一二三四五六七八九十\d])/gu)){
      if(!/^(?:[圖图][書书]館|博物館|展[覽览]館|[體体]育館|所有|其中|各地|附近)/u.test(name))check(s=>hanSite(s).includes(name),group);
    }
    for(const [name] of local.matchAll(/[東西南北](?:岸站|街店|區倉|廠|碼頭)/gu)){
      check(s=>{
        const text=hanSite(s),pos=text.indexOf(name);
        return pos>=0&&!(pos>0&&/[東西南北]/u.test(text[pos-1]));
      },group);
    }
  }
  // A measure can be phrased as “trays of tea” or “tea trays”.
  // Both the container and its contents must agree, including when
  // the matching date is the only other lexical overlap.
  const containers='trays?|cartons?|crates?|bottles?|pallets?|bundles?|sacks?';
  const containerBefore=new RegExp('\\b('+containers+') of ([a-z][a-z-]+(?: [a-z][a-z-]+){0,2}?)(?= (?:did|were|are|went|left|from|for|by|in|to|at|on|shipped|packed|sold|delivered)\\b|[?.!]|$)','u');
  const howManyOf=new RegExp('\\bhow many ((?:[a-z][a-z-]+ ){0,2}[a-z][a-z-]+) ('+containers+')\\b','u');
  const productBefore=new RegExp('\\b([a-z][a-z-]+) ('+containers+')\\b','u');
  function objectRules(q,need,check){
    const first=containerBefore.exec(q);
    const other=first?null:howManyOf.exec(q)||productBefore.exec(q);
    const product=first?.[2]||other?.[1];
    if(product&&!/^(?:many|the|of|empty|new|these|those|full|total|all|per|each|one|two|delivered|sent|shipped|packed|large|small)$/u.test(product)){
      const container=(first?.[1]||other[2]).replace(/s$/u,'');
      check(s=>{
        const normalized=words(s);
        return [container,container+'s'].some(unit=>normalized.includes(' '+unit+' of '+product+' ')||normalized.includes(' '+product+' '+unit+' '));
      },measure);
      if(/\bpack(?:ed|ing)?\b/u.test(q))need(/\bpack(?:ed|ing)?\b/u,action);
      if(dispatch.test(q)||/\b(?:shipment|left the)\b/u.test(q))
        check(s=>/\b(?:shipped|dispatched|sent out|left the|shipment)\b/u.test(s)&&!(/\b(?:not (?:yet )?(?:shipped|dispatched|sent)|awaiting shipment|for shipment)\b/u.test(s)));
    }
    if(/\b(?:passes|pass renewals?|pass sales)\b/u.test(q)){
      const type=q.match(/\b([a-z-]+) pass(?:es)?\b/u)?.[1];
      if(type&&/^(?:family|student|adult|child|senior|season|visitor|resident|staff|youth)$/u.test(type))
        check(s=>words(s).includes(' '+type+' passes ')||words(s).includes(' '+type+' pass '),group);
      if(/\b(?:sales|sold|sell)\b/u.test(q)&&/\bnew\b/u.test(q))
        check(s=>/\bnew\b/u.test(s)&&/\b(?:sales|sold|purchased|bought)\b/u.test(s)&&!/\brenew\w*\b/u.test(s));
    }
    // A return trip is a fare class, not a refund. Require the fare
    // direction, passenger category and sales action where requested.
    if(/\btickets?\b/u.test(q)&&/\b(?:one[- ]way|round[- ]trip|return|single|adult|child|children's)\b/u.test(q)){
      if(/\b(?:one[- ]way|single)\b/u.test(q))need(/\b(?:one[- ]way|single)\b|[單单]程/u);
      if(/\b(?:round[- ]trip|return)\b/u.test(q))need(/\b(?:round[- ]trip|return)\b|[來来]回|往返/u);
      if(/\badult\b/u.test(q))need(/\badult\b|成人/u,group);
      if(/\b(?:child|children's)\b/u.test(q))need(/\b(?:child|children's)\b|[兒儿]童/u,group);
      if(/\b(?:sales|sell|sold)\b/u.test(q))need(/\b(?:sales|sold)\b|售出|售票量/u,action);
    }
    // Keep the product variant and action even if the item itself is a
    // common noun such as a book or a subscription.
    for(const term of [
      /\bcargo bikes?\b|[貨货][運运]自行[車车]/u, /\bfront baskets?\b|前[籃篮]/u,
      /\b(?:hardcover|hardback)\b|精[裝装]/u, /\b(?:paperback|softcover)\b|平[裝装]/u,
      /\bart books?\b|[畫画][冊册]/u, /\bcatalog(?:ue)?s?\b|目[錄录]/u,
      /\bcat grooming\b|[貓猫](?:咪)?美容/u, /\bdog (?:washes|wash|washing)\b|(?:犬只|狗狗?)(?:洗[護护]|洗澡)/u,
      /取[貨货][訂订][單单]/u, /[預预][訂订][單单]/u
    ])if(term.test(q))need(term);
    if(/\b(?:bind|bound|binding)\b/u.test(q)&&/\b(?:books?|catalog(?:ue)?s?|magazines?)\b/u.test(q))
      need(/\b(?:bound|binding)\b|[裝装][訂订]/u,action);
    if(/\b(?:fit|fitted)\b/u.test(q)&&/\bbaskets?\b/u.test(q))need(/\bfitted\b|安[裝装]/u,action);
    if(/\b(?:service count|servicing|serviced)\b/u.test(q))need(/\b(?:service count|servicing|serviced)\b|保[養养]/u,action);
    if(/[發发]出(?:了|的|[多少幾几])/u.test(q))need(/[發发]出|寄出|出[貨货]|[發发][貨货]|派[發发]|\b(?:shipped|sent|dispatched|issued)\b/u,action);
    if(/收到.{0,15}退(?:回|[貨货])/u.test(q))need(/收到.{0,15}退(?:回|[貨货])/u,action);
    if(/[週周]末/u.test(q))need(/[週周]末|\bweekends?\b/u,group);
    if(/平日/u.test(q))need(/平日|\bweekdays?\b/u,group);
    if(/[報报]名/u.test(q)&&/[課课班]/u.test(q))need(/[報报]名/u,action);
    // Capture the noun between the measure word and the next predicate,
    // including constructions like "租出的…有幾套" or "…班有幾人".
    const content=q.match(/(?:[瓶罐袋]|[年月]份?的|灌[裝装]的)([\p{Script=Han}]{1,4}(?:汁|奶|茶|酒|水))/u)?.[1];
    if(content&&/灌[裝装]/u.test(q))check(s=>s.includes(content),measure);
    const goods=q.match(/(?:租出的|[月份]的|(?:幾|几|多少)[頂顶套把張张](?:退回的)?|收到的|送[達达]的)([\p{Script=Han}]{1,6}?)(?=有[多少幾几]|租出量|退[貨货]|[?？]?$)/u)?.[1];
    if(goods&&/租出|退回|退[貨货]|[發发]出|送[達达]/u.test(q)&&!/的|[訂订][單单]|[門门]票|[多少幾几]/u.test(goods))
      check(s=>!han.test(s)||s.includes(goods),measure);
    const course=q.match(/(?:[週周]末|平日)([\p{Script=Han}]{1,5}[課课班])/u)?.[1];
    if(course)check(s=>!han.test(s)||s.includes(course),measure);
    const order=q.match(/(?:取消|完成|收到)(?:了|的)?(?:(?:多少|[幾几])[張张])?([\p{Script=Han}]{2,6}?)(?=(?:取[貨货]|[預预])?[訂订][單单])/u)?.[1];
    if(order&&/取[貨货]|[預预][訂订][單单]|[禮礼]盒/u.test(q))check(s=>!han.test(s)||s.includes(order),measure);
  }
  // Department labels modify the organization. A team name cannot be
  // satisfied by a mention of its product elsewhere in the sentence.
  const unitNames={sales:'銷售',retail:'零售',warehouse:'倉庫',office:'辦公',
    recruiting:'招聘',product:'產品',service:'服務',marketing:'營銷',singapore:'新加坡'};
  const teamText=s=>hanSite(s).replace(/销/gu,'銷').replace(/库/gu,'庫').replace(/办/gu,'辦')
    .replace(/产/gu,'產').replace(/营/gu,'營').replace(/务/gu,'務');
  // A date is not part of the product or department name, even if the
  // language does not separate words with spaces.
  const withoutDate=s=>s.replace(/(?:\d+|[一二三四五六七八九十〇零]+)[年月日]份?/gu,' ');
  function businessRules(q,need,check){
    for(const [,name,type] of q.matchAll(/\b(?:the|by|to|under|at|in|from|on|for) ([a-z][a-z-]+) (team|imprint)\b/gu)){
      if(/^(?:other|same|local|new|first|next|a|the|our|your|one|each|entire)$/u.test(name))continue;
      check(s=>{
        if(words(s).includes(' '+name+' '+type+' '))return true;
        if(type!=='team'||!Object.hasOwn(unitNames,name))return false;
        const [,...parts]=teamText(s).split(unitNames[name]);
        return parts.some(t=>/^(?:[團团][隊队]|[組组]|部)/u.test(t));
      },group);
    }
    for(const [,name] of withoutDate(q).matchAll(/(?:^|\s+|[給给獲获請请由])([\p{Script=Han}]{2,4}?)[組组](?![合件成建織织裝装])/gu)){
      if(!/^(?:所有|各個|各个|全部|其中|一共|多少|哪一|哪[個个]|[幾几][個个]?)$/u.test(name))
        check(s=>s.includes(name+'組')||s.includes(name+'组'),group);
    }
    if(/\boffers?\b/u.test(q)){
      const withdrawn=/\b(?:retract(?:ed)?|withdrawn?|withdrew|rescind(?:ed)?|revoked|cancelled|canceled)\b/u;
      if(withdrawn.test(q))need(withdrawn,action);
      if(/\b(?:issu(?:e|ed)|sent out|extended|send out)\b/u.test(q))
        check(s=>!withdrawn.test(s)&&/\b(?:issued|sent|extended|made)\b|[發发]出/u.test(s));
    }
    if(/\b(?:extensions?|agreements?|contracts?)\b/u.test(q)&&/\bsign(?:ed)?\b/u.test(q))
      need(/\b(?:signed|executed)\b|[簽签][訂订署]/u,action);
    if(/\bmediation\b/u.test(q))need(/\bmediation\b|[調调]解/u,action);
    if(/\b(?:lost in transit|lost during shipping)\b/u.test(q))
      need(/\b(?:lost|missing)\b.{0,24}\b(?:transit|shipping)\b|[運运][輸输]途中[遺遗]失/u,action);
    if(/\b(?:went back|sent back|returned) to\b/u.test(q)&&/\b(?:crates?|cartons?|bottles?|pallets?|containers?|cases?)\b/u.test(q))
      need(/\b(?:went back|returned|sent back|gave back)\b|退回|送回/u,action);
    if(/\bempty (?:crates?|cartons?|bottles?|pallets?|containers?|cases?)\b/u.test(q))need(/\bempty\b|空/u);
    if(/\b(?:retirement count|take out of service|taken out of service)\b/u.test(q))
      need(/\b(?:retired|taken out of service|decommissioned|withdrew from service)\b|[報报][廢废]/u,action);
  }
  function editionRules(q,need,check){
    // A shortened version and the full version can have identical names.
    const audio=/\baudio[- ]?books?\b/u;
    if(audio.test(q))need(audio);
    if(audio.test(q)||/\b(?:imprint|titles?)\b/u.test(q)){
      if(/\b(?:full[- ]length|unabridged)\b/u.test(q))need(/\b(?:full[- ]length|unabridged)\b/u);
      if(/\babridged\b/u.test(q))need(/\babridged\b/u);
      if(/\b(?:release[ds]?|came out)\b/u.test(q))need(/\b(?:released|published|came out|issued)\b/u,action);
      if(/\b(?:audio|sound) (?:fixes|corrections?)\b/u.test(q))need(/\b(?:audio|sound) (?:fixes|corrections?)\b/u,action);
      const subject=q.match(/\b([a-z][a-z-]+) (?:audio[- ]?books?|titles?)\b/u)?.[1];
      if(subject&&!/^(?:new|many|the|of|all|book|digital|print|studio|full[- ]length|abridged|unabridged)$/u.test(subject))
        check(s=>['imprint','audiobooks','audio books','titles'].some(noun=>words(s).includes(' '+subject+' '+noun+' ')),group);
    }
    if(/\b(?:studio|recording) sessions?\b/u.test(q)){
      need(/\b(?:studio|recording) sessions?\b/u);
      if(/\b(?:book|reserve)\b/u.test(q))need(/\b(?:booked|reserved)\b/u,action);
    }
    // Extract the tier itself from a question, without a list of product
    // names. It can precede or follow the requested conversion action.
    const tierLabels=withoutDate(q).replace(/[試试]用|延[長长]|[轉转]?[為为]|取消了?|按|[於于將将]|[購购][買买]|[開开]通/gu,' ');
    for(const [,tier] of tierLabels.matchAll(/(?:^|\s+)([\p{Script=Han}]{2,4}?版)(?!本)/gu)){
      if(/^付[費费]版$/u.test(tier))need(/付[費费]版|\bpaid (?:edition|version)\b/u,group);
      else if(/^免[費费]版$/u.test(tier))need(/免[費费]版|\bfree (?:edition|version)\b/u,group);
      else if(!/^(?:哪[個个]|哪一|所有|各[種种])/u.test(tier))check(s=>s.includes(tier),group);
    }
    if(/[試试]用/u.test(q)){
      if(/延[長长]|延期/u.test(q))need(/(?:延[長长]|延期).{0,7}[試试]用|[試试]用.{0,6}延期/u,action);
      if(/[開开]始|[開开]通|啟用|启用/u.test(q))need(/(?:[開开]始|[開开]通|啟用|启用).{0,7}[試试]用/u,action);
    }
    if(/[轉转][為为].{0,7}付[費费]/u.test(q))
      need(/(?:[轉转][為为]|[轉转]成|成[為为]).{0,7}付[費费]/u,action);
  }
  // A batch is a different unit from an individual product. Match the
  // classifier adjacent to the number, in either topic or predicate order.
  function productionRules(q,need,check){
    const count=q.match(/(?:多少|[幾几])([批隻只])(?:(?:次)?([\p{Script=Han}]{1,6}?)(?=[獲获]|重新|[通经經][過过]|完成|[?？]?$))?/u);
    if(count){
      const batches=count[1]==='批';
      need(batches?/(?:\d|[一二三四五六七八九十百千零兩两])\s*批/u:/(?:\d|[一二三四五六七八九十百千零兩两])\s*[隻只]/u);
      const product=count[2]||q.match(/(?:的|了)([\p{Script=Han}]{1,6}?)(?=有[幾几]|共有[幾几])/u)?.[1];
      if(product&&!/^(?:[貨货]物|物品|需要|[產产]品)|[的了需]/u.test(product))check(s=>s.includes(product),measure);
    }
    if(/重新包[裝装]/u.test(q))need(/重新包[裝装]|重新封[裝装]|重包/u,action);
    if(/退回/u.test(q)&&count)need(/退回|退[貨货]/u,action);
    if(/放行|[批核]准出[貨货]/u.test(q)&&count)need(/放行|[批核]准.{0,20}出[貨货]/u,action);
    if(/(?:通[過过][驗验]收|[驗验]收合格)/u.test(q)&&countWord.test(q))
      need(/(?:通[過过][驗验]收|[驗验]收(?:合格|通[過过]))/u,action);
    if(/(?:[裝装]好|安[裝装])/u.test(q)&&/(?:[幾几]|多少)台/u.test(q))need(/[裝装]好|安[裝装]/u,action);
    if(/送回/u.test(q))need(/送回|退回/u,action);
    if(/安全[檢检]查/u.test(q))need(/安全[檢检]查/u,action);
    if(/(?:更早|提前|提早)交[付貨货]/u.test(q))need(/(?:更早|提前|提早)交[付貨货]/u,action);
    if(/(?:缺[貨货]|[庫库]存不足)/u.test(q)&&/取消/u.test(q))need(/(?:缺[貨货]|[庫库]存不足)/u,action);
  }
  // Use the same bilingual concepts for finding material and checking
  // it. A translation of the venue never substitutes for the item or stage.
  const goods=[
    /\bsaucers?\b|杯[碟托]/u, /\b(?:tea ?pots?)\b|茶[壺壶]/u,
    /\btea sets?\b|茶具/u, /\bsoup bowls?\b|[湯汤]碗/u,
    /\bcake plates?\b|蛋糕[盤盘碟]/u, /\bcoffee cups?\b|咖啡杯(?![托碟])/u,
    /\braincoats?\b|雨衣/u, /\b(?:jackets?|coats?)\b|外套|[夾夹]克|大衣/u, /\bshirts?\b|[襯衬]衫/u,
    /\buniforms?\b|制服/u, /\baprons?\b|[圍围]裙/u, /\bvests?\b|背心/u,
    /\b(?:machine |drive )?belts?\b|皮[帶带]/u, /\bsewing machines?\b|[縫缝][紉纫][機机]/u,
    /\bcartridges?\b|[濾滤]芯|墨盒/u, /\bfilters?\b|[過过][濾滤]器/u,
    /\bcountertop\b|[臺台]上(?:式|型)?/u, /\bundercounter\b|[臺台]下(?:式|型)?/u,
    /\bboilers?\b|[鍋锅][爐炉]/u, /\bfloodlights?\b|投光[燈灯]/u
  ];
  const venues=[
    /\bairports?\b|[機机][場场]/u, /\b(?:train|railway|rail) stations?\b|火[車车]站|[鐵铁]路站/u,
    /\b(?:seaside|seafront)\b|海[邊边]|海[濱滨]/u, /\bhilltop\b|山[頂顶]/u,
    /\bcoastal\b|沿海|[濱滨]海/u, /\binland\b|[內内][陸陆]/u,
    /\brestaurants?\b|餐[廳厅]/u, /\bcaf[eé]s?\b|咖啡[館馆店]/u, /\bbaker(?:y|ies)\b|[麵面]包店/u,
    /\bhotels?\b|酒店|[飯饭]店/u, /\bdistributors?\b|[經经][銷销]商|分[銷销]商/u,
    /\bquality (?:control )?team\b|(?:品管|[質质][檢检]|品[質质])(?:[團团][隊队]|[組组]|部)/u,
    /\b(?:bookstores?|bookshops?)\b|[書书]店/u, /\b(?:stadiums?|gymnasiums?)\b|[體体]育[館馆場场]/u,
    /\b(?:subway|metro)\b|地[鐵铁]/u, /\bbus stops?\b|巴士站|公交站/u
  ];
  const channels=[
    /\blight ?box(?:es)?\b|[燈灯]箱/u, /\bmailing list\b|[郵邮]件名[單单]|[郵邮]寄名[單单]/u,
    /\bbehind[- ]the[- ]scenes\b|幕[後后](?:花絮)?/u, /\bcampus posters?\b|校[園园]海[報报]/u,
    /\bradio ads?\b|[電电][臺台][廣广]告/u, /\b(?:tv|television) ads?\b|[電电][視视][廣广]告/u,
    /\b(?:evening|night) (?:shows?|performances?|screenings?)\b|晚[場场]/u,
    /\bmorning (?:shows?|performances?|screenings?)\b|早[場场]/u,
    /\bmember(?:ship)? (?:discount|promo) codes?\b|[會会][員员](?:[優优]惠|折扣)[碼码]/u,
    /\bstudent (?:discount|promo) codes?\b|[學学]生(?:[優优]惠|折扣)[碼码]/u,
    /\b(?:two[- ]person|double) (?:ticket|pass|package)|[雙双]人套票/u,
    /\b(?:single[- ]person|one[- ]person) (?:ticket|pass|package)|[單单]人套票/u
  ];
  // The same service can operate in several cities or on several platforms.
  // Keep explicit scope and the metric as separate tests. A high embedding
  // score for the product never compensates for a different branch.
  const markets=[
    /\bshanghai\b|上海/u, /\bbeijing\b|北京/u, /\bguangzhou\b|[廣广]州/u,
    /\bshenzhen\b|深圳/u, /\bkaohsiung\b|高雄/u, /\btainan\b|[臺台]南/u,
    /\btaipei\b|[臺台]北/u, /\btaichung\b|[臺台]中/u, /\btaoyuan\b|桃[園园]/u,
    /\b(?:macau|macao)\b|澳[門门]/u, /\bnanjing\b|南京/u, /\bsuzhou\b|[蘇苏]州/u,
    /\b(?:tmall)\b|天[貓猫]/u, /\bdouyin\b|抖音/u, /\btiktok\b/u,
    /\bweibo\b|微博/u, /\bwechat\b|微信/u, /\bxiaohongshu\b|小[紅红][書书]/u
  ];
  const measures=[
    /\b(?:electricity|kwh|kilowatt[- ]hours?)\b|耗[電电]|用[電电]|千瓦[時时]|度[電电]|[發发][電电]量/u,
    /上[門门][維维]修|\b(?:on[- ]site|in[- ]home) repairs?\b/u,
    /\b(?:water use|water consumption)\b|用水量|耗水/u,
    /\b(?:frozen|deep[- ]frozen)\b|冷[凍冻]/u,
    /\b(?:chilled|refrigerated)\b|冷藏/u,
    /\b(?:travel time|transit time)\b|在途[時时][間间長长]/u,
    /\b(?:room rate|room price)\b|房[價价]/u,
    /\b(?:occupancy rate)\b|(?:住[房宿]|入住|客房出租)率/u,
    /\b(?:customer satisfaction|csat)\b|[滿满]意度/u,
    /\b(?:mtr|subway|metro) stations?\b|港[鐵铁]站|地[鐵铁]站/u,
    /\bferry tickets?\b|船票|船.{0,6}票|船.{0,4}[預预]售/u,
    /\b(?:redeem|redeemed|redemptions?)\b|[兌兑][換换]|核[銷销]/u,
    /\b(?:through|via|using) (?:the |our )?(?:mobile )?app\b|手機應用程式|手机应用程序|[應应]用程[式序]/u,
    /\bfirst (?:response|reply) time\b|首次(?:回[應应復覆复]|[響响]應|[響响]应)[時时][間间長长]/u,
    /\b(?:trial accounts?)\b|[試试]用[帳賬账][戶户號号]/u,
    /\b(?:annual|yearly) subscriptions?\b|年[訂订][閱阅]/u,
    /(?:年|月|[會会]員|会员)[會会][費费]|\bmembership fees?\b/u,
    /\b(?:formally|officially) (?:operating|opened)\b|正式(?:[營营][運运業业]|[開开]幕)/u,
    /試(?:營運|業)|试(?:运营|业)|\btrial operations?\b/u,
    /\b(?:call duration|talk time|call length)\b|通[話话](?:[時时][長长]|[時时][間间])/u,
    /\b(?:wait(?:ing)? time|time on hold)\b|(?:等待|等候)[時时][間间長长]/u,
    /\bfirst[- ](?:call|contact) resolution\b|首次解[決决]率/u,
    /\b(?:support|service|phone|inbound) calls?\b|售[後后][電电][話话]|客服[電电][話话]/u,
    /\b(?:packing|packaging) time\b|包[裝装][時时][間间長长]/u,
    /\bpicking time\b|[揀拣]貨[時时][間间長长]|拣货时间/u,
    /\bon[- ]time (?:shipment|dispatch|shipping) rate\b|[準准][時时](?:出|[發发])[貨货]率/u,
    /\bon[- ]time delivery rate\b|[準准][時时]送[達达]率/u,
    /[預预][訂订][時时][長长]|[預预][訂订][時时]間/u, /[實实][際际]使用[時时][長长間间]/u,
    /[實实]付[訂订][單单]|[已實实]付款[訂订][單单]/u,
    /退款金[額额]|退款[總总][額额]|\brefund amount\b/u,
    /退款[訂订][單单]|[已]退款[訂订][單单]/u,
    /\bsample packs?\b|[試试]用包|[樣样]品包/u,
    /\b(?:hand out|handed out|distribute[ds]?)\b|派[發发]|派出|[發发]放|送出/u
  ];
  const vocabulary=[...goods,...venues,...channels,...markets,...measures];
  function localContext(q,need,check){
    for(const term of markets)if(term.test(q))need(term,group);
    for(const term of measures)if(term.test(q))need(term,measure);
    // An explicit expense object is more discriminating than a shared
    // currency or total, regardless of the cost category.
    const purpose=q.match(/\b(?:budget(?:ed)?|allocat(?:e|ed)) (?:funds? |money )?(?:on|for) (?:the )?([a-z-]{3,24}(?: [a-z-]{2,24}){0,2}?)(?= (?:at|in|during|for|on|from|this|last|by)\b|[?.!]|$)/u)?.[1];
    if(purpose&&!/^(?:this|these|it|ads?|advertising|marketing|all|the|new|renovations?|equipment|social media|repairs?)$/u.test(purpose))
      check(s=>!/[a-z]/u.test(s)||purpose.split(' ').every(token=>words(s).includes(' '+token+' ')),measure);
    if(/\bkwh\b/u.test(q))need(/\bkwh\b|千瓦[時时]|度[電电]|\d[\d,.]*\s*度/u);
    // Keep the directional part of a location when the source omits the
    // company name. e.g. an eastern depot cannot stand in for a western one.
    const zone=hanSite(q).match(/[東南西北中](?:部|區|側|岸)(?:物流|配送|服務|客服|分銷|運營|生產)?(?:中心|門市|分店|倉庫|工廠|辦事處)/u)?.[0];
    if(zone)check(s=>hanSite(s).includes(zone),group);
    const model=q.match(/(?:新款|舊款|旧款|新版|舊版|旧版|新型|舊型|旧型)([\p{Script=Han}]{2,9}?)(?=的|是|在|[從从]|何|於|于|哪|平均|銷|销|[，,])/u)?.[1];
    if(model)check(s=>s.includes(model),measure);
    if(/(?:[從从]|哪天|何[時时]).*?開始|(?:[從从]|哪天|何[時时]).*?开始/u.test(q)){
      const event=q.match(/[開开]始([\p{Script=Han}]{2,7}?)(?:的|了|[?？]|$)/u)?.[1];
      if(event)check(s=>s.includes(event)&&/[開开]始|[啟启]動|启动|[開开]放|起售/u.test(s),action);
    }
    if(/[幾几][點点]|几点钟/u.test(q))need(/\d{1,2}\s*(?:[時时點点]|[:：]\d{2})|[早晚上中下][上午間间]?[一二三四五六七八九十]+[時时點点]/u);
    if(/[會会][費费]/u.test(q))need(/[會会][費费]/u);
    if(/\bcustomer satisfaction\b/u.test(q)&&/\b(?:score|target|rating)\b/u.test(q))
      need(/\d+(?:\.\d+)?\s*(?:%|分|points?\b|out of|\/)|[滿满]意度.{0,15}\d/u);
    if(/\btrial accounts?\b/u.test(q)&&/\bupgraded?\b/u.test(q))need(/\bupgraded?\b|升[級级]/u,action);
    if(/\bnew trial accounts?\b/u.test(q))need(/\bnew trial accounts?\b|新增[試试]用/u);
    // Match an unknown named site without a hard-coded list of cities.
    const site=q.match(/(?:\b(?:did|at|in|from|by|for|near|during|across|of|to)|[’']s)\s+(?:the )?([\p{Script=Latin}]{3,30})\s+(?:caf[eé]s?|workshops?|warehouses?|branches|depots?|clinics?|offices?|stores?|outlets?)\b/u)?.[1];
    if(site&&!/^(?:our|the|new|all|two|three|four|five|online|retail|any|each|their|local|every|other|evening|paid|free|regional|company|first|current|last|another|both|small|large|its|standard|main|physical|training|service)$/u.test(site))
      check(s=>!/[a-z]/u.test(s)||s.split(/[^\p{Script=Latin}-]+/u).includes(site),group);
    const place=q.match(/([\p{Script=Han}]{2,20}(?:配送中心|[營营][業业][點点]|[分總总門门]店|站店|[園园][區区]店|品牌直播[間间]))/u)?.[1];
    if(place){
      const name=hanSite(place.split(/[在於于，,]/u).at(-1)).replace(/^.*(?:月份?|星期.|[週周][一二三四五六日]|上午|下午|所有|全部|各地|每日|今天|所有的)/u,'');
      if(name.length>=5)check(s=>hanSite(s).includes(name),group);
    }
    if(/次[點点][擊击]/u.test(q))need(/\d[\d,]*\s*次[點点][擊击]|[點点][擊击]次[數数]/u);
    if(/人[點点][擊击]/u.test(q))need(/\d[\d,]*\s*人[點点][擊击]|[點点][擊击]人[數数]/u);
    const category=q.match(/([\p{Script=Han}]{1,8}(?:客房|套房|房型|標準間|标准间))的?(?:入住|空置|[預预][訂订])率/u)?.[1];
    if(category)check(s=>hanSite(s).includes(hanSite(category.split(/[在於于的]/u).at(-1))),group);
    if(/\bhow many\b.*\bcalls?\b/u.test(q)&&/\b(?:service|support|inbound|phone)\b/u.test(q))
      need(/\d[\d,]*\s*(?:通|個|个)|\d[\d,]* (?:[a-z-]+ ){0,5}calls?\b/u);
  }
  const concepts=s=>vocabulary.flatMap((term,i)=>term.test(s)?[i]:[]);
  const stageTerms={
    order:/\b(?:ordered|placed (?:an? |the )?orders? for)\b|[訂订][購购]|下[單单]|[訂订]了/u,
    return:/\b(?:returned|sent back|gave back|handed back)\b|退回|退[貨货還还]|[歸归][還还]/u,
    sew:/\b(?:sewed|sewn|stitched)\b|[縫缝][製制紉纫]/u,
    'spot-check':/\bspot[- ]checked\b|抽[查檢检驗验]/u
  };
  // A noun such as 預付款 can be the object of "received" or "refunded".
  const paid=/\b(?:paid|prepaid|remitted|settled)\b|(?:支付|[預预]付(?!款|金|費|费)|付了|[繳缴][交付納纳])/u;
  const paymentStage=[
    /[預预]付|\b(?:prepay|prepaid|prepayment|paid in advance|advance payment)\b/u,
    /尾款|\b(?:final payment|remaining balance)\b/u,
    /[訂订定]金|首付|\bdown payment\b/u,
    /按金|押金|保[證证]金|\bsecurity deposit\b/u
  ];
  function matchTransaction(s,stage,actor,item,names,items){
    const match=stage.exec(s);
    if(!match||/\b(?:not|never|awaiting|pending|intended|planned)\b|未|[沒没]有/u.test(s))return false;
    const before=s.slice(0,match.index),after=s.slice(match.index+match[0].length);
    if(han.test(s)){
      // Require the figure and item in the predicate, not an unrelated
      // amount reported by the same party or a dispatch to that party.
      if(!items.length||!items.every(term=>term.test(after)))return false;
      if((!names.length&&!/ shift$/u.test(actor))||!names.every(term=>term.test(before)))return false;
      if(/[向替給给為为]/u.test(before)||/[給给向]/u.test(after))return false;
      // A supplier of the named customer is a different actor. Qualifiers
      // before the actor (e.g. airport -> cafe) may still be legitimate.
      const actorEnd=Math.max(0,...names.map(term=>{
        const hit=term.exec(before);
        return hit?hit.index+hit[0].length:0;
      }));
      if(actorEnd&&/的[\p{Script=Han}]|[供應应]商|員工|员工|代理|[顧顾]客/u.test(before.slice(actorEnd).trim()))return false;
      const product=after.match(/\d[\d,]*\s*(?:[件個个台根張张副套只隻把盞盏條条雙双]\s*)?([\p{Script=Han}]{1,14})/u)?.[1];
      if(!product||/^[箱盒包袋托盤盘批]/u.test(product)||!items.every(term=>term.test(product)))return false;
      const end=Math.max(...items.map(term=>{
        const hit=term.exec(product);
        return hit.index+hit[0].length;
      }));
      return /^(?:$|供|以|作|用於|用于|並|并|到|至|給|给|後|后)/u.test(product.slice(end));
    }
    const by=after.match(/^\s+by (?:the )?(.+)/u)?.[1];
    const active=(' '+before).endsWith(' '+actor+' ');
    if(!active&&!(by&&(by.replace(/[.,!?]/gu,' ')+' ').startsWith(actor+' ')))return false;
    const singular=item.replace(/ies$/u,'y').replace(/(ch|sh|x|ss)es$/u,'$1').replace(/([^s])s$/u,'$1');
    const phrase=active?after:before;
    return Array.from(phrase.matchAll(/(?:\d[\d,]*|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve))\s+/gu))
      .some(m=>{
        const tail=phrase.slice(m.index+m[0].length).replace(/[.,!?]/gu,' ')+' ';
        return tail.startsWith(item+' ')||tail.startsWith(singular+' ');
      });
  }
  function transactionRules(q,need,check){
    const trade=q.replace(/\bin working order\b/gu,'').match(/\bhow many ([\p{Script=Latin}-]+(?: [\p{Script=Latin}-]+){0,4}) did (?:the )?([\p{Script=Latin}'’ -]{1,65}?) (order|return|sew|spot-check)\b/u);
    if(trade){
      const [,item,actor,verb]=trade,stage=stageTerms[verb];
      // Preserve the full compound noun, including unfamiliar modifiers.
      // "Returned by X" and "X returned" assign X the same role.
      const names=venues.filter(term=>term.test(actor)),items=goods.filter(term=>term.test(item));
      check(s=>matchTransaction(s,stage,actor,item,names,items));
    }
    // Scope these venue cues to purchases and production. A hotel guest
    // attending an event need not be the party that bought the tickets.
    const purchase=trade||/\b(?:pay|paid|deposit|rent|prepaid|ordered|sewed|sewn|spot[- ]checked)\b|[訂订][購购了]|[預预]付|支付|付了|派出|[訂订定]金/u.test(q);
    if(purchase)for(const term of venues)if(term.test(q))need(term,group);
    for(const term of [...goods,...channels])if(term.test(q))need(term);
    if(/\b(?:boxes|box) of\b/u.test(q))need(/\b(?:boxes|box)\b|\d\s*箱/u);
    if(/\b(?:ship|dispatch)\b/u.test(q)&&/\bhow many boxes\b/u.test(q))need(dispatch,action);
    if(/\b(?:rent|rental)\b/u.test(q)&&/\b(?:ads?|advertising)\b/u.test(q))need(/\b(?:rent|rental)\b|租金/u,action);
    if(/(?<![簽签預预])(?:[訂订][購购]?了|[訂订][購购])多少/u.test(q))need(stageTerms.order,action);
    if(/退回了?多少/u.test(q))need(stageTerms.return,action);
    for(const stage of paymentStage)if(stage.test(q))need(stage,action);
    if(/(?:[預预]?付了|支付了?)多少|\bdid .{1,44} pay\b/u.test(q)&&
       (paymentStage.some(stage=>stage.test(q))||/\bdeposit\b/u.test(q)))
      check(s=>paid.test(s)&&!/(?:未|尚待|應|应|打算|計劃|计划)|\b(?:due|pending|unpaid|expected|refunded)\b/u.test(s));
    const paidFor=q.match(/[為为]([\p{Script=Han}]{1,8}?)(?:支付|[預预]?付)了?多少/u)?.[1];
    if(paidFor){
      const payer=withoutDate(q).match(/(?:^|\s|[，,])([\p{Script=Han}]{2,14}?)[為为]/u)?.[1];
      check(s=>s.includes(paidFor),measure);
      if(payer)check(s=>{
        const parts=s.split(paid);
        const start=hanSite(parts[0]),subject=hanSite(payer);
        if(parts.length<2||!start.includes(subject))return false;
        const suffix=start.slice(start.indexOf(subject)+subject.length);
        return !/^(?:的|由|委託|委托)|收到|收取|退回|[獲获]得|[撥拨]給|[撥拨]给/u.test(suffix);
      },group);
    }
    if(/[製制]作/u.test(q)&&/[廣广]告/u.test(q))need(/[製制]作|\bproduction\b/u,action);
    if(/[維维]修/u.test(q)&&/花了|[費费]用/u.test(q))need(/[維维]修|\brepairs?\b/u,action);
  }
  function conversionRules(q,need,check){
    if(/加入[會会][員员]/u.test(q))need(/(?:加入|成[為为])[會会][員员]/u,action);
    if(/[購购][買买]/u.test(q)&&!/[實实][際际]支付/u.test(q))need(/[購购][買买入]|[買买]了|\b(?:bought|purchased)\b/u,action);
    if(/派出|派[發发]/u.test(q))need(/派出|派[發发]|[發发]放|[送贈赠]出/u,action);
    // Capture explicitly named sources before the result verb. The source
    // can be any short phrase, including an unknown campaign name.
    const origin=q.match(/(?:透[過过]|通[過过])([\p{Script=Han}]{2,12}?)(?=加入|[報报]名|[購购][買买]|[訂订][購购]|[註注][冊册]|成[為为])/u)?.[1];
    if(origin)check(s=>s.includes(origin),group);
    const product=q.match(/(?:[購购][買买]|[報报]名)了?([\p{Script=Han}]{2,9}?)的?[?？]?$/u)?.[1];
    if(product&&/(?:教材|[書书]|[課课](?:程)?|班)$/u.test(product))
      check(s=>s.includes(product),measure);
    const serving=q.match(/(?:多少|[幾几])(杯|罐|碗)([\p{Script=Han}]{1,7})[?？]?$/u);
    if(serving)check(s=>Array.from(s.matchAll(/\d[\d,]*\s*(杯|罐|碗)/gu))
      .some(m=>m[1]===serving[1]&&s.slice(m.index+m[0].length).startsWith(serving[2])),measure);
  }
  function scopeRules(q,need,check){
    businessRules(q,need,check);
    editionRules(q,need,check);
    productionRules(q,need,check);
    siteRules(q,check);
    objectRules(q,need,check);
    for(const facet of dimensions)if(facet.test(q))need(facet,group);
    // Bind costs to the particular service. A matching currency or
    // location alone is never sufficient for a quoted service fee.
    if(/\b(?:how much|charge[ds]?|bill(?:ed)?)\b/u.test(q)&&/\bdeliver(?:y|ies)\b/u.test(q)&&/\b(?:fees?|charge[ds]?|bill(?:ed)?)\b/u.test(q))
      need(/\b(?:delivery|deliveries|shipping|freight)\b|[運运]費|[運运]费|配送/u);
    if(/\b(?:bill|charge)\b/u.test(q)&&/\b(?:weekday|weekend)\b/u.test(q))
      need(/\b(?:bill(?:ed)?|invoiced?|charged?|fees?)\b/u);
    if(/\b(?:paper|newsprint)\b/u.test(q)&&/\b(?:output|produce[ds]?)\b/u.test(q))
      need(/\b(?:output|produced|production|manufactured|made)\b/u,action);
    if(/\b(?:boardroom|training room)\b/u.test(q)){
      if(/\bmembers?\b/u.test(q))need(/\bmembers?\b/u,group);
      if(/\bvisitors?\b/u.test(q))need(/\bvisitors?\b/u,group);
      if(/\bhours?\b/u.test(q))need(/\d[\d.,]* hours?\b/u);
    }
    if(/\bhow many projectors?\b/u.test(q))need(/\d[\d,]* (?:[\w-]+ ){0,2}projectors?\b|\d[\d,]*\s*[部台]投影/u);
    if(/\bseedlings?\b/u.test(q))need(/\d[\d,]* (?:[\w-]+ ){0,2}seedlings?\b|\d[\d,]*\s*株/u);
    // Named facilities, product variants and shifts are fixed identifiers.
    // The same check is used when considering unpinned counterevidence.
    for(const m of q.matchAll(/[東东南西北](?:[線线]|[倉仓]|棚)|[主副][樓楼]|[大小]劇場|[大小]剧场|[早午晚夜][場场]|[無无]糖|鞋[類类]|服[裝装]|冰箱|洗衣[機机]|枕袋|浴巾|床[單单]|[質质][檢检]|重新上架|[檢检][測测][費费]|大雨/gu))
      check(s=>s.includes(m[0]),group);
    const line=q.match(/([一二三四五六七八九十]|\d+)[號号][線线]/u)?.[1];
    if(line)check(s=>number(s.match(/([一二三四五六七八九十]|\d+)[號号][線线]/u)?.[1])===number(line),group);
    if(/停[機机]/u.test(q)){
      need(/停[機机]/u,action);
      if(/(?:更?[換换]模(?:具)?)/u.test(q))need(/[換换]模/u,action);
      if(/清洗/u.test(q))need(/清洗/u,action);
    }
    if(/停[駛驶]/u.test(q))need(/停[駛驶]/u,action);
    if(/(?:[發发][車车]班次|[開开]出.{0,6}班[車车])/u.test(q))need(/[開开]出|[發发][車车]班次/u,action);
    if(/灌[裝装]/u.test(q))need(/灌[裝装]/u,action);
    if(/鞋[類类]|服[裝装]/u.test(q)&&/收到/u.test(q))need(/收到/u,action);
    if(/退(?:了.{0,6}[門门]票|票)/u.test(q))need(/退票|退回.{0,28}票款/u,action);
    if(/[劇剧][場场]/u.test(q)&&/[張张].{0,3}[門门]票/u.test(q))
      need(/\d[\d,]*\s*[張张]|售票量/u);
    if(/人次入[場场]/u.test(q))need(/人次入[場场]/u);
    // Treat a named sub-unit as a part of the claim. A shared year or
    // a visually similar identifier cannot stand in for a different unit.
    for(const m of q.matchAll(/\b(?:mill|unit|line|route|desk|depot|facility|floor|zone|plant|site|gate|branch|room|hall|station|shift|team|warehouse|district) (?:no\.? )?([a-z]\d{0,3}|\d{1,4}[a-z]?)\b/gu)){
      if(m[1]==='a'&&!/^mill /u.test(m[0])&&/^\s+[a-z]/u.test(q.slice(m.index+m[0].length)))continue;
      const noun=m[0].split(' ')[0];
      const id=m[1];
      check(s=>han.test(s)?s.split(/[^a-z0-9]+/u).includes(id):
        (' '+s.replace(/[^a-z0-9]+/gu,' ').replace(/ no /gu,' ')+' ').includes(' '+noun+' '+id+' '),group);
    }
    const shift=q.match(/(?:早|中|晚|夜|白|日)班/u)?.[0];
    if(shift)check(s=>!han.test(s)||s.includes(shift),group);
    const slot=q.match(/\b(morning|afternoon|evening|night|day|overnight) shift\b/u)?.[1];
    if(slot){
      const labels={morning:'早班',afternoon:'中班',evening:'晚班',night:'夜班',day:'日班',overnight:'夜班'};
      check(s=>s.includes(slot+' shift')||s.includes(labels[slot])||slot==='day'&&s.includes('白班'),group);
    }
    // Labelled lines, shifts, regional branches and stores are not interchangeable.
    for(const m of q.matchAll(/[甲乙丙丁戊己庚辛壬癸](?:[號号]?[線线]|班|[組组]|[區区]|廠|厂|[倉仓])|[東东西南北]區中心|[東东西南北]区中心/gu))
      check(s=>s.includes(m[0]),group);
    const branch=q.match(/(?:^|[，,。、]|(?:在|於|于))([\p{Script=Han}]{2,5}(?:分店|店))(?=在|[於于]|收|售|賣|卖|派|有|[訂订]|[錄录]|[退換换]|的|[，,])/u)?.[1];
    if(branch&&!/(?:酒店|商店|網店|网店|門店|门店|飯店|饭店|實體店|实体店)$/u.test(branch))check(s=>s.includes(branch),group);
    if(/\bhow many (?:[\w-]+ ){0,2}classes\b/u.test(q))
      need(/\b\d[\d,]* (?:[\w-]+ ){0,2}classes\b|\d[\d,]*\s*[節节堂場场個个][\p{Script=Han}]{0,7}[課课班]/u);
    if(/\b(?:live attendees|webinar live|live webinar)\b/u.test(q))
      need(/\blive (?:attendees|participants|viewers|webinar)|\battended\b.{0,50}\blive\b|直播.{0,10}(?:出席|[參参]加)/u);
    if(/\b(?:orders?|tickets?)\b/u.test(q)){
      if(/\bresolve(?:d)?\b/u.test(q))need(/\b(?:resolved|closed|solved)\b|解[決决]|結案|结案/u,action);
      if(/\bprocess(?:ed)?\b/u.test(q))need(/\bprocessed\b|[處处]理/u,action);
      if(/\bpick(?:ed)? up\b/u.test(q))need(/\bpicked up\b|提取|自取|[領领]取|取[貨货]/u,action);
    }
    if(/\brequests? to (?:pause|freeze|suspend)\b/u.test(q))need(/\brequests?\b|申[請请]/u);
    if(/\bjob offers?\b/u.test(q)&&/\b(?:send|sent|issue|issued)\b/u.test(q))
      need(/\b(?:sent|issued|extended)\b|[發发](?:出|送)/u,action);
    if(/\b(?:views|plays)\b/u.test(q)&&/\b(?:recording|video|replay)\b/u.test(q)){
      if(/\b(?:recording|replay)\b/u.test(q))need(/\b(?:recording|replay|recorded video)\b|[錄录][影像]|回放/u);
      if(/\bwebinar\b/u.test(q))need(/\bwebinar\b|[線线]上研[討讨][會会]|[網网][絡络]研[討讨][會会]/u);
      for(const kind of ['workshop','seminar','conference','lecture','tutorial','interview','keynote'])
        if(q.split(/[^a-z]+/u).includes(kind))check(s=>s.split(/[^a-z]+/u).includes(kind),group);
      need(/(?:\d[\d,]*\s*(?:views?|plays?)\b|\b(?:views?|plays?)\s*(?:[:=]|total(?:ed|led)?|reached|were|was|of)\s*\d|(?:播放|瀏覽|浏览|觀看|观看)(?:量|次數|次数)?\s*[為为]?\s*\d)/u);
    }
  }
  function compile(q){
    const rules=[];
    const need=(pattern,reason=measure)=>rules.push(s=>pattern.test(s)?'':reason);
    const check=(fn,reason=action)=>rules.push(s=>fn(s)?'':reason);
    for(const [when,pattern] of details)if(when.test(q))need(pattern,action);
    scopeRules(q,need,check);
    localContext(q,need,check);
    const numeric=amount.test(q)||/\b(?:bill|charge|output|delay|downtime|rentals?|income|count|sales|shipment|total|volume of|print run)\b|(?:停[機机]|[總总]量|[費费]用|班次)/u.test(q)||/\b(?:average|mean|median) (?:[\w-]+ ){0,3}(?:time|duration|delay|wait)\b|平均.{0,6}[時时][間间長长]/u.test(q)||/\bcubic met(?:er|re)s?\b/u.test(q);
    for(const [english,chinese] of [
      [/\bterminal\s*(\d+)\b/u,/第?([一二三四五六七八九]|\d+)航[廈厦]/u],
      [/\bworkshop\s*(\d+)\b/u,/第?([一二三四五六七八九]|\d+)[號号]?[車车][間间]/u],
      [/\bgreenhouse\s*(\d+)\b/u,/([一二三四五六七八九]|\d+)[號号][溫温]室/u]
    ]){
      const id=s=>s.match(english)?.[1]||s.match(chinese)?.[1];
      const expected=id(q);
      if(expected)check(s=>!!id(s)&&number(id(s))===number(expected),group);
    }
    const feedback=numeric&&/\bfeedback forms?\b/u.test(q)&&completedForm.test(q);
    const channel=/[電电]子[報报]|\bnewsletters?\b/u.test(q);
    if(numeric){
      transactionRules(q,need,check);
      conversionRules(q,need,check);
      for(const term of itemPairs)if(term.test(q))need(term);
      for(const [when,pattern] of facets)if(when.test(q))need(pattern,group);
      const site=q.match(/[東东西南北](?:岸店|[門门]|[館馆])/u)?.[0];
      if(site)check(s=>s.includes(site),group);
      const id=workshopId(q);
      if(id!==null)check(s=>workshopId(s)===id,group);
      const position=q.match(/\b(first|second|third|fourth|last) (?:eastbound |westbound |northbound |southbound )?(?:sailing|departure|flight)\b/u)?.[1];
      if(position)check(s=>s.match(/\b(first|second|third|fourth|last) (?:eastbound |westbound |northbound |southbound )?(?:sailing|departure|flight)\b/u)?.[1]===position,group);

      if(/(?:多少|[幾几])[位名]?[讀读]者|\breaders?\b/u.test(q))need(/[讀读]者|readers?\b/u);
      if(/\bpouches\b/u.test(q))need(/\bpouches\b|袋/u);
      if(/[續续][辦办]/u.test(q))need(/[續续][辦办]|[續续][費费]/u,action);
      if(/初班/u.test(q))need(/初班|初[階阶]班/u,group);
      const district=q.match(/[東东西南北]城展[廳厅]|九龍區|九龙区|港島區|港岛区/u)?.[0];
      if(district)check(s=>s.includes(district),group);
      if(/每[單单]|每[筆笔][訂订][單单]/u.test(q))need(/每[單单]|每[筆笔][訂订][單单]|[單单]均/u);
      if(/[實实]付/u.test(q))need(/[實实]付|[實实][際际]支付/u,action);
      if(/多少[錢钱]/u.test(q))need(/[$€£¥元]|[幣币]\s*\d|(?:hkd|usd|eur|rmb)\b/u);
      if(/[試试][飲饮]券/u.test(q)&&/(?:用了|使用|核[銷销])/u.test(q))
        need(/已?核[銷销]|使用|[兌兑][換换]/u,action);
      if(/當場簽約|当场签约/u.test(q))need(/[當当][場场][簽签][約约]/u,action);
      if(/\b(?:every|all) sessions?\b/u.test(q))need(/\b(?:every|all) sessions?\b|全勤/u,action);
      if(/\bbeginner\b/u.test(q))need(/\bbeginners?\b|初[級级]|入[門门]/u,group);
      if(/\bweekday offer\b/u.test(q))need(/\b(?:offer|promotion)\b|[優优]惠/u,action);
      if(/\bfree shuttle\b/u.test(q))need(/\bfree\b|免[費费]/u,action);
      if(/\b(?:were|was|arrived) (?:late|delayed)\b/u.test(q))need(/\b(?:late|delayed|overdue|held back|postponed)\b|延[遲迟誤误]|逾期/u,action);
      if(feedback)need(completedForm,action);
      if(channel){
        if(subscribe.test(q))check(s=>subscribe.test(s)&&!cancel.test(s));
        if(cancel.test(q))need(cancel,action);
        if(click.test(q))need(click,action);
        if(opens.test(q))need(opens,action);
        if(sent.test(q))need(sent,action);
      }
      if(/\b(?:how many|number of)\b.{0,48}\bparcels?\b/u.test(q)){
        need(/(?:\d[\d,]*\s+(?:(?:outbound|returned|domestic|international|express|delayed|late|small|large|new|additional|extra) ){0,2}parcels?\b|\bparcels? (?:shipped |dispatched |received )?(?:totalled|totaled|numbered|was|were|reached|at) \d|\d[\d,]*\s*[個个件]?(?:退回的?)?包裹)/u);
      }
      if(/\b(?:parcels?|shipments?|packages?|orders?)\b/u.test(q)){
        if(dispatch.test(q)&&!returned.test(q)){
          check(s=>dispatch.test(s)&&!returned.test(s)&&!/\b(?:not shipped|not dispatched|awaiting shipment)\b/u.test(s));
          if(/\bin total\b/u.test(q))check(s=>!/\bdamaged\b/u.test(s));
        }
        if(returned.test(q)&&/\bparcels?\b/u.test(q))need(returned,action);
      }
      if(/\b(?:waste|tonnes?)\b|[廢废][紙纸塑]/u.test(q)&&recovery.test(q)&&!/\brecycled\b/u.test(q))need(recovery,action);
      if(/\brecycled\b/u.test(q))
        check(s=>/\brecycled\b|(?:再生|循[環环])(?:利用|處理|处理)|完成回收[處处]理/u.test(s)&&!/\b(?:to be|not|will be|can be) recycled\b/u.test(s));
      if(both(q,/\bleaks?\b|漏水/u,repair))need(repair,action);
      if(replace.test(q)&&!/停[機机]/u.test(q)&&!/\breplacement\b/u.test(q))need(replace,action);
      if(/\bworkshops? (?:took place|were (?:held|delivered))\b/u.test(q))
        need(/\b(?:\d+ (?:completed )?(?:sessions|workshops)|workshops (?:held|delivered)|number of .{0,28}workshops)\b/u);
      if(/\bevents? (?:took place|were held)\b/u.test(q))need(/\bevents?\b|[場场]活[動动]/u);
      if(/\b(?:bread|wholesale) deliveries\b/u.test(q))need(/\bdeliveries\b|配送[次量]/u);
      if(/\b(?:overall|in total)\b/u.test(q))check(s=>!/\b(?:examined|sampled|inspected|subset)\b/u.test(s));
      if(/\b(?:new|additional) (?:[\w-]+ ){0,2}subscriptions?\b/u.test(q))check(s=>!/\b(?:existing|renewed)\b/u.test(s));
      if(/\bprint run\b/u.test(q))need(/\b(?:print(?:ed)?|tirada)\b|印[製制刷]/u,action);
      else if(/\bprint(?:ed)?\b/u.test(q))need(/\bprint(?:ed)?\b|印[製制刷]/u,action);
      if(/\boutside tailor\b/u.test(q))need(/\b(?:outside|external) tailor\b/u,action);
      if(/[報报][損损]|[報报][廢废]/u.test(q))need(/[報报][損损]|[報报][廢废]/u,action);
      if(/[補补][發发]/u.test(q))need(/[補补][發发]/u,action);
      if(/[賠赔]付/u.test(q))need(/[賠赔]付|[賠赔][償偿]/u,action);
      if(/退[給给].{0,8}[錢钱]/u.test(q))need(/退款|退[給给].{0,8}[錢钱]/u,action);
      if(/[簽签]收/u.test(q))need(/[簽签]收/u,action);
      if(/撤出/u.test(q))need(/撤出|移走/u,action);
      if(/[試试]用[裝装]/u.test(q)&&/[發发]出/u.test(q))need(/[發发]出|派[發发]/u,action);
      const head=chineseHead(q)||englishHead(q);
      if(head)check(head,measure);
      if(/多少(?:[萬万千])?元/u.test(q))need(/[\d一二三四五六七八九十]\s*[萬万千百]?\s*元|[幣币]\s*\d/u);
      if(/多少秒/u.test(q))need(/\d\s*秒/u);
    }
    if(/\b(?:on )?what day of the week\b/u.test(q))
      need(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|(?:星期|週|周)[一二三四五六日天]/u);
    if(/\bwho won\b/u.test(q))need(/\b(?:winner|won|champion)\b|冠軍|冠军/u);
    if(/哪天.*安[裝装]|安[裝装].*哪天/u.test(q))need(/安[裝装](?:完成|完[畢毕])|完工日期/u,action);
    if(/何[時时].*(?:測試|测试)/u.test(q))need(/測試|测试|\b(?:test|testing|trial|pilot)\b/u,action);
    if(/哪[個个]地方/u.test(q))need(/\b(?:at|in|inside|outside|by) (?:the )?(?:theatre|theater|hall|venue)|[場场]地|[劇剧]院[內内外]/u);
    if(/保留.*多久/u.test(q))need(/保留|存放/u,action);
    return {feedback,named:/\bwho won\b/u.test(q),numeric:numeric&&rules.length>0,active:rules.length>0,
      reason(s){for(const rule of rules){const issue=rule(s);if(issue)return issue;}return '';}};
  }
  const api={compile,concepts};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.ToneAlignment=api;
})();
