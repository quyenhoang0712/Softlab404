# Backend

API của softlab, viết bằng Node.js, dữ liệu trong PostgreSQL. Phòng 3D và PIP không cần backend; nó chỉ lo thống kê, trang admin và các công tắc bật tắt trên web.

## Một yêu cầu đi như thế nào

`api/admin/login.js` → `endpoint.mjs` → `handler.mjs` → `store.mjs` → PostgreSQL

| File | Là gì |
| --- | --- |
| `handler.mjs` | Nhận mọi yêu cầu, kiểm tra quyền, chọn việc cần làm |
| `validation.mjs` | Chặn dữ liệu sai hoặc lạ |
| `store.mjs` | Nối tới database |
| `reports.mjs` | Số liệu cho trang admin |
| `guestbook.mjs` | Sổ lưu bút: khách ký, admin duyệt hoặc xoá |
| `controls.mjs` | Các công tắc admin bật tắt trên web |
| `native-db.mjs`, `native-auth.mjs`, `local.mjs` | Database và đăng nhập khi chạy ở máy |
| `supabase/migrations/` | Các bảng dữ liệu (SQL) |

## Địa chỉ API

| Địa chỉ | Ai gọi |
| --- | --- |
| `/api/site/config` | Web, để biết công tắc nào đang bật |
| `/api/analytics/config`, `/api/analytics/ingest` | Web, chỉ gửi thống kê khi khách đồng ý |
| `/api/guestbook` | Sổ lưu bút trong phòng: đọc câu đã duyệt, gửi câu mới (chờ duyệt) |
| `/api/admin/*` | Trang admin, phải đăng nhập |

Thêm địa chỉ mới: tạo một file trong `api/` giống các file có sẵn, rồi xử lý nó trong `handler.mjs`.

Chạy test từ thư mục gốc: `npm test`.
