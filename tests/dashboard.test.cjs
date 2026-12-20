const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../app/src/main/assets/model.js');
const Home=require('../app/src/main/assets/dashboard.js');
const Trends=require('../app/src/main/assets/trends.js');
const seed=require('../app/src/main/assets/seed.json');

test('weekly strip includes local Monday to Sunday across years and counts only completed sessions through today',()=>{
  const D=M.clone(seed),now=new Date(2027,0,1,0,3);
  D.sessions=['2026-12-27','2026-12-28','2027-01-01','2027-01-01','2027-01-02'].map(date=>({date}));
  const days=Home.week(D,now);
  assert.equal(days[0].date,'2026-12-28');
  assert.equal(days[6].date,'2027-01-03');
  assert.deepEqual(days.map(d=>d.count),[1,0,0,0,2,0,0]);
  assert.equal(days.find(d=>d.today).weekday,'五');
  assert.equal(days.reduce((n,x)=>n+x.count,0),M.weekly(D,now));
});

test('home exercise ordering respects favorites, recent same-day sessions, and ignores future entries',()=>{
  const D=M.clone(seed),[a,b,c,d]=D.catalog;
  D.exerciseSettings[d.id]={favorite:true};
  const workout=(exerciseId,endedAt,date='2026-11-12')=>({date,endedAt,exercises:[{exerciseId,sets:[{}]}]});
  D.sessions=[workout(a.id,50),workout(b.id,75),workout(a.id,100),workout(c.id,125,'2027-02-01')];
  const index=Home.recent(D,'2026-11-12');
  assert.equal(index.size,2);
  assert.equal(index.get(a.id).session.endedAt,100);
  assert.deepEqual([c,b,a,d].sort(Home.ranking(D,index)),[d,a,b,c]);
});

test('workouts started from the catalog use picked muscles, while a split keeps related targets',()=>{
  const D=M.clone(seed),pick=m=>D.catalog.find(e=>e.muscle===m).id;
  assert.deepEqual(Home.workoutMuscles(D,[pick('腿')],false),['腿']);
  assert.deepEqual(Home.workoutMuscles(D,[pick('胸'),pick('腿')],true),['胸','腿']);
  assert.deepEqual(Home.workoutMuscles(D,[pick('肩'),pick('胸')],false),D.preferences.muscles);
  assert.deepEqual(Home.workoutMuscles(D,[pick('肩'),pick('背')],false),[...D.preferences.muscles,'背']);
});

test('date shortcuts include today and span calendar days even across a DST change',()=>{
  const now=new Date(2026,2,21,0,3);
  assert.deepEqual(Trends.range(30,now),{from:'2026-02-20',to:'2026-03-21'});
  assert.deepEqual(Trends.range(90,now),{from:'2025-12-22',to:'2026-03-21'});
  assert.deepEqual(Trends.range(0,now),{from:'',to:''});
});

test('trends offer comparable movements and grips, in order of recency, and drill down to the correct session',()=>{
  const D=M.clone(seed),[a,b,c]=D.catalog;
  const set={kind:'total',unit:'kg',weight:50,reps:10,type:'working'};
  const session=(id,endedAt,exerciseId,sets,date='2026-04-03')=>({id,date,endedAt,exercises:[{exerciseId,sets}]});
  D.sessions=[
    session('later',500,c.id,[set],'2026-04-04'),
    session('second',400,a.id,[{...set,variant:'窄握'},{...set,weight:55}]),
    session('excluded',300,c.id,[{...set,unit:null},{...set,type:'warmup'},{...set,type:'drop'}]),
    session('body',200,b.id,[{...set,weight:null,unit:null,kind:'body'}]),
    session('first',100,a.id,[set])
  ];
  const options=Trends.variants(D.sessions,'2026-04-03');
  assert.deepEqual([...options.keys()],[a.id,b.id]);
  assert.deepEqual(options.get(a.id),[{kind:'total',variant:'窄握'},{kind:'total',variant:''}]);
  assert.deepEqual(M.series(D,a.id,'total').map(p=>p.sessionId),['first','second']);
  const svg={dataset:{start:'42',end:'342',count:'5'},getBoundingClientRect:()=>({left:20})};
  assert.deepEqual([0,212,1000].map(x=>Trends.nearest(svg,x)),[0,2,4]);
});

const benchSet=(weight,reps,overrides={})=>({kind:'recorded',unit:'kg',weight,reps,type:'working',...overrides});
const benchSession=(id,endedAt,...sets)=>({id,date:'2026-12-15',endedAt,exercises:[{exerciseId:'bench',sets}]});

test('estimated 1RM uses the best real set across repeated entries, retaining the source pair and session',()=>{
  const s=benchSession('second',200,benchSet(85,3),benchSet(65,10));
  s.exercises.push({exerciseId:'bench',sets:[benchSet(80,8,{rir:2})]});
  s.exercises.push({exerciseId:'row',sets:[benchSet(120,9)]});
  const D={sessions:[s,benchSession('first',100,benchSet(80,6,{type:undefined}))]};
  const original=structuredClone(D);
  const results=M.series(D,'bench','recorded','','e1rm');
  assert.deepEqual(results,[
    {date:'2026-12-15',sessionId:'first',value:92.9,weight:80,reps:6,sets:1},
    {date:'2026-12-15',sessionId:'second',value:99.3,weight:80,reps:8,sets:3}
  ]);
  assert.deepEqual(M.series(D,'bench').map(p=>p.value),[80,85]);
  assert.deepEqual(M.series(D,'bench','recorded','','reps').map(p=>p.value),[6,10]);
  assert.deepEqual(D,original);
});

test('estimates include 1 and 10 reps, skip incomplete or out-of-range sessions and do not mix modes or grips',()=>{
  const D={sessions:[
    benchSession('ignored',100,benchSet(100,0),benchSet(110,11),benchSet(120,37),benchSet(0,8),
      benchSet(150,5,{type:'warmup'}),benchSet(180,2,{type:'drop'}),benchSet(200,4,{complex:true}),
      benchSet(200,8,{unit:null}),benchSet(null,5),benchSet(100,null),benchSet(99,1.5)),
    benchSession('single',200,benchSet(82.5,1),benchSet(120,8,{variant:'窄握'})),
    benchSession('ten',300,benchSet(75,10),benchSet(100,7,{kind:'total'}),benchSet(20,10,{kind:'side'})),
    benchSession('body',400,...['body','assisted','weighted'].map(kind=>benchSet(30,8,{kind})))
  ]};
  const estimates=(kind,variant='')=>M.series(D,'bench',kind,variant,'e1rm').map(p=>p.value);
  assert.deepEqual(estimates('recorded'),[82.5,100]);
  assert.deepEqual(estimates('recorded','窄握'),[149]);
  assert.deepEqual(estimates('side'),[26.7]);
  assert.deepEqual(estimates('total'),[120]);
  for(const kind of ['body','assisted','weighted'])assert.deepEqual(estimates(kind),[]);
});

test('estimated 1RM ranks before rounding and breaks ties by heavier weight',()=>{
  const D={sessions:[
    benchSession('tie',1,benchSet(75,10),benchSet(100,1)),
    benchSession('close',2,benchSet(100,1),benchSet(75.01,10))
  ]};
  assert.deepEqual(M.series(D,'bench','recorded','','e1rm').map(p=>[p.value,p.weight]),[[100,100],[100,75.01]]);
});

test('all built-in movements and a custom exercise have a combined view based on the logged load mode',()=>{
  const exercises=[...seed.catalog,{id:'custom',name:'自定义器械',defaultKind:'recorded'}];
  for(const {id,name,defaultKind:kind} of exercises){
    const s=benchSession('test',100,benchSet(kind==='body'?null:30,7,{kind,unit:kind==='body'?null:'kg'}));
    s.exercises[0].exerciseId=id;
    const result=Trends.progress([s],id,{kind,variant:''},'combined');
    assert.equal(result.metric,kind==='body'?'totalReps':'e1rm',name);
    assert.equal(result.points[0].value,kind==='body'?7:36,name);
  }
});

test('high reps compare reps at a fixed weight by default, volume remains available without doubling side loads',()=>{
  const s=(id,n)=>benchSession(id,n,benchSet(12.5,n,{kind:'side'}),benchSet(40,15,{kind:'side',type:'drop'}));
  const data=[s('latest',14),s('prior',8)],choice={kind:'side'};
  const view=method=>Trends.progress(data,'bench',choice,'combined',method);
  assert.equal(view().metric,'performance');
  assert.deepEqual(view().points.map(p=>p.value),[0,75]);
  assert.deepEqual(view('volume').points.map(p=>[p.value,p.weight,p.reps]),[[100,12.5,8],[175,12.5,14]]);
  assert.equal(view('e1rm').skipped,1);
  assert.deepEqual(view('e1rm').points.map(p=>p.sessionId),['prior']);
  assert.equal(Trends.progress([data[1]],'bench',choice,'combined').metric,'e1rm');
  assert.equal(view('volume').points[1].sessionId,'latest');
  const best=M.series({sessions:[benchSession('x',0,benchSet(17,10),benchSet(15,15),benchSet(12,18))]},'bench','recorded','','volume');
  assert.deepEqual([best[0].weight,best[0].reps,best[0].value],[15,15,225]);
});

test('assistance and extra plates compare opposite weight directions at the same minimum reps',()=>{
  for(const kind of ['assisted','weighted']){
    const set=(w,r,more)=>benchSet(w,r,{kind,...more});
    const data=[benchSession('a',1,set(25,7),set(20,4)),benchSession('b',2,
      set(20,9),set(20,11),set(25,9),set(25,10),set(15,3),set(35,5),
      set(5,15,{variant:'other'}),set(50,14,{type:'warmup'}))];
    const auto=Trends.progress(data,'bench',{kind},'combined');
    assert.equal(auto.metric,'performance');
    assert.equal(auto.points[1].target,7);
    assert.equal(auto.points[1].value,kind==='assisted'?20:42.9);
    const view=n=>Trends.progress(data,'bench',{kind},'combined','target',n);
    assert.equal(view().target,7);
    assert.ok(view().levels.includes(8));
    assert.equal(view().points.length,2);
    const selected=view(8);
    assert.equal(selected.skipped,1);
    assert.deepEqual(selected.points.map(p=>[p.sessionId,p.value,p.reps]),
      [kind==='assisted'?['b',20,11]:['b',25,10]]);
    assert.equal(view(12).points.length,0);
    assert.equal(view(12).target,12);
    const scoped=Trends.progress([data[1]],'bench',{kind},'combined');
    assert.equal(scoped.target,11);
    for(const metric of ['e1rm','volume','totalReps'])assert.equal(M.series({sessions:data},'bench',kind,'',metric).length,0);
  }
});

test('bodyweight totals count comparable sets only, keeping best set and group count visible',()=>{
  const set=(reps,more)=>benchSet(null,reps,{unit:null,kind:'body',...more});
  const session=benchSession('body',1,set(10),set(7,{type:undefined}),set(30,{type:'warmup'}),set(5,{variant:'窄握'}),benchSet(25,8,{kind:'assisted'}));
  const {metric,points}=Trends.progress([session],'bench',{kind:'body'},'combined');
  assert.equal(metric,'totalReps');
  assert.deepEqual(points.map(p=>[p.value,p.sets,p.bestReps]),[[17,2,10]]);
  assert.equal(M.series({sessions:[session]},'bench','body','','reps')[0].value,10);
});
