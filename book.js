// Trình bày file Excel: cả app (appSheets) và một chuyến đi (tripSheets). Bảng số liệu lấy từ tables.js.
'use strict';
const INK = {text: '1F2A25', mute: '6B7A73', good: '067A50', goodTint: 'E3F3EB', bad: 'C62828', badTint: 'FDECEA', near: '8A5A00', nearTint: 'FFF4D6', ask: 'FFFAE8'};
const GROUP_INK = [['1D5FAE', 'E6F1FD'], ['A82E70', 'FDEAF4'], ['067A50', 'D2F4E4']]; // theo thứ tự GROUPS, cùng màu với các nhóm trong app
const MONEY = '#,##0', MONEY_D = '#,##0" đ";-#,##0" đ"';
const vnDate = d => d.split('-').reverse().join('.');
// Ô có kiểu riêng. f là công thức, v là kết quả đã tính sẵn.
const box = (v, style = {}, f = '') => ({cell: true, v, style, f});
const colName = x => String.fromCharCode(65 + x);
const BASE = {color: INK.text, line: '', indent: 1};
// Các màu còn lại pha từ màu chủ đạo đang chọn trong app, tính lại ở mỗi lần xuất.
function dip() {
  const from = TINTS[tintKey()][1], mix = (to, part) => [1, 3, 5].map(i => pad(Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - part) + to * part).toString(16))).join('').toUpperCase();
  Object.assign(INK, {main: mix(0, 0), deep: mix(0, .35), tint: mix(255, .89), card: mix(255, .945), line: mix(255, .86), note: mix(255, .87), bar: mix(255, .66)});
  BASE.line = INK.line;
}

// Dải tên trang ở hai dòng đầu.
const band = (cols, title, note) => [
  {h: 34, cells: Array.from({length: cols}, (_, x) => box(x ? '' : title, {fill: INK.main, color: 'FFFFFF', bold: true, size: 17, indent: x ? 0 : 1}))},
  {h: 22, cells: Array.from({length: cols}, (_, x) => box(x ? '' : note, {fill: INK.main, color: INK.note, size: 10, indent: x ? 0 : 1}))}];
const gap = (h = 10) => ({h, cells: []});
const partRow = text => ({h: 28, cells: [box(text, {bold: true, size: 13, color: INK.deep, indent: 1})]});
// Tên cột số nằm bên phải, thẳng với số bên dưới. pad: chừa chỗ cho nút lọc của Excel.
const headRow = (names, right = [], widths = [], pad = 1) => ({h: names.some((n, x) => n.length + 2 + pad * 2 > (widths[x] || 20)) ? 36 : 26, cells: names.map((n, x) => box(n, {bold: true, color: INK.deep, fill: n === 'Ý kiến' ? INK.nearTint : INK.tint, line: INK.main, wrap: true, indent: right.includes(x) ? pad : 1, align: right.includes(x) ? 'right' : 'left'}))});
// Các số chính, mỗi cột một ô: tên ở trên, số ở dưới. list: [tên, số, công thức, màu]
const cards = list => [
  {h: 22, cells: list.map(([name]) => box(name, {size: 10, color: INK.mute, fill: INK.card, side: 'FFFFFF', indent: 1}))},
  {h: 30, cells: list.map(([, v, f, color]) => box(v, {size: Math.abs(v) < 1e9 ? 13 : 10, bold: true, color: color || (v < 0 ? INK.bad : INK.text), fill: INK.card, side: 'FFFFFF', num: MONEY_D, align: 'left', indent: 1}, f))}];
// Chữ dài thì xuống dòng, nên hàng phải cao theo.
function bodyRow(cells, widths, low = 21) {
  const lines = cells.map((c, x) => c.style.wrap ? String(c.v).split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(part.length / (widths[x] - 2))), 0) : 1);
  return {h: Math.min(400, Math.max(low, Math.max(...lines) * 15 + 6)), cells};
}

// ----- Cả app: mỗi phần một trang, đọc ngược lại được bằng Nhập từ Excel -----
// note: dòng dưới tên trang. total: cột có tổng, tự đổi theo bộ lọc. look: kiểu riêng của từng ô.
const APP_PAGES = {
  'Khoản chi': {total: 3, note: s => s.expenses.length ? s.expenses.length + ' khoản, từ ' + vnDate(oldestFirst(s.expenses)[0].date) + ' đến ' + vnDate(oldestFirst(s.expenses).pop().date) : 'Chưa có khoản chi nào',
    look: (r, x) => x === 3 ? {bold: true} : x > 3 ? {color: INK.mute} : {}},
  'Ngân sách': {tab: '2A78D6', note: s => 'Tính theo tháng: ' + fullMoney(s.categories.reduce((n, c) => n + (c.hidden ? 0 : budgetFor(c, 1)), 0)),
    look: (r, x) => { const g = GROUP_INK[GROUPS.indexOf(r[1])]; return r[4] === YES ? {color: INK.mute} : x === 1 && g ? {color: g[0], fill: g[1]} : x === 2 ? {bold: true} : {}; }},
  'Ngân sách trước đây': {tab: '2A78D6', note: () => 'Các mức đã đổi, vẫn dùng khi xem lại những tháng cũ', look: (r, x) => x === 3 ? {bold: true} : {}},
  'Thu nhập thêm': {note: s => s.extras.length + ' khoản, chỉ cộng vào thu nhập của tháng đó', look: (r, x) => x === 2 ? {bold: true} : {}},
  'Chia tiền': {tab: 'DD5A17', note: s => { const d = openDebts(s); return 'Bạn bè còn thiếu ' + fullMoney(d.lent) + ' · Tôi còn nợ ' + fullMoney(d.owed); },
    first: (r, last) => !last || r[0] !== last[0], same: 7,
    look: (r, x) => x === 9 ? (r[9] ? {color: INK.good} : {fill: INK.nearTint}) : x === 8 ? {bold: true} : {}},
  'Nhắc nợ': {tab: 'D6336C', note: s => s.reminders.length + ' lịch nhắc'},
  'Lịch hẹn': {tab: '8E4EC6', note: s => s.events.length + ' lịch hẹn'},
  'Khoản cố định': {tab: '0B8286', note: s => s.fixed.length + ' khoản, mỗi tháng ' + fullMoney(monthlyFixed(s.fixed)), look: (r, x) => x === 1 ? {bold: true} : {}},
  'Chuyến đi': {tab: '0B7FB3', note: s => s.trips.length + ' chuyến. Bảng gọn của từng chuyến: mở chuyến đi trong app, phần Chia sẻ, bấm Xuất Google Sheets',
    first: (r, last) => !last || r[0] !== last[0], same: 4,
    look: (r, x, first) => first ? {fill: INK.tint, bold: x < 5} : x === 4 ? {color: INK.main} : x === 6 ? {bold: true} : {}}
};
const openDebts = s => { const left = owe => sum(s.bills.filter(b => !!b.owe === owe).flatMap(b => b.shares).filter(x => !x.paidOn)); return {lent: left(false), owed: left(true)}; };

function dataPage(name, s) {
  const t = TABLES[name], page = APP_PAGES[name], list = t.rows(s), widths = t.widths.map((w, x) => /\(đ\)$/.test(t.head[x]) ? w + 4 : w + 2), cols = t.head.length, start = 5, end = start + list.length - 1;
  const right = t.head.map((n, x) => /\((đ|phút)\)$/.test(n) ? x : -1).filter(x => x >= 0);
  // Dòng 3: thu nhập ở trang Ngân sách, hoặc tổng của cột tiền.
  const top = t.top ? t.top(s)[0].map((v, x) => box(v, {bold: !!x, color: x ? INK.text : INK.mute, num: x ? MONEY_D : '', align: 'left', indent: 1})) : [];
  if (page.total && list.length) {
    const c = colName(page.total);
    top[page.total - 1] = box('Tổng đang hiện', {color: INK.mute, align: 'right', indent: 1});
    top[page.total] = box(list.reduce((n, r) => n + r[page.total], 0), {bold: true, size: 12, color: INK.main, num: MONEY, align: 'right', indent: 2}, 'SUBTOTAL(109,' + c + start + ':' + c + end + ')');
  }
  const rows = list.map((r, i) => {
    const first = page.first && page.first(r, list[i - 1]);
    return bodyRow(r.map((v, x) => box(v, {...BASE, wrap: typeof v === 'string', ...(page.same && !first && x < page.same ? {color: 'A3AFA9'} : {}), ...(first && i ? {top: INK.mute} : {}), ...(page.look ? page.look(r, x, first) : {}), indent: right.includes(x) ? 2 : 1, align: right.includes(x) ? 'right' : 'left'})), widths);
  });
  return {name, tab: page.tab || INK.main, widths, freeze: 4, filter: list.length ? 'A4:' + colName(cols - 1) + end : '', rows: [...band(cols, name, page.note(s)), {h: top.length ? 26 : 8, cells: Array.from(top, c => c || box(''))}, headRow(t.head, right, widths, 2), ...rows]};
}

function appSheets(s) {
  dip();
  // Khoản chi và Ngân sách luôn có; phần nào trống thì không cần trang riêng.
  const pages = Object.keys(TABLES).filter(n => n === 'Khoản chi' || n === 'Ngân sách' || TABLES[n].rows(s).length).map(n => dataPage(n, s));
  const month = addDays(0).slice(0, 7), label = m => m.slice(5) + '.' + m.slice(0, 4), groupOf = new Map(s.categories.map(c => [c.name, c.group])), widths = [27, 21, 21, 21, 21];
  const done = spentOnly(s.expenses), inMonth = done.filter(e => e.date.startsWith(month)), spent = sum(inMonth), budget = s.categories.reduce((n, c) => n + (c.hidden ? 0 : budgetFor(c, 1)), 0), debts = openDebts(s);
  const rows = [...band(5, 'Sổ chi tiêu', 'Số liệu lúc xuất file, ngày ' + vnDate(addDays(0))), gap(),
    ...cards([['Đã chi tháng ' + label(month), spent], ['Ngân sách tháng', budget], ['Ngân sách còn', budget - spent], ['Bạn bè còn thiếu', debts.lent], ['Tôi còn nợ', debts.owed]]), gap()];
  // Thu nhập còn: đã trừ khoản cố định chưa trả và khoản ghi trước, giống ô cùng tên ở Tổng quan của app.
  const income = incomeOf(month), unpaid = sum(unpaidFixeds()), soon = sum(comingOnly(ofMonth(month)));
  if (income > 0) rows.push(...cards([['Thu nhập tháng ' + label(month), income], ['Cố định chưa trả', unpaid], ['Sắp chi, đã ghi trước', soon], ['Thu nhập còn', income - spent - unpaid - soon], ['Đã để dành', sum(inMonth.filter(e => groupOf.get(e.category) === GROUPS[2]))]]), gap());
  const bars = [], cell = (v, style = {}) => box(v, {...BASE, ...(typeof v === 'number' ? {num: MONEY, align: 'right'} : {}), ...style});

  const months = [...groupBy(done, e => e.date.slice(0, 7))].sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 12);
  if (months.length) {
    rows.push(partRow('Chi theo tháng'), headRow(['Tháng', ...GROUPS, 'Tổng chi'], [1, 2, 3, 4]));
    bars.push('E' + (rows.length + 1) + ':E' + (rows.length + months.length));
    months.forEach(([m, list]) => rows.push({h: 21, cells: [cell(label(m)), ...GROUPS.map(g => cell(sum(list.filter(e => (groupOf.get(e.category) || GROUPS[1]) === g)))), cell(sum(list), {bold: true})]}));
    rows.push(gap());
  }
  const used = s.categories.map(c => ({c, spent: sum(inMonth.filter(e => e.category === c.name)), budget: c.hidden ? 0 : budgetFor(c, 1)})).filter(x => x.spent || x.budget && !x.c.hidden).sort((a, b) => b.spent - a.spent);
  if (used.length) {
    rows.push(partRow('Mục chi tháng ' + label(month)), headRow(['Mục chi', 'Nhóm', 'Đã chi (đ)', 'Ngân sách tháng (đ)', 'Còn lại (đ)'], [2, 3, 4]));
    bars.push('C' + (rows.length + 1) + ':C' + (rows.length + used.length));
    used.forEach(x => {
      const g = GROUP_INK[GROUPS.indexOf(x.c.group)], left = x.budget - x.spent, over = x.budget && left < 0;
      rows.push({h: 21, cells: [cell(x.c.name), cell(x.c.group, g ? {color: g[0], fill: g[1]} : {}), cell(x.spent, {bold: true}), cell(x.budget || 'Chưa đặt', {align: 'right', color: x.budget ? INK.text : INK.mute}), cell(x.budget ? left : '', over ? {color: INK.bad, fill: INK.badTint, bold: true} : {})]});
    });
    rows.push(gap());
  }
  rows.push(partRow('Trong file này có'), ...pages.map(p => ({h: 21, link: p.name, cells: [cell(p.name, {color: INK.main, under: true}), ...[TABLES[p.name].rows(s).length + ' dòng', '', '', ''].map(v => cell(v, {color: INK.mute}))]})));
  return [{name: 'Tổng quan', tab: INK.deep, widths, rows, bars}, ...pages];
}

// ----- Một chuyến đi, để đưa lên Google Sheets cho cả nhóm xem và ghi ý kiến. me: tên hiện thay cho "Tôi" -----
function tripSheets(t, me) {
  dip();
  const s = tripSums(t), name = id => id && t.members.find(m => m.id === id).me ? me : nameIn(t, id), count = t.members.length;
  const person = p => name(p.m.id) + (p.m === s.keeper ? ' (thủ quỹ)' : ''), days = 'Từ ' + vnDate(t.start) + ' đến ' + vnDate(t.end), askNote = 'Mọi người ghi góp ý vào cột Ý kiến màu vàng';
  const cell = (v, style = {}, f = '') => box(v, {...BASE, wrap: typeof v === 'string', ...(typeof v === 'number' ? {num: MONEY, align: 'right'} : {}), ...style}, f), say = () => cell('', {fill: INK.ask, wrap: true});
  const total = (cells, h = 26) => ({h, cells: cells.map(([v, f = '']) => box(v, {bold: true, color: INK.deep, fill: INK.tint, top: INK.main, indent: 1, ...(typeof v === 'number' ? {num: MONEY, align: 'right'} : {})}, f))});
  const add = (x, from, n) => 'SUM(' + colName(x) + from + ':' + colName(x) + (from + n - 1) + ')', out = [];

  // Mỗi bảng: hai dòng tên, một dòng cách, dòng tên cột, rồi số liệu từ dòng 5.
  const page = (title, note, tab, head, right, widths, body, last) => out.push({name: title, tab, widths, freeze: 4, rows: [...band(head.length, title, note), gap(8), headRow(head, right, widths), ...body.map(cells => bodyRow(cells, widths, 24)), total(last)]});
  // Khoản dự chi nào đã ghi chi thì kèm số thật, như trong app. Khoản chi không có trong dự chi gộp một dòng, để tổng khớp với trang Đã chi.
  const real = p => sum(t.costs.filter(c => c.plan === p.id)), extra = s.spent - sum(t.plan.map(p => ({amount: real(p)}))), linked = extra < s.spent, items = t.plan.length + (linked && extra > 0 ? 1 : 0);
  if (t.plan.length) page('Dự chi', t.title + ' · ' + askNote, 'DD5A17', ['Khoản dự chi', 'Mục chi', 'Người chi', 'Tính cho', 'Đơn giá (đ)', 'Thành tiền (đ)', ...(linked ? ['Đã chi (đ)'] : []), 'Ý kiến'], linked ? [4, 5, 6] : [4, 5], [28, 20, 16, 12, 15, 17, ...(linked ? [17] : []), 42],
    [...t.plan.map((p, i) => [cell(p.title, {bold: true}), cell(p.category), cell(name(p.by)), cell(p.each ? EACH : ALL), cell(p.amount), cell(planned(t, p), {bold: true}, 'E' + (5 + i) + (p.each ? '*' + count : '')), ...(linked ? [cell(real(p) || '')] : []), say()]),
      ...(items > t.plan.length ? [[cell('Ngoài dự chi', {color: INK.mute}), ...['', '', '', '', ''].map(v => cell(v)), cell(extra), say()]] : [])],
    [['Tổng'], [''], [''], [''], [''], [s.plan, add(5, 5, items)], ...(linked ? [[s.spent, add(6, 5, items)]] : []), ['']]);
  if (t.costs.length) {
    page('Đã chi', t.title + ' · ' + askNote, '2A78D6', ['Ngày chi', 'Khoản chi', 'Mục chi', 'Số tiền (đ)', 'Người chi', 'Chia cho', 'Ý kiến'], [3], [13, 28, 20, 17, 16, 28, 42],
      oldestFirst(t.costs).map(c => [cell(dated(c.date), {align: 'left'}), cell(c.title, {bold: true}), cell(c.category), cell(c.amount, {bold: true}), cell(name(c.by)), cell(c.who.length ? c.who.map(name).join(', ') : ALL), say()]),
      [['Tổng'], [''], [''], [s.spent, add(3, 5, t.costs.length)], [''], [''], ['']]);
    // Mỗi cột: tên, độ rộng, số của từng người, kiểu ô. Tiền đưa nhau sau khi chốt chỉ có cột riêng khi đã có người đưa.
    const cols = [['Phần chịu (đ)', 17, p => p.share], ['Đã đóng và ứng (đ)', 22, p => p.paid + p.own], s.people.some(p => p.got) && ['Đã trả sau khi chốt (đ)', 26, p => p.got], ['Đưa thêm (đ)', 17, p => Math.max(0, p.left), {bold: true, color: INK.near, fill: INK.nearTint}], ['Nhận lại (đ)', 17, p => Math.max(0, -p.left), {bold: true, color: INK.good, fill: INK.goodTint}]].filter(Boolean);
    page(t.closed ? 'Chia tiền' : 'Chia tiền (tạm tính)', t.title + ' · Đưa thêm và nhận lại đều qua thủ quỹ ' + name(s.keeper.id), '8E4EC6', ['Thành viên', ...cols.map(c => c[0]), 'Ý kiến'], cols.map((c, x) => x + 1), [27, ...cols.map(c => c[1]), 42],
      s.people.map(p => [cell(person(p), {bold: true}), ...cols.map(([, , of, look], x) => cell(of(p) || (x < 2 ? 0 : ''), of(p) && look || {})), say()]),
      [['Tổng'], ...cols.map(([, , of], x) => [s.people.reduce((n, p) => n + of(p), 0), add(x + 1, 5, count)]), ['']]);
  }

  // Trang đầu. Các số chính lấy từ những trang sau, nên sửa số ở đó thì trang này đổi theo.
  const rows = [...band(5, t.title, days + ' · ' + count + ' người · Thủ quỹ: ' + name(s.keeper.id) + (t.closed ? ' · Đã chốt' : '')), gap()], merges = [];
  if (t.note) { rows.push(bodyRow([box(t.note, {wrap: true, indent: 1})], [104])); merges.push('A' + rows.length + ':E' + rows.length); rows.push(gap()); }
  const at = rows.length + 2, from = at + 4, end = from + count, plan = "'Dự chi'!F" + (5 + items), spent = "'Đã chi'!D" + (5 + t.costs.length);
  // Ô và cột nào không có gì để nói thì bỏ, như trong app: chuyến không có dự chi, không thu quỹ, hoặc đã chốt nên không thu nữa.
  const fund = s.expect > 0 && !t.closed, cols = [fund && ['Dự thu (đ)', 'expect'], (fund || s.paid !== 0) && ['Đã đóng quỹ (đ)', 'paid'], (s.people.some(p => p.own) || !fund && !s.paid) && ['Đã ứng trả (đ)', 'own'], fund && ['Còn phải đóng (đ)', 'wait']].filter(Boolean);
  const col = key => { const x = cols.findIndex(c => c[1] === key); return x < 0 ? '' : colName(x + 1); }, both = row => ['paid', 'own'].map(col).filter(Boolean).map(c => c + row);
  const top = [s.plan > 0 && ['Dự chi', s.plan, plan], s.plan > 0 && ['Mỗi người khoảng', s.perHead, 'ROUNDUP(A' + at + '/' + count + ',-3)'], ['Đã chi', s.spent, t.costs.length ? spent : ''],
    (fund || s.paid !== 0 || s.fund !== 0) && ['Quỹ còn', s.fund, both(end).join('+') + '-' + (s.plan > 0 ? 'C' : 'A') + at], fund && ['Còn phải đóng', s.wait, col('wait') + end, s.wait ? INK.near : INK.good]].filter(Boolean);
  const looks = {expect: () => ({num: '#,##0;-#,##0;"Không phải đóng"'}), wait: p => ({bold: true, ...(p.wait ? {color: INK.near, fill: INK.nearTint} : {color: INK.good}), num: '#,##0;-#,##0;"Đủ"'})};
  rows.push(...cards(top), gap(), partRow(fund ? 'Đóng quỹ' : 'Đã góp'), headRow(['Thành viên', ...cols.map(c => c[0])], cols.map((c, x) => x + 1)),
    ...s.people.map((p, i) => ({h: 24, cells: [cell(person(p), {bold: true}), ...cols.map(([, key]) => cell(p[key], looks[key] ? looks[key](p) : {}, key === 'wait' ? 'MAX(0,' + [col('expect') + (from + i), ...both(from + i)].join('-') + ')' : ''))]})),
    total([['Tổng'], ...cols.map(([, key], x) => [s.people.reduce((n, p) => n + p[key], 0), add(x + 1, from, count)])]), gap());
  if (out.length) rows.push(partRow('Xem chi tiết và góp ý'), ...out.map(p => ({h: 22, link: p.name, cells: [cell(p.name, {color: INK.main, under: true}), ...[p.name.startsWith('Chia') ? 'Ai đưa thêm, ai nhận lại. App tính lúc xuất file' : 'Ghi góp ý vào cột màu vàng', '', '', ''].map(v => cell(v, {color: INK.mute, wrap: false}))]})), gap(6));
  rows.push({h: 20, cells: [box('Cập nhật ngày ' + vnDate(addDays(0)), {size: 10, color: INK.mute, indent: 1})]});
  return [{name: 'Tổng quan', tab: INK.main, widths: [27, 20, 20, 20, 20], rows, merges}, ...out];
}

// ----- Ghi ra file .xlsx, trả về Uint8Array -----
// Mỗi trang: {name, tab, widths, rows: [{h, cells, link}], freeze, filter, bars, merges}
function writeXlsx(sheets) {
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const safe = v => String(v).replace(/[^\t\n\r\x20-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // Gom các kiểu giống nhau, mỗi loại trả về số thứ tự.
  const pool = (...start) => { const list = [...start], at = x => { let i = list.indexOf(x); if (i < 0) i = list.push(x) - 1; return i; }; return {list, at}; };
  const none = '<fill><patternFill patternType="none"/></fill>';
  const font = c => '<font>' + (c.bold ? '<b/>' : '') + (c.under ? '<u/>' : '') + '<sz val="' + (c.size || 11) + '"/><color rgb="FF' + (c.color || INK.text) + '"/><name val="Calibri"/><family val="2"/></font>';
  const edge = (side, color) => color ? '<' + side + ' style="thin"><color rgb="FF' + color + '"/></' + side + '>' : '<' + side + '/>';
  const fonts = pool(font({})), fills = pool(none, '<fill><patternFill patternType="gray125"/></fill>'), borders = pool('<border><left/><right/><top/><bottom/><diagonal/></border>'), nums = pool(), xfs = pool('<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>');
  const styleOf = (c, date) => {
    const num = date ? (date.length > 10 ? 'dd.mm.yyyy hh:mm' : 'dd.mm.yyyy') : c.num;
    return xfs.at('<xf numFmtId="' + (num ? 164 + nums.at(num) : 0) + '" fontId="' + fonts.at(font(c)) + '" fillId="' + fills.at(c.fill ? '<fill><patternFill patternType="solid"><fgColor rgb="FF' + c.fill + '"/><bgColor indexed="64"/></patternFill></fill>' : none)
      + '" borderId="' + borders.at('<border>' + edge('left', c.side) + edge('right', c.side) + edge('top', c.top) + edge('bottom', c.line) + '<diagonal/></border>') + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"'
      + (c.align ? ' horizontal="' + c.align + '"' : c.indent ? ' horizontal="left"' : '') + (c.indent ? ' indent="' + c.indent + '"' : '') + (c.wrap ? ' wrapText="1"' : '') + '/></xf>');
  };
  const cell = ({v, style, f}, x, y) => {
    const date = v && v.date, open = '<c r="' + colName(x) + y + '" s="' + styleOf(typeof v === 'number' && !style.num ? {...style, num: MONEY} : style, date) + '"';
    if (v === '') return open + '/>';
    if (date) return open + '><v>' + (Date.parse(date.slice(0, 10) + 'T' + (date.slice(11) || '00:00') + 'Z') / 864e5 + 25569) + '</v></c>';
    if (typeof v === 'number') return open + '>' + (f ? '<f>' + safe(f) + '</f>' : '') + '<v>' + v + '</v></c>';
    return open + ' t="inlineStr"><is><t xml:space="preserve">' + safe(v) + '</t></is></c>';
  };
  const each = (list, make, wrap) => list && list.length ? (wrap ? '<' + wrap + '>' : '') + list.map(make).join('') + (wrap ? '</' + wrap + '>' : '') : '';
  const sheet = (t, i) => xml + '<worksheet xmlns="' + main + '"><sheetPr><tabColor rgb="FF' + t.tab + '"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0"' + (i ? '' : ' tabSelected="1"') + ' workbookViewId="0">'
    + (t.freeze ? '<pane ySplit="' + t.freeze + '" topLeftCell="A' + (t.freeze + 1) + '" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>'
    + each(t.widths, (w, x) => '<col min="' + (x + 1) + '" max="' + (x + 1) + '" width="' + w + '" customWidth="1"/>', 'cols')
    + '<sheetData>' + t.rows.map((r, y) => '<row r="' + (y + 1) + '" ht="' + r.h + '" customHeight="1">' + r.cells.map((c, x) => cell(c, x, y + 1)).join('') + '</row>').join('') + '</sheetData>'
    + (t.filter ? '<autoFilter ref="' + t.filter + '"/>' : '') + each(t.merges, m => '<mergeCell ref="' + m + '"/>', 'mergeCells')
    + each(t.bars, (range, n) => '<conditionalFormatting sqref="' + range + '"><cfRule type="dataBar" priority="' + (n + 1) + '"><dataBar minLength="0"><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF' + INK.bar + '"/></dataBar></cfRule></conditionalFormatting>')
    + each(t.rows.map((r, y) => r.link ? '<hyperlink ref="A' + (y + 1) + '" location="' + safe("'" + r.link + "'!A1") + '" display="' + safe(r.link) + '"/>' : '').filter(Boolean), x => x, 'hyperlinks')
    + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="' + (t.widths.length > 5 ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/></worksheet>';
  const body = sheets.map(sheet), type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  // Khi in, dòng tên cột lặp lại ở mỗi trang giấy.
  const titles = sheets.map((t, i) => t.freeze ? '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">' + safe("'" + t.name + "'!$" + t.freeze + ':$' + t.freeze) + '</definedName>' : '').filter(Boolean);
  const group = (tag, list) => '<' + tag + ' count="' + list.length + '">' + list.join('') + '</' + tag + '>';
  const files = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + type + 'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' + type + 'styles+xml"/>'
      + sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + type + 'worksheet+xml"/>').join('') + '</Types>',
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + rel + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<workbook xmlns="' + main + '" xmlns:r="' + rel + '"><sheets>' + sheets.map((t, i) => '<sheet name="' + safe(t.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets>' + each(titles, x => x, 'definedNames') + '</workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + rel + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('')
      + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + rel + '/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': '<styleSheet xmlns="' + main + '">' + group('numFmts', nums.list.map((n, i) => '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + safe(n) + '"/>')) + group('fonts', fonts.list) + group('fills', fills.list) + group('borders', borders.list)
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' + group('cellXfs', xfs.list) + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
  };
  body.forEach((text, i) => { files['xl/worksheets/sheet' + (i + 1) + '.xml'] = text; });
  const parts = zipParts(Object.entries(files).map(([name, text]) => [name, new TextEncoder().encode(text.startsWith('<?xml') ? text : xml + text)]));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => { out.set(p, at); return at + p.length; }, 0);
  return out;
}
