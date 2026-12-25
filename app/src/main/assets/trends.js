(function(global){
'use strict';
const L=typeof module!=='undefined'&&module.exports?require('./load.js'):global.MeowLoad;
const node=typeof module!=='undefined'&&module.exports;
const M=node?require('./model.js'):global.MeowModel,T=node?require('./training.js'):global.MeowTraining;

const R=M.Records;
const G=node?require('./groups.js'):global.MeowGroups;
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
      if(R.reason(set))continue;
      const {kind}=set,variant=set.variant||'';
      if(!all.has(e.exerciseId))all.set(e.exerciseId,[]);
      const list=all.get(e.exerciseId);
      const item={kind,variant};
      const source=R.normalized(set,e);
      for(const k of ['equipmentVariant','rom','form'])if(source[k])item[k]=source[k];
      if(!list.some(x=>R.key(x)===R.key(item)))list.push(item);
    }
  }
  return all;
}
// Resolve one metric for the whole curve. Never splice together different units.
function progress(sessions,eid,{kind,variant},tab,method,minReps,load){
  const series=(metric,filter)=>{
    const data=metric!=='e1rm'?sessions:sessions.map(s=>({...s,exercises:s.exercises.map(e=>({...e,sets:e.sets.filter(x=>R.estimated(x)&&x.reps>=2)}))}));
    return M.series({sessions:data},eid,kind,variant,metric,filter);
  };
  if(tab!=='combined')return {metric:tab,points:series(tab,load)};
  if(method==='performance'||(!method&&minReps==null)){
    const row=G.performance(sessions,eid,kind,variant);
    if(method==='performance'||row?.points.length>1){
      return {metric:'performance',points:row?.points||[],flagged:row?.flagged||[]};
    }
  }
  if(kind==='body')return {metric:'totalReps',points:series('totalReps')};
  if(L.special(kind)){
    const {levels,common,count}=M.repTargets(sessions,eid,kind,variant);
    const target=minReps??common;
    if(target&&!levels.includes(target))levels.push(target);
    const points=series('target',target);
    return {metric:'target',points,levels,target,skipped:count-points.length};
  }
  const estimates=series('e1rm'),volumes=series('volume');
  const metric=method||(estimates.length?'e1rm':'volume');
  return {metric,points:metric==='e1rm'?estimates:volumes,skipped:volumes.length-estimates.length};
}
function view({D,u,I,S,E,tint,cat,dates,TU,sortedSessions,weekCounts,dateLabel}){
  const sessions=sortedSessions().filter(s=>s.date<=M.day());
  const week=M.weekly(D),goal=D.preferences.weeklyGoal;
  if(u.trendScope==='body')return global.MeowBodyUI.view(D,u);
  const summary=`<h1 class="mf-greeting">训练趋势</h1>
   <section class="trend-overview">
    <span>${S('notebook',38)}<span>累计训练<strong>${sessions.length}<small> 次</small></strong></span></span>
    <span>${S('calendar',38)}<span>本周训练<strong>${week}<small> / ${goal} 次</small></strong></span></span>
   </section>`;
  if(!sessions.length)return summary+global.MeowGroupUI.tabs(u)+`<section class="mf-report-panel trend-intro">
    ${I('chart-no-axes-combined',28)}<h2>还没有训练记录</h2>
    <p>完成一次训练，就能在这里看到训练频率、部位分布和动作成绩。</p>
    <button class="mf-primary mf-primary-full" data-action="${D.active?'start':'home'}">${I('dumbbell',19)}${D.active?'继续训练':'去选训练'}</button>
    <button data-action="import">${I('file-input',16)}导入已有记录</button>
  </section>`;
  const groups=variants(sessions),ids=[...groups.keys()];
  if(!groups.has(u.trendExercise)){u.trendExercise=ids[0];u.trendChoice=0;}
  const choices=groups.get(u.trendExercise)||[];
  u.trendChoice=Math.min(u.trendChoice,Math.max(0,choices.length-1));
  const choice=choices[u.trendChoice]||{kind:'recorded',variant:''};
  const tab=choice.kind==='body'&&u.metric==='weight'?'reps':u.metric;
  const {from,to}=u.trendRange;
  const special=L.special(choice.kind),assisted=choice.kind==='assisted';
  const track=sessions.map(s=>({...s,exercises:s.exercises.filter(e=>e.exerciseId===u.trendExercise).map(e=>({...e,sets:e.sets.filter(x=>!R.reason(x)).map(x=>R.normalized(x,e)).filter(x=>R.key(x)===R.key(choice))}))}));
  const weights=special?M.loads(track,u.trendExercise,choice.kind,choice.variant):[];
  const load=weights.includes(u.trendLoad)?u.trendLoad:weights[0];
  const scoped=sessions.filter(s=>(!from||s.date>=from)&&(!to||s.date<=to));
  const quick=`<div class="trend-period" role="group" aria-label="训练表现与有氧的日期范围">
    ${[['0','全部'],['30','近 30 天'],['90','近 90 天'],['custom','自选']].map(([v,l])=>`<button data-period="${v}" aria-pressed="${u.period===v}">${l}</button>`).join('')}
   </div>${u.period==='custom'?dates():''}`;
  const lifting=sessions.filter(s=>s.exercises.length);
  const tabs=global.MeowGroupUI.tabs(u);
  const invalid=from&&to&&from>to;
  const cardio=invalid?'':global.MeowCardioUI.trend(sessions,from,to,I);
  if(lifting.length&&u.trendScope&&u.trendScope!=='single'&&!invalid){
    return summary+quick+tabs+global.MeowGroupUI.view({D,u,E,I,sessions:scoped,graph})+cardio;
  }
  const result=progress(track.filter(s=>(!from||s.date>=from)&&(!to||s.date<=to)),u.trendExercise,choice,tab,u.trendMethod,u.trendTarget,load);
  const {metric,points}=result;
  const st=M.stats({catalog:D.catalog,sessions:lifting},from||'',to||'9999-12-31');
  const help='只比较相同动作、重量方式和握法的正式组与旧记录的普通组。热身组、递减组和复杂组不计入。每个点代表一次训练。「较起点」与区间首次比较，其他指标与上一次比较。';
  const empty=!scoped.length?'所选时间内没有训练记录。':
    metric==='target'&&result.skipped?'没有单组达到所选次数。可选更低的次数或扩大日期范围。':
    metric==='e1rm'?`没有符合条件的单组。估算需正重量、每组 2–${L.estimateRepLimit} 次。单次看实测。部分行程、借力或高次数重组不估算。`:
    metric==='volume'?'没有可比较的正重量记录。单组容量需要公斤数和次数。':'所选时间内没有这个动作的可比较记录。';
  const chart=ids.length?`<div class="mf-trend-pick"><span class="mf-tile ${tint(cat(u.trendExercise)?.muscle)}">${S(global.MeowArt.exercise(D,cat(u.trendExercise)),32)}</span>
     <label class="mf-field mx-nolabel"><select data-trend-exercise aria-label="动作">${ids.map(id=>`<option value="${E(id)}" ${id===u.trendExercise?'selected':''}>${E(cat(id)?.name)}</option>`).join('')}</select></label></div>
     <select class="mf-select" data-trend-choice aria-label="重量方式和握法">${choices.map((v,i)=>`<option value="${i}" ${i===u.trendChoice?'selected':''}>${M.kindName(v.kind)}${v.variant?' · '+E(v.variant):''} · ${E(R.standard(v))}</option>`).join('')}</select>
     <div class="mf-type-row" role="group" aria-label="动作进步指标">
       ${choice.kind==='body'?'':`<button data-metric="weight" aria-pressed="${tab==='weight'}">${special?L.metric(choice.kind):'最高工作重量'}</button>`}
       <button data-metric="reps" aria-pressed="${tab==='reps'}">${special?'同重量次数':'单组最多次数'}</button>
       <button data-metric="combined" aria-pressed="${tab==='combined'}">综合表现</button>
     </div>
     ${special&&metric==='reps'?`<select class="mf-select" data-trend-load aria-label="比较相同重量的次数">${weights.map(w=>`<option value="${w}" ${load===w?'selected':''}>${L.prefix(choice.kind)}${w} kg</option>`).join('')}</select>`:''}
     ${assisted&&tab!=='combined'?'<div class="load-tip">辅助越少，器械帮得越少。次数只比较相同辅助重量。</div>':''}
     ${tab==='combined'?methodControls(result,choice.kind,u,I):''}
     ${points.length?plot(points,metric,choice.kind,u,E,I):`<p class="mf-small">${empty}</p>`}`
     :'<p class="mf-small">还没有可比较的成绩。记录正式组的重量和次数，或自重动作的次数，就可以查看曲线。</p>';
  const weeks=weekCounts(),top=Math.max(...weeks.map(v=>v.n),1);
  const distribution=Object.entries(st.muscles).sort((a,b)=>b[1]-a[1]);
  return summary+quick+tabs+(invalid?'<p role="alert" class="mf-dialog-error">开始日期不能晚于结束日期。</p>':`
    ${lifting.length?`<section class="mf-report-panel trend-chart"><h3>动作进步${TU.info(help)}</h3>${chart}</section>${global.MeowReview.details(D,u,scoped,choice)}
    <section class="mf-report-panel"><h3>训练部位分布</h3><div class="mf-small">${st.sessions} 次力量训练 · 原始 ${st.sets} 组（含热身）</div>
    ${distribution.map(([m,n])=>`<button class="mf-breakdown" data-group-pick="${E(m)}" aria-label="查看${E(m)}的整体进步，${n} 组"><span class="mf-tile ${tint(m)}">${S(global.MeowArt.GROUP[global.MeowArt.color(m)],24)}</span>
      <span class="mf-breakdown-label">${m}</span><span class="mf-breakdown-track"><span class="is-bar ${tint(m)}" style="width:${100*n/Math.max(distribution[0][1],1)}%"></span></span><span>${n} 组</span>${I('chevron-right',14)}</button>`).join('')}</section>`:''}`)+`
    ${cardio}
    <section class="mf-report-panel"><h3>最近 8 周的训练次数${TU.info('每列从周一开始，本周统计到今天。')}</h3><div class="mx-cols">
    ${weeks.map((v,i)=>`<div class="mx-col${i===weeks.length-1?' is-now':''}"><b>${v.n||''}</b><span style="height:${Math.max(4,v.n/top*86)}px"></span><small>${i===weeks.length-1?'本周':dateLabel(v.from)}</small></div>`).join('')}
    </div></section>`+(lifting.length?TU.analytics({...D,sessions:track.filter(s=>(!from||s.date>=from)&&(!to||s.date<=to))},u.trendExercise,choice,metric==='reps'?load:null):'');
}

function selectedIndex(points,u){
  return u.point==null?points.length-1:Math.min(u.point,points.length-1);
}
function methodControls({metric,points,levels,target,skipped,flagged},kind,u,I){
  const p=points[selectedIndex(points,u)],side=kind==='side'?'单边':'';
  let controls,explain,note='';
  const choices=[['performance','较起点'],...(kind==='body'?[['totalReps','总次数']]:
    L.special(kind)?[['target','达标重量']]:[['e1rm','估算 1RM'],['volume','单组容量']])];
  controls=`<div class="trend-methods" role="group" aria-label="综合表现算法">
      ${choices.map(([key,name])=>
        `<button data-trend-method="${key}" aria-pressed="${metric===key}">${name}</button>`).join('')}
    </div>`;
  let targetField='';
  if(metric==='performance'){
    explain=G.explanation.slice(0,2).join('')+'每一点只比较该次与区间首次，门槛和采用的起点组可能不同。百分比描述该项记录变化。';
    if(flagged?.length)note='自重记录的备注中有辅助信息，请核对 '+flagged.join('、')+' 的重量方式。';
  }else if(metric==='target'){
    const assisted=kind==='assisted',label=assisted?'最少辅助':'最大额外负重';
    if(skipped&&p)note=`${skipped} 次训练没有单组达到 ${target} 次，未纳入比较。`;
    if(target)targetField=`<select data-trend-target aria-label="单组最低次数">${levels.map(n=>
      `<option value="${n}" ${n===target?'selected':''}>至少 ${n} 次 · ${label}</option>`).join('')}</select>`;
    explain=`每次只看单组完成至少 ${target} 次的记录，取${assisted?'辅助最少':'额外负重最大'}的一组，重量相同时选次数更多的组。未达次数的训练不画点。默认选每次训练都能达到的最高次数。缺少实际总负荷，不推算 1RM。`;
  }else if(metric==='totalReps'){

    explain='把同一次训练中这个动作各组的次数相加，同时列出组数和单组最多次数。组数增加也会提高总次数。自重动作实际承担的重量不同，不换算成公斤。';
  }else{
    if(metric==='e1rm'){
      explain=`1RM 是一次能举起的最大重量。按 Brzycki 公式，只算 2–${L.estimateRepLimit} 次，每次取估算值最高的一组。若超过 10 次的组同重或更重，则跳过本次估算。
        <b>重量 × 36 ÷ (37 − 次数)</b>
        ${p?`${p.weight} × 36 ÷ (37 − ${p.reps}) ≈ ${p.value} kg<br>`:''}
        只算实际完成的次数。留有余力时可能低估，适合比较用力程度相近的组。估算仅供看趋势。`;
      if(skipped&&p)note=`${skipped} 次训练有高次数组导致无法可靠估算，切到「较起点」查看。`;
    }else{
      explain=`重量乘以同一组的实际次数，每次训练取乘积最大的一组。所有次数都可比较，适合高次数动作。容量增加也可能来自次数增加，不能据此判断最大力量。
        ${p?`<b>${p.weight} kg × ${p.reps} 次 = ${p.value} kg·次</b>`:''}`;
    }
    if(side)explain+='单边重量按原值计算，不翻倍。';
  }
  return `<div class="trend-method">
    <div>${controls}<button data-trend-help aria-expanded="${!!u.trendHelp}">怎么算的${I('chevron-down',14)}</button></div>
    ${targetField}
    ${u.trendHelp?`<p class="trend-explain">${explain}</p>`:''}
    ${note?`<p>${note}</p>`:''}
  </div>`;
}
function comparison(current,previous,metric,kind,unit){
  if(!previous)return '本期首条记录';
  const delta=Number((current.value-previous.value).toFixed(2));
  if(metric==='target'&&!delta&&current.reps!==previous.reps){
    const n=current.reps-previous.reps;
    return `同重量${n>0?'多':'少'} ${Math.abs(n)} 次`;
  }
  if(!delta)return '与上次持平';
  if(kind==='assisted'&&metric!=='reps')return (delta<0?'辅助减少 ':'辅助增加 ')+Math.abs(delta)+' kg';
  return '比上次 '+(delta>0?'+':'')+delta+' '+unit;
}
function plot(points,metric,kind,u,E,I){
  const unit=metric==='reps'||metric==='totalReps'?'次':metric==='volume'?'kg·次':'kg';
  const index=selectedIndex(points,u);
  const current=points[index],previous=points[index-1];
  if(metric==='performance'){
    const p=current,first=points[0],body=kind==='body';
    const delta=p.reps-p.base.reps;
    const equalLoad=p.weight===p.base.weight;
    const label=points.length===1?'再练一次即可比较':!index?'区间起点':G.method(p);
    const detail=body?`本次 ${p.sets} 组共 ${p.totalReps} 次`:
      p.metric==='e1rm'?`估算 1RM　${M.pairedValue(p.base.weight,p.base.reps,'e1rm').toFixed(1)} → ${M.pairedValue(p.weight,p.reps,'e1rm').toFixed(1)} kg`:
      p.metric==='target'&&kind==='assisted'?'辅助'+(p.weight<p.base.weight?'减少 ':'增加 ')+G.fmt(Math.abs(p.weight-p.base.weight))+' kg':
      p.metric==='target'?'达标重量变化，仅比较这个次数门槛':'同重量比较单组次数';
    const prior=G.priorText(p);
    return `<div class="trend-reading" aria-live="polite">
      <span><strong>${points.length>1?G.pct(p.value):'待比较'}</strong></span><small>${label}</small></div>
      <div class="trend-basis">
        ${index?`<span>起点 ${first.date.slice(5)} <b>${G.setText(p,p.base)}</b></span>`:''}
        <span>本次 ${p.date.slice(5)} <b>${G.setText(p,p)}</b></span>
      </div>
      ${index?`<div class="mf-small group-note">${detail}${equalLoad&&delta&&!prior?' · 单组'+(delta>0?'多':'少')+Math.abs(delta)+'次':''}</div>`:''}
      ${prior?`<div class="mf-small group-note">${prior}</div>`:''}
      ${graph(points,index,E,I)}`;
  }
  const pair=p=>metric==='totalReps'?`${p.sets} 组 · 最多 ${p.bestReps} 次`:`${p.weight??p.value} kg × ${p.reps} 次`;
  const combined=metric!=='weight'&&metric!=='reps';
  return `
   <div class="trend-reading" aria-live="polite">
    <span><strong>${current.value}</strong> ${unit}${!combined&&current.reps?' × '+current.reps+' 次':''}</span>
    <small>${comparison(current,previous,metric,kind,unit)}</small>
   </div>
   ${combined?`<div class="trend-basis">
     <span>本次 <b>${pair(current)}</b></span>
     ${previous?`<span>上次 <b>${pair(previous)}</b></span>`:''}
   </div>`:''}
   ${graph(points,index,E,I)}`;
}
function graph(points,index,E,I){
  const end=points.length-1,current=points[index];
  return `${end?`<svg class="mf-chart" role="img" aria-label="训练趋势，共 ${points.length} 条记录，点选查看成绩" data-points="${E(JSON.stringify(points))}" data-selected="${index}"></svg>`:''}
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
  const raw=Math.max(max-min,Math.max(Math.abs(min),Math.abs(max))*.06,1)/3,mag=10**Math.floor(Math.log10(raw));
  const step=[1,2,2.5,5,10].map(k=>k*mag).find(v=>v>=raw);
  const lo=Math.floor(min/step)*step,hi=Math.ceil(max/step)*step+(max%step===0?step:0);
  const left=Math.max(42,String(Math.round(Math.max(Math.abs(lo),Math.abs(hi)))).length*7+12),right=width-12,top=16,bottom=132,end=points.length-1;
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
    ${min<0&&max>0?`<path d="M${left} ${y(0)}H${right}" stroke="var(--muted)" stroke-dasharray="3 3"/>`:''}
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
const api={view,draw,nearest,range,variants,progress};
if(node)module.exports=api;else global.MeowTrends=api;
})(typeof window!=='undefined'?window:globalThis);
