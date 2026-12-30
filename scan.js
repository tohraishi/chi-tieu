// Đọc ảnh chụp lịch sử giao dịch của MoMo và ngân hàng ngay trên máy. Khoản đọc được vào Khoản chờ ghi, ảnh không được lưu hay gửi đi.
'use strict';
const TOTALS = /\b(tong(?! (cong )?(ty|cty)\b)|so du|han muc|thu nhap|da chi|con lai)\b/, TIME = /(?<!\d)([01]?\d|2[0-3])[:h]([0-5]\d)(?::[0-5]\d)?(?!\d)/;
const DATE = /(?<![\d.,])(\d{1,2})(?:\s?[\/.\-]\s?|\s*(?:tháng|thg|thang)\s*)(\d{1,2})(?:(?:\s?[\/.\-,]\s?|\s*,?\s*(?:năm)?\s*)(20\d{2}|\d{2}(?!\d|:)))?(?![\d.,]*\d)/giu;
const STATE = /^(giao dich )?(thanh cong|hoan (thanh|tat)|da (thanh toan|chuyen|nhan)|chi tiet|xem them|tat ca|tien ra|tien vao)$/;
// Màn hình chi tiết của một giao dịch: LABEL là các nhãn ở đầu dòng, SIDE là các dòng có số tiền phụ, SUMS là nhãn của tổng thu chi.
const RECEIPT = /\b(giao dich|chuyen (tien|khoan)|thanh toan|nap tien|nhan tien) thanh cong\b|\b(chi tiet|ma|thong tin) giao dich\b/;
const LABEL = /^\W*(thoi gian|ngay (?:giao dich|thuc hien)|ma (?:giao dich|gd)|trang thai|nguon tien|(?:tu |den )?tai khoan|(?:ten )?nguoi (?:nhan|gui|chuyen|thu huong)|ngan hang|noi dung|loi nhan|dich vu|cua hang|nha cung cap|so tien|phi|tong (?:tien|cong|thanh toan|so tien))\b/;
const SIDE = /\b(giam gia|khuyen mai|uu dai|voucher|chiet khau|hoan tien|tang|diem|tam tinh|gia goc|don gia|don tu|phi|han muc|du no)\b/, SUMS = /^\W*((tong )?((tien )?(ra|vao)|thu|chi( tieu)?)\b\W*)+$/;

// Gom chữ thành từng hàng ngang, mỗi hàng gồm các cụm cách xa nhau: tên bên trái, số tiền hoặc số dư bên phải.
// Chữ quá mờ (weak) chỉ dùng để biết vị trí; nội dung giữ riêng trong raw để so với lượt đọc sau.
const MONEY_WORD = /^[+\-−–—]?(?:VN[DĐ]|₫)?\d{1,3}(?:[.,]\d{3})+|^[+\-−–—]\d|^[+\-−–—]$/;
function scanRows(words) {
  const heights = words.map(w => w.y1 - w.y0).sort((a, b) => a - b), mid = heights[heights.length >> 1] || 1, rows = [];
  // Hình vẽ, biểu tượng hay bị đọc thành chữ rất cao hoặc rất thấp; dấu trừ đứng riêng thì thấp là đúng. Màn hình chi tiết thường in số tiền và trạng thái rất to.
  const title = w => w.y1 - w.y0 < mid * 6 && (/^[+\-−–]?\d{1,3}(?:[.,]\d{3})+(?:đ|₫|VN[DĐ])?$|^(?:đ|₫|VN[DĐ])$/i.test(w.text) || /^(giao|dich|thanh|cong|that|bai|khong|chua|huy|tu|choi|cho|xu|ly)$/.test(plain(w.text)));
  const fit = words.filter(w => (w.y1 - w.y0 < mid * 2.2 || title(w)) && (w.y1 - w.y0 > mid * .4 || /^[+\-−–—*]+$/.test(w.text)));
  for (const w of [...fit].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const c = (w.y0 + w.y1) / 2, r = rows.find(r => c > r.y0 && c < r.y1 && ((r.y0 + r.y1) / 2 > w.y0 && (r.y0 + r.y1) / 2 < w.y1 || w.y1 - w.y0 < mid * .4));
    if (r) { r.words.push(w); r.y0 = Math.min(r.y0, w.y0); r.y1 = Math.max(r.y1, w.y1); } else rows.push({y0: w.y0, y1: w.y1, words: [w]});
  }
  rows.sort((a, b) => a.y0 - b.y0).forEach(r => {
    r.words.sort((a, b) => a.x0 - b.x0); r.segs = [];
    for (const w of r.words) {
      const s = r.segs.at(-1), money = MONEY_WORD.test(w.text);
      if (s && w.x0 - s.x1 < mid * 1.1 && !(money && !s.money && w.x0 - s.x1 > mid * .5)) { s.words.push(w); s.x1 = Math.max(s.x1, w.x1); s.y0 = Math.min(s.y0, w.y0); s.y1 = Math.max(s.y1, w.y1); } else r.segs.push({...w, money, words: [w]});
    }
  });
  dropIcons(rows, mid);
  return rows.filter(r => r.segs.length).map(r => fillRow({y0: r.y0, y1: r.y1, segs: r.segs.map(({x0, x1, y0, y1, words}) => ({x0, x1, y0, y1, text: words.filter(w => !w.weak).map(w => w.text).join(' ').normalize('NFC'), raw: words.map(w => w.text).join(' ').normalize('NFC')}))}));
}
// Lề trái của cột tên là chỗ nhiều hàng cùng bắt đầu. Vài chữ lẻ nằm ngoài lề đó là biểu tượng, còn "Hôm nay", "25/12" thì giữ.
function dropIcons(rows, mid) {
  const few = s => (s.words.map(w => w.text).join('').match(/\p{L}/gu) || []).length < 4 && !/\d/.test(s.words[0].text), starts = rows.flatMap(r => { const s = r.segs.slice(0, 2).find(s => !few(s)); return s ? [s.x0] : []; }), near = x => starts.filter(y => Math.abs(x - y) < mid * .4).length;
  const left = starts.reduce((a, x) => near(x) > near(a) || near(x) === near(a) && x < a ? x : a, starts[0]);
  if (!starts.length || near(left) < 2) return;
  for (const r of rows) r.segs = r.segs.flatMap(s => {
    const out = s.words.filter(w => w.x1 < left - mid * .2), rest = s.words.filter(w => !out.includes(w)), text = out.map(w => w.text).join(' ');
    if (!out.length || (text.match(/\p{L}/gu) || []).length > 3 || /\d[\/.:-]\d/.test(text) || out.some(w => MONEY_WORD.test(w.text)) || rest.length && Math.abs(rest[0].x0 - left) > mid * .6) return [s];
    return rest.length ? [{...s, words: rest, x0: rest[0].x0, y0: Math.min(...rest.map(w => w.y0)), y1: Math.max(...rest.map(w => w.y1))}] : [];
  });
  rows.left = left;
}
const fillRow = r => { r.segs.forEach(s => { s.text = fixMoney(s.text); }); r.text = r.segs.map(s => s.text).filter(Boolean).join(' '); return r; };
// "MBVCB.<mã>" chỉ có mã, nhưng vẫn là dòng đầu của tên trong lịch sử Vietcombank.
const nameSegs = r => r.segs.filter(s => scanName(s.text) || /^\W*MBVCB\b/i.test(s.text));

// Chữ đ sau số tiền hay bị đọc thành d hoặc một chữ số; dấu trừ bị đọc thành gạch dài. "-₫266.000" hay bị đọc thành "-4266.000" (ODD), số 1 đầu dãy thành chữ I.
const ODD = /([+\-]\s?)[đ₫]?\d(?=\d{3}(?:[.,]\d{3})+(?!\d))/g;
const fixMoney = t => t.replace(/(^|\s)[—–~_−]\s*(?=\d|VND|₫|đ\S)/g, '$1-').replace(/(?<=^|[\s+\-đ₫])[Il|](?=[.,]\d{3}(?!\d))/g, '1').replace(ODD, '$1').replace(/(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+)(?:(?:\s?(?:[đdₔ₫]{1,2}|V?N[DĐ])(?!\p{L}))+|\d(?![\d.,]))?(?![.,]?\d)/giu, (all, n) => n + 'đ').replace(/([+\-]\d{1,3})\s?[đdₔ₫]{1,2}(?!\p{L})/giu, '$1đ');

const noMoney = text => text.replace(AMOUNT, all => /\d/.test(all) && amountsIn(all).length ? ' ' : all);
// Ngày trong một hàng. Khoảng "từ ngày đến ngày", số tiền "15.500đ" và chữ "24/7" không phải ngày giao dịch.
function scanDate(text, today) {
  const p = plain(text), found = [...noMoney(text).replace(new RegExp(TIME, 'g'), ' | ').replace(/(?<!\d)24\s?\/\s?7(?!\s?[\/\d])/g, ' ').matchAll(DATE)].filter(m => +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12);
  if (found.length > 1) return '';
  if (found.length) {
    const [, d, m, y] = found[0], at = year => year + '-' + m.padStart(2, '0') + '-' + d.padStart(2, '0'), now = +today.slice(0, 4);
    const date = y ? at(y.length === 2 ? '20' + y : y) : at(now) > today ? at(now - 1) : at(now);
    // Không ghi năm mà cách gần một năm ("26/12" đọc vào ngày 25/12) thì chắc là đọc sai.
    return date > today || isoDate(new Date(date + 'T12:00')) !== date || !y && daysApart(date, today) > 300 ? '' : date;
  }
  const back = /\bhom nay\b/.test(p) ? 0 : /\bhom qua\b/.test(p) ? 1 : -1;
  if (back < 0) return '';
  const d = new Date(today + 'T12:00'); d.setDate(d.getDate() - back); return isoDate(d);
}
const scanTime = text => { const m = text.match(TIME); return m ? m[1].padStart(2, '0') + ':' + m[2] : ''; };
const noDate = text => text.replace(new RegExp(TIME, 'g'), ' | ').replace(DATE, ' ').replace(/\|/g, ' ').replace(/(?<!\p{L})(hôm nay|hôm qua|thứ (hai|ba|tư|năm|sáu|bảy|[2-7])|chủ nhật)(?!\p{L})/giu, ' ');
// Nội dung của Vietcombank: "MBVCB.<mã>.<nội dung>.CT tu ...", "UHHT...DG:<nơi bán>" khi trả bằng thẻ, "Ecom.EW<mã>.ZALOPAY...CashIn" khi nạp ví. Không phải kiểu này thì trả về ''.
const EWALLET = /\becom\W*ew\w*/i;
function bankName(text) {
  const shop = text.match(/\bDG\s?[:;]\s?(\p{L}[^\n]*)$/iu);
  if (shop) return shop[1].replace(/[\s.…]+$/, '');
  if (EWALLET.test(text)) { const w = [['MoMo', /momo/i], ['ZaloPay', /zalo/i], ['ShopeePay', /shopee/i], ['VNPay', /vnpay/i], ['Viettel Money', /viettel/i]].find(([, re]) => re.test(text)); return (/cash ?out/i.test(text) ? 'Rút ví' : 'Nạp ví') + (w ? ' ' + w[0] : ''); }
  if (!/^\W*MBVCB/i.test(text) || /\btoi\s+\p{L}{2}/iu.test(text)) return '';
  const note = tidyNotice(text.replace(/^\W*MBVCB[\s.]*[\d\s.]*/i, '').replace(/\.?\s*CT\s*tu\b.*$/i, '')).split(' ').filter(w => !/\d/.test(w)).join(' ');
  return /\p{L}{3}/u.test(note) ? note : 'Chuyển khoản';
}
// Tên gọn để ghi vào sổ: bỏ "Thanh toán cho", "Chuyển đến" và tên ngân hàng trong ngoặc ở cuối.
function shortName(text) {
  let t = text.replace(/\s*\((?:[^()]*bank[^()]*|momo|zalopay|mb|acb|bidv|vib|tpb|ocb|shb|scb|msb|vcb|agribank|cake|timo)\)?\s*$/iu, '').trim();
  const bank = t !== text.trim();
  // So trên chữ không dấu, vì dấu hay bị đọc sai ("Chuyền đến").
  const cut = t.slice((plain(t).match(/^(?:thanh toan(?: qr)?(?: (?:cho|tai|den))?|chuyen(?: (?:tien|khoan))? (?:den|toi|cho))\s+/) || [''])[0].length);
  if (/\p{L}{2}/u.test(cut) && !/^(qr|thành công)$/iu.test(cut)) t = cut[0].toUpperCase() + cut.slice(1);
  // Tên chủ tài khoản ngân hàng luôn in hoa không dấu.
  if (bank && t === t.toUpperCase()) return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D');
  // Tên in hoa không dấu ("BUI THI THUY") hay bị đọc thêm dấu vào vài chữ: phần lớn không dấu thì bỏ hết dấu.
  return t.replace(/\p{Lu}{2,}(?:\s+\p{Lu}{2,}){2,}/gu, run => { const ws = run.split(/\s+/), marked = ws.filter(w => /[^A-Z]/.test(w)); return marked.length * 2 <= ws.length ? run.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D') : run; });
}
// Phần chữ còn lại của một hàng sau khi bỏ số tiền, ngày giờ, trạng thái và số dư.
function scanName(text) {
  const p = plain(text);
  if (/\bso du\b/.test(p)) return '';
  const t = tidyNotice(noDate(noMoney(text))).replace(/^[^\p{L}\d]+|[^\p{L}\d)]+$/gu, '');
  return /\p{L}{2}/u.test(t) && !STATE.test(plain(t)) ? t : '';
}
// name: tên khoản trong danh sách. Không có dấu thì chỉ tin động từ đứng đầu tên ("Chuyển tiền đến ..."), vì lời nhắn "chuyen tien an trua" có thể của người khác gửi mình.
const scanKind = (sign, text, name) => {
  const p = plain(text).replace(/\s+/g, ' '), verb = name === undefined ? p : (plain(name).match(/^\W*(?:nhan|hoan|thanh toan|chuyen|mua|nap|rut)\b.*/) || [''])[0];
  if (FAILED.test(p) || /\b((dang|cho) (xu ly|thanh toan|xac nhan)|da huy|bi (loi|huy)|tu choi|het han|(da|duoc) hoan tien)\b/.test(p)) return 'skip';
  const kind = sign ? (sign === '+' ? 'in' : 'out') : /\b(nhan (tien|duoc|chuyen khoan)|hoan tien)\b/.test(verb) ? 'in' : /\b(thanh toan|chuyen (tien|khoan|den)|mua|nap|rut)\b/.test(verb) ? 'out' : '';
  return kind === 'out' && (TOPUP.test(p) || EWALLET.test(p)) ? 'self' : kind;
};

// Hàng tổng cộng, số dư, hạn mức. Có dấu trừ mà chữ đó nằm giữa câu thì là tên khoản: "Tiền điện còn lại -450.000đ".
function isTotal(text) {
  const p = plain(text).replace(/^\W+/, ''), at = p.search(TOTALS);
  return at === 0 || at > 0 && (!amountsIn(text).some(a => a.sign) || /\btong (chi|thu|tien|so|cong)\b/.test(p));
}
const cashOf = text => { const list = amountsIn(text); return list.find(a => a.sign) || list[0]; };
// Số tiền của một khoản trong hàng này; hàng tổng cộng hoặc hàng "Phí: 1.100đ" thì không có.
const rowAmount = text => { const hit = isTotal(text) ? undefined : cashOf(text); return hit && hit.fee && !hit.sign && /^\W*phi( giao dich| dich vu| chuyen (tien|khoan))?\W*\d/.test(plain(text)) ? undefined : hit; };
// Hàng ghi ngày giao dịch: có một cụm chỉ gồm ngày, hoặc ngày đi liền với giờ. Ngày nằm trong câu ("tien nha den ngay 20/12") thì chưa chắc.
function isDated(rows, i, today) {
  const r = rows[i], up = i && nameSegs(rows[i - 1])[0], s = r.segs.find(s => scanDate(s.text, today));
  if (!r.day || !s) return false;
  // Phần xuống dòng của "... ngày 24/12/2026".
  if (!r.time && [1, 2].some(k => rows[i - k] && rows[i - k].segs[0] && /\bngay$/.test(plain(rows[i - k].segs[0].text)))) return false;
  if (!r.time && up && /^\W*ngay\b/.test(plain(s.text)) && Math.abs(up.x0 - s.x0) < s.y1 - s.y0 && r.y0 - rows[i - 1].y1 < (s.y1 - s.y0) * .6) return false;
  return !scanName(s.text.replace(/^\P{L}*(?:thời gian|ngày)(?: giao dịch| thanh toán| thực hiện)?/iu, '')) || /\d[\s•·|,\-–]{1,5}(?:lúc )?\d{1,2}[:h]\d\d|\d[:h]\d\d(?::\d\d)?[\s•·|,\-–]{1,5}(?:ngày )?\d{1,2}[\/.\-]\d/iu.test(s.text);
}

// Màn hình chi tiết của một giao dịch: nhãn bên trái, nội dung bên phải hoặc ở hàng dưới. Không phải màn hình đó thì trả về null.
function readReceipt(rows) {
  const all = rows.map(r => r.text).join('\n'), p = plain(all), cash = rows.filter(r => cashOf(r.text));
  if (!cash.length || !RECEIPT.test(p)) return null;
  const main = cash.filter(r => !SIDE.test(plain(r.text))), list = main.length ? main : cash, labels = rows.map(r => (plain(r.text).match(LABEL) || [])[1]).filter(Boolean);
  // Trong danh sách thì nhãn lặp lại ở từng khoản, và khoản nào cũng có thể ghi "Giao dịch thành công".
  const once = labels.filter(l => labels.filter(x => x === l).length === 1).length, equal = new Set(list.map(r => cashOf(r.text).amount)).size === 1;
  if (once < 2 && !(equal && (list.length === 1 || p.match(/\bthanh cong\b|$/g).length < 3))) return null;
  // Nhiều số khác nhau (giá gốc, tổng tiền): số đã trả là số có dấu hoặc số in to nhất, rồi tới dòng Tổng tiền.
  const high = r => { const s = r.segs.find(s => amountsIn(s.text).length); return s ? s.y1 - s.y0 : 0; }, most = Math.max(...list.map(high)), big = list.filter(r => high(r) > most * .8);
  const best = list.find(r => cashOf(r.text).sign) || big.length < list.length && big[0] || list.find(r => /^\W*tong\b/.test(plain(r.text))) || list[0], hit = cashOf(best.text);
  const value = names => {
    for (let i = 0; i < rows.length; i++) {
      const m = rows[i].text.match(new RegExp('^\\W{0,3}(?:' + names + ')(?!\\p{L})[ \\t:：]*(.*)$', 'iu'));
      const v = m && (scanName(m[1]) || !m[1].trim() && rows[i + 1] && !cashOf(rows[i + 1].text) && scanName(rows[i + 1].text));
      if (v) return v;
    }
    return '';
  };
  // Không có nhãn nào thì lấy hàng chữ gần số tiền nhất, trừ câu "Giao dịch thành công" và số tiền viết bằng chữ.
  const at = rows.indexOf(best), near = rows.map((r, i) => [Math.abs(i - at), r]).sort((a, b) => a[0] - b[0]).slice(0, 5).map(([, r]) => r).find(r => nameSegs(r).length && !r.day && !RECEIPT.test(plain(r.text)) && !LABEL.test(plain(r.text)) && !/\b(nghin|ngan|trieu)\b.*\bdong\b/.test(plain(r.text)));
  const day = rows.find(r => r.dated && r.time) || rows.find(r => r.dated && !/\b(han|hsd|ky)\b/.test(plain(r.text))), clock = day && day.time ? day : rows.slice(3).find(r => r.time);
  // Không có dấu thì xem câu báo và nhãn: có người nhận hoặc nguồn tiền là tiền ra.
  const way = /\b(chuyen (tien|khoan)|thanh toan) thanh cong\b/.test(p) ? '-' : /\bnhan tien thanh cong\b|\bnguoi (gui|chuyen)\b/.test(p) ? '+' : /\b(nguoi (nhan|thu huong)|nguon tien|cua hang)\b/.test(p) ? '-' : '';
  return {amount: hit.amount, kind: scanKind(hit.sign || way, all), date: day ? day.day : '', time: clock ? clock.time : '', text: all.slice(0, 600), unsure: !!best.unsure, open: !!(day && day.unsure),
    description: value('nội dung(?: chuyển tiền| giao dịch| chuyển khoản)?|lời nhắn|tin nhắn|diễn giải') || shortName(value('tên cửa hàng|cửa hàng|nhà cung cấp|tên người nhận|người nhận|người thụ hưởng|tên người thụ hưởng|dịch vụ|đến') || (near ? scanName(nameSegs(near)[0].text) : ''))};
}

// Trả về các giao dịch trong một ảnh, từ trên xuống: [{amount, kind, description, date, time, text, unsure, open}]. unsure: chưa chắc số tiền; open: chưa chắc ngày.
// Danh sách có thêm hidden: số khoản ở đầu ảnh mà tiêu đề ngày đã trôi khỏi màn hình; lost: số khoản thấy trong ảnh mà không đọc được số tiền.
function readShot(rows, today) {
  rows.forEach(r => { r.hit = rowAmount(r.text); r.day = scanDate(r.text, today); r.time = scanTime(r.text); });
  rows.forEach((r, i) => { r.dated = isDated(rows, i, today); });
  const one = readReceipt(rows);
  if (one) return [one];
  const found = () => rows.map((r, i) => r.hit ? i : -1).filter(i => i >= 0), bare = i => !nameSegs(rows[i]).length;
  // Tổng thu chi ở đầu ảnh, hoặc tổng của ngày nằm cạnh tiêu đề ngày: chỉ là vài hàng xen giữa các khoản.
  const list = found(), sums = list.filter(i => bare(i) && (rows[i].day && !rows[i].time || SUMS.test(plain(noMoney(rows[i].text))) || i && SUMS.test(plain(rows[i - 1].text)) || !rows[i].hit.sign && amountsIn(rows[i].text).length > 1));
  if (sums.length * 2 <= list.length) sums.forEach(i => { rows[i].hit = undefined; });
  const marks = found();
  if (!marks.length) return [];
  // Danh sách: hàng nào thuộc khoản nào thì cắt ở khoảng trống lớn nhất giữa hai số tiền.
  const gap = i => rows[i].y0 - rows[i - 1].y1, onlyDay = r => r.dated && !r.time && !r.hit && !nameSegs(r).length && !/\d/.test(noDate(noMoney(r.text)));
  const cuts = marks.slice(1).map((m, k) => { let at = m; for (let i = marks[k] + 1; i <= m; i++) if (gap(i) > gap(at) || i === marks[k] + 1) at = i; return at; });
  const high = rows[marks[0]].y1 - rows[marks[0]].y0;
  let top = marks[0], end = marks.at(-1) + 1;
  while (top > 0 && gap(top) < high && !isTotal(rows[top - 1].text) && marks[0] - top < 3) top--;
  while (end < rows.length && gap(end) < high * 1.3 && end - marks.at(-1) < 4 && nameSegs(rows[end]).length < 3) end++; // từ ba tên trở lên là thanh nút ở đáy màn hình
  const edges = [top, ...cuts, end], heads = rows.map((r, i) => onlyDay(r) ? i : -1).filter(i => i >= 0 && i < end);
  // Ngày đứng một mình ở trên số tiền là tiêu đề chung cho các khoản bên dưới; còn lại là ngày của riêng khoản đó.
  const shared = heads.length > 0 && (heads[0] < marks[0] || heads.length < marks.length - 1), minus = marks.some(i => rows[i].hit.sign === '-' ), plus = marks.some(i => rows[i].hit.sign === '+');
  // Tiêu đề lặp lại cùng một ngày nghĩa là khoản nào cũng có ngày riêng ở trên; khoản thiếu tiêu đề thì không được lấy ngày của khoản trước.
  const each = heads.some((h, i) => i && rows[h].day === rows[heads[i - 1]].day), spans = marks.map((_, k) => [edges[k], edges[k + 1]]);
  // Tiêu đề ngày là ranh giới giữa các khoản. Giữa hai tiêu đề có chữ mà không có số tiền nào là có khoản không đọc được số tiền.
  if (shared) marks.forEach((m, k) => heads.forEach(h => { if (h < m) spans[k][0] = Math.max(spans[k][0], h); else spans[k][1] = Math.min(spans[k][1], h); }));
  let lost = shared ? heads.filter((h, i) => i + 1 < heads.length && !marks.some(m => m > h && m < heads[i + 1]) && rows.slice(h + 1, heads[i + 1]).some(r => nameSegs(r).length)).length : 0;
  // Mỗi khoản chỉ có một hàng ngày giờ. Có hai hàng thì khoản kề bên không đọc được số tiền: chỉ giữ phần đi với số tiền này.
  const spots = spans.map(([from, to]) => rows.map((_, i) => i).filter(i => i >= from && i < to && (rows[i].time || rows[i].dated && !(shared && onlyDay(rows[i])))));
  const sides = spots.flatMap((s, k) => s.length === 1 ? [s[0] - marks[k]] : []).sort((a, b) => a - b), side = sides[sides.length >> 1] || 0;
  if (spots.filter(s => s.length > 1).length * 2 <= marks.length) spots.forEach((s, k) => {
    const m = marks[k], mine = s.length > 1 && s.reduce((a, b) => Math.abs(b - m - side) < Math.abs(a - m - side) ? b : a);
    if (s.length > 1) s.filter(i => i !== mine).forEach(i => {
      const [a, b] = i < Math.min(m, mine) ? [i + 1, Math.min(m, mine)] : [Math.max(m, mine) + 1, i]; let at = a;
      for (let j = a; j <= b; j++) if (gap(j) > gap(at)) at = j;
      if (i < m) spans[k][0] = Math.max(spans[k][0], at); else spans[k][1] = Math.min(spans[k][1], at);
      lost++;
    });
  });
  // Khoản nào cũng có giờ cùng hàng hoặc ở dưới số tiền, mà dưới khoản cuối còn một hàng giờ: khoản đó cũng không đọc được số tiền.
  if (side >= 0 && sides.length === marks.length) lost += rows.slice(end).filter(r => r.time).length;
  const blocks = spans.map(([from, to]) => rows.slice(from, to));
  const inText = block => block.find(r => r.day && !r.dated), always = blocks.length > 1 && blocks.every(inText);
  const items = fixDates(fullNames(marks.map((m, k) => {
    const block = blocks[k], head = shared ? rows[heads.filter(i => i < m && (!each || i > (k ? marks[k - 1] : -1))).pop()] : undefined, own = block.find(r => r.dated && r.time) || block.find(r => r.dated && !(shared && onlyDay(r)));
    // Khoản nào cũng có ngày nằm trong câu thì đó là cách ghi của app; chỉ một khoản có thì là ngày trong lời nhắn.
    const from = own || head || inText(block), thin = !!from && /(?<![\d.,:\/\-]\s?)[1-9]\s?[\/.\-]\s?\d{1,2}(?!\d)/.test(noMoney(from.text).replace(new RegExp(TIME, 'g'), ' | ')), text = block.filter(r => !(shared && onlyDay(r))).map(r => r.text).join('\n'), sign = rows[m].hit.sign, clock = block.find(r => r.time);
    // Tên là cụm chữ đầu tiên của khoản. Dòng dưới cùng lề và cùng độ đậm thì là phần xuống dòng của tên; dòng phụ thường nhạt màu hơn.
    const lines = block.map(r => nameSegs(r)[0]).filter(Boolean), names = lines.slice(0, 1);
    for (let i = 1; i < lines.length && i < 4; i++) { const a = lines[i - 1], b = lines[i]; if (Math.abs(a.x0 - b.x0) > (a.y1 - a.y0) * .7 || b.y0 - a.y1 > (a.y1 - a.y0) * 1.2 || Math.abs(a.ink - b.ink) > 25) break; names.push(b); }
    const full = names.map(s => s.text).join(' ');
    // Trạng thái "Thất bại" chỉ cần một trong hai lượt đọc thấy là đủ.
    let kind = scanKind(sign, text, full); if (scanKind(sign, block.flatMap(r => r.segs.map(s => s.raw || '')).join('\n'), full) === 'skip') kind = 'skip';
    // App chỉ ghi dấu + ở tiền vào thì số không có dấu là tiền ra.
    if (!kind && plus && !minus) kind = 'out';
    // Dưới tên còn một dòng chữ không đọc được: có thể là trạng thái "Thất bại".
    const blur = names.length > 0 && block.some(r => r.segs.some(s => !s.text && s.y0 > names[0].y1 && Math.abs(s.x0 - names[0].x0) < names[0].y1 - names[0].y0 && /\p{L}.*\p{L}.*\p{L}/u.test(s.raw || '')));
    return {amount: rows[m].hit.amount, kind, description: bankName(full) || shortName(scanName(full)), cut: /(?:\.{2,}|…)\W*$/.test(full), unsure: !!rows[m].unsure || blur, open: !!from && (!!from.unsure || !own && !head && !always), date: from ? from.day : '', time: clock ? clock.time : '', text, thin};
  })), today);
  return Object.assign(items, {hidden: shared && !each ? marks.filter(m => m < heads[0]).length : 0, lost});
}
// Tên bị app ngân hàng cắt cụt ("YOS...", "YOSTA..."): trong cùng ảnh thì lấy bản dài nhất.
function fullNames(list) {
  return list.map(x => !x.cut || x.description.length < 3 ? x : {...x, description: list.reduce((a, y) => y.description.length > a.length && plain(y.description).startsWith(plain(x.description)) ? y.description : a, x.description)});
}
// Lịch sử xếp từ mới tới cũ, nên khoản không thấy ngày thì suy ra từ khoản trên và dưới; ngày sai thứ tự thì báo xem lại.
function fixDates(list, today) {
  const known = list.filter(x => x.date), later = (x, i) => i && x.date > known[i - 1].date;
  if (!known.length) return list;
  // "8/12" có thể là "18/12" bị sót số đầu, khi 18/12 vẫn không trễ hơn khoản ở trên.
  known.forEach((x, i) => { if (x.thin && [10, 20].some(n => { const day = x.date.slice(0, 8) + (+x.date.slice(8) + n); return day <= (i ? known[i - 1].date : today) && isoDate(new Date(day + 'T12:00')) === day; })) x.open = true; });
  if (known.some((x, i) => later(x, i) && !(i > 1 && known[i - 2].date >= x.date || known[i + 1] && known[i + 1].date <= known[i - 1].date))) {
    // Xếp từ cũ tới mới thì để yên; lộn xộn thì báo xem lại những chỗ ngày tăng lên.
    if (known.some((x, i) => i && x.date < known[i - 1].date)) known.forEach((x, i) => { if (later(x, i)) x.open = known[i - 1].open = true; });
    return list;
  }
  list.forEach((x, i) => {
    const up = list.slice(0, i).reverse().find(y => y.date), down = list.slice(i + 1).find(y => y.date), high = up ? up.date : today, low = down ? down.date : '';
    // Ngày suy ra từ một ngày cũng chưa chắc thì vẫn chưa chắc.
    if (!x.date) { x.date = up ? up.date : low; x.open = high !== low || !!up && !!up.open; }
    else if (x.date > high || low && x.date < low && list.length > 2 && !(low > high)) x.open = true;
  });
  return list;
}

// ----- Ghép các ảnh chụp cuộn chồng lên nhau -----
// Chữ số còn lại của một khoản sau khi bỏ số tiền và ngày giờ, thường là mã giao dịch. Mã cắt cụt ở mép ảnh vẫn là một mã.
const refOf = text => noDate(noMoney(text)).replace(/\D/g, '');
const sameRef = (a, b) => !a || !b || sameShop(a, b) || Math.min(a.length, b.length) > 5 && (a.includes(b) || b.includes(a));
// Hai lần đọc có thể là của cùng một khoản không: cùng số tiền, ngày giờ không lệch, tên gần giống. Trạng thái "Thất bại" hay nửa sau của tên có thể nằm ngoài mép của một ảnh.
function sameItem(a, b) {
  const p = merchant(a.description), q = merchant(b.description);
  return a.amount === b.amount && (a.kind === b.kind || !a.kind || !b.kind || [a, b].some(x => x.kind === 'skip')) && (!a.date || !b.date || a.date === b.date || !!a.open || !!b.open)
    && (a.time && b.time ? a.time === b.time : !p || !q || p.startsWith(q) || q.startsWith(p) || edits(p, q) <= Math.max(p.length, q.length) * .3);
}
// Chỉ trùng một hai khoản thì phải chắc hơn: cùng ngày giờ, hoặc mã giao dịch không khác nhau.
const sameMinute = (a, b) => !!a.time && a.time === b.time && !!a.date && a.date === b.date, surelySame = (a, b) => sameMinute(a, b) || sameRef(refOf(a.text), refOf(b.text));
// Đoạn cuối của ảnh a trùng với đoạn đầu của ảnh b: {score, pairs: [[vị trí trong a, vị trí trong b]]}. So cả dãy, vì mỗi ảnh có thể đọc sót hoặc đọc sai một vài khoản.
function seamOf(a, b) {
  const miss = .6, same = a.map(x => b.map(y => sameItem(x, y) ? 1 : -miss)), f = [Array.from({length: b.length + 1}, (_, j) => -miss * j)];
  a.forEach((_, i) => { const row = [0]; b.forEach((_, j) => row.push(Math.max(f[i][j] + same[i][j], f[i][j + 1] - miss, row[j] - miss))); f.push(row); });
  const last = f[a.length], score = Math.max(...last), pairs = []; let i = a.length, j = last.indexOf(score);
  while (i && j) if (f[i][j] === f[i - 1][j - 1] + same[i - 1][j - 1]) pairs.unshift([--i, --j]); else if (f[i][j] === f[i - 1][j] - miss) i--; else j--;
  const alike = pairs.filter(([i, j]) => same[i][j] > 0);
  return score > 0 && (alike.length > 2 ? score > alike.length / 2 : alike.length > 0 && alike.every(([i, j]) => surelySame(a[i], b[j]))) ? {score, pairs} : {score: 0, pairs: []};
}
// Gộp hai lần đọc của một khoản vào a, lấy phần đọc chắc hơn. Hai lần đều chắc mà lệch nhau thì báo xem lại.
function mergeItem(a, b) {
  const doubt = x => !x.date || x.open;
  if (a.amount === b.amount) a.unsure = a.unsure && b.unsure;
  else if (a.unsure === b.unsure) a.unsure = true;
  else if (a.unsure) { a.amount = b.amount; a.unsure = false; }
  if (doubt(a) && b.date && (!a.date || !b.open)) { a.date = b.date; a.open = b.open; } else if (!doubt(a) && !doubt(b) && a.date !== b.date) a.open = true;
  if (a.kind !== b.kind) a.kind = [a, b].some(x => x.kind === 'skip') ? 'skip' : a.kind || b.kind;
  if (!a.description || a.cut && b.description.length > a.description.length) { a.description = b.description; a.cut = b.cut; }
  a.time = a.time || b.time; if (b.text.length > a.text.length) a.text = b.text;
}
// Trả về mọi khoản trong các ảnh, khoản nằm ở hai ảnh chỉ lấy một lần. Người dùng có thể chọn ảnh không theo thứ tự.
function joinShots(shots) {
  const join = (a, b) => { if (a === b) return; mergeItem(a, b); shots.forEach(s => s.forEach((x, k) => { if (x === b) s[k] = a; })); };
  shots.forEach((b, n) => shots.slice(0, n).forEach(a => {
    const down = seamOf(a, b), up = seamOf(b, a), pairs = down.score >= up.score ? down.pairs : up.pairs.map(([i, j]) => [j, i]);
    pairs.forEach(([i, j]) => join(a[i], b[j]));
    // Không ghép được cả đoạn thì vẫn nhận ra khoản cùng ngày giờ hoặc cùng mã giao dịch.
    a.forEach(x => b.forEach(y => { if (!a.includes(y) && !b.includes(x) && sameItem(x, y) && (sameMinute(x, y) || x.date === y.date && refOf(x.text).length > 5 && refOf(y.text) && sameRef(refOf(x.text), refOf(y.text)))) join(x, y); }));
  }));
  // Các khoản đầu ảnh cùng nằm dưới một tiêu đề đã trôi mất: biết ngày của một khoản là biết ngày của cả nhóm.
  shots.forEach(s => { const group = s.slice(0, s.hidden || 0), sure = group.find(x => x.date && !x.open); if (sure) group.forEach(x => { if (x.open || !x.date) { x.date = sure.date; x.open = false; } }); });
  return [...new Set(shots.flat())];
}

// ----- Khoản đã đọc, giữ trong máy để chờ ghi. Giữ cả khoản đã ghi hoặc bỏ qua, để ảnh chụp chồng lên nhau không bị tính hai lần -----
// Số của các khoản này là số âm, để không lẫn với khoản đọc từ thông báo.
// shops: tên đọc được -> [mục chi, tên đã ghi vào sổ (rỗng là giữ nguyên tên đọc được), id khoản chi gần nhất], để lần sau gặp lại nơi đó thì điền sẵn.
const scanned = {
  read: () => { try { const d = JSON.parse(call('scans') || '[]'); return Array.isArray(d) ? {list: d, shops: {}} : d; } catch { return {list: [], shops: {}}; } },
  all: () => scanned.read().list,
  save: (list, shops) => call('saveScans', {text: JSON.stringify({shops, list: [...list.filter(n => !n.done), ...list.filter(n => n.done).slice(-400).map(n => ({...n, text: n.text.slice(0, 200)}))].sort((a, b) => b.id - a.id)})}),
  put: list => scanned.save(list, scanned.read().shops),
  // Sửa tên hay mục chi trong Sổ chi: khoản đó là lần gần nhất ở nơi nào thì nhớ lại cho nơi đó. e: khoản trước khi sửa.
  // So cả tên, vì sau khi khôi phục dữ liệu thì các khoản chi mang số khác.
  relearn(e, category, title) {
    const {list, shops} = scanned.read(), keys = shopKeys(e.description), hits = Object.keys(shops).filter(k => shops[k][2] === e.id && (shops[k][1] ? shops[k][1] === e.description : keys.includes(k)));
    hits.forEach(k => { shops[k] = [category, title, e.id]; });
    if (hits.length) scanned.save(list, shops);
  },
  learn(items) {
    const {list, shops} = scanned.read();
    for (const [name, category, typed, id = 0] of items) { for (const key of shopKeys(name)) if (key.length > 2) { delete shops[key]; shops[key] = [category, plain(typed) === plain(name) ? '' : typed, id]; } }
    const keys = Object.keys(shops); keys.slice(0, -500).forEach(k => delete shops[k]);
    scanned.save(list, shops);
  },
  waiting: () => scanned.all().filter(n => !n.done).map(({done, ...n}) => n),
  mark(ids, done) { const set = new Set(ids); scanned.put(scanned.all().map(n => set.has(n.id) ? {...n, done} : n)); },
  // Trả về {added, known: số của các khoản đã đọc ở lần trước và đã xong}.
  // Cùng nơi, cùng ngày, cùng số tiền mà mã giao dịch khác nhau thì là hai khoản; đánh dấu alike để nhắc xem lại.
  add(items) {
    const list = scanned.all(), key = n => [n.at, n.amount, n.at.length > 10 ? '' : plain(n.description)].join('|'), known = [], had = new Map();
    let id = list.reduce((m, n) => Math.min(m, n.id), 0), added = 0;
    list.forEach(n => had.set(key(n), [...had.get(key(n)) || [], n]));
    for (const x of items) {
      const n = {app: x.app, at: (x.date || isoDate(new Date())) + (x.date && x.time ? ' ' + x.time : ''), text: x.text.slice(0, 600), amount: x.amount, kind: x.kind, description: x.description, unsure: x.unsure || !!x.open, cut: x.cut, undated: !x.date}, left = had.get(key(n)) || [];
      const old = left.find(o => n.at.length > 10 || sameRef(refOf(o.text), refOf(n.text)));
      if (old) { left.splice(left.indexOf(old), 1); if (old.done) known.push(old.id); } else { list.push({...n, id: --id, done: false, alike: left.length > 0}); added++; }
    }
    scanned.put(list); return {added, known};
  }
};

// ----- Nhận dạng chữ -----
// Đổi sang trắng đen, nền tối thì đảo màu: chữ tối trên nền sáng đọc đúng hơn.
// bold: chữ màu (số tiền đỏ, xanh) được làm đậm như chữ thường.
async function scanImage(file, bold) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode();
    const k = Math.min(1.6, 1200 / img.naturalWidth, Math.sqrt(9e6 / (img.naturalWidth * img.naturalHeight))), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(img, 0, 0, c.width, c.height);
    const p = g.getImageData(0, 0, c.width, c.height), d = p.data;
    let total = 0;
    for (let i = 0; i < d.length; i += 4) total += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
    const dark = total / (d.length / 4) < 110;
    for (let i = 0; i < d.length; i += 4) {
      const top = Math.max(d[i], d[i + 1], d[i + 2]), low = Math.min(d[i], d[i + 1], d[i + 2]), grey = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11, tint = bold ? Math.min(1, Math.max(0, (top - low - 40) / 60)) : 0;
      const v = grey + ((dark ? top : low) - grey) * tint;
      d[i] = d[i + 1] = d[i + 2] = dark ? 255 - v : v;
    }
    g.putImageData(p, 0, 0);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
// Bộ đọc chữ gồm 4 file trong thư mục ocr. Bản iPhone nạp thẳng từ trang web. Android và demo mở từ file nên trình duyệt không cho nạp thẳng: đọc nội dung trước rồi đưa vào.
const readerFile = window.readerFile || (async name => { const r = await fetch('https://chitieu.invalid/ocr/' + name); if (!r.ok) throw Error(name); return r.arrayBuffer(); });
// Bộ đọc hỏng giữa chừng thì im lặng chứ không báo lỗi. Quá lâu không thấy động tĩnh gì thì coi như hỏng, để màn hình không chờ mãi.
// Đếm từng giây app đang chạy chứ không so giờ, vì lúc sang app khác thì bộ đọc cũng dừng theo.
let quiet = 0;
const alive = (secs, job) => new Promise((ok, no) => {
  quiet = 0;
  const timer = setInterval(() => { if (++quiet > secs) { clearInterval(timer); no(Object.assign(Error('timeout'), {stuck: true})); } }, 1000), end = f => x => { clearInterval(timer); f(x); };
  job.then(end(ok), end(no));
});
const loadScript = src => new Promise((ok, no) => document.body.append(Object.assign(document.createElement('script'), {src, onload: ok, onerror: no})));
async function startReader(progress) {
  const web = location.protocol !== 'file:', at = f => new URL('ocr/' + f, location.href).href, links = [];
  const link = parts => { const url = URL.createObjectURL(new Blob(parts, {type: 'text/javascript'})); links.push(url); return url; };
  try {
    if (!window.Tesseract) await loadScript(web ? at('tesseract.min.js') : link([await readerFile('tesseract.min.js')]));
    let workerPath = at('worker.min.js');
    if (!web) {
      // Phần chạy nền không được tự nạp thêm gì, nên gộp sẵn dữ liệu tiếng Việt, lõi và bộ chạy làm một.
      const [data, core, worker] = await Promise.all(['vie.bin', 'tesseract-core-simd-lstm.wasm.js', 'worker.min.js'].map(readerFile)), bytes = new Uint8Array(data);
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      workerPath = link(['self.fetch = async () => new Response(Uint8Array.from(atob("' + btoa(text) + '"), c => c.charCodeAt(0)));\n', core, '\n;', worker]);
    }
    const reader = await new Promise((ok, no) => Tesseract.createWorker('vie', 1, {workerPath, corePath: at('tesseract-core-simd-lstm.wasm.js'), langPath: at('').slice(0, -1), workerBlobURL: false, cacheMethod: 'none',
      errorHandler: no, logger: m => { quiet = 0; if (m.status === 'recognizing text') progress(m.progress); }}).then(ok, no));
    // Kiểu 11: tìm chữ rải rác, hợp với hàng có tên bên trái và số tiền bên phải.
    await reader.setParameters({tessedit_pageseg_mode: '11', user_defined_dpi: '200'});
    return reader;
  } finally { links.forEach(u => URL.revokeObjectURL(u)); }
}
// Các nét chữ rời nhau trong một dòng, từ trái sang phải: {x0, x1, y0, y1, at(x, y): có mực không}.
function glyphs(px, w, high, cut) {
  const ink = new Uint8Array(w * high), seen = new Uint8Array(w * high), out = [];
  for (let i = 0; i < ink.length; i++) ink[i] = px[i * 4] < cut ? 1 : 0;
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i] || seen[i]) continue;
    const g = {x0: w, x1: 0, y0: high, y1: 0}, todo = [i]; seen[i] = 1;
    while (todo.length) {
      const k = todo.pop(), x = k % w, y = (k - x) / w;
      g.x0 = Math.min(g.x0, x); g.x1 = Math.max(g.x1, x + 1); g.y0 = Math.min(g.y0, y); g.y1 = Math.max(g.y1, y + 1);
      for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { const n = b * w + a; if (a >= 0 && a < w && b >= 0 && b < high && ink[n] && !seen[n]) { seen[n] = 1; todo.push(n); } }
    }
    out.push(g);
  }
  // Nét mảnh có thể đứt làm hai mảnh nằm chồng nhau, ghép lại thành một chữ.
  const list = [];
  for (const g of out.sort((a, b) => a.x0 - b.x0)) {
    const last = list.at(-1);
    if (last && Math.min(last.x1, g.x1) - g.x0 > Math.min(last.x1 - last.x0, g.x1 - g.x0) * .5) Object.assign(last, {x1: Math.max(last.x1, g.x1), y0: Math.min(last.y0, g.y0), y1: Math.max(last.y1, g.y1)}); else list.push(g);
  }
  return {list, ink};
}
// Số 3 và số 5 hay bị đọc lẫn ở phông chữ của vài ngân hàng. Soi lại nét: ở nửa trên, nét của số 5 nằm sát mép trái, số 3 thì để trống mép trái.
// Các số 1, 4, 6, 7, 8, 9 thì chỉ xét nét có hợp với số đọc được không, không tự sửa.
// Trả về chữ đã sửa, hoặc null nếu không khớp được nét với chữ hay nét không rõ.
function fixDigits(text, px, w, high, cut) {
  const run = (text.match(/^[^\p{L}\d]*(?:VN[DĐ]\s*)?[\d.,:\/\s\-–]+/u) || [''])[0], chars = [...run].map((c, i) => [c, i]).filter(([c]) => /[\d\/VNDĐ]/.test(c));
  if (!/[13-9]/.test(run)) return text;
  const quit = /[35]/.test(run) ? null : text;
  // Chỉ xét chữ cao bằng chữ số. Dấu gạch chéo có thể cao hơn; dấu hai chấm sau khi ghép chỉ cao khoảng 0,75.
  const {list, ink} = glyphs(px, w, high, cut), tops = list.filter(g => g.x1 - g.x0 < high && g.y0 > 0 && g.y1 < high).map(g => g.y1 - g.y0), most = Math.max(...tops, 0);
  const full = tops.filter(h => h > most * .65).sort((a, b) => a - b), tall = full[full.length >> 1] || 0, big = list.filter(g => g.y1 - g.y0 > tall * .84);
  const out = [...text], wide = big.map(g => g.x1 - g.x0).sort((a, b) => a - b), usual = wide[wide.length >> 1];
  for (let k = 0, i = 0; k < chars.length; k++, i++) {
    const [c, at] = chars[k], g = big[i];
    if (!g) return quit;
    const gw = g.x1 - g.x0, gh = g.y1 - g.y0;
    // Hai nét dính nhau: dấu trừ dính vào số đầu thì bỏ qua số đó, hai chữ số thì bỏ qua cả hai, trừ khi có số cần soi.
    if (gw > gh * 1.15 || gw > gh * .8 && gw > usual * 1.5) { const minus = !k && /^[^\d]*[+\-−–]\s*\d/.test(text); if (/[35]/.test(minus ? c : c + (chars[k + 1] || '')[0]) || gw > usual * 2.6) return null; if (!minus) k++; continue; }
    if (/[02-9]/.test(c) && gw < usual * .75) return c === '7' ? null : quit; // một chữ số bị đứt đôi; riêng số 7 mà hẹp thì dễ là số 1
    if (!/[13-9]/.test(c)) continue;
    // Khoảng trống từ mép vào tới nét đầu tiên, tính theo bề ngang, ở đoạn cao từ lo tới hi.
    const space = (lo, hi, right) => { let sum = 0, n = 0; for (let y = Math.round(g.y0 + gh * lo); y < g.y0 + gh * hi; y++, n++) { let x = 0; while (x < gw && !ink[y * w + (right ? g.x1 - 1 - x : g.x0 + x)]) x++; sum += x / gw; } return n ? sum / n : .27; };
    // Gần chân: nét số 7 lệch vào giữa, để trống mép phải; số 1 thì sát mép phải.
    // Số 7 còn có nét ngang ở đỉnh, chạm mép trái.
    if (c === '1' || c === '7') { const foot = space(.8, .95, true); if (c === '1' ? foot > .3 : foot < .15 || space(0, .07) > .25) return null; continue; }
    // Số 4 chỉ có một nét đứng ở bên phải chân, bên trái để trống.
    if (c === '4') { if (space(.84, .96) < .35) return null; continue; }
    const topLeft = space(.24, .38), topRight = space(.22, .34, true), lowLeft = space(.55, .68);
    if (c === '8' && (lowLeft > .3 || topLeft > .3) || c === '9' && (lowLeft < .15 || topRight > .25) || c === '6' && (lowLeft > .3 || topRight < .1)) return null;
    if (c !== '3' && c !== '5') continue;
    // Ở nửa trên bên trái: số 5 để trống khoảng 0 đến 0,2 bề ngang, số 3 từ 0,33 trở lên. Nét chạm mép trái ở nửa dưới, hoặc cả hai mép ở nửa trên, thì là số 6, 8, 9.
    if (topLeft > .24 && topLeft < .3 || lowLeft < .25 || topLeft < .24 && topRight < .15) return null;
    out[at] = topLeft < .27 ? '5' : '3';
  }
  return out.join('');
}

// Đọc cả ảnh để biết chữ nằm ở đâu, rồi đọc lại riêng từng tên và từng số tiền: đọc từng dòng thì ít sai hơn nhiều.
async function shotRows(reader, file, today, step) {
  const image = await scanImage(file, true), soft = await scanImage(file), g = image.getContext('2d'), {data} = await reader.recognize(image, {}, {text: false, blocks: true}), words = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) if (w.text.trim()) words.push({text: w.text.trim(), weak: w.confidence <= 25, ...w.bbox});
  const rows = scanRows(words), single = RECEIPT.test(plain(rows.map(r => r.text).join('\n'))), marks = rows.map((r, i) => r.segs.some(s => amountsIn(s.text).length) && (single || !isTotal(r.text)) ? i : -1).filter(i => i >= 0);
  if (!marks.length) return rows;
  // Số tiền thường thẳng hàng ở mép phải. Cụm số nằm đúng mép đó mà chưa ra số tiền thì cũng đọc lại, để không sót khoản.
  // Màn hình chi tiết thì ngày và nội dung nằm xa số tiền, nên đọc lại tới hết ảnh.
  const part = rows.slice(Math.max(0, marks[0] - 3), single ? rows.length : marks.at(-1) + 5), edges = marks.map(i => rows[i].segs.find(s => amountsIn(s.text).length).x1);
  const jobs = part.flatMap(r => r.segs.map((s, i) => {
    const total = !single && isTotal(r.text), maybe = !total && !amountsIn(s.text)[0] && !scanDate(s.text, today) && !/\p{L}{3}/u.test(s.text) && (!s.text || /\d{3}/.test(s.text) || s.x1 - s.x0 > (s.y1 - s.y0) * 4) && edges.some(x => Math.abs(x - s.x1) < (s.y1 - s.y0) * .5), amount = !total && !!amountsIn(s.text)[0] || maybe;
    if (!amount && s.text && !scanName(s.text) && !scanTime(s.text) && !scanDate(s.text, today)) return null;
    // Chữ đầu dòng hoặc cuối dòng có thể bị sót ở lượt đầu, nên nới vùng cắt tới lề và tới cụm kế bên.
    const high = s.y1 - s.y0, x0 = !i && rows.left < s.x0 && rows.left > s.x0 - high * 8 ? rows.left : s.x0, next = r.segs[i + 1];
    // Dấu trừ và chữ số đầu có thể bị sót, nên nới số tiền sang trái tới sát chữ bên cạnh.
    const wall = amount ? Math.max(0, ...part.flatMap(q => q.y1 > s.y0 && q.y0 < s.y1 ? q.segs.filter(o => o !== s && o.x1 <= s.x0 + high * .3).map(o => o.x1 + high * .15) : [])) : 0;
    return {r, s, amount, x0: amount ? Math.max(wall, x0 - high * (maybe ? 4 : 2)) : Math.max(0, x0 - high * .25), x1: Math.min(image.width, next ? Math.max(s.x1 + 4, next.x0 - high * .6) : s.x1 + high * .5), y0: Math.max(0, s.y0 - high * .15), y1: Math.min(image.height, s.y1 + high * .15)};
  }).filter(Boolean));
  await reader.setParameters({tessedit_pageseg_mode: '7'});
  try {
    for (let k = 0; k < jobs.length; k++) {
      const {r, s, amount, y0, y1} = jobs[k], x0 = Math.round(jobs[k].x0), x1 = jobs[k].x1, w = Math.round(x1 - x0), high = Math.round(y1 - y0);
      step(k / jobs.length);
      const px = g.getImageData(x0, y0, w, high).data, tones = [];
      for (let i = 0; i < px.length; i += 4) tones.push(px[i]);
      tones.sort((a, b) => a - b); s.ink = tones[Math.floor(tones.length * .005)];
      const zoom = high > 70 ? 46 / high : Math.min(2, Math.max(1, 46 / high)), W = Math.round(w * zoom), H = Math.round(high * zoom); // chữ nhỏ thì phóng to, chữ quá to thì thu nhỏ
      const c = Object.assign(document.createElement('canvas'), {width: W + 40, height: H + 40}), q = c.getContext('2d'), back = tones[Math.floor(tones.length * .8)];
      q.fillStyle = `rgb(${back},${back},${back})`; q.fillRect(0, 0, c.width, c.height); q.imageSmoothingQuality = 'high'; q.drawImage(amount || scanDate(s.text, today) || scanTime(s.text) ? image : soft, x0, y0, w, high, 20, 20, W, H);
      const {data: line} = await reader.recognize(c), read = line.text.replace(/\s+/g, ' ').trim().normalize('NFC');
      const sure = amount || scanDate(read, today) || scanDate(s.text, today) ? fixDigits(read, px, w, high, (s.ink + back) / 2) : read, text = sure == null ? read : sure;
      const first = t => amountsIn(fixMoney(t))[0], a = first(s.text), b = first(text), same = x => String(x).replace(/5/g, '3'), low = line.confidence <= (amount ? 40 : 45), doubt = yes => { if (yes) r.unsure = true; };
      doubt(amount && [s.text, text].some(t => t.replace(/[—–~_−]/g, '-').search(ODD) >= 0));
      if (amount && (a || b)) {
        // Hai lượt phải ra cùng một số (không kể 3 và 5, vì lượt sau đã soi lại); lệch nhau thì báo cho người dùng xem lại.
        // Lượt nào cũng đọc không chắc mà ra cùng một số thì vẫn lấy.
        const differ = !a || !b || same(a.amount) !== same(b.amount), again = first(s.raw || '');
        if (b && (!low || again && again.amount === b.amount) && (b.sign || !a || !a.sign)) { doubt(low || sure == null || differ || !!a.sign && a.sign !== b.sign); s.text = text; }
        else doubt(differ || /[35]/.test(a.amount));
      } else {
        const day = scanDate(text, today), old = scanDate(s.text, today), late = !a && !!b;
        if (low && !(day && day === scanDate(s.raw || '', today))) continue;
        doubt(late || day && sure == null && /[35]/.test(day) || day && old && day !== old && (sure == null || same(day) !== same(old)));
        if (scanName(text) || day || scanTime(text) && !old || late) s.text = text;
      }
    }
  } finally { await reader.setParameters({tessedit_pageseg_mode: '11'}); }
  rows.forEach(fillRow);
  // App viết ₫ trước số ("-₫22.000") mà có hàng không thấy ₫ thì hàng đó dễ là ₫ bị đọc thành một chữ số ("-422.000").
  const lead = /[+\-]\s?[đ₫]\s?\d/; if (rows.some(r => lead.test(r.text))) rows.forEach(r => { if (!lead.test(r.text) && amountsIn(r.text).some(a => a.sign)) r.unsure = true; });
  return rows;
}

// Ngày chụp ảnh, để "Hôm nay" trong ảnh chụp hôm trước ra đúng ngày. Ảnh tải về lại thì không còn ngày gốc, nên chỉ tin khi mọi ngày trong ảnh không trễ hơn.
function shotDay(file, rows, today) {
  const day = file.lastModified ? isoDate(new Date(file.lastModified)) : today;
  return day < today && daysApart(day, today) <= 60 && rows.every(r => scanDate(r.text, today) <= day || /\bhom (nay|qua)\b/.test(plain(r.text))) ? day : today;
}
// Ảnh từ MoMo: tên app ở đầu trang, hoặc có dòng số dư ví. Chữ "MoMo" trong tên một khoản nạp ví thì không tính.
const fromWallet = rows => rows.slice(0, 4).some(r => /^\W*(lich su (giao dich )?)?(vi )?momo\W*$/.test(plain(r.text))) || /\bso du (tui|vi)\b|\btui than tai\b/.test(plain(rows.map(r => r.text).join(' ')));

// ----- Màn hình Đọc ảnh giao dịch -----
let scanning = false;
async function readShots(files) {
  if (scanning || !files.length) return;
  // Đã đóng trang này trong lúc chờ thì báo kết quả bằng thông báo nhỏ.
  const say = t => { $('wScanning').textContent = t; }, tell = t => { say(t); if (!$('notify').open) toast(t); }, lock = on => { scanning = on; $('wShots').disabled = $('wClip').disabled = on; };
  lock(true); $('wAgain').hidden = true; say(notify.supported ? 'Đang mở bộ đọc chữ.' : 'Đang mở bộ đọc chữ. Lần đầu cần có mạng để tải, khoảng 5 MB.');
  let reader, added = 0, passed = 0, bad = 0, empty = 0, lost = 0, known = []; const shots = [], today = isoDate(new Date()), now = nowText().slice(11);
  try {
    let n = 0, lines = false; // lines: đang ở lượt đọc từng dòng
    const opening = startReader(p => { if (p < 1 && !lines) say('Đang đọc ảnh ' + (n + 1) + '/' + files.length + ' · ' + Math.round(p * 50) + '%'); });
    try { reader = await alive(notify.supported ? 60 : 180, opening); }
    catch { opening.then(r => r.terminate(), () => {}); return tell('Chưa mở được bộ đọc chữ. ' + (notify.supported ? 'Hãy cập nhật Android System WebView hoặc Chrome trong CH Play rồi thử lại.' : 'Hãy kiểm tra mạng rồi thử lại.')); }
    for (; n < files.length; n++) {
      say('Đang đọc ảnh ' + (n + 1) + '/' + files.length);
      let rows;
      try { rows = await alive(90, shotRows(reader, files[n], today, p => { lines = true; say('Đang đọc ảnh ' + (n + 1) + '/' + files.length + ' · ' + Math.round(50 + p * 50) + '%'); })); lines = false; } catch (e) { lines = false; if (e.stuck) { bad += files.length - n; break; } bad++; continue; }
      const found = readShot(rows, shotDay(files[n], rows, today)), app = fromWallet(rows) ? 'MoMo' : 'Ảnh giao dịch';
      if (!found.length) empty++;
      lost += found.lost || 0;
      // Khoản "hôm nay" mà giờ còn chưa tới thì ảnh là của hôm trước.
      found.forEach(x => { x.app = app; if (x.date === today && x.time > now) x.open = true; });
      shots.push(found);
    }
  } finally { lock(false); if (reader) reader.terminate(); }
  const items = joinShots(shots), wanted = items.filter(x => !IGNORED.has(x.kind)); passed = items.length - wanted.length;
  if (wanted.length) ({added, known} = scanned.add(wanted));
  reload();
  const problems = [passed && 'Bỏ qua ' + passed + ' khoản tiền vào hoặc chưa thành công.', lost && 'Có ' + lost + ' khoản không đọc được số tiền, hãy xem lại ảnh.', empty && empty + ' ảnh không thấy giao dịch nào.', bad && bad + ' ảnh không mở được.'].filter(Boolean).join(' ');
  const notes = [known.length && known.length + ' khoản đã ghi hoặc bỏ qua từ lần trước.', problems].filter(Boolean).join(' ');
  $('wAgain').hidden = !known.length; $('wAgain').textContent = 'Đưa lại ' + known.length + ' khoản đó';
  $('wAgain').onclick = () => { doneNotices(known, false); reload(); showScanned(known.length, ''); };
  if (added) showScanned(added, problems); else tell(notes || 'Các khoản trong ảnh đang nằm sẵn ở Khoản chờ ghi.');
}
function showScanned(n, notes) {
  // Đang nhập dở một khoản thì giữ nguyên màn hình đó ở phía sau.
  if ($('notify').open) $('notify').close();
  if ($('entry').open && !$('eDesc').value.trim() && !$('eAmount').value.trim()) $('entry').close();
  $('wScanning').textContent = ''; $('wAgain').hidden = true;
  openInbox(); toast('Đọc được ' + n + ' khoản chi. ' + (notes || 'Hãy so số tiền với ảnh trước khi ghi.'));
}
// Mở cho phần Đọc ảnh giao dịch. Bản không đọc được thông báo thì ô dán tin nhắn nằm luôn ở đây.
const scanRow = () => row('Đọc ảnh giao dịch', 'Từ ảnh lịch sử MoMo, ngân hàng', null, openScan);
function openScan() {
  if (scanning) return $('notify').showModal();
  $('wScanning').textContent = ''; $('wAgain').hidden = true;
  // Android không cho app đọc ảnh vừa sao chép, nên chỉ có nút Chọn ảnh.
  const paste = !notify.supported && !!navigator.clipboard; $('wClip').hidden = !paste; $('wClip').parentNode.className = paste ? 'two' : '';
  openNotify(true);
}
$('wShots').onclick = () => {
  const input = h('input', {type: 'file', accept: 'image/*', multiple: true, style: 'display:none'});
  input.onchange = () => { input.remove(); readShots([...input.files]); }; input.oncancel = () => input.remove();
  document.body.append(input); input.click();
};
const pasteText = text => { $('wText').value = text.slice(0, 2000); $('wText').dispatchEvent(new Event('input')); };
$('wClip').onclick = async () => {
  try {
    const files = [];
    for (const item of await navigator.clipboard.read()) { const type = item.types.find(t => t.startsWith('image/')); if (type) files.push(await item.getType(type)); else if (item.types.includes('text/plain')) pasteText(await (await item.getType('text/plain')).text()); }
    if (files.length) readShots(files); else if (!$('wText').value) $('wScanning').textContent = 'Chưa có ảnh nào được sao chép.';
  } catch { $('wScanning').textContent = 'Không dán được. Hãy bấm Chọn ảnh.'; }
};
$('notify').addEventListener('paste', e => { const files = [...e.clipboardData.files].filter(f => f.type.startsWith('image/')); if (files.length) { e.preventDefault(); readShots(files); } });
$('eScan').onclick = openScan;
