// Khoản chi lấy từ thông báo của ví và ngân hàng: đọc nội dung, chờ người dùng xác nhận rồi mới vào sổ.
'use strict';
const AMOUNT = /((?<![\p{L}\d])[+\-−–]|)[ \t]*(?:(VND|VNĐ|₫)[ \t]*)?((?<![\p{L}\d])[+\-−–]|(?<=VND|VNĐ|₫)[+\-−–]|)[ \t]*(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?(?![\d.,]*\d)(?:[ \t]*(VND|VNĐ|đồng|đ|₫|k|nghìn)(?!\p{L}))?/giu;
// Số đứng ngay sau các chữ này là số dư hoặc hạn mức, trừ câu "Số dư vừa giảm 450.000 VND".
const NOT_SPENT = /(?<!\p{L})(số dư|so du|sodu|sd|sdc|balance|hạn mức|han muc|hmkd|khả dụng|kha dung)(?!\p{L})(?:(?!(?:giảm|giam|tăng|tang)(?!\p{L}))[^\d\n|]){0,30}$/iu;
// Số đứng sau chữ "phí" chỉ là tiền phí khi trong tin còn số khác; "học phí 5.000.000đ" thì chính là số đã trả.
const FEE = /(?<!\p{L})(phí|phi|fee)(?!\p{L})[^\d\n|]{0,30}$/iu;
const DETAIL = /(?<!\p{L})(?:nội dung(?: giao dịch| gd| ck| chuyển khoản)?|noi dung(?: giao dich| gd| ck| chuyen khoan)?|nd|lời nhắn|loi nhan|mô tả|mo ta)[ \t]*[:：][ \t]*"?([^|\n"]+)/iu;
// Tin không ghi "Nội dung:" mà ghi "GD:" hoặc "Diễn giải:"; sau đó phải là chữ, vì "GD: -50,000" là số tiền.
const DETAIL2 = /(?<!\p{L})(?<!loại |loai )(?:gd|giao dịch|giao dich|diễn giải|dien giai|lý do|ly do)[ \t]*[:：][ \t]*"?(?=\p{L})([^|\n"]+)/iu;
// So trên chữ không dấu. FAILED: giao dịch không thành công. ADVERT: quảng cáo, lời nhắc đóng tiền, yêu cầu chuyển tiền; chỉ xét khi không thấy câu nào nói là đã trả.
const FAILED = /\b((khong|chua) thanh cong|that bai|bi tu choi|khong du so du|khong thuc hien duoc|da bi huy|da huy giao dich)\b|\b(giao dich|thanh toan|chuyen (tien|khoan))\b[^\n]{0,60}\bbi (loi|huy)\b/;
const ADVERT = /\b(voucher|uu dai|khuyen mai|mien phi|giam (den|toi|ngay|gia)|sale|vay (nhanh|den|tieu dung)|lai suat|lai \d+([.,]\d+)?%|sao ke|dang ky ngay|trung thuong|qua tang|(nhan|mua|san|dat) ngay|nhan them|hoan (tien )?(den|toi)|(sap|da|qua) (den )?han|den (han|ky)|han thanh toan|thanh toan ngay|can (thanh toan|tra)|nhac ban|yeu cau (ban )?(chuyen|thanh toan))\b/;
// Chữ đứng ngay trước số tiền. OFFER: số được giảm, hoàn hoặc tặng. SOON: sắp trừ chứ chưa trừ. SPENT: số đã trả.
const OFFER = /\b(giam|hoan|(?<!giao )nhan|thuong)( (gia|tien|ngay|den|toi|toi da|them|lai|tra|ban|the|qua|voucher|uu dai))*\W*$|\btang( (ngay|den|toi|toi da|them|ban|the|qua|voucher))+\W*$|\b(voucher|the qua|uu dai|khuyen mai|giai( \w+){1,3})\W*$/;
const SOON = /\bse( \w+){0,3} (tru|thu|thanh toan|gia han|chuyen|rut|nap)\b[^\d\n]{0,30}$/, SPENT = /\b(da|vua|bi) (chuyen|thanh toan|tru|rut|mua|nap|chi|giao dich|quet|gui|tra|tang|li xi)( \w+){0,4}\W*$/;
// Người khác chuyển cho mình: "Trần Nam đã chuyển cho bạn 100.000đ".
const TO_ME = /\b(chuyen|gui|thanh toan|tra|tang|li xi)( tien| khoan| lai)*( [\d.,]+ ?(d|vnd|k))? cho (ban(?! be\b)|quy khach)\b|\b(da|vua) (gui|tang|li xi) ban \d|\bvao (tai khoan|tk) cua (ban|quy khach)\b/;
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

// Mọi số tiền trong một đoạn chữ, trừ số dư; tiền phí chỉ lấy khi không còn số nào khác: [{amount, sign, at, end, fee}].
function amountsIn(text) {
  const found = [];
  for (const m of text.matchAll(AMOUNT)) {
    const sign = m[1] || m[3], short = /^(k|nghìn)$/i.test(m[5] || ''), before = text.slice(0, m.index);
    // Có ngân hàng không ghi VND: chỉ nhận khi có dấu + hoặc - và số có phân nhóm, như -75,000.
    if (!m[2] && !m[5] && !(sign && /[.,]/.test(m[4]))) continue;
    const amount = m[4].replace(/[.,]/g, '') * (short ? 1000 : 1);
    if (amount > 0 && amount <= MAX_INPUT && !NOT_SPENT.test(before)) found.push({amount, sign, at: m.index, end: m.index + m[0].length, fee: FEE.test(before) || short && /^[48]$/.test(m[4])}); // "phim 4K" cũng không phải số tiền
  }
  return found.some(f => !f.fee) ? found.filter(f => !f.fee) : found;
}
// Bỏ mã giao dịch, số tài khoản và phần đầu "CT tu 0123 toi", chỉ giữ tên hoặc nội dung.
const tidyNotice = text => text.replace(/^.*\bCT tu \S+.*? toi (?=\p{L})/iu, '').replace(/^\s*(CT DI|CK|TT)\s*[:\- ]\s*(?=\p{L})/iu, '')
  .replace(/[\w.]*?\d{6,}(?:\.\d+)*\.?/g, ' ').replace(/(^|\s)FT\d\w*/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.,;:\-]+|[\s.,;:\-]+$/g, '').slice(0, 100);

// Trả về {amount, kind, description}. kind: 'out' tiền ra, 'in' tiền vào, 'self' nạp hoặc rút ví, 'skip' không phải giao dịch đã xong, '' không chắc. Không có số tiền thì trả về null.
function readNotice(text) {
  // Có app viết "1 250 000 đ", cách nhau bằng dấu trống.
  text = text.normalize('NFC').replace(/(?<![\d.,])\d{1,3}(?:[ \u00a0]\d{3})+(?=[ \u00a0]?(?:đ|₫|vnd|vnđ|đồng)(?!\p{L}))/giu, n => n.replace(/\s/g, '.'));
  const found = amountsIn(text), whole = plain(text), lead = f => plain(text.slice(Math.max(0, f.at - 60), f.at));
  // "TK 0123 giảm 45,000 VND. Số dư ...": tài khoản bị trừ, khác với "giảm 45.000đ" trong quảng cáo.
  const moved = f => !f.sign && /\b(so du|sd)\b/.test(whole) ? (lead(f).match(/\b(?:tk|tai khoan|so du)\b[^\n]*\b(giam|tang)\W*$/) || [''])[1] : '', offer = f => !moved(f) && OFFER.test(lead(f));
  const real = found.filter(f => !offer(f)), hit = real.find(f => f.sign) || real.find(f => moved(f) || SPENT.test(lead(f))) || real[0] || found.find(f => f.sign) || found[0];
  if (!hit) return null;
  let kind = hit.sign || moved(hit) ? (hit.sign === '+' || moved(hit) === 'tang' ? 'in' : 'out') : '';
  // Câu hỏi ("Bạn vừa mua hàng ở Circle K?") và câu dặn ("Nếu bị lỗi, gọi ...") không nói lên điều gì về giao dịch.
  const label = text.match(DETAIL) || text.match(DETAIL2), t = plain(label ? text.replace(label[0], ' ') : text).replace(/[^.!?\n]*\?(?=\s|$)|\b(neu|truong hop)\b[^.!\n]*/g, ' ');
  if (!kind) {
    const at = re => { const i = t.search(re); return i < 0 ? Infinity : i; };
    const got = at(/\b(da|vua|ban) nhan\b|\bnhan (duoc|tien|thanh cong)|\b(duoc|da) cong\b|\bcong tien|\bhoan (tien|tra)|\bghi co\b/), paid = at(/(?<!khi )\b(chuyen|thanh toan|nap|rut|mua|giao dich)\b[^\n]{0,60}thanh cong|\b(da|vua|bi) (chuyen|thanh toan|tru|rut|mua|nap|chi|giao dich|quet|hoan (tat|thanh))\b|\bban (da|vua) (gui|tang|li xi|tra|dong|gop)\b|\bghi no\b/);
    kind = FAILED.test(t) || SOON.test(lead(hit)) ? 'skip' : TO_ME.test(t) || got < paid ? 'in' : offer(hit) ? 'skip' : paid < Infinity ? 'out' : ADVERT.test(t) ? 'skip' : '';
  } else if (kind === 'out' && FAILED.test(t)) kind = ''; // vừa báo trừ tiền vừa báo không thành công thì để người dùng xem
  if (kind === 'out' && TOPUP.test(whole)) kind = 'self';
  const ref = !label && text.match(/(?<!\p{L})Ref[ .:]+(\S[^|\n]*)/iu);
  const place = !label && !ref && text.match(/(?<!\p{L})(?:cho|đến|tới|tại|từ|tai|den|toi)[ \t]+(?!ví|tài khoản|tk|sẽ|chối)([^\n|,.]+?)(?=[ \t]*(?:[\n|,.]|$|(?:chưa |không )?thành công|thất bại|(?:đã|đang)(?!\p{L})|và nhận|số tiền|\d{1,2}[/-]\d{1,2}|\d[\d.,]*[ \t]*(?:đ|vnd|₫)(?!\p{L})|lúc|ngày))/iu);
  // Không có nhãn nào: nội dung hay nằm trong ngoặc sau số tiền, hoặc một mình ở dòng cuối.
  const aside = !label && !ref && !place && text.slice(hit.end).match(/\(([^()\n]{5,})\)/), last = text.split('\n').slice(1).pop();
  const tail = hit.sign && last && /\p{L}{3}/u.test(last) && !/[:：]|\d[.,]\d{3}/.test(last) ? [0, last] : null;
  // "CT tu 0123 toi CA PHE MUOI": chỉ lấy tên nơi nhận.
  const raw = (label || ref || place || aside || tail || [0, ''])[1].replace(/[.;]\s*(?:số tiền|so tien|số dư|so du|sd)(?!\p{L})[^\d\n]{0,15}\d.*$/iu, '');
  // "Bạn đã thanh toán học phí 5.000.000đ cho Trường A": tên khoản nằm ngay trước số tiền.
  const fee = hit.fee && !label && !ref ? (text.slice(0, hit.at).match(/(?:(?:học|viện|cước|hoc|vien|cuoc)[ \t]+)?(?<!miễn[ \t]|mien[ \t])(?:phí|phi)(?!\p{L})[^\d\n|:]*$/iu) || [''])[0].trim() : '';
  return {amount: hit.amount, sign: hit.sign, kind, description: tidyNotice(fee ? fee[0].toUpperCase() + fee.slice(1) + ' ' + raw : raw)};
}

// Tên nơi bán, bỏ các mã có chữ số và chữ chung của ngân hàng, để "TIEM SACH 02" vẫn khớp với "TIEM SACH 01" đã ghi.
const BANK_WORDS = new Set('thanh toan chuyen khoan giao dich ck ct gd qr pos ref ft tai den tu ma so'.split(' '));
const merchant = remember(text => plain(text).split(/[^a-z0-9]+/).filter(w => w && !/\d/.test(w) && !BANK_WORDS.has(w)).join(' '));
function guessCategory(description, cats) {
  const q = plain(description);
  if (!q) return '';
  // Tên chung chung như "Chuyển khoản" thì không đoán theo khoản cũ.
  const same = merchant(description) && S.expenses.find(e => plain(e.description) === q && cats.includes(e.category));
  if (same) return same.category;
  const shop = merchant(description), before = shop.length > 2 && S.expenses.find(e => merchant(e.description) === shop && cats.includes(e.category));
  if (before) return before.category;
  return Object.keys(HINTS).find(c => cats.includes(c) && new RegExp('(?<![.\\w]|thanh )(' + HINTS[c] + ')\\b').test(q)) || '';
}

// Số chữ phải thêm, bớt hoặc đổi để a thành b.
function edits(a, b) {
  let row = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
// Tên giống nhau, hoặc chỉ lệch một hai chữ do đọc ảnh không đều. Dùng được cả cho dãy số của mã giao dịch.
function sameShop(a, b) {
  const most = Math.min(2, Math.floor(Math.min(a.length, b.length) / 8));
  return a === b || most > 0 && Math.abs(a.length - b.length) <= most && edits(a, b) <= most;
}
// Tên người chỉ khác một chữ đã là người khác ("TRAN VAN NAM", "TRAN VAN TAM"), nên phải trùng hẳn mới coi là đã biết.
const SURNAMES = new Set('nguyen tran le pham hoang huynh phan vu vo dang bui do ho ngo duong ly dinh truong trinh mai dao doan lam luong cao luu ta chau thai kieu quach vuong to ha'.split(' '));
const isPerson = key => SURNAMES.has(key.split(' ')[0]) && /^\w+( \w+){1,4}$/.test(key);
// Tên người trong nội dung chuyển khoản, nằm ở đầu, giữa hay cuối cũng được: "chuyen tien cho NGUYEN THI HUONG an trua" -> "nguyen thi huong".
// Tên bắt đầu bằng họ, hết ở dấu câu, ở chữ có số, ở chữ thường đi sau các chữ in hoa, hoặc ở chữ hay gặp trong nội dung. Chữ cũng hay là tên (Trà, Đông, Tiền, An) thì phải xem cả chữ sau.
const NOTE = /^(?:chuyen|ck|chk|tt|gui|mua|cho|den|toi|nhan|com|trua|cafe|ngay|thanh toan|ca phe|coc|(?:thang|lan|so) \d+|tra (?:tien|no|lai|hang|com)|dong (?:tien|hoc|phi|quy)|gop (?:tien|quy)|nop (?:tien|phi)|ung (?:tien|truoc)|dat (?:tien|coc|hang|com)|an (?:sang|trua|toi|com|uong|vat)|tien (?:an|com|nha|phong|dien|nuoc|hang|hoc|xe|ao))\b/;
const AROUND = /^(?:chuyen|tien|khoan|ck|chk|thanh|toan|tt|gui|tra|cho|toi|den|an|sang|trua|com|uong|nuoc|ca|phe|cafe|mua|hang|ao|nha|phong|dien|mbvcb|ct|gd|qr|\w*\d\w*)$/;
// sure: chắc là người liên quan tới khoản này, không phải tên đường hay tên quán ("HIGHLANDS LE LOI"). to: đứng ngay sau "cho", "đến", "tới" nên là người nhận, xếp lên đầu.
const peopleIn = remember(text => {
  const out = [], led = []; // led: các chữ đứng trước, không kể những tên đã nhận ra
  for (const part of text.split(/[^\p{L}\p{N}\s]+/u)) {
    const typed = part.split(/\s+/).filter(Boolean), words = typed.map(plain);
    for (let i = 0; i < words.length; i++) {
      if (!SURNAMES.has(words[i])) { led.push(words[i]); continue; }
      const caps = typed.slice(i, i + 2).every(w => w === w.toUpperCase()), stop = words.findIndex((w, k) => k > i + 1 && (/\d/.test(w) || caps && typed[k] !== typed[k].toUpperCase() || NOTE.test(words.slice(k).join(' ')))), end = stop < 0 ? words.length : stop;
      const name = words.slice(i, end).join(' '), to = /^(?:cho|den|toi)$/.test(led[led.length - 1] || ''), long = end - i > 2;
      if (!isPerson(name)) { led.push(words[i]); continue; }
      out.push({name, to, long, sure: !led.length && !out.length || to || long && led.every(w => AROUND.test(w))}); i = end - 1;
    }
  }
  return out.sort((a, b) => b.to - a.to);
});
// Khóa để nhớ hoặc để tìm (find). Nội dung chỉ là "chuyen tien" thì theo tên người; có nội dung riêng ("an trua") thì theo cả nội dung đó trước.
// Nội dung mặc định của ngân hàng hay mang tên chủ tài khoản, nên bỏ tên của chính mình: nó không nói lên trả cho ai.
const PLAIN_NOTE = /^(?:chuyen|tien|khoan|ck|chk|thanh|toan|tt|gui|tra|cho|toi|den|\w*\d\w*|\s)*$/;
function shopKeys(text, find) {
  const me = plain(S.payInfo.owner || '').trim(), all = peopleIn(text), others = all.filter(p => p.name !== me && (p.sure || find && p.long)), who = (others.some(p => p.to) ? others.filter(p => p.to) : find ? others : others.slice(0, 1)).map(p => p.name);
  const rest = all.filter(p => p.sure).reduce((t, p) => t.replace(p.name, ' '), plain(text).replace(/[^a-z0-9]+/g, ' '));
  return all.some(p => p.sure) && rest.split(' ').every(w => PLAIN_NOTE.test(w)) ? who : [merchant(text), ...who];
}
// Tên quán bỏ phần chi nhánh: "highlands coffee nguyen trai" -> "highlands". Chuỗi quen thì lấy tên chuỗi; nơi khác thì cắt từ tên đường hoặc địa điểm.
// Phần còn lại chỉ là chữ chung ("nha thuoc", "quan com") thì không đủ để coi là cùng một nơi, trả về ''.
const CHAINS = /\b(highlands|phuc long|starbucks|katinat|phe la|gong cha|mixue|koi the|the coffee house|trung nguyen|cong ca phe|kfc|lotteria|jollibee|mcdonald|pizza hut|domino|texas chicken|circle k|family ?mart|ministop|winmart|vinmart|bach hoa xanh|co ?op ?mart|co ?op ?food|big c|lotte mart|pharmacity|long chau|an khang|guardian|watsons|cgv|galaxy cinema|petrolimex|pvoil|miniso|uniqlo)\b/;
const PLACE = new Set('quan duong pho phuong chi cn tang vincom aeon tp tphcm hcm hn ha sai gon da hai hung dien cach pasteur'.split(' '));
const COMMON = new Set('quan com pho bun mi banh nha hang cua tiem sieu thi cong ty tnhh cp ca phe coffee cafe tra sua tap hoa an uong shop store mart khach san thuoc benh vien truong hoc xang dau cay sach the and'.split(' '));
function brandOf(key) {
  const chain = CHAINS.exec(key), words = key.split(' ');
  if (chain) return chain[1].replace(/ /g, '');
  const at = words.findIndex((w, i) => i > 0 && (SURNAMES.has(w) || PLACE.has(w)) && !words.slice(0, i).every(x => COMMON.has(x))), name = at < 0 ? words : words.slice(0, at);
  return name.every(w => COMMON.has(w)) || name.length < 2 && (name[0].length < 5 || at > 0 && words.length - at < 2) ? '' : name.join(' ');
}
// Nơi đã từng ghi: [mục chi, tên, id khoản chi gần nhất]. Tên rỗng là người dùng giữ nguyên tên đọc được. Đổi mục chi của khoản đó trong sổ thì lần sau theo mục mới.
// cut: tên bị cắt cụt trong ảnh, chỉ cần trùng phần đầu.
function knownShop(name, shops, cats, cut) {
  const keys = shopKeys(name, true), key = keys[0] || '', begins = k => cut && k.length > 2 && (k.startsWith(key) || key.startsWith(k)), hit = key.length > 2 && (keys.map(k => shops[k]).find(Boolean) || !peopleIn(name).some(p => p.sure) && !isPerson(key) && (Object.entries(shops).reverse().find(([k]) => begins(k) || sameShop(k, key)) || Object.entries(shops).reverse().find(([k]) => brandOf(key) && brandOf(k) === brandOf(key) && !isPerson(k)) || [])[1]);
  if (!hit) return null;
  const title = hit[1] || name, now = S.expenses.find(e => e.description === title && cats.includes(e.category)), category = now ? now.category : hit[0];
  return cats.includes(category) ? [category, title] : null;
}

let inbox = [], picked = new Map(), notify = {supported: false, reader: false, enabled: false, granted: false, on: 0}; // enabled: nút bật, tắt trong app; on: số app được đọc; supported: phần gốc tự báo được khi app đóng; reader: đọc được thông báo của app khác. picked: mục chi đã chọn cho từng thông báo
const IGNORED = new Set(['in', 'skip']);
const minutes = at => new Date(at.replace(' ', 'T')).getTime() / 6e4;
// Đọc lại các thông báo đang chờ. Tiền vào, quảng cáo và giao dịch không thành công thì bỏ qua.
function loadNotices() {
  const all = [...call('notices'), ...scanned.waiting()].map(n => n.amount ? n : {...n, ...readNotice(n.text)}), income = all.filter(n => IGNORED.has(n.kind) || !n.amount).map(n => n.id);
  if (income.length) doneNotices(income, true);
  const cats = pickableCategories(), {shops} = scanned.read();
  inbox = all.filter(n => n.amount && !IGNORED.has(n.kind)).map(n => { const known = knownShop(n.description, shops, cats, n.cut); return {...n, raw: n.description, known}; }).map(({known, ...n}) => ({...n, description: known ? known[1] : n.description, date: n.at.slice(0, 10), category: picked.get(n.id) || (known ? known[0] : guessCategory(n.description, cats)), method: WALLET.test(n.app) ? 'Ví điện tử' : 'Chuyển khoản'}));
  inbox.sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id);
  // Trả bằng ví liên kết ngân hàng thì cả hai app cùng báo một khoản: giữ khoản từ ví vì có tên nơi nhận, nhắc ở khoản còn lại.
  // Cùng một khoản cũng có thể vừa đến qua thông báo vừa nằm trong ảnh (số âm).
  const wallet = n => WALLET.test(n.app), extra = (n, o) => wallet(n) === wallet(o) ? n.id > o.id : wallet(o);
  inbox.forEach(n => {
    const twin = inbox.find(o => o !== n && o.amount === n.amount && (o.app !== n.app || o.text === n.text || o.id < 0 !== n.id < 0) && extra(n, o) && (o.at.length > 10 && n.at.length > 10 ? Math.abs(minutes(o.at) - minutes(n.at)) <= 10 : o.date === n.date));
    const near = (date, days = 5) => Math.abs(new Date(date) - new Date(n.date)) <= days * 864e5;
    // Tiền trọ, internet... vừa có thông báo trừ tiền vừa có trong Khoản cố định, và hai bên có thể lệch vài ngày.
    const fixed = dueFixeds().find(([f, date]) => f.amount === n.amount && near(date)), paid = S.expenses.find(e => grossOf(e) === n.amount && e.kind === KINDS[1] && near(e.date));
    // Đã nhập cả hóa đơn vào Chia tiền hay chuyến đi, hoặc đang trả lại bạn bè phần đã tính trong sổ.
    const bill = S.bills.find(b => !b.owe && b.total + b.refund === n.amount && near(b.date, 1)), debt = S.bills.find(b => b.owe && (restOf(b) === n.amount || b.shares.some(s => s.paidOn && s.amount === n.amount && near(s.paidOn, 1))));
    const trip = S.trips.find(t => t.costs.some(c => c.amount === n.amount && near(c.date, 1) && (c.by ? t.members.find(m => m.id === c.by) : keeperOf(t)).me));
    n.twin = twin ? 'Có thể trùng với ' + (twin.id < 0 ? 'khoản đọc từ ảnh' + (wallet(twin) ? ' ' + twin.app : '') : (twin.app === n.app ? 'một thông báo khác của ' : '') + twin.app) : n.alike ? 'Ảnh khác cũng có một khoản giống hệt' : fixed ? 'Có thể trùng với khoản cố định ' + fixed[0].title : paid ? 'Có thể trùng với ' + (paid.description || paid.category) + ' đã ghi' : bill ? 'Có thể trùng với hóa đơn chung ' + (bill.title || bill.category) : trip ? 'Có thể trùng với khoản đã chi trong chuyến ' + trip.title : debt ? 'Có thể là tiền trả ' + debt.shares[0].person + ', đã tính trong ' + (debt.title || debt.category) : S.expenses.some(e => e.amount === n.amount && e.date === n.date) ? 'Sổ đã có khoản cùng số tiền trong ngày' : '';
  });
}
const ready = n => n.kind === 'out' && n.category && !n.twin && !n.undated && !n.unsure;

// Nút luôn nằm ở Sổ chi, hết khoản chờ thì đổi thành dấu tích.
const waitingCount = () => inbox.length + unspents().length + dueFixeds().length;
let lastWaiting = 0;
const inboxNote = () => {
  const waiting = lastWaiting = waitingCount();
  return h('button', {className: 'note inbox', onclick: openInbox}, h('span', {className: 'count' + (waiting ? '' : ' clear')}, waiting ? String(waiting) : svg('M5 12.500l4.500 4.500L19 7.500')),
    h('span', {}, h('b', {}, 'Khoản chờ ghi'), !waiting && h('small', {}, 'Đã hết')));
};

// Khoản đọc từ ảnh có số âm, do scan.js giữ; còn lại do phần gốc giữ.
function doneNotices(ids, done) {
  const shots = ids.filter(id => id < 0), told = ids.filter(id => id > 0);
  if (shots.length) scanned.mark(shots, done);
  if (told.length) call('noticesDone', {ids: told, done});
}
function finishNotices(ids, message) {
  doneNotices(ids, true); reload();
  toast(message, () => { doneNotices(ids, false); reload(); });
}
// Ghi vào sổ; hoàn tác thì xóa khoản vừa ghi và đưa thông báo về danh sách chờ.
// fixeds: các khoản cố định đến ngày ghi cùng lượt, mỗi phần tử là [khoản, ngày].
function recordNotices(list, fixeds = []) {
  const ids = list.map(n => n.id), made = list.map(n => call('saveExpense', {id: 0, amount: n.amount, category: n.category, description: n.description || n.app, date: n.date, method: n.method, kind: KINDS[0], note: '', photos: []}));
  fixeds.forEach(([f, date]) => { const id = saveFixedEntry(f, date); made.push(id); call('fixedDone', {id: f.id, month: date.slice(0, 7), spent: id}); });
  scanned.learn(list.map((n, i) => [n.raw, n.category, n.description, made[i]]).filter(x => x[0]));
  const all = [...list, ...fixeds.map(([f]) => f)];
  doneNotices(ids, true); reload();
  toast(all.length > 1 ? 'Đã ghi ' + all.length + ' khoản, tổng ' + money(sum(all)) + '.' : 'Đã ghi ' + money(list[0].amount) + '.' + overWarning(list[0].category, list[0].date), () => {
    made.forEach(id => call('deleteExpense', {id, drop: true})); doneNotices(ids, false); fixeds.forEach(([f]) => call('fixedDone', {id: f.id, month: f.done, spent: f.spent})); reload();
  });
}
// Thẻ trong Khoản chờ ghi: hàng trên là tên và số tiền, hàng dưới là ngày giờ và hai nút. pick: có thì bấm biểu tượng để đổi mục chi.
const WARN = 'M12 4L2.500 20h19zM12 10v4M12 17h.01';
const waitCard = ({mark, title, about, amount, guess, hints = [], pick, open, skip, go, goText = 'Ghi', goLabel}) => h('div', {className: 'notice'},
  pick ? h('button', {type: 'button', className: 'swap', ariaLabel: 'Đổi mục chi của ' + title, onclick: pick}, mark, svg('M7 10l5 5 5-5')) : mark,
  h('div', {className: 'told'}, h('button', {type: 'button', className: 'name', onclick: open}, h('span', {}, title), amount > 0 && h('span', {className: 'n'}, guess && h('small', {}, 'dự kiến '), money(amount))),
    h('div', {className: 'under'}, h('small', {onclick: open}, about), h('div', {}, h('button', {type: 'button', className: 'text', onclick: skip}, 'Bỏ qua'), h('button', {type: 'button', className: 'pill', ariaLabel: goLabel || goText + ' ' + title, onclick: go}, goText)))),
  ...hints.filter(Boolean).map(x => h('small', {className: 'hint'}, ...[x].flat())));
// Nội dung thông báo có cả số tiền và số dư, lúc ẩn thì che hết.
const hideNumbers = text => veiled ? text.replace(/\d{1,3}(?:[.,]\d{3})+|\d+(?=\s*(?:vnd|vnđ|đ|₫|k|nghìn|đồng)(?!\p{L}))/giu, DOTS) : text;
function drawInbox() {
  if (!$('inbox').open) return;
  if (!waitingCount()) return $('inbox').close();
  const cats = pickableCategories(), today = isoDate(new Date()), all = inbox.filter(ready), fixeds = dueFixeds().filter(([f, date]) => f.amount && !lookalike(f, date.slice(0, 7))), asks = [...dueFixeds().map(fixedCard), ...unspents().map(spendCard)];
  $('nList').replaceChildren(...asks, ...inbox.map(n => {
    const name = n.description || n.app, pick = () => openPicker('Mục chi', cats, new Set([n.category]), '', v => { picked.set(n.id, v); loadNotices(); drawInbox(); });
    return waitCard({mark: n.category ? icon(n.category) : h('span', {className: 'ico none', ariaHidden: 'true'}, '?'), title: name, about: [n.app, [n.at.slice(11), n.undated ? 'không thấy ngày' : n.date !== today ? shortDate(n.date) : n.at.length > 10 ? '' : 'hôm nay'].filter(Boolean).join(', ')].join(' · '), amount: n.amount, pick,
      hints: [n.unsure && [svg(WARN), 'Chưa đọc chắc số tiền hoặc ngày. Hãy so với ảnh.'], n.undated && 'Ảnh không có ngày nên app để ngày hôm nay. Bấm vào khoản để sửa ngày.', n.twin && [svg(WARN), n.twin], n.kind === 'self' && 'Có vẻ là nạp hoặc rút ví, không phải khoản chi. Đúng vậy thì bấm Bỏ qua.', !n.kind && 'Không chắc đây là khoản chi: ' + hideNumbers(n.text.replace(/\s+/g, ' ').slice(0, 140))],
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

// ----- Cài đặt: bật rồi mới chọn app được đọc và cấp quyền. Phần Đọc ảnh giao dịch (scan.js) dùng chung hộp thoại này -----
const noticeRow = () => notify.reader && row('Đọc thông báo', 'Tự điền từ MoMo, ngân hàng', !notify.enabled ? 'Tắt' : notify.granted && notify.on ? 'Bật' : 'Chưa xong', () => openNotify());
function drawNotify() {
  const some = notify.on > 0;
  $('wOn').checked = notify.enabled; $('wSteps').hidden = !notify.enabled; $('wGrant').disabled = !some && !notify.granted;
  $('wStatus').textContent = !notify.enabled ? 'Đang tắt, app không đọc thông báo nào' : !some ? 'Còn thiếu: chọn app ở bước 1' : !notify.granted ? 'Còn thiếu: cấp quyền ở bước 2' : 'Đang đọc ' + notify.on + ' app bạn đã chọn';
  $('wGrant').textContent = notify.granted ? 'Đã cấp quyền, bấm để xem lại' : 'Mở cài đặt để cấp quyền';
}
function openNotify(photo) {
  $('wSetup').hidden = !!photo; $('wPaste').hidden = $('wScan').hidden = !photo; $('wTitle').textContent = photo ? 'Đọc ảnh giao dịch' : 'Đọc thông báo';
  if (!photo) {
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
  // Tin nhắn dán vào có thể của hôm trước: lấy ngày ghi trong tin.
  $('wFill').onclick = () => { const today = isoDate(new Date()); $('notify').close(); openEntry(null, {...n, id: 0, app: '', category: guessCategory(n.description, pickableCategories()), method: METHODS[1], date: scanDate($('wText').value, today) || today}); };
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
