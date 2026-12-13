(function (global) {
'use strict';

const pageSize = 30;
const model = typeof module !== 'undefined' && module.exports ? require('./model.js') : global.MeowModel;
const weekdays = '日一二三四五六';
const pad = n => String(n).padStart(2, '0');
const dateAtNoon = iso => new Date(iso + 'T12:00:00');
const monthName = month => month.slice(0, 4) + ' 年 ' + Number(month.slice(5)) + ' 月';

// Calendar arithmetic uses local dates, including when a month crosses a DST boundary.
function shiftMonth(month, offset) {
  const date = dateAtNoon(month + '-01');
  date.setMonth(date.getMonth() + offset);
  const year = date.getFullYear();
  if (year < 0 || year > 9999) return month;
  return String(year).padStart(4, '0') + '-' + pad(date.getMonth() + 1);
}

function calendar(month) {
  const date = dateAtNoon(month + '-01');
  const offset = (date.getDay() + 6) % 7;
  date.setMonth(date.getMonth() + 1, 0);
  return { offset, days: date.getDate() };
}

function matches(session, catalog, muscle, terms, norm) {
  if (muscle === '有氧' && !session.cardio?.length) return false;
  if (muscle && muscle !== '有氧' && !session.muscles.includes(muscle) &&
      !session.exercises.some(e => catalog.get(e.exerciseId)?.muscle === muscle)) return false;
  if (!terms.length) return true;
  const fields = [session.title, session.note, session.date, ...session.muscles];
  for (const x of session.cardio || []) fields.push('有氧', model.Cardio.name(x), x.note);
  for (const e of session.exercises) {
    const item = catalog.get(e.exerciseId);
    fields.push(item?.name, item?.muscle, e.note);
    for (const set of e.sets) fields.push(set.feeling, set.note, set.variant);
  }
  const text = norm(fields.join(' '));
  return terms.every(term => text.includes(term));
}

function filter(sessions, catalog, u, norm) {
  const terms = norm(u.journalQuery || '').split(' ').filter(Boolean);
  return sessions.filter(s => {
    if (u.journalList) {
      if ((u.from && s.date < u.from) || (u.to && s.date > u.to)) return false;
    } else if (!s.date.startsWith(u.journalMonth)) return false;
    return matches(s, catalog, u.journalMuscle, terms, norm);
  });
}

function summarize(sessions) {
  const counts = new Map();
  let sets = 0;
  for (const s of sessions) {
    counts.set(s.date, (counts.get(s.date) || 0) + 1);
    for (const e of s.exercises) sets += e.sets.length;
  }
  return { counts, sets };
}

function monthView(month, selected, today, counts) {
  const { offset, days } = calendar(month);
  const grid = Array.from({ length: days }, (_, i) => {
    const iso = month + '-' + pad(i + 1);
    const count = counts.get(iso) || 0;
    const label = Number(month.slice(5)) + '月' + (i + 1) + '日，' + (count ? count + '次训练' : '无记录');
    return `<button data-journal-day="${iso}" aria-label="${label}" aria-pressed="${selected === iso}"
      ${today === iso ? 'aria-current="date"' : ''} ${count ? 'class="has-log"' : ''}>
      ${i + 1}<span aria-hidden="true">${'<i></i>'.repeat(Math.min(3, count))}</span></button>`;
  }).join('');
  return `<div class="mj-month-head">
    <label class="mj-period">
      <strong>${monthName(month)}</strong><i class="mj-arrow"></i>
      <input type="month" data-journal-period aria-label="选择月份" value="${month}" min="0001-01" max="9999-12">
    </label>
    <button data-journal="today" aria-label="回到今天">今天</button>
    <button data-journal="prev" aria-label="上个月" ${month === '0000-01' ? 'disabled' : ''}><i class="mj-arrow prev"></i></button>
    <button data-journal="next" aria-label="下个月" ${month === '9999-12' ? 'disabled' : ''}><i class="mj-arrow"></i></button>
  </div>
  <div class="mj-month" role="group" aria-label="${monthName(month)}训练日历">
    ${[...'一二三四五六日'].map(day => `<b>${day}</b>`).join('')}
    ${'<span></span>'.repeat(offset)}${grid}
  </div>`;
}

function card({ M, E, tint, catalog }, session) {
  const time = M.timing(session);
  const sets = session.exercises.reduce((total, e) => total + e.sets.length, 0);
  const names = session.exercises.map(e => catalog.get(e.exerciseId)?.name).filter(Boolean);
  const duration = time?.minutes != null ? time.minutes + ' 分钟' : '';
  const hours = time ? time.start + (time.end ? '–' + time.end : ' 开始') : '';
  const cardio = M.Cardio.total(session.cardio || []);
  if (cardio.count) names.unshift(...new Set(session.cardio.map(M.Cardio.name)));
  const meta = [hours, sets && duration, sets && sets + ' 组',
    cardio.count && '有氧 ' + M.Cardio.duration(cardio.seconds),
    !sets && cardio.meters && M.Cardio.distance(cardio.meters)].filter(Boolean).join(' · ');
  return `<button class="mj-row" data-detail="${E(session.id)}">
    <span class="mj-stamp ${tint(session.muscles[0])}">${Number(session.date.slice(8))}
      <span>周${weekdays[dateAtNoon(session.date).getDay()]}</span>
    </span>
    <span class="mj-caption">
      <strong>${E(M.label(session))}</strong>
      <span>${E(names.slice(0, 3).join('、'))}${names.length > 3 ? ' 等 ' + names.length + ' 个' : ''}</span>
      <span>${meta}</span>
    </span>
    <i class="mj-arrow"></i>
  </button>`;
}

function empty({ sessions, u }) {
  const invalid = u.journalList && u.from && u.to && u.from > u.to;
  const filtered = u.journalMuscle || u.journalQuery?.trim() || (u.journalList && (u.from || u.to));
  if (!sessions.length && !invalid) {
    return '<div class="mj-empty">完成训练后，记录会出现在这里。<button data-action="home">去训练</button></div>';
  }
  if (filtered) {
    return `<div class="mj-empty">${invalid ? '开始日期不能晚于结束日期。' : '没有符合条件的训练。'}
      <button data-journal="clear">清空筛选</button></div>`;
  }
  return u.journalDay ?
    '<div class="mj-empty">这一天没有训练记录。</div>' :
    '<div class="mj-empty">这个月没有训练记录。<button data-journal="latest">查看最近一次</button></div>';
}

function results(ctx) {
  const { sessions, catalog, u, M } = ctx;
  const month = u.journalMonth;
  const selected = !u.journalList && u.journalDay;
  const rows = filter(sessions, catalog, u, M.norm);
  const { counts, sets } = summarize(rows);
  const aerobic = M.Cardio.summary(rows);
  const visible = selected ? rows.filter(s => s.date === selected) : rows;
  const limit = u.journalLimit || pageSize;
  const title = selected ? Number(selected.slice(5, 7)) + ' 月 ' + Number(selected.slice(8)) + ' 日' : '本月记录';
  let lastMonth = '';
  const cards = visible.slice(0, limit).map(s => {
    const m = s.date.slice(0, 7);
    const label = u.journalList && m !== lastMonth ? `<h3>${monthName(m)}</h3>` : '';
    lastMonth = m;
    return label + card(ctx, s);
  }).join('');
  return `<section class="mj-overview">
    ${u.journalList ? '' : monthView(month, selected, M.day(), counts)}
    <div class="mj-totals" role="status">
      <span><b>${counts.size}</b>天</span><span><b>${rows.length}</b>次训练</span>${!sets && aerobic.count ? `<span><b>${Math.floor(aerobic.seconds/60)||'&lt;1'}</b>有氧分钟</span>` : `<span><b>${sets}</b>组</span>`}
    </div>
  </section>
  ${u.journalList ? '' : `<div class="mj-section"><h2>${title} <span>· ${visible.length} 次</span></h2>
    ${selected ? '<button data-journal="month">查看整月</button>' : ''}</div>`}
  <div class="mj-rows">${cards || empty(ctx)}</div>
  ${visible.length > limit ? `<button class="mj-more" data-journal="more">加载更多 · 还有 ${visible.length - limit} 次</button>` : ''}`;
}

// Update only the results while typing. Replacing the search field interrupts Chinese IME composition.
let refreshResults;
function view({ D, u, M, E, I, tint, sortedSessions, dates }) {
  u.journalMonth ||= u.journalDay?.slice(0, 7) || M.day().slice(0, 7);
  const sessions = sortedSessions();
  u.journalLatest = sessions[0]?.date;
  const ctx = { sessions, catalog: new Map(D.catalog.map(e => [e.id, e])), u, M, E, tint };
  refreshResults = () => results(ctx);
  const mode = !!u.journalList;
  const query = u.journalQuery || '';
  const filterBy = u.journalMuscle;
  const label = mode ? '搜索动作、标题或备注' : '搜索本月动作、标题或备注';
  return `<section class="mj" aria-label="训练足迹">
    <div class="mj-head"><h1 class="mf-greeting">训练足迹</h1>
      <div class="mj-mode" role="group" aria-label="显示方式">
        <button data-journal="month" aria-pressed="${!mode}">${I('calendar-days', 15)}日历</button>
        <button data-journal="list" aria-pressed="${mode}">${I('list', 15)}全部</button>
      </div>
    </div>
    <div class="mj-tools">
      <div class="mj-search">${I('search', 17)}
        <input type="search" data-journal-query enterkeyhint="search" autocomplete="off" aria-label="${label}" placeholder="${label}" value="${E(query)}">
        <button data-journal="erase" aria-label="清空搜索" ${query ? '' : 'hidden'}>${I('x', 16)}</button>
      </div>
      <button class="mj-filter${filterBy ? ' is-active' : ''}" data-journal="toggle" aria-expanded="${!!u.journalFilters}" aria-controls="mj-muscles">
        ${I('sliders-horizontal', 15)}${E(filterBy || '部位')}
      </button>
    </div>
    <div class="mj-muscles" id="mj-muscles" role="group" aria-label="训练部位" ${u.journalFilters ? '' : 'hidden'}>
      ${['', '有氧', ...M.MUSCLES].map(m => `<button data-journal-muscle="${m}" aria-pressed="${m === (filterBy || '')}">${m || '全部'}</button>`).join('')}
    </div>
    ${mode ? dates() : ''}
    <div data-journal-results>${refreshResults()}</div>
  </section>`;
}

function open(u, isoDay = '') {
  Object.assign(u, {
    journalDay: isoDay, journalMonth: isoDay.slice(0, 7), journalList: false,
    journalQuery: '', journalMuscle: '', journalFilters: false, journalLimit: pageSize
  });
}

function click(b, u, render) {
  const { journal: action, journalDay: day, journalMuscle: muscle } = b.dataset;
  if (day) u.journalDay = u.journalDay === day ? '' : day;
  else if (muscle !== undefined) {
    u.journalMuscle = muscle;
    u.journalDay = '';
    u.journalFilters = false;
  } else switch (action) {
    case 'list': case 'month':
      u.journalList = action === 'list';
      u.journalDay = '';
      break;
    case 'prev': case 'next':
      u.journalMonth = shiftMonth(u.journalMonth, action === 'prev' ? -1 : 1);
      u.journalDay = '';
      break;
    case 'today': case 'latest':
      u.journalDay = action === 'today' ? model.day() : u.journalLatest;
      u.journalMonth = u.journalDay.slice(0, 7);
      break;
    case 'toggle': u.journalFilters = !u.journalFilters; break;
    case 'erase': u.journalQuery = ''; break;
    case 'clear':
      u.journalQuery = u.journalMuscle = '';
      if (u.journalList) u.from = u.to = '';
      break;
    case 'more':
      u.journalLimit = (u.journalLimit || pageSize) + pageSize;
      render();
      return true;
    default: return false;
  }
  u.journalLimit = pageSize;
  render();
  return true;
}

function input(t, u, render, root) {
  if (t.hasAttribute('data-journal-period')) {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(t.value)) {
      u.journalMonth = t.value;
      u.journalDay = '';
      u.journalLimit = pageSize;
      render();
    }
    return true;
  }
  if (!t.hasAttribute('data-journal-query')) return false;
  u.journalQuery = t.value;
  u.journalDay = '';
  u.journalLimit = pageSize;
  root.querySelector('[data-journal="erase"]').hidden = !t.value;
  root.querySelector('[data-journal-results]').innerHTML = refreshResults();
  return true;
}

const api = { view, click, input, open, filter, summarize, calendar, shiftMonth };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else global.MeowJournal = api;
})(typeof window !== 'undefined' ? window : globalThis);
