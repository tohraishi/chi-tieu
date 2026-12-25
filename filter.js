// Sổ chi và bộ lọc.
'use strict';
const MODES = {'Ngày': 'day', 'Tháng': 'month', 'Năm': 'year', 'Khoảng': 'range', 'Tất cả': 'all'};
// Tháng đang xem nằm ở biến month, dùng chung với Tổng quan.
const freshFilter = () => ({mode: 'month', day: isoDate(new Date()), year: new Date().getFullYear(), from: '', to: '', cats: new Set(), min: null, max: null, unit: 'nghìn đồng'});
let F = freshFilter();
const resetFilter = () => { F = freshFilter(); };
const fullDate = d => shortDate(d) + '.' + d.slice(0, 4);
const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

// Sau khi lưu, chuyển tới chỗ nhìn thấy khoản vừa lưu. made: khoản mới ghi; ô tìm kiếm hoặc bộ lọc đang che khoản đó thì bỏ đi.
// movedTo: tháng app tự chuyển tới, không phải tháng người dùng tự chọn xem.
let movedTo = '';
function showDate(date, made) {
  if (made && !(findExpenses(query.trim(), [made]).length && matches(made, {...F, mode: 'all'}))) { query = ''; F.cats = new Set(); F.min = F.max = null; }
  if (made && look() === 'calendar') openDay = date;
  if (F.mode !== 'month' && inPeriod(date, F)) return;
  if (F.mode !== 'month' || month !== date.slice(0, 7)) movedTo = date.slice(0, 7);
  F.mode = 'month'; month = date.slice(0, 7);
}
function periodName(f) {
  if (f.mode === 'day') return fullDate(f.day);
  if (f.mode === 'month') return 'Tháng ' + f.month.slice(5) + '.' + f.month.slice(0, 4);
  if (f.mode === 'year') return 'Năm ' + f.year;
  if (f.mode === 'all') return 'Tất cả thời gian';
  return f.from && f.to ? fullDate(f.from) + ' – ' + fullDate(f.to) : f.from ? 'Từ ' + fullDate(f.from) : f.to ? 'Đến ' + fullDate(f.to) : 'Tất cả thời gian';
}
const amountName = f => f.min != null && f.max != null ? money(f.min) + ' – ' + money(f.max) : f.min != null ? 'Từ ' + money(f.min) : 'Đến ' + money(f.max);

function ledgerNav() {
  if (F.mode === 'month') return monthNav();
  if (F.mode === 'year') return period('Năm ' + F.year, d => { F.year += d; render(); }, 'Năm');
  if (F.mode === 'day') return period(WEEKDAYS[new Date(F.day + 'T00:00:00').getDay()] + ', ' + fullDate(F.day), d => {
    const [y, m, n] = F.day.split('-').map(Number); F.day = isoDate(new Date(y, m - 1, n + d)); render();
  }, 'Ngày');
  return h('div', {className: 'period plain'}, h('h1', {}, periodName(F)));
}

// Trả về hàm lấy hóa đơn chung, ảnh và dòng chữ nhỏ của một khoản chi.
function expenseNotes() {
  const billOf = new Map(S.bills.filter(b => b.expenseId).map(b => [b.expenseId, b]));
  return (e, countPhotos) => {
    const bill = billOf.get(e.id), photos = (bill || e).photos;
    return {bill, photos, text: [(bill || e).refund > 0 && 'Đã hoàn ' + money((bill || e).refund), e.kind === 'Cố định' && 'Cố định', e.note, bill && 'Chia từ ' + money(bill.total), countPhotos && photos.length && photos.length + ' ảnh'].filter(Boolean).join(' · ')};
  };
}
// total: cách cộng tiền của danh sách.
function dayHead(date, list, total = sum) {
  const today = isoDate(new Date());
  return h('div', {className: 'day' + (today === date ? ' now' : '')}, h('span', {}, today === date && h('b', {}, 'Hôm nay'), date > today && total === sum && h('b', {className: 'soon'}, 'Sắp chi'), WEEKDAYS[new Date(date + 'T00:00:00').getDay()] + ', ' + (date.slice(0, 4) === today.slice(0, 4) ? shortDate(date) : fullDate(date))), list.length > 1 && h('span', {className: 'n'}, money(total(list))));
}
// Một trang sổ liền: các ngày cách nhau bằng đường kẻ. row trả về một dòng hoặc mảng dòng.
const dayBook = (items, row, cls = 'panel', total = sum) => h('div', {className: 'book'}, ...[...groupBy(items, e => e.date)].flatMap(([date, list]) => [dayHead(date, list, total), h('div', {className: cls}, ...list.flatMap(row))]));
// Các khoản chi trong Sổ chi, xếp theo ngày. Bấm vào khoản để sửa. withToday: hôm nay chưa ghi gì thì vẫn có một dòng để thấy và bấm ghi.
function expenseList(items, withToday = false) {
  const notes = expenseNotes(), days = [...groupBy(items, e => e.date)], today = addDays(0);
  if (withToday && !days.some(([d]) => d === today)) { const at = days.findIndex(([d]) => d < today); days.splice(at < 0 ? days.length : at, 0, [today, []]); }
  const row = e => {
    const {bill, text} = notes(e, true);
    return h('button', {className: 'item', onclick: () => bill ? openBill(bill) : openEntry(e)}, icon(e.category), h('span', {}, e.description || e.category, text && h('small', {}, text)), h('span', {className: 'n'}, money(e.amount)));
  };
  return [h('div', {className: 'book'}, ...days.flatMap(([date, list]) => [dayHead(date, list), h('div', {className: 'panel lazy', style: '--rows:' + (list.length || 1)},
    ...(list.length ? list.map(row) : [h('button', {className: 'item', onclick: () => openEntry()}, h('span', {className: 'ico sign', ariaHidden: 'true'}, svg('M12 5v14M5 12h14')), h('span', {}, 'Chưa ghi khoản nào', h('small', {}, 'Bấm để ghi khoản chi hôm nay')))]))]))];
}

// Nút Lọc và các điều kiện đang lọc, dùng chung cho Sổ chi và Chia tiền.
const dropChip = (label, drop) => h('button', {ariaLabel: 'Bỏ lọc ' + label, onclick: () => { drop(); render(); }}, label, svg(X));
const filterButton = (chips, open) => h('button', {className: 'line' + (chips.length ? ' on' : ''), onclick: open}, svg('M4 6h16M7 12h10M10 18h4'), chips.length ? 'Lọc (' + chips.length + ')' : 'Lọc');

function ledger() {
  const all = S.expenses.filter(e => matches(e, {...F, month})), list = h('div');
  const narrowed = F.cats.size > 0 || F.min != null || F.max != null;
  const draw = () => {
    const q = query.trim(), shown = findExpenses(q, all);
    const parts = [];
    if (shown.length && q) parts.push(h('p', {className: 'lead', style: 'margin:10px 0 0'}, shown.length + ' khoản, tổng ' + money(sum(shown))));
    parts.push(...(shown.length ? {list: () => expenseList(shown, !q && !narrowed && F.mode === 'month' && month === addDays(0).slice(0, 7)), calendar: () => calendarLook(shown), chart: () => { const done = spentOnly(shown); return chartLook(done.length ? done : shown); }}[look()]() : []));
    if (!shown.length) parts.push(empty(q || narrowed || F.mode !== 'month' ? 'Không có khoản nào khớp.' : 'Tháng này chưa có khoản chi nào. Bấm dấu + để ghi khoản đầu tiên.'),
      !S.expenses.length && h('p', {style: 'text-align:center'}, h('button', {className: 'text', onclick: pickExcel}, 'Nhập dữ liệu từ file Excel')));
    list.replaceChildren(...parts.filter(Boolean));
  };
  draw();
  const done = spentOnly(all), total = sum(done), coming = comingText(comingOnly(all)), b = F.mode === 'month' && !narrowed ? budgetTotal(month) : 0;
  const chips = [F.mode !== 'month' && dropChip(periodName(F), () => { F.mode = 'month'; }), ...[...F.cats].map(c => dropChip(c, () => F.cats.delete(c))),
    (F.min != null || F.max != null) && dropChip(amountName(F), () => { F.min = F.max = null; })].filter(Boolean);
  const top = b > 0 ? spentHero(total, b, '', 'tháng') : hero('', 'Đã chi', total, ['Số khoản', String(done.length)]);
  if (coming) top.append(coming);
  return [ledgerNav(), top, h('div', {className: 'tops'}, planNote(), inboxNote()),
    S.expenses.length > 0 && h('div', {className: 'find'},
      h('input', {type: 'search', placeholder: 'Tìm khoản chi', ariaLabel: 'Tìm khoản chi', value: query, oninput: e => { query = e.target.value; inFull(draw); }}),
      filterButton(chips, () => openFilter(false)), lookButton()),
    chips.length > 0 && h('div', {className: 'active'}, ...chips),
    list];
}

// sharing: đang lọc ở Chia tiền (thời gian, tên) thay vì ở Sổ chi (thời gian, mục chi, khoảng tiền).
function openFilter(sharing) {
  let d = sharing ? {...SF, who: new Set(SF.who)} : {...F, month, cats: new Set(F.cats)};
  const dates = sharing ? [...S.bills.map(b => b.date), ...S.trips.flatMap(t => [t.start, t.end])] : S.expenses.map(e => e.date);
  $('filterTitle').textContent = sharing ? 'Lọc chia tiền' : 'Lọc khoản chi';
  $('fWhat').textContent = sharing ? 'Tên' : 'Mục chi'; $('fMoney').hidden = sharing;
  const years = () => { const now = new Date().getFullYear(), all = dates.map(x => +x.slice(0, 4)), out = []; for (let y = Math.max(now, d.year, +d.month.slice(0, 4), ...all); y >= Math.min(now, d.year, +d.month.slice(0, 4), ...all); y--) out.push(y); return out; };
  const pickOne = (label, options, value, set) => optionField(h('button', {type: 'button', className: 'pick drop'}), label, options, value, v => { set(v); count(); });
  const pickDate = (value, set, empty) => dateField(h('button', {type: 'button', className: 'pick'}), value, v => { set(v); count(); }, empty, Infinity);
  const read = id => { const v = $(id).value.trim(); return v ? parseAmount(v, UNITS[d.unit]) : null; };
  // Trả về câu báo lỗi, hoặc '' nếu bộ lọc hợp lệ.
  const problem = () => {
    if (!sharing) { d.min = read('fMin'); d.max = read('fMax'); }
    if (d.mode === 'day' && !d.day) return 'Hãy chọn ngày.';
    if (d.mode === 'range' && d.from && d.to && d.from > d.to) return 'Ngày bắt đầu đang sau ngày kết thúc.';
    if (Number.isNaN(d.min) || Number.isNaN(d.max)) return 'Khoảng tiền chưa đúng.';
    if (d.min != null && d.max != null && d.min > d.max) return 'Số tiền "Từ" đang lớn hơn "Đến".';
    return '';
  };
  const count = () => {
    const bad = problem();
    $('fOk').textContent = bad ? 'Xem kết quả' : 'Xem ' + (sharing ? siftCount(d) : S.expenses.filter(e => matches(e, d)).length + ' khoản');
  };
  const drawWhen = () => $('fWhen').replaceChildren(...{
    day: () => [pickDate(d.day, v => d.day = v)],
    month: () => [pickOne('Tháng', Array.from({length: 12}, (_, i) => [pad(i + 1), 'Tháng ' + pad(i + 1)]), d.month.slice(5), v => d.month = d.month.slice(0, 5) + v), pickOne('Năm', years().map(y => [y, 'Năm ' + y]), d.month.slice(0, 4), v => d.month = v + d.month.slice(4))],
    year: () => [pickOne('Năm', years().map(y => [y, 'Năm ' + y]), d.year, v => d.year = +v)],
    range: () => [pickDate(d.from, v => d.from = v, 'Từ ngày'), pickDate(d.to, v => d.to = v, 'Đến ngày')],
    all: () => []
  }[d.mode]());
  const drawCats = () => sharing ? showNames($('fCat'), [...d.who]) : showCategory($('fCat'), [...d.cats], 'Mọi mục');
  $('fCat').onclick = () => {
    if (sharing) return openPicker('Lọc theo tên', allNames().sort((a, b) => a.localeCompare(b, 'vi')), new Set(d.who), 'Mọi người', v => { d.who = v; drawCats(); count(); }, avatar);
    const used = new Set(S.expenses.map(e => e.category)), cats = pickableCategories('').concat(S.categories.filter(c => c.hidden && used.has(c.name)).map(c => c.name));
    openPicker('Lọc theo mục chi', cats, new Set(d.cats), 'Mọi mục', v => { d.cats = v; drawCats(); count(); });
  };
  const fill = () => {
    choose($('fMode'), Object.keys(MODES), () => Object.keys(MODES).find(k => MODES[k] === d.mode), v => { d.mode = MODES[v]; drawWhen(); count(); });
    $('fMin').value = d.min == null ? '' : formatAmount(d.min, UNITS[d.unit]); $('fMax').value = d.max == null ? '' : formatAmount(d.max, UNITS[d.unit]);
    optionField($('fUnit'), 'Đơn vị', Object.keys(UNITS), d.unit, u => { d.unit = u; count(); });
    drawWhen(); drawCats(); count();
  };
  $('fMin').oninput = $('fMax').oninput = e => { capAmount(e.target, s => parseAmount(s, UNITS[d.unit]), MAX_INPUT); count(); };
  $('fReset').onclick = () => { d = sharing ? freshSift() : {...freshFilter(), month: isoDate(new Date()).slice(0, 7)}; $('filter').querySelector('.err').textContent = ''; fill(); };
  fill();
  submit('filter', () => { const bad = problem(); if (bad) throw new Error(bad); if (sharing) SF = d; else { ({month, ...F} = d); movedTo = ''; } });
  $('filter').querySelector('.body').scrollTop = 0; document.activeElement.blur();
}
