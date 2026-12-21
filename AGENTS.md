# Hướng dẫn làm việc với Rust Movie

## Hỏi về tài liệu công khai khi sản phẩm thay đổi

- **Kích hoạt:** Thay đổi cấu trúc thông tin (menu, phân nhóm, đường dẫn), giao diện người dùng hoặc tính năng (thêm, sửa hành vi hay bỏ). Không áp dụng cho refactor nội bộ không đổi trải nghiệm.
- **Trước khi chốt việc:** Chủ động nói rõ thay đổi nào nên xuất hiện trong `README.md` và trang giới thiệu `docs/index.html`, rồi hỏi chủ dự án có muốn cập nhật cả hai, chỉ một nơi, hay để nguyên. Ví dụ: “Em vừa đổi vị trí Xem chung và Chia sẻ. Anh muốn em cập nhật mô tả và ảnh mới trong README và trang giới thiệu luôn không?”
- **Chờ duyệt phần tài liệu, không chặn việc chính:** Nếu anh đã yêu cầu cập nhật tài liệu cho thay đổi đó thì làm luôn, không hỏi lại. Nếu chưa có câu trả lời thì giữ nguyên tài liệu công khai và nêu rõ đang chờ quyết định.
- **Khi được duyệt:** Chỉ mô tả hành vi đã kiểm tra. Thay ảnh trong `docs/screenshots/` nếu giao diện trong ảnh đã đổi, rồi kiểm tra cả README và trang giới thiệu để chúng không mâu thuẫn.
