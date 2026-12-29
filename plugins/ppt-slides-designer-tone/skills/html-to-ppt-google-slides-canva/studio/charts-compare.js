// Local chart geometry. The registry supplies a 640 x 380 logical plot and
// renders the unit, source and reporting basis outside it.
(() => {
  'use strict';
  const white='#FFFFFF', gray='#636F75', pale='#BDCACD';
  const register=spec=>window.ToneCharts.register(spec);
  function line(g,x,y,u,v,color,width=1,dash=[]) {
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.strokeStyle=color;
    g.lineWidth=width;g.setLineDash(dash);g.stroke();g.setLineDash([]);
  }
  function dot(g,x,y,r,color,border,width=2) {
    g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=color;g.fill();
    if(border){g.lineWidth=width;g.strokeStyle=border;g.stroke();}
  }
  function rect(g,x,y,w,h,fill) {
    g.fillStyle=fill;g.fillRect(x,y,w,h);
  }
  function style(o,name) {
    const on=name===o.focus;
    return {on,ink:on?o.accent:o.ink,mark:on?o.accent:gray};
  }
  function domain(rows,zero=false) {
    const values=rows.flatMap(r=>r.slice(1));
    if (zero) values.push(0);
    let lo=Math.min(...values), hi=Math.max(...values);
    if (lo===hi) {
      const space=Math.max(1,Math.abs(lo)*.05);
      lo-=space; hi+=space;
    }
    return [lo,hi];
  }
  const scale=(a,b,x,y)=>v=>x+(v-a)*(y-x)/(b-a);
  function rail(g,o,rows,x1,x2,zero) {
    const [lo,hi]=domain(rows,zero);
    const x=scale(lo,hi,x1,x2);
    line(g,x1,344,x2,344,o.rule,1.5);
    for(const v of [lo,hi]) {
      line(g,x(v),344,x(v),349,gray);
      o.text(o.fmt(v),x(v),364,16,o.muted,v===lo?'left':'right',false,95);
    }
    if(lo<=0 && hi>=0) {
      line(g,x(0),42,x(0),344,gray,1.3);
      if(Math.min(x(0)-x1,x2-x(0))>106) o.text(o.fmt(0),x(0),364,16,o.muted,'center');
    }
    return x;
  }
  function bands(g,rows,o,callback) {
    const pitch=299/rows.length;
    line(g,6,39,634,39,o.rule);
    rows.forEach((row,i)=>{
      const y=42+(i+.5)*pitch, s=style(o,row[0]);
      o.text(row[0],6,y,18,s.ink,'left',s.on,144);
      callback(row,y,s);
    });
  }
  function normalized(rows) {
    if(rows.some(r=>r.slice(1).some(v=>v<0||v>100))) throw Error('Use a common scale from 0 to 100.');
  }
  function magnitudes(rows) {
    const values=rows.flatMap(r=>r.slice(1));
    if(Math.min(...values)<0) throw Error('Enter positive magnitudes or zero. The chart places each side for you.');
    if(Math.max(...values)===0) throw Error('All values are zero. A table will show this more clearly.');
  }
  function percentage(v) {return v+'%';}

  register({
    id:'gauge',label:'Gauge',family:'Progress',columns:['Measure','Percent'],unit:'%',
    why:'Show one percentage on a fixed 0–100 scale. Enter 72 for 72%.',
    min:1,max:1,sample:[['Course completion',72]],validate:normalized,
    draw(g,[[name,value]],o) {
      const cx=320,cy=255,r=202;
      const arc=(fraction,color)=>{
        if(fraction===0)return;
        g.beginPath();g.arc(cx,cy,r,Math.PI,Math.PI*(1+fraction));
        g.lineCap='butt';g.strokeStyle=color;g.lineWidth=30;g.stroke();
      };
      arc(1,o.rule);arc(value/100,o.accent);
      for(const n of [25,50,75]) {
        const t=Math.PI*(1+n/100), x=Math.cos(t),y=Math.sin(t);
        line(g,cx+x*185,cy+y*185,cx+x*219,cy+y*219,white,2);
        o.text(n+'%',cx+x*237,cy+y*237,16,o.muted,'center');
      }
      for(const n of [0,100])o.text(n+'%',cx+(n?1:-1)*r,cy+23,17,o.muted,'center');
      o.text(percentage(value),cx,194,65,o.accent,'center',true,292);
      o.text(name,cx,325,25,o.ink,'center',true,585);
    }
  });
  register({
    id:'waffle',label:'Waffle',family:'Composition',columns:['Part','Percent'],unit:'%',
    why:'Show one percentage of a known whole. Each square represents one percentage point.',
    min:1,max:1,sample:[['Renewals',64]],validate:normalized,
    draw(g,[[name,value]],o) {
      for(let i=0;i<100;i++) {
        const x=15+(i%10)*33,y=26+(9-Math.floor(i/10))*33;
        rect(g,x,y,29,29,o.rule);
        rect(g,x,y,29*Math.min(1,Math.max(0,value-i)),29,o.accent);
      }
      o.text(name,494,120,22,o.ink,'center',true,266);
      o.text(percentage(value),494,187,60,o.accent,'center',true,266);
      o.text('1 square = 1% of the total',494,246,17,o.muted,'center',false,269);
    }
  });
  for(const stem of [true,false]) register({
    id:stem?'lollipop':'dot',label:stem?'Lollipop':'Dot plot',family:'Compare',
    columns:['Group','Value'],unit:'orders',min:2,max:9,
    why:stem?'Compare the size and sign of values against zero.':'Compare close values by position on a common labelled scale.',
    sample:stem?[['North',42],['West',35],['East',31],['South',15]]:[['North',49],['West',42],['East',45],['South',44]],
    validate(){},
    draw(g,rows,o){
      const x=rail(g,o,rows,171,516,stem);
      o.text('Value',632,19,16,o.muted,'right');
      bands(g,rows,o,([,v],y,s)=>{
        if(stem)line(g,x(0),y,x(v),y,s.mark,s.on?5:3);
        else line(g,171,y,516,y,o.rule);
        dot(g,x(v),y,s.on?9:7,s.mark);
        o.text(o.fmt(v),632,y,19,s.ink,'right',s.on,101);
      });
    }
  });
  for(const pyramid of [true,false]) register({
    id:pyramid?'pyramid':'tornado',label:pyramid?'Population pyramid':'Tornado',
    family:pyramid?'Distribution':'Compare',columns:[pyramid?'Age band':'Driver',pyramid?'Group A':'Downside',pyramid?'Group B':'Upside'],
    min:2,max:pyramid?10:8,unit:pyramid?'people':'points',
    why:pyramid?'Compare two populations using the same age bands, oldest first. Define groups A and B on the slide.':
      'Compare impact in two directions. Enter both sides as magnitudes, largest combined impact first.',
    sample:pyramid?[['65+',22,28],['50–64',32,38],['35–49',52,49],['20–34',65,59],['0–19',55,53]]:
      [['Demand',28,21],['Price',16,20],['Retention',9,14],['Delivery',11,6]],
    validate:magnitudes,
    draw(g,rows,o) {
      const peak=Math.max(...rows.flatMap(r=>r.slice(1))), k=160/peak, pitch=318/rows.length;
      o.text(pyramid?'Group A':'Downside',151,21,18,o.ink,'center',true);
      o.text(pyramid?'Group B':'Upside',489,21,18,o.ink,'center',true);
      line(g,6,42,634,42,o.rule);
      line(g,240,50,240,368,gray);line(g,400,50,400,368,gray);
      rows.forEach(([name,a,b],i)=>{
        const y=50+pitch*(i+.5),h=pyramid?pitch-3:Math.min(34,pitch*.65),s=style(o,name);
        rect(g,240-a*k,y-h/2,a*k,h,s.mark);rect(g,400,y-h/2,b*k,h,s.mark);
        o.text(name,320,y,17,s.ink,'center',s.on,144);
        o.text(o.fmt(a),232-a*k,y,17,s.ink,'right',s.on,68);
        o.text(o.fmt(b),408+b*k,y,17,s.ink,'left',s.on,68);
      });
    }
  });
  register({
    id:'bullet',label:'Bullet',family:'Progress',columns:['Measure','Actual','Target'],unit:'units',
    why:'Compare actual results with targets. Use the same units on every row.',
    min:1,max:8,sample:[['North',86,92],['East',98,95],['West',110,102],['South',84,90]],validate:magnitudes,
    draw(g,rows,o) {
      const x=rail(g,o,rows,166,428,true);
      o.text('Actual',526,19,16,o.muted,'right');o.text('Target',632,19,16,o.muted,'right');
      bands(g,rows,o,([,a,b],y,s)=>{
        rect(g,166,y-10,262,20,'#E9EEEE');
        rect(g,166,y-10,x(a)-166,20,s.mark);
        line(g,x(b),y-15,x(b),y+15,white,7);
        line(g,x(b),y-15,x(b),y+15,o.ink,4);
        o.text(o.fmt(a),526,y,18,s.ink,'right',s.on,88);
        o.text(o.fmt(b),632,y,17,o.ink,'right',false,88);
      });
    }
  });
  register({
    id:'diverging',label:'Diverging stacked bars',family:'Distribution',columns:['Topic','Strong no','No','Yes','Strong yes'],
    why:'Show opposing survey responses. Enter four nonnegative counts or percentages. Exclude neutral replies explicitly.',
    unit:'votes',min:1,max:7,sample:[['Support',8,17,41,34],['Clarity',12,27,42,19],['Cost',21,35,30,14]],validate:magnitudes,
    draw(g,rows,o) {
      const left=Math.max(...rows.map(r=>r[1]+r[2])),right=Math.max(...rows.map(r=>r[3]+r[4]));
      const k=441/(left+right), zero=176+k*left, pitch=325/rows.length;
      const short=rows.some(r=>r.slice(1).some(v=>v*k<o.fmt(v).length*10+9));
      for(const [i,label] of ['Strong no','No','Yes','Strong yes'].entries()) {
        const x=9+159*i;
        if(i<2) rect(g,x,13,18,16,i===0?gray:pale);
        else {rect(g,x,13,18,16,i===3?o.ink:'#DAE2E2');line(g,x,29,x+18,29,o.ink,3);}
        o.text(label,x+26,21,17,o.ink,'left',false,126);
      }
      line(g,6,42,634,42,o.rule);
      rows.forEach(([name,a,b,c,d],i)=>{
        const values=[a,b,c,d], labels=values.map(v=>o.fmt(v));
        const s=style(o,name),mid=48+(i+.5)*pitch,y=mid-(short?10:0);
        const h=Math.min(34,pitch*(short ? .39 : .61));
        o.text(name,6,mid,17,s.ink,'left',s.on,155);
        const pos=zero-b*k;
        rect(g,pos-a*k,y-h/2,a*k,h,gray);rect(g,pos,y-h/2,b*k,h,pale);
        rect(g,zero,y-h/2,c*k,h,'#DAE2E2');rect(g,zero+c*k,y-h/2,d*k,h,s.ink);
        if(c+d>0) line(g,zero,y+h/2-1,zero+(c+d)*k,y+h/2-1,s.ink,3);
        // Tiny segments keep their true width. Move all four values below
        // this bar in legend order instead of silently dropping any value.
        if(short) {
          const names=['Strong no','No','Yes','Strong yes'];
          const caption=labels.map((label,j)=>names[j]+' '+label).join('   ·   ');
          o.text(caption,176,y+h/2+12,15,s.ink,'left',s.on,456);
        } else {
          const origins=[pos-a*k,pos,zero,zero+c*k];
          values.forEach((v,j)=>o.text(labels[j],origins[j]+v*k/2,y,16,
            j===0||j===3?white:o.ink,'center',s.on,v*k-8));
        }
        line(g,zero,y-h/2-3,zero,y+h/2+3,o.ink,2);
      });
    }
  });
  for(const type of ['range','arrow','dumbbell']) {
    const range=type==='range', arrow=type==='arrow';
    const columns=range?['Group','Low','High']:arrow?['Group','Before','After']:['Group','A','B'];
    register({
      id:type,label:range?'Ranges':arrow?'Arrow chart':'Dumbbell',family:arrow?'Change':'Compare',columns,
      why:range?'Show the low and high endpoints of each interval.':arrow?'Show direction and size of the change between two readings.':
        'Compare two groups on one scale. Name groups A and B in the slide text.',
      min:2,max:8,unit:'days',
      sample:range?[['Intake',1,3],['Review',2,7],['Fulfilment',4,9]]:
        [['Intake',7,4],['Review',2,5],['Fulfilment',6,7],['Delivery',4,3]],
      validate(rows) {
        if(range && rows.some(([,a,b])=>a>b))throw Error('Enter the lower limit first and the upper limit second.');
      },
      draw(g,rows,o) {
        const x=rail(g,o,rows,172,430,false);
        if(!range && !arrow) {
          dot(g,470,20,6,white,gray,2);dot(g,574,20,6,gray);
        }
        o.text(columns[1],523,20,16,o.muted,'right');o.text(columns[2],632,20,16,o.muted,'right');
        bands(g,rows,o,([,a,b],y,s)=>{
          const start=x(a),end=x(b);
          const distance=Math.abs(start-end);
          if(range) {
            line(g,start,y,end,y,s.mark,7);
            for(const px of [start,end])line(g,px,y-10,px,y+10,s.mark,3);
          } else if(arrow) {
            if(a===b) dot(g,end,y,5,s.mark);
            else {
              const head=Math.sign(end-start)*Math.min(13,distance*.72);
              line(g,start,y,end-head*.6,y,s.mark,4);
              line(g,start,y-6,start,y+6,s.mark,2);
              g.beginPath();g.moveTo(end,y);g.lineTo(end-head,y-8);g.lineTo(end-head,y+8);g.closePath();
              g.fillStyle=s.mark;g.fill();
            }
          } else {
            line(g,start,y,end,y,s.mark,3);
            dot(g,start,y,8,white,s.mark,2.5);
            dot(g,end,y,distance<15?5:8,s.mark);
          }
          o.text(o.fmt(a),523,y,17,s.ink,'right',s.on,81);
          o.text(o.fmt(b),632,y,17,s.ink,'right',s.on,96);
        });
      }
    });
  }
  // Displace only labels along the outside lanes. Leaders stay attached
  // to the true endpoint even when multiple observations have the same value.
  function spread(coords) {
    const sorted=coords.map((y,i)=>({y,i})).sort((a,b)=>a.y-b.y);
    let prev=10;
    for(const item of sorted){item.y=Math.max(item.y,prev+42);prev=item.y;}
    prev=400;
    for(const item of sorted.reverse()){item.y=Math.min(item.y,prev-42);prev=item.y;}
    return sorted.sort((a,b)=>a.i-b.i).map(item=>item.y);
  }
  register({
    id:'slope',label:'Slope chart',family:'Change',columns:['Group','Before','After'],unit:'%',
    min:2,max:6,why:'Connect the same groups across two periods. Use a few lines to show a change in rank.',
    sample:[['Morning',78,68],['Afternoon',61,82],['Evening',47,54]],validate(){},
    draw(g,rows,o) {
      const [lo,hi]=domain(rows);
      const y=scale(lo,hi,346,60);
      const left=spread(rows.map(r=>y(r[1]))), right=spread(rows.map(r=>y(r[2])));
      o.text('Before',185,19,18,o.muted,'center',true);
      o.text('After',455,19,18,o.muted,'center',true);
      for(const x of [185,455])line(g,x,43,x,361,o.rule);
      for(const active of [false,true]) rows.forEach(([name,a,b],i)=>{
        const s=style(o,name);
        if(active!==s.on)return;
        line(g,185,y(a),455,y(b),s.mark,s.on?5:2.5);
        line(g,162,left[i],185,y(a),s.mark);line(g,455,y(b),478,right[i],s.mark);
        dot(g,185,y(a),5,s.mark);dot(g,455,y(b),5,s.mark);
        for(const [x,py,val,align] of [[153,left[i],a,'right'],[487,right[i],b,'left']]) {
          o.text(name,x,py-9,16,s.ink,align,s.on,150);
          o.text(o.fmt(val),x,py+10,17,s.ink,align,true,150);
        }
      });
    }
  });
  register({
    id:'radar',label:'Radar / Spider',family:'Compare',columns:['Axis','Actual','Goal'],unit:'points',
    min:3,max:7,why:'Compare two profiles across axes. Normalize every measure to the same 0–100 scale first.',
    sample:[['Quality',82,90],['Speed',58,80],['Cost control',76,70],['Service',93,85],['Retention',72,75]],validate:normalized,
    draw(g,rows,o){
      const at=(i,v)=>{
        const angle=2*Math.PI*i/rows.length-Math.PI/2;
        return [168+Math.cos(angle)*v*1.34,191+Math.sin(angle)*v*1.34];
      };
      function outline(points,color,width,dash=[]) {
        g.beginPath();g.moveTo(...points[0]);
        for(const p of points.slice(1))g.lineTo(...p);
        g.closePath();g.setLineDash(dash);g.strokeStyle=color;g.lineWidth=width;g.stroke();g.setLineDash([]);
      }
      for(const level of [25,50,75,100])outline(rows.map((_,i)=>at(i,level)),o.rule,1.2);
      rows.forEach(([name],i)=>{
        const s=style(o,name);
        line(g,168,191,...at(i,100),o.rule);
        o.text(String(i+1),...at(i,116),18,s.ink,'center',s.on);
      });
      outline(rows.map((r,i)=>at(i,r[2])),gray,2.5,[7,5]);
      outline(rows.map((r,i)=>at(i,r[1])),o.ink,3);
      rows.forEach(([name,v],i)=>{
        const s=style(o,name);
        dot(g,...at(i,v),s.on?8:5,s.ink,white,1.3);
      });
      o.text('0–100',344,28,16,o.muted);
      o.text('Actual',547,28,16,o.ink,'center',true);
      o.text('Goal',608,28,16,o.muted,'center');
      line(g,523,45,570,45,o.ink,3);line(g,587,45,628,45,gray,2,[7,4]);
      const step=302/rows.length;
      rows.forEach(([name,a,b],i)=>{
        const cy=55+(i+.5)*step,s=style(o,name);
        o.text(String(i+1),344,cy,16,s.ink,'left',s.on);
        o.text(name,367,cy,17,s.ink,'left',s.on,138);
        o.text(o.fmt(a),547,cy,18,s.ink,'center',true,58);
        o.text(o.fmt(b),608,cy,17,o.muted,'center',false,55);
      });
    }
  });
})();
