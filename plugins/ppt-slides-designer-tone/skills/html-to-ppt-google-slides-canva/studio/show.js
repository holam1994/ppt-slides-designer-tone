/* Present the exact editor composition. Keep navigation in this window only. */
(() => {
  'use strict';
  function open({project, pages, index, onExit}) {
    if (!pages.length || document.getElementById('tone-show')) return;
    const trigger = document.getElementById('present') || document.activeElement;
    function element(parent, tag, name, text='') {
      const node = document.createElement(tag);
      node.className = 'show-'+name;
      node.textContent = text;
      parent.append(node);
      return node;
    }
    const dialog = element(document.body,'dialog','dialog');
    dialog.id = 'tone-show';
    dialog.setAttribute('aria-label','Present slides');
    const stage = element(dialog,'div','stage');
    stage.tabIndex = 0;
    stage.setAttribute('role','group');
    stage.setAttribute('aria-label','Use arrow keys or swipe to change slides. Escape to exit.');
    const track = element(dialog,'div','track');
    const fill = element(track,'div','fill');
    const nav = element(dialog,'div','controls');
    const chapters = element(nav,'select','chapters');
    chapters.setAttribute('aria-label','Jump to section opener');
    const starts = new Map();
    pages.forEach(({section},i) => {
      if (starts.has(section.id)) return;
      starts.set(section.id,i);
      chapters.add(new Option(starts.size+' · '+section.title,String(i)));
    });
    const prev = element(nav,'button','prev','Previous');
    const count = element(nav,'span','count');
    const next = element(nav,'button','next','Next');
    const fade = element(nav,'button','fade','Fade');
    fade.setAttribute('aria-label','Fade between slides');
    fade.setAttribute('aria-pressed','false');
    const exit = element(nav,'button','exit','Exit');
    const status = element(dialog,'div','status');
    status.setAttribute('role','status');
    status.setAttribute('aria-atomic','true');
    let target = index;
    let drawing = false;
    // Coalesce fast key repeats. Never let a late decode replace a newer slide.
    async function go(to) {
      target = Math.max(0,Math.min(pages.length-1,to));
      if (drawing || !dialog.open) return;
      drawing = true;
      try {
        while (dialog.open) {
          const n = target;
          const {slide, section} = pages[n];
          const canvas = document.createElement('canvas');
          canvas.setAttribute('role','img');
          const x=slide.exhibit;
          const spoken=x?[x.title,x.basis,x.unit,x.focus?'Highlighted '+x.focus:'',x.annotation,...(window.ToneCharts?.get(x.kind)?[window.ToneCharts.describe(x)]:x.rows.map(r=>r.label+' '+r.value)),x.source]:[];
          canvas.setAttribute('aria-label',[slide.title,slide.body,...spoken].filter(Boolean).join('. '));
          let visible = canvas;
          try {
            await window.ToneExport.draw(canvas,project,section,slide);
          } catch {
            visible = document.createElement('p');
            visible.textContent = 'This slide could not be displayed. Check its images in the editor.';
          }
          if (!dialog.open) break;
          if (n !== target) continue;
          index = n;
          stage.replaceChildren(visible);
          chapters.value = String(starts.get(section.id));
          count.textContent = (n+1)+' / '+pages.length;
          fill.style.width = ((n+1)*100/pages.length)+'%';
          prev.setAttribute('aria-disabled',String(n===0));
          next.setAttribute('aria-disabled',String(n===pages.length-1));
          status.textContent = 'Slide '+(n+1)+' of '+pages.length+'. '+(visible===canvas ? slide.title : visible.textContent);
          break;
        }
      } finally {
        drawing = false;
      }
    }
    function step(by) {
      const to = target+by;
      if (to>=0 && to<pages.length) go(to);
    }
    prev.onclick = () => step(-1);
    next.onclick = () => step(1);
    chapters.onchange = () => {
      go(Number(chapters.value));
      stage.focus({preventScroll:true});
    };
    fade.onclick = () => {
      const active = dialog.classList.toggle('show-motion');
      fade.setAttribute('aria-pressed',String(active));
    };
    exit.onclick = () => dialog.close();
    dialog.onclose = () => {
      dialog.remove();
      onExit(index);
      trigger?.focus({preventScroll:true});
    };
    dialog.onkeydown = e => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.target===chapters) return;
      switch (e.key) {
        case 'ArrowRight': case 'PageDown': step(1); break;
        case 'ArrowLeft': case 'PageUp': step(-1); break;
        case 'Home': go(0); break;
        case 'End': go(pages.length-1); break;
        case ' ':
          if (e.target!==stage) return;
          step(e.shiftKey ? -1 : 1);
          break;
        default: return; // Native dialog cancellation and normal Tab / button handling.
      }
      e.preventDefault();
    };
    let start;
    stage.onpointerdown = e => {
      start = null;
      if (!e.isPrimary || e.pointerType==='mouse') return;
      start = {id:e.pointerId,x:e.clientX,y:e.clientY};
      stage.setPointerCapture(e.pointerId);
    };
    stage.onpointercancel = () => { start = null; };
    stage.onpointerup = e => {
      if (!start || e.pointerId!==start.id) return;
      const dx = e.clientX-start.x, dy = e.clientY-start.y;
      start = null;
      if (Math.abs(dx)>42 && Math.abs(dx)>1.6*Math.abs(dy)) step(dx<0?1:-1);
    };
    dialog.showModal();
    stage.focus({preventScroll:true});
    go(index);
  }
  window.ToneShow = {open};
})();
