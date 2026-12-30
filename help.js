// Hướng dẫn sử dụng, mở từ Cài đặt > Dữ liệu. Danh sách phần ở #help, bấm một phần thì mở #helpPart.
// Đổi tên nút hay cách dùng ở màn hình nào thì sửa luôn phần đó ở đây.
'use strict';
// Mỗi phần: [tên, dòng tóm tắt, biểu tượng, các việc]. Mỗi việc: [tên việc, các bước, lưu ý, true nếu là liệt kê chứ không phải các bước]. Chữ trong ** ** là tên nút, được in đậm.
// Phần khác nhau giữa Android và iPhone thì xét theo notify, nên lập danh sách lúc mở.
function helpParts() {
  const android = notify.supported, reads = notify.reader;
  return [
    ['Bắt đầu nhanh', 'Các nút chính và vài bước đầu tiên', 'M13 3L5 14h6l-1 7 8-11h-6z', [
      ['Bốn mục ở thanh dưới', ['**Sổ chi**: mọi khoản chi theo từng ngày.', '**Chia tiền**: hóa đơn chung, ai nợ ai, chuyến đi.', '**Tổng quan**: xem theo tháng, theo năm và đặt ngân sách.', '**Cài đặt**: giao diện, khóa app, sao lưu.'], '', true],
      ['Nút dấu + ở giữa', ['Ở **Sổ chi**, **Tổng quan**, **Cài đặt**: ghi một khoản chi.', 'Ở **Chia tiền**: thêm hóa đơn chung.', 'Ở **Chia tiền** > **Chuyến đi**: tạo chuyến đi. Đang mở một chuyến thì thêm khoản hoặc thêm người vào chuyến đó.'], '', true],
      ['Nên làm gì khi mới dùng', ['Bấm **+** để ghi khoản chi đầu tiên.', 'Vào **Tổng quan** > **Ngân sách**, nhập thu nhập và ngân sách từng mục.', 'Cũng ở đó, mở **Khoản cố định** và thêm tiền trọ, internet...', 'Vào **Cài đặt** > **Sao lưu** để giữ một bản dự phòng.']],
      ['Bấm nhầm thì làm sao', ['Sau khi xóa, bỏ qua hoặc đánh dấu đã trả, một thông báo nhỏ hiện ra trong khoảng 8 giây.', 'Bấm **Hoàn tác** trên thông báo đó để lấy lại.', 'Quá 8 giây thì thứ đã xóa nằm ở **Cài đặt** > **Vừa xóa**. Đánh dấu nhầm đã trả thì mở lại khoản đó, bấm **Bỏ đánh dấu**.', ...(reads ? ['Thông báo đã bỏ qua quá 8 giây thì không lấy lại được, bạn ghi tay bằng nút **+**.'] : []), 'Đang nhập dở mà bấm **Đóng**, app hỏi lại trước khi bỏ.'], '', true],
    ]],
    ['Ghi khoản chi', 'Ghi mới, sửa, xóa, ảnh hóa đơn', 'M12 5v14M5 12h14', [
      ['Ghi một khoản mới', ['Bấm **+** ở Sổ chi.', 'Nhập **Mô tả**, ví dụ: Ăn sáng.', 'Nhập **Số tiền** và chọn **Mục chi**.', 'Xem lại ngày và cách trả, rồi bấm **Lưu**.'], 'Ngày đó đã có khoản cùng tên và số tiền thì app nhắc nhẹ để bạn khỏi ghi trùng.'],
      ['Nhập số tiền cho nhanh', ['Đơn vị mặc định là nghìn đồng: gõ 65 là 65.000 đ.', 'Bấm vào đơn vị cạnh ô số để đổi sang đồng hoặc triệu đồng.', 'Bấm **+10k**, **+50k**... để cộng dồn vào số đang có.']],
      ['Ghi lại khoản đã từng ghi', ['Gõ vài chữ đầu của mô tả cũ.', 'Bấm vào gợi ý hiện bên dưới, app điền luôn số tiền, mục chi và cách trả. Đã gõ số tiền rồi thì app giữ số bạn gõ.']],
      ['Thêm ghi chú và ảnh hóa đơn', ['Mở **Thêm chi tiết** ở cuối form.', 'Nhập **Ghi chú**, hoặc bấm **Chụp ảnh** / **Chọn từ thư viện**.', 'Bấm vào ảnh để xem lớn, bấm thêm lần nữa để phóng to. Bấm **Gỡ ảnh** nếu chọn nhầm.']],
      ['Ghi trước một khoản sắp chi', ['Ghi như bình thường và chọn ngày sau hôm nay.', 'Khoản đó có nhãn **Sắp chi**, tới ngày mới tính vào **Đã chi**.', 'Phần chi được mỗi ngày và thu nhập còn lại ở **Tổng quan** đã trừ trước khoản này.'], '', true],
      ['Khoản lặp lại hằng tháng', ['Mở **Thêm chi tiết**, tích **Lặp lại hằng tháng** rồi lưu.', 'App thêm khoản đó vào Khoản cố định và nhắc đúng ngày mỗi tháng.']],
      ['Được hoàn tiền', ['Bấm vào khoản đó trong Sổ chi, bấm **Được hoàn tiền**.', 'Nhập tổng số đã được hoàn rồi bấm **Lưu**. App chỉ còn tính phần chênh.'], 'Tiền hoàn trừ vào đúng ngày của khoản chi. Hoàn đủ thì khoản đó được bỏ khỏi sổ, lấy lại được trong **Vừa xóa**. Khoản chia từ hóa đơn chung thì nhập ở hóa đơn đó.'],
      ...(android ? [['Ghi nhanh từ màn hình chính', ['Nhấn giữ biểu tượng Chi tiêu trên màn hình điện thoại.', 'Chọn **Ghi khoản chi** để vào thẳng form.']]] : []),
      ['Sửa hoặc xóa', ['Bấm vào khoản đó trong Sổ chi.', 'Sửa rồi bấm **Lưu**, hoặc bấm **Xóa khoản chi này**.'], 'Khoản có dòng "Chia từ..." thuộc một hóa đơn chung. Bấm vào sẽ mở hóa đơn đó, xóa hóa đơn thì khoản chi cũng mất theo.'],
    ]],
    ['Xem và tìm trong Sổ chi', 'Đổi tháng, tìm, lọc, lịch, biểu đồ', 'M10.500 4a6.500 6.500 0 100 13 6.500 6.500 0 000-13zM15.500 15.500L20 20', [
      ['Đổi tháng', ['Bấm mũi tên hai bên tên tháng ở thẻ đầu trang.']],
      ['Tìm khoản chi', ['Gõ vào ô **Tìm khoản chi**, có dấu hay không dấu đều được.', 'App tìm trong mô tả và ghi chú. Gõ đủ tên mục chi thì hiện mọi khoản của mục đó.'], 'App chỉ tìm trong thời gian đang xem. Muốn tìm hết thì bấm **Lọc** và chọn **Tất cả**.'],
      ['Lọc', ['Bấm **Lọc**.', 'Chọn thời gian (ngày, tháng, năm, khoảng, tất cả), mục chi và khoảng tiền.', 'Bấm **Xem ... khoản**.', 'Điều kiện đang lọc hiện dưới ô tìm, bấm vào để bỏ từng cái. Muốn bỏ hết thì mở **Lọc**, bấm **Xóa lọc**, rồi bấm **Xem ... khoản**.']],
      ['Xem dạng lịch hoặc biểu đồ', ['Bấm nút nhỏ bên phải nút **Lọc**.', 'Chọn **Danh sách**, **Lịch** hoặc **Biểu đồ**.', 'Ở Lịch, ô đậm hơn là ngày chi nhiều hơn. Bấm vào ngày để xem các khoản.', 'Ở Biểu đồ, bấm vào một cột để xem riêng thời gian đó, bấm vào mục chi để xem từng khoản.']],
    ]],
    ['Khoản chờ ghi', 'Những khoản app nhắc bạn ghi vào sổ', 'M4 13l3-8h10l3 8v6H4zM4 13h5l1 2h4l1-2h5', [
      ['Có những gì trong đó', ['Khoản cố định đã đến ngày trả.', 'Lịch hẹn đã qua, có dự kiến chi mà chưa ghi.', ...(reads ? ['Khoản đọc từ thông báo MoMo, ngân hàng, nếu bạn đã bật.'] : []), 'Khoản đọc từ ảnh lịch sử giao dịch.'], '', true],
      ['Ghi hoặc bỏ qua', ['Ở Sổ chi, bấm **Khoản chờ ghi**.', 'Bấm **Ghi** để vào sổ ngay. Nút **Sửa và ghi** hoặc **Nhập số tiền** mở form để bạn điền số thật.', 'Khoản đọc từ ' + (reads ? 'thông báo hoặc ảnh' : 'ảnh') + ' mà chưa rõ mục chi thì bấm **Chọn mục** trước. Muốn đổi mục chi thì bấm biểu tượng bên trái.', 'Bấm **Bỏ qua** nếu không muốn ghi.', 'Có từ hai khoản đủ thông tin thì ghi một lượt được bằng nút **Ghi ... khoản** ở dưới.']],
      ['Dòng nhắc có hình tam giác', ['"Có thể trùng với...": ' + (reads ? 'ví và ngân hàng cùng báo một khoản, thông báo và ảnh có cùng một khoản, hoặc ' : '') + 'sổ đã có khoản giống vậy.', '"Sổ đã có khoản cùng số tiền trong ngày" và "Ảnh khác cũng có một khoản giống hệt": có thể là khoản đã ghi, cũng có thể là hai lần mua khác nhau.', '"Chưa đọc chắc số tiền hoặc ngày": mở ảnh ra so lại trước khi ghi.', 'Trùng thật thì bấm **Bỏ qua**, không trùng thì bấm **Ghi**.'], '', true],
      ['Khi đã ghi hết', ['Nút đổi thành dấu tích và chữ "Đã hết", không cần làm gì thêm.']],
    ]],
    ['Lịch hẹn', 'Đặt hẹn, nhắc trước, dự kiến chi', CALENDAR, [
      ['Thêm lịch hẹn', ['Ở Sổ chi, bấm ô lịch hẹn cạnh **Khoản chờ ghi**.', 'Muốn đặt sẵn ngày thì bấm ngày đó trên lịch trước.', 'Bấm **Thêm lịch hẹn**, nhập tên, ngày và giờ.', 'Chọn báo trước bao lâu và có lặp lại mỗi ngày, tuần, tháng hoặc năm không.', 'Nhập **Dự kiến chi** nếu có, rồi bấm **Lưu**.']],
      ['Xem lịch của một ngày', ['Ngày có hẹn có chấm màu bên dưới. Bấm vào để xem lịch của ngày đó.', 'Bấm **Xem tất cả** để quay lại.', 'Danh sách **Đã qua** hiện 5 lịch gần nhất, bấm **Xem thêm** để xem lịch cũ hơn.']],
      ['Sửa hoặc xóa', ['Bấm vào lịch trong danh sách. Thẻ lớn trên cùng chỉ để xem.', 'Sửa rồi bấm **Lưu**, hoặc bấm **Xóa lịch hẹn này**.'], 'Với lịch lặp lại, xóa là mất cả chuỗi.'],
      ['Ghi khoản chi cho lịch hẹn', ['Mở lịch, bấm **Ghi khoản chi cho lịch này**. App lưu lịch rồi điền sẵn tên, số tiền và ghi chú, bạn sửa lại số thật rồi lưu.', 'Lịch có dự kiến chi thì qua ngày hẹn sẽ tự vào **Khoản chờ ghi**' + (android ? ', và điện thoại hỏi lúc 9 giờ sáng hôm sau' : '') + '. Lịch lặp lại thì mỗi lần chưa ghi là một dòng, tối đa 4 lần gần nhất.'], 'Ghi trước ngày hẹn thì app coi như đã ghi, không nhắc lại. Chi thêm thì sửa khoản đó trong Sổ chi.'],
      ['Vì sao có lịch không sửa được', ['Lịch đã qua và đã ghi chi có nhãn **Đã ghi chi**, chỉ xem lại được.', 'Nếu ghi nhầm, xóa khoản chi đó trong Sổ chi thì lịch sửa được trở lại.']],
      ...(android ? [] : [['Để iPhone báo đúng giờ', ['Khi app đóng, iPhone chỉ báo được qua app Lịch của máy.', 'Lưu lịch hẹn xong, bấm **Thêm vào Lịch** rồi chọn Thêm.', 'Nếu sau này đổi giờ hoặc xóa, nhớ sửa cả trong app Lịch.']]]),
    ]],
    ['Khoản cố định', 'Tiền trọ, internet, học phí, bảo hiểm', SIGNS.back, [
      ['Thêm khoản cố định', ['Vào **Tổng quan** > **Ngân sách** > **Khoản cố định**.', 'Bấm **Thêm khoản**, nhập tên, số tiền, mục chi và ngày trả.', 'Khoản trả theo quý, 6 tháng hoặc năm thì đổi **Mỗi tháng** thành kỳ đó, rồi chọn tháng trả.', 'Số tiền mỗi kỳ một khác thì để trống.', 'Bấm **Lưu**.'], 'Ngày trả của kỳ này đã qua thì app bắt đầu nhắc từ kỳ sau.'],
      ['Khi đến ngày trả', ['Khoản đó tự vào **Khoản chờ ghi** ở Sổ chi.' + (android ? ' Điện thoại báo lúc 9 giờ sáng.' : ''), 'Bấm **Ghi**, hoặc **Nhập số tiền** nếu bạn để trống số tiền.', 'Kỳ nào không trả thì bấm **Bỏ qua**.'], 'Ghi nhầm thì xóa khoản chi đó trong Sổ chi, app sẽ nhắc lại kỳ đó.'],
      ['Trả trước ngày', ['Bấm vào khoản trong danh sách **Khoản cố định**.', 'Bấm **Ghi khoản này ngay**, xem lại số tiền rồi bấm **Lưu**. Kỳ này app không nhắc khoản đó nữa.'], 'Khoản trả theo quý hoặc năm ghi trước được từ tháng liền trước.'],
      ['Sửa hoặc dừng nhắc', ['Bấm vào khoản trong danh sách **Khoản cố định**.', 'Sửa rồi bấm **Lưu**, hoặc bấm **Xóa khoản này**. Các khoản đã ghi vào sổ vẫn còn.']],
      ...(android ? [] : [['Để iPhone báo đúng ngày', ['Lưu xong, bấm **Thêm vào Lịch** để app Lịch của máy nhắc hằng tháng.']]]),
    ]],
    ['Chia tiền với bạn bè', 'Hóa đơn chung, ai nợ ai, nhắc trả tiền', CREW, [
      ['Bạn trả trước cho cả nhóm', ['Vào **Chia tiền**, bấm **+**, chọn **Tôi trả trước**.', 'Nhập mô tả và số tiền cả hóa đơn.', 'Thêm tên bạn bè ở phần **Chia cho**.', 'Ô để trống thì chia đều. Ai trả số riêng thì nhập vào ô của người đó.', 'Bấm **Lưu**. Phần của bạn tự vào Sổ chi nếu đang tích ô ghi vào sổ.'], 'Bạn không ăn chung thì bấm dấu x cạnh "Tôi" để bỏ phần của mình. Đã lỡ ghi cả hóa đơn vào Sổ chi thì app hỏi có bỏ khoản đó không, để khỏi tính hai lần.'],
      ['Bạn bè trả hộ bạn', ['Bấm **+**, chọn **Bạn bè trả hộ**, nhập tên người trả hộ.', 'Chọn **Cả hóa đơn**, nhập tổng số tiền rồi thêm người ở phần **Chia cho**. App tự tính phần bạn nợ.', 'Chỉ biết phần mình thì chọn **Phần của tôi** và nhập số đó.', 'Người trả hộ đang thiếu bạn thì app tích sẵn ô bù trừ và trừ luôn khi lưu. Không muốn thì bỏ tích.', 'Người khác trong danh sách đang thiếu bạn thì có ô để nhờ họ trả người trả hộ thay bạn. Hai người đó đồng ý rồi hãy tích.', 'Bấm **Lưu**.', 'Khoản này nằm ở **Hóa đơn** và **Tôi nợ**. Trả đủ phần mình rồi thì bấm **Đã trả**, hóa đơn chuyển sang **Đã xong**.', 'Mới trả một ít thì bấm vào khoản đó, bấm **Trả một phần** và nhập số tiền. App giữ lại phần còn nợ.'], 'Đánh dấu nhầm thì mở lại khoản đó và bấm **Bỏ đánh dấu**.'],
      ['Hóa đơn chung được hoàn tiền', ['Mở hóa đơn, bấm **Được hoàn tiền**.', 'Nhập tổng số cả nhóm được hoàn, app giảm phần của mọi người theo cùng tỉ lệ.', 'Xem lại các phần rồi bấm **Lưu**. Phần của bạn trong Sổ chi cũng giảm theo.'], 'Ai đã trả theo số cũ thì app báo cần đưa lại người đó bao nhiêu. Hoàn đủ cả hóa đơn thì hóa đơn được bỏ khỏi sổ.'],
      ['Khi bạn bè trả tiền', ['Ở **Bạn bè**, bấm **Đã trả** cạnh tên nếu người đó trả hết.', 'Trả trọn vài hóa đơn thì bấm vào tên, bỏ tích những hóa đơn chưa trả, rồi bấm **Đã trả**.', 'Chỉ đưa trước một ít thì bấm vào tên, bấm **Nhận một phần** và nhập số tiền. App trừ vào hóa đơn cũ nhất trước.', 'Đánh dấu nhầm thì mở lại tên đó và bấm **Bỏ đánh dấu**.']],
      ['Bù trừ khi hai bên nợ nhau', ['Bấm vào tên bạn ở **Bạn bè** rồi bấm **Bù trừ**, hoặc bấm dòng **Bù trừ với...** ở **Tôi nợ**.', 'App tính phần còn lại và ai trả ai. Bấm **Gửi tin nhắn cho...** nếu muốn báo bạn.', 'Trả xong phần đó thì bấm **Đã nhận tiền** hoặc **Đã trả tiền**. Mọi khoản giữa hai người được đánh dấu đã trả.'], 'Lỡ bấm nhầm thì bấm **Hoàn tác** trên thông báo.'],
      ['Gửi lời nhắc', ['Bấm vào tên bạn ở **Bạn bè**.', 'Chọn những hóa đơn cần nhắc, bấm **Gửi lời nhắc**.', 'Chọn Zalo, Messenger hoặc app khác để gửi.'], 'App chỉ soạn sẵn nội dung, bạn là người bấm gửi.'],
      ['Tự thêm số tài khoản vào lời nhắc', ['Vào **Cài đặt** > **Thông tin nhận tiền**.', 'Nhập ngân hàng hoặc ví, số tài khoản và tên người nhận, rồi bấm **Lưu**.'], 'Phần này có trong lời nhắc, tin nhắn bù trừ và tin nhắn chuyến đi khi người khác cần trả bạn. File sao lưu cũng có thông tin này.'],
      ['Hẹn giờ nhắc', ['Bấm vào tên bạn, bấm **Hẹn giờ nhắc**.', 'Chọn ngày, giờ và có lặp lại không, rồi bấm **Lưu**.', android ? 'Tới giờ điện thoại báo, bạn bấm vào thông báo để gửi lời nhắc.' : 'Bấm **Thêm vào Lịch** khi app hỏi, để iPhone báo đúng giờ.', 'Muốn dừng thì mở lại và bấm **Bỏ lịch**.']],
      ['Xem lại khoản đã xong', ['Dưới ô tìm có hai nút, ví dụ **Còn thiếu** và **Đã trả đủ**. Bấm để chuyển qua lại.', 'Bấm vào hóa đơn trong tab **Hóa đơn** để xem, sửa hoặc xóa.']],
      ['Tìm và lọc', ['Gõ tên bạn hoặc tên hóa đơn vào ô tìm, có dấu hay không dấu đều được.', 'Bấm **Lọc** để chọn thời gian và tên. Dùng được cho cả bốn tab.']],
      ['Đổi tên, gộp, xóa bạn bè', ['Ở **Bạn bè**, bấm nút hình người cạnh **Đã trả đủ**.', 'Bấm vào tên để đổi. Nhập trùng tên người khác thì app hỏi gộp hai tên thành một.', 'Bấm **Xóa** để app không gợi ý tên đó nữa, hóa đơn cũ vẫn còn.'], 'Người còn nợ, hoặc đang ở trong chuyến đi chưa chốt, thì chưa xóa được.'],
    ]],
    ['Chuyến đi', 'Dự chi, thu quỹ, chia tiền sau chuyến', ICONS['Du lịch'], [
      ['Tạo chuyến đi', ['Vào **Chia tiền** > **Chuyến đi**, bấm **+**.', 'Nhập tên, ngày đi, ngày về và thêm người đi cùng.', 'Chọn **Thủ quỹ** là người giữ tiền, rồi bấm **Lưu**.']],
      ['Lên dự chi', ['Mở chuyến, ở tab **Dự chi** bấm **+**.', 'Nhập khoản dự kiến, chọn tính cho cả nhóm hay mỗi người.', 'Thẻ đầu trang cho biết mỗi người cần đóng khoảng bao nhiêu.']],
      ['Thu quỹ', ['Ở tab **Thu quỹ**, bấm **Đã đóng** khi ai đó đóng đủ.', 'Đóng một phần thì bấm vào tên và nhập ở **Ghi thêm lần đóng**.', 'Bấm **+** ở tab này để thêm người. Đổi thủ quỹ ở nút đầu danh sách.'], 'Ai không phải đóng thì bấm vào tên và nhập 0 ở **Dự thu từ người này**. Người đi từ giữa chuyến: lúc thêm bằng nút **+**, bỏ dấu ở dòng **Tính cả vào ... khoản cả nhóm đã chi**.'],
      ['Ghi khoản đã chi', ['Ở tab **Dự chi**, bấm **Ghi chi** cạnh khoản đã dự tính.', 'Hoặc ở tab **Đã chi**, bấm **+** để ghi khoản mới.', 'Chọn ai chi và chia cho những ai, rồi bấm **Lưu**.', 'Phần **Tạm tính** bên dưới cho biết ai đưa thêm, ai nhận lại.']],
      ['Gửi cho nhóm, xuất bảng tính', ['Các nút này nằm ở tab **Chia sẻ** của chuyến đi.', '**Gửi kế hoạch**: tin nhắn về dự chi và tiền đóng quỹ. Nút này hiện khi chuyến chưa chốt và đã có dự chi.', '**Gửi kết quả**: tin nhắn về khoản đã chi và cách chia. Nút này hiện khi đã có khoản chi.', '**Xuất Google Sheets**: tạo file bảng tính để bạn đưa lên Drive cho cả nhóm xem.'], '', true],
      ['Chốt chuyến đi', ['Đi về, vào tab **Đã chi**, bấm **Chốt chuyến đi**.', 'Phần của bạn vào Sổ chi, đúng tháng đã chi. Tiền còn thiếu vào **Bạn bè** hoặc **Tôi nợ**.', 'Cần sửa thì bấm **Mở lại**, app rút các khoản đã ghi ra.'], 'Nếu thủ quỹ là người khác, app chỉ theo dõi khoản giữa bạn và thủ quỹ.'],
      ['Sửa hoặc xóa chuyến', ['Mở chuyến, bấm hình bút chì ở góc trên.', 'Sửa rồi bấm **Lưu**, hoặc bấm **Xóa chuyến đi này**.'], 'Chuyến đã chốt thì bấm **Mở lại** trước.'],
    ]],
    ['Tổng quan', 'Xem chi tiêu theo tháng, theo năm', LOOKS.chart[1], [
      ['Xem theo tháng', ['Vào **Tổng quan** > **Theo tháng**. Đổi tháng bằng mũi tên ở thẻ đầu trang.', 'Thẻ đầu trang cho biết đã chi bao nhiêu và ngân sách còn bao nhiêu.', 'Bấm vào một nhóm để xem các mục chi, bấm tiếp vào mục để xem từng khoản.', 'Bấm vào một cột ở **Theo tuần** để xem các khoản của tuần đó.']],
      ['Chi được mỗi ngày', ['Đây là số tiền bạn còn chi được mỗi ngày tới cuối tháng mà không vượt ngân sách.', 'App đã trừ trước các khoản cố định chưa trả, khoản sắp chi, và phần ngân sách tiết kiệm bạn chưa để dành.'], 'Chỉ hiện ở tháng này, khi đã đặt ngân sách và chưa chi vượt.'],
      ['So với tháng trước', ['Bấm vào dòng "... so với ..." để xem mục nào tăng, mục nào giảm.', 'Tháng đang chạy thì app chỉ so tới cùng ngày của tháng trước.'], 'Dòng này hiện khi cả hai tháng đều có khoản chi.'],
      ['Xem theo năm', ['Chọn **Theo năm**. Bấm vào cột của một tháng để mở tháng đó.']],
    ]],
    ['Ngân sách và mục chi', 'Thu nhập, mức chi, thêm hoặc ẩn mục', ICONS['Tiết kiệm'], [
      ['Nhập thu nhập', ['Vào **Tổng quan** > **Ngân sách** > **Thu nhập mỗi tháng**.', 'Nhập số tiền rồi bấm **Lưu**.']],
      ['Tháng có thưởng, làm thêm', ['Ở **Ngân sách**, bấm **Thu nhập thêm** > **Thêm khoản**.', 'Nhập tên, số tiền và chọn tháng, rồi bấm **Lưu**. Chỉ tháng đó được cộng thêm.']],
      ['Đặt ngân sách cho một mục', ['Ở **Ngân sách**, bấm vào nhóm, rồi bấm vào mục chi.', 'Nhập số tiền và chọn kỳ: tháng, quý hoặc năm.', 'Bấm **Lưu**. Khi ghi khoản chi, app báo nếu mục đó đã dùng từ 80% hoặc vượt mức.']],
      ['Đổi thu nhập hoặc ngân sách', ['Mức mới tính từ tháng này trở đi, các tháng trước giữ mức cũ.', 'Mức cũ bị nhập sai thì tích **Đổi cả các tháng trước** trước khi lưu.'], '', true],
      ['Thêm mục chi', ['Bấm **Thêm mục chi** ở cuối trang Ngân sách, hoặc trong từng nhóm.', 'Nhập tên, chọn nhóm rồi bấm **Lưu**.']],
      ['Xóa hoặc ẩn mục chi', ['Bấm vào mục, bấm **Xóa mục chi này**.', 'Mục đã có khoản chi thì chỉ được ẩn đi, để sổ cũ không mất.', 'Muốn dùng lại thì mở **Mục đã ẩn** và bấm vào tên mục.']],
    ]],
    reads && ['Đọc thông báo', 'Tự lấy khoản chi từ MoMo, ngân hàng', SIGNS.read, [
      ['Bật đọc thông báo', ['Vào **Cài đặt** > **Đọc thông báo**, bật **Cho phép đọc**.', 'Bước 1: tích những app được đọc.', 'Bước 2: bấm **Mở cài đặt để cấp quyền**, bật quyền cho Chi tiêu.']],
      ['Sau khi bật', ['Khoản mới nằm ở **Khoản chờ ghi** trong Sổ chi. Bạn bấm **Ghi** thì mới vào sổ.', 'App cố gắng bỏ qua tiền vào, quảng cáo, giao dịch không thành công và tin nhắn mã OTP. Thấy khoản lạ thì bấm **Bỏ qua**.', 'Nạp hoặc rút ví có dòng nhắc riêng, vì thường không phải khoản chi. Đúng vậy thì bấm **Bỏ qua**.']],
      ['Không nhận được thông báo', ['Mở **Không bật được, hoặc không nhận được thông báo?** ngay trong trang đó.', 'Làm theo các bước, nhất là trên máy Xiaomi.']],
    ]],
    ['Đọc ảnh giao dịch', 'Ghi từ ảnh lịch sử MoMo, ngân hàng', SIGNS.read, [
      ['Đọc từ ảnh chụp màn hình', ['Mở lịch sử giao dịch trong MoMo hoặc app ngân hàng rồi chụp màn hình.', 'Mở app này, bấm **+** > **Đọc từ ảnh giao dịch**, hoặc vào **Cài đặt** > **Đọc ảnh giao dịch**.', android ? 'Bấm **Chọn ảnh**, chọn một hoặc nhiều ảnh, mỗi lần tối đa 10 ảnh.' : 'Bấm **Chọn ảnh**. Nếu đã sao chép ảnh thì bấm **Dán**.', 'Các khoản chi hiện ra ở **Khoản chờ ghi**. Xem lại số tiền, rồi bấm **Ghi** từng khoản hoặc ghi cả loạt.', 'Trong lúc chờ, bạn đóng trang này vẫn được. App đọc xong thì báo.'], android ? 'Ảnh được đọc ngay trong máy, không cần mạng.' : 'Lần đầu cần có mạng để tải bộ đọc chữ, khoảng 5 MB. Sau đó không cần mạng nữa.'],
      ['App lấy và bỏ gì', ['Tiền vào và giao dịch thất bại được bỏ qua.', 'Khoản nào không đọc được số tiền thì app báo có mấy khoản, bạn mở lại ảnh để ghi tay.', 'Ảnh ghi "Hôm nay", "Hôm qua" thì nên đọc ngay trong ngày chụp, để app tính đúng ngày.', 'Giao dịch đã đọc ở ảnh trước thì không thêm lần nữa, nên các ảnh chụp có phần trùng nhau cũng không sao.', 'App nhớ mục chi và tên bạn đã ghi cho từng nơi. Lần sau gặp lại nơi đó thì điền sẵn. Tên người thì nằm ở đầu, giữa hay cuối nội dung chuyển khoản đều nhận ra. Các chi nhánh của một quán cũng được coi là một nơi. Sửa lại tên trong Sổ chi thì app nhớ theo tên mới.', 'Khoản nạp tiền vào ví MoMo, ZaloPay có dòng nhắc riêng. Nếu đúng là nạp ví thì bấm **Bỏ qua**.', 'Ngân hàng hay rút gọn nội dung trong danh sách, nên có khoản chỉ hiện tên là **Chuyển khoản** hoặc tên nơi bán bị cụt. Hãy sửa tên trước khi ghi.', 'Khoản chưa đọc chắc có dòng nhắc riêng và không được ghi cùng lượt.', 'Muốn lấy lại khoản đã ghi hoặc đã bỏ qua thì đọc lại riêng ảnh đó, rồi bấm **Đưa lại ... khoản đó**.', 'App có thể đọc sai vài chữ hoặc số, nên hãy so với ảnh trước khi ghi.'], '', true],
      ['Điền từ một tin nhắn', ['Sao chép tin nhắn của ngân hàng.', 'Vào **Cài đặt** > **Đọc ảnh giao dịch**, dán vào ô **Dán nội dung thông báo vào đây**.', 'Bấm **Điền vào khoản chi**. App lấy ngày ghi trong tin nhắn, không có thì lấy hôm nay.', 'Xem lại số tiền và ngày rồi bấm **Lưu**.']],
    ]],
    ['Hiển thị', 'Màu, hình nền, sáng tối, cỡ chữ', SIGNS.theme, [
      ['Đổi màu, hình nền, sáng tối', ['Vào **Cài đặt**, bấm **Màu và hình nền**.', 'Chọn màu ở phần **Màu chủ đạo**, chọn hình ở phần **Hình nền**. Muốn bỏ hình nền thì bấm **Không có**.', 'Bấm **Giao diện** để chọn Sáng, Tối hoặc Theo máy.']],
      ['Đổi cỡ chữ', ['Bấm **Cỡ chữ**, chọn Vừa hoặc Lớn.']],
      ['Số tiền tối đa', ['Đây là mức lớn nhất một ô số tiền nhận được, giúp tránh gõ thừa số 0.', 'Bấm **Số tiền tối đa** để chọn Trăm triệu, Tỷ hoặc Chục tỷ.']],
    ]],
    ['Ẩn số tiền và khóa app', 'Hình con mắt, mã PIN' + (android ? ', vân tay' : ''), SIGNS.lock, [
      ['Ẩn, hiện số tiền', ['Bấm hình con mắt cạnh số tổng để ẩn hoặc hiện mọi số tiền.', 'Muốn mở app lúc nào cũng ẩn: **Cài đặt** > **Số tiền khi mở app** > Ẩn.']],
      ['Đặt mã PIN', ['Vào **Cài đặt** > **Khóa app**.', 'Nhập mã 4 số hai lần, chọn câu hỏi và nhập câu trả lời.', 'Bấm **Lưu**. App hỏi mã khi mở, và khi bạn rời app quá 1 phút.'], 'Hãy nhớ câu trả lời, vì đó là cách duy nhất để đặt lại mã khi quên.'],
      ...(android ? [['Mở khóa bằng vân tay', ['Trong **Khóa app**, tích **Mở khóa bằng vân tay** rồi lưu.', 'Điện thoại cần cài vân tay từ trước.']]] : []),
      ['Đổi mã hoặc tắt khóa', ['Vào **Khóa app**, nhập mã hiện tại.', 'Nhập mã mới rồi bấm **Lưu**, hoặc bấm **Tắt khóa app**.']],
      ['Quên mã PIN', ['Ở màn hình khóa, bấm **Quên mã PIN?**', 'Trả lời câu hỏi, gõ có dấu hay không dấu đều được, rồi đặt mã mới.'], 'Quên cả câu trả lời thì phải cài lại app và khôi phục từ file sao lưu.'],
    ]],
    ['Sao lưu và Excel', 'Giữ dữ liệu, đổi máy, nhập và xuất file', SIGNS.save, [
      ['Sao lưu', ['Vào **Cài đặt** > **Sao lưu**.', 'Lưu file ở nơi ngoài điện thoại, ví dụ Google Drive.'], 'Dữ liệu chỉ nằm trong điện thoại này. Mất máy hoặc gỡ app mà chưa sao lưu thì không lấy lại được. File sao lưu không có các khoản đọc từ ảnh còn đang chờ, nên hãy ghi hết trước khi đổi máy.'],
      ['Khôi phục, chuyển sang máy mới', ['Đưa file sao lưu sang máy mới và cài app.', 'Vào **Cài đặt** > **Khôi phục**, chọn file đó.', 'Xem số khoản trong file, rồi bấm **Thay dữ liệu**.', ...(android ? ['Máy hỏi quyền thông báo thì bấm Cho phép, để lịch hẹn và khoản cố định báo đúng giờ.'] : [])], 'Khôi phục thay hết dữ liệu đang có trong app.'],
      ['Khôi phục nhầm', ['Vào **Cài đặt** > **Hoàn tác khôi phục**. Dòng này còn trong 30 ngày sau khi khôi phục.'], 'Những gì ghi sau lần khôi phục đó sẽ mất.'],
      ['Lấy lại thứ vừa xóa', ['Vào **Cài đặt** > **Vừa xóa**.', 'Bấm **Lấy lại** cạnh khoản chi, hóa đơn, lịch hẹn, khoản cố định hoặc chuyến đi cần lấy.'], 'App giữ 7 ngày sau khi xóa. File sao lưu không có phần này.'],
      ['Xuất ra Excel hoặc CSV', ['Vào **Cài đặt** > **Xuất dữ liệu**.', 'Chọn **Cả app (Excel)**, hoặc chọn một phần để ra file CSV.'], 'File Excel không có ảnh hóa đơn. Muốn giữ cả ảnh thì dùng Sao lưu.'],
      ['Nhập từ Excel', ['Chuẩn bị file có các cột Ngày, Mục chi và Số tiền, hoặc dùng file do app xuất ra.', 'Vào **Cài đặt** > **Nhập từ Excel**, chọn file.', 'Xem số khoản sẽ nhập rồi bấm **Nhập**. Khoản đã có trong sổ được bỏ qua.'], 'Khác với Khôi phục, nhập từ Excel chỉ thêm vào, không xóa dữ liệu cũ. Nhập nhầm thì vào **Cài đặt** > **Hoàn tác nhập Excel** trong 30 ngày.'],
    ]],
  ].filter(Boolean);
}
const helpText = s => s.split('**').map((t, i) => i % 2 ? h('b', {}, t) : t);
function openHelp() {
  $('helpList').replaceChildren(h('div', {className: 'panel'}, ...helpParts().map(p => h('button', {type: 'button', className: 'item', onclick: () => openHelpPart(p)},
    h('span', {className: 'ico sign', ariaHidden: 'true'}, svg(p[2])), h('span', {}, p[0], h('small', {}, p[1])), arrow(1)))));
  $('help').showModal(); $('helpList').scrollTop = 0;
}
function openHelpPart([name, about, , jobs]) {
  $('helpName').textContent = name;
  $('helpJobs').replaceChildren(h('p', {className: 'hint'}, about + '. Bấm vào từng việc để xem cách làm.'), h('div', {className: 'panel'}, ...jobs.map(([title, steps, note, plainList], i) =>
    h('details', {open: i === 0}, h('summary', {}, h('span', {}, title), svg('M7 10l5 5 5-5')), h(steps.length < 2 ? 'p' : plainList ? 'ul' : 'ol', {className: 'steps'}, ...(steps.length > 1 ? steps.map(s => h('li', {}, ...helpText(s))) : helpText(steps[0]))), note && h('p', {className: 'hint tipnote'}, ...helpText(note))))));
  $('helpPart').showModal(); $('helpJobs').scrollTop = 0;
}
$('helpHome').onclick = () => $('helpPart').close();
$('helpClose').onclick = () => { $('helpPart').close(); $('help').close(); };
