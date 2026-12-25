// Các hàm tính toán thuần, không đụng tới giao diện.
'use strict';
const GROUPS = ['Thiết yếu', 'Linh hoạt', 'Tiết kiệm & Đầu tư'];
const METHODS = ['Tiền mặt', 'Chuyển khoản', 'Thẻ tín dụng', 'Thẻ ghi nợ', 'Ví điện tử'];
const KINDS = ['Phát sinh', 'Cố định'];
const WEEKS = [[1, 7], [8, 14], [15, 21], [22, 28], [29, 31]];
const pad = n => String(n).padStart(2, '0');
const isoDate = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
// Đang ẩn số tiền thì mọi chỗ chỉ để xem đều hiện dấu chấm. fullMoney luôn hiện số thật: khi đang nhập, khi gửi lời nhắc, khi tạo lịch.
let veiled = false;
const DOTS = '••••', fullMoney = n => n.toLocaleString('vi-VN') + ' đ';
// Chữ trong thông báo và app Lịch: theo lựa chọn Ẩn số tiền trong Cài đặt, vì người khác có thể nhìn thấy màn hình.
const alertMoney = (before, n) => theme.veil === true || !n ? '' : before + fullMoney(n) + '. ';
// Lúc ẩn, số tiền nào cũng là bốn chấm như nhau, để không đoán được số lớn hay nhỏ.
// Chỉ trang Sổ chi ghi đủ (xem render). Các trang khác, hộp thoại và thông báo ghi gọn theo nghìn: 290.000 đ thành 290k. Số lẻ dưới nghìn vẫn ghi đủ kèm đ để không hiểu nhầm.
let kilo = true;
const inKilo = n => kilo && n % 1000 === 0, digits = n => String(Math.abs(Math.round(n))).length;
// Số tiền trong hộp thoại nhập liệu: không che vì ô nhập bên cạnh cũng hiện số.
const plainMoney = n => inKilo(n) ? (n / 1000).toLocaleString('vi-VN') + (n ? 'k' : '') : fullMoney(n);
const money = n => veiled ? DOTS : plainMoney(n);
// Số tiền lúc đầu của một khoản chi, trước khi được hoàn lại một phần.
const grossOf = e => e.amount + (e.refund || 0);
const sum = list => list.reduce((s, e) => s + e.amount, 0);

const UNITS = {'đồng': 1, 'nghìn đồng': 1e3, 'triệu đồng': 1e6};

// Đổi chữ người dùng gõ ra số đồng, theo đơn vị đang chọn. NaN nếu không hiểu được.
// Dấu chấm hoặc phẩy trước đúng 3 chữ số là dấu phân nhóm ("1.500" nghìn = 1.500.000 đ),
// trừ đơn vị triệu: "1.500" triệu hiểu là 1,5 triệu, vì ít ai nhập tiền tỷ.
// Mỗi lần nhập tối đa tới chục tỷ, giao diện được cân theo mức này.
const MAX_INPUT = 99999999999;
// Mức tối đa chọn trong Cài đặt: [mã lưu trong máy, số lớn nhất nhập được].
const CAPS = {'Trăm triệu': ['million', 999999999], 'Tỷ': ['billion', 9999999999], 'Chục tỷ': ['', MAX_INPUT]};
const capName = () => Object.keys(CAPS).find(k => CAPS[k][0] === theme.cap) || 'Chục tỷ', inputCap = () => CAPS[capName()][1], tooBig = max => 'Tối đa ' + fullMoney(max) + '.';
function parseAmount(s, unit) {
  s = s.replace(/\s/g, '');
  const grouped = unit === 1e6 ? /^\d{1,3}([.,]\d{3}){2,}$/ : /^\d{1,3}([.,]\d{3})+$/;
  let v = NaN;
  if (/^\d+$/.test(s)) v = +s;
  else if (grouped.test(s)) v = +s.replace(/[.,]/g, '');
  else if (unit > 1 && /^\d+[.,]\d+$/.test(s) && s.split(/[.,]/)[1].length <= Math.log10(unit)) v = +s.replace(',', '.');
  return Math.round(v * unit);
}
const formatAmount = (n, unit) => (n / unit).toLocaleString('vi-VN', {maximumFractionDigits: 6, useGrouping: n % unit === 0});
// Đơn vị để hiện lại số đã lưu: nghìn đồng, trừ khi số lẻ tới mức gõ theo nghìn dễ bị hiểu nhầm.
const unitFor = values => values.every(n => n % 10 === 0) ? 'nghìn đồng' : 'đồng';

// Bộ lọc của Sổ chi. mode: day, month, year, range, all.
function inPeriod(date, f) {
  if (f.mode === 'day') return date === f.day;
  if (f.mode === 'month') return date.startsWith(f.month);
  if (f.mode === 'year') return date.startsWith(f.year + '-');
  return f.mode === 'all' || (!f.from || date >= f.from) && (!f.to || date <= f.to);
}
// Khoảng ngày from..to có chạm vào thời gian đang lọc không. Dùng cho hóa đơn (một ngày) và chuyến đi (nhiều ngày).
function during(from, to, f) {
  const [lo, hi] = {day: [f.day, f.day], month: [f.month + '-01', f.month + '-31'], year: [f.year + '-01-01', f.year + '-12-31'], range: [f.from || '', f.to || '9999'], all: ['', '9999']}[f.mode];
  return from <= hi && to >= lo;
}
const matches = (e, f) => inPeriod(e.date, f) && (!f.cats.size || f.cats.has(e.category)) && (f.min == null || e.amount >= f.min) && (f.max == null || e.amount <= f.max);

// Kỳ của ngân sách một mục chi. times: số kỳ trong một năm.
const PERIODS = {month: {name: 'Mỗi tháng', per: 'tháng', times: 12}, quarter: {name: 'Mỗi quý', per: 'quý', times: 4}, year: {name: 'Cả năm', per: 'năm', times: 1}};
// Ngân sách tính cho một số tháng; kỳ quý và năm được chia đều.
const budgetFor = (c, months) => Math.round(c.budget * PERIODS[c.period].times * months / 12);
// Mức cũ của ngân sách và thu nhập: past = [{until: tháng cuối còn áp dụng, ...}], cũ trước. Tháng sau until cuối cùng thì theo mức hiện tại.
const valueAt = (now, past, m) => (past || []).find(p => m <= p.until) || now;
// Ngân sách của một mục trong tháng ('2026-10') hoặc cả năm ('2026'), theo đúng mức của từng tháng. Mục đang ẩn chỉ còn tính các tháng cũ.
function budgetIn(c, when) {
  const uses = new Map();
  (when.length > 4 ? [when] : Array.from({length: 12}, (_, i) => when + '-' + pad(i + 1))).forEach(m => { const v = valueAt(c, c.past, m); uses.set(v, (uses.get(v) || 0) + 1); });
  return [...uses].reduce((s, [v, months]) => s + (v.hidden ? 0 : budgetFor(v, months)), 0);
}
// Danh sách mức cũ sau khi đổi old thành next. until: tháng trước. Đặt lần đầu thì tính cho mọi tháng; đổi nhiều lần trong một tháng thì chỉ giữ mức của các tháng trước.
function keepPast(past = [], old, next, until) {
  const keys = Object.keys(next), last = past[past.length - 1];
  if (keys.every(k => old[k] === next[k]) || (last ? last.until >= until : !(old.budget || old.income))) return past;
  return [...past, {until, ...Object.fromEntries(keys.map(k => [k, old[k]]))}];
}
const addMonths = (m, n) => isoDate(new Date(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).slice(0, 7);
// Kỳ chứa tháng m ('2026-10'): tên và cách nhận ra ngày trong kỳ.
function periodOf(c, m) {
  const y = m.slice(0, 4), q = Math.ceil(m.slice(5) / 3);
  if (c.period === 'year') return {name: 'năm ' + y, has: d => d.startsWith(y + '-')};
  if (c.period === 'quarter') return {name: 'quý ' + q + '.' + y, has: d => d.startsWith(y + '-') && Math.ceil(d.slice(5, 7) / 3) === q};
  return {name: 'tháng ' + m.slice(5), has: d => d.startsWith(m)};
}
// saving: nhóm để dành, dùng đủ ngân sách là đạt mục tiêu chứ không phải sắp hết tiền. Vượt mức thì nhóm nào cũng cảnh báo.
function status(spent, budget, saving = false) {
  if (!budget) return {text: spent ? 'Chưa đặt ngân sách' : '', cls: ''};
  const left = budget - spent;
  if (left < 0) return {text: 'Vượt ' + money(-left), cls: 'bad'};
  if (saving) return left ? {text: 'Còn ' + money(left), cls: ''} : {text: 'Đã đạt mục tiêu', cls: 'done'};
  if (!left) return {text: 'Đã dùng hết', cls: 'warn'};
  return spent / budget >= .8 ? {text: 'Sắp hết, còn ' + money(left), cls: 'warn'} : {text: 'Còn ' + money(left), cls: ''};
}

function groupBy(list, key) {
  const m = new Map();
  list.forEach(e => { const k = key(e); m.has(k) ? m.get(k).push(e) : m.set(k, [e]); });
  return m;
}
// Nhớ kết quả đã tính cho từng chuỗi, vì cùng các mô tả đó được đọc lại mỗi lần tìm và mỗi lần vẽ. Nhiều quá thì bỏ hết, tính lại từ đầu.
const remember = make => { const seen = new Map(); return text => { let v = seen.get(text); if (v === undefined) { if (seen.size > 5000) seen.clear(); seen.set(text, v = make(text)); } return v; }; };
const lower = remember(text => text.trim().toLowerCase().normalize('NFC'));
const plain = remember(text => lower(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'));
// Các khoản đã ghi có mô tả khớp chữ đang gõ, tính từ đầu một từ. Gõ không dấu thì "pho" cũng ra "Phở"; gõ có dấu thì phải đúng dấu.
// Mô tả bắt đầu bằng chữ đang gõ lên trước, rồi tới khoản hay ghi, rồi tới khoản gần đây. expenses xếp mới trước.
function pastEntries(text, expenses, limit = 4) {
  const read = lower(text) === plain(text) ? plain : lower, q = read(text);
  if (!q) return [];
  const same = groupBy(expenses.filter(e => (' ' + read(e.description)).includes(' ' + q)), e => [lower(e.description), e.category, e.amount].join('\u0001'));
  const later = list => read(list[0].description).startsWith(q) ? 0 : 1;
  return [...same.values()].sort((a, b) => later(a) - later(b) || b.length - a.length).slice(0, limit).map(list => list[0]);
}
// Tìm khoản chi: khớp từ đầu một từ trong mô tả hoặc ghi chú, có dấu hay không dấu như trên. Tên mục chi phải gõ đủ mới tính,
// để gõ "s" không ra mọi khoản của mục Sức khỏe.
function finder(text) {
  const read = lower(text) === plain(text) ? plain : lower, words = s => ' ' + read(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), q = words(text);
  return (texts, category) => q === ' ' || texts.some(t => words(t).includes(q)) || words(category) === q;
}
const findExpenses = (text, expenses) => { const hit = finder(text); return expenses.filter(e => hit([e.description, e.note], e.category)); };
const rowKey = e => [e.date, e.amount, e.category, e.description].join('\u0001');

// Bỏ những dòng đã có trong sổ, để nhập lại cùng một file không bị nhân đôi.
function newRows(rows, existing) {
  const have = new Map();
  existing.forEach(e => have.set(rowKey(e), (have.get(rowKey(e)) || 0) + 1));
  return rows.filter(r => { const k = rowKey(r), n = have.get(k) || 0; if (n) have.set(k, n - 1); return !n; });
}

// Chia hóa đơn. parts: [{amount: số đã ấn định hoặc null để chia đều, me: có phải mình không}].
// Phần chia đều làm tròn xuống nghìn đồng; phần lẻ dồn cho mình, nếu mình không chia đều thì dồn cho người cuối.
function splitBill(total, parts) {
  const auto = parts.filter(p => p.amount == null), rest = total - parts.reduce((s, p) => s + (p.amount || 0), 0);
  if (rest < 0) return {error: 'Các phần đang cộng lại nhiều hơn hóa đơn ' + plainMoney(-rest) + '.'};
  if (!auto.length) return rest ? {error: 'Còn ' + plainMoney(rest) + ' chưa chia cho ai.'} : {amounts: parts.map(p => p.amount)};
  const raw = rest / auto.length, each = raw >= 1000 ? Math.floor(raw / 1000) * 1000 : Math.floor(raw);
  if (!each) return {error: 'Không còn tiền để chia cho những người chưa nhập số.'};
  const last = auto.find(p => p.me) || auto[auto.length - 1];
  return {amounts: parts.map(p => p.amount != null ? p.amount : p === last ? rest - each * (auto.length - 1) : each)};
}
