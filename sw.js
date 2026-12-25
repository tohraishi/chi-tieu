// Giữ sẵn app trong máy để mở được khi không có mạng. Chỉ chứa mã của app, không chứa dữ liệu chi tiêu.
'use strict';
const CACHE = 'chitieu-19eb93d52bef', FILES = ["./", "app.css", "app.js", "book.js", "boot.js", "calendar.js", "filter.js", "fixed.js", "help.js", "icon-180.png", "icon-512.png", "lock.js", "logic.js", "manifest.webmanifest", "native.js", "notice.js", "plan.js", "report.js", "split.js", "start.js", "store.js", "tables.js", "theme.js", "trip.js", "views.js", "web.css", "xlsx.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('chitieu-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(key)).then(hit => hit || fetch(e.request)));
});
