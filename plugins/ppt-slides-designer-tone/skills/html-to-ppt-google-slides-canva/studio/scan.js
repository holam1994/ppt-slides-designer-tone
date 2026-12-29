/* A single local file per sandbox. No file name, path or project data enters the frame. */
(() => {
  'use strict';
  const $ = id => document.getElementById('scan-'+id);
  const box = document.getElementById('review-scan');
  const MiB=1024*1024;
  const unavailable='The offline reader is missing or unavailable. Open the full Studio folder or paste the text.';
  let cancel;
  function clear(){ cancel?.(); cancel=null; }
  function open(file,ext,{publish,remove,fail}) {
    clear();
    if (location.protocol!=='file:') return fail('Open Studio from its local folder to read scans, or paste the text.');
    if (!file.size || file.size>20*MiB) return fail('Choose a non-empty PDF or photo up to 20 MiB.');
    const preview=document.createElement('img');
    preview.id='scan-image';
    preview.alt='Page to compare with the text below';
    let frame,port,timer,count,index,start,end,items=[],active=true;
    const note=message=>{ $('status').textContent=message; };
    function stop(){
      clearTimeout(timer);
      port?.close();
      frame?.remove();
      port=frame=null;
    }
    function discard(){
      $('review').hidden=true;
      preview.remove();
      preview.removeAttribute('src');
      $('text').value='';
      $('use').checked=false;
      for(const item of items) URL.revokeObjectURL(item.url);
      items=[];
    }
    cancel=()=>{
      active=false;
      stop();
      discard();
      box.hidden=true;
      for(const id of ['use','text','prev','next','read','remove','zoom','change']){
        $(id).onclick=$(id).oninput=null;
      }
      $('options').hidden=true;
      $('language').value='eng';
      $('first').value=$('to').value='';
      note('');
    };
    function update(){
      const selected=items.filter(item=>item.checked);
      $('total').textContent=selected.length+' of '+items.length+' selected';
      const item=items[index];
      $('note').textContent=item.text!==item.original ?
        'This page will be marked as corrected. Check it again.' :
        /\d[ \t]+\d|[“‘](?![^”’\n]*[”’])/u.test(item.text) ?
          'Check possible gaps in numbers or stray punctuation against the original.' :
        item.matched ? 'The printed text matches the scan. Double-check names and figures.' :
        'Text read from the image may be wrong. Compare numbers and missing words with the original.';
      $('use').disabled=!item.text.trim() || !item.original.trim();
      if(!item.original.trim()) $('note').textContent='No text found. Try another language, or remove the file and paste a checked excerpt.';
      $('use').checked=item.checked;
      publish(selected);
    }
    function show(i){
      index=i;
      const item=items[i];
      $('page').textContent='Page '+item.page;
      $('prev').disabled=i===0;
      $('next').disabled=i===items.length-1;
      $('zoom').setAttribute('aria-pressed','false');
      $('zoom').textContent='Enlarge page';
      $('crop').scrollTo(0,0);
      preview.src=item.url;
      $('crop').replaceChildren(preview);
      $('text').readOnly=!item.original.trim();
      $('text').value=item.text;
      update();
    }
    function settings(){
      stop();
      discard();
      publish([]);
      $('options').hidden=false;
      note(count===1?'Choose the language in this file.':'Read up to 8 pages at a time. Add the file again for another range.');
    }
    $('remove').onclick=remove;
    $('prev').onclick=()=>show(index-1);
    $('next').onclick=()=>show(index+1);
    $('change').onclick=()=>{
      if(items.some(it=>it.checked || it.text!==it.original) &&
        !confirm('Discard your corrections and page selections to read this file again?')) return;
      settings();
      $('language').focus();
    };
    $('zoom').onclick=()=>{
      const big=$('zoom').getAttribute('aria-pressed')!=='true';
      $('zoom').setAttribute('aria-pressed',String(big));
      $('zoom').textContent=big?'Fit to width':'Enlarge page';
    };
    $('text').oninput=()=>{
      items[index].text=$('text').value;
      items[index].checked=false;
      update();
    };
    $('use').oninput=()=>{
      items[index].checked=$('use').checked;
      update();
      if(items[index].checked && index===items.length-1) document.getElementById('review-add').scrollIntoView({block:'nearest'});
    };
    function timeout(delay,message){
      clearTimeout(timer);
      timer=setTimeout(()=>{if(active)fail(message);},delay);
    }
    function valid(n,max){return Number.isInteger(n)&&n>=1&&n<=max;}
    function connect(reading){
      const bad='The reader stopped. Try a smaller range or paste a checked excerpt.';
      note(reading?'Reading on this device…':'Opening the file on this device…');
      timeout(12000,unavailable);
      const sandbox=document.createElement('iframe');
      frame=sandbox;
      // PDF rendering needs animation frames, which a display:none iframe can lose.
      sandbox.inert=true;
      sandbox.setAttribute('aria-hidden','true');
      sandbox.style.cssText='position:fixed;inset:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0';
      sandbox.setAttribute('sandbox','allow-scripts');
      sandbox.setAttribute('referrerpolicy','no-referrer');
      sandbox.src='reader/frame.html';
      sandbox.onerror=()=>{if(frame===sandbox)fail(unavailable);};
      sandbox.onload=()=>{
        if(frame!==sandbox)return;
        if(port)return fail(bad);
        const channel=new MessageChannel();
        port=channel.port1;
        let step='connect';
        port.onmessage=async ({data})=>{
          if(frame!==sandbox)return;
          try{
            timeout(60000,bad);
            if(data.type==='failed')return fail(data.message);
            if(step==='connect' && data.type==='connected'){
              step='opening';
              const buffer=await file.arrayBuffer();
              if(frame===sandbox)port.postMessage({type:'open',ext,buffer},[buffer]);
            }else if(step==='opening' && data.type==='ready' && valid(data.count,500)){
              if(!reading){
                count=data.count;
                $('count').textContent=ext==='pdf'?count+(count===1?' PDF page':' PDF pages'):'Photo';
                $('range').hidden=count===1;
                $('first').max=$('to').max=count;
                $('first').value=1;
                $('to').value=Math.min(count,8);
                settings();
                return;
              }
              if(data.count!==count)return fail(bad);
              step='reading';
              port.postMessage({type:'read',start,end,language:$('language').value});
            }else if(step==='reading' && data.type==='progress' && data.page===start+items.length){
              note('Reading page '+data.page+' of '+count+' on this device…');
            }else if(step==='reading' && data.type==='page' && data.page===start+items.length && data.page<=end &&
                typeof data.text==='string' && data.text.length<=60000 && data.buffer instanceof ArrayBuffer &&
                data.buffer.byteLength>0 && data.buffer.byteLength<=4*MiB){
              const url=URL.createObjectURL(new Blob([data.buffer],{type:'image/jpeg'}));
              items.push({page:data.page,text:data.text,original:data.text,matched:data.verifiedLayer===true,url,checked:false});
            }else if(step==='reading' && data.type==='complete' && items.length===end-start+1){
              stop();
              note('Only pages you check will be added.');
              $('review').hidden=false;
              show(0);
            }else fail(bad);
          }catch{ if(frame===sandbox)fail(bad); }
        };
        // Only a fresh port crosses the opaque sandbox boundary in this handshake.
        sandbox.contentWindow.postMessage('tone-reader-v1','*',[channel.port2]);
      };
      document.body.append(sandbox);
    }
    $('read').onclick=()=>{
      start=$('first').valueAsNumber;
      end=$('to').valueAsNumber;
      if(!valid(start,count)||!valid(end,count)||end<start||end-start>=8){
        note('Choose 1 to 8 consecutive pages within this PDF.');
        return;
      }
      $('options').hidden=true;
      connect(true);
    };
    box.hidden=false;
    $('count').textContent=ext==='pdf'?'PDF':'Photo';
    connect(false);
  }
  window.ToneScan=Object.freeze({open,clear});
})();
