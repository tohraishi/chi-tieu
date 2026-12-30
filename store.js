// Kho dữ liệu của bản web cho iPhone. Cùng quy tắc và cùng cách đánh số với Store.java của bản Android,
// nên file sao lưu dùng chung được. Chỉ tính toán, không đụng tới trình duyệt.
'use strict';
const MAX_AMOUNT = 1e12, PHOTO_NAME = /^[0-9a-f-]{36}\.jpg$/, DAY = 24 * 3600 * 1000, KEEP = 7 * DAY; // KEEP: khoản đã xóa nằm trong Vừa xóa bao lâu
const SEED = [['Trọ', 0], ['Điện, nước, internet', 0], ['Ăn uống', 0], ['Đi lại', 0], ['Sức khỏe', 0], ['Giáo dục', 0], ['Gia đình', 0], ['Mua sắm', 1],
  ['Giải trí', 1], ['Làm đẹp', 1], ['Tiệc', 1], ['Du lịch', 1], ['Tiết kiệm', 2], ['Đầu tư', 2], ['Khác', 1]];
// Lỗi có lời giải thích dành cho người dùng.
class UserError extends Error {}

// Lịch hẹn lưu trước khi có log thì chỉ biết khoản chi của lần gần nhất.
const logOf = e => e.spent && e.done ? {[e.done.slice(0, 10)]: e.spent} : {};

// Nơi nhận tiền, app thêm vào cuối lời nhắc.
const NO_PAY = {bank: '', number: '', owner: ''};

// saved: nội dung đã lưu lần trước (chuỗi JSON), hoặc rỗng khi mới dùng.
function createStore(saved) {
  let doc = saved ? JSON.parse(saved) : {categories: SEED.map(([name, g], i) => ({id: i + 1, name, group: GROUPS[g], budget: 0, hidden: false, period: 'month', past: []})), expenses: [], bills: [], reminders: [], events: [], fixed: [], trips: [], income: 0, incomePast: [], backupAt: ''};
  doc.extras = doc.extras || []; doc.payInfo = doc.payInfo || NO_PAY; // dữ liệu lưu trước khi có thu nhập thêm và thông tin nhận tiền
  doc.reminders = doc.reminders || []; doc.events = doc.events || []; doc.fixed = doc.fixed || []; doc.trips = doc.trips || []; doc.hiddenPeople = doc.hiddenPeople || []; // dữ liệu lưu trước khi có nhắc nợ, lịch hẹn và khoản cố định
  doc.bills.forEach(b => { b.owe = !!b.owe; });
  doc.categories.forEach(c => { c.period = c.period || 'month'; c.past = c.past || []; });
  doc.incomePast = doc.incomePast || []; doc.trash = doc.trash || []; doc.fixed.forEach(f => { f.every = f.every || 1; f.month = f.month || 1; f.spent = f.spent || 0; }); doc.events.forEach(e => { e.log = e.log || logOf(e); }); // dữ liệu lưu trước khi giữ mức cũ và khoản chi của từng lần hẹn // dữ liệu lưu trước khi có ngân sách theo quý và năm
  let text = JSON.stringify(doc);

  const fail = m => { throw new UserError(m); };
  const nextId = list => list.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  const today = () => isoDate(new Date());
  const live = list => list.filter(x => !x.deletedAt);
  const newest = (a, b) => b.date < a.date ? -1 : b.date > a.date ? 1 : b.id - a.id;
  const whole = v => { const n = Math.trunc(Number(v)); if (!Number.isFinite(n)) throw new Error('không phải số: ' + v); return n; };
  const field = (a, key, max) => {
    const v = a[key] == null ? '' : String(a[key]).trim();
    return v.length > max ? fail('Nội dung nhập quá dài (tối đa ' + max + ' ký tự).') : v;
  };
  const byName = name => doc.categories.find(c => c.name === name);
  const nameOf = id => doc.categories.find(c => c.id === id).name;
  const photosOf = a => (a.photos || []).map(n => PHOTO_NAME.test(n) ? n : fail('Tên ảnh không hợp lệ.'));

  function common(a, amount) {
    const date = String(a.date), d = /^\d{4}-\d\d-\d\d$/.test(date) && new Date(date + 'T00:00:00');
    if (!d || isNaN(d) || isoDate(d) !== date) fail('Ngày không hợp lệ: ' + date);
    const n = whole(amount);
    if (n <= 0 || n > MAX_AMOUNT) fail('Số tiền phải lớn hơn 0 và không quá 1.000 tỷ.');
    return {date, amount: n};
  }
  const expenseValues = (a, categoryId) => ({...common(a, a.amount), categoryId, description: field(a, 'description', 500), method: field(a, 'method', 60),
    kind: field(a, 'kind', 60), note: field(a, 'note', 1000), photos: photosOf(a), refund: refundOf(a)});
  // Đã được hoàn lại bao nhiêu; amount là phần còn tính vào sổ.
  const refundOf = a => { const n = whole(a.refund || 0); return n < 0 || n > MAX_AMOUNT ? fail('Số tiền hoàn không hợp lệ.') : n; };
  // Cả hóa đơn bạn bè trả hộ và phần từng người: {total, parts: [{person, amount}]}, person rỗng là mình; chỉ ghi phần của mình thì null.
  const splitOf = ({split: s}) => s && s.parts.length ? {total: whole(s.total), parts: s.parts.map(p => {
    const amount = whole(p.amount);
    return amount <= 0 || amount > MAX_AMOUNT ? fail('Phần chia không hợp lệ.') : {person: field(p, 'person', 60), amount};
  })} : null;
  const category = a => byName(field(a, 'category', 60)) || fail('Hãy chọn mục chi.');
  function add(list, values) { const id = nextId(list); list.push({id, ...values, deletedAt: 0}); return id; }

  function saveExpense(a) {
    const values = expenseValues(a, category(a).id);
    if (!a.id) return add(doc.expenses, values);
    const old = live(doc.expenses).find(e => e.id === a.id) || fail('Khoản chi này không còn nữa.');
    Object.assign(old, values);
    return a.id;
  }
  // owe: bạn bè trả trước cho mình; total là phần của mình, shares chỉ có người trả hộ, trả từng phần thì có nhiều dòng.
  function writeBill(a, id, expenseId) {
    const categoryId = category(a).id, owe = !!a.owe;
    if (owe && (new Set(a.shares.map(s => field(s, 'person', 60))).size !== 1 || a.shares.reduce((n, s) => n + whole(s.amount), 0) !== whole(a.total))) fail('Khoản nợ phải có đúng một người trả hộ.');
    const {date, amount} = common(a, a.total);
    const values = {date, title: field(a, 'title', 500), total: amount, categoryId, method: field(a, 'method', 60), expenseId, owe, refund: refundOf(a), split: splitOf(a), photos: photosOf(a), shares: []};
    if (!a.shares.length) fail('Hãy thêm ít nhất một người bạn.');
    const old = doc.bills.find(b => b.id === id);
    if (old) Object.assign(old, values); else id = add(doc.bills, values);
    let next = nextId(doc.bills.flatMap(b => b.shares));
    doc.bills.find(b => b.id === id).shares = a.shares.map(s => {
      const person = field(s, 'person', 60) || fail('Hãy nhập tên người bạn.'), part = whole(s.amount);
      if (part <= 0) fail('Phần của ' + person + ' phải lớn hơn 0.');
      return {id: next++, person, amount: part, paidOn: field(s, 'paidOn', 10)};
    });
    return id;
  }
  // Lưu hóa đơn, phần từng người, và khoản chi ứng với phần của mình (nếu log = true).
  function saveBill(a) {
    const old = a.id ? live(doc.bills).find(b => b.id === a.id) || fail('Hóa đơn này không còn nữa.') : null, linked = old ? old.expenseId : 0;
    const mine = whole(a.total) - (a.owe ? [] : a.shares).reduce((s, x) => s + whole(x.amount), 0);
    if (mine < 0) fail('Phần của mọi người cộng lại nhiều hơn hóa đơn.');
    const expenseId = a.log && mine > 0 ? saveExpense({id: linked, date: a.date, amount: mine, category: a.category, description: a.title, method: a.method, kind: 'Phát sinh'}) : 0;
    const id = writeBill(a, a.id || 0, expenseId);
    if (linked && !expenseId) dropExpenses(e => e.id === linked);
    return id;
  }
  function dropExpenses(gone) {
    doc.expenses = doc.expenses.filter(e => !gone(e));
    const kept = new Set(doc.expenses.map(e => e.id));
    doc.bills.forEach(b => { if (!kept.has(b.expenseId)) b.expenseId = 0; });
  }
  // Đánh dấu đã trả hay chưa trả. Bỏ đánh dấu một lần trả một phần thì gộp lại vào phần còn thiếu của người đó.
  function setPaid(a) {
    a.ids.forEach(id => {
      const b = doc.bills.find(x => x.shares.some(s => s.id === id)), s = b && b.shares.find(x => x.id === id);
      if (!s) return;
      const rest = !a.paid && b.shares.find(x => x !== s && !x.paidOn && x.person === s.person);
      if (rest) { rest.amount += s.amount; b.shares = b.shares.filter(x => x !== s); } else s.paidOn = a.paid ? today() : '';
    });
    return true;
  }
  // Nhận một số tiền: trừ lần lượt vào các phần trong ids, phần cuối không đủ thì tách đôi. Trả về các phần vừa được trả, để hoàn tác.
  function receive(a) {
    let left = whole(a.amount);
    const paid = [];
    if (left <= 0) fail('Hãy nhập số tiền đã nhận.');
    for (const id of a.ids) {
      const b = doc.bills.find(x => x.shares.some(s => s.id === id)), s = b && b.shares.find(x => x.id === id);
      if (!s || s.paidOn || !left) continue;
      if (left >= s.amount) { left -= s.amount; s.paidOn = today(); paid.push(id); continue; }
      const part = {id: nextId(doc.bills.flatMap(x => x.shares)), person: s.person, amount: left, paidOn: today()};
      s.amount -= left; left = 0; b.shares.push(part); paid.push(part.id);
    }
    return left ? fail('Số này nhiều hơn số còn thiếu.') : paid;
  }
  function markBill(id, at) {
    const b = doc.bills.find(x => x.id === id);
    b.deletedAt = at;
    doc.expenses.forEach(e => { if (e.id === b.expenseId) e.deletedAt = at; });
    return true;
  }
  function categoryValues(a) {
    const name = field(a, 'name', 60) || fail('Hãy nhập tên mục chi.'), group = field(a, 'group', 60), budget = whole(a.budget || 0);
    if (budget < 0 || budget > MAX_AMOUNT) fail('Ngân sách không hợp lệ.');
    return {name, group: GROUPS.includes(group) ? group : GROUPS[1], budget, hidden: !!a.hidden, period: periodKey(a.period), ...(a.past && {past: pastOf(a.past, 'budget')})};
  }
  const periodKey = p => Object.hasOwn(PERIODS, p) ? p : 'month';
  // Các mức cũ của ngân sách hoặc thu nhập: tháng cuối còn áp dụng và số tiền.
  const pastOf = (list, key) => list.map(p => {
    const until = monthOf(p, 'until'), n = whole(p[key]);
    if (!until || n < 0 || n > MAX_AMOUNT) fail('Mức cũ không hợp lệ.');
    return {until, [key]: n, ...(key === 'budget' && {period: periodKey(p.period)})};
  });
  function putCategory(a) {
    const v = categoryValues(a), old = byName(v.name);
    if (old) Object.assign(old, v); else doc.categories.push({id: nextId(doc.categories), past: [], ...v});
  }
  // Mốc giờ 'yyyy-mm-dd hh:mm' ở a[key], hoặc rỗng.
  function time(a, key) {
    const at = field(a, key, 16), d = /^(\d{4}-\d\d-\d\d) ([01]\d|2[0-3]):[0-5]\d$/.exec(at), day = d && new Date(d[1] + 'T00:00:00');
    return at && (!d || isNaN(day) || isoDate(day) !== d[1]) ? fail('Giờ nhắc không hợp lệ: ' + at) : at;
  }
  const repeatOf = a => { const v = field(a, 'repeat', 10); return ['day', 'week', 'month', 'year'].includes(v) ? v : ''; };
  function saveEvent(a) {
    const title = field(a, 'title', 200) || fail('Hãy nhập tên lịch hẹn.'), at = time(a, 'at') || fail('Hãy chọn giờ hẹn.'), repeat = repeatOf(a), lead = whole(a.lead), note = field(a, 'note', 1000), plan = whole(a.plan || 0);
    if (plan < 0 || plan > MAX_AMOUNT) fail('Số tiền dự kiến không hợp lệ.');
    const values = {title, at, repeat, lead: lead < 0 || lead > 43200 ? -1 : lead, note, plan, done: time(a, 'done'), spent: whole(a.spent || 0), log: a.log || logOf(a)};
    if (!a.id) { const id = nextId(doc.events); doc.events.push({id, ...values}); return id; }
    Object.assign(doc.events.find(e => e.id === a.id) || fail('Lịch hẹn này không còn nữa.'), values);
    return a.id;
  }
  const monthOf = (a, key) => { const m = field(a, key, 7); return !m || /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : fail('Tháng không hợp lệ: ' + m); };
  // Khoản cố định. amount 0 là mỗi kỳ một khác; every: mấy tháng trả một lần; done: kỳ gần nhất đã ghi hoặc đã bỏ qua; spent: khoản chi của kỳ đó.
  // Khoản chi đó đã bị xóa thì kỳ đó coi như chưa trả.
  const fixedNow = (f, dead) => f.spent && f.done && dead(f.spent) ? {...f, done: addMonths(f.done, -f.every), spent: 0} : f;
  function saveFixed(a) {
    const title = field(a, 'title', 200) || fail('Hãy nhập tên khoản cố định.'), amount = whole(a.amount), day = whole(a.day);
    if (amount < 0 || amount > MAX_AMOUNT) fail('Số tiền không hợp lệ.');
    const categoryId = category(a).id, method = field(a, 'method', 60);
    if (day < 1 || day > 31) fail('Ngày trong tháng phải từ 1 đến 31.');
    const values = {title, amount, categoryId, method, day, every: [3, 6, 12].includes(a.every) ? a.every : 1, month: Math.min(12, Math.max(1, whole(a.month || 1))), done: monthOf(a, 'done'), spent: whole(a.spent || 0)};
    if (!a.id) { const id = nextId(doc.fixed); doc.fixed.push({id, ...values}); return id; }
    Object.assign(doc.fixed.find(f => f.id === a.id) || fail('Khoản cố định này không còn nữa.'), values);
    return a.id;
  }
  // Thay lịch nhắc của một người; không hẹn giờ và chưa nhắc lần nào thì bỏ hẳn.
  function saveReminder(a) {
    const person = field(a, 'person', 60), at = time(a, 'at'), repeat = repeatOf(a), sentOn = field(a, 'sentOn', 10);
    if (!person) fail('Hãy nhập tên người bạn.');
    doc.reminders = doc.reminders.filter(r => r.person !== person);
    if (at || sentOn) doc.reminders.push({person, at, repeat, sentOn});
    return true;
  }
  // Chuyến đi lưu nguyên một gói; giao diện lo phần tính toán.
  function saveTrip({id = 0, ...a}) {
    const title = field(a, 'title', 200) || fail('Hãy nhập tên chuyến đi.'), start = common({date: a.start}, 1).date, end = common({date: a.end}, 1).date;
    if (JSON.stringify(a).length > 500000) fail('Chuyến đi này có quá nhiều dữ liệu.');
    const old = doc.trips.find(t => t.id === id), t = {...a, title, start, end, id: id || nextId(doc.trips)};
    if (id && !old) fail('Chuyến đi này không còn nữa.');
    doc.trips = [...doc.trips.filter(x => x !== old), t].sort((x, y) => x.id - y.id);
    return t.id;
  }
  // Tên bạn bè đã xóa khỏi danh sách; hóa đơn cũ vẫn giữ tên.
  function hidePerson(a) {
    const person = field(a, 'person', 60);
    doc.hiddenPeople = doc.hiddenPeople.filter(n => n !== person);
    if (a.hidden && person) doc.hiddenPeople.push(person);
    return true;
  }
  // Đổi tên, hoặc gộp vào một tên đã có. Lịch nhắc của tên mới được giữ.
  function renamePerson(a) {
    const from = field(a, 'from', 60), to = field(a, 'to', 60) || fail('Hãy nhập tên người bạn.');
    if (from === to) return true;
    const both = live(doc.bills).find(b => b.shares.some(s => s.person === from) && b.shares.some(s => s.person === to));
    if (both) fail('Cả hai tên đều có trong hóa đơn ' + (both.title || nameOf(both.categoryId)) + ', nên không gộp được.');
    doc.bills.filter(b => b.split && b.split.parts.some(p => p.person === from)).forEach(b => {
      if (!b.deletedAt && b.split.parts.some(p => p.person === to)) fail('Cả hai tên đều có trong hóa đơn ' + b.title + ', nên không gộp được.');
      b.split.parts.forEach(p => { if (p.person === from) p.person = to; });
    });
    doc.bills.forEach(b => b.shares.forEach(s => { if (s.person === from) s.person = to; }));
    if (doc.reminders.some(r => r.person === to)) doc.reminders = doc.reminders.filter(r => r.person !== from);
    doc.reminders.forEach(r => { if (r.person === from) r.person = to; });
    doc.hiddenPeople = doc.hiddenPeople.filter(n => n !== from && n !== to);
    return true;
  }
  function setIncome(value, past) {
    const n = whole(value);
    if (n < 0 || n > MAX_AMOUNT) fail('Thu nhập không hợp lệ.');
    doc.income = n; if (past) doc.incomePast = pastOf(past, 'income');
    return true;
  }
  // Thu nhập thêm của riêng từng tháng: thưởng, làm thêm. Mỗi lần lưu là thay cả danh sách.
  function setExtras(list) {
    doc.extras = list.map((x, i) => {
      const amount = whole(x.amount), month = monthOf(x, 'month') || fail('Hãy chọn tháng.');
      if (amount <= 0 || amount > MAX_AMOUNT) fail('Hãy nhập số tiền.');
      return {id: i + 1, title: field(x, 'title', 200), month, amount};
    });
    return true;
  }
  function savePay(a) {
    const v = {bank: field(a, 'bank', 60), number: field(a, 'number', 40), owner: field(a, 'owner', 60)};
    if (!v.number && (v.bank || v.owner)) fail('Hãy nhập số tài khoản hoặc số điện thoại.');
    doc.payInfo = v;
    return true;
  }
  // Ghi lại theo đúng thứ tự id cũ, vì sổ xếp mới nhất lên đầu theo id.
  function importRows(a) {
    (a.categories || []).forEach(putCategory);
    if ('income' in a) setIncome(a.income, a.incomePast);
    if (a.extras) setExtras(a.extras);
    if (a.payInfo) savePay(a.payInfo);
    const newIds = new Map(), newBills = new Map();
    [...a.expenses].sort((x, y) => (x.id || 0) - (y.id || 0)).forEach(r => {
      const name = field(r, 'category', 60) || 'Khác';
      if (!byName(name)) putCategory({name});
      newIds.set(r.id || 0, add(doc.expenses, expenseValues(r, byName(name).id)));
    });
    [...(a.bills || [])].reverse().forEach(b => newBills.set(b.id || 0, writeBill(b, 0, b.expenseId && newIds.get(b.expenseId) || 0)));
    (a.reminders || []).forEach(saveReminder);
    (a.events || []).forEach(e => saveEvent({...e, id: 0, spent: e.spent && newIds.get(e.spent) || 0, log: Object.fromEntries(Object.entries(e.log || logOf(e)).map(([day, id]) => [day, id && newIds.get(id)]).filter(x => x[1] != null))}));
    (a.fixed || []).forEach(f => saveFixed({...f, id: 0, spent: f.spent && newIds.get(f.spent) || 0}));
    // Khoản chi và hóa đơn vừa có số mới, nên chuyến đi đã chốt phải trỏ theo.
    const moved = (list, ids) => list.map(id => ids.get(id)).filter(Boolean);
    (a.trips || []).forEach(t => saveTrip({...t, id: 0, made: t.made ? {expenses: moved(t.made.expenses, newIds), bills: moved(t.made.bills, newBills)} : null}));
    (a.hiddenPeople || []).forEach(person => hidePerson({person, hidden: true}));
    return a.expenses.length;
  }

  // Lịch hẹn, khoản cố định và chuyến đi đã xóa: giữ nguyên gói. Trả về số để lấy lại.
  function toTrash(kind, list, id) {
    const x = doc[list].find(y => y.id === id);
    if (!x) return 0;
    const n = nextId(doc.trash), data = kind === 'fixed' ? {...x, category: nameOf(x.categoryId)} : x;
    doc[list] = doc[list].filter(y => y !== x); doc.trash.push({id: n, kind, data, deletedAt: Date.now()});
    return n;
  }
  function restoreTrash({id}) {
    const t = doc.trash.find(x => x.id === id) || fail('Mục này đã bị xóa hẳn.');
    doc.trash = doc.trash.filter(x => x !== t);
    const used = t.kind === 'fixed' ? [t.data] : t.kind === 'trip' ? [...t.data.plan, ...t.data.costs] : [];
    used.forEach(x => { if (!byName(x.category)) putCategory({name: x.category}); });
    ({event: saveEvent, fixed: saveFixed, trip: saveTrip})[t.kind]({...t.data, id: 0});
    return true;
  }
  const when = ms => { const d = new Date(ms); return isoDate(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  // Những gì còn lấy lại được. Khoản chi đi kèm hóa đơn thì nằm trong hóa đơn.
  function trash() {
    const recent = x => x.deletedAt > Date.now() - KEEP, inBill = new Set(doc.bills.map(b => b.expenseId));
    return [...doc.expenses.filter(e => recent(e) && !inBill.has(e.id)).map(e => ({kind: 'expense', id: e.id, title: e.description, category: nameOf(e.categoryId), amount: e.amount, date: e.date, deletedAt: when(e.deletedAt)})),
      ...doc.bills.filter(recent).map(b => ({kind: 'bill', id: b.id, title: b.title, category: nameOf(b.categoryId), amount: b.total, date: b.date, owe: b.owe, deletedAt: when(b.deletedAt)})),
      ...doc.trash.filter(recent).map(({id, kind, data, deletedAt}) => ({kind, id, title: data.title, category: data.category || '', amount: data.amount || data.plan > 0 && data.plan || 0, date: (data.at || data.start || '').slice(0, 10), deletedAt: when(deletedAt)}))];
  }
  // drop: khoản app tự rút ra hoặc người dùng vừa hoàn tác, không cần hiện ở Vừa xóa.
  const deletedAt = a => a.drop ? 1 : Date.now();

  const run = {
    trash, restoreTrash,
    saveExpense, saveBill, saveReminder, saveEvent, saveFixed, saveTrip, hidePerson, renamePerson, import: importRows,
    deleteExpense: a => { doc.expenses.find(e => e.id === a.id).deletedAt = deletedAt(a); return true; },
    restoreExpense: a => { doc.expenses.find(e => e.id === a.id).deletedAt = 0; return true; },
    eventDone: a => { const at = time(a, 'at'), e = doc.events.find(x => x.id === a.id); if (e && at) { if (a.spent == null) delete e.log[at.slice(0, 10)]; else e.log[at.slice(0, 10)] = whole(a.spent); } return true; },
    deleteEvent: a => toTrash('event', 'events', a.id),
    fixedDone: a => { const done = monthOf(a, 'month'), f = doc.fixed.find(x => x.id === a.id); if (f) Object.assign(f, {done, spent: whole(a.spent || 0)}); return true; },
    deleteFixed: a => toTrash('fixed', 'fixed', a.id),
    deleteTrip: a => toTrash('trip', 'trips', a.id),
    deleteBill: a => markBill(a.id, deletedAt(a)),
    restoreBill: a => markBill(a.id, 0),
    setPaid, receive, setExtras: a => setExtras(a.list), savePay,
    saveCategory(a) {
      const v = categoryValues(a), same = byName(v.name);
      if (same && same.id !== a.id) fail('Đã có mục chi tên này.');
      if (!a.id) { const id = nextId(doc.categories); doc.categories.push({id, past: [], ...v}); return id; }
      const c = doc.categories.find(x => x.id === a.id), was = c.name;
      Object.assign(c, v);
      // Mục trong Vừa xóa giữ tên mục chi trong gói của nó, nên đổi theo.
      doc.trash.forEach(({data}) => [data, ...(Array.isArray(data.plan) ? [...data.plan, ...data.costs] : [])].forEach(x => { if (x.category === was) x.category = v.name; }));
      return a.id;
    },
    // Mục đã có khoản chi thì chỉ ẩn đi, để số liệu cũ không mất. Trả về true nếu xóa hẳn.
    deleteCategory(a) {
      const used = [...doc.expenses, ...doc.bills, ...doc.fixed].some(x => x.categoryId === a.id) || doc.trips.some(t => [...t.plan, ...t.costs].some(x => x.category === nameOf(a.id)));
      if (used) doc.categories.find(c => c.id === a.id).hidden = true;
      else doc.categories = doc.categories.filter(c => c.id !== a.id);
      return !used;
    },
    setIncome: a => setIncome(a.value, a.past),
    backupDone: () => { doc.backupAt = today(); return true; },
    // Khoản đã xóa quá 7 ngày thì xóa hẳn.
    purge: () => {
      const old = x => x.deletedAt && x.deletedAt < Date.now() - KEEP;
      doc.bills = doc.bills.filter(b => !old(b)); dropExpenses(old); doc.trash = doc.trash.filter(t => !old(t));
      // Số của khoản đã xóa hẳn có thể được dùng lại, nên lịch hẹn không trỏ tới nó nữa.
      [...doc.events, ...doc.trash.filter(t => t.kind === 'event').map(t => t.data)].forEach(e => { if (e.spent && !doc.expenses.some(x => x.id === e.spent)) Object.assign(e, {spent: 0, done: ''}); Object.keys(e.log).forEach(day => { if (e.log[day] && !doc.expenses.some(x => x.id === e.log[day])) delete e.log[day]; }); });
      const dead = id => !doc.expenses.some(x => x.id === id);
      doc.fixed = doc.fixed.map(f => fixedNow(f, dead)); doc.trash.filter(t => t.kind === 'fixed').forEach(t => { t.data = fixedNow(t.data, dead); });
      // Chuyến đi đã chốt cũng vậy, nếu không thì Mở lại sẽ xóa nhầm khoản mới mang số cũ.
      [...doc.trips, ...doc.trash.filter(t => t.kind === 'trip').map(t => t.data)].forEach(t => { if (t.made) t.made = {expenses: t.made.expenses.filter(id => !dead(id)), bills: t.made.bills.filter(id => doc.bills.some(b => b.id === id))}; });
      // Người đã trả hết thì thôi nhắc.
      const owing = new Set(live(doc.bills).filter(b => !b.owe).flatMap(b => b.shares).filter(s => !s.paidOn).map(s => s.person));
      doc.reminders = doc.reminders.filter(r => owing.has(r.person));
      return true;
    },
    restoreBackup: a => { doc = {categories: [], expenses: [], bills: [], reminders: [], events: [], fixed: [], trips: [], hiddenPeople: [], income: 0, incomePast: [], extras: [], payInfo: NO_PAY, backupAt: '', trash: []}; return importRows(a); }
  };
  function state() {
    const bare = ({categoryId, deletedAt, ...x}) => ({...x, category: nameOf(categoryId)}), spent = x => ({...bare(x), refund: x.refund || 0});
    return JSON.parse(JSON.stringify({categories: doc.categories, expenses: live(doc.expenses).sort(newest).map(spent), bills: live(doc.bills).sort(newest).map(spent), reminders: doc.reminders, events: doc.events.map(e => e.spent && !doc.expenses.some(x => x.id === e.spent && !x.deletedAt) ? {...e, done: ''} : e), fixed: doc.fixed.map(f => bare(fixedNow(f, id => !doc.expenses.some(x => x.id === id && !x.deletedAt)))), trips: doc.trips, hiddenPeople: doc.hiddenPeople, income: doc.income, incomePast: doc.incomePast, extras: doc.extras, payInfo: doc.payInfo, backupAt: doc.backupAt}));
  }
  return {
    // Lỗi giữa chừng thì dữ liệu cũ còn nguyên.
    call(method, a) {
      if (method === 'state') return state();
      if (!Object.hasOwn(run, method)) throw new Error('Unknown method ' + method);
      try { const out = run[method](a); text = JSON.stringify(doc); return out; } catch (e) { doc = JSON.parse(text); throw e; }
    },
    text: () => text,
    // alive: bỏ ảnh của các khoản đã xóa, dùng cho file sao lưu.
    photoNames: alive => new Set([...doc.expenses, ...doc.bills].filter(x => !alive || !x.deletedAt).flatMap(x => x.photos))
  };
}
