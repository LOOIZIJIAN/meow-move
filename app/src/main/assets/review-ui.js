(function(global){
'use strict';
const M=global.MeowModel,R=M.Records,G=global.MeowGoals,L=global.MeowLoad,Groups=global.MeowGroups;
let c;
const init=x=>{c=x;},E=x=>c.E(x),n=R.num,field=id=>c.root.querySelector('#'+id);
const select=(id,items,value)=>`<select id="${id}">${items.map(([k,name])=>`<option value="${E(k)}" ${String(k)===String(value??'')?'selected':''}>${E(name)}</option>`).join('')}</select>`;
function standards(x,live=false){
 return `<details class="mm-more standards" ${R.fields.some(k=>x[k])?'open':''}>
  <summary>动作标准与失败尝试</summary>
  <div class="mf-date-grid">
   <label class="mf-field">行程${select('set-rom',[['','未标记'],...Object.entries(R.roms)],x.rom)}</label>
   <label class="mf-field">发力${select('set-form',[['','未标记'],...Object.entries(R.forms)],x.form)}</label>
   ${live?`<label class="mf-field">完成次数<input id="set-finished" type="number" inputmode="numeric" value="${E(x.reps)}"></label>`:''}
   <label class="mf-field">失败尝试<input id="set-failed" type="number" min="0" inputmode="numeric" value="${E(x.failed)}" placeholder="未记录"></label>
   <label class="mf-field" id="strict-field" ${x.form==='mixed'?'':'hidden'}>严格完成次数<input id="set-strict" type="number" inputmode="numeric" value="${E(x.strictReps)}"></label>
  </div>
  <label class="mf-field">器械变体 / 角度<input id="set-equipment" maxlength="80" placeholder="未标记" value="${E(x.equipmentVariant)}"></label>
  <label class="mf-field">握法<input id="set-grip" maxlength="100" value="${E(x.variant)}" placeholder="未标记"></label>
  <p class="mf-small">只填完成的次数，失败尝试单独保存。混合组请注明其中严格完成几次。</p>
 </details>`;
}
function readSet(out){
 if(!field('set-rom'))return;
 const val=id=>field('set-'+id).value;
 const form=val('form');
 Object.assign(out,{rom:val('rom'),form,equipmentVariant:val('equipment').trim(),
  strictReps:form==='mixed'&&val('strict')!==''?Number(val('strict')):null,failed:val('failed')===''?null:Number(val('failed'))});
 if(field('set-finished'))out.reps=val('finished');
 out.variant=val('grip').trim();
}
const related=(p,eid,text)=>p?`<button class="review-link" data-edit-session="${E(p.sessionId)}" data-edit-exercise="${E(eid)}" data-edit-index="${p.index}" data-entry-index="${p.entryIndex}">${E(text)} ↗</button>`:'—';
function details(state,u,sessions,choice){
 const eid=u.trendExercise;
 if(!eid||!sessions.length)return '';
 const o=u.compareOptions||{},r=R.detail(state,o.basis==='best'?state.sessions.filter(x=>x.date<=(sessions.at(0)?.date||u.trendRange.to||M.day())):sessions,eid,choice,{...o,history:true}),p=r.current,body=choice.kind==='body',assist=choice.kind==='assisted';
 const describe=x=>x?`${x.date.slice(5)} · ${body?'':L.prefix(x.kind)+n(x.weight)+' kg × '}${x.reps} 次`:'—';
 const row=(title,value)=>`<div class="review-row"><span>${title}</span><strong>${value}</strong></div>`;
 const percent=v=>v==null?'待比较':Groups.pct(v);
 const options=[['previous','上一次'],['first','区间首次'],['best','历史最好']];
 const fc=r.fixed.points.at(-1),fp=r.fixed.base,tc=r.threshold.points.at(-1),tp=r.threshold.base;
 const line=f=>f?`<div class="review-set"><strong>${f.date} · ${f.reps.length} 组</strong>
  <div>${f.reps.join(' / ')} 次 · 合计 ${f.total} 次</div>
  <small>组后休息 ${f.rests.map(x=>x==null?'—':x+' 秒').join(' / ')}</small></div>`:'';
 const weightTitle=assist?'最少辅助':'最高记录重量';
 const weightChange=(a,b)=>a&&b?(assist?(a.weight===b.weight?'辅助持平':(a.weight<b.weight?'少辅助 ':'多辅助 ')+n(Math.abs(a.weight-b.weight))+' kg'):percent(R.delta(a.weight,b.weight))):'待比较';
 return `<section class="mf-report-panel review-details">
   <h3>逐项对比</h3>
   <div class="mf-small">${E(R.standard(choice))} · ${r.points.length} 场</div>
   <div class="mf-type-row">${options.map(([v,title])=>`<button data-review-basis="${v}" aria-pressed="${(o.basis||'previous')===v}">${title}</button>`).join('')}</div>
   ${choice.form==='mixed'?`<button class="mf-text-button" data-review-strict>${o.strict?'只看严格次数 · 切换':'看全部完成次数 · 切换'}</button>`:''}
   ${p?`${row('历史最好实际组',related(r.historyBest,eid,describe(r.historyBest)))}
    ${o.basis==='best'?'<p>历史对照取本次之前、截至所选末日的最好成绩。</p>':''}
    ${row('本次',related(p.best,eid,describe(p.best)))}
    ${row('上次',r.last?related(r.last.best,eid,describe(r.last.best)):'待比较')}
    ${row('对照组',r.base?related(r.base.best,eid,describe(r.base.best)):'待比较')}
    ${!body?row(weightTitle+'变化',weightChange(p.best,r.base?.best)):''}
    ${row('单组最多次数',p.maxReps+' 次 · '+percent(r.repsDelta))}
    ${!body?`<h4>固定重量</h4><label class="mf-field">选择重量${select('compare-load',r.loads.map(w=>[w,L.prefix(choice.kind)+n(w)+' kg']),r.load)}</label>
     ${line(fp)}${line(fc)}${row('单组最多',r.fixed.delta==null?'待比较':r.fixed.delta===0?'持平':(r.fixed.delta>0?'多 ':'少 ')+Math.abs(r.fixed.delta)+' 次')}
     <h4>固定次数</h4>
     <label class="mf-field">次数门槛${select('compare-target',[1,3,5,6,8,10,12,15,20].map(i=>[i,'至少 '+i+' 次的'+weightTitle]),r.threshold.target)}</label>
     ${row('最近达标组',tc?related(tc,eid,describe(tc)):'没有达标组')}
     ${row('对照达标组',tp?related(tp,eid,describe(tp)):'待比较')}
     ${row('达标重量变化',weightChange(tc,tp))}`:''}
    ${L.supportsEstimate(choice.kind)?`<h4>实测与估算</h4>
     ${row('单次实测',related(r.single,eid,describe(r.single)))}
     ${row('本次估算 1RM',p.estimate!=null?n(p.estimate)+' kg · '+percent(r.estimateDelta):'不适用')}
     <p class="mf-small">Brzycki · 重量 × 36 ÷ (37 − 次数)，仅 2–10 次。${choice.form==='strict'&&choice.rom==='full'?'严格全程。':'普通历史，标准未确认。'}部分行程、借力、混合组及被同重或更重的高次数组超过的记录不估算。</p>`:''}
    <h4>本次训练量</h4>
    ${row('有效组 / 完成',p.sets.length+' 组 · '+p.total+' 次 · '+percent(r.totalDelta))}
    ${row('容量',p.volume==null?'不适用':n(p.volume)+' kg·次 · '+percent(r.volumeDelta))}
    <div class="mf-small">${p.sets.map(s=>s.reps).join(' / ')} 次${p.sets.some(s=>s.failed)?' · 失败 '+p.sets.reduce((a,x)=>a+(x.failed||0),0)+' 次，已排除':''}</div>
    ${body&&M.Measures.get(state,p.date)?.weight?`<div class="mf-small">当天实测体重 ${n(M.Measures.get(state,p.date).weight)} kg</div>`:''}
    `:''}
   ${R.excludedText(r.excluded)?`<p class="mf-small">排除 · ${E(R.excludedText(r.excluded))}</p>`:''}
   <p class="mf-small">百分比仅反映对应指标。点成绩可查看原始组。</p>
  </section>`;
}
function overview(state,u,report){
 const focus=R.focus(state);
 for(const x of report.items)x.focus=focus.includes(x.exercise.id);
 const a=report.items.filter(x=>x.count).sort((x,y)=>Number(y.focus)-Number(x.focus)||Math.abs(y.change)-Math.abs(x.change));
 const last=report.days.at(-1)?.date,today=M.day();
 const nDays=new Set(report.days.filter(d=>G.days(d.date,today)>=0&&G.days(d.date,today)<28).map(d=>d.date)).size;
 const display=a.filter(x=>x.focus||Math.abs(x.change)>.049).slice(0,3);
 if(!display.some(x=>x.change)&&a.some(x=>x.change))display.push(a.find(x=>x.change));
 return `<div class="review-overview"><div><small>近 28 天 ${nDays} 个训练日 · 最近 ${last||'未记录'}</small><button data-review-focus>关注动作</button></div>
  <small>范围 ${u.trendRange.from||'全部'} → ${u.trendRange.to||M.day()}</small>
  ${display.map(x=>`<div><span>${x.focus?'★ ':''}${E(x.exercise.name)}</span><b>${Groups.pct(x.change)}</b></div>`).join('')}
  <small>可比 ${report.compared} / ${report.items.length} · ${report.trainingDays} 个训练日</small>
  ${report.compared<3?'<strong class="sample-warning">样本不足 3 个动作，请优先看单项</strong>':''}
 </div>`;
}
function checkPanel(state,g,p){
 const pending=p.checks.filter(x=>x.inPlan&&x.conflict);
 const list=p.checks.slice().reverse().sort((a,b)=>Number(b.candidate)-Number(a.candidate));
 return `<section class="mf-report-panel review-details">
  <h3>${G.statuses[p.decision]} · 目标核对</h3>
  <p class="mf-small">${g.startDate} → ${g.deadline} · ${g.anyGrip?'任意握法':E(g.variant||'握法未标记')}${g.requireFull?' · 全程':''}${g.requireStrict?' · 严格':''}${g.equipmentVariant?' · '+E(g.equipmentVariant):''}</p>
  ${p.attained?`<p>首次达成 · ${E(G.describe(p.attained))}</p>`:''}
  ${p.previous?`<p class="mf-small">计划前最好 · ${E(G.describe(p.previous))}，不计入本期</p>`:''}
  ${p.candidates.length?`<h4>可能达标 · ${p.candidates.length} 组</h4>${p.candidates.map(x=>related(x,x.exerciseId,G.describe(x))).join('')}`:''}
  ${pending.length?`<p class="mf-small">记录与目标的重量方式不同。请核对是否含杠与两侧杠片，不会自动换算重量。</p>
  <button class="mf-primary mf-primary-full" data-review-load>核对重量方式 · ${pending.length} 组</button>`:''}
  ${state.loadReview?`<button class="mf-text-button" data-review-undo>撤销上次重量修正 · ${state.loadReview.rows.length} 组</button>`:''}
  <details class="mm-more"><summary>逐组匹配说明 · ${list.length} 组</summary>
  ${list.map(x=>related(x,x.exerciseId,G.describe(x))).join('')||'暂无关联组'}</details>
 </section>`;
}
function dialog(){
 const {D,u}=c;
 if(u.modal==='focus')return {title:'关注动作',body:`<p class="mf-small">追踪中的目标动作自动置顶。</p>
  ${D.catalog.filter(e=>!e.archived).map(e=>`<label class="mf-check"><input type="checkbox" data-focus="${E(e.id)}" ${D.preferences.focusExercises?.includes(e.id)?'checked':''}>${E(e.name)} · ${e.muscle}</label>`).join('')}
  <button class="mf-primary mf-primary-full" data-focus-save>保存关注</button>`};
 if(u.modal==='removeHistorySet')return {title:'删除这组训练？',body:`<p>目标与趋势会同步重算。若这是整场唯一一组且没有有氧，将一起删除本次训练。可在历史备份中找回。</p><button class="mf-primary mf-primary-full" data-remove-history>确认删除</button>`};
 if(u.modal!=='reviewLoad')return;
 const g=D.goals.find(x=>x.id===u.goalId),ids=[...new Set(u.loadRows.map(x=>x.exerciseId))];
 const rows=u.loadRows.filter(x=>x.exerciseId===u.loadExercise);
 const goals=D.goals.filter(x=>x.exerciseIds.includes(u.loadExercise)).map(x=>x.title).join('、');
 return {title:'核对重量方式',body:`
  ${select('review-exercise',ids.map(id=>[id,D.catalog.find(x=>x.id===id)?.name]),u.loadExercise)}
  <p class="mf-small">仅变更所选组的重量方式，不改数值。关联目标 · ${E(goals)}</p>
  <button data-load-toggle class="mf-text-button">全选 / 取消全选</button>
  ${rows.map((x,i)=>`<label class="mf-check review-check"><input type="checkbox" data-load-row="${u.loadRows.indexOf(x)}" ${!i?'checked':''}><span>${x.date} · 第 ${x.index+1} 组 · ${n(x.weight)} kg × ${x.completed}<br>${L.name(x.kind)} → ${L.name(g.kind)}<br><small>${E(x.standard)}</small></span></label>`).join('')}
  <div class="review-confirm"><button class="mf-primary mf-primary-full" data-load-confirm>确认修正 1 组</button></div>`};
}
function updateSelection(){
 const count=c.root.querySelectorAll('[data-load-row]:checked').length;
 const b=c.root.querySelector('[data-load-confirm]');b.disabled=!count;b.textContent='确认修正 '+count+' 组';
}
function click(b){
 const {D,u,root}=c,d=b.dataset;
 if('askRemoveHistory' in d){u.modal='removeHistorySet';c.render();return true;}
 if('removeHistory' in d){
  const {sid,entryIndex,index}=u.edit;
  if(c.mutate(()=>{
   const s=D.sessions.find(x=>x.id===sid),entry=s.exercises[entryIndex];
   entry.sets.splice(index,1);s.modifiedAt=Date.now();
   if(!entry.sets.length)s.exercises.splice(entryIndex,1);
   if(!s.exercises.length&&!s.cardio?.length)global.MeowEdit.removeSession(D,sid);
   if(D.loadReview?.rows.some(x=>x.sessionId===sid))delete D.loadReview;
  },true)){
   u.modal=null;u.edit=null;
   if(u.route==='detail'&&!D.sessions.some(x=>x.id===sid))c.route(u.detailReturn||'history');else c.render();
   c.toast('已删除，成绩已重算');
  }
  return true;
 }
 if(d.reviewBasis||'reviewStrict' in d){
  u.compareOptions=u.compareOptions||{};
  if(d.reviewBasis)u.compareOptions.basis=d.reviewBasis;
  else u.compareOptions.strict=!u.compareOptions.strict;
  c.render();return true;
 }
 if('reviewFocus' in d){u.modal='focus';c.render();return true;}
 if('focusSave' in d){
  const ids=[...root.querySelectorAll('[data-focus]:checked')].map(t=>t.dataset.focus);
  if(c.mutate(()=>D.preferences.focusExercises=ids,true)){u.modal=null;c.render();}return true;
 }
 if('reviewLoad' in d){
  const g=D.goals.find(x=>x.id===u.goalId);
  u.loadRows=G.evaluate(D,g).checks.filter(x=>x.inPlan&&x.conflict).reverse().sort((a,b)=>Number(b.candidate)-Number(a.candidate));
  u.loadExercise=u.loadRows[0].exerciseId;u.modal='reviewLoad';c.render();return true;
 }
 if('loadToggle' in d){
  const boxes=[...root.querySelectorAll('[data-load-row]')],checked=!boxes.every(t=>t.checked);
  boxes.forEach(t=>t.checked=checked);updateSelection();return true;
 }
 if('loadConfirm' in d){
  const g=D.goals.find(x=>x.id===u.goalId);
  const rows=[...root.querySelectorAll('[data-load-row]:checked')].map(t=>u.loadRows[t.dataset.loadRow]);
  if(c.mutate(()=>R.correct(D,g,rows),true)){u.modal=null;c.render();c.toast('已修正 '+rows.length+' 组，可撤销');}
  return true;
 }
 if('reviewUndo' in d){if(c.mutate(()=>R.undo(D),true)){c.render();c.toast('已恢复原重量方式');}return true;}
 return false;
}
function change(t){
 const {u}=c;
 if(t.id==='set-form'){field('strict-field').hidden=t.value!=='mixed';return true;}
 if(t.id==='compare-load'||t.id==='compare-target'){
  u.compareOptions=u.compareOptions||{};
  u.compareOptions[t.id==='compare-load'?'load':'target']=Number(t.value);c.render();return true;
 }
 if(t.id==='review-exercise'){u.loadExercise=t.value;c.render();return true;}
 if(t.dataset.loadRow!=null){updateSelection();return true;}
 return false;
}
global.MeowReview={init,overview,details,readSet,standards,dialog,click,change,checkPanel};
})(window);
