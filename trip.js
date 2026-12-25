// Chuyến đi chung. S.trips = [{id, title, start, end, note, closed, made, keeper, members, plan, costs}], cả chuyến lưu thành một gói.
// members: [{id, me, name, expect: số phải đóng (0 là chia đều theo dự chi, -1 là không phải đóng), pays: [{id, date, amount}]}]; amount âm là quỹ trả lại.
// plan: [{id, title, category, amount, each: tính cho mỗi người, by: id người sẽ chi (không có hoặc 0 là quỹ)}]. costs: [{id, title, category, amount, date, by: id người trả (0 là quỹ), who: [id người chịu] (rỗng là cả nhóm), plan: id khoản dự chi}].
// keeper: id thủ quỹ (không có thì là mình). Khi chốt, mỗi người chỉ thanh toán với thủ quỹ, và app chỉ ghi các khoản có mình trong đó.
// made: khoản chi và hóa đơn đã tạo khi chốt, {expenses: [id], bills: [id]}.
'use strict';
let tripOpen = 0, tripTab = 'plan', pastTrips = false;
const FUND = 'Quỹ chung', ALL = 'Cả nhóm', EACH = 'Mỗi người', ME = 'Tôi';
const cleanName = s => s.normalize('NFC').replace(/;/g, ' ').trim().replace(/\s+/g, ' ');
const tripDates = t => shortDate(t.start) + (t.end !== t.start ? ' – ' + shortDate(t.end) : '') + (t.end < addDays(-180) || t.end > addDays(180) ? '.' + t.end.slice(0, 4) : '');
const freshId = t => 1 + Math.max(0, ...[...t.members, ...t.plan, ...t.costs, ...t.members.flatMap(m => m.pays)].map(x => x.id));
const keeperOf = t => t.members.find(m => m.id === t.keeper) || t.members.find(m => m.me);
const planned = (t, p) => p.amount * (p.each ? t.members.length : 1);

// Mọi con số của một chuyến đi, chỉ tính toán.
function tripSums(t) {
  const plan = t.plan.reduce((s, p) => s + planned(t, p), 0), spent = sum(t.costs), fixed = t.members.filter(m => m.expect);
  const rest = Math.max(0, plan - fixed.reduce((s, m) => s + Math.max(0, m.expect), 0)), even = t.members.length > fixed.length ? Math.ceil(rest / (t.members.length - fixed.length) / 1000) * 1000 : 0;
  const share = new Map(t.members.map(m => [m.id, 0])), mine = new Map(), me = t.members.find(m => m.me), keeper = keeperOf(t);
  t.costs.forEach(c => {
    const who = c.who.length ? c.who : t.members.map(m => m.id), each = Math.floor(c.amount / who.length), left = c.amount - each * who.length, first = who.includes(me.id) ? me.id : who[0];
    who.forEach(id => {
      const part = each + (id === first ? left : 0);
      share.set(id, share.get(id) + part);
      if (id !== me.id) return;
      const key = c.date.slice(0, 7) + c.category, row = mine.get(key) || [c.category, 0, c.date];
      mine.set(key, [c.category, row[1] + part, c.date > row[2] ? c.date : row[2]]);
    });
  });
  // Chốt rồi thì tiền đưa nhau được đánh dấu ở Bạn bè và Tôi nợ, nên đọc lại từ các hóa đơn của chuyến. Chỉ có những khoản có mình trong đó.
  const after = t.made ? S.bills.filter(b => t.made.bills.includes(b.id)).flatMap(b => b.shares) : [];
  const people = t.members.map(m => {
    const paid = sum(m.pays), own = sum(t.costs.filter(c => c.by === m.id)), expect = m.expect ? Math.max(0, m.expect) : even;
    // due: lúc chốt còn phải đưa thêm cho thủ quỹ, âm là được trả lại. Làm tròn tới nghìn đồng, phần lẻ do thủ quỹ chịu.
    // share: theo số đã làm tròn, để cộng cả nhóm vừa bằng số đã chi. got: đã đưa sau khi chốt, left: giờ còn bao nhiêu, cùng dấu với due.
    const due = m === keeper ? 0 : Math.round((share.get(m.id) - paid - own) / 1000) * 1000, bills = after.filter(x => keeper.me ? x.person === m.name : m.me), side = Math.sign(due);
    return {m, paid, own, expect, wait: t.closed ? 0 : Math.max(0, expect - paid - own), share: paid + own + due, due, got: side * sum(bills.filter(x => x.paidOn)) || 0, left: bills.length ? side * sum(bills.filter(x => !x.paidOn)) || 0 : due};
  });
  const held = people.find(p => p.m === keeper), others = people.filter(p => p !== held);
  held.share = spent - others.reduce((s, p) => s + p.share, 0); held.got = -others.reduce((s, p) => s + p.got, 0) || 0;
  const myShare = people.find(p => p.m.me).share;
  // Mỗi mục chi của từng tháng một dòng: [mục, số tiền, ngày chi cuối cùng trong tháng đó]. Phần lẻ do làm tròn dồn vào dòng lớn nhất.
  const cats = [...mine.values()].sort((a, b) => b[1] - a[1]);
  if (cats.length) cats[0][1] += myShare - cats.reduce((s, c) => s + c[1], 0);
  return {plan, spent, people, keeper, myShare: Math.max(0, myShare), cats: cats.filter(c => c[1] > 0), perHead: t.members.length ? Math.ceil(plan / t.members.length / 1000) * 1000 : 0,
    expect: people.reduce((s, p) => s + p.expect, 0), wait: people.reduce((s, p) => s + p.wait, 0), paid: people.reduce((s, p) => s + p.paid, 0), fund: people.reduce((s, p) => s + p.paid, 0) - sum(t.costs.filter(c => !c.by))};
}
const tripById = id => S.trips.find(t => t.id === id);
// Sửa một bản sao rồi lưu, để lỗi giữa chừng không làm hỏng dữ liệu đang hiện.
function editTrip(id, change) {
  const t = structuredClone(tripById(id)); change(t);
  call('saveTrip', t); return t;
}
const tripNames = () => allNames().filter(n => !gone(n));
const allNames = () => [...new Set([...S.trips.flatMap(t => t.members.filter(m => !m.me).map(m => m.name)), ...everyone()])];

// ----- Danh sách chuyến đi, nằm trong mục Chia tiền -----
function tripList(found) {
  const parts = [['Đang có', found[0]], ['Đã chốt', found[1]]];
  if (!S.trips.length) return [empty('Lên kế hoạch cho chuyến đi chung: dự chi, thu quỹ từng người, ghi các khoản đã chi, rồi app chia tiền giúp bạn.'),
    h('button', {className: 'line wide', onclick: () => openTripForm()}, 'Tạo chuyến đi')];
  const line = t => {
    const s = tripSums(t), days = Math.round((new Date(t.start) - new Date(addDays(0))) / 864e5);
    const when = t.closed ? '' : days > 0 ? ' · còn ' + days + ' ngày' : t.end >= addDays(0) ? ' · đang đi' : ' · chưa chốt';
    return h('button', {className: 'item', onclick: () => { tripOpen = t.id; tripTab = t.closed || days <= 0 ? 'costs' : 'plan'; render(); $('view').scrollTop = 0; }}, icon('Du lịch'),
      h('span', {}, t.title, h('small', {}, tripDates(t) + (when || ' · ' + t.members.length + ' người'))),
      h('span', {className: 'n'}, money(s.spent || s.plan), h('small', {}, s.spent ? 'đã chi' : 'dự chi')));
  };
  const rows = parts[+pastTrips][1];
  return [h('div', {className: 'chips pickpart'}, ...parts.map(([label, list], i) => h('button', {ariaPressed: String(+pastTrips === i), onclick: () => { pastTrips = !!i; render(); }}, label + ' (' + list.length + ')'))),
    rows.length ? h('div', {className: 'panel trips'}, ...rows.map(line)) : empty(sifting() ? 'Không có chuyến nào khớp.' : pastTrips ? 'Chưa có chuyến nào đã chốt.' : 'Không có chuyến nào sắp tới. Bấm dấu + để tạo.')];
}

// ----- Một chuyến đi -----
const PENCIL = 'M5 19l1-4L16.500 4.500l3 3L9 18zM14 7l3 3';
const nameIn = (t, id) => id ? (t.members.find(m => m.id === id) || {name: '?'}).name : FUND;
function tripView() {
  const t = tripById(tripOpen), s = tripSums(t), open = !t.closed;
  const title = h('div', {className: 'period'}, h('button', {ariaLabel: 'Quay lại', onclick: closeTrip}, arrow(-1)), h('h1', {}, t.title),
    open ? h('button', {ariaLabel: 'Sửa chuyến đi', onclick: () => openTripForm(t)}, svg(PENCIL)) : h('span', {}));
  const lead = text => h('p', {className: 'lead'}, text), over = s.spent - s.plan;
  const tops = {
    plan: () => hero('', 'Dự chi', s.plan, ['Mỗi người', money(s.perHead)], lead(tripDates(t) + ' · ' + t.members.length + ' người')),
    fund: () => hero('', 'Đã thu', s.paid, [s.wait ? 'Còn phải thu' : 'Dự thu', money(s.wait || s.expect)], lead(t.closed ? 'Đã chốt' : s.wait ? 'Dự thu ' + money(s.expect) : 'Đã thu đủ')),
    share: () => tops.costs(),
    costs: () => hero(s.plan && over > 0 ? 'over' : '', 'Đã chi', s.spent, s.paid > 0 && [s.fund < 0 ? 'Quỹ thiếu' : 'Quỹ còn', money(Math.abs(s.fund))],
      lead(!s.plan ? tripDates(t) + ' · ' + t.members.length + ' người' : over > 0 ? 'Vượt dự chi ' + money(over) : 'Dự chi ' + money(s.plan)))
  }, top = tops[tripTab]();
  // Ghi chú nằm trong thẻ đầu trang nên ở phần nào cũng thấy; dài quá hai dòng thì bấm để xem hết.
  if (t.note) top.append(h('button', {className: 'tripnote', ariaLabel: 'Ghi chú: ' + t.note, onclick: e => e.currentTarget.classList.toggle('open')}, svg('M6 4h12v11l-5 5H6zM18 15h-5v5M9 9h6M9 12h4'), h('span', {}, t.note)));
  const tabs = h('div', {className: 'seg four tabs'}, ...[['plan', 'Dự chi'], ['fund', 'Thu quỹ'], ['costs', 'Đã chi'], ['share', 'Chia sẻ']].map(([id, label]) =>
    h('button', {ariaPressed: String(tripTab === id), onclick: () => { tripTab = id; render(); }}, label)));
  const panel = rows => h('div', {className: 'panel'}, ...rows);
  const tap = f => open ? {onclick: f} : {disabled: true};
  const planRow = p => {
    const real = sum(t.costs.filter(c => c.plan === p.id));
    return h('div', {className: 'friend loose'}, h('button', {className: 'item', ...tap(() => openItem(t, 'plan', p))}, icon(p.category),
      h('span', {}, p.title, h('small', {}, real ? 'Đã chi ' + money(real) : p.each ? money(p.amount) + '/ng' : ALL), p.by > 0 && !real && h('small', {}, nameIn(t, p.by) + ' chi')), h('span', {className: 'n'}, money(planned(t, p)))),
      open && !real && h('button', {className: 'pill', ariaLabel: 'Ghi đã chi ' + p.title, onclick: () => openItem(t, 'costs', null, p)}, 'Ghi chi'));
  };
  const memberRow = p => h('div', {className: 'friend loose'}, h('button', {className: 'item', ...tap(() => openMember(t, p.m))}, avatar(p.m.name),
    h('span', {}, p.m.name + (p.m === s.keeper ? ' (thủ quỹ)' : ''), h('small', {}, p.paid + p.own ? 'Góp ' + money(p.paid + p.own) : p.m.expect < 0 ? 'Không phải đóng' : 'Chưa đóng')),
    open && h('span', {className: 'n ' + (p.wait ? 'bad' : 'done')}, p.wait ? money(p.wait) : 'Đủ')),
    open && p.wait > 0 && h('button', {className: 'pill', ariaLabel: p.m.name + ' đã đóng ' + money(p.wait), onclick: () => collect(t, p)}, 'Đã đóng'));
  const costRow = c => h('button', {className: 'item', ...tap(() => openItem(t, 'costs', c))}, icon(c.category),
    h('span', {}, c.title, h('small', {}, nameIn(t, c.by) + ' chi · ' + (c.who.length ? 'chia ' + c.who.length + ' người' : 'cả nhóm'))), h('span', {className: 'n'}, money(c.amount)));
  const body = {
    plan: () => [t.plan.length ? panel(t.plan.map(planRow)) : empty('Bấm dấu + để thêm các khoản dự chi như chỗ ở, xe, ăn uống. App tính mỗi người cần đóng bao nhiêu.')],
    fund: () => [open && personField(h('button', {type: 'button', className: 'pick drop keeper'}), 'Thủ quỹ', t.members, s.keeper.id, id => { editTrip(t.id, x => { x.keeper = id; }); reload(); }), panel(s.people.map(memberRow))],
    costs: () => [t.costs.length ? dayBook([...t.costs].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id), costRow) : empty('Chưa chi khoản nào. Bấm dấu + để ghi: ai trả, chia cho những ai.'),
      ...(t.costs.length ? [heading(t.closed ? 'Đã chốt' : 'Tạm tính', 'Thủ quỹ: ' + s.keeper.name), h('div', {className: 'panel settle'}, ...settleRows(s))] : [])],
    share: () => [panel([open && (s.plan > 0 || s.expect > 0 || !!t.note) && shareRow('Gửi kế hoạch', 'Dự chi, tiền đóng quỹ', SEND, () => shareTrip(t, false)), t.costs.length > 0 && shareRow('Gửi kết quả', 'Đã chi, chia tiền', SEND, () => shareTrip(t, true)),
      shareRow('Xuất Google Sheets', 'Bảng tính cho cả nhóm', 'M5 4h14v16H5zM5 9h14M5 14.500h14M11 9v11', () => sheetTrip(t))].filter(Boolean))]
  }[tripTab]();
  const done = t.closed ? h('button', {className: 'line wide', onclick: () => reopenTrip(t)}, 'Mở lại') : h('button', {className: 'primary wide', disabled: !t.costs.length, onclick: () => askClose(t)}, 'Chốt chuyến đi');
  return [title, top, tabs, ...body, tripTab === 'costs' && done].filter(Boolean);
}
const SEND = 'M4 12L20 4l-5 16-3.500-6.500zM11.500 13.500L20 4';
const shareRow = (title, about, path, onclick) => h('button', {className: 'item', onclick}, h('span', {className: 'ico sign', ariaHidden: 'true'}, svg(path)), h('span', {}, title, h('small', {}, about)), arrow(1));
const settleRows = s => [...s.people.filter(p => p.m !== s.keeper).map(p => h('div', {className: 'item'}, avatar(p.m.name), h('span', {}, p.m.name, h('small', {}, 'Phần chịu ' + money(p.share))),
  h('span', {className: 'n' + (p.left > 0 ? ' bad' : p.left < 0 ? '' : ' done')}, p.left ? money(Math.abs(p.left)) : 'Đủ', p.left !== 0 && h('small', {}, p.left > 0 ? 'đưa thêm' : s.keeper.me ? 'bạn trả lại' : 'nhận lại')))), kv('Phần của bạn', money(s.myShare))];
// Nút chọn một người, ghi rõ vai trò như "Thủ quỹ: Minh". list: [{id, name}].
function personField(button, label, list, id, changed) {
  const mark = () => button.firstChild.prepend(label + ': ');
  optionField(button, label, list.map(m => [m.id, m.name]), id, v => { mark(); changed(+v); });
  mark(); return button;
}
function closeTrip() { tripOpen = 0; render(); $('view').scrollTop = 0; }

function collect(t, p) {
  const pay = {id: freshId(t), date: addDays(0), amount: p.wait}, of = x => x.members.find(m => m.id === p.m.id);
  editTrip(t.id, x => of(x).pays.push(pay)); reload();
  toast(p.m.name + ' đã đóng ' + money(p.wait) + '.', () => { editTrip(t.id, x => { of(x).pays = of(x).pays.filter(y => y.id !== pay.id); }); reload(); toast('Đã hoàn tác.'); });
}

// done: gửi phần đã chi và chia tiền, không thì gửi ghi chú, dự chi và đóng quỹ.
function shareTrip(t, done) {
  const s = tripSums(t), list = (head, rows) => rows.length ? ['', head, ...rows.map(r => '- ' + r)] : [];
  // Mỗi người: phần chịu, đã góp tới giờ, còn đưa thêm hay nhận lại. Thủ quỹ chỉ có phần chịu, vì mọi khoản còn lại đều qua người này.
  const line = p => p.m.name + (p.m === s.keeper ? ' (thủ quỹ)' : '') + ': phần chịu ' + fullMoney(p.share) + (p.m === s.keeper ? '' : !p.left ? ', đã đủ' : (p.paid + p.own + p.got > 0 ? ', đã góp ' + fullMoney(p.paid + p.own + p.got) : '') + (p.left > 0 ? ', đưa thêm ' : ', nhận lại ') + fullMoney(Math.abs(p.left)));
  const lines = done
    ? [...list('Đã chi ' + fullMoney(s.spent) + ':', t.costs.map(c => c.title + ': ' + fullMoney(c.amount) + ' (' + nameIn(t, c.by) + ' chi)')), ...list(t.closed ? 'Chia tiền:' : 'Chia tiền (tạm tính):', s.people.map(line))]
    : [...(t.note ? ['', t.note] : []), ...list('Dự chi ' + fullMoney(s.plan) + ', mỗi người khoảng ' + fullMoney(s.perHead) + ':', t.plan.map(p => p.title + ': ' + fullMoney(planned(t, p)) + (p.by ? ' (' + nameIn(t, p.by) + ' chi)' : ''))), ...list('Đóng quỹ:', s.expect ? s.people.map(p => p.m.name + ': ' + (!p.expect ? 'không phải đóng' : fullMoney(p.expect) + (!p.wait ? ', đã đủ' : p.wait < p.expect ? ', còn ' + fullMoney(p.wait) : ''))) : [])];
  // "Tôi" gửi sang người khác sẽ khó hiểu.
  try { call('shareText', {text: [t.title + ' (' + tripDates(t) + ')', 'Thủ quỹ: ' + (s.keeper.me ? 'mình' : s.keeper.name), ...lines].join('\n').replace(/^- Tôi(?=:| \()/gm, '- Mình').replace(/\(Tôi chi\)/g, '(mình chi)') + (s.keeper.me && s.people.some(p => p.m !== s.keeper && (done ? p.left > 0 : p.wait > 0)) ? payText() : '')}); } catch (x) { toast(x.message); }
}

// Xuất cả chuyến ra file bảng tính để mở bằng Google Sheets. App không có quyền vào mạng nên người dùng tự đưa file lên Drive.
let sheetName = '';
function sheetTrip(t) {
  const input = h('input', {maxLength: 60, autocomplete: 'off', value: sheetName, placeholder: 'Ví dụ: Hoa'});
  ask('Xuất ra Google Sheets', 'Tạo file', [h('ol', {className: 'steps'}, ...[notify.supported ? 'Bấm Tạo file, rồi chọn nơi lưu là Google Drive.' : 'Bấm Tạo file, rồi chọn Lưu vào Drive hoặc Lưu vào Tệp.', 'Mở file bằng Google Sheets.', 'Bấm Chia sẻ, cho cả nhóm quyền chỉnh sửa để mọi người ghi được vào cột Ý kiến.'].map(x => h('li', {}, x))),
    h('label', {className: 'f'}, h('span', {}, 'Tên của bạn trong bảng'), input), h('p', {className: 'hint'}, 'File là số liệu lúc này. Cả nhóm sửa trên Sheets thì app không tự đổi theo.')], () => {
    sheetName = cleanName(input.value);
    call('saveFile', {name: plain(t.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-' + vnDate(addDays(0)) + '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', base64: true, content: base64(writeXlsx(tripSheets(t, sheetName || 'Người tạo bảng')))});
  });
}

// ----- Chốt: phần của mình vào sổ chi theo từng mục, phần còn thiếu vào Bạn bè và Tôi nợ -----
function askClose(t) {
  const s = tripSums(t), {due} = s.people.find(p => p.m.me), who = s.keeper.name;
  const after = s.keeper.me ? (s.people.some(p => p.due) ? 'Tiền còn thiếu sẽ vào mục Bạn bè hoặc Tôi nợ để theo dõi.' : 'Không ai còn thiếu ai.')
    : (due > 0 ? 'Khoản bạn đưa thêm cho ' + who + ' sẽ vào mục Tôi nợ. ' : due < 0 ? 'Khoản ' + who + ' trả lại bạn sẽ vào mục Bạn bè. ' : '') + 'Những người khác thanh toán với ' + who + ', app không theo dõi.';
  ask('Chốt ' + t.title, 'Chốt', [h('div', {className: 'settle'}, ...settleRows(s)),
    h('p', {}, (s.cats.length ? 'Phần của bạn sẽ vào Sổ chi theo ' + new Set(s.cats.map(c => c[0])).size + ' mục' + (new Set(s.cats.map(c => c[2].slice(0, 7))).size > 1 ? ', tháng nào chi thì vào tháng đó. ' : '. ') : '') + after)], () => { finishTrip(t, s); return ''; }, () => askClose(t));
}
function finishTrip(t, s) {
  const today = addDays(0), date = t.end < today ? t.end : today, method = lastMethod(), made = {expenses: [], bills: []}, main = s.cats.length ? s.cats[0][0] : t.costs[0].category;
  const bill = (owe, list) => made.bills.push(call('saveBill', {id: 0, owe, total: list.reduce((n, p) => n + Math.abs(p.due), 0), title: t.title, date, category: main, method, log: false, photos: [],
    shares: list.map(p => ({person: p.m.name, amount: Math.abs(p.due), paidOn: ''}))}));
  try {
    // Mục chi có thể đã bị xóa sau khi lên kế hoạch.
    new Set([main, ...s.cats.map(c => c[0])]).forEach(name => { if (!S.categories.some(c => c.name === name)) call('saveCategory', {id: 0, name, group: GROUPS[1], budget: 0, period: 'month'}); });
    // Chuyến đi qua hai tháng thì khoản của tháng nào vào sổ tháng đó.
    s.cats.forEach(([category, amount, last]) => made.expenses.push(call('saveExpense', {id: 0, date: last > today || last.slice(0, 7) === date.slice(0, 7) ? date : last, amount, category, description: t.title, method, kind: KINDS[0], note: '', photos: []})));
    // Mình giữ quỹ thì ghi từng người. Người khác giữ quỹ thì chỉ ghi khoản giữa mình và người đó, nhìn từ phía mình nên đổi dấu.
    const debts = s.keeper.me ? s.people : [{m: s.keeper, due: -s.people.find(p => p.m.me).due}], less = debts.filter(p => p.due > 0);
    if (less.length) bill(false, less);
    debts.filter(p => p.due < 0).forEach(p => bill(true, [p]));
    editTrip(t.id, x => { x.closed = true; x.made = made; });
  } catch (x) { undoMade(made); throw x; }
  setTimeout(() => toast('Đã chốt.' + (s.cats.length ? ' ' + money(s.myShare) + ' đã vào sổ chi.' : ''), () => { reopenTrip(tripById(t.id)); }));
}
function undoMade(made) {
  made.expenses.filter(id => S.expenses.some(e => e.id === id)).forEach(id => call('deleteExpense', {id, drop: true}));
  made.bills.filter(id => S.bills.some(b => b.id === id)).forEach(id => call('deleteBill', {id, drop: true}));
}
// Mở lại: rút các khoản đã tạo. Ai đã trả sau khi chốt thì chuyển thành tiền đóng quỹ, để không mất dấu.
function reopenTrip(t) {
  if (!t.made) return ask('Mở lại ' + t.title, 'Mở lại', [h('p', {}, 'Chuyến này lấy từ file Excel nên app không biết những khoản nào trong Sổ chi và Chia tiền là của chuyến.'),
    h('p', {}, 'Mở lại thì các khoản đó vẫn còn. Trước khi chốt lần nữa, bạn hãy tự xóa chúng để khỏi tính hai lần.')], () => { editTrip(t.id, x => { x.closed = false; }); return 'Đã mở lại.'; });
  try {
    S = call('state');
    const late = S.bills.filter(b => t.made.bills.includes(b.id)).flatMap(b => b.shares.filter(x => x.paidOn).map(x => ({person: x.person, date: x.paidOn, amount: b.owe === keeperOf(t).me ? -x.amount : x.amount})));
    undoMade(t.made);
    editTrip(t.id, x => {
      x.closed = false; x.made = null;
      late.forEach(l => { const m = x.members.find(y => keeperOf(t).me ? y.name === l.person : y.me); if (m) m.pays.push({id: freshId(x), date: l.date, amount: l.amount}); });
    });
    reload(); toast('Đã mở lại. Các khoản đã vào sổ được rút ra.');
  } catch (x) { reload(); toast(x.message); }
}
const fromTrip = b => S.trips.some(t => t.made && t.made.bills.includes(b.id));

// ----- Tạo, sửa chuyến đi -----
function openTripForm(t) {
  let names = t ? [] : [ME], keeper = t ? keeperOf(t).id : ME;
  $('tTitle').textContent = t ? 'Sửa chuyến đi' : 'Chuyến đi mới';
  $('tName').value = t ? t.title : ''; $('tNote').value = t ? t.note : ''; $('tPerson').value = '';
  dateField($('tEnd'), t ? t.end : addDays(1), undefined, '', 12, []);
  dateField($('tStart'), t ? t.start : addDays(0), v => { if ($('tEnd').value < v) dateField($('tEnd'), v, undefined, '', 12, []); }, '', 12, []);
  $('tPeople').hidden = !!t;
  const draw = () => {
    if (!t && !names.includes(keeper)) keeper = ME;
    if (t) personField($('tKeeper'), 'Thủ quỹ', t.members, keeper, id => { keeper = id; });
    else personField($('tKeeper'), 'Thủ quỹ', names.map((name, i) => ({id: i, name})), names.indexOf(keeper), i => { keeper = names[i]; });
    $('tChosen').replaceChildren(...names.map(n => n === ME ? h('span', {className: 'tag'}, n) : h('button', {type: 'button', className: 'tag', ariaLabel: 'Bỏ ' + n, onclick: () => { names = names.filter(x => x !== n); draw(); }}, n, svg(X))));
    $('tFriends').replaceChildren(...tripNames().filter(n => !names.includes(n)).slice(0, 12).map(n => h('button', {type: 'button', onclick: () => { names.push(n); draw(); }}, '+ ' + n)));
  };
  const add = () => {
    const name = goodName($('tPerson').value, names); $('tPerson').value = '';
    if (name) { names.push(name); draw(); }
  };
  $('tAdd').onclick = () => { add(); $('tPerson').focus(); };
  $('tPerson').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  $('tDelete').style.display = t ? '' : 'none';
  $('tDelete').onclick = () => { try { const kept = call('deleteTrip', {id: t.id}); $('trip').close(); tripOpen = 0; reload(); toast('Đã xóa chuyến đi.', () => bringBack(kept)); } catch (x) { $('trip').querySelector('.err').textContent = x.message; } };
  draw();
  submit('trip', () => {
    if (!t && $('tPerson').value.trim()) add();
    const title = $('tName').value.trim(), start = $('tStart').value, end = $('tEnd').value, note = $('tNote').value.trim();
    if (!title) throw new Error('Hãy nhập tên chuyến đi.');
    if (end < start) throw new Error('Ngày về phải từ ngày đi trở đi.');
    if (t) { editTrip(t.id, x => Object.assign(x, {title, start, end, note, keeper})); return 'Đã lưu.'; }
    if (names.length < 2) throw new Error('Hãy thêm ít nhất một người đi cùng.');
    welcome(names);
    tripOpen = call('saveTrip', {id: 0, title, start, end, note, closed: false, made: null, keeper: names.indexOf(keeper) + 1, members: names.map((name, i) => ({id: i + 1, me: name === ME, name, expect: 0, pays: []})), plan: [], costs: []});
    tripTab = 'plan'; pastTrips = false; resetSift();
    return 'Đã tạo. Giờ bạn thêm các khoản dự chi.';
  });
  $('trip').querySelector('.body').scrollTop = 0;
  if (!t) $('tName').focus(); else document.activeElement.blur();
}
// Tên đã chuẩn hóa, dùng lại cách viết cũ nếu đã có. Trùng hoặc rỗng thì ''.
function goodName(text, taken) {
  const name = cleanName(text), known = allNames().find(n => n.toLowerCase() === name.toLowerCase()) || name;
  return !name || [...taken, ME, FUND].some(n => n.toLowerCase() === known.toLowerCase()) ? '' : known;
}

// ----- Khoản dự chi hoặc đã chi -----
function openItem(t, kind, item, from) {
  const plan = kind === 'plan', src = item || from, d = $('titem');
  let cat = src ? src.category : '', each = !!(plan && item && item.each), by = src && (src.by || plan || item) ? src.by || 0 : plan || tripSums(t).paid > 0 ? 0 : keeperOf(t).id, who = new Set(item && !plan && item.who.length ? item.who : t.members.map(m => m.id));
  const twin = twinBox('iTwin'), isMe = id => (id ? t.members.find(m => m.id === id) : keeperOf(t)).me;
  $('iTitle').textContent = (item ? 'Sửa khoản ' : 'Thêm khoản ') + (plan ? 'dự chi' : 'đã chi');
  $('iName').value = src ? src.title : '';
  $('iPlan').hidden = !plan; $('iCost').hidden = plan;
  const hint = () => {
    const n = field ? field.read() : 0, ok = n > 0;
    // Tiền do mình trả: nếu đã ghi cả khoản vào Sổ chi thì lúc chốt sẽ tính thêm lần nữa.
    if (!plan) twin.look(!item && isMe(by) ? n : 0, $('iDate').value, $('iName').value);
    $('iHint').textContent = !ok ? '' : plan ? (each ? 'Cả nhóm ' + plainMoney(n * t.members.length) : 'Mỗi người khoảng ' + plainMoney(Math.ceil(n / t.members.length / 1000) * 1000)) : who.size ? 'Mỗi người chịu ' + plainMoney(Math.floor(n / who.size)) : '';
  };
  let field = null;
  field = amountField('iAmount', item ? item.amount : from ? planned(t, from) : 0, src ? unitFor([item ? item.amount : planned(t, from)]) : undefined, f => { field = f; hint(); });
  choose($('iEach'), [ALL, EACH], () => each ? EACH : ALL, v => { each = v === EACH; hint(); });
  const all = pickableCategories(cat); if (cat && !all.includes(cat)) all.push(cat);
  categoryField($('iCat'), all, cat, v => { cat = v; });
  personField($('iBy'), 'Người chi', [{id: 0, name: FUND}, ...t.members], by, id => { by = id; hint(); });
  $('iName').oninput = () => hint();
  if (!plan) {
    dateField($('iDate'), item ? item.date : addDays(0), () => hint(), '', 12);
    const draw = () => { $('iWho').replaceChildren(...t.members.map(m => h('button', {type: 'button', ariaPressed: String(who.has(m.id)), onclick: () => { who.has(m.id) ? who.delete(m.id) : who.add(m.id); draw(); hint(); }}, m.name))); };
    draw();
  }
  hint();
  const list = x => x[kind];
  $('iDelete').style.display = item ? '' : 'none';
  $('iDelete').onclick = () => {
    try {
      editTrip(t.id, x => { x[kind] = list(x).filter(y => y.id !== item.id); if (plan) x.costs.forEach(c => { if (c.plan === item.id) c.plan = 0; }); });
      d.close(); reload(); toast('Đã xóa ' + item.title + '.', () => { call('saveTrip', t); reload(); toast('Đã khôi phục.'); });
    } catch (x) { d.querySelector('.err').textContent = x.message; }
  };
  submit('titem', () => {
    const amount = field.read(), title = $('iName').value.trim() || cat;
    if (!(amount > 0)) throw new Error('Hãy nhập số tiền.');
    if (!cat) throw new Error('Hãy chọn mục chi.');
    if (!plan && !who.size) throw new Error('Hãy chọn ít nhất một người chịu khoản này.');
    const base = {title, category: cat, amount}, value = plan ? {...base, each, by} : {...base, date: $('iDate').value, by, who: who.size === t.members.length ? [] : t.members.map(m => m.id).filter(id => who.has(id)), plan: item ? item.plan : from ? from.id : 0};
    const old = plan ? null : twin.get();
    editTrip(t.id, x => { if (item) Object.assign(list(x).find(y => y.id === item.id), value); else list(x).push({id: freshId(x), ...value}); });
    if (old) giveWay(old, 0);
    tripTab = kind;
    return item ? 'Đã lưu.' : 'Đã thêm ' + title + '.' + gaveWay(old);
  });
  d.querySelector('.body').scrollTop = 0;
  if (!src) $('iName').focus(); else document.activeElement.blur();
}

// ----- Một thành viên: số phải đóng và các lần đã đóng -----
function openMember(t, m) {
  const d = $('tmember'), s = tripSums(t), p = m && s.people.find(x => x.m.id === m.id);
  let pays = m ? [...m.pays] : [];
  $('mTitle').textContent = m ? m.name : 'Thêm người';
  $('mName').value = m && !m.me ? m.name : ''; $('mNameRow').hidden = !!m && m.me;
  const known = m ? Math.max(0, m.expect) : 0, expect = amountField('mExpect', known, known ? unitFor([known]) : undefined), pay = amountField('mPay', 0);
  $('mExpect').placeholder = 'Chia đều'; if (m && m.expect < 0) $('mExpect').value = '0';
  $('mAuto').textContent = (m && !m.expect ? 'Đang chia đều: ' + plainMoney(p.expect) + '.' : 'Bỏ trống thì chia đều theo dự chi.') + ' Không phải đóng thì nhập 0.';
  // Người đi từ giữa chuyến thì không chịu các khoản cả nhóm đã chi trước đó.
  const whole = m ? 0 : t.costs.filter(c => !c.who.length).length;
  $('mAllRow').hidden = !whole; $('mAll').checked = true; $('mAllRow').querySelector('span').textContent = 'Tính cả vào ' + whole + ' khoản cả nhóm đã chi. Đi từ giữa chuyến thì bỏ dấu này.';
  $('mPays').hidden = !m;
  dateField($('mDate'), addDays(0), undefined, '', 12);
  const draw = () => $('mList').replaceChildren(...pays.map(x => h('div', {className: 'item'}, h('span', {}, plainMoney(Math.abs(x.amount)), h('small', {}, (x.amount < 0 ? 'Quỹ trả lại ngày ' : 'Đóng ngày ') + shortDate(x.date))),
    h('button', {type: 'button', className: 'text', ariaLabel: 'Bỏ lần đóng ' + plainMoney(x.amount), onclick: () => { pays = pays.filter(y => y !== x); draw(); }}, 'Bỏ'))));
  draw();
  $('mDelete').style.display = m && !m.me ? '' : 'none';
  $('mDelete').onclick = () => {
    const err = d.querySelector('.err');
    if (m.pays.length || t.costs.some(c => c.by === m.id || c.who.includes(m.id))) { err.textContent = m.name + ' đã đóng tiền hoặc có trong khoản đã chi, hãy sửa các khoản đó trước.'; return; }
    if (keeperOf(t) === m) { err.textContent = m.name + ' đang là thủ quỹ, hãy chọn người khác giữ quỹ trước.'; return; }
    if (t.members.length < 3) { err.textContent = 'Chuyến đi cần ít nhất hai người.'; return; }
    try { editTrip(t.id, x => { x.members = x.members.filter(y => y.id !== m.id); x.plan.forEach(y => { if (y.by === m.id) y.by = 0; }); }); d.close(); reload(); toast('Đã bỏ ' + m.name + '.', () => { call('saveTrip', t); reload(); toast('Đã khôi phục.'); }); } catch (x) { err.textContent = x.message; }
  };
  submit('tmember', () => {
    const others = t.members.filter(x => x !== m).map(x => x.name), name = m && m.me ? ME : goodName($('mName').value, others), more = pay.optional();
    if (!name) throw new Error($('mName').value.trim() ? 'Tên này đã có trong chuyến đi.' : 'Hãy nhập tên.');
    const due = expect.optional(), value = {name, expect: !due && $('mExpect').value.trim() ? -1 : due};
    if (!m) welcome([name]);
    editTrip(t.id, x => {
      if (!m && whole && !$('mAll').checked) x.costs.forEach(c => { if (!c.who.length) c.who = x.members.map(y => y.id); });
      if (!m) { x.members.push({id: freshId(x), me: false, ...value, pays: []}); return; }
      Object.assign(x.members.find(y => y.id === m.id), value, {pays: [...pays]});
      if (more > 0) x.members.find(y => y.id === m.id).pays.push({id: freshId(x), date: $('mDate').value, amount: more});
    });
    return m ? 'Đã lưu.' : 'Đã thêm ' + name + '.';
  });
  d.querySelector('.body').scrollTop = 0;
  if (!m) $('mName').focus(); else document.activeElement.blur();
}
const addToTrip = t => t.closed ? toast('Chuyến này đã chốt. Bấm Mở lại để sửa.') : tripTab === 'fund' ? openMember(t) : openItem(t, tripTab === 'share' ? 'costs' : tripTab);
