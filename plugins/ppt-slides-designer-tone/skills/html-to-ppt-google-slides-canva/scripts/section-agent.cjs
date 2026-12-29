#!/usr/bin/env node
/* One approved story request per host process. Input and output are private. */
'use strict';
const {parseUniqueJSON}=require('../studio/evidence.js');
const director=require('../studio/director.js');
const exact=(v,keys)=>!!v && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k));

function session() {
  let task,revision,goal,ended=false;
  function close() { ended=true; task?.stop(); task=null; }
  function step(x) {
    if(ended) throw Error('Session ended.');
    if(exact(x,['action']) && x.action==='stop'){close();return {done:true};}
    if(!task) {
      if (!exact(x,['action','approved','revision','goal','sources'])||x.action!=='begin'||x.approved!==true ||
          typeof x.revision!=='string'||!/^section-[0-9a-z]{1,7}$/u.test(x.revision) ||
          !Array.isArray(x.sources)||!x.sources.length||x.sources.length>30)
        throw Error('Start with one approved section.');
      const slides=x.sources.map((row,i)=>{
        if(!exact(row,['source','title','body'])||row.source!==i+1) throw Error('Use numbered sources.');
        return {id:String(i+1),title:row.title,body:row.body};
      });
      revision=x.revision;goal=x.goal;
      task=director.session({slides},goal);
      return {done:false,...task.observe()};
    }
    const response=task.step(x);
    if(!response.done) return response;
    close();
    return {done:true,needsHumanReview:true,response:{revision,goal,plan:response.choice}};
  }
  return input=>{try{return step(input);}catch(e){close();throw e;}};
}
module.exports={session};
if (require.main===module) {
  const next=session();
  let buffer='',ended=false;
  process.stdin.setEncoding('utf8');
  function end(failed) {
    ended=true;buffer='';
    if(failed) {
      process.stderr.write('Cannot process this request. Check approval, fields, slide numbers and planning limits.\n');
      process.exitCode=1;
    }
    process.stdin.destroy();
  }
  function receive(line) {
    if (!line.trim()||Buffer.byteLength(line)>65536) throw Error();
    const result=next(parseUniqueJSON(line));
    process.stdout.write(JSON.stringify(result)+'\n');
    if (result.done) end(false);
  }
  process.stdin.on('data',chunk=>{
    if (ended) return;
    try {
      buffer+=chunk;
      let cut;
      while(!ended && (cut=buffer.indexOf('\n'))>=0) {
        const line=buffer.slice(0,cut);
        buffer=buffer.slice(cut+1);
        receive(line);
      }
      if(Buffer.byteLength(buffer)>65536) throw Error();
    } catch {end(true);}
  });
  process.stdin.on('end',()=>{
    if (ended) return;
    try {if (buffer) receive(buffer);if(!ended)end(true);} catch {end(true);}
  });
}
