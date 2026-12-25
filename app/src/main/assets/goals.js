(function(global){
'use strict';
const R=typeof module!=='undefined'&&module.exports?require('./records.js'):global.MeowRecords;
const L=typeof module!=='undefined'&&module.exports?require('./load.js'):global.MeowLoad;
// Progress is derived from saved sets on every read, so edits, imports and abandoned
// workouts cannot leave stale achievements behind. No predicted lift counts as a win.
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const day=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const days=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
const dateAt=(start,n)=>new Date(Date.parse(start+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const round=n=>Math.round(n*100)/100;
function validate(state){
 if(state.goals===undefined)return;
 if(!Array.isArray(state.goals)||state.goals.length>1000)throw Error('力量目标格式无效');
 const ids=new Set();
 for(const g of state.goals){
  if(!g||typeof g.id!=='string'||!g.id||ids.has(g.id)||!Array.isArray(g.exerciseIds)||!g.exerciseIds.length||new Set(g.exerciseIds).size!==g.exerciseIds.length||g.exerciseIds.some(id=>!state.catalog.some(e=>e.id===id&&e.muscle===g.muscle))||!L.kinds.includes(g.kind)||typeof g.variant!=='string'||g.variant.length>100||typeof g.title!=='string'||!g.title.trim()||g.title.length>100||typeof g.note!=='string'||g.note.length>2000||(g.kind==='body'?g.targetWeight!=null:!Number.isFinite(g.targetWeight)||g.targetWeight<=0||g.targetWeight>5000)||!Number.isInteger(g.targetReps)||g.targetReps<1||g.targetReps>1000||!dateOK(g.startDate)||!dateOK(g.deadline)||g.deadline<=g.startDate||!Number.isFinite(g.createdAt)||g.createdAt<0||!Number.isFinite(g.modifiedAt)||g.modifiedAt<0||typeof g.archived!=='boolean')throw Error('力量目标内容无效，请检查动作、重量、次数与日期');
  if(!R.owns(state,g)||['anyGrip','requireFull','requireStrict'].some(k=>g[k]!=null&&typeof g[k]!=='boolean')||g.equipmentVariant!=null&&(typeof g.equipmentVariant!=='string'||g.equipmentVariant.length>80))throw Error('目标条件无效');
  ids.add(g.id);
 }
}
function create(state,input,now=Date.now()){
 if(!R.owns(state,input))throw Error('目标不属于当前用户');
 const old=(state.goals||[]).find(g=>g.id===input.id);
 const g={id:old?.id||input.id||global.crypto?.randomUUID?.()||`goal-${now}-${Math.random().toString(36).slice(2)}`,muscle:input.muscle,exerciseIds:[...input.exerciseIds],kind:input.kind,variant:(input.variant||'').trim(),title:input.title.trim(),note:(input.note||'').trim(),userId:R.owner(state),anyGrip:input.anyGrip??(state.trackingRevision===2?!input.variant:undefined),requireFull:!!input.requireFull,requireStrict:!!input.requireStrict,equipmentVariant:input.equipmentVariant||'',targetWeight:input.kind==='body'&&(input.targetWeight==null||input.targetWeight==='')?null:Number(input.targetWeight),targetReps:Number(input.targetReps),startDate:input.startDate,deadline:input.deadline,createdAt:old?.createdAt??now,modifiedAt:now,archived:old?.archived||false};
 validate({...state,goals:[...(state.goals||[]).filter(v=>v.id!==g.id),g]});return g;
}
function upsert(state,input,now=Date.now()){const g=create(state,input,now);state.goals=state.goals||[];const at=state.goals.findIndex(v=>v.id===g.id);if(at<0)state.goals.push(g);else state.goals[at]=g;return g;}
function archive(state,id,value=true,now=Date.now()){const g=(state.goals||[]).find(v=>v.id===id);if(!g)throw Error('找不到这个目标');g.archived=value;g.modifiedAt=now;}
function merge(local,incoming){const out=JSON.parse(JSON.stringify(local||[]));for(const g of incoming||[]){const at=out.findIndex(v=>v.id===g.id);if(at<0)out.push(JSON.parse(JSON.stringify(g)));else if(g.modifiedAt>out[at].modifiedAt)out[at]=JSON.parse(JSON.stringify(g));}return out;}
function check(g,raw,entry){
 const s=R.normalized(raw,entry),why=R.reason(raw),reasons=[];
 const completed=s.reps,strict=R.strictCount(s),reps=g.requireStrict?(strict??completed):completed;
 const conflict=g.kind!==s.kind&&[g.kind,s.kind].every(k=>k==='total'||k==='recorded');
 let uncertain=false,invalid=!!why;
 if(why)reasons.push(why);
 if(!g.anyGrip&&(s.variant||'')!==g.variant){invalid=true;reasons.push('握法不同');}
 if(g.equipmentVariant&&s.equipmentVariant!==g.equipmentVariant){
  if(!s.equipmentVariant){uncertain=true;reasons.push('器械变体未确认');}
  else {invalid=true;reasons.push('器械变体不同');}
 }
 if(s.kind!==g.kind){
  if(conflict){uncertain=true;reasons.push('核对重量方式');}
  else{invalid=true;reasons.push('重量方式不同');}
 }
 if(g.requireFull&&s.rom!=='full'){
  if(s.rom==='partial'){invalid=true;reasons.push('未达到全程要求');}
  else{uncertain=true;reasons.push('行程未确认');}
 }
 if(g.requireStrict&&strict==null){uncertain=true;reasons.push('严格次数未确认');}
 const enough=reps>=g.targetReps;
 if(!enough)reasons.push((g.requireStrict?'严格':'完成')+'次数不足，需 '+g.targetReps+' 次');
 const meets=g.kind==='body'||(g.kind==='assisted'?s.weight<=g.targetWeight:s.weight>=g.targetWeight);
 if(!meets)reasons.push(g.kind==='assisted'?'辅助超过上限':'重量未达标');
 const eligible=!invalid&&!uncertain&&(g.kind==='body'||enough);
 return {kind:s.kind,weight:s.weight,unit:s.unit,reps,completed,standard:R.standard(s),hint:R.hint(s),variant:s.variant||'',
  reasons,eligible,conflict:!why&&conflict,hit:eligible&&enough&&meets,candidate:!invalid&&uncertain&&meets&&enough};
}
function matches(g,eid,set){return g.exerciseIds.includes(eid)&&check(g,set).eligible;}
function evaluate(state,g,today=day(),history=false){
 if(!R.owns(state,g))throw Error('目标不属于当前用户');
 const sessions=R.unique(state,[...state.sessions,...(state.active?[state.active]:[])],today);
 const records=[],related=[],otherKinds=new Set(),checks=[],prior=[];
 const body=g.kind==='body',assisted=g.kind==='assisted',direction=assisted?-1:1;
 const target=body?g.targetReps:g.targetWeight;
 const reachedWeight=(value,limit=target)=>direction*(value-limit)>=0;
 const value=r=>body?r.reps:r.weight;
 const bestOf=list=>list.reduce((a,r)=>!a||direction*(value(r)-value(a))>0||value(r)===value(a)&&r.reps>a.reps?r:a,null);
 const muscles=new Set(state.catalog.filter(e=>e.muscle===g.muscle).map(e=>e.id));
 let excluded=0;
 for(const s of sessions){
  let muscleSets=0,matchedSets=0,candidateSets=0;
  const inPlan=s.date>=g.startDate&&s.date<=g.deadline;
  s.exercises.forEach((entry,entryIndex)=>{
   const linked=g.exerciseIds.includes(entry.exerciseId);
   if(muscles.has(entry.exerciseId)||linked)muscleSets+=entry.sets.length;
   if(!linked)return;
   entry.sets.forEach((set,index)=>{
    candidateSets++;
    const r={...check(g,set,entry),date:s.date,sessionId:s.id,exerciseId:entry.exerciseId,
      setId:set.id||null,index,entryIndex,active:s.id===state.active?.id,inPlan};
    if(!inPlan)r.reasons.unshift(s.date<g.startDate?'计划开始前':'计划截止后');
    checks.push(r);
    if(r.eligible&&s.date<g.startDate)prior.push(r);
    if((inPlan||history)&&r.eligible){matchedSets++;records.push(r);}
    else{
     excluded++;
     if((inPlan||history)&&set.kind!==g.kind&&set.kind!=='body'&&check({...g,kind:set.kind},set,entry).eligible)otherKinds.add(set.kind);
    }
   });
  });
  if(muscleSets||candidateSets||(s.muscles?.includes(g.muscle)&&s.exercises.some(e=>e.sets.length)))related.push({sessionId:s.id,date:s.date,title:s.title,muscleSets,matchedSets,candidateSets,active:s.id===state.active?.id,inPlan});
 }
 const candidates=checks.filter(x=>x.inPlan&&x.candidate);
 const best=bestOf(records),previous=bestOf(prior);
 const first=bestOf(records.filter(r=>r.date===records[0]?.date));
 const baseline=history?previous||first:first,attained=records.find(r=>r.hit)||null;
 const latest=bestOf(records.filter(r=>r.date===records.at(-1)?.date));
 const gap=best?round(Math.max(0,direction*(target-value(best)))):null;
 const duration=days(g.startDate,g.deadline),elapsed=Math.max(0,days(g.startDate,today)),daysLeft=days(today,g.deadline);
 const start=baseline&&value(baseline);
 const phase=baseline&&reachedWeight(start)?100:best&&baseline?round(Math.max(0,Math.min(100,(value(best)-start)/(target-start)*100))):null;
 const percent=assisted?phase:best?round(Math.min(100,value(best)/target*100)):null;
 const expected=baseline&&!reachedWeight(start)?round(start+(target-start)*Math.min(1,elapsed/Math.max(duration,1))):null;
 const status=attained?'achieved':today<g.startDate?'scheduled':daysLeft<0?'overdue':'active';
 const decision=attained?'achieved':candidates.length?'review':checks.some(x=>x.inPlan)?'active':'empty';
 const points=[];
 for(const r of records){
  const a=points.at(-1),point={date:r.date,value:value(r),sessionId:r.sessionId};
  if(a?.date!==r.date)points.push(point);
  else if(direction*(point.value-a.value)>0)points[points.length-1]=point;
 }
 const milestones=baseline&&!reachedWeight(start)?[.25,.5,.75,1].map((fraction,i)=>{
  const weight=i===3?target:(body?Math.ceil:round)(start+(target-start)*fraction);
  const date=dateAt(g.startDate,Math.round(duration*fraction)),reached=records.find(r=>reachedWeight(value(r),weight))||null;
  return {weight,date,reached,final:i===3};
 }).filter((m,i,a)=>m.weight!==a[i+1]?.weight):[{weight:target,date:g.deadline,reached:attained,final:true}];
 const since=related.filter(s=>s.inPlan),last30=related.filter(s=>days(s.date,today)<30);
 return {checks,previous,decision,candidates,otherKinds:[...otherKinds],best,latest,baseline,attained,percent,phase,gap,status,daysLeft,expected,
 requiredPerWeek:gap!==null&&daysLeft>0?round(gap/(daysLeft/7)):null,gain:best&&baseline?round(Math.max(0,direction*(value(best)-start))):null,
 points,milestones,related:[...related].reverse(),records,excluded,sessions:related.length,planSessions:since.length,
 planSets:since.reduce((n,s)=>n+s.muscleSets,0),goalDays:new Set(records.filter(r=>r.inPlan).map(r=>r.date)).size,last30:last30.length,late:!!attained&&attained.date>g.deadline};
}
// Preserve the pre-migration all-history API for schema-1 consumers. The app,
// notification tracking and reports always use the plan-period evaluator.
function progress(state,g,today=day()){return evaluate(state,g,today,!state.trackingRevision&&g.anyGrip===undefined);}
const statuses={achieved:'已达成',active:'进行中',review:'待核对',empty:'暂无记录'};
function describe(r){
 return r.date+' · 第 '+(r.index+1)+' 组 · '+L.name(r.kind)+' '+(r.kind==='body'?'':R.num(r.weight)+' '+(r.unit||'单位未注明')+' × ')+
   (r.completed??'未记录')+' 次 · '+(r.variant||'握法未标记')+' · '+r.standard+' · '+
   (r.reasons.join('、')||(r.hit?'达标':'已计入'))+(r.hint?' · '+r.hint:'');
}
function markdown(state,goals=state.goals||[],today=day()){
 const rows=['## 力量目标与自动追踪','按各自计划期核对至 '+today+'，含训练中已保存的有效组。不使用估算最大力量。'];
 for(const g of goals.filter(x=>!x.archived&&R.owns(state,x))){
  const p=evaluate(state,g,today),body=g.kind==='body';
  const spec=(body?'自重':(g.kind==='assisted'?'辅助不超过 ':'')+g.targetWeight+' kg ×')+' '+g.targetReps+' 次';
  rows.push('','### '+g.title,g.startDate+' 至 '+g.deadline+' · '+g.exerciseIds.map(id=>state.catalog.find(e=>e.id===id)?.name).join(' / '),
   [L.name(g.kind),spec,g.anyGrip?'任意握法':g.variant||'未标记握法',g.equipmentVariant,g.requireFull?'要求全程':'',g.requireStrict?'要求严格':''].filter(Boolean).join(' · '),
   statuses[p.decision]+(p.attained?' · 首次达成 '+describe(p.attained):''),
   '计划内最好 '+(p.best?describe(p.best):'暂无符合记录')+' · 还差：'+(p.gap==null?'未知':p.gap+(body?' 次':' kg')),
   '阶段里程碑',...p.milestones.map(m=>'- '+m.date+' · '+m.weight+(body?' 次':' kg')+' · '+(m.reached?.date||'未达成')),
   '计划期训练 '+p.planSessions+' 场 · 符合口径 '+p.goalDays+' 天','逐组核对',...p.checks.map(r=>'- '+describe(r)));
 }
 return rows.join('\n')+'\n';
}
const api={dateOK,days,dateAt,validate,create,upsert,archive,merge,check,describe,statuses,evaluate,matches,progress,markdown};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else global.MeowGoals=api;
})(typeof window!=='undefined'?window:globalThis);
