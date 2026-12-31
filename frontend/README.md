# Frontend

Mọi thứ chạy trong trình duyệt: React 19, Vite, Three.js.

## Bốn phần của `src/`

```text
src/
├── web/        Khung trang: Terminal, admin, thống kê, chuyển cảnh vào phòng
├── room3d/     Phòng 3D
│   ├── scene/    dựng phòng: đồ vật (props/), hành vi (hooks/), ánh sáng, bản đồ đường đi
│   ├── lab/      giao diện trên phòng: popup/, music/, studio/ (màn hình camera)
│   ├── camera/   webcam và nhận diện bàn tay
│   └── styles/
├── pip/        PIP, xem pip/README.md
└── shared/     dùng chung: ngôn ngữ (i18n.ts), cấu hình, nội dung sách (content/)
```

Trang bắt đầu ở `src/web/main.tsx`. `src/web/style.css` nạp các file CSS theo thứ tự, file sau đè file trước.

## Ba quy tắc

`tests/layers.test.mjs` báo lỗi nếu có ai làm sai:

1. `pip/` chỉ lấy đồ bên ngoài qua `pip/host/`.
2. `room3d/` không gọi vào `web/`.
3. `src/shared/` không gọi vào ba phần kia.

## Lệnh

| Lệnh | Để làm gì |
| --- | --- |
| `npm run dev` | Chạy riêng frontend (không có API) |
| `npm run build` | Kiểm tra kiểu rồi đóng gói vào `dist/` |
| `npm test` | Unit test |
| `npm run lint` | Kiểm tra cách viết code |
| `npm run e2e` | Đi qua trang bằng Chromium. Chạy sau `build`; lần đầu cần `npx playwright install chromium` |
| `npm run models:sizes` | Xem dung lượng các model 3D |
| `npm run ml:drift` | Báo khi dữ liệu dạy PIP cũ hơn danh sách lệnh |

## Model 3D

File trong `public/models/` đã được nén bằng [glTF Transform](https://gltf-transform.dev) (meshopt, texture WebP tối đa 1024 px), kèm giảm lưới rất nhẹ. Nguồn và giấy phép ghi ở `src/room3d/scene/props/modelCredits.ts`. Liệt kê dung lượng: `npm run models:sizes`.

| File | File gốc | Sau khi nén |
| --- | --- | --- |
| `keyboard.glb` | 10,35 MB | 0,13 MB |
| `computermouse.glb` | 6,90 MB | 0,26 MB |
| `electricguitar.glb` | 34,74 MB | 0,67 MB |

```sh
npx @gltf-transform/cli optimize goc.glb ra.glb --compress meshopt --texture-compress webp --texture-size 1024 \
  --join false --flatten false --instance false --palette false --simplify-ratio 0 --simplify-error 0.0005
```

Bốn model quá dày so với cỡ của chúng trong phòng được giảm lưới thêm bằng `scripts/simplify-model.mjs` (cách dùng ghi ở đầu file): MacBook 143k → 17k tam giác, Mac Studio 136k → 23k, chuột 66k → 36k, đàn 65k → 38k.

Riêng cây đàn: texture của ốc, phím, núm được hạ trước xuống 256–512 px; thân và cần giữ 1024 px.

Bước cuối, `node scripts/optimize-models.mjs`, bỏ những gì phòng không dùng tới: texture bị tô màu khác đè lên, texture lớn hơn cỡ cần. Cả 15 file còn khoảng 3,4 MB. Cây lưỡi hổ được giữ nguyên bản vì giấy phép không cho sửa.

Khi build, mỗi model nằm trong một thư mục đặt tên theo nội dung của nó. Trình duyệt nhờ vậy giữ model cả năm mà vẫn nhận ngay bản mới khi file đổi.
