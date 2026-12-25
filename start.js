// Mọi phần đã nạp xong: đọc dữ liệu và hiện trang đầu.
'use strict';
try { reload(); } catch (e) { $('view').replaceChildren(h('p', {className: 'empty'}, 'Không mở được dữ liệu: ' + e.message)); }
if (lock.old) movePin();
