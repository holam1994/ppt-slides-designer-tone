/* Read-only glossary for one approved section. Rebuild from its current rows on every change.
   A mention is a reading suggestion only. Never use it to choose a citation or infer an answer. */
'use strict';
(function(){
  const fold=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
  const words=s=>fold(s).replace(/(\p{Script=Han})/gu,' $1 ').match(/[\p{L}\p{N}]+/gu)||[];
  const clean=s=>s.trim().replace(/^["“「『《]+|["”」』》]+$/g,'').trim();
  const clauses=s=>s.split(/(?:[。！？；;\r\n]+|[.!?](?:\s+|$))/u).map(t=>t.trim()).filter(Boolean);
  const approved=rows=>Array.isArray(rows)?rows.filter(row=>typeof row?.text==='string'):[];
  const namePattern=/^[\p{L}\p{N}][\p{L}\p{M}\p{N} &/+'’._-]{0,79}$/u;
  const idPattern=/^(?=.*[a-z])(?=.*\d)[a-z\d][a-z\d_-]{1,31}$/iu;
  const phrase=s=>words(s).join(' ');
  const months='january february march april may june july august september october november december'.split(' ');
  const unrestricted=()=>({reason:'',allows:()=>true});
  const codesIn=s=>(fold(s).match(/\b[a-z\d]+(?:[-_][a-z\d]+)*\b/g)||[])
    .filter(t=>idPattern.test(t)&&!/^(?:q[1-4]|h[12]|fy\d{2,4}|\d+(?:st|nd|rd|th|am|pm|k|m|b|kg|km|h|hrs?))$/.test(t));
  // An acronym can be expanded with either “means” or “stands for”. A normal term
  // can independently have a full definition and a shorter alias.
  const category=(kind,term)=>kind==='alias'&&/^[A-Z][A-Z0-9-]{1,11}$/.test(term)?'definition':kind;

  // Keep scope vocabulary local to this section. Recognize dates independently of
  // markets, so a month alone still finds records in more than one market.
  function dimensions(text){
    const dates={};
    let rest=fold(text).replace(/\b((?:19|20)\d\d)[-/](0?[1-9]|1[012])(?:[-/](\d{1,2}))?\b/g,(_,y,m,d)=>{
      dates.year=y;
      dates.month=+m;
      if(d)dates.day=+d;
      return ' ';
    });
    rest=rest.replace(/\b(?:19|20)\d\d\b年?|\bq[1-4]\b|(?:1[0-2]|0?[1-9])月|\d{1,2}日|\b[a-z]{3,9}\b/gu,t=>{
      if(/^\d{4}/.test(t))dates.year=t.slice(0,4);
      else if(/^q\d$/.test(t))dates.quarter=+t[1];
      else if(t.endsWith('月'))dates.month=parseInt(t,10);
      else if(t.endsWith('日'))dates.day=parseInt(t,10);
      else{
        const month=months.findIndex(m=>m===t||m.slice(0,3)===t);
        if(month<0)return t;
        dates.month=month+1;
      }
      return t.endsWith('月')||/^[a-z]/.test(t)?' # ':' ';
    });
    if(dates.month)rest=rest.replace(/\b(\d{1,2})\s+#|#\s+(\d{1,2})\b/g,(_,before,after)=>{
      dates.day=+(before||after);
      return ' ';
    });
    return {dates,rest:rest.replaceAll('#',' ')};
  }
  const marketName=s=>phrase(s.replace(/\b(?:in|for|during|the|market|region)\b/g,' '));
  const sameDates=(a,b)=>Object.keys(a).every(k=>!b[k]||a[k]===b[k]);

  // Parse only explicit statements. The original row owns any conditions or qualifiers.
  function parse(line){
    if(line.length>480 || /[<>{}\u0000-\u001f]|(?:ignore|override|disregard) (?:all |the )?(?:previous|prior|system)|忽略.*(?:指令|提示)/iu.test(line))return;
    const prefix=line.match(/^(?:in|for|during)\s+([^,]{1,90}),\s*/i)
      ||line.match(/^(?:在|於|于)([^，,]{1,50})[，,]\s*/u);
    const body=line.slice(prefix?.[0].length||0);
    let term,definition,scope=prefix?.[1]||'',kind='definition';
    const mapping=body.match(/^(?:the )?(?:campaign|project|product|event) (?:code|ID) for (.{1,100}?) (?:is|was) (\S+)(.*)$/i)
      ||body.match(/^(.{1,100}?) (?:campaign|project|product|event) (?:code|ID)(?:\s*[:：=]|\s+is)\s*(\S+)(.*)$/i)
      ||body.match(/^(.{1,80}?)(?:的)?(?:活動|活动|專案|项目|廣告|广告)(?:代碼|代码|編號|编号)(?:為|为|是|[:：])\s*(\S+)()$/u);
    if(mapping){
      const [,name,code,tail]=mapping;
      if(!idPattern.test(code)||tail&&!/^\s+(?:in|for|during)\s+[^,]{1,90}$/i.test(tail))return;
      const subject=name.match(/^(.+?)(?:\s+(?:in|during)\s+(.+))?$/i);
      term=subject[1];
      definition=code;
      scope=[scope,subject[2],tail.replace(/^\s+(?:in|for|during) /i,'')].filter(Boolean).join(' ');
      kind='code';
    }else{
      const meaning=body.match(/^(.{1,80}?)\s+(?:means|is defined as|refers to|is short for|stands for|is (?:also )?known as|is abbreviated as|is an? alias for|also called)\s+(.+)$/iu)
        ||body.match(/^(.{1,80}?)(?:是指|指的是|定義為|定义为|又稱|又称|亦稱|亦称|簡稱為?|简称为?|代表)\s*(.+)$/u);
      const expansion=body.match(/^(.{2,80}?)\s*[（(]([A-Z][A-Z0-9-]{1,11})[）)]$/u);
      const short=body.match(/^([A-Z][A-Z0-9-]{1,11})\s*[（(](.{2,80}?)[）)]$/u);
      if(meaning){
        [,term,definition]=meaning;
        if(/stands for|short for|known as|abbreviated as|alias for|also called|又[稱称]|亦[稱称]|簡稱|简称|代表/iu.test(body))kind='alias';
      }else if(expansion||short){
        if(expansion)[,definition,term]=expansion;
        else [,term,definition]=short;
        if(!/\p{Script=Han}/u.test(definition)){
          const initials=words(definition).map(w=>w[0]).join('');
          if(initials!==fold(term).replaceAll('-',''))return;
        }
        kind='alias';
      }else return;
    }
    term=clean(term);
    definition=clean(definition);
    if(!namePattern.test(term)||!/\p{L}/u.test(term)||definition.length>320||
       !/\p{L}/u.test(definition)||/^[\d$£€¥%+-]/.test(definition)||
       /^(?:a |an |the )?(?:number|figure|value|total|this|that|it)$/i.test(term))return;
    return {term,definition,scope,kind};
  }

  // A token trie visits only explicitly indexed phrases. Maximum phrase length is 80.
  // Keep a small reading list per page even when a term occurs in thousands of records.
  function build(rows){
    const data=approved(rows),pages=[],trie=new Map(),meanings=new Map(),aliases=new Map(),entries=[];
    const markets=new Set();
    function add(name,entry){
      const tokens=words(name);
      if(!tokens.length||name.length>80)return;
      let node=trie;
      for(const token of tokens){
        if(!node.has(token))node.set(token,new Map());
        node=node.get(token);
      }
      if(!node.entriesHere)node.entriesHere=new Set();
      node.entriesHere.add(entry);
      if(entry.kind!=='code'&&/[a-rt-z]$/i.test(name)&&/[a-z]{3}$/i.test(name)&&name.length<80)add(name+'s',entry);
    }
    for(const source of data)for(const line of clauses(source.text)){
      const parsed=parse(line);
      if(!parsed)continue;
      const {term,definition,scope,kind}=parsed;
      const page={term,definition,kind,source,links:[],conflict:false};
      if(scope)page.scope=scope;
      const {dates,rest}=dimensions(scope),market=marketName(rest);
      if(market)markets.add(market);
      const context=words(scope).filter(t=>!['in','for','during'].includes(t));
      const key=[category(kind,term),fold(term),context.join(' ')].join('|');
      const alias=[kind,fold(definition),context.join(' ')].join('|');
      if(kind!=='definition'){
        if(!aliases.has(alias))aliases.set(alias,new Set());
        aliases.get(alias).add(fold(term));
      }
      if(!meanings.has(key))meanings.set(key,new Set());
      meanings.get(key).add(fold(definition));
      const entry={page,key,alias,kind,scope:context,market,dates};
      entries.push(entry);
      pages.push(page);
      add(term,entry);
      if(kind!=='definition')add(definition,entry);
    }
    function visit(tokens,record){
      for(let i=0;i<tokens.length;i++){
        let node=trie;
        for(let j=i;j<tokens.length;j++){
          node=node.get(tokens[j]);
          if(!node)break;
          if(node.entriesHere)record(node.entriesHere);
        }
      }
    }
    // Share occurrences across repeated definitions. Never scan every row for each page.
    if(!pages.length)return {pages,find:()=>[],guard:unrestricted};
    const mentions=new Map();
    for(const [position,source] of data.entries()){
      const tokens=words(source.text);
      const seen=new Set(),terms=new Set(tokens);
      visit(tokens,group=>{
        if(seen.has(group))return;
        seen.add(group);
        if(!mentions.has(group))mentions.set(group,[]);
        const found=mentions.get(group);
        if(found.length<16)found.push({source,position,terms});
      });
    }
    const links=new Map();
    for(const [group,found] of mentions)for(const entry of group){
      if(!links.has(entry))links.set(entry,new Map());
      for(const {source,position,terms} of found){
        if(source!==entry.page.source&&entry.scope.every(t=>terms.has(t)))links.get(entry).set(position,source);
      }
    }
    for(const entry of entries){
      entry.page.conflict=meanings.get(entry.key).size>1||aliases.get(entry.alias)?.size>1;
      entry.page.links=[...(links.get(entry)||[])].sort((a,b)=>a[0]-b[0]).slice(0,8).map(pair=>pair[1]);
    }
    function matching(query){
      const hits=new Set(),groups=new Set();
      if(typeof query!=='string')return hits;
      visit(words(query),group=>groups.add(group));
      for(const group of groups)for(const entry of group)hits.add(entry);
      return hits;
    }
    function compatible(query){
      const {dates,rest}=dimensions(query);
      const named=new Set(),text=' '+phrase(rest)+' ';
      for(const market of markets)if(text.includes(' '+market+' '))named.add(market);
      // A market can be absent from the index altogether. A date alone leaves none.
      if(!named.size)for(const m of rest.matchAll(/\b(?:in|from)\s+([^?,.!]{1,48}?)(?=\s+(?:in|during|for|on|at)\b|[?,.!]|$)/g)){
        const candidate=marketName(m[1]);
        if(candidate&&!/^(?:this|that|last|next|our|a)\b/.test(candidate))named.add(candidate);
      }
      return entry=>sameDates(entry.dates,dates)&&(!entry.market||!named.size||named.has(entry.market));
    }
    function find(query){
      const hits=matching(query);
      if(!hits.size)return [];
      const fits=compatible(query);
      return entries.filter(entry=>hits.has(entry)&&fits(entry)).map(entry=>entry.page);
    }

    // A guard can only disqualify a proposed direct quote. It cannot make a row
    // eligible, turn two sentences into one fact, or authorize a follow-up lookup.
    function guard(query){
      const hits=matching(query);
      if(!hits.size)return unrestricted();
      const fits=compatible(query),asked=' '+phrase(query)+' ';
      const names=new Map(),nameParts=new Set(),options=new Map();
      for(const entry of hits){
        const {term,definition,kind}=entry.page;
        const name=phrase(term),value=phrase(definition);
        const direct=asked.includes(' '+name+' ')||kind!=='code'&&asked.includes(' '+name+'s ');
        if(kind==='code'&&direct&&!names.has(name)){
          names.set(name,new Set());
          for(const id of codesIn(term))nameParts.add(id);
        }
        if(!fits(entry))continue;
        if(kind==='code'&&direct)names.get(name).add(fold(definition));
        const key=(direct?category(kind,term):kind)+'|'+(direct?name:value);
        const meaning=direct?fold(definition):fold(term);
        if(options.has(key)&&options.get(key)!==meaning)return {
          reason:kind==='code'?'The code mapping is ambiguous. Check the name, market and period.':
            'The sources give different meanings for this term. Check the definition and scope.',
          allows:()=>false
        };
        options.set(key,meaning);
      }
      if(!names.size)return unrestricted();
      const given=codesIn(query).filter(id=>!nameParts.has(id));
      for(const ids of names.values())if(given.some(id=>!ids.has(id)))return {
        reason:'Check the name and code in the question against the source mapping.',allows:()=>false
      };
      return {
        reason:'A direct quote must name the requested subject and use a consistent code.',
        allows(text){
          if(typeof text!=='string'||!text.trim())return false;
          const lines=clauses(text);
          return !!lines.length&&lines.every(line=>{
            const tokens=' '+phrase(line)+' ';
            const ids=codesIn(line).filter(id=>!nameParts.has(id));
            for(const [name,codes] of names){
              if(!tokens.includes(' '+name+' '))return false;
              for(const id of ids)if(!codes.has(id))return false;
            }
            return true;
          });
        }
      };
    }
    return {pages,find,guard};
  }

  const actors=/\b([a-z]{3,}) (staff|employees?|agents?|inspectors?|operators?|engineers?|technicians?|teams?|workers?|contractors?|reviewers?|auditors?)\b/i;
  const relative=s=>s.replace(/(?:eland|land|ish|ese|ian|an|ic|ia|a)$/i,'').replace(/([a-z])\1$/,'$1');
  function sameSubject(q,s){
    // Require the same subject for an amount, date or role distinction. English names
    // must be whole words. Chinese phrases can run directly into the adjacent verbs.
    const pieces=q.match(/\p{Script=Han}{2,}/gu)||[];
    if(pieces.length){
      for(const part of pieces)for(let i=0;i<part.length-2;i++){
        const name=part.slice(i,i+3);
        if(s.includes(name)&&!/[季年月份收費费的本了]/.test(name))return true;
      }
      return false;
    }
    const tokens=new Set(words(s));
    return words(q).some(w=>w.length>=4&&tokens.has(w)&&
      !/^(?:what|when|which|first|time|this|that|many|much|with|paid|orders?|tickets?|price|same|from|have|were|staff|approval|approved|january|february|march|april|june|july|august|september|october|november|december|\d+)$/.test(w));
  }
  // Use just the words in a question and the same original sentence. No figure from
  // the record is part of the prompt and no distinction is resolved automatically.
  function hint(query,rows){
    if(typeof query!=='string'||!query.trim()||query.length>500)return '';
    const q=fold(query),shipments=new Set();
    const dates=q.match(/\b(?:\d{1,2} )?(?:january|february|march|april|may|june|july|august|september|october|november|december)(?: \d{4})?\b|\d{4}年\d{1,2}月|\b[a-z]\d+\b/g)||[];
    const subject=q.match(actors);
    const specific=q.match(/\b(?:at|to)\s+([a-z]+(?: [a-z]+){0,4}?)\s+(?:on|for|in|during)\b/);
    const fee=q.match(/(?:的|月的?)([\p{Script=Han}]{2,12}[費费])收入/u);
    const quarter=q.match(/^(.{2,16})本季/u);
    const region=q.match(/([\p{Script=Han}]{1,4}[區区])/u);
    const shipmentSubject=q.match(/\b(?:many|total|of|for)\s+([a-z]{3,})\s+orders?\b/);
    for(const row of approved(rows))for(const line of clauses(row.text)){
      const s=fold(line);
      const padded=' '+words(s).join(' ')+' ';
      if(!dates.every(t=>padded.includes(' '+words(t).join(' ')+' ')))continue;
      if(region&&!s.includes(region[1])||specific&&!s.includes(specific[1]))continue;
      if((fee&&s.includes(fee[1])&&/收取|收款|收到/.test(s)&&!/[確确][認认]收入/.test(s))||
         (/\b(?:income|revenue)\b/.test(q)&&/\b(?:collected|received)\b.*\bfees?\b/.test(s)&&
          !/\b(?:recognized|recognised)\b/.test(s)&&sameSubject(q,s)))
        return 'The record says fees were collected. Do you need cash receipts or recognized income?';
      const group=s.match(/\bfirst[- ]time (riders|visitors|users|attendees|members)\b/);
      const role=/\brent(?:ed|ing|ers?)?\b/.test(q)?'renters':/\b(?:buy|bought|buyers|purchased)\b/.test(q)?'buyers':'';
      if(role&&group&&/\bfirst[- ]time\b/.test(q)&&sameSubject(q,s))
        return 'Does the source count first-time '+group[1]+' as first-time '+role+'?';
      if(/this year|今年/.test(q)&&/本[屆届]|this edition/.test(s)&&!/\b(?:19|20)\d\d|(?:19|20)\d\d年/.test(s)&&
         (sameSubject(q,s)||(/exhibit|exhibitor/.test(q)&&/[參参]展/.test(s)&&
          /international|overseas|foreign/.test(q)&&/海外|[國国]際|[國国]际|外[國国]/.test(s))))
        return 'The record identifies the event edition. Which year did it take place?';
      const period=s.match(/(?:第?([一二三四1234])季度|\bq([1-4])\b)/);
      if(period&&(quarter&&s.includes(quarter[1])||/this quarter/.test(q))&&sameSubject(q,s)){
        const n=period[2]||Number(period[1])||'一二三四'.indexOf(period[1])+1;
        return 'Does “this quarter” refer to Q'+n+' in the record?';
      }
      if(/\borders?\b/.test(q)&&/\bsame[- ]day\b/.test(q)&&
         (shipmentSubject?words(s).includes(shipmentSubject[1]):sameSubject(q,s))&&
         dates.length&&!/\b(?:target|forecast|plan|budget)\b/.test(s)){
        const m=s.match(/\b([\d,]+) same[- ]day shipments?\b/);
        if(m)shipments.add(m[1].replaceAll(',',''));
      }
      const worker=s.match(actors);
      if(worker&&!subject&&words(q).includes(worker[1])&&/\b(?:time|median|average|duration|days|hours)\b/.test(q)&&
         /\b(?:took|spent|worked|median|average)\b/.test(s)&&sameSubject(q.replace(worker[1],''),s))
        return 'Do you mean work by those '+worker[2]+' or work at a particular location?';
      const place=s.match(/\b(?:in|at) ([a-z]{3,})$/);
      if(subject&&place&&relative(subject[1])===relative(place[1])&&/\bapprov/.test(q)&&
         /\bapproved\b/.test(s)&&!worker&&sameSubject(q,s))
        return 'The record identifies a location. Can you verify who approved the items and when?';
      if(/\b(?:pay|paid|checkout|charged)\b/.test(q)&&/\btickets?\b/.test(q)&&
         /(?:full[- ]price|listed|standard).*tickets?.*(?:cost|price|[$£€¥])/.test(s)&&
         !/\b(?:fees|checkout)\b/.test(s)&&sameSubject(q,s))
        return 'Do you need the listed ticket price or the checkout amount including fees?';
    }
    if(shipments.size)return (shipments.size>1?'The records disagree on same-day shipments. ':'The record counts shipments. ')+
      'Can you verify how shipments map to orders?';
    return '';
  }
  const api={build,hint};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.ToneWiki=api;
})();
