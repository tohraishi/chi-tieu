// Chế độ sáng, tối và cỡ chữ. Nạp trong <head> để mở app ở chế độ tối không bị nháy trắng.
'use strict';
const THEMES = {'Sáng': 'light', 'Tối': 'dark', 'Theo máy': 'auto'};
// Mẫu màu chủ đạo: [tên, màu mẫu, nền trang khi sáng, nền trang khi tối]. Các màu còn lại của mẫu nằm ở cuối app.css.
const TINTS = {
  '': ['Xanh lá', '#007e54', '#eef5f1', '#0c1210'], blue: ['Xanh dương', '#1d5fc4', '#f0f4fa', '#0c0f12'],
  purple: ['Tím', '#6a3fc9', '#f3f0fa', '#0e0c12'],
  pink: ['Hồng', '#b32873', '#faf0f5', '#120c10'],
  orange: ['Cam', '#a84600', '#faf4f0', '#120f0c'],
  slate: ['Xám than', '#3d4a5c', '#f3f5f7', '#0e0f10']};
// Lựa chọn riêng của máy này: {mode: chế độ đã chọn, dark: đang hiện nền tối hay không, large: chữ lớn, look: cách xem Sổ chi, tint: mẫu màu, veil: ẩn số tiền khi mở app, cap: mức tối đa của một ô tiền}
let theme;
function showTheme(t) {
  theme = t; const tint = TINTS[t.tint] ? t.tint : ''; document.documentElement.dataset.tint = tint; document.documentElement.classList.toggle('dark', t.dark); document.documentElement.classList.toggle('large', !!t.large);
  const bar = document.querySelector('meta[name=theme-color]'); // chỉ có ở bản web
  if (bar) bar.content = TINTS[tint][t.dark ? 3 : 2];
}
showTheme(JSON.parse(Native.call('theme', '{}')).data);
// Phần gốc gọi khi điện thoại đổi giữa sáng và tối.
window.onTheme = dark => showTheme({...theme, dark});
