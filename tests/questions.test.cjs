'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Questions = require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/questions.js');
const Evidence = require('../plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/studio/evidence.js');

// Small DOM stand-in for keyboard, state and event tests without a browser dependency.
class Element extends EventTarget {
  constructor(doc) {
    super();
    this.ownerDocument = doc;
    this.children = [];
    this.value = '';
    this.attrs = {};
  }
  replaceChildren(...elements) { this.children = elements; }
  append(...elements) { this.children.push(...elements); }
  setAttribute(key,value) { this.attrs[key] = value; }
  focus() { this.ownerDocument.activeElement = this; }
  click() { if (!this.disabled) this.onclick(); }
  descendants() { return this.children.flatMap(c => [c,...c.descendants()]); }
}
function setup(run = () => []) {
  const doc = {createElement:() => new Element(doc)};
  const root = new Element(doc), input = new Element(doc), search = new Element(doc);
  search.textContent = 'Find passages';
  const all = cls => root.descendants().filter(child => child.className === 'question-'+cls);
  const view = {input,search,doc,all,allow:true,edits:0,switches:0,calls:[]};
  view.manager = Questions.create({root,input,search,
    run(text,selected) {
      assert.equal(input.value,text);
      view.calls.push([text,selected]);
      return run(text,selected);
    },
    confirmSwitch() { view.switches++; return view.allow; }
  });
  search.onclick = view.manager.submit;
  input.addEventListener('input',() => view.edits++);
  view.add = text => {
    all('add')[0].click();
    const field = all('field').at(-1);
    assert.equal(doc.activeElement,field);
    field.value = text;
    field.oninput();
    return field;
  };
  return view;
}

test('one question sends no background search, blank extras and duplicates collapse',() => {
  const v = setup();
  assert.equal(v.calls.length,0);
  assert.equal(v.search.textContent,'Find passages');
  v.input.value = '  April revenue  ';
  v.add('April revenue');
  const blank = v.add(' ');
  blank.onkeydown({key:'Enter',isComposing:true});
  assert.equal(v.calls.length,0);
  blank.onkeydown({key:'Enter',preventDefault() {}});
  assert.deepEqual(v.calls,[['April revenue',true]]);
  assert.equal(v.all('choice').length,0);
  assert.equal(v.search.textContent,'Find passages');
});

test('a batch selects one question, displays counts safely and confirms switching',() => {
  const v = setup(q => q==='第一題' ? [1] : []);
  v.input.value = '第一題';
  const other = '<b>Second</b>';
  v.add(other);
  assert.equal(v.edits,2);
  assert.equal(v.search.textContent,'Search all');
  v.search.click();
  assert.deepEqual(v.calls,[[other,false],['第一題',true]]);
  const [a,b] = v.all('choice');
  assert.equal(a.children[1].textContent,'1 match');
  assert.equal(b.children[0].textContent,other);
  assert.equal(b.children[1].textContent,'0 matches');
  v.allow = false;
  b.click();
  assert.equal(v.input.value,'第一題');
  assert.equal(v.calls.length,2);
  assert.equal(a.attrs['aria-pressed'],'true');
  v.allow = true;
  b.click();
  b.click();
  assert.equal(v.switches,2);
  assert.equal(v.manager.active(),other);
  assert.equal(a.attrs['aria-pressed'],'false');
  assert.equal(b.attrs['aria-pressed'],'true');
  assert.deepEqual(v.calls.at(-1),[other,true]);
  v.manager.invalidate();
  assert.equal(v.all('choice').length,0);
  assert.equal(v.all('field')[0].value,'第一題');
  assert.equal(v.manager.active(),other);
});

test('editing the active question and resetting never restore a previous question',() => {
  const v = setup();
  v.input.value = 'First';
  v.add('Second');
  v.add('Third');
  v.manager.submit();
  v.all('choice')[1].click();
  v.input.value = 'Edited';
  v.input.dispatchEvent(new Event('input'));
  assert.deepEqual(v.all('field').map(f => f.value),['First','Third']);
  assert.equal(v.all('choice').length,0);
  const edits = v.edits;
  v.all('remove')[0].click();
  assert.equal(v.edits,edits+1);
  assert.deepEqual(v.all('field').map(f => f.value),['Third']);
  v.manager.submit();
  v.input.value = '';
  v.manager.reset();
  assert.equal(v.all('choice').length+v.all('field').length,0);
  assert.equal(v.manager.active(),'');
  assert.equal(v.search.textContent,'Find passages');
});

test('up to ten questions, one active search and no calls while unavailable',() => {
  const v = setup();
  v.input.value = '0';
  for (let n=1;n<10;n++) assert.equal(v.add(String(n)).maxLength,500);
  assert.equal(v.all('add')[0].disabled,true);
  v.search.disabled = true;
  v.manager.submit();
  assert.equal(v.calls.length,0);
  v.search.disabled = false;
  v.manager.submit();
  assert.equal(v.calls.length,10);
  assert.equal(v.calls.filter(([,selected]) => selected).length,1);
  v.all('edit')[0].click();
  assert.equal(v.all('field').length,9);
  assert.equal(v.doc.activeElement,v.input);
});

test('a failed count restores the initial query and preserves the question list',() => {
  const v = setup(() => { throw new Error('Invalid input'); });
  v.input.value = 'First';
  v.add('Second');
  assert.throws(v.manager.submit,/Invalid input/);
  assert.equal(v.manager.active(),'First');
  assert.equal(v.all('field')[0].value,'Second');
  assert.equal(v.all('choice').length,0);
});

test('the real evidence engine only permits a request for the visible question',() => {
  const db = Evidence.create();
  db.add('Test','The report shows 41 visitors attended the fair in June.\n\nLast month 12 of 60 booked places went unused.');
  const first = 'How many visitors attended the fair in June?', second = 'How many places?';
  let hits;
  const v = setup(q => (hits = db.search(q)));
  const slide = {id:'test',title:'Test',body:''};
  v.input.value = first;
  v.add(second);
  v.manager.submit();
  const ids = hits.map(h => h.id);
  assert.match(db.request(slide,first,ids),/41 visitors/);
  v.all('choice')[1].click();
  assert.throws(() => db.request(slide,first,ids),/search results/);
  v.manager.submit();
  assert.equal(v.manager.active(),second);
  assert.match(db.request(slide,second,hits.map(h => h.id)),/12 of 60/);
});
