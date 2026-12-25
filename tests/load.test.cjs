const assert=require('node:assert/strict');
const test=require('node:test');
const M=require('../app/src/main/assets/model.js');
const T=require('../app/src/main/assets/training.js');
const R=require('../app/src/main/assets/recap.js');
const P=require('../app/src/main/assets/plan.js');
const X=require('../app/src/main/assets/edit.js');
const G=require('../app/src/main/assets/goals.js');
const L=require('../app/src/main/assets/load.js');
const seed=require('../app/src/main/assets/seed.json');
const dip=seed.catalog.find(e=>e.name==='双杠臂屈伸').id;
const state=()=>M.clone(seed);
const set=(weight,reps,kind='assisted',extra={})=>({weight,reps,kind,unit:kind==='body'?null:'kg',
  type:'working',variant:'',restSec:90,complex:false,...extra});
const body=(n,extra={})=>set(null,n,'body',extra);
function add(D,date,sets){
  const s={date,id:date,title:'测试',muscles:['三头'],exercises:[{exerciseId:dip,sets}]};
  D.sessions.push(s);
  return s;
}
function rule(D,kind){
  return {...T.settings(D,dip).prescription,enabled:true,sets:2,minReps:6,maxReps:8,increment:2.5,kind};
}
test('new loads, bodyweight and ordinary weights cannot leak into each other on switches or save',()=>{
  const D=state(),a=M.begin(D,['三头'],[dip]);
  assert.equal(a.draft.kind,'body');
  M.changeKind(D,'assisted');
  a.draft.reps=8;
  for (const weight of ['',0,'-1',5001,'xx',null]){
    a.draft.weight=weight;
    assert.throws(()=>M.complete(D));
  }
  a.draft.weight='20.5';
  const saved=M.complete(D);
  assert.deepEqual([saved.kind,saved.weight,saved.unit],['assisted',20.5,'kg']);
  assert.equal(a.draft.weight,20.5);
  M.changeKind(D,'weighted');
  assert.equal(a.draft.weight,'');
  a.draft.weight=5;
  M.complete(D);
  M.changeKind(D,'assisted');
  assert.equal(a.draft.weight,20.5);
  M.changeKind(D,'body');
  assert.equal(M.complete(D).weight,null);
  assert.equal(a.draft.weight,'');
  M.validate(D);
  const s=M.finish(D);
  assert.deepEqual(s.exercises[0].sets.map(x=>x.kind),['assisted','weighted','body']);
  const copy=M.merge(state(),M.clone(D)).state;
  assert.deepEqual(copy.sessions,D.sessions);
  for(const bad of [{unit:null},{weight:0},{weight:-12},{weight:'9'},{kind:'assistX'}]){
    const broken=M.clone(D);
    Object.assign(broken.sessions[0].exercises[0].sets[0],bad);
    assert.throws(()=>M.validate(broken));
  }
});
test('exercise defaults and templates work after unassisted history, no old set is changed',()=>{
  const D=state(),s=add(D,'2001-02-01',[body(8)]);
  X.editExercise(D,dip,{defaultKind:'assisted'});
  const draft=M.draft(D,dip);
  assert.equal(draft.kind,'assisted');
  assert.equal(draft.weight,'');
  assert.equal(s.exercises[0].sets[0].kind,'body');
  const plan=T.saveTemplate(D,{name:'双杠',muscles:['三头'],entries:[{...rule(D,'weighted'),exerciseId:dip,restSec:120,group:''}]});
  T.applyTemplate(D,plan,M);
  assert.equal(D.active.draft.kind,'weighted');
  assert.equal(D.active.draft.weight,'');
  M.validate(D);
});
test('assistance best is the minimum while reps and RIR require identical assistance',()=>{
  const D=state();
  add(D,'2001-01-01',[set(25,8),set(30,17),body(15),set(40,12,'weighted')]);
  add(D,'2001-01-02',[set(20,6),set(25,10,'assisted',{rir:2}),set(10,20,'assisted',{type:'warmup'}),set(5,10,'assisted',{type:'drop'})]);
  const a=T.analysis(D,dip,'assisted','','2001-01-02',25);
  assert.equal(a.bestWeight.set.weight,20);
  assert.equal(a.bestReps.set.reps,10);
  assert.equal(a.rir[0].rir,2);
  assert.deepEqual(a.volumes,[]);
  assert.deepEqual(M.series(D,dip,'assisted').map(p=>p.value),[25,20]);
  assert.deepEqual(M.series(D,dip,'assisted').map(p=>p.reps),[8,6]);
  assert.deepEqual(M.series(D,dip,'assisted','','reps',25).map(p=>p.value),[8,10]);
  assert.deepEqual(M.series(D,dip,'weighted').map(p=>p.value),[40]);
  assert.equal(T.analysis(D,dip,'weighted').volumes[0].value,480);
});
test('recap and personal records agree for more assistance, less assistance and same-setting rep records',()=>{
  const D=state();
  D.preferences.weeklyGoal=7;
  add(D,'2000-01-01',[set(20,8)]);
  const easier=add(D,'2000-01-02',[set(30,15)]);
  const harder=add(D,'2000-01-03',[set(15,6)]);
  const more=add(D,'2000-01-04',[set(20,9)]);
  assert.equal(R.summary(D,easier).records,0);
  assert.equal(R.summary(D,harder).comparisons[0].weightRecord,true);
  const report=R.summary(D,more);
  assert.equal(report.records,1);
  assert.equal(report.comparisons[0].sameLoad[0].previous,8);
  const r=L.update({},set(20,8));
  assert.equal(L.improvement(r,set(30,15)),null);
  assert.deepEqual(L.improvement(r,set(15,6)),{weight:true,gain:5});
  assert.deepEqual(L.improvement(r,set(20,9)),{weight:false,gain:1});
  const records=D.sessions.filter((s,i)=>T.personalRecord({...D,sessions:D.sessions.slice(0,i),active:s},dip,s.exercises[0].sets[0]));
  assert.deepEqual(records.map(s=>s.date),[harder.date,more.date]);
});
test('assisted milestones descend and require sufficient reps at or below the chosen cap',()=>{
  const D=state();
  add(D,'2001-01-01',[set(30,8),body(12)]);
  add(D,'2001-01-06',[set(25,8),set(20,8),set(5,3),set(2,15,'assisted',{type:'warmup'}),set(10,8,'weighted')]);
  const g=G.upsert(D,{title:'减少辅助',muscle:'三头',exerciseIds:[dip],kind:'assisted',variant:'',note:'',
    targetWeight:10,targetReps:8,startDate:'2001-01-01',deadline:'2001-01-11'});
  const p=G.progress(D,g,'2001-01-06');
  assert.deepEqual([p.best.weight,p.gap,p.gain,p.percent,p.expected,p.attained],[20,10,10,50,20,null]);
  assert.deepEqual(p.points.map(x=>x.value),[30,20]);
  assert.deepEqual(p.milestones.map(x=>x.weight),[25,20,15,10]);
  assert.deepEqual(p.milestones.map(x=>!!x.reached),[true,true,false,false]);
  add(D,'2001-01-07',[set(8,9)]);
  assert.equal(G.progress(D,g).attained.weight,8);
  assert.equal(G.progress(D,g).percent,100);
  assert.match(G.markdown(D),/辅助不超过 10 kg/);
  const weighted=G.upsert(D,{...g,id:'weighted',kind:'weighted',targetWeight:15});
  assert.equal(G.progress(D,weighted).attained,null);
  assert.equal(G.progress(D,weighted).best.weight,10);
  const other=G.progress(D,{...g,kind:'total'});
  assert.equal(other.best,null);
  assert.deepEqual(other.otherKinds.sort(),['assisted','weighted']);
  M.validate(D);
});
test('only matching body sets are eligible for an explicit correction',()=>{
  const D=state(),s=add(D,'2001-01-01',[body(12),body(10,{note:'保留',rir:3}),body(6,{type:'warmup'}),
    body(7,{variant:'其他'}),body(5,{complex:true}),set(20,8)]);
  const e=s.exercises[0];
  assert.equal(M.bodyPeers(e,0).length,1);
  assert.throws(()=>M.correctPeers(e,0,'assisted',0,123));
  M.correctPeers(e,0,'assisted',22.5,123);
  assert.deepEqual(e.sets.map(x=>x.weight),[null,22.5,null,null,null,20]);
  assert.deepEqual([e.sets[1].note,e.sets[1].reps,e.sets[1].rir,e.sets[1].editedAt],['保留',10,3,123]);
  assert.match(M.exportCsv(D),/器械辅助/);
  assert.match(M.exportMarkdown(D),/辅助 22.5 kg × 10/);
  M.validate(D);
});
test('progression reduces the counterweight down to bodyweight, increases added load',()=>{
  for(const [kind,weight,result] of [['assisted',20,17.5],['assisted',2,0],['weighted',5,7.5]]){
    const D=state();
    T.configure(D,dip,{prescription:rule(D,kind)});
    add(D,'2001-01-02',[set(weight,8,kind),set(weight,8,kind)]);
    assert.equal(T.suggestion(D,dip).weight,result);
  }
});
test('explicit note markers, AI prescriptions and completion distinguish added weight from assistance',()=>{
  const D=state();
  assert.equal(M.parseSet('辅助 15kg*10').kind,'assisted');
  assert.equal(M.parseSet('额外负重 +5kg*8').kind,'weighted');
  assert.equal(M.parseSet('自重*9').kind,'body');
  add(D,'2001-01-01',[body(10)]);
  const text=JSON.stringify({items:[{exercise:'双杠臂屈伸',weight:15,sets:1,reps:8,kind:'assisted'}]});
  P.start(D,P.parse(text,D));
  assert.deepEqual([D.active.draft.kind,D.active.draft.weight],['assisted',15]);
  D.active.draft.weight=20;
  D.active.draft.reps=10;
  M.complete(D);
  assert.equal(P.finish(D).plan.result.items[0].status,'partial');
  M.validate(D);
});
