const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../app/src/main/assets/model.js');
const T=require('../app/src/main/assets/training.js');
const G=require('../app/src/main/assets/groups.js');
const seed=require('../app/src/main/assets/seed.json');
const fixture=()=>M.clone(seed);
const entry=(name,...sets)=>({exerciseId:M.exerciseId(name),sets});
const set=(weight,reps,kind='total',variant='')=>({weight,reps,kind,variant,unit:kind==='body'?null:'kg',type:'working'});
const bench=(w,r=8)=>entry('杠铃卧推',set(w,r));
const dip=(w,r=8)=>entry('双杠臂屈伸',set(w,r,'assisted'));
const day=(n,...exercises)=>({id:'d'+n,date:'2020-02-'+String(n).padStart(2,'0'),title:'测试',muscles:[],exercises});
const whole={mode:'whole'};
const muscle=(muscle,related=true)=>({mode:'muscle',muscle,related});
const ppl=split=>({mode:'ppl',split});
const summarize=(rows,scope=whole,D=fixture())=>G.summarize(D,rows,scope);
const curve=(r,metric='change')=>G.curve(r,metric).map(x=>x.value);

test('all catalog exercises contribute once to whole and once to their primary muscle, PPL excludes core',()=>{
 const D=fixture();
 const rows=[day(1,...D.catalog.map(e=>entry(e.name,set(20,8))))];
 const all=summarize(rows);
 assert.equal(all.items.length,D.catalog.length);
 for(const m of M.MUSCLES){
  const result=summarize(rows,muscle(m,false));
  assert.equal(result.sets,D.catalog.filter(e=>e.muscle===m).length);
  assert.ok(summarize(rows,muscle(m)).sets>=result.sets);
 }
 const splits=M.SPLITS.three.map((s,i)=>summarize(rows,ppl(i)));
 assert.equal(splits.reduce((v,s)=>v+s.sets,0)+summarize(rows,muscle('核心',false)).sets,all.sets);
 assert.equal(summarize(rows,muscle('胸')).sets,summarize(rows,muscle('胸',false)).sets+1);
 assert.equal(all.change,null);
 assert.deepEqual(curve(all),[]);
});

test('working weights and reps, same-day visits and one-off exercises respect a separate initial baseline',()=>{
 const a={...day(1,bench(80,6)),endedAt:1};
 const b={...day(1,bench(80,8)),id:'b',endedAt:2};
 const rows=[day(3,bench(88,8)),b,a,day(2,entry('腿举',set(250,9)))];
 const before=M.clone(rows),r=summarize(rows);
 assert.deepEqual(rows,before);
 assert.equal(r.change,17.6);
 assert.deepEqual(curve(r),[0,6.9,6.9,17.6]);
 assert.deepEqual(curve(r,'volume'),[480,640,2250,704]);
 assert.equal(r.volume,4074);
 assert.equal(r.sets,4);
 assert.equal(r.reps,31);
 assert.deepEqual(r.counts,{improved:1,flat:0,declined:0,pending:1});
 assert.equal(summarize([rows[0],b]).change,10);
 assert.equal(summarize([rows[0]]).change,null);
});

test('multiple grips and weight modes are averaged inside one exercise before combining exercises',()=>{
 const rows=[day(1,bench(100),entry('杠铃卧推',set(50,8,'side','宽'),set(25,8,'side','窄')),entry('腿举',set(300,8))),
  day(2,bench(110),entry('杠铃卧推',set(60,8,'side','宽')),entry('腿举',set(270,8))),
  day(3,bench(120),entry('杠铃卧推',set(25,8,'side','窄')))];
 const r=summarize(rows);
 assert.equal(r.items.length,2);
 assert.equal(r.items[0].rows.length,3);
 assert.deepEqual(curve(r),[0,2.5,3.8]);
 assert.equal(r.counts.declined,1);
 assert.deepEqual(curve(r,'sets'),[4,3,2]);
 assert.deepEqual(curve(r,'reps'),[32,24,16]);
 assert.equal(r.volume,(100+50+25+300+110+60+270+120+25)*8);
});

test('high reps use a common qualifying load, and invalid, missing, warmup and drop sets do not contribute',()=>{
 const invalid=[{type:'warmup'},{type:'drop'},{complex:true},{unit:null},{weight:0},{reps:null},{reps:0},{kind:'other'}];
 const old=set(30,8,'recorded');delete old.type;
 const r=summarize([day(1,entry('杠铃卧推',old,set(40,5,'recorded'),...invalid.map(x=>({...old,...x})))),
  day(2,entry('杠铃卧推',set(22,12,'recorded'))),day(3),day(4,entry('杠铃卧推',{...old,type:'warmup'}))]);
 assert.equal(r.excluded,invalid.length+1);
 assert.equal(r.days.length,2);
 assert.equal(r.items[0].rows[0].metric,'target');
 assert.equal(r.items[0].rows[0].target,5);
 assert.equal(r.change,-45);
 assert.equal(r.volume,704);
 assert.equal(summarize([day(1,bench(.01)),day(2,bench(.02))]).change,100);
});

test('assistance, extra load, bodyweight and same-weight reps keep separate metrics and volume',()=>{
 const a=day(1,dip(30),dip(10,3),entry('引体向上',set(10,6,'weighted')),entry('俯卧撑',set(null,10,'body')));
 const b=day(2,dip(22.5),dip(5,4),entry('引体向上',set(10,9,'weighted')),entry('俯卧撑',set(null,8,'body'),set(null,6,'body')));
 const r=summarize([a,b]);
 assert.equal(r.volume,150);
 assert.equal(r.loaded,2);
 assert.equal(r.items[0].rows[0].target,8);
 assert.equal(r.items[1].rows[0].metric,'fixedReps');
 assert.equal(r.items[2].rows[0].metric,'bestReps');
 assert.deepEqual(r.items.map(g=>g.change),[25,50,-20]);
 assert.equal(r.change,25);
 assert.equal(summarize([a,b],muscle('胸')).change,2.5);
 assert.equal(summarize([a,b],muscle('胸',false)).change,-20);
 assert.equal(summarize([a,b],ppl(0)).volume,null);
 assert.deepEqual(curve(summarize([a,b],ppl(0)),'volume'),[]);
 assert.equal(summarize([day(1,dip(20)),day(2,dip(25))]).change,-25);
 assert.equal(summarize([day(1,dip(20)),day(2,dip(20,10))]).change,25);
});

test('custom secondary groups persist across rename, archive and backup merge, explicit empty list wins',()=>{
 const D=fixture(),e=D.catalog[0];
 assert.deepEqual(G.secondary(D,e),['肩','三头']);
 M.rename(D,e.id,'卧推别名');
 e.archived=true;
 assert.deepEqual(G.secondary(D,e),['肩','三头']);
 T.configure(D,e.id,{secondaryMuscles:[]},10);
 assert.deepEqual(G.secondary(D,e),[]);
 D.catalog.push({id:'mine',name:'自定义组合',muscle:'背',defaultKind:'side',archived:false});
 T.configure(D,'mine',{secondaryMuscles:['肩','核心']},11);
 const merged=M.merge(fixture(),M.clone(D)).state;
 assert.deepEqual(G.secondary(merged,merged.catalog[0]),[]);
 const r=summarize([day(1,{exerciseId:'mine',sets:[set(10,8)]},bench(60))],muscle('肩'),merged);
 assert.equal(r.sets,1);
 assert.equal(r.items[0].exercise.name,'自定义组合');
 for(const bad of [['肩','肩'],['??'],'腿',null])assert.throws(()=>T.configure(D,e.id,{secondaryMuscles:bad}));
});

test('Markdown and CSV give matching, date-filtered summaries, trends, and source rows without changing original exports',()=>{
 const D=fixture();
 D.sessions=[day(1,bench(10)),day(2,bench(80),dip(30)),day(3,bench(72),dip(22.5)),{...day(4,bench(200)),date:'2999-12-31'}];
 const from='2020-02-02',to='9999-12-31',options={groups:true};
 const md=M.exportMarkdown(D,from,to,options);
 assert.match(md,/全身 \| \+7.5% \| 2 \/ 2/);
 assert.match(md,/胸 \| \+7.5%/);
 assert.match(md,/辅助 30 kg × 8 → 2020-02-03 辅助 22.5 kg × 8/);
 assert.match(M.exportMarkdown(D,from,to,{groups:true,related:false}),/胸 \| -10%/);
 assert.doesNotMatch(M.exportMarkdown(D,from,to,{groups:false}),/## 整体进步/);
 const csv=M.exportCsv(D,from,to,options);
 const [header,...rows]=csv.slice(1).split('\r\n').map(line=>line.slice(1,-1).split('","'));
 assert.ok(rows.every(r=>r.length===header.length));
 const records=rows.map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]])));
 const total=records.find(x=>x.记录类型==='整体进步'&&x.进步范围==='全身');
 assert.equal(total['表现变化(%)'],'7.5');
 assert.equal(total['容量(kg·次)'],'1216');
 assert.deepEqual(records.filter(x=>x.记录类型==='进步趋势'&&x.进步范围==='全身').map(x=>x['表现变化(%)']),['0','7.5']);
 assert.equal(records.find(x=>x.记录类型==='动作对比'&&x.动作==='杠铃卧推')['表现变化(%)'],'-10');
 assert.equal(M.exportCsv(D,from,to,{groups:false}),M.exportCsv(D,from,to));
 assert.doesNotMatch(M.exportCsv(D,from,'2020-02-02',options),/2020-02-03/);
 assert.doesNotMatch(M.exportMarkdown(D,from,'2020-02-02',options),/\+7.5%/);
 assert.doesNotMatch(M.exportCsv(D,'2025-01-01',to,options),/整体进步/);
});

test('specific imported aliases can contribute to secondary muscles, partial matches never do',()=>{
 const D=fixture();
 for(const name of ['Seated Cable Row','Cable Row Variation','罗马尼亚硬拉']){
  D.catalog.push({id:M.exerciseId(name),name,muscle:'背',defaultKind:'recorded',archived:false});
 }
 const rows=[day(1,entry('Seated Cable Row',set(40,6)),entry('Cable Row Variation',set(35,7)),entry('罗马尼亚硬拉',set(60,10)))];
 assert.equal(summarize(rows,muscle('二头'),D).sets,1);
 assert.equal(summarize(rows,muscle('臀'),D).sets,1);
 assert.equal(summarize(rows,ppl(1),D).sets,3);
 assert.equal(summarize(rows,whole,D).sets,3);
});

test('mixed cardio CSV preserves existing columns and typed numeric changes, including unsafe text in imported grips',()=>{
 const D=fixture(),s=day(1,entry('杠铃卧推',set(20,8,'total','=SUM(A1)')));
 s.cardio=[{type:'bike',seconds:300,meters:2000}];
 D.sessions=[s,day(2,entry('杠铃卧推',set(15,8,'total','=SUM(A1)')))];
 const csv=M.exportCsv(D,'','9999-12-31',{groups:true});
 const [header,...rows]=csv.slice(1).split('\r\n').map(line=>line.slice(1,-1).split('","'));
 assert.ok(rows.every(r=>r.length===header.length));
 assert.equal(rows[1][header.indexOf('有氧时长秒')],'300');
 const movement=rows.find(row=>row[header.indexOf('记录类型')]==='动作对比');
 assert.equal(movement[header.indexOf('握法')],"'=SUM(A1)");
 assert.equal(movement[header.indexOf('表现变化(%)')],'-25');
 assert.equal(movement[header.indexOf('动作平均变化(%)')],'-25');
 assert.equal(movement[header.indexOf('最近日期')],'2020-02-02');
 assert.equal(movement[header.indexOf('计入范围')],'全身 / 推日 / 胸 / 肩 / 三头');
});

test('a short fatigued set cannot replace a heavier or equal high-rep set in a max estimate',()=>{
 const a=day(1,entry('杠铃卧推',set(60,12),set(60,12),set(60,4)));
 const b=day(2,bench(50,10)),r=summarize([a,b]);
 assert.equal(r.change,-16.7);
 assert.equal(r.volume,2180);
 const row=r.items[0].rows[0];
 assert.deepEqual([row.target,row.first.weight,row.first.reps],[10,60,12]);
 assert.deepEqual(M.series({sessions:[a,b]},M.exerciseId('杠铃卧推'),'total','','e1rm').map(p=>p.sessionId),['d2']);
 assert.equal(summarize([a,day(2,bench(60,10))]).change,-16.7);
 const stronger=day(3,entry('杠铃卧推',set(65,12),set(60,6)));
 assert.equal(summarize([a,stronger]).change,8.3);
});

test('representative sets keep a lighter back-off set from masking the top set',()=>{
 const rows=[day(1,bench(60,12)),day(2,entry('杠铃卧推',set(75,6),set(55,9)))];
 const r=summarize(rows),row=r.items[0].rows[0],point=row.points.at(-1);
 assert.equal(r.change,25);
 assert.deepEqual([row.target,point.weight,point.reps],[6,75,6]);
 const changed=rows.concat(day(3,bench(90,2)));
 const single=G.performance(changed,M.exerciseId('杠铃卧推'),'total');
 assert.deepEqual(single.points.slice(0,2),row.points);
 assert.deepEqual(summarize(changed).days.slice(0,2),r.days);
 assert.equal(M.exportMarkdown({...fixture(),sessions:rows}).includes('60 kg × 12 → 2020-02-02 75 kg × 6'),true);
});

test('bodyweight sets are counted for workload while performance uses peak reps',()=>{
 const body=(...reps)=>entry('俯卧撑',...reps.map(n=>set(null,n,'body')));
 const rows=[day(1,body(10,10,10,10)),day(2,body(10,10))];
 rows[0].exercises[0].sets[0].note='器械辅助';
 const r=summarize(rows);
 assert.equal(r.change,0);
 assert.equal(r.reps,60);
 assert.equal(r.volume,null);
 assert.deepEqual(r.items[0].rows[0].flagged,['2020-02-01']);
 assert.match(M.exportMarkdown({...fixture(),sessions:rows}),/自重备注含辅助/);
 assert.equal(summarize(rows.concat(day(3,body(12)))).change,20);
});

test('the median resists a single outlier, ties are order-independent and no future dates leak into earlier results',()=>{
 const names=['杠铃卧推','哑铃卧推','蝴蝶机夹胸','腿举','杠铃深蹲'];
 const row=(date,vals)=>day(date,...vals.map((v,i)=>entry(names[i],set(v,6))));
 const a=row(1,[10,10,10,10,10]),b=row(2,[8,10,10,11,50]);
 const result=summarize([a,b]);
 assert.equal(result.change,0);
 assert.equal(result.compared,5);
 const c=row(6,[11,11]),d=row(8,[11]),later=summarize([a,b,c,d]);
 assert.equal(later.days[1].change,0);
 assert.equal(later.items[0].weight,Math.sqrt(3));
 assert.ok(later.items[2].weight<later.items[1].weight);
 for(const s of [a,b,c,d])s.exercises.reverse();
 assert.equal(summarize([a,b,c,d]).change,later.change);
 const many=summarize([a,b,c,d,row(9,[11]),row(10,[11]),row(11,[11])]);
 assert.equal(many.items.find(g=>g.exercise.name===names[0]).weight,2);
});

test('a comparison never splices different modes, and the initial qualifying set is correct for the current point',()=>{
 const rows=[day(1,dip(15,4),dip(25,10)),day(2,dip(10,4)),day(3,dip(20,8))];
 const r=summarize(rows).items[0].rows[0];
 assert.deepEqual(r.points.map(p=>p.base.weight),[25,15,25]);
 assert.equal(r.change,20);
 assert.equal(r.first.weight,25);
 assert.equal(summarize([day(1,bench(70)),day(2,entry('杠铃卧推',set(80,8,'recorded')))]).change,null);
});

test('complete exercise aliases add related muscles without joining unlike equipment or overriding user settings',()=>{
 const D=fixture();
 for(const [name,muscle,related] of [['对握高位下拉','背','二头'],['ISO-Lateral Low Row','背','肩'],
  ['哑铃推肩','肩','三头'],['杠铃罗马尼亚硬拉','腿','臀'],['Incline Chest Press','胸','三头']]){
  const e={id:M.exerciseId(name),name,muscle};
  assert.ok(G.secondary(D,e).includes(related),name);
  D.exerciseSettings[e.id]={secondaryMuscles:[]};
  assert.deepEqual(G.secondary(D,e),[]);
 }
 assert.deepEqual(G.secondary(D,{id:'x',name:'直臂下压',muscle:'背'}),[]);
});

test('same load comparison uses prior visit, same mode and grip, without mixing a later effort',()=>{
 const sessions=[day(1,bench(55,12)),day(2,bench(70,7),bench(70,5)),
   day(3,entry('杠铃卧推',set(70,10,'side'),set(70,10,'total','宽'),set(70,11,'total','窄'))),
   day(4,bench(70,8),bench(70,6))];
 const point=G.performance(sessions,M.exerciseId('杠铃卧推'),'total').points.at(-1);
 assert.deepEqual(point.priorLoad,{date:'2020-02-02',reps:7});
 assert.match(G.priorText(point),/本次多1次/);
 assert.match(M.exportMarkdown({...fixture(),sessions}),/同重量 70 kg · 02-02 最多 7 次/);
});

test('the same fractional gains keep equal ranks at distinct loads and times',()=>{
 const names=['杠铃卧推','杠铃弯举','腿举','杠铃深蹲','哑铃推肩'];
 const a=(i,w)=>entry(names[i],set(w,8));
 const rows=[day(1,a(0,36),a(1,60),a(2,12),a(3,21),a(4,15)),
  day(2,a(0,42),a(3,15),a(4,15)),day(4,a(1,70),a(2,16)),day(9,a(1,70))];
 const v=summarize(rows);
 const reversed=M.clone(rows);reversed.forEach(s=>s.exercises.reverse());
 assert.equal(v.change,summarize(reversed).change);
 assert.equal(v.change,16.7);
});
