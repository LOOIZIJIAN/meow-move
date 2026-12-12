const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../app/src/main/assets/model.js'),T=require('../app/src/main/assets/training.js');
const R=require('../app/src/main/assets/recap.js'),seed=require('../app/src/main/assets/seed.json');
const start=new Date(2026,10,4,12,0),day=M.day(start);
const eid=seed.catalog[0].id,second=seed.catalog[1].id;
const set=(weight,reps=10,extra={})=>({kind:'total',variant:'',unit:'kg',type:'working',weight,reps,...extra});
function session(id,sets,date=day,minute=0){
  const startedAt=+new Date(date+'T10:00:00')+minute*60000;
  return {id,title:'练胸',muscles:['胸'],date,startedAt,endedAt:startedAt+1800000,
    exercises:[{exerciseId:eid,sets}]};
}
function fixture(...sessions){
  const D=M.clone(seed);
  D.sessions=sessions;
  return M.validate(D);
}

test('weekly progress uses the local week and counts sessions, never uncommitted sets',()=>{
  const s=session('saved',[set(40),set(20,12,{type:'warmup'}),set(15,10,{type:'drop'})]);
  const D=fixture(session('monday',[set(20)],'2026-11-02'),s,session('sunday',[set(10)],'2026-11-01'),
    session('future',[set(500)],'2026-11-05'));
  M.begin(D,['胸'],[eid]);
  const status=R.summary(D,s,start);
  assert.equal(status.timing.minutes,30);
  assert.deepEqual(status.weekly,{done:2,goal:D.preferences.weeklyGoal});
  assert.equal(R.summary(D,D.sessions[2],start).weekly,null);
  assert.equal(status.sets,3);
  assert.equal(status.working,1);
  assert.equal(status.count,1);
});

test('the last comparison and record baseline differ, order of storage is irrelevant',()=>{
  const s=session('selected',[set(45,8),set(40,13),set(120,30,{type:'warmup'}),set(200,40,{type:'drop'})],day,60);
  const D=fixture(session('later',[set(100,100)],day,90),s,session('last',[set(40,11)]),
    session('peak',[set(50,12)],'2026-11-01'),session('future',[set(80,18)],'2026-11-05'));
  const {comparisons:[r],records}=R.summary(D,s,start);
  assert.equal(r.previous.weight,40);
  assert.equal(r.weight,45);
  assert.equal(r.bestWeight,50);
  assert.equal(r.weightRecord,false);
  assert.equal(r.repsRecord,true);
  assert.equal(r.reps,13);
  assert.equal(records,1);
  assert.equal(R.summary(D,D.sessions[4],start).records,0);
});

test('grip, load type, exercise, complex sets and unknown units stay separate',()=>{
  const s=session('current',[set(40),set(60,12)]);
  const old=session('past',[set(200,15,{kind:'side'}),set(999,100,{variant:'反手'}),
    set(90,20,{unit:null}),set(100,50,{complex:true}),set(60,14,{type:'drop'}),set(20,12,{type:'warmup'})],
    '2026-11-03');
  old.exercises.push({exerciseId:second,sets:[set(40,8)]});
  const D=fixture(old,s);
  assert.deepEqual(R.summary(D,s,start).comparisons,[]);
  old.exercises[0].sets.push(set(35,9,{type:undefined}));
  const status=R.summary(D,s,start);
  assert.equal(status.comparisons.length,1);
  assert.equal(status.records,2);
  assert.equal(status.comparisons[0].previous.weight,35);
  old.exercises[0].sets.push(set(60,12));
  assert.equal(R.summary(D,s,start).records,0);
});

test('imported notes provide wall times when available, no assumed same-day order',()=>{
  const D=fixture();
  M.addNote(D,'练胸 4/11/2026 1930-2015\n俯卧撑\n1. 自重*20\n俯卧撑\n2. 自重*22');
  M.addNote(D,'练胸 4/11/2026\n俯卧撑\n1. 自重*25');
  const s=D.sessions[0];
  assert.equal(R.summary(D,s,start).records,0);
  assert.equal(R.summary(D,D.sessions[1],start).timing,null);
  M.addNote(D,'练胸 4/11/2026 1530-1615\n俯卧撑\n1. 自重*15');
  const status=R.summary(D,s,start);
  assert.equal(status.records,1);
  assert.equal(status.count,1);
  assert.equal(status.timing.minutes,45);
  assert.equal(status.comparisons[0].weight,null);
  assert.equal(status.comparisons[0].reps,22);
  assert.equal(status.working,0);
  assert.equal(status.untyped,2);
  assert.equal(R.draft(D,s).entries.length,1);
});

test('template draft uses actual working reps and rest, keeps valid supersets and is independent',()=>{
  const s=session('selected',[set(15,20,{type:'warmup'}),set(30,9,{restSec:90}),set(35,7,{restSec:0,superGroup:'A',variant:'正手'})]);
  const D=fixture(s);
  assert.equal(R.draft(D,s).entries[0].group,'');
  s.exercises.push({exerciseId:second,sets:[set(20,12,{superGroup:'A',kind:'side'})]});
  const before=M.clone(D),t=R.draft(D,s);
  assert.deepEqual(t.entries.map(e=>e.exerciseId),[eid,second]);
  assert.equal(t.entries[0].sets,2);
  assert.equal(t.entries[0].minReps,7);
  assert.equal(t.entries[0].maxReps,9);
  assert.equal(t.entries[0].variant,'正手');
  assert.equal(t.entries[0].restSec,0);
  assert.ok(t.entries.every(e=>e.group==='A'));
  assert.equal(t.entries[1].kind,'side');
  t.muscles.push('肩');
  assert.deepEqual(D,before);
  T.saveTemplate(D,t);
  M.validate(D);
});

test('template conversion handles incompatible imported notes without making up working sets',()=>{
  const s=session('legacy',[set(10,24,{type:undefined,unit:null,restSec:6000}),set(5,18,{type:'drop'})]);
  const D=fixture(s);
  const baseline=T.settings(D,eid).prescription;
  const item=R.draft(D,s).entries[0];
  assert.equal(item.sets,baseline.sets);
  assert.equal(item.minReps,baseline.minReps);
  assert.equal(item.maxReps,baseline.maxReps);
  assert.equal(item.restSec,150);
  assert.equal(item.weight,undefined);
  T.saveTemplate(D,R.draft(D,s));
  M.validate(D);
});

test('reusing actions starts a clean session, guards existing work, and never copies unknown units',()=>{
  const s=session('selected',[set(40,8,{unit:null,rir:2,note:'旧备注'})]);
  s.exercises.push({exerciseId:second,sets:[set(25)]});
  s.muscles=[];
  const D=fixture(s),original=M.clone(s);
  const a=R.repeat(D,s);
  assert.deepEqual(a.muscles,['胸']);
  assert.deepEqual(a.exercises.map(e=>e.exerciseId),[eid,second]);
  assert.ok(a.exercises.every(e=>!e.sets.length));
  assert.equal(a.draft.weight,'');
  assert.equal(a.draft.rir,null);
  assert.equal(a.draft.note,'');
  assert.throws(()=>R.repeat(D,s));
  assert.equal(a,D.active);
  assert.deepEqual(s,original);
  M.validate(D);
});

test('recap markup escapes user labels, guards blank histories and hides repeat while active',()=>{
  const s=session('saved',[set(30,9,{variant:'<握法>'})],'2000-01-02');
  const D=fixture(session('older',[set(25,8,{variant:'<握法>'})],'2000-01-01'),s);
  const view=()=>R.view({D,s,E:v=>String(v).replaceAll('<','&lt;'),I:()=>'',S:()=>'',
    cat:()=>({name:'<动作>'}),justFinished:true});
  assert.match(view(),/训练已保存/);
  assert.match(view(),/&lt;握法>/);
  assert.match(view(),/&lt;动作>/);
  assert.match(view(),/recapRepeat/);
  assert.doesNotMatch(view(),/<握法>|<动作>/);
  M.begin(D,['胸']);
  assert.doesNotMatch(view(),/recapRepeat/);
  s.exercises=[];
  assert.doesNotMatch(view(),/recapTemplate/);
  assert.throws(()=>R.draft(D,s));
});
