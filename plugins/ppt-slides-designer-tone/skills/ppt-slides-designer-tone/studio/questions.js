/* The active query stays in the slide's original field. Only counts survive a switch. */
(() => {
  'use strict';
  const limit = 10;
  function create({root,input,search,run,confirmSwitch}) {
    const singleLabel = search.textContent;
    let fields = [], results = [], selected = 0;
    function make(tag,cls,text = '') {
      const el = root.ownerDocument.createElement(tag);
      el.className = cls;
      el.textContent = text;
      if (tag === 'button') el.type = 'button';
      return el;
    }
    const active = () => input.value.trim();
    const changed = () => input.dispatchEvent(new Event('input',{bubbles:true}));
    const actions = make('div','question-actions');
    const add = make('button','question-add','+ Add question');
    const edit = make('button','question-edit','Edit questions');
    actions.append(add,edit);

    function showActions(total) {
      search.textContent = total > 1 ? 'Search all' : singleLabel;
      add.disabled = total >= limit;
      edit.hidden = !results.length;
      root.append(actions);
    }
    function editRows(values) {
      root.replaceChildren();
      results = [];
      fields = values.map((value,i) => {
        const row = make('div','question-row');
        const field = make('input','question-field');
        field.type = 'search';
        field.maxLength = 500;
        field.autocomplete = 'off';
        field.spellcheck = false;
        field.placeholder = 'Another question';
        field.setAttribute('aria-label','Question '+(i+2));
        field.value = value;
        field.oninput = changed;
        field.onkeydown = e => {
          if (e.key === 'Enter' && !e.isComposing && !search.disabled) {
            e.preventDefault();
            search.click();
          }
        };
        const remove = make('button','question-remove','×');
        remove.setAttribute('aria-label','Remove question '+(i+2));
        remove.onclick = () => {
          editRows(fields.filter(f => f !== field).map(f => f.value));
          changed();
          (fields[i] || fields[i-1] || input).focus();
        };
        row.append(field,remove);
        root.append(row);
        return field;
      });
      showActions(fields.length+1);
    }
    // When editing a selected question keep all the other questions, not their old counts.
    function others() {
      return results.length ? results.filter((_,i) => i !== selected).map(r => r.text) :
        fields.map(f => f.value);
    }
    function invalidate() {
      if (results.length) editRows(others());
    }
    input.addEventListener('input',invalidate);
    add.onclick = () => {
      if (add.disabled) return;
      editRows([...others(),'']);
      changed();
      fields.at(-1).focus();
    };
    edit.onclick = () => {
      invalidate();
      input.focus();
    };

    function showResults() {
      fields = [];
      const group = make('div','question-results');
      group.setAttribute('role','group');
      group.setAttribute('aria-label','Choose a question to see matching passages');
      root.replaceChildren(group);
      const choices = results.map(({text,count},i) => {
        const button = make('button','question-choice');
        button.setAttribute('aria-pressed',String(selected === i));
        button.append(make('span','',text),make('small','',count+(count===1?' match':' matches')));
        button.onclick = () => {
          if (selected === i || !confirmSwitch()) return;
          input.value = text;
          selected = i;
          choices.forEach((choice,n) => choice.setAttribute('aria-pressed',String(selected === n)));
          run(text,true);
        };
        group.append(button);
        return button;
      });
      showActions(results.length);
      choices[selected].focus({preventScroll:true});
    }
    function submit() {
      if (search.disabled) return;
      const keys = Array.from(new Set([active(),...others().map(q => q.trim())].filter(Boolean)));
      // Empty queries still use the parent's regular empty-field guidance.
      if (keys.length <= 1) {
        input.value = keys[0] || '';
        editRows([]);
        return run(active(),true);
      }
      const current = keys[0];
      const rows = keys.map(text => ({text}));
      // Only the final search owns the visible matches and can be used for review.
      try {
        for (const row of rows.slice(1)) {
          input.value = row.text;
          row.count = run(row.text,false).length;
        }
      } finally {
        input.value = current;
      }
      const matches = run(current,true);
      rows[0].count = matches.length;
      selected = 0;
      results = rows;
      showResults();
      return matches;
    }
    const reset = () => editRows([]);
    reset();
    function advance() {
      const remaining = others().map(q => q.trim()).filter(Boolean);
      input.value = remaining.shift() || '';
      editRows(remaining);
      return !!input.value;
    }
    return {submit,active,reset,invalidate,advance,others,restore:editRows};
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = {create};
  else window.ToneQuestions = {create};
})();
