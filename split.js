// Chia tiền: trả trước cho cả nhóm, chia lại, theo dõi ai đã trả; và ngược lại, bạn bè trả hộ mình (b.owe).
'use strict';
const unpaid = b => b.shares.filter(s => !s.paidOn);
const restOf = b => sum(unpaid(b)), restOfAll = list => list.reduce((n, b) => n + restOf(b), 0);

let splitTab = 'people';
const settled = {people: false, bills: false, owe: false}; // mỗi tab đang xem phần đã xong hay phần còn chờ

// Mọi người từng chia tiền: [{name, open: phần còn thiếu, paid: phần đã trả}], thiếu nhiều nhất lên đầu.
function friends() {
  const all = S.bills.filter(b => !b.owe).flatMap(b => b.shares.map(s => ({...s, bill: b})));
  return [...groupBy(all, s => s.person)].map(([name, list]) => ({name, open: list.filter(s => !s.paidOn), paid: list.filter(s => s.paidOn)}))
    .sort((a, b) => sum(b.open) - sum(a.open) || a.name.localeCompare(b.name, 'vi'));
}
// Các khoản bạn bè trả hộ mình: phần của mình nằm ở b.total, shares đều mang tên người trả hộ; mình trả từng phần thì có nhiều dòng.
const debts = paid => S.bills.filter(b => b.owe && !unpaid(b).length === paid);
// Mọi tên từng chia tiền, dùng nhiều nhất lên đầu. people: bỏ các tên đã xóa khỏi danh sách, dùng để gợi ý.
const gone = name => S.hiddenPeople.includes(name);
// Người trong một hóa đơn, kể cả người chỉ có trong cách chia của hóa đơn bạn bè trả hộ: b.split = {total, parts: [{person, amount}]}, person rỗng là mình.
const namesOf = b => [...new Set([...b.shares, ...(b.split ? b.split.parts : [])].map(s => s.person).filter(Boolean))];
const tidyName = text => { const name = cleanName(text); return everyone().find(p => lower(p) === lower(name)) || name; };
const everyone = () => [...groupBy(S.bills.flatMap(namesOf), n => n)].sort((a, b) => b[1].length - a[1].length).map(p => p[0]);
const people = () => everyone().filter(n => !gone(n));

// ----- Nhắc nợ: mỗi người một lịch, S.reminders = [{person, at: 'yyyy-mm-dd hh:mm' hoặc rỗng, repeat, sentOn}] -----
const SWAP = 'M4 9h15M15 5l4 4-4 4M20 15H5M9 11l-4 4 4 4';
const CLOCK = 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 2';
const reminderOf = name => S.reminders.find(r => r.person === name) || {person: name, at: '', repeat: '', sentOn: ''};
const isDue = r => !!r.at && r.at <= nowText();
const dueNames = () => friends().filter(f => f.open.length && isDue(reminderOf(f.name))).map(f => f.name);
function reminderText(r) {
  if (isDue(r)) return 'Đến hẹn nhắc';
  if (r.at) return 'Nhắc ' + r.at.slice(11) + ', ' + shortDate(r.at.slice(0, 10)) + (r.repeat ? ' · ' + REPEATS[r.repeat].toLowerCase() : '');
  return r.sentOn ? 'Đã nhắc ' + shortDate(r.sentOn) : '';
}
// Đã gửi lời nhắc: lịch một lần thì xong, lịch lặp lại thì chuyển sang lần sau.
function reminded(name) {
  const r = reminderOf(name), at = isDue(r) ? nextTime(r.at, r.repeat, nowText()) : r.at;
  call('saveReminder', {...r, at, repeat: at ? r.repeat : '', sentOn: isoDate(new Date())});
}

function openReminder(name, done) {
  const r = reminderOf(name), d = $('remind'), save = (values, message) => { call('saveReminder', {...r, ...values}); d.close(); reload(); done(); toast(message); };
  const guard = f => { try { f(); } catch (x) { d.querySelector('.err').textContent = x.message; } };
  let repeat = r.repeat;
  $('rTitle').textContent = 'Nhắc ' + name + ' trả tiền';
  dateField($('rDate'), r.at && !isDue(r) ? r.at.slice(0, 10) : addDays(1), undefined, '', 3, [['Hôm nay', 0], ['Ngày mai', 1], ['Tuần sau', 7]]);
  $('rTime').value = r.at ? r.at.slice(11) : '09:00';
  optionField($('rRepeat'), 'Lặp lại', Object.entries(REPEATS).filter(([k]) => !k || REPEAT_DAYS[k]), repeat, v => { repeat = v; });
  $('rHint').textContent = notify.supported ? 'Tới giờ điện thoại sẽ báo. Bạn bấm vào thông báo rồi gửi lời nhắc, app không tự nhắn cho bạn bè.'
    : 'Lưu xong, app hỏi bạn thêm vào Lịch của iPhone để máy báo đúng giờ. App không tự nhắn cho bạn bè.';
  $('rClear').style.display = r.at ? '' : 'none';
  $('rClear').onclick = () => guard(() => save({at: '', repeat: ''}, 'Đã bỏ lịch nhắc.'));
  d.querySelector('.err').textContent = '';
  d.querySelector('form').onsubmit = e => {
    e.preventDefault();
    guard(() => {
      const at = $('rDate').value + ' ' + $('rTime').value;
      if (!$('rTime').value) throw new Error('Hãy chọn giờ nhắc.');
      if (at <= nowText()) throw new Error('Giờ này đã qua, hãy chọn giờ khác.');
      save({at, repeat}, 'Đã hẹn nhắc ' + name + '.');
      if (!notify.supported) offerCalendar({title: 'Nhắc ' + name + ' trả tiền', at, repeat, lead: 0, note: ''});
    });
  };
  d.showModal(); d.opened = formState(d);
}
function settle(list, name) {
  const ids = list.map(s => s.id);
  call('setPaid', {ids, paid: true}); reload();
  toast(name + ' đã trả ' + money(sum(list)) + '.', () => { call('setPaid', {ids, paid: false}); reload(); toast('Đã hoàn tác.'); });
}

// ----- Bù trừ: hai bên nợ qua nợ lại thì chỉ cần trả phần chênh -----
// [{name, open: phần bạn ấy thiếu mình, mine: hóa đơn mình nợ bạn ấy, left: số chênh, dương là bạn ấy trả mình}]
const mutual = () => friends().filter(f => f.open.length).map(f => ({...f, mine: debts(false).filter(b => b.shares[0].person === f.name)}))
  .filter(f => f.mine.length).map(f => ({...f, left: sum(f.open) - restOfAll(f.mine)}));
const netText = ({name, left}, show = money) => !left ? 'Hai bên vừa hết nợ' : left > 0 ? name + ' trả bạn ' + show(left) : 'Bạn trả ' + name + ' ' + show(-left);
const netRow = f => h('button', {type: 'button', className: 'item', onclick: () => openNet(f)}, avatar(f.name), h('span', {}, 'Bù trừ với ' + f.name, h('small', {}, netText(f))), svg('M9 6l6 6-6 6'));
function openNet(f) {
  const {name, open, mine, left} = f, owed = restOfAll(mine), ids = [...open, ...mine.flatMap(unpaid)].map(s => s.id);
  const share = () => {
    try { call('shareText', {text: name + ' ơi, mình bù trừ tiền nhé:\n- ' + name + ' cần trả mình: ' + fullMoney(sum(open)) + '\n- Mình cần trả ' + name + ': ' + fullMoney(owed) + '\n' + (!left ? 'Vậy là hai bên hết nợ.' : left > 0 ? 'Còn lại ' + name + ' trả mình ' + fullMoney(left) + '.' : 'Còn lại mình trả ' + name + ' ' + fullMoney(-left) + '.') + (left > 0 ? payText() : '')}); } catch (e) { toast(e.message); }
  };
  ask('Bù trừ với ' + name, !left ? 'Xóa nợ hai bên' : left > 0 ? 'Đã nhận tiền' : 'Đã trả tiền', [h('div', {className: 'nets'}, kv(name + ' thiếu bạn', money(sum(open))), kv('Bạn nợ ' + name, money(owed)), kv('Còn lại', netText(f), 'sumup')),
    h('p', {className: 'hint'}, (left ? 'Chỉ bấm khi phần còn lại đã trả xong. ' : '') + 'App sẽ đánh dấu đã trả cho mọi khoản giữa hai người.'), h('button', {type: 'button', className: 'line wide', onclick: share}, 'Gửi tin nhắn cho ' + name)], () => {
    call('setPaid', {ids, paid: true}); if ($('debt').open) $('debt').close();
    setTimeout(() => toast('Đã bù trừ với ' + name + '.', () => { call('setPaid', {ids, paid: false}); reload(); toast('Đã hoàn tác.'); }));
    return '';
  }, () => openNet(f));
}

// ----- Khoản đã ghi cả số tiền vào Sổ chi trước khi chia: để cả hai thì tính hai lần -----
// Cùng số tiền, lệch không quá một ngày, và không phải phần chia của hóa đơn hay chuyến đi khác. Trùng tên thì lấy trước.
const sameName = (e, title) => !!title.trim() && lower(e.description) === lower(title);
function wholeEntry(amount, date, title) {
  if (!(amount > 0)) return null;
  const shared = new Set([...S.bills.map(b => b.expenseId), ...S.trips.flatMap(t => t.made ? t.made.expenses : [])]);
  return S.expenses.filter(e => !shared.has(e.id) && grossOf(e) === amount && Math.abs(daysApart(e.date, date)) <= 1).sort((a, b) => sameName(b, title) - sameName(a, title))[0] || null;
}
// Ô "Bỏ khoản ... đã ghi" trong form: tự tích khi trùng tên, còn lại để người dùng tự xem.
function twinBox(id) {
  const box = $(id), line = $(id + 'Row');
  let found = null, chosen = false;
  box.checked = false; line.hidden = true; box.onchange = () => { chosen = true; };
  return {
    look(amount, date, title) {
      const e = wholeEntry(amount, date, title);
      if (!e || !found || e.id !== found.id) chosen = false;
      found = e; line.hidden = !e;
      if (!chosen) box.checked = !!e && sameName(e, title);
      if (e) line.querySelector('span').textContent = 'Bỏ khoản ' + (e.description || e.category) + ' ' + plainMoney(grossOf(e)) + ' ngày ' + shortDate(e.date) + ' đang có trong Sổ chi, để khỏi tính hai lần';
    },
    get: () => box.checked ? found : null
  };
}
// Khoản cũ vào Vừa xóa. Lịch hẹn và khoản cố định đang trỏ tới nó thì trỏ sang khoản made là phần của mình; 0 là không có.
function giveWay(old, made) {
  S.events.forEach(e => Object.entries(e.log || {}).filter(x => x[1] === old.id).forEach(([day]) => call('eventDone', {id: e.id, at: day + e.at.slice(10), spent: made})));
  S.fixed.filter(f => f.spent === old.id).forEach(f => call('fixedDone', {id: f.id, month: f.done, spent: made}));
  call('deleteExpense', {id: old.id});
}
const gaveWay = old => old ? ' Khoản ' + plainMoney(grossOf(old)) + ' ghi trước đó đã chuyển vào Vừa xóa.' : '';

const avatar = name => h('span', {className: 'ico face a' + [...name.toLowerCase()].reduce((n, c) => n * 31 + c.codePointAt(0) >>> 0, 7) % 6, ariaHidden: 'true'}, [...name][0].toUpperCase());

function repaid(b) {
  const ids = unpaid(b).map(s => s.id), left = restOf(b), mark = paid => { call('setPaid', {ids, paid}); reload(); };
  mark(true); toast('Bạn đã trả ' + b.shares[0].person + ' ' + money(left) + '.', () => { mark(false); toast('Đã hoàn tác.'); });
}

// ----- Tìm và lọc trong Chia tiền: dùng chung cho bốn tab. SF: thời gian và tên đang lọc, seek: chữ đang tìm -----
const freshSift = () => ({...freshFilter(), mode: 'all', month: isoDate(new Date()).slice(0, 7), who: new Set()});
let SF = freshSift(), seek = '';
const resetSift = () => { SF = freshSift(); seek = ''; };
const sifting = () => seek.trim() !== '' || SF.mode !== 'all' || SF.who.size > 0;
// Danh sách của tab đang mở, tách thành [phần còn chờ, phần đã xong], theo bộ lọc f.
// Ở tab Bạn bè, bộ lọc chỉ chọn ai được hiện; số tiền vẫn là toàn bộ khoản của người đó để nút "Đã trả" luôn đúng với số đang thấy.
function sift(f) {
  const hit = finder(seek), who = names => !f.who.size || names.some(n => f.who.has(n)), halves = (list, done) => [list.filter(x => !done(x)), list.filter(done)];
  const bill = b => during(b.date, b.date, f) && who(namesOf(b)) && hit([b.title, ...namesOf(b)], b.category);
  if (splitTab === 'people') return halves(friends().filter(p => (p.open.length || !gone(p.name)) && who([p.name]) && (p.open.length ? p.open : p.paid).some(s => during(s.bill.date, s.bill.date, f) && hit([p.name, s.bill.title], s.bill.category))), p => !p.open.length);
  if (splitTab === 'owe') return halves(S.bills.filter(b => b.owe && bill(b)), b => !unpaid(b).length);
  // Hóa đơn gồm cả hóa đơn bạn bè trả hộ: mình trả đủ phần mình là xong.
  if (splitTab === 'bills') return halves(S.bills.filter(bill), b => !unpaid(b).length);
  const mates = t => t.members.filter(m => !m.me).map(m => m.name);
  const [now, past] = halves(S.trips.filter(t => during(t.start, t.end, f) && who(mates(t)) && hit([t.title, t.note, ...mates(t)], '')).sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id), t => t.closed);
  return [now, past.reverse()];
}
const siftCount = f => sift(f).flat().length + {people: ' người', bills: ' hóa đơn', owe: ' khoản', trips: ' chuyến đi'}[splitTab];
function showNames(button, names) {
  const text = names.length ? names.join(', ') : 'Mọi người';
  button.classList.toggle('none', !names.length); button.ariaLabel = 'Tên: ' + text;
  button.replaceChildren(svg(CREW), h('span', {}, text));
}
const CREW = 'M9 11.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM3 19.5a6 6 0 0 1 12 0M16.5 7H21M17 11.5h4M18.5 16H21';

function splitView() {
  if (tripOpen && tripById(tripOpen)) return tripView();
  const mine = debts(false), crewButton = roster().length > 0 && h('button', {className: 'crew', ariaLabel: 'Danh sách bạn bè', title: 'Danh sách bạn bè', onclick: openCrew}, svg(CREW));
  const all = friends(), owing = all.filter(f => f.open.length), total = owing.reduce((s, f) => s + sum(f.open), 0);
  const wholeOf = b => b.owe && b.split ? b.split.total : b.total;
  const billRow = b => {
    if (b.owe) {
      const [{person}] = b.shares, left = restOf(b), mine = left ? 'Bạn nợ ' + money(left) : b.split ? 'Đã trả phần bạn ' + money(b.total) : 'Bạn đã trả', about = [person + ' trả hộ', b.expenseId ? '' : fromTrip(b) ? 'từ chuyến đi' : 'chưa ghi vào sổ'].filter(Boolean).join(' · ');
      return h('div', {className: 'friend'}, h('button', {className: 'item', onclick: () => openBill(b)}, icon(b.category), h('span', {}, b.title || b.category, h('small', {}, about), h('small', {}, mine)), h('span', {className: 'n'}, money(wholeOf(b)))),
        left > 0 && h('button', {className: 'pill', ariaLabel: 'Đã trả ' + person + ' ' + money(left), onclick: () => repaid(b)}, 'Đã trả'));
    }
    const left = unpaid(b), names = left.map(s => s.person);
    const about = [left.length && 'Chờ ' + (names.length > 3 ? names.length + ' người' : names.join(', ')), b.refund > 0 && 'đã hoàn ' + money(b.refund), b.expenseId ? '' : fromTrip(b) ? 'từ chuyến đi' : 'chưa ghi vào sổ'].filter(Boolean).join(' · ');
    return h('button', {className: 'item', onclick: () => openBill(b)}, icon(b.category),
      h('span', {}, b.title || b.category, about && h('small', {}, about)),
      h('span', {className: 'n'}, money(b.total)));
  };
  const tabs = h('div', {className: 'seg four tabs'}, ...[['people', 'Bạn bè'], ['bills', 'Hóa đơn'], ['owe', 'Tôi nợ'], ['trips', 'Chuyến đi']].map(([id, label]) =>
    h('button', {ariaPressed: String(splitTab === id), onclick: () => { splitTab = id; render(); }}, label)));
  const remindLine = name => { const r = reminderOf(name), text = reminderText(r).split(' · ')[0].replace(/\d+:\d+, (?=\d)/, ''); return text && h('small', {className: isDue(r) ? 'bad' : ''}, text); };
  // Chỉ tính tiền đã đưa cho các hóa đơn còn thiếu, không cộng cả những hóa đơn cũ đã xong.
  const partOf = f => sum(f.paid.filter(s => f.open.some(o => o.bill === s.bill)));
  const owingRow = f => h('div', {className: 'friend'},
    h('button', {className: 'item', onclick: () => openDebt(f)}, avatar(f.name),
      h('span', {}, f.name, h('small', {}, partOf(f) ? 'Đã đưa ' + money(partOf(f)) : f.open.length + ' hóa đơn'), remindLine(f.name)), h('span', {className: 'n bad'}, money(sum(f.open)))),
    h('button', {className: 'pill', ariaLabel: f.name + ' đã trả hết', onclick: () => settle(f.open, f.name)}, 'Đã trả'));
  const clearRow = f => h('button', {className: 'item', onclick: () => openDebt(f)}, avatar(f.name),
    h('span', {}, f.name, h('small', {}, 'Trả gần nhất ' + shortDate(f.paid.reduce((m, s) => s.paidOn > m ? s.paidOn : m, '')))), h('span', {className: 'n done'}, money(sum(f.paid))));
  const oweRow = b => {
    const [s] = b.shares, back = all.find(f => f.name === s.person), left = restOf(b), paid = b.total - left, last = b.shares.reduce((m, x) => x.paidOn > m ? x.paidOn : m, '');
    return h('div', {className: 'friend'}, h('button', {className: 'item', onclick: () => openBill(b)}, avatar(s.person),
      h('span', {}, s.person, h('small', {}, (b.title || b.category) + ' · ' + (left ? shortDate(b.date) : 'đã trả ' + shortDate(last)) + (b.expenseId ? '' : fromTrip(b) ? ' · từ chuyến đi' : ' · chưa ghi vào sổ')),
        left > 0 && paid > 0 && h('small', {}, 'Đã trả ' + money(paid)), left > 0 && back && back.open.length > 0 && h('small', {}, 'Thiếu bạn ' + money(sum(back.open)))), h('span', {className: 'n' + (left ? ' bad' : ' done')}, money(left || b.total))),
      left > 0 && h('button', {className: 'pill', ariaLabel: 'Đã trả ' + s.person + ' ' + money(left), onclick: () => repaid(b)}, 'Đã trả'));
  };
  const head = [h('div', {className: 'period title'}, h('h1', {}, 'Chia tiền')),
    hero('', 'Bạn bè còn thiếu bạn', total, mine.length ? ['Bạn còn nợ', money(restOfAll(mine))] : total > 0 && ['Số người', String(owing.length)], !total && h('p', {className: 'lead'}, 'Không ai còn thiếu bạn')), tabs];
  // Hai phần của tab đang mở: [tên nút, danh sách, câu khi trống].
  const body = () => {
    const [now, past] = sift(SF);
    if (splitTab === 'trips') return tripList([now, past]);
    const parts = splitTab === 'people'
      ? [['Còn thiếu', now.map(owingRow), 'Không ai còn thiếu bạn.'], ['Đã trả đủ', past.map(clearRow), 'Chưa có ai trả đủ.']]
      : splitTab === 'owe' ? [['Còn nợ', now.map(oweRow), 'Bạn không nợ ai.'], ['Đã trả', past.map(oweRow), 'Chưa có khoản nào.']]
      : [['Đang chờ', now, 'Không còn hóa đơn nào đang chờ.'], ['Đã xong', past, 'Chưa có hóa đơn nào xong.']];
    const [, rows, none] = parts[+settled[splitTab]];
    return [h('div', {className: 'chips pickpart'}, ...parts.map(([label, list], i) =>
      h('button', {ariaPressed: String(+settled[splitTab] === i), onclick: () => { settled[splitTab] = !!i; render(); }}, label + ' (' + list.length + ')')), splitTab === 'people' && crewButton),
      ...(splitTab === 'owe' && !settled.owe && !sifting() && mutual().length ? [h('div', {className: 'panel netlist'}, ...mutual().map(netRow))] : []),
      rows.length ? splitTab === 'bills' ? dayBook(rows, billRow, 'panel', l => l.reduce((n, b) => n + wholeOf(b), 0)) : h('div', {className: 'panel'}, ...rows) : empty(sifting() ? 'Không có kết quả nào khớp.' : none)];
  };
  if (!(splitTab === 'trips' ? S.trips : S.bills).length) return [...head, ...(splitTab === 'trips' ? tripList([[], []]) : [empty('Khi bạn trả trước cho cả nhóm, hoặc bạn bè trả hộ bạn, bấm dấu + để nhập hóa đơn. Phần của bạn sẽ tự vào sổ chi.')])];
  const list = h('div'), draw = () => list.replaceChildren(...body()), hint = splitTab === 'trips' ? 'Tìm chuyến đi, tên' : 'Tìm tên, hóa đơn';
  const chips = [SF.mode !== 'all' && dropChip(periodName(SF), () => { SF.mode = 'all'; }), ...[...SF.who].map(n => dropChip(n, () => SF.who.delete(n)))].filter(Boolean);
  draw();
  return [...head, h('div', {className: 'find'}, h('input', {type: 'search', placeholder: hint, ariaLabel: hint, value: seek, oninput: e => { seek = e.target.value; draw(); }}), filterButton(chips, () => openFilter(true))),
    chips.length > 0 && h('div', {className: 'active'}, ...chips), list].filter(Boolean);
}

function openDebt({name, open: list, paid}) {
  $('debt').again = () => { const f = friends().find(x => x.name === name); if (f) openDebt(f); };
  const picked = new Set(list), chosen = () => list.filter(s => picked.has(s)), d = $('debt');
  const label = s => (s.bill.title || s.bill.category) + ', ' + shortDate(s.bill.date);
  $('dTitle').replaceChildren(amounts(list.length ? name + ' còn thiếu ' + money(sum(list)) : name + ' đã trả đủ'));
  const draw = () => { $('dOk').replaceChildren(amounts('Đã trả ' + money(sum(chosen())))); $('dOk').disabled = $('dShare').disabled = !picked.size; };
  $('dList').replaceChildren(...(list.length ? [h('h3', {}, 'Hóa đơn chưa trả')] : []), ...list.map(s => {
    const c = h('input', {type: 'checkbox', checked: true, onchange: () => { c.checked ? picked.add(s) : picked.delete(s); draw(); }});
    return h('label', {className: 'check'}, c, h('span', {style: 'flex:1'}, label(s)), h('b', {className: 'n'}, money(s.amount)));
  }), ...(paid.length ? [h('h3', {}, 'Đã trả ' + money(sum(paid)))] : []), ...[...paid].sort((a, b) => b.paidOn.localeCompare(a.paidOn)).map(s =>
    h('div', {className: 'item'}, h('span', {}, label(s), h('small', {}, money(s.amount) + ' · trả ngày ' + shortDate(s.paidOn))),
      h('button', {type: 'button', className: 'text', ariaLabel: 'Đánh dấu lại là chưa trả: ' + label(s), onclick: () => {
        try { call('setPaid', {ids: [s.id], paid: false}); d.close(); reload(); toast('Đã chuyển lại thành chưa trả.'); } catch (x) { d.querySelector('.err').textContent = x.message; }
      }}, 'Bỏ đánh dấu'))));
  const schedule = () => { const text = reminderText(reminderOf(name)); $('dRemind').replaceChildren(svg(CLOCK), h('span', {}, 'Hẹn giờ nhắc', h('small', {className: isDue(reminderOf(name)) ? 'bad' : ''}, text || 'Chưa hẹn')), svg('M9 6l6 6-6 6')); };
  const net = mutual().find(f => f.name === name);
  $('dNet').hidden = !net; if (net) { $('dNet').replaceChildren(svg(SWAP), h('span', {}, 'Bù trừ', h('small', {}, 'Bạn đang nợ lại ' + money(restOfAll(net.mine)))), svg('M9 6l6 6-6 6')); $('dNet').onclick = () => openNet(net); }
  $('dPart').hidden = !list.length;
  $('dPart').replaceChildren(svg(COINS), h('span', {}, 'Nhận một phần', h('small', {}, 'Bạn bè đưa trước một ít')), svg('M9 6l6 6-6 6')); $('dPart').onclick = () => picked.size ? openReceive(name, chosen()) : toast('Hãy chọn ít nhất một hóa đơn.');
  schedule(); $('dRemind').onclick = () => openReminder(name, schedule);
  draw();
  $('dRemind').style.display = $('dOk').style.display = $('dShare').style.display = list.length ? '' : 'none';
  $('dShare').onclick = () => {
    const l = chosen(), given = s => sum(paid.filter(x => x.bill === s.bill)), lines = l.map(s => '- ' + (s.bill.title || s.bill.category) + ' (' + shortDate(s.bill.date) + '): ' + (given(s) ? 'đã đưa ' + fullMoney(given(s)) + ', còn ' : '') + fullMoney(s.amount));
    try { call('shareText', {text: name + (reminderOf(name).sentOn ? ' ơi, mình nhắc lại phần chia tiền nhé:\n' : ' ơi, mình gửi phần chia tiền nhé:\n') + lines.join('\n') + (l.length > 1 ? '\nTổng: ' + fullMoney(sum(l)) : '') + payText()}); reminded(name); reload(); schedule(); } catch (e) { toast(e.message); }
  };
  d.querySelector('.err').textContent = '';
  d.querySelector('form').onsubmit = e => { e.preventDefault(); if (!picked.size) return; try { settle(chosen(), name); d.close(); } catch (x) { d.querySelector('.err').textContent = x.message; } };
  d.showModal();
}

// Nhận hoặc trả một phần: trừ vào hóa đơn cũ nhất trước, phần chưa đủ vẫn còn trong danh sách thiếu. mine: mình trả cho name.
const COINS = 'M4 7h16v10H4zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM7 12h.01M17 12h.01';
function openReceive(name, list, mine = false) {
  const owed = sum(list), ids = [...list].sort((a, b) => a.bill.date.localeCompare(b.bill.date) || a.id - b.id).map(s => s.id);
  const left = n => (mine ? 'Bạn còn nợ ' + name + ' ' : name + ' còn thiếu ') + n;
  $('qTitle').textContent = mine ? 'Trả ' + name + ' một phần' : name + ' đưa trước'; $('qLabel').textContent = mine ? 'Số tiền vừa trả' : 'Số tiền vừa nhận';
  const field = amountField('qAmount', 0, unitFor([owed]), f => {
    const n = $('qAmount').value.trim() ? f.read() : 0;
    // Chưa gõ gì thì theo lựa chọn ẩn số tiền; gõ rồi thì hiện số để so.
    $('qLeft').textContent = !(n > 0) ? left(money(owed)) + '.' : n > owed ? 'Nhiều hơn số còn thiếu ' + plainMoney(owed) + '.' : n === owed ? 'Vừa đủ, ' + (mine ? 'bạn' : name) + ' hết nợ phần này.' : 'Còn thiếu ' + plainMoney(owed - n) + '.';
  });
  submit('receive', () => {
    const amount = field.read();
    if (!(amount > 0)) throw new Error('Hãy nhập số tiền ' + (mine ? 'đã trả.' : 'đã nhận.'));
    const paid = call('receive', {ids, amount});
    $(mine ? 'bill' : 'debt').close();
    setTimeout(() => toast((mine ? 'Đã trả ' + name + ' ' + money(amount) : 'Đã nhận ' + money(amount) + ' từ ' + name) + '.' + (amount < owed ? ' Còn thiếu ' + money(owed - amount) + '.' : ''), () => { call('setPaid', {ids: paid, paid: false}); reload(); toast('Đã hoàn tác.'); }));
    return '';
  });
  $('qAmount').focus();
}

// Các phần của một người: những lần đã đưa giữ nguyên, phần còn lại là chưa trả. Đã trả đủ mà sửa số thì vẫn là đã trả đủ.
function sharesOf({name, got = [], paidOn}, left) {
  const out = [];
  got.forEach((s, i) => { const n = paidOn && i === got.length - 1 ? left : Math.min(s.amount, left); left -= n; if (n) out.push({person: name, amount: n, paidOn: s.paidOn}); });
  return left ? [...out, {person: name, amount: left, paidOn: ''}] : out;
}
// Người trả hộ tự có trong danh sách chia. Đổi người trả thì bỏ tên cũ, trừ khi đã nhập phần riêng cho người đó.
function followPayer(rows, was, now) {
  const kept = rows.filter(r => !(r.led && r.name === was && !r.text.trim()));
  return !now || kept.some(r => !r.me && lower(r.name) === lower(now)) ? kept : [...kept, {name: now, text: '', paidOn: '', led: true}];
}
function openBill(b) {
  // Mỗi người: text rỗng nghĩa là chia đều, có số nghĩa là đã ấn định.
  let owe = b ? b.owe : splitTab === 'owe', whole = !b || !b.owe || !!b.split; // whole: nhập cả hóa đơn rồi chia, hay chỉ nhập phần của mình
  let rows = [{me: true, name: 'Tôi', text: '', paidOn: ''}], cat = b ? b.category : 'Ăn uống';
  if (b && (!owe || b.split)) {
    const mine = b.total - sum(b.shares), all = [...groupBy(b.shares, s => s.person)].map(([name, list]) => { const got = list.filter(s => s.paidOn); return {name, got, paidOn: got.length === list.length ? got.map(s => s.paidOn).sort().pop() : '', amount: sum(list), text: ''}; });
    rows = owe ? b.split.parts.map(p => ({me: !p.person, name: p.person || 'Tôi', amount: p.amount, text: '', paidOn: ''})) : mine ? [{me: true, name: 'Tôi', amount: mine, text: '', paidOn: ''}, ...all] : all;
    // Mở lại: ai đã trả thì giữ nguyên số. Những người khác chỉ để chia đều nếu chia đều đúng ra số đã lưu.
    const even = splitBill(owe ? b.split.total : b.total, rows.map(r => ({me: r.me, amount: r.paidOn ? r.amount : null})));
    const same = even.amounts && even.amounts.every((x, i) => x === rows[i].amount);
    rows.forEach(r => { r.fixed = !!r.paidOn || !same; });
  }
  // Tôi trả trước, hay bạn bè trả hộ tôi. Hóa đơn đã lưu thì không đổi chiều.
  $('bLender').value = b && owe ? b.shares[0].person : ''; $('bSide').style.display = b ? 'none' : '';
  const WHO = ['Tôi trả trước', 'Bạn bè trả hộ'], WHAT = ['Cả hóa đơn', 'Phần của tôi'], drawWho = () => {
    $('billTitle').textContent = (b ? 'Sửa ' : '') + (owe ? (b ? 'khoản trả hộ' : 'Bạn bè trả hộ') : b ? 'hóa đơn chung' : 'Hóa đơn chung');
    $('bAmountLabel').textContent = !owe ? 'Cả hóa đơn bạn đã trả' : whole ? 'Cả hóa đơn' : 'Phần của bạn';
    $('bLenders').hidden = $('bWhatBox').hidden = !owe; $('bShares').hidden = owe && !whole;
  };
  let led = owe && whole ? $('bLender').value : '';
  const follow = () => {
    const now = tidyName($('bLender').value);
    if (!owe || !whole || now === led) return;
    rows = followPayer(rows, led, now); led = now; draw();
  };
  const drawLenders = () => $('bLenderChips').replaceChildren(...people().filter(p => p !== $('bLender').value).slice(0, 8).map(p => h('button', {type: 'button', onclick: () => { $('bLender').value = p; $('bill').querySelector('.err').textContent = ''; drawLenders(); follow(); update(); }}, p)));
  $('bLender').onchange = () => { follow(); drawLenders(); }; $('bLender').oninput = () => update();
  choose($('bWho'), WHO, () => WHO[+owe], v => { owe = v === WHO[1]; drawWho(); follow(); update(); });
  choose($('bWhat'), WHAT, () => WHAT[+!whole], v => { whole = v === WHAT[0]; drawWho(); follow(); update(); });
  drawWho(); drawLenders();
  $('bTitle').value = b ? b.title : ''; dateField($('bDate'), b ? b.date : defaultDate(), () => update()); $('bName').value = ''; $('bTitle').oninput = () => update();
  $('bLog').checked = b ? !!b.expenseId : true; $('bLog').closest('label').style.display = b && fromTrip(b) ? 'none' : '';
  methodField($('bMethod'), (b ? b.method : lastMethod()) || undefined); usePhotos('bPhotos', b);
  // Ngày và phương thức đang chọn hiện ở dòng thu gọn, để thấy được mà không cần mở.
  const note = () => { $('bMore').querySelector('small').textContent = $('bDate').textContent + ' · ' + $('bMethod').value + (photos.length ? ' · ' + photos.length + ' ảnh' : ', ảnh hóa đơn'); };
  $('bMore').ontoggle = note; note(); $('bMore').open = !!b && b.photos.length > 0;
  const cats = pickableCategories(cat); if (!cats.includes(cat)) cat = '';
  categoryField($('bCat'), cats, cat, v => { cat = v; });

  // Được hoàn: ô số tiền vẫn là số lúc đầu, b.total là phần còn lại đem chia.
  const refund = b && b.refund || 0, canRefund = !!b && !owe, twin = twinBox('bTwin');
  let field, refundField, base = [], kept = [];
  const backNow = () => $('bRefund').value.trim() ? refundField.read() : 0;
  const compute = () => {
    const all = field.read(), back = canRefund && refundField ? backNow() : 0, total = all - back;
    if (!(all > 0)) return {error: 'Hãy nhập số tiền cả hóa đơn.', quiet: true};
    if (isNaN(back)) return {error: 'Số được hoàn chưa đúng.'};
    if (total < 0) return {error: 'Số được hoàn nhiều hơn hóa đơn.'};
    if (!total) return {error: 'Hoàn đủ thì hóa đơn này được xóa.', quiet: true, nothing: true};
    if (owe && !rows.some(r => r.me)) return {error: 'Chưa có phần của bạn. Bấm "+ Tôi" để thêm.'};
    if (!owe && !rows.some(r => !r.me)) return {error: 'Hãy thêm ít nhất một người bạn.', quiet: true};
    const parts = rows.map(r => ({me: r.me, amount: r.text.trim() ? field.parse(r.text) : null}));
    const bad = parts.findIndex(p => p.amount !== null && !(p.amount > 0));
    const whose = bad >= 0 && (rows[bad].me ? 'bạn' : rows[bad].name);
    return bad >= 0 ? {error: 'Phần của ' + whose + (parts[bad].amount === 0 ? ' đang là 0. Không chia cho ' + whose + ' thì bấm dấu x.' : ' chưa đúng.')} : {total, ...splitBill(total, parts)};
  };
  // Bù trừ ngay khi lưu. Người trả hộ đang thiếu mình thì trừ thẳng, tích sẵn. Người khác trong danh sách đang thiếu mình thì có thể nhờ
  // trả người trả hộ thay mình; việc này đổi số tiền giữa hai người đó nên phải tự tích. Trả về [{name, open, cut: số được trừ, on, payer, pays: tổng người đó trả người trả hộ}].
  const netOn = new Map(), netLines = new Map();
  const deals = () => {
    if (b || !owe || !field) return [];
    const c = whole ? compute() : null, payer = lower(cleanName($('bLender').value)), all = friends().filter(f => f.open.length), find = name => all.find(f => lower(f.name) === lower(name));
    let rest = c ? c.amounts ? c.amounts[rows.findIndex(r => r.me)] : 0 : field.read();
    if (!payer || !(rest > 0)) return [];
    const mates = c ? rows.map((r, i) => ({...r, part: c.amounts[i]})).filter(r => !r.me && lower(r.name) !== payer) : [];
    return [{name: payer, payer: true}, ...mates].map(r => {
      const f = find(r.name), cut = f ? Math.min(rest, sum(f.open)) : 0;
      if (!cut) return null;
      const on = netOn.has(f.name) ? netOn.get(f.name) : !!r.payer, left = sum(f.open) - rest;
      if (on) rest -= cut;
      return {name: f.name, open: f.open, cut, on, left, payer: !!r.payer, pays: (r.part || 0) + cut};
    }).filter(Boolean);
  };
  const showNet = () => {
    const lender = tidyName($('bLender').value);
    $('bNets').replaceChildren(...deals().map(d => {
      if (!netLines.has(d.name)) netLines.set(d.name, h('label', {className: 'check'}, h('input', {type: 'checkbox', onchange: e => { netOn.set(d.name, e.target.checked); update(); }}), h('span')));
      const line = netLines.get(d.name), owed = sum(d.open) - d.cut;
      line.firstChild.checked = d.on;
      line.lastChild.textContent = d.payer ? 'Bù trừ với ' + money(sum(d.open)) + ' ' + d.name + ' đang thiếu bạn. ' + (d.left ? 'Còn lại: ' : '') + netText(d) + '.'
        : 'Nhờ ' + d.name + ' trả ' + lender + ' ' + money(d.cut) + ' thay bạn. ' + d.name + (owed ? ' còn thiếu bạn ' + money(owed) : ' hết thiếu bạn') + ', và trả ' + lender + ' tất cả ' + money(d.pays) + '.';
      return line;
    }));
  };
  const update = () => {
    showNet(); twin.look(!b && !owe && field ? field.read() : 0, $('bDate').value, $('bTitle').value);
    if (!field) return;
    if (owe && !whole) { $('bLogText').textContent = 'Ghi khoản này vào sổ chi'; return; }
    const c = compute(), inputs = $('bPeople').querySelectorAll('input'), me = c.amounts ? rows.reduce((s, r, i) => s + (r.me ? c.amounts[i] : 0), 0) : 0;
    inputs.forEach((x, i) => x.placeholder = c.amounts ? field.format(c.amounts[i]) : '–');
    $('bSplit').classList.toggle('bad', !!c.error && !c.quiet);
    $('bSplit').textContent = c.error ? (c.quiet ? '' : c.error) : (owe ? 'Bạn nợ ' + (cleanName($('bLender').value) || 'người trả hộ') + ' ' + plainMoney(me) : 'Bạn bè trả lại ' + plainMoney(c.total - me)) + '. Ô trống thì chia đều.';
    $('bLogText').textContent = c.amounts ? (me ? 'Ghi phần của tôi (' + plainMoney(me) + ') vào sổ chi' : 'Bạn không có phần nên không ghi vào sổ chi') : 'Ghi phần của tôi vào sổ chi';
  };
  const add = name => {
    name = tidyName(name); if (!name) return;
    if (!rows.some(r => !r.me && r.name.toLowerCase() === name.toLowerCase())) rows.push(base.find(r => r.name === name) || {name, text: '', paidOn: ''});
    $('bName').value = ''; draw();
  };
  // Vừa nhập số được hoàn: mọi phần giảm theo cùng tỉ lệ, kể cả của người đã trả, và nhắc đưa lại phần họ trả dư. Đã tự sửa các phần thì để nguyên.
  const rescale = () => {
    const all = field.read(), back = backNow(), net = all - back;
    if (!b || all !== b.total + refund || !(back >= 0) || net <= 0 || rows.length !== kept.length || rows.some((r, i) => r !== kept[i] || r.text !== r.auto)) return;
    const unit = [b.total, net, ...base.map(r => r.amount)].every(n => n % 1000 === 0) ? 1000 : [b.total, net, ...base.map(r => r.amount)].every(n => n % 10 === 0) ? 10 : 1, part = new Map(base.map(r => [r, Math.round(r.amount * net / b.total / unit) * unit]));
    const last = base.find(r => r.me) || base.filter(r => !r.paidOn).pop() || base[base.length - 1];
    part.set(last, part.get(last) + net - [...part.values()].reduce((n, x) => n + x, 0));
    if ([...part.values()].some(n => n < 0)) return;
    kept = base.filter(r => part.get(r) > 0); rows = [...kept];
    if (field.unit !== 'đồng' && unitFor(kept.filter(r => r.fixed).map(r => part.get(r))) === 'đồng') fillAmount(all, 'đồng');
    kept.forEach(r => { r.text = r.auto = r.fixed ? field.format(part.get(r)) : ''; });
  };
  const giveText = () => {
    const c = compute(), back = c.amounts ? base.filter(r => r.got).map(r => [r.name, sum(r.got) - (rows.includes(r) ? c.amounts[rows.indexOf(r)] : 0)]).filter(x => x[1] > 0) : [];
    return back.length ? ' Đưa lại ' + back.map(([name, n]) => name + ' ' + plainMoney(n)).join(', ') + ' vì đã trả theo số cũ.' : '';
  };
  const refundLeft = () => {
    const all = field.read(), back = backNow();
    $('bRefundLeft').textContent = !(back > 0) || !(all > 0) ? 'Nhập tổng số cả nhóm được hoàn. App trừ ra rồi chia lại cho mọi người.' : back > all ? '' : back === all ? 'Hoàn đủ thì hóa đơn này được xóa.' : 'Hóa đơn còn ' + plainMoney(all - back) + '.' + giveText();
  };
  const refundBox = on => { $('bRefundBox').hidden = !on; $('bBack').style.display = canRefund && !on ? '' : 'none'; };
  refundBox(canRefund && refund > 0);
  $('bBack').onclick = () => { refundBox(true); $('bRefund').focus(); $('bRefundBox').scrollIntoView({block: 'nearest'}); };
  // Khoản mình nợ: trả một phần, và các lần đã trả.
  $('bPart').style.display = b && owe && unpaid(b).length ? '' : 'none';
  $('bPart').onclick = () => unsaved($('bill')) ? toast('Hãy lưu thay đổi trước, rồi mở lại để trả một phần.') : openReceive(b.shares[0].person, unpaid(b).map(s => ({...s, bill: b})), true);
  $('bPaid').replaceChildren(...(b && owe ? b.shares.filter(s => s.paidOn) : []).map(s => h('div', {className: 'item'}, h('span', {}, 'Đã trả ' + plainMoney(s.amount), h('small', {}, 'Ngày ' + shortDate(s.paidOn))),
    h('button', {type: 'button', className: 'text', ariaLabel: 'Bỏ đánh dấu đã trả ' + plainMoney(s.amount), onclick: () => {
      if (unsaved($('bill'))) return toast('Hãy lưu thay đổi trước.');
      call('setPaid', {ids: [s.id], paid: false}); $('bill').close(); reload(); toast('Đã chuyển lại thành chưa trả.');
    }}, 'Bỏ đánh dấu'))));
  $('bPaid').hidden = !$('bPaid').children.length;
  const longer = s => s.length > 11 ? 'longer' : '';
  const draw = () => {
    if (!field) return;
    $('bPeople').replaceChildren(...rows.map(r => h('div', {className: 'who'}, h('span', {}, r.name, r.got && r.got.length > 0 && h('small', {}, r.paidOn ? 'Đã trả ' + shortDate(r.paidOn) : 'Đã đưa ' + plainMoney(sum(r.got)))),
      h('input', {className: longer(r.text), inputMode: 'decimal', autocomplete: 'off', value: r.text, ariaLabel: 'Phần của ' + r.name + ', ' + field.unit, oninput: e => { capAmount(e.target, field.parse, field.max); r.text = e.target.value; e.target.className = longer(r.text); update(); }}), h('em', {}, field.unit.split(' ')[0]),
      h('button', {type: 'button', ariaLabel: 'Bỏ ' + r.name, onclick: () => {
        const at = rows.indexOf(r); rows = rows.filter(x => x !== r); draw();
        // Bỏ người đã đưa tiền thì số đã đưa cũng mất theo khi lưu.
        if (r.got && r.got.length) toast(r.name + ' đã đưa ' + plainMoney(sum(r.got)) + ' cho hóa đơn này. Lưu thì app bỏ luôn số đã đưa.', () => { if (!rows.includes(r)) rows.splice(at, 0, r); draw(); });
      }}, svg(X)))));
    const rest = people().filter(p => !rows.some(r => r.name === p && !r.me)).slice(0, 12);
    $('bFriends').replaceChildren(...(rows.some(r => r.me) ? [] : [h('button', {type: 'button', onclick: () => { rows.unshift({me: true, name: 'Tôi', text: '', paidOn: ''}); draw(); }}, '+ Tôi')]),
      ...rest.map(p => h('button', {type: 'button', onclick: () => add(p)}, '+ ' + p)));
    update();
  };
  const fillAmount = (value, unit) => amountField('bAmount', value, unit, f => {
    if (!field) { rows.forEach(r => { r.text = r.auto = r.fixed ? f.format(r.amount) : ''; }); base = kept = [...rows]; }
    field = f; draw(); if (refundField) refundLeft();
  });
  const first = b && (owe && b.split ? b.split.total : b.total) + refund;
  fillAmount(first, b ? unitFor([first, ...rows.map(r => r.amount || 0)]) : undefined);
  amountField('bRefund', refund, unitFor([b ? b.total + refund : 0, refund]), f => { const first = !refundField; refundField = f; if (!first) { rescale(); draw(); } refundLeft(); });
  $('bAdd').onclick = () => { add($('bName').value); $('bName').focus(); };
  $('bName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add($('bName').value); } };
  $('bDelete').style.display = b ? '' : 'none';
  $('bDelete').onclick = () => {
    try {
      call('deleteBill', {id: b.id}); $('bill').close(); reload();
      toast((owe ? 'Đã xóa khoản trả hộ' : 'Đã xóa hóa đơn') + (b.expenseId ? ' và khoản chi đi kèm.' : '.'), () => { call('restoreBill', {id: b.id}); reload(); toast('Đã khôi phục.'); });
    } catch (x) { $('bill').querySelector('.err').textContent = x.message; }
  };
  const saveOwe = () => {
    follow(); if (whole && $('bName').value.trim()) add($('bName').value);
    const c = whole ? compute() : null;
    if (c && c.error) throw new Error(c.error);
    const total = c ? c.amounts[rows.findIndex(r => r.me)] : field.read(), person = tidyName($('bLender').value), log = $('bLog').checked, done = b ? b.shares.filter(s => s.paidOn) : [], paidUp = done.length === 1 && !unpaid(b).length, left = paidUp ? 0 : total - sum(done);
    if (!(total > 0)) throw new Error('Hãy nhập phần của bạn.');
    if (left < 0) throw new Error('Bạn đã trả ' + plainMoney(sum(done)) + ' rồi, phần của bạn không thể ít hơn số này.');
    if (!person) throw new Error('Hãy nhập tên người trả hộ.');
    if (!cat) throw new Error('Hãy chọn mục chi.');
    const nets = deals().filter(d => d.on), cut = nets.reduce((n, d) => n + d.cut, 0);
    const split = c && rows.length > 1 ? {total: c.total, parts: rows.map((r, i) => ({person: r.me ? '' : r.name, amount: c.amounts[i]}))} : null;
    const saved = call('saveBill', {id: b ? b.id : 0, owe: true, total, split, title: $('bTitle').value, date: $('bDate').value, category: cat, method: $('bMethod').value, log, photos, shares: paidUp ? [{person, amount: total, paidOn: done[0].paidOn}] : [...done.map(s => ({person, amount: s.amount, paidOn: s.paidOn})), ...(left ? [{person, amount: left, paidOn: ''}] : [])]});
    // Đang ở tab Hóa đơn thì ở lại đó, vì khoản này cũng có trong danh sách.
    if (!b) { if (splitTab !== 'bills') splitTab = 'owe'; settled.owe = settled.bills = cut === total; resetSift(); }
    const take = (list, amount) => call('receive', {ids: [...list].sort((x, y) => x.bill.date.localeCompare(y.bill.date) || x.id - y.id).map(s => s.id), amount});
    const cleared = nets.flatMap(d => take(d.open, d.cut));
    if (cut) { const made = call('state').bills.find(x => x.id === saved); cleared.push(...take(made.shares.map(s => ({...s, bill: made})), cut)); }
    welcome([...new Set([person, ...rows.filter(r => split && !r.me).map(r => r.name)])]); showDate($('bDate').value, !b && log && {date: $('bDate').value, amount: total, category: cat, description: $('bTitle').value, note: ''});
    if (cut) {
      const own = nets.find(d => d.payer && d.left >= 0), done = 'Đã lưu và bù trừ ' + plainMoney(cut) + '. ' + (own ? netText(own, plainMoney) : cut < total ? 'Bạn còn nợ ' + person + ' ' + plainMoney(total - cut) : 'Bạn không còn nợ khoản này') + '.'
        + nets.filter(d => !d.payer).map(d => ' ' + d.name + ' trả ' + person + ' tất cả ' + plainMoney(d.pays) + '.').join('') + (log ? overWarning(cat, $('bDate').value) : '');
      setTimeout(() => toast(done, () => { call('setPaid', {ids: cleared, paid: false}); reload(); toast('Đã bỏ bù trừ, hóa đơn vẫn còn.'); }));
      return '';
    }
    return (left ? 'Đã lưu. Bạn nợ ' + person + ' ' + plainMoney(left) : 'Đã lưu, khoản này đã trả xong') + (log ? ', khoản chi đã vào sổ.' + overWarning(cat, $('bDate').value) : '.');
  };
  submit('bill', () => {
    if (owe) return saveOwe();
    if ($('bName').value.trim()) add($('bName').value);
    const c = compute(), back = canRefund ? backNow() : 0;
    if (c.nothing) {
      if (b.shares.some(s => s.paidOn)) throw new Error('Có người đã trả phần của mình. Hãy bỏ đánh dấu đã trả trước, rồi nhập số hoàn.');
      setTimeout(() => $('bDelete').onclick()); return '';
    }
    if (c.error) throw new Error(c.error);
    if (!cat) throw new Error('Hãy chọn mục chi.');
    if (!$('bDate').value) throw new Error('Hãy chọn ngày.');
    const mine = rows.reduce((s, r, i) => s + (r.me ? c.amounts[i] : 0), 0), log = $('bLog').checked && mine > 0;
    const old = twin.get();
    const saved = call('saveBill', {id: b ? b.id : 0, total: c.total, refund: back, title: $('bTitle').value, date: $('bDate').value, category: cat, method: $('bMethod').value, log, photos: old ? [...new Set([...photos, ...old.photos])] : photos,
      shares: rows.flatMap((r, i) => r.me ? [] : sharesOf(r, c.amounts[i]))});
    if (old) giveWay(old, call('state').bills.find(x => x.id === saved).expenseId);
    welcome(rows.filter(r => !r.me && !(b && b.shares.some(x => x.person === r.name))).map(r => r.name));
    if (!b && splitTab === 'owe') splitTab = 'people';
    if (!b) { settled.people = settled.bills = false; resetSift(); } // hóa đơn mới luôn hiện ngay trong danh sách
    showDate($('bDate').value, !b && log && {date: $('bDate').value, amount: mine, category: cat, description: $('bTitle').value, note: ''});
    return log ? 'Đã chia. Phần của bạn ' + plainMoney(mine) + ' đã vào sổ chi.' + gaveWay(old) + giveText() + overWarning(cat, $('bDate').value) : 'Đã lưu hóa đơn chung.' + gaveWay(old) + giveText();
  });
  $('bill').querySelector('.body').scrollTop = 0;
  if (!b) $('bTitle').focus(); else document.activeElement.blur();
}

// ----- Danh sách bạn bè: xóa tên khỏi gợi ý, đổi tên, gộp hai tên của cùng một người -----
const roster = () => tripNames().sort((a, b) => a.localeCompare(b, 'vi'));
// Tên đã xóa mà được dùng lại thì trở lại danh sách.
function welcome(names) { names.filter(gone).forEach(person => call('hidePerson', {person, hidden: false})); }
// Lý do chưa xóa được một tên, hoặc rỗng.
function busyWith(name) {
  const f = friends().find(x => x.name === name), mine = debts(false).filter(b => b.shares[0].person === name), trip = S.trips.find(t => !t.closed && t.members.some(m => !m.me && m.name === name));
  return f && f.open.length ? name + ' còn thiếu bạn ' + money(sum(f.open)) + '.' : mine.length ? 'Bạn còn nợ ' + name + ' ' + money(restOfAll(mine)) + '.' : trip ? name + ' đang có trong chuyến ' + trip.title + '.' : '';
}
function dropPerson(name) {
  const why = busyWith(name);
  if (why) return toast('Chưa xóa được. ' + why);
  const hide = hidden => { call('hidePerson', {person: name, hidden}); reload(); drawCrew(); };
  hide(true); toast('Đã xóa ' + name + ' khỏi danh sách.', () => hide(false));
}
function drawCrew() {
  if (!$('crew').open) return;
  const names = roster(), count = n => [[S.bills.filter(b => namesOf(b).includes(n)).length, ' hóa đơn'], [S.trips.filter(t => t.members.some(m => !m.me && m.name === n)).length, ' chuyến đi']].filter(([k]) => k).map(p => p.join('')).join(' · ');
  $('kList').replaceChildren(names.length ? h('div', {className: 'panel'}, ...names.map(n => h('div', {className: 'friend'},
    h('button', {type: 'button', className: 'item', ariaLabel: 'Đổi tên ' + n, onclick: () => openRename(n)}, avatar(n), h('span', {}, n, h('small', {}, count(n)))),
    h('button', {type: 'button', className: 'text bad', ariaLabel: 'Xóa ' + n, onclick: () => dropPerson(n)}, 'Xóa')))) : empty('Danh sách trống.'));
}
function openCrew() { $('crew').showModal(); drawCrew(); }
function openRename(from) {
  const input = h('input', {maxLength: 20, autocomplete: 'off', value: from, enterKeyHint: 'done'});
  ask('Đổi tên ' + from, 'Lưu', [h('label', {className: 'f'}, h('span', {}, 'Tên mới'), input), h('p', {className: 'hint'}, 'Tên đổi ở mọi hóa đơn, lịch nhắc và chuyến đi. Nhập trùng tên một người khác thì app gộp hai tên thành một.')], () => {
    const typed = cleanName(input.value), all = allNames();
    if (!typed) throw new Error('Hãy nhập tên.');
    if ([ME, FUND].some(n => n.toLowerCase() === typed.toLowerCase())) throw new Error('Tên này app đã dùng, hãy chọn tên khác.');
    const other = all.find(n => n !== from && n.toLowerCase() === typed.toLowerCase()), to = other || typed;
    if (to === from) return '';
    if (other) { setTimeout(() => askMerge(from, other)); return ''; }
    renamePerson(from, to);
    return 'Đã đổi tên thành ' + to + '.';
  });
  input.select();
}
function askMerge(from, to) {
  ask('Gộp ' + from + ' vào ' + to, 'Gộp', [h('p', {}, 'Mọi hóa đơn, khoản nợ và chuyến đi của ' + from + ' sẽ tính cho ' + to + '. Sau khi gộp thì không tách lại được.')], () => {
    renamePerson(from, to);
    return 'Đã gộp ' + from + ' vào ' + to + '.';
  });
}
function renamePerson(from, to) {
  const has = (t, n) => t.members.some(m => !m.me && m.name === n), trips = S.trips.filter(t => has(t, from)), both = trips.find(t => has(t, to));
  if (both) throw new Error('Cả hai tên đều có trong chuyến ' + both.title + ', nên không gộp được.');
  call('renamePerson', {from, to});
  trips.forEach(t => editTrip(t.id, x => { x.members.find(m => !m.me && m.name === from).name = to; }));
  reload(); drawCrew();
}
