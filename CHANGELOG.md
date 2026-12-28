# Thay đổi của Rust Movie

## [Unreleased]

## [1.0.23]

- Mobile: cố định player phía trên, cho danh sách và bình luận bên dưới cuộn riêng; thu và mở mini player mượt theo cử chỉ kéo, không nháy bộ điều khiển.
- PC: bổ sung chuyển động mini player qua nút điều khiển và phím I; phản hồi tua hiển thị đúng lớp bên trên video, không bị cắt ở sát mép.
- Tinh gọn thẻ nguồn phát, bình luận, danh sách tập và bảng cài đặt mobile.
- Bổ sung theme Tết Dương lịch và Tết Nguyên đán Đinh Mùi 2027 với hiệu ứng trang trí nhẹ; giữ nguyên Giáng sinh và bật/tắt qua một lựa chọn cấu hình.

## [1.0.22]

- Chuẩn hóa tiến độ xem thành số mili-giây nguyên khi lưu cho cả khách và tài khoản, khắc phục lỗi lưu số thập phân trong lúc phát. Thời điểm video đang phát không bị thay đổi.
- Nếu lưu thất bại thật, vẫn báo lỗi rõ ràng nhưng không lặp toast liên tục trong cùng phiên lỗi; lưu thành công sẽ đặt lại trạng thái cảnh báo.

## [1.0.21]

- Tải trang chủ nhẹ hơn nhờ tách code các màn hình, tải từng danh sách độc lập và tái sử dụng request dữ liệu phim trong phiên web. Danh sách phim không còn mất mục do trùng với danh mục khác.
- Sửa cuộn dọc khi trỏ chuột ở Top 10 và cử chỉ quay lại của trình duyệt macOS trên trang xem phim.
- Bộ lọc mobile dùng bảng trượt với các nhóm mở/gập mượt; Tìm kiếm desktop dùng menu nổi, không đẩy bố cục. Phân trang Tìm kiếm theo ngôn ngữ ứng dụng.
- Lịch sử và yêu thích của khách lưu cục bộ; khi đăng nhập, dữ liệu thư viện theo tài khoản trên Supabase, không tự gộp vào thư viện khách. Cài đặt web hiện số liệu bộ đệm thực và có thể xóa cache API.
- Trình phát mobile dùng toàn màn hình gốc khi trình duyệt hỗ trợ, không xoay giả bằng CSS; điều chỉnh thanh tua ngang và hiệu ứng mở/gập dọc. Phản hồi tua trên máy tính vẫn đúng khi cửa sổ hẹp.

## [1.0.20]

- Phim lẻ phân biệt các bản Phụ đề, Lồng tiếng hoặc Thuyết minh ngay cả khi API gộp chung trong một nguồn. Chọn thẻ poster trên trang chi tiết để mở trực tiếp bản tương ứng; không còn danh sách tập và tự phát tập sau trên phim lẻ.
- Đổi bản ngôn ngữ của cùng phim hoặc đổi nguồn phát của cùng tập giữ vị trí đang xem; nếu bản đích ngắn hơn thì giới hạn theo thời lượng của nó. Chuyển sang tập khác vẫn bắt đầu từ đầu.
- Giữ nguyên chỉ số nguồn/tập từ API và lịch sử xem; tách đúng icon Phụ đề và Lồng tiếng.

## [1.0.19]

- Sửa lỗi đôi khi tập mới đã tải nhưng trình phát đứng im sau khi tự chuyển tập. Chờ nguồn sẵn sàng và thử lại có giới hạn khi lệnh phát bị gián đoạn.
- Giữ nguyên thao tác tạm dừng, hẹn giờ và đổi tập nhanh; không ghi đè lựa chọn của người xem hoặc chính sách autoplay của trình duyệt.

## [1.0.18]

- Trình xem phim trên máy tính và web tự co theo chiều cao cửa sổ, giữ tỷ lệ 16:9 và không cắt thanh điều khiển.
- Tiêu đề phim nằm ngay dưới video trên một hàng; các badge chuyển xuống sau. Cột nguồn và tập phim linh hoạt theo chiều rộng còn lại, tự mở rộng khi có thêm không gian.
- Chế độ Nhà hát vẫn tràn ngang và chừa chỗ cho tên phim; giao diện mobile giữ nguyên.

## [1.0.17]

- Giao diện xem phim mobile mới: điều khiển nằm trên video, thanh tua sát mép dưới, nút xoay và đồng hồ gọn hơn; tự phát tập sau có công tắc kèm thông báo ngay trong video.
- Thanh tua có thumb cua Rust Movie chuyển động. Mobile chạm nhanh để tua, giữ bất kỳ điểm nào rồi kéo tương đối từ vị trí đang phát; PC hiện số giây tua cộng dồn ngay tại thumb rồi nảy về hình cua.
- Nguồn phát phim bộ trên mobile dùng chip nhỏ gọn. Thẻ bình luận hiển thị bình luận mới nhất và số bình luận gốc; bảng trượt mở từ đáy màn hình, không che video.
- Khắc phục nhận diện Skip Ads với playlist HLS nhiều cấp, giữ nguyên các điều kiện xác minh an toàn; chế độ Nhà hát và khung xem toàn chiều rộng trên PC web.

## [1.0.16]

- Skip Ads: tùy chọn tự động bỏ qua các đoạn quảng cáo video đã xác minh; thanh tiến độ loại thời lượng các đoạn đã nhận diện.
- Bản cập nhật cũng bao gồm sửa lỗi mini player trên mobile và thu gọn cụm điều khiển phát.

## [1.0.15]

- Trang xem phim gọn hơn: tên phim nằm cạnh nút quay về, poster gợi ý lớn hơn, có nhãn FHD và điểm IMDb khi có dữ liệu.
- App desktop có chế độ Nhà hát; video mở rộng và cụm chọn nguồn, chọn tập chuyển xuống dưới thông tin phim.
- Cài đặt phát có icon riêng, menu nổi trên desktop và bảng trượt trên mobile. Ambient lấy màu từ video khi nguồn hỗ trợ, thay nền poster thay vì chồng lên.
- Tự phát tập kế tiếp sau khi chuyển tập; bình luận gọn hơn và nút Thích phản hồi ngay, tự hoàn tác nếu lưu thất bại.
- Sửa cử chỉ vuốt hai ngón để quay về khi xem phim trên macOS, kể cả khi mở phim từ liên kết trực tiếp.

## [1.0.14]

- Nền tràn lên thanh tiêu đề trên macOS và Windows. Trang xem phim vẫn chừa vùng kéo cửa sổ và giữ đủ nút thu nhỏ, phóng to/khôi phục, đóng trên Windows.
- Thanh cuộn nổi sát mép, không làm hụt chiều rộng của ảnh bìa hay lệch header. Nút khởi động lại để cập nhật không đè menu ở cửa sổ hẹp.
- Bỏ Picture-in-Picture dạng cửa sổ rời. Mini player nằm trong trang chỉ có trên web máy tính và web điện thoại.
- Bản vá: mở thẳng đến bình luận không làm lệch footer; web điện thoại tự xoay trình phát ngang khi bấm mở rộng, kể cả khi trình duyệt không xoay cửa sổ.

## [1.0.13]

- Mỗi thẻ danh mục nhanh ở Trang chủ có một màu kính mờ riêng.
- Dải nút cửa sổ macOS hòa vào nền đen mờ của thanh điều hướng mà không che nội dung cuộn.
- Phim lẻ và phim bộ có Xem chung và Chia sẻ dưới trình phát trên desktop; card nội dung trên nền ảnh hoặc gradient dùng kính mờ rõ hơn.
- Form hẹn giờ Xem chung không cắt ngày giờ ở cửa sổ hẹp; danh sách Phim lẻ có ô nhảy trang.
- Báo lỗi cho chọn Gmail, ứng dụng Mail hoặc sao chép email thay vì mở Gmail ngay; Cài đặt hiện đúng phiên bản. Menu Thể loại, Quốc gia và Chất lượng có nền đặc.

## [1.0.12]

- Trên macOS và Windows, popup Google tự đóng khi Rust Movie nhận được phiên đăng nhập. Nếu đăng nhập bị hủy hoặc thất bại, app báo lỗi để thử lại.
- Tab xác nhận của trình duyệt không báo thành công trước khi ứng dụng xác nhận phiên.
- Ba nút cửa sổ Windows luôn có khi xem phim ở chế độ cửa sổ. Nút phóng to và khôi phục hoạt động độc lập với toàn màn hình video.
- Web thử tải lại thêm một lần nếu lần cập nhật đầu vẫn nhận trang cũ; không tự tải lại lúc đang xem.

## [1.0.11]

- Mini player trên web máy tính và điện thoại: thu nhỏ để tiếp tục duyệt phim mà không ngắt phát, kéo để bám cạnh trái hoặc phải, chạm để quay lại trình phát.
- Web mobile: kéo từ đầu trang để mở rộng dọc, vuốt dải đen để thu lại; nút toàn màn hình chuyển video sang ngang. Nút Chi tiết phim nằm trong khung và ẩn cùng điều khiển.
- Tự chuyển tập ổn định hơn với nguồn HLS; giữ đếm ngược 4 giây. Khi xem hết phim hoặc tập, nút Xem lại cho phép phát lại ngay, kể cả khi tắt tự chuyển tập.
- Gọn phần nguồn phát và thanh điều khiển: thẻ một nguồn không giãn cả hàng, mốc thời gian chuyển mềm, dấu tua nằm trong hình phim. Nút Xem chung và Chia sẻ ở dưới phim trên web máy tính và điện thoại.

## [1.0.10]

- App desktop báo bản có thể cập nhật, tải gói có chữ ký và giữ nút khởi động lại trên header nếu chọn Để sau.
- Giao diện Xem chung chuyển lên header thu gọn; bỏ thẻ lặp ở Trang chủ.
- Web tự tải lại khi có bản mới và Trang chủ đang rảnh; không ngắt phim hay phòng đang xem. Popup ghi chú hiện một lần sau tải lại.
- Toàn bộ giao diện dùng icon RustMovie tự tạo, giữ bánh răng Cài đặt trên header.
- Bộ lọc tìm kiếm mở từ icon; xem được phiên bản hiện tại ở cuối trang.
- Chip thông tin phim không viền, mốc xem dễ đọc hơn và mô tả dài mở trong popup.

## [1.0.9]

- Bộ icon riêng RustMovie: 25 hình tạo mới và các nút nhỏ dùng SVG tự vẽ, không dùng thư viện icon.
- Căn lề các hàng phim trang chủ; thẻ nguồn phát duy nhất dùng trọn hàng.
- Hết tập tự qua tập kế có nguồn, khi bật Tự phát tập sau.
- Thu gọn điều khiển mobile, bỏ nút khóa nổi và đưa Cài đặt vào bảng trượt từ dưới.
- Thanh tua không viền, nằm thấp hơn trên hàng nút; vẫn thấy vạch tiến độ khi điều khiển ẩn.
- Lưu vị trí khi tua hoặc rời trang. Lịch sử phát tiếp trực tiếp; popup chỉ hỏi khi đã xem hơn 10 giây và có tuyết khi bật Giáng sinh.
- Giữ bản vá thanh tiêu đề và kéo cửa sổ trên macOS; xác minh chữ ký ứng dụng khi đóng gói DMG và ZIP.

- Bật tiếng phim mặc định. Chuyển công tắc âm thanh vào cài đặt để không che màn chiếu.

## [1.0.8]

- Link vé mời có ảnh xem trước khi chia sẻ trên Zalo; link cũ vẫn vào phòng được.
- Hiển thị trạng thái đang nạp nguồn và đang tải phim ngay trên màn chiếu.
- Khi nguồn phát lỗi trong phòng xem chung, tải lại nguồn của tập đang chiếu trên thiết bị gặp lỗi mà không làm gián đoạn người khác.

- Chủ phòng thấy phòng hiện tại ngay ở sảnh và có thể vào lại bằng tài khoản, không cần vé. Hủy phòng đang có trước khi tạo phòng mới.
- Rời phòng không hủy suất chiếu. Khi người cuối rời đi, giữ vé mời thêm 10 phút; chủ phòng có thể hủy ngay.
- Căn giữa màn kiểm tra đăng nhập và vé vào rạp.
- Thêm phóng to trên máy tính và điện thoại, với thanh điều khiển và nút chat tự ẩn. Tùy chọn giữ tin trên màn hình, ẩn hẳn, hoặc để tin mới hiện rồi mờ dần.

- Thêm phòng xem chung bằng vé mời cho 2, 3 hoặc 10 người; hẹn giờ hoặc chiếu ngay từ kho RustMovie.
- Màn phim nằm giữa, không cuộn cả trang. Sơ đồ ghế mở nổi; thay ghế sẽ đổi góc nhìn mà không tải lại phim.
- Chủ phòng điều khiển phát, dừng, tua và chuyển tập cho cả rạp trong sidebar.
- Chat hiện ở góc dưới trái với âm báo tin mới, có công tắc và nút thử âm trong cài đặt.
- Giao diện mobile có lề hai bên; danh sách tập phim mặc định thu gọn để tránh bấm nhầm.
- Tính năng xem chung trên máy chủ yêu cầu cấu hình Supabase và các migration dành riêng cho phòng xem.

## [1.0.7]

- Giao diện mới: banner giữ khung rộng và chuyển phim mượt, nền đổi màu theo poster, nút kính mờ và bố cục mobile gọn hơn.
- Card phim hiển thị nguồn Vietsub, Thuyết minh hoặc Lồng tiếng và số tập mới nhất; trang chi tiết chọn nguồn bằng poster phim.
- Trình phát có thanh tiến độ và âm lượng riêng, xem trước mốc thời gian, chọn bước tua 5/10/15 giây và hỗ trợ vuốt ngang để quay lại trên Mac.
- Bình luận và trả lời theo luồng, bảng Cộng đồng có bình luận mới theo thời gian thực, ảnh đại diện tài khoản và bảng xếp hạng phim.
- Gõ bình luận để nhận gợi ý GIF theo cảm xúc, hoặc dùng nút nhãn dán để tìm GIF GIPHY rồi gửi cùng nội dung chữ.
- Thêm giao diện Giáng sinh với đèn, tuyết rơi và tuyết đọng trên card, ô nhập. Mặc định tắt; quản trị viên có thể bật trong Supabase.

## [1.0.6]

Bản tải công khai v1.0.6 hiện có trên GitHub được đóng gói từ commit `ac761fc`, trước đợt đổi giao diện ở trên.
