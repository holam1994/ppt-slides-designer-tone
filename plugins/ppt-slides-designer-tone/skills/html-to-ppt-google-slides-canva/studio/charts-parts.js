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
  function positivePaths(rows,flow=false){
    const paths=new Set();
    for(const [label,n] of rows){
      const nodes=pair(label), key=normal(nodes.join('>'));
      if(nodes.length<2||nodes.length>4||nodes.some(s=>!s||[...s].length>18)||n<=0)
        throw Error('Use two to four names of at most 18 characters separated by > and a positive amount.');
      if(flow&&nodes.length!==pair(rows[0][0]).length)throw Error('Use the same number of stages in every flow.');
      if(paths.has(key))throw Error('Combine duplicate paths into one row before drawing.');
      if([...paths].some(p=>key.startsWith(p+'>')||p.startsWith(key+'>')))
        throw Error('Enter leaf amounts only. Parent totals are calculated.');
      paths.add(key);
    }
  }
  add({
    id:'sankey',label:'Sankey',family:'Flow',
    why:'Trace complete paths such as Web > Trial > Sale. Keep the same two to four stages on every row.',
    columns:['From > To','Amount'],min:2,max:16,unit:'orders',
    sample:[['Web > Try > Buy',33],['Web > Try > Exit',52],['Phone > Try > Buy',28],['Phone > Try > Exit',12]],
    validate:rows=>positivePaths(rows,true),
    draw(g,rows,o){
      const stages=pair(rows[0][0]).map(()=>new Map()), sum=total(rows);
      const links=rows.map(([name,n])=>{
        const ends=pair(name).map((label,k)=>{
          const layer=stages[k],id=normal(label);
          if(!layer.has(id))layer.set(id,{label,n:0,i:layer.size,in:0,out:0});
          const node=layer.get(id);
          node.n+=n;
          if(o.focus===name)node.active=true;
          return node;
        });
        return {name,n,ends};
      });
      const chosen=links.find(v=>v.name===o.focus);
      o.text(chosen?pair(chosen.name).join(' → ')+' · '+o.fmt(chosen.n):'Total flow · '+o.fmt(fixed(sum)),
        320,18,19,chosen?o.accent:o.ink,'center',true,610);
      const peak=Math.max(...stages.map(m=>m.size)),gap=peak>10?16:peak>6?21:34, scale=(314-(peak-1)*gap)/sum;
      const pitch=624/stages.length;
      stages.forEach((layer,k)=>{
        let y=48+(peak-layer.size)*gap/2;
        for(const v of layer.values()){
          v.x=8+(k+.5)*pitch;v.y=y;
          y+=v.n*scale+gap;
        }
      });
      for(let k=0;k<stages.length-1;k++){
        // Each stage has independent in/out offsets. Sorting by the opposite
        // endpoint keeps adjacent ribbons together through splits and merges.
        for(const l of [...links].sort((a,b)=>a.ends[k+1].i-b.ends[k+1].i)){
          const a=l.ends[k];l.y0=a.y+a.out;a.out+=l.n*scale;
        }
        for(const l of [...links].sort((a,b)=>a.ends[k].i-b.ends[k].i)){
          const b=l.ends[k+1];l.y1=b.y+b.in;b.in+=l.n*scale;
        }
        g.save();
        for(const l of [...links].sort((a,b)=>Number(a===chosen)-Number(b===chosen))){
          const a=l.ends[k].x+5,b=l.ends[k+1].x-5,m=(a+b)/2,h=l.n*scale;
          const {y0,y1}=l;
          g.beginPath();g.moveTo(a,y0);g.bezierCurveTo(m,y0,m,y1,b,y1);
          g.lineTo(b,y1+h);g.bezierCurveTo(m,y1+h,m,y0+h,a,y0+h);g.closePath();
          g.globalAlpha=l===chosen?.85:.40;g.fillStyle=l===chosen?o.accent:colors[2];g.fill();
          g.globalAlpha=1;g.strokeStyle='#FFFFFF';g.lineWidth=.7;g.stroke();
        }
        g.restore();
      }
      for(const layer of stages) for(const v of layer.values()){
        const ink=v.active?o.accent:o.ink, cy=v.y+v.n*scale/2;
        block(g,v.x-5,v.y,10,v.n*scale,ink);
        const size=peak>10?12:peak>6?14:16, label=v.label+' · '+o.fmt(fixed(v.n));
        const width=Math.min(pitch-14,label.length*size*.8+14);
        block(g,v.x-width/2,cy-size*.62,width,size*1.24,'#FFFFFF');
        o.text(label,v.x,cy,size,ink,'center',!!v.active,width-5);
      }
    }
  });
  add({
    id:'sunburst',label:'Sunburst',family:'Composition',
    why:'Break down a whole into two to four levels. Enter only leaf values. Parents are calculated.',
    columns:['Parent > Child','Amount'],min:2,max:16,unit:'orders',
    sample:[['Web > Ads > Search',33],['Web > Ads > Video',27],['Retail > North',25],['Retail > South',15]],
    validate:rows=>positivePaths(rows),
    draw(g,rows,o){
      const root={children:new Map(),n:total(rows)}, depth=Math.max(...rows.map(r=>pair(r[0]).length));
      for(const [label,n] of rows){
        let v=root;
        for(const name of pair(label)){
          const key=normal(name);
          if(!v.children.has(key))v.children.set(key,{children:new Map(),n:0});
          v=v.children.get(key);v.n+=n;
          if(o.focus===label)v.active=true;
        }
        v.label=label;
      }
      let idx=0,parent=0;
      const step=Math.min(48,344/rows.length), dr=122/depth, size=rows.length>11?13:16;
      function draw(node,start,level){
        for(const child of node.children.values()){
          const end=start+tau*child.n/root.n, inner=35+level*dr;
          const shade=child.active?o.accent:child.label?colors[idx%colors.length]:colors[(parent++%3)*2];
          slice(g,166,190,start,end,inner+dr,inner,shade);
          if(child.label){
            const y=190+(idx-(rows.length-1)/2)*step;
            block(g,338,y-6,11,12,shade);
            o.text(pair(child.label).join(' › '),357,y,size,child.active?o.accent:o.ink,'left',!!child.active,198);
            o.text(o.fmt(child.n),636,y,size,child.active?o.accent:o.ink,'right',true,76);
            idx++;
          } else draw(child,start,level+1);
          start=end;
        }
      }
      draw(root,-Math.PI/2,0);
      o.text(o.fmt(fixed(root.n)),166,190,17,o.ink,'center',true,61);
    }
  });

  // Use the shortest longitude interval for regional views, including the
  // Pacific date line. Clip before export so off-plot points never move shapes.
  function backdrop(g,rows){
    const angles=rows.map(r=>r[2]).sort((a,b)=>a-b), lat=rows.map(r=>r[1]);
    let gap=-1,origin;
    angles.forEach((a,i)=>{
      const b=angles[i+1]??angles[0]+360;
      if(b-a>gap){gap=b-a;origin=b;}
    });
    const span=360-gap, height=Math.max(...lat)-Math.min(...lat);
    const regional=span<=120&&height<=86;
    const center=regional?(origin+span/2+540)%360-180:0;
    const mid=regional?(Math.min(...lat)+Math.max(...lat))/2:0;
    const scale=regional?Math.min(336/Math.max(16,span),223/Math.max(12,height)):1.055;
    const x=lon=>217+(lon-center)*scale,y=a=>190-(a-mid)*scale;
    const project=lon=>x(lon+360*Math.round((center-lon)/360));
    const planes=[[0,4,1],[0,432,-1],[1,48,1],[1,332,-1]];
    const inside=(p,[k,b,d])=>(p[k]-b)*d>=0;
    function cut(a,b,[k,v]){
      const t=(v-a[k])/(b[k]-a[k]);
      return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    }
    function land(poly){
      for(const side of planes){
        const out=[];
        let prev=poly.at(-1);
        for(const p of poly){
          if(inside(prev,side)!==inside(p,side))out.push(cut(prev,p,side));
          if(inside(p,side))out.push(p);
          prev=p;
        }
        if(out.length<3)return;
        poly=out;
      }
      g.beginPath();poly.forEach(([u,v],i)=>i?g.lineTo(u,v):g.moveTo(u,v));
      g.closePath();g.fill();g.stroke();
    }
    function borders(poly){
      let any=false;g.beginPath();
      for(let i=1;i<poly.length;i++){
        let a=poly[i-1],b=poly[i];
        for(const side of planes){
          if(!inside(a,side)&&!inside(b,side)){a=null;break;}
          if(!inside(a,side))a=cut(a,b,side);
          else if(!inside(b,side))b=cut(a,b,side);
        }
        if(a){g.moveTo(...a);g.lineTo(...b);any=true;}
      }
      if(any)g.stroke();
    }
    block(g,4,48,428,284,'#F3F7F7');
    const {world,visibleRegions}=window.ToneBorders;
    for(const shift of regional&&Math.abs(center)>110?[0,Math.sign(center)*360]:[0]){
      const points=poly=>poly.map(([u,v])=>[x(u/100+shift),y(v/100)]);
      g.fillStyle='#CDDADB';g.strokeStyle='#879FA1';g.lineWidth=.62;
      world.forEach(poly=>land(points(poly)));
      if(regional){
        g.strokeStyle='#A1B5B7';g.lineWidth=.75;
        const lon=center-shift;
        visibleRegions(lon-213/scale,lon+215/scale,mid-142/scale,mid+142/scale,scale)
          .forEach(poly=>borders(points(poly)));
      }
    }
    return {x:regional?project:x,y,regional};
  }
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
    why:'Locate places by latitude and longitude. Zoom follows the data. Boundaries are approximate. Compare overlapping marks in the key.',
    columns:['Place','Latitude','Longitude','Amount'],min:1,max:24,unit:'orders',
    sample:[['Lima',-12.05,-77.04,32],['Dakar',14.72,-17.47,57],['Mumbai',19.08,72.88,83],['Tokyo',35.68,139.69,39]],
    validate(rows){
      if(rows.some(([,lat,lon,n])=>Math.abs(lat)>90||Math.abs(lon)>180||n<=0))
        throw Error('Use latitude from −90 to 90, longitude from −180 to 180 and a positive amount.');
    },
    draw(g,rows,o){
      const {x,y,regional}=backdrop(g,rows);
      const peak=Math.max(...rows.map(r=>r[3]));
      const points=rows.map(([label,lat,lon,n],i)=>({x:x(lon),y:y(lat),r:(rows.length>12?12:18)*Math.sqrt(n/peak),i,active:o.focus===label}));
      if(points.some((a,i)=>points.slice(i+1).some(b=>Math.hypot(a.x-b.x,a.y-b.y)<a.r+b.r)))
        o.text('Some locations overlap. Compare the listed values.',217,28,16,o.ink,'center',false,422);
      const keys=markerLabels(points);
      const step=Math.min(64,326/rows.length);
      rows.forEach(([name,,,n],i)=>{
        const mark=points[i],key=keys[i],cy=190+(i-(rows.length-1)/2)*step;
        const ink=mark.active?o.accent:o.ink;
        line(g,mark.x,mark.y,key.x,key.y,ink,1.5);
        if(rows.length>8){
          const size=rows.length>18?12:15;
          o.text(String(i+1),452,cy,size,ink,'center',true);
          o.text(name,466,cy,size,ink,'left',mark.active,102);
          o.text(o.fmt(n),637,cy,size,ink,'right',true,66);
          return;
        }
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
      o.text((regional?'Regional':'World')+' · Approximate borders · Area shows amount',217,352,16,o.muted,'center',false,425);
    }
  });
})();
