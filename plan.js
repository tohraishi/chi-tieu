// Lịch hẹn: S.events = [{id, title, at: 'yyyy-mm-dd hh:mm', repeat, lead: báo trước bao nhiêu phút (-1 là không báo), note,
// plan: dự kiến chi (0 là không có), log: {ngày: id khoản chi, 0 là bỏ qua} của từng lần hẹn, done: các lần tới hết mốc này không cần hỏi nữa, spent: chỉ có ở bản ghi cũ}].
// Kèm phần báo ngay trong app, dùng khi phần gốc không tự báo được (iPhone và bản demo).
'use strict';
const REPEATS = {'': 'Một lần', day: 'Mỗi ngày', week: 'Mỗi tuần', month: 'Mỗi tháng', year: 'Mỗi năm'}, REPEAT_DAYS = {day: 1, week: 7};
const LEADS = [[0, 'Báo đúng giờ'], [30, 'Báo trước 30 phút'], [60, 'Báo trước 1 giờ'], [180, 'Báo trước 3 giờ'], [1440, 'Báo trước 1 ngày'], [-1, 'Không báo']];
const leadText = n => (LEADS.find(x => x[0] === n) || [0, 'Báo trước ' + n + ' phút'])[1].toLowerCase();
const stamp = d => isoDate(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
const nowText = () => stamp(new Date());
// Dời một mốc giờ đi số ngày, số phút.
function shift(at, days, minutes = 0) {
  const [y, m, d, h, n] = at.split(/\D/).map(Number);
  return stamp(new Date(y, m - 1, d + days, h, n + minutes));
}
// Lần thứ n tính từ at (n = 0 là chính nó). Tháng hoặc năm không có ngày đó thì lấy ngày cuối tháng.
function turn(at, repeat, n) {
  const step = REPEAT_DAYS[repeat];
  if (step || !n) return shift(at, n * step || 0);
  const first = new Date(+at.slice(0, 4), +at.slice(5, 7) - 1 + n * (repeat === 'year' ? 12 : 1), 1);
  return payDate(isoDate(first).slice(0, 7), +at.slice(8, 10)) + at.slice(10);
}
// Số thứ tự của lần gần nhất không muộn hơn now, hoặc -1 nếu chưa tới lần nào.
function turns(at, repeat, now) {
  if (at > now) return -1;
  if (!repeat) return 0;
  const step = REPEAT_DAYS[repeat], months = (now.slice(0, 4) - at.slice(0, 4)) * 12 + (now.slice(5, 7) - at.slice(5, 7));
  let n = step ? Math.floor((new Date(now.replace(' ', 'T')) - new Date(at.replace(' ', 'T'))) / 864e5 / step) + 1 : repeat === 'year' ? Math.floor(months / 12) : months;
  while (turn(at, repeat, n) > now) n--;
  return n;
}
// Lần gần nhất không muộn hơn now, hoặc rỗng nếu chưa tới lần nào.
const lastTime = (at, repeat, now) => { const n = turns(at, repeat, now); return n < 0 ? '' : turn(at, repeat, n); };
// Lần đầu tiên sau now, hoặc rỗng nếu không còn lần nào.
const nextTime = (at, repeat, now) => { const n = turns(at, repeat, now); return n < 0 ? at : repeat ? turn(at, repeat, n + 1) : ''; };
const whenText = at => dayName(at.slice(0, 10)) + ' ' + at.slice(11);

// Lịch trong ngày hôm nay vẫn tính là sắp tới cho tới hết ngày.
function plans() {
  const midnight = addDays(-1) + ' 23:59', today = addDays(0);
  const all = S.events.map(e => ({...e, when: nextTime(e.at, e.repeat, midnight) || e.at}));
  return {soon: all.filter(e => e.when.slice(0, 10) >= today).sort((a, b) => a.when.localeCompare(b.when) || a.id - b.id),
    past: all.filter(e => e.when.slice(0, 10) < today).sort((a, b) => b.when.localeCompare(a.when) || b.id - a.id)};
}
// Khoản chi đã ghi cho lần hẹn đã qua, nếu có. Có rồi thì lần hẹn đó chỉ còn xem lại, không sửa, xóa hay ghi thêm.
// Bản ghi cũ và khoản ghi tay không có trong log, nên nhận theo tên và ngày. Xóa khoản chi thì lịch lại sửa được.
function paidFor(e, when) { // kể cả ghi trước ngày hẹn
  const id = e.log && e.log[when.slice(0, 10)];
  return id ? S.expenses.find(x => x.id === id) : undefined;
}
function recordOf(e, when) {
  if (when > nowText()) return;
  return paidFor(e, when) || S.expenses.find(x => x.description === e.title && x.date === when.slice(0, 10));
}
// Các lần hẹn đã qua ngày mà chưa ghi chi tiêu và chưa bỏ qua, mới trước. Chỉ hỏi lịch có dự kiến chi, và chỉ hỏi trong 4 lần gần nhất của 31 ngày qua; lần cuối thì luôn hỏi.
function gapsOf(e) {
  const out = [], oldest = addDays(-31);
  if (!(e.plan > 0)) return out;
  for (let n = turns(e.at, e.repeat, addDays(-1) + ' 23:59'), i = 0; n >= 0 && i < 4; n--, i++) {
    const at = turn(e.at, e.repeat, n);
    if (at <= e.done || i && at < oldest) break;
    if (!(e.log && e.log[at.slice(0, 10)] === 0) && !recordOf(e, at)) out.push(at);
  }
  return out;
}
// Lần cuối đã ghi hoặc bỏ qua, để ghi ra Excel.
const handledTo = e => Object.keys(e.log || {}).map(day => day + e.at.slice(10)).reduce((a, b) => a > b ? a : b, e.done);
// Mở form ghi khoản chi điền sẵn số dự kiến. at: lần hẹn được coi là xong sau khi lưu; lịch chưa tới thì là trả trước, nên lấy ngày hôm nay.
function spend(e, at) {
  openEntry(null, {description: e.title, amount: e.plan, note: e.note, category: guessCategory(e.title, pickableCategories()), date: at.slice(0, 10) < addDays(0) ? at.slice(0, 10) : addDays(0), method: lastMethod(), event: {id: e.id, at}});
}
function skipSpend(e, at) {
  const mark = spent => { call('eventDone', {id: e.id, at, spent}); reload(); };
  mark(0); toast('Đã bỏ qua, không ghi khoản chi.', () => mark(null));
}
// Lịch hẹn đã qua mà chưa ghi chi tiêu, nằm chung danh sách với các khoản đọc từ thông báo: [[lịch, lần hẹn]].
const unspents = () => S.events.flatMap(e => gapsOf(e).map(at => [e, at])).sort((a, b) => b[1].localeCompare(a[1]));
const spendCard = ([e, at]) => waitCard({mark: h('span', {className: 'ico none', ariaHidden: 'true'}, svg(CALENDAR)), title: e.title, about: whenText(at), amount: e.plan, guess: true,
  open: () => spend(e, at), skip: () => skipSpend(e, at), go: () => spend(e, at), goText: 'Sửa và ghi', goLabel: 'Sửa số tiền và ghi ' + e.title});
// Ô ngày nhỏ như tờ lịch: số ngày và tháng.
const dateTile = (at, cls) => h('span', {className: cls + ' date', ariaHidden: 'true'}, at.slice(8, 10), h('small', {}, 'Th' + at.slice(5, 7)));
// Dòng ở đầu Sổ chi: lịch hẹn gần nhất.
function planNote() {
  const [e] = plans().soon;
  return h('button', {className: 'note plan', onclick: openPlans}, e ? dateTile(e.when, 'ico') : h('span', {className: 'count clear'}, svg(CALENDAR)), h('span', {}, h('b', {}, e ? e.title : 'Lịch hẹn'),
    h('small', {}, e ? awayText(daysApart(addDays(0), e.when.slice(0, 10))) + ' · ' + e.when.slice(11) : 'Chưa có lịch')));
}

// Trang Lịch hẹn: thẻ lớn cho lịch gần nhất, lịch tháng có chấm ở ngày có hẹn, rồi danh sách. planDay: ngày đang bấm trên lịch, rỗng là xem tất cả.
// pastShown: số lịch đã qua đang hiện.
let planMonth = '', planDay = '', pastShown = 5;
const daysApart = (from, to) => Math.round((new Date(to + 'T00:00:00') - new Date(from + 'T00:00:00')) / 864e5);
const happens = (e, date) => { if (e.repeat && !REPEAT_DAYS[e.repeat]) return lastTime(e.at, e.repeat, date + ' 23:59').startsWith(date); const n = daysApart(e.at.slice(0, 10), date); return n === 0 || n > 0 && !!e.repeat && n % REPEAT_DAYS[e.repeat] === 0; };
const awayText = n => n === 0 ? 'Hôm nay' : n === 1 ? 'Ngày mai' : n > 1 ? 'Còn ' + n + ' ngày' : n === -1 ? 'Hôm qua' : -n + ' ngày trước';
const planTone = e => 'a' + e.id % 6;
function planCard(e, when = e.when) {
  const away = daysApart(addDays(0), when.slice(0, 10)), paid = paidFor(e, when) || recordOf(e, when), gaps = gapsOf(e), late = gaps.includes(when) ? 'Chưa ghi chi tiêu' : gaps.length && when === e.when ? 'Lần trước chưa ghi' : '', tag = (text, cls = '') => h('span', {className: 'chip ' + cls}, text);
  return h('button', {type: 'button', className: 'plancard' + (away < 0 ? ' gone' : ''), onclick: () => showPlan(e, when)}, dateTile(when, 'tile ' + planTone(e)),
    h('span', {className: 'what'}, h('span', {className: 'top'}, h('b', {}, e.title), (paid || e.plan > 0) && h('b', {className: 'n'}, money(paid ? paid.amount : e.plan))), e.note && h('small', {}, e.note),
      h('span', {className: 'tags'}, tag(when.slice(11), 'time'), tag(awayText(away), away === 0 ? 'on' : ''), e.repeat && tag(REPEATS[e.repeat]), paid && tag('Đã ghi chi', 'paid'), late && tag(late, 'late'))));
}
function planCalendar() {
  const move = n => { const [y, m] = planMonth.split('-').map(Number); planMonth = isoDate(new Date(y, m - 1 + n, 1)).slice(0, 7); planDay = ''; drawPlans(); };
  return h('div', {className: 'sheet agenda'}, h('div', {className: 'period'}, h('button', {type: 'button', ariaLabel: 'Tháng trước', onclick: () => move(-1)}, arrow(-1)), h('h1', {}, monthName(planMonth)), h('button', {type: 'button', ariaLabel: 'Tháng sau', onclick: () => move(1)}, arrow(1))),
    h('div', {className: 'week', ariaHidden: 'true'}, ...['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(t => h('span', {}, t))),
    h('div', {className: 'days'}, ...daysOf(planMonth).map((d, i) => {
      const list = S.events.filter(e => happens(e, d)), today = d === addDays(0);
      const b = h('button', {type: 'button', className: (today ? 'today' : '') + (list.length ? ' has' : ''), ariaPressed: String(d === planDay), ariaLabel: longDay(d) + (list.length ? ': ' + list.map(e => e.title).join(', ') : ''),
        onclick: () => { planDay = d === planDay ? '' : d; drawPlans(); }}, i + 1,
        list.length > 0 && h('span', {className: 'dots', ariaHidden: 'true'}, ...list.slice(0, 3).map(e => h('i', {className: planTone(e)}))));
      if (!i) b.style.gridColumnStart = (new Date(d + 'T00:00:00').getDay() + 6) % 7 + 1;
      return b;
    })));
}
function drawPlans() {
  const {soon, past} = plans(), next = soon[0], cards = list => h('div', {className: 'plancards'}, ...list);
  if (!planMonth) planMonth = addDays(0).slice(0, 7);
  // Thẻ này chỉ để xem; muốn sửa thì bấm vào lịch trong danh sách bên dưới. Hết lịch thì thẻ vẫn ở đó.
  const top = !next ? h('div', {className: 'hero nextplan'}, h('b', {className: 'name'}, 'Chưa có lịch hẹn nào'), h('span', {className: 'lead'}, 'Bấm Thêm lịch hẹn ở dưới để tạo.')) : h('div', {className: 'hero nextplan'},
    h('span', {className: 'sums'}, h('small', {}, 'Lịch hẹn gần nhất'), h('b', {className: 'away'}, awayText(daysApart(addDays(0), next.when.slice(0, 10))))),
    h('b', {className: 'name'}, next.title), h('span', {className: 'lead'}, longDay(next.when.slice(0, 10)) + ' · ' + next.when.slice(11)),
    (next.note || next.plan > 0) && h('span', {className: 'more'}, h('span', {}, next.note), next.plan > 0 && h('b', {className: 'n'}, 'Dự kiến ' + money(next.plan))));
  const onDay = planDay ? [...soon, ...past].filter(e => happens(e, planDay)).map(e => planCard(e, planDay + e.at.slice(10))) : [];
  const rows = planDay ? [h('div', {className: 'head'}, h('h3', {}, longDay(planDay)), h('button', {type: 'button', className: 'text', onclick: () => { planDay = ''; drawPlans(); }}, 'Xem tất cả')), onDay.length ? cards(onDay) : h('p', {className: 'hint center'}, 'Ngày này chưa có lịch hẹn.')]
    : [...(soon.length ? [h('h3', {}, 'Sắp tới (' + soon.length + ')'), cards(soon.map(e => planCard(e)))] : []), ...(past.length ? [h('h3', {}, 'Đã qua (' + past.length + ')'), cards(past.slice(0, pastShown).map(e => planCard(e))),
      ...(past.length > pastShown ? [h('button', {type: 'button', className: 'text', onclick: () => { pastShown += 20; drawPlans(); }}, 'Xem thêm')] : [])] : [])];
  $('gList').replaceChildren(top, planCalendar(), ...rows);
}
function openPlans() { if (!$('plans').open) { planMonth = planDay = ''; pastShown = 5; $('plans').showModal(); } drawPlans(); }

// Bấm vào một lần hẹn: đã qua và đã ghi chi thì chỉ xem lại, còn lại thì mở form sửa.
function showPlan(e, when = e.when) {
  const paid = recordOf(e, when);
  $('planSeen').again = () => showPlan(e, when);
  if (!paid) return openPlan(e.repeat && recordOf(e, e.when) ? {...e, when: nextTime(e.at, e.repeat, nowText())} : e, when);
  const line = (name, value, cls = '') => value && h('div', {}, h('dt', {}, name), h('dd', {className: cls}, value));
  $('sTitle').textContent = e.title;
  $('sBody').replaceChildren(h('dl', {className: 'recap'}, line('Ngày giờ', longDay(when.slice(0, 10)) + ' · ' + when.slice(11)), e.repeat && line('Lặp lại', REPEATS[e.repeat]), line('Ghi chú', e.note),
    e.plan > 0 && line('Dự kiến chi', money(e.plan)), line('Đã chi', money(paid.amount), 'n paid'), line('Mục chi', paid.category), line('Phương thức', paid.method)),
    h('p', {className: 'hint'}, 'Lịch này đã qua và đã ghi vào Sổ chi nên chỉ xem lại được.' + (nextTime(e.at, e.repeat, nowText()) ? ' Muốn sửa các lần sau, hãy bấm vào lần sắp tới.' : '')));
  $('planSeen').showModal();
}

const weekend = () => { const d = new Date().getDay(); return [['Hôm nay', 0], ['Ngày mai', 1], ['Thứ bảy', (6 - d + 7) % 7], ['Chủ nhật', (7 - d) % 7]].filter(([, n], i) => i < 2 || n > 1); };
// date: ngày điền sẵn cho lịch mới.
function openPlan(e, date) {
  let repeat = e ? e.repeat : '', lead = e ? e.lead : 60;
  $('planTitle').textContent = e ? 'Sửa lịch hẹn' : 'Lịch hẹn mới';
  $('gTitle').value = e ? e.title : ''; $('gNote').value = e ? e.note : '';
  dateField($('gDate'), e ? e.when.slice(0, 10) : date || addDays(1), undefined, '', 12, weekend()); $('gTime').value = e ? e.at.slice(11) : '09:00';
  optionField($('gLead'), 'Báo trước', LEADS, lead, v => { lead = +v; });
  const repeatHint = () => { const day = +$('gDate').value.slice(8); $('gRepeatHint').textContent = repeat === 'month' && day > 28 ? 'Tháng nào không có ngày ' + day + ' thì tính ngày cuối tháng.' : ''; };
  $('gDate').oninput = repeatHint;
  optionField($('gRepeat'), 'Lặp lại', Object.entries(REPEATS), repeat, v => { repeat = v; repeatHint(); }); repeatHint();
  const plan = amountField('gPlan', e && e.plan, unitFor([e ? e.plan : 0]));
  // Đã ghi chi trước ngày hẹn thì không cho ghi lần nữa, để khỏi trùng.
  const paid = e && paidFor(e, e.when), here = e && paidFor(e, date || e.when); // here: của lần vừa bấm
  $('gPlanNote').textContent = here ? 'Đã ghi ' + plainMoney(here.amount) + ' vào Sổ chi ngày ' + shortDate(here.date) + '. Chi thêm thì sửa khoản đó trong Sổ chi.' : 'Qua ngày hẹn, app nhắc bạn sửa lại số thật rồi ghi vào sổ.';
  $('gDelete').style.display = e ? '' : 'none'; $('gSpend').style.display = e && !here ? '' : 'none';
  $('gCalendar').style.display = e && !notify.supported ? '' : 'none';
  $('gCalendar').onclick = () => toCalendar({...e, at: e.when, day: +e.at.slice(8, 10)});
  // Lưu những gì vừa sửa trước, để khoản chi lấy đúng tên, số tiền, ngày và ghi chú đang thấy trên form.
  $('gSpend').onclick = () => {
    try { save(true); } catch (x) { $('plan').querySelector('.err').textContent = x.message; return; }
    $('plan').close(); $('plans').close(); reload();
    const {soon, past} = plans(), now = [...soon, ...past].find(x => x.id === e.id);
    spend(now, date && happens(now, date.slice(0, 10)) ? date.slice(0, 10) + now.at.slice(10) : gapsOf(now)[0] || now.when);
  };
  $('gDelete').onclick = () => {
    let kept;
    try { kept = call('deleteEvent', {id: e.id}); } catch (x) { $('plan').querySelector('.err').textContent = x.message; return; }
    $('plan').close(); reload();
    toast('Đã xóa lịch hẹn.', () => bringBack(kept));
  };
  // spending: sắp mở form ghi khoản chi, nên chỉ hỏi thêm vào Lịch của iPhone khi giờ hẹn hay cách nhắc có đổi.
  const save = spending => {
    const title = $('gTitle').value.trim(), at = $('gDate').value + ' ' + $('gTime').value, now = nowText(); let ahead = lead;
    if (!title) throw new Error('Hãy nhập tên lịch hẹn.');
    if (!$('gTime').value) throw new Error('Hãy chọn giờ.');
    // Lịch cũ chỉ sửa tên hay ghi chú thì không bắt đổi giờ.
    if (!e || at !== e.when || lead !== e.lead || repeat !== e.repeat) {
      if (!repeat && at <= now) throw new Error('Giờ này đã qua, hãy chọn giờ khác.');
      if (!repeat && lead > 0 && shift(at, 0, -lead) <= now) ahead = Math.max(0, ...LEADS.map(([n]) => n).filter(n => n < lead && shift(at, 0, -n) > now));
    }
    // Lịch lặp lại không đổi giờ thì giữ mốc cũ, để lần vừa qua chưa ghi chi tiêu không bị mất.
    // Lịch tháng và năm chỉ đổi giờ cũng giữ ngày gốc, để lịch ngày 31 không thành ngày 28.
    const keep = e && repeat === e.repeat && at.slice(0, 10) === e.when.slice(0, 10);
    // Đã trả trước mà dời ngày thì khoản chi đi theo ngày mới.
    const log = {...(e && e.log)};
    if (paid) { delete log[e.when.slice(0, 10)]; log[at.slice(0, 10)] = paid.id; }
    // Lịch lặp lại vừa có thêm dự kiến chi thì chỉ hỏi từ lần gần nhất.
    const first = keep ? e.at.slice(0, 10) + at.slice(10) : at, n = e && repeat && !(e.plan > 0) && plan.optional() > 0 ? turns(first, repeat, addDays(-1) + ' 23:59') : 0, floor = n > 0 ? turn(first, repeat, n - 1) : '';
    const saved = {id: e ? e.id : 0, title, at: keep ? e.at.slice(0, 10) + at.slice(10) : at, repeat, lead: ahead, note: $('gNote').value, plan: plan.optional(), done: !e ? '' : [keep && e.done ? e.done.slice(0, 10) + at.slice(10) : e.done, floor].sort().pop(), spent: e && e.spent || 0, log};
    call('saveEvent', saved);
    const same = e && at === e.when && ahead === e.lead && repeat === e.repeat && (spending || saved.plan > 0 === e.plan > 0);
    if (!notify.supported && (ahead >= 0 || saved.plan > 0) && !same) setTimeout(() => offerCalendar({...saved, at, day: +saved.at.slice(8, 10)}));
    return 'Đã lưu lịch hẹn ' + whenText(at) + '.' + (ahead !== lead ? ' Không kịp ' + leadText(lead) + ' nên app ' + leadText(ahead) + '.' : '');
  };
  submit('plan', () => save(false));
  if (!e) $('gTitle').focus(); else document.activeElement.blur();
}

// iPhone không cho app web tự báo khi đang đóng, nên nhờ app Lịch của máy báo thay.
function toCalendar({title, at, repeat, lead, note, plan = 0, day = 0, every = 1}) { try { call('addToCalendar', {title, at, repeat, lead, note, plan, day, every}); } catch (x) { toast(x.message); } }
function offerCalendar(item) {
  ask('Để iPhone báo đúng giờ', 'Thêm vào Lịch', [h('p', {}, 'Khi app này đóng, iPhone chỉ báo được qua app Lịch của máy. Bấm Thêm vào Lịch rồi chọn Thêm.'),
    h('p', {className: 'hint'}, 'Sau này đổi giờ hoặc xóa ở đây thì bạn sửa cả trong app Lịch.')], () => { toCalendar(item); });
}

// ----- Khung thông báo hiện trong app -----
let bannerTimer;
function banner(title, text, open) {
  const b = $('banner'), close = () => { if (b.hidePopover && b.classList.contains('on')) b.hidePopover(); b.classList.remove('on'); };
  close(); clearTimeout(bannerTimer);
  b.querySelector('b').textContent = title; b.querySelector('small').textContent = text;
  b.onclick = () => { close(); if (open) onAlert(open); };
  dock(b); b.classList.add('on'); bannerTimer = setTimeout(close, 10000);
}
let alerted = nowText();
// Khung này nằm ngay trên màn hình, nên đang ẩn số tiền hoặc đang khóa app thì cũng không ghi số.
const bannerMoney = (before, n) => veiled || onPin ? '' : alertMoney(before, n);
function checkAlerts() {
  const now = nowText(), due = [];
  // late: báo sau giờ hẹn bao nhiêu phút, số âm là báo trước. Tính từ đúng lần hẹn, vì dời ngày rồi mới lặp thì lịch cuối tháng sẽ lệch.
  const add = (at, repeat, late, make) => { const last = lastTime(at, repeat, shift(now, 0, -late)); if (last && shift(last, 0, late) > alerted) due.push(make(last)); };
  S.events.filter(e => e.lead >= 0).forEach(e => add(e.at, e.repeat, -e.lead, last => [e.title, whenText(last) + (e.note ? '. ' + e.note : ''), 'event:' + e.id]));
  // Sáng hôm sau ngày hẹn thì hỏi đã chi bao nhiêu.
  S.events.filter(e => e.plan > 0).forEach(e => { if (gapsOf(e)[0] === lastTime(e.at, e.repeat, addDays(-1) + ' 23:59')) add(e.at.slice(0, 10) + ' 00:00', e.repeat, 33 * 60, () => [e.title + ': đã chi bao nhiêu?', bannerMoney('Dự kiến ', e.plan) + 'Bấm để sửa số thật và ghi vào sổ.', 'spend:' + e.id]); });
  friends().filter(f => f.open.length).forEach(f => { const r = reminderOf(f.name); if (r.at) add(r.at, r.repeat, 0, () => ['Nhắc ' + f.name + ' trả tiền', bannerMoney('Còn thiếu bạn ', sum(f.open)) + 'Bấm để gửi lời nhắc.', 'debt:' + f.name]); });
  S.fixed.forEach(f => { const date = dueFixed(f), at = date + ' 09:00'; if (date && at > alerted && at <= now) due.push(['Đến ngày trả ' + f.title, bannerMoney('', f.amount) + 'Bấm để ghi vào sổ.', 'fixed:' + f.id]); });
  alerted = now;
  due.forEach(([title, text, open], i) => setTimeout(() => banner(title, text, open), i * 4000));
}
// App đang mở mà tới giờ thì cập nhật dấu nhắc, trừ khi đang gõ dở.
let shownDue = '';
setInterval(() => {
  if (notify.silent) checkAlerts();
  const due = addDays(0) + dueNames().join('|') + dueFixeds().length;
  if (due === shownDue || document.activeElement.matches('main input')) return;
  shownDue = due; render();
}, 5000);

// Bấm vào thông báo: 'debt:<tên>', 'event:<id>', 'spend:<id>' hoặc 'fixed:<id>'. Lối tắt trên màn hình chính: 'new:expense'.
window.onAlert = open => {
  // Đang nhập dở thì hỏi trước, chọn Nhập tiếp thì ở lại form.
  if ([...document.querySelectorAll('dialog[open]')].some(unsaved)) askLeave(() => openAlert(open)); else openAlert(open);
};
function openAlert(open) {
  const [kind] = open.split(':', 1), key = open.slice(kind.length + 1);
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (kind === 'new') { go('ledger'); reload(); openEntry(); }
  else if (kind === 'debt') {
    splitTab = 'people'; settled.people = false; resetSift(); go('split'); reload();
    const f = friends().find(x => x.name === key);
    if (f && f.open.length) openDebt(f); else toast(key + ' không còn thiếu bạn.');
  } else if (kind === 'spend') {
    go('ledger'); reload();
    const e = S.events.find(x => x.id === +key), at = e && gapsOf(e)[0];
    if (at) spend(e, at); else toast('Khoản này đã ghi hoặc đã bỏ qua rồi.');
  } else if (kind === 'fixed') {
    go('ledger'); reload();
    const f = S.fixed.find(x => x.id === +key), date = f && dueFixed(f);
    if (date) fixedDraft([f, date]); else toast('Khoản này đã ghi hoặc đã bỏ qua rồi.');
  } else {
    go('ledger'); reload();
    const {soon, past} = plans(), e = [...soon, ...past].find(x => x.id === +key);
    openPlans(); if (e) showPlan(e);
  }
}
// Đang chọn một ngày trên lịch thì điền sẵn ngày đó.
$('gAdd').onclick = () => openPlan(null, planDay >= addDays(0) ? planDay : '');
