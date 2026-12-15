import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseCollection, updateQuestion} from '../app/core/model.mjs';
import {createStore} from '../app/core/storage.mjs';
import {createSession, currentEntry} from '../app/core/session.mjs';

function tabs() {
  const data = new Map();
  const storage = {getItem:key => data.get(key) ?? null,setItem:(key,value) => data.set(key,value)};
  const first = createStore(storage);
  first.save(parseCollection({format:'study-room-backup',version:1,decks:[{
    id:'deck',name:'Deck',type:'flashcard',questions:[{id:'q',prompt:'Original',answer:'Answer'}]
  }]}));
  return {first,second:createStore(storage),storage};
}
const change = update => state => updateQuestion(state,'deck','q',update);
const question = store => store.state.decks[0].questions[0];

test('study saves preserve another tab’s edits even before a storage event arrives',() => {
  const {first,second,storage} = tabs();
  second.save(change(q => ({...q,prompt:'Edited in another tab',answer:'Revised answer'})));
  assert.equal(first.save(change(q => ({...q,bookmarked:true}))),true);
  assert.equal(first.save(change(q => ({...q,difficulty:'hard'}))),true);
  assert.equal(first.save(change(q => ({...q,progress:{attempts:q.progress.attempts+1,correct:q.progress.correct}}))),true);
  assert.equal(first.pending,false);
  assert.equal(first.warning,'');
  assert.deepEqual(question(createStore(storage)),{
    id:'q',prompt:'Edited in another tab',answer:'Revised answer',bookmarked:true,
    difficulty:'hard',progress:{attempts:1,correct:0}
  });
});

test('reloading the store during study keeps the session position, draft, and revealed side',() => {
  const {first,second} = tabs();
  const deck = first.state.decks[0];
  const session = createSession(deck,deck.questions,'all');
  Object.assign(currentEntry(session),{draft:{0:'In progress'},revealed:true,showPrompt:true});
  const snapshot = structuredClone(session);
  second.save(change(q => ({...q,prompt:'Edited elsewhere'})));
  assert.equal(first.reload(),true);
  first.save(change(q => ({...q,difficulty:'easy'})));
  assert.deepEqual(session,snapshot);
  assert.equal(question(first).prompt,'Edited elsewhere');
  assert.equal(question(first).difficulty,'easy');
});

test('alternating study saves retain both tabs’ attempts and bookmarks',() => {
  const {first,second,storage} = tabs();
  const attempt = change(q => ({...q,progress:{attempts:q.progress.attempts+1,correct:0}}));
  first.save(attempt);
  second.save(attempt);
  first.save(change(q => ({...q,bookmarked:true})));
  second.save(change(q => ({...q,difficulty:'medium'})));
  const saved = question(createStore(storage));
  assert.equal(saved.progress.attempts,2);
  assert.equal(saved.bookmarked,true);
  assert.equal(saved.difficulty,'medium');
  assert.equal(first.warning,'');
  assert.equal(second.warning,'');
});

test('study updates do not restore questions deleted in another tab',() => {
  const {first,second,storage} = tabs();
  second.save({...second.state,decks:[{...second.state.decks[0],questions:[]}]});
  assert.equal(first.save(change(q => ({...q,bookmarked:true}))),true);
  assert.deepEqual(createStore(storage).state.decks[0].questions,[]);
});

test('whole-collection edits still protect against overwriting another tab',() => {
  const {first,second,storage} = tabs();
  const stale = {...first.state,activeDeckId:null};
  second.save(change(q => ({...q,prompt:'Keep this edit'})));
  assert.equal(first.save(stale),false);
  assert.equal(first.pending,true);
  assert.match(first.warning,/Another tab/);
  assert.equal(question(createStore(storage)).prompt,'Keep this edit');
  assert.equal(first.reload(),false);
});
