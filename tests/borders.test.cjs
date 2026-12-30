'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
global.window={};
const studio='../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/';
for(const file of ['charts','charts-series','borders','charts-parts'])require(studio+file+'.js');
const B=window.ToneBorders;
const near=(lng,lat,scale=18)=>B.visibleRegions(lng-2,lng+2,lat-2,lat+2,scale);
const originals=new Set(B.regions);
test('the nine original sets survive and zoomed regions add valid administrative lines',()=>{
  assert.deepEqual(B.visibleRegions(-180,180,-90,90,2),B.regions);
  const lines=B.visibleRegions(-180,180,-90,90,18);
  assert.equal(lines.length,B.regions.length+1454);
  for(const line of lines.slice(B.regions.length)){
    assert.ok(line.length>=2);
    line.forEach(([x,y],i)=>{
      assert.ok(Number.isInteger(x)&&Number.isInteger(y));
      assert.ok(Math.abs(x)<=18000&&Math.abs(y)<=9000);
      if(i)assert.notDeepEqual(line[i-1],[x,y]);
    });
  }
});
test('only local detail is drawn and dense lines drop out at lower zoom',()=>{
  for(const [name,x,y] of [
    ['Japan',139,36],['South Korea',127,36],['Taiwan',121,24],['Vietnam',106,21],
    ['Germany',10,51],['France',2,47],['UK',0,52],['Nigeria',7,9],['Mexico',-100,22],
    ['Argentina',-64,-32],['New Zealand',175,-39]
  ]){
    const lines=near(x,y);
    assert.ok(lines.some(p=>!originals.has(p)),name);
    assert.ok(near(x,y,2).every(p=>originals.has(p)),name);
    for(const line of lines){
      assert.ok(line.some(([u])=>u>=100*(x-2))&&line.some(([u])=>u<=100*(x+2)));
      assert.ok(line.some(([,v])=>v>=100*(y-2))&&line.some(([,v])=>v<=100*(y+2)));
    }
  }
  assert.equal(near(-145,-29).length,0);
});
test('actual chart draws extra Japan lines, respects the crop and leaves world charts clear',()=>{
  const paint=rows=>{
    let drawn=0;
    const ctx=new Proxy({},{get(g,k){
      if(k in g)return g[k];
      return (...args)=>{
        if(g.strokeStyle!=='#A1B5B7'||!['moveTo','lineTo'].includes(k))return;
        const [x,y]=args;
        assert.ok(x>=3.999&&x<=432.001&&y>=47.999&&y<=332.001);
        drawn++;
      };
    }});
    window.ToneCharts.get('map').draw(ctx,rows,{fmt:String,text(){}});
    return drawn;
  };
  const tokyo=['Tokyo',35.68,139.69,3];
  assert.ok(paint([tokyo])>10);
  assert.equal(paint([tokyo,['London',51.5,-0.1,2]]),0);
  paint([['West',0,179,1],['East',1,-179,3]]);
});
