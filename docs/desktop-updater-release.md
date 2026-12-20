# Kích hoạt cập nhật RustMovie desktop

Luồng theo ytm-rs: chỉ công bố bản cập nhật sau khi mọi tệp đã được tải lên. RustMovie dùng Tauri Updater với chữ ký riêng, không dùng bản cài web và không tự đóng ứng dụng khi người dùng đang xem.

## Khởi tạo bộ ký một lần

1. Chủ repo tạo **một cặp khóa riêng cho RustMovie** bằng [Tauri Signer](https://v2.tauri.app/plugin/updater/#signing-updates), rồi lưu khóa riêng và mật khẩu trong kho bí mật. Không dùng lại khóa dự án khác hoặc đưa khóa riêng vào Git, log, chat hay tệp cài.
2. Trong **GitHub → Settings → Secrets and variables → Actions**, lưu khóa riêng vào repository secret `TAURI_SIGNING_PRIVATE_KEY`, mật khẩu vào `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` nếu có. Thêm nội dung tệp public key vào repository variable `RUSTMOVIE_UPDATER_PUBKEY` (repository secret cùng tên cũng được hỗ trợ). Public key là một dòng Base64, không phải đường dẫn và không gồm dấu nháy.
3. Khi phát hành lần tới, hãy dùng phiên bản cao hơn và đảm bảo phiên bản trong cấu hình Tauri khớp tag. Release workflow nhúng public key vào app, ký từng gói theo số phiên bản, rồi xác minh đủ bốn gói trước khi công bố. Tauri tải metadata ở `https://github.com/kienit2407/rust-movie/releases/latest/download/latest.json`. Windows chọn đúng MSI hoặc NSIS; macOS chọn đúng Intel hoặc Apple Silicon.

Không có cặp cấu hình hợp lệ thì workflow chỉ tạo bộ cài thông thường và **không** công bố `latest.json`. Không đổi khóa sau khi phát hành bản có updater nếu chưa có kế hoạch nâng cấp: bản cũ chỉ tin khóa công khai đã nhúng.

## Trước khi mở cho người dùng

1. Cài tay một bản có updater, sau đó phát hành một bản cao hơn trong kênh kiểm thử có ký. Đừng dùng sản phẩm thực làm máy thử cài chữ ký lỗi.
2. Test tải, bấm **Để sau**, và bấm **Khởi động lại để cập nhật** trên macOS Apple Silicon, macOS Intel nếu có máy, và Windows với cả MSI/NSIS. Kiểm tra số phiên bản sau khi mở lại, dữ liệu cá nhân còn nguyên và lần khởi động sau không hỏi lại.
3. Test từ chối gói thiếu hoặc sai chữ ký và xác nhận trên trang release có đủ bộ cài, chữ ký cùng `latest.json`. Chữ ký Tauri xác minh gói cập nhật, **không** thay cho Developer ID/notarization của Apple hoặc Authenticode của Windows.

App đã cài **trước** bản có updater không thể nhận chức năng này từ máy chủ; người dùng cần cài tay bản có updater một lần.
