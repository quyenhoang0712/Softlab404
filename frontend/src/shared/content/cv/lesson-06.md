---
title: "Tìm cạnh và đường thẳng"
---
Nhìn một bức ký họa chỉ có vài nét chì đen trên giấy trắng, bạn vẫn nhận ra ngay ngôi nhà, khung cửa và con đường dù màu sắc đã biến mất. Phần lớn thông tin hình dáng nằm ở các **cạnh**, tức nơi độ sáng thay đổi đột ngột giữa hai vùng ảnh.

## Đạo hàm ảnh, Sobel và Laplacian

Nếu lấy một hàng ngang của ảnh và vẽ độ sáng `I(x)` thành đồ thị, vùng tường phẳng là đoạn nằm ngang còn rìa khung cửa là sườn dốc đứng. Trong giải tích, công cụ đo độ dốc chính là đạo hàm.

Trên lưới pixel rời rạc có bước nhảy nhỏ nhất bằng `1`, ta thay đạo hàm bằng **sai phân hữu hạn**. Xấp xỉ cân đối quanh một điểm là lấy pixel bên phải trừ bên trái: `Ix[y, x] = I[y, x + 1] - I[y, x - 1]`, tương đương phép tương quan với nhân lọc `[-1, 0, 1]`. Trên dãy sáng `[10, 10, 10, 90, 90, 90]`, phép này cho `0` ở hai vùng phẳng và vọt lên `80` ngay tại ranh giới.

Một hàng đơn lẻ rất dễ nhiễu, nên **bộ lọc Sobel** dùng nhân lọc `3x3` gộp hai việc: lấy sai phân theo một trục và làm mượt theo trục vuông góc bằng trọng số `[1, 2, 1]`:

```text
Sobel ngang Gx:        Sobel dọc Gy:
  [-1   0   1]           [-1  -2  -1]
  [-2   0   2]           [ 0   0   0]
  [-1   0   1]           [ 1   2   1]
```

Tổng mọi ô trong nhân lọc đạo hàm luôn bằng `0` để vùng phẳng đồng màu cho kết quả `0`. Tại mỗi pixel, cặp `Ix, Iy` tạo thành vector **gradient** hướng về phía sáng tăng nhanh nhất:

```text
Độ lớn gradient:  M = sqrt(Ix^2 + Iy^2)
Hướng gradient:   alpha = atan2(Iy, Ix)
```

Độ lớn `M` đo cạnh mạnh hay yếu. Góc `alpha` vuông góc với đường cạnh và chĩa từ tối sang sáng; vì trục `y` hướng xuống dưới nên `Iy > 0` nghĩa là bên dưới sáng hơn bên trên.

Cần đặc biệt cẩn thận kiểu dữ liệu khi tính đạo hàm. Đi từ tối sang sáng cho đạo hàm dương, nhưng đi từ sáng về tối cho đạo hàm âm. Nếu xuất thẳng `cv2.Sobel` ra `uint8`, mọi số âm bị kẹp về `0`, làm mất đứt một nửa số cạnh. Bạn phải tính ở `float32` rồi mới lấy trị tuyệt đối.

```python
import cv2
import numpy as np

box = np.full((60, 100), 30, dtype=np.uint8)
box[15:45, 25:75] = 210

gx_u8 = cv2.Sobel(box, cv2.CV_8U, 1, 0, ksize=3)
gx_f32 = cv2.Sobel(box, cv2.CV_32F, 1, 0, ksize=3)

l8, r8 = int(gx_u8[30, 25]), int(gx_u8[30, 75])
lf, rf = gx_f32[30, 25], gx_f32[30, 75]
print(f"CV_8U  trái={l8}, phải={r8}")
print(f"CV_32F trái={lf:.0f}, phải={rf:.0f}")
```

```text
CV_8U  trái=255, phải=0
CV_32F trái=720, phải=-720
```

Trên hình chữ nhật sáng giữa nền tối, bản `CV_8U` kẹp trần cạnh trái và xóa sạch cạnh phải về không; bản `CV_32F` giữ đủ độ lớn đối xứng của cả hai biên với dấu ngược nhau.

Nếu lấy đạo hàm thêm lần nữa sang bậc hai, đỉnh cực đại của đạo hàm bậc nhất trở thành nơi đạo hàm bậc hai đổi dấu đi qua số không, gọi là **điểm qua không** hay `zero-crossing`. **Toán tử Laplacian** cộng hai đạo hàm bậc hai `L = Ixx + Iyy` thành một nhân lọc đẳng hướng, đáp ứng như nhau ở mọi góc xoay:

```text
Laplacian 4 hướng:     Laplacian 8 hướng:
  [ 0   1   0]           [ 1   1   1]
  [ 1  -4   1]           [ 1  -8   1]
  [ 0   1   0]           [ 1   1   1]
```

## Vì sao phải làm mờ trước khi tìm cạnh

Đạo hàm bắt các thay đổi gấp, mà nhiễu hạt cũng là những cú nhảy sáng tối giữa hai pixel sát nhau. Xét vùng nền phẳng mức `50` bị nhiễu nhẹ thành `[50, 54, 46, 54, 46]`: sai phân nhảy lên xuống liên tục tạo đầy gai giả phủ kín ảnh. Với Laplacian, lấy đạo hàm hai lần càng thổi nhiễu mạnh gấp bội.

Vì thế ta luôn phải làm mờ Gauss trước khi lấy đạo hàm. Nhờ tính kết hợp của tích chập ở bài 5, làm mờ ảnh `I` bằng Gauss `G` rồi lấy đạo hàm cũng tương đương lọc một lần bằng đạo hàm của Gauss: `(dG/dx) * I`. Ghép Gauss với Laplacian cho bộ lọc `LoG`, dùng tìm biên qua điểm qua không hoặc dò đốm sáng tối ở bài 9. Đổi lại, làm mờ với `sigma` quá lớn sẽ xóa mất cạnh mảnh và làm dịch nhẹ vị trí góc nhọn.

## Bộ dò cạnh Canny năm bước

Ảnh độ lớn Sobel vẫn có hai tật: dải cạnh dày nhiều pixel và không có ngưỡng đơn nào vừa giữ được đoạn cạnh mờ vừa sạch nhiễu. **Bộ dò cạnh Canny** khắc phục qua năm bước nối tiếp:

- **Bước 1 - Làm mờ Gauss**: giảm nhiễu hạt trên ảnh gốc. Lưu ý `cv2.Canny` không tự làm mờ, bạn phải gọi `cv2.GaussianBlur` trước.
- **Bước 2 - Tính gradient**: dùng Sobel tìm độ lớn `M` và góc hướng `alpha` tại mọi điểm.
- **Bước 3 - Triệt cực đại không phải đỉnh**, hay `non-maximum suppression`: gọt dải cạnh dày về đúng `1` pixel. Máy làm tròn góc `alpha` về bốn trục ngang, dọc và hai đường chéo, rồi so `M` của điểm đang xét với hai hàng xóm nằm trước và sau dọc hướng gradient. Nếu không lớn hơn cả hai hàng xóm, điểm đó bị xóa về `0`.
- **Bước 4 - Cắt hai ngưỡng**: đặt ngưỡng cao `T_high` gấp khoảng hai tới ba lần ngưỡng thấp `T_low`. Điểm `M >= T_high` là **cạnh mạnh**; điểm `M < T_low` bị loại; điểm nằm giữa là **cạnh yếu**.
- **Bước 5 - Nối cạnh theo trễ**, hay `hysteresis`: chỉ giữ các điểm cạnh yếu có đường nối 8 láng giềng chạm tới ít nhất một điểm cạnh mạnh. Khúc cạnh thật bị mờ vẫn dính vào cạnh mạnh nên sống sót, còn đốm nhiễu lẻ loi ngoài nền bị quét sạch.

## Biến đổi Hough: tìm đường thẳng bằng bỏ phiếu

Canny chỉ trả về đám pixel trắng rời rạc, chưa cho biết những điểm nào thẳng hàng trên cùng một mép bàn, nhất là khi cạnh bị vật khác che đứt đôi. **Biến đổi Hough** gom các điểm rời thành đường thẳng bằng cơ chế bỏ phiếu.

Phương trình `y = a * x + b` hỏng với đường thẳng đứng vì hệ số góc `a` vọt ra vô cực. Hough chuyển sang tham số cực `rho, theta`:

```text
rho = x * cos(theta) + y * sin(theta)
```

Trong đó `rho` là khoảng cách có dấu từ gốc góc trên trái hạ vuông góc tới đường thẳng, còn `theta` là góc của đoạn vuông góc đó so với trục ngang `x` trong khoảng `0` tới `180` độ. Đường thẳng đứng có pháp tuyến nằm ngang nên `theta = 0` độ; đường nằm ngang có pháp tuyến thẳng đứng nên `theta = 90` độ.

Ta chia không gian `rho, theta` thành lưới ô đếm gọi là **mảng tích lũy**. Mỗi điểm cạnh `x0, y0` có vô số đường thẳng đi qua nó ứng với một đường hình sin trên bảng đếm, và nó cộng một phiếu cho mọi ô trên đường sin đó. Khi hàng chục điểm cạnh cùng nằm thẳng hàng ngoài đời, các đường sin của chúng đồng loạt cắt nhau tại đúng một ô `rho*, theta*`, tạo đỉnh phiếu cao vượt ngưỡng bất chấp đường bị đứt đoạn ở giữa.

```python
rng = np.random.default_rng(7)
scene = np.full((160, 160), 30, dtype=np.float32)
scene[40:110, 30:130] = 200
noisy = scene + rng.normal(0, 6, scene.shape)
img = np.clip(noisy, 0, 255).astype(np.uint8)

blur = cv2.GaussianBlur(img, (5, 5), 1.0)
edges = cv2.Canny(blur, 60, 150)
raw = cv2.HoughLines(edges, 1, np.pi / 180, 40)

kept = []
for rho, th in raw[:, 0]:
    rho, th = float(rho), float(th)
    if rho < 0:
        rho, th = -rho, th - np.pi
    deg = np.degrees(th)
    near = any(
        abs(rho - r) < 12 and abs(deg - d) < 12
        for r, d in kept
    )
    if not near:
        kept.append((rho, deg))

n_edge = int(np.count_nonzero(edges))
print(f"Số pixel cạnh Canny: {n_edge}")
for r, d in sorted(kept):
    print(f"Đường: rho={r:5.1f}, góc={d:4.1f} độ")
```

```text
Số pixel cạnh Canny: 336
Đường: rho= 29.0, góc= 0.0 độ
Đường: rho= 38.0, góc=91.0 độ
Đường: rho=110.0, góc=90.0 độ
Đường: rho=128.0, góc=-1.0 độ
```

Từ ảnh nhiễu, Canny rút ra vài trăm điểm biên mảnh. Sau khi bỏ phiếu Hough và gộp các đỉnh sát nhau trên lưới rời rạc, máy tìm lại đúng bốn đường biên: hai đường dọc góc quanh không độ và hai đường ngang góc quanh chín mươi độ. Vì `HoughLines` trả về đường dài vô tận, khi cần tọa độ hai đầu đoạn thẳng hữu hạn người ta thường dùng biến thể `cv2.HoughLinesP`.

## Dễ nhầm

- Xuất thẳng `cv2.Sobel` hay `cv2.Laplacian` sang `CV_8U`, làm toàn bộ cạnh có đạo hàm âm bị cắt cụt về `0`.
- Tưởng vector gradient chạy dọc theo cạnh; thực chất nó vuông góc với cạnh và hướng sang phía sáng hơn.
- Đưa thẳng ảnh nhiễu vào `cv2.Canny` mà quên gọi `cv2.GaussianBlur` trước.
- Nhầm `theta` của Hough là góc nghiêng đường thẳng; đó là góc của pháp tuyến, nên đường ngang có `theta = 90` độ còn đường dọc có `theta = 0` độ.

## Nhớ nhanh

- Cạnh là nơi độ sáng nhảy gấp; Sobel lấy đạo hàm bậc nhất có làm mượt, Laplacian lấy đạo hàm bậc hai đẳng hướng nhưng rất nhạy nhiễu.
- Phải làm mờ Gauss trước khi lấy đạo hàm để tránh khuếch đại nhiễu hạt thành cạnh giả.
- Canny gồm năm bước: làm mờ Gauss, tính gradient, gọt mảnh đỉnh dọc hướng gradient, chia hai ngưỡng mạnh yếu, rồi nối cạnh yếu chạm cạnh mạnh.
- Biến đổi Hough cho từng điểm cạnh bỏ phiếu trong không gian `rho, theta`, tìm được đường thẳng ngay cả khi cạnh bị che đứt khúc.

## Đọc thêm

- [Computer Vision: Algorithms and Applications - Szeliski](https://szeliski.org/Book)
- [Foundations of Computer Vision - Torralba, Isola, Freeman](https://visionbook.mit.edu)
- [Tài liệu OpenCV](https://docs.opencv.org)
