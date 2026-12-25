(function(global){
'use strict';
const node=typeof module!=='undefined'&&module.exports;
const L=node?require('./load.js'):global.MeowLoad;
const model=()=>node?require('./model.js'):global.MeowModel;
const owner=s=>s.userId??'local';
const owns=(state,row)=>row.userId==null||row.userId===owner(state);
const num=n=>n==null?'—':Number(n.toFixed(2)).toString();
const forms={strict:'严格',assisted:'借力',mixed:'严格与借力混合'};
const roms={full:'全程',partial:'部分行程'};
const fields=['rom','form','strictReps','failed','equipmentVariant'];
const strength=s=>!s.form||s.form==='strict';
const estimated=s=>strength(s)&&s.rom!=='partial'&&L.supportsEstimate(s.kind);
function validateSet(s){
 if(s.rom&&!Object.hasOwn(roms,s.rom)||s.form&&!Object.hasOwn(forms,s.form))throw Error('动作标准无效');
 if(s.failed!=null&&(!Number.isInteger(s.failed)||s.failed<0||s.failed>1000))throw Error('失败尝试应为 0–1000 次');
 if(s.form==='mixed'&&(!Number.isInteger(Number(s.reps))||!Number.isInteger(s.strictReps)||s.strictReps<1||s.strictReps>=s.reps))throw Error('混合组的严格次数须大于 0 且少于完成次数');
 if(s.form!=='mixed'&&s.strictReps!=null)throw Error('仅混合组可填写严格次数');
 if(s.equipmentVariant!=null&&(typeof s.equipmentVariant!=='string'||s.equipmentVariant.length>80))throw Error('器械变体最多 80 字');
}
function standard(s){
 return [s.equipmentVariant,roms[s.rom]||'行程未标记',forms[s.form]||'发力未标记',s.form==='mixed'?'严格 '+s.strictReps+' 次':'',s.failed?'失败 '+s.failed+' 次':''].filter(Boolean).join(' · ');
}
const hint=s=>/没触胸|未[完全]*触胸|借力|甩|辅助|失败|半程|动作变形/.test(s.note||'')?'备注可能涉及辅助、动作标准或失败，请核对':'';
const strictCount=s=>s.form==='strict'?s.reps:s.form==='mixed'?s.strictReps:s.form==='assisted'?0:null;
function kg(s){
 if(!Number.isFinite(s.weight))return null;
 if(s.unit==='kg')return s.weight;
 if(['lb','lbs'].includes(s.unit))return s.weight*.45359237;
 if(s.unit==='g')return s.weight/1000;
 return null;
}
function reason(s){
 if(s.type==='warmup')return '热身组';
 if(s.type==='drop')return '递减组';
 if(s.complex||s.sideReps?.right!=null||s.sideReps?.left!=null)return '左右侧或复杂组';
 if(s.type!==undefined&&s.type!=='working')return '未知组型';
 if(!L.kinds.includes(s.kind))return '重量方式未知';
 if(!Number.isInteger(s.reps)||s.reps<=0)return '缺少完成次数';
 if(s.kind!=='body'){
  if(!s.unit)return '单位未注明';
  if(!Number.isFinite(s.weight))return '重量未记录';
  if(kg(s)==null)return '未知单位';
  if(!(kg(s)>0&&Number.isFinite(kg(s)*s.reps)))return '无有效正重量';
 }
 return '';
}
function normalized(s,entry){
 const equipmentVariant=s.equipmentVariant||entry?.equipmentVariant||'';
 const copy={...s,equipmentVariant};
 if(s.kind!=='body'&&kg(s)!=null){copy.weight=kg(s);copy.unit='kg';}
 return copy;
}
const scope=s=>[s.kind,s.variant||'',s.equipmentVariant||'',s.rom||'',s.form||''];
const key=s=>JSON.stringify(scope(s));
const units=s=>s.kind!=='body'&&s.kind!=='assisted';
const single=s=>!s?null:s.kind==='body'?s.reps:s.weight;
const delta=(current,base)=>base>0&&Number.isFinite(current)?(current-base)*100/base:null;
const ordered=(a,b)=>a.date.localeCompare(b.date)||(a.endedAt||a.startedAt||0)-(b.endedAt||b.startedAt||0);
function unique(state,sessions,to='9999-12-31'){
 const seen=new Set();
 return sessions.filter(s=>owns(state,s)&&s.date<=to&&!seen.has(s.id)&&seen.add(s.id)).sort(ordered);
}
function collect(state,sessions,eid){
 const rows=[],excluded={};
 for(const session of unique(state,sessions)){
  session.exercises.forEach((entry,entryIndex)=>{
   if(entry.exerciseId!==eid)return;
   entry.sets.forEach((raw,index)=>{
    const why=reason(raw);
    if(why){excluded[why]=(excluded[why]||0)+1;return;}
    rows.push({...normalized(raw,entry),date:session.date,sessionId:session.id,index,entryIndex});
   });
  });
 }
 return {rows,excluded};
}
function choose(list,kind,score=single){
 return list.reduce((a,b)=>!a||L.better(kind,score(b),score(a))||score(a)===score(b)&&b.reps>a.reps?b:a,null);
}
function detail(state,sessions,eid,c,opts={}){
 const {rows,excluded}=collect(state,sessions,eid);
 const selected=rows.filter(s=>key(s)===key(c));
 const visits=new Map();
 for(const s of selected){
  if(!visits.has(s.sessionId))visits.set(s.sessionId,{date:s.date,sessionId:s.sessionId,sets:[]});
  visits.get(s.sessionId).sets.push(s);
 }
 const points=[],estimates=[];
 const available=[],loads=new Set();
 const target=opts.target??8;
 for(const p of visits.values()){
  const r=p.sets.map(s=>({...s,completed:s.reps,reps:opts.strict?strictCount(s):s.reps})).filter(s=>s.reps>0);
  if(!r.length)continue;
  r.forEach(s=>{available.push(s);if(s.kind!=='body')loads.add(s.weight);});
  const total=p.sets.reduce((t,x)=>t+x.reps,0);
  const volume=units(c)?p.sets.reduce((t,x)=>t+x.weight*x.reps,0):null;
  const best=choose(r,c.kind);
  const qualified=choose(r.filter(x=>x.reps>=target),c.kind);
  const maxReps=Math.max(...r.map(s=>s.reps));
  const est=estimated(c)?model().bestSet(r.filter(x=>x.reps>=2),'e1rm'):null;
  const estimate=est?model().pairedValue(est.weight,est.reps,'e1rm'):null;
  if(est)estimates.push({...est,date:p.date,sessionId:p.sessionId,value:estimate});
  points.push({...p,best,qualified,estimate,est,total,volume,maxReps,selected:r});
 }
 const current=points.at(-1),last=points.at(-2),earlier=points.slice(0,-1);
 const history=current&&opts.history?detail(state,unique(state,state.sessions,current.date),eid,c,{...opts,history:false}):null;
 function baseline(all,value,lower=false){
  if(all.length<2)return null;
  if(opts.basis==='first')return all[0];
  if(opts.basis!=='best')return all.at(-2);
  return all.slice(0,-1).filter(x=>value(x)!=null).sort((a,b)=>(lower?1:-1)*(value(a)-value(b)))[0]||null;
 }
 const load=opts.load??current?.best.weight;
 const fixed=points.map(p=>{
  const a=p.selected.filter(x=>x.weight===load);
  const total=a.reduce((sum,x)=>sum+x.completed,0);
  return {date:p.date,sessionId:p.sessionId,reps:a.map(x=>x.reps),rests:a.map(x=>x.restSec??null),total,
    max:a.length?Math.max(...a.map(s=>s.reps)):null,volume:units(c)?load*total:null};
 }).filter(p=>p.max!=null);
 const previous=baseline(fixed,x=>x.max);
 const met=points.map(x=>x.qualified).filter(Boolean);
 const assisted=c.kind==='assisted',thresholdBase=baseline(met,x=>x.weight,assisted);
 const selectedBase=baseline(points,x=>single(x.best),assisted);
 return {points,current,last,earlier,best:choose(available,c.kind),historyBest:history?.best||choose(available,c.kind),single:c.kind==='body'?null:choose(available.filter(s=>s.reps===1),c.kind),
  excluded,estimates,load,loads:[...loads].sort((a,b)=>a-b),base:selectedBase,
  fixed:{points:fixed,base:previous,delta:previous?fixed.at(-1).max-previous.max:null},
  threshold:{points:met,target,base:thresholdBase,less:assisted&&thresholdBase?thresholdBase.weight-met.at(-1).weight:null},
  weightDelta:delta(current?.best.weight,selectedBase?.best.weight),
  repsDelta:delta(current?.maxReps,baseline(points,p=>p.maxReps)?.maxReps),
  volumeDelta:delta(current?.volume,baseline(points,p=>p.volume)?.volume),
  totalDelta:delta(current?.total,baseline(points,p=>p.total)?.total),
  estimateDelta:delta(current?.estimate,baseline(points,p=>p.estimate)?.estimate)};
}
function describe(s){
 return s?[s.date,s.kind==='body'?'自重':L.prefix(s.kind)+num(s.weight)+' kg','× '+s.reps+' 次'].join(' '):'未记录';
}
function reportLines(state,sessions,eid,choice){
 const r=detail(state,sessions,eid,choice),p=r.current;
 if(!p)return [];
 const lines=['区间最好实际组 '+describe(r.best)+' · 上次 '+describe(r.last?.best)+' · 最近 '+describe(p.best),
  '最近 '+p.sets.length+' 组，完成 '+p.total+' 次，容量 '+(p.volume==null?'不适用':num(p.volume)+' kg·次')];
 if(L.supportsEstimate(choice.kind)){
  lines.push('单次实测 '+describe(r.single)+' · 最近估算 1RM '+(p.estimate==null?'不适用':num(p.estimate)+' kg')+
    (choice.rom==='full'&&choice.form==='strict'?'（严格全程）':'（非严格全程认证）'));
 }
 if(choice.kind!=='body'){
  const f=r.fixed.points.at(-1);
  if(f)lines.push('固定 '+L.prefix(choice.kind)+num(r.load)+' kg · '+f.reps.join(' / ')+' 次 · 组后休息 '+f.rests.map(x=>x==null?'未记录':x+' 秒').join(' / '));
  const q=r.threshold.points.at(-1);
  if(q)lines.push('至少 8 次的'+(choice.kind==='assisted'?'最少辅助':'最高记录重量')+' · 最近达标 '+describe(q));
 }
 return lines;
}
function preview(state,g,today){
 const G=node?require('./goals.js'):global.MeowGoals;
 return G.evaluate(state,g,today).checks.filter(r=>r.conflict&&r.inPlan&&r.exerciseId===g.exerciseIds[0]);
}
function resolve(state,ref){
 const s=[...state.sessions,state.active].find(v=>v&&v.id===ref.sessionId&&owns(state,v));
 const e=s?.exercises[ref.entryIndex],set=e?.sets[ref.index];
 if(!set||e.exerciseId!==ref.exerciseId||(ref.setId&&set.id!==ref.setId))throw Error('记录已变更，请重新核对');
 return {s,set};
}
function correct(state,g,refs,now=Date.now()){
 if(!refs.length||!owns(state,g))throw Error('请选择要核对的组');
 const selected=refs.map(ref=>{
  const {set,s}=resolve(state,ref);
  if(!g.exerciseIds.includes(ref.exerciseId)||set.kind!==ref.kind||set.kind===g.kind||
   !['recorded','total'].includes(set.kind)||!['recorded','total'].includes(g.kind)||
   kg(set)!==ref.weight||set.reps!==ref.completed)throw Error('成绩已变更，未修正');
  return {s,set,ref};
 });
 if(new Set(selected.map(x=>x.ref.exerciseId)).size!==1)throw Error('每次只能核对一个动作');
 state.loadReview={userId:owner(state),time:now,rows:selected.map(({ref})=>({
  sessionId:ref.sessionId,exerciseId:ref.exerciseId,entryIndex:ref.entryIndex,index:ref.index,setId:ref.setId,from:ref.kind,to:g.kind}))};
 for(const {set,s} of selected){set.kind=g.kind;set.editedAt=s.modifiedAt=now;}
}
function undo(state,now=Date.now()){
 const a=state.loadReview;
 if(!a||!owns(state,a))throw Error('没有可撤销的核对');
 const changes=a.rows.map(r=>({...resolve(state,r),r}));
 for(const {set,r} of changes)if(set.kind!==r.to)throw Error('重量方式已改变，无法撤销');
 for(const {s,set,r} of changes){set.kind=r.from;set.editedAt=s.modifiedAt=now;}
 delete state.loadReview;
}
function focus(state){
 const active=(state.goals||[]).filter(g=>!g.archived&&owns(state,g)).flatMap(g=>g.exerciseIds);
 return [...new Set([...active,...(state.preferences.focusExercises||[])])];
}
function excludedText(reasons){return Object.entries(reasons).map(([k,v])=>k+' '+v+' 组').join(' · ');}
const api={reportLines,owner,owns,key,kg,estimated,reason,normalized,strictCount,standard,fields,forms,roms,hint,validateSet,unique,collect,detail,num,delta,preview,correct,undo,focus,excludedText};
if(node)module.exports=api;else global.MeowRecords=api;
})(typeof window!=='undefined'?window:globalThis);
