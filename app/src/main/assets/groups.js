(function(global){
'use strict';
const node=typeof module!=='undefined'&&module.exports;
const R=node?require('./records.js'):global.MeowRecords;
const M=node?require('./model.js'):global.MeowModel;
const T=node?require('./training.js'):global.MeowTraining;
const L=node?require('./load.js'):global.MeowLoad;

// Suggestions for built-ins and common exact aliases, editable on each exercise. Do not infer
// additional groups from a session title, a plan, or a partial name match.
const defaults=new Map();
function suggest(names,muscles){
  for(const name of names)defaults.set(M.exerciseId(name),muscles);
}
suggest(['杠铃卧推','哑铃卧推','上斜哑铃卧推','俯卧撑','卧推','平板卧推','上斜卧推','下斜卧推','上斜杠铃卧推',
  '史密斯卧推','器械推胸','坐姿推胸','推胸机','上斜推胸','下斜推胸','bench press','chest press','incline chest press','push up'],['肩','三头']);
suggest(['双杠臂屈伸','辅助双杠臂屈伸','负重双杠臂屈伸','dips','assisted dips'],['胸','肩','三头']);
suggest(['哑铃肩推','杠铃推举','坐姿推肩','器械推肩','肩推','推肩','shoulder press','overhead press'],['三头']);
suggest(['高位下拉','引体向上','辅助引体向上','负重引体向上','反手引体向上','宽握下拉','窄握下拉',
  'lat pulldown','lat pull down','pull up','pull-up','chin up','assisted pull up'],['二头']);
suggest(['俯身杠铃划船','坐姿划船','单臂哑铃划船','杠铃划船','哑铃划船','器械划船','绳索划船','坐姿绳索划船',
  'T杠划船','seated row','seated cable row','barbell row','dumbbell row'],['二头','肩']);
suggest(['绳索面拉','面拉','反向蝴蝶机','face pull','reverse pec deck'],['背']);
suggest(['杠铃深蹲','深蹲','腿举','保加利亚蹲','保加利亚分腿蹲','弓步蹲','哈克深蹲','史密斯深蹲',
  'squat','barbell squat','leg press','hack squat','bulgarian split squat'],['臀']);
suggest(['杠铃臀推','臀推','臀桥','hip thrust','glute bridge'],['腿']);
suggest(['硬拉','传统硬拉','罗马尼亚硬拉','直腿硬拉','deadlift','romanian deadlift','rdl'],['腿','臀','背']);
// Match only complete movement names after stripping common equipment,
// angle and grip qualifiers. These suggestions never merge exercise IDs.
function suggested(name){
  const key=M.norm(name).replace(/[\s‐‑–—_-]/g,'').replace(/^isolateral/,'')
    .replace(/^\d+°/,'').replace(/^(宽距|窄距|对握|反手|正手|站姿|坐姿|斜握|窄握|宽握|单臂|单手)+/,'');
  if(/^(incline|decline|flat|superincline)?chestpress$|^(decline|incline|superincline)press$|^(上斜|下斜|平板)?(斜握|对握|正握|反握|窄握|宽握)?(哑铃|杠铃|史密斯|器械)?(卧推|推胸)$/.test(key))return ['肩','三头'];
  if(/^(哑铃|杠铃|史密斯|器械)?(肩推|推肩|推举)$|^(shoulderpress|实力推)$/.test(key))return ['三头'];
  if(/^(front)?latpulldown$|^(高位下拉|引体向上)$/.test(key))return ['二头'];
  if(/^(seated|sited|singlearm|singlehand|cable|low|high|machine|barbell|dumbbell|tbar)*row(宽正手|窄握)?$|^(俯身)?(杠铃|哑铃|绳索|器械)?(正手|反手)?划船$/.test(key))return ['二头','肩'];
  if(/^(哑铃|杠铃|史密斯)?(罗马尼亚|直腿|传统)?硬拉$/.test(key))return ['腿','臀','背'];
  if(/^双杠臂屈伸(开肘|窄握|宽握)?(三头|胸|胸部)?$/.test(key))return ['胸','肩','三头'];
  return [];
}
function secondary(state,e){
  const saved=state.exerciseSettings?.[e.id]?.secondaryMuscles;
  const values=saved??defaults.get(e.id)??defaults.get(M.exerciseId(e.name))??suggested(e.name);
  return M.MUSCLES.filter(m=>m!==e.muscle&&values.includes(m));
}
function includes(state,e,scope){
  if(scope.mode==='whole')return true;
  if(scope.mode==='ppl')return M.SPLITS.three[scope.split]?.muscles.includes(e.muscle)??false;
  return e.muscle===scope.muscle||(scope.related!==false&&secondary(state,e).includes(scope.muscle));
}
const rounded=(n,places=1)=>Number(n.toFixed(places));

// Return an actual set, with more reps breaking ties at the qualifying load.
function qualifying(sets,target,assisted){
  let best=null;
  for(const s of sets){
    if(s.reps<target)continue;
    if(!best||(assisted?s.weight<best.weight:s.weight>best.weight)||
        (s.weight===best.weight&&s.reps>best.reps))best=s;
  }
  return {weight:best.weight,reps:best.reps};
}
const valid=s=>L.kinds.includes(s.kind)&&T.comparable(s)&&s.reps>0&&
  (s.kind==='body'||(s.weight>0&&Number.isFinite(s.weight*s.reps)));
const timeOrder=(a,b)=>a.date.localeCompare(b.date)||(a.endedAt||0)-(b.endedAt||0);
const assistanceNote=s=>s.kind==='body'&&/(?:辅助|助力|assisted|assistance)/i.test(s.note||'');

// Each point compares only these two visits. A future workout cannot alter the
// target, chosen sets or change on an existing point.
function compare(first,visit,kind){
  const high=sets=>sets.reduce((n,s)=>Math.max(n,s.reps),0);
  const start=first.sets,end=visit.sets;
  let base,now,metric,target=null;
  if(kind==='body'){
    base={reps:high(start)};now={reps:high(end)};metric='bestReps';
  }else{
    const normal=R.estimated(start[0]);
    const estimation=sets=>normal&&M.bestSet(sets.filter(x=>x.reps>=2),'e1rm');
    const a=estimation(start),b=estimation(end);
    if(a&&b){
      base={weight:a.weight,reps:a.reps};now={weight:b.weight,reps:b.reps};metric='e1rm';
    }else{
      // For ordinary weights, a lighter back-off set must not raise the
      // threshold above the reps of the strongest representative set.
      const representative=(sets,estimate)=>{
        if(!normal)return high(sets);
        if(estimate)return estimate.reps;
        return sets.some(s=>s.reps>L.estimateRepLimit)?qualifying(sets,L.estimateRepLimit+1,false).reps:1;
      };
      target=Math.min(representative(start,a),representative(end,b));
      base=qualifying(start,target,kind==='assisted');
      now=qualifying(end,target,kind==='assisted');
      metric=base.weight===now.weight?'fixedReps':'target';
    }
  }
  function score(s){
    if(metric==='e1rm')return M.pairedValue(s.weight,s.reps,'e1rm');
    return metric==='target'?s.weight:s.reps;
  }
  const sign=kind==='assisted'&&metric==='target'?-1:1;
  const change=sign*(score(now)-score(base))/score(base)*100;
  return {date:visit.date,sessionId:visit.id,kind,metric,target,base,...now,change,
    value:rounded(change),sets:end.length,totalReps:end.reduce((n,s)=>n+s.reps,0)};
}
function scoreTrack({exercise,kind,variant,sessions}){
  // Keep a second, literal comparison to the preceding visit with the same
  // recorded load. When the baseline load differs, this reveals rep gains
  // even on a plateau in qualifying weight.
  const priorLoads=new Map();
  const points=sessions.map(v=>{
    const point=compare(sessions[0],v,kind);
    if(kind!=='body'){
      const prior=priorLoads.get(point.weight);
      if(prior)point.priorLoad=prior;
      const tops=new Map();
      for(const s of v.sets)tops.set(s.weight,Math.max(s.reps,tops.get(s.weight)||0));
      for(const [weight,reps] of tops)priorLoads.set(weight,{date:v.date,reps});
    }
    return point;
  });
  const last=points.at(-1);
  // A common rep threshold can change the reference set for the current comparison.
  const first={date:points[0].date,sessionId:points[0].sessionId,...last.base};
  const flagged=sessions.filter(s=>s.sets.some(assistanceNote)).map(s=>s.date);
  const {form,rom,equipmentVariant}=sessions[0].sets[0];
  return {exercise,kind,variant,form,rom,equipmentVariant,points,first,metric:last.metric,target:last.target,flagged,
    change:points.length>1?last.change:null};
}
function performance(sessions,eid,kind,variant=''){
  const visits=[];
  for(const {id,date,exercises,endedAt} of [...sessions].sort(timeOrder)){
    const sets=M.trendSets({exercises},eid,kind,variant).filter(valid);
    if(sets.length)visits.push({id,date,endedAt,sets});
  }
  return visits.length?scoreTrack({kind,variant,sessions:visits}):null;
}

// A weighted median interpolated between adjacent cumulative-weight midpoints.
// Share tied ranks equally so the result is independent of catalog order.
function median(entries){
  const sorted=[...entries].sort((a,b)=>a.change-b.change);
  const half=sorted.reduce((s,x)=>s+x.weight,0)/2;
  let sum=0,previous=0,last;
  for(let i=0;i<sorted.length;){
    let j=i+1,mass=sorted[i].weight;
    const value=sorted[i].change;
    // Equal ratios from different loads can differ by a few floating-point ulps.
    while(j<sorted.length&&Math.abs(sorted[j].change-value)<1e-9)mass+=sorted[j++].weight;
    const pad=mass/(j-i)/2;
    if(half<=sum+pad&&last!==undefined){
      return last+(value-last)*(half-previous)/(sum+pad-previous);
    }
    if(half<=sum+mass-pad)return value;
    sum+=mass;previous=sum-pad;last=value;i=j;
  }
  return last??null;
}
function weight(repeats,age){
  return Math.sqrt(Math.min(repeats,4))*30/(30+age);
}
function summarizeDays(days,tracks){
  const byId=new Map(days.map(d=>[d.sessionId,d])),exercises=new Map(),active=new Set();
  for(const track of tracks.values()){
    const row=scoreTrack(track),id=row.exercise.id;
    if(!exercises.has(id))exercises.set(id,{exercise:row.exercise,rows:[],change:null,count:0,repeats:0});
    const group=exercises.get(id);
    group.rows.push(row);
    for(const point of row.points.slice(1)){
      byId.get(point.sessionId).updates.push({group,row,point});
    }
  }
  // At most one vote per exercise, even for multiple grips on the same visit.
  const current=new Map();
  for(const day of days){
    const timestamp=Date.parse(day.date);
    for(const {group,row,point} of day.updates){
      active.add(group);
      if(group.lastId!==day.sessionId){
        group.lastId=day.sessionId;group.repeats++;group.lastDate=day.date;
      }
      if(!current.has(group))current.set(group,new Map());
      current.get(group).set(row,{change:point.change,time:timestamp});
    }
    for(const group of active){
      const variants=current.get(group);
      let total=0,sum=0;
      for(const item of variants.values()){
        const w=weight(1,(timestamp-item.time)/86400000);
        sum+=w*item.change;total+=w;
      }
      group.count=variants.size;
      group.change=sum/total;
      group.age=(timestamp-Date.parse(group.lastDate))/86400000;
      group.weight=weight(group.repeats,group.age);
    }
    day.compared=active.size;
    day.change=active.size?rounded(median(active)):null;
    delete day.updates;
  }
  return [...exercises.values()];
}

function summarize(state,sessions,scope){
  const catalog=new Map(state.catalog.filter(e=>includes(state,e,scope)).map(e=>[e.id,e]));
  const tracks=new Map(),days=[];
  let sets=0,reps=0,volume=0,loaded=0,excluded=0;
  const reasons={},ordered=R.unique(state,sessions);
  for(const session of ordered){
    const day={sessionId:session.id,date:session.date,sets:0,reps:0,volume:0,loaded:0,updates:[]};
    for(const entry of session.exercises){
      const exercise=catalog.get(entry.exerciseId);
      if(!exercise)continue;
      for(const raw of entry.sets){
        const why=R.reason(raw);
        if(why){excluded++;reasons[why]=(reasons[why]||0)+1;continue;}
        const s=R.normalized(raw,entry);
        day.sets++;day.reps+=s.reps;
        if(s.kind!=='body'&&s.kind!=='assisted'){
          day.volume+=s.weight*s.reps;day.loaded++;
        }
        const key=L.key(exercise.id,s);
        if(!tracks.has(key))tracks.set(key,{exercise,kind:s.kind,variant:s.variant||'',sessions:[]});
        const records=tracks.get(key).sessions;
        if(records.at(-1)?.id!==session.id){
          records.push({id:session.id,date:session.date,sets:[]});
        }
        records.at(-1).sets.push(s);
      }
    }
    if(!day.sets)continue;
    sets+=day.sets;reps+=day.reps;volume+=day.volume;loaded+=day.loaded;
    day.volume=day.loaded?rounded(day.volume,2):null;
    days.push(day);
  }
  const items=summarizeDays(days,tracks);
  const compared=days.at(-1)?.compared??0;
  const recent=items.filter(x=>x.count&&x.age<30).length;
  const improved=items.filter(x=>x.count&&rounded(x.change)>0).length;
  const declined=items.filter(x=>x.count&&rounded(x.change)<0).length;
  const counts={improved,declined,flat:compared-improved-declined,pending:items.length-compared};
  const trainingDays=new Set(days.map(x=>x.date)).size;
  return {days,items,sets,reps,loaded,trainingDays,reasons,volume:loaded?rounded(volume,2):null,excluded,counts,compared,recent,
    change:days.at(-1)?.change??null};
}

function curve(report,metric){
  const points=[];
  for(const d of report.days){
    if(d[metric]==null)continue;
    points.push({date:d.date,sessionId:d.sessionId,value:d[metric],compared:d.compared});
  }
  // Add the actual first observation used in a comparison as a zero reference.
  if(metric==='change'&&points.length){
    const baselines=new Set();
    for(const g of report.items)for(const row of g.rows)if(row.points.length>1)baselines.add(row.points[0].sessionId);
    const first=report.days.find(d=>baselines.has(d.sessionId));
    points.unshift({date:first.date,sessionId:first.sessionId,value:0,compared:0});
  }
  return points;
}
const formatter=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const fmt=n=>formatter.format(n);
const pct=n=>{const v=Number(n.toFixed(1))||0;return (v>0?'+':'')+fmt(v)+'%';};
function method(row){
  if(row.metric==='bestReps')return '自重 · 单组最多次数';
  if(row.metric==='fixedReps')return L.name(row.kind)+' · 同重量次数';
  const mode=row.kind==='side'?'单边':row.kind==='total'?'总重量':'原记录';
  if(row.metric==='target')return '至少 '+row.target+' 次 · '+(L.special(row.kind)?L.metric(row.kind):L.name(row.kind));
  return mode+' · 估算 1RM';
}
function priorText(p){
  if(!p.priorLoad)return '';
  const {date,reps}=p.priorLoad,delta=p.reps-reps;
  return '同重量 '+L.prefix(p.kind)+fmt(p.weight)+' kg · '+date.slice(5)+' 最多 '+reps+' 次 · '+
    (delta?'本次'+(delta>0?'多':'少')+Math.abs(delta)+'次':'本次持平');
}
function setText(row,p){
  if(row.kind==='body')return '单组 '+p.reps+' 次';
  return L.prefix(row.kind)+fmt(p.weight)+' kg × '+p.reps;
}
const explanation=[
  '同动作、重量方式和握法分别对比区间首次。普通重量两次都有合适的 2–10 次组时，比较最佳估算 1RM。若超过 10 次的组重量不低于候选组，则本次不估算。1 次是实测，部分行程或借力组不估算。',
  '不能估算时，用两次代表组中较低的次数作门槛，选达标最高重量。代表组优先取最佳估算组，无法估算则按实际完成的组比较。辅助和额外负重按共同能达到的最高次数选达标重量。辅助减少算进步，达标重量相同比次数。自重看单组最多次数。训练容量和总次数单独统计。',
  '同一动作的可比分项按日期加权平均，越近权重越高。整体取动作变化率的加权中位数（相邻权重中点间插值）。动作权重为可比复练次数的平方根（最多算 4 次），再乘 30 ÷ (30 + 距统计点天数)。首次只作起点。'
];
const api={secondary,includes,summarize,curve,fmt,pct,method,setText,priorText,performance,explanation};
if(node)module.exports=api;else global.MeowGroups=api;
})(typeof window!=='undefined'?window:globalThis);
