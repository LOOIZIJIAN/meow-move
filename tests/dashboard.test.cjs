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
