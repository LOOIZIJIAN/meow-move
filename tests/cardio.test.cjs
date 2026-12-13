const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/src/main/assets/model.js');
const T = require('../app/src/main/assets/training.js');
const X = require('../app/src/main/assets/edit.js');
const Journal = require('../app/src/main/assets/journal.js');
const Recap = require('../app/src/main/assets/recap.js');
const C = M.Cardio;
const date = '2024-05-06';
const now = new Date(date+'T10:00:00').getTime();
const draft = { type:'run', min:'30', sec:'05', km:'5.125', bpm:'142', kcal:'300', note:' 河边 ' };
const run = C.parse(draft);
function state(){
  const D=M.blank();
  D.catalog.push({id:'press',name:'推举',muscle:'肩',defaultKind:'total'});
  return D;
}
function active(D){
  const s=M.begin(D,['肩'],['press']);
  Object.assign(s.draft,{weight:25,reps:12});
  M.complete(D);
  return s;
}

test('cardio durations and distances use exact integer units, optional fields stay absent',()=>{
  assert.deepEqual(run,{type:'run',seconds:1805,meters:5125,bpm:142,kcal:300,note:'河边'});
  assert.equal(C.parse({...draft,km:'0,001'}).meters,1);
  assert.equal(C.parse({...draft,min:'',sec:'1'}).seconds,1);
  assert.equal(C.parse({...draft,min:'1440',sec:'0'}).seconds,86400);
  const walk=C.parse({...draft,type:'walk',km:'',bpm:'',kcal:''});
  assert.deepEqual([walk.meters,walk.bpm,walk.kcal],[null,null,null]);
  assert.equal(C.metrics(walk),'30 分 5 秒');
  assert.equal(C.rate({type:'bike',meters:14500,seconds:1800}),'29.0 km/h');
  assert.equal(C.rate({type:'swim',meters:1000,seconds:1200}),'2:00 / 100 m');
  assert.equal(C.rate({type:'row',meters:1000,seconds:300}),'2:30 / 500 m');
  assert.equal(C.rate({type:'run',meters:5000,seconds:1800}),'6:00 / km');
});
test('invalid entries, timestamps, duplicate ids and future manual dates are rejected',()=>{
  for(const change of [{type:'toString'},{min:'',sec:''},{min:'-1'},{sec:'60'},{min:'1440'},
    {km:'0'},{km:'0.0001'},{km:'1e2'},{bpm:'1.2'},{bpm:'0'},{kcal:'-10'},{note:'X'.repeat(501)}])
    assert.throws(()=>C.parse({...draft,...change}));
  const D=state();
  for(const bad of ['2024-02-30','2024-05-07','bad'])
    assert.throws(()=>M.saveCardio(D,{date:bad,value:run},now));
  assert.equal(D.sessions.length,0);
  M.saveCardio(D,{date,value:run},now);
  for(const change of [{type:'other-x'},{meters:'5'},{seconds:NaN},{id:null},{kcal:-1},{note:3}]){
    const bad=M.clone(D);
    Object.assign(bad.sessions[0].cardio[0],change);
    assert.throws(()=>M.validate(bad));
  }
  assert.throws(()=>M.validate({...D,cardioTimer:{startedAt:-1}}));
  D.sessions[0].cardio.push(D.sessions[0].cardio[0]);
  assert.throws(()=>M.validate(D));
});
test('standalone sessions affect attendance and rewards, never lifting metrics',()=>{
  const D=state();
  D.preferences.weeklyGoal=1;
  const s=M.saveCardio(D,{date,value:run},now);
  assert.equal(M.timing(s),null);
  assert.equal(M.weekly(D,new Date(now)),1);
  assert.equal(T.reward(D,date),30);
  assert.equal(T.reward(D,date),0);
  assert.deepEqual(M.stats(D),{sessions:1,sets:0,muscles:{}});
  assert.equal(Recap.summary(D,s).records,0);
  assert.throws(()=>Recap.draft(D,s));
  assert.throws(()=>M.removeCardio(D,s,s.cardio[0].id));
  X.editSession(D,s.id,{title:'户外',muscles:[],date:'2024-05-05'},now+1);
  assert.equal(s.date,'2024-05-05');
  M.validate(D);
});
test('multiple segments preserve strength drafts, rest deadlines and one completion',()=>{
  const D=state(),s=active(D);
  const before=M.clone(D);
  M.saveCardio(D,{session:s,value:run});
  M.saveCardio(D,{session:s,value:{...run,type:'walk',meters:null}});
  assert.deepEqual(D.active.draft,before.active.draft);
  assert.deepEqual(D.restTimer,before.restTimer);
  const saved=M.finish(D);
  assert.equal(saved.cardio.length,2);
  assert.equal(M.stats(D).sets,1);
  assert.equal(D.sessions.length,1);
  assert.equal(T.balance(D),10);
  assert.equal(Recap.draft(D,saved).entries.length,1);
  assert.equal(Recap.repeat(D,saved).cardio,undefined);
  M.validate(D);
});
test('a workout without completed lifting sets can finish with cardio only',()=>{
  const D=state(),s=M.begin(D,['肩'],['press']);
  assert.throws(()=>M.finish(D));
  M.saveCardio(D,{session:s,value:run});
  const result=M.finish(D);
  assert.deepEqual([result.muscles,result.exercises,result.title],[[],[],'有氧训练']);
  M.validate(D);
});
test('stopwatch restores after interruption, paused time excluded and never enters history',()=>{
  const D=state(),s=active(D);
  const t={date,type:'run',km:'5',bpm:'',kcal:'',note:'',startedAt:null,elapsedMs:0};
  s.cardioTimer=C.toggle(t,now);
  const restored=M.validate(M.clone(D));
  const paused=C.toggle(restored.active.cardioTimer,now+15400);
  assert.equal(C.elapsed(paused,now+60000),15400);
  assert.equal(C.elapsed(C.toggle(paused,now+60000),now+70100),25500);
  assert.throws(()=>M.finish(restored),/有氧计时/);
  assert.equal(restored.sessions.length,0);
  delete restored.active.cardioTimer;
  const finished=M.finish(restored);
  finished.cardioTimer=paused;
  assert.throws(()=>M.validate(restored));
});
test('JSON merge keeps later edits, segment removals and workout deletion',()=>{
  const D=state(),s=M.saveCardio(D,{date,value:run},now);
  M.saveCardio(D,{session:s,value:run},now+1);
  const original=M.clone(D),id=s.cardio[0].id;
  M.saveCardio(D,{session:s,entryId:id,value:{...run,bpm:155}},now+2);
  M.removeCardio(D,s,s.cardio[1].id,now+3);
  const restored=M.merge(original,M.clone(D)).state;
  assert.deepEqual(restored.sessions[0].cardio,[{...run,bpm:155,id}]);
  assert.deepEqual(M.merge(restored,original).state.sessions,restored.sessions);
  X.removeSession(D,s.id,now+4);
  assert.equal(M.merge(restored,D).state.sessions.length,0);
});
test('trends, history keywords and date-filtered exports handle mixed and missing measurements',()=>{
  const D=state(),s=active(D);
  s.date=date;
  M.saveCardio(D,{session:s,value:{...run,note:'=SUM(2)'}});
  M.saveCardio(D,{session:s,value:{...run,type:'row',meters:null,kcal:null}});
  M.finish(D);
  M.saveCardio(D,{date:'2024-04-01',value:run},now);
  const a=C.summary(D.sessions,date,date);
  assert.deepEqual([a.sessions,a.count,a.seconds,a.meters,a.kcal,a.distances,a.calories],[1,2,3610,5125,300,1,1]);
  assert.equal(a.byType.length,2);
  const u={journalList:true,journalMuscle:'有氧',journalQuery:'划船机'};
  assert.equal(Journal.filter(D.sessions,new Map(),u,M.norm).length,1);
  const csv=M.exportCsv(D,date,date).split('\r\n');
  assert.equal(csv.length,4);
  assert.equal(new Set(csv.map(row=>row.split(',').length)).size,1);
  assert.ok(csv[2].includes("'=SUM(2)"));
  assert.match(csv[2],/"有氧","1805","5.125","142","300"/);
  assert.match(csv[3],/"有氧","1805","","142",""/);
  const md=M.exportMarkdown(D,date,date);
  assert.match(md,/有氧 · 跑步/);
  assert.match(md,/5.125 km/);
  assert.doesNotMatch(md,/2024-04-01/);
});
test('removing the last lifting exercise preserves a mixed workout and its custom title',()=>{
  const D=state(),s=active(D);
  s.title='周末训练';
  M.saveCardio(D,{session:s,value:run});
  const saved=M.finish(D);
  X.removeSessionExercise(D,saved.id,'press');
  assert.deepEqual([saved.title,saved.muscles,saved.exercises],['周末训练',[],[]]);
  assert.equal(saved.cardio[0].seconds,run.seconds);
  assert.throws(()=>M.removeCardio(D,saved,saved.cardio[0].id));
  M.validate(D);
});
