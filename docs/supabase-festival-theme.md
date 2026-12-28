# Chuyển giao diện lễ hội RustMovie

Migration: `supabase/migrations/20261228000100_rustmovie_festival_selector.sql`.
Chạy migration trên môi trường được duyệt trước khi thay đổi theme. Migration bổ sung cột
`value`, dòng `festival_theme` với giá trị NULL và quyền đọc công khai. Nó không thay đổi
flag Giáng sinh cũ hoặc mở quyền ghi cho khách.

Trong Supabase → Table Editor → `rustmovie_site_flags`, chọn đúng dòng `festival_theme`,
sửa cột `value` và lưu:

| value | Giao diện |
|---|---|
| `none` | Bình thường |
| `christmas` | Giáng sinh |
| `new_year` | Tết Dương lịch |
| `lunar_new_year` | Tết Âm lịch |

SQL tương đương trong SQL Editor bằng tài khoản quản trị:

```sql
UPDATE public.rustmovie_site_flags
SET value = 'new_year'
WHERE key = 'festival_theme';
```

Không cần sửa cột `enabled` của dòng này. NULL (chưa chọn) tiếp tục đọc
`christmas_theme.enabled` để phiên bản mới không tự tắt Giáng sinh đang chạy.
Giá trị `none` tắt tất cả trang trí kể cả khi cờ cũ đang bật.
Chỉ chọn một giá trị, không có lịch tự bật và không cần build lại khi chuyển lễ hội.
Tab đang mở kiểm tra khoảng 60 giây một lần khi đang hiển thị; lượt tải đầu đọc cấu hình ngay.

DEV: chạy với `VITE_RUSTMOVIE_LOCAL_PREVIEW=1`, vào loopback trước phần hash:

- `?previewFestival=new_year#/`
- `?previewFestival=lunar_new_year#/`
- `?previewFestival=christmas#/`
- `?previewFestival=none#/`

`?previewChristmas=1#/` vẫn hoạt động. Preview không đọc/ghi Supabase.
Không đặt biến preview trên production.
