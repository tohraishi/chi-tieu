// Mục Tổng quan: theo tháng, theo năm và ngân sách. Trang chính của mỗi phần vừa một màn hình;
// bấm vào một nhóm thì mở các mục chi của nhóm đó, bấm vào tuần hoặc mục chi thì xem các khoản chi bên trong.
'use strict';
const REPORTS = {month: 'Theo tháng', year: 'Theo năm', budget: 'Ngân sách'};
const HIDDEN = GROUPS.length;
// report: phần xem gần nhất. openGroup: nhóm đang mở (số thứ tự trong GROUPS, hoặc HIDDEN), null là đang ở trang chính.
// detail: danh sách khoản chi đang mở, {title, has: hàm chọn khoản chi, soon: chỉ xem khoản sắp chi}, null là không mở.
let report = 'month', openGroup = null, detail = null;

const reportSwitch = () => h('div', {className: 'switch', role: 'group', ariaLabel: 'Phần của Tổng quan'},
  ...Object.entries(REPORTS).map(([id, label]) => h('button', {ariaPressed: String(id === tab), onclick: () => switchReport(id)}, label)));
// Đang mở nhóm nào thì vẫn ở nhóm đó, và tháng với năm đi theo nhau.
function switchReport(id) {
  const g = openGroup === HIDDEN ? null : openGroup;
  if (tab === 'month' && id === 'year') year = +month.slice(0, 4);
  if (tab === 'year' && id === 'month') month = year + month.slice(4);
  go(id);
  if (g !== null) showGroup(g);
}
const groupBudget = (g, when, months) => budgetOf(S.categories.filter(c => c.group === GROUPS[g]), when, months);
const monthName = m => 'Tháng ' + m.slice(5) + '.' + m.slice(0, 4);

// Các chỗ đã đi qua khi bấm từ Tổng quan vào chi tiết, để quay lại đúng chỗ cũ.
let trail = [];
function drill(step) {
  trail.push({tab, openGroup, detail, month, year, top: $('view').scrollTop});
  step(); $('view').scrollTop = 0;
}
function goBack() {
  const to = trail.pop();
  ({tab, openGroup, detail, month, year} = to); if (REPORTS[tab]) report = tab;
  render(); $('view').scrollTop = to.top;
}
const showGroup = g => drill(() => { openGroup = g; render(); });
const showDetail = (title, has, soon = false) => drill(() => { detail = {title, has, soon}; render(); });
const card = (g, inner) => h('button', {className: 'card c' + g, onclick: () => showGroup(g)}, GROUPS[g] && h('span', {className: 'ico g' + g, ariaHidden: 'true'}, glyph(['Trọ', 'Mua sắm', 'Tiết kiệm'][g])), inner, arrow(1));
const groupTitle = text => h('div', {className: 'period'}, h('button', {ariaLabel: 'Quay lại', onclick: goBack}, arrow(-1)), h('h1', {}, text), h('span', {}));

// Trang cuối: chỉ để xem, tháng năm và mục chi đã chọn từ các trang trước.
function detailView() {
  const all = S.expenses.filter(detail.has), done = spentOnly(all), soon = detail.soon || !done.length && all.length > 0, list = soon ? comingOnly(all) : done;
  return [groupTitle(detail.title), hero(openGroup != null ? 'h' + openGroup : '', soon ? 'Sắp chi' : openGroup === 2 ? 'Đã để dành' : 'Đã chi', sum(list), ['Số khoản', String(list.length)]),
    ...detailRows(list)];
}
// Mỗi khoản một dòng kèm phần trăm trong tổng, xếp theo từng ngày trong một thẻ liền giống Sổ chi.
function detailRows(list) {
  const total = sum(list), top = Math.max(...list.map(e => e.amount)), notes = expenseNotes();
  const line = e => {
    const {photos, text} = notes(e, false), color = hue(e.category);
    return [rankRow(icon(e.category), e.description || e.category, e.amount, color, e.amount / top, list.length > 1 ? e.amount / total * 100 : null, null, text), photos.length > 0 && h('div', {className: 'thumbs'}, ...photoButtons(photos, false))].filter(Boolean);
  };
  return list.length ? [dayBook(list, line, 'ranks')] : [];
}
// Dòng trạng thái: sắp hết hoặc vượt mức thì có thêm biểu tượng, để không chỉ dựa vào màu.
const alertMark = st => (st.cls === 'bad' || st.cls === 'warn') && svg('M12 4L2.500 20h19zM12 10v4M12 17h.01');
// Đã chi, còn lại và câu chú thích. when: 'tháng' hoặc 'năm'.
function spentHero(total, budget, note, when, saving = false) {
  const done = saving ? 'Đã để dành' : 'Đã chi', cls = openGroup != null ? 'h' + openGroup : '';
  if (!(budget > 0)) return hero(cls, done, total, null, h('p', {className: 'lead'}, note));
  const left = budget - total, st = status(total, budget, saving), t = total / budget * 100, percent = (left > 0 ? Math.min(99, Math.round(t)) : Math.round(t)).toLocaleString('vi-VN') + '%';
  const goal = (saving ? 'mục tiêu ' : 'ngân sách ') + when + ' ' + money(budget);
  // Vượt bao nhiêu đã ghi ở cột bên phải, nên dòng này chỉ nói đã chi mấy phần.
  const text = left < 0 ? (saving ? 'Đạt ' : 'Đã chi ') + Math.max(101, Math.round(t)).toLocaleString('vi-VN') + '% ' + goal : saving ? (left ? 'Đạt ' + percent + ' ' : 'Đã đạt ') + goal : !left ? 'Đã dùng hết ' + goal : (st.cls ? 'Sắp hết, đã' : 'Đã') + ' chi ' + percent + ' ' + goal;
  return hero(left < 0 ? 'over' : cls, done, total, left < 0 ? ['Vượt', money(-left)] : [saving ? 'Còn thiếu' : 'Ngân sách còn', money(left)],
    bar(total / budget, false, 'gauge' + (st.cls === 'warn' ? ' near' : '')), h('p', {className: 'lead ' + st.cls}, alertMark(st), text));
}
// mark: biểu tượng đầu dòng, có ở trang của từng nhóm.
// used, when: số đã chi trong cả kỳ và tên kỳ, khi ngân sách tính theo quý hoặc năm còn trang đang xem một tháng.
function spentRow(name, spent, budget, group, onclick, used = spent, when = '', mark = null) {
  const saving = group === 2, st = status(used, budget, saving);
  // Dòng cảnh báo bỏ phần trăm cho vừa một hàng, thanh màu đã cho thấy mức.
  const tight = st.cls === 'bad' || st.cls === 'warn' && used < budget;
  const share = budget && (saving ? 'đã để dành ' : 'đã chi ') + Math.round(used / budget * 100) + '%';
  const parts = [
    h('span', {className: 'r'}, h('span', {}, !mark && h('i', {className: 'dot g' + group}), name), h('span', {className: 'n'}, money(spent))),
    budget > 0 && bar(used / budget, used > budget, st.cls === 'warn' ? 'near' : ''), h('small', {className: st.cls}, alertMark(st), budget ? (when && when[0].toUpperCase() + when.slice(1) + ': ') + st.text + (tight || used === budget ? '' : ' · ' + share) : st.text, budget > 0 && h('span', {className: 'limit'}, (st.cls === 'bad' ? ' so với ' : tight ? ' trong ' : used === budget ? ' ' : ' của ') + money(budget)))];
  return h(onclick ? 'button' : 'span', {className: mark ? 'stat rich c' + group : 'stat', ...(onclick && {onclick})}, ...(mark ? [mark, h('span', {}, ...parts)] : parts));
}
// Ba ô nhóm ở trang chính. id: tháng hoặc năm đang xem.
const groupCards = (list, id) => h('div', {className: 'cards'}, ...GROUPS.map((name, g) =>
  card(g, spentRow(name, sum(list.filter(e => groupOf(e.category) === g)), groupBudget(g, id), g))));

// Các mục chi trong nhóm đang mở. id: phần đầu của ngày, '2026-10' hoặc '2026'.
function groupPage(when, id, list, months) {
  const g = openGroup, byCat = groupBy(list.filter(e => groupOf(e.category) === g), e => e.category), of = c => sum(byCat.get(c.name) || []);
  const cats = S.categories.filter(c => c.group === GROUPS[g] && (byCat.has(c.name) || budgetIn(c, id))).sort((p, q) => of(q) - of(p) || budgetIn(q, id) - budgetIn(p, id));
  return [groupTitle(GROUPS[g] + ' · ' + when), spentHero(cats.reduce((s, c) => s + of(c), 0), groupBudget(g, id), 'Chưa đặt ngân sách cho nhóm này', months === 12 ? 'năm' : 'tháng', g === 2),
    cats.length ? h('div', {className: 'panel dense'}, ...cats.map(c => {
      const open = byCat.has(c.name) && (() => showDetail(c.name + ' · ' + when, e => e.category === c.name && e.date.startsWith(id + '-')));
      const b = months === 12 ? c : valueAt(c, c.past, id);
      if (b.hidden || months === 12 || b.period === 'month') return spentRow(c.name, of(c), budgetIn(c, id), g, open, undefined, '', icon(c.name));
      const p = periodOf(b, id);
      return spentRow(c.name, of(c), b.budget, g, open, sum(spentOnly(S.expenses).filter(e => e.category === c.name && p.has(e.date))), p.name, icon(c.name));
    }))
      : empty('Nhóm này chưa có khoản chi nào.')];
}

// Cột cao từ 1 tỷ thì ghi theo tỷ, để số trên các cột không đè lên nhau.
const chartUnit = items => Math.max(0, ...items.map(i => i.value)) < 1e9 ? [1e6, 'triệu đồng'] : [1e9, 'tỷ đồng'];
// Biểu đồ cột nhỏ. Số trên cột làm tròn theo triệu đồng; bấm vào cột để xem đầy đủ.
function columns(items) {
  const top = Math.max(1, ...items.map(i => i.value)), unit = chartUnit(items)[0], short = n => veiled ? DOTS : (n / unit).toLocaleString('vi-VN', {maximumFractionDigits: n < unit ? 2 : n < 100 * unit ? 1 : 0});
  return h('div', {className: 'cols' + (items.length > 6 ? ' many' : '') + (items.length > 6 && items.some(i => i.now) ? ' has' : '')}, ...items.map(i => h('button', {className: i.now ? 'now' : '', disabled: !i.value, ariaLabel: i.name + ': ' + money(i.value), onclick: i.onclick},
    i.value > 0 && h('span', {className: 'n'}, short(i.value)), i.value > 0 && h('i', {style: '--part:' + i.value / top}), h('small', {}, i.label))));
}
const heading = (title, note, ...more) => h('div', {className: 'head'}, h('h3', {}, title), h('small', {}, note, ...more));

function monthView() {
  const all = ofMonth(month), list = spentOnly(all), coming = comingOnly(all), soon = sum(coming), spent = sum(list), b = budgetTotal(month), income = incomeOf(month);
  if (openGroup !== null) return groupPage(monthName(month), month, list, 1);
  const [y, m] = month.split('-').map(Number), days = new Date(y, m, 0).getDate(), today = new Date();
  const left = isoDate(today).slice(0, 7) === month ? days - today.getDate() + 1 : 0;
  const saving = sum(list.filter(e => groupOf(e.category) === 2));
  const fact = (label, value, cls = '') => h('div', {}, h('small', {}, label), h('b', {className: 'n ' + cls}, value));
  // Tháng đang chạy: khoản cố định chưa trả cũng là tiền sẽ chi, nên trừ trước.
  const unpaid = left ? unpaidFixeds() : [], reserved = sum(unpaid), rest = income - spent - reserved - soon;
  // Phần ngân sách để dành mà chưa để dành thì cũng không phải tiền để chi.
  const saved = list => sum(list.filter(x => groupOf(x.category) === 2)), toSave = Math.max(0, groupBudget(2, month) - saving - saved(coming) - saved(unpaid));
  const facts = [b > spent && left > 0 && fact('Chi được mỗi ngày', money(Math.floor(Math.max(0, b - spent - reserved - soon - toSave) / left / 1000) * 1000)),
    income > 0 && fact(spent > income ? 'Chi quá thu nhập' : rest < 0 ? 'Sẽ vượt thu nhập' : 'Thu nhập còn', money(Math.abs(spent > income ? income - spent : rest)), rest < 0 ? 'bad' : ''),
    income > 0 && fact('Đã để dành', (saving / income * 100).toLocaleString('vi-VN', {maximumFractionDigits: 1}) + '% thu nhập')].filter(Boolean);
  const weeks = WEEKS.filter(w => w[0] <= days).map(([a, end], i) => {
    const z = Math.min(end, days), from = month + '-' + pad(a), to = month + '-' + pad(z), has = e => e.date >= from && e.date <= to;
    return {now: has({date: isoDate(today)}), label: pad(a) + '–' + pad(z), name: 'Tuần ' + (i + 1) + ', ngày ' + pad(a) + ' đến ' + pad(z), value: sum(list.filter(has)), onclick: () => showDetail('Ngày ' + pad(a) + '–' + pad(z) + ' · ' + monthName(month), has)};
  });
  const lines = [(b > 0 || income > 0) && reservedLine(unpaid),
    soon > 0 && h('button', {className: 'versus held', onclick: () => showDetail('Sắp chi · ' + monthName(month), e => e.date.startsWith(month), true)}, h('span', {}, h('b', {}, 'Sắp chi ' + money(soon)), ' cho ' + coming.length + ' khoản đã ghi trước'), svg('M9 6l6 6-6 6')), compareLine(month, list)].filter(Boolean);
  const brief = facts.length + lines.length > 0 && h('div', {className: 'panel brief'}, facts.length > 0 && h('div', {className: 'facts'}, ...facts), lines.length > 0 && h('div', {className: 'lines'}, ...lines));
  return [monthNav(), spentHero(spent, b, 'Đặt ngân sách ở phần Ngân sách để so sánh', 'tháng'), brief,
    heading('Theo nhóm', list.length + ' khoản chi'), groupCards(list, month),
    spent > 0 && heading('Theo tuần', chartUnit(weeks)[1]), spent > 0 && columns(weeks)];
}

function yearView() {
  const all = S.expenses.filter(e => e.date.startsWith(year + '-')), list = spentOnly(all), coming = comingText(comingOnly(all)), total = sum(list);
  if (openGroup !== null) return groupPage('Năm ' + year, String(year), list, 12);
  const months = Array.from({length: 12}, (_, i) => {
    const id = year + '-' + pad(i + 1);
    return {now: isoDate(new Date()).startsWith(id), label: 'T' + (i + 1), name: 'Tháng ' + pad(i + 1), value: sum(list.filter(e => e.date.startsWith(id))), onclick: () => drill(() => { month = id; show('month'); })};
  }), active = months.filter(m => m.value).length;
  // Tháng này chưa hết nên không tính vào trung bình, trừ khi chỉ có mỗi tháng này.
  const full = months.filter(m => m.value && !m.now), some = full.length ? full : months.filter(m => m.value), average = active ? Math.round(some.reduce((n, m) => n + m.value, 0) / some.length / 1000) * 1000 : 0;
  const top = spentHero(total, budgetTotal(String(year)), active ? 'Chưa đặt ngân sách' : 'Chưa có khoản chi nào', 'năm');
  if (coming) top.append(coming);
  return [period('Năm ' + year, d => { year += d; render(); }, 'Năm'), top,
    total > 0 && heading('Theo tháng', chartUnit(months)[1]), total > 0 && columns(months),
    heading('Theo nhóm', active ? 'Trung bình ' + money(average) + '/tháng' : ''), groupCards(list, String(year))];
}

// Chỉ để thiết lập: thu nhập và ngân sách từng mục theo tháng, quý hoặc năm. Đã chi bao nhiêu thì xem ở Theo tháng, Theo năm.
function budgetView() {
  const shown = S.categories.filter(c => !c.hidden), hidden = S.categories.filter(c => c.hidden), inGroup = g => shown.filter(c => c.group === GROUPS[g]);
  const add = g => h('button', {className: 'line wide', onclick: () => openCat(null, GROUPS[g])}, 'Thêm mục chi');
  const amount = c => c.budget ? money(c.budget) + '/' + PERIODS[c.period].per : h('b', {className: 'set'}, 'Đặt');
  if (openGroup === HIDDEN) return [groupTitle('Mục đã ẩn'), hidden.length ? h('div', {className: 'panel'}, ...hidden.map(c => row(c.name, 'Bấm để dùng lại', null, () => { call('saveCategory', {...c, hidden: false}); reload(); })))
    : empty('Không có mục nào đang ẩn.')];
  if (openGroup !== null) return [groupTitle(GROUPS[openGroup]), h('p', {className: 'lead'}, 'Mỗi tháng ' + money(groupBudget(openGroup)) + ' · cả năm ' + money(groupBudget(openGroup, '', 12))),
    h('div', {className: 'panel'}, ...inGroup(openGroup).map(c => row(c.name, c.budget && c.period !== 'month' ? '≈ ' + money(budgetFor(c, 1)) + '/tháng' : '', amount(c), () => openCat(c), true))), add(openGroup)];
  const line = (name, dot, value, note) => h('span', {className: 'stat'}, h('span', {className: 'r'}, h('span', {}, dot && h('i', {className: 'dot ' + dot}), name), value && h('span', {className: 'n'}, value)), h('small', {}, note));
  const note = g => { const all = inGroup(g), unset = all.filter(c => !c.budget).length; return all.length + ' mục chi' + (unset ? ' · ' + unset + ' mục chưa đặt' : ''); };
  return [h('div', {className: 'panel'}, row('Thu nhập mỗi tháng', '', S.income ? money(S.income) : 'Chưa đặt', openIncome), extrasRow(), fixedRow(), kv('Ngân sách mỗi tháng', money(budgetTotal())), kv('Ngân sách cả năm', money(budgetTotal('', 12)))),
    heading('Theo nhóm', 'mỗi tháng', eye()), h('div', {className: 'cards'}, ...GROUPS.map((name, g) => card(g, line(name, 'g' + g, money(groupBudget(g)), note(g)))),
      hidden.length > 0 && card(HIDDEN, line('Mục đã ẩn', '', '', hidden.length + ' mục chi'))), add(1)];
}
