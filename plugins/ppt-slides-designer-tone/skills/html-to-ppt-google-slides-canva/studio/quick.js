/* Read-only, extractive answers. No model, network, edit ticket or side effects. */
'use strict';
(function(){
  const localCopy={
    en:['I found different figures. Compare the original records before using a number.',
        'I couldn’t confirm that in these files. Try naming the subject and date, or add another source.',
        'I found related text. Check the date, subject and measure before using it.',
        'These records need a closer look. They may describe different things.'],
    hant:['找到不同數字。請先比較原文，確認統計範圍是否相同。','這些資料未能確認答案。請補充對象、日期或另一份記錄。',
      '找到相關原文。使用前請核對日期、對象和統計項目。','這些記錄可能指不同的事情，請先核對原文。'],
    hans:['找到不同数字。请先比较原文，确认统计范围是否相同。','这些资料无法确认答案。请补充对象、日期或另一份记录。',
      '找到相关原文。使用前请核对日期、对象和统计项目。','这些记录可能指不同的事情，请先核对原文。']
  };
  function messages(q){
    if(!/\p{Script=Han}/u.test(q)||/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(q))return localCopy.en;
    return /[个这购时号间么几为费过问访录应业发会预订际区场车讲总书灯动数观奖语]/u.test(q)?localCopy.hans:localCopy.hant;
  }
  // An event's date can identify the recording without dating its views.
  // Return the recorded figure with that distinction. Never qualify it for an edit.
  function recording(q,rows){
    const match=q.match(/^how many (views|plays) did (?:the |our )?([\p{L}-]+(?: [\p{L}-]+){0,3} (?:recording|video|replay)) (?:get|receive|have) (?:in|during) ([a-z]+ (?:19|20)\d\d)\??$/iu);
    if(!match)return null;
    const possible=[];
    for(const row of rows){
      const m=row.text.match(/^(?:the |our )?([a-z]+ (?:19|20)\d\d) ([\p{L}-]+(?: [\p{L}-]+){0,3} (?:recording|video|replay)) (?:received|had|got|recorded) (\d+(?:,\d{3})*) (views?|plays?)\.?$/iu);
      if(m&&m[1].toLowerCase()===match[3].toLowerCase()&&m[2].toLowerCase()===match[2].toLowerCase()&&
         m[4].toLowerCase().replace(/s$/,'')===match[1].toLowerCase().replace(/s$/,'')){
        possible.push({row,count:m[3]+' '+m[4]});
      }
    }
    if(!possible.length||possible.length!==rows.length)return null;
    if(new Set(possible.map(x=>x.count)).size>1)return {kind:'conflict',text:localCopy.en[0],sources:possible.map(x=>x.row)};
    return {kind:'check',text:possible[0].count+'. The date identifies the recording. The viewing period isn’t stated.',sources:[possible[0].row]};
  }
  function check(db,query,rows){
    const m=messages(query);
    const scan=db.scanSection(query);
    const checked=scan?.screened||0;
    const result=(kind,text,sources=[])=>({kind,text,sources,checked});
    if(!scan)return result('missing',m[1]);
    if(scan.alternatives>0)return result('conflict',m[0],scan.examples);
    const matches=rows.slice(0,3).map(r=>db.previewQuote(query,r.id)).filter(Boolean);
    const sources=matches.map(x=>x.source);
    const valid=matches.flatMap(({source,quotes})=>[...new Set(quotes.filter(q=>q.eligible).map(q=>q.body))].map(body=>({source,body})));
    const cited=Array.from(new Map(valid.map(v=>[v.source.id,v.source])).values());
    const byText=new Set(valid.map(v=>v.body.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ')));
    if(byText.size>1)return result('check',m[3],sources);
    const media=recording(query,sources);
    if(media&&!valid.length)return {...media,checked};
    if(valid.length){
      if(scan.sensitive||media||sources.length>cited.length)return result('check',m[2],sources);
      return result('answer',valid[0].body,cited);
    }
    if(sources.length)return result('check',db.clarification(query)||m[2],sources);
    return result('missing',db.clarification(query)||m[1]);
  }
  // Localize the result labels, never translate or reformat quoted evidence.
  function labels(query,kind,sourceCount,checked,citations){
    const lang=messages(query);
    if(lang===localCopy.en)return null;
    const simple=lang===localCopy.hans;
    const titles=simple?
      {answer:'原文给出的答案',check:'请先核对原文',missing:'资料不足',conflict:'记录中的数字不同'}:
      {answer:'原文給出的答案',check:'請先核對原文',missing:'資料不足',conflict:'記錄中的數字不同'};
    const summary=simple?
      '已查找 '+sourceCount+' 份资料 · 检查 '+checked+' 段 · 引用 '+citations+' 段':
      '已查找 '+sourceCount+' 份資料 · 檢查 '+checked+' 段 · 引用 '+citations+' 段';
    return {title:titles[kind],summary,lang:simple?'zh-Hans':'zh-Hant'};
  }
  const api={check,labels};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.ToneQuick=api;
})();
