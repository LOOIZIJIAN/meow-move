const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../app/src/main/assets/model.js');
const T=require('../app/src/main/assets/training.js');
const Timer=require('../app/src/main/assets/timer.js');
const Undo=require('../app/src/main/assets/undo.js');
const seed=require('../app/src/main/assets/seed.json');

function start(){
  const D=M.clone(seed);
  M.begin(D,['胸'],[D.catalog[0].id]);
  Object.assign(D.active.draft,{weight:'42.5',reps:'8',note:'专注',rir:2,feeling:'刚好',restSec:120});
  return D;
}
function log(D){
  const previous=Undo.snapshot(D),set=M.complete(D);
  M.validate(D);
  return Undo.track(D,previous,set);
}

test('undo restores exact inputs without rewriting preferences, notifications or history',()=>{
  const D=start(),initial=M.clone(D.active),token=log(D);
  assert.equal(token.exerciseId,initial.currentExerciseId);
  assert.equal(token.setNumber,1);
  assert.equal(D.restTimer.status,'running');
  D.preferences.appearance='dark';
  const notices=D.notifiedGoals=['already-seen'],sessions=D.sessions;
  assert.equal(Undo.canUndo(D,token),true);
  Undo.revert(D,token);
  assert.deepEqual(D.active,initial);
  assert.deepEqual(D.restTimer,seed.restTimer);
  assert.equal(D.preferences.appearance,'dark');
  assert.equal(D.notifiedGoals,notices);
  assert.equal(D.sessions,sessions);
  assert.equal(Undo.canUndo(D,token),false);
  assert.throws(()=>Undo.revert(D,token));
  M.validate(D);
});

test('undoing either side of a superset restores the pending round and selected exercise',()=>{
  const D=M.clone(seed);
  const entries=D.catalog.slice(0,2).map(({id},i)=>({
    exerciseId:id,...T.settings(D,id).prescription,enabled:true,sets:2,group:'A',restSec:i?90:120
  }));
  T.applyTemplate(D,T.saveTemplate(D,{name:'组合',muscles:['胸'],entries}),M);
  D.active.draft.weight=30;
  const initial=M.clone(D.active),first=log(D);
  assert.equal(D.active.currentExerciseId,entries[1].exerciseId);
  assert.equal(D.restTimer.status,'idle');
  Undo.revert(D,first);
  assert.deepEqual(D.active,initial);
  log(D);
  D.active.draft.weight=15;
  const waiting=M.clone(D.active),second=log(D);
  assert.equal(D.active.currentExerciseId,entries[0].exerciseId);
  assert.equal(D.restTimer.durationSec,120);
  Undo.revert(D,second);
  assert.deepEqual(D.active,waiting);
  assert.equal(D.restTimer.status,'idle');
  log(D);
  assert.equal(D.restTimer.durationSec,120);
  M.validate(D);
});

test('invalid, stale or copied handles cannot replace a later workout edit',()=>{
  const D=start(),before=Undo.snapshot(D),one=M.complete(D),token=Undo.track(D,before,one);
  assert.equal(Undo.track(D,before,one),null);
  for(const invalid of [null,{},before,M.clone(token)])assert.equal(Undo.canUndo(D,invalid),false);
  for(const edit of [
    s=>{s.active.draft.weight='20';},s=>{s.active.note='睡眠';},
    s=>{s.active.exercises[0].sets[0].reps++;},s=>M.select(s,s.catalog[1].id),
    s=>M.complete(s),s=>M.finish(s)
  ]){
    const copy=M.clone(D);
    edit(copy);
    const saved=M.clone(copy);
    assert.equal(Undo.canUndo(copy,token),false);
    assert.throws(()=>Undo.revert(copy,token));
    assert.deepEqual(copy,saved);
  }
  const two=M.complete(D);
  assert.equal(Undo.track(D,token,two),null);
  assert.equal(Undo.track(D,Undo.snapshot(D),two),null);
});

test('previous rest retains its deadline and revision, expired timers never replay',()=>{
  const D=start();
  D.restTimer.controlRevision=5;
  log(D);
  const prior=M.clone(D.restTimer),second=log(D);
  assert.equal(second.setNumber,2);
  Undo.revert(D,second);
  assert.deepEqual(D.restTimer,prior);
  assert.equal(D.active.restUntil,prior.endAt);
  D.restTimer.endAt=Date.now()-100;
  D.active.restUntil=D.restTimer.endAt;
  const again=log(D);
  Undo.revert(D,again);
  assert.equal(D.restTimer.status,'idle');
  assert.equal(D.restTimer.controlRevision,5);
  assert.equal(D.active.restUntil,0);
  D.restTimer=Timer.start(D.restTimer,60,Date.now(),'old-workout');
  Undo.revert(D,log(D));
  assert.equal(D.restTimer.status,'idle');
  assert.equal(D.restTimer.sessionId,null);
});

test('independent paused timer, new timers, manual controls and concurrent native saves survive undo',()=>{
  const D=start();
  D.restTimer=Timer.pause(Timer.start(D.restTimer,180));
  const paused=M.clone(D.restTimer);
  D.active.draft.restSec=0;
  Undo.revert(D,log(D));
  assert.deepEqual(D.restTimer,paused);
  assert.equal(D.active.restUntil,0);
  for(const update of [t=>Timer.adjust(t,15),t=>Timer.start(t,30),t=>Timer.reset(t),t=>({...Timer.pause(t),controlRevision:9})]){
    const s=start(),token=log(s);
    s.restTimer=update(s.restTimer);
    s.active.restUntil=s.restTimer.sessionId===s.active.id?s.restTimer.endAt:0;
    const saved=M.clone(s.restTimer);
    Undo.revert(s,token);
    assert.deepEqual(s.restTimer,saved);
    assert.equal(s.active.restUntil,saved.sessionId?saved.endAt:0);
    M.validate(s);
  }
  const s=start(),previous=Undo.snapshot(s),set=M.complete(s);
  s.restTimer={...Timer.reset(s.restTimer),controlRevision:12};
  Undo.revert(s,Undo.track(s,previous,set));
  assert.equal(s.restTimer.controlRevision,12);
});
