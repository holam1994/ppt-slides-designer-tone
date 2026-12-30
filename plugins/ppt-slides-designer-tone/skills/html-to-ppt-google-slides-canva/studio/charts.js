// Chart types register local drawing functions. Only values enter a saved project.
(() => {
  'use strict';
  const types=new Map();
  const families=['Compare','Change','Progress','Time','Composition','Distribution','Relationship','Flow','Geography'];
  function register(def) {
    if (!/^[a-z]+$/.test(def.id)||types.has(def.id)||!families.includes(def.family)||
        !Array.isArray(def.columns)||def.columns.length<2||def.columns.length>5||
        !(def.min>=1&&def.max>=def.min&&def.max<=120)) throw Error('Check chart definition '+def.id);
    types.set(def.id,Object.freeze(def));
  }
  const get=k=>types.get(k);
  const list=()=>Array.from(types.values()).sort((a,b)=>families.indexOf(a.family)-families.indexOf(b.family)||a.label.localeCompare(b.label));
  const rate=u=>/^(%|％|pct|percentage|percent|百分比)$/i.test(u);
  const shareChart=k=>['pie','doughnut','treemap','sunburst'].includes(k);
  const fields=r=>[r.label,...(Array.isArray(r.value)?r.value:[r.value])];
  const format=rows=>rows.map(r=>r.join(' | ')).join('\n');
  const widthOK=(spec,n)=>spec.flex?n>=spec.flex&&n<=4:n===spec.columns.length-1;
  function columns(spec,n) {return spec.flex&&n>1?[spec.columns[0],...'ABCD'.slice(0,n)]:spec.columns;}
  function parse(input,spec) {
    let width;
    return input.trim().split(/\r?\n/).map((line,i)=>{
      const [label,...rest]=line.split(/[\t|]/).map(s=>s.trim());
      if (!label || !widthOK(spec,rest.length) || (width && rest.length!==width)) throw Error('Row '+(i+1)+' needs '+spec.columns.join(' | ')+'.');
      width=rest.length;
      return {label,value:pack(rest.map((v,j)=>{
        if (!/^-?\d{1,6}(?:\.\d{1,2})?$/.test(v)) throw Error('Row '+(i+1)+' · '+columns(spec,width)[j+1]+' needs a number with up to two decimals.');
        return Number(v);
      }))};
    });
  }
  function pack(arr) {return arr.length===1?arr[0]:arr;}
  function verify(x,field) {
    const spec=get(x.kind),labels=new Set();
    if(!spec||!Array.isArray(x.rows)||x.rows.length<spec.min||x.rows.length>spec.max)
      throw Error('Use '+(spec.min===spec.max?spec.min:spec.min+'–'+spec.max)+' row'+(spec.max===1?'':'s')+' for '+spec.label+'.');
    const unit=field(x.unit,10);
    if (['gauge','waffle'].includes(spec.id)&&!rate(unit)) throw Error('Enter a percentage and use % as the unit.');
    const labelMax=['sunburst','sankey'].includes(x.kind)?60:18;
    const width=Array.isArray(x.rows[0]?.value)?x.rows[0].value.length:1;
    const rows=x.rows.map((raw,i)=>{
      const label=field(raw?.label,labelMax),key=label.normalize('NFKC').toLowerCase();
      if(label.includes('|')||labels.has(key)) throw Error('Give each row a distinct label without |.');
      labels.add(key);
      const nums=width===1?[raw.value]:raw.value;
      if (!Array.isArray(nums)||nums.length!==width||!widthOK(spec,width)||
          !nums.every(n=>Number.isFinite(n)&&Math.abs(n)<=999999&&Number(n.toFixed(2))===n))
        throw Error('Check numbers in row '+(i+1)+'. Use '+spec.columns.join(' | ')+'.');
      return {label,value:pack([...nums])};
    });
    spec.validate(rows.map(fields));
    if (rate(unit)) {
      if(shareChart(x.kind) && rows.reduce((s,r)=>s+Math.round(r.value*100),0)!==10000)
        throw Error('The shares must add up to 100%. Check for missing or overlapping groups.');
      if(['mekko','funnel'].includes(x.kind)) throw Error('Enter amounts or counts for this chart.');
    }
    const result={kind:spec.id,basis:x.basis,title:field(x.title,38),unit,source:field(x.source,48),rows};
    if (shareChart(x.kind) && x.whole===true) result.whole=true;
    if (x.focus!==undefined) {
      result.focus=field(x.focus,labelMax,false);
      if(result.focus&&!rows.some(r=>r.label===result.focus)) throw Error('Choose an existing label to highlight.');
    }
    return result;
  }
  function messages(x,question='') {
    const spec=get(x.kind), opts=[];
    const prefix=x.basis==='Observed'?'':x.basis+' · ';
    const fmt=n=>n+(rate(x.unit)?'%':' '+x.unit);
    const add=(id,focus,line,caption)=>{
      const title=line?prefix+line:'';
      opts.push({id,focus,title:title.length<=90?title:'',caption:caption||title});
    };
    const {rows}=x;
    if(!Array.isArray(rows[0].value) && spec.columns.length===2 && ['column','line','step','lollipop','dot','pie','doughnut','treemap','funnel'].includes(x.kind)) {
      const sorted=[...rows].sort((a,b)=>a.value-b.value);
      const low=sorted[0], high=sorted.at(-1);
      if(high.value===low.value) add('equal','','All values are equal at '+fmt(low.value));
      else {
        const pair=[['highest',high],['lowest',low]];
        if (/least|fewest|lowest|minimum|最少|最低/i.test(question)) pair.reverse();
        for (const [id,row] of pair) {
          const tied=rows.filter(r=>r.value===row.value).length;
          if(tied===1) add(id,row.label,row.label+' has the '+id+' value at '+fmt(row.value));
          else add(id,'',tied+' entries tie for '+id+' at '+fmt(row.value));
        }
        if (['line','column','step'].includes(x.kind)) {
          const a=rows[0],b=rows.at(-1);
          add('ends',b.label,a.label+' to '+b.label+' · '+fmt(a.value)+' to '+fmt(b.value));
        }
      }
    }
    for (const [i,r] of rows.entries()) {
      const vals=fields(r).slice(1);
      const [a,b,c,d]=vals;
      const diff=n=>Math.abs(Number(n.toFixed(2)))+(rate(x.unit)?' percentage points':' '+x.unit);
      let line='';
      switch (x.kind) {
        case 'map': line=r.label+' · '+fmt(c); break;
        case 'range': line=`${r.label} ranges from ${fmt(a)} to ${fmt(b)}`; break;
        case 'fan': line=r.label+' spans '+fmt(a)+' to '+fmt(c)+' around '+fmt(b); break;
        case 'candlestick': line=r.label+' opened at '+fmt(a)+' and closed at '+fmt(d); break;
        case 'radar': case 'bullet': case 'burndown': {
          const target=spec.columns[2].toLowerCase();
          line=r.label+(a===b?' matches the '+target+' at '+fmt(b):' is '+diff(a-b)+(a>b?' above ':' below ')+target);
          break;
        }
        case 'arrow': case 'slope': line=r.label+(a===b?' stayed at '+fmt(a):`${a>b?' fell':' rose'} from ${fmt(a)} to ${fmt(b)}`); break;
        case 'dumbbell': line=r.label+(a===b?' is equal in A and B':' differs by '+diff(a-b)+' between A and B'); break;
        case 'histogram': line=fmt(c)+' in the '+a+' to '+b+' bin'; break;
        case 'waterfall': line=i===0?'Starting total · '+fmt(a):r.label+(a<0?' subtracts ':' adds ')+fmt(Math.abs(a)); break;
        case 'gantt': line=r.label+' spans '+diff(b-a); break;
        default: if(vals.length===1) line=r.label+' · '+fmt(a);
      }
      // Complex rows need a human-readable takeaway. Do not echo raw columns as a headline.
      add('row-'+i,r.label,line,line||'Highlight '+r.label+' and write a takeaway');
    }
    return opts;
  }
  function describe(data) {
    const spec=get(data.kind);
    return [spec.label,columns(spec,fields(data.rows[0]).length-1).join(', '),...data.rows.map(r=>fields(r).join(' · '))].join('. ');
  }
  function render(spec,rows,unit,focus='',ink='#103F42',accent='#A13E25',scale=2,observe) {
    const canvas=document.createElement('canvas');
    canvas.width=640*scale;canvas.height=380*scale;
    const native=canvas.getContext('2d');
    native.scale(scale,scale);
    const g=observe?observe(native):native;
    g.fillStyle='#fff';g.fillRect(0,0,640,380);
    const opt={ink,accent,muted:'#66767A',rule:'#CDD6D6',unit,focus,
      fmt:n=>String(Number(Number(n).toFixed(2)))+(rate(unit)?'%':''),
      text:(value,x,y,size=18,color=ink,align='left',bold=false,maxWidth)=>{
        g.save();g.font=(bold?'bold ':'')+size+'px Arial, sans-serif';
        g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;
        if(maxWidth===undefined) g.fillText(String(value),x,y);
        else g.fillText(String(value),x,y,maxWidth);
        g.restore();
      }};
    spec.draw(g,rows.map(r=>[...r]),opt);
    return canvas;
  }
  window.ToneCharts=Object.freeze({register,get,list,shareChart,messages,fields,format,verify,parse,describe,render});
})();
