(function(global){
'use strict';
const Records=typeof module!=='undefined'&&module.exports?require('./records.js'):global.MeowRecords;
const Measures=typeof module!=='undefined'&&module.exports?require('./measures.js'):global.MeowMeasures;
const L=typeof module!=='undefined'&&module.exports?require('./load.js'):global.MeowLoad;
const Timer=typeof module!=='undefined'&&module.exports?require('./timer.js'):global.MeowTimer;
const Goals=typeof module!=='undefined'&&module.exports?require('./goals.js'):global.MeowGoals;
const Training=typeof module!=='undefined'&&module.exports?require('./training.js'):global.MeowTraining;
const Edit=typeof module!=='undefined'&&module.exports?require('./edit.js'):global.MeowEdit;
const Plan=typeof module!=='undefined'&&module.exports?require('./plan.js'):global.MeowPlan;
const Cardio=typeof module!=='undefined'&&module.exports?require('./cardio.js'):global.MeowCardio;
const MUSCLES=['胸','背','腿','肩','二头','三头','臀','小腿','核心'];
const SPLITS={three:[{name:'推日',muscles:['胸','肩','三头']},{name:'拉日',muscles:['背','二头']},{name:'腿日',muscles:['腿','臀','小腿']}],five:[{name:'胸',muscles:['胸']},{name:'背',muscles:['背']},{name:'腿',muscles:['腿','臀','小腿']},{name:'肩',muscles:['肩']},{name:'手臂',muscles:['二头','三头']}]};
const clone=v=>JSON.parse(JSON.stringify(v));
const hash=s=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(16);};
const id=()=>global.crypto?.randomUUID?.()||`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const day=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const norm=s=>String(s).normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const exerciseId=name=>'ex-'+hash(norm(name));
function blank(){return {app:'meow-move',schema:1,catalog:[],sessions:[],sources:[],goals:[],templates:[],exerciseSettings:{},preferences:{split:'three',muscles:['胸','肩','三头'],weeklyGoal:3,restNotifications:false,restSound:false},restTimer:Timer.blank(),active:null};}
function parseSet(raw){
 const line=raw.replace(/^\d+[.、)]\s*/,'').replace(/，/g,',').trim();
 const kg=line.match(/(\d+(?:\.\d+)?)\s*kg/i),num=line.match(/(\d+(?:\.\d+)?)\s*(?:\([^)]*\))?\s*\*/);
 const explicit=kg&&/^(?:器械)?辅助\s*\d/i.test(line)?'assisted':
  kg&&/^(?:自重\s*\+?\s*)?(?:额外)?负重\s*\+?\s*\d/i.test(line)?'weighted':null;
 const body=!explicit&&/自重/.test(line),reps=line.match(/\*\s*(\d+)/),rest=line.match(/(\d+(?:\.\d+)?)\s*\.?\s*min/i);
 const right=line.match(/right\s*\*\s*(\d+)/i),left=line.match(/left\s*\*\s*(\d+)/i);
 const complex=Boolean(right||left||/\+/.test((explicit==='weighted'?line.slice(kg.index):line).replace(/\([^)]*\)/g,'')));
 const notes=[...line.matchAll(/[（(]([^）)]*)[）)]/g)].map(m=>m[1]);
 const trailing=line.split(',').slice(1).join(',').replace(/\d+(?:\.\d+)?\s*\.?\s*min/i,'').replace(/[（(][^）)]*[）)]/g,'').trim();if(trailing)notes.push(trailing);
 return {id:id(),weight:body?null:kg?Number(kg[1]):num?Number(num[1]):null,unit:body?null:kg?'kg':null,kind:explicit||(body?'body':/单边/.test(line)?'side':/杠铃\s*\d+\s*kg\s*\+/.test(line)?'total':'recorded'),reps:complex?null:reps?Number(reps[1]):null,restSec:rest?Math.round(Number(rest[1])*60):null,feeling:'',note:notes.join('；'),variant:line.match(/^(反手|正手)/)?.[1]||'',complex,sideReps:right||left?{right:right?Number(right[1]):null,left:left?Number(left[1]):null}:null,raw};
}
function parseNote(text,sourceId){
 if(typeof text!=='string'||!text.trim())throw Error('笔记内容为空');
 const lines=text.replace(/\r\n/g,'\n').split('\n').map(s=>s.trim()).filter(Boolean),title=lines[0].replace(/^#+\s*/,'');
 const dt=title.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);if(!dt)throw Error('笔记标题需要日期，例如 练胸 2/10/2026');
 const yyyy=Number(dt[3])<100?2000+Number(dt[3]):Number(dt[3]),mm=Number(dt[2]),dd=Number(dt[1]);const date=`${yyyy}-${String(mm).padStart(2,'0')}-${String(dd).padStart(2,'0')}`;
 if(day(new Date(yyyy,mm-1,dd))!==date)throw Error('笔记日期无效');
 const muscle=title.includes('二头')?'二头':title.includes('三头')?'三头':MUSCLES.find(m=>title.includes('练'+m))||'核心';
 const source=sourceId||'note-'+hash(text),entries=[],catalog=[],sessionNotes=[];let current=null;
 for(let n=1;n<lines.length;n++){
  const line=lines[n];if(/^\d+[.、)]/.test(line)){if(!current){sessionNotes.push(line);continue;}const set=parseSet(line);if(current.kind==='side'&&set.kind!=='body'&&!L.special(set.kind))set.kind='side';current.sets.push(set);continue;}
  if(n+1<lines.length&&/^\d+[.、)]/.test(lines[n+1])){
   const notes=[...line.matchAll(/[（(]([^）)]*)[）)]/g)].map(m=>m[1]);
   // Parenthesized machine identifiers remain in the name; subjective notes move to exercise notes.
   const name=line.replace(/[（(]([^）)]*)[）)]/g,(a,b)=>/弱|酸|差距|出力|控制|借力|单边|kg/i.test(b)?'':a).trim();
   const eid=exerciseId(name);let em=muscle;if(/glute|臀/i.test(name))em='臀';if(/extension/i.test(name)&&muscle==='背')em='背';
   current={exerciseId:eid,sets:[],note:notes.filter(s=>!/单边.*kg/i.test(s)).join('；'),kind:/单边/.test(line)?'side':'recorded'};entries.push(current);catalog.push({id:eid,name,muscle:em,defaultKind:current.kind,archived:false});
  }else sessionNotes.push(line);
 }
 if(!entries.length)throw Error('没有找到动作和组数，请检查笔记格式');
 for(const e of entries){if(e.sets.length&&e.sets.every(s=>s.kind===e.sets[0].kind&&(s.kind==='body'||L.special(s.kind)))){e.kind=e.sets[0].kind;catalog.find(c=>c.id===e.exerciseId).defaultKind=e.kind;}}
 return {catalog,source:{id:source,title,date,raw:text},session:{id:'session-'+source,date,title,muscles:[muscle],startedAt:null,endedAt:null,imported:true,sourceId:source,exercises:entries,note:sessionNotes.join('\n')}};
}
function addNote(state,text,sourceId){const p=parseNote(text,sourceId);if(state.sources.some(s=>s.raw===text||s.id===p.source.id))return false;
 for(const c of p.catalog)if(!state.catalog.some(e=>e.id===c.id))state.catalog.push(c);
 state.sessions.push(p.session);state.sources.push(p.source);return true;
}
function latest(state,eid){return [...state.sessions].sort((a,b)=>b.date.localeCompare(a.date)||(b.endedAt||0)-(a.endedAt||0)).flatMap(s=>s.exercises.filter(e=>e.exerciseId===eid).map(e=>({session:s,entry:e})))[0]||null;}
function draft(state,eid){
 const e=state.catalog.find(e=>e.id===eid),entry=state.active?.exercises.find(e=>e.exerciseId===eid);
 const old=latest(state,eid)?.entry.sets||[],index=entry?.sets.length||0;
 const base=old[index]||old.at(-1),prev=entry?.sets.at(-1),p=Training.plan(state,eid);
 // Explicit exercise defaults and prescriptions override history. Never put an
 // assistance value into an added-load field, even after a warmup or template.
 const kind=prev?.kind||(p.enabled?p.kind:e?.kindChangedAt?e.defaultKind:base?.kind)||e?.defaultKind||'recorded';
 const variant=prev?.variant??(p.enabled?p.variant:base?.variant)??'';
 const same=x=>x.kind===kind&&(x.variant||'')===variant&&!x.complex;
 const match=base&&same(base)?base:old.filter(same).at(-1);
 const weight=kind==='body'?'':prev?.unit==='kg'?prev.weight:p.kind===kind&&Number.isFinite(p.weight)?p.weight:match?.unit==='kg'?match.weight:'';
 return {weight,reps:prev?.reps??match?.reps??(p.enabled?p.minReps:''),restSec:p.restSec??base?.restSec??150,
  kind,feeling:'',note:'',variant,unit:'kg',type:'working',rir:null};
}
function changeKind(state,kind){
 const a=state.active,d=a?.draft;
 if(!d||!L.kinds.includes(kind))throw Error('请选择重量方式');
 if(d.kind===kind)return;
 const same=x=>x.kind===kind&&(x.variant||'')===d.variant&&!x.complex;
 const current=a.exercises.find(e=>e.exerciseId===a.currentExerciseId);
 const prev=current.sets.filter(same).at(-1)||latest(state,a.currentExerciseId)?.entry.sets.filter(same).at(-1);
 d.kind=kind;
 d.weight=kind!=='body'&&prev?.unit==='kg'?prev.weight:'';
}
function bodyPeers(entry,index){
 const target=entry.sets[index];
 if(!target||target.complex||target.kind!=='body')return [];
 return entry.sets.filter(x=>x!==target&&x.kind==='body'&&!x.complex&&x.type===target.type&&(x.variant||'')===(target.variant||''));
}
function correctPeers(entry,index,kind,weight,now){
 if(!L.special(kind)||!L.valid(kind,weight))throw Error('请填写大于 0 的公斤数');
 for(const x of bodyPeers(entry,index))Object.assign(x,{kind,weight:Number(weight),unit:'kg',editedAt:now});
}
function begin(state,muscles,eids=[]){if(state.active)return state.active;state.active={id:id(),date:day(),muscles:clone(muscles),startedAt:Date.now(),endedAt:null,title:muscles.join('＋')+'训练',exercises:eids.map(eid=>({exerciseId:eid,sets:[],note:''})),currentExerciseId:eids[0]||null,draft:null,restUntil:0,note:''};if(eids[0])state.active.draft=draft(state,eids[0]);return state.active;}
function select(state,eid){if(!state.active)begin(state,state.preferences.muscles,[eid]);const a=state.active;a.drafts=a.drafts||{};if(a.currentExerciseId&&a.draft)a.drafts[a.currentExerciseId]=clone(a.draft);if(!a.exercises.some(e=>e.exerciseId===eid))a.exercises.push({exerciseId:eid,sets:[],note:''});a.currentExerciseId=eid;a.draft=clone(a.drafts[eid]||draft(state,eid));}
function complete(state){const a=state.active;if(!a||!a.currentExerciseId)throw Error('请先选择动作');const d=a.draft;
 if(L.special(d.kind)&&!L.valid(d.kind,d.weight))throw Error('请填写大于 0 的'+L.field(d.kind)+'，无辅助或负重请选自重');
 if(!L.kinds.includes(d.kind)||d.reps===''||!Number.isInteger(Number(d.reps))||Number(d.reps)<1||Number(d.reps)>1000||!L.valid(d.kind,d.weight)||!Number.isInteger(Number(d.restSec))||Number(d.restSec)<0||Number(d.restSec)>3600)throw Error('请填写有效的重量、次数与休息时间');
 if(d.type!==undefined&&!Object.hasOwn(Training.TYPES,d.type)||d.rir!==undefined&&d.rir!==null&&d.rir!==''&&(!Number.isInteger(Number(d.rir))||Number(d.rir)<0||Number(d.rir)>5))throw Error('组类型或剩余次数无效');
 const eid=a.currentExerciseId,s={type:d.type||'working',rir:d.rir===undefined||d.rir===null||d.rir===''?null:Number(d.rir),superGroup:a.exercises.find(e=>e.exerciseId===eid).plan?.group||null,id:id(),weight:d.kind==='body'?null:Number(d.weight),unit:d.kind==='body'?null:'kg',reps:Number(d.reps),kind:d.kind,restSec:Number(d.restSec),feeling:d.feeling||'',note:d.note||'',variant:d.variant||'',complex:false,sideReps:null,raw:null,recordedAt:Date.now()};
 for(const field of Records.fields)if(d[field]!=null&&d[field]!=='')s[field]=d[field];
 Records.validateSet(s);
 a.exercises.find(e=>e.exerciseId===a.currentExerciseId).sets.push(s);state.restTimer=s.restSec>0?Timer.start(state.restTimer||Timer.blank(),s.restSec,Date.now(),a.id):Timer.reset(state.restTimer||Timer.blank());a.restUntil=state.restTimer.endAt;a.draft=draft(state,a.currentExerciseId);if(a.drafts)a.drafts[a.currentExerciseId]=clone(a.draft);Training.afterSet(state,eid,s,api,Timer);return s;
}
function finish(state){const a=state.active;if(!a)throw Error('没有正在进行的训练');const entries=a.exercises.filter(e=>e.sets.length);if(a.cardioTimer)throw Error('请先保存或取消有氧计时');if(!entries.length&&!a.cardio?.length)throw Error('先记录至少一组力量或一段有氧，或放弃这次空训练');const result={...clone(a),exercises:entries,endedAt:Date.now()};if(!entries.length){result.title='有氧训练';result.muscles=[];}delete result.currentExerciseId;delete result.draft;delete result.drafts;delete result.restUntil;state.sessions.push(result);if(state.restTimer?.sessionId===a.id)state.restTimer=Timer.reset(state.restTimer);state.active=null;return result;}
// An untimed, manually entered workout has no invented start or finish time.
function saveCardio(state,{session=null,entryId=null,date=day(),value},now=Date.now()){
 Cardio.check(value);
 if(session&&session!==state.active&&!state.sessions.includes(session))throw Error('找不到这次训练');
 if(!session){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||day(new Date(date+'T12:00:00'))!==date||date>day(new Date(now)))throw Error('请选择今天或之前的有效日期');
  if(entryId)throw Error('找不到有氧记录');
  session={id:id(),date,title:'有氧训练',muscles:[],exercises:[],startedAt:null,endedAt:null,note:''};
  state.sessions.push(session);
 }
 const list=session.cardio||[];
 const x={...value,id:entryId||id()};
 if(entryId){
  const at=list.findIndex(e=>e.id===entryId);
  if(at<0)throw Error('找不到有氧记录');
  list[at]=x;
 }else list.push(x);
 session.cardio=list;
 session.modifiedAt=now;
 return session;
}
function removeCardio(state,session,entryId,now=Date.now()){
 if(!session||session!==state.active&&!state.sessions.includes(session)||!session.cardio?.some(x=>x.id===entryId))throw Error('找不到有氧记录');
 if(session!==state.active&&session.cardio.length===1&&!session.exercises.length)throw Error('只剩这一段有氧，请在编辑中删除整次训练');
 session.cardio=session.cardio.filter(x=>x.id!==entryId);
 if(!session.cardio.length)delete session.cardio;
 session.modifiedAt=now;
}
function weekStart(now=new Date()){const n=new Date(now.getFullYear(),now.getMonth(),now.getDate());n.setDate(n.getDate()-((n.getDay()+6)%7));return day(n);}
function weekly(state,now=new Date()){const from=weekStart(now),to=day(now);return state.sessions.filter(s=>s.date>=from&&s.date<=to).length;}
function stats(state,from='',to='9999-12-31'){const sessions=state.sessions.filter(s=>s.date>=from&&s.date<=to),muscles={};let sets=0;for(const s of sessions)for(const entry of s.exercises){sets+=entry.sets.length;const m=state.catalog.find(e=>e.id===entry.exerciseId)?.muscle||'其他';muscles[m]=(muscles[m]||0)+entry.sets.length;}return {sessions:sessions.length,sets,muscles};}
function loads(sessions,eid,kind,variant=''){
 const weights=new Set();
 for(const s of sessions)for(const e of s.exercises)if(e.exerciseId===eid)
  for(const x of e.sets)if(x.kind===kind&&(x.variant||'')===variant&&Training.comparable(x))weights.add(x.weight);
 return [...weights];
}
function trendSets(session,eid,kind,variant){
 return session.exercises.filter(e=>e.exerciseId===eid).flatMap(e=>e.sets)
  .filter(x=>x.kind===kind&&(x.variant||'')===variant&&Training.comparable(x)&&x.reps>0);
}
// The highest rep target reached in every session keeps the initial chart comparable.
function repTargets(sessions,eid,kind,variant=''){
 const levels=new Set();
 let common=null,count=0,highest=0;
 for(const s of sessions){
  let max=0;
  for(const x of trendSets(s,eid,kind,variant)){
   levels.add(x.reps);
   max=Math.max(max,x.reps);
  }
  if(max){
   count++;
   highest=Math.max(highest,max);
   common=common===null?max:Math.min(common,max);
  }
 }
 // Offer familiar targets even when the actual sets jump from e.g. 7 to 9.
 // For unusually long sets, add their observed counts without building a huge picker.
 for(let i=1;i<=Math.min(20,highest);i++)levels.add(i);
 return {levels:[...levels].sort((a,b)=>a-b),common,count};
}
// Compare complete sets before rounding. Never combine a heaviest weight and
// a rep count taken from different sets. Prefer the heavier set on a tie.
function pairedValue(weight,reps,metric){
 return metric==='e1rm'?weight*36/(37-reps):weight*reps; // Brzycki or single-set volume
}
function bestSet(sets,metric){
 let best=null,count=0;
 for(const {weight,reps} of sets){
  if(weight<=0||(metric==='e1rm'&&reps>L.estimateRepLimit))continue;
  const value=pairedValue(weight,reps,metric);
  if(!Number.isFinite(value))continue;
  count++;
  if(!best||value>best.value||(value===best.value&&weight>best.weight))best={value,weight,reps};
 }
 // A same-load (or heavier) longer set rules out the short set as a
 // representative effort. Never extrapolate it past the estimator's limit.
 if(best&&metric==='e1rm'&&sets.some(s=>s.reps>L.estimateRepLimit&&s.weight>=best.weight))return null;
 return best&&{...best,value:Number(best.value.toFixed(metric==='e1rm'?1:2)),sets:count};
}
function series(state,eid,kind='recorded',variant='',metric='weight',filter=null){
 const paired=metric==='e1rm'||metric==='volume';
 if(paired&&!L.supportsEstimate(kind))return [];
 if(metric==='totalReps'&&kind!=='body')return [];
 if(metric==='target'&&(!L.special(kind)||!Number.isInteger(filter)||filter<1))return [];
 if(metric==='reps'&&L.special(kind)&&filter==null)filter=loads([...state.sessions].sort((a,b)=>b.date.localeCompare(a.date)),eid,kind,variant)[0];
 return [...state.sessions].sort((a,b)=>a.date.localeCompare(b.date)||(a.endedAt||0)-(b.endedAt||0)).map(s=>{
  let sets=trendSets(s,eid,kind,variant);
  if(metric==='target')sets=sets.filter(x=>x.reps>=filter);
  if(metric==='reps'&&L.special(kind))sets=sets.filter(x=>x.weight===filter);
  if(!sets.length)return null;
  const base={date:s.date,sessionId:s.id};
  if(paired){
   const best=bestSet(sets,metric);
   return best&&{...base,...best};
  }
  if(metric==='totalReps')return {...base,sets:sets.length,value:sets.reduce((n,x)=>n+x.reps,0),bestReps:Math.max(...sets.map(x=>x.reps))};
  if(kind==='body'&&metric!=='reps')return null;
  const value=metric==='reps'?Math.max(...sets.map(x=>x.reps)):sets.reduce((w,x)=>L.best(kind,x.weight,w),null);
  if(value==null)return null;
  const point={...base,value,sets:sets.length};
  if((metric==='weight'||metric==='target')&&L.special(kind))point.reps=Math.max(...sets.filter(x=>x.weight===value).map(x=>x.reps));
  return point;
 }).filter(Boolean);
}
function choices(state,eid){const values=new Map();for(const s of state.sessions)for(const e of s.exercises.filter(e=>e.exerciseId===eid))for(const set of e.sets){if(set.complex||set.reps==null||(set.kind!=='body'&&set.unit!=='kg'))continue;values.set(`${set.kind}|${set.variant||''}`,{kind:set.kind,variant:set.variant||''});}return [...values.values()];}
const kindName=L.name;
function setText(s){if(s.complex)return (s.raw||'复杂组')+(s.editedAt?`；休息${s.restSec==null?'未记录':s.restSec+'秒'}${s.feeling?'；感受：'+s.feeling:''}${s.note?'；备注：'+s.note:''}`:'');return `${s.kind==='body'?'自重':`${L.prefix(s.kind)}${s.weight??'未记录'} ${s.unit||'（单位未注明）'}`}${s.kind==='side'?' / 单边':s.kind==='total'?' / 总重量':''}${s.variant?' / '+s.variant:''} × ${s.reps??'未记录'}，休息${s.restSec==null?'未记录':s.restSec+'秒'}${s.feeling?'，感受：'+s.feeling:''}${s.note?'，备注：'+s.note:''}`;}
// Resolve reports at export time. Their calculations use this module's series.
function groupExporter(){return typeof module!=='undefined'&&module.exports?require('./group-export.js'):global.MeowGroupExport;}
function exportMarkdown(state,from='',to='9999-12-31',options={}){const rows=[`# Setlog · 训练日志\n\n导出范围：${from||'全部'} 至 ${to==='9999-12-31'?'全部':to}\n\n分析约定：不同器械、握法、单边/总重量/自重分别比较；未注明单位或缺失值不按0计算；复杂组保留原文。\n`];
 if(options.today&&options.today<to)to=options.today;
 if(options.body===true)rows.push(Measures.markdown(state,from,to,options));
 if(options.groups!==false){
  const summary=groupExporter().markdown(state,from,to,options);
  if(summary)rows.push(summary);
 }
 for(const s of Records.unique(state,state.sessions,to).filter(s=>s.date>=from)){rows.push(`## ${s.date} · ${s.title}\n`);for(const e of s.exercises){const c=state.catalog.find(c=>c.id===e.exerciseId);rows.push(`### ${c?.name||e.exerciseId}\n${e.note?'动作备注：'+e.note+'\n':''}`);if(options.sets!==false)e.sets.forEach((set,i)=>rows.push(`${i+1}. ${Training.typeName(set.type)}${set.superGroup?' / 超级组'+set.superGroup:''} · ${setText(set)} · ${Records.standard(set)}${Records.reason(set)?' · 排除：'+Records.reason(set):''}${set.rir===undefined||set.rir===null?'':`；RIR ${set.rir===5?'5+':set.rir}`}`));rows.push('');}for(const x of s.cardio||[])rows.push('### 有氧 · '+Cardio.name(x)+'\n'+Cardio.metrics(x)+(x.note?'\n'+x.note:'')+'\n');if(s.note)rows.push('训练感受：'+s.note+'\n');const source=state.sources.find(x=>x.id===s.sourceId);if(source&&options.original!==false)rows.push('原始笔记（完整保留）：\n\n```text\n'+source.raw.replace(/```/g,'` ` `')+'\n```\n');}if(options.goals!==false&&(state.goals||[]).some(g=>!g.archived))rows.push(Goals.markdown(state,state.goals,options.today||day()));if(options.analysis!==false)rows.push(Training.summary({...state,sessions:state.sessions.filter(s=>s.date>=from&&s.date<=to)}));
 return rows.join('\n');
}
function csvCell(v){let s=String(v??'');if(typeof v!=='number'&&/^[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function exportCsv(state,from='',to='9999-12-31',options={}){
 const sessions=state.sessions.filter(s=>Records.owns(state,s)&&s.date>=from&&s.date<=to);
 const extra=sessions.some(s=>s.cardio?.length);
 const header=['日期','训练','动作','肌群','组','重量','单位','重量方式','握法','次数','右侧次数','左侧次数','休息秒','感受','备注','复杂组原文','组类型','RIR','超级组'];
 if(extra)header.push('记录类型','有氧时长秒','距离km','平均心率bpm','消耗kcal');
 const rows=[header];
 for(const s of sessions){
  for(const e of s.exercises){
   const c=state.catalog.find(c=>c.id===e.exerciseId);
   e.sets.forEach((x,i)=>rows.push([s.date,s.title,c?.name||'',c?.muscle||'',i+1,x.weight,x.unit,kindName(x.kind),x.variant,x.reps,x.sideReps?.right,x.sideReps?.left,x.restSec,x.feeling,[e.note,x.note,s.note].filter(Boolean).join('；'),x.raw||'',Training.typeName(x.type),x.rir===5?'5+':x.rir,x.superGroup||'',...(extra?['力量','','','','']:[])]));
  }
  for(const x of s.cardio||[]){
   const row=Array(19).fill('');
   row[0]=s.date;row[1]=s.title;row[2]=Cardio.name(x);row[14]=[x.note,s.note].filter(Boolean).join('；');
   rows.push([...row,'有氧',x.seconds,x.meters==null?'':x.meters/1000,x.bpm,x.kcal]);
  }
 }
 if(options.groups)groupExporter().appendCsv(rows,state,from,to,options);
 return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
}
function migrate(state){
 if(state.trackingRevision===undefined)state.trackingRevision=2;
 Training.retireLegacy(state);
 state.interfaceRevision=1;
 return state;
}
function validate(v){if(!v||v.app!=='meow-move'||v.schema!==1||!Array.isArray(v.catalog)||!Array.isArray(v.sessions)||!Array.isArray(v.sources)||!v.preferences)throw Error('不是支持的 Setlog 备份文件');if(v.sessions.length>100000||v.catalog.length>10000)throw Error('备份内容过大');
 if(v.restTimer)Timer.validate(v.restTimer);
 if(v.loadReview&&(!Records.owns(v,v.loadReview)||!Array.isArray(v.loadReview.rows)||v.loadReview.rows.some(r=>!['total','recorded'].includes(r.from)||!['total','recorded'].includes(r.to)||!Number.isInteger(r.index)||!Number.isInteger(r.entryIndex))))throw Error('重量修正记录无效');
 if(v.preferences.focusExercises!==undefined&&(!Array.isArray(v.preferences.focusExercises)||v.preferences.focusExercises.some(x=>typeof x!=='string')))throw Error('关注动作无效');
 if(v.userId!=null&&(typeof v.userId!=='string'||!v.userId.trim())||v.trackingRevision!=null&&v.trackingRevision!==2)throw Error('用户或统计版本无效');
 Measures.validate(v);
 Goals.validate(v);
 Training.validate(v);
 Edit.validate(v);
 Plan.validate(v);
 Cardio.validate(v,true);
 const ids=new Set();for(const e of v.catalog){if(typeof e.id!=='string'||typeof e.name!=='string'||!e.name.trim()||!MUSCLES.includes(e.muscle)||ids.has(e.id))throw Error('动作目录无效');ids.add(e.id);}
 for(const source of v.sources)if(typeof source.id!=='string'||typeof source.raw!=='string'||typeof source.title!=='string')throw Error('原始笔记格式无效');
 const sids=new Set();for(const s of [...v.sessions,...(v.active?[v.active]:[])]){if(!Records.owns(v,s)||typeof s.id!=='string'||sids.has(s.id)||typeof s.title!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s.date)||day(new Date(s.date+'T12:00:00'))!==s.date||!Array.isArray(s.exercises)||!Array.isArray(s.muscles)||!s.muscles.every(m=>MUSCLES.includes(m)))throw Error('训练内容无效');sids.add(s.id);Cardio.validate(s,s===v.active);for(const e of s.exercises){if(!ids.has(e.exerciseId)||!Array.isArray(e.sets))throw Error('训练动作无效');for(const x of e.sets){Records.validateSet(x);if((x.weight!=null&&(!Number.isFinite(x.weight)||x.weight<0))||(x.reps!=null&&(!Number.isInteger(x.reps)||x.reps<1))||(x.restSec!=null&&(!Number.isFinite(x.restSec)||x.restSec<0))||!L.kinds.includes(x.kind)||L.special(x.kind)&&(Records.kg(x)==null||!L.valid(x.kind,Records.kg(x))))throw Error('组数据无效');}}}
 if(v.active&&(typeof v.active.restUntil!=='number'||!Number.isFinite(v.active.restUntil)||v.active.restUntil<0||v.active.currentExerciseId&&!v.active.exercises.some(e=>e.exerciseId===v.active.currentExerciseId)||v.active.currentExerciseId&&!v.active.draft))throw Error('进行中的训练无效');
 if(!['three','five'].includes(v.preferences.split)||!Array.isArray(v.preferences.muscles)||!v.preferences.muscles.every(m=>MUSCLES.includes(m))||!Number.isInteger(v.preferences.weeklyGoal)||v.preferences.weeklyGoal<1||v.preferences.weeklyGoal>7)throw Error('偏好设置无效');return v;
}
function lastChanged(s){return Math.max(s.modifiedAt||0,s.endedAt||0,...s.exercises.flatMap(e=>e.sets.map(x=>Math.max(x.editedAt||0,x.recordedAt||0))));}
// Start/end shown in history and detail. Recorded workouts use their own timestamps; imported notes only
// have a time in the title ("1955-2043", "1930-", "19:37"), read after the date is removed so "2026" is
// never taken for 20:26. Returns null when nothing is known.
function clock(minutes){minutes=((minutes%1440)+1440)%1440;return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');}
function timing(s){
 if(Number.isFinite(s.startedAt)&&Number.isFinite(s.endedAt)&&s.endedAt>=s.startedAt){const a=new Date(s.startedAt),b=new Date(s.endedAt);return {start:clock(a.getHours()*60+a.getMinutes()),end:clock(b.getHours()*60+b.getMinutes()),minutes:Math.round((s.endedAt-s.startedAt)/60000),fromNote:false};}
 if(!s.imported)return null;
 const text=String(s.title||'').replace(/\d{1,4}[\/.]\d{1,2}[\/.]\d{1,4}/g,' '),hm=v=>{const m=/^(\d{1,2}):?(\d{2})$/.exec(v||'');return m&&Number(m[1])<24&&Number(m[2])<60?Number(m[1])*60+Number(m[2]):null;};
 const m=/(?:^|\s)(\d{1,2}:?\d{2})\s*[-–—~至到](?:\s*(\d{1,2}:?\d{2}))?/.exec(text)||/(?:^|\s)(\d{1,2}:\d{2}|\d{3,4})(?=\s|$)/.exec(text);
 const start=hm(m?.[1]);if(start===null)return null;const end=hm(m[2]);
 return {start:clock(start),end:end===null?null:clock(end),minutes:end===null?null:(end-start+1440)%1440,fromNote:true};
}
// Display title without the date/time a note title carries ("练背 27/10/2026 1930-2040" → "练背").
function label(s){const t=String(s?.title||'').replace(/\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4}/g,' ').replace(/(?:^|\s)\d{1,2}:?\d{2}\s*(?:[-–—~至到]\s*(?:\d{1,2}:?\d{2})?)?(?=\s|$)/g,' ').replace(/^#+\s*/,'').replace(/\s+/g,' ').trim();return t||((s?.muscles||[]).join('＋')||'自选')+'训练';}
// Renaming keeps the exercise id, so history, goals and templates follow; the name must stay unique.
function rename(state,eid,name,now=Date.now()){const e=state.catalog.find(x=>x.id===eid);if(!e)throw Error('没有这个动作');const next=String(name??'').trim();if(!next)throw Error('请填写动作名称');if(next.length>100)throw Error('动作名称最多100个字');if(state.catalog.some(x=>x.id!==eid&&norm(x.name)===norm(next)))throw Error('已有同名动作，请换一个名字');if(next===e.name)return false;e.name=next;e.renamedAt=now;return true;}
// The same id with a different name is a rename on one device; the newer rename wins.
function merge(state,incoming,{restorePreferences=true}={}){validate(incoming);if(Records.owner(state)!==Records.owner(incoming))throw Error('不能合并其他用户的备份');const out=clone(state);Measures.merge(out,incoming);let added=0,updated=0;for(const c of incoming.catalog){const old=out.catalog.find(e=>e.id===c.id);if(old&&norm(old.name)!==norm(c.name)&&(c.renamedAt||0)>(old.renamedAt||0)){old.name=c.name;old.renamedAt=c.renamedAt;}if(!old)out.catalog.push(clone(c));}for(const s of incoming.sources)if(!out.sources.some(x=>x.id===s.id||x.raw===s.raw))out.sources.push(clone(s));for(const s of incoming.sessions){const at=out.sessions.findIndex(x=>x.id===s.id);if(at<0&&out.active?.id!==s.id){out.sessions.push(clone(s));added++;}else if(at>=0&&lastChanged(s)>lastChanged(out.sessions[at])){out.sessions[at]=clone(s);updated++;}}if(!out.active&&incoming.active&&!out.sessions.some(s=>s.id===incoming.active.id))out.active=clone(incoming.active);out.goals=Goals.merge(out.goals,incoming.goals);Training.merge(out,incoming);Edit.merge(out,incoming);if(!out.aiPlan||(incoming.aiPlan?.changedAt||0)>(out.aiPlan.changedAt||0))out.aiPlan=incoming.aiPlan?clone(incoming.aiPlan):out.aiPlan;if(restorePreferences)out.preferences=clone(incoming.preferences);Training.retireLegacy(out);validate(out);return {state:out,added,updated};}
const api={Records,Measures,migrate,changeKind,bodyPeers,correctPeers,loads,repTargets,Cardio,saveCardio,removeCardio,MUSCLES,SPLITS,blank,clone,hash,id,day,norm,exerciseId,parseSet,parseNote,addNote,latest,draft,begin,select,complete,finish,rename,timing,label,weekStart,weekly,stats,pairedValue,bestSet,trendSets,series,choices,kindName,setText,exportMarkdown,exportCsv,validate,merge};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else global.MeowModel=api;
})(typeof window!=='undefined'?window:globalThis);
