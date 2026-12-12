(function(global){
'use strict';
const Timer=typeof module!=='undefined'&&module.exports?require('./timer.js'):global.MeowTimer;
// Keep a single workout checkpoint off the saved document. An opaque handle can
// be discarded by the UI without ever copying the rest of the training log.
const checkpoints=new WeakMap();
function snapshot({active,restTimer}){
  if(!active?.draft)return null;
  const handle={};
  checkpoints.set(handle,{active:JSON.parse(JSON.stringify(active)),timer:{...(restTimer||Timer.blank())}});
  return handle;
}

// restUntil mirrors native state, so a timer update isn't itself a workout edit.
const workout=a=>JSON.stringify({...a,restUntil:0});
function track(D,before,set){
  const prior=checkpoints.get(before);
  if(!prior||prior.after||!set?.id||prior.active.id!==D.active?.id)return null;
  const exerciseId=prior.active.currentExerciseId;
  const entry=D.active.exercises.find(e=>e.exerciseId===exerciseId);
  if(entry?.sets.at(-1)?.id!==set.id)return null;
  // Only accept one append. This also catches a checkpoint taken before a
  // different exercise was edited or another set was saved.
  const entries=D.active.exercises.map(e=>e===entry?{...e,sets:e.sets.slice(0,-1)}:e);
  if(JSON.stringify(entries)!==JSON.stringify(prior.active.exercises))return null;
  const token={exerciseId,setNumber:entry.sets.length};
  checkpoints.delete(before);
  checkpoints.set(token,{...prior,after:workout(D.active),timerAfter:JSON.stringify(D.restTimer)});
  return token;
}

function canUndo(D,token){
  const after=checkpoints.get(token)?.after;
  return Boolean(after&&D.active&&after===workout(D.active));
}
function revert(D,token){
  if(!canUndo(D,token))throw Error('训练内容已变化，请在组记录中修改');
  const {active,timer,timerAfter}=checkpoints.get(token);
  // A native notification action can race the original save itself. Keep it,
  // and keep any timer the user has started or adjusted since then.
  const current=D.restTimer;
  if(JSON.stringify(current)===timerAfter&&(timer.controlRevision||0)===(current.controlRevision||0)){
    const prior=Timer.settle({...timer,controlRevision:current.controlRevision||0});
    const stale=prior.status==='done'||(prior.sessionId!=null&&prior.sessionId!==active.id);
    D.restTimer=stale?Timer.reset(prior):prior;
  }
  D.active={...active,restUntil:D.restTimer.sessionId===active.id?D.restTimer.endAt:0};
}

const api={snapshot,track,canUndo,revert};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else global.MeowUndo=api;
})(typeof window!=='undefined'?window:globalThis);
