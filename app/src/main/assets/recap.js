(function(global){
'use strict';
const L=typeof module!=='undefined'&&module.exports?require('./load.js'):global.MeowLoad;
const node=typeof module!=='undefined'&&module.exports;
const M=node?require('./model.js'):global.MeowModel;
const T=node?require('./training.js'):global.MeowTraining;
const Art=node?require('./art.js'):global.MeowArt;

// Imported notes may list one exercise more than once. Keep its first position.
function exercises(session){
  const byId=new Map();
  for(const entry of session.exercises){
    if(!entry.sets.length)continue;
    if(!byId.has(entry.exerciseId))byId.set(entry.exerciseId,{...entry,sets:[]});
    const merged=byId.get(entry.exerciseId);
    for(const set of entry.sets)merged.sets.push(set);
  }
  return [...byId.values()];
}

// Keep the two single-set maxima independent. They can come from different sets.
function peaks(entries,selected){
  const groups=new Map();
  for(const {exerciseId,sets} of entries){
    if(selected&&!selected.has(exerciseId))continue;
    for(const set of sets){
      if(!T.comparable(set))continue;
      const {kind,variant=''}=set;
      const key=JSON.stringify([exerciseId,kind,variant||'']);
      const peak=groups.get(key)||{exerciseId,kind,variant:variant||'',weight:null,reps:0};
      L.update(peak,set);
      groups.set(key,peak);
    }
  }
  return groups;
}

// A date without a time cannot establish which of two workouts came first.
function order(a,b){
  if(a.date!==b.date)return a.date.localeCompare(b.date);
  if(Number.isFinite(a.endedAt)&&Number.isFinite(b.endedAt))return a.endedAt-b.endedAt;
  const x=M.timing(a)?.start,y=M.timing(b)?.start;
  return x&&y?x.localeCompare(y):0;
}

function summary(D,s,now=new Date()){
  const entries=exercises(s),selected=new Set(entries.map(e=>e.exerciseId));
  let sets=0,working=0,untyped=0,records=0;
  for(const e of entries)for(const set of e.sets){
    sets++;
    if(set.type==='working')working++;
    if(!set.type)untyped++;
  }
  const groups=peaks(entries),today=M.day(now);
  if(groups.size&&s.date<=today)for(const old of D.sessions){
    if(old.id===s.id||order(old,s)>=0)continue;
    for(const [key,prior] of peaks(old.exercises,selected)){
      const item=groups.get(key);
      if(!item)continue;
      if(!item.last||order(item.last,old)<0){
        item.last=old;
        item.previous=prior;
      }
      if(item.kind!=='body')item.bestWeight=L.best(item.kind,prior.weight,item.bestWeight);
      if(L.special(item.kind)){
        item.history??=new Map();
        for(const [load,n] of prior.byLoad){
          const past=item.history.get(load);
          if(!past||order(past.last,old)<0)item.history.set(load,{last:old,reps:n,best:Math.max(n,past?.best||0)});
          else past.best=Math.max(past.best,n);
        }
      }else item.bestReps=Math.max(item.bestReps??0,prior.reps);
    }
  }
  const comparisons=[];
  for(const item of groups.values()){
    if(!item.previous)continue;
    const weightRecord=item.kind!=='body'&&L.better(item.kind,item.weight,item.bestWeight);
    if(L.special(item.kind)){
      item.sameLoad=[];
      for(const [weight,reps] of item.byLoad){
        const previous=item.history.get(weight);
        if(!previous)continue;
        const record=reps>previous.best;
        records+=Number(record);
        item.sameLoad.push({weight,reps,previous:previous.reps,date:previous.last.date,record});
      }
    }
    const repsRecord=!L.special(item.kind)&&item.reps>item.bestReps;
    records+=Number(weightRecord)+Number(repsRecord);
    const {last,byLoad,history,...rest}=item;
    comparisons.push({...rest,date:last.date,weightRecord,repsRecord});
  }
  comparisons.sort((a,b)=>Number(b.weightRecord||b.repsRecord)-Number(a.weightRecord||a.repsRecord));
  const weekly=s.date>=M.weekStart(now)&&s.date<=today
    ?{done:M.weekly(D,now),goal:D.preferences.weeklyGoal}:null;
  return {timing:M.timing(s),count:entries.length,sets,working,untyped,weekly,comparisons,records};
}

function muscles(D,s,entries){
  if(s.muscles.length)return [...s.muscles];
  return [...new Set(entries.map(e=>D.catalog.find(c=>c.id===e.exerciseId).muscle))];
}

function draft(D,s){
  const entries=exercises(s);
  if(!entries.length||entries.length>50)throw Error('模板需要 1 到 50 个动作');
  // Use this workout's rests as fallbacks, without scanning later history for each exercise.
  const context={catalog:D.catalog,exerciseSettings:D.exerciseSettings,sessions:[s]};
  const items=entries.map(({exerciseId,sets,plan})=>{
    const settings=T.settings(context,exerciseId),base=plan||settings.prescription;
    // Do not turn warmups, drop sets or unclassified note rows into working targets.
    const working=sets.filter(x=>x.type==='working');
    const work=working.filter(x=>L.matchesMode(x,working.at(-1)));
    let minReps=Infinity,maxReps=0;
    for(const set of work)if(!set.complex&&Number.isInteger(set.reps)&&set.reps<=1000){
      minReps=Math.min(minReps,set.reps);
      maxReps=Math.max(maxReps,set.reps);
    }
    const last=work.at(-1)||sets.at(-1);
    const restSec=[last.restSec,plan?.restSec,settings.restSec,150]
      .find(v=>Number.isInteger(v)&&v>=0&&v<=3600);
    const group=plan?.group||last.superGroup;
    return {exerciseId,enabled:true,sets:Math.min(work.length||base.sets,30),
      minReps:maxReps?minReps:base.minReps,maxReps:maxReps||base.maxReps,
      increment:base.increment,kind:last.kind,variant:String(last.variant||'').slice(0,100),
      restSec,group:['A','B','C'].includes(group)?group:''};
  });
  // When a workout finished early a superset may have only one recorded member.
  for(const item of items)if(item.group&&!items.some(x=>x!==item&&x.group===item.group))item.group='';
  return {name:M.label(s).slice(0,100),muscles:muscles(D,s,entries),entries:items};
}

function repeat(D,s){
  if(D.active)throw Error('请先完成当前训练');
  const entries=exercises(s);
  if(!entries.length)throw Error('这次训练没有可复用的动作');
  const active=M.begin(D,muscles(D,s,entries),entries.map(e=>e.exerciseId));
  active.title=M.label(s);
  return active;
}

function view({D,s,E,I,S,cat,justFinished}){
  const {timing,count,sets,working,untyped,weekly,comparisons,records}=summary(D,s);
  const cardio=M.Cardio.total(s.cardio||[]);
  const time=!count&&cardio.count?'有氧训练 · '+s.date:timing?(timing.end?`${timing.start} – ${timing.end}`:`${timing.start} 开始 · 未记录结束`):'未记录时间';
  const actions=[];
  if(count&&count<=50)actions.push(`<button data-action="recapTemplate">${I('copy-plus',17)}存为模板</button>`);
  if(count&&!D.active)actions.push(`<button data-action="recapRepeat">${I('repeat-2',17)}再练这套动作</button>`);
  const stat=(value,label)=>`<span><b>${value}</b>${label}</span>`;
  const metric=(name,old,value,unit,record)=>`<div class="rc-metric"><span>${name}</span>
    <span>${old} → <b>${value} ${unit}</b></span>${record?'<em>新纪录</em>':''}</div>`;
  const comparison=x=>`<div class="rc-exercise">
    <strong>${E(cat(x.exerciseId)?.name)}</strong>
    <div>${E(M.kindName(x.kind))}${x.variant?' · '+E(x.variant):''} · 上次 ${E(x.date)}</div>
    ${x.kind==='body'?'':metric(L.metric(x.kind),x.previous.weight,x.weight,'kg',x.weightRecord)}
    ${x.sameLoad?x.sameLoad.map(r=>`${r.date===x.date?'':'<div>同重量上次 '+E(r.date)+'</div>'}${metric(L.prefix(x.kind)+r.weight+' kg',r.previous,r.reps,'次',r.record)}`).join(''):metric('单组最多',x.previous.reps,x.reps,'次',x.repsRecord)}
  </div>`;
  return `<section class="rc-card" aria-label="训练小结">
    <div class="rc-heading">
      <div><strong>${justFinished?'训练已保存':'训练小结'}</strong>
        <span>${I('clock-3',14)}${time}</span>
      </div>
      ${justFinished?`<img class="rc-cat" src="${Art.mascot(D)}" alt="">`:S('notebook',42)}
    </div>
    <div class="rc-stats${cardio.count?' has-cardio':''}">
      ${count||!cardio.count?stat(timing?.minutes==null?'—':timing.minutes||'&lt;1',cardio.count?'计时分钟':'分钟')+stat(count,'动作')+stat(sets,'总组数'):''}
      ${cardio.count?stat(M.Cardio.clock(cardio.seconds),'有氧时长'):untyped===sets?'':stat(working,'正式组')}
      ${!count&&cardio.count?stat(cardio.count,'有氧段数')+(cardio.distances?stat(cardio.meters/1000,'公里'):'')+(cardio.calories?stat(cardio.kcal,'千卡'):''):''}
    </div>
    ${weekly?`<div class="rc-week">
      <span>${weekly.done>=weekly.goal?'本周目标达成':'本周目标'}</span>
      <span class="rc-progress" aria-hidden="true">${Array.from({length:weekly.goal},(_,i)=>`<i class="${i<weekly.done?'filled':''}"></i>`).join('')}</span>
      <b>${weekly.done} / ${weekly.goal} 次</b>
    </div>`:''}
    ${comparisons.length?`<details class="rc-compare" ${justFinished&&records&&comparisons.length<=2?'open':''}>
      <summary>${records?S('trophy',26):I('trending-up',18)}
        ${records?`刷新 ${records} 项个人纪录`:'与上次对比'}${I('chevron-down',18)}
      </summary>
      ${comparisons.map(comparison).join('')}
    </details>`:''}
    ${!count&&!cardio.count?'<div class="rc-empty">没有保存的训练组</div>':''}
    ${actions.length?`<div class="rc-actions">${actions.join('')}</div>`:''}
  </section>`;
}

const api={summary,draft,repeat,view};
if(node)module.exports=api;
else global.MeowRecap=api;
})(typeof window!=='undefined'?window:globalThis);
