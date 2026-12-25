// Khoản cố định: S.fixed = [{id, title, amount (0 là mỗi kỳ một khác), category, method, day, every: mấy tháng trả một lần, month: một tháng phải trả (1 đến 12, chỉ dùng khi every > 1),
// done: 'yyyy-mm' của kỳ gần nhất đã ghi hoặc bỏ qua, spent: id khoản chi của kỳ đó (0 là bỏ qua)}]. Xóa khoản chi đó thì phần gốc tự lùi done về kỳ trước.
// Đến ngày thì khoản này vào danh sách Khoản chờ ghi. Kèm hộp thoại so sánh với tháng trước.
'use strict';
const monthOf = (back = 0) => { const d = new Date(); return isoDate(new Date(d.getFullYear(), d.getMonth() - back, 1)).slice(0, 7); };
// Ngày phải trả trong tháng m; tháng không có ngày đó thì lấy ngày cuối tháng.
const payDate = (m, day) => { const [y, n] = m.split('-').map(Number); return m + '-' + pad(Math.min(day, new Date(y, n, 0).getDate())); };
const recorded = (f, m) => S.expenses.some(e => (e.id !== f.spent || m <= f.done) && e.date.startsWith(m) && e.category === f.category && e.description === f.title);
const EVERY = {1: 'Mỗi tháng', 3: 'Mỗi quý', 6: 'Mỗi 6 tháng', 12: 'Mỗi năm'};
// Kỳ gần nhất không muộn hơn tháng m, và kỳ đầu tiên từ tháng m trở đi.
const lastTurn = (f, m) => addMonths(m, -(((+m.slice(5) - f.month) % f.every + f.every) % f.every));
const nextTurn = (f, m) => lastTurn(f, addMonths(m, f.every - 1));
const turnMonths = (every, month) => Array.from({length: 12 / every}, (_, i) => pad((month - 1) % every + 1 + i * every)).join(', ');
const everyText = f => f.every === 1 ? 'Ngày ' + pad(f.day) + ' hằng tháng' : f.every === 12 ? 'Ngày ' + pad(f.day) + '.' + pad(f.month) + ' hằng năm' : 'Ngày ' + pad(f.day) + ' các tháng ' + turnMonths(f.every, f.month);
const monthlyFixed = list => Math.round(list.reduce((n, f) => n + f.amount / f.every, 0));
// Khoản ghi tay với tên khác nhưng cùng mục chi và đúng số tiền trong tháng đó, và không phải của một khoản cố định khác.
const lookalike = (f, m) => f.amount > 0 && S.expenses.find(e => (e.id !== f.spent || m <= f.done) && e.date.startsWith(m) && e.category === f.category && grossOf(e) === f.amount && e.description !== f.title && !S.fixed.some(o => o.id !== f.id && o.title === e.description)) || undefined;
// Ngày phải trả gần nhất mà chưa ghi, hoặc rỗng.
function dueFixed(f) {
  let m = lastTurn(f, monthOf());
  if (payDate(m, f.day) > addDays(0)) m = addMonths(m, -f.every);
  const old = (f.done ? [2, 1, 0] : [0]).map(n => addMonths(m, -n * f.every)).find(x => x > f.done && !recorded(f, x));
  return old ? payDate(old, f.day) : '';
}
// Kỳ ghi được ngay lúc này: kỳ đã đến ngày, nếu không thì kỳ của tháng này; trả theo quý hoặc năm thì cả tháng sau. Hết thì rỗng.
function payable(f) {
  const due = dueFixed(f), m = nextTurn(f, f.done >= monthOf() ? addMonths(f.done, 1) : monthOf());
  return due ? due.slice(0, 7) : (m <= monthOf(f.every > 1 ? -1 : 0) || payDate(m, f.day) <= addDays(10)) && !recorded(f, m) ? m : '';
}
// Khoản cố định phải trả trong tháng này chưa ghi và chưa bỏ qua, kể cả chưa đến ngày: tiền phải giữ lại để trả.
// Khoản đã ghi tay với tên khác thì coi là đã trả, để không trừ hai lần.
const unpaidFixeds = () => S.fixed.filter(f => lastTurn(f, monthOf()) === monthOf() && f.done < monthOf() && !recorded(f, monthOf()) && !lookalike(f, monthOf()));
function reservedLine(unpaid) {
  if (!unpaid.length) return null;
  const known = unpaid.filter(f => f.amount), rest = unpaid.length - known.length;
  const text = known.length ? [h('b', {}, 'Đã giữ lại ' + money(sum(known))), ' cho ' + known.length + ' khoản cố định chưa trả' + (rest ? ', còn ' + rest + ' khoản chưa có số tiền' : '')]
    : [h('b', {}, rest + ' khoản cố định chưa trả'), ', chưa có số tiền nên chưa trừ'];
  return h('button', {className: 'versus held', onclick: openFixeds}, h('span', {}, ...text), svg('M9 6l6 6-6 6'));
}
const dueFixeds = () => S.fixed.map(f => [f, dueFixed(f)]).filter(([, date]) => date).sort((a, b) => b[1].localeCompare(a[1]));

// month: kỳ được coi là xong sau khi lưu, khi ghi trước ngày thì khác tháng của ngày ghi.
function fixedDraft([f, date], month = date.slice(0, 7)) {
  openEntry(null, {description: f.title, amount: f.amount, category: f.category, method: f.method, date, fixed: {id: f.id, month}});
}
function markFixed(f, date, message, made = 0) {
  const mark = (month, spent) => call('fixedDone', {id: f.id, month, spent});
  mark(date.slice(0, 7), made); reload();
  toast(message, () => { if (made) call('deleteExpense', {id: made, drop: true}); mark(f.done, f.spent); reload(); });
}
const saveFixedEntry = (f, date) => call('saveExpense', {id: 0, amount: f.amount, category: f.category, description: f.title, date, method: f.method, kind: KINDS[1], note: '', photos: []});
function recordFixed(f, date) {
  const id = saveFixedEntry(f, date);
  markFixed(f, date, 'Đã ghi ' + money(f.amount) + '.' + overWarning(f.category, date), id);
}
// Trả sớm trong 10 ngày trước ngày trả, nhưng rơi vào tháng trước.
const early = (f, date) => f.amount > 0 && S.expenses.find(e => e.id !== f.spent && e.date < date.slice(0, 7) && e.date >= shift(date + ' 00:00', -10).slice(0, 10) && e.category === f.category && grossOf(e) === f.amount) || undefined;
const fixedCard = ([f, date]) => {
  const same = lookalike(f, date.slice(0, 7)) || early(f, date), draft = () => fixedDraft([f, date]);
  return waitCard({mark: icon(f.category), title: f.title, about: EVERY[f.every] + ' · ' + (date === addDays(0) ? 'hôm nay' : shortDate(date)), amount: f.amount,
    hints: [same && [svg(WARN), 'Có thể đã ghi với tên ' + (same.description || same.category) + ', ngày ' + shortDate(same.date)]],
    open: draft, skip: () => markFixed(f, date, 'Đã bỏ qua ' + f.title + (f.every > 1 ? ' kỳ này.' : ' tháng này.')), go: () => f.amount ? recordFixed(f, date) : draft(), goText: f.amount ? 'Ghi' : 'Nhập số tiền'});
};

// Dòng trong trang Ngân sách.
const fixedRow = () => row('Khoản cố định', S.fixed.length ? S.fixed.length + ' khoản, tự nhắc khi đến ngày' : 'Trọ, internet... tự nhắc khi đến ngày', S.fixed.length ? money(monthlyFixed(S.fixed)) : 'Thêm', openFixeds);
function drawFixeds() {
  const list = [...S.fixed].sort((a, b) => a.day - b.day || a.id - b.id), total = monthlyFixed(list);
  const line = f => h('button', {type: 'button', className: 'item', onclick: () => openFixed(f)}, icon(f.category),
    h('span', {}, f.title, h('small', {}, everyText(f))), h('span', {className: 'n'}, f.amount ? money(f.amount) : f.every > 1 ? 'Tùy kỳ' : 'Tùy tháng'));
  // Gợi ý từ các khoản đã đánh dấu Cố định trong hai tháng gần đây.
  const known = new Set(list.map(f => f.title)), found = new Map();
  S.expenses.filter(e => e.kind === KINDS[1] && e.description && e.date >= monthOf(1) && !known.has(e.description)).forEach(e => { if (!found.has(e.description)) found.set(e.description, e); });
  const tips = [...found.values()].slice(0, 8);
  $('xList').replaceChildren(...(list.length ? [h('div', {className: 'panel'}, ...list.map(line), total > 0 && kv(list.some(f => f.every > 1) ? 'Trung bình mỗi tháng' : 'Tổng mỗi tháng', money(total)))] : [empty('Thêm tiền trọ, internet, học phí... Đến ngày, khoản đó tự vào mục Khoản chờ ghi, bạn chỉ cần bấm Ghi.')]),
    ...(tips.length ? [h('h3', {}, 'Lấy từ sổ của bạn'), h('div', {className: 'chips'}, ...tips.map(e => h('button', {type: 'button', onclick: () => openFixed(null, e)}, '+ ' + e.description)))] : []));
}
// Lịch cho app Lịch của iPhone, bắt đầu từ lần phải trả kế tiếp chưa ghi.
function fixedCalendar(f) {
  let m = nextTurn(f, monthOf());
  while (payDate(m, f.day) < addDays(0) || m <= f.done) m = addMonths(m, f.every);
  return {title: 'Trả ' + f.title, at: payDate(m, f.day) + ' 09:00', repeat: 'month', every: f.every, day: f.day, lead: 0, note: alertMoney('', f.amount)};
}
function openFixeds() { drawFixeds(); if (!$('fixeds').open) $('fixeds').showModal(); }
// from: khoản chi trong sổ dùng để điền sẵn.
function openFixed(f, from) {
  const cur = f || (from ? {title: from.description, amount: from.amount, category: from.category, method: from.method, day: +from.date.slice(8)} : {title: '', amount: 0, category: '', method: lastMethod(), day: new Date().getDate()});
  let cat = cur.category, day = cur.day, every = cur.every || 1, month = cur.month || +monthOf().slice(5);
  $('xTitle').textContent = f ? 'Sửa khoản cố định' : 'Khoản cố định mới';
  $('xName').value = cur.title;
  const amount = amountField('xAmount', cur.amount, unitFor([cur.amount]));
  categoryField($('xCat'), pickableCategories(cat), cat, v => { cat = v; });
  const hint = () => { $('xDayHint').textContent = day > 28 ? 'Tháng nào không có ngày ' + day + ' thì tính ngày cuối tháng.' : ''; };
  optionField($('xDay'), 'Ngày trả', Array.from({length: 31}, (_, i) => [i + 1, 'Ngày ' + pad(i + 1)]), String(day), v => { day = +v; hint(); });
  // Kỳ trả; trả theo quý hoặc năm thì chọn thêm tháng.
  const turnsField = () => {
    $('xMonth').style.display = every > 1 ? '' : 'none'; month = every > 1 ? (month - 1) % every + 1 : month;
    if (every > 1) optionField($('xMonth'), 'Tháng trả', Array.from({length: every}, (_, i) => [i + 1, 'Tháng ' + turnMonths(every, i + 1)]), String(month), v => { month = +v; });
  };
  optionField($('xEvery'), 'Kỳ trả', Object.entries(EVERY), String(every), v => { every = +v; month = +monthOf().slice(5); turnsField(); });
  turnsField(); hint(); methodField($('xMethod'), cur.method || undefined);
  $('xDelete').style.display = f ? '' : 'none';
  $('xDelete').onclick = () => {
    let kept;
    try { kept = call('deleteFixed', {id: f.id}); } catch (x) { $('fixed').querySelector('.err').textContent = x.message; return; }
    $('fixed').close(); reload();
    toast('Đã xóa khoản cố định. Các khoản đã ghi vẫn còn.', () => bringBack(kept));
  };
  $('xCalendar').style.display = f && !notify.supported ? '' : 'none';
  $('xCalendar').onclick = () => toCalendar(fixedCalendar(f));
  // Trả sớm: lưu những gì vừa sửa rồi mở form ghi khoản chi. Kỳ đã đến ngày mà chưa ghi thì ghi kỳ đó trước.
  const now = f && payable(f), same = now && lookalike(f, now);
  $('xSpend').style.display = now && !same ? '' : 'none';
  $('xPaid').textContent = !f ? '' : same ? 'Có vẻ đã ghi với tên ' + (same.description || same.category) + ', ngày ' + shortDate(same.date) + '. Nếu là khoản khác thì bấm dấu + ở Sổ chi để ghi.'
    : now ? '' : f.every > 1 ? 'Kỳ tới: ngày ' + dayText(payDate(nextTurn(f, f.done >= monthOf() ? addMonths(f.done, 1) : monthOf()), f.day)) + '.' : recorded(f, monthOf()) ? 'Tháng này đã ghi vào sổ.' : '';
  $('xSpend').onclick = () => {
    let text;
    try { text = save(); } catch (x) { $('fixed').querySelector('.err').textContent = x.message; return; }
    $('fixed').close(); $('fixeds').close(); reload();
    const kept = S.fixed.find(x => x.id === f.id), m = payable(kept); // vừa đổi kỳ trả thì có thể chưa tới kỳ nào
    if (m) fixedDraft([kept, dueFixed(kept) || addDays(0)], m); else toast(text);
  };
  const save = () => {
    const title = $('xName').value.trim();
    if (!title) throw new Error('Hãy nhập tên khoản cố định.');
    if (!cat) throw new Error('Hãy chọn mục chi.');
    // Khoản mới, hoặc vừa đổi kỳ trả: ngày trả của kỳ này đã qua thì bắt đầu từ kỳ sau, vì kỳ này thường đã ghi rồi.
    const saved = {id: f ? f.id : 0, title, amount: amount.optional(), category: cat, method: $('xMethod').value, day, every, month, done: '', spent: f ? f.spent : 0}, moved = !f || f.every !== every || every > 1 && f.month !== month;
    const turn = lastTurn(saved, monthOf()), passed = payDate(turn, day) < addDays(0), start = passed && !(f && dueFixed(f).startsWith(turn)) ? turn : addMonths(turn, -every);
    saved.done = moved && !(f && f.done > start) ? start : f.done;
    call('saveFixed', saved);
    if (!notify.supported && (moved || f.day !== day)) setTimeout(() => offerCalendar(fixedCalendar(saved)));
    return f ? 'Đã lưu khoản cố định.' : 'Đã thêm. App nhắc ' + (passed ? 'từ' : 'vào') + ' ngày ' + dayText(payDate(nextTurn(saved, addMonths(saved.done, 1)), day)) + '.';
  };
  submit('fixed', save);
  if (!f && !from) $('xName').focus(); else document.activeElement.blur();
}
$('xAdd').onclick = () => openFixed();

// ----- So với tháng trước. Tháng đang chạy thì chỉ so tới cùng ngày, để hai bên có số ngày bằng nhau -----
function compared(m, list) {
  const [y, n] = m.split('-').map(Number), before = isoDate(new Date(y, n - 2, 1)).slice(0, 7), running = m === monthOf(), day = new Date().getDate();
  const old = S.expenses.filter(e => e.date.startsWith(before) && (!running || +e.date.slice(8) <= day)), now = running ? list.filter(e => +e.date.slice(8) <= day) : list;
  if (!old.length || !now.length) return null;
  const names = [...new Set([...now, ...old].map(e => e.category))], of = (l, c) => sum(l.filter(e => e.category === c));
  const rows = names.map(c => ({name: c, now: of(now, c), old: of(old, c)})).map(r => ({...r, diff: r.now - r.old})).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  return {rows, total: sum(now) - sum(old), label: 'tháng ' + before.slice(5), until: running ? day : 0};
}
const change = n => n === 0 ? 'không đổi' : (n > 0 ? 'tăng ' : 'giảm ') + money(Math.abs(n));
// Một dòng ở Tổng quan: mục đổi nhiều nhất. Để dành nhiều hơn không phải là tiêu nhiều hơn nên không tính.
function compareLine(m, list) {
  const c = compared(m, list);
  if (!c) return null;
  const top = c.rows.find(r => r.diff && groupOf(r.name) !== 2), text = top ? top.name + ' ' + change(top.diff) : 'Chi ' + change(c.total);
  return h('button', {className: 'versus', onclick: () => openCompare(c)}, h('span', {}, h('b', {}, text), ' so với ' + (c.until ? 'cùng kỳ ' : '') + c.label), svg('M9 6l6 6-6 6'));
}
function openCompare(c) {
  $('versus').again = () => openCompare(c);
  $('vsTitle').textContent = 'So với ' + c.label;
  $('vsNote').textContent = (c.until ? 'Tính từ ngày 01 đến ngày ' + pad(c.until) + ' của cả hai tháng. ' : '') + 'Tổng chi ' + change(c.total) + '.';
  $('vsList').replaceChildren(...c.rows.map(r => h('div', {className: 'item'}, icon(r.name), h('span', {}, r.name, h('small', {}, money(r.old) + ' → ' + money(r.now))),
    h('span', {className: 'n'}, r.diff ? (r.diff > 0 ? '+' : '−') + money(Math.abs(r.diff)) : 'Như cũ'))));
  $('versus').showModal(); $('vsList').scrollTop = 0;
}
