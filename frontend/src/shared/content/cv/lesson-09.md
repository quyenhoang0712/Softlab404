---
title: "Điểm đặc trưng: tìm và so khớp"
---
Chụp hai bức ảnh một tòa nhà từ hai góc đứng lệch nhau, làm sao máy biết mỏm mái hiên ở ảnh thứ nhất nằm tại pixel nào trên ảnh thứ hai? Nếu cắt một ô vuông trên nền trời xanh hoặc dọc rìa tường thẳng rồi trượt tìm trên ảnh kia, hàng trăm vị trí sẽ khớp hệt nhau.

## Vì sao góc tốt hơn cạnh và bộ dò Harris

Một điểm mốc tốt phải có vùng ảnh lân cận thay đổi rõ rệt ngay khi cửa sổ trượt đi bất kỳ hướng nào. Xét cửa sổ nhỏ quanh `x, y`, khi dịch cửa sổ thêm một đoạn ngắn `u, v`, tổng bình phương độ lệch sáng được đo bởi:

```text
E(u, v) = sum_w [ I(x + u, y + v) - I(x, y) ]^2
```

Trên mảng tường phẳng, dịch hướng nào `E` cũng gần không. Trên cạnh thẳng, dịch vuông góc với cạnh làm `E` tăng vọt, nhưng trượt dọc theo cạnh thì `E` vẫn gần không nên vị trí dọc cạnh hoàn toàn mơ hồ. Chỉ tại **góc**, nơi hai hướng cạnh cắt nhau, dịch đi đâu `E` cũng tăng lớn, định vị được tọa độ duy nhất.

Xấp xỉ bậc nhất `I(x + u, y + v) ~ I(x, y) + Ix * u + Iy * v` bằng đạo hàm Sobel ở bài 6 đưa hàm lệch về dạng bậc hai `E(u, v) ~ [u, v] * M * [u, v]^T`. Ma trận `M` cỡ `2x2` gọi là **ma trận cấu trúc**, gom tổng có trọng số Gauss `w` trong cửa sổ:

```text
M = sum_w [ Ix^2      Ix * Iy ]
          [ Ix * Iy   Iy^2    ]
```

Hai **trị riêng** `lambda_1, lambda_2` của `M` đo tốc độ đổi sáng theo hai trục vuông góc lớn nhất và nhỏ nhất. Cả hai nhỏ là vùng phẳng; một lớn một nhỏ là cạnh; cả hai cùng lớn mới là góc. Để khỏi khai căn tìm trị riêng tại mọi pixel, **bộ dò góc Harris** gộp định thức `det(M) = lambda_1 * lambda_2` và vết `trace(M) = lambda_1 + lambda_2` thành điểm số:

```text
R = det(M) - k * trace(M)^2
```

Hệ số `k` thường chọn từ `0.04` tới `0.06`. Thử với `k = 0.05`: tại cạnh thẳng có `lambda_1 = 100, lambda_2 = 1`, `R = 100 - 0.05 * 101^2 = -410.05` âm; tại góc có `lambda_1 = 100, lambda_2 = 100`, `R = 10000 - 0.05 * 200^2 = 8000` dương lớn. Máy chỉ giữ các cực đại cục bộ có `R` vượt ngưỡng dương.

Vì trị riêng không đổi khi quay trục tọa độ, Harris có **bất biến xoay**. Tuy nhiên Harris thiếu **bất biến tỉ lệ**: khi phóng to ảnh gấp ba, góc nhọn trước kia nằm gọn trong cửa sổ nhỏ nay trải dài thành đoạn cong thoải và bị nhìn nhầm thành cạnh.

## SIFT đa tỉ lệ và ORB nhị phân

Bài toán đặc trưng tách làm hai phần: **bộ dò** tìm vị trí, kích thước, hướng của điểm mốc; **bộ mô tả** tóm tắt vùng ảnh quanh điểm đó thành một vector chữ ký để đem so.

Để bất biến cả tỉ lệ lẫn xoay, **SIFT** làm việc trên tháp ảnh ở bài 8 qua ba bước:

- **Dò cực trị bằng hiệu hai Gauss** hay `DoG`: ở mỗi tầng tháp, ảnh được làm mờ với nhiều mức `sigma` tăng dần rồi lấy hai ảnh mờ kề nhau trừ nhau nhằm xấp xỉ Laplacian chuẩn hóa tỉ lệ. Điểm lớn hơn hoặc nhỏ hơn cả `26` láng giềng trong không gian lẫn hai mức mờ trên dưới sẽ được tinh chỉnh tọa độ và lọc bỏ nếu rơi trên cạnh mảnh. Mức `sigma` đạt cực trị cho biết bán kính tự nhiên của đốm đặc trưng.
- **Gán hướng chính**: trong vùng lân cận co giãn theo `sigma`, máy gom độ lớn gradient vào biểu đồ `36` ngăn phủ `360` độ. Đỉnh cao nhất xác định hướng chính để xoay khung lấy mẫu theo hướng này, tạo bất biến xoay.
- **Tạo mô tả 128 chiều**: vùng ảnh đã chuẩn hóa cỡ `sigma` và góc xoay được chia thành `4x4` ô con, mỗi ô gom gradient vào `8` hướng, ghép thành vector `4 * 4 * 8 = 128` số thực. Vector được chuẩn hóa độ dài về `1`, kẹp trần `0.2` rồi chuẩn hóa lại để bớt nhạy khi đổi sáng.

SIFT rất bền nhưng nặng tính toán. Khi cần tốc độ cao trên robot hay điện thoại, **ORB** dùng chuỗi bit nhị phân gọn nhẹ hơn. ORB dựng tháp ảnh rồi xét vòng tròn `16` pixel quanh tâm theo quy tắc `FAST` để bắt góc nhanh, sau đó lấy vector nối tâm vùng ảnh tới **trọng tâm cường độ sáng** làm hướng chính.

Phần mô tả của ORB xoay bộ mẫu `256` cặp vị trí quanh tâm theo hướng chính rồi so sáng từng cặp: điểm đầu tối hơn điểm sau thì ghi bit `1`, ngược lại ghi `0`, gói gọn trong `32` byte. Hai chuỗi bit được so bằng **khoảng cách Hamming**, tức số vị trí bit khác nhau, tính chỉ bằng một phép `XOR` kèm đếm bit `1` nên nhanh hơn khoảng cách Euclid nhiều lần, đổi lại kém bền hơn SIFT khi tỉ lệ thay đổi quá lớn.

## So khớp, kiểm tra tỉ số Lowe và kiểm chéo

Có hai tập mô tả `A` và `B`, bước **so khớp** vét cạn với `cv2.BFMatcher` tìm cho mỗi điểm thuộc `A` điểm gần nhất trong `B`. Rắc rối là điểm gần nhất luôn tồn tại dù điểm thật đã bị che khuất hoặc cảnh có nhiều ô cửa sổ giống hệt nhau, còn đặt ngưỡng khoảng cách cứng thì không hợp mọi cảnh.

**Kiểm tra tỉ số của Lowe** lấy hai ứng viên gần nhất trong `B` có khoảng cách `d1 <= d2` và chỉ nhận cặp khớp khi ứng viên đầu vượt trội kẻ về nhì:

```text
d1 < r * d2
```

Với `r` khoảng `0.75`, cặp rõ ràng có `d1 = 24, d2 = 76` đạt tỉ số `0.32` được giữ; hai ô gạch lặp có `d1 = 24, d2 = 27` cho tỉ số `0.89` bị loại ngay dù `d1` nhỏ. Cách lọc khác là **kiểm chéo**: chỉ nhận cặp `a, b` khi `b` gần `a` nhất chiều xuôi và `a` cũng gần `b` nhất chiều ngược lại.

Đoạn mã sau vẽ ảnh nhiều khối hình, xoay `35` độ kèm thu nhỏ `0.85` lần và phủ nhiễu, rồi đo tỉ lệ khớp ORB đúng trước và sau lọc tỉ số Lowe:

```python
import cv2
import numpy as np

rng = np.random.default_rng(42)
img1 = np.full((280, 280), 30, dtype=np.uint8)
for _ in range(28):
    x, y = rng.integers(55, 185, size=2).tolist()
    w, h = rng.integers(15, 42, size=2).tolist()
    col = int(rng.integers(85, 245))
    p2 = (x + w, y + h)
    cv2.rectangle(img1, (x, y), p2, col, -1)
cv2.circle(img1, (115, 140), 30, 230, 3)
cv2.line(img1, (65, 75), (215, 205), 250, 2)

M_gt = cv2.getRotationMatrix2D(
    (140, 140), 35, 0.85
)
rot = cv2.warpAffine(
    img1, M_gt, (280, 280), borderValue=30
)
noisy = rot + rng.normal(0, 5.0, rot.shape)
img2 = np.clip(noisy, 0, 255).astype(np.uint8)

orb = cv2.ORB.create(nfeatures=300)
kp1, des1 = orb.detectAndCompute(img1, None)
kp2, des2 = orb.detectAndCompute(img2, None)

bf = cv2.BFMatcher(cv2.NORM_HAMMING)
knn = bf.knnMatch(des1, des2, k=2)
raw = [p[0] for p in knn if len(p) >= 1]
good = [
    p[0] for p in knn if len(p) == 2
    and p[0].distance < 0.75 * p[1].distance
]

def dem_dung(matches):
    ok = 0
    for m in matches:
        x1, y1 = kp1[m.queryIdx].pt
        x2, y2 = kp2[m.trainIdx].pt
        px, py = M_gt @ np.array([x1, y1, 1.0])
        if np.hypot(px - x2, py - y2) < 4.0:
            ok += 1
    return ok, len(matches)

n1, n2 = len(kp1), len(kp2)
r_ok, r_n = dem_dung(raw)
g_ok, g_n = dem_dung(good)
print(f"Số điểm ORB: ảnh1={n1}, ảnh2={n2}")
print(f"Khớp thô : {r_ok}/{r_n} đúng (<4 px)")
print(f"Sau Lowe : {g_ok}/{g_n} đúng (<4 px)")
```

```text
Số điểm ORB: ảnh1=239, ảnh2=293
Khớp thô : 180/239 đúng (<4 px)
Sau Lowe : 118/121 đúng (<4 px)
```

Khớp thô giữ toàn bộ điểm nên lẫn nhiều cặp ghép nhầm. Sau kiểm tra tỉ số Lowe, số cặp giảm xuống nhưng phần lớn các cặp còn lại đều rơi sát vị trí thật dưới bốn pixel, rất sạch để đưa sang RANSAC ở bài 10.

## Học sâu: SuperPoint và LightGlue

Khi ghép ảnh ngày với đêm, khác mùa hoặc góc nhìn quá xiên, đặc trưng viết tay như SIFT và ORB sụt mạnh số điểm lặp lại.

Năm 2017, Daniel DeTone và cộng sự đề xuất **SuperPoint**, mạng tích chập toàn phần chạy trên ảnh nguyên cỡ, tính đồng thời điểm đặc trưng mức pixel và vector mô tả trong một lượt truyền xuôi. Nhờ kỹ thuật **Thích nghi Homography** tự tạo nhãn giả qua nhiều phép chiếu phẳng đa tỉ lệ trên tập MS-COCO, SuperPoint bắt được tập điểm phong phú hơn các bộ dò góc truyền thống và ước lượng homography trên HPatches vượt LIFT, SIFT cùng ORB.

Bên cạnh bước dò và mô tả, khâu so khớp cũng dùng mạng học sâu. Năm 2023, Philipp Lindenberger và cộng sự giới thiệu **LightGlue**, cải tiến từ SuperGlue giúp nhẹ bộ nhớ, tính toán nhanh, dễ huấn luyện và chính xác hơn. LightGlue tự thích nghi theo độ khó: gặp cặp ảnh chồng lấp rộng và ít đổi ngoại hình, mạng dừng sớm nên chạy nhanh hơn hẳn, phù hợp cho dựng cảnh 3D nhạy độ trễ.

## Dễ nhầm

- Chọn điểm dọc cạnh thẳng làm mốc khớp khiến tọa độ trượt dọc theo cạnh bị mơ hồ.
- Tưởng Harris bất biến tỉ lệ; thực tế phóng to ảnh mạnh sẽ biến góc nhọn trong cửa sổ nhỏ thành cạnh.
- Đo mô tả nhị phân ORB bằng `NORM_L2` thay vì khoảng cách Hamming `NORM_HAMMING`.
- Bật `crossCheck=True` trong `BFMatcher` cùng lúc với `knnMatch` có `k=2`, gây lỗi vì kiểm chéo chỉ trả một láng giềng.

## Nhớ nhanh

- Góc là nơi cả hai trị riêng của ma trận cấu trúc `M` cùng lớn, chấm nhanh qua `R = det(M) - k * trace(M)^2`.
- SIFT tìm cực trị hiệu hai Gauss để lấy cỡ, xoay theo hướng gradient chính và tạo vector mô tả `128` chiều.
- ORB dò góc nhanh trên tháp ảnh và mô tả bằng `256` bit nhị phân, so khớp tốc độ cao bằng khoảng cách Hamming.
- Kiểm tra tỉ số Lowe `d1 < r * d2` loại khớp mơ hồ trên vân lặp; khi đổi sáng và góc nhìn gắt, SuperPoint và LightGlue bền hơn.

## Đọc thêm

- [SuperPoint: Self-Supervised Interest Point Detection and Description - DeTone và cộng sự, 2017](https://arxiv.org/abs/1712.07629)
- [LightGlue: Local Feature Matching at Light Speed - Lindenberger và cộng sự, 2023](https://arxiv.org/abs/2306.13643)
- [Computer Vision: Algorithms and Applications - Szeliski](https://szeliski.org/Book)
- [Tài liệu OpenCV](https://docs.opencv.org)
