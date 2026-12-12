const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/src/main/assets/model.js');
const J = require('../app/src/main/assets/journal.js');

function fixture() {
  const D = M.blank();
  M.addNote(D, '# 练背 29/2/2024 1930-2000\n高位下拉\n1. 40kg*8\n2. 35kg*10（左侧弱）\n好状态');
  M.addNote(D, '# 晨练 29/2/2024\n自重卷腹\n1. 自重*10');
  M.addNote(D, '# 练胸 1/3/2024\n杠铃卧推\n1. 30kg*5');
  M.addNote(D, '# 练背 8/3/2024\n高位下拉\n1. 40kg*10');
  D.sessions[2].exercises[0].sets[0].feeling = '轻松';
  D.sessions[3].exercises[0].note = '好好控制';
  return D;
}

const escape = s => String(s).replace(/</g, '&lt;').replace(/"/g, '&quot;');
const ctx = (D, u) => ({
  D, u, M, E: escape, I: () => '', tint: () => 't-core', dates: () => '<div id="range"></div>',
  sortedSessions: () => [...D.sessions].reverse()
});
const click = (u, dataset) => J.click({ dataset }, u, () => {});
const action = (u, journal) => click(u, { journal });

test('calendar weeks start on Monday and month navigation works across leap days and years', () => {
  assert.deepEqual(J.calendar('2024-01'), { offset: 0, days: 31 });
  assert.deepEqual(J.calendar('2024-02'), { offset: 3, days: 29 });
  assert.deepEqual(J.calendar('2026-02'), { offset: 6, days: 28 });
  assert.equal(J.shiftMonth('2023-12', 1), '2024-01');
  assert.equal(J.shiftMonth('2024-01', -1), '2023-12');
  assert.equal(J.shiftMonth('2024-03', -1), '2024-02');
});

test('monthly counts distinguish separate sessions on one day and exclude drafts', () => {
  const D = fixture();
  M.begin(D, ['胸'], [D.catalog[0].id]);
  D.active.date = '2024-02-28';
  const month = J.filter(D.sessions, new Map(), { journalMonth: '2024-02' }, M.norm);
  assert.equal(month.length, 2);
  const { counts, sets } = J.summarize(month);
  assert.deepEqual([...counts], [['2024-02-29', 2]]);
  assert.equal(sets, 3);
  const html = J.view(ctx(D, { journalMonth: '2024-02' }));
  assert.match(html, /2月29日，2次训练/);
  assert.match(html, /19:30–20:00 · 30 分钟 · 2 组/);
  assert.equal(html.match(/data-detail=/g).length, 2);
});

test('date, session or exercise muscle and normalized keyword filters intersect', () => {
  const D = fixture(), entries = new Map(D.catalog.map(e => [e.id, e]));
  const find = (journalQuery, opts = {}) => J.filter(D.sessions, entries, { journalList: true, journalQuery, ...opts }, M.norm).map(s => s.date);
  assert.deepEqual(find(' 练背　左侧弱  '), ['2024-02-29']);
  assert.deepEqual(find('好状态 下拉'), ['2024-02-29']);
  assert.deepEqual(find('好好控制'), ['2024-03-08']);
  assert.deepEqual(find('轻松'), ['2024-03-01']);
  assert.deepEqual(find('下拉', { from: '2024-02-29', to: '2024-03-01' }), ['2024-02-29']);
  assert.deepEqual(find('下拉', { journalMuscle: '胸' }), []);
  D.sessions[3].muscles = ['二头'];
  assert.deepEqual(find('下拉', { journalMuscle: '背', from: '2024-03-01' }), ['2024-03-08']);
  assert.deepEqual(find('下拉', { journalMuscle: '二头' }), ['2024-03-08']);
});

test('opening a day from home clears stale search and keeps range filtering specific to list mode', () => {
  const D = fixture(), u = { journalList: true, journalQuery: '上次', journalMuscle: '腿', from: '2024-03-01' };
  J.open(u, '2024-02-29');
  const selected = J.view(ctx(D, u));
  assert.equal(selected.match(/data-detail=/g).length, 2);
  assert.match(selected, /data-journal-day="2024-02-29"[^>]*aria-pressed="true"/);
  assert.doesNotMatch(selected, /id="range"/);
  click(u, { journalDay: '2024-02-28' });
  assert.match(J.view(ctx(D, u)), /这一天没有/);
  click(u, { journalDay: '2024-02-28' });
  assert.equal(u.journalDay, '');
  action(u, 'next');
  assert.equal(u.journalMonth, '2024-03');
  action(u, 'list');
  assert.match(J.view(ctx(D, u)), /id="range"/);
  assert.doesNotMatch(J.view(ctx(D, u)), /2024 年 2 月/);
  u.to = '2024-02-29';
  assert.match(J.view(ctx(D, u)), /开始日期不能晚于结束日期/);
  action(u, 'clear');
  assert.equal(u.from + u.to, '');
  action(u, 'month');
  action(u, 'today');
  assert.equal(u.journalDay, M.day());
  J.input({ hasAttribute: k => k === 'data-journal-period', value: '2024-03' }, u, () => {});
  assert.equal(u.journalMonth, '2024-03');
  assert.equal(u.journalDay, '');
  assert.equal(click(u, { detail: 'existing-detail' }), false);
});

test('search keeps the active input in place and escapes restored titles, names and ids', () => {
  const D = fixture(), u = { journalList: true };
  D.sessions[0].title = '<img>';
  D.sessions[0].id = '" onclick="bad()';
  D.catalog[0].name = '<button>';
  const html = J.view(ctx(D, u));
  assert.doesNotMatch(html, /<img>|<button>|" onclick="bad/);
  const results = {}, erase = { hidden: true };
  const root = { querySelector: key => key === '[data-journal-results]' ? results : erase };
  J.input({ hasAttribute: k => k === 'data-journal-query', value: '晨练' }, u, () => assert.fail('full re-render'), root);
  assert.match(results.innerHTML, /晨练/);
  assert.doesNotMatch(results.innerHTML, /杠铃卧推/);
  assert.equal(erase.hidden, false);
});

test('long histories load another page on request while preserving totals and month grouping', () => {
  const D = fixture(), u = { journalList: true };
  const last = D.sessions.at(-1);
  for (let i = 0; i < 31; i++) D.sessions.push({ ...last, id: 'extra-' + i });
  const first = J.view(ctx(D, u));
  assert.equal(first.match(/data-detail=/g).length, 30);
  assert.match(first, /还有 5 次/);
  assert.match(first, /<b>35<\/b>次训练/);
  action(u, 'more');
  const more = J.view(ctx(D, u));
  assert.equal(more.match(/data-detail=/g).length, 35);
  assert.equal(more.match(/2024 年 3 月/g).length, 1);
  assert.doesNotMatch(more, /data-journal="more"/);
});
