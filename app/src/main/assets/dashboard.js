(function(global){
'use strict';
const M=typeof module!=='undefined'&&module.exports?require('./model.js'):global.MeowModel;

// Calendar arithmetic stays in local time, including the Monday at a year boundary.
function week(state,now=new Date()){
  const today=M.day(now),monday=new Date(M.weekStart(now)+'T12:00:00');
  const days=Array.from({length:7},(_,i)=>{
    const d=new Date(monday);
    d.setDate(d.getDate()+i);
    const date=M.day(d);
    return {date,day:d.getDate(),month:d.getMonth()+1,weekday:'一二三四五六日'[i],today:date===today,count:0};
  });
  for(const s of state.sessions){
    if(s.date<days[0].date||s.date>today)continue;
    const d=days.find(d=>d.date===s.date);
    if(d)d.count++;
  }
  return days;
}

// Build this once per list. Looking up every exercise during sort repeatedly scans the entire log.
function recent(state,through=M.day()){
  const entries=new Map();
  for(const session of state.sessions){
    if(session.date>through)continue;
    for(const entry of session.exercises){
      if(!entry.sets.length)continue;
      const prev=entries.get(entry.exerciseId)?.session;
      if(!prev||prev.date<session.date||(prev.date===session.date&&(prev.endedAt||0)<(session.endedAt||0)))
        entries.set(entry.exerciseId,{session,entry});
    }
  }
  return entries;
}
function ranking(state,entries){
  const favorite=id=>Number(Boolean(state.exerciseSettings?.[id]?.favorite));
  const when=id=>entries.get(id)?.session;
  return (a,b)=>favorite(b.id)-favorite(a.id)
    ||(when(b.id)?.date||'').localeCompare(when(a.id)?.date||'')
    ||(when(b.id)?.endedAt||0)-(when(a.id)?.endedAt||0);
}

function weeklyCard({D,I}){
  const dates=week(D),total=dates.reduce((sum,x)=>sum+x.count,0),target=D.preferences.weeklyGoal;
  const today=M.day(),cursor=new Date(dates[0].date+'T12:00:00');
  cursor.setDate(cursor.getDate()-11*7);
  const counts=new Map();
  for(const s of D.sessions)if(s.date<=today)counts.set(s.date,(counts.get(s.date)||0)+1);
  let days=0;
  const cells=Array.from({length:84},()=>{
    const date=M.day(cursor),count=counts.get(date)||0;
    if(count)days++;
    cursor.setDate(cursor.getDate()+1);
    return `<i class="level-${date>today?'next':Math.min(2,count)}"></i>`;
  }).join('');
  return `<section class="week-card" aria-label="本周训练">
    <div class="week-top">
      <button class="week-goal" data-action="weeklyGoal" aria-label="本周训练 ${total} 次，目标 ${target} 次，调整每周目标">
        <span>本周训练 ${I('sliders-horizontal',14)}</span>
        <strong>${total}<small> / ${target} 次</small></strong>
        <em>${target>total?'还差 '+(target-total)+' 次达标':'已完成每周目标'}</em>
      </button>
      <button class="activity-history" data-route="history" aria-label="近 12 周训练 ${days} 天，查看历史">
        <span class="activity-grid" aria-hidden="true">${cells}</span>
        <small>近 12 周 · ${days} 天 ${I('arrow-up-right',13)}</small>
      </button>
    </div>
    <div class="week-days">${dates.map(d=>`<button data-journal-date="${d.date}" ${d.today?'aria-current="date"':''} aria-label="${d.month}月${d.day}日，周${d.weekday}，${d.count} 次训练">
      <small>${d.today?'今天':'周'+d.weekday}</small><b>${d.day}</b>${d.count?'<i></i>':''}
    </button>`).join('')}</div>
  </section>`;
}
function cardioButton(D,I){
  const target=(D.cardioTimer||!D.active)?'new':'active',clock=(target==='new'?D:D.active).cardioTimer;
  const week=M.Cardio.summary(D.sessions,M.weekStart(),M.day());
  return `<button class="aero-start" data-cardio-open="${target}">
    ${I('activity',22)}<span>${clock?'有氧计时':target==='new'?'记有氧':'加有氧'}
    ${clock?`<small data-cardio-clock="${target}"></small>`:week.seconds?`<small>本周 ${Math.floor(week.seconds/60)||'&lt;1'} 分钟</small>`:''}</span></button>`;
}
function planSelector({D,u,E,I,S,tint}){
  const {split,muscles}=D.preferences,plans=M.SPLITS[split];
  const chosen=plans.findIndex(p=>p.muscles.join()===muscles.join());
  const custom=u.filters||chosen===-1;
  const start=D.active;
  if(start){
    const n=start.exercises.reduce((sum,e)=>sum+e.sets.length,0);
    return `<section class="resume-card">
      <div><span>${I('activity',16)} 训练中</span><small>${n} 组${start.cardio?.length?' · 有氧 '+M.Cardio.duration(M.Cardio.total(start.cardio).seconds):''}已记录</small></div>
      <h2>${E(M.label(start))}</h2>
      <div class="aero-start-row"><button class="mf-primary dash-start" data-action="start">${I('plus',18)}继续训练</button>${cardioButton(D,I)}</div>
    </section>`;
  }
  const symbols=['arrow-up-from-line','arrow-down-to-line','footprints'];
  const tiles=plans.map((p,i)=>`<button class="pick-plan ${tint(p.muscles[0])}" data-plan="${i}" aria-pressed="${chosen===i}">
      <span>${split==='three'?I(symbols[i],20):S(global.MeowArt.group(p.muscles),54)}</span>
      <strong>${p.name}</strong>
      ${split==='three'?`<small>${p.muscles.join(' · ')}</small>`:''}
      ${chosen===i?`<i>${I('check',13)}</i>`:''}
    </button>`).join('');
  return `<section class="dash-plans">
    <div class="dash-title"><h1>训练计划</h1>
      <div class="dash-modes" aria-label="训练分化">${[['three','三分化'],['five','五分化'],['custom','自选']].map(([v,label])=>`<button data-split="${v}" aria-pressed="${(custom?'custom':split)===v}">${label}</button>`).join('')}</div>
    </div>
    ${custom?`<div class="dash-custom">${M.MUSCLES.map(m=>`<button class="${tint(m)}" data-muscle="${m}" aria-pressed="${muscles.includes(m)}">${muscles.includes(m)?I('check',14):''}${m}</button>`).join('')}</div>`:`<div class="dash-cards is-${split}">${tiles}</div>`}
    <div class="aero-start-row"><button class="mf-primary dash-start" data-action="start" ${muscles.length?'':'disabled'}>${I('plus',18)}${muscles.length?'开始训练':'请选择部位'}</button>${cardioButton(D,I)}</div>
  </section>`;
}

function view(ctx){
  const {D,u,E,I,S,TU,tint,GU,XU,sortedSessions}=ctx;
  const recentEntries=recent(D),active=D.active;
  const last=!active&&sortedSessions().find(s=>s.date<=M.day()&&s.exercises.some(e=>e.sets.length));
  const list=D.catalog.filter(e=>!e.archived&&(active||D.preferences).muscles.includes(e.muscle)).sort(ranking(D,recentEntries));
  const templates=(D.templates||[]).filter(t=>!t.archived);
  const actions=[
    ['data-route="templates"','clipboard','训练模板','butter'],
    ['data-action="library"','books','动作库','blue'],
    ['data-action="timer"','stopwatch','休息计时','sage']
  ];
  return weeklyCard(ctx)+XU.planCard()+planSelector(ctx)+global.MeowBodyUI.shortcut(D)+`
    <div class="dash-tools">${actions.map(([action,icon,label,color])=>`<button ${action} class="${color}">${S(icon,34)}<span>${label}</span></button>`).join('')}</div>
    ${last?`<button class="dash-last" data-action="repeat">
      <span>${I('repeat-2',19)}</span><span><strong>重复上次训练</strong><small>${last.date.slice(5).replace('-','/')} · ${E(M.label(last))} · ${last.exercises.length} 个动作</small></span>${I('chevron-right',16)}</button>`:''}
    ${templates.length&&!active?TU.shortcuts(D):''}
    <div class="dash-title"><h2>${list.some(e=>recentEntries.has(e.id)||D.exerciseSettings?.[e.id]?.favorite)?'常练动作':'按部位选动作'}</h2>
      <button class="dash-link" data-action="newExercise">${I('plus',16)}新动作</button>
    </div>
    <div class="dash-list">${(u.all?list:list.slice(0,3)).map(e=>{
      const prev=recentEntries.get(e.id),x=prev?.entry.sets.find(s=>!s.complex&&s.type!=='warmup')||prev?.entry.sets[0];
      return `<button data-exercise="${E(e.id)}"><span class="mf-tile ${tint(e.muscle)}">${S(global.MeowArt.exercise(D,e),31)}</span>
        <span><strong>${E(e.name)}</strong><small>${e.muscle} · ${x?'上次 '+E(TU.summarySet(x)):E(ctx.T.equipment(D,e))}</small></span>${I('plus',20)}</button>`;
    }).join('')||'<p class="mf-small">选择部位，或在动作库中添加动作。</p>'}
    ${list.length>3?`<button class="dash-more" data-action="all" aria-expanded="${u.all}">${u.all?'收起动作':'查看全部 '+list.length+' 个动作'}${I(u.all?'chevron-up':'chevron-down',15)}</button>`:''}
    </div>${GU.shortcut(D)}`;
}

function workoutMuscles(D,picks,fromCatalog){
  const muscles=[...new Set(picks.map(id=>D.catalog.find(e=>e.id===id)?.muscle).filter(Boolean))];
  const planned=D.preferences.muscles;
  if(fromCatalog||!muscles.some(m=>planned.includes(m)))return muscles;
  return [...new Set([...planned,...muscles])];
}

const api={view,week,recent,ranking,workoutMuscles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else global.MeowDashboard=api;
})(typeof window!=='undefined'?window:globalThis);
