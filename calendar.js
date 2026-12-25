// Bảng chọn ngày: mỗi lần hiện một tháng, mở ra ở tháng của ngày đang chọn.
'use strict';
const CALENDAR = 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5';
const addDays = n => { const d = new Date(); return isoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
// Ngày trong một câu: chỉ ghi năm khi khác năm nay.
const dayText = d => d.slice(0, 4) === addDays(0).slice(0, 4) ? shortDate(d) : fullDate(d);
function dayName(date) {
  const year = date.slice(0, 4) === addDays(0).slice(0, 4) ? '' : '.' + date.slice(0, 4), w = new Date(date + 'T00:00:00').getDay();
  return (date === addDays(0) ? 'Hôm nay, ' : date === addDays(-1) ? 'Hôm qua, ' : date === addDays(1) ? 'Ngày mai, ' : (w ? 'T' + (w + 1) : 'CN') + ', ') + shortDate(date) + year;
}

// Nút hiện ngày đang chọn; giá trị nằm ở button.value. empty: chữ khi chưa chọn, có thì được phép bỏ chọn.
// range: được xem trước và sau tháng này bao nhiêu tháng. quick: các nút chọn nhanh, [chữ, số ngày so với hôm nay].
const PAST = [['Hôm nay', 0], ['Hôm qua', -1], ['Hôm kia', -2]];
function dateField(button, value, changed = () => {}, empty = '', range = 3, quick = PAST) {
  const show = v => { button.value = v; button.ariaLabel = 'Ngày: ' + (v ? dayName(v) : empty); button.replaceChildren(svg(CALENDAR), h('span', {}, v ? dayName(v) : empty)); };
  button.onclick = () => openCalendar(button.value, !!empty, range, quick, v => { show(v); changed(v); button.dispatchEvent(new Event('input', {bubbles: true})); });
  show(value);
  return button;
}

function openCalendar(selected, clearable, range, quick, done) {
  // Tháng tính bằng năm * 12 + tháng. Khoản cũ hơn giới hạn vẫn mở đúng tháng của nó.
  const index = d => +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1, today = addDays(0), at = index(selected || today);
  const first = Math.min(index(today) - range, at), last = Math.max(index(today) + range, at);
  let month = at;
  const finish = v => { $('cal').close(); done(v); };
  const draw = () => {
    const y = Math.floor(month / 12), m = month % 12, days = new Date(y, m + 1, 0).getDate(), start = (new Date(y, m, 1).getDay() + 6) % 7;
    $('calTitle').textContent = 'Tháng ' + pad(m + 1) + '.' + y;
    $('calPrev').disabled = month <= first; $('calNext').disabled = month >= last;
    $('calBody').replaceChildren(...Array.from({length: days}, (_, n) => {
      const date = y + '-' + pad(m + 1) + '-' + pad(n + 1);
      const b = h('button', {type: 'button', className: date === today ? 'today' : date > today ? 'future' : '', ariaLabel: (n + 1) + ' tháng ' + (m + 1) + ' năm ' + y, ariaPressed: String(date === selected), onclick: () => finish(date)}, n + 1);
      b.dataset.date = date; if (!n) b.style.gridColumnStart = start + 1;
      return b;
    }));
  };
  const move = n => { month += n; draw(); };
  $('calPrev').replaceChildren(arrow(-1)); $('calNext').replaceChildren(arrow(1));
  $('calPrev').onclick = () => move(-1); $('calNext').onclick = () => move(1);
  $('calQuick').replaceChildren(...quick.map(([t, n]) => h('button', {type: 'button', ariaPressed: String(addDays(n) === selected), onclick: () => finish(addDays(n))}, t)));
  $('calClear').style.display = clearable && selected ? '' : 'none'; $('calClear').onclick = () => finish('');
  draw(); $('cal').showModal();
  $('calBody').querySelector('[data-date="' + (selected || today) + '"]').focus({preventScroll: true});
}
