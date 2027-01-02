# softlab

Một căn phòng 3D chạy ngay trong trình duyệt. Bạn vào phòng, nghe nhạc, đọc sách, ghi việc cần làm, và chơi với **PIP**, chú robot nhỏ sống trong đó.

**Chạy thử:** https://softlab404.vercel.app (mở bằng máy tính)

![Căn phòng 3D của softlab, có PIP trên bàn](docs/screenshots/room.jpg)

## Vào web thì làm gì?

1. Web mở ra một Terminal. Gõ `join lab` rồi Enter để vào phòng.
2. Kéo chuột để xoay phòng, cuộn để phóng to, bấm vào đồ vật để mở nó ra.
3. Bấm vào MacBook để nói chuyện với PIP, hoặc gõ thẳng lệnh:

| Lệnh | PIP làm gì |
| --- | --- |
| `pip game` | Chơi oẳn tù tì với bạn, bằng tay trước camera hoặc bằng nút bấm |
| `pip read python` | Mở sách trên kệ (`ai20k`, `python`, `cv`) |
| `pip seek` | Chơi trốn tìm trong phòng. Cả ba trò có mức `easy`, `normal`, `hard`, ví dụ `pip seek hard` |
| `pip says` | Chơi “PIP bảo”: chỉ làm theo khi PIP nói “PIP bảo” |
| `pip quiz` | Ôn lại những bài bạn đã đọc |
| `pip focus 25` | Ngồi học cùng bạn 25 phút, hết giờ hỏi lại 3 câu về bài vừa đọc |
| `pip week` | Kể lại tuần này bạn học được gì |
| `pip help` | Xem các lệnh khác |

Trong phòng cứ nói thẳng với PIP trên MacBook, như “mở sách python” hay “đố tui đi”, là nó làm luôn. Nói nối tiếp cũng được: “bài sau đi”, “giải thích rõ hơn”, “ừ”.

Bốn ngăn kéo có nhãn ở bàn máy tính đựng đồ **chế robot của bạn**: chọn đầu, thân, bánh xe, tay, bấm “Lắp robot” là tay robot trên bàn lab ráp lại cho bạn. Đặt tên xong nó đứng luôn ở đó, tải lại trang vẫn còn; chán thì bấm “Chế lại”.

Mở đồng hồ và bật “PIP nhắc bỏ điện thoại xuống” thì lúc bạn học, PIP nhìn qua camera và nhắc khi thấy bạn cầm điện thoại.

Hình từ camera được xử lý ngay trên máy bạn, không gửi đi đâu.

## Repo này có gì?

| Thư mục | Là gì | Mở khi muốn sửa |
| --- | --- | --- |
| [`frontend/src/web/`](frontend/src/web) | **Web**: Terminal, trang admin, khung trang | Chữ, lệnh Terminal, trang quản trị |
| [`frontend/src/room3d/`](frontend/src/room3d) | **Phòng 3D**: đồ vật, ánh sáng, popup, camera | Đồ trong phòng, popup của chúng |
| [`frontend/src/pip/`](frontend/src/pip) | **PIP**: suy nghĩ, thân 3D, lời nói, game | Mọi thứ về PIP |
| [`frontend/src/shared/`](frontend/src/shared) | Phần web, phòng và PIP cùng dùng: ngôn ngữ, sách, cấu hình | Bản dịch, nội dung sách |
| [`backend/`](backend) | **Backend**: API, đăng nhập admin, thống kê, database | API, báo cáo, bảng dữ liệu |
| [`api/`](api) | Cửa vào của từng API trên Vercel, mỗi file một dòng gọi sang `backend/` | Thêm một địa chỉ API |
| [`pip-ml/`](pip-ml) | **PIP ML**: dữ liệu và code Python huấn luyện các model của PIP | Dạy PIP hiểu câu hỏi, có cảm xúc |
| [`shared/`](shared) | Danh sách lệnh, phòng, công cụ mà cả frontend và backend cùng đọc | Thêm lệnh, thêm phòng |
| [`devops/`](devops) | **DevOps**: chạy ở máy, đưa lên mạng | Script, hướng dẫn triển khai |
| [`docs/`](docs) | Tài liệu admin, thống kê, ảnh chụp | Đọc thêm |

`vercel.json`, `api/` và `.github/` phải nằm ở gốc vì Vercel và GitHub tìm chúng ở đó.

```mermaid
flowchart LR
  ML[pip-ml<br/>huấn luyện] -- file model --> PIP
  subgraph Trình duyệt
    WEB[web<br/>Terminal, admin] --> ROOM[room3d<br/>phòng 3D]
    WEB --> PIP[pip]
    ROOM <--> PIP
  end
  WEB -- /api --> API[api] --> BE[backend] --> DB[(PostgreSQL)]
```

## Chạy trên máy

Cần Node.js 24 và PostgreSQL 16 (hướng dẫn cho macOS):

```sh
brew install postgresql@16
npm ci
npm ci --prefix frontend
npm run dev
```

Mở http://127.0.0.1:5173. Nhấn Ctrl+C để dừng tất cả.

Chỉ sửa giao diện, không cần database? Chạy riêng frontend: `npm run dev --prefix frontend`.

## Kiểm tra trước khi đẩy code

```sh
npm test                          # backend
npm run lint --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend   # kết quả ở frontend/dist
npm run e2e --prefix frontend     # mở trình duyệt thật và đi qua cả trang (chạy sau build)
```

Mỗi lần đẩy lên `main`, GitHub chạy lại các bước này (trừ `e2e`), còn Vercel tự đưa bản mới lên web.

## Đọc tiếp

- [Frontend](frontend/README.md): cách chia code, quy tắc giữa các phần
- [PIP](frontend/src/pip/README.md): PIP gồm những gì, **cách tách PIP ra dự án riêng**
- [PIP ML](pip-ml/README.md): các model của PIP và cách huấn luyện lại
- [Backend](backend/README.md): API và database
- [DevOps](devops/README.md): chạy ở máy, triển khai
- [Trang admin](docs/admin/README.md) và [thống kê](docs/admin/analytics.md)

Công nghệ chính: React 19, Vite, Three.js, MediaPipe, Node.js, PostgreSQL (Supabase), Vercel. Bản desktop Python ngày trước được lưu ở tag git `desktop-final`.
