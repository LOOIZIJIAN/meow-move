(function(global){
'use strict';
const node=typeof module!=='undefined'&&module.exports;
const R=node?require('./records.js'):global.MeowRecords;
const G=node?require('./goals.js'):global.MeowGoals;
const M=()=>node?require('./model.js'):global.MeowModel;
const groups=()=>node?require('./groups.js'):global.MeowGroups;
const metrics=['weight','waist','fat'];
const info={weight:['体重','kg'],waist:['腰围','cm'],fat:['体脂率','%'],kcal:['摄入热量','kcal'],protein:['蛋白质','g'],steps:['步数','步'],minutes:['有氧分钟','分钟']};
const fields=[...Object.keys(info),'source','note'];
const textFields=['source','note'];
const copy=x=>JSON.parse(JSON.stringify(x));
const optional=v=>v==null||String(v).trim()==='';
const validDate=d=>{if(!G.dateOK(d))throw Error('请填写有效日期');};
function parse(k,v){
 if(optional(v))return null;
 if(textFields.includes(k)){
  if(typeof v!=='string'||v.length>(k==='note'?2000:80))throw Error('备注或来源过长');
  return v.trim();
 }
 const x=Number(v);
 if(!Number.isFinite(x)||typeof v==='boolean'||typeof v==='object'||x<0||
   (metrics.includes(k)&&x===0)||(k==='fat'&&x>=100)||(k==='steps'&&!Number.isSafeInteger(x)))
  throw Error(info[k][0]+(k==='fat'?'须大于 0 且小于 100':metrics.includes(k)?'须大于 0':'请填写有效非负数'));
 return x;
}
function checkOwner(state,record){
 if(record.userId!==R.owner(state))throw Error('不能跨用户读取或合并减脂记录');
}
function root(state,write=false){
 if(state.measures)checkOwner(state,state.measures);
 if(!state.measures&&write)state.measures={version:1,userId:R.owner(state),days:{},removed:{},phases:[]};
 return state.measures;
}
function get(state,date){validDate(date);const row=root(state)?.days[date];if(row)checkOwner(state,row);return row||null;}
function list(state,from='',to='9999-12-31'){
 const d=root(state)?.days||{};
 return Object.keys(d).filter(k=>k>=from&&k<=to).sort().reverse().map(k=>get(state,k));
}
function hasData(row){return fields.some(k=>k!=='source'&&!optional(row[k]));}
function save(state,date,patch,now=Date.now()){
 validDate(date);
 if(patch.userId!=null)checkOwner(state,patch);
 const old=get(state,date);
 const row=old?copy(old):{userId:R.owner(state),date,modifiedAt:now,clock:{}};
 const stamp=Math.max(now,(old?.modifiedAt??0)+1,(root(state)?.removed[date]??0)+1);
 for(const k of fields){
  if(!Object.hasOwn(patch,k))continue;
  const v=parse(k,patch[k]);
  if(v==null){if(row[k]===undefined)continue;delete row[k];}
  else if(row[k]===v)continue;
  else row[k]=v;
  row.clock[k]=stamp;
 }
 if(!hasData(row))throw Error('至少填写一项测量、饮食、活动数据或备注');
 row.modifiedAt=stamp;
 const data=root(state,true);
 data.days[date]=row;
 if(data.undo?.date===date)delete data.undo;
 return row;
}
function remove(state,date,now=Date.now()){
 const row=get(state,date);if(!row)throw Error('找不到记录');
 const data=root(state);
 data.removed[date]=Math.max(now,row.modifiedAt+1);data.undo=copy(row);delete data.days[date];
}
function undo(state,now=Date.now()){
 const data=root(state),r=data?.undo;
 if(!r||get(state,r.date))throw Error('没有可撤销的删除');
 checkOwner(state,r);
 return save(state,r.date,r,now);
}
function windowOf(rows,k,end){
 const from=G.dateAt(end,-6),values=rows.filter(r=>r.date>=from&&r.date<=end&&r[k]!=null);
 return {count:values.length,mean:values.length<3?null:values.reduce((s,r)=>s+r[k],0)/values.length};
}
function stats(state,k='weight',end=M().day(),from=''){
 validDate(end);
 const rows=list(state,from,end).filter(x=>x[k]!=null);
 const current=windowOf(rows,k,end),prev=windowOf(rows,k,G.dateAt(end,-7));
 const value=r=>r?{date:r.date,value:r[k]}:null,latest=value(rows[0]),start=value(rows.at(-1));
 const change=current.mean==null||prev.mean==null?null:current.mean-prev.mean;
 return {...current,latest,start,days:rows.length,previous:prev.mean,priorCount:prev.count,change,
   rate:R.delta(current.mean,prev.mean),delta:latest?latest.value-start.value:null};
}
function series(state,k,from,to){
 const rows=list(state,from?G.dateAt(from,-6):'',to).filter(x=>x[k]!=null).reverse();
 // Keep only observed dates. Earlier readings still contribute to the first displayed mean.
 return rows.flatMap((r,i)=>r.date<from?[]:[{date:r.date,value:r[k],...windowOf(rows.slice(Math.max(0,i-6),i+1),k,r.date)}]);
}
// Only generate days with an observation or a valid trailing statistic.
// The blank dates have no measurement and never become an editable data point.
function chartSeries(state,k,from,to){
 const rows=list(state,from?G.dateAt(from,-6):'',to).filter(r=>r[k]!=null);
 const sums=new Map();
 for(const r of rows){
  for(let i=0;i<7;i++){
   const date=G.dateAt(r.date,i);
   if(date>to)break;
   if(date<from)continue;
   const day=sums.get(date)||{date,count:0,total:0,value:null};
   if(!i)day.value=r[k];
   day.count++;day.total+=r[k];sums.set(date,day);
  }
 }
 return [...sums.values()].filter(x=>x.value!=null||x.count>=3).map(x=>({...x,mean:x.count>=3?x.total/x.count:null})).sort((a,b)=>a.date.localeCompare(b.date));
}
function checkPhase(p){
 validDate(p.start);
 for(const date of [p.end,p.closed])if(date){validDate(date);if(date<p.start)throw Error('结束日期不能早于开始日期');}
 if(!p.targets||!p.base||!metrics.some(k=>p.targets[k]!=null))throw Error('请至少设置一个指标目标');
 for(const k of metrics)if(p.targets[k]!=null){
  if(!Number.isFinite(p.targets[k])||parse(k,p.targets[k])==null||p.base[k]!=null&&(!Number.isFinite(p.base[k])||p.targets[k]>=parse(k,p.base[k])))throw Error(info[k][0]+'目标必须低于确认的起点');
  const d=p.baseDates?.[k];
  if(d){validDate(d);if(d<p.start||p.end&&d>p.end)throw Error('起始测量需在阶段内');}
 }
}
function phases(state){return (root(state)?.phases||[]).map(p=>{checkOwner(state,p);return p;});}
function phase(state,input,now=Date.now()){
 const old=phases(state).find(x=>x.id===input.id);
 if(input.id&&!old)throw Error('找不到减脂阶段');
 if(input.userId!=null)checkOwner(state,input);
 const p={id:old?.id||M().id(),userId:R.owner(state),start:input.start||old?.start||M().day(),end:input.end||'',closed:input.closed||old?.closed||'',
   archived:input.archived??old?.archived??false,targets:{},base:{},baseDates:{},modifiedAt:Math.max(now,(old?.modifiedAt??0)+1)};
 for(const k of metrics)if(!optional(input.targets?.[k])){
  p.targets[k]=parse(k,input.targets[k]);p.base[k]=parse(k,input.base?.[k]);
  const date=input.baseDates?.[k];
  if(date&&p.base[k]!=null)p.baseDates[k]=date;
 }
 checkPhase(p);
 const arr=root(state,true).phases;
 if(old)arr[arr.indexOf(old)]=p;else arr.unshift(p);
 return p;
}
function cutoff(p,today){return [p.end,p.closed,today].filter(Boolean).sort()[0];}
function progress(state,p,today=M().day()){
 checkOwner(state,p);
 const end=cutoff(p,today),results={};
 for(const k of metrics)if(p.targets[k]!=null){
  const x=stats(state,k,end,p.start),current=k==='weight'?x.mean:x.latest?.value??null;
  const base=p.base[k],den=base==null?null:base-p.targets[k];
  results[k]={...x,end,current,base,target:p.targets[k],actualDelta:x.latest&&base!=null?x.latest.value-base:null,
    percent:current==null||!(den>0)?null:Math.min(100,Math.max(0,(base-current)/den*100))};
 }
 return results;
}
function validate(state){
 const data=root(state);if(data==null)return;
 if(data.version!==1||!data.days||!data.removed||!Array.isArray(data.phases)||Array.isArray(data.days)||Array.isArray(data.removed)||typeof data.days!=='object'||typeof data.removed!=='object')throw Error('减脂记录格式无效');
 for(const [k,r] of [...Object.entries(data.days),...(data.undo?[[data.undo.date,data.undo]]:[])]){
  validDate(k);checkOwner(state,r);
  if(r.date!==k||!Number.isFinite(r.modifiedAt)||!r.clock||!hasData(r))throw Error('减脂记录无效');
  for(const f of fields){
   if(r[f]!=null&&(parse(f,r[f])!==r[f]||!Number.isFinite(r.clock[f])))throw Error('减脂字段无效');
   if(r.clock[f]!=null&&!Number.isFinite(r.clock[f]))throw Error('修改时间无效');
  }
 }
 for(const [k,t] of Object.entries(data.removed)){validDate(k);if(!Number.isFinite(t))throw Error('删除记录无效');}
 const ids=new Set();
 for(const p of phases(state)){
  if(!p.id||typeof p.id!=='string'||ids.has(p.id)||typeof p.archived!=='boolean'||!Number.isFinite(p.modifiedAt))throw Error('阶段数据无效');
  ids.add(p.id);checkPhase(p);
 }
}
function merge(out,incoming){
 const src=root(incoming);if(!src)return;
 checkOwner(out,src);const dest=root(out,true);
 for(const [date,t] of Object.entries(src.removed)){
  if(t>(dest.removed[date]??-1)){
   dest.removed[date]=t;
   if(dest.undo?.date===date)delete dest.undo;
  }
  if(dest.days[date]?.modifiedAt<=t)delete dest.days[date];
 }
 for(const r of list(incoming)){
  const gone=dest.removed[r.date]??-1;if(r.modifiedAt<=gone)continue;
  const old=get(out,r.date);
  if(!old)dest.days[r.date]=copy(r);
  else{
   // LWW per supplied field; absence on another device is not a deletion.
   for(const f of fields){
    const stamp=r.clock[f];
    if(stamp==null||stamp<=gone||stamp<=(old.clock[f]??-1))continue;
    if(r[f]==null)delete old[f];else old[f]=r[f];
    old.clock[f]=stamp;
   }
   old.modifiedAt=Math.max(r.modifiedAt,old.modifiedAt);
  }
  if(dest.undo?.date===r.date)delete dest.undo;
 }
 for(const p of phases(incoming)){
  const i=dest.phases.findIndex(x=>x.id===p.id);
  if(i<0)dest.phases.push(copy(p));else if(dest.phases[i].modifiedAt<p.modifiedAt)dest.phases[i]=copy(p);
 }
}
function major(state,from,to){
 const rows=R.unique(state,state.sessions,to).filter(s=>s.date>=from);
 const summary=groups().summarize(state,rows,{mode:'whole'});
 const pins=R.focus(state);
 return summary.items.map(x=>({exercise:x.exercise,rows:x.rows.slice().sort((a,b)=>b.points.length-a.points.length),sessions:new Set(x.rows.flatMap(v=>v.points.map(p=>p.sessionId))).size}))
 .sort((a,b)=>(pins.includes(b.exercise.id)?1:0)-(pins.includes(a.exercise.id)?1:0)||b.sessions-a.sessions)
 .slice(0,Math.max(3,pins.length));
}
function movementLines(state,from,to){
 const g=groups();
 return major(state,from,to).map(x=>{
  const row=x.rows[0],last=row.points.at(-1);
  return x.exercise.name+' · '+g.method(row)+' · '+x.sessions+' 次训练 · '+row.first.date+' '+g.setText(row,row.first)+(row.points.length>1?' → '+last.date+' '+g.setText(row,last):' · 待比较');
 });
}
function pretty(x,k){return x==null?'未记录':R.num(x)+' '+info[k][1];}
function difference(x,k){
 return x==null?'记录不足':x===0?'持平':(x>0?'上升 ':'下降 ')+R.num(Math.abs(x))+(k==='fat'?' 个百分点':' '+info[k][1]);
}
function markdown(state,from,to,{bodyNotes=false,today=M().day()}={}){
 const end=to<today?to:today,rows=list(state,from,end),lines=['','## 减脂记录','', (from||'全部')+' 至 '+end+' · '+rows.length+' 个记录日'];
 for(const k of metrics){
  const x=stats(state,k,end,from);
  lines.push('- '+info[k][0]+' · '+pretty(x.latest?.value,k)+(x.latest?'（'+x.latest.date+'）':'')+' · 区间'+difference(x.delta,k));
  if(k==='weight'){const x=stats(state,k,end);lines.push('- 7 日均重 '+(x.mean==null?'记录不足':pretty(x.mean,k))+'（'+x.count+'/7） · 前 7 日 '+(x.previous==null?'记录不足':pretty(x.previous,k))+'（'+x.priorCount+'/7） · '+difference(x.change,k)+(x.rate==null?'':' ('+R.num(x.rate)+'%)'));}
 }
 const escape=v=>String(v).replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ');
 const header=['日期',...Object.keys(info).map(k=>info[k][0]),'体脂来源',...(bodyNotes?['备注']:[])];
 lines.push('','| '+header.join(' | ')+' |','|'+header.map(()=> '---').join('|')+'|');
 for(const r of rows)lines.push('| '+[r.date,...Object.keys(info).map(k=>pretty(r[k],k)),escape(r.source||'未记录'),...(bodyNotes?[escape(r.note||'未记录')]:[])].join(' | ')+' |');
 for(const p of phases(state).filter(p=>p.start<=end&&cutoff(p,end)>=from)){
  const until=cutoff(p,end);
  lines.push('','### 阶段 '+p.start+' 至 '+until+(p.archived?'（归档）':''));
  for(const [k,x] of Object.entries(progress(state,p,end)))lines.push('- '+info[k][0]+' '+(x.base==null?'待确认起点':pretty(x.base,k))+' → '+pretty(x.target,k)+' · '+(k==='weight'?'7 日均重 '+x.count+'/7':'实测 '+(x.latest?.date||''))+' '+pretty(x.current,k)+' · '+(x.percent==null?'记录不足':R.num(x.percent)+'%'));
  lines.push('','阶段主要动作',...movementLines(state,from>p.start?from:p.start,until).map(x=>'- '+x));
 }
 lines.push('','### 区间主要动作',...movementLines(state,from,end).map(x=>'- '+x));
 return lines.join('\n')+'\n';
}
const api={info,metrics,fields,get,list,save,remove,undo,series,chartSeries,stats,phase,phases,progress,cutoff,merge,validate,major,movementLines,pretty,difference,markdown};
if(node)module.exports=api;else global.MeowMeasures=api;
})(typeof window!=='undefined'?window:globalThis);
