// Ba cách xem Sổ chi: danh sách, lịch, biểu đồ. Cả ba dùng chung kỳ đang xem, ô tìm kiếm và bộ lọc.
'use strict';
const LOOKS = {list: ['Danh sách', 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01'], calendar: ['Lịch', CALENDAR], chart: ['Biểu đồ', 'M5 20v-8M12 20V4M19 20v-5']};
const look = () => LOOKS[theme.look] ? theme.look : 'list';
// Ngày đang bấm trong lịch hoặc biểu đồ.
let openDay = '';
// Nút nhỏ cạnh Lọc, hình trên nút là cách đang xem.
function lookButton() {
  const [name, path] = LOOKS[look()], b = h('button', {type: 'button', className: 'look', value: look(), ariaLabel: 'Cách xem: ' + name}, svg(path));
  b.setAttribute('aria-haspopup', 'listbox');
  b.onclick = () => openMenu(b, 'Cách xem', Object.entries(LOOKS).map(([id, [label]]) => [id, label]), id => { showTheme(call('setTheme', {look: id})); render(); });
  return b;
}

const shortMoney = n => veiled ? DOTS : n >= 1e9 ? (n / 1e9).toLocaleString('vi-VN', {maximumFractionDigits: n < 1e10 ? 1 : 0}) + 'tỷ' : n < 1e6 ? Math.round(n / 1000).toLocaleString('vi-VN') + 'k' : (n / 1e6).toLocaleString('vi-VN', {maximumFractionDigits: n < 1e7 ? 1 : 0}) + 'tr';
const longDay = d => WEEKDAYS[new Date(d + 'T00:00:00').getDay()] + ', ' + fullDate(d);
const daysOf = m => Array.from({length: new Date(+m.slice(0, 4), +m.slice(5), 0).getDate()}, (_, i) => m + '-' + pad(i + 1));
// Ngày mở sẵn: ngày vừa bấm, nếu không có thì hôm nay hoặc ngày chi gần nhất.
const dayToOpen = byDay => byDay.has(openDay) ? openDay : byDay.has(addDays(0)) ? addDays(0) : [...byDay.keys()].sort().pop();

// Lịch: mỗi tháng có khoản chi là một bảng, ô càng đậm là chi càng nhiều. Khoản chi của ngày đang bấm hiện ngay dưới tháng đó.
function calendarLook(items) {
  const byDay = groupBy(items, e => e.date), day = dayToOpen(byDay), totals = new Map([...byDay].map(([d, l]) => [d, sum(l)])), top = Math.max(...totals.values());
  const months = [...new Set(items.map(e => e.date.slice(0, 7)))].sort().reverse();
  return months.flatMap(m => [
    F.mode !== 'month' && h('h3', {}, monthName(m)),
    h('div', {className: 'sheet'}, h('div', {className: 'week', ariaHidden: 'true'}, ...['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(t => h('span', {}, t))),
    h('div', {className: 'heat'}, ...daysOf(m).map((d, i) => {
      const n = totals.get(d) || 0;
      const b = h('button', {className: d === addDays(0) ? 'today' : '', disabled: !n, ariaPressed: String(d === day), ariaLabel: longDay(d) + ': ' + (n ? money(n) : 'không có khoản chi'), onclick: () => { openDay = d; render(); }},
        h('span', {}, i + 1), n > 0 && h('small', {}, shortMoney(n)));
      if (n) b.style.setProperty('--part', n / top);
      if (!i) b.style.gridColumnStart = (new Date(d + 'T00:00:00').getDay() + 6) % 7 + 1;
      return b;
    }))),
    ...(day.startsWith(m) ? expenseList(byDay.get(day)) : [])]).filter(Boolean);
}

// Một dòng có biểu tượng, thanh dài theo part (0 đến 1) và phần trăm. Không có onclick thì chỉ để xem; more: dòng chữ nhỏ bên dưới.
const percentText = p => (p < 1 ? '<1' : Math.round(p)) + '%';
const rankRow = (mark, name, amount, color, part, percent, onclick, more) => h(onclick ? 'button' : 'div', {className: 'rank', ...(onclick && {onclick})}, mark,
  h('span', {}, h('span', {className: 'r'}, h('span', {}, name), h('b', {className: 'n'}, money(amount))),
    percent != null && h('span', {className: 'r'}, h('i', {}, h('i', {style: 'width:' + part * 100 + '%;background:' + color})), h('small', {}, percentText(percent))),
    more && h('small', {className: 'more'}, more)));

// Biểu đồ: chi theo thời gian, rồi các mục chi xếp từ nhiều tới ít.
function chartLook(items) {
  const ids = new Set(items.map(e => e.id)), only = (title, has) => showDetail(title, e => ids.has(e.id) && has(e)), out = [];
  let picked = ''; // ngày đang chọn trên biểu đồ: phần Theo mục chi chỉ tính ngày đó
  const months = [...new Set(items.map(e => e.date.slice(0, 7)))].sort();
  if (F.mode === 'month' || months.length === 1 && F.mode === 'range') {
    const byDay = groupBy(items, e => e.date), days = daysOf(months[0]), of = d => sum(byDay.get(d) || []), top = Math.max(...days.map(of));
    if (byDay.has(openDay)) picked = openDay;
    out.push(heading('Theo ngày', 'Cao nhất ' + money(top)),
      h('div', {className: 'daily' + (picked ? ' one' : '')}, ...days.map((d, i) => h('button', {className: d === picked ? 'now' : '', disabled: !of(d), ariaPressed: String(d === picked), ariaLabel: longDay(d) + ': ' + money(of(d)), onclick: () => { openDay = d === picked ? '' : d; render(); }},
        of(d) > 0 && h('i', {style: '--part:' + of(d) / top}), h('small', {}, i % 5 ? '' : i + 1)))),
      picked ? h('button', {className: 'line said', onclick: () => only(longDay(picked), e => e.date === picked)}, h('span', {}, longDay(picked)), h('b', {className: 'n'}, money(of(picked))), arrow(1))
        : h('p', {className: 'said tip'}, 'Bấm vào một cột để xem riêng ngày đó'));
  } else if (F.mode !== 'day') {
    // Trong một năm thì mỗi cột là một tháng, dài hơn thì mỗi cột là một năm.
    const one = months[0].slice(0, 4) === months[months.length - 1].slice(0, 4), y = months[0].slice(0, 4), keys = [];
    if (one) for (let i = 1; i <= 12; i++) keys.push(y + '-' + pad(i)); else for (let i = +y; i <= +months[months.length - 1].slice(0, 4); i++) keys.push(String(i));
    const bars = keys.map(k => {
      const has = e => e.date.startsWith(k + '-'), name = one ? monthName(k) : 'Năm ' + k;
      return {now: addDays(0).startsWith(k), label: one ? 'T' + +k.slice(5) : k, name, value: sum(items.filter(has)), onclick: () => only(name, has)};
    });
    out.push(heading(one ? 'Theo tháng' : 'Theo năm', chartUnit(bars)[1]), columns(bars));
  }
  const part = picked ? items.filter(e => e.date === picked) : items, total = sum(part);
  const cats = [...groupBy(part, e => e.category)].map(([name, l]) => [name, sum(l)]).sort((a, b) => b[1] - a[1]), when = picked ? fullDate(picked) : F.mode === 'month' ? monthName(month) : periodName(F);
  out.push(heading('Theo mục chi', picked ? '% ngày ' + shortDate(picked) : '% tổng chi', picked && h('button', {className: 'text', onclick: () => { openDay = ''; render(); }}, F.mode === 'month' ? 'Xem cả tháng' : 'Xem tất cả')),
    h('div', {className: 'ranks'}, ...cats.map(([name, n]) => rankRow(icon(name), name, n, hue(name), n / cats[0][1], n / total * 100, () => only(name + ' · ' + when, e => e.category === name && (!picked || e.date === picked))))));
  return out;
}
