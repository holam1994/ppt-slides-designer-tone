/* Browser-only editor. A project lives in memory until the user chooses a download. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const model = window.Tone, output = window.ToneExport;
  const standalone = document.documentElement.hasAttribute('data-tone-deck');
  let privateEditor;
  if (standalone) {
    $('resume-hint').textContent='Save private HTML downloads a new copy with your edits. Open that file to resume. Review materials stay in this tab.';
    $('review-file-types').textContent='Word, PowerPoint, Excel, CSV, text and more · For PDFs or photos, paste the text. The optional reader is separate from this HTML.';
  }
  const styles = {clean:'Slide zoom', noir:'Dark explainer', ai:'Product demo'};
  let project, pages, index, dirty, timer, target, currentSlot, uploadTarget;
  let style, stop, advance, recording = false;
  const review = window.ToneReview.create(() => pages[index], (page,body) => {
    if (page !== pages[index]) throw new Error('Reopen the review on the original slide.');
    if (page.slide.body === body) return;
    page.slide.body = body;
    changed();
    if (page.section.storyboard) page.section.storyReview = true;
    $('story-review').hidden = !page.section.storyReview;
    // Auto layouts may change when reviewed copy takes more space.
    go(index,false);
    refreshThumb();
  });
  $('evidence').onclick = () => {
    hidePicker();
    const page = pages[index];
    review.open(page,position(page.section));
  };

  function el(tag, text = '', cls = '') {
    const node = document.createElement(tag);
    node.className = cls;
    node.textContent = text;
    return node;
  }
  function button(label, click, cls) {
    const node = el('button', label, cls);
    node.onclick = click;
    return node;
  }
  // Section-private stores stay in ToneReview. This comparison sees only
  // text already present in this presentation, never a file or a pin.
  window.ToneDeckAudit = (() => {
    let mounted;
    function clear() {
      mounted?.host.replaceChildren();
      mounted = null;
    }
    function mount(host,page,query) {
      clear();
      if (!host || page !== pages[index] || project.sections.length < 2) return;
      const session = mounted = {host};
      const live = () => mounted === session && pages[index] === page &&
        $('review-dialog').open && $('review-query').value.trim() === query;
      const details = el('details'),summary = el('summary','Compare slides across sections');
      host.append(details);
      const choices = el('div'),results = el('div'),status = el('p');
      status.setAttribute('role','status');
      const run = button('Compare selected sections',compare,'border');
      const reset = button('Clear comparison',() => {
        if (!live()) return;
        inputs.forEach(box=>{if(box)box.checked=false;});
        update();
        summary.focus();
      },'border');
      const actions=el('div','','review-discover-bar');
      actions.append(run,reset);
      details.append(summary,el('p','Compare the current section with other slides in this deck. Only slide titles and body text are checked here. Private sources stay in their original sections. Nothing goes to AI.'),choices,actions,status,results);
      const options = [...new Set(pages.map(p=>p.section))];
      const inputs = options.map((part,n) => {
        if (part===page.section) return null;
        const label=el('label','','review-check');
        const input=el('input');
        input.type='checkbox';
        input.autocomplete='off';
        input.onchange=update;
        // Do not reveal slide text until its section is explicitly chosen.
        label.append(input,el('span','Section '+(n+1)+' · '+part.slides.length+' slides'));
        choices.append(label);
        return input;
      });
      function update() {
        results.replaceChildren();
        status.textContent='';
        reset.disabled=run.disabled=!inputs.some(b=>b?.checked);
      }
      function compare() {
        if (!live() || !details.open || run.disabled) return;
        update();
        // Continuation pages share one authored title and body. Point back
        // to the active continuation for this slide and the first for others.
        const unique=new Map();
        pages.forEach((p,i)=>{
          const section=options.indexOf(p.section);
          if((p.section===page.section||inputs[section]?.checked)&&(!unique.has(p.slide)||p===page))
            unique.set(p.slide,{p,i,section});
        });
        const selected=[...unique.values()];
        const rows=selected.map(({p})=>({title:p.slide.title,body:p.slide.body||''}));
        let checked;
        try { checked=window.ToneEvidence.compareClaims(query,rows); }
        catch { status.textContent='Remove sensitive terms or shorten the question before comparing slides.'; return; }
        const differences=checked.filter(r=>r.kind==='difference').length;
        const hidden=checked.filter(r=>r.kind==='hidden').length;
        const priority={difference:0,related:1,other:2,hidden:3};
        const limited=hidden ? ' '+hidden+' slides withheld for privacy.' : '';
        status.textContent=(selected.length-hidden)+' slides compared. '+
          (differences ? differences+' slides have similar claims with different figures.' :
          'No obvious number mismatch found. Different wording may hide one.')+limited+
          ' Check dates, units and audiences against the originals. Slides alone cannot prove a claim.';
        for (const {index:n,kind,peers} of checked.sort((a,b)=>priority[a.kind]-priority[b.kind]||a.index-b.index)) {
          if (kind==='hidden') continue;
          const {p,i,section}=selected[n],card=el('article','','review-passage');
          const name='Section '+(section+1)+' · Slide '+(i+1)+(p===page?' · Current slide':'');
          card.append(el('small',name),el('strong',rows[n].title));
          if (rows[n].body) card.append(el('span',rows[n].body));
          if (kind==='difference') {
            const ids=peers.slice(0,6).map(j=>selected[j].i+1);
            card.append(el('p','Different figures. Compare with slide '+ids.join(', ')+(peers.length>6?' and others.':'.'),'review-warning'));
          }
          results.append(card);
        }
      }
      details.ontoggle=()=>{
        if (!details.open) {
          inputs.forEach(box=>{if(box)box.checked=false;});
          update();
        }
      };
      update();
    }
    return {mount,clear};
  })();
  function tell(message) {
    if ($('dialog').open) {
      $('motion-status').textContent = message;
      return;
    }
    clearTimeout(timer);
    $('status').textContent = message;
    timer = setTimeout(() => { $('status').textContent = ''; }, 5000);
  }
  const error = e => tell(e.message || 'Please check the file and try again.');
  function action(id, fn) {
    $(id).onclick = async () => {
      $(id).disabled = true;
      try { await fn(); } catch (e) { error(e); }
      finally { $(id).disabled = false; }
    };
  }
  function changed(value = true) {
    dirty = value;
    $('state').textContent = dirty ? (privateEditor && pages.length ?
      'Unsaved changes · Choose Save private HTML, then reopen the downloaded copy.' :
      'Unsaved changes · Use Save private JSON to keep your edits.') :
      pages.length ? 'Keep this HTML private. Change pictures or section order here, or export now.' :
      'Private project · Save your sheet before closing.';
  }
  function sequence(order) {
    return project.orders[order].flatMap(id => {
      const section = project.sections.find(s => s.id === id);
      return window.TonePlan.frames(section);
    });
  }
  function show(view) {
    tell('');
    hidePicker();
    for (const key of ['sheet','order','deck']) {
      $(key).hidden = key !== view;
      $(key + '-tab').setAttribute('aria-pressed', key === view);
    }
    if (view === 'sheet') window.ToneSheet.render($('tone-sheet'), project);
    if (view === 'order') compare();
    if (view === 'deck') {
      $('orders').replaceChildren();
      film();
      go(index);
    }
  }
  function open(data,start=0) {
    review.reset();
    project = data;
    pages = sequence(project.order);
    index = Number.isInteger(start) && pages[start] ? start : 0;
    $('save-html').hidden = !privateEditor || !pages.length;
    changed(false);
    $('title').textContent = project.title;
    $('brand').textContent = project.brand.name;
    for (const id of ['deck-tab','order-tab','export-choices','pptx','google-slides','canva','share','present','design']) $(id).hidden = !pages.length;
    $('film').replaceChildren();
    $('orders').replaceChildren();
    $('tone-sheet').replaceChildren();
    show(pages.length ? 'deck' : 'sheet');
  }
  for (const view of ['deck','order','sheet']) $(view+'-tab').onclick = () => show(view);
  $('open').onclick = () => $('project').click();
  $('project').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    $('open').disabled = true;
    $('deck').inert = true;
    $('order').inert = true;
    const pauseButtons=['save','save-html','share','pptx','google-slides','canva'].map($).filter(b=>!b.disabled);
    for (const b of pauseButtons) b.disabled=true;
    try {
      tell('Reading your local project…');
      const data = await model.read(file);
      if ($('design-dialog').open || $('tone-show')?.open) return;
      if ($('share-dialog').open) {
        $('share-status').textContent = 'Close Safe Share before opening a project.';
        return;
      }
      if ($('slides-dialog').open) {
        $('slides-status').textContent = 'Close Google Slides export before opening a project.';
        return;
      }
      if ($('canva-dialog').open) {
        $('canva-status').textContent = 'Close Canva export before opening a project.';
        return;
      }
      if ($('review-dialog').open) {
        $('review-status').textContent = 'Close evidence review before opening a project.';
        return;
      }
      if ($('dialog').open) { tell('Close the animation editor before opening a project.'); return; }
      if (!dirty || confirm('Discard unsaved changes and open this project?')) open(data);
      tell('');
    } catch (e) { error(e); }
    finally {
      $('open').disabled = false;
      $('deck').inert = false;
      $('order').inert = false;
      for (const b of pauseButtons) b.disabled=false;
    }
  };
  action('save', () => { model.save(project); changed(false); tell('Project download requested. Keep the JSON private.'); });
  action('save-html', () => {
    if (!privateEditor || !pages.length) return;
    model.saveHTML(project,index,privateEditor);
    changed(false);
    tell('Private HTML download requested. Reopen the new copy to continue. The original file is unchanged.');
  });
  action('pptx', async () => {
    const origin = project;
    tell('Preparing your deck…');
    if (await output.pptx(window.ToneSlides.snapshot(origin), () => project === origin)) tell('PowerPoint download requested.');
  });
  // Import is a separate author action. No external app receives the project.
  const canva = $('canva-dialog');
  $('canva').onclick = () => {
    hidePicker();
    $('canva-count').textContent = 'Order '+(project.order+1)+' · '+pages.length+(pages.length===1?' slide':' slides');
    window.ToneTheme.fontMenu(project,'canva');
    $('canva-plots').value='picture';
    $('canva-status').textContent = '';
    canva.showModal();
    canva.scrollTop = 0;
  };
  $('canva-close').onclick = () => canva.close();
  action('canva-pptx', async () => {
    const status = $('canva-status'), origin = project;
    $('canva').disabled = true;
    $('canva-close').textContent = 'Cancel';
    status.textContent = 'Preparing your local copy…';
    try {
      const sent = await output.portablePptx(window.ToneTheme.handoff(window.ToneSlides.snapshot(origin),'canva'),
        () => canva.open && project === origin,'canva',$('canva-plots').value==='shapes');
      status.textContent = sent ? 'Download requested. Nothing was sent to Canva.' : 'Download cancelled.';
    } catch (e) {
      status.textContent = e.message || 'Check your images and try again.';
    } finally {
      $('canva-close').textContent = 'Close';
      $('canva').disabled = false;
      if (canva.open) status.scrollIntoView({block:'nearest'});
      else if (project === origin) {
        tell(status.textContent);
        if (document.activeElement === document.body) $('canva').focus({preventScroll:true});
      }
    }
  });
  const share = $('share-dialog');
  $('share').onclick = () => {
    hidePicker();
    $('share-count').textContent = 'Order '+(project.order+1)+' · '+pages.length+(pages.length===1?' slide':' slides');
    $('share-status').textContent = '';
    share.showModal();
    share.scrollTop = 0;
  };
  $('share-close').onclick = () => share.close();
  action('share-download', async () => {
    const status = $('share-status');
    const origin = project;
    $('share').disabled = true;
    $('share-close').textContent = 'Cancel';
    status.textContent = 'Preparing a local copy…';
    try {
      const sent = await output.safePptx(window.ToneSlides.snapshot(origin), () => share.open && project === origin);
      if (!sent) { status.textContent = 'Download cancelled.'; return; }
      status.textContent = 'Download requested. Nothing was uploaded.';
    } catch (e) {
      status.textContent = e.message || 'Could not prepare this copy. Check the pictures and try again.';
    } finally {
      $('share-close').textContent = 'Close';
      $('share').disabled = false;
      if (share.open) status.scrollIntoView({block:'nearest'});
      else if (project === origin) tell(status.textContent);
    }
  });
  $('google-slides').onclick = () => {
    hidePicker();
    $('slides-count').textContent = 'Order '+(project.order+1)+' · '+pages.length+(pages.length===1?' slide':' slides');
    window.ToneTheme.fontMenu(project,'slides');
    $('slides-plots').value='picture';
    $('slides-native').open = false;
    $('slides-one').hidden = pages.length===1;
    $('slides-one').textContent = 'Slide '+(index+1)+' script (.txt)';
    $('slides-status').textContent = '';
    $('slides-dialog').showModal();
    $('slides-dialog').scrollTop = 0;
  };
  $('slides-close').onclick = () => $('slides-dialog').close();
  $('slides-native').ontoggle = () => {
    if ($('slides-native').open) $('slides-native').scrollIntoView({block:'nearest'});
  };
  const handoffs = ['slides-pptx','slides-all','slides-one'];
  for (const id of handoffs) $(id).onclick = async () => {
    const pptx = id==='slides-pptx';
    handoffs.forEach(key => { $(key).disabled = true; });
    $('google-slides').disabled = true;
    const notify = msg => {
      if (!$('slides-dialog').open) return tell(msg);
      $('slides-status').textContent = msg;
      $('slides-status').scrollIntoView({block:'nearest'});
    };
    try {
      notify('Preparing your local file…');
      const snapshot = window.ToneTheme.handoff(window.ToneSlides.snapshot(project),'slides');
      if (pptx) await output.portablePptx(snapshot,undefined,'slides',$('slides-plots').value==='shapes');
      else await window.ToneSlides.download(snapshot,id==='slides-one' ? index : undefined);
      notify((pptx?'PowerPoint':'Script')+' download requested. Nothing was sent to Google.');
    } catch (e) { notify(e.message || 'Check your images and try again.'); }
    finally {
      handoffs.forEach(key => { $(key).disabled = false; });
      $('google-slides').disabled = false;
    }
  };
  action('notes', () => model.sheet(project));
  $('print').onclick = () => window.print();
  $('change-order').onclick = () => show('order');

  // Render the same scene as the export, then keep only a small bitmap per thumbnail.
  const jobs = new WeakMap();
  const visible = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      const canvas = entry.target;
      visible.unobserve(canvas);
      paintThumb(canvas);
    }
  }, {rootMargin:'160px'});
  async function paintThumb(canvas) {
    const job = jobs.get(canvas);
    const buffer = el('canvas');
    try {
      await output.draw(buffer, job.data, job.section, window.TonePlan.view(job));
      if (canvas.isConnected && jobs.get(canvas) === job) {
        canvas.getContext('2d').drawImage(buffer, 0, 0, canvas.width, canvas.height);
      }
    } catch (e) { error(e); }
  }
  function refreshThumb() {
    // All continuations share their photo, background and authored text.
    pages.forEach(({slide},n)=>{
      if (slide!==pages[index].slide) return;
      const thumb = $('film').children[n].firstElementChild;
      jobs.set(thumb,{...jobs.get(thumb)});
      visible.observe(thumb);
    });
  }
  function thumbnail(page, n, order) {
    const {slide}=page, exhibit=window.TonePlan.view(page).exhibit;
    const canvas = el('canvas');
    canvas.width = 320; canvas.height = 180;
    const node = button('', () => {
      if (order === undefined) go(n);
      else choose(order, n);
    }, 'thumb');
    const label = String(n+1).padStart(2,'0') + '  ' + (exhibit?.pages?exhibit.page+'/'+exhibit.pages+' · ':'') + slide.title;
    node.title = label;
    node.append(canvas, el('span',label));
    jobs.set(canvas,{data:order === undefined ? project : {...project,order}, ...page});
    visible.observe(canvas);
    return node;
  }
  function compare() {
    visible.disconnect();
    $('order-note').textContent = project.orders.length < 3
      ? 'Showing the available orders. Three distinct options need at least three sections and permission to reorder them.'
      : 'Choose a sequence or select a thumbnail to open that slide in its new order.';
    $('orders').replaceChildren();
    project.orders.forEach((ids,i) => {
      const card = el('article'), row = el('div','','toolbar'), strip = el('div','','strip');
      row.append(el('strong','Order '+(i+1)+(i === project.order ? ' · Current' : '')),
        button('Use order '+(i+1), () => choose(i,0), i === project.order ? 'primary':'border'));
      sequence(i).forEach((page,n) => strip.append(thumbnail(page,n,i)));
      card.append(row, el('p', ids.map(id => project.sections.find(s=>s.id===id).title).join('  →  ')), strip);
      $('orders').append(card);
    });
  }
  function choose(order,n) {
    if (order !== project.order) changed();
    project.order = order;
    pages = sequence(order);
    index = n;
    show('deck');
    $('deck-tab').focus();
  }
  function film() {
    visible.disconnect();
    $('change-order').textContent = 'Order '+(project.order+1)+'  ·  Compare ↗';
    $('film').replaceChildren(...pages.map((page,n) => thumbnail(page,n)));
  }
  function paint() {
    const {section,slide:source} = pages[index];
    const background = model.background(section,source);
    const slide = window.TonePlan.view(pages[index]);
    const visual=slide.exhibit;
    const spoken=visual?[visual.title,visual.basis,visual.unit,visual.focus?'Highlighted '+visual.focus:'',visual.annotation,...(window.ToneCharts?.get(visual.kind)?[window.ToneCharts.describe(visual)]:visual.rows.map(r=>r.label+' '+r.value)),visual.source]:[];
    $('slide').setAttribute('aria-label', [slide.title,slide.body,visual?.pages?'Page '+visual.page+' of '+visual.pages:'',...spoken].join(' '));
    output.draw($('slide'),project,section,slide).catch(error);
    $('background').hidden = !background;
    if (background) $('background-swatch').src = model.active(background);
    else $('background-swatch').removeAttribute('src');
    function credit(slot,label) {
      const active = slot.options[slot.selected];
      return el('p',label+' · '+(active ? active.credit+' '+active.source : 'Local upload · Verify usage rights'));
    }
    const credits = slide.slots.flatMap((slot,i) => visual && i===(visual.slot??0)?[]:[credit(slot,'Image '+(i+1))]);
    if (background) credits.unshift(credit(background,'Background'));
    $('credits').replaceChildren(...credits);
  }
  function position(section) {
    const ids = project.orders[project.order];
    return 'Section '+(ids.indexOf(section.id)+1)+' of '+ids.length;
  }
  function go(n,scrollToThumb=true) {
    hidePicker();
    index = n;
    const {slide,section} = pages[n];
    $('where').textContent = position(section)+'  /  '+section.title;
    $('story-review').hidden = !section.storyReview;
    $('motion').textContent = section.motion ? '▶  '+styles[section.motion] : '▷  Animate section';
    $('count').textContent = (n+1)+' / '+pages.length;
    $('prev').disabled = n === 0;
    const boundary = pages[n+1]?.section !== section;
    $('next').textContent = n === pages.length-1 ? 'Finish →' : boundary ? 'End section →' : 'Next →';
    $('next').setAttribute('aria-haspopup',boundary?'dialog':'false');
    const frames = output.regions(section,slide);
    $('layout-field').hidden = slide === section.slides[0] || !!slide.exhibit;
    $('chart-open').hidden = slide === section.slides[0];
    $('chart-open').textContent = slide.exhibit ? 'Edit visual' : 'Chart or steps';
    const layouts = slide.slots.length > 1 ? ['Auto','Comparison'] :
      ['Auto','Feature','Evidence','Comparison','Statement'];
    const options = layouts.map(name => new Option(name,name.toLowerCase()));
    $('layout').replaceChildren(...options);
    const requested = slide.layout || 'auto';
    $('layout').value = options.some(o => o.value === requested) ? requested : 'comparison';
    $('regions').replaceChildren(...slide.slots.map((slot,i) => {
      const isVisual = slide.exhibit && i===(slide.exhibit.slot??0);
      const region = button('', () => isVisual ? design('chart') : chooseLayer(region,slot,i), 'region');
      const {x,y,w,h} = frames[i];
      Object.assign(region.style, {
        left:100*x/output.width+'%', top:100*y/output.height+'%',
        width:100*w/output.width+'%', height:100*h/output.height+'%'
      });
      if (isVisual) {
        region.setAttribute('aria-label','Edit visual for '+slide.title);
        region.setAttribute('aria-haspopup','dialog');
        region.onpointerenter=hidePicker;
        return region;
      }
      region.setAttribute('aria-label','Choose image '+(i+1)+' for '+slide.title);
      region.setAttribute('aria-controls','picker');
      region.setAttribute('aria-expanded','false');
      region.onpointerenter = e => hoverLayer(e,region,slot,i);
      region.onfocus = () => pick(region,slot,i);
      region.onkeydown = e => {
        if (['Enter',' '].includes(e.key)) {
          e.preventDefault(); chooseLayer(region,slot,i,true);
        }
      };
      return region;
    }));
    paint();
    const items = $('film').children;
    for (const item of items) item.removeAttribute('aria-current');
    items[n].setAttribute('aria-current','true');
    if (scrollToThumb) items[n].scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function design(tab) {
    hidePicker();
    const page=pages[index];
    window.ToneDesign.open({project,page,commit(message){
      changed();
      pages=sequence(project.order);
      index=pages.findIndex(p=>p.slide===page.slide && p.part===page.part);
      if(index<0) index=pages.findIndex(p=>p.slide===page.slide);
      show('deck');
      tell(message);
    }},tab);
  }
  $('design').onclick=()=>design('plan');
  $('chart-open').onclick=()=>design('chart');
  $('present').onclick=()=>{
    hidePicker();
    const views=pages.map(page=>({section:page.section,slide:window.TonePlan.view(page)}));
    window.ToneShow.open({project,pages:views,index,onExit:n=>{index=n;show('deck');}});
  };
  $('layout').onfocus = hidePicker;
  $('layout').onchange = () => {
    pages[index].slide.layout = $('layout').value;
    changed();
    go(index,false);
    refreshThumb();
  };
  $('prev').onclick = () => go(index-1);
  $('next').onclick = () => {
    if (pages[index+1]?.section !== pages[index].section) animate(true);
    else go(index+1);
  };

  // Keep a chosen layer stable when the pointer crosses another image on its
  // way to the controls. A click or tap can always switch layers directly.
  let hoverTimer, pinned = false, selectionMessage;
  function hoverLayer(e,region,slot,i) {
    clearTimeout(hoverTimer);
    if (!slot || e.pointerType !== 'mouse' || pinned || $('picker').contains(document.activeElement) ||
        target?.matches(':focus-visible') || currentSlot === slot) return;
    if (!currentSlot && i >= 0) pick(region,slot,i);
    else hoverTimer = setTimeout(() => pick(region,slot,i),180);
  }
  function chooseLayer(region,slot,i,keyboard=false) {
    clearTimeout(hoverTimer);
    pick(region,slot,i);
    pinned = true;
    if (keyboard) $('images').querySelector('[aria-pressed=true]').focus();
    else $('picker').scrollIntoView({block:'nearest'});
  }
  function activeBackground() {
    const page = pages[index];
    return page && model.background(page.section,page.slide);
  }
  $('background').onclick = e => {
    if (target === $('background') && pinned) closePicker();
    else chooseLayer($('background'),activeBackground(),-1,e.detail === 0);
  };
  $('regions').onpointermove = e => {
    // Start a new hover only after the pointer rests. Crossing the slide
    // on the way to a different image's choices must not replace them.
    if (e.target === $('regions')) hoverLayer(e,$('background'),activeBackground(),-1);
  };
  $('regions').onpointerleave = () => clearTimeout(hoverTimer);
  $('regions').onclick = e => {
    if (e.target === $('regions') && activeBackground()) chooseLayer($('background'),activeBackground(),-1);
  };
  function hidePicker() {
    clearTimeout(hoverTimer);
    pinned = false;
    if (target) {
      target.classList.remove('on');
      target.setAttribute('aria-expanded','false');
    }
    target = currentSlot = null;
    $('picker').hidden = true;
    $('images').replaceChildren();
  }
  function closePicker() {
    target?.focus({preventScroll:true});
    hidePicker();
  }
  function select(slot,n) {
    slot.selected = n;
    changed();
    paint();
    refreshThumb();
    closePicker();
    const label = slot === activeBackground() ? 'Background' : 'Image';
    selectionMessage = label+' changed. '+(n < 0 ? 'Local image selected.' : 'Option '+(n+1)+' selected.');
    tell(selectionMessage);
  }
  function pick(region,slot,i) {
    if (target === region) return;
    if ($('status').textContent === selectionMessage) tell('');
    hidePicker();
    target = region;
    currentSlot = slot;
    $('picker-label').textContent = i < 0 ? 'Slide background' :
      pages[index].slide === pages[index].section.slides[0] ? 'Section cover' : 'Image '+(i+1);
    region.classList.add('on');
    region.setAttribute('aria-expanded','true');
    const images = $('images');
    function option(n,src,label,credit) {
      const node = button('', () => select(slot,n), 'option');
      node.setAttribute('aria-pressed',slot.selected === n);
      node.title = credit;
      const img = el('img');
      img.src = src; img.alt = '';
      node.append(img, el('span',label));
      images.append(node);
    }
    slot.options.forEach((v,n) => option(n,v.src,'Option '+(n+1),v.credit));
    const upload = button('+', () => { uploadTarget = slot; $('upload').click(); }, 'option upload');
    upload.setAttribute('aria-label','Upload your own image');
    upload.append(el('small','Upload'));
    images.append(upload);
    if (slot.upload) option(-1,slot.upload,'Yours','Local image');
    $('picker').classList.toggle('cover',pages[index].slide === pages[index].section.slides[0]);
    $('picker').hidden = false;
    images.scrollLeft = 0;
    updateArrows();
  }
  function updateArrows() {
    const images = $('images');
    $('back').disabled = images.scrollLeft < 1;
    $('forward').disabled = images.scrollLeft + images.clientWidth >= images.scrollWidth-1;
  }
  $('back').onclick = () => { $('images').scrollLeft -= $('images').clientWidth; };
  $('forward').onclick = () => { $('images').scrollLeft += $('images').clientWidth; };
  $('images').onscroll = updateArrows;
  window.addEventListener('resize', updateArrows);
  $('upload').onchange = async e => {
    const file = e.target.files[0], slot = uploadTarget;
    e.target.value = '';
    if (!file || !slot) return;
    try {
      const src = await model.upload(file);
      if (!pages[index]?.slide.slots.includes(slot) && activeBackground() !== slot) return;
      slot.upload = src;
      select(slot,-1);
    } catch (e) { error(e); }
  };
  $('close-picker').onclick = closePicker;
  $('stage').onpointerleave = e => {
    if (e.pointerType === 'mouse' && !pinned && !$('picker').contains(document.activeElement)) hidePicker();
  };
  document.addEventListener('pointerdown', e => { if (!$('stage').contains(e.target)) hidePicker(); });
  document.addEventListener('focusin', e => { if (!$('stage').contains(e.target)) hidePicker(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && currentSlot) closePicker();
  });

  const story = window.ToneStory;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let scenes, selectedScene, frameTimer, frameJob = 0, storyMode, editing, pace, initial, responseJob = 0;
  const signature = () => JSON.stringify([style,storyMode,scenes]);
  function draft() {
    const {section} = editing;
    return {...section, motion:style, storyMode, storyboard:story.validate(section,scenes)};
  }
  function pause() {
    frameJob++;
    clearTimeout(frameTimer);
    stop?.();
    stop = null;
    $('pause').textContent = 'Play section';
  }
  function play() {
    pause();
    try {
      stop = output.preview($('preview'),project,draft(),error);
      $('pause').textContent = 'Stop';
    } catch (e) { error(e); }
  }
  // Paint a still after edits. Discard late frames from an older preview request.
  function still(delay = 0) {
    pause();
    const job = frameJob;
    frameTimer = setTimeout(async () => {
      try {
        const section = draft();
        const start = scenes.slice(0,selectedScene).reduce((n,s) => n+s.seconds,0);
        const canvas = el('canvas');
        await output.frame(canvas,project,section,start+scenes[selectedScene].seconds*0.65);
        if (job !== frameJob || !$('dialog').open) return;
        const preview = $('preview');
        preview.width = canvas.width;
        preview.height = canvas.height;
        preview.getContext('2d').drawImage(canvas,0,0);
      } catch (e) { if (job === frameJob) error(e); }
    }, delay);
  }
  function checkScenes() {
    const total = scenes.reduce((n,s) => n + s.seconds,0);
    const number = scenes.length;
    const timed = scenes.every(s => Number.isInteger(s.seconds) && s.seconds>=2 && s.seconds<=15);
    $('scene-total').textContent = number+(number===1?' scene':' scenes')+' · '+(timed?total+'s':'Check timing');
    $('draft-status').textContent = signature() !== initial ? 'Edited draft' : '';
    for (const b of $('pace').querySelectorAll('button')) b.setAttribute('aria-pressed',b.value===pace);
    $('pace-label').textContent = ['quick','relaxed'].includes(pace) ? '' : pace;
    $('motion-status').textContent = '';
    let valid = true, messages;
    try {
      const data = draft();
      messages = story.warnings(data,data.storyboard);
    } catch (e) {
      valid = false;
      const invalid = scenes.findIndex(s => !s.title.trim() || !Number.isInteger(s.seconds) || s.seconds<2 || s.seconds>15);
      messages = invalid < 0 ? [e.message] : ['Scene '+(invalid+1)+' needs a title and a whole duration from 2 to 15 seconds.'];
    }
    $('scene-warnings').replaceChildren(...messages.map(m => el('li',m)));
    for (const id of ['apply','video','brief','pause']) $(id).disabled = !valid;
    if (editing.section.storyReview) $('video').disabled = $('brief').disabled = true;
    return valid;
  }
  function renderList() {
    $('scenes').replaceChildren(...scenes.map((scene,i) => {
      const b = button((i+1)+' · '+scene.role, () => editScene(i,true), 'border');
      b.append(el('small',Number.isFinite(scene.seconds) ? scene.seconds+' sec' : 'Check time'));
      b.title = scene.title;
      b.setAttribute('aria-pressed',i===selectedScene);
      return b;
    }));
    const list = $('scenes'), active = list.children[selectedScene];
    const offset = active.getBoundingClientRect().left-list.getBoundingClientRect().left;
    if (offset < 0 || offset+active.offsetWidth > list.clientWidth) list.scrollLeft += offset-4;
  }
  function editScene(i, focus = false) {
    selectedScene = i;
    const selected = scenes[i];
    const slides = editing.section.slides;
    const original = slides.find(slide => slide.id === selected.slideId);
    $('scene-title').value = selected.title;
    $('scene-body').value = selected.body;
    $('scene-seconds').value = selected.seconds;
    $('scene-role').value = selected.role;
    $('source-title').textContent = original.title;
    $('source-body').textContent = original.body;
    $('earlier').disabled = i === 0;
    $('later').disabled = i === scenes.length-1;
    $('remove-scene').disabled = scenes.length <= 1;
    $('add-scene').disabled = $('add-source').disabled = scenes.length >= 8;
    $('add-source').selectedIndex = (slides.indexOf(original)+1)%slides.length;
    renderList();
    if (focus) $('scenes').children[i].focus({preventScroll:true});
    if (checkScenes()) still();
    else pause();
  }
  for (const key of ['title','body','seconds','role']) {
    $('scene-'+key).oninput = e => {
      scenes[selectedScene][key] = key === 'seconds' ? e.target.valueAsNumber : e.target.value;
      if (key === 'seconds') pace = 'Custom';
      if (key === 'title' || key === 'body') {
        if (pace==='quick' || pace==='relaxed') {
          const [updated]=story.retime([scenes[selectedScene]],pace);
          scenes[selectedScene]=updated;
          $('scene-seconds').value=updated.seconds;
        } else pace='Custom';
      }
      renderList();
      if (checkScenes()) still(180);
      else pause();
    };
  }
  function moveScene(delta) {
    const next = selectedScene + delta;
    const [item] = scenes.splice(selectedScene,1);
    scenes.splice(next,0,item);
    editScene(next,true);
  }
  $('earlier').onclick = () => moveScene(-1);
  $('later').onclick = () => moveScene(1);
  $('remove-scene').onclick = () => {
    scenes.splice(selectedScene,1);
    editScene(Math.min(selectedScene,scenes.length-1),true);
  };
  $('reset-scenes').onclick = () => {
    storyMode = 'source';
    pace = 'quick';
    scenes = story.generate(editing.section).scenes;
    editScene(0,true);
  };
  $('pitch-story').onclick = () => {
    storyMode = 'pitch';
    pace = 'quick';
    scenes = story.pitch(editing.section).scenes;
    editScene(0,true);
  };
  $('add-scene').onclick = () => {
    const slide = editing.section.slides[$('add-source').selectedIndex];
    const next = selectedScene+1;
    // Do not truncate a source claim mid-sentence. Long captions need an edit.
    const [scene]=story.retime([{slideId:slide.id,title:slide.title,body:slide.body.length<=320 ? slide.body : '',
      role:'Step'}],pace==='relaxed'?'relaxed':'quick');
    scenes.splice(next,0,scene);
    editScene(next,true);
  };
  for (const b of $('pace').querySelectorAll('button')) b.onclick = () => {
    try {
      scenes = story.retime(scenes,b.value);
      pace = b.value;
      editScene(selectedScene);
    } catch (e) { error(e); }
  };
  action('story-request', () => model.requestStory(editing.section));
  $('story-response').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || !editing || recording) return;
    const page = editing, before = signature(), job = ++responseJob;
    const active = () => $('dialog').open && editing === page && page === pages[index] && responseJob === job && !recording;
    try {
      if (!/\.json$/i.test(file.name) || file.size > 32768) throw new Error('Choose a JSON file up to 32 KiB.');
      const text = await file.text();
      if (!active()) return;
      if (before !== signature()) throw new Error('Your draft changed during import. Open the response again to replace it.');
      let parsed;
      try { parsed = window.ToneEvidence.parseUniqueJSON(text); } catch { throw new Error('Use valid JSON without repeated fields.'); }
      if (parsed && Object.hasOwn(parsed,'plan')) {
        openPlanner(window.ToneDirector.readPlan(page.section,parsed));
        return;
      }
      scenes = story.readResponse(page.section,parsed);
      storyMode = 'source';
      pace = 'quick';
      editScene(0,true);
      $('response-status').textContent = 'Draft loaded. Check the scenes against their sources.';
      $('scenes').children[0].scrollIntoView({block:'nearest'});
    } catch (e) {
      if (active()) $('response-status').textContent = e.message;
    }
  };
  function syncStyles() {
    for (const b of $('styles').children) b.setAttribute('aria-pressed',b.value === style);
  }
  $('plan-section').onclick = () => openPlanner();
  function openPlanner(imported) {
    if (!editing || recording || !$('dialog').open) return;
    pause();
    const page = editing, before = signature(), revision = ++responseJob;
    const source = () => JSON.stringify(page.section.slides.map(s => [s.id,s.title,s.body]));
    const original = source();
    window.ToneCoach.open({
      section:page.section,styles,edited:before !== initial,imported,
      active:() => $('dialog').open && !recording && page === editing && page === pages[index] &&
        revision === responseJob && signature() === before && source() === original,
      apply:result => {
        responseJob++;
        ({style,storyMode,pace,scenes} = result);
        syncStyles();
        editScene(0,true);
        $('scenes').children[0].scrollIntoView({block:'nearest'});
        $('response-status').textContent = '';
        $('motion-status').textContent = 'Draft ready to preview. Keep the storyboard to save it.';
      }
    });
  }
  for (const [key,label] of Object.entries(styles)) {
    const b = button(label, () => {
      style = key;
      syncStyles();
      if (checkScenes()) reduce.matches ? still() : play();
    }, 'border');
    b.value = key;
    $('styles').append(b);
  }
  function animate(fromNext) {
    hidePicker();
    responseJob++;
    editing = pages[index];
    const {section} = editing;
    style = section.motion || 'clean';
    advance = fromNext;
    $('section-position').textContent = position(section);
    $('section-name').textContent = section.title;
    $('motion-review').hidden = !section.storyReview;
    $('motion-title').textContent = section.motion ? 'Review this section’s animation' : 'Animate this section?';
    $('motion-status').textContent = '';
    $('response-status').textContent = '';
    $('assistant-story').open = false;
    $('skip').textContent = section.motion ? 'Leave unchanged' : 'Skip animation';
    $('remove-motion').hidden = !section.motion;
    $('apply').textContent = fromNext ? (index===pages.length-1?'Keep & finish':'Keep & continue') : 'Keep storyboard';
    $('scene-source').open = false;
    $('add-source').replaceChildren(...section.slides.map((s,i) => el('option',(i+1)+' · '+s.title)));
    scenes = story.plan(section).scenes;
    storyMode = section.storyMode || 'source';
    pace = section.storyboard ? 'Saved timing' : 'quick';
    initial = signature();
    syncStyles();
    $('dialog').showModal();
    $('dialog').scrollTop = 0;
    editScene(0);
    if (!reduce.matches && !$('pause').disabled) play();
  }
  function finish(choice) {
    if (recording || editing !== pages[index]) return;
    const {section} = editing;
    if (choice) {
      if (!checkScenes()) return;
      if (section.storyReview) {
        if (!confirm('Have you checked this storyboard against the updated slides? Confirm to enable export when you reopen it.')) return;
        delete section.storyReview;
        changed();
      }
      const {storyboard} = draft();
      if (JSON.stringify(section.storyboard) !== JSON.stringify(storyboard) ||
          section.motion !== choice || (section.storyMode || 'source') !== storyMode) changed();
      section.motion = choice;
      section.storyboard = storyboard;
      if (storyMode==='pitch') section.storyMode='pitch';
      else delete section.storyMode;
    } else if (choice === null) {
      delete section.storyReview;
      section.motion = null;
      delete section.storyMode;
      delete section.storyboard;
      changed();
    }
    responseJob++;
    $('dialog').close();
    go(advance && index < pages.length-1 ? index+1 : index);
    if (advance && section === pages[index].section) tell('Review complete. Save your project or export the deck.');
  }
  $('motion').onclick = () => animate(false);
  $('pause').onclick = () => stop ? pause() : play();
  $('skip').onclick = () => finish();
  $('remove-motion').onclick = () => {
    if (confirm('Remove this section’s saved storyboard and animation?')) finish(null);
  };
  $('apply').onclick = () => finish(style);
  const canDismiss = () => !recording && (signature()===initial || confirm('Discard the edits to this section’s draft?'));
  $('dismiss').onclick = () => { if (canDismiss()) $('dialog').close(); };
  $('dialog').onclose = () => {
    if (!$('dialog').open) {
      window.ToneCoach.close();
      pause();
      responseJob++;
      editing = null;
      scenes = null;
    }
  };
  $('dialog').oncancel = e => { if (!canDismiss()) e.preventDefault(); };
  action('brief', () => model.brief(project,draft()));
  action('video', async () => {
    const controls = $('dialog').querySelectorAll('button:enabled, input:enabled, select:enabled, textarea:enabled');
    pause();
    responseJob++;
    recording = true;
    controls.forEach(b => { b.disabled = true; });
    try {
      tell('Preparing this section. Keep this tab visible.');
      let last;
      await output.video(project,draft(), (t,mode) => {
        const progress = Math.floor(t*20)*5;
        const label = mode === 'fast' ? 'Fast export' : mode === 'realtime' ? 'Real-time recording' : 'Exporting';
        const message = label+' '+progress+'% · Keep this tab visible.';
        if (last !== message) tell(message);
        last = message;
      });
      tell('Video download requested.');
    } finally {
      recording = false;
      controls.forEach(b => { b.disabled = false; });
    }
  });
  open(model.sample());
})();
