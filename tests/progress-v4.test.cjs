const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../app/src/main/assets/model.js'),G=require('../app/src/main/assets/goals.js');
const Groups=require('../app/src/main/assets/groups.js');
const {Records:R,Measures:B}=M;
const state=()=>{const s=M.blank(); s.catalog=[{id:'b',name:'卧推',muscle:'胸',defaultKind:'total'}];return s};
const set=(weight,reps,extra={})=>({id:M.id(),weight,unit:weight===null?null:'kg',kind:weight===null?'body':'total',reps,restSec:180,type:'working',variant:'',...extra});
function add(s,date,...sets){let row={id:M.id(),date,title:'训练',muscles:['胸'],exercises:[{exerciseId:'b',sets}]};s.sessions.push(row);return row}
const key={kind:'total',variant:''},report=(s,options={},c=key)=>R.detail(s,s.sessions,'b',c,options);
const goal=(s,x={})=>G.upsert(s,{title:'测试',exerciseIds:['b'],muscle:'胸',kind:'total',targetWeight:100,targetReps:1,startDate:'2026-10-03',deadline:'2027-01-31',anyGrip:true,...x});
const asOf='2026-12-22';
test('A1 real singles and high reps do not become a strength percentage or an estimated single',()=>{
 const s=state();add(s,'2026-10-02',set(50,12));add(s,asOf,set(100,1));
 const p=report(s);assert.equal(p.best.weight,100);assert.equal(p.single.weight,100);assert.equal(p.estimates.length,0);
 assert.equal(p.weightDelta,100);assert.equal(p.estimateDelta,null);
 assert.doesNotMatch(M.exportMarkdown(s),/力量提升 100%/);
});
test('A2 fixed load, real rests, volume and threshold use the same working sets',()=>{
 const s=state();add(s,'2026-11-20',...[5,5,5].map(n=>set(80,n)));add(s,'2026-12-10',...[7,7,6].map(n=>set(80,n)));
 const x=report(s,{load:80,target:7});assert.equal(x.fixed.delta,2);
 assert.deepEqual(x.fixed.points.map(p=>[p.reps,p.total,p.volume]),[[[5,5,5],15,1200],[[7,7,6],20,1600]]);
 assert.deepEqual(x.fixed.points[1].rests,[180,180,180]);assert.equal(x.threshold.points.length,1);assert.equal(x.threshold.points[0].weight,80);
 assert.ok(Math.abs(x.volumeDelta-100/3)<1e-8);
});
test('A3 failed attempts do not inflate completed bodyweight reps',()=>{
 const s=state(),body=n=>set(null,n);add(s,'2026-12-13',body(6),body(6));add(s,'2026-12-20',body(6),body(6),body(6),set(null,6,{failed:1}));
 const x=report(s,{}, {kind:'body'});assert.equal(x.repsDelta,0);assert.equal(x.totalDelta,100);assert.equal(x.current.volume,null);
 assert.equal(G.evaluate(s,goal(s,{kind:'body',targetWeight:null,targetReps:7}),asOf).attained,null);
});
test('A4 recorded weight needs confirmation and full range must be explicit. Undo preserves unrelated edits',()=>{
 const s=state(),x=set(100,1,{kind:'recorded',note:'未完全触胸'});add(s,asOf,x);
 const normal=goal(s),full=goal(s,{requireFull:true});
 const result=g=>G.evaluate(s,g,asOf);
 assert.equal(result(normal).decision,'review');assert.equal(x.rom,undefined);
 const rows=R.preview(s,normal,asOf);assert.equal(rows.length,1);
 R.correct(s,normal,rows,1);x.rom='partial';
 assert.ok(result(normal).attained);assert.equal(result(full).attained,null);
 R.undo(s,2);assert.equal(x.kind,'recorded');assert.equal(x.rom,'partial');assert.equal(result(normal).decision,'review');
});
test('A5 mixed sets retain total workload but strict performance uses only confirmed reps',()=>{
 const s=state(),x=set(70,12,{variant:'反手',note:'后四次借力'});add(s,asOf,x);
 const g=goal(s,{requireStrict:true,targetWeight:70,targetReps:10});assert.equal(G.evaluate(s,g,asOf).decision,'review');
 Object.assign(x,{form:'mixed',strictReps:8});assert.equal(G.evaluate(s,g,asOf).attained,null);
 const r=report(s,{strict:true},{...key,variant:'反手',form:'mixed'});
 assert.equal(r.current.total,12);assert.equal(r.best.reps,8);assert.equal(r.estimates.length,0);
 x.strictReps=13;assert.throws(()=>M.validate(s));
});
test('A6 assistance decreases at equal reps, no external volume',()=>{
 const s=state();add(s,'2026-12-01',set(42.5,12,{kind:'assisted'}));add(s,asOf,set(35,12,{kind:'assisted'}));
 const x=report(s,{target:12},{kind:'assisted'});assert.equal(x.threshold.less,7.5);assert.equal(x.current.volume,null);
 assert.ok(G.evaluate(s,goal(s,{kind:'assisted',targetWeight:35,targetReps:12}),asOf).attained);
});
test('A7 imported groups, exclusions and day / session deduplication',()=>{
 const s=state(),many=(n,x)=>Array.from({length:n},()=>set(20,8,x));
 const a=add(s,asOf,...many(489,{}),...many(36,{type:'warmup'}));add(s,asOf,...many(168,{type:undefined}),...many(3,{type:undefined,unit:null}),...many(2,{type:undefined,complex:true}));
 const r=Groups.summarize(s,[...s.sessions,a],{mode:'whole'});
 assert.deepEqual([r.sets,r.excluded,r.days.length,r.trainingDays],[657,41,2,1]);
 assert.equal(Object.values(r.reasons).reduce((a,v)=>a+v,0),41);
});
const d=n=>G.dateAt('2026-11-30',n);
function week(){const s=state();[99,98,97,98,97,96].forEach((weight,i)=>B.save(s,d([1,4,6,8,10,14][i]),{weight}));return s}
test('B1 calendar weeks with gaps, not the last seven measurements',()=>{
 const x=B.stats(week(),'weight',d(14));
 assert.deepEqual([x.mean,x.previous,x.change,x.count,x.latest.value],[97,98,-1,3,96]);assert.ok(Math.abs(x.rate+100/98)<1e-9);
});
test('B2 phase uses the mean, deletion hides progress and undo restores it',()=>{
 const s=week(),p=B.phase(s,{start:d(1),targets:{weight:90},base:{weight:100}});
 const result=()=>B.progress(s,p,d(14)).weight;
 assert.equal(result().percent,30);assert.equal(result().actualDelta,-4);
 B.remove(s,d(8));assert.equal(result().percent,null);assert.equal(B.stats(s,'weight',d(14)).change,null);
 B.undo(s);assert.equal(result().percent,30);assert.throws(()=>B.phase(s,{start:d(1),base:{weight:90},targets:{weight:90}}));
});
test('B3 daily upserts and sync preserve independent fields, blank and zero are distinct',()=>{
 let s=state();B.save(s,d(1),{waist:100},1);const t=M.clone(s);B.save(s,d(1),{weight:97.2},3);B.save(t,d(1),{waist:99},4);
 B.save(s,d(2),{steps:0},5);s=M.merge(M.merge(s,t).state,t).state;M.validate(s);
 assert.equal(B.list(s).length,2);assert.equal(B.get(s,d(1)).waist,99);assert.equal(B.get(s,d(1)).weight,97.2);
 assert.equal(B.get(s,d(2)).steps,0);assert.equal(B.get(s,d(2)).weight,undefined);assert.equal(B.stats(s,'weight',d(3)).count,1);
});
test('B4 local day keys and rolling windows survive backfill and timezone changes',()=>{
 const s=week();const p=B.phase(s,{start:d(0),base:{weight:99},targets:{weight:95}});B.save(s,d(0),{weight:101});
 const prev=process.env.TZ;
 try{process.env.TZ='Asia/Kuala_Lumpur';const when=new Date('2026-12-14T00:05:00+08:00');B.save(s,M.day(when),{waist:91});
 process.env.TZ='America/Los_Angeles';assert.equal(B.get(s,'2026-12-14').waist,91);
 assert.equal(B.series(s,'weight',d(8),d(14)).at(-1).mean,B.series(s,'weight',d(-15),d(14)).at(-1).mean);
 assert.equal(p.base.weight,99);
 }finally{if(prev)process.env.TZ=prev;else delete process.env.TZ}
});
test('B5 fat percentage points and export privacy',()=>{
 const s=state();B.save(s,d(1),{fat:28,note:'测量备注私密'});B.save(s,d(2),{fat:26,protein:123});
 const normal=M.exportMarkdown(s);assert.doesNotMatch(normal,/测量备注私密|减脂记录|123 g/);
 const md=M.exportMarkdown(s,d(1),d(2),{body:true});assert.match(md,/下降 2 个百分点/);assert.match(md,/未记录/);assert.doesNotMatch(md,/测量备注私密/);
 assert.match(M.exportMarkdown(s,d(1),d(2),{body:true,bodyNotes:true}),/测量备注私密/);
});

test('goals use in-plan sets only, warmups do not count, evidence survives repeated calculation and revokes on deletion',()=>{
 const s=state(),g=goal(s);
 const a=add(s,'2026-10-02',set(110,1)),warm=add(s,'2026-10-03',set(120,1,{type:'warmup'}));
 add(s,'2027-02-01',set(125,1));const calc=()=>G.evaluate(s,g,'2027-02-02');
 assert.equal(calc().previous.sessionId,a.id);assert.equal(calc().attained,null);assert.equal(calc().best,null);
 add(s,'2026-11-01',set(105,1,{kind:'recorded'}));assert.equal(calc().decision,'review');
 add(s,'2026-12-01',set(100,1,{variant:'宽握'}));assert.equal(calc().attained.date,'2026-12-01');
 const T=require('../app/src/main/assets/training.js');
 assert.deepEqual(T.observeGoals(s,'2027-02-02'),[g.id]);assert.deepEqual(T.observeGoals(s,'2027-02-02'),[]);assert.deepEqual(s.notifiedGoals,[g.id]);
 s.sessions.pop();assert.equal(calc().attained,null);assert.equal(calc().decision,'review');assert.equal(calc().milestones.at(-1).reached,null);
 assert.equal(calc().checks.find(x=>x.sessionId===warm.id).reasons[0],'热身组');
});
test('goal equipment, standards and specified grips do not cross, reps cannot be spliced',()=>{
 const s=state(),g=goal(s,{targetReps:3,equipmentVariant:'A',variant:'反手',anyGrip:false,requireFull:true,requireStrict:true});
 const row=opts=>set(100,3,{equipmentVariant:'A',variant:'反手',rom:'full',form:'strict',...opts});
 add(s,asOf,row({equipmentVariant:'B'}),row({rom:'partial'}),row({variant:'正手'}),row({reps:1}),row({weight:90}),row({form:'mixed',strictReps:2}));
 assert.equal(G.evaluate(s,g,asOf).decision,'active');assert.equal(G.evaluate(s,g,asOf).best.weight,90);
 add(s,asOf,row({rom:undefined}));assert.equal(G.evaluate(s,g,asOf).decision,'review');
 add(s,asOf,row({form:'mixed',reps:5,strictReps:3}));assert.equal(G.evaluate(s,g,asOf).attained.reps,3);
});
test('same names on different devices, units, unknown grip, zero and incomplete pairs',()=>{
 const s=state();s.catalog.push({...s.catalog[0],id:'alias'});
 add(s,d(1),set(0,8),set(10,8,{kind:'side'}),set(100,8,{unit:'lb'}),set(90,8,{equipmentVariant:'B'}));
 add(s,d(2),set(80,8,{variant:'宽握'}),set(75,8,{rom:'full'}));
 s.sessions.at(-1).exercises.push({exerciseId:'alias',sets:[set(105,8)]});
 const x=report(s);assert.equal(x.points.length,1);assert.equal(x.weightDelta,null);
 assert.ok(Math.abs(x.best.weight-45.359237)<1e-9);assert.equal(Groups.summarize(s,s.sessions,{mode:'whole'}).compared,0);
 assert.equal(R.delta(40,0),null);
});
test('batch selection and undo affect only chosen rows and preserve values when reloaded',()=>{
 const s=state(),g=goal(s);
 const x=()=>set(100,1,{kind:'recorded'});add(s,d(1),x(),x(),x());add(s,d(2),x());
 const a=R.preview(s,g,asOf);assert.equal(a.length,4);R.correct(s,g,[a[0],a[2]]);
 const t=M.validate(M.clone(s));assert.equal(G.evaluate(t,t.goals[0],asOf).decision,'achieved');
 assert.deepEqual(t.sessions[0].exercises[0].sets.map(v=>v.kind),['total','recorded','total']);R.undo(t);
 assert.ok(t.sessions.flatMap(q=>q.exercises[0].sets).every(v=>v.weight===100&&v.kind==='recorded'));
});
test('legacy migration is repeatable and preserves original data, identities isolate writes, reads and imports',()=>{
 const s=state();add(s,d(4),set(90,7));const old=M.clone(s);M.migrate(s);const once=M.clone(s);
 M.migrate(s);assert.deepEqual(s,once);assert.deepEqual(s.sessions,old.sessions);assert.equal(B.list(s).length,0);
 const a=state(),b=state();a.userId='a';b.userId='b';B.save(a,d(1),{waist:89});
 const p=B.phase(a,{start:d(1),targets:{waist:80},base:{waist:89}});
 assert.throws(()=>B.progress(b,p,d(1)));assert.throws(()=>M.merge(b,a));assert.throws(()=>B.save(b,d(1),{weight:40,userId:'a'}));
 const g=goal(a);assert.throws(()=>G.evaluate(b,g,d(1)));assert.deepEqual(B.list(b),[]);
 const invalid=M.clone(a);invalid.measures.days[d(1)].userId='b';assert.throws(()=>M.validate(invalid));
});
test('end dates freeze stage, sparse measurements and deleted days do not invent or resurrect measurements',()=>{
 const s=week(),p=B.phase(s,{start:d(1),end:d(14),targets:{weight:90},base:{weight:100}});
 const old=M.clone(s);B.save(s,d(17),{weight:80});
 assert.equal(B.progress(s,p,d(21)).weight.percent,30);
 B.remove(s,d(14));const m=M.merge(s,old).state;
 assert.equal(B.get(m,d(14)),null);assert.equal(B.progress(m,p,d(14)).weight.percent,null);
 const a=B.chartSeries(s,'weight',d(1),d(14)),b=B.chartSeries(s,'weight',d(5),d(14));
 assert.deepEqual(a.filter(r=>r.date>=d(5)),b);
 for(const x of a)assert.equal(x.mean,B.stats(s,'weight',x.date).mean);
 for(const bad of [{weight:0},{waist:-1},{fat:100},{fat:0},{steps:1.1},{minutes:-1},{note:' '}])assert.throws(()=>B.save(s,d(28),bad));
});
test('partial measurements do not turn a pending phase into a verified baseline or overwrite zero fields',()=>{
 const s=state();B.save(s,d(1),{steps:0,waist:92});B.save(s,d(1),{protein:120});
 assert.equal(B.get(s,d(1)).steps,0);assert.equal(B.get(s,d(1)).waist,92);
 const p=B.phase(s,{start:d(1),targets:{weight:90,waist:85},base:{waist:95}});
 assert.equal(B.progress(s,p,d(3)).waist.percent,30);assert.equal(B.progress(s,p,d(3)).weight.percent,null);
 assert.equal(B.list(s).length,1);
 assert.throws(()=>B.phase(s,{start:d(4),end:d(1),targets:{waist:65},base:{waist:70}}));
 assert.doesNotThrow(()=>M.validate(s));
});
test('measurement export is opt-in, date-bounded, and uses earlier days for the same rolling mean',()=>{
 const s=week();B.save(s,d(8),{note:'private-before'});
 const md=M.exportMarkdown(s,d(14),d(14),{body:true,bodyNotes:true,today:d(14)});
 assert.match(md,/7 日均重 97 kg/);assert.doesNotMatch(md,/private-before/);
 assert.doesNotMatch(M.exportCsv(s),/private-before|减脂记录/);
});
test('saved workout detail flags, full and strict checks and unknown records survive JSON transfer',()=>{
 const s=state();M.begin(s,['胸'],['b']);s.active.date=asOf;
 const g=goal(s,{requireFull:true,requireStrict:true});
 Object.assign(s.active.draft,{kind:'total',weight:100,reps:1,rom:'full',form:'strict',failed:1,restSec:0});
 M.complete(s);assert.equal(G.evaluate(s,g,asOf).decision,'achieved');
 const restored=M.merge(state(),JSON.parse(JSON.stringify(s))).state;
 assert.equal(restored.active.exercises[0].sets[0].failed,1);
 assert.equal(G.evaluate(restored,restored.goals[0],asOf).attained.active,true);
 restored.active.exercises[0].sets[0].rom='partial';
 assert.equal(G.evaluate(restored,restored.goals[0],asOf).attained,null);
});
