/* Local screening only. Never sum figures, convert currencies or infer profit.
 * analyze(text) identifies a metric and ISO currency when unambiguous.
 * assess(query,text) returns {state,reason}. A match needs a direct amount
 * in the same statement. A mismatch conflicts with an explicit constraint.
 * Unknown needs clarification. Neutral leaves unrelated retrieval unchanged.
 * The caller still checks dates, scope, citations and human approval.
 */
(() => {
  'use strict';
  function normalize(s){
    return s.normalize('NFKC').toLowerCase().normalize('NFD')
      .replace(/(\p{Script=Latin})\p{M}+/gu,'$1')
      .replace(/[\u064b-\u065f\u0670]/gu,'').normalize('NFC')
      .replace(/[٠-٩]/gu,d=>String(d.charCodeAt(0)-1632))
      .replace(/[^\S\n\r]+/gu,' ').trim();
  }

  // Currency symbols shared by several economies require an explicit code.
  const iso=/(?<![a-z])(?:hkd|usd|eur|gbp|inr|jpy|cny|rmb|aud|cad|sgd|nzd|twd|krw|php|thb|myr|idr|vnd|bdt|pkr|chf|brl|mxn|rub|ngn|zar|aed|sar|kes)(?![a-z])/gu;
  const money=[
    ['HKD',/\bhk\s*\$|hong kong dollars?|港幣|港币|港元|香港ドル/gu],
    ['USD',/\bus\s*\$|(?:us|american) dollars?|美元|美金|美圓|米ドル|دولار امريكي/gu],
    ['SGD',/\b(?:sg|s)\$|singapore dollars?|新加坡元/gu],
    ['AUD',/\b(?:au|a)\$|australian dollars?|澳元/gu],
    ['CAD',/\b(?:ca|c)\$|canadian dollars?|加元/gu],
    ['TWD',/\bnt\$|新臺幣|新台币|新台幣/gu],
    ['BRL',/\br\$/gu],['INR',/₹|indian rupees?|भारतीय रुपये/gu],
    ['CNY',/人民币|人民幣|renminbi|yuan/gu],
    ['EUR',/€|\beuros?\b|歐元|欧元/gu],['GBP',/£|pounds? sterling|英鎊|英镑/gu],
    ['JPY',/日圓|日元|japanese yen/gu],['KRW',/₩/gu],['TRY',/₺/gu],
    ['RUB',/₽/gu],['VND',/₫/gu],['NGN',/₦/gu]
  ];
  function currencies(s){
    const codes=new Set();
    let rest=s.replace(iso,m=>{codes.add(m==='rmb'?'CNY':m.toUpperCase());return ' ';});
    for(const [code,re] of money) rest=rest.replace(re,()=>{codes.add(code);return ' ';});
    const unclear=/[$¥]|\b(?:dollar|dollars|rupees?|pesos?|yen)\b/u.test(rest);
    return {currency:codes.size===1&&!unclear?[...codes][0]:null,
      bareDollar:codes.size===0&&rest.includes('$')&&!/[¥]|\b(?:rupees?|pesos?|yen)\b/u.test(rest),
      ambiguousCurrency:codes.size>1||unclear,hasCurrency:codes.size>0||unclear};
  }

  // Independent terms allow paraphrases and different word orders. Combine
  // advertising context with a spending or allocation cue, never a date.
  const advertising=/\b(?:ads?|adverts?|advertis\w*|advertent\w*|reclame|media|anuncios?|publicidad|publicidade|publicit\w*|werb\w*|anzeigen|iklan|reklam\w*|matangazo|talla|quang cao)\b|廣告|广告|広告|реклам|اعلان|اشتہار|विज्ञापन|जाहिरात|বিজ্ঞাপন|ప్రకటన/u;
  const allocation=/budget|earmark|allocat|\b(?:set|put|keep|kept|setting) aside\b|presupuesto|orcamento|\breserv(?:o|ad[ao]s?|ed|ee?s?)\b|gereserveerd|begroot|eingeplant|vorgesehen|veranschlag|бюджет|предусмотр|ميزاني|خصص|anggaran|disisih|ngan sach|danh cho|butce|ayr[ıi]ld|bajeti|tengw|kasafin|\baka ware\b|預算|预算|予算|預留|预留|確保|撥款|拨款|बजट|बजेट|अलग रख|राखून ठेव|तरतूद|বাজেট|বরাদ্দ|بجٹ|مختص|బడ్జెట్|కేటాయి/u;
  const expense=/\b(?:spend|spent|spending|expenditures?|expenses?|outlays?|costs?|kharch\w*|gast\w*|depens\w*|ausgegeben|ausgaben|uitgegeven|uitgaven|menghabis\w*|pengeluaran|harca\w*|ilitumia|kilichotumika|matumizi|kashe)\b|werbeausgaben|advertentiekosten|\bgab\b.*\baus\b|\bgaf\b.*\buit\b|потрат|расход|انفق|انفاق|支出|開支|开支|花費|花费|花了|花多少|費用|费用|廣告費|广告费|広告費|使った|खर्च|ख़र्च|খরচ|خرچ|ఖర్చ/u;
  const revenue=/\brevenues?\b|(?<!staff |employee |inventory )\bturnover\b|sales income|from sales|ingres\w*.*ventas|umsatz|omzet|chiffre d['’]affaires|receita|pendapatan|doanh thu|sat[ıi]s geliri|mapato|kuɗin shiga|выручк|ايرادات|收入|營收|营收|銷售額|销售额|売上|बिक्री.*आय|महसूल|বিক্র.*আয়|امدنی|ఆదాయం/u;
  const net=/\bnet (?:profit|income|earnings|loss)\b|(?:profit|earnings) after (?:all |tax)|(?:profit.*after.*expenses|beneficio neto|benefice net|lucro liquido|nettogewinn|nettowinst|laba bersih|loi nhuan rong|net kar|faida halisi|ribar.*bayan.*cire)|чистая прибыль|صافي الربح|淨利|净利|純利|纯利|शुद्ध लाभ|निव्वळ नफा|নিট মুনাফা|خالص منافع|నికర లాభ/u;
  const goal=/\b(?:target\w*|aim\w*|goal\w*|objectif|meta)\b|目標|目标|लक्ष्य|هدف/u;
  const projected=/\b(?:forecast\w*|estimat\w*|projected|expect\w*|plans?|planned|planning|proposed|will|would|could|might|intend\w*|predict\w*|previs\w*)\b|預計|预计|預測|预测|見込|計劃|计划|估算|估計|估计|預估|预估|अनुमान|توقع/u;
  const denial=/\b(?:not|never|unknown|missing|unavailable|unreported|unconfirmed|undisclosed|pending|tbd|none|kein\w*|nicht|pas|aucun\w*|geen|niet|nao|belum|tidak|nahi|khong)\b|n['’]t\b|\bno (?:one|money|ads?|budget|profit|income|spend|revenue|data|figures?|amount|se gast\w*)\b|未|沒有|没有|並非|并非|不明|尚無|暂无|なかった|ません|नहीं|नाही|নয়|হয়নি|نہیں|نہ |لم |ليس |(?:^|\s)не\s/u;
  const ratio=/\b(?:roas|return on (?:ad|advertising) spend|profit margin|cost per|revenue per|per (?:visit\w*|customer|unit|click|order|person)|conversion rate)\b|利潤率|利润率|轉換率|转化率/u;
  function classify(s,hasCurrency){
    const ad=advertising.test(s)||/\b(?:radio|tv|television) (?:spots?|commercials?)\b/u.test(s);
    const ceiling=/\b(?:spending (?:ceiling|cap|limit)|spend cap|maximum (?:of|budget|spend)|budget cap|funding limit)\b/u.test(s);
    // A physical reservation is a count unless financial language also appears.
    const inventory=/\bhow many (?:\w+ ){0,2}(?:tickets?|seats?|rooms?|places?|tables?|sessions?|appointments?|time slots?)\b/u.test(s)&&
      !hasCurrency&&!/\b(?:money|budget|funds?|costs?|spend)\b/u.test(s);
    const capitalLimit=/\bcapital (?:spending|expenditure)\b/u.test(s)&&/\b(?:approved|authorized|authorised)\b/u.test(s)&&
      !/\b(?:actual|actually|incurred|paid|spent|versus|against|compared)\b/u.test(s);
    const budget=capitalLimit||allocation.test(inventory?s.replace(/\breserves?\b/gu,''):s)||ceiling;
    const paidProvider=hasCurrency&&/\bpaid (?:the |our )?(?:external |contract |visiting )?(?:instructors?|teachers?|trainers?|suppliers?|vendors?|contractors?|consultants?|staff)\b/u.test(s)&&
      !/\b(?:unpaid|outstanding|due|expected|estimated|budget|owed)\b/u.test(s);
    const settled=paidProvider||(/\b(?:invoices?|expenses?|bills?|shipping|freight)\b/u.test(s)&&
      /\b(?:paid|settled|payment|payments)\b/u.test(s))||
      (hasCurrency&&/\bpaid\s+(?:a total of )?(?:[a-z]{3}\s*|[$£€¥₹]\s*)?\d[^!?]{0,65}\bfor\b/u.test(s)&&
       !/\b(?:was|were|been|is|are) paid\b|\b(?:customers?|buyers?|visitors?|subscribers?) paid\b/u.test(s));
    const freight=/\b(?:freight|shipment|shipping)\b|運費|运费/u.test(s);
    const serviceFee=/(?:洗[滌涤]|[維维]修|[製制]作|播放|印刷|安[裝装])[費费]/u.test(s);
    const spend=!ceiling&&!capitalLimit&&(expense.test(s)||serviceFee&&!/收取|收入|[營营]收/u.test(s)||ad&&/\bchi\b/u.test(s)||settled||/實際支付|实际支付|已支付/u.test(s)||
      /\b(?:final charge|charged|amount billed|amount paid)\b/u.test(s)||
      (freight&&!budget&&(/運費|运费/u.test(s)||hasCurrency&&/\b(?:approved|authorized|authorised)\b/u.test(s))));
    // "Sales" can describe a count. Require a monetary denomination when the
    // source does not explicitly say revenue and exclude volume and unit prices.
    const unitSales=/\b(?:sales volume|units?|items?|orders?|pieces?|tickets?|each|per sale|price[ds]?|sold)\b|銷量|销量|售出/u;
    const earnings=revenue.test(s)||(hasCurrency&&/\bsales\b(?! tax\b)/u.test(s)&&!unitSales.test(s));
    const profit=net.test(s)||/扣除.{0,8}成本|成本扣除|扣除.{0,8}費用/u.test(s)?'net_profit':
      /\boperating profit\b|營業利潤|营业利润/u.test(s)?'operating_profit':/\bgross profit\b|毛利/u.test(s)?'gross_profit':
      /\bprofits?\b|利潤|利润/u.test(s)?'profit':null;
    const other=/\b(?:staff|payroll|travel|operating|shipping|rent|production|equipment|salary|salaries)\b|運費|运费|租金|薪金/u.test(s);
    const indirect=ratio.test(s)||/\b(?:time .*\b(?:spent|spend|spending)|(?:spent|spend|spending) (?:time|\d+ (?:hours?|minutes?|days?)))\b/u.test(s);
    // A plan can be the document reporting an approved allocation.
    // Leave forecast and proposed amounts subject to the projection check.
    const outlook=budget&&/\bapproved (?:capital )?budget\b/u.test(s)
      ?s.replace(/\bplan (?:sets|lists|records|states|shows)\b/gu,' '):s;
    const planned=goal.test(s)?'goal':projected.test(outlook)?'projection':null;
    const metrics=[];
    // Accounting events cannot substitute for one another. Only classify
    // collecting as a receipt when the request is explicitly monetary.
    if(/\b(?:write[- ]?offs?|(?:write|wrote|written|writing)\s+(?:\S+\s+){0,3}off)\b|撇帳|撇账|核銷呆帳|核销坏账|沖銷壞帳/u.test(s))
      metrics.push('write_off');
    if(/\b(?:(?:provisions?|allowance) for (?:bad|credit|doubtful|uncollectible|expected credit)|bad debt (?:reserve|provision)|potentially uncollectible|doubtful (?:debts?|accounts?|receivables?))\b|壞帳撥備|坏账准备|呆帳準備/u.test(s))
      metrics.push('provision');
    if(/收取.{0,38}安[裝装][費费]/u.test(s)||/\b(?:cash receipts?|cash collected|payments? received|money received|cash received|cash collections?)\b|實收款|实收款|收回款項|收回款项/u.test(s)||
       (/\bcollect(?:ed|ions?)?\b/u.test(s)&&(/\b(?:how much|money|payments?|cash|debt|fees?)\b/u.test(s)||hasCurrency)))
      metrics.push('receipts');
    if(earnings) metrics.push('revenue');
    if(profit) metrics.push(profit);
    if(budget) metrics.push(ad?'ad_budget':'budget');
    const afterExpenses=profit==='net_profit'&&/after.*expenses|ribar.*bayan.*cire/u.test(s);
    if(spend&&!indirect&&!afterExpenses) metrics.push(ad?'ad_spend':'cost');
    const ambiguousMetric=metrics.length>1||ad&&other&&(budget||spend);
    return {metric:ambiguousMetric||indirect?null:metrics[0]||null,ambiguousMetric,
      qualifier:planned,negated:denial.test(s),indirect};
  }
  // A day rate can answer a day-rate question, never a total-expense question.
  const daily=/\b(?:daily|per day|each day|a day)\b|每日|每天|按日/u;
  const rental=/\b(?:rental|rent|hire)\b|租金|租用|場租|场租/u;
  function dailyRent(query,text){
    const q=normalize(query),s=normalize(text);
    if(!daily.test(q)||!rental.test(q)||!daily.test(s)||!rental.test(s))return false;
    const a=analyze(q),b=analyze(s);
    return (!a.metric||a.metric==='cost')&&!a.ambiguousMetric&&!a.indirect&&!a.negated&&
      !a.qualifier&&!expenseScope(q,s)&&!/\b(?:revenue|budget|profit|total|deposit|paid|spent|income)\b/u.test(q)&&
      !a.ambiguousCurrency&&!b.ambiguousCurrency&&!!b.currency&&(!a.currency||a.currency===b.currency)&&
      !b.ambiguousMetric&&!b.negated&&!b.indirect&&!b.qualifier&&(!b.metric||b.metric==='cost')&&
      !/%|預算|预算|訂金|订金|押金|\b(?:total|deposit|budget)\b/u.test(s)&&
      amount(s.replace(/\b(?:per day|each day|a day)\b|每天|每日|按日/gu,' '));
  }
  function amount(s){
    // A percentage, bare calendar label or date alone is not a monetary total.
    if(/\d\s*(?:boats?|vehicles?|units?|stores?|people|members?|items?|visits?|clicks?|views?|orders?|days?|weeks?|months?|hours?|minutes?|tickets?|users?|staff|employees?|customers?)\b|\d\s*(?:人|日間|小時|天|名|次|件|位)/u.test(s)) return false;
    if(/\b(?:per (?:day|week|month|year|hour)|(?:rose|grew|fell|increased|decreased|declined|dropped|changed) by)\b|每天|每月|每日/u.test(s)) return false;
    const values=s.replace(/\b(?:order|invoice|booking|batch|reference)\s+(?:id\s*|no\.\s*|#\s*)?\d+\b/gu,' ')
      .replace(/\b\d{1,4}(?:[/-]\d{1,4}){1,2}\b|\d+\s*[年月日號号]/gu,' ')
      .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w* \d{1,2}\b|\b\d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\b/gu,' ')
      .replace(/\bq[1-4]\b/gu,' ');
    // Multiple candidate amounts need a human to resolve which one is relevant.
    const labeled=values.replace(iso,'¤');
    const totals=[...labeled.matchAll(/\d+(?:[.,]\d+)*/gu)].filter(m=>
      !/^(19|20)\d\d$/u.test(m[0])||
      /[$€£₹¤]\s*$/u.test(labeled.slice(0,m.index))||/^\s*¤/u.test(labeled.slice(m.index+m[0].length)));
    return totals.length===1;
  }
  function analyze(text){
    const s=typeof text==='string'?normalize(text):'';
    const money=currencies(s);
    return {...classify(s,money.hasCurrency),...money,hasAmount:amount(s)};
  }
  const unknown=reason=>({state:'unknown',reason});
  const beforeTax=/\b(?:(?:before|net of|excl(?:uding)?\.?) (?:sales tax|tax|vat)|pre[- ]tax|(?:tax|vat) excluded)\b|未稅|未税|不含稅|不含税/u;
  const afterTax=/\b(?:(?:after|incl(?:uding)?\.?|with) (?:sales tax|tax|vat)|post[- ]tax|(?:tax|vat) included)\b|(?<!不)含[稅税]/u;
  const itemTerms=text=>text.replace(/\b(?:exhibition|display|trade show) stands?\b/gu,'display stand')
    .replace(/\b(radio|tv|television) (?:spots?|ads?|adverts?|commercials?)\b/gu,'$1 advertising');
  // Apply item and tax checks to amounts only, independently of currency.
  function expenseScope(q,s){
    if(/\bcapital\b/u.test(q)&&!/\bcapital\b/u.test(s))return 'Check the capital allocation.';
    const channel=q.match(/\b(radio|television|tv)\b/u)?.[1];
    if(channel&&!s.split(/[^a-z]+/u).includes(channel))return 'Match the advertising channel.';
    if(beforeTax.test(q)&&(!beforeTax.test(s)||afterTax.test(s))||
       afterTax.test(q)&&(!afterTax.test(s)||beforeTax.test(s)))
      return 'Check whether the amount includes tax.';
    const quarter=q.match(/\b(first|second|third|fourth|final|last) quarter\b/u)?.[1];
    if(quarter){
      const index=['','first','second','third','fourth'].indexOf(quarter==='final'?'fourth':quarter);
      if(/\b(?:after|before) (?:the )?(?:(?:first|second|third|fourth|final|last) quarter|q[1-4])\b/u.test(s)||
         !(s.includes(quarter+' quarter')||index===4&&s.includes('final quarter')||index>0&&s.split(/\W+/u).includes('q'+index)))
        return 'Check the reporting quarter.';
    }
    // "Cost for fitting the seats" can be described as installation labour.
    // Bind the purchase item only on direct spend and payment questions.
    const tail=q.split(/\b(?:spend|spent|spending|paid)\s+(?:on|for) (?:the )?/u)[1];
    const item=tail?.split(/[,?!]|\.\s*| (?:in|during|before|after|excluding|including|last|this|for|over|without|with)\b/u)[0].trim();
    // The ad-spend classifier already recognises "ad", "ads" and "advertising".
    if(item&&/^[a-z][a-z -]*$/u.test(item)&&!/^(?:ads?|advertising)$/u.test(item)&&
       !(' '+itemTerms(s).replace(/[^a-z-]+/gu,' ')+' ').includes(' '+itemTerms(item)+' '))
      return 'Check which purchase the expense covers.';
    if(/設備|设备/u.test(q)&&!/(?:設備|设备|\bequipment\b)/u.test(s))return 'Check the purchased equipment.';
    return '';
  }
  // Capture the entire comparison instead of discarding its subject or direction.
  const changeQuestion=text=>text.match(/^(.+(?:同比|[環环]比)(?:增[長长]|下降|上升|下跌|增幅|降幅))了?多少[?？]?$/u)?.[1];
  const changeStatement=text=>text.match(/^(.+(?:同比|[環环]比)(?:增[長长]|下降|上升|下跌|增幅|降幅))了?\s*\d+(?:\.\d+)?\s*%[。.]?$/u)?.[1];
  function assess(query,text){
    const q=analyze(query);
    if(q.ambiguousMetric||q.ambiguousCurrency)
      return unknown('Clarify the requested metric or currency.');
    if(!q.metric&&!q.currency)
      return {state:'neutral',reason:'No explicit financial total or currency requested.'};
    if(q.negated||q.indirect) return unknown('Clarify the financial question.');
    const s=typeof text==='string'?normalize(text):'';
    const v=analyze(s);
    if(q.metric==='cost'||q.metric==='ad_spend'){
      const issue=expenseScope(normalize(query),s);
      if(issue)return unknown(issue);
    }
    const approval=/\b(?:approved|authorized|authorised)\b|獲批|获批|核准|批准/u;
    if(['cost','ad_spend'].includes(q.metric)&&(approval.test(s)||/\b(?:quoted?|estimated)\b/u.test(s))&&!approval.test(normalize(query))&&
       !/\b(?:paid|incurred|spent|settled|actually)\b|已付|實際|实际/u.test(s))
      return unknown('Approval alone does not establish an expense.');
    const unclearCurrency=v.ambiguousCurrency&&(!v.bareDollar||q.hasCurrency);
    // A change in a metric can be expressed as a percentage. Require the
    // entire subject, period, comparison and direction to match exactly.
    const change=changeQuestion(normalize(query));
    if(change&&q.metric&&q.metric===v.metric&&q.qualifier===v.qualifier&&!q.hasCurrency&&!v.hasCurrency&&
       !v.ambiguousMetric&&!v.negated&&!v.indirect&&!unclearCurrency&&
       changeStatement(s)===change)
      return {state:'match',reason:'The source states the requested percentage change.'};
    if(v.ambiguousMetric||unclearCurrency||v.indirect||v.negated||/[?？؟%％]/u.test(s)||
       /\b(?:rose|fell|increased|declined|grew|decreased|dropped) by\b/u.test(s))
      return unknown('Choose a single affirmative amount with unambiguous units.');
    if(q.currency&&v.currency&&q.currency!==v.currency)
      return {state:'mismatch',reason:'The stated currency differs from the requested currency.'};
    if(q.currency&&q.hasAmount){
      const numbers=t=>Array.from(t.matchAll(/\d+(?:[.,]\d+)*/gu),m=>m[0]);
      const requested=numbers(normalize(query));
      if(requested.length===1 && !numbers(s).includes(requested[0]))
        return {state:'mismatch',reason:'Check the requested amount.'};
    }
    if(q.metric&&v.metric&&q.metric!==v.metric){
      if((q.metric==='ad_budget'&&v.metric==='budget')||
         (q.metric==='ad_spend'&&v.metric==='cost'&&!/\b(?:operating|travel|rent|staff|shipping|equipment|salary)\b/u.test(s))||
         (q.metric==='net_profit'&&v.metric==='profit'))
        return unknown('The amount lacks the requested qualifier.');
      return {state:'mismatch',reason:'The amount describes a different financial metric.'};
    }
    if(q.qualifier!==v.qualifier)
      return unknown('Check whether the amount is a goal, a projection or a reported figure.');
    const statements=s.split(/[;；。！？؟۔।॥\r\n]+|(?<!\d)\.|\.(?!\d)/u);
    if(!statements.some(part=>{
      const a=analyze(part);
      const rate=dailyRent(query,part);
      const listedRent=rental.test(normalize(query))&&/租金/u.test(part)&&!!a.currency&&
        !a.metric&&!/\b(?:paid|pay|spent|total)\b|總計|合計/u.test(normalize(query))&&
        !/預算|预算|押金|訂金|订金|估[計计]|預計|预计/u.test(part);
      return (a.hasAmount||rate)&&(!q.metric||a.metric===q.metric||q.metric==='cost'&&listedRent)&&
        (!q.currency||a.currency===q.currency);
    })) return unknown('Find a direct amount with the requested metric and currency together.');
    return {state:'match',reason:'The stated metric and currency pass screening. Verify context and period.'};
  }
  const api={analyze,assess,changeQuestion,changeStatement,dailyRent};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else window.ToneMetrics=api;
})();
