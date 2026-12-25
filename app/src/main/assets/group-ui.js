(function(global){
'use strict';
const M=global.MeowModel,G=global.MeowGroups;
const scopes=[['single','动作'],['muscle','肌群'],['whole','全身'],['ppl','推拉腿'],['body','减脂']];
const metrics=[['change','表现','%'],['volume','容量','kg·次'],['reps','次数','次'],['sets','组数','组']];
const {fmt,pct,method,setText}=G;
function tabs(u){
  return `<div class="group-tabs" role="group" aria-label="进步范围">${scopes.map(([key,name])=>
   `<button data-scope="${key}" aria-pressed="${(u.trendScope||'single')===key}">${name}</button>`).join('')}</div>`;
}
function scopeFor(D,u){
  const current=D.catalog.find(e=>e.id===u.trendExercise);
  const muscle=u.groupMuscle||current?.muscle||'胸';
  const split=u.groupSplit??Math.max(0,M.SPLITS.three.findIndex(s=>s.muscles.includes(muscle)));
  return {mode:u.trendScope,muscle,split,related:u.groupRelated!==false};
}
function selector(scope,I){
  if(scope.mode==='muscle')return `<div class="group-muscle">
    <select data-group-muscle aria-label="选择肌群">${M.MUSCLES.map(m=>`<option ${m===scope.muscle?'selected':''}>${m}</option>`).join('')}</select>
    <button data-group-related aria-pressed="${scope.related}">${I(scope.related?'circle-check':'circle',16)}含协同动作</button>
   </div>`;
  if(scope.mode==='ppl')return `<div class="group-split" role="group" aria-label="训练分化">
    ${M.SPLITS.three.map((plan,i)=>`<button data-group-split="${i}" aria-pressed="${scope.split===i}">${plan.name}<small>${plan.muscles.join(' · ')}</small></button>`).join('')}
   </div>`;
  return '';
}
function name(scope){
  return scope.mode==='whole'?'全身':scope.mode==='muscle'?scope.muscle:M.SPLITS.three[scope.split].name;
}
function movements(report,scope,E,I){
  const {items,counts}=report;
  const ordered=items.slice().sort((a,b)=>Number(b.focus)-Number(a.focus)||Number(!!b.change)-Number(!!a.change)||(b.count>0)-(a.count>0)||(b.change||0)-(a.change||0));
  return `<section class="mf-report-panel group-moves">
   <h3>动作对比 <button class="group-export" data-action="export">${I('share-2',15)}导出日志</button></h3>
   <div class="mf-small">${items.length} 个动作 · 区间首次 → 最近一次${counts.pending?' · '+counts.pending+' 个动作待比较':''}</div>
   ${ordered.map(({exercise:e,rows,change})=>`
    <div class="group-move">
     <div><strong>${E(e.name)}</strong><small>${scope.mode==='muscle'&&e.muscle!==scope.muscle?'协同 · ':''}${E(e.muscle)}</small>
       ${rows.length>1&&change!=null?`<b>综合 ${pct(change)}</b>`:''}
       <button data-exercise-settings="${E(e.id)}" aria-label="${E(e.name)}动作设置">${I('sliders-horizontal',16)}</button>
     </div>
     ${rows.map(r=>`<button class="group-row" data-group-open="${E(e.id)}" data-track-key="${E(M.Records.key(r))}" data-kind-key="${r.kind}" data-grip="${E(r.variant)}">
       <span><small>${E(method(r))}${r.variant?' · '+E(r.variant):''} · ${r.points.length} 次训练</small><small>${E(M.Records.standard(r))}</small>
        <span>${setText(r,r.first)}${r.change==null?'':' → '+setText(r,r.points.at(-1))}</span>
        <small>${r.points.length===1?'记录于':r.first.date.slice(5)+' → '}${r.points.at(-1).date.slice(5)}${r.flagged.length?' · 备注含辅助，核对重量方式':''}</small></span>
       <b class="${r.change==null?'is-new':r.change<0?'is-down':''}">${r.change==null?'待比较':pct(r.change)}</b>${I('chevron-right',14)}
     </button>`).join('')}
    </div>`).join('')}
  </section>`;
}
function guide(scope){
  const inclusion=scope.mode==='muscle'?'默认含协同动作。在动作设置中可更改协同肌群。':
    scope.mode==='ppl'?'按训练首页三分化的主练部位归类。核心单独计入全身和肌群。':'包含所有主练部位，每组只计一次。';
  return `<div class="group-guide">
    <p>${inclusion}只计已完成训练的正式组和旧版普通组。排除热身、递减、复杂组和缺少有效数据的组。</p>
    ${G.explanation.map(x=>`<p>${x}</p>`).join('')}
    <p>容量合计各组记录重量 × 次数，单边不翻倍，额外负重仅计外加重量。自重和器械辅助只计组数与次数。表现变化用来比较训练记录，无法直接衡量肌肉增长。</p>
  </div>`;
}
function view({D,u,I,E,sessions,graph}){
  const scope=scopeFor(D,u),report=G.summarize(D,sessions,scope);
  const {counts,items,days,sets,reps,volume,excluded}=report;
  const [metric,,unit]=metrics.find(([id])=>id===u.groupMetric)||metrics[0];
  const points=G.curve(report,metric),index=u.point==null?points.length-1:Math.min(u.point,points.length-1);
  const p=points[index],prev=points[index-1],performance=metric==='change';
  const noPoints=!days.length?'这个范围还没有可统计的训练。':performance?'同一动作、重量方式和握法练满两次，就能比较变化。':'这个范围没有可计算容量的重量记录。可切换到次数或组数。';
  const delta=prev?Number((p.value-prev.value).toFixed(2)):null;
  const caption=performance?(p?.compared?p.compared+' 个动作 · 加权中位数':'区间起点'):
    delta==null?'本期首次':!delta?'与上次持平':'比上次 '+(delta>0?'+':'')+fmt(delta)+' '+unit;
  return `<section class="mf-report-panel trend-chart group-chart">
    <h3>${name(scope)} · 综合表现<button data-group-help aria-expanded="${!!u.groupHelp}">怎么算的${I('chevron-down',14)}</button></h3>
    ${u.groupHelp?guide(scope)+`<details class="mm-more"><summary>各动作变化与权重</summary>
    ${items.map(x=>`<div class="review-math">${E(x.exercise.name)} · ${x.change==null?'待比较':pct(x.change)+' · 权重 '+fmt(x.weight)+' · '+x.lastDate}</div>`).join('')}</details>`:''}
    ${selector(scope,I)}
    ${global.MeowReview.overview(D,u,report,I)}
    <div class="group-stats">
      <span><b>${days.length}</b>训练场次</span><span><b>${items.length}</b>动作</span><span><b>${fmt(sets)}</b>组数</span><span><b>${fmt(reps)}</b>总次数</span>
    </div>
    <div class="mf-type-row" role="group" aria-label="整体进步指标">${metrics.map(([id,title])=>
      `<button data-group-metric="${id}" aria-pressed="${id===metric}">${title}</button>`).join('')}</div>
    ${p?`<div class="trend-reading" aria-live="polite">
        <span><strong>${performance?pct(p.value):fmt(p.value)}</strong>${performance?'':' '+unit}</span><small>${caption}</small>
      </div>
      ${graph(points,index,E,I)}
     `:`<p class="mf-small group-empty">${noPoints}</p>`}
    ${days.length?`<div class="mf-small group-note">截至 ${days.at(-1).date.slice(5)} · 近 30 天有更新 ${report.recent} / ${report.compared} 个可比动作${report.compared&&report.compared<3?' · 样本少':''}</div>
      <div class="group-counts"><span>${counts.improved} 进步</span><span>${counts.flat} 持平</span><span>${counts.declined} 回落</span><span>${counts.pending} 待比较</span></div>
      <div class="mf-small group-note">区间总容量 ${volume==null?'—':fmt(volume)+' kg·次'}${report.loaded<sets?' · '+(sets-report.loaded)+' 组仅计次数':''}</div>`:''}
    ${excluded?`<div class="mf-small group-note">${excluded} 组未计入 · ${E(M.Records.excludedText(report.reasons))}</div>`:''}
  </section>${items.length?movements(report,scope,E,I):''}`;
}
function click(b,{D,u,Trends,sortedSessions,render,root}){
  const d=b.dataset;
  let scroll=false;
  if(d.scope||d.groupPick){
    u.trendScope=d.scope||'muscle';u.compareOptions={};
    u.groupHelp=false;
    if(d.groupPick){u.groupMuscle=d.groupPick;u.groupMetric='change';scroll=true;}
  }else if(d.groupSplit!==undefined)u.groupSplit=Number(d.groupSplit);
  else if(b.hasAttribute('data-group-related'))u.groupRelated=u.groupRelated===false;
  else if(d.groupMetric)u.groupMetric=d.groupMetric;
  else if(b.hasAttribute('data-group-help')){u.groupHelp=!u.groupHelp;render();return true;}
  else if(d.groupOpen){
    const choices=Trends.variants(sortedSessions()).get(d.groupOpen)||[];
    const index=choices.findIndex(v=>M.Records.key(v)===d.trackKey);
    if(index<0)return false;
    const scope=scopeFor(D,u);
    u.groupMuscle=scope.muscle;u.groupSplit=scope.split;
    u.trendScope='single';u.trendExercise=d.groupOpen;u.trendChoice=index;
    u.compareOptions={};u.metric='combined';u.trendMethod='performance';
    u.trendTarget=null;u.trendHelp=false;u.trendLoad=null;
    scroll=true;
  }else return false;
  u.point=null;render();
  if(scroll)root.querySelector('.group-tabs')?.scrollIntoView({block:'start'});
  return true;
}
global.MeowGroupUI={tabs,view,click};
})(window);
