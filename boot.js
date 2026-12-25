// Mở kho dữ liệu trước, rồi mới nạp giao diện.
'use strict';
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const load = src => new Promise((ok, no) => document.body.append(Object.assign(document.createElement('script'), {src, onload: ok, onerror: no})));

// Bàn phím iPhone che nửa dưới màn hình; thu hộp thoại lại để nút Lưu luôn nhìn thấy.
function followKeyboard() {
  const v = window.visualViewport, root = document.documentElement.style;
  if (!v) return;
  const fit = () => {
    const open = v.scale === 1 && innerHeight - v.height > 80;
    root.setProperty('--shown', open ? v.height + 'px' : '100%'); root.setProperty('--from', open ? v.offsetTop + 'px' : '0px');
  };
  v.addEventListener('resize', fit); v.addEventListener('scroll', fit);
}

async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  // Safari và app trên màn hình chính giữ dữ liệu riêng, nên không cho nhập trong Safari để khỏi nhập nhầm chỗ.
  if (ios && !installed) { document.getElementById('install').hidden = false; return; }
  try {
    await openDatabase(); await loadStore();
  } catch {
    document.getElementById('view').textContent = 'Không mở được kho dữ liệu trên máy này. Nếu đang duyệt ở chế độ riêng tư, hãy tắt đi rồi mở lại.';
    return;
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  store.call('purge', {}); persist();
  for (const f of ['lock.js', 'app.js', 'calendar.js', 'report.js', 'filter.js', 'views.js', 'notice.js', 'plan.js', 'split.js', 'fixed.js', 'trip.js', 'help.js', 'scan.js', 'start.js']) await load(f);
  followKeyboard();
  Photos.cleanUp().catch(() => {});
  // App mở ở hai chỗ thì chỗ cũ lấy lại dữ liệu mới nhất khi quay lại.
  document.addEventListener('visibilitychange', async () => {
    // Đang bật khóa thì không để nội dung hiện trong màn hình chuyển app.
    document.documentElement.classList.toggle('away', document.hidden && lock.on);
    if (document.visibilityState !== 'visible') return;
    await writing;
    if (unwritten) return persist(); // trong app đang có khoản chưa ghi được xuống máy, không được đọc đè lên
    const latest = () => wait(table('data', 'readonly').get('main'));
    const main = await latest().catch(async () => { await openDatabase(); return latest(); });
    if (main && main.revision > revision) { await loadStore(); reload(); }
  });
}
boot();
