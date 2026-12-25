// Đọc file Excel ngay trong app, không cần mạng.
'use strict';
// Mở file zip: tên -> hàm đọc nội dung ra ArrayBuffer. Trả về null nếu không phải zip.
function openZip(buffer) {
  const dv = new DataView(buffer), u8 = new Uint8Array(buffer), files = new Map();
  let end = buffer.byteLength - 22;
  while (end >= 0 && dv.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return null;
  let p = dv.getUint32(end + 16, true);
  for (let i = dv.getUint16(end + 10, true); i > 0; i--) {
    const nameLen = dv.getUint16(p + 28, true), at = dv.getUint32(p + 42, true), packed = dv.getUint16(p + 10, true) !== 0;
    const data = u8.subarray(at + 30 + dv.getUint16(at + 26, true) + dv.getUint16(at + 28, true)).subarray(0, dv.getUint32(p + 20, true));
    files.set(new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen)), () => {
      const stream = new Blob([data]).stream();
      return new Response(packed ? stream.pipeThrough(new DecompressionStream('deflate-raw')) : stream).arrayBuffer();
    });
    p += 46 + nameLen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  return files;
}
// Tạo file zip: entries là [tên, Uint8Array], trả về các đoạn byte nối tiếp nhau. Không nén, vì ảnh JPEG đã nén sẵn.
const CRC = Uint32Array.from({length: 256}, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? n >>> 1 ^ 0xEDB88320 : n >>> 1; return n; });
const crc32 = bytes => { let c = -1; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ c >>> 8; return ~c >>> 0; };
function zipParts(entries) {
  const parts = [], central = [];
  let at = 0;
  const block = (size, fill) => { const v = new DataView(new ArrayBuffer(size)); fill((p, n) => v.setUint16(p, n, true), (p, n) => v.setUint32(p, n, true)); return new Uint8Array(v.buffer); };
  for (const [title, bytes] of entries) {
    const name = new TextEncoder().encode(title), crc = crc32(bytes);
    const same = (u16, u32, p) => { u16(p, 20); u16(p + 2, 0x800); u16(p + 8, 0x21); u32(p + 10, crc); u32(p + 14, bytes.length); u32(p + 18, bytes.length); u16(p + 22, name.length); };
    const start = at;
    parts.push(block(30, (u16, u32) => { u32(0, 0x04034b50); same(u16, u32, 4); }), name, bytes);
    central.push(block(46, (u16, u32) => { u32(0, 0x02014b50); u16(4, 20); same(u16, u32, 6); u32(42, start); }), name);
    at += 30 + name.length + bytes.length;
  }
  const size = central.reduce((s, x) => s + x.length, 0);
  return [...parts, ...central, block(22, (u16, u32) => { u32(0, 0x06054b50); u16(8, entries.length); u16(10, entries.length); u32(12, size); u32(16, at); })];
}
async function readXlsx(buffer) {
  const files = openZip(buffer);
  if (!files) throw new Error('Đây không phải file Excel (.xlsx).');
  const xml = async name => files.has(name) ? new DOMParser().parseFromString(new TextDecoder().decode(await files.get(name)()), 'application/xml') : null;
  const tags = (node, t) => [...node.getElementsByTagNameNS('*', t)];
  // Bỏ phần phiên âm (rPh), chỉ lấy chữ hiển thị.
  const text = n => tags(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const book = await xml('xl/workbook.xml'), rels = await xml('xl/_rels/workbook.xml.rels');
  if (!book || !rels) throw new Error('Đây không phải file Excel (.xlsx).');
  const strings = await xml('xl/sharedStrings.xml'), shared = strings ? tags(strings, 'si').map(text) : [];
  const targets = new Map(tags(rels, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const out = [];
  for (const s of tags(book, 'sheet')) {
    const id = [...s.attributes].find(a => a.localName === 'id' && a.prefix).value, t = targets.get(id);
    const doc = await xml(t.startsWith('/') ? t.slice(1) : 'xl/' + t);
    if (!doc) continue;
    const rows = [], place = ref => { const [, col, row] = ref.match(/^([A-Z]+)(\d+)$/); return [[...col].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1, +row]; };
    let row = 0, x = -1;
    for (const line of tags(doc, 'row')) { row = +line.getAttribute('r') || row + 1; x = -1; for (const c of tags(line, 'c')) {
      const ref = c.getAttribute('r'), type = c.getAttribute('t'); x = ref ? place(ref)[0] : x + 1;
      const v = tags(c, 'v')[0];
      const value = type === 'inlineStr' ? text(c) : !v ? '' : type === 's' ? shared[+v.textContent] : type === 'str' || type === 'e' ? v.textContent : +v.textContent;
      if (value === '') continue;
      (rows[row - 1] ||= [])[x] = value;
    } }
    // Ô gộp: chỉ ghi lại vùng, phần đọc khoản chi tự điền cho cột ngày.
    const merges = tags(doc, 'mergeCell').map(m => m.getAttribute('ref').split(':').map(place)).filter(m => m.length === 2);
    out.push({name: s.getAttribute('name'), rows, merges, hidden: /hidden/i.test(s.getAttribute('state') || '')});
  }
  return out;
}

const clean = v => v == null ? '' : String(v).normalize('NFC').trim();

// File cũ của app ghi ngày bằng dấu gạch chéo, file mới ghi bằng dấu chấm; nhận cả hai.
function cellDate(v) {
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date((Math.floor(v) - 25569) * 864e5).toISOString().slice(0, 10);
  const iso = clean(v).match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/), m = iso ? [0, iso[3], 0, iso[2], iso[1]] : clean(v).match(/^(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?:\s.*)?$/);
  if (!m) return null;
  const s = m[4].padStart(4, '20') + '-' + pad(m[3]) + '-' + pad(m[1]), d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s ? s : null;
}

// Tìm bảng theo tên cột, vì người dùng có thể đã đổi tên sheet hoặc thứ tự cột.
function findTable(sheets, ...needed) {
  for (const s of sheets) for (let i = 0; i < Math.min(s.rows.length, 15); i++) {
    const head = Array.from(s.rows[i] || [], clean), at = needed.map(re => head.findIndex(h => re.test(h)));
    if (at.every(x => x >= 0)) return {rows: s.rows.slice(i + 1), sheet: s, from: i + 1, head, col: re => head.findIndex(h => re.test(h))};
  }
  return null;
}

// Số tiền gõ thành chữ: 65.000, 65,000, 65.000 đ, 65.000,00, 65k, 1,5 triệu. Không hiểu được thì trả về nguyên chữ.
function cellAmount(v) {
  if (typeof v !== 'string') return v;
  let s = clean(v).toLowerCase().replace(/\s|vnđ|vnd|đồng|₫/g, '').replace(/đ$/, '');
  const unit = (s.match(/(k|nghìn|ngàn|tr|triệu)$/) || [''])[0], times = !unit ? 1 : /^[kn]/.test(unit) ? 1e3 : 1e6;
  s = s.slice(0, s.length - unit.length);
  // Dấu ngăn nhóm ba số và dấu của phần lẻ phải khác nhau; phần lẻ của đồng thì bỏ.
  const m = s.match(/^(\d{1,3}(?:([.,])\d{3})(?:\2\d{3})*)(?:([.,])\d{1,2})?$/);
  const n = /^\d+$/.test(s) ? +s : m && m[2] !== m[3] ? +m[1].replace(/[.,]/g, '') : (unit ? /^\d+[.,]\d{1,2}$/ : /^\d{4,}[.,]\d{1,2}$/).test(s) ? +s.replace(',', '.') : NaN;
  return isNaN(n) ? v : Math.round(n * times);
}
function parseBook(sheets) {
  const more = parseTables(sheets), needed = [/^Ngày$/i, /^Mục chi$/i, /^Số tiền/i];
  // File của app chỉ có một sheet khoản chi. File tự làm thì mỗi tháng có thể là một sheet.
  const tables = (more.own ? [findTable(sheets, ...needed)] : sheets.filter(s => !s.hidden).map(s => findTable([s], ...needed))).filter(Boolean), t = tables[0];
  if (!t && !more.found) throw new Error('Không thấy bảng nào đọc được. File cần có các cột Ngày, Mục chi và Số tiền, hoặc là file do app xuất ra.');
  const columns = t => ({date: t.col(/^Ngày$/i), description: t.col(/^Mô tả$/i), category: t.col(/^Mục chi$/i), amount: t.col(/^Số tiền/i),
    method: t.col(/^Phương thức$/i), kind: t.col(/^Tính chất$/i), note: t.col(/^Ghi chú$/i), refund: t.col(/^Đã được hoàn \(đ\)$/i)});
  const rows = [], skipped = [];
  for (const t of tables) { const c = columns(t);
  (t.sheet.merges || []).forEach(([[x1, y1], [x2, y2]]) => { if (x1 <= c.date && c.date <= x2) for (let y = y1; y < y2; y++) if (t.sheet.rows[y]) t.sheet.rows[y][c.date] = (t.sheet.rows[y1 - 1] || [])[x1]; });
  t.rows.forEach(r => {
    if (!r) return;
    const raw = cellAmount(r[c.amount]), date = cellDate(r[c.date]);
    if (raw == null && !clean(r[c.category]) && !clean(r[c.description])) return;
    if (!date || typeof raw !== 'number' || !(raw > 0)) { skipped.push(r); return; }
    const e = {date, amount: raw};
    ['description', 'category', 'method', 'kind', 'note'].forEach(k => e[k] = c[k] < 0 ? '' : clean(r[c[k]]));
    e.category ||= 'Khác'; if (c.refund >= 0 && r[c.refund] > 0) e.refund = Math.round(r[c.refund]);
    rows.push(e);
  }); }
  const b = findTable(sheets, /^Mục chi$/i, /^Nhóm$/i, /^Ngân sách \/ tháng$/i), categories = more.categories || [];
  if (b && !more.categories) for (const r of b.rows) {
    const name = clean((r || [])[b.col(/^Mục chi$/i)]), group = clean((r || [])[b.col(/^Nhóm$/i)]);
    if (name && GROUPS.includes(group)) categories.push({name, group, budget: +r[b.col(/^Ngân sách \/ tháng$/i)] || 0});
  }
  let income = null;
  for (const s of sheets) for (const r of s.rows) {
    const i = (r || []).findIndex(v => /^Thu nhập tháng:?$/i.test(clean(v)));
    if (i >= 0 && typeof r[i + 1] === 'number') income = r[i + 1];
  }
  // Nếu phần lớn số tiền dưới 10.000 thì gần như chắc chắn sheet ghi theo nghìn đồng.
  const sorted = rows.map(r => r.amount).sort((x, y) => x - y);
  return {...more, rows, skipped: skipped.length + more.bad, categories, income, thousands: !more.own && rows.length > 0 && sorted[sorted.length >> 1] < 10000};
}

function scaleBook(b, thousands) {
  const k = thousands ? 1000 : 1, f = n => Math.round(n * k);
  return {...b, rows: b.rows.map(r => ({...r, amount: f(r.amount)})), categories: b.categories.map(c => ({...c, budget: f(c.budget)})), income: b.income == null ? null : f(b.income)};
}
