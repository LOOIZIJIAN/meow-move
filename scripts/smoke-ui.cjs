// Optional local check. Requires Playwright Core and its matching Chromium browser.
// Set PLAYWRIGHT_CORE to a local module path if playwright-core isn't on Node's module path.
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

const app = pathToFileURL(resolve(__dirname, '../app/src/main/assets/index.html')).href;

async function workout(browser, width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: true, hasTouch: true,
    locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur', reducedMotion: 'reduce'
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(4000);
  const find = selector => page.locator(selector);
  const tap = selector => find(selector).tap();
  const action = name => tap(`[data-action="${name}"]`);
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('meow-move')) || window.MeowSeed);
  async function check(screen) {
    assert.deepEqual(errors, [], screen);
    const actual = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(actual <= width, `${screen} overflows: ${actual}px on a ${width}px viewport`);
  }

  await page.goto(app);
  await page.evaluate(() => document.fonts.ready);
  await check('Home');
  assert.equal(await find('body').getAttribute('data-scheme'), 'dark');
  assert.equal(await find('.dash-wordmark').innerText(),'Setlog');
  assert.equal(await find('.activity-grid i').count(),84);
  assert.equal(await find('[data-journal-date]').count(), 7);
  await tap('[data-journal-date][aria-current=date]');
  assert.equal(await find('[data-journal-day][aria-current=date][aria-pressed=true]').count(), 1);
  await check('Calendar');
  await find('header [data-action=home]').tap();

  // Start with an empty log. A running stopwatch must survive a WebView reload.
  const aero = key => find(`[data-aero="${key}"]`);
  const cardio = key => tap(`[data-cardio-action="${key}"]`);
  await tap('[data-cardio-open=new]');
  await cardio('save');
  assert.match(await find('#dialog-error').innerText(), /有氧时长/);
  await tap('[data-cardio-type=bike]');
  await aero('km').fill('12.5');
  await cardio('toggle');
  await page.reload();
  await tap('[data-cardio-open=new]');
  assert.equal(await aero('km').inputValue(), '12.5');
  assert.equal((await state()).cardioTimer.type, 'bike');
  await cardio('toggle');
  assert.equal((await state()).cardioTimer.startedAt, null);
  await cardio('cancel');
  await cardio('confirmCancel');
  await tap('[data-cardio-preset="30"]');
  await aero('bpm').fill('138');
  await aero('note').fill('沿河骑行');
  assert.match(await find('[data-cardio-rate]').innerText(), /25.0 km/);
  await check('Cardio entry');
  await cardio('save');
  assert.equal((await state()).sessions[0].cardio[0].seconds, 1800);
  assert.equal((await state()).sessions[0].exercises.length, 0);
  assert.equal((await state()).cardioTimer, undefined);
  await tap('[data-cardio-edit]');
  await aero('sec').fill('42');
  await cardio('save');
  assert.equal((await state()).sessions[0].cardio[0].seconds, 1842);
  await tap('[data-mx=editSession]');
  await find('#mx-title').fill('晚间有氧');
  await tap('[data-mx=saveSession]');
  assert.equal((await state()).sessions[0].title, '晚间有氧');
  await tap('[data-route=trend]');
  assert.match(await find('.aero-trend').innerText(), /12.5 km/);
  assert.equal(await find('.trend-chart').count(), 0);
  await check('Cardio trends');
  await action('history');
  await tap('[data-journal=toggle]');
  await tap('[data-journal-muscle=有氧]');
  await find('[data-journal-query]').fill('沿河');
  await tap('[data-detail]');
  await tap('[data-mx=editSession]');
  await tap('[data-mx=deleteSessionAsk]');
  await tap('[data-mx=deleteSession]');
  assert.equal((await state()).sessions.length, 0);
  await find('header [data-action=home]').tap();

  await action('weeklyGoal');
  await tap('[data-weekly="4"]');
  assert.equal((await state()).preferences.weeklyGoal, 4);
  await action('start');
  await check('Library');
  assert.equal((await state()).active, null);
  const exercises = ['杠铃卧推', '哑铃卧推'];
  for (const name of exercises) {
    await page.getByRole('dialog').getByRole('button', { name, exact: true }).tap();
  }
  assert.equal(await find('[data-library-pick][aria-pressed=true]').count(), 2);
  assert.equal((await state()).active, null);
  await action('libraryAdd');
  const { catalog, active } = await state();
  assert.deepEqual(active.exercises.map(e => catalog.find(c => c.id === e.exerciseId).name), exercises);
  await check('Session');

  await tap('[data-step="weight:2.5"]');
  await tap('[data-step="weight:2.5"]');
  const stepped = (await state()).active.draft;
  assert.equal(Number(stepped.weight), 5);
  assert.equal(stepped.reps, '');
  for (const key of '52.5') await tap(`[data-key="${key}"]`);
  await tap('[data-pad-field=reps]');
  for (const key of '10') await tap(`[data-key="${key}"]`);
  const before = await state();
  await action('complete');
  const saved = await state();
  const [set] = saved.active.exercises[0].sets;
  assert.deepEqual([set.weight, set.reps, saved.restTimer.status], [52.5, 10, 'running']);
  await check('Saved set');
  await action('undoSet');
  const undone = await state();
  assert.deepEqual(undone.active, before.active);
  assert.equal(undone.restTimer.status, before.restTimer.status);

  await action('complete');
  const timerBefore = (await state()).restTimer;
  await tap('[data-cardio-open=active]');
  await tap('[data-cardio-type=incline]');
  await tap('[data-cardio-preset="20"]');
  await cardio('save');
  assert.deepEqual((await state()).restTimer, timerBefore);
  await page.reload();
  assert.equal((await state()).active.cardio[0].type, 'incline');
  await check('Mixed workout');
  await find('[data-action=finish]').first().tap();
  await find('#finish-note').fill('动作很稳');
  await action('confirmFinish');
  const finished = await state();
  assert.equal(finished.active, null);
  assert.equal(finished.sessions.length, 1);
  assert.equal(finished.sessions[0].exercises.length, 1);
  assert.equal(finished.sessions[0].exercises[0].sets.length, 1);
  assert.equal(finished.sessions[0].cardio.length, 1);
  assert.equal(finished.sessions[0].cardio[0].seconds, 1200);
  await tap('[data-cardio-open=history]');
  await tap('[data-cardio-preset="10"]');
  await cardio('save');
  assert.equal((await state()).sessions[0].cardio.length, 2);
  await find('[data-cardio-edit]').last().tap();
  await cardio('delete');
  await cardio('confirmDelete');
  assert.equal((await state()).sessions[0].cardio.length, 1);
  assert.match(await find('.rc-card').innerText(), /训练已保存/);
  await check('Recap');
  await action('recapTemplate');
  assert.equal(await find('[data-tfield=sets]').inputValue(), '1');
  assert.equal(await find('[data-tfield=minReps]').inputValue(), '10');
  assert.equal((await state()).templates.length, 0);
  await check('Template draft');

  await page.reload();
  const savedSessions = (await state()).sessions;
  for (const theme of ['light', 'system', 'dark']) {
    await tap('[data-route=profile]');
    const palette = '[data-pref-group=palette]';
    await tap(palette + ' summary');
    const option = `[data-scheme-choice=${theme}]`;
    await tap(option);
    assert.equal(await find(option).getAttribute('aria-pressed'), 'true');
    assert.equal(await find(palette).evaluate(group => group.open), true);
    await check('Theme selector · ' + theme);
    await page.reload();
    assert.equal(await find('body').getAttribute('data-scheme'),theme==='system'?'light':theme);
    assert.equal(await find('.dash-wordmark').innerText(),'Setlog');
    assert.deepEqual((await state()).sessions, savedSessions);
    assert.equal((await state()).preferences.weeklyGoal, 4);
    await check('Home · ' + theme);
  }
  await action('history');
  await tap('[data-journal=list]');
  const query = find('[data-journal-query]');
  for (const [text, count] of [['哑铃卧推', 0], ['杠铃卧推', 1], ['动作很稳', 1]]) {
    await query.fill(text);
    assert.equal(await find('[data-detail]').count(), count, text);
  }
  await tap('[data-detail]');
  assert.match(await find('.mf-detail').innerText(), /52\.5/);
  await action('detailBack');
  assert.equal(await query.inputValue(), '动作很稳');
  await check('History');

  await tap('[data-route=trend]');
  await tap('[data-period="30"]');
  await tap('[data-metric=combined]');
  assert.equal(await find('.trend-reading strong').innerText(), '70');
  assert.match(await find('.trend-basis').innerText(), /52\.5 kg × 10 次/);
  await tap('[data-trend-help]');
  assert.match(await find('.trend-method').innerText(), /52\.5 × 36 ÷ \(37 − 10\) ≈ 70 kg/);
  await check('Estimated one-rep max');
  await tap('[data-trend-help]');
  await tap('[data-trend-method=volume]');
  assert.equal(await find('.trend-reading strong').innerText(), '525');
  await tap('[data-trend-method=e1rm]');
  await tap('[data-progress-detail]');
  await action('detailBack');
  assert.equal(await find('[data-period="30"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await find('[data-metric=combined]').getAttribute('aria-pressed'), 'true');
  await tap('[data-metric=reps]');
  assert.equal(await find('.trend-reading strong').innerText(), '10');
  await tap('[data-metric=weight]');
  assert.equal(await find('.trend-reading strong').innerText(), '52.5');
  await check('Trend');
  await tap('[data-group-pick="胸"]');
  assert.equal(await find('[data-scope=muscle]').getAttribute('aria-pressed'), 'true');
  assert.match(await find('.group-empty').innerText(), /练满两次/);
  await tap('[data-group-help]');
  assert.match(await find('.group-guide').innerText(), /辅助减少/);
  await tap('[data-group-help]');
  await tap('[data-group-metric=volume]');
  assert.equal(await find('.trend-reading strong').innerText(), '525');
  await tap('.group-muscle .mf-picker-trigger');
  await find('.mf-picker-option').filter({hasText:'肩'}).tap();
  assert.match(await find('.group-moves').innerText(), /协同/);
  await tap('[data-group-related]');
  assert.equal(await find('.group-moves').count(), 0);
  await tap('[data-group-related]');
  await tap('.group-moves [data-exercise-settings]');
  await tap('.group-settings summary');
  assert.equal(await find('[data-mx-secondary="胸"]').isDisabled(), true);
  await tap('[data-mx-secondary="核心"]');
  await action('saveExerciseSettings');
  const benchId = catalog.find(e => e.name === exercises[0]).id;
  assert.deepEqual((await state()).exerciseSettings[benchId].secondaryMuscles, ['肩','三头','核心']);
  await tap('[data-scope=ppl]');
  await tap('[data-group-split="1"]');
  assert.equal(await find('.group-moves').count(), 0);
  await tap('[data-group-split="2"]');
  await tap('[data-group-split="0"]');
  await tap('[data-group-metric=sets]');
  assert.equal(await find('.trend-reading strong').innerText(), '1');
  await tap('[data-scope=whole]');
  await tap('[data-group-metric=reps]');
  assert.equal(await find('.trend-reading strong').innerText(), '10');
  await find('.group-chart [data-progress-detail]').tap();
  await action('detailBack');
  assert.equal(await find('[data-scope=whole]').getAttribute('aria-pressed'), 'true');
  await tap('.group-export');
  const selectedDate=await find('[role=dialog] [data-date=from]').inputValue();
  assert.ok(selectedDate);
  await action('exportAll');
  assert.equal(await find('[role=dialog] [data-date=from]').inputValue(), '');
  await action('closeModal');
  await tap('.group-export');
  assert.equal(await find('[role=dialog] [data-date=from]').inputValue(), selectedDate);
  const reportDownload = page.waitForEvent('download', {timeout:4000});
  await action('exportSave');
  const md = require('node:fs').readFileSync(await (await reportDownload).path(),'utf8');
  assert.match(md, /整体进步 · 全身、推拉腿与肌群/);
  assert.match(md, /杠铃卧推（主练 胸/);
  assert.match(md, /有氧/);
  await tap('[data-group-open]');
  assert.equal(await find('[data-metric=combined]').getAttribute('aria-pressed'), 'true');
  await check('Group progress');
  await tap('[data-route=profile]');
  await action('export');
  assert.ok(await find('[data-export-option=groups]').isChecked());
  await tap('[data-export-option=groups]');
  assert.equal(await find('[data-export-related]').count(), 0);
  await tap('[data-export-option=groups]');
  await tap('[data-picker-trigger=export-format]');
  await find('.mf-picker-option').filter({hasText:'CSV'}).tap();
  assert.equal(await find('[data-export-option=sets]').count(), 0);
  await check('Group export');
  const downloading = page.waitForEvent('download', {timeout:4000});
  await action('exportSave');
  const csv = require('node:fs').readFileSync(await (await downloading).path(),'utf8');
  assert.match(csv, /整体进步".*"全身/);
  assert.match(csv, /进步趋势".*"核心/);
  assert.match(csv, /动作对比".*"动作/);


  await tap('[data-route=home]');
  await action('library');
  await find('[data-search]').fill('杠铃深蹲');
  await tap('.mf-ex-tile');
  await find('[role=dialog] [data-action=newExercise]').tap();
  await find('#new-name').fill('测试新动作');
  await page.evaluate(() => window.nativeEvent({ type: 'plan', fresh: false,
    text: JSON.stringify({ items: [{ exercise: '杠铃卧推', sets: 4, reps: 10, rest: 90 }] })
  }));
  assert.equal(await find('#new-name').inputValue(), '测试新动作');
  await action('closeModal');
  assert.equal(await find('.picked-items button').count(), 1);
  await action('libraryAdd');
  assert.deepEqual((await state()).active.muscles, ['腿']);
  await find('[data-action=abandon]').first().tap();
  await action('confirmAbandon');

  await tap('[data-route=templates]');
  await tap('[data-template-preset=three]');
  await find('[data-template-start]').first().tap();
  const template = (await state()).active.exercises[0].plan;
  assert.ok(template.enabled);
  await tap('.mx-hero [data-exercise-settings]');
  await tap('#settings-favorite');
  await action('saveExerciseSettings');
  const edited = await state();
  assert.deepEqual(edited.active.exercises[0].plan, template);
  assert.ok(edited.exerciseSettings[edited.active.currentExerciseId].favorite);
  await check('Template workout');
  await page.reload();
  await find('[data-action=finish]').first().waitFor();
  assert.deepEqual((await state()).active.exercises[0].plan, template);
  await check('Resume');
  await find('[data-action=abandon]').first().tap();
  await action('confirmAbandon');

  // Correct a legacy bodyweight workout and verify the next session's defaults.
  await action('library');
  await find('[data-search]').fill('双杠臂屈伸');
  await find('[data-library-pick]').first().tap();
  await action('libraryAdd');
  await tap('[data-key="8"]');
  await action('complete');
  await action('complete');
  await find('[data-action=finish]').first().tap();
  await action('confirmFinish');
  await tap('[data-edit-index="0"]');
  await tap('#edit-kind + button');
  await tap('[data-picker-value=assisted]');
  await find('#edit-weight').fill('22.5');
  assert.equal(await find('#edit-peers').isChecked(), false);
  await tap('#edit-peers');
  await check('Assistance correction');
  await action('saveEdit');
  const corrected = (await state()).sessions.at(-1).exercises[0].sets;
  assert.deepEqual(corrected.map(s => [s.kind, s.weight, s.reps]),
    [['assisted', 22.5, 8], ['assisted', 22.5, 8]]);
  await tap('[data-route=trend]');
  const dipId = (await state()).catalog.find(e => e.name === '双杠臂屈伸').id;
  await tap('[data-trend-exercise] + button');
  await tap(`[data-picker-value="${dipId}"]`);
  await tap('[data-metric=combined]');
  assert.equal(await find('[data-trend-target]').inputValue(), '8');
  assert.equal(await find('.trend-reading strong').innerText(), '22.5');
  assert.equal(await find('[data-trend-method=e1rm]').count(), 0);
  await tap('[data-trend-target] + button');
  await tap('[data-picker-value="6"]');
  await check('Assisted minimum reps');
  await tap('[data-progress-detail]');
  await action('recapRepeat');
  assert.equal((await state()).active.draft.kind, 'assisted');
  await tap('[data-kind=weighted]');
  assert.equal((await state()).active.draft.weight, '');
  await tap('[data-kind=assisted]');
  assert.equal(Number((await state()).active.draft.weight), 22.5);
  await check('Assisted dips');
  await context.close();
  console.log(`UI smoke passed at ${width}×${height}`);
}

(async () => {
  const browser = await chromium.launch();
  try {
    await workout(browser, 390, 844);
    await workout(browser, 320, 680);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
