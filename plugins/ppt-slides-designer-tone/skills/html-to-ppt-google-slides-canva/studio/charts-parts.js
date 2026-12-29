/* Composition, geography and flows. All geometry is local to the plot. */
(() => {
  'use strict';
  const add = spec=>window.ToneCharts.register(spec);
  const tau=2*Math.PI;
  const colors=['#41555D','#99AAB0','#64777F','#D6DEE0','#52686C','#B5C4C6','#758A91'];
  const total=rows=>rows.reduce((s,r)=>s+r[1],0);
  const fixed=n=>Math.round(n*100)/100;
  const percent=f=>f>0&&f<.001?'<0.1%':f<1&&f>.999?'>99.9%':Number((100*f).toFixed(1))+'%';
  const color=(o,label,i)=>o.focus===label?o.accent:colors[i%colors.length];
  function line(g,x,y,x2,y2,stroke,width=1){
    g.strokeStyle=stroke;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();
  }
  function block(g,x,y,w,h,fill){g.fillStyle=fill;g.fillRect(x,y,w,h);}
  function circle(g,x,y,r,fill){
    g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,tau);g.fill();
  }
  function slice(g,x,y,a,b,r,inner,fill){
    if (a>=b) return;
    g.beginPath();g.arc(x,y,r,a,b);
    if(inner) g.arc(x,y,inner,b,a,true);
    else g.lineTo(x,y);
    g.closePath();g.fillStyle=fill;g.fill();
    g.strokeStyle='#FFF';g.lineWidth=1.7;g.stroke();
  }
  function amounts(rows){
    if (rows.some(r=>r[1]<0)||total(rows)<=0) throw Error('Use nonnegative parts with a positive total.');
  }
  function legend(g,o,rows){
    const sum=total(rows), step=Math.min(72,336/rows.length);
    rows.forEach(([label,value],i)=>{
      const cy=190+(i-(rows.length-1)/2)*step, active=label===o.focus;
      block(g,352,cy-16,12,31,color(o,label,i));
      o.text(label,375,cy-11,18,active?o.accent:o.ink,'left',active,255);
      o.text(o.fmt(value),375,cy+11,17,o.ink,'left',false,149);
      o.text(percent(value/sum),630,cy+11,17,active?o.accent:o.muted,'right',active,94);
    });
  }
  const splitSample=[['Direct',42],['Search',31],['Referrals',18],['Other',9]];
  for (const id of ['pie','doughnut']) add({
    id,label:id==='pie'?'Pie':'Doughnut',family:'Composition',
    why:'Show a few mutually exclusive parts of one known whole. Use counts or amounts.',
    columns:['Part','Amount'],min:2,max:6,unit:'orders',sample:splitSample,validate:amounts,
    draw(g,rows,o){
      let angle=-Math.PI/2;
      const sum=total(rows),ring=id==='doughnut';
      rows.forEach(([label,v],i)=>{
        const next=angle+tau*v/sum;
        slice(g,168,190,angle,next,155,ring?89:0,color(o,label,i));
        angle=next;
      });
      if(ring){
        o.text('Total',168,171,18,o.muted,'center');
        o.text(o.fmt(fixed(sum)),168,203,27,o.ink,'center',true,152);
      }
      legend(g,o,rows);
    }
  });
  add({
    id:'treemap',label:'Treemap',family:'Composition',
    why:'Compare parts of a whole by rectangle area. Use non-overlapping groups.',
    columns:['Part','Amount'],min:2,max:6,unit:'orders',sample:splitSample,validate:amounts,
    draw(g,rows,o){
      // Split the longest edge at the most balanced partition by mass.
      function tile(parts,x,y,w,h){
        if(parts.length===1){
          const [name,n,i]=parts[0];
          block(g,x,y,w,h,color(o,name,i));
          g.strokeStyle='#FFF';g.lineWidth=2;g.strokeRect(x,y,w,h);
          if(w>87 && h>52){
            const ink=(o.focus===name || [0,2,4].includes(i))?'#FFFFFF':'#13282C';
            o.text(name,x+w/2,y+h/2-11,17,ink,'center',true,w-14);
            o.text(o.fmt(n),x+w/2,y+h/2+12,17,ink,'center',false,w-14);
          }
          return;
        }
        const sum=total(parts);
        let split=1,share=parts[0][1]/sum;
        while(split<parts.length-1){
          const next=share+parts[split][1]/sum;
          if(Math.abs(next-.5)>=Math.abs(share-.5))break;
          share=next;split++;
        }
        if(w>=h){
          tile(parts.slice(0,split),x,y,w*share,h);
          tile(parts.slice(split),x+w*share,y,w*(1-share),h);
        } else {
          tile(parts.slice(0,split),x,y,w,h*share);
          tile(parts.slice(split),x,y+h*share,w,h*(1-share));
        }
      }
      tile(rows.map(([n,v],i)=>[n,v,i]).filter(r=>r[1]>0).sort((a,b)=>b[1]-a[1]),6,29,322,322);
      legend(g,o,rows);
    }
  });
  add({
    id:'mekko',label:'Marimekko (Mekko)',family:'Composition',
    why:'Compare market size by width and mix by height. Name A and B on the slide. Enter amounts, not rates.',
    columns:['Group','A','B'],min:2,max:5,unit:'orders',
    sample:[['North',55,35],['West',21,49],['East',25,15]],
    validate(rows){
      if(rows.some(([,a,b])=>a<0||b<0||a+b<=0))throw Error('Each group needs two nonnegative amounts with a positive total.');
    },
    draw(g,rows,o){
      const grand=rows.reduce((s,[,a,b])=>s+a+b,0);
      let x=58;
      const top=48,h=246;
      o.text('Width shows group total',58,17,17,o.ink,'left',false,312);
      for(const [i,n] of ['A','B'].entries()){
        block(g,480+i*82,8,17,17,i?'#C8D5D7':colors[0]);
        o.text(n,504+i*82,17,17,o.ink,'left',true);
      }
      for(const p of [0,50,100])o.text(p+'%',49,top+h*(1-p/100),15,o.muted,'right');
      rows.forEach(([label,a,b],i)=>{
        const w=(a+b)*570/grand,hA=a*h/(a+b),active=o.focus===label;
        block(g,x,top,w,h-hA,'#C8D5D7');
        block(g,x,top+h-hA,w,hA,active?o.accent:colors[0]);
        if(i)line(g,x,top,x,top+h,'#FFFFFF',1.5);
        for(const [n,y,s,ink] of [[b,top,h-hA,o.ink],[a,top+h-hA,hA,'#FFF']]){
          if(w>56&&s>26)o.text(o.fmt(n),x+w/2,y+s/2,17,ink,'center',true,w-12);
        }
        const tx=58+(i+.5)*570/rows.length;
        line(g,x+w/2,top+h+3,tx,313,active?o.accent:o.muted,1);
        o.text(label,tx,329,17,active?o.accent:o.ink,'center',active,562/rows.length-5);
        o.text(o.fmt(fixed(a+b)),tx,353,16,o.ink,'center',false,562/rows.length-5);
        x+=w;
      });
    }
  });
  add({
    id:'waterfall',label:'Waterfall',family:'Change',
    why:'Start with an initial amount, then enter signed changes. The last bar is the calculated total.',
    columns:['Driver','Change'],min:2,max:7,unit:'orders',
    sample:[['Start',240],['New',82],['Upgrades',30],['Refunds',-46],['Lost',-28]],
    validate(rows){if(!rows.some(r=>r[1]))throw Error('Enter at least one nonzero contribution.');},
    draw(g,rows,o){
      let current=0;
      const bars=rows.map(([label,v])=>{
        const before=current;current=fixed(before+v);return [label,before,current,v];
      });
      bars.push(['Total',0,current,current]);
      const values=[0,...bars.map(r=>r[2])],min=Math.min(...values),max=Math.max(...values);
      const y=v=>302-259*(v-min)/(max-min),step=628/bars.length,bw=step*.64;
      line(g,6,y(0),634,y(0),o.muted);
      bars.forEach(([label,a,b,n],i)=>{
        const x=6+(i+.5)*step,isTotal=i===rows.length,active=!isTotal&&label===o.focus;
        const shade=active?o.accent:isTotal?o.ink:n<0?'#A1B1B5':colors[2];
        const top=Math.min(y(a),y(b));
        if(i>0)line(g,x-step+bw/2,y(isTotal?b:a),x-bw/2,y(isTotal?b:a),o.muted,1.5);
        block(g,x-bw/2,top,bw,Math.abs(y(b)-y(a)),shade);
        const val=(n>0&&i&&!isTotal?'+':'')+o.fmt(n);
        o.text(val,x,y(b)+(n<0?16:-16),18,active?o.accent:o.ink,'center',true,step-5);
        o.text(label,x,354,17,active?o.accent:o.ink,'center',isTotal||active,step-4);
      });
    }
  });
  add({
    id:'funnel',label:'Funnel',family:'Flow',
    why:'Track one cohort through ordered stages with decreasing counts. Width shows the stage count.',
    columns:['Stage','Count'],min:2,max:6,unit:'visitors',
    sample:[['Visitors',920],['Sign-ups',630],['Trials',415],['Paid',196]],
    validate(rows){
      if(rows[0][1]<=0||rows.some(([,n],i)=>n<0||(i&&n>rows[i-1][1])))
        throw Error('Start above zero and enter non-increasing counts for the same cohort.');
    },
    draw(g,rows,o){
      o.text('Stage',6,20,16,o.muted);
      o.text('Count',524,20,16,o.muted,'right');
      o.text('Of start',632,20,16,o.muted,'right');
      line(g,5,39,635,39,o.rule);
      const h=315/rows.length;
      rows.forEach(([name,n],i)=>{
        const p=n/rows[0][1],y=46+(i+.5)*h,w=p*273,sel=o.focus===name;
        block(g,296-w/2,y-h*.39,w,h*.78,sel?o.accent:colors[2]);
        o.text(name,6,y,18,sel?o.accent:o.ink,'left',sel,141);
        o.text(o.fmt(n),524,y,18,sel?o.accent:o.ink,'right',sel,83);
        o.text(percent(p),632,y,17,sel?o.accent:o.muted,'right',sel,90);
      });
    }
  });
  function pair(label) {
    return label.normalize('NFKC').split('>').map(n=>n.trim());
  }
  function normal(name){return name.toLowerCase();}
  function positivePaths(rows){
    const paths=new Set();
    for(const [label,n] of rows){
      const nodes=pair(label), key=normal(nodes.join('>'));
      if(nodes.length!==2||nodes.some(s=>!s)||n<=0)
        throw Error('Use two names separated by > and a positive amount on each row.');
      if(paths.has(key))throw Error('Combine duplicate paths into one row before drawing.');
      paths.add(key);
    }
  }
  add({
    id:'sankey',label:'Sankey',family:'Flow',
    why:'Trace amounts from origins to destinations. Use one row per path across two stages.',
    columns:['From > To','Amount'],min:2,max:7,unit:'orders',
    sample:[['Web > Store',33],['Web > Delivery',52],['Phone > Store',28],['Phone > Delivery',12]],
    validate:positivePaths,
    draw(g,rows,o){
      const sides=[new Map(),new Map()];
      const links=rows.map(([name,n])=>{
        const ends=pair(name).map((node,k)=>{
          const index=sides[k],key=normal(node);
          if(!index.has(key))index.set(key,{name:node,n:0,id:index.size,used:0});
          const item=index.get(key);item.n+=n;
          if(o.focus===name)item.active=true;
          return item;
        });
        return {name,n,ends};
      });
      const selected=links.find(link=>link.name===o.focus);
      o.text(selected?pair(selected.name).join(' → ')+' · '+o.fmt(selected.n):'Total flow · '+o.fmt(fixed(total(rows))),
        320,20,19,selected?o.accent:o.ink,'center',true,604);
      const h=305, gap=44, scale=(h-gap*(Math.max(...sides.map(s=>s.size))-1))/total(rows);
      for(const [k,nodes] of sides.entries()){
        let top=52+(h-(nodes.size-1)*gap-scale*total(rows))/2;
        for(const item of nodes.values()){
          item.y=top;
          const cy=top+scale*item.n/2,sel=!!item.active;
          block(g,k?463:165,top,12,item.n*scale,sel?o.accent:o.ink);
          const x=k?484:156, align=k?'left':'right';
          o.text(item.name,x,cy-10,17,sel?o.accent:o.ink,align,sel,150);
          o.text(o.fmt(fixed(item.n)),x,cy+10,16,o.ink,align,false,150);
          top+=scale*item.n+gap;
        }
      }
      for(const k of [0,1]){
        for(const link of [...links].sort((a,b)=>a.ends[1-k].id-b.ends[1-k].id)){
          const node=link.ends[k];
          link[k]=node.y+node.used;node.used+=scale*link.n;
        }
      }
      g.save();
      for(const {name,n,0:y0,1:y1} of links.sort((a,b)=>Number(o.focus===a.name)-Number(o.focus===b.name))){
        const height=n*scale;
        g.beginPath();g.moveTo(177,y0);g.bezierCurveTo(326,y0,314,y1,463,y1);
        g.lineTo(463,y1+height);g.bezierCurveTo(314,y1+height,326,y0+height,177,y0+height);
        g.closePath();g.globalAlpha=name===o.focus ? .88 : .48;
        g.fillStyle=name===o.focus?o.accent:colors[2];g.fill();
        g.globalAlpha=1;g.strokeStyle='#FFFFFF';g.lineWidth=.8;g.stroke();
      }
      g.restore();
    }
  });
  add({
    id:'sunburst',label:'Sunburst',family:'Composition',
    why:'Break down a whole into two levels. Enter only leaf values. Parents are calculated.',
    columns:['Parent > Child','Amount'],min:2,max:7,unit:'orders',
    sample:[['Web > Direct',33],['Web > Search',27],['Retail > North',25],['Retail > South',15]],
    validate:positivePaths,
    draw(g,rows,o){
      const groups=new Map(), sum=total(rows);
      for(const [label,n] of rows){
        const [parent,name]=pair(label),key=normal(parent);
        if(!groups.has(key))groups.set(key,{parent,total:0,children:[]});
        const group=groups.get(key);
        group.total+=n;group.children.push({label,name,n});
      }
      const cx=168,cy=190;
      let angle=-Math.PI/2,idx=0;
      const step=342/(rows.length+groups.size);
      let y=19+step/2;
      for(const [k,{parent,total:mass,children}] of [...groups.values()].entries()){
        const end=angle+tau*mass/sum;
        const parentShade=colors[k%2===0?0:2];
        slice(g,cx,cy,angle,end,98,44,parentShade);
        block(g,350,y-8,14,16,parentShade);
        o.text(parent,371,y,17,o.ink,'left',true,155);
        o.text(o.fmt(fixed(mass)),632,y,17,o.ink,'right',true,96);
        y+=step;
        for(const {label,name,n} of children){
          const next=angle+tau*n/sum;
          const shade=color(o,label,idx++), active=o.focus===label;
          slice(g,cx,cy,angle,next,157,98,shade);
          block(g,370,y-6,12,12,shade);
          o.text(name,391,y,16,active?o.accent:o.ink,'left',active,135);
          o.text(o.fmt(n),632,y,16,active?o.accent:o.ink,'right',active,96);
          y+=step;
          angle=next;
        }
        line(g,cx+44*Math.cos(end),cy+44*Math.sin(end),
          cx+158*Math.cos(end),cy+158*Math.sin(end),'#FFFFFF',3);
      }
    }
  });

  // Hand-sketched continental outlines, longitude then latitude. The backdrop
  // is deliberately coarse. Marker centres use the actual input coordinates.
  const coasts=[
    [[-168,66],[-160,71],[-141,70],[-132,69],[-123,70],[-113,69],[-101,67],[-91,69],[-84,68],[-92,58],[-81,52],[-76,62],[-66,59],[-55,52],[-66,46],[-72,42],[-76,36],[-81,30],[-80,25],[-85,30],[-95,29],[-98,22],[-92,18],[-86,21],[-88,15],[-83,11],[-77,8],[-80,7],[-89,13],[-95,16],[-105,19],[-113,29],[-118,33],[-124,40],[-124,49],[-130,54],[-140,59],[-151,61],[-163,55],[-159,60],[-166,60],[-162,65]],
    [[-79,9],[-72,12],[-62,10],[-57,6],[-50,2],[-49,-1],[-41,-3],[-35,-7],[-39,-16],[-41,-22],[-49,-27],[-53,-33],[-58,-36],[-63,-40],[-67,-48],[-67,-54],[-71,-55],[-75,-48],[-73,-40],[-71,-28],[-70,-19],[-77,-13],[-81,-5],[-79,2]],
    [[-73,77],[-61,82],[-33,83],[-20,80],[-22,72],[-33,67],[-43,60],[-51,63],[-55,71]],
    [[-81,65],[-78,73],[-87,76],[-87,71],[-92,75],[-77,78],[-62,67],[-66,63]],
    [[-24,65],[-20,67],[-13,66],[-16,64],[-22,63]],
    [[-17,15],[-13,27],[-6,36],[11,37],[12,33],[20,30],[26,32],[33,31],[38,20],[44,12],[51,12],[48,5],[42,-1],[40,-11],[36,-19],[33,-25],[28,-33],[20,-35],[16,-30],[12,-17],[13,-8],[9,0],[10,4],[1,5],[-7,4],[-12,7]],
    [[44,-25],[44,-17],[50,-12],[49,-19],[46,-25]],
    [[-9,37],[-9,44],[-1,44],[-5,48],[5,52],[10,55],[17,55],[12,58],[5,59],[9,64],[19,69],[28,71],[42,68],[56,68],[70,73],[81,72],[98,77],[112,74],[124,73],[139,71],[152,71],[164,69],[179,67],[179,61],[162,59],[159,51],[155,55],[145,59],[137,54],[141,48],[134,43],[129,42],[129,36],[126,35],[124,40],[119,39],[121,31],[119,25],[110,21],[106,21],[109,12],[105,9],[103,13],[99,10],[104,2],[102,1],[99,5],[97,15],[93,20],[89,22],[83,19],[80,10],[77,7],[74,12],[71,20],[64,25],[58,26],[56,27],[50,30],[52,26],[57,25],[59,21],[54,17],[45,13],[39,20],[34,29],[35,36],[28,36],[24,40],[22,37],[16,44],[13,45],[17,40],[15,38],[9,44],[3,43],[-2,37]],
    [[-8,58],[-3,59],[-2,55],[2,51],[-5,50],[-5,54]],
    [[-10,55],[-6,55],[-7,51],[-10,52]],
    [[130,32],[135,34],[141,40],[144,44],[141,36],[139,34],[133,32]],
    [[121,18],[124,14],[126,8],[124,6],[120,12]],
    [[95,6],[103,2],[106,-6],[100,-3]],
    [[108,1],[117,7],[119,2],[116,-4],[110,-4]],
    [[105,-6],[114,-7],[119,-8],[114,-9],[106,-8]],
    [[119,-1],[123,2],[121,-6],[119,-4]],
    [[131,-1],[140,-2],[152,-6],[147,-10],[140,-8]],
    [[113,-22],[119,-19],[127,-14],[134,-12],[137,-17],[142,-11],[146,-18],[153,-27],[150,-35],[144,-39],[138,-35],[133,-32],[127,-32],[117,-35],[114,-29]],
    [[144,-41],[148,-41],[147,-44],[145,-43]],
    [[166,-46],[174,-40],[176,-35],[179,-38],[176,-42],[171,-45],[169,-47]],
    [[-180,-78],[-155,-76],[-126,-74],[-102,-72],[-71,-70],[-63,-63],[-59,-67],[-66,-74],[-38,-77],[-18,-71],[11,-70],[36,-68],[53,-65],[75,-70],[95,-67],[115,-66],[142,-67],[165,-75],[180,-78],[180,-90],[-180,-90]]
  ];
  function markerLabels(points){
    // Rank the mark positions on a deterministic grid. Move only the key
    // number, never the mark centre, when locations lie close to one another.
    const labels=[];
    for(const {x,y,r} of points){
      let best,score=Infinity;
      for(let cy=67;cy<=313;cy+=19){
        for(let cx=13;cx<428;cx+=19){
          if(points.some(p=>Math.hypot(cx-p.x,cy-p.y)<p.r+13))continue;
          if(labels.some(p=>Math.hypot(cx-p.x,cy-p.y)<24))continue;
          const distance=Math.hypot(cx-x,cy-y)-r;
          if(distance<score){score=distance;best={x:cx,y:cy};}
        }
      }
      labels.push(best);
    }
    return labels;
  }
  add({
    id:'map',label:'Map',family:'Geography',
    why:'Locate places by latitude and longitude. Area represents amount. Coastlines are approximate. Check nearby markers.',
    columns:['Place','Latitude','Longitude','Amount'],min:1,max:6,unit:'orders',
    sample:[['Lima',-12.05,-77.04,32],['Dakar',14.72,-17.47,57],['Mumbai',19.08,72.88,83],['Tokyo',35.68,139.69,39]],
    validate(rows){
      if(rows.some(([,lat,lon,n])=>Math.abs(lat)>90||Math.abs(lon)>180||n<=0))
        throw Error('Use latitude from −90 to 90, longitude from −180 to 180 and a positive amount.');
    },
    draw(g,rows,o){
      const scale=1.075, x=lon=>217+lon*scale,y=lat=>190-lat*scale;
      block(g,x(-180),y(90),360*scale,180*scale,'#F3F7F7');
      g.fillStyle='#CDDADB';
      for(const poly of coasts){
        g.beginPath();
        poly.forEach(([lon,lat],i)=>i?g.lineTo(x(lon),y(lat)):g.moveTo(x(lon),y(lat)));
        g.closePath();g.fill();
      }
      for(let lon=-120;lon<=120;lon+=60)line(g,x(lon),y(90),x(lon),y(-90),'#B6C8C9',.65);
      for(let lat=-60;lat<=60;lat+=30)line(g,x(-180),y(lat),x(180),y(lat),'#B6C8C9',lat ? .65 : 1.35);
      const peak=Math.max(...rows.map(r=>r[3]));
      const points=rows.map(([label,lat,lon,n],i)=>({x:x(lon),y:y(lat),r:18*Math.sqrt(n/peak),i,active:o.focus===label}));
      if(points.some((a,i)=>points.slice(i+1).some(b=>Math.hypot(a.x-b.x,a.y-b.y)<a.r+b.r)))
        o.text('Some locations overlap. Compare the listed values.',217,28,16,o.ink,'center',false,422);
      const keys=markerLabels(points);
      const step=Math.min(64,326/rows.length);
      rows.forEach(([name,,,n],i)=>{
        const mark=points[i],key=keys[i],cy=190+(i-(rows.length-1)/2)*step;
        const ink=mark.active?o.accent:o.ink;
        line(g,mark.x,mark.y,key.x,key.y,ink,1.5);
        o.text(String(i+1),456,cy-10,16,ink,'center',true);
        o.text(name,474,cy-10,17,ink,'left',mark.active,158);
        o.text(o.fmt(n),474,cy+12,17,ink,'left',true,158);
      });
      g.save();g.globalAlpha=.85;
      for(const p of [...points].sort((a,b)=>b.r-a.r))circle(g,p.x,p.y,p.r,p.active?o.accent:colors[2]);
      g.restore();
      keys.forEach(({x:cx,y:cy},i)=>{
        circle(g,cx,cy,11,'#FFF');
        o.text(String(i+1),cx,cy,15,points[i].active?o.accent:o.ink,'center',true);
      });
      o.text('Approximate coastlines  ·  Circle area shows amount',217,352,16,o.muted,'center',false,425);
    }
  });
})();
