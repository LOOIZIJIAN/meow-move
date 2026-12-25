(function(global){
'use strict';
const node=typeof module!=='undefined'&&module.exports;
const M=node?require('./model.js'):global.MeowModel;
const G=node?require('./groups.js'):global.MeowGroups;
const L=node?require('./load.js'):global.MeowLoad;

// Every scope uses the same date bounds, group definitions and scorer as Trends.
function reports(state,from,to,options){
  const today=options.today||M.day(),related=options.related!==false;
  const sessions=state.sessions.filter(s=>s.date>=from&&s.date<=to&&s.date<=today&&s.exercises.length);
  if(!sessions.length)return [];
  const scopes=[
    {name:'全身',mode:'whole'},
    ...M.SPLITS.three.map((p,split)=>({name:p.name,mode:'ppl',split})),
    ...M.MUSCLES.map(muscle=>({name:muscle,mode:'muscle',muscle,related}))
  ];
  return scopes.map(scope=>({scope,report:G.summarize(state,sessions,scope)})).filter(x=>x.report.days.length);
}
const change=n=>n==null?'待比较':G.pct(n);
const cell=v=>String(v).replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ');
function markdown(state,from,to,options){
  const all=reports(state,from,to,options);
  if(!all.length){
    const empty=G.summarize(state,state.sessions.filter(s=>s.date>=from&&s.date<=to&&s.date<=(options.today||M.day())),{mode:'whole'});
    return empty.excluded?'## 整体进步 · 暂无有效组\n\n排除原因 · '+M.Records.excludedText(empty.reasons)+'\n':'';
  }
  const lines=['','## 整体进步 · 全身、推拉腿与肌群','',
    '仅统计所选日期内截至今天的正式组和旧版普通组。推、拉、腿按主练归类，核心计入全身和对应肌群。'+
    (options.related===false?'肌群只看主练。':'肌群含协同动作，各肌群之间会有重叠，请勿相加。')+'全身每组只计一次。',
    ...G.explanation,
    '整体表现综合达标重量、次数和估算记录的变化，无法据此推断肌肉增长或最大力量变化。复算以每个范围的末次有效训练为截止点。少于 3 个可比动作时结果易受单个动作影响。',
    '容量合计记录重量 × 次数，单边不翻倍，额外负重仅算外加重量。自重和辅助不计容量。','',
    '| 范围 | 表现变化 | 可比 / 全部动作 | 训练次数 | 组数 | 总次数 | 容量 (kg·次) | 进步 / 持平 / 回落 / 待比较 | 末次训练往前 30 天更新的可比动作 |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|'];
  for(const {scope,report:r} of all){
    const c=r.counts;
    lines.push(`| ${scope.name} | ${change(r.change)} | ${r.compared} / ${r.items.length} | ${r.days.length} | ${r.sets} | ${r.reps} | ${r.volume??'—'} | ${c.improved} / ${c.flat} / ${c.declined} / ${c.pending} | ${r.recent} |`);
  }
  const whole=all[0].report;
  lines.push('',`训练日 ${whole.trainingDays} 天 · ${whole.excluded} 组排除 · ${M.Records.excludedText(whole.reasons)}`);
  lines.push('','### 动作对比','');
  for(const item of all[0].report.items){
    const e=item.exercise;
    const groups=all.slice(1).filter(x=>G.includes(state,e,x.scope)).map(x=>x.scope.name);
    lines.push(`- ${cell(e.name)}（主练 ${e.muscle} · ${groups.join(' / ')}） · ${change(item.change)}`);
    for(const r of item.rows){
      const a=r.first,b=r.points.at(-1);
      const desc=p=>p.date+(options.sets===false?'':' '+G.setText(r,p));
      const basis=desc(a)+(r.points.length>1?' → '+desc(b):'');
      if(r.flagged.length)lines.push('  - 自重备注含辅助信息，请核对 '+r.flagged.join('、')+' 的重量方式。');
      lines.push(`  - ${L.name(r.kind)}${r.variant?' · '+cell(r.variant):''} · ${G.method(r)} · ${cell(M.Records.standard(r))} · ${r.points.length} 次训练 · ${basis} · ${change(r.change)}`);
      if(options.sets!==false){
        const scoped=state.sessions.filter(s=>s.date>=from&&s.date<=to&&s.date<=(options.today||M.day()));
        for(const line of M.Records.reportLines(state,scoped,e.id,r))lines.push('    - '+cell(line));
      }
      if(options.sets!==false&&b.priorLoad)lines.push('    - '+G.priorText(b));
    }
  }
  return lines.join('\n')+'\n';
}

function appendCsv(rows,state,from,to,options){
  const all=reports(state,from,to,options);
  if(!all.length)return;
  const header=rows[0];
  if(!header.includes('记录类型')){
    header.push('记录类型');
    for(let i=1;i<rows.length;i++)rows[i].push('力量');
  }
  const fields=['进步范围','肌群口径','表现变化(%)','可比动作数','总动作数','训练次数','统计组数','统计次数','容量(kg·次)','进步动作数','持平动作数','回落动作数','待比较动作数','比较方法','首次日期','首次表现','最近日期','最近表现','动作平均变化(%)','计入范围','近30天更新动作数','表现汇总方法','有效复练次数','全身汇总权重','需要核对','上次同重日期','上次同重最多次数','同重次数变化','标准与器械','排除原因','训练日'];
  header.push(...fields);
  for(let i=1;i<rows.length;i++)rows[i].push(...Array(fields.length).fill(''));
  const columns=new Map(header.map((field,i)=>[field,i]));
  const numeric=n=>n==null?'':Number(n.toFixed(1));
  function add(type,scope,values){
    const row=Array(header.length).fill('');
    row[columns.get('记录类型')]=type;
    row[columns.get('进步范围')]=scope;
    row[columns.get('肌群口径')]=options.related===false?'仅主练':'含协同';
    for(const [key,v] of Object.entries(values))row[columns.get(key)]=v??'';
    rows.push(row);
  }
  for(const {scope,report:r} of all){
    const c=r.counts;
    add('整体进步',scope.name,{
      '表现变化(%)':r.change,可比动作数:r.compared,总动作数:r.items.length,训练次数:r.days.length,训练日:r.trainingDays,排除原因:M.Records.excludedText(r.reasons),
      统计组数:r.sets,统计次数:r.reps,'容量(kg·次)':r.volume,进步动作数:c.improved,持平动作数:c.flat,
      回落动作数:c.declined,待比较动作数:c.pending,'近30天更新动作数':r.recent,表现汇总方法:'频率与新近程度加权中位数',首次日期:r.days[0].date,最近日期:r.days.at(-1).date
    });
    const bySession=new Map(G.curve(r,'change').map(p=>[p.sessionId,p.value]));
    for(const d of r.days){
      add('进步趋势',scope.name,{
        日期:d.date,'表现变化(%)':bySession.get(d.sessionId),可比动作数:d.compared,
        统计组数:d.sets,统计次数:d.reps,'容量(kg·次)':d.volume
      });
    }
  }
  // One row per grip and load mode, even when it contributes to several groups.
  for(const item of all[0].report.items){
    const e=item.exercise;
    const scopes=all.filter(x=>G.includes(state,e,x.scope)).map(x=>x.scope.name).join(' / ');
    for(const r of item.rows){
      const a=r.first,b=r.points.at(-1);
      add('动作对比','动作',{
        标准与器械:M.Records.standard(r),动作:e.name,肌群:e.muscle,重量方式:L.name(r.kind),握法:r.variant,'表现变化(%)':numeric(r.change),
        训练次数:r.points.length,比较方法:G.method(r),首次日期:a.date,首次表现:G.setText(r,a),
        最近日期:b.date,最近表现:G.setText(r,b),'动作平均变化(%)':numeric(item.change),计入范围:scopes,
        有效复练次数:item.repeats,全身汇总权重:item.count?Number(item.weight.toFixed(5)):'',
        上次同重日期:b.priorLoad?.date,上次同重最多次数:b.priorLoad?.reps,同重次数变化:b.priorLoad?b.reps-b.priorLoad.reps:'',
        需要核对:r.flagged.length?'自重备注含辅助信息 '+r.flagged.join(' / '):''
      });
    }
  }
}
const api={markdown,appendCsv};
if(node)module.exports=api;else global.MeowGroupExport=api;
})(typeof window!=='undefined'?window:globalThis);
