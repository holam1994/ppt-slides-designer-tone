// The drawing area is 640 × 380. Categorical positions follow the supplied order.
(() => {
  'use strict';
  const register = spec => window.ToneCharts.register(spec);
  const fail = (ok,message) => { if (!ok) throw Error(message); };
  const finite = rows => fail(rows.every(row => row.slice(1).every(Number.isFinite)), 'Use a number in each value column.');
  const nonnegative = rows => {
    finite(rows);
    fail(rows.every(r=>r.slice(1).every(v=>v>=0)), 'Use nonnegative values for this chart.');
  };
  const cents = value => Math.round(value*100);
  const focus = (rows,o) => rows.findIndex(r=>r[0]===o.focus);
  const signed = x => Math.round(x*1000000)/1000000;
  function path(g,pts,color,width=2,area=false,dashes=[]) {
    g.save();
    g.beginPath();
    g.moveTo(...pts[0]);
    for(const p of pts.slice(1)) g.lineTo(...p);
    if(area) {
      g.closePath(); g.fillStyle=color; g.fill();
    } else {
      g.setLineDash(dashes); g.strokeStyle=color; g.lineWidth=width; g.stroke();
    }
    g.restore();
  }
  function dot(g,x,y,r,color,opacity=1) {
    g.save(); g.beginPath(); g.arc(x,y,r,0,Math.PI*2);
    g.fillStyle=color; g.globalAlpha=opacity; g.fill();
    g.globalAlpha=1; g.lineWidth=1.5; g.strokeStyle='#fff'; g.stroke(); g.restore();
  }
  function axis(values,zero=false) {
    let lo=Math.min(...values), hi=Math.max(...values);
    if (zero) { lo=Math.min(0,lo); hi=Math.max(0,hi); }
    if (lo===hi) {
      const pad=Math.abs(lo)*0.1||1;
      if(!zero) lo-=pad;
      hi+=pad;
    }
    const raw=(hi-lo)/4, base=10**Math.floor(Math.log10(raw));
    const step=[1,2,2.5,5,10].map(n=>n*base).find(n=>n>=raw) || 10*base;
    const start=Math.floor(lo/step+1e-9), end=Math.ceil(hi/step-1e-9);
    const ticks=Array.from({length:end-start+1},(_,i)=>signed((start+i)*step));
    const scale=v=>(v/step-start)/(end-start);
    return {scale,ticks};
  }
  // Numeric axis labels preserve short intervals independently of the data's display precision.
  function tick(n,o) {
    return String(n)+(/^(%|％|percent|percentage|pct|百分比)$/i.test(o.unit)?'%':'');
  }
  function grid(g,o,values,zero=false,top=50,bottom=321,left=84,right=614,labelGap=10) {
    const a=axis(values,zero), y=v=>bottom-(bottom-top)*a.scale(v);
    for(const v of a.ticks) {
      const py=y(v);
      o.text(tick(v,o),left-labelGap,py,16,o.ink,'right',false,left-labelGap-3);
      path(g,[[left,py],[right,py]],v===0?o.muted:o.rule,v===0?1.6:1);
    }
    return y;
  }
  function categories(rows,o,x,space,py=354) {
    // Label every category where possible, with the selected row taking priority.
    const selected=focus(rows,o);
    const stride=Math.max(1,Math.ceil(63/space));
    rows.forEach(([name],i)=>{
      if(i!==selected && (i%stride || selected>=0 && Math.abs(i-selected)<stride)) return;
      const width=Math.min(space*stride-6,2*Math.min(x(i)-2,638-x(i)));
      o.text(name,x(i),py,17,i===selected?o.accent:o.ink,'center',i===selected,width);
    });
  }
  function key(g,o,x,title,color,style='fill',y=16) {
    if(style==='fill') {g.fillStyle=color; g.fillRect(x,y-7,21,14);}
    else path(g,[[x,y],[x+28,y]],color,3,false,style==='dash'?[6,4]:[]);
    o.text(title,x+(style==='fill'?28:35),y,17,o.ink);
  }
  function sequence(kind,g,rows,o) {
    const n=rows.length, active=focus(rows,o);
    const bar=kind==='column'||kind==='stacked'||kind==='candlestick';
    const stacked=kind==='stacked', candle=kind==='candlestick', fan=kind==='fan', burn=kind==='burndown';
    const values=rows.map(r=>stacked?signed(r.slice(1).reduce((a,b)=>a+b,0)):candle?r[4]:fan?r[2]:r[1]);
    const y=grid(g,o,stacked?values:rows.flatMap(r=>r.slice(1)),kind==='column'||stacked||burn,56,316);
    const space=bar?530/n:476/(n-1), x=i=>bar?84+space*(i+.5):111+space*i;
    categories(rows,o,x,space);
    const inks=[o.ink,o.muted,o.rule,'#91A6AD'].slice(0,rows[0].length-1);
    if(stacked) inks.forEach((ink,i)=>key(g,o,84+i*54,'ABCD'[i],ink));
    if((kind==='line'||kind==='step')&&inks.length>1) {
      const dashes=[[],[9,5],[3,4],[13,4,3,4]];
      const colors=[o.ink,o.muted,'#52686C','#83989D'];
      inks.forEach((_,k)=>{
        const pts=rows.map((r,i)=>[x(i),y(r[k+1])]);
        const xx=78+k*140;
        path(g,[[xx,17],[xx+30,17]],colors[k],3,false,dashes[k]);
        o.text('ABCD'[k]+(active<0?'':'  '+o.fmt(rows[active][k+1])),xx+36,17,16,o.ink,'left',true,97);
        path(g,kind==='step'?pts.flatMap((p,i)=>i?[[p[0],pts[i-1][1]],p]:[p]):pts,colors[k],3,false,dashes[k]);
        if(active>=0)dot(g,...pts[active],5,o.accent);
      });
      return;
    }
    if(candle) {
      key(g,o,84,'Close ≥ open',o.ink); key(g,o,238,'Close < open',o.muted);
    }
    if(burn) {
      key(g,o,84,'Remaining',o.ink,'line'); key(g,o,235,'Plan',o.muted,'dash');
    }
    if(fan) {
      key(g,o,84,'Central',o.ink,'line'); key(g,o,209,'Range',o.rule);
    }
    if(active>=0) {
      const note=rows[active][0]+'  '+(candle?'close ':stacked?'total ':'')+o.fmt(values[active]);
      o.text(note,615,16,19,o.accent,'right',true,candle?235:burn?275:fan||stacked?300:515);
    }
    if(bar) {
      const w=Math.min(83,space*.62);
      rows.forEach((r,i)=>{
        const cx=x(i), strong=i===active;
        if(candle) {
          const [,open,high,low,close]=r;
          const color=close>=open?o.ink:o.muted;
          path(g,[[cx,y(high)],[cx,y(low)]],o.ink,2);
          g.fillStyle=color;
          g.fillRect(cx-w*.34,Math.min(y(open),y(close)),w*.68,Math.max(1.6,Math.abs(y(open)-y(close))));
          if(strong) dot(g,cx,y(close),6,o.accent);
        } else if(stacked) {
          let from=0;
          for(const [k,color] of inks.entries()) {
            const to=from+r[k+1];
            g.fillStyle=color; g.fillRect(cx-w/2,y(to),w,y(from)-y(to)); from=to;
          }
          if(strong) path(g,[[cx-w/2,y(from)],[cx+w/2,y(from)]],o.accent,4);
        } else {
          g.fillStyle=strong?o.accent:o.muted;
          g.fillRect(cx-w/2,y(0),w,y(r[1])-y(0));
        }
        if(!candle && space>57) {
          o.text(o.fmt(values[i]),cx,y(values[i])+(values[i]<0?13:-13),16,strong?o.accent:o.ink,'center',strong,space-5);
        }
      });
      return;
    }
    const series=column=>rows.map((r,i)=>[x(i),y(r[column])]);
    if(fan) path(g,[...series(1),...series(3).reverse()],o.rule,0,true);
    if(burn) path(g,series(2),o.muted,3,false,[8,6]);
    const pts=series(fan?2:1);
    path(g,kind==='step'?pts.flatMap((p,i)=>i?[[p[0],pts[i-1][1]],p]:[p]):pts,o.ink,3);
    pts.forEach(([px,py],i)=>dot(g,px,py,i===active?7:4,i===active?o.accent:o.ink));
  }
  const lineSample=[['Jan',46],['Feb',51],['Mar',48],['Apr',63],['May',68],['Jun',79]];
  function timed(id,label,why,columns,sample,unit,validate=finite,min=2,max=12,family='Time') {
    const flex=['line','step'].includes(id)?1:id==='stacked'?2:undefined;
    register({id,label,why,columns,sample,unit,min,max:flex?60:max,family,validate,flex,
      draw(g,rows,o){sequence(id,g,rows,o);}});
  }
  timed('line','Line','Trace one to four series at equal intervals. Name A–D in the slide text.',['Period','Value'],lineSample,'orders');
  timed('column','Column','Compare a short list of values from a zero baseline.',['Label','Value'],
    [['Market',38],['Station',57],['Harbour',45],['Museum',79]],'visits',finite,2,8,'Compare');
  timed('stacked','Stacked column','Compare totals and two to four non-overlapping parts. Name A–D in the slide text.',
    ['Period','A','B','C'],[['Jan',32,14,10],['Feb',27,21,12],['Mar',30,18,5],['Apr',35,23,13],['May',44,26,19]],'orders',nonnegative,2,8,'Composition');
  timed('step','Step chart','Show one to four levels held until they change. Name A–D and use equal time intervals.',
    ['Period','Value'],[['Jan',12],['Feb',12],['Mar',15],['Apr',15],['May',18],['Jun',18]],'USD');
  timed('candlestick','Candlestick','Show the open, high, low and close in each equal period. A dot marks one close.',
    ['Period','Open','High','Low','Close'],[['Mon',40,53,38,49],['Tue',49,55,43,45],['Wed',45,51,41,48],['Thu',48,57,45,55],['Fri',55,62,48,52]],'USD',rows=>{
      finite(rows);
      fail(rows.every(([,a,b,c,d])=>b>=Math.max(a,d)&&c<=Math.min(a,d)), 'High and low must enclose the open and close.');
    });
  timed('burndown','Burndown','Track work remaining against a planned path. Use equal time intervals.',
    ['Period','Remaining','Plan'],[['Day 1',48,48],['Day 2',41,38],['Day 3',38,29],['Day 4',30,19],['Day 5',18,10],['Day 6',7,0]],'tasks',nonnegative,2,12,'Progress');
  timed('fan','Fan chart','Show a central path and an interval over time. Explain the interval in the slide text.',
    ['Period','Low','Central','High'],[['Jan',42,42,42],['Feb',41,47,53],['Mar',39,49,58],['Apr',42,54,67],['May',39,58,75]],'orders',rows=>{
      finite(rows);
      fail(rows.every(([,a,b,c])=>a<=b&&b<=c),'Keep the central value between the lower and upper bounds.');
    });

  register({id:'panel',label:'Panel chart',family:'Time',min:2,max:60,flex:2,unit:'visits',
    why:'Compare two to four trends on the same scale. Name A–D in the slide text.',
    columns:['Period','A','B','C'],
    sample:[['Jan',21,28,33],['Feb',24,32,27],['Mar',22,37,25],['Apr',33,32,31],['May',42,30,23]],
    validate:finite,
    draw(g,rows,o) {
      const range=axis(rows.flatMap(r=>r.slice(1))), idx=focus(rows,o);
      const base=76, span=539/(rows.length-1), x=i=>base+i*span;
      const count=rows[0].length-1,step=324/count;
      for(let k=1;k<=count;k++) {
        const y=v=>k*step-7-(step-26)*range.scale(v);
        const pts=rows.map((r,i)=>[x(i),y(r[k])]);
        for(const v of [range.ticks[0],range.ticks.at(-1)]) {
          const py=y(v);
          path(g,[[base,py],[615,py]],o.rule,1);
          o.text(tick(v,o),base-8,py,14,o.ink,'right',false,61);
        }
        path(g,pts,o.ink,3);
        const middle=k*step-step/2+6;
        o.text('ABCD'[k-1],5,middle,21,o.ink,'left',true);
        if(idx<0) continue;
        dot(g,...pts[idx],6,o.accent);
        const [px,py]=pts[idx], justify=px>484?'right':'left', dx=justify==='right'?-10:10;
        const ty=py+(py>middle?-17:17), label=o.fmt(rows[idx][k]);
        g.save();
        g.font='bold 17px Arial';
        const bw=Math.min(115,g.measureText(label).width)+8;
        g.fillStyle='#fff'; g.fillRect(px+dx-(dx<0?bw-4:4),ty-11,bw,22);
        g.restore();
        o.text(label,px+dx,ty,17,o.accent,justify,true,115);
      }
      categories(rows,o,x,span,354);
    }
  });

  function numericAxis(g,values,o,left,right,y,units=false) {
    const a=axis(values), x=v=>left+a.scale(v)*(right-left);
    path(g,[[left,y],[right,y]],o.muted,1.5);
    for (const v of a.ticks) {
      const px=x(v);
      path(g,[[px,y],[px,y+6]],o.muted,1.5);
      const align=px===left?'left':Math.abs(px-right)<.01?'right':'center';
      const space=(right-left)/(a.ticks.length-1);
      o.text(units?tick(v,o):String(v),px,y+20,16,o.ink,align,false,Math.min(94,space*(align==='center' ? .89 : .48)));
    }
    return x;
  }

  register({id:'gantt',label:'Gantt',family:'Time',min:1,max:8,unit:'days',
    columns:['Task','Start','End'],
    why:'Schedule work on one numeric timeline. Use matching units and end each interval after it starts.',
    sample:[['Scope',0,4],['Research',3,10],['Draft',8,14],['Review',13,17],['Pilot',17,25]],
    validate(rows) {
      finite(rows);
      fail(rows.every(([,a,b])=>b>a),'Every task must end after it starts.');
    },
    draw(g,rows,o) {
      const left=168,right=615,bottom=334;
      const values=rows.flatMap(r=>r.slice(1));
      const x=numericAxis(g,values,o,left,right,bottom);
      const count=rows.length, gap=306/count;
      const active=focus(rows,o);
      for(const q of axis(values).ticks)path(g,[[x(q),22],[x(q),bottom]],o.rule,1);
      rows.forEach(([name,a,b],i)=>{
        const cy=23+gap*(i+.5), lo=x(a),hi=x(b),color=i===active?o.accent:o.ink;
        o.text(name,left-12,cy,17,color,'right',i===active,left-17);
        g.fillStyle=i===active?o.accent:o.ink;
        const h=Math.min(36,gap*.7);
        g.fillRect(lo,cy-h/2,hi-lo,h);
        const span=hi-lo, label=a+' – '+b;
        if(span>=Math.min(174,label.length*10+9))o.text(label,(hi+lo)/2,cy,16,'#fff','center',false,span-6);
        else if(lo-left>right-hi)o.text(label,lo-7,cy,16,color,'right',i===active,lo-left-11);
        else o.text(label,hi+7,cy,16,color,'left',i===active,right-hi-11);
      });
    }
  });

  register({id:'histogram',label:'Histogram',family:'Distribution',min:2,max:10,unit:'cases',
    why:'Show counts in consecutive equal-width numeric bins. Supply a label, both bin edges and a count.',
    columns:['Bin','Lower','Upper','Count'],
    sample:[['A',0,10,4],['B',10,20,13],['C',20,30,26],['D',30,40,32],['E',40,50,17],['F',50,60,8]],
    validate(rows) {
      finite(rows);
      const width=cents(rows[0][2])-cents(rows[0][1]);
      fail(width>0 && rows.every(([,lo,hi],i)=>cents(hi)-cents(lo)===width && (!i||rows[i-1][2]===lo)),
        'Supply equal-width bins in increasing order, with no gaps or overlaps.');
      fail(rows.every(r=>Number.isInteger(r[3]) && r[3]>=0),'Use whole, nonnegative bin counts.');
    },
    draw(g,rows,o) {
      const left=83,right=599,n=rows.length, step=(right-left)/n;
      const y=grid(g,o,rows.map(r=>r[3]),true,54,325,left,right);
      const selected=focus(rows,o);
      rows.forEach(([name,lo,hi,count],i)=>{
        const active=i===selected, x=left+step*i;
        g.fillStyle=active?o.accent:o.muted;
        g.fillRect(x,y(count),step,y(0)-y(count));
        path(g,[[x,y(0)],[x,y(count)]],'#fff',1);
        o.text(String(count),x+step/2,y(count)-14,17,active?o.accent:o.ink,'center',active,step-5);
        if(active)o.text(name+'   '+lo+' to '+hi,615,15,18,o.accent,'right',true,510);
      });
      [...rows.map(r=>r[1]),rows.at(-1)[2]].forEach((q,i)=>{
        const px=left+i*step;
        path(g,[[px,325],[px,333]],o.muted,1.5);
        o.text(String(q),px,351,16,o.ink,'center',false,Math.min(74,step-4));
      });
    }
  });

  function points(id,label,why) {
    const bubble=id==='bubble';
    register({id,label,why,family:'Relationship',min:2,max:120,unit:'score',
      columns:bubble?['Label','X','Y','Size']:['Label','X','Y'],
      sample:[['North',12,36,9],['South',25,50,26],['West',44,39,20],['East',51,73,41],['Central',68,64,18]]
        .map(row=>row.slice(0,bubble?4:3)),
      validate(rows) {
        finite(rows);
        if(bubble)fail(rows.every(r=>r[3]>0),'Bubble area requires a positive size for each point.');
      },
      draw(g,rows,o) {
        const left=bubble?118:92,right=587,top=66,bottom=295;
        const ys=rows.map(r=>r[2]), xs=rows.map(r=>r[1]);
        const y=grid(g,o,ys,false,top,bottom,left,right,bubble?40:12);
        const x=numericAxis(g,xs,o,left,right,333);
        const largest=bubble?Math.max(...rows.map(r=>r[3])):1;
        const sel=focus(rows,o);
        const marks=rows.map(([name,a,b,c],i)=>({name,i,c,px:x(a),py:y(b),r:bubble?(rows.length>35?15:29)*Math.sqrt(c/largest):rows.length>35?3.5:6}));
        o.text('Y',left-9,25,17,o.ink,'right',true);
        o.text('X',617,353,17,o.ink,'center',true);
        if(sel>=0) {
          const [name,a,b,c]=rows[sel];
          o.text(name+'    X '+a+'    Y '+b+(bubble?'    Size '+c:''),left,22,17,o.accent,'left',true,538);
        } else if(bubble)o.text('Circle area represents size',left,22,17,o.ink);
        const order=[...marks].sort((a,b)=>(a.i===sel)-(b.i===sel)||b.r-a.r);
        for(const m of order) {
          const active=m.i===sel;
          dot(g,m.px,m.py,m.r,active?o.accent:o.ink,active?1:.76);
        }
        // Label the chosen point first. The coordinate readout remains visible
        // when clustered observations leave too little room for a local label.
        const boxes=marks.map(m=>[m.px-m.r-2,m.py-m.r-2,m.px+m.r+2,m.py+m.r+2]);
        g.save(); g.font='bold 16px Arial';
        for(const m of order.reverse()) {
          const label=m.name, width=Math.min(156,g.measureText(label).width+8), gap=m.r+6;
          const candidates=[[gap,0],[-gap-width,0],[-width/2,-gap-11],[-width/2,gap+11]];
          for(const [dx,dy] of candidates) {
            const ax=m.px+dx, bx=ax+width, ay=m.py+dy-10, by=ay+20;
            if(ax<left-1||bx>635||ay<39||by>329)continue;
            if(boxes.some(([a,b,c,d])=>bx>a&&ax<c&&by>b&&ay<d))continue;
            boxes.push([ax,ay,bx,by]);
            g.fillStyle='#fff'; g.fillRect(ax,ay,width,20);
            o.text(label,ax+4,ay+10,16,m.i===sel?o.accent:o.ink,'left',m.i===sel,width-8);
            break;
          }
        }
        g.restore();
      }
    });
  }
  points('scatter','Scatter plot','Show the relationship between X and Y. Name each axis and its unit in the slide text.');
  points('bubble','Bubble chart','Relate X and Y with area proportional to a positive size. Explain X, Y and size in the slide text.');

  register({id:'surface',label:'Surface',family:'Relationship',min:2,max:6,unit:'index',
    why:'Explore a regular grid. Use equally spaced rows and four equally spaced A–D columns. Height represents the measured value.',
    columns:['Row','A','B','C','D'],
    sample:[['Zone 1',22,47,45,23],['Zone 2',30,58,65,34],['Zone 3',27,71,89,41],['Zone 4',20,43,57,25],['Zone 5',17,35,38,23]],
    validate:finite,
    draw(g,rows,o) {
      const z=axis(rows.flatMap(r=>r.slice(1))),last=rows.length-1, sel=focus(rows,o);
      const floor=z.ticks[0],project=(i,j,v)=>[85+j*110+111*i/last,323-i*139/last-143*z.scale(v)];
      const point=(i,j)=>project(i,j,rows[i][j+1]);
      const profile=i=>[0,1,2,3].map(j=>point(i,j));
      if(sel>=0) {
        const rr=rows[sel];
        const summary=['A','B','C','D'].map((s,j)=>s+' '+o.fmt(rr[j+1])).join('    ');
        o.text(rr[0]+'     '+summary,84,15,17,o.accent,'left',true,545);
      }
      for(const v of z.ticks) {
        const p=project(0,0,v);
        path(g,[p,project(last,0,v),project(last,3,v)],o.rule,1);
        o.text(tick(v,o),p[0]-10,p[1],16,o.ink,'right',false,70);
      }
      for(let j=0;j<4;j++) {
        const p=project(0,j,floor);
        path(g,[p,project(last,j,floor)],o.rule,1);
        o.text('ABCD'[j],p[0],348,18,o.ink,'center',true);
      }
      for(let i=0;i<=last;i++) {
        const p=project(i,3,floor);
        path(g,[project(i,0,floor),p,[538,p[1]]],o.rule,1);
        o.text(rows[i][0],545,p[1],16,i===sel?o.accent:o.ink,'left',i===sel,92);
      }
      // Project the mesh from back to front. Tessellating non-planar cells
      // keeps height faithful at every supplied grid point.
      for(let i=last-1;i>=0;i--) {
        for(let j=2;j>=0;j--) {
          const a=point(i,j), b=point(i,j+1), c=point(i+1,j+1), d=point(i+1,j);
          const lo=rows[i],hi=rows[i+1], shared=lo[j+1]+hi[j+2];
          for(const [vertices,third] of [[[a,b,c],lo[j+2]],[[c,d,a],hi[j+1]]]) {
            path(g,vertices,'#fff',0,true);
            g.save(); g.globalAlpha=.12+.46*z.scale((shared+third)/3);
            path(g,vertices,o.ink,0,true); g.restore();
          }
          path(g,[a,b,c,d,a],o.ink,1.5);
        }
      }
      if(sel>=0) {
        path(g,profile(sel),o.accent,3.5);
        for(const p of profile(sel))dot(g,...p,5,o.accent);
      }
    }
  });
})();
