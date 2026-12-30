// Giữ sẵn app trong máy để mở được khi không có mạng. Chỉ chứa mã của app, không chứa dữ liệu chi tiêu.
'use strict';
const CACHE = 'chitieu-32faf0924065', FILES = ["./", "app.css", "app.js", "book.js", "boot.js", "calendar.js", "filter.js", "fixed.js", "help.js", "icon-180.png", "icon-512.png", "lock.js", "logic.js", "manifest.webmanifest", "native.js", "notice.js", "plan.js", "report.js", "scan.js", "split.js", "start.js", "store.js", "tables.js", "theme.js", "trip.js", "views.js", "web.css", "xlsx.js"], READER = 'chitieu-doc-anh-18e805a318bc';
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(async f => {
  // Kèm số hiệu bản để trang web không trả về file cũ còn nằm trên đường truyền.
  const got = await fetch(f + '?v=32faf0924065', {cache: 'reload'});
  if (!got.ok) throw Error(f);
  await c.put(f, got);
}))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('chitieu-') && k !== CACHE && k !== READER).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Bộ đọc chữ trong ảnh: tải lần đầu rồi giữ lại.
  if (e.request.url.startsWith(new URL('ocr/', registration.scope).href)) return e.respondWith(caches.open(READER).then(async c => {
    const hit = await c.match(e.request.url);
    if (hit) return hit;
    const got = await fetch(e.request.url);
    if (got.ok) await c.put(e.request.url, got.clone()).catch(() => {}); // máy đầy thì vẫn đọc được lần này
    return got;
  }));
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(key)).then(hit => hit || fetch(e.request)));
});
