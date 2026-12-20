# SoftLab

SoftLab là một căn phòng 3D ấm áp chạy ngay trong trình duyệt: nơi bạn vào ngồi làm việc, nghe nhạc, đổi ánh sáng và tò mò khám phá các món đồ thí nghiệm trong phòng (Computer Vision, vi mạch, AI cục bộ). Mở Terminal trên trang và gõ `join lab` để bước vào phòng `01 / lab`: xoay, zoom và bấm vào đồ vật để mở các công cụ bằng chuột hoặc cảm ứng. Bấm vào màn hình chính để mở **Vision Studio**, nơi webcam nhận diện cử chỉ tay theo thời gian thực: chỉ tay, chụm ngón và tia điện nối hai tay.

<!-- TODO: thêm ảnh chụp / GIF -->

**Demo:** https://softlab404.vercel.app

## Công nghệ

- React 19 + Vite
- Three.js (react-three-fiber)
- MediaPipe Hand Landmarker (chạy trong Web Worker)
- PIP ML companion (Learning Memory lưu bằng IndexedDB)
- Vercel serverless functions
- Supabase / PostgreSQL

## Chạy local (macOS ARM64)

Cần Node.js 24 và PostgreSQL 16. Cài một lần từ thư mục gốc:

```sh
brew install postgresql@16
npm ci
npm ci --prefix web
```

Chạy `npm run dev` rồi mở http://127.0.0.1:5173. Nhấn Ctrl+C để dừng frontend, API và PostgreSQL. Xem hướng dẫn tài khoản Admin, thư mục dữ liệu và sao lưu trong [tài liệu quản trị](docs/admin/README.md).

## Test và build

```sh
npm test                    # test server
npm test --prefix web       # test frontend
npm run build --prefix web  # build production vào web/dist
```

## Cấu trúc thư mục

```text
web/                  # Frontend SoftLab (React, Vite, Three.js, Terminal, Admin UI); model tay ở web/models/
api/                  # Vercel serverless endpoints (/api/admin/*, /api/analytics/*, /api/site/*)
server/               # Backend handlers, kiểm tra analytics, báo cáo và lưu trạng thái điều khiển
shared/               # Mã dùng chung giữa web và server (lệnh, phòng, chủ đề thư viện)
ml/pip_tutor/         # Pipeline huấn luyện và đánh giá mô hình ý định của PIP
supabase/migrations/  # SQL migrations cho schema softlab và RLS
scripts/              # Script chạy môi trường local (PostgreSQL + Node API + Vite)
docs/                 # Tài liệu Admin, Analytics, Verification và Deployment
artifacts/            # Ảnh kiểm chứng giao diện (admin-v1/, workspace-v3/)
```

## Mục lục tài liệu

- **Admin & Terminal Control**: [`docs/admin/README.md`](docs/admin/README.md) — Kiến trúc phân quyền, cài đặt local/Supabase, API và quản trị qua Terminal.
- **Analytics & Privacy**: [`docs/admin/analytics.md`](docs/admin/analytics.md) — Cơ chế opt-in, danh sách event cho phép và giải thích 13 màn hình báo cáo.
- **Admin Verification**: [`docs/admin/verification.md`](docs/admin/verification.md) — Kết quả kiểm thử cô lập và đo kích thước bundle.
- **Deployment Guide**: [`docs/deployment/DEPLOYMENT_GUIDE.md`](docs/deployment/DEPLOYMENT_GUIDE.md) — Triển khai Vercel + Supabase, biến môi trường và checklist trước khi mở production.
- **Visual Artifacts**: [`artifacts/admin-v1/`](artifacts/admin-v1/) & [`artifacts/workspace-v3/`](artifacts/workspace-v3/) — Ảnh chụp kiểm chứng giao diện Admin V1 và Workspace V3.

> Bản desktop Python (YOLO + hand tracking) được lưu ở tag git `desktop-final`.
