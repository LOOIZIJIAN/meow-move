(function(global){
'use strict';
const M=global.MeowModel,B=M.Measures,G=global.MeowGoals,R=M.Records;
let c;
const init=x=>{c=x;};
const E=s=>c.E(s),I=(n,size)=>c.I(n,size),n=R.num;
const unit=k=>B.info[k][1],label=k=>B.info[k][0];
const days=['7','30','90','all','custom'];
const dateInput=(id,name,val,min='')=>`<label class="mf-field">${name}<input type="date" id="${id}" min="${min}" value="${E(val)}"></label>`;
function field(id,title,val='',kind='number',attrs=''){
 return `<label class="mf-field">${title}<input id="${id}" type="${kind}" ${kind==='number'?'step="any" inputmode="decimal"':''} ${attrs} value="${E(val)}"></label>`;
}
function shortcut(state){
 const today=M.day(),row=B.get(state,today);
 return `<div class="measure-quick">
  <button data-body-log="${today}">${I('scale',20)}<strong>记体重</strong><small>${row?.weight!=null?'今天 '+B.pretty(row.weight,'weight'):row?'补充今日记录':'今天'}</small></button>
  <button data-body-open>${I('chart-no-axes-combined',16)}减脂趋势${I('chevron-right',14)}</button>
 </div>`;
}
function measureForm(state,date){
 const r=B.get(state,date)||{},sum=M.Cardio.total(state.sessions.filter(s=>s.date===date).flatMap(s=>s.cardio||[]));
 const known=Math.round(sum.seconds/60);
 const metric=k=>field('measure-'+k,label(k)+' · '+unit(k),r[k]);
 return `<div class="measure-form">
  ${dateInput('measure-date','记录日期',date)}
  <div class="measure-input">${field('measure-weight','体重',r.weight,'number','data-factor="1"')}
    <button data-unit-switch="weight" type="button" aria-label="切换体重单位">kg</button></div>
  <div class="mf-date-grid"><div class="measure-input">${field('measure-waist','腰围',r.waist,'number','data-factor="1"')}
    <button data-unit-switch="waist" type="button" aria-label="切换腰围单位">cm</button></div>${metric('fat')}</div>
  <details class="mm-more" ${['source','kcal','protein','steps','minutes','note'].some(k=>r[k]!=null)?'open':''}>
   <summary>饮食、活动与测量备注</summary>
   ${field('measure-source','体脂测量来源',r.source,'text','maxlength="80" placeholder="例如体脂秤"')}
   <div class="mf-date-grid">${metric('kcal')}${metric('protein')}${metric('steps')}${metric('minutes')}</div>
   <p class="mf-small">${known?'训练日志已记录有氧 '+known+' 分钟。':''}手填分钟独立保存，与日志不叠加。</p>
   <label class="mf-field">备注<textarea id="measure-note" rows="2" maxlength="2000">${E(r.note)}</textarea></label>
  </details>
  <button class="mf-primary mf-primary-full" data-body-save>${r.date?'更新记录':'保存记录'}</button>
  ${r.date?`<button class="mf-text-button" data-body-delete="${date}">删除这一天</button>`:''}
  <p class="mf-small">同一天保存为一条记录。只填一项也可以。</p></div>`;
}
function phaseForm(state){
 const p=c.u.phaseDraft;
 return `<div class="mf-date-grid">${dateInput('phase-start','开始日期',p.start)}${dateInput('phase-end','截止日期（选填）',p.end)}</div>
 <div class="mf-small">至少设置一个下降目标。可以稍后确认起点。手填起点不会新增实测记录。</div>
 ${B.metrics.map(k=>`<section class="phase-metric">
  <b>${label(k)} · ${unit(k)}</b><div class="mf-date-grid">
  ${field('phase-base-'+k,'确认起点',p.base[k],'number',`data-base="${k}" data-source="${p.baseDates?.[k]||''}"`)}
  ${field('phase-target-'+k,'目标值',p.targets[k])}</div>
  <div data-suggestion="${k}"></div>
 </section>`).join('')}
 <button class="mf-primary mf-primary-full" data-phase-save>保存阶段</button>`;
}
function dialog(){
 const {D,u}=c;
 if(u.modal==='measurement')return {title:u.measureDate===M.day()?'今天的记录':'补录与编辑',body:measureForm(D,u.measureDate)};
 if(u.modal==='phase')return {title:u.phaseDraft.id?'编辑减脂阶段':'新建减脂阶段',body:phaseForm(D)};
 if(u.modal==='deleteMeasure')return {title:'删除当日记录？',body:`<p>${u.measureDate} 的测量、饮食和备注将一起删除，可以撤销。</p><button class="mf-primary mf-primary-full" data-body-remove>确认删除</button>`};
}
const byId=id=>c.root.querySelector('#'+id);
function suggest(){
 const start=byId('phase-start').value,end=byId('phase-end').value||M.day();
 for(const k of B.metrics){
  const a=B.list(c.D,start,end).reverse().find(row=>row[k]!=null);
  const input=byId('phase-base-'+k);
  const slot=c.root.querySelector('[data-suggestion='+k+']');
  slot.innerHTML=input.dataset.source?`<small>起点已确认 · ${E(input.dataset.source)}</small>`:
    a?`<button class="mf-text-button" data-use-start="${k}" data-date-source="${a.date}">采用 ${a.date} 实测 ${B.pretty(a[k],k)}</button>`:'<small>阶段内暂无实测，可手填起点</small>';
 }
}
function after(){
 if(c.u.modal==='phase')suggest();
}
function phaseCard(state,p,today){
 const end=B.cutoff(p,today),done=p.closed||p.end&&p.end<today;
 const values=B.progress(state,p,today);
 const moves=B.movementLines(state,p.start,end);
 return `<section class="mf-report-panel measure-phase">
  <h3>${p.archived?'已归档':done?'已结束':today<p.start?'待开始':'本阶段'}<button class="mf-text-button" data-phase-edit="${E(p.id)}">编辑</button></h3>
  <span class="mf-small">${p.start} → ${p.closed||p.end||'未设截止日'}</span>
  ${Object.entries(values).map(([k,x])=>`<div class="measure-progress">
    <div><b>${label(k)}　${x.base==null?'待确认起点':n(x.base)} → ${B.pretty(x.target,k)}</b><strong>${x.base==null?'—':x.percent==null?'记录不足':x.percent===100?'已达成':n(x.percent)+'%'}</strong></div>
    ${x.percent==null?'':`<div class="mf-progress"><span style="width:${x.percent}%"></span></div>`}
    <small>${k==='weight'?'阶段内 7 日均重 · '+x.count+'/7':'阶段实测'}　${x.current==null?'记录不足':B.pretty(x.current,k)}${k!=='weight'&&x.latest?' · '+x.latest.date:''}</small>
    <small>最新实测 ${x.latest?x.latest.date+' · '+B.pretty(x.latest.value,k):'未记录'} · 较起点${B.difference(x.actualDelta,k)}</small>
  </div>`).join('')}
  <h4>阶段主要动作</h4>
  ${moves.map(line=>`<div class="phase-move">${E(line)}</div>`).join('')||'<p class="mf-small">暂无同期动作记录</p>'}
  <div class="mf-inline-actions">
   ${!done&&today>=p.start?`<button class="mf-text-button" data-phase-end="${E(p.id)}">今天结束</button>`:''}
   <button class="mf-text-button" data-phase-archive="${E(p.id)}">${p.archived?'恢复阶段':'归档阶段'}</button>
  </div>
 </section>`;
}
function chart(points,target,k){
 if(!points.length)return '<div class="measure-empty">所选日期没有这项实测</div>';
 const values=points.flatMap(p=>[p.value,p.mean]).filter(x=>x!=null);
 if(target)values.push(target);
 const lo=Math.min(...values),hi=Math.max(...values),pad=Math.max(.3,(hi-lo)*.12);
 const days=G.days(points[0].date,points.at(-1).date);
 const x=p=>days?42+G.days(points[0].date,p.date)/days*254:169;
 const y=v=>14+(hi+pad-v)/(hi+2*pad-lo)*128;
 let line='',last;
 for(const p of points){
  if(p.mean!=null)line+=(last&&G.days(last,p.date)<=1?' L':' M')+x(p)+' '+y(p.mean);
  last=p.mean!=null?p.date:null;
 }
 return `<div class="measure-plot">
 <svg viewBox="0 0 312 168" role="img" aria-label="${label(k)}实测与七日移动均值">
 ${[0,.5,1].map(t=>{const v=hi+pad-t*(hi+2*pad-lo);return `<text x="37" text-anchor="end" y="${y(v)+4}">${n(v)}</text><path d="M42 ${y(v)} H296" stroke="var(--line)" stroke-dasharray="3 4"/>`}).join('')}
 ${target?`<path d="M42 ${y(target)} H296" stroke="var(--mm-gold)" stroke-width="2" stroke-dasharray="5 4"/>`:''}
 <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round"/>
 ${points.map(p=>`${p.mean!=null?`<circle cx="${x(p)}" cy="${y(p.mean)}" r="2" fill="var(--accent)"/>`:''}
 ${p.value==null?'':`<circle cx="${x(p)}" cy="${y(p.value)}" r="4" fill="var(--sheet)" stroke="var(--mm-blue)" stroke-width="2"/>
 <circle cx="${x(p)}" cy="${y(p.value)}" r="10" fill="transparent" data-measure-point="${p.date}"/>`}`).join('')}
 <text x="42" y="162">${points[0].date.slice(5)}</text><text x="296" y="162" text-anchor="end">${points.at(-1).date.slice(5)}</text></svg>
 <div class="measure-legend"><span>○ 实测 ${unit(k)}</span><span>━ 7 日均值</span>${target?`<span>┄ 目标 ${n(target)}</span>`:''}</div></div>`;
}
function view(state,u){
 const today=M.day(),k=u.measureMetric||'weight',period=u.measurePeriod||'30';
 const end=period==='custom'?u.measureTo||today:today;
 const from=period==='all'?'':period==='custom'?u.measureFrom||'':G.dateAt(end,1-Number(period));
 const asOf=end<today?end:today;
 const all=B.list(state,'',asOf),stats=B.stats(state,'weight',asOf),v=B.stats(state,k,asOf);
 const phases=B.phases(state),visible=phases.filter(p=>!p.archived).sort((a,b)=>b.start.localeCompare(a.start));
 const target=visible.find(p=>p.start<=today&&B.cutoff(p,today)===today&&!p.closed&&p.targets[k])?.targets[k];
 const rows=B.list(state,from,end),points=B.chartSeries(state,k,from,end);
 const start=visible.find(p=>p.start<=asOf&&!p.closed&&(!p.end||p.end>=asOf)&&p.base[k]);
 const change=start?B.progress(state,start,asOf)[k].actualDelta:v.delta;
 const value=v.latest?B.pretty(v.latest.value,k):'未记录';
 const undo=state.measures?.undo;
 return `<div class="dash-title"><h1>减脂记录</h1><button class="dash-link" data-body-log="${today}">${I('plus',16)}记体重</button></div>
  ${global.MeowGroupUI.tabs(u)}
  ${undo?`<button class="mf-text-button" data-body-undo>撤销删除 · ${undo.date}</button>`:''}
  <section class="mf-report-panel measure-panel">
   <div class="mf-type-row">${B.metrics.map(m=>`<button data-body-metric="${m}" aria-pressed="${m===k}">${label(m)}</button>`).join('')}</div>
   <div class="measure-main"><span><small>最新${label(k)} · ${v.latest?.date||'暂无记录'}</small><strong>${value}</strong></span>
    <button class="mf-text-button" data-body-log="${v.latest?.date||today}">${v.latest?'编辑':'录入'}${I('pencil',14)}</button></div>
   <div class="mf-small">${start?'阶段起点':'首次测量'}以来${B.difference(change,k)} · 共 ${all.length} 个记录日</div>
   ${asOf!==today?`<div class="mf-small">统计截至 ${asOf}</div>`:''}
   <div class="measure-totals">
    <div>7 日均重 · ${stats.count}/7<b>${stats.mean==null?'记录不足':B.pretty(stats.mean,'weight')}</b></div>
    <div>较前 7 日 · ${stats.priorCount}/7<b>${B.difference(stats.change,'weight')}</b>${stats.rate==null?'':n(stats.rate)+'%'}</div>
   </div>
   <div class="measure-period">${days.map((d,i)=>`<button data-body-period="${d}" aria-pressed="${period===d}">${['7 天','30 天','90 天','全部','自选'][i]}</button>`).join('')}</div>
   ${period==='custom'?`<div class="mf-date-grid">${dateInput('measure-from','开始日期',from)}${dateInput('measure-to','截止日期',end)}</div>`:''}
   ${from>end?'<p class="mf-dialog-error">开始日期不能晚于截止日期</p>':chart(points,target,k)}
   ${!all.length?`<button class="mf-primary mf-primary-full" data-body-log="${today}">记录第一次体重</button>`:''}
   <div class="mf-inline-actions"><button class="mf-text-button" data-body-log="${today}">补录日期</button><button class="mf-text-button" data-phase-new>新建阶段</button></div>
  </section>
  ${visible.map(p=>phaseCard(state,p,today)).join('')}
  ${phases.some(p=>p.archived)?`<details class="mm-more"><summary>归档阶段</summary>${phases.filter(p=>p.archived).map(p=>phaseCard(state,p,today)).join('')}</details>`:''}
  <section class="mf-report-panel"><div class="dash-title"><h3>历史记录 · ${rows.length} 天</h3><button class="mf-text-button" data-action="export">导出日志</button></div>
   ${rows.slice(0,u.measureLimit||30).map(r=>`<button class="measure-history" data-body-log="${r.date}"><strong>${r.date}</strong><span>${Object.keys(B.info).filter(m=>r[m]!=null).map(m=>B.pretty(r[m],m)).join(' · ')||'备注'}${r.note?' · '+E(r.note):''}</span>${I('pencil',14)}</button>`).join('')}
   ${rows.length>(u.measureLimit||30)?'<button class="mf-text-button" data-body-more>查看更多</button>':''}
   ${!rows.length?'<p class="mf-small">所选日期内暂无记录</p>':''}
  </section>`;
}
function open(date){
 const {u,D}=c;u.measureDate=date;u.modal='measurement';c.render();
 byId('measure-weight').focus({preventScroll:true});
}
function error(message){byId('dialog-error').textContent=message;byId('dialog-error').scrollIntoView({block:'nearest'});}
function save(fn){
 try{fn(M.clone(c.D));}catch(e){error(e.message);return false;}
 if(!c.mutate(()=>fn(c.D),true)){error('保存失败，输入已保留，请重试');return false;}
 return true;
}
function click(b){
 const {u,D}=c,d=b.dataset;
 if(d.bodyLog||d.measurePoint){open(d.bodyLog||d.measurePoint);return true;}
 if('bodyOpen' in d){c.route('trend');u.trendScope='body';c.render(false);return true;}
 if('unitSwitch' in d){
  const input=byId('measure-'+d.unitSwitch),metric=input.dataset.factor==='1',weight=d.unitSwitch==='weight';
  const factor=metric?(weight?0.45359237:2.54):1;
  if(input.value){
   const base=input.dataset.display===input.value?Number(input.dataset.canonical):Number(input.value)*Number(input.dataset.factor);
   input.value=Number((base/factor).toFixed(6));
   input.dataset.display=input.value;input.dataset.canonical=String(base);
  }
  input.dataset.factor=factor;b.textContent=metric?(weight?'lb':'in'):(weight?'kg':'cm');return true;
 }
 if('bodySave' in d){
  const date=byId('measure-date').value;
  if(!G.dateOK(date)||date>M.day()){error('请填写今天或以前的日期');return true;}
  const patch={};
  for(const k of B.fields){
   const input=byId('measure-'+k);
   if(input.validity.badInput){error('请填写有效数字');return true;}
   patch[k]=input.value&&input.dataset.factor?
    (input.dataset.display===input.value?Number(input.dataset.canonical):Number(input.value)*Number(input.dataset.factor)):input.value;
  }
  if(!save(state=>B.save(state,date,patch)))return true;
  if(u.measurePeriod==='custom'||u.measurePeriod!=='all'&&date<G.dateAt(M.day(),1-Number(u.measurePeriod||30)))u.measurePeriod='all';
  u.modal=null;
  if(patch.weight!==''||patch.waist!==''||patch.fat!=='')u.measureMetric=B.metrics.find(k=>patch[k]!=='');
  if(u.route!=='trend')c.route('trend');
  u.trendScope='body';if(date<G.dateAt(M.day(),-29))u.measurePeriod='all';
  c.render(false);c.toast('已保存 '+date);return true;
 }
 if(d.bodyDelete){u.modal='deleteMeasure';c.render();return true;}
 if('bodyRemove' in d){if(!save(s=>B.remove(s,u.measureDate)))return true;u.modal=null;u.trendScope='body';if(u.route!=='trend'){c.route('trend');u.trendScope='body';}c.render(false);return true;}
 if('bodyUndo' in d){if(c.mutate(()=>B.undo(D),true))c.render();return true;}
 if('bodyMore' in d){u.measureLimit=(u.measureLimit||30)+30;c.render();return true;}
 if(d.bodyMetric||d.bodyPeriod){if(d.bodyMetric)u.measureMetric=d.bodyMetric;else u.measurePeriod=d.bodyPeriod;u.measureLimit=30;c.render();return true;}
 if('phaseNew' in d||d.phaseEdit){
  const existing=B.phases(D).find(p=>p.id===d.phaseEdit);
  u.phaseDraft=existing?M.clone(existing):{start:M.day(),end:'',base:{},targets:{}};
  u.modal='phase';c.render();return true;
 }
 if(d.useStart){
  const input=byId('phase-base-'+d.useStart);input.value=B.get(D,d.dateSource)[d.useStart];input.dataset.source=d.dateSource;suggest();return true;
 }
 if('phaseSave' in d){
  const p={...u.phaseDraft,start:byId('phase-start').value,end:byId('phase-end').value,base:{},targets:{},baseDates:{}};
  for(const k of B.metrics){const x=byId('phase-base-'+k);p.base[k]=x.value;p.targets[k]=byId('phase-target-'+k).value;if(x.dataset.source)p.baseDates[k]=x.dataset.source;}
  if(!save(state=>B.phase(state,p)))return true;
  u.modal=null;c.render();return true;
 }
 if(d.phaseEnd||d.phaseArchive){
  const p=B.phases(D).find(x=>x.id===(d.phaseEnd||d.phaseArchive));
  if(p&&c.mutate(()=>B.phase(D,{...p,...(d.phaseEnd?{closed:M.day()}:{archived:!p.archived})}),true))c.render();
  return true;
 }
 return false;
}
function change(t){
 if(t.id==='measure-date'&&G.dateOK(t.value)){
  const next=t.value;
  if(next===c.u.measureDate)return true;
  const existing=B.get(c.D,next);
  const old=B.get(c.D,c.u.measureDate);
  if(existing||old){c.u.measureDate=next;c.render();}
  else c.u.measureDate=next;
  return true;
 }
 if(t.id==='measure-from'||t.id==='measure-to'){
  c.u[t.id.endsWith('from')?'measureFrom':'measureTo']=t.value;c.render();return true;
 }
 if(t.id==='phase-start'||t.id==='phase-end'||t.dataset.base){
  if(t.dataset.base)delete t.dataset.source;
  suggest();return true;
 }
 return false;
}
global.MeowBodyUI={init,view,shortcut,dialog,click,change,after};
})(window);
