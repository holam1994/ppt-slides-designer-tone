/* Section-only reading aids. The regular quote checker is the only edit path. */
(() => {
  'use strict';
  const $=id=>document.getElementById('review-'+id);
  function create({node,passage,dialog,read,download,current}){
    let wiki=null, session=null, sequence=0, question='';
    const local=typeof window.toneLocalSearch==='function';
    const run=$('deep-run'), file=$('deep-file'), note=$('deep-status');
    const explain=message=>{note.textContent=message;};
    if(!local)run.textContent='Save private search file';
    $('deep-note').textContent=local?
      'Look for a shared name or code in up to 128 passages. The local helper reads this section on this computer. Nothing gets added to your slide.':
      'This optional check needs the SAG2 desktop helper. Save the question and all approved passages to a private folder. Run the helper and open its result here. Delete both files afterwards. Never share or sync them.';
    function discard(){
      sequence++;
      session?.state.db.discardDeep();
      if(local&&run.disabled&&typeof window.toneStopSearch==='function'){
        window.toneStopSearch().catch(()=>{});
      }
      run.disabled=false;
      $('deep-cancel').hidden=$('deep-load').hidden=true;
      file.value='';
      $('deep-list').replaceChildren();
      explain('');
    }
    function reset(){
      discard();
      question='';
      $('deep').open=false;
      $('deep').hidden=true;
      $('wiki').hidden=true;
      $('wiki').open=false;
      $('wiki-list').replaceChildren();
      $('wiki-next').onclick=null;
      $('wiki-title').textContent='Terms in your sources';
      $('compare-direct').hidden=true;
      wiki=session=null;
    }
    function draw(query){
      const matches=query?wiki.find(query):[];
      const pages=matches.length?matches:wiki.pages;
      const n=pages.length;
      $('wiki').hidden=!n;
      const conflict=pages.some(p=>p.conflict);
      $('wiki-title').textContent=(conflict?'Check different meanings':matches.length?'Terms in this question':'Terms in your sources')+' ('+n+')';
      $('wiki-list').replaceChildren();
      $('wiki').open=!!matches.length;
      let offset=0;
      function more(){
        for(const p of pages.slice(offset,offset+5)){
          const d=node('details',''), heading=node('summary',p.term+' — '+p.definition+(p.scope?' ('+p.scope+')':''));
          heading.dir='auto';
          d.append(heading);
          if(p.conflict){
            heading.className='ambiguous';
            d.append(node('p','The sources use this term differently. Check which meaning applies.'));
          }
          d.append(passage(p.source));
          const links=query?p.links.filter(r=>window.ToneEvidence.matchesScope(query,r.text)):p.links;
          if(links.length){
            d.append(node('p','Related originals to check'),...links.map(passage));
          }
          if(query&&p.kind==='code'&&n<=2)d.open=true;
          $('wiki-list').append(d);
        }
        offset+=5;
        $('wiki-next').hidden=offset>=n;
      }
      $('wiki-next').onclick=more;
      more();
    }
    function index(selected){
      reset();
      session=selected;
      wiki=window.ToneWiki.build(session.state.db.wikiRows());
      draw('');
    }
    function show(selected,query,held){
      if(!wiki||session!==selected)index(selected);
      discard();
      const db=session.state.db;
      question=query;
      const safe=!window.ToneEvidence.restricted(query);
      draw(safe?query:'');
      $('deep').hidden=!safe||!!session.state.pending;
      const rows=held&&safe?db.readWindow(query,0).rows:[];
      $('compare-direct').hidden=!rows.length;
      return rows.length?window.ToneWiki.hint(query,rows):'';
    }
    function linked(query){
      // Show the two original records together. Never promote them to a direct quote.
      if(!wiki||window.ToneEvidence.restricted(query))return null;
      const hits=wiki.find(query), codes=hits.filter(p=>p.kind==='code');
      if(codes.length!==1||hits.some(p=>p.conflict))return null;
      const {term,definition,source,links}=codes[0];
      const start=query.toLowerCase().indexOf(term.toLowerCase());
      if(start<0||query.toLowerCase().includes(definition.toLowerCase()))return null;
      const id=definition.toLowerCase();
      const related=links.filter(r=>window.ToneEvidence.matchesScope(query,r.text)&&
        r.text.toLowerCase().split(/[^\p{L}\p{N}_-]+/u).includes(id));
      if(!related.length)return null;
      $('wiki').open=false;
      return {code:definition,rows:[source,...related.slice(0,3)],
        query:query.slice(0,start)+definition+query.slice(start+term.length)};
    }
    function valid(id){
      return sequence===id&&dialog.open&&current()===session&&session&&
        question&&question===$('query').value.trim()&&!session.state.pending;
    }
    function finish(id,data){
      if(!valid(id))return;
      const rows=session.state.db.readDeep(question,data);
      run.disabled=false;
      $('deep-load').hidden=true;
      $('deep-list').replaceChildren(...rows.map(passage));
      explain(rows.length?'Read these originals together. Check the dates, units and names before using them. Your answer and slide have not changed.':
        'No additional passages to review. Try a more specific name, code or date.');
    }
    function error(id,message){
      if(!valid(id))return;
      run.disabled=false;
      discard();
      explain(message);
    }
    run.onclick=async()=>{
      if(!valid(sequence)||run.disabled)return;
      discard();
      const id=sequence;
      let payload;
      try{ payload=session.state.db.prepareDeep(question); }
      catch(e){explain(e.message);return;}
      const scope='This includes your question and all '+payload.records.length+' approved passages with their labels and locations.';
      if(!confirm(local?scope+' Search only on this computer?':
        scope+' Your browser may save to a synced folder automatically. Continue only if downloads are private. Delete both files after use.')){
        discard();return;
      }
      run.disabled=true;
      $('deep-cancel').hidden=false;
      if(local){
        explain('Checking connections on this computer. The first search may take a minute.');
        try{finish(id,await window.toneLocalSearch(payload));}
        catch{error(id,'The local helper could not complete this search. Try fewer passages. Standard search still works.');}
      }else{
        try{
          download(JSON.stringify(payload),'tone-sag2-request.json','application/json');
          $('deep-load').hidden=false;
          explain('Run the local helper on this file. Then choose its result file above.');
        }catch{error(id,'Could not save your request. Please retry.');}
      }
    };
    file.onchange=async()=>{
      const selected=file.files[0], id=sequence;
      file.value='';
      if(!selected||!run.disabled||!valid(id)||local)return;
      try{finish(id,await read(selected,false));}
      catch{error(id,'This file does not match the active search. Save a new request and try again.');}
    };
    $('deep-cancel').onclick=()=>{discard();run.focus();};
    return {index,show,linked,discard,reset};
  }
  window.ToneStudy={create};
})();
