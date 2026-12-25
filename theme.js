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
// Lựa chọn riêng của máy này: {mode: chế độ đã chọn, dark: đang hiện nền tối hay không, large: chữ lớn, look: cách xem Sổ chi, tint: mẫu màu, art: hình nền, veil: ẩn số tiền khi mở app, cap: mức tối đa của một ô tiền}
let theme;
// Hình nền sau các trang: [tên, hàm vẽ]. Vẽ bằng SVG theo màu chủ đạo nên tự đổi theo màu và sáng tối. id: để mã trong mỗi hình không trùng nhau.
const ART_ICONS = ['<circle cx="12" cy="12" r="9"/><path d="M14.500 7v8M12 9h5M14.500 13a2.700 2.700 0 11-2-2.600M9 18h6"/>', '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>', '<path d="M5 9h12v6a5 5 0 01-5 5h-2a5 5 0 01-5-5zM17 10h2a2 2 0 010 5h-2M9 3v3M13 3v3"/>',
  '<path d="M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H4zM4 7l11-4v4M16 13h4"/>', '<path d="M5 8h14l1 12H4zM9 8V6a3 3 0 016 0v2"/>', '<path d="M5 20C4 10 10 4 20 4c0 10-6 16-15 16zM5 20l8-9"/>'];
const artWave = (y, a, o) => `<path d="M0 ${y}C65 ${y - a} 130 ${y - a} 195 ${y}S325 ${y + a} 390 ${y}V844H0Z" opacity="${o}"/>`;
const artGlow = (id, n, color, o) => `<radialGradient id="${id}${n}"><stop offset="0" stop-color="${color}" stop-opacity="${o}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
const artTile = (id, size, inner) => `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${inner}</pattern>`;
// Dãy nhà, mỗi nhà là [chiều rộng, đỉnh]; mỗi nhà một mảng cửa sổ, lit là số cửa sáng đèn trong 7 cửa.
const artHouses = (list, o) => `<path d="M0 844${list.map(([w, y]) => `V${y}h${w}`).join('')}V844Z" opacity="${o}"/>`;
const artWindows = (list, lit) => { let x = 0, on = '', off = '', n = 0; list.forEach(([w, y]) => { const c = Math.floor((w - 6) / 11), pad = (w - c * 11 + 5) / 2; for (let r = y + 12; r < 800; r += 15) for (let i = 0; i < c; i++) { const d = `M${x + pad + i * 11} ${r}h6v8h-6z`; n = n * 5 + 3 & 1023; n % 7 < lit ? on += d : off += d; } x += w; }); return `<path d="${off}" opacity=".08"/><g class="sun"><path d="${on}" fill="var(--near)" opacity=".48"/></g>`; };
// Tàu lá: nhánh cong từ a tới b, uốn về phía c, lá nhỏ mọc hai bên và ngắn dần về ngọn.
const artFrond = ([ax, ay], [cx, cy], [bx, by], size, o) => {
  let out = '';
  for (let i = 1; i <= 15; i++) {
    const t = i / 15, u = 1 - t, x = u * u * ax + 2 * u * t * cx + t * t * bx, y = u * u * ay + 2 * u * t * cy + t * t * by, turn = Math.atan2(u * (cy - ay) + t * (by - cy), u * (cx - ax) + t * (bx - cx)) * 57.3, l = size * Math.sin(Math.PI * (.2 + .7 * t));
    for (const side of [1, -1]) out += `<path d="M0 0Q${(l * .45).toFixed(1)} ${(-l * .17).toFixed(1)} ${l.toFixed(1)} 0Q${(l * .45).toFixed(1)} ${(l * .17).toFixed(1)} 0 0Z" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(turn + side * (64 - 36 * t)).toFixed(1)})"/>`;
  }
  return `<g opacity="${o}">${out}<path class="outline" d="M${ax} ${ay}Q${cx} ${cy} ${bx} ${by}"/></g>`;
};
// Cành nhỏ dần: từ a tới b, uốn về phía c; (dx, dy) là nửa bề dày ở gốc, (ex, ey) ở ngọn. Các cành gặp nhau phải để (dx, dy) cùng một bên, không thì chỗ gặp bị hở.
const artTwig = ([ax, ay], [cx, cy], [bx, by], dx, dy, ex = 0, ey = 0) => { const mx = (dx + ex) / 2, my = (dy + ey) / 2; return `M${ax - dx} ${ay - dy}Q${cx - mx} ${cy - my} ${bx - ex} ${by - ey}L${bx + ex} ${by + ey}Q${cx + mx} ${cy + my} ${ax + dx} ${ay + dy}Z`; };
const artPetal = 'M0 0C-10-5-10-17-3-20L0-17 3-20C10-17 10-5 0 0Z', FIVE = [0, 72, 144, 216, 288];
// Hoa vẽ một lớp màu nền trang trước để cành không lộ qua cánh.
const artFlower = (x, y, size, turn) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${['fill="var(--page)"', 'opacity=".25"'].map(look => `<g ${look}>${FIVE.map(a => `<path d="${artPetal}" transform="rotate(${a})"/>`).join('')}</g>`).join('')}<g fill="var(--near)" class="sun">${FIVE.map(a => `<path d="M-.5 0L-.4-8H.4L.5 0ZM0-10a1.500 1.500 0 010 3 1.500 1.500 0 010-3Z" transform="rotate(${a + 36})"/>`).join('')}<circle r="2.400"/></g></g>`;
const artBud = (x, y, turn) => `<path d="M0 0C-6-4-5-13 0-16 5-13 6-4 0 0Z" transform="translate(${x} ${y}) rotate(${turn})" opacity=".28"/>`;
const ARTS = {
  glow: ['Quầng màu', id => `<defs>${artGlow(id, 1, 'var(--accent)', .3)}${artGlow(id, 2, 'var(--to)', .22)}</defs><ellipse cx="390" cy="0" rx="340" ry="340" fill="url(#${id}1)"/><ellipse cx="0" cy="405" rx="300" ry="320" fill="url(#${id}2)"/><ellipse cx="390" cy="844" rx="340" ry="330" fill="url(#${id}1)"/>`],
  waves: ['Sóng', () => '<g transform="translate(0 844) scale(1 -1)">' + artWave(610, 30, .05) + artWave(665, -26, .06) + artWave(725, 22, .07) + '</g>' + artWave(590, 34, .06) + artWave(660, -28, .08) + artWave(730, 24, .1)],
  hills: ['Đồi và mặt trời', () => { const m = 'M0 660L60 600 105 640 170 570 240 650 300 610 390 670V844H0Z'; return `<g class="sun" fill="var(--near)"><circle cx="290" cy="585" r="70" opacity=".16"/><circle cx="290" cy="585" r="44" opacity=".5"/></g><path d="${m}" fill="var(--page)"/><path d="${m}" opacity=".12"/><path d="M0 690C100 630 180 700 260 670S360 640 390 655V844H0Z" opacity=".11"/><path d="M0 760C80 725 170 775 250 745S350 715 390 725V844H0Z" opacity=".12"/>`; }],
  dots: ['Chấm bi', id => `<defs>${artTile(id, 16, '<circle cx="8" cy="8" r="1.700" opacity=".22"/>')}</defs><rect width="100%" height="100%" fill="url(#${id})"/>`, true],
  grid: ['Giấy kẻ ô', id => `<defs>${artTile(id, 24, '<path d="M0 23h24v1H0z" opacity=".13"/><path d="M23 0h1v24h-1z" opacity=".08"/>')}</defs><rect width="100%" height="100%" fill="url(#${id})"/><rect x="9" width="1" height="100%" fill="var(--bad)" opacity=".3"/>`, true],
  icons: ['Đồ chi tiêu', () => { let out = ''; for (let r = 0; r < 13; r++) for (let c = 0; c < 6; c++) out += `<g transform="translate(${c * 76 - 20 + (r % 2 ? 38 : 0)} ${r * 66 + 4}) rotate(${(r * 31 + c * 17) % 45 - 22} 12 12) scale(1.150)">${ART_ICONS[(c + (r >> 1) * 2 + (r % 2 ? 3 : 0) + (r >> 2)) % 6]}</g>`; return '<g class="outline" opacity=".19">' + out + '</g>'; }],
  city: ['Thành phố', () => { const back = [[52, 640], [38, 560], [44, 655], [30, 590], [36, 515], [54, 630], [40, 575], [30, 520], [66, 648]], front = [[34, 700], [46, 642], [28, 715], [52, 608], [30, 678], [44, 706], [58, 628], [26, 690], [42, 650], [30, 704]];
    return `<g class="sun" fill="var(--near)"><circle cx="86" cy="500" r="58" opacity=".14"/><circle cx="86" cy="500" r="34" opacity=".5"/></g>` + artHouses(back, .1) + '<path d="M187 515v-34h2v34zM305 520l12-26 13 26zM69 560h4v-22h-4z" opacity=".1"/>' + artHouses(front, .15) + '<path d="M132 608v-26h3v26zM204 706l22-18 22 18zM248 628h58l-8-12h-42z" opacity=".15"/>' + artWindows(front, 2); }],
  stars: ['Trời sao', id => { let n = 11, out = ''; const next = max => (n = n * 16807 % 2147483647) % max; for (let i = 0; i < 120; i++) out += `<circle cx="${next(390)}" cy="${next(844)}" r="${(6 + next(12)) / 10}" opacity="${(25 + next(35)) / 100}"/>`;
    for (const [x, y, s] of [[8, 30, 1], [120, 28, .8], [382, 214, 1.2], [6, 276, 1.1], [205, 276, .8], [384, 420, 1], [5, 520, 1.3], [383, 640, 1.2], [90, 700, 1], [8, 742, .9]]) out += `<path d="M0-11Q1.500-1.500 11 0 1.500 1.500 0 11-1.500 1.500-11 0-1.500-1.500 0-11Z" transform="translate(${x} ${y}) scale(${s})" opacity=".45"/>`;
    return `<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".26"/><stop offset=".75" stop-color="var(--to)" stop-opacity=".04"/></linearGradient></defs><rect width="390" height="844" fill="url(#${id})"/>${out}<path class="outline" d="M150 560L196 538 236 556 282 548 300 592 356 588 350 540 282 548" opacity=".3"/><g opacity=".6">${[[150, 560], [196, 538], [236, 556], [282, 548], [300, 592], [356, 588], [350, 540]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3"/>`).join('')}</g><path d="M21 12.800A9 9 0 1111.200 3a7 7 0 009.800 9.800Z" transform="translate(28 600) scale(4.600)" fill="var(--near)" opacity=".55" class="sun"/>`; }],
  leaves: ['Lá cây', () => artFrond([400, 860], [330, 640], [150, 560], 92, .13) + artFrond([-10, 850], [60, 700], [40, 480], 84, .12) + artFrond([402, 470], [370, 330], [250, 262], 66, .12) + artFrond([-12, 330], [40, 230], [130, 206], 58, .11) + artFrond([402, 130], [360, 40], [230, 14], 60, .12) + artFrond([-10, 110], [30, 40], [120, 6], 50, .1)],
  bloom: ['Cành hoa', () => { let out = `<path opacity=".27" d="${[[[396, 452], [310, 520], [290, 640], 3, 4, 2.5, .5], [[290, 640], [276, 720], [178, 758], 2.5, .5], [[321, 542], [270, 516], [206, 548], 1, 2], [[300, 592], [350, 624], [358, 694], -1, -2], [[281, 670], [240, 654], [196, 672], 0, 2],
      [[-6, 318], [50, 250], [58, 170], 4, 3], [[40, 246], [90, 226], [126, 240], 1, 2], [[396, 80], [340, 24], [262, 22], 2, 4], [[-6, 640], [30, 610], [44, 560], 2, 2]].map(t => artTwig(...t)).join('')}"/>`;
    for (const f of [[178, 758, 1.05, 10], [246, 728, 1.3, 40], [282, 668, .85, 5], [206, 548, 1.15, 60], [270, 527, .8, 25], [312, 556, 1.4, 14], [358, 694, 1.1, 0], [372, 478, 1.25, 50], [344, 632, .75, 33], [58, 170, 1, 30], [10, 298, 1.3, 44], [126, 240, .9, 15], [262, 22, .9, 10], [366, 54, 1.2, 33], [318, 28, .75, 60], [44, 560, 1.05, 20], [6, 630, .8, 50]]) out += artFlower(...f);
    for (const b of [[196, 672, -80], [226, 660, -20], [214, 745, 20], [238, 533, -10], [352, 660, 80], [388, 536, 40], [48, 214, -60], [84, 229, 10], [288, 21, -160], [24, 600, 60]]) out += artBud(...b);
    for (const [x, y, r] of [[8, 420, 30], [98, 640, 200], [140, 596, 120], [6, 720, 300], [96, 744, 20], [384, 330, 45], [384, 752, 150], [200, 340, 260], [382, 214, 100], [150, 30, 70]]) out += `<path d="${artPetal}" transform="translate(${x} ${y}) rotate(${r}) scale(.7)" opacity=".2"/>`;
    return out; }],
  tiles: ['Gạch bông', id => { const turn = (list, inner) => list.map(a => `<g transform="rotate(${a} 32 32)">${inner}</g>`).join('');
    return `<defs>${artTile(id, 64, '<g opacity=".11">' + turn([0, 90, 180, 270], '<path d="M32 30Q25 22 32 8 39 22 32 30Z"/><path d="M0 22A22 22 0 0022 0H17A17 17 0 010 17Z"/><path d="M0 0H9A9 9 0 010 9Z"/>') + '</g><g opacity=".07">' + turn([45, 135, 225, 315], '<path d="M32 30Q23 20 32 4 41 20 32 30Z"/>') + '</g><path d="M0 0H64V1H1V64H0Z" opacity=".12"/>')}</defs><rect width="100%" height="100%" fill="url(#${id})"/>`; }, true]};
let artCount = 0;
// Mẫu lặp lại (chấm bi, kẻ ô) giữ nguyên cỡ; mẫu có hình thì phóng cho vừa khung, canh theo đáy.
const artSvg = (key, small) => { const [, draw, plain] = ARTS[key]; return `<svg class="art" aria-hidden="true" ${plain ? small ? 'viewBox="0 0 130 280" preserveAspectRatio="xMidYMax slice"' : '' : 'viewBox="0 0 390 844" preserveAspectRatio="xMidYMax slice"'}>${draw('art' + ++artCount)}</svg>`; };
function drawArt() {
  const key = theme && Object.hasOwn(ARTS, theme.art || '') ? theme.art : '', old = document.getElementById('art');
  if (!document.body || (old ? old.dataset.key : '') === key) return;
  if (old) old.remove();
  if (key) document.body.append(Object.assign(document.createElement('div'), {id: 'art', innerHTML: artSvg(key)})), document.getElementById('art').dataset.key = key;
  document.documentElement.classList.toggle('drawn', !!key);
}
addEventListener('DOMContentLoaded', drawArt);
function showTheme(t) {
  theme = t; const tint = TINTS[t.tint] ? t.tint : ''; document.documentElement.dataset.tint = tint; document.documentElement.classList.toggle('dark', t.dark); document.documentElement.classList.toggle('large', !!t.large);
  drawArt();
  const bar = document.querySelector('meta[name=theme-color]'); // chỉ có ở bản web
  if (bar) bar.content = TINTS[tint][t.dark ? 3 : 2];
}
showTheme(JSON.parse(Native.call('theme', '{}')).data);
// Phần gốc gọi khi điện thoại đổi giữa sáng và tối.
window.onTheme = dark => showTheme({...theme, dark});
