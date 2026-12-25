(function(global){
'use strict';
// All user-entered kg are positive magnitudes. Never infer body mass from a machine setting.
const options=[
  ['recorded','按原记录重量'],['total','总重量'],['side','单边重量'],
  ['body','自重'],['assisted','器械辅助'],['weighted','额外负重']
];
const kinds=options.map(([kind])=>kind);
const short=options.map(([kind],i)=>[kind,['原记录','总重量','单边','自重','辅助','负重'][i]]);
const name=kind=>options.find(([k])=>k===kind)?.[1]||'未注明';
const special=kind=>kind==='assisted'||kind==='weighted';
// Counterweights and added plates alone do not describe the load on a bodyweight movement.
const supportsEstimate=kind=>kind==='recorded'||kind==='total'||kind==='side';
const estimateRepLimit=10;
const prefix=kind=>kind==='assisted'?'辅助 ':kind==='weighted'?'负重 +':'';
const matchesMode=(x,p)=>!p||(!special(x.kind)&&!special(p.kind))||
  (x.kind===p.kind&&(x.variant||'')===(p.variant||''));
const field=kind=>kind==='assisted'?'辅助重量':kind==='weighted'?'额外负重':kind==='side'?'每边重量':'重量';
const metric=kind=>kind==='assisted'?'最少辅助':kind==='weighted'?'最大额外负重':'最高重量';
const help=kind=>kind==='assisted'?'填器械帮你抵消的公斤数，数值越小，辅助越少。':
  kind==='weighted'?'只填额外增加的公斤数，不含体重。':'';
const valid=(kind,w)=>kind==='body'||(w!=null&&String(w).trim()!==''&&Number.isFinite(Number(w))&&
  Number(w)<=5000&&(special(kind)?Number(w)>0:Number(w)>=0));
const better=(kind,a,b)=>b==null||(kind==='assisted'?a<b:a>b);
const best=(kind,a,b)=>better(kind,a,b)?a:b;
const key=(eid,s)=>JSON.stringify([eid,s.kind,s.variant||'',s.equipmentVariant||'',s.rom||'',s.form||'']);

// A smaller counterweight is a new minimum. Repetition records on assisted and
// weighted exercises require a previous set at exactly the same setting.
function update(record,s){
  if(s.kind!=='body')record.weight=best(s.kind,s.weight,record.weight);
  record.reps=Math.max(record.reps||0,s.reps);
  if(special(s.kind)){
    record.byLoad??=new Map();
    record.byLoad.set(s.weight,Math.max(record.byLoad.get(s.weight)||0,s.reps));
  }
  return record;
}
function improvement(record,s){
  if(!record)return null;
  if(s.kind!=='body'&&better(s.kind,s.weight,record.weight))
    return {weight:true,gain:Number(Math.abs(s.weight-record.weight).toFixed(2))};
  const reps=special(s.kind)?record.byLoad?.get(s.weight):record.reps;
  return reps!=null&&s.reps>reps?{weight:false,gain:s.reps-reps}:null;
}
const api={matchesMode,options,kinds,short,name,special,supportsEstimate,estimateRepLimit,prefix,field,metric,help,valid,better,best,key,update,improvement};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else global.MeowLoad=api;
})(typeof window!=='undefined'?window:globalThis);
