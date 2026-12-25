// Khóa app bằng mã PIN 4 số, chỉ lưu bản băm. Khóa chỉ che màn hình chứ không mã hóa dữ liệu.
// Android có thể mở thêm bằng vân tay do phần gốc hỏi. Bản web không gọi được vân tay một cách chắc chắn nên chỉ có mã PIN.
'use strict';
const lockCall = (method, a = {}) => { const r = JSON.parse(Native.call(method, JSON.stringify(a))); if (!r.ok) throw new Error(r.error); return r.data; };
const PIN = 4, RELOCK = 60000;
let lock = lockCall('lock'); // {on, pin: 'muối:băm mã:băm câu trả lời:câu hỏi', finger: đang dùng vân tay, reader: '' máy không có, 'none' chưa cài vân tay, 'ok', old: đang dùng kiểu khóa của bản cũ}
let typed = '', onPin = null, misses = lock.misses || 0, waitUntil = lock.waitUntil || 0, leftAt = 0;
const $l = id => document.getElementById(id);
// Hộp thoại mở sau cùng nằm trên cùng. Đánh số lúc mở, vì vị trí trong trang không cho biết cái nào mở sau.
{ const show = HTMLDialogElement.prototype.showModal; let count = 0; HTMLDialogElement.prototype.showModal = function () { if (!this.open) { show.call(this); this.order = ++count; } }; }
const topDialog = () => [...document.querySelectorAll('dialog[open]')].sort((a, b) => a.order - b.order).pop();

async function hashPin(code, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 200000}, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const samePin = async code => { const [salt, hash] = lock.pin.split(':'); return await hashPin(code, salt) === hash; };
const question = () => lock.pin.split(':').slice(3).join(':');
// "05/03/1998" giống "5-3-1998", "Trường Kim Đồng" giống "truong kim dong".
const answerKey = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(w => w.replace(/^0+(?=\d)/, '')).join(' ');
// Mã PIN và câu trả lời dùng chung bộ đếm: sai 5 lần thì chờ 30 giây. Phần gốc giữ bộ đếm này, để đóng app mở lại vẫn phải chờ.
const REST = 30000;
const resting = () => { const rest = Math.ceil(Math.min(waitUntil - Date.now(), REST) / 1000); return rest > 0 ? 'Sai quá nhiều lần. Thử lại sau ' + rest + ' giây.' : ''; };
const keepMisses = () => lockCall('pinMisses', {misses, waitUntil});
function missed(text) { if (++misses >= 5) { misses = 0; waitUntil = Date.now() + REST; } keepMisses(); return resting() || text; }
function passed() { if (misses || waitUntil) { misses = waitUntil = 0; keepMisses(); } }

function drawDots() { $l('lockDots').replaceChildren(...Array.from({length: PIN}, (_, i) => Object.assign(document.createElement('i'), {className: i < typed.length ? 'on' : ''}))); $l('lockDots').ariaLabel = 'Đã nhập ' + typed.length + ' trên ' + PIN + ' số'; }
// Hiện màn hình nhập mã; done(mã) chạy khi đủ số. Có back thì hiện nút Hủy.
function askPin(title, done, back) {
  document.documentElement.classList.add('locked');
  onPin = done; onTop(); $l('lockTitle').textContent = title; $l('lockNote').textContent = '';
  $l('lockCancel').hidden = !back; $l('lockForgot').hidden = !!back || !lock.on; $l('lockFinger').style.visibility = !back && lock.finger ? '' : 'hidden'; showAnswer(false); $l('lockCancel').onclick = () => { closePin(); back(); };
  typed = ''; drawDots();
}
// Chuyển giữa bàn phím số và câu hỏi bảo mật.
function showAnswer(on) { $l('lockAsk').hidden = !on; $l('lockKeys').hidden = $l('lockDots').hidden = on; $l('lockAnswer').value = ''; }
$l('lockForgot').onclick = () => {
  showAnswer(true); $l('lockForgot').hidden = true; $l('lockTitle').textContent = 'Trả lời câu hỏi bảo mật'; $l('lockNote').textContent = ''; $l('lockQuestion').textContent = question();
  $l('lockCancel').hidden = false; $l('lockCancel').onclick = lockNow; $l('lockAnswer').focus();
};
$l('lockAsk').onsubmit = async e => {
  e.preventDefault();
  const [salt, , answer] = lock.pin.split(':'), text = answerKey($l('lockAnswer').value);
  if (!text || resting()) { $l('lockNote').textContent = resting() || 'Hãy nhập câu trả lời.'; return; }
  if (await hashPin(text, salt) !== answer) { $l('lockNote').textContent = missed('Câu trả lời chưa đúng.'); return; }
  passed();
  choosePin('Đã đặt mã PIN mới.', async code => [salt, await hashPin(code, salt), answer, question()].join(':'), lockNow);
};
// Hộp thoại mở sau cùng mới bấm được, nên màn hình khóa phải luôn là hộp thoại trên cùng.
function onTop() { $l('lock').close(); $l('lock').showModal(); }
new MutationObserver(all => { if (onPin && all.some(m => m.target.open && m.target.id !== 'lock')) onTop(); }).observe(document.body, {subtree: true, attributeFilter: ['open']});
$l('lock').oncancel = e => e.preventDefault();
$l('lock').onclose = () => { if (onPin && !$l('lock').open) $l('lock').showModal(); };
function closePin() { onPin = null; typed = ''; $l('lock').close(); document.documentElement.classList.remove('locked'); }
async function press(key) {
  if (!onPin || typed.length === PIN) return;
  if (resting()) { $l('lockNote').textContent = resting(); return; }
  typed = key === 'back' ? typed.slice(0, -1) : typed + key; drawDots();
  if (typed.length === PIN) { const run = onPin, code = typed; await run(code); }
}
function wrongPin(text) { typed = ''; drawDots(); $l('lockNote').textContent = text; }
function lockNow() {
  if (!lock.on) return;
  askPin('Nhập mã PIN', async code => {
    if (await samePin(code)) { passed(); closePin(); return; }
    wrongPin(missed('Mã PIN chưa đúng.'));
  });
  if (lock.finger) lockCall('askFinger');
}
// Phần gốc gọi khi vân tay đúng. Đang đặt lại mã thì onPin là việc khác nên vẫn mở được, vì đã đúng chủ máy.
window.onFinger = () => { if (onPin && lock.finger) { passed(); closePin(); } };
$l('lockKeys').replaceChildren(...['1', '2', '3', '4', '5', '6', '7', '8', '9', 'finger', '0', 'back'].map(k => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = k === 'back' ? '⌫' : k; b.ariaLabel = k === 'back' ? 'Xóa một số' : k; b.onclick = () => press(k);
  if (k === 'finger') { b.id = 'lockFinger'; b.ariaLabel = 'Dùng vân tay'; b.onclick = () => lockCall('askFinger'); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 9a8 8 0 0 1 14 0M4.500 14v-1a7.500 7.500 0 0 1 15 0v2M7.500 18v-5a4.500 4.500 0 0 1 9 0v3c0 1 .2 2 .5 3M10.500 20.500c-.3-1-.5-2-.5-3.500v-4a2 2 0 0 1 4 0v4c0 1.500.3 3 .8 4"/></svg>'; }
  return b;
}));
addEventListener('keydown', e => { if (!onPin || !$l('lockAsk').hidden) return; if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('back'); e.preventDefault(); });
// Rời app quá một phút thì ẩn số tiền và khóa lại; chụp ảnh hay chọn file nhanh thì không phải nhập lại.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) leftAt = Date.now();
  else if (leftAt && Date.now() - leftAt > RELOCK) {
    if (theme.veil === true && !veiled) veil(true);
    if (!onPin) lockNow();
  }
});

// ----- Màn hình Khóa app trong Cài đặt -----
const QUESTIONS = ['Trường tiểu học của bạn tên gì?', 'Biệt danh lúc nhỏ của bạn là gì?', 'Con vật đầu tiên bạn nuôi tên gì?', 'Ngày sinh của bạn?'];
function lockRow() {
  return row('Khóa app', !lock.on ? 'Hỏi mã PIN khi mở app' : lock.finger ? 'Mã PIN và vân tay' : 'Mã PIN 4 số', lock.on ? 'Bật' : 'Tắt', pinLock);
}
const pinOf = (id, name) => { const v = $l(id).value; if (!/^\d{4}$/.test(v)) throw new Error(name + ' phải đủ ' + PIN + ' số.'); return v; };
// Bật vân tay thì phần gốc hỏi vân tay một lần cho chắc, xong gọi onLock với trạng thái mới.
const setFinger = on => { lock = lockCall('setFinger', {on}); };
window.onLock = now => { const on = now.finger && !lock.finger; lock = now; render(); if (on) toast('Đã bật mở khóa bằng vân tay.'); };
function drawFinger() {
  $l('pinFingerRow').hidden = !lock.reader; $l('pinFinger').disabled = lock.reader !== 'ok';
  $l('pinFinger').checked = lock.on ? !!lock.finger : lock.reader === 'ok';
  $l('pinFingerHint').textContent = lock.reader === 'none' ? 'Điện thoại chưa cài vân tay. Hãy thêm vân tay trong Cài đặt của máy trước.' : '';
}
// Lần đầu thì tạo mã; đã có mã thì cũng chỗ này đổi mã, bật tắt vân tay. Câu hỏi bảo mật chỉ hỏi lúc tạo.
function pinLock() {
  const had = lock.on, OWN = 'Tự đặt câu hỏi', d = $l('pin'), err = d.querySelector('.err');
  let q = QUESTIONS[0];
  $l('pinTitle').textContent = had ? 'Khóa app' : 'Tạo mã PIN';
  $l('pinHint').textContent = had ? 'Muốn đổi mã PIN thì nhập mã hiện tại rồi nhập mã mới.' : 'App hỏi mã này khi mở, và khi bạn rời app quá 1 phút.';
  $l('pinOldRow').hidden = $l('pinOff').hidden = !had; $l('pinNewText').textContent = had ? 'Mã PIN mới' : 'Mã PIN';
  for (const id of ['pinOld', 'pinNew', 'pinAgain', 'pinAnswer']) $l(id).value = '';
  $l('pinQuestion').hidden = had; $l('pinOwn').value = ''; $l('pinOwn').hidden = true;
  optionField($l('pinAsk'), 'Câu hỏi khi quên mã PIN', [...QUESTIONS, OWN], q, v => { q = v; $l('pinOwn').hidden = v !== OWN; });
  drawFinger();
  const guard = async () => { if (resting()) throw new Error(resting()); if (!await samePin(pinOf('pinOld', 'Mã PIN hiện tại'))) throw new Error(missed('Mã PIN hiện tại chưa đúng.')); passed(); };
  let busy = false;
  const act = async job => { if (busy) return; busy = true; err.textContent = ''; try { const text = await job(); d.close(); render(); if (text) toast(text); } catch (x) { err.textContent = x.message; } busy = false; };
  d.oninput = e => { err.textContent = ''; if (e.target.classList.contains('pin')) e.target.value = e.target.value.replace(/\D/g, ''); };
  $l('pinOff').onclick = () => act(async () => { await guard(); lock = lockCall('setLock', {pin: ''}); return 'Đã tắt khóa app.'; });
  d.querySelector('form').onsubmit = e => {
    e.preventDefault();
    act(async () => {
      const box = $l('pinFinger'), finger = !!lock.reader && !box.disabled && box.checked, turn = finger !== !!lock.finger;
      if (had && !['pinOld', 'pinNew', 'pinAgain'].some(id => $l(id).value)) {
        if (!turn) return 'Không có gì thay đổi.';
        setFinger(finger); return finger ? '' : 'Đã tắt mở khóa bằng vân tay.';
      }
      if (had) await guard();
      const code = pinOf('pinNew', had ? 'Mã PIN mới' : 'Mã PIN');
      if ($l('pinAgain').value !== code) throw new Error('Hai lần nhập mã PIN không giống nhau.');
      if (had) {
        const [salt, , answer] = lock.pin.split(':');
        lock = lockCall('setLock', {pin: [salt, await hashPin(code, salt), answer, question()].join(':')});
        if (turn) setFinger(finger);
        return 'Đã đổi mã PIN.';
      }
      const text = q === OWN ? $l('pinOwn').value.trim() : q, key = answerKey($l('pinAnswer').value);
      if (!text) throw new Error('Hãy nhập câu hỏi.');
      if (key.length < 2) throw new Error('Hãy nhập câu trả lời, ít nhất 2 ký tự.');
      const salt = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
      const pin = [salt, await hashPin(code, salt), await hashPin(key, salt), text].join(':');
      lock = lockCall('setLock', {pin});
      if (finger) setFinger(true);
      return 'Đã bật khóa app.';
    });
  };
  err.textContent = ''; d.showModal(); d.querySelector('.body').scrollTop = 0; document.activeElement.blur();
}
// Bản cũ mở khóa bằng khóa của điện thoại, chưa có mã PIN riêng: mời tạo mã, không tạo thì khóa tắt.
function movePin() { lock = lockCall('setLock', {pin: ''}); pinLock(); $l('pinHint').textContent = 'Khóa app nay dùng mã PIN riêng. Hãy tạo mã để tiếp tục khóa app.'; }
// Chọn mã PIN rồi nhập lại lần nữa; make(mã) trả về chuỗi để lưu.
function choosePin(message, make, back) {
  askPin('Chọn mã PIN ' + PIN + ' số', code => {
    askPin('Nhập lại mã PIN', async again => {
      if (again !== code) { choosePin(message, make, back); $l('lockNote').textContent = 'Hai lần nhập không giống nhau, hãy chọn lại.'; return; }
      lock = lockCall('setLock', {pin: await make(code)}); closePin(); render(); toast(message);
    }, back);
  }, back);
}
lockNow();
