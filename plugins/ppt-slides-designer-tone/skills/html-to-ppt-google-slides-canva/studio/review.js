/* Section-local evidence stays outside the project and every project export. */
(() => {
  'use strict';
  const $ = id => document.getElementById('review-'+id);
  const dialog = $('dialog');
  function node(tag,text,cls = '') {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    return el;
  }
  function passage(row) {
    const item = node('span','','review-passage');
    const original=node('span',row.text);
    original.dir='auto';
    item.append(node('strong',row.label+' · '+row.locator),original);
    return item;
  }
  function numberedPassage(row, number, cited, quote) {
    const item = passage(row);
    item.prepend(node('small','Source '+number+(cited?' · Cited':' · Pinned only')));
    if (!cited || !quote) return item;
    // Compare whitespace like the checker, but render the original passage verbatim.
    const pieces = Array.from(row.text.matchAll(/\s+|\S/g));
    const text = pieces.map(m => m[0].replace(/\s+/g,' ')).join('');
    const target = quote.replace(/\s+/g,' ');
    const start = text.indexOf(target);
    if (start >= 0) {
      const from = pieces[start].index, to = pieces[start+target.length]?.index ?? row.text.length;
      item.lastElementChild.replaceChildren(row.text.slice(0,from),
        node('mark',row.text.slice(from,to)),row.text.slice(to));
    }
    return item;
  }
  function status(message) {
    $('status').textContent = message;
    const button = $('request');
    if (!button.disabled && !button.hidden && $('manual-editor').hidden) $('done').before(button);
    else $('manual').before(button);
  }
  function parseJSON(text) {
    try { return window.ToneEvidence.parseUniqueJSON(text); }
    catch { throw new Error('Choose a valid JSON file.'); }
  }
  async function read(file,source) {
    if (!file || file.size > (source ? 2097152 : 32768)) {
      throw new Error(source ? 'Choose a file up to 2 MiB.' : 'Choose a JSON response up to 32 KiB.');
    }
    const json = /\.json$/i.test(file.name);
    if (!json && !(source && /\.(txt|md|markdown)$/i.test(file.name)))
      throw new Error(source ? 'Use an extracted JSON, TXT or Markdown file.' : 'Use a JSON response.');
    // File.text() silently replaces invalid bytes. A changed quote or number
    // must not enter the preview as if it were the original.
    let text;
    try { text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()); }
    catch { throw new Error('Could not read this file. Save it as UTF-8 and try again.'); }
    if (json) {
      const payload = parseJSON(text);
      if (source && payload?.format !== 'tone-evidence-v1') throw new Error('Choose extracted evidence JSON.');
      return payload;
    }
    return text;
  }
  function download(text, filename = 'evidence-request.txt', mime = 'text/plain') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text],{type:mime+';charset=utf-8'}));
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),30000);
  }

  function create(currentPage, onChange) {
    let sections = new WeakMap();
    let active, result, job = 0;
    const study=window.ToneStudy.create({node,passage,dialog,read,download,
      current:()=>active?.page===currentPage()?active:null});
    function valid(session, token) {
      return active === session && active.page === currentPage() && dialog.open && token === job;
    }
    function resetApproval() {
      $('verify').checked = false;
      $('apply').disabled = true;
    }
    function clearProposal() {
      result = null;
      resetDiscovery();
      $('response').value = '';
      resetApproval();
      $('other').hidden = true;
      $('other-list').replaceChildren();
      $('meaning').hidden = true;
      $('opinion').hidden = true;
      $('meaning-response').value = '';
      $('meaning-response').disabled = true;
      for (const field of ['state','prompt','reason','citations','question']) $('meaning-'+field).textContent = '';
      $('verify').disabled = $('verification').hidden = $('remedy').hidden = true;
      $('followup').hidden = true;
      $('proposal').hidden = true;
      for (const id of ['claim','outcome','original-question','body','question','notes','citations']) $(id).replaceChildren();
    }
    function cancelRequest() {
      study.discard();
      resetAssistant();
      job++;
      active.state.db.cancel(true);
      active.state.pending = null;
      active.waiting = null;
      resetReader();
      $('response').disabled = true;
      $('preview').hidden = true;
      $('prompt').textContent = '';
      clearProposal();
      quickControls();
    }
    // A group is only a reading aid. It never enters the selection or proposal.
    let group;
    function resetReader() {
      clearGroup();
      $('reader').open = false;
      $('reader').hidden = !active?.readerAvailable || !!active.state.pending;
      $('reader-fallback').hidden = active?.readerAvailable !== false || !!active.state.pending;
    }
    function clearGroup() {
      if (deviceTask?.name === 'reader') stopDevice();
      group = null;
      for (const id of ['count','query','list','state','citations']) $('reader-'+id).replaceChildren();
      $('reader-prev').hidden = $('reader-next').hidden = $('reader-preview').hidden = true;
      $('reader-all').hidden = $('reader-limit').hidden = $('reader-scope').hidden = $('reader-consent').hidden = true;
      $('reader-confirm').checked = false;
      $('reader-confirm').disabled = true;
      $('reader-run').textContent = 'Check this group with on-device AI';
      $('reader-stop').textContent = 'Cancel group check';
      $('reader-run').disabled = true;
    }
    function reading() {
      return dialog.open && $('reader').open && !$('reader').hidden &&
        active?.page === currentPage() && !active.state.pending;
    }
    function showGroup(offset,all=false) {
      clearGroup();
      if (!reading()) return;
      const query = $('query').value.trim();
      const db = active.state.db;
      const first = db.readWindow(query,all ? 0 : offset);
      const {total} = first;
      const rows = first.rows.slice();
      if (!rows.length) {
        $('reader-count').textContent = 'No passages available for this check. Try comparing them yourself.';
        return;
      }
      if (all) {
        if (total<=8 || total>128) return;
        for (let start=8;start<total;start+=8) {
          const page = db.readWindow(query,start);
          if (page.offset !== start || page.total !== total) break;
          rows.push(...page.rows);
        }
        if (rows.length !== total || new Set(rows.map(row=>row.id)).size !== total) {
          readerStatus('The reading list changed. Search again or compare the passages yourself.');
          return;
        }
      }
      group = {query,rows,offset,total,all};
      $('reader-count').textContent = all ? total+' passages in '+Math.ceil(total/8)+' groups' :
        'Passages '+(offset+1)+'–'+(offset+rows.length)+' of '+total;
      $('reader-prev').hidden = $('reader-next').hidden = all || total <= 8;
      $('reader-prev').disabled = !offset;
      $('reader-next').disabled = offset+rows.length >= total;
      $('reader-all').hidden = total<=8 || total>128;
      $('reader-all').textContent = all?'Back to one group':'Preview all groups';
      $('reader-limit').hidden = total<=128;
      $('reader-scope').hidden = $('reader-consent').hidden = $('reader-confirm').disabled = !all;
      $('reader-query').textContent = query;
      $('reader-list').replaceChildren(...rows.map((row,i)=>{
        const item = node('div','','review-passage');
        if (all && i%8===0) item.append(node('strong','Group '+(i/8+1),'review-group-title'));
        item.append(node('small','Passage '+(i+1)),node('span',row.text));
        return item;
      }));
      $('reader-preview').hidden = false;
      $('reader-preview').scrollTop = 0;
      $('reader-run').disabled = all;
      if (all) {
        $('reader-run').textContent = 'Check all '+total+' passages on this device';
        $('reader-stop').textContent = 'Cancel all groups';
      }
    }
    $('reader').ontoggle = () => showGroup(0);
    function turnGroup(delta) {
      if (!group || !reading()) return;
      showGroup(group.offset+delta);
      $('reader-count').focus();
    }
    $('reader-prev').onclick = () => turnGroup(-8);
    $('reader-next').onclick = () => turnGroup(8);
    $('reader-all').onclick = () => {
      if (!group || !reading()) return;
      showGroup(group.offset,!group.all);
      $('reader-count').focus();
    };
    $('reader-confirm').onchange = () => {
      if (!group?.all || !reading() || deviceTask) return;
      $('reader-run').disabled = !$('reader-confirm').checked;
    };
    function readerStatus(text) { $('reader-state').textContent = text; }
    $('reader-stop').onclick = () => {
      stopDevice();
      readerStatus(group?.all?'All groups cancelled. No result was used.':'Group check cancelled.');
      $(group?.all?'reader-confirm':'reader-run').focus();
    };
    $('reader-run').onclick = () => {
      const batch = group;
      const current = () => reading() && group === batch && batch.query === $('query').value.trim();
      if (!batch || !current() || deviceTask) return;
      if (batch.all && !$('reader-confirm').checked) return;
      $('reader-citations').replaceChildren();
      $('reader-confirm').disabled = true;
      readerStatus(batch.all?'Checking groups on your device…':'Checking this group on your device…');
      const texts = batch.rows.map(r=>r.text);
      const check = signal=>batch.all ?
        window.ToneAssistant.readAll(batch.query,texts,signal,(done,total)=>{
          if (signal.aborted || !current()) return;
          readerStatus(done===total?'Checking results across '+total+' groups…':'Checked '+done+' of '+total+' groups…');
        }) : window.ToneAssistant.read(batch.query,texts,signal);
      runDevice('reader',current,check,
        ({verdict,citations})=>{
          const labels = {supported:'Possible match.',conflict:'Possible conflict.',missing:'Evidence may be missing.',
            uncertain:'The groups need a closer look.'};
          const limit = batch.all ? ' This check covers only the previewed passages.' :
            batch.total > batch.rows.length ? ' Only this group was checked. Other groups may disagree.' : '';
          readerStatus(labels[verdict]+limit+' Compare the original passages before using them.');
          $('reader-citations').replaceChildren(...citations.map(n=>{
            const row = batch.rows[n-1];
            const item = passage(row);
            const origin = batch.all?'Group '+Math.ceil(n/8)+' · ':'';
            item.prepend(node('small',origin+'Passage '+n+(verdict==='uncertain'?' · Candidate for manual review':' · Cited')));
            if (row.kind === 'inspect') item.append(node('p',row.reason,'review-warning'));
            return item;
          }));
        },message=>readerStatus(batch.all ? message+' Check one group at a time or compare passages below.' : message),
        batch.all ? 270000 : 90000);
    };
    // Keep the local reading list separate from matches, pins and saved requests.
    const pageSize = 6;
    let discovery;
    function comparing() {
      return discovery && dialog.open && $('discover').open && currentPage() === active?.page &&
        discovery.query === $('query').value.trim();
    }
    function canRefocus() {
      if (!comparing()) return false;
      const rows = [...discovery.chosen];
      return rows.length <= 2 && rows.some(row => row.kind === 'eligible') &&
        rows.every(row => row.kind === 'eligible' || row.kind === 'match');
    }
    function resetDiscovery() {
      discovery = null;
      $('discover').open = false;
      $('discover-filter').value = '';
      $('discover-prev').disabled = $('discover-next').disabled = true;
      $('discover-prev').hidden = $('discover-next').hidden = true;
      $('discover-count').textContent = '';
      $('discover-list').replaceChildren();
      showComparison();
    }
    function discoveryCount() {
      const {offset,filtered,chosen} = discovery;
      const count = filtered.length;
      const range = count ? (offset+1)+'–'+Math.min(offset+pageSize,count)+' of '+count : 'No passages found';
      $('discover-count').textContent = range+' · '+chosen.size+' selected';
      for (const box of $('discover-list').querySelectorAll('input')) box.disabled = !box.checked && chosen.size >= 2;
    }
    function showComparison() {
      const rows = discovery ? [...discovery.chosen] : [];
      const visible = rows.length > 0;
      $('compare').hidden = !visible;
      $('compare-confirm').checked = false;
      $('compare-confirm').disabled = $('compare-action').hidden = !canRefocus();
      $('refocus').hidden = true;
      $('compare-query').textContent = visible ? discovery.query : '';
      $('compare-title').textContent = visible ? active.page.slide.title : '';
      $('compare-body').textContent = visible ? $('original').textContent : '';
      $('compare-list').replaceChildren(...rows.map((row,i) => {
        const card = node('div','');
        const remove = node('button','Remove from comparison','border');
        remove.type = 'button';
        remove.setAttribute('aria-label','Remove from comparison · Passage '+(i+1));
        remove.onclick = () => {
          if (!comparing() || !remove.isConnected) return;
          discovery.chosen.delete(row);
          discoveryPage();
          showComparison();
          ($('compare-list').querySelector('button') || $('discover-filter')).focus();
        };
        card.append(passage(row),node('p',row.reason,row.kind==='inspect'?'review-warning':''),remove);
        return card;
      }));
    }
    function discoveryPage() {
      const {offset,filtered,chosen} = discovery;
      const kinds = {match:'Current result',eligible:'Other match',inspect:'Read only'};
      $('discover-prev').hidden = $('discover-next').hidden = filtered.length <= pageSize;
      $('discover-prev').disabled = !offset;
      $('discover-next').disabled = offset+pageSize >= filtered.length;
      $('discover-list').replaceChildren(...filtered.slice(offset,offset+pageSize).map(row => {
        const label = node('label','','review-check');
        label.dataset.kind = row.kind;
        const box = node('input','');
        box.type = 'checkbox';
        box.checked = chosen.has(row);
        box.onchange = () => {
          if (!comparing() || !box.isConnected) return;
          if (box.checked && chosen.size >= 2) box.checked = false;
          if (box.checked) chosen.add(row);
          else chosen.delete(row);
          discoveryCount();
          showComparison();
        };
        const preview = Array.from(row.text).slice(0,120).join('');
        const item = passage({...row,text:preview+(preview.length < row.text.length ? '…' : '')});
        item.prepend(node('small',kinds[row.kind]));
        label.append(box,item);
        return label;
      }));
      discoveryCount();
    }
    $('discover').ontoggle = () => {
      if (!$('discover').open || $('discover').hidden || !dialog.open || active?.page !== currentPage()) {
        resetDiscovery();
        return;
      }
      const query = $('query').value.trim();
      const rows = active.state.db.discover(query);
      discovery = {query,rows,filtered:rows,offset:0,chosen:new Set()};
      showComparison();
      // A fast paste may arrive before the browser dispatches toggle.
      filterDiscovery();
    };
    $('discover-filter').oninput = filterDiscovery;
    function filterDiscovery() {
      if (!comparing()) return;
      const fold = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
      const term = fold($('discover-filter').value);
      discovery.filtered = discovery.rows.filter(row => fold(row.label+' '+row.locator+' '+row.text).includes(term));
      discovery.offset = 0;
      discoveryPage();
    }
    function turnPage(delta) {
      if (!comparing()) return;
      const offset = discovery.offset + delta;
      if (offset < 0 || offset >= discovery.filtered.length) return;
      discovery.offset = offset;
      discoveryPage();
      ($('discover-list').querySelector('input:enabled') || $('discover-filter')).focus();
    }
    $('discover-prev').onclick = () => turnPage(-pageSize);
    $('discover-next').onclick = () => turnPage(pageSize);
    $('revise').onclick = () => {
      if (!comparing()) return;
      $('query').focus();
      status('Editing the question clears your selections and any unfinished check.');
    };
    $('compare-confirm').onchange = () => {
      $('refocus').hidden = !canRefocus() || !$('compare-confirm').checked;
    };
    $('refocus').onclick = () => {
      if (!canRefocus() || !$('compare-confirm').checked || $('refocus').hidden) return;
      try {
        const rows = active.state.db.refocus(discovery.query,[...discovery.chosen].map(row => row.id));
        cancelRequest();
        renderMatches(rows,[],active.semantic);
        status('Results updated. Choose the passages to check.');
        $('selection').open = true;
        $('results').querySelector('input').focus();
      } catch (e) {
        resetDiscovery();
        status(e.message);
        $('discover-title').focus();
      }
    };
    function showExcluded(rows) {
      $('excluded').open = false;
      $('excluded').hidden = !rows.length;
      $('excluded-title').textContent = 'Check excluded passages ('+rows.length+') · Local only';
      const query = $('query').value.trim();
      $('excluded-list').replaceChildren(...rows.map((row,i) => {
        const card = node('div','','review-inspection');
        const compare = node('button','Compare with slide','border');
        compare.type = 'button';
        compare.setAttribute('aria-label','Compare with slide · Passage '+(i+1));
        const panel = node('div','','review-comparison');
        panel.id = 'review-comparison-'+i;
        panel.hidden = true;
        compare.setAttribute('aria-controls',panel.id);
        compare.setAttribute('aria-expanded','false');
        compare.onclick = () => {
          const open = panel.hidden;
          if (open) {
            const local = active?.state.db.inspectExcluded(query,row.id);
            if (!local || active.page !== currentPage() || query !== $('query').value.trim()) return;
            const refine = node('button','Refine question','border');
            refine.type = 'button';
            refine.onclick = () => {
              $('query').focus();
              status('Keep the same scope. Edit your question and search again. Editing clears any pending review.');
            };
            panel.replaceChildren(node('strong','Screening note'),node('p',local.reason,'review-warning'),
              node('strong','Your question'),node('p',query),
              node('strong','Current slide'),node('p',active.page.slide.body || 'No body text yet.'),refine);
          } else panel.replaceChildren();
          compare.setAttribute('aria-expanded',String(open));
          compare.textContent = open ? 'Close comparison' : 'Compare with slide';
          compare.setAttribute('aria-label',compare.textContent+' · Passage '+(i+1));
          panel.hidden = !open;
        };
        card.append(passage(row),compare,panel);
        return card;
      }));
    }
    function resetFigures() {
      $('scan-section').open=false;
      $('scan-section').hidden=true;
      $('figure-summary').textContent='';
      $('figure-list').replaceChildren();
    }
    $('scan-section').ontoggle=()=>{
      const region=$('scan-section');
      $('figure-list').replaceChildren();
      $('figure-summary').textContent='';
      if(!region.open||region.hidden||!dialog.open||active?.page!==currentPage())return;
      const scan=active.state.db.scanSection($('query').value.trim());
      if(!scan){
        $('figure-summary').textContent='Review the question for private details and search again.';
        return;
      }
      const count=scan.screened+' of '+scan.total+' passages screened. '+
        (scan.withheld?scan.withheld+' left out for privacy or scope. ':'');
      const finding=!scan.comparable?'No clear number to compare. Check the source wording.':
        scan.alternatives?'Other figures may disagree. Review the dates, units and audience in the original records.':
        'No other comparable figure detected. Review the original wording before using this number.';
      $('figure-summary').textContent=count+finding;
      for(const [i,row] of scan.examples.entries()){
        const card=passage(row);
        card.prepend(node('small',i?'Other figure to check':'Starting passage'));
        $('figure-list').append(card);
      }
    };
    function unpin() {
      study.reset();
      clearAnswer();
      resetFigures();
      window.ToneDeckAudit?.clear();
      active.readerAvailable = null;
      cancelRequest();
      $('discover').hidden = true;
      active.matches = [];
      active.state.db.cancel();
      showExcluded([]);
      active.semantic = false;
      semanticControls();
      showGap(false);
      $('results').replaceChildren();
      $('selection').hidden = $('stage').hidden = true;
      $('request').disabled = true;
    }
    let draft = null, fileVersion = 0;
    function clearFile() {
      window.ToneScan.clear();
      fileVersion++;
      draft = null;
      $('file').value = '';
      $('file-name').textContent = 'Choose a file or drop it here';
      $('file-types').hidden = false;
      $('file-count').textContent = '';
      $('file-preview').replaceChildren();
      $('file-preview').parentElement.open = false;
      $('file-warnings').replaceChildren();
      $('file-panel').hidden = true;
      $('text-label').hidden = false;
    }
    function updateDraft() {
      const pasted = Boolean($('text').value.trim());
      $('confirm').hidden = !pasted && !draft?.data;
      $('examples').hidden = !!$('query').value.trim() || !!$('questions').querySelector('.question-field');
      $('drop').hidden = pasted || !!draft?.scan;
      $('sample').hidden = !active || !!active.state.db.sources().length || pasted || !!draft ||
        !!$('query').value.trim() || !!$('questions').querySelector('.question-field');
      $('add').disabled = !$('consent').checked || !$('label').value.trim() || (draft ? !draft.data || pasted : !pasted);
    }
    function clearInput() {
      clearFile();
      $('text').value = '';
      $('consent').checked = false;
      updateDraft();
    }
    async function previewFile(files) {
      if (!active || !dialog.open || !files.length) return;
      if ($('text').value.trim()) { status('Remove the pasted text before choosing a file.'); return; }
      window.ToneScan.clear();
      const file = files[0], count = files.length;
      const session = active, version = ++fileVersion;
      draft = {};
      $('consent').checked = false;
      active.example = false;
      $('file-name').textContent = 'Reading on this device…';
      $('file-types').hidden = true;
      $('file-panel').hidden = true;
      $('text-label').hidden = true;
      $('file-warnings').replaceChildren();
      $('file-preview').replaceChildren();
      updateDraft();
      const current = () => version === fileVersion && active === session && dialog.open;
      try {
        if (count !== 1) throw new Error('Choose one file at a time. You can add another after this one.');
        const scan = /\.(pdf|jpe?g|png)$/i.exec(file.name);
        if (scan) {
          draft.scan = true;
          updateDraft();
          status('Read the file on this device, then choose which pages to include.');
          window.ToneScan.open(file,scan[1].toLowerCase(),{
            remove:()=>$('file-clear').click(),
            fail:message=>{ if (current()) {clearInput();status(message);} },
            publish:pages=>{
              if (!current()) return;
              $('consent').checked=false;
              draft.data=null;
              try {
                if (pages.length) {
                  const data=window.ToneImports.scanned(pages);
                  window.ToneEvidence.previewSource(data);
                  draft.data=data;
                }
                status(pages.length?'Confirm local use to add the selected pages.':'Select a page after checking its text.');
              } catch(e) { status(e.message); }
              updateDraft();
            }
          });
          return;
        }
        const data = /\.(?:txt|md|markdown|json)$/i.test(file.name) ? await read(file,true) : await window.ToneImports.read(file);
        if (!current()) return;
        const {records,warnings} = window.ToneEvidence.previewSource(data);
        draft.data = data;
        $('file-name').textContent = 'Choose a different file';
        $('file-count').textContent = records.length+(records.length===1?' passage':' passages')+' found';
        $('file-warnings').replaceChildren(...warnings.map(w=>node('p',w,'review-warning')));
        $('file-preview').replaceChildren(...records.map(r=>passage({...r,label:$('label').value.trim()})));
        $('file-panel').hidden = false;
        $('file-preview').parentElement.open = true;
        updateDraft();
        status('Check the extracted text before adding it. Only use the parts you are allowed to share.');
      } catch (e) {
        if (!current()) return;
        clearInput();
        status(e.message || 'Try pasting the text instead.');
      }
    }
    function release() {
      study.reset();
      clearAnswer();
      resetFigures();
      window.ToneDeckAudit?.clear();
      const checkingOpinion = deviceTask?.name === 'opinion';
      resetAssistant();
      questions.reset();
      if (checkingOpinion || active?.state.pending?.manual || active?.state.pending?.localOpinion) cancelRequest();
      job++;
      showGap(false);
      $('discover').hidden = true;
      if (active?.waiting) active.state.db.cancel();
      showExcluded([]);
      $('semantic').open = false;
      $('tools').open = $('selection').open = false;
      $('conversation').hidden = $('stage').hidden = $('selection').hidden = $('tools').hidden = true;
      $('semantic-file').value = '';
      $('semantic-file').disabled = $('semantic-prepare').disabled = true;
      $('semantic-results').hidden = $('semantic-discard').hidden = true;
      active = null;
      resetReader();
      clearInput();
      clearProposal();
      $('label').value = $('query').value = '';
      $('file-help').open = false;
      for (const id of ['sources','position','results','original','title','audit','status','prompt']) $(id).replaceChildren();
    }
    function reset() {
      if (dialog.open) dialog.close();
      release();
      sections = new WeakMap();
    }
    function audit() {
      const {page,state} = active;
      const record = state.db.audit(page.slide);
      const notes = {none:'No linked evidence.',current:'Linked to local evidence.',stale:'Evidence changed. Check this slide again.'};
      $('original').textContent = page.slide.body || 'No body text yet.';
      $('original').hidden = !page.slide.body;
      $('audit').hidden = record.state==='none';
      $('audit').replaceChildren(node('p',notes[record.state]));
      if (record.citations.length) {
        const citations = node('details','');
        citations.append(node('summary','Review citations'),...record.citations.map(passage));
        $('audit').append(citations);
      }
    }
    function sourceList() {
      const {db} = active.state;
      study.index(active);
      const sources = db.sources();
      $('source-heading').textContent = sources.length ? 'Your sources' : 'Add a source';
      $('conversation').hidden = $('another').hidden = $('tools').hidden = $('clear').hidden = !sources.length;
      if (!sources.length) $('selection').open = $('tools').open = false;
      showEntry(!sources.length);
      $('clear').disabled = $('search').disabled = !sources.length;
      semanticControls();
      updateDraft();
      $('sources').replaceChildren(...sources.map(source => {
        const item = node('li',''), row = node('div','','toolbar');
        const remove = node('button','Remove');
        remove.setAttribute('aria-label','Remove '+source.label);
        remove.onclick = () => {
          db.remove(source.id);
          if (!db.sources().length) {
            $('query').value = '';
            questions.reset();
          }
          refresh('Source removed. Previous requests are no longer valid.');
          $(db.sources().length?'another':'file').focus();
        };
        row.append(node('strong',source.label+' · '+source.count+(source.count===1?' passage':' passages')),remove);
        item.append(row,...source.warnings.map(w => node('p',w,'review-warning')));
        return item;
      }));
    }
    function showEntry(visible) {
      $('entry').hidden = !visible;
      $('another').textContent = visible ? 'Hide form' : '+ Add another';
      $('another').setAttribute('aria-expanded',String(visible));
    }
    $('another').onclick = () => {
      showEntry($('entry').hidden);
      if (!$('entry').hidden) $('file').focus();
    };
    function refresh(message) {
      questions.invalidate();
      unpin();
      clearInput();
      sourceList();
      $('label').value = 'Source '+active.state.next;
      audit();
      mountDeck();
      status(message);
    }
    function inputsChanged(event) {
      resetApproval();
      if (event.target === $('text')) active.example = false;
      if (event.target !== $('consent')) $('consent').checked = false;
      updateDraft();
      if ($('text').value && !$('consent').checked) status('Confirm local use, then choose Add material.');
      else if ($('text').value || draft) status($('add').disabled?'Check the material and confirm local use.':'Ready to add to this section.');
    }
    for (const id of ['label','text','consent']) $(id).oninput = inputsChanged;
    $('file').onchange = () => previewFile($('file').files);
    $('file-clear').onclick = () => {
      clearInput();
      $('file').focus();
      status('File removed from the preview.');
    };
    const drop = $('drop');
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('dragging'); };
    drop.ondragleave = () => drop.classList.remove('dragging');
    drop.ondrop = e => {
      e.preventDefault();
      drop.classList.remove('dragging');
      previewFile(e.dataTransfer.files);
    };
    dialog.ondragover = dialog.ondrop = e => e.preventDefault();
    $('example').onclick = () => {
      if ($('sample').hidden || !active || active.state.db.sources().length || draft) return;
      $('text').value = 'The report shows 41 visitors attended the fair in June.\n\nThe ledger shows 34 visitors attended the fair in June.';
      active.example = true;
      $('consent').checked = false;
      $('label').value = 'Sample reports';
      updateDraft();
      status('Sample loaded. Confirm local use and choose Add material to see both figures.');
      $('consent').focus();
    };
    $('linked-example').onclick = () => {
      if ($('sample').hidden || !active || active.state.db.sources().length || draft) return;
      $('text').value = 'The campaign code for Harbor Walks is C17.\n\nPaid member means a customer with a settled payment.\n\nIn June, C17 recorded 108 paid members in Hong Kong.\n\nIn June, C17 recorded 63 paid members in Singapore.';
      $('label').value = 'Fictional campaign notes';
      active.example = 'linked';
      $('consent').checked=false;
      updateDraft();
      status('Confirm local use to see how a campaign name connects to the regional records.');
      $('consent').focus();
    };
    $('add').onclick = () => {
      if (!$('consent').checked || $('add').disabled || !active) return;
      try {
        const data = draft ? draft.data : $('text').value;
        if (!draft && data.length > 60000) throw new Error('Paste up to 60,000 characters per source.');
        active.state.db.add($('label').value.trim(),data);
        if (active.example) $('query').value = active.example==='linked'?
          'How many paid members did Harbor Walks record in Hong Kong in June?':'How many visitors attended the fair in June?';
        active.example = false;
        active.state.next++;
        refresh('Source added.');
        if ($('query').value.trim()) submitQuestions();
        else {
          status('Enter a question to search your materials.');
          $('query').focus();
        }
      } catch (e) { status(e.message); }
    };
    $('clear').onclick = () => {
      if (!confirm('Clear this section’s private sources, search question and pending request? Slide text and downloaded files stay as they are.')) return;
      active.state.db.clear();
      active.state.next = 1;
      $('query').value = '';
      questions.reset();
      refresh('Section sources and search question cleared.');
      $('file').focus();
    };
    function pins() {
      return active.matches.filter((row,i) => $('results').children[i].firstElementChild.checked).map(row => row.id);
    }
    $('edit').onclick = $('edit-question').onclick=()=>{
      $('query').focus();
      $('query').select();
      status('Editing clears this answer and any unfinished review. Include the date and full subject in your next question.');
    };
    for (const button of $('examples').querySelectorAll('button')) button.onclick = () => {
      $('query').value = button.textContent;
      $('query').dispatchEvent(new Event('input',{bubbles:true}));
      $('query').focus();
      $('query').select();
    };
    function showGap(missing) {
      $('clarification').hidden=true;
      $('clarify-text').textContent='';
      $('empty').hidden = !missing;
      $('hint').hidden = missing || !active?.matches.length;
    }
    $('more').onclick = $('add-proof').onclick = () => {
      showEntry(true);
      $('label').focus();
      status('Add a source for the same question. Studio will search again.');
    };
    $('return').onclick = () => $('query').focus();
    $('compare-direct').onclick=()=>{
      if (!active || $('discover').hidden) return;
      $('tools').open=true;
      $('discover').open=true;
      $('discover-title').focus();
      $('discover-title').scrollIntoView({block:'nearest'});
    };
    function mountDeck() {
      window.ToneDeckAudit?.clear();
      if (active) window.ToneDeckAudit?.mount($('deck'),active.page,$('query').value.trim());
    }
    // Read-only answers and device checks never create edit requests. The only
    // route to an edit remains the explicit passage and quotation review below.
    let answer;
    function clearAnswer() {
      if (deviceTask?.name==='quick') stopDevice();
      answer = null;
      $('answer').hidden = $('quick').hidden = $('direct').hidden = true;
      delete $('answer').dataset.kind;
      for (const id of ['steps','answer-title','answer-text','originals','quick-state']) $(id).replaceChildren();
    }
    function currentAnswer() {
      return answer && active && active.page===currentPage() && dialog.open &&
        answer.matches===active.matches && answer.query===$('query').value.trim();
    }
    function quickControls() {
      const ready = currentAnswer() && !active.state.pending && !pins().length;
      $('direct').hidden = !ready || answer.index < 0;
      $('quick').hidden = !ready || !active.readerAvailable || !answer.canRead;
      if ($('quick').hidden) $('quick-state').textContent = '';
    }
    function showAnswer(query,rows) {
      clearAnswer();
      const {db} = active.state;
      const {kind,text,sources,checked} = window.ToneQuick.check(db,query,rows);
      const titles = {answer:'From your sources',conflict:'The sources disagree',
        missing:'No clear answer yet',check:'Check the wording'};
      const count = db.sources().length;
      $('steps').textContent = 'Searched '+count+(count===1?' source':' sources')+' · Checked '+
        checked+(checked===1?' passage':' passages')+' · '+sources.length+' cited';
      $('answer-title').textContent = titles[kind];
      const local=window.ToneQuick.labels(query,kind,count,checked,sources.length);
      $('answer-title').lang=$('steps').lang=local?.lang||'en';
      if(local){
        $('answer-title').textContent=local.title;
        $('steps').textContent=local.summary;
      }
      $('answer-text').dir='auto';
      $('edit').hidden=!$('clarification').hidden;
      const repeatedTip = text === $('clarify-text').textContent;
      $('answer-text').textContent = repeatedTip ? '' : text;
      $('answer-title').setAttribute('aria-describedby',repeatedTip?'review-clarify-text':'review-answer-text');
      $('originals').replaceChildren(...sources.map((row,i)=>{
        const item = passage(row);
        item.prepend(node('small','['+(i+1)+'] '));
        return item;
      }));
      const related=kind==='missing'&&!rows.length&&study.linked(query);
      if(related){
        const zh=local?.lang?.startsWith('zh');
        $('steps').textContent=zh?'依代碼比對原文':'Source comparison · Read only';
        $('answer-title').textContent=(zh?'共同代碼為 ':'These records share the code ')+related.code;
        $('answer-text').textContent=zh?'請確認代碼、地區及日期是否相符。':
          'Check that the name, market and period refer to the same activity before using the figure.';
        $('answer-title').setAttribute('aria-describedby','review-answer-text');
        $('originals').replaceChildren(...related.rows.map(passage));
        const ask=node('button',(zh?'以代碼查詢 ':'Check using ')+related.code,'border');
        ask.onclick=()=>{
          if(!currentAnswer()||active.state.pending||pins().length)return;
          $('query').value=related.query;
          $('query').dispatchEvent(new Event('input',{bubbles:true}));
          $('query').focus();
          status('Check the revised question, then choose Ask.');
        };
        if(related.query.length<=500)$('originals').append(ask);
      }
      // Compare a possible code link without replacing a warning, hiding
      // competing reports, or mixing reading hints with numbered citations.
      const suggested=!related&&kind!=='answer'&&db.readingPair(query);
      if(suggested){
        const zh=local?.lang?.startsWith('zh');
        const label=zh?'共同代碼 '+suggested.code+' · 請核對名稱、地區和日期。':
          'Shared code '+suggested.code+' · Check the name, place and date in both records.';
        const group=node('div','');
        group.append(node('strong',label),...suggested.rows.map(passage));
        if(sources.length)group.append(node('strong',zh?'原始查詢結果':'Original search results'));
        $('originals').prepend(group);
      }
      const texts = sources.map(row=>row.text);
      const index = kind==='answer' && sources.length===1 ?
        active.matches.findIndex(row=>row.id===sources[0].id && row.text===sources[0].text) : -1;
      answer = {matches:active.matches,query,texts,index,text,canRead:texts.length>0 && texts.length<=8 &&
        (kind!=='conflict'||texts.length>=2) &&
        ![query,...texts].some(window.ToneAssistant.restricted)};
      $('answer').dataset.kind = kind;
      $('answer').hidden = false;
      $('examples').hidden = true;
      quickControls();
    }
    $('quick-run').onclick = () => {
      if (!currentAnswer() || $('quick').hidden || deviceTask || active.state.pending || pins().length) return;
      const batch = answer;
      const note = text => { $('quick-state').textContent = text; };
      note('Reading the numbered passages on this device…');
      runDevice('quick',()=>currentAnswer() && answer===batch,
        signal=>window.ToneAssistant.read(batch.query,batch.texts,signal),
        ({verdict,citations})=>{
          const verdicts = {supported:'Possible match',conflict:'Possible conflict',missing:'No clear support'};
          note('On-device AI · '+verdicts[verdict]+citations.map(n=>' ['+n+']').join('')+
            '. Check the original wording before using it.');
        },note);
    };
    $('quick-stop').onclick = () => {
      stopDevice();
      $('quick-state').textContent = 'Check cancelled. The slide is unchanged.';
    };
    $('direct').onclick = () => {
      if (!currentAnswer() || $('direct').hidden || active.state.pending || pins().length) return;
      $('selection').open = true;
      $('results').children[answer.index].firstElementChild.click();
      beginCheck(true);
      const choice = Array.from($('quote').options).findIndex(option=>option.textContent===answer.text);
      if (choice>=0) $('quote').selectedIndex = choice;
    };
    $('tools').ontoggle = () => {
      if (!$('tools').open) {
        $('reader').open = false;
        clearGroup();
      }
    };
    function renderMatches(rows, selected = [], semantic = false) {
      resetFigures();
      $('scan-section').hidden=false;
      active.matches = rows.slice(0,3);
      active.readerAvailable = null;
      resetReader();
      const matches = active.matches;
      window.ToneAssistant.ready().then(available=>{
        if (active?.matches !== matches || !dialog.open || active.page !== currentPage()) return;
        active.readerAvailable = available;
        resetReader();
        quickControls();
      });
      resetDiscovery();
      $('discover').hidden = false;
      showExcluded(active.state.db.excluded($('query').value.trim()));
      active.semantic = semantic;
      semanticControls();
      showGap(!active.matches.length);
      const question=$('query').value.trim();
      const guidance=study.show(active,question,!active.matches.length);
      const tip=guidance||active.state.db.clarification(question);
      $('clarify-text').textContent=tip;
      $('clarification').hidden=!tip;
      $('results').replaceChildren(...active.matches.map(row => {
        const box = node('input','');
        box.type = 'checkbox';
        box.checked = selected.includes(row.id);
        box.onchange = () => {
          cancelRequest();
          const count = pins().length;
          $('stage').hidden = !count;
          $('request').disabled = !count;
          $('manual').hidden = count!==1;
          status(count ? count+' selected. Preview what AI will see.' : 'Select a passage to check.');
        };
        const label = node('label','','review-check');
        label.append(box,passage(row));
        return label;
      }));
      $('request').disabled = !pins().length;
      $('stage').hidden = !pins().length;
      $('selection').hidden = !active.matches.length;
      if (pins().length) $('selection').open = true;
      $('manual').hidden = pins().length!==1;
      mountDeck();
      showAnswer($('query').value.trim(),rows);
      return active.matches.length;
    }
    function search(prefix='', key=$('query').value.trim()) {
      unpin();
      try {
        if (!key) { status('Enter a question to find passages.'); $('query').focus(); return []; }
        const rows = active.state.db.search(key);
        const count = renderMatches(rows);
        status(prefix+$('answer-title').textContent+'. '+(count?'Check the originals before using a quote.':
          $('compare-direct').hidden?'Try another question or add a source.':'Compare the original passages or clarify your question.'));
        focusReview('answer-title');
        return rows;
      } catch (e) { status(e.message); return []; }
    }
    const questions = window.ToneQuestions.create({
      root:$('questions'), input:$('query'), search:$('search'),
      run:(query,visible)=>visible ? search('',query) : active.state.db.search(query),
      confirmSwitch:()=>!(active.state.pending || pins().length || active.waiting) ||
        confirm('Switch questions? Your materials stay here. This clears your selected passages and any unfinished check.')
    });
    function submitQuestions() {
      if (!active || $('search').disabled) return;
      try { questions.submit(); }
      catch (e) { unpin(); questions.invalidate(); status(e.message); }
    }
    $('query').oninput = () => {
      unpin();
      updateDraft();
      mountDeck();
      status($('search').disabled?'Add material to search this section.':'Press Enter or choose Ask to check your sources.');
    };
    $('query').dir='auto';
    $('text').dir='auto';
    $('query').onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing && !$('search').disabled) {
        e.preventDefault();
        submitQuestions();
      }
    };
    $('search').onclick = submitQuestions;
    function semanticControls() {
      $('semantic-file').value = '';
      $('semantic-file').disabled = !active.waiting;
      $('semantic-prepare').disabled = $('search').disabled || !$('query').value.trim() || !!active.waiting;
      $('semantic-discard').hidden = !active.waiting && !active.semantic;
      $('semantic-results').hidden = !active.semantic || !active.matches.length;
    }
    $('semantic-prepare').onclick = () => {
      if (!active || active.waiting || !dialog.open || currentPage() !== active.page) return;
      const query = $('query').value.trim();
      const count = active.state.db.sources().reduce((total,item) => total+item.count,0);
      if (!confirm('Save this query and all '+count+' approved passages in the section, including text you did not select? This resets any pending review. Continue only if downloads go to a private local drive. Never upload or sync these files. Delete both after use.')) return;
      unpin();
      try {
        const payload = active.state.db.prepareSemantic(query);
        download(JSON.stringify(payload),'tone-search.json','application/json');
        active.waiting = query;
        semanticControls();
        status('Run the local helper, then open tone-scores.json here. Keep both files private.');
      } catch (e) {
        unpin();
        status(e.message);
      }
    };
    $('semantic-discard').onclick = () => {
      unpin();
      status('E5 search discarded. Delete any downloaded files from disk.');
      $('semantic-prepare').focus();
    };
    $('semantic-file').onchange = async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file || !active?.waiting) return;
      const session = active, token = ++job;
      try {
        const data = await read(file,false);
        if (!valid(session,token)) return;
        const query = $('query').value.trim();
        if (query !== session.waiting) throw new Error('Search query changed.');
        const rows = session.state.db.applySemantic(query,data);
        session.waiting = null;
        const count = renderMatches(rows,[],true);
        focusReview('answer-title');
        status(count ? 'E5 suggestions loaded. Verify the scope, metric and period. Delete both private files.' :
          'No supporting passage found with E5. '+($('compare-direct').hidden?'Add evidence.':'Compare passages or clarify your question.')+' Delete both private files.');
      } catch (e) {
        if (!valid(session,token)) return;
        unpin();
        status(e.message+' Create a fresh E5 request.');
      }
    };
    let deviceTask = null;
    function stopDevice() {
      if (!deviceTask) return;
      const {name,timer,controller} = deviceTask;
      deviceTask = null;
      clearTimeout(timer);
      controller.abort();
      const restore = document.activeElement === $(name+'-stop');
      $(name+'-stop').hidden = true;
      const confirmAll = name==='reader' && group?.all;
      if (confirmAll) {
        $('reader-confirm').checked = false;
        $('reader-confirm').disabled = false;
      }
      $(name+'-run').disabled = !!confirmAll;
      if (restore) $(confirmAll?'reader-confirm':name+'-run').focus({preventScroll:true});
    }
    async function runDevice(name,current,request,accept,notify = status,timeout = 90000) {
      const controller = new AbortController();
      const task = deviceTask = {name,controller};
      const live = () => deviceTask === task && current();
      const move = document.activeElement === $(name+'-run');
      $(name+'-run').disabled = true;
      $(name+'-stop').hidden = false;
      if (move) $(name+'-stop').focus({preventScroll:true});
      task.timer = setTimeout(()=>{
        if (live()) notify('The device took too long. Try again or check the passages yourself.');
        if (deviceTask === task) stopDevice();
      },timeout);
      try {
        const data = await request(controller.signal);
        if (live()) accept(data);
      } catch (e) {
        if (live()) notify(e.message);
      } finally {
        if (deviceTask === task) stopDevice();
      }
    }
    function resetAssistant() {
      stopDevice();
      $('manual-editor').hidden = $('manual').hidden = $('device').hidden = $('no-device').hidden = true;
      $('quote').replaceChildren();
      $('payload').replaceChildren();
      $('instructions').open = false;
      $('reply').value = '';
      $('check-reply').disabled = true;
      $('request').hidden = false;
      $('preview').hidden = true;
    }
    function currentTicket(pending,slide) {
      return pending.slide===slide && pending.snapshot.id===slide.id &&
        pending.snapshot.body===slide.body && pending.snapshot.title===slide.title;
    }
    function showRequest() {
      const {pending,db} = active.state;
      const locked = !!pending.original;
      $('prompt').textContent = locked ? '' : pending.text;
      $('preview').hidden = $('response').disabled = $('request').disabled = locked;
      $('request').hidden = true;
      $('manual').hidden = true;
      if (locked) {
        try {
          renderProposal(pending.original,db.review(active.page.slide,pending.original));
        } catch (e) {
          cancelRequest();
          $('request').disabled = !pins().length;
          status(e.message);
        }
        return;
      }
      const {snapshot:slide,query,selected,rows} = pending;
      $('payload').replaceChildren(node('strong',slide.title),node('p',slide.body || ''),node('strong',query),
        ...selected.map((id,i)=>node('p',(i+1)+'. '+rows.find(x=>x.id===id).text)));
      window.ToneAssistant.ready().then(available=>{
        if (active?.state.pending !== pending || pending.original || !dialog.open) return;
        $('device').hidden = !available;
        $('no-device').hidden = available;
        $('copy').className = available?'border':'primary';
      });
      status('Check the title, slide text, question and selected passages before sharing.');
    }
    function beginCheck(manual) {
      if (!active || !dialog.open || active.state.pending?.original || !pins().length) return;
      cancelRequest();
      try {
        const {state,page:{slide}} = active;
        const query = $('query').value.trim(), selected = pins();
        if (!manual && [slide.title,slide.body||'',query,...selected.map(id=>active.matches.find(r=>r.id===id).text)]
            .some(window.ToneAssistant.restricted))
          throw new Error('Remove private details, links and instructions from the slide, question and selected text before preparing an AI check.');
        const text = state.db.request(slide,query,selected);
        const snapshot = {id:slide.id,title:slide.title,body:slide.body};
        const ticket = {slide,snapshot,query,selected,text,rows:active.matches,semantic:active.semantic,manual,
          others:questions.others()};
        if (manual) {
          const options = state.db.quoteChoices(slide);
          if (!options.length) throw new Error('Choose a shorter passage with a complete sentence of up to 360 characters.');
          $('quote').replaceChildren(...options.map((s,i)=>new Option(s,String(i))));
          $('manual-editor').hidden = false;
          $('quote').focus();
          status('Choose the original sentence to check. No AI will be used for this quote.');
        }
        state.pending = ticket;
        quickControls();
        resetReader();
        if (!manual) {
          showRequest();
          focusReview('preview-title');
        }
      } catch (e) { status(e.message); }
    }
    $('request').onclick = () => beginCheck(false);
    $('manual').onclick = () => beginCheck(true);
    $('quote').onchange = () => { clearProposal(); };
    $('use-quote').onclick = () => {
      if (!active?.state.pending?.manual || active.state.pending.original || !dialog.open) return;
      try {
        const {selection,checked} = active.state.db.selectQuote(active.page.slide,Number($('quote').value));
        renderProposal(selection,checked);
        focusReview('claim');
      } catch (e) { clearProposal(); status(e.message); }
    };
    function ticketForAI() {
      const pending = active?.state.pending;
      if (pending && !currentTicket(pending,active.page.slide)) {
        cancelRequest();
        status('The slide changed. Start a new AI check.');
        return null;
      }
      return pending && !pending.original && !pending.manual && dialog.open && active.page===currentPage() ? pending : null;
    }
    $('copy').onclick = async () => {
      const pending = ticketForAI();
      if (!pending || !confirm('Copy the slide title, text, question and selected passages? Your clipboard may sync between devices. Share only with an assistant approved for this material.')) return;
      try {
        await navigator.clipboard.writeText(pending.text);
        if (ticketForAI()!==pending) return;
        status('Copied. Paste into your AI assistant, then paste the full reply here.');
        $('reply').focus();
      } catch {
        if (ticketForAI()!==pending) return;
        $('instructions').open = true;
        const range = document.createRange();
        range.selectNodeContents($('prompt'));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        $('prompt').focus();
        status('Automatic copying is unavailable. Copy the selected instructions or save a text file.');
      }
    };
    function handleReply(data) {
      if (!ticketForAI()) return;
      const review = active.state.db.review(active.page.slide,data);
      if ([review.question,review.body].some(window.ToneAssistant.restricted))
        throw new Error('Ask for plain text without hidden characters, links, contact details or instructions.');
      renderProposal(data,review);
      focusReview('claim');
    }
    $('reply').oninput = () => {
      if (!ticketForAI()) return;
      job++;
      stopDevice();
      clearProposal();
      $('check-reply').disabled = !$('reply').value.trim();
      status($('check-reply').disabled?'Paste the complete reply.':'Choose Check reply to compare the answer with your sources.');
    };
    $('check-reply').onclick = () => {
      if (!ticketForAI()) return;
      job++;
      stopDevice();
      clearProposal();
      try { handleReply(window.ToneAssistant.parse($('reply').value)); }
      catch (e) { status(e.message); }
    };
    $('device-stop').onclick = () => {stopDevice(); status('Check cancelled. No slide text was changed.');};
    $('device-run').onclick = () => {
      const pending = ticketForAI();
      if (!pending || deviceTask || $('device').hidden) return;
      job++;
      clearProposal();
      $('reply').value = '';
      $('check-reply').disabled = true;
      status('On-device AI is reading the selected passages…');
      runDevice('device',()=>ticketForAI()===pending,
        signal=>window.ToneAssistant.check(pending.text,signal,pending.selected.length),handleReply);
    };
    $('download').onclick = () => {
      const pending = ticketForAI();
      if (!pending) return;
      if (!confirm('Save the slide title, text, question and selected passages in a private file? Downloads may sync and remain after you clear this section. Continue only if the destination is approved.')) {
        status('Nothing downloaded. Your selection is unchanged.');
        return;
      }
      download(pending.text);
      status('Request downloaded. Share only with an approved assistant.');
    };
    function renderProposal(data,review) {
      clearProposal();
      const pending = active.state.pending;
      const {query,selected,rows,original} = pending;
      const labels = {supported:'Needs review',missing:'Missing evidence',conflict:'Conflicting evidence'};
      $('claim').textContent = labels[review.status] || 'Unverified';
      $('outcome').textContent = review.status==='conflict'
        ? 'The sources disagree. Keep the slide unchanged until you confirm which record is correct.'
        : review.status==='missing' ? 'The selected passages do not answer this question. Add a source or revise the question.'
        : review.canApply ? 'Compare this sentence with the highlighted source. You decide whether to use it.'
        : 'Check the concerns below. The slide is unchanged.';
      $('original-question').textContent = query;
      $('body-heading').hidden = !review.body;
      $('body').textContent = review.body;
      $('question').textContent = review.question;
      const q = review.question.normalize('NFKC');
      $('followup').hidden = !(review.status==='missing' && review.canSearch &&
        q.trim() && !/[<>@\\/\r\n]/u.test(q));
      $('notes').replaceChildren(...review.notes.map(n=>node('li',n)));
      $('citations').replaceChildren(...selected.map((id,i) => numberedPassage(
        rows.find(r => r.id===id),i+1,review.citations.some(c => c.id===id),review.body)));
      $('proposal').hidden = false;
      const m = review.meaning;
      const waiting = m.state === 'waiting';
      pending.meaning = m.state;
      const cleared = original ? data === original && m.state === 'supported' : m.state === 'off';
      if (cleared && review.status==='supported' && review.canApply && review.body && review.citations.length) {
        result = data;
        $('claim').textContent = 'Check this quotation';
        // Both assistants saw only pinned sources. Keep local counterevidence
        // visible at the point of approval, even after a positive second opinion.
        const others = active.state.db.excluded(query);
        if (others.length) {
          $('other-list').replaceChildren(...others.map(passage));
          $('other').hidden = false;
        }
        $('verify').disabled = $('verification').hidden = false;
      }
      $('remedy').hidden = !!result || waiting;
      $('meaning').hidden = pending.manual || (!result && !original);
      $('meaning-intro').hidden = !!original;
      $('meaning-active').hidden = !original;
      if (original) {
        const names = {waiting:'Waiting for a second opinion', supported:'Assistant agrees · Your check is still required',
          missing:'Assistant reports missing evidence',conflict:'Assistant reports conflicting evidence'};
        $('meaning-state').textContent = names[m.state] || 'Second opinion unavailable';
        $('meaning-waiting').hidden = $('meaning-response').disabled = !waiting;
        $('meaning-decision').hidden = waiting;
        if (waiting) {
          $('meaning-prompt').textContent = m.prompt;
          const session = active;
          window.ToneAssistant.ready().then(available=>{
            if (active===session && session.state.pending===pending && waitingForMeaning())
              $('opinion').hidden = !available;
          });
        } else {
          $('meaning-reason').textContent = m.reason;
          $('meaning-citations').textContent = m.citations.length ? 'Sources cited · '+m.citations.join(', ') : 'No sources cited';
          $('meaning-question').textContent = m.question;
        }
      }
      status(waiting ? 'Editing is locked. Get a second opinion or discard both requests.'
        : result ? 'Compare the quote with the cited passage. Confirm only if it answers the question.'
        : 'No change applied. Resolve the evidence concerns first.');
    }
    function focusReview(id) {
      $(id).focus();
      $(id).scrollIntoView({block:'start'});
    }
    $('response').oncancel = resetApproval;
    $('response').onchange = async e => {
      const session = active, pending = session?.state.pending;
      const file = e.target.files[0];
      e.target.value = '';
      if (!pending || pending.original || !dialog.open) return;
      if (!ticketForAI()) return;
      stopDevice();
      $('reply').value = '';
      $('check-reply').disabled = true;
      const token = ++job;
      clearProposal();
      if (!file) return;
      try {
        const data = await read(file,false);
        if (!valid(session,token) || session.state.pending !== pending || pending.original) return;
        handleReply(data);
      } catch (e) { if (valid(session,token)) status(e.message); }
    };
    $('meaning-start').onclick = () => {
      const pending = active?.state.pending;
      if (!result || !pending || pending.manual || pending.original || !dialog.open || currentPage()!==active.page) return;
      job++;
      resetApproval();
      try {
        const original = result;
        const review = active.state.db.startMeaning(active.page.slide,original);
        pending.original = original;
        $('preview').hidden = $('response').disabled = $('request').disabled = true;
        $('prompt').textContent = '';
        renderProposal(original,review);
        focusReview('meaning-state');
      } catch (e) {
        cancelRequest();
        $('request').disabled = !pins().length;
        status(e.message);
      }
    };
    function waitingForMeaning() {
      const pending = active?.state.pending;
      return dialog.open && pending?.original && pending.meaning === 'waiting' &&
        currentPage()===active.page && currentTicket(pending,active.page.slide);
    }
    function checkOpinion(data,local) {
      const pending = active.state.pending;
      if ([data?.question,data?.reason].some(v=>typeof v==='string' && window.ToneAssistant.restricted(v)))
        throw new Error('Use a plain reason and question without hidden characters, links, contact details or instructions.');
      const review = active.state.db.checkMeaning(active.page.slide,pending.original,data);
      pending.localOpinion = local;
      renderProposal(pending.original,review);
      focusReview('meaning-state');
    }
    $('opinion-run').onclick = () => {
      if (!waitingForMeaning() || deviceTask || $('opinion').hidden) return;
      const pending = active.state.pending;
      const prompt = $('meaning-prompt').textContent;
      job++;
      resetApproval();
      status('Checking the quotation in a fresh session on this device…');
      runDevice('opinion',()=>waitingForMeaning() && active.state.pending===pending,
        signal=>window.ToneAssistant.opinion(prompt,signal),data=>checkOpinion(data,true));
    };
    $('opinion-stop').onclick = () => {
      stopDevice();
      status('On-device opinion cancelled. Editing stays locked until you get a second opinion or discard both requests.');
    };
    $('meaning-download').onclick = () => {
      if (!waitingForMeaning()) return;
      if (!confirm('The selected passages are private. Is the download destination approved and outside shared or synced folders? Use only an approved free or offline assistant in a fresh conversation. Studio uploads nothing.')) {
        status('Nothing downloaded. Discard both requests to cancel this check and keep your selection.');
        $('meaning-discard').focus();
        return;
      }
      download($('meaning-prompt').textContent,'second-opinion.txt');
      status('Private request saved locally. Start a fresh conversation with an approved free or offline assistant.');
    };
    $('meaning-response').onchange = async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file || !waitingForMeaning()) return;
      stopDevice();
      const session = active, pending = session.state.pending, token = ++job;
      resetApproval();
      try {
        const data = await read(file,false);
        if (!valid(session,token) || session.state.pending !== pending || !waitingForMeaning()) return;
        checkOpinion(data,false);
      } catch (e) { if (valid(session,token)) status(e.message); }
    };
    $('meaning-discard').onclick = () => {
      if (!dialog.open || !active?.state.pending?.original) return;
      if (!confirm('Discard both requests and the proposed edit? Your selected passages will stay checked. Downloaded files remain on disk.')) return;
      cancelRequest();
      $('request').disabled = !pins().length;
      $('request').focus();
      status('Both requests discarded. Select Prepare AI check to start again.');
    };
    $('followup').onclick = () => {
      if ($('followup').hidden) return;
      questions.invalidate();
      $('query').value = $('question').textContent;
      search('Searched this section only. ');
      $('query').focus();
    };
    $('keep').onclick = () => {
      if (!result || $('other').hidden || !dialog.open || active?.page !== currentPage()) return;
      cancelRequest();
      $('request').disabled = !pins().length;
      $('tools').open = $('excluded').open = true;
      $('excluded-title').focus();
      status('Proposal discarded. Check the originals or refine the question. Slide text is unchanged.');
    };
    function verified() {
      const pending = active?.state.pending;
      return result && dialog.open && pending && currentPage()===active.page &&
        (pending.original ? pending.original===result && pending.meaning==='supported' : pending.meaning==='off') &&
        !$('verify').disabled && $('verify').checked;
    }
    $('verify').onchange = () => { $('apply').disabled = !verified(); };
    $('apply').onclick = () => {
      if (!verified()) return;
      const {state,page} = active;
      const warning = page.section.storyboard ? ' Your saved storyboard will need a manual review.' : '';
      if (!confirm('Replace this slide’s body with the reviewed excerpt? This text will appear in saved and exported files.'+warning)) {
        resetApproval();
        $('verify').focus();
        status('No change applied. Check the source again before replacing text.');
        return;
      }
      try {
        const body = state.db.accept(page.slide,result);
        onChange(page,body);
        const more = questions.advance();
        unpin();
        if (more) submitQuestions();
        updateDraft();
        audit();
        status('Slide text updated.'+warning+(more?' Next question ready. Applying another quote will replace this one.':''));
        $('close').focus({preventScroll:true});
        $('audit').scrollIntoView({block:'nearest'});
      } catch (e) { cancelRequest(); status(e.message); }
    };
    function open(page, position) {
      release();
      const {section,slide} = page;
      if (!sections.has(section)) sections.set(section,{db:window.ToneEvidence.create(),pending:null,next:1});
      const state = sections.get(section);
      active = {page,state,matches:[],waiting:null,semantic:false};
      if (state.pending && !currentTicket(state.pending,slide)) cancelRequest();
      $('position').textContent = position+' · '+section.title;
      $('title').textContent = slide.title;
      $('label').value = 'Source '+state.next;
      $('query').value = state.pending?.query || '';
      questions.reset();
      showGap(false);
      $('request').disabled = $('response').disabled = $('preview').hidden = true;
      sourceList();
      audit();
      if (state.pending) {
        questions.restore(state.pending.others);
        renderMatches(state.pending.rows,state.pending.selected,state.pending.semantic);
        showRequest();
      } else if (state.db.sources().length) status('Enter a question to search this section.');
      else status('Start with a file, pasted text or the sample. Nothing is sent automatically.');
      dialog.showModal();
      quickControls();
      if (!state.pending) mountDeck();
      dialog.scrollTop = 0;
    }
    $('done').onclick = $('close').onclick = () => dialog.close();
    dialog.onclose = () => { if (!dialog.open) release(); };
    return {open,reset};
  }
  window.ToneReview = {create};
})();
