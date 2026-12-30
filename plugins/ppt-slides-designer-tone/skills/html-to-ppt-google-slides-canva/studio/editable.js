// Mirror the registry's local canvas primitives as an editable DrawingML group.
// Only visible marks enter the group. There is no workbook or hidden data table.
(() => {
  'use strict';
  const tau=Math.PI*2;
  const unsupported=()=>{throw Error('This drawing needs the portable PowerPoint export.');};

  // Split each circular arc into cubic segments of at most 90 degrees. This
  // preserves hollow sectors and clockwise/counterclockwise paths on ungroup.
  function arc(path,x,y,r,start,end,reverse=false) {
    const d=(end-start)*(reverse?-1:1);
    const sweep=(reverse?-1:1)*(d>=tau?tau:d<0?(d%tau+tau)%tau:d);
    const point=(a,k=0)=>[x+r*(Math.cos(a)-k*Math.sin(a)),y+r*(Math.sin(a)+k*Math.cos(a))];
    path.push([path.length?'lnTo':'moveTo',...point(start)]);
    if (!sweep) return;
    const steps=Math.ceil(Math.abs(sweep)/(tau/4)), delta=sweep/steps;
    const k=4/3*Math.tan(delta/4);
    for(let i=0;i<steps;i++) {
      const a=start+i*delta,b=a+delta;
      path.push(['cubicBezTo',...point(a,k),...point(b,-k),...point(b)]);
    }
  }

  function capture() {
    const marks=[];
    function observe(g) {
      let path=[],circle,previous;
      function draw(kind,geometry) {
        const key=kind==='fill'?'fillStyle':'strokeStyle';
        if (!/^#[0-9a-f]{6}$/i.test(g[key])) unsupported();
        const paint={color:g[key],alpha:g.globalAlpha};
        if (kind==='stroke') Object.assign(paint,{width:g.lineWidth,dash:g.getLineDash()});
        // A filled, outlined point or sector should select as one object.
        if (!geometry && previous && previous===marks.at(-1) && !previous[kind]) {
          previous[kind]=paint;
          return;
        }
        const item=geometry||circle||{kind:'path',path:[...path]};
        const mark={...item,[kind]:paint};
        marks.push(mark);
        previous=geometry?null:mark;
      }
      function label(value,x,y,maxWidth) {
        const match=g.font.match(/([\d.]+)px\s+(.+)/);
        if (!match || g.textBaseline!=='middle') unsupported();
        const width=g.measureText(value).width;
        if (!width || maxWidth<=0) return;
        const align=({center:'ctr',right:'r',end:'r'})[g.textAlign]||'l';
        const edge=align==='ctr'?2*Math.min(x,640-x):align==='r'?x:640-x;
        const limit=Math.min(edge,maxWidth??640);
        const scale=Math.min(1,limit/width);
        // PowerPoint cannot use canvas's horizontal-only text compression.
        // Fit the same visible string inside the plot, preserving its anchor.
        const size=Math.max(1.34,Number(match[1])*scale);
        const w=Math.min(edge,width*scale*1.09+2),h=size*1.24;
        const left=x-(align==='ctr'?w/2:align==='r'?w:0);
        if (w<=0) return;
        marks.push({kind:'text',lines:[String(value)],x:left,y:y-h/2,w,h,size,align,
          bold:/\b(bold|[7-9]00)\b/.test(g.font),fill:g.fillStyle,alpha:g.globalAlpha,
          family:match[2].split(',')[0].replace(/["']/g,'').trim(),middle:true});
      }
      const actions={
        beginPath(){path=[];circle=previous=null;},
        moveTo(x,y){path.push(['moveTo',x,y]);circle=previous=null;},
        lineTo(x,y){path.push(['lnTo',x,y]);circle=previous=null;},
        bezierCurveTo(...p){path.push(['cubicBezTo',...p]);circle=previous=null;},
        closePath(){path.push(['close']);previous=null;},
        arc(x,y,r,a,b,reverse) {
          circle=!path.length && (b-a)*(reverse?-1:1)>=tau
            ? {kind:'ellipse',x:x-r,y:y-r,w:r*2,h:r*2}:null;
          previous=null;
          arc(path,x,y,r,a,b,reverse);
        },
        fill(){draw('fill');},stroke(){draw('stroke');},
        fillRect(x,y,w,h){if(w&&h) draw('fill',{kind:'rect',x,y,w,h});},
        strokeRect(x,y,w,h){draw('stroke',{kind:'rect',x,y,w,h});},
        fillText:label
      };
      const passive=new Set(['save','restore','setLineDash','getLineDash','measureText']);
      // The real canvas owns the font metrics, paint normalization and save
      // stack. Reject new drawing APIs until their editable equivalent exists.
      return new Proxy(g,{
        get(target,key) {
          const native=target[key];
          if (typeof native!=='function') return native;
          if (passive.has(key)) return native.bind(target);
          if (!Object.hasOwn(actions,key)) return unsupported;
          return (...args)=>{actions[key](...args);return native.apply(target,args);};
        },
        set(target,key,value){target[key]=value;return true;}
      });
    }
    return {observe,marks};
  }

  // Canva's importer may drop stroke-only paths. Outline those strokes as
  // filled polygons in the optional Canva copy, retaining the dash phase.
  function outline(mark) {
    const pen=mark.stroke;
    if(!pen || mark.fill || mark.kind==='text') return [mark];
    const {x,y,w,h}=mark;
    let source=mark.path;
    if (mark.kind==='rect') source=[['moveTo',x,y],['lnTo',x+w,y],['lnTo',x+w,y+h],['lnTo',x,y+h],['close']];
    if (mark.kind==='ellipse') {
      source=Array.from({length:40},(_,i)=>[i?'lnTo':'moveTo',x+w*(1+Math.cos(i*tau/40))/2,y+h*(1+Math.sin(i*tau/40))/2]);
      source.push(['close']);
    }
    if(!source || !pen.dash.every(v=>Number.isFinite(v)&&v>0)) return [mark];
    const packed=[];
    let path=[],pos,start,step=0,remaining=Infinity;
    const flush=()=>{
      if(path.length)packed.push({kind:'path',path,fill:pen});
      path=[];
    };
    function line(to) {
      const [a,b]=pos,dx=to[0]-a,dy=to[1]-b,len=Math.hypot(dx,dy);
      if (len>1e-6) {
        const nx=dy/len*pen.width/2,ny=-dx/len*pen.width/2;
        let t=0;
        while (t<len) {
          const delta=Math.min(remaining,len-t);
          if (!(step%2) && delta>1e-6) {
            const x1=a+t/len*dx,y1=b+t/len*dy,x2=a+(t+delta)/len*dx,y2=b+(t+delta)/len*dy;
            path.push(['moveTo',x1+nx,y1+ny],['lnTo',x2+nx,y2+ny],['lnTo',x2-nx,y2-ny],['lnTo',x1-nx,y1-ny],['close']);
            if(path.length>=600)flush();
          }
          t+=delta;
          remaining-=delta;
          if(remaining<=1e-6) {
            step=(step+1)%pen.dash.length;
            remaining=pen.dash[step];
          }
        }
      }
      pos=to;
    }
    for(const [cmd,...args] of source) {
      if(cmd==='moveTo') {pos=start=args;step=0;remaining=pen.dash[0]||Infinity;}
      else if(cmd==='lnTo') line(args);
      else if(cmd==='close') line(start);
      else if(cmd==='cubicBezTo') {
        const from=pos;
        for(let i=1;i<=16;i++){
          const t=i/16,u=1-t;
          line([0,1].map(k=>u**3*from[k]+3*u*u*t*args[k]+3*u*t*t*args[2+k]+t**3*args[4+k]));
        }
      } else unsupported();
    }
    flush();
    return packed.length?packed:[mark];
  }

  function group(item,nextId,{emu,esc,shape,fill,faces,canva=false}) {
    if (!item.marks?.length) unsupported();
    function geometry(mark) {
      let {kind,x,y,w,h,path}=mark;
      if (path) {
        const xs=[],ys=[];
        for (const [, ...args] of path) {
          for(let i=0;i<args.length;i+=2) {xs.push(args[i]);ys.push(args[i+1]);}
        }
        x=Math.min(...xs);y=Math.min(...ys);
        w=Math.max(...xs)-x;h=Math.max(...ys)-y;
      }
      if (![x,y,w,h].every(Number.isFinite)) unsupported();
      if (w<0) {x+=w;w=-w;}
      if (h<0) {y+=h;h=-h;}
      const cx=Math.max(1,emu(w)),cy=Math.max(1,emu(h));
      const pos='<a:xfrm><a:off x="'+emu(x)+'" y="'+emu(y)+'"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm>';
      if (!path) return pos+'<a:prstGeom prst="'+kind+'"><a:avLst/></a:prstGeom>';
      const commands=path.map(([cmd,...args])=>{
        if (cmd==='close') return '<a:close/>';
        let points='';
        for(let i=0;i<args.length;i+=2) {
          points+='<a:pt x="'+emu(args[i]-x)+'" y="'+emu(args[i+1]-y)+'"/>';
        }
        return '<a:'+cmd+'>'+points+'</a:'+cmd+'>';
      }).join('');
      return pos+'<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/>'+
        '<a:pathLst><a:path w="'+cx+'" h="'+cy+'" fill="'+(mark.fill?'norm':'none')+'">'+commands+'</a:path></a:pathLst></a:custGeom>';
    }
    function stroke(line) {
      if (!line) return '<a:ln><a:noFill/></a:ln>';
      const {width,color,alpha,dash}=line;
      let pattern='';
      for(let i=0;i<dash.length;i+=2) {
        pattern+='<a:ds d="'+Math.round(dash[i]*100000/width)+'" sp="'+Math.round(dash[i+1]*100000/width)+'"/>';
      }
      return '<a:ln cap="flat" w="'+emu(width)+'">'+fill(color,alpha)+
        (pattern?'<a:custDash>'+pattern+'</a:custDash>':'<a:prstDash val="solid"/>')+'<a:round/></a:ln>';
    }
    const id=nextId(), extent=' cx="'+emu(item.w)+'" cy="'+emu(item.h)+'"/>';
    const children=(canva?item.marks.flatMap(outline):item.marks).map(mark=>{
      const n=nextId();
      if (mark.kind==='text') return shape({...mark,faces:faces?.(mark)},n);
      const paint=mark.fill?fill(mark.fill.color,mark.fill.alpha):'<a:noFill/>';
      return '<p:sp><p:nvSpPr><p:cNvPr id="'+n+'" name="Plot '+mark.kind+' '+n+'"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>'+
        '<p:spPr>'+geometry(mark)+paint+stroke(mark.stroke)+'</p:spPr></p:sp>';
    }).join('');
    return '<p:grpSp><p:nvGrpSpPr><p:cNvPr id="'+id+'" name="'+esc(item.alt)+'"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'+
      '<p:grpSpPr><a:xfrm><a:off x="'+emu(item.x)+'" y="'+emu(item.y)+'"/><a:ext'+extent+
      '<a:chOff x="0" y="0"/><a:chExt'+extent+'</a:xfrm></p:grpSpPr>'+children+'</p:grpSp>';
  }
  window.ToneEditable=Object.freeze({capture,group});
})();
