---
title: "Tần số, lấy mẫu và tháp ảnh"
---
Chụp chiếc áo kẻ sọc nhỏ hay màn hình máy tính từ xa, bạn hay thấy nổi lên những đường vân uốn lượn không hề có trên vật thật. Khi thu nhỏ ảnh hàng rào bằng cách cứ vài pixel giữ một pixel, song sắt dày cũng hóa thành vài thanh thưa lệch chỗ. Để hiểu và chặn hiện tượng đó, ta nhìn ảnh như tổng của nhiều con sóng sáng tối.

## Tần số không gian và biến đổi Fourier

Trong ảnh tĩnh, **tần số không gian** đo tốc độ độ sáng thay đổi nhanh hay chậm khi đi qua các pixel. Bầu trời hay mảng tường đổi sáng từ từ là **tần số thấp**, mang bố cục chung. Rìa cạnh sắc, sợi tóc, kẻ sọc mảnh và nhiễu hạt nhảy sáng gấp trong một hai pixel là **tần số cao**. Dưới góc nhìn này, làm mờ ở bài 5 là lọc thông thấp chặn sóng nhanh, còn đạo hàm ở bài 6 là lọc thông cao giữ biến thiên gấp.

Công cụ tách ảnh thành các sóng thành phần là **biến đổi Fourier hai chiều**, tính nhanh bằng thuật toán `FFT`. Mọi ảnh `HxW` đều phân tích được thành tổng các sóng sin và cosin ở đủ mọi tần số và hướng nghiêng. Khi đưa gốc tần số vào giữa phổ, điểm tâm ứng với độ sáng trung bình toàn ảnh; điểm càng xa tâm có tần số càng cao, còn hướng từ tâm tới điểm đó vuông góc với vệt sọc trên ảnh.

Tại mỗi tần số, kết quả Fourier là số phức gồm **biên độ** và **pha**. Biên độ cho biết sóng đó mạnh hay yếu, còn pha ghi vị trí đặt sườn sóng ở đâu để dựng nên cạnh vật tại đúng tọa độ. Nếu ghép biên độ của ảnh con mèo với pha của ảnh ngôi nhà rồi biến đổi ngược lại, bức ảnh hiện ra hình dáng ngôi nhà chứ không phải con mèo: biên độ chỉ mô tả phân bố năng lượng, còn pha mới giữ cấu trúc hình học.

Miền tần số nối với phép lọc qua **định lý tích chập**: tích chập giữa ảnh `I` và nhân lọc `H` trong không gian tương đương phép nhân từng phần tử giữa hai phổ Fourier của chúng:

```text
F(I * H) = F(I) . F(H)
```

Phổ Fourier của hàm chuông Gauss lại là một hàm chuông Gauss nên cắt tần số cao rất êm; ngược lại, phổ của lọc hộp nhấp nhô làm lọt tần số cao gây vệt khối vuông. Với nhân lọc lớn hàng chục pixel, chuyển sang miền tần số bằng `FFT` để nhân rồi biến đổi ngược cũng nhanh hơn trượt nhân lọc trực tiếp.

## Chồng phổ, định lý Nyquist và thu nhỏ ảnh

Xét bức ảnh có sọc sáng tối lặp lại sau mỗi `9` pixel. Nếu thu nhỏ `8` lần bằng cách chỉ nhặt các cột `0, 8, 16, 24, ...`, mỗi bước nhảy `8` ô trên chu kỳ `9` ô bị trễ đúng `1/9` chu kỳ. Dãy điểm mới vẽ ra một con sóng giả khổng lồ dài `9` mẫu mới, ứng với `72` pixel gốc. Sóng nhanh khi lấy mẫu quá thưa đã đội lốt thành sóng chậm giả mạo, gọi là **chồng phổ** hay `aliasing`. Khi sọc vải giao thoa với lưới cảm biến máy ảnh, chồng phổ tạo thành những vân lượn sóng gọi là **vân moiré**.

Điều kiện lấy mẫu an toàn được chốt bởi **định lý lấy mẫu Nyquist**: tần số lấy mẫu `f_s` phải lớn hơn ít nhất hai lần tần số cao nhất `f_max` của tín hiệu:

```text
f_s > 2 * f_max
```

Mỗi chu kỳ sáng tối nhỏ nhất phải trải trên hơn `2` pixel, tức giới hạn Nyquist của lưới ảnh là `0.5` chu kỳ trên mỗi pixel. Khi thu nhỏ ảnh đi `k` lần, mật độ mẫu giảm `k` lần nên ngưỡng Nyquist mới tụt xuống `1 / (2 * k)`. Mọi chi tiết vượt ngưỡng mới này nếu không xóa trước sẽ biến thành răng cưa và vân giả vĩnh viễn trong ảnh nhỏ. Vì vậy, **bắt buộc phải làm mờ thông thấp trước khi lấy mẫu thu nhỏ**.

## Bốn kiểu nội suy khi đổi kích thước

Khi đổi cỡ ảnh, tọa độ điểm mới chiếu ngược về ảnh gốc thường rơi vào số lẻ giữa các pixel nên cần **nội suy**:

- **Láng giềng gần nhất**, cờ `cv2.INTER_NEAREST`: chép nguyên một pixel gần nhất. Không sinh giá trị trung gian lạ nên bắt buộc dùng cho mặt nạ nhãn phân đoạn ở bài 27 để nhãn lớp `1` cạnh lớp `3` không bị trộn thành lớp `2`, nhưng trên ảnh thường gây vỡ ô khi phóng to và chồng phổ nặng khi thu nhỏ.
- **Song tuyến tính**, cờ `cv2.INTER_LINEAR`: mặc định của `cv2.resize`, pha trung bình bốn pixel `2x2` bao quanh. Phóng to mượt và nhanh, nhưng nếu dùng để thu nhỏ tám lần thì mỗi điểm mới chỉ nhìn bốn pixel mà bỏ rơi hàng chục điểm kế bên nên vẫn bị chồng phổ nặng.
- **Song lập phương**, cờ `cv2.INTER_CUBIC`: khớp đa thức bậc ba trên vùng `4x4` pixel, giữ cạnh sắc hơn song tuyến tính khi phóng to nhưng tính toán nặng hơn.
- **Trung bình vùng**, cờ `cv2.INTER_AREA`: khi thu nhỏ, mỗi điểm mới gom trung bình cả ô diện tích tương ứng trên ảnh gốc, tức lọc thông thấp sẵn trước khi gom mẫu. Trong OpenCV, thu nhỏ ảnh chụp luôn nên dùng `INTER_AREA`.

```python
import cv2
import numpy as np

xs = np.arange(288, dtype=np.float32)
wave = 128 + 100 * np.cos(2 * np.pi * xs / 9.0)
stripes = np.tile(wave, (288, 1)).astype(np.uint8)

sub_raw = stripes[::8, ::8]
sub_lin = cv2.resize(
    stripes,
    (36, 36),
    interpolation=cv2.INTER_LINEAR,
)
blur = cv2.GaussianBlur(stripes, (33, 33), 4.0)
sub_gau = blur[::8, ::8]
sub_area = cv2.resize(
    stripes,
    (36, 36),
    interpolation=cv2.INTER_AREA,
)

for name, im in [
    ("Cắt bước thô ", sub_raw),
    ("INTER_LINEAR ", sub_lin),
    ("INTER_AREA   ", sub_area),
    ("Mờ Gauss + cắt", sub_gau),
]:
    sd = float(im.std())
    print(f"{name}: lệch chuẩn = {sd:5.2f}")
```

```text
Cắt bước thô : lệch chuẩn = 70.63
INTER_LINEAR : lệch chuẩn = 66.38
INTER_AREA   : lệch chuẩn =  8.81
Mờ Gauss + cắt: lệch chuẩn =  1.35
```

Khi thu nhỏ sọc chu kỳ chín pixel đi tám lần xuống `36x36`, sọc thật nhỏ hơn hai pixel mới nên nhìn từ xa phải thành nền xám phẳng có độ lệch chuẩn gần không. Cắt bước thô và `INTER_LINEAR` vẫn giữ độ lệch chuẩn rất cao vì sinh bốn sọc giả lớn; `INTER_AREA` giảm mạnh sọc giả, còn làm mờ Gauss trước khi cắt bước dập gợn giả về sát không.

## Tháp Gauss, tháp Laplace và vật thể nhiều cỡ

Một vật thể có thể chiếm nửa ảnh khi đứng gần nhưng chỉ cao chục pixel khi ở xa. Để dùng một bộ dò cỡ cố định tìm vật ở mọi tỷ lệ, ta dựng chồng ảnh nhỏ dần gọi là **tháp ảnh**.

**Tháp Gauss** đặt ảnh gốc ở đáy `G_0`, mỗi bước lên tầng `G_{i+1}` bằng `cv2.pyrDown` sẽ làm mờ Gauss rồi giảm một nửa mỗi cạnh. Tổng số pixel mọi tầng trên cộng lại `1/4 + 1/16 + ...` chưa tới một phần ba ảnh gốc nên rất nhẹ bộ nhớ. Còn **tháp Laplace** giữ riêng dải chi tiết tần số cao bị mất ở mỗi bậc bằng cách phóng to tầng trên rồi trừ khỏi tầng dưới:

```text
L_i = G_i - expand(G_{i+1})
```

Từ ảnh thô nhất ở đỉnh `G_N` cộng ngược dần các tầng hiệu `L_i`, ta khôi phục lại nguyên vẹn ảnh gốc `G_0`, rất tiện để trộn ghép hai ảnh êm ở tần số thấp mà vẫn sắc ở tần số cao.

```python
base = np.full((128, 128), 40, dtype=np.float32)
base[24:104, 24:104] = 180
base[::4, ::4] = 240

g_pyr = [base]
for _ in range(3):
    g_pyr.append(cv2.pyrDown(g_pyr[-1]))

l_pyr = []
for i in range(3):
    up = cv2.pyrUp(g_pyr[i + 1])
    l_pyr.append(g_pyr[i] - up)
l_pyr.append(g_pyr[3])

rec = l_pyr[3]
for i in range(2, -1, -1):
    rec = cv2.pyrUp(rec) + l_pyr[i]

shapes = [x.shape[0] for x in g_pyr]
max_err = float(np.max(np.abs(base - rec)))
print("Cỡ các tầng tháp Gauss:", shapes)
print(f"Sai số khôi phục tối đa: {max_err:.2e}")
```

```text
Cỡ các tầng tháp Gauss: [128, 64, 32, 16]
Sai số khôi phục tối đa: 0.00e+00
```

Cỡ các tầng tháp Gauss giảm nửa đều đặn, và khi cộng ngược tháp Laplace ở kiểu `float32`, sai số khôi phục gần như bằng không.

Sang thời học sâu, đưa cả tháp ảnh qua mạng tích chập sâu quá tốn bộ nhớ và tính toán. Năm 2016, Tsung-Yi Lin và cộng sự đề xuất **Mạng tháp đặc trưng** hay `FPN`: tận dụng các tầng đặc trưng nhỏ dần sẵn có trong mạng tích chập, nối thêm đường truyền từ trên xuống cùng các nhánh nối ngang để tạo đặc trưng giàu ngữ nghĩa ở mọi tỷ lệ với chi phí tăng thêm rất nhỏ, giúp Faster R-CNN phát hiện vật nhiều cỡ trên COCO ở tốc độ 5 khung hình mỗi giây trên GPU.

## Dễ nhầm

- Thu nhỏ ảnh chụp bằng `img[::k, ::k]` hoặc để mặc định `INTER_LINEAR` khi tỷ lệ thu nhỏ lớn, sinh vân moiré và răng cưa không cứu lại được.
- Đổi cỡ mặt nạ nhãn phân đoạn bằng `INTER_LINEAR` hay `INTER_AREA`, làm mã số lớp rời rạc bị pha thành lớp sai dọc biên.
- Tưởng biên độ Fourier nắm giữ hình dáng ảnh; thực tế pha mới quyết định vị trí cạnh và cấu trúc không gian.
- Tính hiệu `G_i - pyrUp(G_{i+1})` của tháp Laplace trên `uint8` làm kẹp mất phần chi tiết âm, không khôi phục lại được ảnh gốc.

## Nhớ nhanh

- Vùng trơn là tần số thấp, cạnh sắc và nhiễu là tần số cao; tích chập trong không gian tương đương nhân phổ trong miền tần số.
- Theo định lý Nyquist, tần số lấy mẫu phải lớn hơn hai lần tần số cực đại, nên bắt buộc làm mờ thông thấp trước khi thu nhỏ ảnh.
- Trong OpenCV: thu nhỏ ảnh chụp dùng `INTER_AREA`, phóng to dùng `INTER_LINEAR` hoặc `INTER_CUBIC`, mặt nạ nhãn dùng `INTER_NEAREST`.
- Tháp Gauss nhìn ảnh ở nhiều cỡ, tháp Laplace tách riêng từng dải chi tiết và dẫn lối cho kiến trúc đa tỷ lệ như `FPN`.

## Đọc thêm

- [Feature Pyramid Networks for Object Detection - Lin và cộng sự, 2016](https://arxiv.org/abs/1612.03144)
- [Computer Vision: Algorithms and Applications - Szeliski](https://szeliski.org/Book)
- [Foundations of Computer Vision - Torralba, Isola, Freeman](https://visionbook.mit.edu)
- [Tài liệu OpenCV](https://docs.opencv.org)
