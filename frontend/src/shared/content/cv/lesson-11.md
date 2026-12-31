---
title: "Hiệu chỉnh camera và tìm tư thế"
---
Cánh tay robot muốn nhặt chiếc ốc vít trên bàn hay ứng dụng điện thoại muốn đặt mô hình 3D đứng im trên sàn đều phải tách bạch hai câu hỏi. Thứ nhất là bản thân ống kính và cảm biến bẻ tia sáng thế nào; thứ hai là lúc này camera đang đặt ở đâu và quay mặt hướng nào trong căn phòng.

## Ba hệ tọa độ, ma trận ngoài và ma trận trong

Hành trình từ một điểm ngoài đời xuống một ô pixel đi qua ba hệ tọa độ nối tiếp:

- **Hệ tọa độ thế giới** `Xw, Yw, Zw`: gắn cố định vào góc bàn, sàn xưởng hay tấm bảng mẫu, đo bằng mét hoặc milimét.
- **Hệ tọa độ camera** `Xc, Yc, Zc`: gốc tại tâm quang học ống kính, trục `Zc` hướng thẳng ra trước, `Xc` sang phải và `Yc` chúc xuống như bài 3. Phép đổi từ thế giới sang camera nằm trong **ma trận ngoại tại** `[R | t]`, gồm ma trận xoay trực giao `R` cỡ `3x3` mang `3` bậc tự do góc quay và vector dịch `t` cỡ `3x1` mang `3` bậc tự do vị trí:

```text
[Xc, Yc, Zc]^T = R * [Xw, Yw, Zw]^T + t
```

Lưu ý khi thay gốc thế giới `[0, 0, 0]^T` vào công thức, `t` chính là vị trí gốc thế giới nhìn từ camera. Ngược lại, vị trí tâm camera `C` đặt trong hệ thế giới thỏa `0 = R * C + t`, tức `C = -R^T * t` chứ không phải `-t`.

- **Hệ tọa độ ảnh** `u, v` theo pixel: chia cho độ sâu `Zc` ra tọa độ chuẩn hóa `xn = Xc / Zc, yn = Yc / Zc`, rồi nhân với **ma trận nội tại** `K` cỡ `3x3`:

```text
K = [ fx   s   cx ]
    [  0  fy   cy ]
    [  0   0    1 ]

Zc * [u, v, 1]^T = K * [R | t] * [Xw, Yw, Zw, 1]^T
```

Ở đây `fx, fy` là tiêu cự tính theo pixel ngang và dọc, khác nhau nếu ô cảm biến không vuông; `cx, cy` là điểm chính nơi trục quang học cắt cảm biến; hệ số xô lệch trục `s` trên cảm biến hiện đại hầu như bằng `0`. Nội tại `K` gắn riêng với ống kính ở một mức tiêu cự và cỡ ảnh cố định, còn ngoại tại `[R | t]` đổi mỗi khi máy ảnh xê dịch.

## Méo xuyên tâm và méo tiếp tuyến

Phép nhân `K` giả định tia sáng đi thẳng qua lỗ kim. Như bài 3 đã nêu, thấu kính thật bẻ tia rìa mạnh hoặc yếu hơn tia tâm, nên tọa độ chuẩn hóa `xn, yn` bị biến dạng theo bình phương bán kính `r^2 = xn^2 + yn^2` trước khi nhân với `K`.

Phần chính là **méo xuyên tâm**, do độ phóng đại đổi dần từ tâm ra góc ảnh theo đa thức bậc chẵn của `r`:

```text
x_rad = xn * (1 + k1 * r^2 + k2 * r^4 + k3 * r^6)
y_rad = yn * (1 + k1 * r^2 + k2 * r^4 + k3 * r^6)
```

Khi `k1 < 0`, vùng rìa bị kéo co vào tâm làm đường thẳng phình tròn kiểu hình thùng trên ống góc rộng; khi `k1 > 0`, bốn góc ảnh loe ra kiểu hình gối.

Phần thứ hai là **méo tiếp tuyến**, phát sinh khi thấu kính lắp hơi nghiêng so với mặt cảm biến, mô tả bởi `p1, p2`:

```text
dx_tan = 2 * p1 * xn * yn + p2 * (r^2 + 2 * xn^2)
dy_tan = p1 * (r^2 + 2 * yn^2) + 2 * p2 * xn * yn
xd = x_rad + dx_tan,   yd = y_rad + dy_tan
```

Điểm chịu méo `xd, yd` mới đưa vào `u = fx * xd + cx, v = fy * yd + cy`. OpenCV gom năm hệ số thành vector `distCoeffs = [k1, k2, p1, p2, k3]`, dùng để duỗi phẳng cả ảnh qua `cv2.undistort` hoặc khử méo nhanh trên tập điểm qua `cv2.undistortPoints`.

## Hiệu chỉnh bằng bàn cờ và sai số chiếu lại

Đo tìm `K` và hệ số méo gọi là **hiệu chỉnh camera**, thường dùng tấm **bàn cờ** phẳng in ô vuông cạnh `L` đã biết. Điểm giao bốn ô đen trắng có dạng yên ngựa đối xứng nên rất dễ dò tự động, tâm giao điểm không bị trôi lệch dưới phối cảnh và tinh chỉnh được dưới một phần mười pixel bằng `cv2.cornerSubPix`.

Khi dùng `cv2.calibrateCamera`, ta đặt mặt bàn cờ làm mặt `Zw = 0` với các góc `i * L, j * L, 0` rồi chụp khoảng `15` tới `25` ảnh theo ba nguyên tắc: chọn lưới góc một chẵn một lẻ như `9x6` để tránh đối xứng quay `180` độ; nghiêng bàn cờ nhiều góc xiên để tách tiêu cự khỏi khoảng cách `Zc`; và đưa bàn cờ phủ sát bốn góc ảnh nơi `r^2` lớn để lộ rõ độ méo `k1, k2`. Hàm này khởi tạo `K` từ các homography phẳng ở bài 10 rồi tối ưu phi tuyến toàn bộ `K`, hệ số méo và tư thế từng tấm ảnh.

Độ chuẩn được đo bằng **sai số chiếu lại**: chiếu ngược các điểm 3D bàn cờ qua bộ tham số vừa tìm xuống ảnh và lấy căn trung bình bình phương khoảng cách pixel tới vị trí góc thực đo. Hiệu chỉnh tốt thường đạt dưới `0.5` pixel; nếu vọt lên vài pixel, nguyên nhân hay gặp là giấy bàn cờ bị cong, ảnh nhoè hoặc khai báo nhầm kích thước lưới.

## Tìm tư thế PnP và hiệu chỉnh tay mắt

Khi đã biết cố định `K` và hệ số méo, bài toán tìm tư thế `[R | t]` từ `N` điểm 3D đã biết trong thế giới cùng ảnh chiếu 2D của chúng gọi là **bài toán PnP** hay `Perspective-n-Point`. Tư thế có `6` bậc tự do; với `3` điểm vẫn còn tối đa `4` nghiệm rời rạc nên cần từ `4` điểm như bốn góc mã `ArUco` để chốt nghiệm duy nhất. Hàm `cv2.solvePnP` tự bù méo rồi trả về vector dịch `tvec` cùng vector trục góc `rvec`, đổi sang ma trận `R` bằng `cv2.Rodrigues`; khi lẫn điểm khớp sai ta dùng `cv2.solvePnPRansac`.

Nếu gắn camera lên cổ tay robot, PnP mới cho biết vật ở đâu so với camera, còn máy chỉ biết cổ tay ở đâu so với chân đế. Để tìm phép biến đổi cứng cố định `X` nối cổ tay với camera, ta chạy **hiệu chỉnh tay mắt**: cho tay máy đổi nhiều tư thế chụp bàn cờ cố định rồi giải hệ chuyển động tương đối `A * X = X * B` bằng `cv2.calibrateHandEye`.

Đoạn mã sau dùng `cv2.projectPoints` chiếu `16` điểm 3D qua camera có méo kèm nhiễu nhẹ, rồi gọi `cv2.solvePnP` tìm lại tư thế khi có bù méo và khi quên bù méo:

```python
import cv2
import numpy as np

rng = np.random.default_rng(11)
pts3d = rng.uniform(
    [-0.6, -0.42, -0.25],
    [0.6, 0.42, 0.25],
    (16, 3),
).astype(np.float64)

K = np.array([
    [800.0,   0.0, 320.0],
    [  0.0, 800.0, 240.0],
    [  0.0,   0.0,   1.0],
], dtype=np.float64)
dist = np.array([-0.18, 0.04, 0.001, -0.001, 0.0])

rvec_gt = np.array([[0.25], [-0.35], [0.15]])
tvec_gt = np.array([[0.10], [-0.05], [1.60]])

proj, _ = cv2.projectPoints(
    pts3d, rvec_gt, tvec_gt, K, dist
)
pts2d = proj.reshape(-1, 2)
pts2d += rng.normal(0, 0.25, pts2d.shape)

def thu_pnp(nhan, d_coef):
    _, rv, tv = cv2.solvePnP(
        pts3d, pts2d, K, d_coef
    )
    R_gt, _ = cv2.Rodrigues(rvec_gt)
    R_es, _ = cv2.Rodrigues(rv)
    ca = (np.trace(R_gt.T @ R_es) - 1.0) / 2.0
    ca = np.clip(ca, -1.0, 1.0)
    goc = float(np.degrees(np.arccos(ca)))
    dt = float(np.linalg.norm(tv - tvec_gt)) * 100
    p2, _ = cv2.projectPoints(
        pts3d, rv, tv, K, d_coef
    )
    d2 = p2.reshape(-1, 2) - pts2d
    ep = float(np.linalg.norm(d2, axis=1).mean())
    print(
        f"{nhan} | lệch t={dt:.2f}cm"
        f" | góc={goc:4.2f} độ | err={ep:4.2f}px"
    )

thu_pnp("Có bù méo", dist)
thu_pnp("Bỏ bù méo", np.zeros(5))
```

```text
Có bù méo | lệch t=0.05cm | góc=0.05 độ | err=0.23px
Bỏ bù méo | lệch t=3.16cm | góc=0.25 độ | err=1.51px
```

Khi truyền đúng hệ số méo, vị trí khôi phục chỉ lệch chưa tới một milimét và sai số chiếu lại nằm sát mức nhiễu phần tư pixel. Khi bỏ quên bù méo, thuật toán phải dời camera đi vài xentimét để gượng khớp các điểm rìa bị co hẹp, làm sai số vị trí và sai số chiếu tăng gấp nhiều lần.

## Dễ nhầm

- Tưởng `t` là tọa độ đặt camera trong thế giới; thực tế tâm camera trong hệ thế giới là `-R^T * t`.
- Thu nhỏ hoặc cắt cúp ảnh sau khi hiệu chỉnh mà quên chia tỉ lệ `fx, fy, cx, cy` hoặc trừ độ lệch lề vào `cx, cy`.
- Chụp bàn cờ luôn song song cảm biến ở giữa ảnh làm tiêu cự dính chùm với độ sâu và sai hỏng hệ số méo ở rìa.
- Tưởng đổi đơn vị cạnh ô bàn cờ từ mét sang milimét làm đổi `K`; thực ra `K` và `R` giữ nguyên, chỉ có `t` đổi đơn vị theo.

## Nhớ nhanh

- Phép chiếu `Zc * [u, v, 1]^T = K * [R | t] * [Xw, Yw, Zw, 1]^T` tách riêng nội tại ống kính `K` khỏi tư thế `[R | t]` trong không gian.
- Méo xuyên tâm theo `r^2, r^4, r^6` và méo tiếp tuyến `p1, p2` làm cong tọa độ chuẩn hóa trước khi nhân với `K`.
- Hiệu chỉnh bằng bàn cờ nghiêng nhiều góc phủ sát rìa ảnh giúp giải `K` và độ méo, kiểm tra qua sai số chiếu lại dưới nửa pixel.
- Biết `K` và hệ số méo, PnP tìm tư thế `6` bậc tự do từ các cặp điểm 3D - 2D; gắn camera trên tay máy thì cần thêm hiệu chỉnh tay mắt.

## Đọc thêm

- [Computer Vision: Algorithms and Applications - Szeliski](https://szeliski.org/Book)
- [CS231A: Computer Vision, From 3D Perception to 3D Reconstruction and beyond - Stanford](https://web.stanford.edu/class/cs231a)
- [Foundations of Computer Vision - Torralba, Isola, Freeman](https://visionbook.mit.edu)
- [Tài liệu OpenCV](https://docs.opencv.org)
