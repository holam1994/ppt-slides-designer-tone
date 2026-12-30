/* In-memory authoring. Import only design tokens. Keep all drafts out of exports. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const engine=window.TonePlan, render=window.ToneExport.draw;
  const modal=$('design-dialog'), tabs=['plan','chart','theme'];
  let context,plan,visual,theme,chartJob=0,themeJob=0,timer;
  const undo=new WeakMap();
  function node(tag,text,parent) {
    const el=document.createElement(tag);
    el.textContent=text; parent.append(el); return el;
  }
  function select(key) {
    for (const name of tabs) {
      $(name+'-panel').hidden=name!==key;
      $('design-'+name).setAttribute('aria-pressed',String(name===key));
    }
    $('chart-brief').hidden=key==='theme';
    modal.scrollTop=0;
  }
  function complete(message) {
    const {commit}=context;
    modal.close();
    commit(message);
  }
  function planPreview() {
    const {project}=context;
    plan=engine.outline(project,$('story-goal').value);
    const rationale={
      approval:'Put the request early so the audience can evaluate the evidence against it.',
      results:'Start with the business outcome and finish with what should change.',
      explain:'Start with a question, then walk through the steps and the result.'
    };
    $('plan-lead').textContent='Suggested order '+(plan.best.index+1)+' · '+rationale[$('story-goal').value]+' '+plan.warnings.join(' ');
    $('plan-order').replaceChildren(...plan.orders.map(({sequence,index})=>
      new Option('Order '+(index+1)+' · '+sequence.map(s=>s.main).join(' → '),String(index))));
    $('plan-order').value=String(plan.best.index);
    showOutline();
  }
  function showOutline() {
    const host=$('plan-outline');
    host.replaceChildren();
    for (const {section,main,roles} of plan.orders[Number($('plan-order').value)].sequence) {
      const details=node('details','',host);
      node('summary',main+' · '+section.title,details);
      const list=node('ol','',details);
      const transitions=engine.transitions(section.slides);
      section.slides.forEach((s,i)=>{
        const layout=s.exhibit?charts.get(s.exhibit.kind)?.label||{bars:'bar chart',table:'table',steps:'numbered steps'}[s.exhibit.kind]:
          {evidence:'supporting image',statement:'headline',comparison:'comparison',feature:'feature photo'}[engine.recommend(s)];
        const item=node('li',(i?roles[i]+' · '+layout:'Full image opener')+' — '+s.title,list);
        if (i) node('small',transitions[i-1].direction,item);
        if (s.title.length>68 || (s.body||'').length>240)
          node('small','Check reading time. Consider a shorter headline or splitting the detail.',item);
        if (s.exhibit) for(const issue of engine.findings(s.exhibit,s.title+' '+s.body).issues)
          node('small',issue,item).className='verify';
      });
      details.open=section===context.page.section;
    }
    host.scrollTop=0;
  }
  $('story-goal').onchange=planPreview;
  $('plan-order').onchange=showOutline;
  $('plan-apply').onclick=()=>{
    const {project}=context;
    try { project.strategy=brief(); }
    catch(e){$('brief-error').textContent=e.message;$('brief-error').hidden=false;return;}
    project.order=Number($('plan-order').value);
    if ($('plan-layouts').checked) for(const section of project.sections) for(const s of section.slides.slice(1))
      if (!s.exhibit && (!s.layout || s.layout==='auto')) s.layout=engine.recommend(s);
    complete('Plan applied. Review the first and last slides in each section.');
  };

  let candidates=[], savedHeadline='', selected=null;
  function brief() {
    return engine.strategy({audience:$('story-goal').value,
      ...engine.checkBrief($('story-who').value,$('story-purpose').value)});
  }
  const charts=window.ToneCharts;
  const menu=$('data-kind');
  const allTypes=charts.list();
  for(const family of new Set(allTypes.map(c=>c.family))) {
    const group=document.createElement('optgroup');group.label=family;
    $('chart-family').add(new Option(family,family));
    for(const spec of allTypes.filter(c=>c.family===family)) group.append(new Option(spec.label,spec.id));
    menu.append(group);
  }
  const browse=$('browse-charts'),catalog=$('chart-catalog');
  browse.textContent='Browse '+allTypes.length+' more charts';
  function gallery() {
    const family=$('chart-family').value;
    const query=$('chart-search').value.trim().toLowerCase();
    const host=$('chart-tiles');
    host.replaceChildren();
    const filtered=allTypes.filter(s=>(!family||s.family===family)&&
      (s.label+' '+s.id+' '+s.why+' '+s.columns.join(' ')).toLowerCase().includes(query));
    $('chart-summary').textContent=filtered.length?
      filtered.length+' examples with fictional data. '+(!eligibleSlide()?
        'Choose a slide after the section opener to apply a chart.':'Choose a format. Your figures stay in the editor.'):
      'No matches. Clear the search or try another purpose.';
    for(const spec of filtered) {
      const card=node('button','',host);
      card.type='button'; card.dataset.chart=spec.id;
      card.disabled=!eligibleSlide();
      card.setAttribute('aria-pressed',String(menu.value===spec.id));
      const image=charts.render(spec,spec.sample,spec.unit,spec.sample.at(-1)[0],'#103F42','#A13E25',1);
      image.setAttribute('aria-hidden','true');card.append(image);
      node('strong',spec.label,card);node('span',spec.why,card);
      node('small',spec.columns.join(' · '),card);
      card.onclick=()=>{
        menu.value=spec.id;
        menu.dispatchEvent(new Event('change'));
        toggleGallery(false);
        menu.focus();
      };
    }
  }
  function toggleGallery(show) {
    browse.textContent=show?'Back to chart editor':'Browse '+allTypes.length+' more charts';
    catalog.hidden=!show; browse.setAttribute('aria-expanded',String(show));
    $('chart-editor').hidden=show||!context||!eligibleSlide();
    if(show) {
      $('chart-family').value='';$('chart-search').value='';
      gallery();
      $('chart-search').focus();
    } else $('chart-tiles').replaceChildren();
  }
  function eligibleSlide(){
    const {section,slide}=context.page;
    return slide!==section.slides[0];
  }
  browse.onclick=()=>toggleGallery(catalog.hidden);
  $('chart-family').onchange=$('chart-search').oninput=gallery;
  catalog.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();toggleGallery(false);browse.focus();}
  });
  function fields() {
    const steps=$('data-kind').value==='steps';
    $('data-unit-field').hidden=steps;
    $('message-fields').hidden=steps;
    $('row-caption').textContent=steps?'2–4 steps · label and instruction':'2–'+engine.rowLimit+' rows · label and number';
    $('data-rows').placeholder=steps?'Choose | Select a walk\nBook | Confirm a time':'Inlet | 108\nCliffs | 54\nEstuary | 38';
    const spec=charts.get(menu.value);
    $('chart-guide').hidden=!spec;
    $('paste-hint').textContent='Paste tab-separated columns or use |. Omit the header.'+
      (spec?.flex?' Use '+spec.flex+'–4 value columns in each row.':
        spec||steps?'':' Longer lists spread over several slides.');
    $('data-title').placeholder=steps?'How to join a walk':'Bookings by route';
    $('data-unit').placeholder=spec?.unit||'people';
    if(spec) {
      $('chart-name').textContent=spec.label;
      $('chart-tip').textContent=spec.why;
      $('chart-example').textContent='Example only · '+charts.format(spec.sample.slice(0,1))+' ('+spec.unit+')';
      $('row-caption').textContent=(spec.min===spec.max?spec.min:spec.min+'–'+spec.max)+' row'+(spec.max===1?'':'s')+' · '+spec.columns.join(' | ');
      $('data-rows').placeholder=charts.format(spec.sample);
      $('data-rows').setAttribute('aria-describedby','chart-tip chart-example paste-hint');
    } else $('data-rows').setAttribute('aria-describedby','paste-hint');
  }
  function setChoices(saved) {
    // Bind to the labels and values used to author this draft. Any change
    // to the rows clears the decision rather than transferring it by index.
    const menu=$('data-story');
    menu.replaceChildren(new Option('Choose a takeaway…',''));
    if(saved) {
      candidates.unshift({id:'saved',focus:saved.focus,annotation:saved.annotation||'',title:context.page.slide.title});
    }
    for(const c of candidates) menu.add(new Option(c.id==='saved'?'Keep current headline and emphasis':(c.caption||c.title),c.id));
    menu.add(new Option('Write my own headline · equal emphasis','neutral'));
    menu.disabled=false;
    menu.value=saved?'saved':'';
    selectMessage();
  }
  function selectMessage() {
    const choice=$('data-story').value;
    selected=candidates.find(c=>c.id===choice) || (choice==='neutral'?{focus:'',annotation:'',title:''}:null);
    savedHeadline=selected?.title||'';
    $('data-claim').value=savedHeadline;
    $('headline-field').hidden=!selected;
  }
  async function previewPages(x,headline,job) {
    const {page:{slide,section,folio,part},project}=context;
    const frames=engine.paginate({...slide,title:headline,exhibit:x});
    const picker=$('data-page'),canvas=$('data-preview');
    let offset=0;
    const page=Math.min(Number(picker.value||0),frames.length-1);
    const buffer=document.createElement('canvas');
    await render(buffer,project,section,{...frames[page],folio:folio-part+page});
    if(job!==chartJob) return;
    canvas.getContext('2d').drawImage(buffer,0,0);
    canvas.hidden=false;
    const shown=frames[page].exhibit;
    canvas.setAttribute('aria-label',headline+' · '+(shown.pages?'Page '+shown.page+' of '+shown.pages+' · ':'')+
      (charts.get(x.kind)?charts.describe(shown):shown.rows.map(r=>r.label+' '+r.value).join(', ')));
    if (frames.length===1) picker.replaceChildren(new Option('','0'));
    else {
      picker.replaceChildren(...frames.map(({exhibit},i)=>{
        const start=offset+1;
        offset+=exhibit.rows.length;
        return new Option('Page '+(i+1)+' of '+frames.length+' · rows '+start+'–'+offset,String(i));
      }));
      picker.value=String(page);
      $('data-page-field').hidden=false;
      node('span',x.rows.length+' rows on '+frames.length+' slides. Edits here update all pages.', $('data-feedback'));
      $('data-apply').textContent='Use all '+frames.length+' pages';
    }
  }
  function preview(rebuild=false,saved=null) {
    const job=++chartJob;
    clearTimeout(timer);
    visual=null;
    $('data-apply').disabled=true;
    $('data-apply').textContent='Use on this slide';
    $('data-page-field').hidden=document.activeElement!==$('data-page');
    const feedback=$('data-feedback'), canvas=$('data-preview');
    canvas.hidden=true;
    feedback.replaceChildren();
    $('chart-check').hidden=false;
    const kind=$('data-kind').value;
    const numeric=kind!=='steps';
    if(rebuild) {
      candidates=[];selected=null;savedHeadline='';
      $('headline-field').hidden=true;
      $('data-claim').value='';
      $('data-story').disabled=true;
      $('data-story').replaceChildren(new Option('Add the audience and figures first',''));
    }
    const spec=charts.get(kind);
    const parts=charts.shareChart(kind);
    const possible=parts || (numeric && !spec && !engine.isRate($('data-unit').value.trim()));
    $('whole-field').lastChild.textContent=parts?' These parts cover the whole group without overlap.':' These counts cover the whole group once. Calculate shares.';
    $('whole-field').hidden=!possible;
    if (!possible) $('data-whole').checked=false;
    if (numeric) {
      try {brief();}
      catch(e){node('span',e.message,feedback).className='verify';return;}
    }
    if (!$('data-rows').value.trim()) {
      node('p','Enter the measurement, source and rows. You can restore the original picture later.',feedback);
      return;
    }
    timer=setTimeout(async()=>{
      if(job!==chartJob || !context) return;
      const {page:{slide}}=context;
      try {
        const input=$('data-rows').value;
        if(input.length>20000) throw Error('Paste up to 20,000 characters. Split longer lists into separate visuals.');
        const rows=spec?charts.parse(input,spec):engine.parseRows(input,!numeric);
        const x=engine.exhibit({kind,title:$('data-title').value,unit:$('data-unit').value,
          basis:$('data-basis').value,source:$('data-source').value,rows,
          ...(slide.slots.length===2?{slot:Number($('data-slot').value)}:{})},slide.slots.length);
        let headline=slide.title;
        if(numeric) {
          const whole=$('data-whole').checked;
          if(whole && rows.every(row=>row.value===0)) throw Error('A zero total has no defined share. Clear the total option.');
          if(rebuild || !candidates.length) {
            candidates=engine.messages(x,whole,$('story-purpose').value);
            setChoices(saved);
          }
          if(!selected) {
            const top=engine.findings(x);
            await previewPages(x,headline,job);
            if(job!==chartJob) return;
            for(const line of top.summary) node('span',line,feedback);
            node('p',spec?'Check the chart, then choose a focus and write the takeaway above.':'Choose the takeaway that answers your audience’s question. A high value is not always a good result.',feedback);
            return;
          }
          if (!$('data-claim').value.trim()) throw Error('Write the one message this chart supports.');
          headline=engine.checkHeadline($('data-claim').value);
          x.focus=selected.focus;
          if(selected.annotation) x.annotation=selected.annotation;
          if(whole) x.whole=true;
        }
        await previewPages(x,headline,job);
        if(job!==chartJob) return;
        const checks=engine.findings(x,headline+' '+slide.body);
        const challenge=numeric && engine.suggestsCause(x,headline);
        if(spec) node('span','PowerPoint groups labels and shapes for editing. Change values here to recalculate the plot. Slides and Canva keep the plot as a picture.',feedback);
        if (numeric && !challenge) {
          if (x.focus) node('span','Emphasis · '+x.focus+(x.annotation?' · '+x.annotation:''),feedback);
          else node('span','All rows carry equal weight.',feedback);
          if (headline!==savedHeadline) node('span','You edited the suggested headline. Check every number and qualification.',feedback).className='verify';
          if (headline!==slide.title) node('span','This replaces the slide title. Review the body text for consistency.',feedback);
        } else if (!numeric) for(const line of checks.summary) node('span',line,feedback);
        for(const issue of checks.issues) node('span',issue,feedback).className='verify';
        if (challenge) {
          $('chart-check').hidden=true;
          const fact=engine.factualHeadline(x,selected?.id);
          if (fact) {
            node('span','Suggested headline · '+fact,feedback);
            const button=node('button','Use factual headline',feedback);
            button.type='button';
            button.className='border';
            button.id='data-fact';
            button.onclick=()=>{
              if (job!==chartJob || !context) return;
              $('data-claim').value=savedHeadline=fact;
              $('data-claim').focus();
              preview();
            };
          }
        }
        canvas.hidden=false;
        if(parts && !$('data-whole').checked) {
          node('span','Confirm that these parts make one whole before applying.',feedback).className='verify';
          return;
        }
        visual={x,headline,part:Number($('data-page').value||0)};
        $('data-apply').disabled=false;
      } catch(e) { if(job===chartJob) node('span',e.message,feedback).className='verify'; }
    },120);
  }
  for(const id of ['data-rows','data-unit','data-source','data-title','data-basis','story-who','story-purpose']) $(id).oninput=()=>{
    if(['data-rows','data-unit','data-title','data-source','data-basis'].includes(id)) $('data-whole').checked=false;
    $('brief-error').hidden=true;
    preview(true);
  };
  $('find-message').onclick=()=>{
    if(!$('story-purpose').value.trim()) $('story-purpose').value='Which difference matters most?';
    if (!$('chart-editor').hidden && $('data-kind').value!=='steps') select('chart');
    if (!$('story-who').value.trim()) $('story-who').focus();
    preview(true);
  };
  $('data-story').onchange=()=>{selectMessage();preview();};
  $('data-slot').onchange=$('data-page').onchange=()=>preview();
  $('data-whole').onchange=()=>preview(!charts.shareChart($('data-kind').value));
  $('data-claim').oninput=()=>preview();
  $('data-kind').onchange=()=>{
    $('data-whole').checked=false;
    if ($('data-kind').value==='steps') $('data-basis').value='Plan';
    fields();preview(true);
  };
  function updateVisual(draft) {
    const {slide,section}=context.page;
    if (draft) {
      if(draft.x.kind!=='steps') {
        context.project.strategy=brief();
        slide.title=draft.headline;
      }
      slide.exhibit=draft.x;
      context.page.part=draft.part;
    } else delete slide.exhibit;
    if (section.storyboard) section.storyReview=true;
    complete(draft?'Visual applied. Select it to edit the values.':'Original picture restored. Review your headline.');
    $('chart-open').focus({preventScroll:true});
  }
  $('data-apply').onclick=()=>{if(visual)updateVisual(visual);};
  $('data-restore').onclick=()=>updateVisual(null);
  let masters=[];
  const layoutLabel=n=>n+(n===1?' layout':' layouts');
  function clearThemePreview() {
    themeJob++;
    theme=null;
    $('theme-preview').hidden=true;
    $('theme-details').replaceChildren();
    $('theme-layout-field').hidden=true;
    $('theme-han-field').hidden=true;
    $('theme-apply').disabled=true;
    $('theme-status').textContent='';
  }
  function resetTheme() {
    clearThemePreview();
    masters=[];
    $('theme-master-field').hidden=true;
    $('theme-master').replaceChildren();
    $('theme-layouts').checked=true;
  }
  $('theme-file').onchange=async e=>{
    const file=e.target.files[0];
    if(!file)return;
    e.target.value='';
    resetTheme();
    const job=themeJob;
    $('theme-status').textContent='Reading theme on this device…';
    try {
      const choices=await window.ToneTheme.masters(file);
      if(job!==themeJob)return;
      masters=choices;
      const select=$('theme-master');
      select.replaceChildren(new Option('Select a master',''), ...masters.map((t,i)=>
        new Option('Master '+(i+1)+' · '+t.accent+' · '+layoutLabel(t.template.layouts.length),i)));
      $('theme-master-field').hidden=masters.length===1;
      if (masters.length===1) select.value='0';
      await previewTheme();
    } catch(err) {if(job===themeJob)$('theme-status').textContent=err.message;}
  };
  async function previewTheme(keepHan=false) {
    clearThemePreview();
    const token=masters[$('theme-master').value];
    if (!token) {
      $('theme-status').textContent='Select one master to preview its design.';
      return;
    }
    const job=themeJob, {project,page}=context;
    try {
      const {primary,paper,accent,heading,paragraph,warnings}=token;
      const {extraColors,fonts,layouts}=token.template;
      if (!keepHan) $('theme-han').value=token.template.han;
      $('theme-han-field').hidden=!['Hant','Hans'].every(code=>fonts.some(f=>f.script===code));
      const template={...token.template,han:$('theme-han').value};
      const accents=[extraColors.accent2,extraColors.accent3,extraColors.accent4].filter(Boolean);
      const colors=[primary,paper,accent,...(accents.length?accents:project.brand.colors.slice(3))];
      const next={...project.brand,colors,heading,paragraph,template};
      const canvas=$('theme-preview');
      await render(canvas,{...project,brand:next},page.section,engine.view(page));
      if(job!==themeJob)return;
      const host=$('theme-details');
      node('strong','Proposed theme',host);
      for (const [name,colour] of [['Ink',primary],['Paper',paper],['Accent',accent]]) {
        const span=node('span',name+' · '+colour,host),swatch=document.createElement('i');
        swatch.style.backgroundColor=colour;
        span.prepend(swatch);
      }
      node('span','Heading · '+heading,host);
      node('span','Body · '+paragraph,host);
      const more=node('details','',host);
      node('summary','Review '+(3+Object.keys(extraColors).length)+' colours, fonts and '+layoutLabel(layouts.length),more);
      for (const [key,colour] of Object.entries(extraColors)) {
        const span=node('span',key+' · '+colour,more),swatch=document.createElement('i');
        swatch.style.backgroundColor=colour;
        span.prepend(swatch);
      }
      for (const pair of fonts) node('span',pair.script+' · '+(pair.heading||'–')+' / '+(pair.paragraph||'–'),more);
      if (token.skipped) node('span','Layouts without supported placeholders · '+token.skipped,more);
      for (const [i,slots] of layouts.entries()) {
        const title='Layout '+(i+1)+' · '+slots.map(s=>s.type).join(', ');
        node('span',title,more);
        const diagram=node('canvas','',more);
        diagram.width=240;diagram.height=135;
        diagram.setAttribute('aria-label',title);
        const g=diagram.getContext('2d');
        g.fillStyle=paper;g.fillRect(0,0,240,135);g.strokeStyle=primary;
        for (const b of slots) g.strokeRect(b.x*.0024,b.y*.00135,b.w*.0024,b.h*.00135);
      }
      $('theme-layout-field').hidden=!layouts.length;
      canvas.hidden=false;
      theme=next;
      $('theme-status').textContent=warnings.join(' ') || 'Review the colours, fonts and layouts before applying.';
      $('theme-apply').disabled=false;
    } catch(err) {if(job===themeJob)$('theme-status').textContent=err.message;}
  }
  $('theme-master').onchange=()=>previewTheme();
  $('theme-han').onchange=()=>previewTheme(true);
  $('theme-apply').onclick=()=>{
    if (!theme) return;
    const {project}=context;
    undo.set(project,project.brand);
    if (!$('theme-layouts').checked) theme.template.layouts=[];
    project.brand=theme;
    complete('Theme applied. You can undo it here until you reopen the project.');
  };
  $('theme-undo').onclick=()=>{
    const {project}=context;
    if(!undo.has(project))return;
    project.brand=undo.get(project);undo.delete(project);
    complete('Previous theme restored.');
  };
  for (const name of tabs) $('design-'+name).onclick=()=>select(name);
  $('design-close').onclick=()=>modal.close();
  modal.addEventListener('close',()=>{
    if (modal.open) return;
    chartJob++;resetTheme();clearTimeout(timer);
    $('plan-outline').replaceChildren();
    $('plan-order').replaceChildren();
    for(const id of ['data-rows','data-title','data-source','data-unit','story-purpose','story-who','data-claim','theme-file']) $(id).value='';
    for(const id of ['data-preview','theme-preview']) $(id).width=1280;
    for(const id of ['data-feedback','plan-lead','chart-target']) $(id).replaceChildren();
    $('data-story').replaceChildren(); candidates=[];selected=null;savedHeadline='';
    context=visual=plan=null;
    toggleGallery(false);$('chart-search').value='';
  });
  function open({page,project,commit},key='plan') {
    context={page,project,commit};
    const {slide,section}=page,x=slide.exhibit;
    $('story-goal').value=project.strategy?.audience||'results';
    $('story-purpose').value=project.strategy?.goal||'';
    $('story-who').value=project.strategy?.who||'';
    $('brief-error').hidden=true;
    $('plan-layouts').checked=false;
    planPreview();
    const eligible=eligibleSlide();
    $('chart-target').textContent=eligible?(x?'Edit the visual on “':'Add a visual to “')+slide.title+'”. You can restore the original picture later.':
      'Choose a slide after the section opener. The opener keeps its full-size picture.';
    $('chart-editor').hidden=!eligible;
    $('data-slot-field').hidden=slide.slots.length!==2;
    $('data-slot').value=String(x?.slot??0);
    $('data-page').replaceChildren(new Option('',String(page.part)));
    $('data-kind').value=x?.kind||'bars';
    $('data-basis').value=x?.basis||'Observed';
    $('data-unit').value=x?.unit||'';
    $('data-title').value=x?.title||'';
    $('data-source').value=x?.source||'';
    $('data-rows').value=x?charts.format(x.rows.map(charts.fields)):'';
    toggleGallery(false);
    $('data-restore').hidden=!x;
    $('data-whole').checked=x?.whole===true;
    fields();preview(true,x?.focus!==undefined?x:null);
    resetTheme();
    $('theme-undo').hidden=!undo.has(project);
    select(key);
    modal.showModal();
  }
  window.ToneDesign={open};
})();
