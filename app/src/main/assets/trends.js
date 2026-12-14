(function(global){
'use strict';
const L=typeof module!=='undefined'&&module.exports?require('./load.js'):global.MeowLoad;
const node=typeof module!=='undefined'&&module.exports;
const M=node?require('./model.js'):global.MeowModel,T=node?require('./training.js'):global.MeowTraining;

function range(days,now=new Date()){
  if(!days)return {from:'',to:''};
  const start=new Date(now);
  start.setDate(start.getDate()-days+1);
  return {from:M.day(start),to:M.day(now)};
}

// Most recently trained exercise and grip first. A warmup-only exercise has no record curve.
function variants(sessions,today=M.day()){
  const all=new Map();
  for(const s of sessions){
    if(s.date>today)continue;
    for(const e of s.exercises)for(const set of e.sets){
      if(!T.comparable(set))continue;
      const {kind}=set,variant=set.variant||'';
      if(!all.has(e.exerciseId))all.set(e.exerciseId,[]);
      const list=all.get(e.exerciseId);
      if(!list.some(x=>x.kind===kind&&x.variant===variant))list.push({kind,variant});
    }
  }
  return all;
}
function view({D,u,I,S,E,tint,cat,dates,TU,sortedSessions,weekCounts,dateLabel}){
  const sessions=sortedSessions().filter(s=>s.date<=M.day());
  const week=M.weekly(D),goal=D.preferences.weeklyGoal;
  const summary=`<h1 class="mf-greeting">训练趋势</h1>
   <section class="trend-overview">
    <span>${S('notebook',38)}<span>累计训练<strong>${sessions.length}<small> 次</small></strong></span></span>
    <span>${S('calendar',38)}<span>本周训练<strong>${week}<small> / ${goal} 次</small></strong></span></span>
   </section>`;
  if(!sessions.length)return summary+`<section class="mf-report-panel trend-intro">
    <img src="${global.MeowArt.mascot(D)}" alt=""><h2>还没有训练记录</h2>
    <p>完成一次训练，就能在这里看到训练频率、部位分布和动作成绩。</p>
    <button class="mf-primary mf-primary-full" data-action="${D.active?'start':'home'}">${I('dumbbell',19)}${D.active?'继续训练':'去选训练'}</button>
    <button data-action="import">${I('file-input',16)}导入已有记录</button>
  </section>`;
  const groups=variants(sessions),ids=[...groups.keys()];
  if(!groups.has(u.trendExercise)){u.trendExercise=ids[0];u.trendChoice=0;}
  const choices=groups.get(u.trendExercise)||[];
  u.trendChoice=Math.min(u.trendChoice,Math.max(0,choices.length-1));
  const choice=choices[u.trendChoice]||{kind:'recorded',variant:''};
  const metric=choice.kind==='body'?'reps':u.metric;
  const {from,to}=u.trendRange;
  const special=L.special(choice.kind),assisted=choice.kind==='assisted';
  const weights=special?M.loads(sessions,u.trendExercise,choice.kind,choice.variant):[];
  const load=weights.includes(u.trendLoad)?u.trendLoad:weights[0];
  const filtered=M.series(D,u.trendExercise,choice.kind,choice.variant,metric,load)
    .filter(p=>p.date<=M.day()&&(!from||p.date>=from)&&(!to||p.date<=to));
  const lifting=sessions.filter(s=>s.exercises.length);
  const st=M.stats({catalog:D.catalog,sessions:lifting},from||'',to||'9999-12-31');
  const quick=`<div class="trend-period" role="group" aria-label="训练表现与有氧的日期范围">
    ${[['0','全部'],['30','近 30 天'],['90','近 90 天'],['custom','自选']].map(([v,l])=>`<button data-period="${v}" aria-pressed="${u.period===v}">${l}</button>`).join('')}
   </div>${u.period==='custom'?dates():''}`;
  const chart=ids.length?`<div class="mf-trend-pick"><span class="mf-tile ${tint(cat(u.trendExercise)?.muscle)}">${S(global.MeowArt.exercise(D,cat(u.trendExercise)),32)}</span>
     <label class="mf-field mx-nolabel"><select data-trend-exercise aria-label="动作">${ids.map(id=>`<option value="${E(id)}" ${id===u.trendExercise?'selected':''}>${E(cat(id)?.name)}</option>`).join('')}</select></label></div>
     <select class="mf-select" data-trend-choice aria-label="重量方式和握法">${choices.map((v,i)=>`<option value="${i}" ${i===u.trendChoice?'selected':''}>${M.kindName(v.kind)}${v.variant?' · '+E(v.variant):''}</option>`).join('')}</select>
     <div class="mf-type-row"><button data-metric="weight" aria-pressed="${metric==='weight'}" ${choice.kind==='body'?'disabled':''}>${special?L.metric(choice.kind):'最高工作重量'}</button><button data-metric="reps" aria-pressed="${metric==='reps'}">${special?'同重量次数':'单组最多次数'}</button></div>
     ${special&&metric==='reps'?`<select class="mf-select" data-trend-load aria-label="比较相同重量的次数">${weights.map(w=>`<option value="${w}" ${load===w?'selected':''}>${L.prefix(choice.kind)}${w} kg</option>`).join('')}</select>`:''}
     ${assisted?'<div class="load-tip">辅助越少，器械帮得越少。次数只比较相同辅助重量。</div>':''}
     ${filtered.length?plot(filtered,metric==='reps'?'次':'kg',u,E,I,assisted&&metric==='weight'):'<p class="mf-small">所选时间内没有这个动作的可比较记录。</p>'}`
     :'<p class="mf-small">还没有可比较的成绩。记录正式组的重量和次数，或自重动作的次数，就可以查看曲线。</p>';
  const weeks=weekCounts(),top=Math.max(...weeks.map(v=>v.n),1);
  const distribution=Object.entries(st.muscles).sort((a,b)=>b[1]-a[1]);
  return summary+quick+(from&&to&&from>to?'<p role="alert" class="mf-dialog-error">开始日期不能晚于结束日期。</p>':`
    ${global.MeowCardioUI.trend(sessions,from,to,I)}
    ${lifting.length?`<section class="mf-report-panel trend-chart"><h3>动作进步${TU.info('每次训练取单组最佳值，辅助重量取最小值。只比较相同动作、重量方式和握法的正式组与旧记录的普通组。')}</h3>${chart}</section>
    <section class="mf-report-panel"><h3>训练部位分布</h3><div class="mf-small">${st.sessions} 次力量训练 · ${st.sets} 组</div>
    ${distribution.map(([m,n])=>`<div class="mf-breakdown"><span class="mf-tile ${tint(m)}">${S(global.MeowArt.GROUP[global.MeowArt.color(m)],24)}</span>
      <span class="mf-breakdown-label">${m}</span><span class="mf-breakdown-track"><span class="is-bar ${tint(m)}" style="width:${100*n/Math.max(distribution[0][1],1)}%"></span></span><span>${n} 组</span></div>`).join('')}</section>`:''}`)+`
    <section class="mf-report-panel"><h3>最近 8 周的训练次数${TU.info('每列从周一开始，本周统计到今天。')}</h3><div class="mx-cols">
    ${weeks.map((v,i)=>`<div class="mx-col${i===weeks.length-1?' is-now':''}"><b>${v.n||''}</b><span style="height:${Math.max(4,v.n/top*86)}px"></span><small>${i===weeks.length-1?'本周':dateLabel(v.from)}</small></div>`).join('')}
    </div></section>`+(lifting.length?TU.analytics(D,u.trendExercise,choice,metric==='reps'?load:null):'');
}

function plot(points,unit,u,E,I,assisted=false){
  const end=points.length-1,index=u.point==null?end:Math.min(u.point,end);
  const current=points[index],previous=points[index-1];
  const delta=previous?Number((current.value-previous.value).toFixed(2)):null;
  return `<div class="trend-reading">
    <span><strong>${current.value}</strong> ${unit}${current.reps?' × '+current.reps+' 次':''}</span>
    <small>${delta===null?'首次记录':delta===0?'与上次持平':assisted?(delta<0?'辅助减少 ':'辅助增加 ')+Math.abs(delta)+' kg':'比上次 '+(delta>0?'+':'')+delta+' '+unit}</small>
   </div>
   ${end?`<svg class="mf-chart" role="img" aria-label="训练趋势，共 ${points.length} 条记录，点选查看成绩" data-points="${E(JSON.stringify(points))}" data-selected="${index}"></svg>`:''}
   <div class="trend-step">
     <button data-point="${index-1}" aria-label="前一次" ${index?'':'disabled'}>${I('chevron-left')}</button>
     <button data-progress-detail="${E(current.sessionId)}">${current.date} · 训练详情${I('arrow-up-right',14)}</button>
     <button data-point="${index+1}" aria-label="后一次" ${index<end?'':'disabled'}>${I('chevron-right')}</button>
   </div>`;
}

function draw(root){
  const svg=root.querySelector('.mf-chart');
  if(!svg)return;
  const points=JSON.parse(svg.dataset.points),selected=Number(svg.dataset.selected);
  const width=svg.clientWidth,values=points.map(p=>p.value),min=Math.min(...values),max=Math.max(...values);
  if(!width)return;
  const raw=Math.max(max-min,max*.06,1)/3,mag=10**Math.floor(Math.log10(raw));
  const step=[1,2,2.5,5,10].map(k=>k*mag).find(v=>v>=raw);
  const lo=Math.max(0,Math.floor(min/step)*step),hi=Math.ceil(max/step)*step+(max%step===0?step:0);
  const left=42,right=width-12,top=16,bottom=132,end=points.length-1;
  const x=i=>left+i*(right-left)/end,y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
  const ticks=Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>lo+i*step);
  const labels=[...new Set([0,Math.round(end/2),end])];
  const line=values.map((v,i)=>x(i)+','+y(v)).join(' ');
  svg.setAttribute('viewBox',`0 0 ${width} 166`);
  svg.innerHTML=`<defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".24"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".02"/></linearGradient></defs>
    <g stroke="var(--line)" stroke-dasharray="4 4">${ticks.map(v=>`<path d="M${left} ${y(v)}H${right}"/>`).join('')}</g>
    <g fill="var(--muted)" font-size="11">${ticks.map(v=>`<text x="${left-7}" y="${y(v)+4}" text-anchor="end">${+v.toFixed(2)}</text>`).join('')}
    ${labels.map(i=>`<text x="${x(i)}" y="156" text-anchor="${i===0?'start':i===end?'end':'middle'}">${points[i].date.slice(5)}</text>`).join('')}</g>
    <polygon points="${left},${bottom} ${line} ${right},${bottom}" fill="url(#wash)"/>
    <polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    ${values.length>24?'':values.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="white" stroke="var(--accent)" stroke-width="2"/>`).join('')}
    <circle cx="${x(selected)}" cy="${y(values[selected])}" r="10" fill="var(--accent)" opacity=".18"/>
    <circle cx="${x(selected)}" cy="${y(values[selected])}" r="5.5" fill="var(--accent)" stroke="white" stroke-width="2"/>`;
  svg.dataset.start=left;svg.dataset.end=right;svg.dataset.count=values.length;
}
function nearest(svg,clientX){
  const {start,end,count}=svg.dataset,x=clientX-svg.getBoundingClientRect().left;
  return Math.round(Math.min(1,Math.max(0,(x-start)/(end-start)))*(count-1));
}
const api={view,draw,nearest,range,variants};
if(node)module.exports=api;else global.MeowTrends=api;
})(typeof window!=='undefined'?window:globalThis);
