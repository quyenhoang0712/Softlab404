---
title: "Ảnh là một mảng số"
---
Khi mở một bức ảnh chân dung trong Python, thứ bạn cầm không phải khuôn mặt hay màu áo mà là một mảng số nhiều chiều. Chỉ cần nhầm thứ tự trục toạ độ hoặc cộng độ sáng sai kiểu dữ liệu, bức ảnh sẽ biến dạng hoặc loang màu ngay.

## Hệ toạ độ và chiều của mảng ảnh

Ảnh xám là bảng hai chiều có kích thước tức **shape** là `(cao, rộng)`, ký hiệu `(H, W)`. Ảnh màu ba kênh có shape `(H, W, 3)`: mỗi điểm ảnh chứa ba con số cường độ sáng.

Điểm dễ vấp đầu tiên là hướng của hệ trục. Trong mảng ảnh, gốc `(0, 0)` nằm ở góc trên bên trái, chỉ số đầu là hàng `y` đi từ trên xuống dưới, còn chỉ số hai là cột `x` đi từ trái sang phải. Muốn lấy điểm ở cột `x`, hàng `y`, bạn phải viết `img[y, x]` chứ không phải `img[x, y]`. Ngược lại, nhiều hàm của OpenCV như `cv2.rectangle` hay `cv2.resize` lại nhận đối số theo thứ tự hình học `(x, y)` và `(rộng, cao)`.

```text
(0,0) ---- trục x (cột, rộng W) ---->
  |
  |   .-----------------.
trục  |    img[y, x]    |
  y   |  hàng y trước,  |
(cao) |  cột x sau      |
  v   '-----------------'
```

Điểm dễ vấp thứ hai là thứ tự kênh màu. Trình duyệt web, PIL và các mô hình trong torchvision xếp ba kênh đỏ, lục, lam theo thứ tự **RGB**. Riêng OpenCV mặc định dùng thứ tự ngược lại là **BGR**. Nếu đọc ảnh bằng `cv2.imread` rồi đưa thẳng sang nơi chờ RGB, kênh đỏ và kênh lam tráo chỗ khiến bầu trời hoá cam còn quả cà chua chín hoá xanh dương.

Khi gom một lô `N` bức ảnh đưa vào mạng học sâu, thứ tự các chiều lại đổi thêm lần nữa. OpenCV và NumPy xếp lô ảnh theo khuôn **NHWC** là `(số ảnh, cao, rộng, kênh)`. Ngược lại, lớp tích chập của PyTorch chờ khuôn **NCHW** là `(số ảnh, kênh, cao, rộng)` để các điểm cùng kênh nằm liền mạch trong bộ nhớ. Bạn đổi giữa hai khuôn bằng `np.transpose` hoặc `tensor.permute`, tuyệt đối không dùng `reshape` vì `reshape` giữ nguyên dãy ô nhớ nên sẽ cắt trộn các hàng thành sọc rác.

## Kiểu dữ liệu, tràn số và độ sâu bit

Ảnh phổ thông dùng kiểu **uint8**, tức số nguyên không dấu 8 bit từ `0` tối đen tới `255` sáng trắng. Kiểu này chỉ tốn 1 byte mỗi kênh, nhưng cộng trừ trực tiếp trên `uint8` trong NumPy sẽ dính bẫy **tràn số**: vượt quá `255` hay tụt dưới `0` sẽ bị quay vòng theo phép chia lấy dư cho `256`. Chẳng hạn trên `uint8`, mức sáng `250` cộng `20` không dừng ở trắng mà quay vòng về `14` tối đen; mức `10` trừ `30` lại vọt lên `236` sáng chói.

Muốn tính an toàn, bạn dùng `cv2.add` và `cv2.subtract` vốn tự kẹp ở hai biên `0` và `255`, hoặc ép sang kiểu rộng hơn rồi kẹp bằng `np.clip`. Khi đưa vào mạng nơ-ron hay pha trộn ảnh, ta thường chia mảng `uint8` cho `255.0` để sang số thực `float32` trong đoạn `0.0` tới `1.0`. Ở chiều ngược lại, nếu ép mảng thực `0..1` thẳng về `uint8` mà quên nhân `255`, phần lẻ bị cắt cụt làm cả bức ảnh tối đen.

Số bit mỗi kênh gọi là **độ sâu bit**. Ngoài mức 8 bit phổ thông, cảm biến độ sâu, ảnh X-quang y tế và file RAW máy ảnh thường lưu 12, 14 hoặc 16 bit trong mảng `uint16` từ `0` tới `65535`, giúp kéo sáng vùng tối sâu mà không bị vỡ bậc. Ảnh bốn kênh `(H, W, 4)` theo thứ tự `RGBA` hay `BGRA` có thêm **kênh alpha** đo độ đục từ `0` trong suốt tới `255` che kín. Khi dán hình có alpha chuẩn hoá `a` trong `0..1` lên nền, màu tại mỗi điểm là `anh_moi = a * hinh + (1 - a) * nen`.

Đoạn mã sau đối chiếu phép tính quay vòng của NumPy với phép bão hoà của OpenCV trên hai điểm ảnh `uint8`:

```python
import cv2
import numpy as np

anh = np.array([[200, 30]], dtype=np.uint8)
them = np.array([[100, 50]], dtype=np.uint8)

cong_cv = cv2.add(anh, them)
tru_cv = cv2.subtract(anh, them)
print("NumPy cộng:", (anh + them).tolist())
print("OpenCV cộng:", cong_cv.tolist())
print("NumPy trừ:", (anh - them).tolist())
print("OpenCV trừ:", tru_cv.tolist())
```

```text
NumPy cộng: [[44, 80]]
OpenCV cộng: [[255, 80]]
NumPy trừ: [[100, 236]]
OpenCV trừ: [[100, 0]]
```

Trong kết quả của NumPy, điểm vượt trần bị quay vòng xuống mức tối và điểm tụt dưới không lại nhảy lên mức rất sáng. Hai hàm của OpenCV kẹp cứng tại biên cực đại và biên không, giữ đúng bản chất vật lý của độ sáng.

## Cắt vùng bằng view và lọc bằng mặt nạ

Để trích ô chữ nhật từ hàng `y1` tới `y2` và cột `x1` tới `x2`, bạn viết lát cắt `vung = anh[y1:y2, x1:x2]`. Lát cắt cơ bản trong NumPy không tạo mảng mới mà trả về một **view** nhìn chung vào chính vùng nhớ của ảnh gốc. Cách này giúp cắt hàng nghìn hộp vật thể không tốn thêm RAM, nhưng nếu bạn vẽ đè lên `vung`, ảnh gốc cũng bị sửa theo. Muốn tách rời để sửa độc lập, hãy gọi `.copy()`.

Khi cần chọn vùng có hình thù bất kỳ, ta dùng **mặt nạ**: mảng hai chiều `(H, W)` mang giá trị `True, False` hoặc `0, 255`. Lọc và gán màu bằng mặt nạ chạy ở tầng mã máy của NumPy, nhanh hơn hẳn hai vòng lặp `for` trong Python.

Đoạn mã tiếp theo kiểm tra cơ chế chung ô nhớ của `view`, đếm pixel bằng mặt nạ và chuyển ảnh BGR sang khuôn NCHW chuẩn hoá:

```python
khung = np.full((4, 6, 3), 100, dtype=np.uint8)
vung_view = khung[1:3, 2:5]
vung_copy = khung[1:3, 2:5].copy()

print("Chung ô nhớ view:",
      np.shares_memory(khung, vung_view))
print("Chung ô nhớ copy:",
      np.shares_memory(khung, vung_copy))

vung_view[:] = [0, 0, 255]
vung_copy[:] = [255, 0, 0]
print("Pixel gốc [1, 2] BGR:",
      khung[1, 2].tolist())

mat_na = khung[:, :, 2] > 200
print("Số pixel đỏ theo mặt nạ:",
      int(mat_na.sum()))

rgb = cv2.cvtColor(khung, cv2.COLOR_BGR2RGB)
chw = np.transpose(rgb / 255.0, (2, 0, 1))
nchw = chw[np.newaxis]
print("Shape NCHW:", nchw.shape,
      "max:", float(nchw.max()))
```

```text
Chung ô nhớ view: True
Chung ô nhớ copy: False
Pixel gốc [1, 2] BGR: [0, 0, 255]
Số pixel đỏ theo mặt nạ: 6
Shape NCHW: (1, 3, 4, 6) max: 1.0
```

Vì `vung_view` dùng chung ô nhớ với `khung`, lệnh tô màu đỏ BGR lên `vung_view` ghi thẳng vào `khung`, còn lệnh tô màu lam lên `vung_copy` không ảnh hưởng tới ảnh gốc. Mặt nạ trên kênh đỏ đếm đúng số điểm ảnh trong vùng vừa tô, sau đó mảng ba chiều được đảo sang RGB, chia về `0..1` và hoán vị sang mảng bốn chiều theo khuôn NCHW.

## PNG so với JPEG khi lưu xuống đĩa

Định dạng file chỉ khác nhau lúc nằm trên ổ cứng. Ngay khi giải mã vào RAM thành mảng `uint8` ba kênh, cả ảnh PNG lẫn JPEG cùng độ phân giải đều chiếm đúng `H * W * 3` byte như nhau.

| Tiêu chí | PNG | JPEG |
| --- | --- | --- |
| Kiểu nén | Không mất mát | Có mất mát |
| Kênh alpha | Có hỗ trợ | Không hỗ trợ |
| Phù hợp cho | Chữ, nhãn, đồ hoạ | Ảnh chụp tự nhiên |

**PNG** nén bảo toàn nên lưu rồi mở lại giữ nguyên từng con số pixel, giữ nét chữ sắc và hỗ trợ kênh alpha. **JPEG** nén có mất mát bằng cách bỏ bớt chi tiết tần số cao để giảm mạnh dung lượng ảnh chụp, nhưng để lại gợn nhiễu quanh biên sắc. Đặc biệt, không bao giờ lưu mặt nạ nhãn phân đoạn bằng JPEG: nhiễu nén ở biên giữa lớp `1` và lớp `3` sẽ làm nảy sinh giá trị `2`, tạo ra một lớp vật thể giả.

## Dễ nhầm

- **Viết nhầm `img[x, y]` thay vì `img[y, x]`**: mảng luôn đi theo hàng `y` trước rồi cột `x` sau, rất dễ gây tràn chỉ số trên ảnh không vuông.
- **Đổi NHWC sang NCHW bằng `reshape`**: `reshape` không hoán vị trục mà cắt nối thẳng dãy ô nhớ làm nát cấu trúc ảnh; phải dùng `transpose` hoặc `permute`.
- **Quên `.copy()` khi cắt vùng ảnh ra vẽ**: sửa trên lát cắt NumPy sẽ ghi đè trực tiếp lên bức ảnh gốc.
- **Lưu mặt nạ nhãn hoặc ảnh độ sâu bằng JPEG**: phép nén mất mát làm sai lệch mã số nguyên của từng pixel.

## Nhớ nhanh

- Mảng ảnh màu có shape `(H, W, 3)`, gốc `(0, 0)` ở góc trên trái và truy cập bằng `img[y, x]`.
- OpenCV mặc định dùng BGR và NHWC, trong khi PyTorch dùng RGB và NCHW với số thực chuẩn hoá.
- Tính toán trực tiếp trên `uint8` dễ tràn số quay vòng theo mô-đun `256`; hãy ép kiểu rộng hơn rồi `clip` hoặc dùng hàm bão hoà.
- Cắt lát NumPy trả về `view` chung bộ nhớ; chọn PNG khi cần giữ nguyên giá trị pixel và kênh alpha.

## Đọc thêm

- [Tài liệu OpenCV](https://docs.opencv.org)
- [Tài liệu PyTorch](https://docs.pytorch.org)
- [Foundations of Computer Vision (Torralba, Isola, Freeman)](https://visionbook.mit.edu)
