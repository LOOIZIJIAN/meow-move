// Run with PLAYWRIGHT_CORE pointing to a Chromium-compatible Playwright installation.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const {pathToFileURL}=require('node:url'),{resolve}=require('node:path');
const fs=require('node:fs'),assert=require('node:assert/strict');
const M=require('../app/src/main/assets/model.js'),G=require('../app/src/main/assets/goals.js');
async function scenario(browser,width,height,dark){
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale:'zh-CN',
  timezoneId:'Asia/Kuala_Lumpur',colorScheme:dark?'dark':'light',reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 page.setDefaultTimeout(4000);
 const at=s=>page.locator(s).first(),tap=s=>at(s).tap(),act=a=>tap('[data-action='+a+']'),fill=(s,t)=>at(s).fill(String(t));
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('meow-move')));
 const shot=async name=>{
  await page.waitForTimeout(100);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth);
  if(process.env.PROGRESS_SHOTS)await page.screenshot({path:process.env.PROGRESS_SHOTS+'/'+name+'-'+width+'.png'});
  assert.deepEqual(errors,[],name);
  assert.ok(overflow<=width,name+' overflow '+overflow);
 };
 const pick=async (id,text)=>{
  await tap('#'+id+' + .mf-picker-trigger');
  await page.locator('.mf-picker-option').filter({hasText:text}).first().tap();
 };
 try{
  await page.goto(pathToFileURL(resolve(__dirname,'../app/src/main/assets/index.html')).href);
  await page.evaluate(()=>document.fonts.ready);
  {
   await tap('[data-route=profile]');await tap('[data-pref-group=palette] summary');
   await tap('[data-scheme-choice=system]');await tap('[data-route=home]');
  }
  assert.equal(await at('body').getAttribute('data-scheme'),dark?'dark':'light');
  await shot('home');
  await tap('[data-body-open]');await shot('empty');
  await tap('[data-route=home]');await tap('[data-body-log]');
  const today=await at('#measure-date').inputValue(),date=n=>G.dateAt(today,n);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'measure-weight');
  await fill('#measure-weight','97');await tap('[data-unit-switch=weight]');
  assert.ok(Math.abs(Number(await at('#measure-weight').inputValue())-213.85)<.1);
  await tap('[data-unit-switch=weight]');await fill('#measure-weight','97');await shot('entry');
  await page.evaluate(()=>{window.workingStore=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('quota')}});
  await tap('[data-body-save]');assert.equal(await at('#measure-weight').inputValue(),'97');
  assert.match(await at('#dialog-error').innerText(),/保存失败/);
  await page.evaluate(()=>{Storage.prototype.setItem=window.workingStore});
  await tap('[data-body-save]');
  for(const [offset,weight] of [[-2,98],[-4,99],[-8,99],[-10,100],[-12,101]]){
   await tap('.dash-title [data-body-log]');await fill('#measure-date',date(offset));
   await fill('#measure-weight',weight);await tap('[data-body-save]');
  }
  assert.equal(M.Measures.list(await state()).length,6);
  await tap('[data-phase-new]');await fill('#phase-start',date(-12));
  await tap('[data-use-start=weight]');await fill('#phase-target-weight',90);
  await shot('phase-form');await tap('[data-phase-save]');
  assert.match(await at('.measure-phase').innerText(),/27.27%/);
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForTimeout(2550);
  await shot('body');
  await at('[data-measure-point="'+today+'"]').evaluate(dot=>dot.dispatchEvent(new MouseEvent('click',{bubbles:true})));
  assert.equal(await at('#measure-date').inputValue(),today);await act('closeModal');
  await tap('[data-phase-edit]');await act('closeModal');
  await tap('[data-body-period="7"]');await tap('[data-body-period="30"]');
  await tap('.measure-main [data-body-log]');await fill('#measure-waist','95');
  await tap('.measure-form summary');await fill('#measure-steps','0');await fill('#measure-note','private-check');
  await tap('[data-body-save]');assert.equal(M.Measures.get(await state(),today).steps,0);
  await tap('.measure-main [data-body-log]');await tap('[data-body-delete]');await tap('[data-body-remove]');
  assert.equal(M.Measures.list(await state()).length,5);
  await tap('[data-body-undo]');assert.equal(M.Measures.get(await state(),today).waist,95);
  await page.reload();await tap('[data-body-open]');await shot('restore');
  const download=async()=>{
   const ready=page.waitForEvent('download');await act('exportSave');
   return fs.readFileSync(await (await ready).path(),'utf8');
  };
  await act('export');assert.equal(await at('[data-export-option=body]').isChecked(),false);
  await tap('[data-export-option=body]');await shot('export');
  const body=await download();assert.match(body,/## 减脂记录/);assert.doesNotMatch(body,/private-check/);
  await act('export');assert.doesNotMatch(await download(),/## 减脂记录|private-check/);
  // Create a goal, then log a set with the wrong basis and resolve it explicitly.
  await tap('[data-route=goal]');await act('newGoal');
  await fill('#goal-weight',85);await fill('#goal-reps',2);
  await pick('goal-kind','总重量');await shot('goal-form');await act('saveGoal');
  await tap('[data-route=home]');await act('start');
  await page.getByRole('dialog').getByRole('button',{name:'杠铃卧推',exact:true}).tap();await act('libraryAdd');
  await tap('[data-kind-select] + .mf-picker-trigger');
  await page.locator('.mf-picker-option').filter({hasText:'原记录'}).first().tap();
  for(const key of '85')await tap('[data-key="'+key+'"]');
  await tap('[data-pad-field=reps]');await tap('[data-key="2"]');
  await act('setNote');await tap('.standards summary');await pick('set-rom','部分行程');
  await fill('#set-failed',1);await shot('standards');await at('[data-modal=setNote] .mf-primary').tap();
  await act('complete');await act('finish');await act('confirmFinish');
  const first=(await state()).sessions.at(-1).exercises[0].sets[0];
  assert.equal(first.rom,'partial');assert.equal(first.failed,1);assert.equal(first.reps,2);
  await tap('[data-route=goal]');await tap('[data-goal-detail]');await shot('goal');
  await tap('[data-review-load]');await shot('correction');await tap('[data-load-confirm]');
  const status=async()=>{const s=await state();return G.evaluate(s,s.goals[0],today).decision};
  assert.equal(await status(),'achieved');await tap('[data-review-undo]');assert.equal(await status(),'review');
  await tap('[data-review-load]');await tap('[data-load-confirm]');
  await tap('[data-action=editGoal]');await tap('#goal-full');await act('saveGoal');
  assert.equal(await status(),'active');
  await tap('[data-review-undo]');assert.equal(await status(),'active');
  await tap('[data-route=trend]');await tap('[data-metric=combined]');await at('.review-details').scrollIntoViewIfNeeded();
  await shot('comparison');
  await tap('[data-scope=whole]');await tap('[data-review-focus]');await tap('[data-focus-save]');
  await tap('[data-group-help]');await tap('[data-group-help]');
  await page.evaluate(()=>window.scrollTo(0,0));await shot('groups');
  await tap('[data-scope=body]');await tap('[data-phase-end]');await tap('[data-phase-archive]');
  assert.equal((await state()).measures.phases[0].archived,true);
  await tap('[data-route=goal]');await tap('[data-goal-detail]');await act('editGoal');
  await pick('goal-kind','自重');await fill('#goal-reps',8);await act('saveGoal');
  assert.equal((await state()).goals[0].kind,'body');await shot('body-goal');
  console.log(width,height,dark?'dark':'light','progress flows passed');
 }catch(e){
  console.error((await page.locator('body').innerText()).slice(-490));
  if(process.env.PROGRESS_SHOTS)await page.screenshot({path:process.env.PROGRESS_SHOTS+'/error.png'});
  throw e;
 }finally{await page.close()}
}
(async()=>{const browser=await chromium.launch();try{
 await scenario(browser,390,844,false);
 await scenario(browser,320,680,true);
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
