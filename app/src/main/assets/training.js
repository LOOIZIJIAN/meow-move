(function(global){
'use strict';
const L=typeof module!=='undefined'&&module.exports?require('./load.js'):global.MeowLoad;
const Goals=typeof module!=='undefined'&&module.exports?require('./goals.js'):global.MeowGoals;
const EQUIPMENT=['杠铃','哑铃','器械','绳索','自重','壶铃','未分类'];
const TYPES={warmup:'热身组',working:'正式组',drop:'递减组'};
const SHOP=[{id:'bowl',name:'小鱼碗',price:40,icon:'fish',type:'furniture'},{id:'plant',name:'窗边小绿植',price:80,icon:'sprout',type:'furniture'},{id:'pillow',name:'软绵绵猫垫',price:120,icon:'armchair',type:'furniture'},{id:'cape',name:'小小英雄披风',price:160,icon:'sparkles',type:'costume'}];
const clone=v=>JSON.parse(JSON.stringify(v)),id=()=>global.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const day=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const week=d=>{const n=new Date(d+'T12:00:00');n.setDate(n.getDate()-((n.getDay()+6)%7));return day(n);};
const typeName=t=>TYPES[t]||'未分类';
function equipment(state,e){const saved=state.exerciseSettings?.[e.id]?.equipment;if(saved)return saved;if(e.defaultKind==='body'||/自重|俯卧撑|引体|悬垂|臀桥|双杠/.test(e.name))return '自重';if(/哑铃/.test(e.name))return '哑铃';if(/杠铃/.test(e.name))return '杠铃';if(/绳索|绳|cable/i.test(e.name))return '绳索';if(/壶铃/.test(e.name))return '壶铃';if(/器械|机|腿举|下拉|下压|划船|machine|iso-lateral|leg curl/i.test(e.name))return '器械';return '未分类';}
function settings(state,eid){const e=state.catalog.find(e=>e.id===eid),saved=state.exerciseSettings?.[eid]||{},last=[...state.sessions].sort((a,b)=>b.date.localeCompare(a.date)).flatMap(s=>s.exercises.filter(e=>e.exerciseId===eid).flatMap(e=>e.sets)).find(s=>s.restSec!==null&&s.restSec!==undefined);return {restSec:saved.restSec??last?.restSec??150,favorite:saved.favorite||false,equipment:equipment(state,e||{id:eid,name:''}),prescription:{enabled:false,sets:3,minReps:8,maxReps:12,increment:2.5,kind:e?.defaultKind||'recorded',variant:'',...(saved.prescription||{})},...saved};}
function configure(state,eid,fields,now=Date.now()){const next={...settings(state,eid),...clone(fields),modifiedAt:now};validate({...state,exerciseSettings:{...(state.exerciseSettings||{}),[eid]:next}});state.exerciseSettings=state.exerciseSettings||{};state.exerciseSettings[eid]=next;return next;}
function validatePrescription(p){return p&&typeof p.enabled==='boolean'&&Number.isInteger(p.sets)&&p.sets>=1&&p.sets<=30&&Number.isInteger(p.minReps)&&p.minReps>=1&&p.minReps<=p.maxReps&&Number.isInteger(p.maxReps)&&p.maxReps<=1000&&Number.isFinite(p.increment)&&p.increment>0&&p.increment<=100&&L.kinds.includes(p.kind)&&typeof p.variant==='string'&&p.variant.length<=100;}
const muscles=['胸','背','腿','肩','二头','三头','臀','小腿','核心'];
function validSecondary(list){
 return list===undefined||(Array.isArray(list)&&list.length<=muscles.length&&new Set(list).size===list.length&&list.every(m=>muscles.includes(m)));
}
function validate(state){
 const catalog=new Set(state.catalog.map(e=>e.id));
 if(state.exerciseSettings!==undefined){if(!state.exerciseSettings||Array.isArray(state.exerciseSettings)||typeof state.exerciseSettings!=='object')throw Error('动作设置无效');for(const [eid,s] of Object.entries(state.exerciseSettings))if(!catalog.has(eid)||!s||!validSecondary(s.secondaryMuscles)||!Number.isInteger(s.restSec)||s.restSec<0||s.restSec>3600||typeof s.favorite!=='boolean'||!EQUIPMENT.includes(s.equipment)||!validatePrescription(s.prescription)||!Number.isFinite(s.modifiedAt))throw Error('动作设置或次数目标无效');}
 if(state.templates!==undefined){if(!Array.isArray(state.templates)||state.templates.length>1000)throw Error('训练模板无效');const ids=new Set();for(const t of state.templates){if(!t||typeof t.id!=='string'||ids.has(t.id)||typeof t.name!=='string'||!t.name.trim()||t.name.length>100||!Array.isArray(t.muscles)||!t.muscles.length||!t.muscles.every(m=>muscles.includes(m))||!Array.isArray(t.entries)||!t.entries.length||t.entries.length>50||new Set(t.entries.map(e=>e.exerciseId)).size!==t.entries.length||typeof t.archived!=='boolean'||!Number.isFinite(t.modifiedAt)||!Number.isFinite(t.createdAt))throw Error('模板名称、部位或动作无效');ids.add(t.id);for(const e of t.entries)if(!catalog.has(e.exerciseId)||!validatePrescription(e)||!Number.isInteger(e.restSec)||e.restSec<0||e.restSec>3600||!['','A','B','C'].includes(e.group))throw Error('模板组数、休息或超级组无效');for(const group of ['A','B','C'])if(t.entries.filter(e=>e.group===group).length===1)throw Error('一个超级组需要至少两个动作');}}
 for(const s of [...state.sessions,...(state.active?[state.active]:[])])for(const e of s.exercises){if(e.plan&&(!validatePrescription(e.plan)||!Number.isInteger(e.plan.restSec)||e.plan.restSec<0||e.plan.restSec>3600||!['','A','B','C'].includes(e.plan.group)))throw Error('训练计划无效');for(const x of e.sets)if(x.type!==undefined&&!Object.hasOwn(TYPES,x.type)||x.rir!==undefined&&x.rir!==null&&(!Number.isInteger(x.rir)||x.rir<0||x.rir>5))throw Error('组类型或剩余次数无效');}
 if(state.pet!==undefined){const p=state.pet;if(!p||!Array.isArray(p.ledger)||p.ledger.length>100000||!Array.isArray(p.furniture)||!p.furniture.every(i=>SHOP.some(s=>s.id===i&&s.type==='furniture')))throw Error('猫窝数据无效');const ids=new Set();for(const t of p.ledger){if(!t||typeof t.id!=='string'||ids.has(t.id)||!Number.isInteger(t.amount)||Math.abs(t.amount)>1000||typeof t.label!=='string'||typeof t.date!=='string'||!Goals.dateOK(t.date)||!Number.isFinite(t.createdAt)||t.item&&!SHOP.some(i=>i.id===t.item))throw Error('猫粮记录无效');ids.add(t.id);}}
}
function saveTemplate(state,input,now=Date.now()){const old=(state.templates||[]).find(t=>t.id===input.id),t={id:old?.id||input.id||id(),name:String(input.name).trim(),muscles:[...new Set(input.muscles)],entries:clone(input.entries),archived:old?.archived||false,createdAt:old?.createdAt??now,modifiedAt:now};validate({...state,templates:[...(state.templates||[]).filter(v=>v.id!==t.id),t]});state.templates=state.templates||[];const at=state.templates.findIndex(v=>v.id===t.id);if(at<0)state.templates.push(t);else state.templates[at]=t;return t;}
function presets(state,split,now=Date.now()){const three=[['推A',['胸','肩','三头'],0],['拉A',['背','二头'],0],['腿A',['腿','臀','小腿'],0],['推B',['胸','肩','三头'],1],['拉B',['背','二头'],1],['腿B',['腿','臀','小腿'],1]],five=[['胸日',['胸'],0],['背日',['背'],0],['腿日',['腿','臀','小腿'],0],['肩日',['肩'],0],['手臂日',['二头','三头'],0]];let added=0;for(const [name,muscles,offset] of split==='five'?five:three){if((state.templates||[]).some(t=>!t.archived&&t.name===name))continue;const entries=[];for(const m of muscles){const list=state.catalog.filter(e=>!e.archived&&e.muscle===m),chosen=list.slice(offset,offset+(muscles.length===1?4:2));for(const e of chosen){const s=settings(state,e.id);entries.push({exerciseId:e.id,...s.prescription,enabled:true,restSec:s.restSec,group:''});}}if(entries.length){saveTemplate(state,{name,muscles,entries},now);added++;}}return added;}
function archiveTemplate(state,eid,now=Date.now()){const t=state.templates.find(t=>t.id===eid);if(!t)throw Error('模板不存在');t.archived=!t.archived;t.modifiedAt=now;}
function applyTemplate(state,t,M){if(state.active)throw Error('请先完成当前训练，再开始模板');M.begin(state,t.muscles,t.entries.map(e=>e.exerciseId));state.active.title=t.name;state.active.templateId=t.id;for(const e of state.active.exercises)e.plan=clone(t.entries.find(v=>v.exerciseId===e.exerciseId));if(state.active.currentExerciseId)state.active.draft=M.draft(state,state.active.currentExerciseId);}
function plan(state,eid){return state.active?.exercises.find(e=>e.exerciseId===eid)?.plan||{...settings(state,eid).prescription,restSec:settings(state,eid).restSec,group:''};}
function useSet(state,eid,s){if(!state.active?.draft||s.complex)throw Error('这组保留原文，请手动填写实际成绩');const d=state.active.draft;Object.assign(d,{weight:s.kind==='body'?'':s.unit==='kg'?s.weight:'',reps:s.reps??'',kind:s.kind,variant:s.variant||'',restSec:s.restSec??settings(state,eid).restSec,type:s.type||'working',rir:null,feeling:'',note:''});}
const workCount=(entry,p=entry.plan)=>entry.sets.filter(x=>x.type==='working'&&L.matchesMode(x,p)).length;
function afterSet(state,eid,set,M,Timer){
 const a=state.active,e=a.exercises.find(e=>e.exerciseId===eid),group=e.plan?.group,members=group?a.exercises.filter(e=>e.plan?.group===group):[],unfinished=v=>!v.plan?.enabled||workCount(v)<v.plan.sets;
 let rest=set.restSec,waiting=false,next=null;
 if(members.length>=2){
  a.superRounds=a.superRounds||{};let round=a.superRounds[group];
  if(!round){const eligible=members.filter(v=>!v.plan?.enabled||workCount(v)-(v===e&&set.type==='working'&&L.matchesMode(set,v.plan)?1:0)<v.plan.sets);round={members:eligible.map(v=>v.exerciseId),completed:[],rests:{}};a.superRounds[group]=round;}
  if(!round.members.includes(eid))round.members.push(eid);
  if(!round.completed.includes(eid))round.completed.push(eid);round.rests[eid]=set.restSec;
  const pending=round.members.filter(id=>!round.completed.includes(id));waiting=pending.length>0;
  if(waiting){rest=0;next=a.exercises.find(v=>v.exerciseId===pending[0]);}
  else{rest=Math.max(0,...Object.values(round.rests));delete a.superRounds[group];next=members.find(unfinished);}
 }
 const p=e.plan||plan(state,eid),work=workCount(e,p);if(!next&&p.enabled&&work>=p.sets)next=a.exercises.find(v=>v!==e&&unfinished(v));
 state.restTimer=rest>0?Timer.start(state.restTimer,rest,Date.now(),a.id):Timer.reset(state.restTimer);a.restUntil=state.restTimer.endAt;a.superWaiting=waiting?group:null;if(next&&next!==e)M.select(state,next.exerciseId);return {waiting,rest,next:next?.exerciseId||null};
}
function suggestion(state,eid){const p=plan(state,eid);if(!p.enabled)return null;const entry=state.active?.exercises.find(e=>e.exerciseId===eid),latest=[...state.sessions].filter(s=>s.date<=day()).sort((a,b)=>b.date.localeCompare(a.date)).flatMap(s=>s.exercises.filter(e=>e.exerciseId===eid))[0],sets=(entry?.sets.length?entry:latest)?.sets.filter(s=>s.type==='working'&&!s.complex&&s.kind===p.kind&&(s.variant||'')===p.variant)||[];
 const qualifying=sets.slice(-p.sets),same=qualifying.length===p.sets&&qualifying.every(s=>s.reps>=p.maxReps&&(s.kind==='body'||s.unit==='kg'&&Number.isFinite(s.weight)))&&new Set(qualifying.map(s=>s.weight)).size===1;if(!same)return {met:false,plan:p,count:sets.length};const last=qualifying.at(-1);return {met:true,plan:p,count:sets.length,weight:p.kind==='body'?null:p.kind==='assisted'?Math.max(0,Math.round((last.weight-p.increment)*100)/100):Math.round((last.weight+p.increment)*100)/100};}
const comparable=s=>!s.complex&&(s.type===undefined||s.type==='working')&&Number.isInteger(s.reps)&&(s.kind==='body'||s.unit==='kg'&&Number.isFinite(s.weight));
function analysis(state,eid,kind,variant='',today=day(),selectedLoad=null){
 const all=state.sessions.filter(s=>s.date<=today),sets=all.flatMap(session=>session.exercises.filter(e=>e.exerciseId===eid).flatMap(e=>e.sets.filter(s=>s.kind===kind&&(s.variant||'')===variant).map(s=>({session,set:s})))),valid=sets.filter(x=>comparable(x.set)),bestWeight=kind==='body'?null:valid.reduce((a,x)=>!a||L.better(kind,x.set.weight,a.set.weight)?x:a,null);
 const ordered=all.sort((a,b)=>a.date.localeCompare(b.date));
 const volumes=kind==='assisted'?[]:ordered.map(s=>{const values=sets.filter(v=>v.session.id===s.id&&v.set.type==='working'&&comparable(v.set)&&v.set.kind!=='body');return values.length?{date:s.date,value:Math.round(values.reduce((n,v)=>n+v.set.weight*v.set.reps,0)*100)/100,sessionId:s.id}:null;}).filter(Boolean);
 const from=week(today),muscles={},counts={working:0,warmup:0,drop:0,unknown:0};for(const s of all.filter(s=>s.date>=from))for(const e of s.exercises)for(const set of e.sets){counts[Object.hasOwn(TYPES,set.type)?set.type:'unknown']++;if(set.type==='working'){const m=state.catalog.find(v=>v.id===e.exerciseId)?.muscle||'其他';muscles[m]=(muscles[m]||0)+1;}}
 const durations=all.filter(s=>Number.isFinite(s.startedAt)&&Number.isFinite(s.endedAt)&&s.endedAt>=s.startedAt).map(s=>({date:s.date,minutes:Math.round((s.endedAt-s.startedAt)/60000),sessionId:s.id}));
 const recent=valid.slice().reverse().sort((a,b)=>b.session.date.localeCompare(a.session.date)||(b.session.endedAt||0)-(a.session.endedAt||0)),load=selectedLoad??recent[0]?.set.weight;
 const bestReps=valid.filter(x=>!L.special(kind)||x.set.weight===load).reduce((a,x)=>!a||x.set.reps>a.set.reps?x:a,null);
 const rir=recent.filter(v=>v.set.weight===load&&v.set.rir!==undefined&&v.set.rir!==null).slice(0,6).map(v=>({date:v.session.date,reps:v.set.reps,weight:v.set.weight,rir:v.set.rir}));return {bestWeight,bestReps,volumes,counts,muscles,durations,rir,load};
}
function pet(state){state.pet=state.pet||{ledger:[],furniture:[],modifiedAt:0};return state.pet;}
const balance=state=>(state.pet?.ledger||[]).reduce((n,t)=>n+t.amount,0);
const owned=(state,item)=>(state.pet?.ledger||[]).some(t=>t.item===item&&t.amount<0);
function credit(state,key,amount,label,date,item=null){const p=pet(state);if(p.ledger.some(t=>t.id===key))return false;p.ledger.push({id:key,amount,label,date,createdAt:Date.now(),...(item?{item}:{})});return true;}
function reward(state,today=day()){
 const list=[...state.sessions].filter(s=>s.date<=today&&(s.cardio?.length||s.exercises.some(e=>e.sets.length))).sort((a,b)=>a.date.localeCompare(b.date)),weeks=new Map(),records=new Map();let earned=0;
 for(const s of list){if(credit(state,'training:'+s.id,10,'完成训练',s.date))earned+=10;const w=week(s.date);weeks.set(w,(weeks.get(w)||0)+1);let broken=false;
  // Only previous sessions count towards a PR, not easier sets earlier today in this workout.
  const sets=[];
  for(const e of s.exercises)for(const x of e.sets.filter(comparable)){
    const key=L.key(e.exerciseId,x);
    if(L.improvement(records.get(key),x))broken=true;
    sets.push([key,x]);
  }
  for(const [key,x] of sets)records.set(key,L.update(records.get(key)||{},x));
  if(broken&&credit(state,'pr:'+s.id,5,'刷新个人记录',s.date))earned+=5;
 }
 for(const [w,n] of weeks)if(n>=state.preferences.weeklyGoal&&credit(state,'weekly:'+w,20,'完成每周目标',w))earned+=20;
 for(const g of state.goals||[])if(!g.archived&&Goals.progress(state,g,today).attained&&credit(state,'goal:'+g.id,20,'完成力量目标',today))earned+=20;
 return earned;
}
function purchase(state,item,today=day()){const goods=SHOP.find(v=>v.id===item);if(!goods)throw Error('没有这个装扮');if(owned(state,item))return false;if(balance(state)<goods.price)throw Error('猫粮还不够，再认真记录几次训练吧');credit(state,'shop:'+item,-goods.price,'兑换'+goods.name,today,item);return true;}
function feed(state,today=day()){if((state.pet?.ledger||[]).some(t=>t.id==='feed:'+today))throw Error('今天已经喂过啦，可以摸摸猫咪');if(balance(state)<2)throw Error('喂猫需要2份猫粮');credit(state,'feed:'+today,-2,'照顾猫咪',today);}
function furniture(state,item){if(!owned(state,item))throw Error('先兑换这个家具');const p=pet(state);p.furniture=p.furniture.includes(item)?p.furniture.filter(v=>v!==item):[...p.furniture,item];p.modifiedAt=Date.now();}
function merge(out,incoming){out.templates=out.templates||[];for(const t of incoming.templates||[]){const at=out.templates.findIndex(v=>v.id===t.id);if(at<0)out.templates.push(clone(t));else if(t.modifiedAt>out.templates[at].modifiedAt)out.templates[at]=clone(t);}out.exerciseSettings=out.exerciseSettings||{};for(const [eid,s] of Object.entries(incoming.exerciseSettings||{}))if(!out.exerciseSettings[eid]||s.modifiedAt>out.exerciseSettings[eid].modifiedAt)out.exerciseSettings[eid]=clone(s);if(incoming.pet){const p=pet(out);for(const t of incoming.pet.ledger)if(!p.ledger.some(v=>v.id===t.id))p.ledger.push(clone(t));if((incoming.pet.modifiedAt||0)>(p.modifiedAt||0)){p.furniture=clone(incoming.pet.furniture);p.modifiedAt=incoming.pet.modifiedAt;}}return out;}
function summary(state){const total={working:0,warmup:0,drop:0,unknown:0};for(const s of state.sessions)for(const e of s.exercises)for(const x of e.sets)total[Object.hasOwn(TYPES,x.type)?x.type:'unknown']++;return `## 训练结构与动作计划\n\n正式组 ${total.working}；热身组 ${total.warmup}；递减组 ${total.drop}；未分类 ${total.unknown}。\nRIR表示该组结束时估计还能完成的次数，5+表示至少5次，缺失值保持未记录。容量按同一动作、重量方式和握法的正式组 kg × 次数计算；单边重量按单边口径，不自动翻倍。器械辅助记录抵消的重量，越小表示辅助越少，不计算容量。额外负重只统计外加重量。\n${state.catalog.filter(e=>settings(state,e.id).prescription.enabled).map(e=>{const p=settings(state,e.id).prescription;return `- ${e.name}：${p.sets}组，每组${p.minReps}–${p.maxReps}次；${p.kind==='body'?'自重':(p.kind==='assisted'?'下一档减少辅助 ':'下一档增加 ')+p.increment+' kg'}（${p.kind} / ${p.variant||'未标握法'}）`;}).join('\n')}\n`;
}
const api={workCount,EQUIPMENT,TYPES,SHOP,typeName,equipment,settings,configure,validate,saveTemplate,presets,archiveTemplate,applyTemplate,plan,useSet,afterSet,suggestion,analysis,pet,balance,owned,reward,purchase,feed,furniture,merge,summary,comparable};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else global.MeowTraining=api;
})(typeof window!=='undefined'?window:globalThis);
