---
title: "Homography, RANSAC và ghép ảnh"
---
Chụp nghiêng tờ hóa đơn trên bàn làm trang giấy chữ nhật biến thành hình thang méo, còn khi đứng trên đồi chụp hai tấm ảnh kế nhau thì chung một đỉnh núi nằm ở rìa phải ảnh đầu và rìa trái ảnh sau. Cả việc duỗi phẳng tờ giấy lẫn ghép ảnh toàn cảnh đều quy về tìm phép biến đổi ánh xạ điểm giữa hai mặt phẳng ảnh.

## Tọa độ thuần nhất và thang biến đổi phẳng

Phép xoay quanh gốc viết được bằng nhân ma trận `2x2`, nhưng phép dịch `x' = x + tx` là phép cộng lẻ nên không gộp chung chuỗi biến đổi được. Để gom tất cả vào một ma trận `3x3`, ta dùng **tọa độ thuần nhất**: thêm số `1` vào cuối điểm `x, y` thành `[x, y, 1]^T`. Mọi bộ ba nhân cùng hằng số khác không `[w * x, w * y, w]^T` biểu diễn chung một điểm phẳng sau khi chia hai số đầu cho `w`:

```text
[u', v', w]^T = H * [x, y, 1]^T
u = u' / w,   v = v' / w
```

Từ chặt tới lỏng, các phép biến đổi phẳng xếp thành thang năm bậc theo **số bậc tự do**, tức số tham số độc lập:

| Phép biến đổi | Bậc tự do | Đại lượng bảo toàn |
| --- | --- | --- |
| Tịnh tiến | `2` | Hướng, độ dài, diện tích |
| Biến đổi cứng | `3` | Khoảng cách và góc |
| Đồng dạng | `4` | Tỉ lệ độ dài và góc |
| Affine | `6` | Tính song song |
| Homography | `8` | Tính thẳng hàng |

Bốn bậc đầu giữ hàng cuối cố định là `[0, 0, 1]` nên `w = 1`. **Biến đổi cứng** gồm xoay một góc và dịch hai trục; **đồng dạng** hay `similarity` thêm một hệ số phóng đều; **affine** có sáu tham số ở hai hàng đầu, biến hình vuông thành hình bình hành nhưng luôn giữ song song.

Tổng quát nhất là **homography**: hàng cuối `[h7, h8, h9]` làm mẫu số `w` thay đổi theo vị trí để tạo phối cảnh xa gần. Ma trận `H` có `9` phần tử nhưng nhân cả `H` với hằng số khác không bị phép chia cho `w` triệt tiêu, nên chỉ còn `9 - 1 = 8` bậc tự do. Homography biến chữ nhật thành tứ giác lồi bất kỳ và luôn biến đường thẳng thành đường thẳng.

## Khi nào homography đúng và giải từ 4 cặp điểm

Vì ảnh 2D đã mất độ sâu `Z` ở bài 3, không phải cặp ảnh nào chụp cùng một nơi cũng khớp được bằng một ma trận `H`. Homography chỉ đúng hình học trong hai trường hợp:

- **Cảnh phẳng**: mọi điểm đang xét cùng thuộc một mặt phẳng 3D như tờ giấy, mặt tường hay mặt đất nhìn từ rất cao, với vị trí camera tùy ý.
- **Camera chỉ xoay quanh tâm quang học**: tâm ống kính đứng yên một chỗ và chỉ đổi hướng nhìn, dù cảnh có vật gần lẫn núi xa. Nếu bạn vừa chụp vừa bước ngang trước cảnh nhiều lớp độ sâu, cột đèn ở gần trượt mạnh so với nhà ở xa gây **lệch thị sai**, tạo bóng ma hai hình ở vùng ghép.

Do `H` có `8` bậc tự do và mỗi cặp điểm `x, y -> u, v` cho hai phương trình, ta cần tối thiểu **4 cặp điểm** không có ba điểm nào thẳng hàng. Thuật toán **Biến đổi tuyến tính trực tiếp** hay `DLT` nhân chéo mẫu số `w` lên `u = u' / w` và `v = v' / w` để đưa mỗi cặp điểm về hai phương trình bậc nhất của chín phần tử `H`. Gom `N >= 4` cặp thành hệ `A * h = 0`, chuẩn hóa tọa độ điểm quanh gốc rồi giải bằng phân rã `SVD` và tinh chỉnh phi tuyến sai số chiếu trên ảnh.

## RANSAC: tìm đồng thuận giữa điểm khớp sai

Tập khớp từ ORB hay SIFT ở bài 9 luôn lẫn những cặp ghép nhầm gọi là **ngoại lai**. Đưa thẳng tất cả vào `DLT` thì chỉ vài điểm sai nhảy xa hàng trăm pixel cũng kéo hỏng toàn bộ ma trận `H`.

**RANSAC**, tức đồng thuận mẫu ngẫu nhiên, lọc rác bằng cách thử mẫu tối thiểu rồi bỏ phiếu:

- **Bước 1**: bốc ngẫu nhiên tập nhỏ nhất đủ giải mô hình, với homography là `s = 4` cặp điểm.
- **Bước 2**: giải ma trận `H` thử nghiệm từ `4` cặp đó.
- **Bước 3**: chiếu mọi điểm còn lại qua `H`, đếm số cặp có sai số dưới ngưỡng `tau` vài pixel; nhóm điểm đồng thuận này gọi là **nội lai**.
- **Bước 4**: lặp `K` vòng, giữ mô hình nhiều nội lai nhất rồi ước lượng lại `H` trên toàn bộ tập nội lai thắng cuộc.

Gọi `w` là tỉ lệ nội lai thật. Xác suất một vòng bốc sạch cả `s` điểm là `w^s`, xác suất vòng đó hỏng là `1 - w^s`. Để sau `K` vòng độc lập đạt xác suất thành công ít nhất `p` như `0.99`, ta giải `(1 - w^s)^K = 1 - p`:

```text
K = log(1 - p) / log(1 - w^s)
```

Với `p = 0.99, s = 4` và một nửa dữ liệu là rác `w = 0.5`, ta có `w^4 = 0.0625` nên `K ~ 72` vòng, chạy xong tức thì. Nhưng nếu `w` tụt xuống `0.1` thì `K` vọt lên khoảng `46050` vòng; còn nếu mô hình cần `s = 8` điểm ở `w = 0.5` thì `K ~ 1177` vòng. Vì `K` tăng theo hàm mũ của `s`, ta luôn lọc tỉ số Lowe trước để nâng `w` lên.

Đoạn mã sau trộn `80` cặp điểm đúng có nhiễu với `60` cặp rác, rồi so sánh giải trực tiếp không lọc với RANSAC:

```python
import cv2
import numpy as np

cv2.setRNGSeed(0)
rng = np.random.default_rng(0)

H_gt = np.array([
    [0.92, -0.12, 35.0],
    [0.15,  0.88, 20.0],
    [0.0003, 0.0002, 1.0],
], dtype=np.float64)

in1 = rng.uniform([40, 40], [500, 360], (80, 2))
in1 = in1.astype(np.float32)
proj = cv2.perspectiveTransform(
    in1.reshape(-1, 1, 2), H_gt
).reshape(-1, 2)
in2 = proj + rng.normal(0, 0.8, proj.shape)
in2 = in2.astype(np.float32)

out1 = rng.uniform(0, 600, (60, 2))
out2 = rng.uniform(0, 450, (60, 2))
pts1 = np.vstack([in1, out1]).astype(np.float32)
pts2 = np.vstack([in2, out2]).astype(np.float32)

H_all, _ = cv2.findHomography(pts1, pts2, 0)
H_ran, mask = cv2.findHomography(
    pts1, pts2, cv2.RANSAC, 3.0
)

def sai_so(H):
    p = cv2.perspectiveTransform(
        in1.reshape(-1, 1, 2), H
    ).reshape(-1, 2)
    d = np.linalg.norm(p - in2, axis=1)
    return float(d.mean())

n_in = int(mask.sum())
print(f"RANSAC giữ lại: {n_in}/{len(pts1)} cặp")
print(f"Sai số không lọc: {sai_so(H_all):6.2f} px")
print(f"Sai số có RANSAC: {sai_so(H_ran):6.2f} px")
```

```text
RANSAC giữ lại: 80/140 cặp
Sai số không lọc: 121.82 px
Sai số có RANSAC:   1.06 px
```

Khi hơn bốn phần mười dữ liệu là rác, giải trực tiếp bị kéo lệch nặng làm sai số trên điểm thật vọt lên rất lớn. RANSAC gạn đúng nhóm khoảng tám mươi nội lai và đưa sai số trung bình về khoảng một pixel, cùng cỡ với nhiễu đã thêm vào.

## Biến dạng ngược, nắn thẳng giấy tờ và ghép ảnh

Khi uốn ảnh theo `H`, nếu quét từng pixel ảnh nguồn bắn xuôi sang `H * [x, y, 1]^T` trên ảnh đích rồi làm tròn, vùng phóng giãn sẽ thủng đầy lỗ đen. Hàm `cv2.warpPerspective` dùng **biến dạng ngược**: duyệt từng pixel nguyên `u, v` trên ảnh đích, nhân `H^{-1} * [u, v, 1]^T` tìm vị trí thực `x, y` trên ảnh nguồn rồi nội suy song tuyến tính ở bài 8 để phủ màu kín khít.

Nhờ biến dạng ngược, việc **nắn thẳng giấy tờ** rất gọn: xác định bốn góc tờ giấy chụp nghiêng theo đúng thứ tự trên-trái, trên-phải, dưới-phải, dưới-trái, ghép với bốn góc khung chữ nhật đích `(0, 0), (W, 0), (W, H), (0, H)`, tìm `H` bằng `cv2.getPerspectiveTransform` rồi gọi `cv2.warpPerspective` để làm phẳng trang chữ trước khi đọc OCR ở bài 31.

Quy trình **ghép ảnh toàn cảnh** hay `panorama` nối tiếp năm bước: dò điểm đặc trưng SIFT hoặc ORB trên hai ảnh; so khớp kèm kiểm tra tỉ số Lowe; chạy RANSAC tìm `H` ánh xạ ảnh phụ về hệ ảnh gốc; chiếu bốn góc tìm khung bao chung và bù tịnh tiến nếu có tọa độ âm; cuối cùng biến dạng ngược lên khung chung rồi trộn mượt vùng chồng lấp bằng trọng số mờ dần hoặc tháp Laplace ở bài 8. Với cảnh quay rộng gần `180` độ, người ta chiếu ảnh lên mặt trụ hoặc mặt cầu trước khi ghép để rìa ảnh không bị kéo dãn ra vô tận.

## Dễ nhầm

- Ghép panorama bằng homography khi người chụp bước ngang trước cảnh gần xa lẫn lộn, sinh lệch thị sai gây bóng ma.
- Đưa sai thứ tự bốn góc khi nắn giấy tờ khiến ma trận `H` vặn xoắn ảnh thành hình đồng hồ cát.
- Tưởng ma trận `3x3` có `9` bậc tự do thay vì `8` bậc tự do sau khi bỏ tỉ lệ nhân chung.
- Đặt ngưỡng `tau` của RANSAC quá rộng làm lọt điểm rác, hoặc quá hẹp dưới nhiễu đo làm rớt mất điểm đúng.

## Nhớ nhanh

- Tọa độ thuần nhất thêm thành phần `w` để gộp mọi phép biến đổi từ tịnh tiến `2` bậc tự do tới homography `8` bậc tự do vào phép nhân ma trận `3x3`.
- Homography cần tối thiểu `4` cặp điểm không thẳng hàng và chỉ đúng khi cảnh phẳng hoặc khi camera chỉ xoay quanh tâm ống kính.
- RANSAC lặp `K = log(1 - p) / log(1 - w^s)` vòng bốc mẫu tối thiểu để loại ngoại lai rồi giải lại trên toàn tập nội lai.
- Biến dạng ảnh luôn đi ngược bằng `H^{-1}` từ lưới đích về ảnh nguồn kèm nội suy để không thủng lỗ pixel.

## Đọc thêm

- [Computer Vision: Algorithms and Applications - Szeliski](https://szeliski.org/Book)
- [Foundations of Computer Vision - Torralba, Isola, Freeman](https://visionbook.mit.edu)
- [CS231A: Computer Vision, From 3D Perception to 3D Reconstruction and beyond - Stanford](https://web.stanford.edu/class/cs231a)
- [Tài liệu OpenCV](https://docs.opencv.org)
