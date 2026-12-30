'use strict';
const $ = id => document.getElementById(id);
let day = isoDate(new Date()), S, tab = 'ledger', month = day.slice(0, 7), year = +day.slice(0, 4), query = '', timer;

function call(method, args = {}) {
  const r = JSON.parse(Native.call(method, JSON.stringify(args)));
  if (!r.ok) throw new Error(r.error);
  return r.data;
}
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in e && k !== 'style' ? e[k] = v : e.setAttribute(k, v);
  e.append(...kids.filter(k => k != null && k !== false).map(k => typeof k === 'string' ? amounts(k) : k));
  return e;
}
// Số tiền trong câu: không bị ngắt giữa số và chữ đ. Lúc ẩn thì vẽ bốn chấm.
const SHOWN = /(•{4}|\d[\d.]*(?: đ|k)(?!\p{L}))/u;
const mask = () => h('bdi', {className: 'mask'}, document.createTextNode(DOTS));
function amounts(text) {
  const parts = text.split(SHOWN).filter(Boolean).map(x => {
    if (!SHOWN.test(x)) return x;
    if (x === DOTS) return mask();
    const e = document.createElement('bdi'); e.className = 'sum'; e.textContent = x; return e;
  });
  if (parts.length < 2) return parts[0] ?? '';
  const all = document.createElement('bdi'); all.append(...parts); return all;
}
const bar = (part, over, group = '') => h('span', {className: 'bar ' + group + (over ? ' over' : '')}, h('i', {style: 'width:' + Math.min(100, part * 100) + '%'}));
// Mỗi hình chỉ dựng một lần, các lần sau chép lại cho nhanh.
const drawings = new Map();
function svg(d, cls = '') {
  const key = cls + '|' + d;
  if (!drawings.has(key)) { const t = document.createElement('span'); t.innerHTML = '<svg' + (cls && ' class="' + cls + '"') + ' viewBox="0 0 24 24"><path d="' + d + '"/></svg>'; drawings.set(key, t.firstChild); }
  return drawings.get(key).cloneNode(true);
}
const arrow = d => svg(d < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7');
const ICONS = {
  'Trọ': 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', 'Điện, nước, internet': 'M13 3L5 14h6l-1 7 8-11h-6z', 'Ăn uống': 'M6 3v7a2 2 0 004 0V3M8 12v9M17 3c-2 1-3 4-3 7h3zM17 3v18',
  'Đi lại': 'M5 16V11l2-5h10l2 5v5zM5 11h14M7 16v3M17 16v3M8 13.5h.01M16 13.5h.01', 'Sức khỏe': 'M12 20S4 15 4 9a4 4 0 018-1.500A4 4 0 0120 9c0 6-8 11-8 11z',
  'Giáo dục': 'M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14', 'Gia đình': 'M8 11a3 3 0 100-6 3 3 0 000 6zM2.500 20c0-4 2.500-6 5.500-6s5.500 2 5.500 6M16 11a2.500 2.500 0 100-5M16.500 14c3 0 5 2 5 6',
  'Mua sắm': 'M5 8h14l1 13H4zM9 11V7a3 3 0 016 0v4', 'Giải trí': 'M7 8h10a5 5 0 015 5c0 6-4 5-6 2H8c-2 3-6 4-6-2a5 5 0 015-5zM8 10.500v3M6.500 12h3M16.500 12h.01', 'Làm đẹp': 'M12 3l2 6 6 2-6 2-2 7-2-7-6-2 6-2z',
  'Tiệc': 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-5 0-5-4-3-4s3 4 3 4 1-4 3-4 2 4-3 4z', 'Du lịch': 'M10 14L3 11l2-2 6 1 5-5c1-1 3-1 3 0s0 2-1 3l-5 5 1 6-2 2z',
  'Tiết kiệm': 'M4 7h15v12H4zM4 7l11-3v3M15 13h4', 'Đầu tư': 'M4 17l5-5 4 3 7-8M15 7h5v5', 'Khác': 'M6 12h.01M12 12h.01M18 12h.01'};
const groupOf = name => Math.max(0, GROUPS.indexOf((S.categories.find(c => c.name === name) || {}).group));
// Mỗi mục chi một màu riêng để nhìn lướt là nhận ra. Mục tự thêm lấy màu theo tên.
const HUES = {'Trọ': '#5b5bd6', 'Điện, nước, internet': '#b26a00', 'Ăn uống': '#c94f0e', 'Đi lại': '#2a78d6', 'Sức khỏe': '#d6336c', 'Giáo dục': '#0b8286', 'Gia đình': '#99582f',
  'Mua sắm': '#c2378f', 'Giải trí': '#8e4ec6', 'Làm đẹp': '#cf4a8b', 'Tiệc': '#cc3d3d', 'Du lịch': '#0b7fb3', 'Tiết kiệm': '#008a50', 'Đầu tư': '#4d7c0f', 'Khác': '#64748b'};
const hue = name => HUES[name] || Object.values(HUES)[[...name].reduce((n, c) => n * 31 + c.codePointAt(0) >>> 0, 7) % 14];
function glyph(name) {
  if (!ICONS[name]) return [...name][0].toUpperCase();
  return svg(ICONS[name], 'ic');
}
const icon = name => h('span', {className: 'ico hue', style: 'background:' + hue(name), ariaHidden: 'true'}, glyph(name));
const X = 'M6 6l12 12M18 6L6 18';
// Ngày và tháng trong app luôn có hai chữ số: 05.09, 05.09.2026, Tháng 09.2026.
const shortDate = d => d.slice(8, 10) + '.' + d.slice(5, 7);
// Nút con mắt: ẩn, hiện số tiền ở mọi nơi cho tới lần mở app sau.
const EYE = 'M2.500 12s3.500-6.500 9.500-6.500S21.500 12 21.500 12s-3.500 6.500-9.500 6.500S2.500 12 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z';
const eye = () => h('button', {type: 'button', className: 'eye', ariaLabel: veiled ? 'Hiện số tiền' : 'Ẩn số tiền', onclick: () => veil(!veiled)}, svg(veiled ? EYE + 'M4 4l16 16' : EYE));
// Hộp thoại đang mở có số tiền thì có hàm again để vẽ lại tại chỗ.
function veil(on) {
  veiled = on; reload();
  document.querySelectorAll('dialog[open]').forEach(d => {
    if (!d.again) return;
    const box = [d, ...d.querySelectorAll('.body')].find(e => e.scrollTop) || d, top = box.scrollTop;
    d.again(); box.scrollTop = top;
  });
}
// Gõ tới giới hạn thì nói rõ, để không tưởng bàn phím bị lỗi.
document.addEventListener('input', e => { const t = e.target; if (t.matches('input[maxlength]:not([inputmode=decimal])') && t.maxLength > 12 && t.value.length === t.maxLength) toast('Tối đa ' + t.maxLength + ' ký tự.'); });
function drawEyes() { document.querySelectorAll('.eyes').forEach(s => s.replaceChildren(eye())); }
// Thẻ tổng: mỗi số có tên riêng. side: [tên, giá trị] ở bên phải, foot: các dòng nằm dưới.
// Hai số dài quá thì thu nhỏ chữ để vẫn nằm trên một hàng.
const hero = (cls, label, value, side, ...foot) => { const long = side && !veiled ? digits(inKilo(value) ? value / 1000 : value) + side[1].length : 0; return h('div', {className: 'hero ' + cls},
  h('div', {className: 'sums' + (long > 20 ? ' tight' : '') + (long > 22 ? ' huge' : '') + (theme.large && long > 16 && long < 23 ? ' fit' : theme.large && long > 11 && long < 17 ? ' snug' : '')}, h('div', {}, h('small', {}, label, eye()), big(value)), side && h('div', {}, h('small', {}, side[0]), h('b', {className: 'n'}, side[1]))), ...foot); };
const empty = text => h('div', {className: 'empty'}, svg('M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'), h('p', {}, text));
const big = n => veiled ? h('p', {className: 'total', ariaLabel: 'Số tiền đang ẩn'}, mask()) : h('p', {className: 'total'}, (inKilo(n) ? n / 1000 : n).toLocaleString('vi-VN'), h('small', {}, inKilo(n) ? (n ? 'k' : '') : ' đ'));

function toast(msg, undo) {
  if (allRecorded) { allRecorded = false; msg += ' Không còn khoản nào chờ ghi.'; }
  const t = $('toast'), b = t.querySelector('button');
  // Máy có WebView cũ chưa hỗ trợ popover thì chỉ dùng class.
  const close = () => { if (t.hidePopover && t.classList.contains('on')) t.hidePopover(); t.classList.remove('on'); };
  close(); clearTimeout(timer);
  // Câu đầu là việc vừa làm, phần sau là giải thích, xuống hàng riêng.
  const [, head, rest] = msg.match(/^(.{4,40}?\.) (.+)$/) || [];
  t.querySelector('span').replaceChildren(...(head ? [h('b', {}, head), ' ', h('small', {}, rest)] : [amounts(msg)]));
  t.classList.toggle('good', !!undo || msg.startsWith('Đã ')); t.classList.toggle('undo', !!undo);
  b.hidden = !undo; b.onclick = () => { close(); try { undo(); } catch (e) { toast(e.message); } };
  dock(t); t.classList.add('on'); timer = setTimeout(close, undo ? 8000 : Math.max(3500, msg.length * 75));
}
// Đặt vào hộp thoại trên cùng thì mới bấm được. Hộp thoại đó đóng lại thì dời ra ngoài, để không mất nút Hoàn tác.
function dock(e) {
  const host = topDialog() || document.body;
  host.append(e); if (e.showPopover) e.showPopover();
  if (host !== document.body) host.addEventListener('close', () => { if (e.parentNode === host && e.classList.contains('on')) dock(e); }, {once: true});
}

veiled = theme.veil === true;
// Vừa xử lý xong khoản chờ ghi cuối cùng: thông báo hiện ngay sau đó nói thêm một câu.
let allRecorded = false;
function reload() { redraws++; drawEyes(); S = call('state'); notify = call('notifyStatus'); loadNotices();
  if (lastWaiting && !waitingCount()) { allRecorded = true; setTimeout(() => { allRecorded = false; }); }
  render(); drawInbox(); if ($('plans').open) drawPlans(); if ($('fixeds').open) drawFixeds(); if ($('extras').open) drawExtras(); }
// ----- Chạm đúp -----
// Cú chạm đầu có thể làm danh sách dồn lên, hoặc mở hay đóng một màn hình. Cú chạm theo ngay sau đó trúng một nút khác nên phải bỏ qua.
// Bấm nhanh nhiều lần vào cùng một nút, như +10k hay mũi tên đổi tháng, thì vẫn tính đủ.
let redraws = 0, lastTap;
const tapped = e => e && (e.closest('button,a,label,summary') || e), tapName = e => e.ariaLabel || e.textContent;
document.addEventListener('click', e => {
  // Bấm bằng bàn phím, bằng trình đọc màn hình hoặc do app tự bấm thì không có tọa độ.
  if (!e.isTrusted || !e.clientX && !e.clientY) return;
  const was = lastTap, now = e.timeStamp, pause = was ? now - was.seen : Infinity;
  if (pause < 15) return; // chạm vào chữ cạnh ô chọn thì trình duyệt tự bấm tiếp ô đó
  // Chạm dồn dập thì chỉ bỏ qua trong một giây, để nút không như bị đơ.
  if (pause < 400 && now - was.at < 1000 && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 30) {
    const here = tapped(document.elementFromPoint(was.x, was.y));
    if (redraws !== was.redraws || here !== was.on && !(here && here.closest('.period') && tapName(here) === was.name)) {
      was.seen = now; e.preventDefault(); e.stopImmediatePropagation(); return;
    }
  }
  const on = tapped(e.target);
  lastTap = {at: now, seen: now, x: e.clientX, y: e.clientY, on, name: tapName(on), redraws};
}, true);
// App mở qua đêm: sang ngày mới thì vẽ lại. Đang xem tháng, năm hiện tại thì chuyển theo, đang xem kỳ cũ thì giữ nguyên.
function newDay() {
  const today = isoDate(new Date()), was = day;
  if (document.hidden || today === was) return;
  day = today;
  if (month === was.slice(0, 7)) month = today.slice(0, 7);
  if (year === +was.slice(0, 4)) year = +today.slice(0, 4);
  if (F.day === was) F.day = today;
  if (F.year === +was.slice(0, 4)) F.year = +today.slice(0, 4);
  reload();
}
document.addEventListener('visibilitychange', newDay); setInterval(newDay, 30000);
// Trang Sổ chi ghi đủ số tiền, kể cả khi chỉ vẽ lại danh sách lúc đang tìm.
function inFull(draw) { kilo = tab !== 'ledger'; try { return draw(); } finally { kilo = true; } }
let shownKey;
function render() {
  // Chỉ chạy hiệu ứng khi sang trang hoặc đổi kỳ, không chạy lại khi vừa lưu hay lọc.
  $('view').classList.toggle('oneline', tab === 'ledger' && !detail || tab === 'split' && !tripOpen);
  const key = [tab, openGroup, tripOpen, detail && detail.title, tab === 'year' ? year : month].join('|');
  $('view').classList.toggle('fresh', key !== shownKey); shownKey = key;
  document.querySelectorAll('nav [data-tab]').forEach(b => b.dataset.tab === (REPORTS[tab] ? 'report' : tab) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.querySelector('nav [data-tab=split]').classList.toggle('due', dueNames().length > 0); // có người đến hẹn nhắc
  $('fab').ariaLabel = tab === 'split' ? (splitTab !== 'trips' ? 'Thêm hóa đơn chung' : tripOpen ? 'Thêm vào chuyến đi' : 'Tạo chuyến đi') : 'Ghi khoản chi';
  const page = inFull(() => [REPORTS[tab] && !detail && reportSwitch(), ...(detail ? detailView : {ledger, split: splitView, month: monthView, year: yearView, budget: budgetView, settings}[tab])()].filter(Boolean));
  // Dòng chọn tháng hoặc nút quay lại nằm luôn trong thẻ tổng ngay dưới nó.
  const at = page.findIndex(e => e.classList.contains('period'));
  if (at >= 0 && page[at + 1] && page[at + 1].classList.contains('hero')) page[at + 1].prepend(page.splice(at, 1)[0]);
  $('view').replaceChildren(...page);
}
// Chuyển mục từ thanh dưới hoặc nút ở đầu trang: bắt đầu lại, không còn đường quay lại.
function go(t) { trail = []; show(t); }
function show(t) {
  tab = t === 'report' ? report : t;
  if (REPORTS[tab]) report = tab;
  openGroup = detail = null; tripOpen = 0;
  render(); $('view').scrollTop = 0;
}

function period(label, move, name) {
  return h('div', {className: 'period'},
    h('button', {ariaLabel: name + ' trước', onclick: () => move(-1)}, arrow(-1)), h('h1', {}, label),
    h('button', {ariaLabel: name + ' sau', onclick: () => move(1)}, arrow(1)));
}
const monthNav = () => period(monthName(month), d => {
  const [y, m] = month.split('-').map(Number); month = isoDate(new Date(y, m - 1 + d, 1)).slice(0, 7); movedTo = ''; render();
}, 'Tháng');
const ofMonth = m => S.expenses.filter(e => e.date.startsWith(m));
// Khoản ghi ngày sau hôm nay là sắp chi: vẫn nằm trong sổ, tới ngày mới tính vào Đã chi.
const spentOnly = list => { const today = addDays(0); return list.filter(e => e.date <= today); };
const comingOnly = list => { const today = addDays(0); return list.filter(e => e.date > today); };
const comingText = list => list.length > 0 && h('p', {className: 'lead coming'}, 'Sắp chi thêm ' + money(sum(list)) + ' (' + list.length + ' khoản)');
// when: tháng hoặc năm cần xem; bỏ trống thì theo mức đang đặt, nhân cho số tháng.
const budgetOf = (cats, when, months = 1) => cats.reduce((s, c) => s + (when ? budgetIn(c, when) : c.hidden ? 0 : budgetFor(c, months)), 0);
const budgetTotal = (when, months) => budgetOf(S.categories, when, months);

const kv = (k, v, cls = '') => h('div', {className: 'kv'}, h('span', {}, k), h('b', {className: 'n ' + cls}, v));

const row = (t, sub, v, onclick, ic) => h('button', {className: 'item', onclick}, ic && icon(t), h('span', {}, t, sub && h('small', {}, sub)), v != null && h('span', {className: 'n'}, v));

// Dòng cài đặt: hiện lựa chọn hiện tại, bấm vào mới mở danh sách.
// dots: màu mẫu của từng lựa chọn, nếu có.
function choiceRow(label, options, value, changed, mark, dots = {}) {
  const button = h('button', {className: 'item', ariaHasPopup: 'listbox'}), show = v => { button.value = v; button.replaceChildren(...(mark ? [mark] : []), h('span', {}, label), h('span', {className: 'n choice'}, v), svg('M7 10l5 5 5-5')); };
  button.onclick = () => openMenu(button, label, options.map(o => [o, o, dots[o]]), v => { show(v); changed(v); });
  show(value);
  return button;
}
function backup() {
  try { call('exportBackup', {name: 'chi-tieu-sao-luu-' + vnDate(addDays(0)) + '.zip'}); } catch (e) { toast(e.message); }
}
// Dòng Sao lưu tự nhắc khi đã hơn 30 ngày chưa sao lưu; chưa sao lưu lần nào thì tính từ khoản chi cũ nhất.
function backupRow() {
  const since = S.backupAt || S.expenses.reduce((a, e) => !a || e.date < a ? e.date : a, ''), late = since && since < addDays(-30);
  const text = !S.backupAt ? (late ? 'Chưa sao lưu lần nào, bấm để lưu' : 'Chưa sao lưu lần nào. Gồm cả ảnh hóa đơn')
    : late ? 'Đã ' + Math.round((new Date(addDays(0)) - new Date(since)) / 864e5) + ' ngày chưa sao lưu, bấm để sao lưu' : 'Lần gần nhất: ' + S.backupAt.split('-').reverse().join('.');
  return h('button', {className: 'item', onclick: backup}, h('span', {}, 'Sao lưu', h('small', {className: late ? 'bad' : ''}, text)));
}
// Xuất cả app ra một file Excel, hoặc một phần ra CSV.
function exportRow() {
  const button = row('Xuất dữ liệu', 'Excel hoặc CSV', null, () => openMenu(button, 'Xuất dữ liệu', [['all', 'Cả app (Excel)'], ...Object.keys(TABLES).map(n => [n, n + ' (CSV)'])], exportData));
  return button;
}
function exportData(part) {
  const t = TABLES[part], name = t ? part : '';
  const file = 'chi-tieu-' + (name ? plain(name).replace(/ /g, '-') + '-' : '') + vnDate(addDays(0));
  if (t && !t.rows(S).length) return toast('Phần ' + name + ' chưa có gì để xuất.');
  try {
    call('saveFile', t ? {name: file + '.csv', mime: 'text/csv', content: tableCsv(t, S)}
      : {name: file + '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', base64: true, content: base64(writeXlsx(appSheets(S)))});
  } catch (e) { toast(e.message); }
}
// Hoàn tác lần khôi phục hoặc nhập Excel gần nhất: chỉ hiện khi còn bản giữ lại.
function undoRow() {
  const kept = call('restorePoint'), [title, when] = kept && kept.kind === 'import' ? ['Hoàn tác nhập Excel', 'lần nhập Excel'] : ['Hoàn tác khôi phục', 'lần khôi phục'];
  return kept && row(title, 'Về dữ liệu trước ' + when + ' ' + kept.at.split('-').reverse().join('.'), null, () =>
    ask(title, 'Lấy lại', [h('p', {}, 'App sẽ trở về dữ liệu ngay trước ' + when + ', gồm ' + kept.expenses + ' khoản chi.'), h('p', {}, 'Những gì bạn ghi sau ' + when + ' đó sẽ mất.')], undoRestore));
}
// Thông báo có nút Hoàn tác, dùng ngay sau khi khôi phục hoặc nhập Excel.
const undoable = text => { setTimeout(() => toast(text, () => { try { const done = undoRestore(); reload(); toast(done); } catch (e) { toast(e.message); } })); return ''; };
function undoRestore() {
  const n = call('undoRestore'); query = ''; resetFilter(); resetSift(); showTheme(call('theme'));
  return 'Đã hoàn tác. Sổ có lại ' + n + ' khoản chi.';
}
// Vừa xóa: khoản chi, hóa đơn, lịch hẹn, khoản cố định và chuyến đi, giữ lại 7 ngày. Mới xóa lên trước.
const TRASH = {expense: 'Khoản chi', bill: 'Hóa đơn', event: 'Lịch hẹn', fixed: 'Khoản cố định', trip: 'Chuyến đi'};
function bringBack(id) { call('restoreTrash', {id}); reload(); toast('Đã khôi phục.'); }
function drawTrash() {
  const line = x => {
    const name = x.title || x.category, mark = {event: CALENDAR, trip: ICONS['Du lịch']}[x.kind];
    return h('div', {className: 'friend'}, h('div', {className: 'item'}, mark ? h('span', {className: 'ico none', ariaHidden: 'true'}, svg(mark)) : icon(x.category),
      h('span', {}, name, h('small', {}, (x.kind === 'bill' && x.owe ? 'Trả hộ' : TRASH[x.kind]) + (x.date ? ' ' + shortDate(x.date) : '')), h('small', {}, (x.amount > 0 ? money(x.amount) + ' · xóa ' : 'Xóa ') + shortDate(x.deletedAt.slice(0, 10))))),
      h('button', {type: 'button', className: 'pill', ariaLabel: 'Lấy lại ' + name, onclick: () => {
        try { call(x.kind === 'expense' ? 'restoreExpense' : x.kind === 'bill' ? 'restoreBill' : 'restoreTrash', {id: x.id}); } catch (e) { toast(e.message); return; }
        reload(); drawTrash(); toast('Đã lấy lại ' + name + '.');
      }}, 'Lấy lại'));
  };
  const list = call('trash').sort((a, b) => b.deletedAt.localeCompare(a.deletedAt) || b.id - a.id);
  $('zList').replaceChildren(list.length ? h('div', {className: 'panel'}, ...list.map(line)) : empty('Không có gì vừa xóa.'), h('p', {className: 'hint'}, 'App giữ lại 7 ngày sau khi xóa, rồi xóa hẳn. File sao lưu không có phần này.'));
}
function openTrash() { $('trash').again = openTrash; drawTrash(); $('trash').showModal(); $('zList').scrollTop = 0; }
// Biểu tượng màu ở đầu dòng cài đặt.
const SIGNS = {
  cap: 'M5 4h14M12 20V8M7.500 12.500L12 8l4.500 4.500',
  theme: 'M20 14.500A8 8 0 019.500 4a8 8 0 1010.500 10.500z', size: 'M4 18l5-12 5 12M5.700 14h6.600M15 18l2.500-6 2.500 6M15.800 16h3.400',
  card: 'M3.500 6.500h17v11h-17zM3.500 10.500h17M7 14.500h4',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3', veil: EYE, photo: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9.500h8M8 12.500h8M8 15.500h5', read: 'M6 16V11a6 6 0 0112 0v5l1.500 2h-15zM10 20.500h4',
  into: 'M12 4v11M7.500 10.500L12 15l4.500-4.500M5 19.500h14', out: 'M12 15V4M7.500 8.500L12 4l4.500 4.500M5 19.500h14', save: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5',
  undo: 'M4 9h10a5.500 5.500 0 010 11H8M8 4.500L3.500 9 8 13.500',
  help: 'M12 4a8 8 0 100 16 8 8 0 000-16zM9.700 9.700a2.300 2.300 0 113.300 2.100c-.7.4-1 .8-1 1.700M12 16.300h.01',
  bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
  back: 'M5 8a8 8 0 11-.900 5M4.500 4v4.500H9'};
const sign = id => h('span', {className: 'ico sign', ariaHidden: 'true'}, svg(SIGNS[id]));
const signed = (id, line) => { if (line) line.prepend(sign(id)); return line; };
// Màu chủ đạo và hình nền chọn chung một chỗ; bấm là đổi ngay để xem thử.
const tintKey = () => TINTS[theme.tint] ? theme.tint : '', artKey = () => Object.hasOwn(ARTS, theme.art || '') ? theme.art : '';
const looksRow = () => { const line = row('Màu và hình nền', TINTS[tintKey()][0] + ' · ' + (artKey() ? ARTS[artKey()][0] : 'Không có hình nền'), null, openLooks); line.prepend(h('span', {className: 'ico own', ariaHidden: 'true'}, svg('M12 4a8 8 0 100 16c1.500 0 2-1 1.500-2.200-.6-1.500.3-2.800 1.900-2.800H17a3 3 0 003-3c0-4.500-3.600-8-8-8zM8 11h.01M11 8h.01M15 9h.01'))); return line; };
function openLooks() {
  const set = a => { showTheme(call('setTheme', a)); draw(); render(); };
  const tile = (name, on, click, sample) => h('button', {type: 'button', ariaPressed: String(on), onclick: click}, sample, h('span', {}, name));
  const draw = () => {
    $('lTints').replaceChildren(...Object.entries(TINTS).map(([k, [name, color]]) => { const dot = h('i', {className: 'swatch', ariaHidden: 'true'}, tintKey() === k && svg('M5 12.500l4.500 4.500L19 7.500')); dot.style.background = color; return tile(name, tintKey() === k, () => set({tint: k}), dot); }));
    $('lArts').replaceChildren(...['', ...Object.keys(ARTS)].map(k => { const page = h('i', {className: 'sheetlet', ariaHidden: 'true'}); page.innerHTML = (k ? artSvg(k, true) : '') + '<b></b><b></b><b></b>'; return tile(k ? ARTS[k][0] : 'Không có', artKey() === k, () => set({art: k}), page); }));
  };
  draw(); $('looks').showModal();
}
function settings() {
  const part = (title, ...lines) => [h('h3', {}, title), h('div', {className: 'panel'}, ...lines)];
  return [h('div', {className: 'period title'}, h('h1', {}, 'Cài đặt')),
    ...part('Hiển thị',
      looksRow(),
      choiceRow('Giao diện', Object.keys(THEMES), Object.keys(THEMES).find(k => THEMES[k] === theme.mode), v => showTheme(call('setTheme', {mode: THEMES[v]})), sign('theme')),
      choiceRow('Cỡ chữ', ['Vừa', 'Lớn'], theme.large ? 'Lớn' : 'Vừa', v => showTheme(call('setTheme', {large: v === 'Lớn'})), sign('size')),
      choiceRow('Số tiền tối đa', Object.keys(CAPS), capName(), v => { showTheme(call('setTheme', {cap: CAPS[v][0]})); toast('Mỗi ô nhập được tới ' + fullMoney(inputCap()) + '.'); }, sign('cap'))),
    ...part('Bảo mật',
      choiceRow('Số tiền khi mở app', ['Ẩn', 'Hiện'], theme.veil === true ? 'Ẩn' : 'Hiện', v => { showTheme(call('setTheme', {veil: v === 'Ẩn'})); veil(v === 'Ẩn'); }, sign('veil')),
      signed('lock', lockRow()),
      signed('read', noticeRow())),
    ...part('Chia tiền', signed('card', row('Thông tin nhận tiền', S.payInfo.number ? [S.payInfo.bank, S.payInfo.number].filter(Boolean).join(' · ') : 'Tự thêm vào cuối lời nhắc trả tiền', null, openPayInfo))),
    ...part('Dữ liệu',
      signed('save', backupRow()),
      signed('back', row('Khôi phục', 'Lấy lại dữ liệu từ file sao lưu', null, () => call('pickBackup'))), signed('undo', undoRow()),
      signed('bin', row('Vừa xóa', 'Lấy lại những gì xóa trong 7 ngày qua', null, openTrash)),
      signed('photo', scanRow()), signed('into', row('Nhập từ Excel', '', null, pickExcel)), signed('out', exportRow()),
      signed('help', row('Hướng dẫn sử dụng', 'Cách dùng từng phần của app', null, openHelp))),
    h('p', {className: 'lead foot'}, 'Dữ liệu chỉ nằm trong điện thoại này. Gỡ app là mất dữ liệu.')];
}

// ----- Hộp thoại -----
document.querySelectorAll('dialog').forEach(d => d.querySelectorAll('[data-close]').forEach(b => b.onclick = () => leave(d)));
// Form nhập liệu: đã gõ hay chọn gì khác lúc mở thì hỏi lại trước khi đóng. Chỉ so nội dung form, không lưu bản nháp.
const GUARDED = ['entry', 'bill', 'trip', 'titem', 'tmember', 'plan', 'fixed', 'cat', 'income', 'remind', 'extra', 'receive', 'payInfo'];
const formState = d => [...d.querySelectorAll('input,button.pick,button.box,[aria-pressed],.tag,#bPeople .who>span,#mList .item')].map(e => e.matches('input') ? e.type === 'checkbox' ? e.checked : e.value.trim() && e.value.trim() + (e.parentElement.querySelector('.unit') || {value: ''}).value
  : e.matches('.pick,.box') ? e.value : e.ariaPressed + e.textContent).join('\u0001') + (d.querySelector('.photos') ? photos.join() : '');
const unsaved = d => GUARDED.includes(d.id) && formState(d) !== d.opened;
function askLeave(done) {
  $('leaveOk').onclick = () => { $('leave').close(); done(); };
  if (!$('leave').open) $('leave').showModal();
}
function leave(d) { if (unsaved(d)) askLeave(() => d.close()); else d.close(); }
GUARDED.forEach(id => { $(id).oncancel = e => { if (e.target === $(id)) { e.preventDefault(); leave($(id)); } }; });
function submit(id, fn) {
  const d = $(id), err = d.querySelector('.err');
  d.querySelector('form').onsubmit = e => {
    e.preventDefault();
    // Ảnh vừa chọn chưa xử lý xong: lưu ngay thì mất ảnh, nên chờ rồi app tự lưu.
    if (d.saveNext = d.contains(photoBox) && photosComing()) { err.textContent = 'Đang xử lý ảnh, xong app tự lưu.'; return; }
    try { err.textContent = ''; const msg = fn(); d.close(); reload(); if (msg) toast(msg); } catch (x) { err.textContent = x.message; }
  };
  err.textContent = ''; d.saveNext = false; d.oninput = () => { err.textContent = ''; d.saveNext = false; };
  if (!d.open) d.showModal();
  d.opened = GUARDED.includes(id) ? formState(d) : '';
}
// Ô chọn một giá trị trong danh sách ngắn: bấm vào thì danh sách bo tròn mở ra ngay cạnh ô.
// options: mảng chữ, hoặc mảng [giá trị, chữ hiện ra]. Giá trị đang chọn nằm ở button.value.
function optionField(button, label, options, value, changed = () => {}) {
  const list = options.map(o => Array.isArray(o) ? [String(o[0]), o[1]] : [o, o]);
  const show = v => {
    const text = (list.find(o => o[0] === v) || ['', ''])[1];
    button.value = v; button.ariaLabel = label + ': ' + text; button.setAttribute('aria-haspopup', 'listbox');
    button.replaceChildren(h('span', {}, text), svg('M7 10l5 5 5-5'));
  };
  button.onclick = () => openMenu(button, label, list, v => { show(v); changed(v); button.dispatchEvent(new Event('input', {bubbles: true})); });
  show(String(value));
  return button;
}
function openMenu(button, label, list, done) {
  const menu = $('menu'), box = menu.firstElementChild, items = list.map(([v, text, dot]) => h('button', {type: 'button', role: 'option', ariaSelected: String(v === button.value), onclick: () => { menu.close(); done(v); }}, dot && h('span', {className: 'swatch', style: 'background:' + dot, ariaHidden: 'true'}), h('span', {}, text), svg('M5 12.5l4.5 4.5L19 7.5')));
  // Mở xuống dưới; thiếu chỗ thì mở lên trên, màn hình quá thấp thì dùng cả chiều cao.
  const place = () => {
    const r = button.getBoundingClientRect(), below = innerHeight - r.bottom - 12, above = r.top - 12;
    menu.style.maxHeight = 'none'; menu.style.minWidth = r.width + 'px';
    const full = box.offsetHeight, up = full > below && above > below, room = Math.max(up ? above : below, 0), low = room < Math.min(full, 140);
    const height = Math.min(full, low ? innerHeight - 16 : room);
    menu.style.maxHeight = height + 'px';
    menu.style.top = (low ? Math.max(8, Math.min(r.top, innerHeight - 8 - height)) : up ? r.top - 4 - height : r.bottom + 4) + 'px';
    menu.style.left = Math.max(8, Math.min(r.left, Math.max(r.right, document.querySelector('nav').getBoundingClientRect().right - 16) - menu.offsetWidth)) + 'px';
  };
  box.ariaLabel = label; box.replaceChildren(...items);
  box.onkeydown = e => {
    const step = {ArrowDown: 1, ArrowUp: -1}[e.key];
    if (step) { e.preventDefault(); items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus(); }
  };
  menu.onclick = e => { if (e.target === menu) menu.close(); };
  menu.showModal(); place(); addEventListener('resize', place); menu.onclose = () => removeEventListener('resize', place);
  const on = items.find(b => b.ariaSelected === 'true');
  if (on) { on.focus({preventScroll: true}); menu.scrollTop = on.offsetTop - (menu.clientHeight - on.offsetHeight) / 2; }
}
// Ô số tiền kèm ô chọn đơn vị; id của phần phụ là <id>Unit và <id>Hint. Đổi đơn vị thì giữ nguyên số đã gõ.
// Gõ quá mức thì giữ số vừa có và nói rõ mức tối đa.
function capAmount(input, parse, max) {
  if (parse(input.value.trim()) > max) { input.value = input.last || ''; toast(tooBig(max)); }
  else input.last = input.value;
}
function amountField(id, value, unit = 'nghìn đồng', changed = () => {}) {
  // Khoản cũ lớn hơn mức đang chọn vẫn sửa được.
  const input = $(id), max = Math.max(inputCap(), value || 0), f = {unit, max, format: n => formatAmount(n, UNITS[f.unit]), parse: s => parseAmount(s, UNITS[f.unit]), read: () => { const n = f.parse(input.value.trim()); return n > max ? NaN : n; }};
  const show = () => { input.classList.toggle('long', input.value.length > 8); input.classList.toggle('longer', input.value.length > 11); $(id + 'Hint').textContent = input.value.trim() && isNaN(f.read()) ? f.parse(input.value.trim()) > max ? tooBig(max) : 'Chỉ nhập số, ví dụ 65 hoặc 1.500.' : ''; changed(f); };
  // Để trống được: ngân sách và thu nhập.
  f.optional = () => { const n = input.value.trim() ? f.read() : 0; if (isNaN(n)) throw new Error('Số tiền chưa đúng.'); return n; };
  input.value = input.last = value ? f.format(value) : ''; input.oninput = () => { capAmount(input, f.parse, max); show(); };
  optionField($(id + 'Unit'), 'Đơn vị', Object.keys(UNITS), unit, u => { f.unit = u; show(); });
  show();
  return f;
}
// Nút cộng nhanh: cộng dồn vào số đang có, theo đơn vị đang chọn.
const QUICK = [10, 20, 50, 100, 200, 500];
function quickAmounts(box, id, field) {
  box.replaceChildren(...QUICK.map(k => h('button', {type: 'button', ariaLabel: 'Cộng ' + k + ' nghìn đồng', onmousedown: e => e.preventDefault(), onclick: () => {
    const f = field(), now = $(id).value.trim() ? f.read() : 0;
    if (isNaN(now)) return;
    $(id).value = f.format(now + k * 1000); $(id).dispatchEvent(new Event('input', {bubbles: true}));
  }}, '+' + k + 'k')));
}
// Mô tả ở trên cùng: bấm Enter thì xuống ô số tiền thay vì lưu luôn.
const enterTo = (from, to) => { $(from).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $(to).focus(); } }; };
enterTo('eDesc', 'eAmount'); enterTo('bTitle', 'bAmount');

// Nút chọn một trong vài giá trị.
function choose(box, values, get, set) {
  const draw = () => box.replaceChildren(...values.map(v => h('button', {type: 'button', ariaPressed: String(v === get()), onclick: () => { set(v); draw(); }}, v)));
  draw();
}
const GRID = 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z';
function showCategory(button, names, empty) {
  const text = names.length ? names.join(', ') : empty;
  button.classList.toggle('none', !names.length); button.ariaLabel = 'Mục chi: ' + text;
  button.replaceChildren(names.length === 1 ? h('span', {className: 'mark hue', style: 'background:' + hue(names[0]), ariaHidden: 'true'}, glyph(names[0])) : svg(GRID), h('span', {}, text));
}
// Ô mục chi: hiện mục đang chọn, bấm vào mới mở bảng chọn. Trả về hàm để đổi mục từ bên ngoài.
function categoryField(button, cats, value, changed) {
  const show = v => { button.value = v; showCategory(button, v ? [v] : [], 'Chọn mục chi'); };
  button.onclick = () => openPicker('Chọn mục chi', cats, new Set([button.value]), null, v => { show(v); changed(v); button.dispatchEvent(new Event('input', {bubbles: true})); });
  show(value);
  return show;
}
// Bảng mục chi. all: tên ô "mọi mục"; có thì chọn được nhiều mục rồi bấm Xong, không thì bấm một mục là xong.
function openPicker(title, cats, selected, all, done, mark = icon) {
  const finish = v => { $('picker').close(); done(v); };
  const tile = (name, on, click, mark) => h('button', {type: 'button', ariaPressed: String(on), onclick: click}, mark, h('span', {}, name));
  const draw = () => $('pList').replaceChildren(...(all ? [tile(all, !selected.size, () => { selected.clear(); draw(); }, h('span', {className: 'ico'}, svg(GRID)))] : []),
    ...cats.map(c => tile(c, selected.has(c), () => { if (!all) return finish(c); selected.has(c) ? selected.delete(c) : selected.add(c); draw(); }, mark(c))));
  $('pTitle').textContent = title; $('pOk').style.display = all ? '' : 'none'; $('pOk').onclick = () => finish(selected);
  draw(); $('picker').showModal(); $('pList').scrollTop = 0;
}
// Mục hay dùng lên trước.
function pickableCategories(current) {
  const uses = groupBy(S.expenses, x => x.category), used = c => (uses.get(c.name) || []).length;
  return S.categories.filter(c => !c.hidden || c.name === current).sort((a, b) => used(b) - used(a) || a.id - b.id).map(c => c.name);
}
function methodField(button, value = METHODS[1]) {
  optionField(button, 'Phương thức', METHODS.includes(value) ? METHODS : [...METHODS, value], value);
}
const lastMethod = () => { const e = S.expenses.reduce((a, x) => !a || x.id > a.id ? x : a, null); return e ? e.method : METHODS[1]; };
// Khoản mới lấy ngày theo những gì đang xem; nơi không xem theo ngày hay tháng thì lấy hôm nay.
// Tháng đang xem do app tự chuyển tới sau lần lưu trước thì không tính, để khoản của hôm nay không bị ghi vào tháng cũ.
function defaultDate() {
  const today = isoDate(new Date()), byMonth = tab === 'ledger' && F.mode === 'month';
  if (tab === 'ledger' && F.mode === 'day') return F.day;
  return byMonth && month !== today.slice(0, 7) && month !== movedTo ? month + '-01' : today;
}

// Câu cảnh báo khi mục chi đã dùng từ 80% ngân sách của tháng, quý hoặc năm đó; chưa tới thì là ''. Nhóm để dành chỉ báo khi vượt.
// Khoản của ngày sau hôm nay thì nói rõ là chưa tính.
function overWarning(name, date) {
  if (date > addDays(0)) return ' Khoản này ở mục Sắp chi, tới ngày ' + shortDate(date) + ' mới tính vào Đã chi.';
  const m = date.slice(0, 7), now = S.categories.find(c => c.name === name), c = now && valueAt(now, now.past, m);
  if (!c || !c.budget) return ''; // chưa đặt ngân sách thì khỏi đọc lại cả sổ
  S = call('state');
  const when = periodOf(c, m), used = sum(spentOnly(S.expenses).filter(e => e.category === name && when.has(e.date))), left = c.budget - used, start = ' ' + name + ' ' + when.name + ' đã ';
  if (left < 0) return start + 'vượt ' + money(-left) + ' so với ngân sách.';
  if (used / c.budget < .8 || groupOf(name) === 2) return '';
  return left ? start + 'dùng ' + Math.floor(used / c.budget * 100) + '% ngân sách, còn ' + money(left) + '.' : start + 'dùng hết ngân sách.';
}
// draft: khoản điền sẵn từ thông báo, chưa có trong sổ.
function openEntry(e, draft) {
  const cur = e || draft && {...draft, note: draft.note || '', kind: draft.fixed ? KINDS[1] : KINDS[0]} || {category: '', description: '', note: '', date: defaultDate(), method: lastMethod(), kind: 'Phát sinh'};
  usePhotos('ePhotos', e);
  let cat = cur.category, touched = !!e || !!(draft && draft.category);
  $('entryTitle').textContent = e ? 'Sửa khoản chi' : 'Ghi khoản chi'; $('eScan').hidden = !!cur.amount;
  $('eDesc').value = cur.description; dateField($('eDate'), cur.date); $('eNote').value = cur.note;
  methodField($('eMethod'), cur.method || undefined);
  const cats = pickableCategories(cat);
  const showCat = categoryField($('eCat'), cats, cat, v => { cat = v; touched = true; monthlyHint(); });
  // Ô Lặp lại hằng tháng đi cùng danh sách Khoản cố định trong Ngân sách.
  const inFixed = (title, category) => S.fixed.some(f => f.title === title && f.category === category);
  const monthly = $('eMonthly'), monthlyHint = () => {
    const known = inFixed($('eDesc').value.trim(), cat);
    $('eMonthlyHint').textContent = monthly.checked ? (known ? 'Đang có trong Khoản cố định.' : !asked ? '' : 'Khoản này sẽ vào Khoản cố định, app nhắc đúng ngày này mỗi tháng.') : e && known ? 'App vẫn nhắc hằng tháng. Muốn dừng thì xóa trong Ngân sách > Khoản cố định.' : '';
  };
  let kind = cur.kind, asked = false; // asked: vừa tự bật ô này, nên khi lưu thì thêm vào Khoản cố định
  const setMonthly = on => { monthly.checked = on; asked = false; monthlyHint(); };
  monthly.onchange = () => { asked = monthly.checked; kind = KINDS[asked ? 1 : 0]; monthlyHint(); };
  setMonthly(!!(draft && draft.fixed) || inFixed(cur.description, cat));
  $('eMore').open = !!e && (monthly.checked || !!e.note || e.photos.length > 0) || !!cur.note;
  // Gõ lại mô tả cũ thì tự chọn mục đã dùng lần gần nhất, trừ khi đã tự chọn mục.
  // Khoản mới thì gợi ý thêm các khoản đã ghi, bấm vào là điền hết. Phần chia từ hóa đơn chung không tính.
  const shared = new Set(S.bills.map(b => b.expenseId)), past = e ? [] : S.expenses.filter(x => !shared.has(x.id) && cats.includes(x.category));
  const drawPast = list => $('ePast').replaceChildren(...list.map(x => h('button', {type: 'button', onclick: () => repeat(x)}, icon(x.category), h('span', {}, x.description), h('b', {className: 'n'}, money(grossOf(x))))));
  const repeat = x => {
    $('eDesc').value = x.description;
    if (!(amountInput.read() > 0)) amountInput = amountField('eAmount', grossOf(x), unitFor([grossOf(x)])); // đã gõ số tiền rồi thì giữ số đó
    cat = x.category; showCat(cat); touched = true; methodField($('eMethod'), x.method || undefined);
    kind = x.kind; setMonthly(inFixed(x.description, x.category)); if (monthly.checked) $('eMore').open = true;
    drawPast([]); twinHint(); document.activeElement.blur();
  };
  drawPast([]);
  $('eDesc').oninput = () => {
    drawPast(pastEntries($('eDesc').value, past)); monthlyHint();
    if (touched) return;
    const q = $('eDesc').value.trim().toLowerCase(), hit = q && S.expenses.find(x => x.description.toLowerCase() === q && cats.includes(x.category));
    cat = hit ? hit.category : ''; showCat(cat); monthlyHint();
  };
  // Khoản đã được hoàn: ô Số tiền vẫn là số lúc đầu, phần còn tính vào sổ hiện bên dưới.
  const first = cur.amount ? grossOf(cur) : 0, refund = e && e.refund || 0;
  let amountInput = amountField('eAmount', first, first ? unitFor([first]) : undefined);
  const refundInput = amountField('eRefund', refund, unitFor([first, refund])), refundBox = on => { $('eRefundBox').hidden = !on; $('eBack').style.display = e && !on ? '' : 'none'; };
  const refundLeft = () => {
    const all = amountInput.read(), back = $('eRefund').value.trim() ? refundInput.read() : 0;
    $('eRefundLeft').textContent = !(back > 0) || !(all > 0) ? 'Nhập tổng số đã được hoàn. App trừ ra khỏi khoản chi này.' : back > all ? '' : back === all ? 'Hoàn đủ thì khoản này được bỏ khỏi sổ.' : 'Còn tính vào sổ ' + plainMoney(all - back) + '.';
  };
  refundBox(refund > 0); refundLeft();
  $('eBack').onclick = () => { refundBox(true); $('eRefund').focus(); $('eRefundBox').scrollIntoView({block: 'nearest'}); };
  // Cùng ngày đã có khoản giống hệt thì nhắc nhẹ, vẫn lưu được.
  const twin = () => {
    const amount = amountInput.read(), title = lower($('eDesc').value);
    return amount > 0 && S.expenses.find(x => x.id !== (e && e.id) && x.date === $('eDate').value && grossOf(x) === amount && lower(x.description) === title && (title || x.category === cat));
  };
  const twinHint = $('entry').querySelector('form').oninput = () => { const x = twin(); $('eTwin').textContent = x ? 'Ngày này đã có ' + (x.description || x.category) + ' ' + money(grossOf(x)) + '. Nếu là khoản khác thì cứ lưu.' : ''; refundLeft(); };
  twinHint();
  // Đã có sẵn số tiền (sửa khoản cũ, lấy từ thông báo) thì không cần.
  $('eQuick').style.display = cur.amount ? 'none' : '';
  quickAmounts($('eQuick'), 'eAmount', () => amountInput);
  $('eDelete').hidden = !e; $('eDelete').style.display = e ? '' : 'none';
  const drop = text => {
    try {
      call('deleteExpense', {id: e.id}); $('entry').close(); reload();
      toast(text, () => { call('restoreExpense', {id: e.id}); reload(); toast('Đã khôi phục.'); });
    } catch (x) { $('entry').querySelector('.err').textContent = x.message; }
  };
  $('eDelete').onclick = () => drop('Đã xóa ' + money(e.amount) + '.');
  submit('entry', () => {
    const all = amountInput.read(), back = e ? refundInput.optional() : 0, amount = all - back;
    if (!(all > 0)) throw new Error('Hãy nhập số tiền.');
    if (amount < 0) throw new Error('Số được hoàn nhiều hơn số tiền đã chi.');
    if (!amount) { setTimeout(() => drop('Đã hoàn đủ ' + money(back) + '. Khoản này được bỏ khỏi sổ.')); return ''; }
    if (!cat) throw new Error('Hãy chọn mục chi.');
    if (!$('eDate').value) throw new Error('Hãy chọn ngày.');
    const title = $('eDesc').value.trim(), date = $('eDate').value, repeats = asked && !inFixed(title, cat), same = !e && !!twin();
    if (repeats && !title) throw new Error('Hãy nhập mô tả để app biết cần nhắc khoản nào mỗi tháng.');
    const made = call('saveExpense', {id: e ? e.id : 0, amount, category: cat, description: $('eDesc').value, date: $('eDate').value, method: $('eMethod').value, kind, note: $('eNote').value, photos, refund: back});
    if (repeats) {
      const item = {id: 0, title, amount, category: cat, method: $('eMethod').value, day: +date.slice(8), every: 1, month: +date.slice(5, 7), done: date.slice(0, 7), spent: made};
      call('saveFixed', item);
      if (!notify.supported) setTimeout(() => offerCalendar(fixedCalendar(item)));
    }
    if (draft && draft.event) call('eventDone', {...draft.event, spent: made});
    if (draft && draft.fixed) call('fixedDone', {...draft.fixed, spent: made});
    if (draft && draft.id) { if (draft.raw) scanned.learn([[draft.raw, cat, title, made]]); doneNotices([draft.id], true); }
    if (e && (title !== e.description || cat !== e.category)) scanned.relearn(e, cat, title);
    if (tab === 'ledger') showDate(date, !e && {date, amount, category: cat, description: title, note: $('eNote').value});
    const done = (e ? back !== refund ? 'Đã lưu số tiền hoàn. Còn tính vào sổ ' + money(amount) + '.' : 'Đã lưu thay đổi.' : 'Đã ghi ' + plainMoney(amount) + (date < addDays(0) ? ' vào ngày ' + dayText(date) : '') + '.') + (repeats ? ' Đã thêm vào Khoản cố định.' : '') + (same ? ' Ngày này có hai khoản giống nhau.' : '') + overWarning(cat, $('eDate').value);
    if (!same || draft || repeats) return done;
    setTimeout(() => toast(done, () => { call('deleteExpense', {id: made, drop: true}); reload(); toast('Đã bỏ khoản vừa ghi.'); }));
  });
  $('entry').querySelector('.body').scrollTop = 0;
  if (!e && !draft) $('eDesc').focus(); else document.activeElement.blur();
}

for (const more of [$('eMore'), $('bMore')]) more.querySelector('summary').onclick = () => requestAnimationFrame(() => { if (more.open) more.scrollIntoView({block: 'nearest'}); });

// ----- Ảnh hóa đơn -----
// photoForm: số của form đang mở, mỗi lần mở một số khác và không trùng giữa các lần chạy app. photoJobs: số của các form có ảnh đang được xử lý.
let photos = [], photoBox = null, photoForm = 0;
const photoJobs = [], startedAt = Date.now(), photosComing = () => photoJobs.includes(photoForm);
function usePhotos(box, owner) { photoBox = $(box); photoForm = Math.max(Date.now(), photoForm + 1); photos = owner ? [...owner.photos] : []; drawPhotos(); }
// Bản web cho iPhone và bản demo có Photos riêng, vì ảnh không nằm trong máy theo kiểu Android.
// small: ảnh cho ô nhỏ, nhẹ hơn ảnh xem toàn màn hình.
function showPhoto(img, name, small = false) {
  if (window.Photos) Photos.show(img, name, small); else img.src = 'https://chitieu.invalid/' + (small ? 'small/' : '') + name;
  return img;
}
function drawPhotos() {
  photoBox.replaceChildren(...photoButtons(photos, true), ...(photosComing() ? [h('span', {className: 'busy'}, 'Đang xử lý ảnh')] : []));
}
const photoButtons = (names, canRemove) => names.map((n, i) => h('button', {type: 'button', ariaLabel: 'Xem ảnh ' + (i + 1), onclick: () => openViewer(n, canRemove)}, showPhoto(h('img', {alt: ''}), n, true)));
function openViewer(name, canRemove) {
  const stage = $('viewer').querySelector('.stage'), img = stage.querySelector('img');
  stage.classList.remove('zoom'); img.removeAttribute('src'); showPhoto(img, name); img.onclick = () => stage.classList.toggle('zoom');
  $('vDelete').style.display = canRemove ? '' : 'none';
  $('vDelete').onclick = () => { photos = photos.filter(p => p !== name); drawPhotos(); $('viewer').close(); };
  $('viewer').showModal();
}
// Phần gốc gọi khi bắt đầu xử lý ảnh và khi xong. form: số của form đã xin ảnh; form đó đóng rồi thì bỏ, không gắn sang khoản khác.
window.onPhotosStart = form => { photoJobs.push(form); if (form === photoForm) { drawPhotos(); photoBox.scrollIntoView({block: 'nearest'}); } };
// Trả về false nếu trang vừa mở lại nên không còn form đó, để phần gốc giữ ảnh chụp trong thư viện.
window.onPhotos = (names, failed, form) => {
  if (photoJobs.includes(form)) photoJobs.splice(photoJobs.indexOf(form), 1);
  const d = form === photoForm && photoBox.closest('dialog'), known = form >= startedAt;
  if (d && d.open) {
    photos.push(...names); drawPhotos(); photoBox.scrollIntoView({block: 'nearest'}); d.querySelector('.err').textContent = '';
    if (d.saveNext && !failed && !photosComing()) d.querySelector('form').requestSubmit();
  }
  if (failed) toast('Có ' + failed + ' ảnh không đọc được.');
  else if (!known) toast('Máy đã đóng app trong lúc chọn ảnh, nên ảnh chưa được gắn. Ảnh vẫn còn trong thư viện, bạn ghi lại khoản chi rồi chọn lại ảnh.');
  return known;
};
const askPhotos = m => () => { try { call(m, {form: photoForm}); } catch (e) { toast(e.message); } };
$('eCamera').onclick = $('bCamera').onclick = askPhotos('takePhoto'); $('ePick').onclick = $('bPick').onclick = askPhotos('pickPhotos');

function openCat(c, group = GROUPS[1]) {
  $('cTitle').textContent = c ? 'Sửa mục chi' : 'Thêm mục chi';
  $('cName').value = c ? c.name : ''; optionField($('cGroup'), 'Nhóm', GROUPS, c ? c.group : group);
  const budget = amountField('cBudget', c && c.budget, unitFor([c ? c.budget : 0]));
  let period = c ? c.period : 'month';
  choose($('cPeriod'), Object.values(PERIODS).map(p => p.name), () => PERIODS[period].name, v => { period = Object.keys(PERIODS).find(k => PERIODS[k].name === v); });
  $('cDelete').style.display = c ? '' : 'none';
  const past = $('cPast'); past.checked = false; $('cPastRow').hidden = !c || !c.budget && !c.past.length;
  $('cDelete').onclick = () => {
    // Mục chỉ bị ẩn thì các tháng trước vẫn giữ ngân sách cũ.
    call('saveCategory', {...c, past: keepPast(c.past, c, {budget: 0, period: c.period}, monthOf(1))});
    const gone = call('deleteCategory', {id: c.id}); if (gone) F.cats.delete(c.name); $('cat').close(); reload(); toast(gone ? 'Đã xóa mục ' + c.name + '.' : 'Mục này đang được dùng nên chỉ được ẩn đi.');
  };
  submit('cat', () => { const was = c && c.name, name = $('cName').value.trim(), next = {budget: budget.optional(), period};
    call('saveCategory', {id: c ? c.id : 0, name: $('cName').value, group: $('cGroup').value, ...next, past: !c || past.checked ? [] : keepPast(c.past, c, next, monthOf(1))});
    if (was && F.cats.delete(was)) F.cats.add(name);
    // Chuyến đi giữ tên mục chi trong gói của nó, nên đổi theo.
    if (was && was !== name) S.trips.filter(t => [...t.plan, ...t.costs].some(x => x.category === was)).forEach(t => editTrip(t.id, x => [...x.plan, ...x.costs].forEach(y => { if (y.category === was) y.category = name; })));
    return 'Đã lưu mục chi.'; });
}
function openIncome() {
  const income = amountField('iValue', S.income, unitFor([S.income]));
  const past = $('iPast'); past.checked = false; $('iPastRow').hidden = !S.income && !S.incomePast.length;
  submit('income', () => { const value = income.optional(); call('setIncome', {value, past: past.checked ? [] : keepPast(S.incomePast, S, {income: value}, monthOf(1))}); return 'Đã lưu thu nhập.'; });
}
// ----- Thu nhập thêm: thưởng, làm thêm... chỉ tính cho một tháng. S.extras = [{id, title, month, amount}] -----
const extrasOf = m => S.extras.filter(x => x.month === m);
const incomeOf = m => valueAt(S, S.incomePast, m).income + sum(extrasOf(m));
const extrasRow = () => { const n = sum(extrasOf(addDays(0).slice(0, 7))); return row('Thu nhập thêm', n ? 'Của tháng này' : 'Thưởng, làm thêm của riêng một tháng', n ? money(n) : S.extras.length ? 'Xem' : 'Thêm', openExtras); };
function drawExtras() {
  const list = [...S.extras].sort((a, b) => b.month.localeCompare(a.month) || b.id - a.id);
  $('xtList').replaceChildren(...(list.length ? [...groupBy(list, x => x.month)].map(([m, l]) => h('fieldset', {}, h('legend', {}, monthName(m)), h('div', {className: 'panel'}, ...l.map(x => h('button', {type: 'button', className: 'item', onclick: () => openExtra(x)}, h('span', {}, x.title || 'Thu nhập thêm'), h('span', {className: 'n'}, money(x.amount)))), l.length > 1 && kv('Tổng', money(sum(l))))))
    : [empty('Thêm tiền thưởng, làm thêm... App cộng vào thu nhập của đúng tháng đó, các tháng khác không đổi.')]));
}
function openExtras() { drawExtras(); $('extras').showModal(); $('xtList').scrollTop = 0; }
function openExtra(x) {
  const now = addDays(0).slice(0, 7), months = Array.from({length: 14}, (_, i) => addMonths(now, 1 - i)), at = x ? x.month : now;
  if (!months.includes(at)) months.push(at);
  $('xtTitle').textContent = x ? 'Sửa thu nhập thêm' : 'Thu nhập thêm'; $('xtName').value = x ? x.title : '';
  const amount = amountField('xtAmount', x && x.amount, unitFor([x ? x.amount : 0]));
  optionField($('xtMonth'), 'Tính cho tháng', months.map(m => [m, monthName(m)]), at);
  const others = S.extras.filter(y => !x || y.id !== x.id), put = list => { call('setExtras', {list}); };
  $('xtDelete').style.display = x ? '' : 'none';
  $('xtDelete').onclick = () => { const kept = S.extras; put(others); $('extra').close(); reload(); toast('Đã xóa thu nhập thêm.', () => { put(kept); reload(); toast('Đã khôi phục.'); }); };
  submit('extra', () => {
    const n = amount.read();
    if (!(n > 0)) throw new Error('Hãy nhập số tiền.');
    put([...others, {title: $('xtName').value, amount: n, month: $('xtMonth').value}]);
    return 'Đã lưu. Thu nhập ' + monthName($('xtMonth').value).toLowerCase() + ' cộng thêm ' + plainMoney(n) + '.';
  });
  if (!x) $('xtName').focus(); else document.activeElement.blur();
}
$('xtAdd').onclick = () => openExtra(); enterTo('xtName', 'xtAmount');

// ----- Nơi nhận tiền: tự thêm vào cuối tin nhắn khi người khác cần trả mình -----
const payText = () => { const {bank, number, owner} = S.payInfo; return number ? '\n\nChuyển khoản cho mình:\n' + [[bank, number].filter(Boolean).join(' '), owner].filter(Boolean).join('\n') : ''; };
function openPayInfo() {
  const p = S.payInfo;
  $('yBank').value = p.bank; $('yNumber').value = p.number; $('yOwner').value = p.owner;
  submit('payInfo', () => { const v = {bank: $('yBank').value, number: $('yNumber').value, owner: $('yOwner').value}; call('savePay', v); return v.number.trim() ? 'Đã lưu thông tin nhận tiền.' : 'Đã bỏ thông tin nhận tiền.'; });
  if (p.number) document.activeElement.blur(); else $('yBank').focus();
}
enterTo('yBank', 'yNumber'); enterTo('yNumber', 'yOwner');

function ask(title, ok, body, fn, again = null) {
  $('ask').again = again; $('aTitle').textContent = title; $('aOk').textContent = ok; $('aBody').replaceChildren(...body); submit('ask', fn);
}

// ----- Nhập và khôi phục -----
function pick(fn) {
  const f = $('file'); f.value = '';
  f.onchange = async () => { if (f.files[0]) try { await fn(f.files[0]); } catch (e) { toast(e.message || 'Không đọc được file.'); } };
  f.click();
}
function pickExcel() { pick(importExcel); }
async function importExcel(file) {
  const book = parseBook(await readTables(file)), others = {bills: 'hóa đơn chung', reminders: 'lịch nhắc nợ', events: 'lịch hẹn', fixed: 'khoản cố định', trips: 'chuyến đi', extras: 'thu nhập thêm'};
  const withBudget = book.categories.length > 0, all = b => b.rows.length + Object.keys(others).reduce((n, k) => n + b[k].length, 0);
  if (!all(book) && !withBudget) throw new Error('File này không có dòng nào đọc được.');
  const k = h('input', {type: 'checkbox', checked: book.thousands}), b = h('input', {type: 'checkbox', checked: !(S.income > 0 || S.categories.some(c => c.budget > 0))}), info = h('div', {className: 'found'});
  let data, pack;
  const draw = () => {
    data = scaleBook(book, k.checked); pack = importPack(data, S, withBudget && b.checked ? data.categories : []);
    const parts = Object.entries(others).filter(([key]) => pack[key].length).map(([key, name]) => pack[key].length + ' ' + name), again = all(data) - all({...pack, rows: pack.expenses});
    info.replaceChildren(...[data.rows.length > 0 && 'Sẽ nhập ' + pack.expenses.length + ' khoản, tổng ' + fullMoney(sum(pack.expenses)) + '.', parts.length > 0 && (data.rows.length ? 'Thêm ' : 'Sẽ nhập ') + parts.join(', ') + '.',
      again > 0 && 'Bỏ qua ' + again + ' mục đã có trong app.', book.skipped > 0 && 'Bỏ qua ' + book.skipped + ' dòng thiếu hoặc sai dữ liệu.'].filter(Boolean).map(t => h('p', {}, t)));
  };
  k.onchange = b.onchange = draw; draw();
  ask('Nhập từ Excel', 'Nhập', [info, !book.own && h('label', {className: 'check'}, k, h('span', {}, 'Số trong file tính theo nghìn đồng')),
    withBudget && h('label', {className: 'check'}, b, h('span', {}, 'Lấy cả ngân sách và thu nhập'))].filter(Boolean), () => {
    const {expenses} = pack, rest = Object.keys(others).reduce((n, key) => n + pack[key].length, 0);
    // File không có mức cũ thì các tháng trước giữ mức đang có trong app.
    if (withBudget && b.checked) pack.categories = pack.categories.map(c => { const old = S.categories.find(x => x.name === c.name); return {...c, past: c.past || (old ? keepPast(old.past, old, {budget: c.budget, period: c.period || 'month'}, monthOf(1)) : [])}; });
    if (withBudget && b.checked && data.income > 0) Object.assign(pack, {income: data.income, incomePast: data.incomePast || keepPast(S.incomePast, S, {income: data.income}, monthOf(1))});
    if (!expenses.length && !rest && !(withBudget && b.checked)) return 'Không có gì mới để nhập.';
    const {extras, ...more} = pack;
    call('import', extras.length ? {...more, extras: [...S.extras, ...extras]} : more);
    if (expenses.length) { month = movedTo = expenses.reduce((m, r) => r.date > m ? r.date : m, '').slice(0, 7); query = ''; resetFilter(); resetSift(); go('ledger'); }
    return undoable(expenses.length || rest ? 'Đã nhập ' + [expenses.length && expenses.length + ' khoản', rest && rest + ' mục ở các phần khác'].filter(Boolean).join(' và ') + '.' : 'Đã nhập ngân sách.');
  });
}
window.onSaved = (msg, backup) => { if (backup) { call('backupDone'); reload(); } toast(msg); };
window.onBackup = info => ask('Khôi phục dữ liệu', 'Thay dữ liệu', [h('p', {}, 'File có ' + info.expenses + ' khoản chi, ' + info.bills + ' hóa đơn chung, ' + info.events + ' lịch hẹn, ' + info.fixed + ' khoản cố định, ' + info.trips + ' chuyến đi và ' + info.photos + ' ảnh.'),
  h('p', {}, 'Mọi dữ liệu đang có trong app, gồm ' + S.expenses.length + ' khoản chi và ' + S.bills.length + ' hóa đơn chung, sẽ bị thay hết. App giữ lại dữ liệu cũ trong 30 ngày để bạn hoàn tác khi cần.')], () => {
  const n = call('restoreBackup'); query = ''; resetFilter(); resetSift(); showTheme(call('theme'));
  const done = 'Đã khôi phục ' + n + ' khoản.';
  return call('restorePoint') ? undoable(done) : done;
});

// File dữ liệu bị hỏng: phần gốc cất file đó đi rồi mở sổ trống. Đã ghi lại từ đầu thì thôi không hỏi nữa.
window.onDamaged = () => {
  reload();
  if (S.expenses.length || S.bills.length || S.trips.length) return;
  ask('Dữ liệu trên máy bị hỏng', 'Chọn file sao lưu', [h('p', {}, 'App không đọc được sổ của bạn nên đang mở sổ trống. File cũ và ảnh hóa đơn vẫn còn trong máy, đừng gỡ app.'),
    h('p', {}, 'Hãy lấy lại dữ liệu từ file sao lưu gần nhất.')], () => { call('pickBackup'); return ''; });
};

// Nút Back của điện thoại: đóng hộp thoại, quay lại chỗ vừa xem trong Tổng quan, rồi về Sổ chi, rồi mới thoát.
window.onBack = () => {
  if (onPin) return false;
  const d = topDialog();
  if (d) { leave(d); return true; }
  if (tab === 'split' && tripOpen) { closeTrip(); return true; }
  if (trail.length) { goBack(); return true; }
  if (tab !== 'ledger') { go('ledger'); return true; }
  return false;
};
document.querySelectorAll('nav [data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
$('fab').onclick = () => tab === 'split' && splitTab === 'trips' ? (tripOpen ? addToTrip(tripById(tripOpen)) : openTripForm()) : tab === 'split' ? openBill(null) : openEntry(null);
