(function(global){
'use strict';
const M=global.MeowModel,C=M.Cardio;

// Home and an ongoing strength workout can each own a stopwatch. Historical edits
// never access either clock. Only completed segments contribute to the totals.
function create(ctx){
  const {root,E,I,u,render,mutate,toast,autosave,finished}=ctx;
  const session=()=>u.cardio.target==='active'?ctx.D.active:u.cardio.target==='history'?ctx.D.sessions.find(s=>s.id===u.cardio.sid):null;
  const owner=()=>u.cardio.target==='new'?ctx.D:session();
  const timer=()=>u.cardio?.canTime&&owner()?.cardioTimer;
  const field=k=>root.querySelector('[data-aero="'+k+'"]');
  const error=msg=>{
    const target=root.querySelector('#dialog-error');
    target.textContent=msg;
    target.scrollIntoView({block:'nearest'});
  };
  function open(target,id=null,returnTo=null){
    const s=target==='active'?ctx.D.active:target==='history'?ctx.D.sessions.find(s=>s.id===u.detail):null;
    if(target!=='new'&&!s)return;
    const entry=id?s.cardio?.find(x=>x.id===id):null;
    if(id&&!entry)return;
    const canTime=!entry&&target!=='history';
    const t=canTime&&(s||ctx.D).cardioTimer;
    const defaults={type:entry?.type||'run',date:s?.date||M.day(),
      min:entry?String(Math.floor(entry.seconds/60)):'',sec:entry?String(entry.seconds%60):'',
      km:entry?.meters?String(entry.meters/1000):'',bpm:String(entry?.bpm??''),
      kcal:String(entry?.kcal??''),note:entry?.note||''};
    u.cardio={target,sid:s?.id,id,canTime,returnTo,draft:{...defaults,...(t||{})}};
    u.modal='cardio';
    render();
  }
  function close(){
    u.modal=timer()?null:u.cardio.returnTo;
    u.cardio=null;
    render();
  }
  function read(){
    const d=u.cardio.draft;
    for(const key of ['min','sec','km','bpm','kcal','note','date']){
      const el=field(key);
      if(el)d[key]=el.value;
    }
    return d;
  }
  function input(el){
    if(u.modal!=='cardio'||!el.hasAttribute('data-aero'))return false;
    const d=read(),t=timer();
    if(t){t[el.dataset.aero]=d[el.dataset.aero];autosave();}
    root.querySelector('#dialog-error').textContent='';
    preview();
    return true;
  }
  function preview(){
    const label=root.querySelector('[data-cardio-rate]');
    if(!label)return;
    const d=u.cardio.draft,t=timer();
    let text='';
    try{
      const x=C.parse({...d,bpm:'',kcal:''},t?Math.floor(C.elapsed(t)/1000):null);
      const rate=C.rate(x);
      if(rate)text=(x.type==='bike'?'平均速度 ':'平均配速 ')+rate;
    }catch{ /* A partial input is validated on save. */ }
    if(label.textContent!==text)label.textContent=text;
    label.hidden=!text;
  }
  function paint(){
    for(const el of root.querySelectorAll('[data-cardio-clock]')){
      const t=(el.dataset.cardioClock==='new'?ctx.D:ctx.D.active)?.cardioTimer;
      if(!t)continue;
      const text=C.clock(Math.floor(C.elapsed(t)/1000));
      if(el.textContent!==text)el.textContent=text;
    }
    if(u.modal==='cardio'&&timer())preview();
  }
  function save(){
    const {target,id}=u.cardio,d=read(),t=timer(),s=session();
    if(target!=='new'&&!s)return error('没有找到这次训练');
    let value;
    try{
      value=C.parse(d,t?Math.floor(C.elapsed(t)/1000):null);
      if(target==='new'&&(!d.date||d.date>M.day()))throw Error('请选择今天或之前的日期');
    }catch(e){return error(e.message);}
    const saved=mutate(()=>{
      if(t)delete owner().cardioTimer;
      return M.saveCardio(ctx.D,{session:s,entryId:id,date:d.date,value});
    },true);
    if(!saved)return;
    if(target==='new'){
      u.cardio=null;
      finished(saved);
    }else{
      close();
      toast(id?'有氧记录已修改':target==='active'?'已加入本次训练':'有氧记录已保存');
    }
  }
  function click(b){
    const {cardioOpen,cardioEdit,cardioType,cardioPreset,cardioAction}=b.dataset;
    if(cardioOpen){open(cardioOpen,null,u.modal==='finish'?'finish':null);return true;}
    if(cardioEdit){open(u.route==='detail'?'history':'active',cardioEdit,u.modal==='finish'?'finish':null);return true;}
    if(!u.cardio||!(cardioAction||cardioType||cardioPreset))return false;
    const d=read(),t=timer();
    if(cardioType){
      d.type=cardioType;
      if(t){t.type=d.type;autosave();}
      for(const btn of root.querySelectorAll('[data-cardio-type]'))btn.setAttribute('aria-pressed',String(btn===b));
      preview();
    }else if(cardioPreset){
      field('min').value=cardioPreset;field('sec').value='0';
      input(field('min'));
    }else if(cardioAction==='toggle'){
      if(!t&&u.cardio.target==='new'&&d.date!==M.day()){error('实时计时请选择今天，补记其他日期可直接填时长');return true;}
      const next=C.toggle(t||{date:d.date,type:d.type,km:d.km,bpm:d.bpm,kcal:d.kcal,note:d.note,elapsedMs:0,startedAt:null});
      if(mutate(()=>{owner().cardioTimer=next;}))render();
    }else if(cardioAction==='save')save();
    else if(cardioAction==='cancel'||cardioAction==='delete'){
      u.modal=cardioAction==='cancel'?'cardioCancel':'cardioDelete';render();
    }else if(cardioAction==='confirmCancel'){
      if(mutate(()=>{delete owner().cardioTimer;})){
        u.modal='cardio';render();
      }
    }else if(cardioAction==='confirmDelete'){
      if(mutate(()=>M.removeCardio(ctx.D,session(),u.cardio.id),true)){close();toast('已移除这段有氧');}
    }else return false;
    return true;
  }
  function dialog(){
    if(u.modal==='cardioDelete'||u.modal==='cardioCancel'){
      const cancel=u.modal==='cardioCancel';
      return {title:cancel?'取消这次计时？':'移除这段有氧？',body:`<p>${cancel?'计时会清零，其他输入会保留。':'本次训练的其他记录会保留。'}</p>
        <button class="mx-danger" data-cardio-action="${cancel?'confirmCancel':'confirmDelete'}">确认${cancel?'取消计时':'移除'}</button>`};
    }
    const {draft:d,target,id,canTime}=u.cardio,s=session(),t=timer();
    const num=(key,label,mode='numeric',hint='选填')=>`<label class="aero-input"><span>${label}</span>
        <input data-aero="${key}" inputmode="${mode}" autocomplete="off" maxlength="10" placeholder="${hint}" value="${E(d[key])}"></label>`;
    const unit=(key,label)=>`<label><input data-aero="${key}" inputmode="numeric" maxlength="${key==='min'?4:2}" placeholder="00" aria-label="${label}" value="${E(d[key])}">${label}</label>`;
    const canRemove=id&&(target==='active'||s.exercises.length||s.cardio.length>1);
    return {title:id?'修改有氧':target==='new'?'有氧训练':'添加有氧',body:`
      <div class="aero-form">
        <div class="aero-choices" role="group" aria-label="有氧项目">
          ${Object.entries(C.types).map(([type,[name,icon]])=>`<button data-cardio-type="${type}" aria-pressed="${d.type===type}">${I(icon,22)}${name}</button>`).join('')}
        </div>
        <section class="aero-time">
          <div class="aero-time-head"><strong>运动时长</strong>${t?`<button data-cardio-action="cancel">取消计时</button>`:canTime?'<span>直接填写或从零计时</span>':''}</div>
          <div class="aero-controls">
          ${t?`<b data-cardio-clock="${target}">${C.clock(Math.floor(C.elapsed(t)/1000))}</b>`:unit('min','分')+unit('sec','秒')}
          ${canTime?`<button data-cardio-action="toggle">${I(t?.startedAt?'pause':'play',15)}${!t?'计时':t.startedAt?'暂停':'继续'}</button>`:''}
          </div>
          ${t?`<p>${t.startedAt?'计时中，关闭面板后继续计时':'已暂停，保存时仅统计运动时间'}</p>`:`<div class="aero-presets">${[10,20,30,45].map(n=>`<button data-cardio-preset="${n}">${n} 分钟</button>`).join('')}</div>`}
        </section>
        <div class="aero-numbers">${num('km','距离 km','decimal')}${num('bpm','平均心率 bpm')}${num('kcal','消耗 kcal')}</div>
        <div class="aero-rate" data-cardio-rate hidden></div>
        <label class="aero-input aero-note"><span>备注</span><input data-aero="note" maxlength="500" value="${E(d.note)}" placeholder="坡度、阻力、运动感受…"></label>
        ${target==='new'&&!t?`<label class="aero-date">训练日期<input type="date" data-aero="date" value="${E(d.date)}" max="${M.day()}"></label>`:
            `<div class="mf-small">${E(d.date)} · ${s?E(M.label(s)):'独立有氧训练'}</div>`}
        <button class="mf-primary mf-primary-full" data-cardio-action="save">${I('check',18)}${id?'保存修改':t?target==='active'?'结束计时并加入训练':'结束并保存':target==='active'?'加入本次训练':'保存有氧'}</button>
        ${canRemove?'<button class="mx-danger" data-cardio-action="delete">移除这段有氧</button>':''}
        ${id&&!canRemove?'<div class="mf-small">要删除整次训练，请返回详情，点右上角「编辑」。</div>':''}
      </div>`};
  }
  function list(s,target){
    const rows=s.cardio||[];
    const add=`<button class="aero-add" data-cardio-open="${target}">${I(s.cardioTimer?'timer':'plus',16)}${s.cardioTimer?'继续有氧计时 <b data-cardio-clock="active"></b>':'添加有氧'}</button>`;
    return `<section class="aero-list">${rows.length?`<div><h3>${I('activity',17)}有氧训练</h3>${add}</div>
       ${rows.map(x=>`<button class="aero-row" data-cardio-edit="${E(x.id)}"><span>${I(C.types[x.type][1],21)}</span><span><strong>${C.name(x)}</strong><small>${C.metrics(x)}</small>${x.note?`<small>${E(x.note)}</small>`:''}</span>${I('pencil',15)}</button>`).join('')}`:add}</section>`;
  }
  return {open,close,click,input,dialog,paint,list};
}

function trend(sessions,from,to,I){
  const totals=C.summary(sessions,from||'',to||'9999-12-31');
  if(!totals.count)return sessions.some(s=>s.cardio?.length)?'<p class="mf-small">所选时间内没有有氧记录。</p>':'';
  const {seconds,meters,kcal,distances,calories,count}=totals;
  return `<section class="mf-report-panel aero-trend">
    <h3>${I('activity',19)}有氧训练<small>${totals.sessions} 次训练 · ${count} 段</small></h3>
    <div class="aero-totals"><span>运动时长<b>${C.duration(seconds)}</b></span>
      ${distances?`<span>距离 · ${distances} 段<b>${C.distance(meters)}</b></span>`:''}
      ${calories?`<span>消耗 · ${calories} 段<b>${kcal} kcal</b></span>`:''}</div>
    ${totals.byType.map(x=>`<div class="aero-bar"><span>${C.name(x)} × ${x.count}</span>
      <i><i style="width:${100*x.seconds/totals.byType[0].seconds}%"></i></i><b>${C.duration(x.seconds)}</b></div>`).join('')}
  </section>`;
}
global.MeowCardioUI={create,trend};
})(window);
