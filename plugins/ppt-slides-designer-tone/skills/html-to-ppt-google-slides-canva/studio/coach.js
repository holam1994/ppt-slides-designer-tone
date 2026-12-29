/* A preview lasts only while its source section and editor draft are current. */
(() => {
  'use strict';
  const by = name => document.getElementById('coach-'+name);
  const panel = document.getElementById('coach');
  const heading = by('heading');
  const initialTitle = heading.textContent;
  let current, job, draft;

  function node(tag,text) {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
  }
  function cancel() {
    const controller = job;
    job = null;
    controller?.abort();
  }
  function wipe() {
    draft = null;
    by('preview').hidden = true;
    by('log').open = false;
    for (const id of ['summary','reason','scenes','omitted','warnings','steps','effect','status'])
      by(id).replaceChildren();
  }
  function reset() {
    current = null;
    cancel();
    wipe();
    by('context').textContent = '';
  }
  function close() {
    reset();
    if (panel.open) panel.close();
  }
  function view(label) {
    heading.textContent = label;
    panel.scrollTop = 0;
    heading.focus({preventScroll:true});
  }
  function setup(message = '') {
    cancel();
    wipe();
    by('stop').hidden = true;
    by('setup').hidden = false;
    by('status').textContent = message;
    view(initialTitle);
    if (message) by('status').focus();
  }
  function preview(result,mode) {
    by('setup').hidden = true;
    const {section,styles,edited} = current;
    const {scenes,omitted,warnings,steps} = result;
    by('summary').textContent = [
      mode === 'host' ? 'Assistant plan' : mode === 'local' ? 'Offline plan' : 'On-device AI',
      scenes.length+(scenes.length === 1 ? ' scene' : ' scenes'),
      result.total+' sec', styles[result.style], result.pace === 'quick' ? 'Quick' : 'Relaxed'
    ].join(' · ');
    by('reason').textContent = result.reason;
    by('scenes').replaceChildren(...scenes.map((scene,i) => {
      const n = section.slides.findIndex(s => s.id === scene.slideId)+1;
      const row = node('li','');
      const caption = node('strong',scene.title);
      const detail = node('p',scene.body);
      caption.dir = detail.dir = 'auto';
      row.append(node('span',(i+1)+' · '+scene.role+' · Slide '+n+' · '+scene.seconds+' sec'),caption);
      if (scene.body) row.append(detail);
      return row;
    }));
    by('omitted').textContent = omitted.length ? 'This animation leaves out '+(omitted.length===1?'slide ':'slides ')+omitted.join(', ')+'.'
      : 'All slides in this section are represented.';
    by('warnings').replaceChildren(...warnings.map(text => node('li',text)));
    by('steps').replaceChildren(...steps.map(text => node('li',text)));
    by('log').hidden = !steps.length;
    by('effect').textContent = (edited ? 'This will replace your unsaved scene edits and style. ' :
      'This will replace the draft in the editor. ')+
      'Check the wording against your slides before keeping the storyboard. Your slides stay unchanged.';
    by('use').textContent = edited ? 'Replace my edits' : 'Use draft';
    draft = result;
    by('status').textContent = '';
    by('stop').hidden = true;
    by('preview').hidden = false;
    view('Review your animation plan');
  }
  async function plan(mode) {
    const host = current;
    if (!host || job || draft || !panel.open) return;
    if (!host.active()) return close();
    const goal = by('goals').querySelector('input:checked').value;
    const controller = new AbortController();
    job = controller;
    const live = () => current === host && job === controller && panel.open;
    by('setup').hidden = true;
    by('status').textContent = 'Reading this section…';
    by('stop').hidden = false;
    view('Planning your animation');
    by('stop').focus();
    try {
      const result = await window.ToneDirector.run(host.section,{
        goal,mode,signal:controller.signal,
        onProgress:message => { if (live()) by('status').textContent = message; }
      });
      if (!live()) return;
      if (!host.active()) return close();
      preview(result,mode);
      job = null;
    } catch {
      if (!live()) return;
      if (host.section.slides.every(s => s.body.trim().length>320))
        setup('Shorten a slide caption to 320 characters or fewer to make a plan. Your draft is unchanged.');
      else setup(mode === 'device'
        ? 'On-device planning could not finish. Try Plan offline. Your draft is unchanged.'
        : 'Could not build this plan. Check the section text or try a different goal.');
    }
  }
  by('local').onclick = () => plan('local');
  by('device').onclick = () => plan('device');
  by('stop').onclick = () => setup('Planning stopped. Your draft is unchanged.');
  by('back').onclick = () => setup();
  by('close').onclick = close;
  by('use').onclick = () => {
    if (!draft || !panel.open || !current?.active()) return close();
    const host = current, result = draft;
    close();
    host.apply(result);
  };
  panel.oncancel = event => { event.preventDefault(); close(); };
  panel.onclose = () => { if (!panel.open) reset(); };

  async function open(host) {
    if (panel.open) return;
    current = host;
    by('context').textContent = host.section.title;
    const goal = host.imported?.goal || 'brief';
    for (const radio of by('goals').querySelectorAll('input')) radio.checked = radio.value === goal;
    by('device').hidden = true;
    by('device-note').textContent = 'Checking if on-device AI is ready…';
    panel.showModal();
    setup();
    if (host.imported) preview(host.imported,'host');
    const ready = await window.ToneAssistant.ready();
    if (!panel.open || current !== host) return;
    by('device-note').textContent = ready ?
      'On-device AI will read every slide title and body in this section. Images and private source files stay out of the request.'
      : 'On-device AI isn’t ready in this browser. Plan offline works here.';
    by('device').hidden = !ready;
  }
  window.ToneCoach = {open,close};
})();
