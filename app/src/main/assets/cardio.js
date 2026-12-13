(function(global){
'use strict';
// Stored separately from lifting sets. Distances are integer metres, durations whole seconds.
const types={
  run:['跑步','footprints'], walk:['快走','person-standing'], incline:['爬坡','mountain'],
  bike:['骑行','bike'], elliptical:['椭圆机','orbit'], stairs:['爬楼机','chart-no-axes-column-increasing'],
  row:['划船机','ship'], swim:['游泳','waves'], rope:['跳绳','repeat-2'],
  other:['其他','activity']
};
const name=x=>types[x.type][0];
const pad=n=>String(n).padStart(2,'0');
const clock=n=>[pad(Math.floor(n/60)),pad(n%60)].join(':');
const duration=n=>n<60?n+' 秒':Math.floor(n/60)+' 分'+(n%60?' '+n%60+' 秒':'钟');
const distance=m=>m/1000+' km';
const elapsed=(t,now=Date.now())=>t.elapsedMs+(t.startedAt==null?0:Math.max(0,now-t.startedAt));
function toggle(t,now=Date.now()){
  return {...t,elapsedMs:elapsed(t,now),startedAt:t.startedAt==null?now:null};
}
function rate(x){
  if(!x.meters||!x.seconds)return '';
  if(x.type==='bike')return (3.6*x.meters/x.seconds).toFixed(1)+' km/h';
  const unit=x.type==='swim'?100:x.type==='row'?500:1000;
  const pace=Math.round(x.seconds*unit/x.meters);
  return pace?Math.floor(pace/60)+':'+pad(pace%60)+' / '+(unit===1000?'km':unit+' m'):'';
}
const metrics=x=>[duration(x.seconds),x.meters&&distance(x.meters),rate(x),x.bpm&&x.bpm+' bpm',x.kcal!=null&&x.kcal+' kcal'].filter(Boolean).join(' · ');
function integer(v,min,max,label){
  if(!Number.isSafeInteger(v)||v<min||v>max)throw Error(label);
  return v;
}
function check(x){
  if(!x||typeof x.type!=='string'||!Object.hasOwn(types,x.type))throw Error('请选择有氧项目');
  integer(x.seconds,1,86400,'有氧时长应为 1 秒到 24 小时');
  if(x.meters!=null)integer(x.meters,1,2000000,'距离应为 0.001 到 2000 km');
  if(x.bpm!=null)integer(x.bpm,1,300,'平均心率应为 1 到 300 的整数');
  if(x.kcal!=null)integer(x.kcal,0,99999,'消耗应为 0 到 99999 的整数');
  if(typeof x.note!=='string'||x.note.length>500)throw Error('有氧备注最多 500 个字');
  return x;
}
function validate(s,allowClock=false){
  if(s.cardio!==undefined){
    if(!Array.isArray(s.cardio))throw Error('有氧记录格式无效');
    const ids=new Set();
    for(const x of s.cardio){
      check(x);
      if(typeof x.id!=='string'||!x.id||ids.has(x.id))throw Error('有氧记录标识无效');
      ids.add(x.id);
    }
  }
  const t=s.cardioTimer;
  if(t!==undefined&&(!allowClock||!t||typeof t.type!=='string'||!Object.hasOwn(types,t.type)||
    !Number.isSafeInteger(t.elapsedMs)||t.elapsedMs<0||
    (t.startedAt!==null&&(!Number.isSafeInteger(t.startedAt)||t.startedAt<0))||
    typeof t.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(t.date)||
    !['km','bpm','kcal','note'].every(k=>typeof t[k]==='string'&&t[k].length<=500)))
    throw Error('有氧计时数据无效');
}
function parse(d,seconds){
  function number(v,label){
    if(!/^\d+$/.test(v))throw Error(label+'请填写整数');
    return Number(v);
  }
  if(seconds==null){
    const m=number(d.min||'0','分钟'),s=number(d.sec||'0','秒数');
    seconds=m*60+integer(s,0,59,'秒数应为 0 到 59');
  }
  const km=d.km.replace(',','.');
  if(km&&!/^(?:\d+\.?\d{0,3}|\.\d{1,3})$/.test(km))throw Error('距离请填写公里数，最多 3 位小数');
  return check({type:d.type,seconds,meters:km?Math.round(Number(km)*1000):null,
    bpm:d.bpm?number(d.bpm,'平均心率'):null,kcal:d.kcal?number(d.kcal,'消耗'):null,note:d.note.trim()});
}
function total(entries){
  let seconds=0,meters=0,kcal=0,distances=0,calories=0;
  for(const x of entries){
    seconds+=x.seconds;
    if(x.meters!=null){meters+=x.meters;distances++;}
    if(x.kcal!=null){kcal+=x.kcal;calories++;}
  }
  return {seconds,meters,kcal,distances,calories,count:entries.length};
}
function summary(sessions,from='',to='9999-12-31'){
  const rows=sessions.filter(s=>s.cardio?.length&&s.date>=from&&s.date<=to);
  const entries=rows.flatMap(s=>s.cardio),byType=[];
  for(const type of Object.keys(types)){
    const part=entries.filter(x=>x.type===type);
    if(part.length)byType.push({type,...total(part)});
  }
  return {...total(entries),sessions:rows.length,byType:byType.sort((a,b)=>b.seconds-a.seconds)};
}
const api={types,name,clock,duration,distance,rate,metrics,elapsed,toggle,parse,check,validate,total,summary};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else global.MeowCardio=api;
})(typeof window!=='undefined'?window:globalThis);
