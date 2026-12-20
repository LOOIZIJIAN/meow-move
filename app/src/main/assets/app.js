(() => {
'use strict';
const L=window.MeowLoad,M=window.MeowModel,Timer=window.MeowTimer,G=window.MeowGoals,GU=window.MeowGoalUI,T=window.MeowTraining,TU=window.MeowTrainingUI,X=window.MeowEdit,P=window.MeowPlan,A=window.Android,root=document.getElementById('meow-app');
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ART=window.MeowArt,S=ART.S,tint=ART.tint;
const I=(n,size=18)=>`<i data-lucide="${n}" aria-hidden="true" style="width:${size}px;height:${size}px"></i>`;
const tm=s=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
const dateLabel=d=>d?.slice(5).replace('-','.')||'—';
let D,u={route:'home',filters:false,all:false,modal:null,search:'',libraryAll:false,historySource:false,detail:null,baseline:false,timerReturn:'home',trendRange:{from:'',to:''},period:'0',point:null,trendExercise:null,trendChoice:0,metric:'weight',from:'',to:'',importCandidate:null,edit:null,goalTab:'strength',goalArchived:false,goalId:null,goalDraft:null,detailReturn:'history',saveError:false,templateDraft:null,templateArchived:false,libraryFor:null,libraryMuscle:'',libraryEquipment:'',libraryFavorite:false,settingsExercise:null,settingsReturn:null,exportConfig:{groups:true,sets:true,goals:true,analysis:true,original:true,format:'md'}},pendingTimer=null,toastTimer=null;
try{D=M.validate(JSON.parse(A?A.load():localStorage.getItem('meow-move')||JSON.stringify(window.MeowSeed)));if(D.active)u.route='session';}catch(err){root.innerHTML=`<div class="mf-content"><h1>暂时无法读取训练数据</h1><p>为保护已有记录，没有创建空数据库。请退出重试，或使用恢复文件。</p><button id="recover" class="mf-primary">读取本机恢复文件</button><p>${E(err.message)}</p></div>`;root.querySelector('#recover').onclick=()=>{try{const saved=A?.recovery();const value=M.validate(JSON.parse(saved||'null'));const result=JSON.parse(A.save(JSON.stringify(value),true));if(!result.ok)throw Error(result.error);location.reload();}catch(e){alert('恢复文件不可用。请保留App数据，使用已有JSON备份恢复。');}};return;}
const sortedSessions=()=>[...D.sessions].sort((a,b)=>b.date.localeCompare(a.date)||(b.endedAt||0)-(a.endedAt||0));
const cat=eid=>D.catalog.find(e=>e.id===eid);
const XU=window.MeowEditUI,Dashboard=window.MeowDashboard,Journal=window.MeowJournal,Recap=window.MeowRecap,Undo=window.MeowUndo,Trends=window.MeowTrends;
XU.init({get D(){return D;},set D(v){D=v;},get u(){return u;},root,A,mutate:(...a)=>mutate(...a),write:c=>write(c),render:()=>render(),route:r=>route(r),toast:t=>toast(t),deliver:(...a)=>deliver(...a),error:t=>{const el=root.querySelector('#dialog-error');if(el)el.textContent=t;else toast(t);}});
const cardio=window.MeowCardioUI.create({get D(){return D;},root,E,I,u,render,mutate,toast,autosave,finished:showFinished});
function showFinished(saved){u.route='detail';u.detailReturn='history';u.detail=saved.id;u.justFinished=saved.id;u.journalScroll=0;u.undo=null;u.modal=null;u.from=u.to='';Journal.open(u,saved.date.slice(0,7)===M.day().slice(0,7)?'':saved.date);render(false);}
const current=()=>D.active&&cat(D.active.currentExerciseId);
function toast(text){const el=document.getElementById('toast');el.textContent=text;el.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.style.display='none',2400);}
function write(critical=false){clearTimeout(pendingTimer);T.reward(D);if(A?A.isForeground():!document.hidden)D.restTimer=Timer.settle(D.restTimer);if(D.restTimer.status==='done'&&A?.restNotified(D.restTimer.cycleId||''))D.restTimer.notified=true;if(D.active)D.active.restUntil=D.restTimer.sessionId===D.active.id?D.restTimer.endAt:0;M.validate(D);if(A){const result=JSON.parse(A.save(JSON.stringify(D),critical));if(!result.ok)throw Error(result.error||'保存失败');if(result.timer){D.restTimer=result.timer;if(D.active)D.active.restUntil=D.restTimer.sessionId===D.active.id?D.restTimer.endAt:0;}}else localStorage.setItem('meow-move',JSON.stringify(D));u.saveError=false;}
function mutate(fn,critical=false){const before=M.clone(D);try{const result=fn();write(critical);return result&&typeof result==='object'?result:true;}catch(e){D=before;toast(e.message);return false;}}
function autosave(){clearTimeout(pendingTimer);pendingTimer=setTimeout(()=>{try{write();}catch(e){u.saveError=true;toast('保存失败，请保留当前页面并重试。');}},260);}
function capture(){if(!D.active?.draft)return;for(const f of ['weight','reps','note']){const el=root.querySelector(`[data-draft="${f}"]`);if(el&&!el.disabled)D.active.draft[f]=el.value;}const rest=root.querySelector('[data-rest]');if(rest)D.active.draft.restSec=Number(rest.value);}
function status(){try{return A?JSON.parse(A.backupStatus()):{connected:false};}catch(e){return {connected:false};}}
function header(){
 const balance=T.balance(D);
 const mint=ART.theme(D)==='mint';
 return `<header class="dash-top">
   <div class="dash-wordmark">${mint?'<img src="mint-icon.webp" width="34" height="34" alt="">':I('paw-print',30)}喵练</div>
   <button data-action="petRoom" aria-label="猫窝，${balance} 份猫粮">${mint?I('fish-symbol',18):S('fish',25)}${balance}</button>
   <button data-action="${u.route==='history'?'home':'history'}">${I(u.route==='history'?'arrow-left':'calendar-days',17)}${u.route==='history'?'回到训练':'训练历史'}</button>
 </header>`;
}
function sheet(body){return `<div class="mf-sheet-wrap"><div class="mf-sheet">${body}</div></div>`;}
function nav(){
 const route=u.route==='goalDetail'?'goal':['session','history','detail','timer','templates','templateEdit'].includes(u.route)?'home':u.route;
 return `<nav class="mf-nav" aria-label="主导航">${[['home','dumbbell','训练'],['trend','chart-no-axes-combined','趋势'],['goal','flag','目标'],['profile','user-round','我的']].map(([v,i,l])=>`<button data-route="${v}" aria-pressed="${route===v}" aria-label="${l}"><span class="mf-nav-icon">${I(i,23)}</span><span class="mf-nav-label">${l}</span></button>`).join('')}</nav>`;
}
function frequent(muscles){
 return D.catalog.filter(e=>!e.archived&&muscles.includes(e.muscle)).sort(Dashboard.ranking(D,Dashboard.recent(D)));
}
function milestone(){const n=D.sessions.length,next=[10,20,50,100,200].find(v=>v>n)||Math.ceil((n+1)/100)*100;return `<div class="mf-milestone"><span class="mf-badge-icon">${S('trophy',34)}</span><div class="mf-milestone-copy"><div class="mf-milestone-title"><span>再记录 ${next-n} 次，点亮新徽章</span><span>${n} / ${next}</span></div><div class="mf-progress"><span style="width:${Math.min(100,n/next*100)}%"></span></div><div class="mf-milestone-sub">每次认真记录，都值得被记住</div></div></div>`;}
function home(){return header()+Dashboard.view({D,u,T,TU,GU,XU,E,I,S,tint,sortedSessions});}
function timerLabel(){return {idle:'组间休息 · 随时开始',running:'给肌肉一点休息时间',paused:'暂停中 · 按自己的节奏',done:'休息时间到啦'}[D.restTimer.status];}
function timerTime(){return tm(Math.ceil(Timer.remaining(D.restTimer)/1000));}
function miniTimer(){return `<button class="mf-rest-mini" data-action="timer" ${['idle','done'].includes(D.restTimer.status)||u.route==='timer'||u.route==='session'?'hidden':''}><span>${I('timer',19)}<strong data-rest-countdown>${timerTime()}</strong><small data-rest-label>${timerLabel()}</small></span>${I('chevron-up',17)}</button>`;}
function openTimerRoute(){if(u.route!=='timer')u.timerReturn=u.route;route('timer');}
function timer(){const t=D.restTimer,busy=t.status==='running'||t.status==='paused',circle=2*Math.PI*104;return `<div class="mf-back-head"><button data-action="timerBack" aria-label="返回上一页">${I('arrow-left')}</button><div class="mf-session-heading">组间休息<small>休息好，再认真下一组</small></div><span class="mf-rest-badge">${I('paw-print',16)}猫咪陪你</span></div><div class="mf-rest-face"><span class="mf-rest-kicker" data-rest-label>${timerLabel()}</span><div class="mf-rest-dial"><svg viewBox="0 0 248 248" aria-hidden="true"><circle class="mf-rest-track" cx="124" cy="124" r="104"/><circle class="mf-rest-progress" data-rest-progress cx="124" cy="124" r="104" stroke-dasharray="${circle}"/></svg><div class="mf-rest-digits"><span data-rest-countdown role="timer" aria-label="剩余休息时间" aria-live="off">${timerTime()}</span><small>${t.status==='done'?'准备好了就开始下一组':t.status==='paused'?'时间暂停了，慢慢来':'分钟 : 秒'}</small></div></div><div class="mf-rest-adjust"><button data-timer-delta="-15">${I('minus',16)}15秒</button><img src="${ART.mascot(D)}" alt="陪你休息的运动猫咪"><button data-timer-delta="15">${I('plus',16)}15秒</button></div><div class="mf-rest-main-actions"><button class="mf-primary" data-action="${t.status==='running'?'timerPause':'timerStart'}">${I(t.status==='running'?'pause':'play',20)}${t.status==='running'?'暂停计时':t.status==='paused'?'继续计时':t.status==='done'?'再计时一次':'开始休息'}</button><button class="mf-secondary" data-action="timerReset" aria-label="重置计时器">${I('rotate-ccw',19)}重置</button></div></div><div class="mf-report-panel mf-rest-settings"><h3>这次休息多久</h3><div class="mf-rest-presets">${[60,90,120,150,180,300].map(n=>`<button data-timer-preset="${n}" aria-pressed="${t.durationSec===n}" ${busy?'disabled':''}>${tm(n)}</button>`).join('')}</div><div class="mf-rest-custom"><label>分钟<input id="timer-minutes" type="number" inputmode="numeric" min="0" max="60" step="1" value="${Math.floor(t.durationSec/60)}" ${busy?'disabled':''}></label><span>:</span><label>秒<input id="timer-seconds" type="number" inputmode="numeric" min="0" max="59" step="1" value="${t.durationSec%60}" ${busy?'disabled':''}></label><button class="mf-secondary" data-action="timerCustom" ${busy?'disabled':''}>使用时长</button></div><p class="mf-small">${busy?'加减15秒只调整这一次休息；重置后可以选择新的时长。':'不用先记录训练，也可以直接计时。'}</p><label class="mf-check"><input type="checkbox" data-rest-sound ${D.preferences.restSound?'checked':''}>到时播放提示音</label><label class="mf-check"><input type="checkbox" data-notifications ${D.preferences.restNotifications?'checked':''}>休息结束时提醒我</label><p class="mf-small">${A&&!A.notificationsEnabled()?'开启提醒后，请允许系统通知。':''}开启后，休息倒计时会显示在通知栏和超级岛。省电或锁屏时，系统提醒可能延后。</p></div>`;}
function sourceRows(last){return `<div class="mf-source-sets">${last.entry.note?`<p>动作备注：${E(last.entry.note)}</p>`:''}${last.entry.sets.map((s,i)=>`<p>${i+1}. ${T.typeName(s.type)} · ${E(M.setText(s))}${s.rir==null?'':' · RIR '+(s.rir===5?'5+':s.rir)}</p>`).join('')}</div>`;}
function hhmm(t){const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
// The keypad edits one field at a time; weight first when it is still empty, otherwise reps.
function padField(d){if(d.kind==='body')return 'reps';if(u.padField)return u.padField;return d.weight===''||d.weight==null?'weight':'reps';}
function padKey(k){const a=D.active,d=a?.draft;if(!d||!a.currentExerciseId)return;const f=padField(d),entry=a.exercises.find(x=>x.exerciseId===a.currentExerciseId),last=M.latest(D,a.currentExerciseId);let v=d[f]==null?'':String(d[f]);
 if(k==='last'){
   const matches=last?.entry.sets.filter(x=>x.kind===d.kind&&(x.variant||'')===d.variant&&!x.complex)||[];
   const base=matches[entry.sets.length]||matches.at(-1);
   if(!base){toast('上次没有相同重量方式和握法的记录');return;}if(f==='weight'){if(base.unit!=='kg'||base.weight==null)return;v=String(base.weight);}else{if(base.reps==null)return;v=String(base.reps);}u.padFresh=true;}
 else if(k==='clear'){v='';u.padFresh=false;}
 else if(k==='back'){v=u.padFresh?'':v.slice(0,-1);u.padFresh=false;}
 else{if(u.padFresh){v='';u.padFresh=false;}if(k==='.'){if(f!=='weight'||v.includes('.'))return;v=(v||'0')+'.';}else{const next=(v==='0'?'':v)+k;if(f==='reps'?next.length>4||Number(next)>1000:next.replace('.','').length>6||Number(next)>5000||(next.split('.')[1]||'').length>2)return;v=next;}}
 u.padField=f;if(mutate(()=>{d[f]=v;}))render();}
// Swiping a value steps it like the old ruler; the page re-renders once, when the finger lifts.
function dragStep(f,n,done){const d=D.active?.draft;if(!d)return null;const step=f==='reps'?1:2.5,min=f==='reps'?1:0,max=f==='reps'?1000:5000;if(!u.dragBase)u.dragBase={f,v:Number(d[f]||0)};const v=Math.min(max,Math.max(min,Number((u.dragBase.v+n*step).toFixed(2))));d[f]=v;if(done){u.dragBase=null;u.padField=f;u.padFresh=true;try{write();}catch(e){toast(e.message);}render();}return v;}
function elapsed(start){
 const seconds=Math.max(0,Math.floor((Date.now()-start)/1000));
 return seconds>=3600?Math.floor(seconds/3600)+':'+tm(seconds%3600):tm(seconds);
}
function liveTools(){
 const running=D.restTimer.status==='running',busy=running||D.restTimer.status==='paused',undo=Undo.canUndo(D,u.undo);
 const count=D.active.exercises.reduce((n,e)=>n+e.sets.length,0);
 return `<div class="live-tools${busy?' is-resting':''}">
  <button data-action="timer" aria-label="打开休息计时器">${I('timer',18)}${busy?`<b data-rest-countdown>${timerTime()}</b>`:'休息计时'}</button>
  ${busy?`<button data-action="${running?'timerPause':'timerStart'}" aria-label="${running?'暂停':'继续'}休息">${I(running?'pause':'play',16)}</button>
    <button data-timer-delta="15" aria-label="延长十五秒">+15s</button>
    <button data-action="stopRest" aria-label="结束休息">${I('skip-forward',16)}</button>`:''}
  ${undo?`<button class="live-undo" data-action="undoSet" aria-label="撤销${E(cat(u.undo.exerciseId)?.name)}第${u.undo.setNumber}组">${I('undo-2',15)}撤销上组</button>`:`<span>已记 ${count} 组</span>`}
 </div>`;
}
function session(){
 const a=D.active;if(!a){u.route='home';return home();}
 const e=current(),entry=a.exercises.find(x=>x.exerciseId===e?.id),d=a.draft,last=e?M.latest(D,e.id):null;
 const since=a.cardioTimer?`${M.Cardio.name(a.cardioTimer)} · ${a.cardioTimer.startedAt?'计时中':'已暂停'} <b data-cardio-clock="active"></b>`:Number.isFinite(a.startedAt)?`${hhmm(a.startedAt)} 开始 · <b data-elapsed>${elapsed(a.startedAt)}</b>`:`${a.date} · 已自动保存`;
 const head=`<div class="mf-back-head"><button data-action="home" aria-label="返回首页">${I('arrow-left')}</button>
   <div class="mf-session-heading"><strong>${E(M.label(a))}</strong><small>${since}</small></div>
   <button class="mf-text-button mf-finish" data-action="finish">完成训练</button></div>
   <div class="mf-session-chips" aria-label="本次训练动作">${a.exercises.map(x=>{
     const c=cat(x.exerciseId);
     return `<button data-select="${E(x.exerciseId)}" aria-pressed="${x.exerciseId===e?.id}"><span class="mf-tile ${tint(c?.muscle)}">${S(ART.exercise(D,c),24)}</span><span>${E(c?.name)} · ${x.sets.length}组</span></button>`;
   }).join('')}<button data-action="library">${I('plus',18)}添加动作</button></div>`;
const tail=cardio.list(a,'active')+`<label class="mf-field">整次训练的感受<textarea data-session-note rows="2" placeholder="睡眠、状态、今天的感受…">${E(a.note)}</textarea></label><div class="mf-inline-actions"><button class="mf-secondary" data-action="finish">${S('flag',26)}完成并保存训练</button><button class="mf-secondary" data-action="abandon">放弃这次训练</button></div>`;
if(!e)return head+`<h1 class="mf-greeting">选一个动作，开始吧</h1><div class="mf-exercise-list" style="margin:20px 0">${frequent(a.muscles).slice(0,6).map(e=>`<button class="mf-exercise" data-select="${E(e.id)}"><span class="mf-exercise-icon ${tint(e.muscle)}">${S(ART.exercise(D,e),34)}</span><span class="mf-exercise-copy"><span class="mf-exercise-name">${E(e.name)}</span><span class="mf-small">${(()=>{const l=M.latest(D,e.id),x=l?.entry.sets.find(v=>!v.complex&&v.type!=='warmup')||l?.entry.sets[0];return x?'上次 '+dateLabel(l.session.date)+' · '+E(TU.summarySet(x)):e.muscle+' · 还没练过';})()}</span></span><span class="mf-exercise-arrow">${I('plus',15)}</span></button>`).join('')}</div>`+tail;
const n=entry.sets.length+1,f=padField(d),body=d.kind==='body',step=f==='weight'?2.5:1;
const val=k=>k==='weight'&&body?'自重':d[k]===''||d[k]==null?'—':E(d[k]);
const field=(k,label,unit,extra='')=>`<div class="mf-pad-field${f===k?' is-on':''}"><div class="mf-pad-head"><span>${label}</span>${extra}</div><button class="mf-pad-value" data-pad-field="${k}" ${k==='weight'&&body?'disabled':''} aria-label="${label}：${val(k)}"><b data-roll-field="${k}" ${String(val(k)).length>=6?'data-long':''}>${val(k)}</b>${f===k?'<i class="mf-caret" aria-hidden="true"></i>':''}<span>${k==='weight'&&body?'':unit}</span></button></div>`;
const kinds=`<select data-kind-select aria-label="重量方式">${L.short.map(([v,l])=>`<option value="${v}" ${d.kind===v?'selected':''}>${l}</option>`).join('')}</select>`;
const key=k=>`<button class="mf-key" data-key="${k}" ${k==='.'&&f!=='weight'?'disabled':''}>${k}</button>`;
const op=dir=>`<button class="mf-key is-op" data-step="${f}:${dir*step}" aria-label="${f==='weight'?'重量':'次数'}${dir>0?'加':'减'}${step}">${dir>0?'+':'−'}${step}</button>`;
const side=(t,icon,label,control)=>`<div class="mf-pad-side ${t}">${S(icon,28)}<span class="mf-pad-side-label">${label}</span>${control}</div>`;
const rest=[...new Set([0,60,90,120,150,180,240,300,330,420,480,600,Number(d.restSec)])].sort((x,y)=>x-y).map(t=>`<option value="${t}" ${Number(d.restSec)===t?'selected':''}>${t?tm(t):'不计时'}</option>`).join('');
const types=Object.entries(T.TYPES).map(([v,l])=>`<option value="${v}" ${(d.type||'working')===v?'selected':''}>${l}</option>`).join('');
const quickLoad=body||L.special(d.kind)||e.defaultKind==='body'||/双杠|引体|俯卧撑|dips?\b|pull[ -]?ups?/i.test(e.name);
const mode=quickLoad?`<div class="load-modes" role="group" aria-label="自重动作方式">
 ${['body','assisted','weighted'].map(k=>`<button data-kind="${k}" aria-pressed="${d.kind===k}">${I(k==='body'?'person-standing':k==='assisted'?'arrow-up-from-line':'weight',15)}${L.name(k)}</button>`).join('')}
 </div>${L.help(d.kind)?`<div class="load-tip">${L.help(d.kind)}</div>`:''}`:'';
const pad=`<section class="mf-pad-panel" aria-label="记下这一组">${liveTools()}<div class="mf-pad-fields">${field('weight',L.field(d.kind),'kg',kinds)}${field('reps','次数','次')}</div><div class="mf-pad">${key('1')}${key('2')}${key('3')}${op(1)}${side('t-leg','stopwatch','休息',`<select data-rest aria-label="组后休息时长">${rest}</select>`)}${key('4')}${key('5')}${key('6')}${op(-1)}${side('t-core','clipboard','组类型',`<select data-set-type-select aria-label="这一组的类型">${types}</select>`)}${key('7')}${key('8')}${key('9')}<button class="mf-key is-op" data-key="back" aria-label="删除一位">${I('delete',22)}</button><button class="mf-pad-side t-arm" data-action="copyPrevious" ${entry.sets.length?'':'disabled'}>${S('repeat',28)}<span class="mf-pad-side-label">复制上组</span><span class="mf-pad-side-value">${entry.sets.length?E(TU.summarySet(entry.sets.at(-1)).replace(' kg','')):'还没有'}</span></button>${key('.')}${key('0')}<button class="mf-key is-soft" data-key="last" ${last?'':'disabled'}>上次</button><button class="mf-key is-op" data-key="clear">清空</button><button class="mf-pad-side t-chest" data-action="setNote">${S('notebook',28)}<span class="mf-pad-side-label">更多</span><span class="mf-pad-side-value">${E([d.feeling||(d.note?'有备注':''),d.rir==null||d.rir===''?'':'RIR '+(Number(d.rir)===5?'5+':d.rir)].filter(Boolean).join(' · ')||'RIR · 感受')}</span></button></div><button class="mf-primary mf-primary-full" data-action="complete">${I('check',18)}完成第 ${n} 组${entry.plan?.group?'，继续超级组':Number(d.restSec)>0?' · 休息 '+tm(Number(d.restSec)):''}</button></section>`;
return head+`<div class="live-log"><div class="mf-exercise-hero mx-hero ${tint(e.muscle)}"><span class="mf-tile">${S(ART.exercise(D,e),32)}</span><div><h2>${E(e.name)}</h2><span class="mf-small">第 ${n} 组 · ${last?'上次 '+dateLabel(last.session.date)+' 练了 '+last.entry.sets.length+' 组':'第一次记录这个动作'}</span></div><button data-exercise-settings="${E(e.id)}" aria-label="动作设置">${I('sliders-horizontal',18)}</button></div>${mode}${d.variant?`<div class="mf-hint">沿用握法：${E(d.variant)}。<button class="mf-text-button" data-action="clearVariant">清除握法标记</button></div>`:''}${TU.sessionTools(D,e,last)}${last?`<button class="mf-text-button" data-action="baseline" aria-expanded="${u.baseline}">${I('history',14)}${u.baseline?'收起':'查看'}上次逐组记录 ${I('chevron-down',13)}</button>${u.baseline?sourceRows(last):''}`:''}<table class="mf-set-table"><thead><tr><th>组</th><th>重量</th><th>次数</th><th>修改</th></tr></thead><tbody>${entry.sets.map((s,i)=>`<tr><td>${i+1}<small>${T.typeName(s.type)}${s.rir==null?'':' · RIR '+(s.rir===5?'5+':s.rir)}</small></td><td>${s.kind==='body'?'自重':L.prefix(s.kind)+s.weight+' kg'+(s.kind==='side'?' / 单边':'')}</td><td>${s.reps}</td><td>${window.MeowFeel?MeowFeel.seal(s.id,u.stamp?.eid===e.id&&u.stamp?.i===i):''}<button data-edit-session="${E(a.id)}" data-edit-exercise="${E(e.id)}" data-edit-index="${i}" aria-label="修改第${i+1}组">${I('pencil',14)}</button></td></tr>`).join('')}<tr class="mf-current"><td>${n}</td><td>${L.prefix(d.kind)}${val('weight')}${body||val('weight')==='—'?'':' kg'}</td><td>${val('reps')}</td><td>当前组</td></tr></tbody></table>
 ${cardio.list(a,'active')}<div class="live-actions"><button data-action="finish">${I('notebook-pen',16)}${a.note?'编辑':'添加'}训练感受</button><button data-action="abandon">放弃训练</button></div>
 </div>`+pad;}
function history(){return header()+sheet(Journal.view({D,u,M,T,E,I,S,tint,cat,sortedSessions,dates}));}
const restText=v=>v==null?'—':v?`${Math.floor(v/60)}:${String(v%60).padStart(2,'0')}`:'不计时';
function setRow(sid,eid,x,i){const type=x.type==='warmup'||x.type==='drop'?`<em class="mx-tag t-${E(x.type)}">${T.typeName(x.type)}</em>`:'';
 const extra=[x.rir==null?'':'RIR '+(x.rir===5?'5+':x.rir),x.superGroup?'超级组'+x.superGroup:'',x.variant||'',x.feeling||'',x.note||'',x.editedAt?'已修改':''].filter(Boolean).map(E).join(' · ');
 const w=x.complex?`<span class="mx-raw">${E(x.raw||'复杂组')}</span>`:`<span class="mx-w">${x.kind==='body'?'自重':`<b>${x.weight??'—'}</b>${x.weight==null?'':' '+E(x.unit||'kg')}`}${x.kind==='side'?'<small>单边</small>':x.kind==='total'?'<small>总重</small>':L.special(x.kind)?'<small>'+L.name(x.kind)+'</small>':''}</span><span class="mx-r"><b>${x.reps??'—'}</b> 次</span>`;
 return `<button class="mx-set${x.complex?' is-complex':''}" data-edit-session="${E(sid)}" data-edit-exercise="${E(eid)}" data-edit-index="${i}" aria-label="修改第${i+1}组"><span class="mx-n">${i+1}</span>${w}<span class="mx-rest">${I('timer',12)}${restText(x.restSec)}</span>${I('pencil',14)}${type||extra?`<span class="mx-extra">${type}${E('')}${extra}</span>`:''}</button>`;}
function detail(){const s=D.sessions.find(s=>s.id===u.detail);if(!s){u.route='history';return history();}const source=D.sources.find(x=>x.id===s.sourceId);return `<div class="mf-back-head"><button data-action="detailBack" aria-label="返回上一页">${I('arrow-left')}</button><div class="mf-session-heading">训练详情<small>${s.date}</small></div><span class="mx-head-actions"><button class="mf-text-button" data-mx="editSession">${I('pencil',14)}编辑</button><button class="mf-text-button" data-export-single="${E(s.id)}">${I('share-2',14)}导出</button></span></div><h1 class="mf-greeting">${E(M.label(s))}</h1>${Recap.view({D,s,E,I,S,cat,justFinished:u.justFinished===s.id})}${XU.result(s)}${cardio.list(s,'history')}${s.exercises.map(e=>`<div class="mf-report-panel mf-detail"><h2><span class="mf-tile ${tint(cat(e.exerciseId)?.muscle)}">${S(ART.exercise(D,cat(e.exerciseId)),28)}</span>${E(cat(e.exerciseId)?.name)}</h2>${e.note?`<div class="mf-small">动作感受：${E(e.note)}</div>`:''}<div class="mx-sets">${e.sets.map((x,i)=>setRow(s.id,e.exerciseId,x,i)).join('')}</div></div>`).join('')}${s.note?`<div class="mf-hint">训练感受：${E(s.note)}</div>`:''}${source?`<button class="mf-secondary" data-action="raw">${I('file-text',17)}${u.historySource?'收起':'查看'}原始笔记</button>${u.historySource?`<pre class="mf-raw-note">${E(source.raw)}</pre>`:''}`:''}`;}
function dateScope(){return u.modal==='export'?u.exportConfig:u.route==='trend'?u.trendRange:u;}
function dates(range=dateScope()){const f=(k,l)=>`<div class="mx-date${range[k]?' is-set':''}"><label>${I('calendar-days',16)}<span><small>${l}</small><b>${range[k]?range[k].replace(/-/g,'.'):'不限'}</b></span><input data-date="${k}" type="date" value="${range[k]}" aria-label="${l}"></label>${range[k]?`<button class="mx-date-clear" data-date-clear="${k}" aria-label="清除${l}">${I('x',14)}</button>`:''}</div>`;return `<div class="mf-date-grid mx-dates">${f('from','开始日期')}${f('to','结束日期')}</div>`;}
function trend(){return header()+sheet(Trends.view({D,u,I,S,E,tint,cat,dates:()=>dates(u.trendRange),TU,sortedSessions,weekCounts,dateLabel}));}
function weekCounts(){const end=M.weekStart(),rows=[];for(let i=7;i>=0;i--){const t=new Date(end+'T12:00:00');t.setDate(t.getDate()-i*7);const from=M.day(t);t.setDate(t.getDate()+6);const to=M.day(t)>M.day()?M.day():M.day(t);rows.push({from,n:D.sessions.filter(s=>s.date>=from&&s.date<=to).length});}return rows;}
function goal(){if(u.goalTab!=='habit')return header()+sheet(GU.list(D,u));const n=D.sessions.length,w=M.weekly(D),g=D.preferences.weeklyGoal;return header()+sheet(`${GU.tabs('habit')}<div class="dash-title"><h1>${E(D.preferences.catName||'橘团')}的运动猫窝</h1><button class="dash-link" data-action="weeklyGoal">本周 ${w} / ${g} 次 ${I('pencil',14)}</button></div><div class="mf-cat-room">${TU.room(D)}<span class="mf-costume" data-costume="${E(D.preferences.costume)}"><img src="${ART.mascot(D)}" alt="你的运动猫咪"></span><h2>认真练，也开心练</h2><span class="mf-small">完成自己的小目标，收集训练徽章。</span></div>${TU.petExtras(D)}${milestone()}<div class="mf-report-panel"><h3>每周的小目标</h3><label class="mf-goal-label">每周记录训练次数<input data-goal type="number" inputmode="numeric" min="1" max="7" step="1" value="${g}" aria-label="每周记录训练次数"></label><div class="mf-milestone-title"><span>本周已记录 ${w} 次</span><span>${w} / ${g}</span></div><div class="mf-progress"><span style="width:${Math.min(100,w/g*100)}%"></span></div><p class="mf-small" style="margin:12px 0 0">休息日不会扣奖励。目标由你自己设定，记录感受也和重量一样重要。</p></div><div class="mf-badge-grid">${[[1,'第一份记录'],[10,'十次小坚持'],[20,'认真记录20次'],[50,'训练手帐收藏家']].map(([v,l])=>`<div class="mf-achievement ${n<v?'is-locked':''}"><span class="mf-badge-icon">${I(n>=v?'award':'lock-keyhole',25)}</span><strong>${l}</strong><span class="mf-small">${n>=v?'已点亮':'还差'+(v-n)+'次'}</span></div>`).join('')}</div><div class="mf-report-panel"><h3>猫咪装扮</h3><div class="mf-session-chips">${[['classic','运动头带',0],['star','星星伙伴',20],['crown','小小王冠',50]].map(([v,l,need])=>`<button data-costume="${v}" aria-pressed="${D.preferences.costume===v}" ${n<need?'disabled':''}>${l}${n<need?' · '+need+'次解锁':''}</button>`).join('')}</div><label class="mf-field">猫咪名字<input data-cat-name type="text" maxlength="16" value="${E(D.preferences.catName||'橘团')}" aria-label="猫咪名字"></label></div>`);}
function goalDetail(){const g=(D.goals||[]).find(g=>g.id===u.goalId);return g?GU.detail(D,g,u.goalRelatedAll):goal();}
function profile(){
 const b=status(),notify=A?.notificationsEnabled(),prefs=D.preferences;
 const folder=b.drive?'Google Drive':'本机文件';
 const backupState=b.connected?b.error?'写入失败，点此查看':b.pending?'待写入':b.writtenAt?'已写入文件':'等待首次写入':'尚未设置';
 const group=(icon,color,title,detail,body)=>`<details class="pref-group" data-pref-group="${icon}" ${u.expanded?.has(icon)?'open':''}>
   <summary><i class="${color}">${I(icon,21)}</i><span>${title}<small>${E(detail)}</small></span>${I('chevron-down',17)}</summary>
   <div class="pref-body">${body}</div></details>`;
 const backup=`<div class="mf-cloud-note">${b.connected?`
   <strong>${E(b.name)}</strong><br>${b.writtenAt?'最近写入 '+new Date(b.writtenAt).toLocaleString('zh-CN'):'等待首次写入'}
   <br>${E(b.error||(b.pending?'还有更新待写入':'当前记录已写入备份文件'))}<br>
   ${b.drive?'云端上传由手机里的 Google Drive 处理，请在 Drive 查看同步状态。':'需要云备份时，请在更换文件时选择 Google Drive。'}`
   :'在系统文件选择器里选择 Google Drive 或本机文件夹。之后每次训练，喵练都会更新同一个 JSON 文件。'}</div>
   <div class="mf-inline-actions"><button class="mf-secondary" data-action="chooseBackup">${I('cloud-upload',16)}${b.connected?'更换文件':'设置自动备份'}</button>
   ${b.connected?'<button class="mf-secondary" data-action="backupNow">立即备份</button>':''}</div>
   ${b.connected?'<button class="mf-text-button" data-action="disconnect">停止自动备份</button>':''}
   <p class="mf-small">网络不可用时会自动重试。如果文件被删除或权限被撤销，请重新选择。</p>`;
 const reminder=`<label class="mf-check"><input type="checkbox" data-rest-sound ${prefs.restSound?'checked':''}>到时播放提示音</label>
   <label class="mf-check"><input type="checkbox" data-notifications ${prefs.restNotifications?'checked':''}>休息结束后发送系统提醒</label>
   <p class="mf-small">${notify?'系统通知已允许':'开启后可能需要允许系统通知'}。休息倒计时会显示在通知栏和支持的超级岛上。省电模式或锁屏可能延后提醒。</p>`;
 const themes=[['mint','薄荷雾光'],['sunny','晨光橘']];
 const currentTheme=ART.theme(D);
 const appearance=`<div class="theme-options" role="group" aria-label="应用主题">
   ${themes.map(([key,label])=>`<button data-theme-choice="${key}" aria-pressed="${currentTheme===key}">
    <img src="${key==='mint'?'mint-cat.webp':'cat.webp'}" alt=""><span>${label}</span>${currentTheme===key?I('circle-check',18):''}
   </button>`).join('')}
   </div><label class="mf-check"><input type="checkbox" data-pref-paper ${prefs.paper!==false?'checked':''}>纸张手帐质感</label>
   <label class="mf-check"><input type="checkbox" data-pref-haptics ${prefs.haptics!==false?'checked':''}>操作时轻微震动</label>
   <p class="mf-small">震动同时跟随系统的触感反馈设置。</p>`;
 const recovery=`${XU.tidyRow()}
   <button class="mf-menu-row" data-action="versions"><span class="mf-menu-icon">${I('history',22)}</span><div><strong>历史备份版本</strong><span class="mf-small">最近 10 个本机版本，可预览、恢复和导出</span></div>${I('chevron-right',16)}</button>
   <button class="mf-menu-row" data-action="recovery"><span class="mf-menu-icon">${I('archive-restore',22)}</span><div><strong>读取本机恢复快照</strong><span class="mf-small">完成训练或导入后保存，支持合并恢复</span></div>${I('chevron-right',16)}</button>
   <p class="mf-small">合并会保留已有训练。本机版本随应用数据一起删除，请另存备份。</p>`;
 return header()+sheet(`<h1 class="mf-greeting">我的训练手帐</h1>
  <div class="pref-summary"><div><strong>${D.sessions.length}</strong>训练次数</div><div><strong>${D.catalog.length}</strong>动作</div><div><strong>${D.sources.length}</strong>原始笔记</div></div>
  <div class="pref-shortcuts">
    <button data-action="export">${I('share-2',22)}导出日志</button><button data-action="import">${I('file-input',22)}导入记录</button><button data-action="backupExport">${I('archive',22)}备份 JSON</button>
  </div>
  <h2 class="pref-title">训练设置</h2>
  ${group('calendar-check','t-shoulder','AI 今日计划',D.aiPlan?.plan?.title||'选择计划文件或粘贴 JSON',XU.planPanel())}
  ${group('bell-ring','t-core','休息提醒',prefs.restNotifications?'已开启':'未开启',reminder)}
  ${group('palette','t-arm','外观与手感',themes.find(([id])=>id===currentTheme)[1]+' · 纸纹与触感反馈',appearance)}
  <h2 class="pref-title">数据管理</h2>
  ${group('cloud','t-back','自动备份',(b.connected?folder:'Google Drive 或本机文件')+' · '+backupState,backup)}
  ${group('database','t-leg','动作整理与恢复','动作库、历史版本与本机快照',recovery)}
  <div class="mf-preview-notice">喵练 3.6.1 · 离线训练日志<br>训练数据保存在手机上，只备份到你选择的位置。</div>`);
}
function dialog(){if(!u.modal)return '';let title='',body='';
 if(u.modal.startsWith('cardio'))({title,body}=cardio.dialog());
 if(u.modal==='weeklyGoal'){
  title='每周训练目标';
  body=`<p>选择每周希望完成的训练次数。每周一重新统计，同一天可以记录多次。</p>
   <div class="week-picker">${Array.from({length:7},(_,i)=>`<button data-weekly="${i+1}" aria-label="每周 ${i+1} 次" aria-pressed="${i+1===D.preferences.weeklyGoal}">${i+1}</button>`).join('')}</div>`;
 }
 if(u.modal==='strengthGoal'){title=u.goalDraft?.id?'调整目标计划':'开启一个力量目标';body=GU.form(D,u.goalDraft);}
 if(u.modal==='library'){u.libraryPicked=u.libraryPicked.filter(id=>cat(id)&&!cat(id).archived);title=u.libraryFor==='template'?'加入训练模板':D.active?'添加训练动作':'选择训练动作';body=TU.library(D,u);}
 if(u.modal==='setNote'){title='这一组 · 更多';const d=D.active?.draft||{};body=`<div class="mf-feeling-row">${['轻松','刚好','吃力','动作变形'].map(f=>`<button data-feel="${f}" aria-pressed="${d.feeling===f}">${f}</button>`).join('')}</div><textarea class="mf-note-input" data-draft="note" rows="3" aria-label="这一组的备注" placeholder="例如：左侧较弱，第8下开始耸肩…">${E(d.note)}</textarea><span class="mx-label">RIR · 还能再做几次</span><div class="mf-feeling-row">${[['','不记'],['0','0'],['1','1'],['2','2'],['3','3'],['4','4'],['5','5+']].map(([v,l])=>`<button data-rir-pick="${v}" aria-pressed="${(d.rir==null?'':String(d.rir))===v}">${l}</button>`).join('')}</div>${D.active?.currentExerciseId?`<button class="mf-secondary mx-wide" data-exercise-settings="${E(D.active.currentExerciseId)}">${I('sliders-horizontal',16)}动作设置</button>`:''}<button class="mf-primary mf-primary-full" data-action="closeModal">好了</button>`;}
 if(u.modal==='exerciseSettings'){title=cat(u.settingsExercise)?.name+' · 动作设置';body=TU.settingsForm(D,u.settingsExercise).replace('<label class="mf-field">器械类型',XU.settingsTop(u.settingsExercise)+'<label class="mf-field">器械类型')+XU.settingsBottom(u.settingsExercise);}
 if(u.modal==='versions'){title='历史备份版本';body=TU.versions(A);}
 if(u.modal==='newExercise'){title='添加自己的动作';body=`<label class="mf-field">动作名称<input id="new-name" type="text" maxlength="100" placeholder="例如：绳索夹胸"></label><label class="mf-field">主要部位<select id="new-muscle" class="mf-select">${M.MUSCLES.map(m=>`<option ${m===(u.newFromLibrary&&u.libraryMuscle||(D.active||D.preferences).muscles[0])?'selected':''}>${m}</option>`).join('')}</select></label><label class="mf-field">默认重量方式<select id="new-kind" class="mf-select">${L.options.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></label><button class="mf-primary mf-primary-full" data-action="createExercise">保存动作</button>`;}
 if(u.modal==='finish'){title='收好今天的训练';const a=D.active;body=`<p>${a.exercises.some(e=>e.sets.length)?a.exercises.filter(e=>e.sets.length).length+' 个动作 · '+a.exercises.reduce((n,e)=>n+e.sets.length,0)+' 组<br>':''}完成后会加入历史和分析，猫咪也会记住这次努力。</p>${cardio.list(a,'active')}<label class="mf-field">训练感受<textarea id="finish-note" data-session-note rows="2">${E(a?.note)}</textarea></label><button class="mf-primary mf-primary-full" data-action="confirmFinish">${I('check',18)}完成并保存</button><button class="mx-danger" data-action="abandon">放弃这次训练</button>`;}
 if(u.modal==='abandon'){title='放弃本次训练？';body='<p>本次训练的组、有氧和输入会被清除。已经完成并保存到历史的训练会保留。</p><button class="mf-primary mf-primary-full" data-action="confirmAbandon">确认放弃本次训练</button>';}
 if(u.modal==='export'){const {from,to}=u.exportConfig;title='导出训练日志';body=`${dates()}${TU.exportFields(u)}<label class="mf-field">文件格式<select id="export-format" class="mf-select"><option value="md" ${u.exportConfig.format==='md'?'selected':''}>Markdown · 给AI或阅读</option><option value="csv" ${u.exportConfig.format==='csv'?'selected':''}>CSV · 力量逐组和有氧分段</option></select></label><div class="mf-small">${D.sessions.filter(s=>(!from||s.date>=from)&&(!to||s.date<=to)).length} 次训练在当前范围内</div><div class="mf-inline-actions"><button class="mf-primary" data-action="exportSave">保存文件</button><button class="mf-secondary" data-action="exportShare">${I('share-2',16)}分享文件</button></div>
   ${A?.supportsDownloads?.()?`<button class="mf-menu-row" data-action="exportDownload"><span class="mf-menu-icon">${I('download',20)}</span><div><strong>直接存到下载</strong><span class="mf-small">跳过文件选择器，保存到手机的下载目录</span></div>${I('chevron-right',16)}</button>`:''}`;}
 if(u.modal==='import'){title='导入预览';const c=u.importCandidate;body=`<p>${E(c?.summary||'')}<br>相同记录会跳过；备份里较新的修改会恢复，当前较新的修改会保留。</p>${c?.hasPreferences?'<label class="mf-check"><input type="checkbox" id="import-preferences" checked>恢复备份里的每周次数目标、部位组合和猫咪设置</label>':''}${c?.errors?.length?`<div class="mf-dialog-error">${c.errors.map(E).join('<br>')}</div>`:''}<button class="mf-primary mf-primary-full" data-action="confirmImport" ${!c?.state?'disabled':''}>合并导入</button>`;}
 if(u.modal==='edit'){title='修改这一组';const x=u.edit?.value;if(x)body=`${x.complex?`<div class="mf-hint">这是一组左右不同或递减组，保留原始结构。可以修改感受备注。<br>${E(x.raw)}</div>`:`<div class="mf-date-grid"><label class="mf-field"><span id="load-edit-label">${L.field(x.kind)} kg</span><input id="edit-weight" type="number" inputmode="decimal" min="0" step="0.5" value="${x.kind==='body'?'':E(x.weight)}" ${x.kind==='body'?'disabled':''}></label><label class="mf-field">次数<input id="edit-reps" type="number" inputmode="numeric" min="1" step="1" value="${E(x.reps)}"></label></div><label class="mf-field">重量方式<select id="edit-kind" class="mf-select">${L.options.map(([v,l])=>`<option value="${v}" ${x.kind===v?'selected':''}>${l}</option>`).join('')}</select></label>
 <div class="load-tip" id="load-edit-hint">${L.help(x.kind)}</div>
 ${u.edit.peers?`<div id="load-batch" hidden><label class="mf-check"><input type="checkbox" id="edit-peers">本次「${E(cat(u.edit.eid)?.name)}」其余 ${u.edit.peers} 个同握法、同组型的自重组也用这个重量</label></div>`:''}`}${TU.editFields(x)}<label class="mf-field">休息秒（留空表示未记录）<input id="edit-rest" type="number" min="0" max="3600" step="1" value="${E(x.restSec)}"></label><label class="mf-field">感受<input id="edit-feeling" type="text" maxlength="100" value="${E(x.feeling)}"></label><label class="mf-field">备注<textarea id="edit-note" rows="2">${E(x.note)}</textarea></label><button class="mf-primary mf-primary-full" data-action="saveEdit">保存修改</button>${u.edit.active?'<button class="mf-text-button" data-action="removeSet">删除本次这一组</button>':''}`;}
 const mx=XU.dialog();if(mx)({title,body}=mx);
 return `<div class="mf-overlay"><section class="mf-dialog" data-modal="${E(u.modal)}" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div class="mf-dialog-head"><h2 id="dialog-title">${E(title)}</h2><button data-action="closeModal" aria-label="关闭">${I('x',20)}</button></div>${body}<div class="mf-dialog-error" id="dialog-error" role="alert"></div></section></div>`;
}
function switchLoad(kind){
 if(mutate(()=>M.changeKind(D,kind))){
  u.padFresh=true;u.padField=kind==='body'?'reps':'weight';render();
 }
}
function newRecord(eid,s){
 if(!eid||!T.comparable(s))return null;
 const record={},key=L.key(eid,s);
 let past=false,sameLoad=false;
 for(const ses of [...D.sessions.filter(v=>v.date<=M.day()),D.active].filter(Boolean))
  for(const e of ses.exercises)if(e.exerciseId===eid)for(const x of e.sets){
   if(x.id===s.id||!T.comparable(x)||L.key(eid,x)!==key)continue;
   if(ses!==D.active){past=true;if(x.weight===s.weight)sameLoad=true;}
   L.update(record,x);
  }
 if(!past)return null;
 if(!sameLoad)record.byLoad?.delete(s.weight);
 return L.improvement(record,s);
}
function celebrateRecord(eid,s,rec){if(!window.MeowFeel)return;const name=cat(eid)?.name||'这个动作',first=u.recordSession!==D.active.id;u.recordSession=D.active.id;
 MeowFeel.celebrate(rec.weight?{label:name+' · '+L.metric(s.kind),value:String(s.weight),unit:s.kind==='side'?'kg / 单边':'kg',note:(s.kind==='assisted'?'辅助减少 ':'比之前多 ')+rec.gain+' kg'+(first?' · 完成训练后 +5 猫粮':'')}:{label:name+' · '+(L.special(s.kind)?L.prefix(s.kind)+s.weight+' kg ':'')+'单组最多次数',value:String(s.reps),unit:'次',note:'比之前多 '+rec.gain+' 次'+(first?' · 完成训练后 +5 猫粮':'')});}
function render(keepScroll=true){
 window.MeowPicker?.close(false);
 const scroll=window.scrollY,entering=u.lastRoute!==u.route,logging=u.route==='session'&&Boolean(D.active?.currentExerciseId);
 const previousModal=root.querySelector('.mf-dialog')?.dataset.modal;
 const positions=new Map();
 for(const sel of ['.mf-dialog','.mf-lib-tabs','.mf-session-chips','.mf-history-picks>div','.live-log','.picked-items']){
   const el=root.querySelector(sel);
   if(el)positions.set(sel,[el.scrollLeft,el.scrollTop]);
 }
 if(entering)document.getElementById('toast').style.display='none';
 u.lastRoute=u.route;
 const theme=ART.theme(D);
 if(document.body.dataset.theme!==theme){
   document.body.dataset.theme=theme;
   A?.setMintTheme?.(theme==='mint');
 }
 root.dataset.page=u.route;
 root.classList.toggle('is-session',logging);
 root.innerHTML=`<div class="mf-content">${({home,session,history,detail,trend,goal,goalDetail,profile,timer,templates,templateEdit}[u.route]||home)()}${u.saveError?'<p class="mf-error">保存失败，请保留当前页面后重试。</p>':''}</div>${miniTimer()}${logging?'':nav()}${dialog()}`;
 if(entering)root.querySelector('.mf-content')?.classList.add('mf-enter');
 root.querySelectorAll('button').forEach(b=>b.type='button');
 document.body.classList.toggle('has-modal',!!u.modal);
 if(u.modal)for(const el of root.children)el.inert=!el.classList.contains('mf-overlay');
 window.MeowPicker?.install(root);
 if(window.lucide)lucide.createIcons({attrs:{width:18,height:18,'stroke-width':2}});
 draw();window.MeowFeel?.afterRender(root);
 if(!entering&&keepScroll)for(const [sel,[x,y]] of positions){
   if(sel==='.mf-dialog'&&previousModal!==u.modal)continue;
   root.querySelector(sel)?.scrollTo(x,y);
 }
 const showChild=(parent,child)=>{
   const container=root.querySelector(parent),item=container?.querySelector(child);
   if(!item)return;
   const r=item.getBoundingClientRect(),box=container.getBoundingClientRect();
   if(r.right>box.right)container.scrollLeft+=r.right-box.right+14;
   if(r.left<box.left)container.scrollLeft+=r.left-box.left-14;
 };
 showChild('.mf-session-chips','[data-select][aria-pressed=true]');
 showChild('.mf-lib-tabs','[aria-pressed=true]');
 if(u.stamp){
   const log=root.querySelector('.live-log');
   if(log){
     const row=log.querySelector('.mf-current');
     log.scrollTop=current()?.id===u.stamp.eid&&row?Math.max(0,log.scrollTop+row.getBoundingClientRect().bottom-log.getBoundingClientRect().bottom+4):0;
   }
 }
 if(u.modal&&previousModal!==u.modal)root.querySelector('.mf-dialog-head button')?.focus({preventScroll:true});
 window.scrollTo(0,keepScroll?scroll:0);
 cardio.paint();paintTimer();A?.keepScreenOn(u.route==='timer'&&D.restTimer.status==='running');
}
function draw(){Trends.draw(root);}
new ResizeObserver(draw).observe(root);
function route(v){capture();try{if(D.active)write();}catch(e){toast(e.message);return;}const back=v==='history'&&u.route==='detail',trendBack=v==='trend'&&u.route==='detail';
 if(v==='trend'&&!trendBack){u.trendScope='single';u.groupHelp=false;u.trendExercise=null;u.trendLoad=null;u.point=null;u.trendTarget=null;u.trendMethod=null;u.trendHelp=false;}
 if(v==='detail'&&u.route==='history')u.journalScroll=window.scrollY;
 if(v!=='detail')u.justFinished=null;
 if(v==='history'&&u.route!=='detail')u.from=u.to='';
 u.route=v;u.modal=null;u.baseline=false;u.historySource=false;render(false);if(back)window.scrollTo(0,u.journalScroll||0);if(trendBack)window.scrollTo(0,u.trendScroll||0);}
function openGoal(id=null){capture();const g=(D.goals||[]).find(g=>g.id===id);u.goalDraft=GU.defaults(D,g);u.modal='strengthGoal';render();}
function openGoalDetail(id){u.goalId=id;u.goalTab='strength';route('goalDetail');}
function templates(){return header()+TU.templates(D,u);}
function templateEdit(){return TU.templateEdit(D,u.templateDraft);}
function readTemplate(){if(u.route==='templateEdit'&&!u.modal)u.templateDraft=TU.readTemplate(root,u.templateDraft);}
function openLibrary(forTemplate=false,all=false){readTemplate();u.libraryPicked=[];u.libraryFor=forTemplate?'template':all?'catalog':null;u.search='';u.libraryAll=all||forTemplate||!(D.active||D.preferences).muscles.length;u.libraryMuscle='';u.libraryEquipment='';u.libraryFavorite=false;u.modal='library';render();}
function templateAdd(eid){const t=u.templateDraft;if(!t.entries.some(e=>e.exerciseId===eid)){const settings=T.settings(D,eid);t.entries.push({exerciseId:eid,...settings.prescription,enabled:true,restSec:settings.restSec,group:''});const muscle=cat(eid).muscle;if(!t.muscles.includes(muscle))t.muscles.push(muscle);}}
function templateSelect(eid){templateAdd(eid);u.modal=null;render();}
function openSettings(eid){u.settingsReturn=u.modal;u.settingsExercise=eid;u.modal='exerciseSettings';render();}
function saveTemplate(copy=false){readTemplate();let saved;try{const input=M.clone(u.templateDraft);if(copy){delete input.id;input.name+=' · 副本';}saved=T.saveTemplate(M.clone(D),input);}catch(e){root.querySelector('#template-error').textContent=e.message;return;}if(mutate(()=>T.saveTemplate(D,saved),true)){u.templateDraft=null;route('templates');toast('模板已保存');}}
function syncNativeTimer(){if(!A)return;try{const stored=JSON.parse(A.load());if(stored.restTimer){capture();D.restTimer=stored.restTimer;if(D.active)D.active.restUntil=D.restTimer.sessionId===D.active.id?D.restTimer.endAt:0;if(['timer','session'].includes(u.route)&&!u.modal)render();else{refreshTools();paintTimer();}}}catch(e){}}

function start(eid){
 capture();
 if(!D.active&&!eid){openLibrary();return;}
 if(eid&&!mutate(()=>M.select(D,eid)))return;
 u.padField=null;u.padFresh=true;u.route='session';u.modal=null;render(false);
}
function repeatWorkout(s){
 if(s&&mutate(()=>Recap.repeat(D,s))){u.padField=null;u.padFresh=true;route('session');}
}
function previewImport(files){let candidate=M.clone(D),added=0,updated=0,hasPreferences=false,errors=[];for(const f of files){try{if(f.text.trim().startsWith('{')){const result=M.merge(candidate,JSON.parse(f.text));candidate=result.state;added+=result.added;updated+=result.updated;hasPreferences=true;}else if(M.addNote(candidate,f.text,f.id))added++;}catch(e){errors.push(f.name+'：'+e.message);}}
 try{M.validate(candidate);u.importCandidate={state:candidate,summary:`可新增 ${added} 次训练，恢复 ${updated} 次训练中的较新修改。力量目标会合并，原始笔记会保留。`,errors,hasPreferences};}catch(e){u.importCandidate={state:null,summary:'导入内容无效',errors:[...errors,e.message]};}u.modal='import';render();}
function openExport(){
 const trend=u.route==='trend';
 Object.assign(u.exportConfig,{from:trend?u.trendRange.from:'',to:trend?u.trendRange.to:'',related:u.groupRelated!==false});
 if(trend)u.exportConfig.groups=true;
 u.modal='export';render();
}
function doExport(share,downloads=false){
 const options=u.exportConfig,{from,to,format}=options;
 if(from&&to&&from>to){toast('开始日期不能晚于结束日期');return;}
 const csv=format==='csv';
 const content=(csv?M.exportCsv:M.exportMarkdown)(D,from,to||'9999-12-31',options);
 if(A&&content.length>20*1024*1024){toast('文件超过 20 MB，请缩短导出日期范围');return;}
 const name=`meow-training-${M.day()}.${format}`,mime=csv?'text/csv':'text/markdown';
 if(downloads&&A?.supportsDownloads?.())A.saveToDownloads(name,mime,content);
 else deliver(name,mime,content,share);
 u.modal=null;render();
}
function deliver(name,mime,contents,share=false){if(A)A.export(name,mime,contents,share);else{const url=URL.createObjectURL(new Blob([contents],{type:mime})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}}
const handlers={
 petRoom:()=>{u.goalTab='habit';route('goal');},
 weeklyGoal:()=>{u.modal='weeklyGoal';render();},
 recapTemplate:()=>{u.templateDraft=Recap.draft(D,D.sessions.find(s=>s.id===u.detail));route('templateEdit');},
 recapRepeat:()=>repeatWorkout(D.sessions.find(s=>s.id===u.detail)),
 undoSet:()=>{if(mutate(()=>Undo.revert(D,u.undo))){u.undo=null;u.padField=null;u.padFresh=true;render();toast('已撤销，原来的输入已恢复');}},

 newTemplate:()=>{u.templateDraft={name:'',muscles:[...D.preferences.muscles],entries:[]};route('templateEdit');},templatesBack:()=>route('templates'),templateAdd:()=>openLibrary(true),saveTemplate:()=>saveTemplate(),copyTemplate:()=>saveTemplate(true),
 templateArchiveView:()=>{u.templateArchived=!u.templateArchived;render();},archiveTemplate:()=>{if(mutate(()=>T.archiveTemplate(D,u.templateDraft.id),true))route('templates');},
 setNote:()=>{capture();u.modal='setNote';render();},
 libraryAdd:()=>{const p=[...(u.libraryPicked||[])];if(!p.length)return;if(u.libraryFor==='template'){p.forEach(templateAdd);u.modal=null;render();toast(p.length+' 个动作已加入模板');return;}capture();if(!mutate(()=>{if(!D.active){
   const muscles=Dashboard.workoutMuscles(D,p,u.libraryFor==='catalog');
   M.begin(D,muscles,p);
 }else{
   p.forEach(id=>M.select(D,id));M.select(D,p[0]);
 }}))return;u.padField=null;u.padFresh=true;u.modal=null;u.route='session';render(false);},
 libraryFavorites:()=>{u.libraryFavorite=!u.libraryFavorite;render();},
 saveExerciseSettings:()=>{const value=id=>root.querySelector('#settings-'+id).value,p={enabled:root.querySelector('#settings-enabled').checked,sets:Number(value('sets')),minReps:Number(value('minReps')),maxReps:Number(value('maxReps')),increment:Number(value('increment')),kind:value('kind'),variant:value('variant').trim()},fields={restSec:Number(value('rest')),favorite:root.querySelector('#settings-favorite').checked,equipment:value('equipment'),prescription:p};const name=root.querySelector('#settings-name')?.value,extra=XU.settingsValues();fields.secondaryMuscles=extra.secondaryMuscles;try{const test=M.clone(D);T.configure(test,u.settingsExercise,fields);X.editExercise(test,u.settingsExercise,extra);if(name!==undefined)M.rename(test,u.settingsExercise,name);}catch(e){root.querySelector('#dialog-error').textContent=e.message;return;}const previousKind=cat(u.settingsExercise).defaultKind;let renamed=false;if(mutate(()=>{T.configure(D,u.settingsExercise,fields);X.editExercise(D,u.settingsExercise,extra);if(name!==undefined)renamed=M.rename(D,u.settingsExercise,name);if(D.active?.currentExerciseId===u.settingsExercise){
   const entry=D.active.exercises.find(e=>e.exerciseId===u.settingsExercise);
   // A template or AI prescription belongs to this workout. Settings affect future workouts.
   if(!entry.plan){
    D.active.draft.restSec=fields.restSec;
    const kind=p.enabled?p.kind:extra.defaultKind;
    if(kind&&kind!==D.active.draft.kind&&(kind!==previousKind||p.enabled)){
      M.changeKind(D,kind);u.padField=null;u.padFresh=true;
    }
   }
 }},true)){u.modal=u.settingsReturn;render();toast(renamed?'已改名，历史记录也一起更新':'动作设置已记住');}},
 copyPrevious:()=>{u.padField=null;u.padFresh=true;if(mutate(()=>T.useSet(D,current().id,D.active.exercises.find(e=>e.exerciseId===current().id).sets.at(-1))))render();},
 applyProgression:()=>{const hint=T.suggestion(D,current().id);if(hint?.met&&hint.weight!==null&&mutate(()=>{Object.assign(D.active.draft,{weight:hint.plan.kind==='assisted'&&hint.weight===0?'':hint.weight,kind:hint.plan.kind==='assisted'&&hint.weight===0?'body':hint.plan.kind,variant:hint.plan.variant,type:'working',rir:null,feeling:'',note:''});}))render();},
 petFeed:()=>{if(mutate(()=>T.feed(D),true)){render();toast('猫咪吃饱啦，今天也被你好好照顾了');}},petPat:()=>{root.querySelector('.mf-cat-room')?.classList.add('is-patted');toast('呼噜呼噜～休息日也可以来陪猫咪');},
 versions:()=>{u.modal='versions';render();},exportMonth:()=>{const date=new Date(),n=date.getDate();date.setDate(1);date.setMonth(date.getMonth()-1);const end=new Date(date.getFullYear(),date.getMonth()+1,0).getDate();date.setDate(Math.min(n,end));u.exportConfig.from=M.day(date);u.exportConfig.to=M.day();render();},exportAll:()=>{u.exportConfig.from='';u.exportConfig.to='';render();},

 newGoal:()=>openGoal(),editGoal:()=>openGoal(u.goalId),goalsBack:()=>route('goal'),toggleGoalArchive:()=>{u.goalArchived=!u.goalArchived;render();},
 saveGoal:()=>{const input=GU.read(root,u.goalDraft);if(!input.title)input.title=(cat(input.exerciseIds[0])?.name||'力量')+(input.kind==='assisted'?'辅助降至 ':input.kind==='weighted'?'额外负重 ':'突破 ')+input.targetWeight+' kg';let saved;try{saved=G.create(D,input);}catch(e){root.querySelector('#dialog-error').textContent=e.message;return;}if(!mutate(()=>G.upsert(D,saved),true))return;u.goalArchived=!!saved.archived;u.modal=null;openGoalDetail(saved.id);toast('目标已保存，历史和今后的训练会自动追踪');},
 archiveGoal:()=>{const g=(D.goals||[]).find(g=>g.id===u.goalId);if(g&&mutate(()=>G.archive(D,g.id,!g.archived),true)){render();toast(g.archived?'已归档，训练记录保留':'目标已恢复');}},
 exportGoal:()=>{const g=(D.goals||[]).find(g=>g.id===u.goalId);if(!g)return;const ids=new Set(G.progress(D,g).related.filter(s=>!s.active).map(s=>s.sessionId));const one={...D,goals:[{...g,archived:false}],sessions:D.sessions.filter(s=>ids.has(s.id))};deliver(`meow-goal-${M.day()}.md`,'text/markdown',M.exportMarkdown(one,'','9999-12-31',{groups:false}),true);},
 goalMoreHistory:()=>{u.goalRelatedAll=true;render();},

 timer:openTimerRoute,timerBack:()=>route(u.timerReturn||'home'),timerStart:()=>{if(mutate(()=>D.restTimer=D.restTimer.status==='paused'?Timer.resume(D.restTimer):Timer.start(D.restTimer)))render();},timerPause:()=>{if(mutate(()=>D.restTimer=Timer.pause(D.restTimer)))render();},timerReset:()=>{if(mutate(()=>D.restTimer=Timer.reset(D.restTimer)))render();},timerCustom:()=>{const m=root.querySelector('#timer-minutes').value,q=root.querySelector('#timer-seconds').value;if(m===''||q===''||!Number.isInteger(Number(m))||!Number.isInteger(Number(q))||Number(m)<0||Number(q)<0||Number(q)>59){toast('请填写有效的分钟与秒数');return;}if(mutate(()=>D.restTimer=Timer.select(D.restTimer,Number(m)*60+Number(q))))render();},
 detailBack:()=>route(u.detailReturn||'history'),home:()=>route('home'),profile:()=>route('profile'),history:()=>{Journal.open(u);route('history');},all:()=>{u.all=!u.all;render();},start:()=>start(),repeat:()=>repeatWorkout(sortedSessions().find(s=>s.date<=M.day()&&s.exercises.some(e=>e.sets.length))),library:()=>openLibrary(false,u.route==='home'),newExercise:()=>{u.newFromLibrary=u.modal==='library';if(!u.newFromLibrary)u.libraryFor=null;u.modal='newExercise';render();},closeModal:()=>{if(u.modal==='cardio')return cardio.close();if(u.modal?.startsWith('cardio')){u.modal='cardio';render();return;}u.modal=u.modal==='exerciseSettings'?u.settingsReturn:u.modal==='newExercise'&&u.newFromLibrary?'library':null;render();},libraryFilter:()=>{u.libraryAll=!u.libraryAll;render();},baseline:()=>{u.baseline=!u.baseline;render();},raw:()=>{u.historySource=!u.historySource;render();},finish:()=>{capture();if(D.active?.cardioTimer)return cardio.open('active',null,'finish');u.modal='finish';render();},abandon:()=>{u.modal='abandon';render();},
 confirmFinish:()=>{const note=root.querySelector('#finish-note').value;const saved=mutate(()=>{D.active.note=note;return P.finish(D);},true);if(!saved)return;showFinished(saved);},
 confirmAbandon:()=>{if(!mutate(()=>{if(D.restTimer.sessionId===D.active.id)D.restTimer=Timer.reset(D.restTimer);D.active=null;},true))return;u.modal=null;u.undo=null;u.route='home';render(false);toast('本次训练已放弃');},
 complete:()=>{capture();u.padField=null;u.padFresh=true;const before=new Set((D.goals||[]).filter(g=>!g.archived&&G.progress(D,g).attained).map(g=>g.id)),eid=D.active?.currentExerciseId;const previous=Undo.snapshot(D),s=mutate(()=>M.complete(D));if(!s){u.padField=D.active.draft.kind!=='body'&&D.active.draft.weight===''?'weight':'reps';render();return;}u.undo=Undo.track(D,previous,s);const entry=D.active.exercises.find(x=>x.exerciseId===eid),rec=newRecord(eid,s);u.stamp={eid,i:entry?entry.sets.length-1:-1};render();u.stamp=null;if(rec)celebrateRecord(eid,s,rec);const won=(D.goals||[]).find(g=>!g.archived&&!before.has(g.id)&&G.progress(D,g).attained);if(won)toast('力量突破！「'+won.title+'」已达成');},
 stopRest:()=>{if(mutate(()=>D.restTimer=Timer.reset(D.restTimer)))render();},
 clearVariant:()=>{if(mutate(()=>D.active.draft.variant=''))render();},
 createExercise:()=>{const name=root.querySelector('#new-name').value.trim(),muscle=root.querySelector('#new-muscle').value,kind=root.querySelector('#new-kind').value;if(!name){root.querySelector('#dialog-error').textContent='请填写动作名称';return;}if(D.catalog.some(e=>M.norm(e.name)===M.norm(name))){root.querySelector('#dialog-error').textContent='已有同名动作，请在动作库选择';return;}const eid='custom-'+M.id();if(!mutate(()=>D.catalog.push({id:eid,name,muscle,defaultKind:kind,archived:false}),true))return;u.modal=null;if(u.newFromLibrary){u.libraryPicked.push(eid);u.modal='library';render();toast('新动作已选中');return;}if(D.active){mutate(()=>M.select(D,eid));u.route='session';}else{u.filters=true;if(!D.preferences.muscles.includes(muscle))mutate(()=>D.preferences.muscles.push(muscle));u.all=true;}render();toast('动作已加入你的动作库');},
 export:openExport,exportSave:()=>doExport(false),exportDownload:()=>doExport(false,true),exportShare:()=>doExport(true),backupExport:()=>{capture();deliver(`meow-move-backup-${M.day()}.json`,'application/json',JSON.stringify(D,null,2));},import:()=>{if(A)A.importFile();else toast('在手机中可选择 Markdown 或 JSON 文件导入');},
 confirmImport:()=>{if(!u.importCandidate?.state)return;const restorePreferences=root.querySelector('#import-preferences')?.checked;if(!mutate(()=>{const preferences=M.clone(D.preferences);D=u.importCandidate.state;if(u.importCandidate.hasPreferences&&!restorePreferences)D.preferences=preferences;},true))return;u.modal=null;u.importCandidate=null;render();toast('记录已合并导入');},
 chooseBackup:()=>{if(A)A.chooseBackup();else toast('请在手机里选择 Google Drive 备份文件');},backupNow:()=>A?.backupNow(),disconnect:()=>{A?.disconnectBackup();render();},
 recovery:()=>{if(!A){toast('本机快照仅在手机中提供');return;}const value=A.recovery();if(!value||value==='null'){toast('尚无恢复快照。完成一次训练后会生成。');return;}previewImport([{name:'本机恢复快照',text:value}]);},
 saveEdit:()=>{const e=u.edit,x=e.value,kind=root.querySelector('#edit-kind')?.value||x.kind,w=root.querySelector('#edit-weight')?.value,r=root.querySelector('#edit-reps')?.value,rest=root.querySelector('#edit-rest').value;
  if(!x.complex&&L.special(kind)&&!L.valid(kind,w)){root.querySelector('#dialog-error').textContent='请填写大于 0 的'+L.field(kind);return;}
  if(!x.complex&&(r===''||!Number.isInteger(Number(r))||Number(r)<1||Number(r)>1000||(kind!=='body'&&(w===''||!Number.isFinite(Number(w))||Number(w)<0||Number(w)>5000)))||rest!==''&&(!Number.isFinite(Number(rest))||Number(rest)<0||Number(rest)>3600)){root.querySelector('#dialog-error').textContent='请填写有效的重量、次数与休息时间';return;}
  const feeling=root.querySelector('#edit-feeling').value,note=root.querySelector('#edit-note').value;if(!mutate(()=>{const session=e.active?D.active:D.sessions.find(s=>s.id===e.sid),entry=session.exercises.find(v=>v.exerciseId===e.eid),target=entry.sets[e.index];
  if(L.special(kind)&&root.querySelector('#edit-peers')?.checked)M.correctPeers(entry,e.index,kind,w,Date.now());
  if(!target.complex){target.kind=kind;target.weight=kind==='body'?null:Number(w);target.unit=kind==='body'?null:'kg';target.reps=Number(r);}target.restSec=rest===''?null:Number(rest);target.feeling=feeling;target.note=note;const type=root.querySelector('#edit-type').value,rir=root.querySelector('#edit-rir').value;if(type)target.type=type;else delete target.type;target.rir=rir===''?null:Number(rir);target.editedAt=Date.now();session.modifiedAt=target.editedAt;
  if(e.active&&e.eid===session.currentExerciseId&&entry.sets.at(-1)===target&&session.draft.kind===x.kind&&
   (L.special(kind)||L.special(x.kind))&&session.draft.weight===(x.weight??'')){
    session.draft.kind=kind;session.draft.weight=target.weight??'';
  }
  },true))return;u.modal=null;u.edit=null;render();toast('组记录已更新，原始笔记保留');},
 removeSet:()=>{const e=u.edit;if(!e.active)return;if(!mutate(()=>{const entry=D.active.exercises.find(x=>x.exerciseId===e.eid);entry.sets.splice(e.index,1);D.active.draft=M.draft(D,e.eid);if(D.active.drafts)D.active.drafts[e.eid]=M.clone(D.active.draft);}))return;u.modal=null;render();toast('已删除本次这一组');}
};
let pressTimer=0,pressAt=null,swallow=0;
root.addEventListener('pointerdown',ev=>{const b=ev.target.closest('.mf-ex-tile[data-library-pick]');clearTimeout(pressTimer);if(!b)return;pressAt={x:ev.clientX,y:ev.clientY};pressTimer=setTimeout(()=>{swallow=Date.now();window.MeowFeel?.haptic('confirm');openSettings(b.dataset.libraryPick);},520);});
root.addEventListener('pointermove',ev=>{if(pressAt&&Math.hypot(ev.clientX-pressAt.x,ev.clientY-pressAt.y)>10)clearTimeout(pressTimer);});
for(const t of ['pointerup','pointercancel'])root.addEventListener(t,()=>{clearTimeout(pressTimer);pressAt=null;});
root.addEventListener('contextmenu',ev=>{if(ev.target.closest('.mf-ex-tile'))ev.preventDefault();});
document.addEventListener('click',ev=>{if(swallow&&Date.now()-swallow<900){swallow=0;ev.preventDefault();ev.stopPropagation();}},true);
root.addEventListener('click',event=>{
 const graph=event.target.closest('svg.mf-chart');
 if(graph){u.point=Trends.nearest(graph,event.clientX);render();return;}
 const b=event.target.closest('button');if(!b||b.disabled)return;capture();
 if(cardio.click(b))return;
 if(b.dataset.themeChoice){
   const theme=b.dataset.themeChoice;
   if(theme!==ART.theme(D)&&mutate(()=>{D.preferences.theme=theme;},true)){
     u.expanded=u.expanded||new Set();
     u.expanded.add('palette');
     render();
     root.querySelector('[data-theme-choice][aria-pressed=true]')?.focus({preventScroll:true});
   }
   return;
 }
 if(b.dataset.journalDate){Journal.open(u,b.dataset.journalDate);route('history');return;}
 if(Journal.click(b,u,render))return;
 if(u.route==='trend'&&window.MeowGroupUI.click(b,{D,u,Trends,sortedSessions,render,root}))return;
 if(b.dataset.weekly){if(mutate(()=>D.preferences.weeklyGoal=Number(b.dataset.weekly),true)){u.modal=null;render();}return;}
 if(b.dataset.dateClear){dateScope()[b.dataset.dateClear]='';if(u.modal!=='export')u.point=null;render();return;}
 if(b.dataset.point!==undefined){u.point=Number(b.dataset.point);render();return;}
 if(b.dataset.progressDetail){u.trendScroll=window.scrollY;u.detailReturn='trend';u.detail=b.dataset.progressDetail;route('detail');return;}
 if(b.dataset.period){
   u.period=b.dataset.period;u.point=null;
   if(u.period!=='custom')u.trendRange=Trends.range(Number(u.period));
   render();return;
 }
 if(b.dataset.templateEdit){u.templateDraft=M.clone(D.templates.find(t=>t.id===b.dataset.templateEdit));route('templateEdit');return;}
 if(b.dataset.templateStart){u.padField=null;u.padFresh=true;if(mutate(()=>T.applyTemplate(D,D.templates.find(t=>t.id===b.dataset.templateStart),M)))route('session');return;}
 if(b.dataset.templatePreset){let n;if(mutate(()=>{n=T.presets(D,b.dataset.templatePreset);},true)){render();toast(n+'个模板已加入，可以逐个调整');}return;}
 if(b.dataset.templateMuscle){readTemplate();const t=u.templateDraft,m=b.dataset.templateMuscle;t.muscles=t.muscles.includes(m)?t.muscles.filter(v=>v!==m):[...t.muscles,m];render();return;}
 if(b.dataset.templateMove){readTemplate();const [i,d]=b.dataset.templateMove.split(':').map(Number),list=u.templateDraft.entries;[list[i],list[i+d]]=[list[i+d],list[i]];render();return;}
 if(b.dataset.templateRemove!==undefined){readTemplate();u.templateDraft.entries.splice(Number(b.dataset.templateRemove),1);render();return;}
 if(b.dataset.favorite){if(mutate(()=>T.configure(D,b.dataset.favorite,{favorite:!T.settings(D,b.dataset.favorite).favorite})))render();return;}
 if(b.dataset.exerciseSettings){openSettings(b.dataset.exerciseSettings);return;}
 if(b.dataset.setType){if(mutate(()=>D.active.draft.type=b.dataset.setType))render();return;}
 if(b.dataset.historyCopy!==undefined){u.padField=null;u.padFresh=true;if(mutate(()=>T.useSet(D,current().id,M.latest(D,current().id).entry.sets[Number(b.dataset.historyCopy)])))render();return;}
 if(b.dataset.petBuy){if(mutate(()=>T.purchase(D,b.dataset.petBuy),true)){render();toast('兑换成功，可以给猫咪摆上或穿上');}return;}
 if(b.dataset.petEquip){if(mutate(()=>{const item=T.SHOP.find(v=>v.id===b.dataset.petEquip);if(item.type==='costume')D.preferences.costume=item.id;else T.furniture(D,item.id);},true))render();return;}
 if(b.dataset.versionPreview){const value=A?.recoveryVersion(b.dataset.versionPreview);if(value&&value!=='null')previewImport([{name:'历史备份',text:value}]);else toast('版本读取失败');return;}
 if(b.dataset.versionExport){const value=A?.recoveryVersion(b.dataset.versionExport);if(value&&value!=='null')deliver(b.dataset.versionExport,'application/json',value);else toast('版本读取失败');return;}
 if(b.dataset.timerPreset){if(mutate(()=>D.restTimer=Timer.select(D.restTimer,Number(b.dataset.timerPreset))))render();return;}
 if(b.dataset.timerDelta){if(mutate(()=>D.restTimer=Timer.adjust(D.restTimer,Number(b.dataset.timerDelta))))render();return;}
 if(b.dataset.route){route(b.dataset.route);return;}
 if(b.dataset.split==='custom'){u.filters=true;render();return;}
 if(b.dataset.split){u.filters=false;if(mutate(()=>{D.preferences.split=b.dataset.split;D.preferences.muscles=[...M.SPLITS[b.dataset.split][0].muscles];})) {u.all=false;render();}return;}
 if(b.dataset.plan!==undefined){u.filters=false;if(mutate(()=>D.preferences.muscles=[...M.SPLITS[D.preferences.split][Number(b.dataset.plan)].muscles])){u.all=false;render();}return;}
 if(b.dataset.muscle){const m=b.dataset.muscle;if(mutate(()=>D.preferences.muscles=D.preferences.muscles.includes(m)?D.preferences.muscles.filter(v=>v!==m):[...D.preferences.muscles,m]))render();return;}
 if(b.dataset.exercise){start(b.dataset.exercise);return;}
 if(b.dataset.padField){u.padField=b.dataset.padField;u.padFresh=true;render();return;}
 if(b.dataset.key){padKey(b.dataset.key);return;}
 if(b.dataset.libraryTab){const v=b.dataset.libraryTab;u.libraryAll=v!=='now';u.libraryMuscle=v==='now'||v==='all'?'':v;render();return;}
 if(b.dataset.libraryPick){
   const id=b.dataset.libraryPick,p=u.libraryPicked,i=p.indexOf(id);
   if(i<0)p.push(id);else p.splice(i,1);
   render();
   const tray=root.querySelector('.picked-items');
   if(tray&&i<0)tray.scrollLeft=tray.scrollWidth;
   return;
 }
 if(b.dataset.select||b.dataset.librarySelect){u.padField=null;u.padFresh=true;if(b.dataset.librarySelect&&u.libraryFor==='template')templateSelect(b.dataset.librarySelect);else start(b.dataset.select||b.dataset.librarySelect);return;}
 if(b.dataset.kind){switchLoad(b.dataset.kind);return;}
 if(b.dataset.rirPick!==undefined){if(mutate(()=>{D.active.draft.rir=b.dataset.rirPick===''?null:Number(b.dataset.rirPick);}))render();return;}
 if(b.dataset.feel){if(mutate(()=>{const d=D.active.draft;d.feeling=d.feeling===b.dataset.feel?'':b.dataset.feel;}))render();return;}
 if(b.dataset.step){
   const [field,delta]=b.dataset.step.split(':');
   const v=Number((Number(D.active.draft[field]||0)+Number(delta)).toFixed(2));
   if(mutate(()=>D.active.draft[field]=field==='reps'?Math.min(1000,Math.max(1,v)):Math.min(5000,Math.max(0,v)))){
     u.padField=field;u.padFresh=true;render();
   }
   return;
 }
 if(b.dataset.goalTab){u.goalTab=b.dataset.goalTab;u.goalRelatedAll=false;render(false);return;}
 if(b.dataset.goalDetail){u.goalRelatedAll=false;openGoalDetail(b.dataset.goalDetail);return;}
 if(b.dataset.goalSession){if(D.active?.id===b.dataset.goalSession)route('session');else{u.detail=b.dataset.goalSession;u.detailReturn='goalDetail';route('detail');}return;}
 if(b.dataset.detail){u.detailReturn='history';u.detail=b.dataset.detail;u.historySource=false;route('detail');return;}
 if(b.dataset.editSession){const sid=b.dataset.editSession,eid=b.dataset.editExercise,index=Number(b.dataset.editIndex),active=D.active?.id===sid,session=active?D.active:D.sessions.find(s=>s.id===sid);const entry=session.exercises.find(e=>e.exerciseId===eid);
 u.edit={sid,eid,index,active,peers:M.bodyPeers(entry,index).length,value:M.clone(entry.sets[index])};u.modal='edit';render();return;}
 if(b.dataset.costume){const need={classic:0,star:20,crown:50}[b.dataset.costume];if(D.sessions.length>=need&&mutate(()=>D.preferences.costume=b.dataset.costume,true))render();return;}
 if(b.hasAttribute('data-trend-help')){u.trendHelp=!u.trendHelp;render();return;}
 if(b.dataset.trendMethod){u.point=null;u.trendTarget=null;u.trendMethod=b.dataset.trendMethod;render();return;}
 if(b.dataset.metric){u.point=null;u.trendHelp=false;u.metric=b.dataset.metric;render();return;}
 if(b.dataset.exportSingle){const s=D.sessions.find(s=>s.id===b.dataset.exportSingle),one={...D,sessions:[s],goals:[]};deliver(`meow-training-${s.date}.md`,'text/markdown',M.exportMarkdown(one,s.date,s.date,{groups:false}),true);return;}
 if(XU.click(b))return;
 const handler=handlers[b.dataset.action];if(handler)try{handler();}catch(e){toast(e.message||'操作失败，请重试');}
});
root.addEventListener('input',ev=>{const t=ev.target;if(cardio.input(t)||Journal.input(t,u,render,root)||XU.input(t))return;if(t.dataset.draft){D.active.draft[t.dataset.draft]=t.value;autosave();}if(t.hasAttribute('data-session-note')){D.active.note=t.value;autosave();}if(t.hasAttribute('data-cat-name')){D.preferences.catName=t.value.trim().slice(0,16);autosave();}if(t.hasAttribute('data-search')){
  u.search=t.value;
  // Preserve IME composition and the open Android keyboard.
  const temp=document.createElement('template');temp.innerHTML=TU.library(D,u);
  for(const sel of ['.mf-library-count','.mf-lib-grid'])root.querySelector(sel).replaceWith(temp.content.querySelector(sel));
  root.querySelector('.mf-dialog').scrollTop=0;
 }});
root.addEventListener('toggle',ev=>{
 const k=ev.target.dataset.prefGroup;
 if(k){u.expanded=u.expanded||new Set();if(ev.target.open)u.expanded.add(k);else u.expanded.delete(k);}
},true);
root.addEventListener('change',ev=>{const t=ev.target;
 if(u.modal==='strengthGoal'&&['goal-muscle','goal-exercise','goal-kind','goal-variant'].includes(t.id)){
  const input=GU.read(root,u.goalDraft);
  if(t.id==='goal-muscle'||t.id==='goal-exercise'){
   const e=t.id==='goal-muscle'?D.catalog.find(e=>e.muscle===input.muscle):cat(t.value);
   input.exerciseIds=e?[e.id]:[];
   Object.assign(input,GU.choiceFor(D,e));
   input.targetWeight='';
  }
  if(t.id==='goal-kind')input.variant='';
  u.goalDraft=input;render();return;
 }
 if(t.hasAttribute('data-library-muscle')){u.libraryMuscle=t.value;if(t.value)u.libraryAll=true;render();return;}
 if(t.hasAttribute('data-library-equipment')){u.libraryEquipment=t.value;render();return;}
 if(t.hasAttribute('data-kind-select')){switchLoad(t.value);return;}
 if(t.hasAttribute('data-set-type-select')){if(mutate(()=>{D.active.draft.type=t.value;}))render();return;}
 if(t.hasAttribute('data-rir')){if(mutate(()=>D.active.draft.rir=t.value===''?null:Number(t.value)))render();return;}
 if(t.hasAttribute('data-export-related')){u.exportConfig.related=t.checked;return;}
 if(t.dataset.exportOption){u.exportConfig[t.dataset.exportOption]=t.checked;if(t.dataset.exportOption==='groups')render();return;}
 if(t.id==='export-format'){u.exportConfig.format=t.value;render();return;}
 if(t.hasAttribute('data-pref-paper')){if(mutate(()=>D.preferences.paper=t.checked,true))render();return;}
 if(t.hasAttribute('data-pref-haptics')){if(mutate(()=>D.preferences.haptics=t.checked,true)){render();if(t.checked)window.MeowFeel?.haptic('confirm');}return;}
 if(t.hasAttribute('data-rest-sound')){if(mutate(()=>D.preferences.restSound=t.checked,true))render();return;}
 if(t.hasAttribute('data-rest')){if(mutate(()=>{D.active.draft.restSec=Number(t.value);T.configure(D,current().id,{restSec:Number(t.value)});const e=D.active.exercises.find(e=>e.exerciseId===current().id);if(e.plan)e.plan.restSec=Number(t.value);}))render();}if(t.dataset.date){dateScope()[t.dataset.date]=t.value;if(u.modal!=='export'){u.point=null;u.journalLimit=30;}render();}if(t.hasAttribute('data-goal')){const n=Number(t.value);if(Number.isInteger(n)&&n>=1&&n<=7){if(mutate(()=>D.preferences.weeklyGoal=n,true))render();}else{toast('每周目标请选择1至7次');render();}}
 if(t.hasAttribute('data-group-muscle')){u.groupMuscle=t.value;u.point=null;render();return;}
 if(t.hasAttribute('data-trend-target')){u.trendTarget=Number(t.value);u.point=null;render();return;}
 if(t.hasAttribute('data-trend-load')){u.trendLoad=Number(t.value);u.point=null;render();return;}
 if(t.hasAttribute('data-trend-exercise')||t.hasAttribute('data-trend-choice')){
   u.trendLoad=null;u.point=null;u.trendTarget=null;u.trendMethod=null;u.trendHelp=false;
   if(t.hasAttribute('data-trend-exercise')){u.trendExercise=t.value;u.trendChoice=0;}
   else u.trendChoice=Number(t.value);
   render();return;
 }
 if(t.id==='edit-kind'){
   const weight=root.querySelector('#edit-weight'),batch=root.querySelector('#load-batch'),original=u.edit.value;
   weight.disabled=t.value==='body';
   if(t.value===original.kind)weight.value=original.weight??'';
   else if(L.special(t.value)||L.special(original.kind)||weight.disabled)weight.value='';
   root.querySelector('#load-edit-label').textContent=L.field(t.value)+' kg';
   root.querySelector('#load-edit-hint').textContent=L.help(t.value);
   if(batch){batch.hidden=!L.special(t.value);root.querySelector('#edit-peers').checked=false;}
 }
 if(t.hasAttribute('data-notifications')){const enabled=t.checked;if(mutate(()=>D.preferences.restNotifications=enabled,true)){if(enabled)A?.requestNotifications();render();}}
});
window.appBack=()=>{if(window.MeowPicker?.close())return true;capture();try{write();}catch(e){toast(e.message);return true;}if(u.modal){handlers.closeModal();return true;}if(u.route==='timer'){route(u.timerReturn||'home');return true;}if(u.route==='goalDetail'){route('goal');return true;}if(u.route==='templateEdit'){route('templates');return true;}if(u.route==='detail'){route(u.detailReturn||'history');return true;}if(u.route!=='home'){route('home');return true;}return false;};
document.addEventListener('keydown',event=>{
 if(event.defaultPrevented||window.MeowPicker?.isOpen())return;
 if(event.key==='Escape'&&u.modal){event.preventDefault();handlers.closeModal();}
});
window.nativeEvent=event=>{if(event.type==='notice'){toast(event.message);if(u.route==='profile'&&!u.modal&&!window.MeowPicker?.isOpen())render();}if(event.type==='import')previewImport(event.files);if(event.type==='restChanged')syncNativeTimer();if(event.type==='plan')XU.receive(event.text,{fresh:event.fresh});};
window.openRestTimer=openTimerRoute;
window.nativeResume=()=>{syncNativeTimer();if((u.route==='profile'||u.route==='home')&&!u.modal&&!window.MeowPicker?.isOpen())render();tick();A?.keepScreenOn(u.route==='timer'&&D.restTimer.status==='running');};
document.addEventListener('visibilitychange',()=>{if(document.hidden){capture();try{write();}catch(e){u.saveError=true;}}else tick();});
function tick(){
 if(document.hidden||A&&!A.isForeground())return;
 cardio.paint();
 const next=Timer.settle(D.restTimer);
 if(next.status==='done'&&!next.notified){
  const delivered=A?.restNotified(next.cycleId||'');
  if(mutate(()=>{D.restTimer={...next,notified:true};})){
   if(!delivered){if(D.preferences.restNotifications){window.MeowFeel?MeowFeel.haptic('heavy'):A?.vibrate();if(D.preferences.restSound)A?.playRestSound();}toast('休息时间到啦，准备好后再开始下一组。');}
  if(u.route==='timer'&&!u.modal&&!window.MeowPicker?.isOpen())render();
  else if(u.route==='session')refreshTools();
  window.MeowFeel?.restDone();
  }
 }
 paintTimer();
}
function refreshTools(){
 const bar=root.querySelector('.live-tools');
 if(!bar)return;
 bar.outerHTML=liveTools();
 window.lucide?.createIcons({attrs:{width:18,height:18,'stroke-width':2}});
}
function paintTimer(){
 const clock=root.querySelector('[data-elapsed]');
 if(clock&&D.active)clock.textContent=elapsed(D.active.startedAt);
 const t=D.restTimer,ms=Timer.remaining(t),seconds=Math.ceil(ms/1000);root.querySelectorAll('[data-rest-countdown]').forEach(el=>el.textContent=tm(seconds));root.querySelectorAll('[data-rest-label]').forEach(el=>el.textContent=timerLabel());root.querySelectorAll('[data-rest-progress]').forEach(el=>el.style.strokeDashoffset=String(2*Math.PI*104*(1-Math.min(1,ms/(t.durationSec*1000)))));const mini=root.querySelector('.mf-rest-mini');if(mini)mini.hidden=t.status==='idle'||t.status==='done'||u.route==='timer'||u.route==='session';root.classList.toggle('has-rest-mini',Boolean(mini&&!mini.hidden));window.MeowFeel?.rest(t,ms);}
let backupFingerprint='',lastBackupPoll=0;
setInterval(()=>{tick();if(Date.now()-lastBackupPoll>=1000&&u.route==='profile'&&!u.modal&&!window.MeowPicker?.isOpen()&&!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)){lastBackupPoll=Date.now();const next=JSON.stringify(status());if(next!==backupFingerprint){backupFingerprint=next;render();}}},250);if(!D.restTimer){const remaining=D.active?Math.ceil((D.active.restUntil-Date.now())/1000):0;D.restTimer=remaining>0?Timer.start(Timer.blank(),Math.min(3600,remaining),Date.now(),D.active.id):Timer.blank();try{write();}catch(e){toast(e.message);}}if(T.reward(D)>0){try{write(true);}catch(e){toast(e.message);}}window.MeowFeel?.init({bridge:A,prefs:()=>D.preferences,drag:dragStep});tick();render(false);A?.readPlan?.();
})();
