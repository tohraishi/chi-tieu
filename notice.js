// Khoản chi lấy từ thông báo của ví và ngân hàng: đọc nội dung, chờ người dùng xác nhận rồi mới vào sổ.
'use strict';
const AMOUNT = /((?<![\p{L}\d])[+\-−–]|)[ \t]*(?:(VND|VNĐ|₫)[ \t]*)?((?<![\p{L}\d])[+\-−–]|(?<=VND|VNĐ|₫)[+\-−–]|)[ \t]*(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?(?![\d.,]*\d)(?:[ \t]*(VND|VNĐ|đồng|đ|₫|k|nghìn)(?!\p{L}))?/giu;
// Số đứng ngay sau các chữ này là số dư hoặc phí, không phải số tiền giao dịch.
const NOT_SPENT = /(?<!\p{L})(số dư|so du|sodu|sd|sdc|balance|hạn mức|han muc|khả dụng|kha dung|phí|phi|fee)(?!\p{L})[^\d\n|]{0,30}$/iu;
const DETAIL = /(?<!\p{L})(?:nội dung(?: giao dịch| gd| ck| chuyển khoản)?|noi dung(?: giao dich| gd| ck| chuyen khoan)?|nd|lời nhắn|loi nhan|mô tả|mo ta)[ \t]*[:：][ \t]*"?([^|\n"]+)/iu;
// Tin không ghi "Nội dung:" mà ghi "GD:" hoặc "Diễn giải:"; sau đó phải là chữ, vì "GD: -50,000" là số tiền.
const DETAIL2 = /(?<!\p{L})(?<!loại |loai )(?:gd|giao dịch|giao dich|diễn giải|dien giai|lý do|ly do)[ \t]*[:：][ \t]*"?(?=\p{L})([^|\n"]+)/iu;
// So trên chữ không dấu. FAILED: giao dịch không thành công. ADVERT: quảng cáo, lời nhắc đóng tiền, yêu cầu chuyển tiền; chỉ xét khi không thấy câu nào nói là đã trả.
const FAILED = /\b(khong thanh cong|that bai|bi tu choi|khong du so du|khong thuc hien duoc|da bi huy|da huy giao dich)\b/;
const ADVERT = /\b(voucher|uu dai|khuyen mai|giam (den|toi|ngay|gia)|sale|vay (nhanh|den|tieu dung)|lai suat|dang ky ngay|trung thuong|qua tang|nhan ngay|hoan (tien )?(den|toi)|(sap|da|qua) (den )?han|den han|han thanh toan|thanh toan ngay|yeu cau (ban )?(chuyen|thanh toan))\b/;
// Tiền chuyển qua lại giữa ngân hàng và ví của chính mình, không phải tiêu.
const TOPUP = /\bnap (tien )?([\d.,]+ ?\S* )?(vao |cho )?(tai khoan )?(vi|momo|zalopay|shopeepay)\b|\brut [^\n]{0,30}\b(tu|khoi) vi\b|\bcash ?in\b/;
const WALLET = /momo|zalo ?pay|shopee|vnpay|viettel ?money|vnpt ?money|ví/i;
const BANKS = /momo|zalo ?pay|shopee ?pay|vnpay|viettel ?money|vnpt ?money|bank|vcb|digi|bidv|ipay|acb|vib|ocb|shb|scb|msb|cake|timo|tnex|liobank|techcom|sacom|mb ?bank|tin nhắn|messages/i;
// Từ hay gặp để đoán mục chi, so trên chữ không dấu.
const HINTS = {
  'Ăn uống': 'highlands|phuc long|starbucks|coffee|cafe|ca phe|tra sua|kfc|lotteria|jollibee|pizza|katinat|phe la|gong cha|mixue|banh mi|com|pho|bun|lau|an sang|an trua|an toi|shopeefood|grabfood|nha hang|quan an',
  'Đi lại': 'grab|be group|xanh sm|xang|petrolimex|gui xe|taxi|ve xe|vetc|epass|gojek|vexere|vietjet|vietnam airlines|ve may bay', 'Điện, nước, internet': 'evn|tien dien|dien luc|tien nuoc|cap nuoc|internet|fpt telecom|vnpt|viettel|wifi',
  'Trọ': 'tien nha|tien tro|tien phong|thue nha|thue phong', 'Mua sắm': 'shopee|lazada|tiki|tiktok shop|winmart|circle k|gs25|bach hoa xanh|coopmart|uniqlo|thegioididong', 'Giải trí': 'cgv|lotte cinema|netflix|spotify|steam|youtube\\w*|galaxy cinema',
  'Sức khỏe': 'nha thuoc|pharmacity|long chau|an khang|benh vien|phong kham|kham benh', 'Giáo dục': 'hoc phi|khoa hoc|nha sach|fahasa',
  'Làm đẹp': 'cat toc|spa|nail|hasaki|guardian|watsons'};

// Trả về {amount, kind, description}. kind: 'out' tiền ra, 'in' tiền vào, 'self' nạp hoặc rút ví, 'skip' không phải giao dịch đã xong, '' không chắc. Không có số tiền thì trả về null.
function readNotice(text) {
  text = text.normalize('NFC');
  const found = [];
  for (const m of text.matchAll(AMOUNT)) {
    const sign = m[1] || m[3], short = /^(k|nghìn)$/i.test(m[5] || '');
    // Có ngân hàng không ghi VND: chỉ nhận khi có dấu + hoặc - và số có phân nhóm, như -75,000.
    if (!m[2] && !m[5] && !(sign && /[.,]/.test(m[4]))) continue;
    const amount = m[4].replace(/[.,]/g, '') * (short ? 1000 : 1);
    if (amount > 0 && amount <= MAX_INPUT && !NOT_SPENT.test(text.slice(0, m.index))) found.push({amount, sign, end: m.index + m[0].length});
  }
  const hit = found.find(f => f.sign) || found[0];
  if (!hit) return null;
  let kind = hit.sign ? (hit.sign === '+' ? 'in' : 'out') : '';
  const label = text.match(DETAIL) || text.match(DETAIL2), t = plain(label ? text.replace(label[0], ' ') : text);
  if (!kind) {
    const at = re => { const i = t.search(re); return i < 0 ? Infinity : i; };
    const got = at(/\b(da|vua|ban) nhan\b|\bnhan (duoc|tien|thanh cong)|\bcong tien|\bhoan tien|\bghi co\b/), paid = at(/(?<!khi )\b(chuyen|thanh toan|nap|rut|mua|giao dich)\b[^\n]{0,60}thanh cong|\b(da|vua|bi) (chuyen|thanh toan|tru|rut|mua|nap|chi|giao dich|quet)\b|\bghi no\b/);
    kind = FAILED.test(t) ? 'skip' : got < paid ? 'in' : paid < Infinity ? 'out' : ADVERT.test(t) ? 'skip' : '';
  }
  if (kind === 'out' && TOPUP.test(plain(text))) kind = 'self';
  const ref = !label && text.match(/(?<!\p{L})Ref[ .:]+(\S[^|\n]*)/iu);
  const place = !label && !ref && text.match(/(?<!\p{L})(?:cho|đến|tới|tại|từ|tai|den|toi)[ \t]+(?!ví|tài khoản|tk)([^\n|,.]+?)(?=[ \t]*(?:[\n|,.]|$|thành công|không thành|đã(?!\p{L})|số tiền|\d{1,2}[/-]\d{1,2}|\d[\d.,]*[ \t]*(?:đ|vnd|₫)|lúc|ngày))/iu);
  // Không có nhãn nào: nội dung hay nằm trong ngoặc sau số tiền, hoặc một mình ở dòng cuối.
  const aside = !label && !ref && !place && text.slice(hit.end).match(/\(([^()\n]{5,})\)/), last = text.split('\n').slice(1).pop();
  const tail = hit.sign && last && /\p{L}{3}/u.test(last) && !/[:：]|\d[.,]\d{3}/.test(last) ? [0, last] : null;
  // "CT tu 0123 toi CA PHE MUOI": chỉ lấy tên nơi nhận.
  const raw = (label || ref || place || aside || tail || [0, ''])[1].replace(/^.*\bCT tu \S+.*? toi (?=\p{L})/iu, '').replace(/^\s*(CT DI|CK|TT)\s*[:\- ]\s*(?=\p{L})/iu, '');
  return {amount: hit.amount, sign: hit.sign, kind, description: raw.replace(/[\w.]*?\d{6,}(?:\.\d+)*\.?/g, ' ').replace(/(^|\s)FT\d\w*/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.,;:\-]+|[\s.,;:\-]+$/g, '').slice(0, 100)};
}

// Tên nơi bán, bỏ các mã có chữ số và chữ chung của ngân hàng, để "TIEM SACH 02" vẫn khớp với "TIEM SACH 01" đã ghi.
const BANK_WORDS = new Set('thanh toan chuyen khoan giao dich ck ct gd qr pos ref ft tai den tu ma so'.split(' '));
const merchant = remember(text => plain(text).split(/[^a-z0-9]+/).filter(w => w && !/\d/.test(w) && !BANK_WORDS.has(w)).join(' '));
function guessCategory(description, cats) {
  const q = plain(description);
  if (!q) return '';
  const same = S.expenses.find(e => plain(e.description) === q && cats.includes(e.category));
  if (same) return same.category;
  const shop = merchant(description), before = shop.length > 2 && S.expenses.find(e => merchant(e.description) === shop && cats.includes(e.category));
  if (before) return before.category;
  return Object.keys(HINTS).find(c => cats.includes(c) && new RegExp('(?<![.\\w]|thanh )(' + HINTS[c] + ')\\b').test(q)) || '';
}

let inbox = [], picked = new Map(), notify = {supported: false, reader: false, enabled: false, granted: false, on: 0}; // enabled: nút bật, tắt trong app; on: số app được đọc; supported: phần gốc tự báo được khi app đóng; reader: đọc được thông báo của app khác. picked: mục chi đã chọn cho từng thông báo
const IGNORED = new Set(['in', 'skip']);
const minutes = at => new Date(at.replace(' ', 'T')).getTime() / 6e4;
// Đọc lại các thông báo đang chờ. Tiền vào, quảng cáo và giao dịch không thành công thì bỏ qua.
function loadNotices() {
  const all = call('notices').map(n => ({...n, ...readNotice(n.text)})), income = all.filter(n => IGNORED.has(n.kind) || !n.amount).map(n => n.id);
  if (income.length) call('noticesDone', {ids: income, done: true});
  const cats = pickableCategories();
  inbox = all.filter(n => n.amount && !IGNORED.has(n.kind)).map(n => ({...n, date: n.at.slice(0, 10), category: picked.get(n.id) || guessCategory(n.description, cats), method: WALLET.test(n.app) ? 'Ví điện tử' : 'Chuyển khoản'}));
  inbox.sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id);
  // Trả bằng ví liên kết ngân hàng thì cả hai app cùng báo một khoản: giữ khoản từ ví vì có tên nơi nhận, nhắc ở khoản còn lại.
  const wallet = n => WALLET.test(n.app), extra = (n, o) => wallet(n) === wallet(o) ? n.id > o.id : wallet(o);
  inbox.forEach(n => {
    const twin = inbox.find(o => o !== n && o.amount === n.amount && (o.app !== n.app || o.text === n.text) && extra(n, o) && Math.abs(minutes(o.at) - minutes(n.at)) <= 10);
    const near = date => Math.abs(new Date(date) - new Date(n.date)) <= 5 * 864e5;
    // Tiền trọ, internet... vừa có thông báo trừ tiền vừa có trong Khoản cố định, và hai bên có thể lệch vài ngày.
    const fixed = dueFixeds().find(([f, date]) => f.amount === n.amount && near(date)), paid = S.expenses.find(e => grossOf(e) === n.amount && e.kind === KINDS[1] && near(e.date));
    n.twin = twin ? 'Có thể trùng với ' + (twin.app === n.app ? 'một thông báo khác của ' : '') + twin.app : fixed ? 'Có thể trùng với khoản cố định ' + fixed[0].title : paid ? 'Có thể trùng với ' + (paid.description || paid.category) + ' đã ghi' : S.expenses.some(e => e.amount === n.amount && e.date === n.date) ? 'Sổ đã có khoản cùng số tiền trong ngày' : '';
  });
}
const ready = n => n.kind === 'out' && n.category && !n.twin;

// Nút luôn nằm ở Sổ chi, hết khoản chờ thì đổi thành dấu tích.
const waitingCount = () => inbox.length + unspents().length + dueFixeds().length;
let lastWaiting = 0;
const inboxNote = () => {
  const waiting = lastWaiting = waitingCount();
  return h('button', {className: 'note inbox', onclick: openInbox}, h('span', {className: 'count' + (waiting ? '' : ' clear')}, waiting ? String(waiting) : svg('M5 12.500l4.500 4.500L19 7.500')),
    h('span', {}, h('b', {}, 'Khoản chờ ghi'), !waiting && h('small', {}, 'Đã hết')));
};

function finishNotices(ids, message) {
  call('noticesDone', {ids, done: true}); reload();
  toast(message, () => { call('noticesDone', {ids, done: false}); reload(); });
}
// Ghi vào sổ; hoàn tác thì xóa khoản vừa ghi và đưa thông báo về danh sách chờ.
// fixeds: các khoản cố định đến ngày ghi cùng lượt, mỗi phần tử là [khoản, ngày].
function recordNotices(list, fixeds = []) {
  const ids = list.map(n => n.id), made = list.map(n => call('saveExpense', {id: 0, amount: n.amount, category: n.category, description: n.description || n.app, date: n.date, method: n.method, kind: KINDS[0], note: '', photos: []}));
  fixeds.forEach(([f, date]) => { const id = saveFixedEntry(f, date); made.push(id); call('fixedDone', {id: f.id, month: date.slice(0, 7), spent: id}); });
  const all = [...list, ...fixeds.map(([f]) => f)];
  call('noticesDone', {ids, done: true}); reload();
  toast(all.length > 1 ? 'Đã ghi ' + all.length + ' khoản, tổng ' + money(sum(all)) + '.' : 'Đã ghi ' + money(list[0].amount) + '.' + overWarning(list[0].category, list[0].date), () => {
    made.forEach(id => call('deleteExpense', {id, drop: true})); call('noticesDone', {ids, done: false}); fixeds.forEach(([f]) => call('fixedDone', {id: f.id, month: f.done, spent: f.spent})); reload();
  });
}
// Thẻ trong Khoản chờ ghi: hàng trên là tên và số tiền, hàng dưới là ngày giờ và hai nút. pick: có thì bấm biểu tượng để đổi mục chi.
const WARN = 'M12 4L2.500 20h19zM12 10v4M12 17h.01';
const waitCard = ({mark, title, about, amount, guess, hints = [], pick, open, skip, go, goText = 'Ghi', goLabel}) => h('div', {className: 'notice'},
  pick ? h('button', {type: 'button', className: 'swap', ariaLabel: 'Đổi mục chi của ' + title, onclick: pick}, mark, svg('M7 10l5 5 5-5')) : mark,
  h('div', {className: 'told'}, h('button', {type: 'button', className: 'name', onclick: open}, h('span', {}, title), amount > 0 && h('span', {className: 'n'}, guess && h('small', {}, 'dự kiến '), money(amount))),
    h('div', {className: 'under'}, h('small', {onclick: open}, about), h('div', {}, h('button', {type: 'button', className: 'text', onclick: skip}, 'Bỏ qua'), h('button', {type: 'button', className: 'pill', ariaLabel: goLabel || goText + ' ' + title, onclick: go}, goText)))),
  ...hints.filter(Boolean).map(x => h('small', {className: 'hint'}, ...[x].flat())));
function drawInbox() {
  if (!$('inbox').open) return;
  if (!waitingCount()) return $('inbox').close();
  const cats = pickableCategories(), today = isoDate(new Date()), all = inbox.filter(ready), fixeds = dueFixeds().filter(([f, date]) => f.amount && !lookalike(f, date.slice(0, 7))), asks = [...dueFixeds().map(fixedCard), ...unspents().map(spendCard)];
  $('nList').replaceChildren(...asks, ...inbox.map(n => {
    const name = n.description || n.app, pick = () => openPicker('Mục chi', cats, new Set([n.category]), '', v => { picked.set(n.id, v); loadNotices(); drawInbox(); });
    return waitCard({mark: n.category ? icon(n.category) : h('span', {className: 'ico none', ariaHidden: 'true'}, '?'), title: name, about: n.app + ' · ' + n.at.slice(11) + (n.date === today ? '' : ', ' + shortDate(n.date)), amount: n.amount, pick,
      hints: [n.twin && [svg(WARN), n.twin], n.kind === 'self' && 'Có vẻ là nạp hoặc rút ví, không phải khoản chi. Đúng vậy thì bấm Bỏ qua.', !n.kind && 'Không chắc đây là khoản chi: ' + n.text.replace(/\s+/g, ' ').slice(0, 140)],
      open: () => openEntry(null, n), skip: () => finishNotices([n.id], 'Đã bỏ qua ' + money(n.amount) + '.'), go: () => n.category ? recordNotices([n]) : pick(), goText: n.category ? 'Ghi' : 'Chọn mục', goLabel: n.category ? '' : 'Chọn mục chi cho ' + name});
  }));
  // Khoản có thể trùng, thiếu mục chi hoặc chưa biết số thật thì phải xem từng khoản.
  const count = all.length + fixeds.length;
  $('nAll').textContent = count === inbox.length + asks.length ? 'Ghi cả ' + count + ' khoản' : 'Ghi ' + count + ' khoản';
  $('nAll').hidden = count < 2; $('nAll').onclick = () => recordNotices(all, fixeds);
}
function openInbox() {
  if (!waitingCount()) return toast('Không còn khoản nào chờ ghi.');
  $('inbox').showModal(); drawInbox();
}

// ----- Cài đặt: bật rồi mới chọn app được đọc và cấp quyền. Máy không đọc được thông báo thì dán nội dung vào -----
const noticeRow = () => row(notify.reader ? 'Đọc thông báo' : 'Dán thông báo', notify.reader ? 'Tự điền từ MoMo, ngân hàng' : 'Dán nội dung từ MoMo, ngân hàng để điền nhanh', notify.reader ? (!notify.enabled ? 'Tắt' : notify.granted && notify.on ? 'Bật' : 'Chưa xong') : null, openNotify);
function drawNotify() {
  const some = notify.on > 0;
  $('wOn').checked = notify.enabled; $('wSteps').hidden = !notify.enabled; $('wGrant').disabled = !some && !notify.granted;
  $('wStatus').textContent = !notify.enabled ? 'Đang tắt, app không đọc thông báo nào' : !some ? 'Còn thiếu: chọn app ở bước 1' : !notify.granted ? 'Còn thiếu: cấp quyền ở bước 2' : 'Đang đọc ' + notify.on + ' app bạn đã chọn';
  $('wGrant').textContent = notify.granted ? 'Đã cấp quyền, bấm để xem lại' : 'Mở cài đặt để cấp quyền';
}
function openNotify() {
  $('wSetup').hidden = !notify.reader; $('wPaste').hidden = notify.reader; $('wTitle').textContent = notify.reader ? 'Đọc thông báo' : 'Dán thông báo';
  if (notify.reader) {
    const apps = call('listApps').sort((a, b) => b.on - a.on || a.name.localeCompare(b.name, 'vi')), on = new Set(apps.filter(a => a.on).map(a => a.id)), first = a => a.on || BANKS.test(a.name);
    const line = a => { const c = h('input', {type: 'checkbox', checked: a.on, onchange: () => { c.checked ? on.add(a.id) : on.delete(a.id); notify = call('setNotifyApps', {ids: [...on]}); drawNotify(); render(); }}); return h('label', {className: 'check'}, c, h('span', {}, a.name)); };
    $('wApps').replaceChildren(...apps.filter(first).map(line)); $('wOthers').replaceChildren(...apps.filter(a => !first(a)).map(line)); $('wMore').open = !apps.some(first);
    drawNotify();
  }
  $('wText').value = ''; $('wRead').textContent = ''; $('wFill').disabled = true;
  let n = null;
  $('wText').oninput = () => {
    const text = $('wText').value.trim(); n = text ? readNotice(text) : null; $('wFill').disabled = !n || IGNORED.has(n.kind);
    $('wRead').textContent = !text ? '' : !n ? 'Không thấy số tiền trong nội dung này.' : (n.kind === 'in' ? 'Tiền vào ' : n.kind === 'skip' ? 'Số tiền ' : n.kind === 'self' ? 'Nạp hoặc rút ví ' : n.kind ? 'Tiền ra ' : 'Không rõ tiền ra hay vào, ') + fullMoney(n.amount) + (n.description ? ' · ' + n.description : '') + (n.kind === 'in' ? '. App bỏ qua vì không phải khoản chi.' : n.kind === 'skip' ? '. App bỏ qua vì đây là quảng cáo, lời nhắc hoặc giao dịch không thành công.' : '');
  };
  $('wFill').onclick = () => { $('notify').close(); openEntry(null, {...n, id: 0, app: '', category: guessCategory(n.description, pickableCategories()), method: METHODS[1], date: isoDate(new Date())}); };
  $('notify').showModal();
}
$('wOn').onchange = () => { notify = call('setNotifyOn', {on: $('wOn').checked}); drawNotify(); render(); };
$('wGrant').onclick = () => call('openNotify', {what: 'access'});
$('wInfo').onclick = () => call('openNotify', {what: 'app'});
// Phần gốc gọi khi app được mở lại: có thể vừa có thông báo mới hoặc vừa đổi quyền.
window.onNotices = () => {
  const before = JSON.stringify([inbox.map(n => n.id), notify]);
  notify = call('notifyStatus'); loadNotices();
  if (JSON.stringify([inbox.map(n => n.id), notify]) === before) return;
  render(); drawInbox(); if ($('notify').open && notify.reader) drawNotify();
};
