// Phần thay cho Android ở bản web cho iPhone: lưu dữ liệu và ảnh trong IndexedDB của máy, chụp ảnh, sao lưu, chia sẻ.
'use strict';
let store, before = null, savedBefore = null, revision = 0, database, writing = Promise.resolve();
let unwritten = false; // lần ghi gần nhất chưa xuống được máy, dữ liệu mới nhất chỉ đang nằm trong app
const phone = matchMedia('(pointer: coarse)').matches;

const wait = request => new Promise((ok, no) => { request.onsuccess = () => ok(request.result); request.onerror = () => no(request.error); });
async function openDatabase() {
  const request = indexedDB.open('chitieu', 1);
  request.onupgradeneeded = () => { request.result.createObjectStore('data'); request.result.createObjectStore('photos'); };
  database = await wait(request);
}
const table = (name, mode) => database.transaction(name, mode).objectStore(name);
// Xong khi giao dịch đã ghi hẳn xuống máy.
const put = (name, key, value) => new Promise((ok, no) => {
  const t = database.transaction(name, 'readwrite');
  t.objectStore(name).put(value, key);
  t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error);
});

async function loadStore() {
  const main = await wait(table('data', 'readonly').get('main'));
  revision = main ? main.revision : 0;
  store = createStore(main ? main.text : '');
  // Quá hạn thì bỏ; lần ghi kế tiếp sẽ xóa hẳn trong máy.
  before = savedBefore = await wait(table('data', 'readonly').get('before')) || null;
  if (before && before.at < daysAgo(KEEP_DAYS)) before = null;
  else if (before && before.older && before.older.at < daysAgo(KEEP_DAYS)) before = {...before, older: null};
}
// Bản dữ liệu ngay trước lần khôi phục và lần nhập Excel gần nhất, để hoàn tác: {kind: 'restore' hoặc 'import', text, at, expenses, device, mark: dữ liệu ngay sau khi khôi phục, older}.
// Mỗi loại giữ một bản. Bản mới nhất nằm ngoài cùng, bản kia nằm trong older. Bản lưu trước khi có kind là của lần khôi phục.
const pointNow = kind => ({kind, text: store.text(), at: isoDate(new Date()), expenses: store.call('state').expenses.length, device: deviceChoices()});
function keepPoint(point) { before = {...point, older: before && (before.kind || 'restore') === point.kind ? before.older || null : before && {...before, older: null}}; }
const KEEP_DAYS = 30, daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return isoDate(d); };
const markOf = s => JSON.stringify(['expenses', 'bills', 'trips', 'events', 'fixed', 'categories', 'income', 'incomePast', 'extras', 'payInfo', 'hiddenPeople'].map(k => s[k]));
function persist() {
  const main = {revision: ++revision, text: store.text()};
  const kept = before;
  const write = () => new Promise((ok, no) => {
    // Ghi cùng một giao dịch, để không bao giờ thay dữ liệu mà mất bản giữ lại.
    const t = database.transaction('data', 'readwrite'), data = t.objectStore('data');
    // Bản giữ lại nặng bằng cả sổ, nên chỉ ghi khi nó thay đổi.
    data.put(main, 'main'); if (kept !== savedBefore) data.put(kept, 'before');
    t.oncomplete = () => { savedBefore = kept; ok(); }; t.onerror = t.onabort = () => no(t.error);
  });
  // App nằm nền lâu thì iPhone có thể ngắt kho dữ liệu: mở lại rồi ghi thêm lần nữa. Vẫn không được thì khi quay lại app sẽ ghi tiếp (xem boot.js).
  writing = writing.then(write).catch(async () => { await openDatabase(); await write(); }).then(() => { unwritten = false; }, () => {
    unwritten = true;
    if (typeof toast === 'function') toast('Chưa lưu được vào máy. Hãy xóa bớt ảnh hoặc app để có chỗ trống, và đừng đóng Chi tiêu trước khi lưu được.');
  });
}

// Vẽ lại ảnh nhỏ đi rồi nén JPEG. scale: nhận chiều rộng, chiều cao, trả về tỉ lệ thu nhỏ.
async function shrink(source, scale) {
  const url = URL.createObjectURL(source), img = new Image();
  try {
    img.src = url; await img.decode();
    const k = Math.min(1, scale(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await (await new Promise(ok => c.toBlob(ok, 'image/jpeg', .8))).arrayBuffer();
  } finally { URL.revokeObjectURL(url); }
}
const photoBytes = async key => { const found = await wait(table('photos', 'readonly').get(key)); return found && found.bytes; };
const jpeg = bytes => new Blob([bytes], {type: 'image/jpeg'});
// Ảnh cho ô nhỏ, cạnh ngắn 320 px: tạo ở lần hiện đầu tiên rồi giữ lại, nằm cạnh ảnh gốc với tên 'small/<tên ảnh>'.
// Làm lần lượt từng ảnh, để trang có nhiều ảnh cũ không mở hết ảnh lớn cùng lúc.
const SMALL = 'small/';
let shrinking = Promise.resolve();
async function smallBytes(name) {
  const ready = await photoBytes(SMALL + name);
  if (ready) return ready;
  const job = shrinking.then(async () => {
    const made = await photoBytes(SMALL + name), full = made || await photoBytes(name);
    if (made || !full) return full;
    try {
      const bytes = await shrink(jpeg(full), (w, h) => 320 / Math.min(w, h));
      await put('photos', SMALL + name, {bytes, at: Date.now()}).catch(() => {}); // máy đầy thì vẫn hiện được
      return bytes;
    } catch { return full; }
  });
  shrinking = job.catch(() => {});
  return job;
}

const Photos = window.Photos = {
  async show(img, name, small) {
    const bytes = await (small ? smallBytes(name) : photoBytes(name));
    if (!bytes) return;
    const url = URL.createObjectURL(jpeg(bytes));
    img.onload = img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  },
  // Thu nhỏ còn tối đa 1600 px mỗi cạnh rồi lưu JPEG.
  async add(file) {
    const bytes = await shrink(file, (w, h) => 1600 / Math.max(w, h)), name = crypto.randomUUID() + '.jpg';
    await put('photos', name, {bytes, at: Date.now()});
    return name;
  },
  // Dọn ảnh không còn thuộc khoản chi nào. Chừa ảnh mới trong ngày vì có thể đang được nhập dở.
  async cleanUp() {
    const used = new Set([store, ...[before, before && before.older].filter(Boolean).map(b => createStore(b.text))].flatMap(s => [...s.photoNames()])), names = await wait(table('photos', 'readonly').getAllKeys());
    for (const n of names) if (!used.has(n.replace(SMALL, '')) && (await wait(table('photos', 'readonly').get(n))).at < Date.now() - DAY) await wait(table('photos', 'readwrite').delete(n));
  }
};

function chooseFile(accept, options, done) {
  const input = Object.assign(document.createElement('input'), {type: 'file', accept, multiple: !!options.multiple});
  if (options.camera) input.setAttribute('capture', 'environment');
  input.style.display = 'none';
  input.onchange = () => { input.remove(); if (input.files.length) done([...input.files]); };
  input.oncancel = () => input.remove();
  document.body.append(input); input.click();
}
async function addPhotos(files, form) {
  onPhotosStart(form);
  const names = [];
  let failed = 0;
  for (const f of files) try { names.push(await Photos.add(f)); } catch { failed++; }
  onPhotos(names, failed, form);
}
// Điện thoại thì mở bảng chia sẻ (có mục Lưu vào Tệp), máy tính thì tải về.
async function give(file, backup) {
  try {
    if (phone && navigator.canShare && navigator.canShare({files: [file]})) await navigator.share({files: [file]});
    else {
      const url = URL.createObjectURL(file), a = Object.assign(document.createElement('a'), {href: url, download: file.name});
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    onSaved(backup ? 'Đã xuất file sao lưu.' : 'Đã xuất file.', backup);
  } catch (e) { if (e.name !== 'AbortError') toast('Không xuất được file. Hãy thử lại.'); }
}

// ----- File sao lưu: zip gồm data.json và thư mục photos, giống bản Android -----
async function exportBackup(name) {
  const entries = [['data.json', new TextEncoder().encode(JSON.stringify({...store.call('state'), device: deviceChoices(), app: 'chitieu', version: 7}))]];
  for (const n of store.photoNames(true)) {
    const p = await wait(table('photos', 'readonly').get(n));
    if (p) entries.push(['photos/' + n, new Uint8Array(p.bytes)]);
  }
  const file = new File(zipParts(entries), name, {type: 'application/zip'});
  // Bảng chia sẻ chỉ mở được ngay sau một lần bấm, nên hỏi lại khi file đã chuẩn bị xong.
  ask('Sao lưu', 'Lưu file', [h('p', {}, 'File sao lưu đã sẵn sàng' + (entries.length > 1 ? ', gồm ' + (entries.length - 1) + ' ảnh' : '') + '. Bấm Lưu file' + (phone ? ', rồi chọn Lưu vào Tệp.' : '.'))], () => { give(file, true); });
}
let incoming;
async function readBackup(file) {
  const bad = 'Đây không phải file sao lưu của app, hoặc file đã hỏng.';
  let data, files, photos = 0;
  try {
    files = openZip(await file.arrayBuffer());
    data = JSON.parse(new TextDecoder().decode(await files.get('data.json')()));
  } catch { return toast(bad); }
  if (data.app !== 'chitieu' || !Array.isArray(data.categories) || !Array.isArray(data.expenses)) return toast(bad);
  if (data.version > 7) return toast('File này do bản app mới hơn tạo ra. Hãy cập nhật app trước.');
  // Chép ảnh vào trước; nếu người dùng không khôi phục thì lần dọn sau sẽ bỏ.
  for (const [path, read] of files) {
    const name = path.slice(7);
    if (!path.startsWith('photos/') || !PHOTO_NAME.test(name)) continue;
    photos++;
    let bytes;
    try { bytes = await read(); } catch { return toast(bad); }
    try { if (!await wait(table('photos', 'readonly').getKey(name))) await put('photos', name, {bytes, at: Date.now()}); }
    catch { return toast('File sao lưu vẫn tốt, nhưng máy không đủ chỗ trống để chép ảnh vào. Hãy xóa bớt ảnh hoặc app rồi thử lại.'); }
  }
  incoming = data;
  onBackup({expenses: data.expenses.length, bills: (data.bills || []).length, events: (data.events || []).length, fixed: (data.fixed || []).length, trips: (data.trips || []).length, photos});
}

// File lịch (.ics) cho app Lịch của iPhone, có báo trước. Giờ ghi theo giờ của máy.
function calendarFile({title, at, repeat, lead, note, plan, day, every = 1}) {
  // Ngày 29 đến 31: tháng nào không có ngày đó thì lấy ngày cuối tháng.
  const monthly = d => 'MONTHLY;' + (every > 1 ? 'INTERVAL=' + every + ';' : '') + 'BYMONTHDAY=' + (d > 28 ? Array.from({length: d - 27}, (_, i) => 28 + i) + ';BYSETPOS=-1' : d);
  const rule = d => ({day: 'DAILY', week: 'WEEKLY', year: d === 29 && at.slice(5, 7) === '02' ? 'YEARLY;BYMONTH=2;BYMONTHDAY=-1' : 'YEARLY'}[repeat] || monthly(d));
  // Hôm sau ngày hẹn. Lịch hằng tháng rơi vào ngày 28 trở đi thì nhắc ngày 1 tháng sau, để tháng nào cũng nằm sau ngày hẹn.
  day = day || +at.slice(8, 10);
  const late = repeat === 'month' && day > 27, after = late ? isoDate(new Date(+at.slice(0, 4), +at.slice(5, 7), 1)) + ' 09:00' : shift(at.slice(0, 10) + ' 09:00', 1);
  const safe = s => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), utc = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const item = (name, start, before, about, length, d) => ['BEGIN:VEVENT', 'UID:' + crypto.randomUUID(), 'DTSTAMP:' + utc, 'DTSTART:' + start.replace(/[-:]/g, '').replace(' ', 'T') + '00', 'DURATION:' + length,
    'SUMMARY:' + safe(name), about && 'DESCRIPTION:' + safe(about), repeat && 'RRULE:FREQ=' + rule(d),
    ...(before >= 0 ? ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + safe(name), 'TRIGGER:-PT' + before + 'M', 'END:VALARM'] : []), 'END:VEVENT'];
  // Lịch có dự kiến chi thì thêm một mục sáng hôm sau, để nhắc ghi chi tiêu.
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Chi tieu//VI', ...item(title, at, lead, note, 'PT1H', day),
    ...(plan > 0 ? item('Ghi chi tiêu: ' + title, after, 0, alertMoney('Dự kiến ', plan) + 'Mở app Chi tiêu để ghi số thật.', 'PT15M', late ? 1 : day + 1) : []), 'END:VCALENDAR'].filter(Boolean);
  // Mỗi dòng tối đa 75 byte; phần dài xuống dòng và thụt một dấu cách.
  const fold = line => { let out = '', size = 0; for (const c of line) { const n = new TextEncoder().encode(c).length; if (size + n > 74) { out += '\r\n '; size = 1; } out += c; size += n; } return out; };
  return lines.map(fold).join('\r\n') + '\r\n';
}

const night = matchMedia('(prefers-color-scheme: dark)');
const themeNow = () => { const mode = localStorage.theme || 'light'; return {mode, dark: mode === 'dark' || mode === 'auto' && night.matches, large: localStorage.large === 'true', look: localStorage.look || '', tint: localStorage.tint || '', art: localStorage.art || '', cap: localStorage.cap || '', veil: localStorage.veil !== 'false'}; };
night.addEventListener('change', () => { if (themeNow().mode === 'auto') onTheme(night.matches); });

// Lựa chọn hiển thị, đi kèm file sao lưu. Mã PIN thì không.
const deviceChoices = () => { const {mode, large, look, tint, art, cap, veil} = themeNow(); return {mode, large, look, tint, art, cap, veil}; };
function applyDevice(d) {
  if (d && ['light', 'dark', 'auto'].includes(d.mode)) actions.setTheme({mode: d.mode, large: !!d.large, look: String(d.look || ''), tint: String(d.tint || ''), ...(d.art != null && {art: String(d.art)}), cap: String(d.cap || ''), veil: d.veil !== false});
}
const actions = {
  // iPhone không cho app đọc thông báo của app khác.
  notifyStatus: () => ({supported: false, reader: false, enabled: false, silent: true, granted: false, on: 0}), notices: () => [], noticesDone: () => true,
  scans: () => localStorage.scans || '', saveScans({text}) { localStorage.scans = text; return true; },
  theme: themeNow,
  // Mã PIN là của riêng máy này nên không nằm trong file sao lưu.
  lock: () => ({on: !!localStorage.pin, pin: localStorage.pin || '', misses: +localStorage.misses || 0, waitUntil: +localStorage.waitUntil || 0}),
  setLock({pin}) { localStorage.pin = pin; return actions.lock(); },
  pinMisses({misses, waitUntil}) { Object.assign(localStorage, {misses, waitUntil}); return true; },
  // Chỉ đổi những phần có trong a.
  setTheme({mode = localStorage.theme || 'light', large = localStorage.large || false, look = localStorage.look || '', tint = localStorage.tint || '', art = localStorage.art || '', cap = localStorage.cap || '', veil = themeNow().veil}) { Object.assign(localStorage, {theme: mode, large, look, tint, art, cap, veil}); return themeNow(); },
  saveFile(a) { give(new File([a.base64 ? Uint8Array.from(atob(a.content), c => c.charCodeAt(0)) : a.content], a.name, {type: a.mime}), false); return true; },
  // Mở thẳng file lịch: Safari hiện bảng Thêm vào Lịch. Bảng chia sẻ thì chỉ xem trước, không có nút Thêm.
  addToCalendar(a) {
    const url = URL.createObjectURL(new Blob([calendarFile(a)], {type: 'text/calendar;charset=utf-8'})), link = Object.assign(document.createElement('a'), {href: url});
    if (!ios) link.download = 'lich-hen.ics';
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  },
  shareText({text}) {
    if (navigator.share) navigator.share({text}).catch(() => {});
    else navigator.clipboard.writeText(text).then(() => toast('Đã chép lời nhắc, bạn dán vào tin nhắn để gửi.'), () => toast('Không chép được lời nhắc.'));
    return true;
  },
  exportBackup(a) { exportBackup(a.name).catch(() => toast('Không tạo được file sao lưu.')); return true; },
  pickBackup() { chooseFile('.zip,application/zip', {}, files => readBackup(files[0])); return true; },
  restoreBackup() {
    const old = store.call('state'), kept = pointNow('restore');
    const n = store.call('restoreBackup', incoming);
    // Sổ trống, hoặc chưa đổi gì từ lần khôi phục trước (đang thử nhiều file), thì giữ nguyên bản cũ hơn.
    if (['expenses', 'bills', 'trips', 'events', 'fixed'].some(k => old[k].length) && !(before && before.mark === markOf(old))) keepPoint(kept);
    if (before) before = {...before, mark: markOf(store.call('state'))};
    applyDevice(incoming.device); incoming = null; persist(); return n;
  },
  import(a) { const kept = pointNow('import'), n = store.call('import', a); keepPoint(kept); persist(); return n; },
  restorePoint: () => before && {kind: before.kind || 'restore', at: before.at, expenses: before.expenses},
  undoRestore() {
    if (!before) throw new UserError('Bản giữ lại không còn nữa.');
    store = createStore(before.text); if (before.kind !== 'import') applyDevice(before.device);
    before = before.older || null; persist();
    return store.call('state').expenses.length;
  },
  // Chỉ nhận JPEG, PNG thì iPhone tự đổi ảnh HEIC sang JPEG khi đưa vào.
  takePhoto({form}) { chooseFile('image/jpeg,image/png', {camera: true}, files => addPhotos(files, form)); return true; },
  pickPhotos({form}) { chooseFile('image/jpeg,image/png', {multiple: true}, files => addPhotos(files, form)); return true; }
};
window.Native = {call(method, args) {
  try {
    const a = JSON.parse(args);
    if (Object.hasOwn(actions, method)) return JSON.stringify({ok: true, data: actions[method](a)});
    const data = store.call(method, a);
    if (method !== 'state') persist();
    return JSON.stringify({ok: true, data});
  } catch (e) {
    return JSON.stringify({ok: false, error: e instanceof UserError ? e.message : 'Có lỗi khi đọc hoặc ghi dữ liệu: ' + e.message});
  }
}};
