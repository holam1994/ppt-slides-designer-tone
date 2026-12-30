/* Local, deterministic editorial suggestions. A proposal never edits the source. */
(() => {
  'use strict';
  function check(ok,message) { if (!ok) throw Error(message); }
  function field(value,max,required=true) {
    check(typeof value==='string' && value.length<=max && (!required || value.trim()) &&
      !/[\x00-\x1f\u202a-\u202e\u2066-\u2069\uD800-\uDFFF]/u.test(value),
      'Use one line of plain text, up to '+max+' characters.');
    return value.trim();
  }
  function strategy(raw) {
    check(['approval','results','explain'].includes(raw?.audience),'Choose a presentation goal.');
    return {audience:raw.audience,goal:field(raw.goal===undefined?'':raw.goal,140,false),
      ...(raw.who===undefined?{}:{who:field(raw.who,90)})};
  }
  const rowLimit=100;
  function exhibit(raw,slotCount=2) {
    const data=visualData(raw);
    if (raw.slot!==undefined) {
      check(Number.isInteger(raw.slot) && raw.slot>=0 && raw.slot<slotCount,
        'Choose an existing picture to replace.');
      data.slot=raw.slot;
    }
    return data;
  }
  function visualData(raw) {
    const steps=raw?.kind==='steps';
    if (window.ToneCharts?.get(raw?.kind)) {
      check(['Observed','Target','Estimate','Plan'].includes(raw.basis),'Choose what the figures represent.');
      return window.ToneCharts.verify(raw,field);
    }
    check(['bars','table','steps'].includes(raw?.kind),'Choose a visual format.');
    check(['Observed','Target','Estimate','Plan'].includes(raw.basis),'Choose what the figures represent.');
    check(Array.isArray(raw.rows) && raw.rows.length>=2 && raw.rows.length<=(steps?4:rowLimit),
      steps?'Use two to four steps.':'Use 2 to '+rowLimit+' rows.');
    const unit=steps?'':field(raw.unit,10);
    const labels=new Set();
    const rows=raw.rows.map(row=>{
      const label=field(row?.label,18);
      const key=label.normalize('NFKC').toLowerCase();
      check(!labels.has(key),'Give each row a different label.');
      labels.add(key);
      check(!label.includes('|') && !(steps && String(row.value).includes('|')),'Keep separators out of labels and instructions.');
      if (steps) return {label,value:field(row.value,32)};
      const v=row.value;
      check(Number.isFinite(v) && v>=0 && v<=999999 && Number(v.toFixed(2))===v,
        'Use nonnegative values up to 999999 with at most two decimal places.');
      return {label,value:v};
    });
    check(raw.kind!=='bars' || rows.some(r=>r.value>0),'For all-zero values, use a table.');
    const result={kind:raw.kind,title:field(raw.title,38),source:field(raw.source,48),basis:raw.basis,unit,rows};
    if (!steps && raw.focus!==undefined) {
      const focus=field(raw.focus,18,false);
      check(!focus || rows.some(r=>r.label===focus),'Choose an existing row to highlight.');
      result.focus=focus;
      if (raw.whole===true) {
        check(!isRate(unit) && rows.some(r=>r.value>0),'Only add counts that make one nonzero total.');
        result.whole=true;
      }
      if (raw.annotation) result.annotation=field(raw.annotation,44);
    }
    return result;
  }
  // A single data edit controls every continuation. Keep the complete rows in
  // the project and split only for viewing, presenting and exporting.
  function paginate(slide) {
    const x=slide.exhibit;
    const limit=x?.kind==='bars'?7:x?.kind==='table'?10:0;
    if (!limit || x.rows.length<=limit) return [slide];
    const count=x.rows.length, pages=Math.ceil(count/limit);
    const peak=Math.max(...x.rows.map(r=>r.value));
    // Balance the last page rather than leaving one entry on a slide alone.
    return Array.from({length:pages},(_,i)=>{
      const rows=x.rows.slice(Math.ceil(i*count/pages),Math.ceil((i+1)*count/pages));
      const exhibit={...x,rows,page:i+1,pages,peak};
      if (x.focus && !rows.some(r=>r.label===x.focus)) {
        delete exhibit.focus;
        delete exhibit.annotation;
      }
      return {...slide,exhibit};
    });
  }
  function frames(section) {
    let folio=0;
    return section.slides.flatMap(slide=>paginate(slide).map((_,i)=>({slide,section,part:i,folio:++folio})));
  }
  function view({slide,part,folio}) {
    return {...paginate(slide)[part],folio};
  }
  // A question can reorder suggestions. Its text is private and never copied
  // to the slide. Captions come only from validated, visible row values.
  function isRate(unit) { return /^(%|％|percent|percentage|pct|pp|百分比)$/i.test(unit); }
  function messages(x,whole=false,question='') {
    if (x.kind==='steps') return [];
    if (window.ToneCharts?.get(x.kind)) return window.ToneCharts.messages(x,question);
    const rows=x.rows, result=[];
    const rate=isRate(x.unit);
    const prefix=x.basis==='Observed'?'':x.basis+' · ';
    const fmt=v=>rate && !/^pp$/i.test(x.unit)?v+'%':v+' '+x.unit;
    const scaled=r=>Math.round(r.value*100);
    const sum=rows.reduce((a,r)=>a+scaled(r),0);
    const add=(id,focus,title,note='')=>{
      if (note.length>44 || prefix.length+title.length>90) return;
      result.push({id,focus,title:prefix+title,annotation:note});
    };
    const sorted=[...rows].sort((a,b)=>b.value-a.value);
    const high=sorted[0], low=sorted.at(-1);
    if (high.value===low.value) {
      add('equal','','All '+rows.length+' entries are equal at '+fmt(low.value),'Same value across all rows');
    } else {
      for (const [id,r] of [['highest',high],['lowest',low]]) {
        const tied=rows.filter(v=>v.value===r.value);
        if (tied.length===1) add(id,r.label,r.label+' has the '+id+' value at '+fmt(r.value),
          r.label+' · '+fmt(r.value));
        else add(id,'',tied.length+' entries tie for '+id+' at '+fmt(r.value),'Tied at '+fmt(r.value));
      }
    }
    if (whole && !rate && sum>0) rows.forEach((r,i)=>{
      const share=scaled(r)*100/sum;
      const percent=share>0&&share<0.1?'<0.1%':share<100&&share>99.9?'>99.9%':Number(share.toFixed(1))+'%';
      add('share-'+i,r.label,r.label+' accounts for '+percent+' of the total',
        r.value+' of '+sum/100+' '+x.unit+' · '+percent);
    });
    rows.forEach((r,i)=>{
      add('row-'+i,r.label,r.label+' · '+fmt(r.value));
      // Keep every row available without producing thousands of comparisons.
      if (rows.length>10) return;
      rows.forEach((b,j)=>{
        if (i===j || r.value===b.value) return;
        const delta=Math.abs(scaled(r)-scaled(b))/100;
        const size=delta+' '+(rate?'percentage points':x.unit);
        const relation=r.value>b.value?'above':'below';
        add('gap-'+i+'-'+j,r.label,r.label+' is '+size+' '+relation+' '+b.label,
          (r.value>b.value?'+':'−')+delta+' '+(rate?'pp':x.unit)+' vs '+b.label);
      });
    });
    // Prefer a relevant comparison, without defining high or low as good.
    const q=question.normalize('NFKC').toLowerCase();
    // "West" must not match "fewest". Keep adjacent CJK characters searchable.
    const namesRow=label=>{
      if (!label) return false;
      const name=label.normalize('NFKC').toLowerCase();
      const part=/[\p{Script=Latin}\p{Number}_]/u;
      for (let i=q.indexOf(name);i>=0;i=q.indexOf(name,i+1)) {
        if (part.test(name[0]) && part.test(q[i-1]||'')) continue;
        if (part.test(name.at(-1)) && part.test(q[i+name.length]||'')) continue;
        return true;
      }
      return false;
    };
    const score=m=>Number(namesRow(m.focus)?4:0)
      + (m.id==='lowest' && /lower|cheapest|cost|lowest|least|fewest|smallest|最低|成本|最少/.test(q)?3:0)
      + (m.id.startsWith('gap-') && /gap|difference|compare|versus|差|比較|比较/.test(q)?2:0)
      + (m.id.startsWith('share-') && /share|proportion|占比|佔比/.test(q)?3:0);
    result.sort((a,b)=>score(b)-score(a));
    return result;
  }
  // A wording check, not an inference about the author's study design.
  function suggestsCause(x,copy) {
    if (x.basis!=='Observed' || x.kind==='steps') return false;
    return copy.normalize('NFKC').split(/[.!?。！？\n]/u).some(sentence=>{
      const text=sentence.replace(/\b(?:did not|didn't|does not|doesn't|cannot|can't|could not|may|might|could)\s+(?:have\s+)?(?:caus(?:e|ed)|drive|lead to|result in)\b/gi,'')
        .replace(/(?:並未|并未|沒有|没有|未必|可能|不一定)(?:導致|导致|造成|帶來|带来)/gu,'');
      return window.ToneStory?.extraCause?.(text)||/\b(?:caus(?:e[ds]|ing)|drove|driven by|led to|resulted in|thanks to|due to|because of|boosted|triggered|attributable to)\b|導致|导致|造成|帶來|带来|歸功於|归功于|使得/iu.test(text);
    });
  }
  function factualHeadline(x,choice) {
    if (x.basis!=='Observed' || x.kind==='steps' || window.ToneCharts?.get(x.kind)) return '';
    // Recompute from the visible rows. Never copy a saved title, note or private brief.
    const options=messages(x,x.whole);
    const exact=options.find(c=>c.id===choice);
    const [a,b]=x.rows;
    const beforeAfter=x.rows.length===2 && /^before$/i.test(a.label) && /^after$/i.test(b.label);
    let title=exact?.title;
    if (beforeAfter && isRate(x.unit) && !/^pp$/i.test(x.unit) &&
        (!exact || choice.startsWith('gap-'))) {
      const d=(Math.round(b.value*100)-Math.round(a.value*100))/100;
      const subject=/^[\p{L} -]+(?:rate|share|percentage)$/iu.test(x.title) ? x.title : 'The figure';
      title=d===0 ? subject+' was '+a.value+'% both times' :
        subject+(d>0?' rose ':' fell ')+Math.abs(d)+(Math.abs(d)===1?' percentage point':' percentage points');
    }
    if (!title && x.focus) title=options.find(c=>c.id.startsWith('row-') && c.focus===x.focus)?.title;
    if (!title && x.rows.length===2) title=options.find(c=>c.id==='gap-1-0' || c.id==='equal')?.title;
    return title && title.length<=90 && !suggestsCause(x,title) ? title : '';
  }
  function checkBrief(who,goal) {
    check(typeof who==='string' && who.trim(),'Who will see these slides? Enter an audience first.');
    check(typeof goal==='string' && goal.trim(),'What should they understand or decide? A question is enough.');
    return {who:field(who,90),goal:field(goal,140)};
  }
  function checkHeadline(value) {return field(value,90);}
  function parseRows(input,steps) {
    return input.trim().split(/\r?\n/).map((line,i)=>{
      const pair=line.split(/\t|\|/).map(v=>v.trim());
      check(pair.length===2 && pair[0] && pair[1], 'Row '+(i+1)+' needs a label and value separated by a tab or |.');
      if (!steps) check(/^\d{1,6}(?:\.\d{1,2})?$/.test(pair[1]),'Row '+(i+1)+' needs a number. Put the unit in the unit field.');
      return {label:pair[0],value:steps?pair[1]:Number(pair[1])};
    });
  }
  // Only compare explicit full-chart ranges. A change over time, a subset or
  // a relative percentage may have a different base and needs human review.
  function statedSpread(x,copy,gap) {
    const title=(x.title||'').normalize('NFKC').trim().toLowerCase();
    if (!title || x.rows.length<2 || !copy || x.basis!=='Observed') return false;
    const clean=copy.normalize('NFKC').toLowerCase();
    const english=/^\s+(?:spans?|has a range of|has a spread of) (\d{1,6}(?:\.\d{1,2})?) (?:percentage points?|pp)$/u;
    const chinese=/^\s*的?(?:極差|极差|最高與最低相差|最高与最低相差)(?:為|为)?\s*(\d{1,6}(?:\.\d{1,2})?)\s*[個个]?百分[點点]$/u;
    for (const part of clean.split(/[!?。！？;；\n]|\.(?!\d)/u)) {
      const sentence=part.trim();
      if(!sentence.startsWith(title))continue;
      const rest=sentence.slice(title.length);
      const m=rest.match(english)||rest.match(chinese);
      if(m && Math.round(Number(m[1])*100)!==Math.round(gap*100)) return true;
    }
    return false;
  }
  function findings(x,copy='') {
    const summary=[], issues=[];
    if (x.kind==='steps') return {summary:[x.rows.length+' steps in the supplied order.'],issues};
    if (suggestsCause(x,copy))
      issues.push('What evidence rules out other explanations? These figures alone cannot show what caused the result.');
    if(x.basis==='Observed' && (window.ToneStory?.forecast?.(x.title) || /\b(target|goal|aim|forecast|estimate|projection)\b|目標|目标|預計|预计/i.test(x.title)))
      issues.push('The heading suggests a target or estimate. Check the Observed label.');
    const spec=window.ToneCharts?.get(x.kind);
    if(spec) {
      summary.push(spec.label+' · '+x.rows.length+' rows · '+x.unit);
      if(!/\d/.test(x.source)) issues.push('Include the reporting period in the source when relevant.');
      return {summary,issues};
    }
    const rows=x.rows, values=rows.map(r=>r.value), max=Math.max(...values), min=Math.min(...values);
    const pct=isRate(x.unit), fraction=pct && !/^pp$/i.test(x.unit);
    const groups=rows.filter(r=>r.value===max);
    const gap=Number((max-min).toFixed(2));
    summary.push((groups.length>1?'Joint high · ':'Highest · ')+(groups.length>5?groups.length+' entries':groups.map(r=>r.label).join(', '))+' ('+max+' '+x.unit+').');
    summary.push('Highest to lowest · '+gap+' '+(pct?'percentage points':x.unit)+'.');
    if (fraction && max>100) issues.push('Confirm whether a percentage over 100 is appropriate for this metric.');
    if (!/\d/.test(x.source)) issues.push('Include the reporting period in the source when relevant.');
    if (fraction && statedSpread(x,copy,gap))
      issues.push('Check the stated range. The highest value minus the lowest is '+gap+' percentage points. Verify that the text uses the same groups.');
    if (fraction) {
      const claims=Array.from(copy.matchAll(/(\d+(?:\.\d+)?)\s*[%％]/g),m=>Number(m[1]));
      if (claims.some(n=>!values.includes(n))) issues.push('A percentage in the slide text differs from the listed values. Check its calculation and base.');
    }
    if (x.kind==='bars' && (gap===0 || (max>0 && gap/max<0.05)))
      issues.push('These values are close. A table makes exact differences easier to see.');
    return {summary,issues};
  }
  const patterns=[
    ['Decision',/\b(approve|recommend|decid\w*|proposal|fund|adopt|authori[sz]e|next steps?)\b|建議|建议|批准|決策|决策/i],
    ['Question',/\b(problem|why|challenge|gap|risk|barrier|need)\b|[?？]|問題|问题|風險|风险/i],
    ['Process',/\b(how|step|first|then|workflow|method|process|implement\w*)\b|步驟|步骤|如何|流程/i],
    ['Evidence',/\d|[%％]|\b(result\w*|outcome\w*|evidence|performance|cost|revenue|data)\b|結果|结果|數據|数据/i]
  ];
  function role(slide) {
    if (slide.exhibit) return slide.exhibit.kind==='steps'||['Target','Estimate','Plan'].includes(slide.exhibit.basis)?'Process':'Evidence';
    for (const text of [slide.title,slide.body]) {
      const cue=window.ToneStory?.planCue?.(text||'');
      if(cue)return cue;
      const match=patterns.find(([,p])=>p.test(text||''));
      if (match) return match[0];
    }
    return 'Context';
  }
  const paths={
    approval:['Decision','Question','Evidence','Process','Context'],
    results:['Evidence','Question','Context','Process','Decision'],
    explain:['Question','Context','Process','Evidence','Decision']
  };
  // Score only the author's allowed alternatives. Never construct a new order.
  function outline(project,audience) {
    const path=paths[audience];
    const sections=new Map(project.sections.map(s=>{
      const roles=s.slides.map(role);
      const main=roles[0]!=='Context'?roles[0]:roles.slice(1).find(v=>v!=='Context')||'Context';
      return [s.id,{section:s,main,roles}];
    }));
    const orders=project.orders.map((ids,index)=>{
      const sequence=ids.map(id=>sections.get(id));
      let score=0;
      sequence.forEach(({main},i)=>{
        for (const other of sequence.slice(i+1)) if(path.indexOf(main)>path.indexOf(other.main)) score++;
      });
      return {index,sequence,score};
    });
    const minimum=Math.min(...orders.map(x=>x.score));
    const best=orders.find(o=>o.index===project.order && o.score===minimum)||orders.find(o=>o.score===minimum);
    const warnings=[];
    const all=Array.from(sections.values()).flatMap(s=>s.roles);
    if (!all.includes(path[0])) warnings.push('No clear '+path[0].toLowerCase()+' was detected. Check what the audience needs first.');
    if (audience==='approval' && !all.includes('Evidence')) warnings.push('Add support for the proposed decision.');
    if (orders.filter(o=>o.score===minimum).length>1) warnings.push('Several orders fit equally well. Review their opening slides.');
    return {best,orders,path,warnings};
  }
  function recommend(slide) {
    if (slide.exhibit) return 'evidence';
    if (slide.slots.length===2) return 'comparison';
    if (slide.layout && slide.layout!=='auto') return slide.layout;
    if (role(slide)==='Evidence' || (slide.body||'').length>175) return 'evidence';
    if (role(slide)==='Decision' || (slide.title.length<35 && (slide.body||'').length<95)) return 'statement';
    return 'feature';
  }
  // Scope all visual handoffs to adjacent frames inside one section.
  function transitions(frames) {
    return frames.slice(1).map((b,i)=>{
      const a=frames[i];
      const direction=window.ToneStory?.forecast?.([b.title,b.body].join(' '))||/Target|Estimate|目標|目标|預計|预计|\b(aim|forecast|target|estimate)\b/i.test([b.role,b.title,b.body,b.exhibit?.basis].join(' '))
        ? 'Cut to the labelled projection. Hold values still and keep the qualification visible.'
        : b.exhibit?.kind==='table'
          ? 'Keep the row labels in view. Pause on the exact figures before moving on.'
        : b.exhibit?.kind==='bars'
          ? 'Reveal the common baseline, then the labelled bars together. Keep units and source visible.'
        : role(b)==='Question'
          ? 'Cut to the question and pause before presenting an answer.'
        : role(b)==='Evidence' && b.role!=='Step'
          ? 'Hold the last frame, then cut to the evidence. Reveal the unit and source with the figures.'
          : b.role==='Step' || role(b)==='Process'
            ? 'Keep the subject in place and move attention to the next step in reading order.'
            : role(b)==='Decision' || b.role==='Takeaway'
              ? 'Settle on the request. Leave the final frame still for reading.'
              : 'Keep one visual subject in the same position across the cut. Reveal the next headline after the picture settles.';
      return {start:a.title,end:b.title,direction};
    });
  }
  window.TonePlan={strategy,exhibit,rowLimit,paginate,frames,view,parseRows,findings,outline,recommend,transitions,role,messages,checkBrief,checkHeadline,isRate,suggestsCause,factualHeadline};
})();
