// Mỗi phần của app là một bảng: xuất ra Excel (mỗi bảng một trang) hoặc CSV, và đọc lại từ các file đó.
'use strict';
const KEEPER = 'Thủ quỹ'; // ghi ở cột Tính cho, dòng Thành viên
const TRIP = {open: 'Chuyến đi', closed: 'Đã chốt', member: 'Thành viên', plan: 'Dự chi', pay: 'Đóng quỹ', cost: 'Đã chi'};
const INCOME = 'Thu nhập', BUDGET = 'Ngân sách', monthCell = m => m.split('-').reverse().join('.');
const YES = 'Có', NO = 'Không', LENT = 'Tôi trả trước', OWED = 'Bạn bè trả hộ';
// Cách chia cả hóa đơn bạn bè trả hộ: "Tôi: 100000; Minh: 100000".
const partsText = s => s.parts.map(p => (p.person || ME).replace(/;/g, ',') + ': ' + p.amount).join('; ');
const partsFrom = v => clean(v).split(';').map(x => x.trim().match(/^(.+):\s*(\d{1,13})$/)).filter(Boolean).map(m => ({person: m[1] === ME ? '' : m[1], amount: +m[2]}));
// Ngày và giờ trong bảng, để Excel hiểu là ngày chứ không phải chữ. Chuỗi rỗng thì để ô trống.
const dated = date => date ? {date} : '';
const oldestFirst = list => [...list].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
// Số 0 nghĩa là chưa đặt thì để trống, đọc lại vẫn là 0.
const TABLES = {
  'Khoản chi': {head: ['Ngày', 'Mô tả', 'Mục chi', 'Số tiền (đ)', 'Phương thức', 'Tính chất', 'Ghi chú', 'Đã được hoàn (đ)'], widths: [12, 30, 22, 15, 15, 12, 30, 17],
    rows: s => oldestFirst(s.expenses).map(e => [dated(e.date), e.description, e.category, e.amount, e.method, e.kind, e.note, e.refund || ''])},
  'Ngân sách': {head: ['Mục chi', 'Nhóm', 'Ngân sách (đ)', 'Kỳ', 'Đang ẩn'], widths: [22, 20, 16, 12, 10],
    top: s => [['Thu nhập tháng:', s.income]], rows: s => s.categories.map(c => [c.name, c.group, c.budget || '', PERIODS[c.period].name, c.hidden ? YES : NO])},
  // Mức đã đổi: các tháng tới hết tháng ghi ở đây vẫn tính theo mức cũ.
  'Ngân sách trước đây': {head: ['Loại', 'Tên mục', 'Đến hết tháng', 'Mức cũ (đ)', 'Tính theo kỳ'], widths: [14, 22, 15, 16, 14],
    rows: s => [...(s.incomePast || []).map(p => [INCOME, '', monthCell(p.until), p.income, '']), ...s.categories.flatMap(c => (c.past || []).map(p => [BUDGET, c.name, monthCell(p.until), p.budget, PERIODS[p.period].name]))]},
  'Thu nhập thêm': {head: ['Tên thu nhập', 'Tính cho tháng', 'Số tiền nhận (đ)'], widths: [28, 16, 18],
    rows: s => [...(s.extras || [])].sort((a, b) => a.month.localeCompare(b.month) || a.id - b.id).map(x => [x.title, monthCell(x.month), x.amount])},
  // Mỗi người một dòng; các dòng cùng số hóa đơn là một hóa đơn.
  'Chia tiền': {head: ['Hóa đơn số', 'Ngày', 'Tên hóa đơn', 'Mục chi', 'Tổng hóa đơn (đ)', 'Phương thức', 'Ai trả trước', 'Bạn bè', 'Phần chia (đ)', 'Đã trả ngày', 'Có trong sổ chi', 'Hóa đơn được hoàn (đ)', 'Cả hóa đơn bạn bè trả hộ, chia cho'], widths: [11, 12, 26, 20, 17, 15, 16, 16, 15, 13, 15, 20, 36], added: 2,
    rows: s => oldestFirst(s.bills).flatMap((b, i) => [...groupBy(b.shares, x => x.person).values()].flat().map(x => [i + 1, dated(b.date), b.title, b.category, b.total, b.method, b.owe ? OWED : LENT, x.person, x.amount, dated(x.paidOn), b.expenseId ? YES : NO, b.refund || '', b.split ? partsText(b.split) : '']))},
  'Nhắc nợ': {head: ['Bạn bè', 'Nhắc lúc', 'Lặp lại', 'Đã nhắc ngày'], widths: [18, 18, 12, 14],
    rows: s => s.reminders.map(r => [r.person, dated(r.at), r.at ? REPEATS[r.repeat] : '', dated(r.sentOn)])},
  'Lịch hẹn': {head: ['Tên lịch hẹn', 'Giờ hẹn', 'Lặp lại', 'Báo trước (phút)', 'Dự kiến chi (đ)', 'Ghi chú', 'Đã ghi chi đến'], widths: [28, 18, 12, 16, 16, 30, 18],
    rows: s => s.events.map(e => [e.title, dated(e.at), REPEATS[e.repeat], e.lead < 0 ? 'Không báo' : e.lead, e.plan || '', e.note, dated(handledTo(e))])},
  'Khoản cố định': {head: ['Tên khoản', 'Số tiền mỗi kỳ (đ)', 'Mục chi', 'Phương thức', 'Ngày trả', 'Đã ghi đến tháng', 'Kỳ trả', 'Tháng trả'], widths: [26, 21, 22, 15, 12, 17, 14, 11],
    // File xuất từ bản trước: hai cột mang tên cũ, và chưa có hai cột cuối.
    before: {'Số tiền mỗi kỳ (đ)': 'Số tiền mỗi tháng (đ)', 'Ngày trả': 'Ngày trả hằng tháng'}, added: 2,
    rows: s => s.fixed.map(f => [f.title, f.amount || '', f.category, f.method, f.day, monthCell(f.done), EVERY[f.every], f.every > 1 ? f.month : ''])},
  // Các dòng cùng số là một chuyến. Cột Loại cho biết dòng đó là gì.
  // Không đặt tên cột là Ngày: parseBook sẽ tưởng đây là bảng khoản chi.
  'Chuyến đi': {head: ['Chuyến số', 'Tên chuyến đi', 'Từ ngày', 'Đến ngày', 'Loại', 'Nội dung', 'Số tiền (đ)', 'Mục chi', 'Ngày đóng hoặc chi', 'Người chi', 'Tính cho'], widths: [10, 26, 12, 12, 13, 28, 15, 20, 12, 14, 24],
    rows: s => s.trips.flatMap((t, i) => {
      const line = (kind, text, amount = '', category = '', date = '', by = '', to = '') => [i + 1, t.title, dated(t.start), dated(t.end), kind, text, amount, category, dated(date), by, to];
      return [line(t.closed ? TRIP.closed : TRIP.open, t.note), ...t.members.map(m => line(TRIP.member, m.name, m.expect < 0 ? 0 : m.expect || '', '', '', '', m === keeperOf(t) ? KEEPER : '')), ...t.plan.map(p => line(TRIP.plan, p.title, p.amount, p.category, '', nameIn(t, p.by), p.each ? EACH : ALL)),
        ...t.members.flatMap(m => m.pays.map(p => line(TRIP.pay, m.name, p.amount, '', p.date))),
        ...t.costs.map(c => line(TRIP.cost, c.title, c.amount, c.category, c.date, nameIn(t, c.by), c.who.length ? c.who.map(id => nameIn(t, id)).join('; ') : ALL))];
    })}
};
const tableCells = (t, s) => [...(t.top ? [...t.top(s), []] : []), t.head, ...t.rows(s)];

function tableCsv(t, s) {
  const cell = v => {
    if (v.date) return v.date.slice(0, 10).split('-').reverse().join('.') + v.date.slice(10);
    if (typeof v === 'number') return String(v);
    v = String(v);
    // Chữ bắt đầu bằng các dấu này có thể bị Excel hiểu là công thức.
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  };
  return '\ufeff' + tableCells(t, s).map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}

// ----- Đọc lại -----
// Dấu ngăn cách là phẩy, chấm phẩy hoặc tab, vì Excel tiếng Việt thường lưu CSV bằng chấm phẩy.
function readCsv(text) {
  text = text.replace(/^\ufeff/, '');
  const first = text.split(/\r?\n/).find(l => /\p{L}.*[,;\t]/u.test(l)) || '', mark = [',', ';', '\t'].map(c => [first.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
  const rows = [[]];
  let v = '', quoted = false;
  const end = () => { const t = v.replace(/^'(?=[=+\-@\t\r])/, ''); rows[rows.length - 1].push(/^(0|-?[1-9]\d{0,14})$/.test(t) ? +t : t); v = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') v += c; else if (text[i + 1] === '"') { v += c; i++; } else quoted = false; }
    else if (c === '"' && !v) quoted = true;
    else if (c === mark) end();
    else if (c === '\n') { end(); rows.push([]); }
    else if (c !== '\r') v += c;
  }
  end();
  return [{name: '', rows}];
}
async function readTables(file) {
  const buffer = await file.arrayBuffer(), start = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (start[0] === 0x50 && start[1] === 0x4b) return readXlsx(buffer);
  if (!/\.(csv|txt)$/i.test(file.name)) throw new Error('Hãy chọn file .xlsx hoặc .csv.');
  try { return readCsv(new TextDecoder('utf-8', {fatal: true}).decode(buffer)); } catch { throw new Error('File CSV này không ở dạng UTF-8. Hãy lưu lại thành CSV UTF-8 hoặc .xlsx.'); }
}

function cellTime(v) {
  if (typeof v === 'number') { const day = cellDate(v), m = Math.round(v % 1 * 1440); return day && m < 1440 ? day + ' ' + pad(Math.floor(m / 60)) + ':' + pad(m % 60) : null; }
  const [d, t] = clean(v).split(/\s+/), day = cellDate(d), m = (t || '').match(/^(\d{1,2}):(\d{2})(:\d{2})?$/);
  return day && m && +m[1] < 24 && +m[2] < 60 ? day + ' ' + pad(m[1]) + ':' + m[2] : null;
}
// Ô tháng: 11.2026 hoặc 11/2026. Excel có thể tự đổi 11/2026 thành ngày 1/11/2026, và 12.2030 thành số 12,203.
function cellMonth(v) {
  const m = clean(v).match(/^(\d{1,2})(?:\/(?=\d{4})|\.)(\d{3,4})$/);
  return m && +m[1] >= 1 && +m[1] <= 12 ? m[2].padEnd(4, '0') + '-' + pad(m[1]) : (cellDate(v) || '').slice(0, 7);
}
// Các bảng ngoài khoản chi, theo đúng tên cột mà app xuất ra. own: file do app xuất, nên số tiền luôn theo đồng.
function parseTables(sheets) {
  const out = {bills: [], reminders: [], events: [], fixed: [], trips: [], extras: [], categories: null, own: false, found: 0};
  let bad = 0;
  // Đọc từng dòng; make trả về null nếu dòng thiếu hoặc sai.
  const read = (name, make) => {
    const t = TABLES[name], names = x => [x, (t.before || {})[x]].filter(Boolean).map(y => y.toLowerCase());
    const at = findTable(sheets, ...t.head.slice(0, t.head.length - (t.added || 0)).map(x => ({test: h => names(x).includes(h.toLowerCase())})));
    if (!at) return [];
    out.found++; out.own = true;
    const cols = t.head.map(x => at.head.findIndex(y => names(x).includes(y.toLowerCase()))), made = [];
    for (const r of at.rows) {
      const cells = cols.map(i => (r || [])[i]);
      if (cells.every(v => clean(v) === '')) continue;
      const x = make(cells);
      x ? made.push(x) : bad++;
    }
    return made;
  };
  const whole = v => typeof v === 'number' && v > 0, repeat = v => Object.keys(REPEATS).find(k => REPEATS[k] === clean(v)) || '';
  const periodKey = v => Object.keys(PERIODS).find(k => PERIODS[k].name === clean(v)) || 'month';
  const maybe = (v, f) => clean(v) === '' ? '' : f(v); // ô trống thì để trống, sai thì null
  const budgets = read('Ngân sách', ([name, group, budget, period, hidden]) => clean(name) && GROUPS.includes(clean(group)) && {name: clean(name), group: clean(group), budget: Math.round(+budget) || 0,
    period: periodKey(period), hidden: clean(hidden) === YES});
  const olds = read('Ngân sách trước đây', ([kind, name, until, amount, period]) => {
    const x = {kind: clean(kind), name: clean(name), until: cellMonth(until), amount, period: periodKey(period)};
    return (x.kind === INCOME || x.kind === BUDGET && x.name) && x.until && typeof amount === 'number' && amount >= 0 && x;
  }).sort((a, b) => a.until.localeCompare(b.until));
  if (olds.length) {
    out.incomePast = olds.filter(x => x.kind === INCOME).map(x => ({until: x.until, income: Math.round(x.amount)}));
    budgets.forEach(c => { c.past = olds.filter(x => x.kind === BUDGET && x.name === c.name).map(x => ({until: x.until, budget: Math.round(x.amount), period: x.period})); });
  }
  if (budgets.length) out.categories = budgets;
  out.extras = read('Thu nhập thêm', ([title, month, amount]) => { const x = {title: clean(title), month: cellMonth(month), amount}; return x.month && whole(amount) && {...x, amount: Math.round(amount)}; });
  const lines = read('Chia tiền', ([no, date, title, category, total, method, who, person, amount, paid, log, back, cut]) => {
    const x = {no: clean(no), date: cellDate(date), title: clean(title), category: clean(category), total, method: clean(method), owe: clean(who) === OWED, person: clean(person), amount, paidOn: maybe(paid, cellDate), log: clean(log) === YES, refund: typeof back === 'number' && back > 0 ? Math.round(back) : 0, parts: partsFrom(cut)};
    return x.date && x.category && x.person && x.paidOn !== null && whole(total) && whole(amount) && x;
  });
  for (const list of groupBy(lines, x => [x.no, x.date, x.title, x.total, x.owe].join('\u0001')).values()) {
    const {no, person, amount, paidOn, parts, ...b} = list[0], mine = parts.find(p => !p.person), shares = list.map(x => ({person: x.person, amount: x.amount, paidOn: x.paidOn})), all = sum(shares);
    if (b.owe ? shares.some(s => s.person !== person) || all !== b.total : all > b.total) { bad += list.length; continue; }
    // Phần của mình phải khớp với khoản nợ, không thì bỏ cách chia và chỉ giữ khoản nợ.
    const split = b.owe && parts.length > 1 && mine && mine.amount === b.total && parts.every(p => p.amount > 0) ? {total: sum(parts), parts} : null;
    out.bills.push({...b, split, shares, mine: b.owe ? b.total : b.total - all, photos: []});
  }
  out.reminders = read('Nhắc nợ', ([person, at, again, sent]) => {
    const x = {person: clean(person), at: maybe(at, cellTime), repeat: repeat(again), sentOn: maybe(sent, cellDate)};
    return x.person && x.at !== null && x.sentOn !== null && (x.at || x.sentOn) && x;
  });
  out.events = read('Lịch hẹn', ([title, at, again, lead, plan, note, done]) => {
    const x = {title: clean(title), at: cellTime(at), repeat: repeat(again), lead: typeof lead === 'number' ? lead : -1, plan: Math.round(+plan) || 0, note: clean(note), done: maybe(done, cellTime)};
    return x.title && x.at && x.plan >= 0 && x.done !== null && x;
  });
  out.fixed = read('Khoản cố định', ([title, amount, category, method, day, done, every, turn]) => {
    const month = cellMonth(done);
    const x = {title: clean(title), amount: Math.round(+amount) || 0, category: clean(category), method: clean(method), day: +day, every: +Object.keys(EVERY).find(k => EVERY[k] === clean(every)) || 1, month: turn >= 1 && turn <= 12 ? Math.round(turn) : 1, done: month, spent: 0};
    return x.title && x.category && x.amount >= 0 && x.day >= 1 && x.day <= 31 && x.day % 1 === 0 && (month || !clean(done)) && x;
  });
  const parts = read('Chuyến đi', ([no, title, start, end, kind, text, amount, category, date, by, to]) => {
    const x = {no: clean(no), title: clean(title), start: cellDate(start), end: cellDate(end), kind: Object.keys(TRIP).find(k => TRIP[k] === clean(kind)), text: clean(text), amount: maybe(amount, v => typeof v === 'number' ? Math.round(v) : null), category: clean(category), date: maybe(date, cellDate), by: clean(by), to: clean(to)};
    const money = x.amount > 0 || x.kind === 'pay' && x.amount < 0;
    return x.title && x.start && x.end >= x.start && x.kind && x.amount !== null && x.date !== null && ({member: x.text, plan: money && x.category, pay: money && x.date, cost: money && x.category && x.date}[x.kind] ?? true) && x;
  });
  for (const list of groupBy(parts, x => [x.no, x.title, x.start, x.end].join('\u0001')).values()) {
    const of = kind => list.filter(x => x.kind === kind), {title, start, end} = list[0], top = list.find(x => x.kind === 'open' || x.kind === 'closed'), names = [...new Set([ME, ...of('member').map(x => x.text)])];
    let id = names.length;
    const at = name => names.indexOf(name) + 1;
    // Dòng nhắc tới người không có trong chuyến thì bỏ, và báo là dòng sai.
    const keep = (rows, ok) => rows.filter(x => ok(x) || (bad++, false));
    // Ô để trống là chia đều, số 0 là không phải đóng.
    const due = name => { const n = (of('member').find(x => x.text === name) || {}).amount; return n === 0 ? -1 : Math.max(0, +n || 0); };
    const members = names.map((name, i) => ({id: i + 1, me: name === ME, name, expect: due(name), pays: []}));
    const payer = x => !x.by || x.by === FUND || at(x.by), byOf = x => !x.by || x.by === FUND ? 0 : at(x.by);
    const plan = keep(of('plan'), payer).map(x => ({id: ++id, title: x.text || x.category, category: x.category, amount: x.amount, each: x.to === EACH, by: byOf(x)})), used = new Set();
    keep(of('pay'), x => at(x.text)).forEach(x => members[at(x.text) - 1].pays.push({id: ++id, date: x.date, amount: x.amount}));
    const whoOf = x => !x.to || x.to === ALL ? [] : x.to.split(';').map(n => at(n.trim()));
    const costs = keep(of('cost'), x => payer(x) && whoOf(x).every(Boolean)).map(x => {
      const p = plan.find(y => y.title === x.text && !used.has(y.id)); if (p) used.add(p.id);
      return {id: ++id, title: x.text || x.category, category: x.category, amount: x.amount, date: x.date, by: byOf(x), who: whoOf(x), plan: p ? p.id : 0};
    });
    if (members.length < 2) { bad += list.length; continue; }
    out.trips.push({title, start, end, note: top ? top.text : '', closed: !!top && top.kind === 'closed', made: null, keeper: at((of('member').find(x => x.to === KEEPER) || {text: ME}).text), members, plan, costs});
  }
  return {...out, bad};
}

// Gói để ghi vào app: bỏ những gì đã có, thêm mục chi còn thiếu, nối hóa đơn chung với khoản chi của nó.
// book: {rows, bills, reminders, events, fixed}; now: dữ liệu đang có trong app.
function importPack(book, now, categories) {
  const fresh = (list, have, key) => { const seen = new Set(have.map(key)); return list.filter(x => !seen.has(key(x))); };
  const rows = book.rows.map(r => ({...r}));
  const bills = book.bills.map(b => ({...b})), taken = new Set();
  bills.filter(b => b.log).forEach(b => {
    b.row = rows.find(r => !taken.has(r) && r.date === b.date && r.category === b.category && r.amount === b.mine && r.description === b.title);
    taken.add(b.row);
  });
  const pack = {
    expenses: newRows(rows, now.expenses).map((r, i) => Object.assign(r, {id: i + 1})),
    bills: fresh(bills, now.bills, b => [b.date, b.title, b.total, !!b.owe, ...[...groupBy(b.shares, s => s.person)].map(([name, l]) => name + sum(l)).sort()].join('\u0001')), // trả từng phần thì một người có nhiều dòng
    // Người đang có lịch nhắc trong app thì giữ lịch trong app.
    reminders: fresh(book.reminders, now.reminders, r => r.person),
    events: fresh(book.events, now.events, e => e.title + '\u0001' + e.at),
    fixed: fresh(book.fixed, now.fixed, f => f.title + '\u0001' + f.category),
    extras: fresh(book.extras, now.extras, x => [x.title, x.month, x.amount].join('\u0001')),
    trips: fresh(book.trips, now.trips, t => t.title + '\u0001' + t.start)
  };
  const known = new Set([...now.categories, ...categories].map(c => c.name)), missing = new Set([...pack.bills, ...pack.fixed, ...pack.trips.flatMap(t => [...t.plan, ...t.costs])].map(x => x.category).filter(c => !known.has(c)));
  pack.categories = [...categories, ...[...missing].map(name => ({name, group: GROUPS[1], budget: 0, period: 'month', hidden: false}))];
  // Phần gốc nhận hóa đơn xếp mới trước.
  pack.bills = pack.bills.map(({row, mine, log, ...b}) => ({...b, expenseId: row && row.id || 0})).reverse();
  return pack;
}
