import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseCollection, readImport, updateQuestion} from '../app/core/model.mjs';
import {createStore} from '../app/core/storage.mjs';
import {filterQuestions, difficultyCounts} from '../app/core/difficulty.mjs';
import {searchQuestions} from '../app/core/search.mjs';
import {bookmarkButton, filters, questionRow} from '../app/ui/components.mjs';

const collection = () => parseCollection({format:'study-room-backup',version:1,decks:[
  {id:'flash',name:'Flash',type:'flashcard',questions:[{id:'q',prompt:'Hello',answer:'Hallo'}]},
  {id:'choice',name:'Choice',type:'multiple-choice',questions:[{id:'q',prompt:'Hello',options:['Hallo','Dag'],correctAnswer:0}]},
  {id:'text',name:'Text',type:'text',questions:[{id:'q',prompt:'Hello',answers:['Hallo']}]}
]});

test('bookmarks survive saving, reloading, editing, and backup import for every study type',() => {
  const data = new Map();
  const storage = {getItem:key => data.get(key) ?? null,setItem:(key,value) => data.set(key,value)};
  let store = createStore(storage);
  store.save(collection());
  for (const deck of store.state.decks) {
    assert.equal(deck.questions[0].bookmarked,false);
    assert.equal(store.save(updateQuestion(store.state,deck.id,'q',q => ({...q,bookmarked:true}))),true);
  }
  store = createStore(storage);
  for (const deck of store.state.decks) {
    assert.equal(deck.questions[0].bookmarked,true);
    store.save(updateQuestion(store.state,deck.id,'q',q => ({...q,prompt:'Edited',difficulty:'hard',progress:{attempts:1,correct:1}})));
  }
  const imported = readImport(JSON.stringify(store.state)).collection;
  for (const deck of imported.decks) {
    assert.equal(deck.questions[0].bookmarked,true);
    assert.equal(deck.questions[0].prompt,'Edited');
    assert.deepEqual(deck.questions[0].progress,{attempts:1,correct:1});
  }
  store.save(updateQuestion(store.state,'flash','q',q => ({...q,bookmarked:false})));
  assert.equal(createStore(storage).state.decks[0].questions[0].bookmarked,false);
  assert.equal(store.state.decks[1].questions[0].bookmarked,true);
});

test('rejects invalid bookmark values while keeping older decks compatible',() => {
  for (const bookmarked of ['false',1,null]) {
    const raw = collection();
    raw.decks[0].questions[0].bookmarked = bookmarked;
    assert.throws(() => parseCollection(raw),/bookmarked/);
  }
});

test('bookmark filtering includes every difficulty and works with search',() => {
  const questions = [
    {prompt:'First',answer:'A',difficulty:'hard',bookmarked:true},
    {prompt:'Second',answer:'B',difficulty:'easy',bookmarked:true},
    {prompt:'Third',answer:'C',difficulty:'hard',bookmarked:false}
  ];
  assert.deepEqual(filterQuestions(questions,'bookmarked'),questions.slice(0,2));
  assert.equal(difficultyCounts(questions).bookmarked,2);
  assert.equal(difficultyCounts(questions).all,3);
  assert.deepEqual(searchQuestions({type:'flashcard'},filterQuestions(questions,'bookmarked'),'Second'),[questions[1]]);
});

class Element {
  children = [];
  attributes = {};
  listeners = {};
  append(...children) { this.children.push(...children); }
  setAttribute(name,value) { this.attributes[name] = value; }
  addEventListener(name,listener) { this.listeners[name] = listener; }
  click() { this.listeners.click(); }
}

test('bookmark controls toggle accessibly, appear in question rows, and expose a counted filter',() => {
  const previous = globalThis.document;
  globalThis.document = {createElement:() => new Element(),createElementNS:() => new Element()};
  try {
    const values = [];
    const question = collection().decks[0].questions[0];
    const control = bookmarkButton(question,value => values.push(value));
    assert.equal(control.attributes['aria-pressed'],'false');
    control.click();
    assert.equal(control.attributes['aria-pressed'],'true');
    assert.equal(control.attributes['aria-label'],'Remove bookmark');
    control.click();
    assert.equal(control.attributes['aria-pressed'],'false');
    assert.deepEqual(values,[true,false]);
    const rejected = bookmarkButton(question,() => false);
    rejected.click();
    assert.equal(rejected.attributes['aria-pressed'],'false');
    const marked = {...question,bookmarked:true};
    const row = questionRow({type:'flashcard'},marked,{edit() {},remove() {},rate() {},bookmark:value => values.push(value)});
    const rowControl = row.children[0].children[1];
    assert.equal(rowControl.attributes['aria-pressed'],'true');
    rowControl.click();
    assert.equal(values.at(-1),false);
    const chips = filters([marked],'bookmarked',value => values.push(value));
    const chip = chips.at(-1);
    assert.equal(chip.textContent,'Bookmarked 1');
    assert.equal(chip.attributes['aria-pressed'],'true');
    chip.click();
    assert.equal(values.at(-1),'bookmarked');
  } finally {
    globalThis.document = previous;
  }
});
