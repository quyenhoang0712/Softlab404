---
title: "Màu, ánh sáng và histogram"
---
Một tờ giấy trắng đặt dưới đèn ngủ dây tóc sẽ cho ra điểm ảnh màu vàng cam trên máy ảnh. Màu ghi trên ảnh không phải thuộc tính riêng của tờ giấy, mà là kết quả nhân ba yếu tố: nguồn sáng, bề mặt vật và cảm biến.

## Màu sinh ra từ đâu và ba không gian màu

Ở mỗi bước sóng `w`, nguồn sáng phát năng lượng `E(w)`, bề mặt phản xạ tỉ lệ `S(w)` trong `0..1`, rồi kính lọc kênh `k` của cảm biến thu theo độ nhạy `C_k(w)`. Cường độ điểm ảnh trên mỗi kênh Đỏ, Lục, Lam là tổng tích ba đại lượng này:

```text
I_k = tổng_w  E(w) * S(w) * C_k(w)
```

Chỉ từ ba số `R, G, B` tại một điểm, máy không tách ngay được màu bề mặt `S(w)` khỏi màu đèn `E(w)`. Trong không gian **RGB**, sắc màu và độ sáng bị trộn vào cả ba kênh: khi bóng mây che quả bóng đỏ, cả `R, G, B` đều giảm mạnh làm ngưỡng lọc màu trên RGB rất dễ gãy. Ta chọn không gian màu theo mục đích sử dụng:

| Không gian | Ba kênh thành phần | Khi nào nên dùng |
| --- | --- | --- |
| RGB / BGR | Đỏ, Lục, Lam | Hiển thị, đưa vào mạng học sâu |
| HSV | Tông H, Độ đậm S, Sáng V | Tách vật theo màu dưới bóng râm |
| CIE Lab | Sáng L, trục a, trục b | Đo lệch màu, chỉnh sáng giữ tông |

Không gian **HSV** tách tông màu `H` và độ bão hoà `S` khỏi độ sáng `V`: bóng râm trên quả bóng đỏ chủ yếu làm giảm `V` còn `H` ít đổi. Trong OpenCV kiểu `uint8`, vòng màu `360` độ được chia đôi để vừa một byte nên `H` chạy từ `0` tới `179`, còn `S` và `V` chạy `0..255`. Lưu ý hai điều: màu đỏ nằm vắt qua mốc `0` độ nên tách làm hai đoạn đầu thấp `0..10` và đầu cao `170..179`; khi màu quá nhạt (`S` thấp) hoặc quá tối (`V` thấp) thì `H` nhảy nhiễu không dùng được.

Không gian **Lab** gom độ sáng vào kênh `L`, còn `a` chạy từ lục sang đỏ và `b` từ lam sang vàng. Khoảng cách Euclid trong Lab khớp gần đều với độ lệch màu theo mắt người, rất hợp để kiểm màu sơn hay chỉnh sáng mà không biến sắc.

Đoạn mã sau tạo ảnh BGR có ba ô đỏ gồm đỏ cam, đỏ hồng và đỏ trong bóng râm cùng một ô xanh lá trên nền xám, rồi lọc màu đỏ bằng HSV:

```python
import cv2
import numpy as np

anh = np.full((6, 8, 3), 120, dtype=np.uint8)
anh[0:2, 0:2] = [20, 50, 220]   # đỏ cam
anh[0:2, 3:5] = [60, 20, 220]   # đỏ hồng
anh[3:5, 0:2] = [10, 25, 110]   # đỏ bóng râm
anh[3:5, 3:5] = [30, 200, 30]   # xanh lá

hsv = cv2.cvtColor(anh, cv2.COLOR_BGR2HSV)
d1 = cv2.inRange(
    hsv, np.array([0, 100, 50]),
    np.array([10, 255, 255]),
)
d2 = cv2.inRange(
    hsv, np.array([170, 100, 50]),
    np.array([179, 255, 255]),
)
mat_na_do = cv2.bitwise_or(d1, d2)

print("Chỉ lấy đầu thấp:", int((d1 > 0).sum()))
print("Gộp cả hai đầu H:",
      int((mat_na_do > 0).sum()))
```

```text
Chỉ lấy đầu thấp: 8
Gộp cả hai đầu H: 12
```

Chỉ lọc đoạn `H` thấp sẽ bắt được ô đỏ cam và ô đỏ bóng râm nhưng bỏ sót ô đỏ hồng ở sát `179`. Gộp hai đầu `H` kèm ngưỡng dưới cho `S` và `V` giúp giữ đủ cả ba ô đỏ mà vẫn loại ô xanh lá và nền xám.

## Ảnh xám có trọng số và đường cong gamma sRGB

Khi đổi ảnh màu sang xám, ta không lấy trung bình đều `(R + G + B) / 3`. Mắt người thấy màu lục sáng hơn hẳn màu lam ở cùng công suất phát, nên chia đều sẽ dìm cỏ xanh quá tối và đẩy trời xanh quá sáng. Mã chuyển `cv2.COLOR_BGR2GRAY` trong `cv2.cvtColor` lấy tổng có trọng số theo độ nhạy của mắt:

```text
Y = 0.299 * R + 0.587 * G + 0.114 * B
```

Ngoài ra, cảm biến đếm hạt ánh sáng tuyến tính nhưng mắt lại nhạy với chênh lệch vùng tối hơn vùng sáng. Nếu lưu thẳng ánh sáng tuyến tính `I_lin` vào 256 mức `uint8`, vùng tối thiếu bậc sẽ bị bệt thành vệt, còn vùng sáng tốn quá nhiều mã số. Vì thế chuẩn **sRGB** nén `I_lin` trong `0..1` bằng đường cong **gamma** luỹ thừa xấp xỉ `1 / 2.2` trước khi lưu file, rồi màn hình luỹ thừa `2.2` để trả lại ánh sáng:

```text
I_srgb = I_lin ^ (1 / 2.2)
I_lin  = I_srgb ^ 2.2
```

Do phép nén phi tuyến này, **tính trung bình trực tiếp trên ảnh sRGB là sai vật lý**. Xét bàn cờ gồm nửa số ô đen `I_lin = 0` và nửa số ô trắng `I_lin = 1`. Nhìn từ xa, độ sáng trung bình thật là `0.5`, ứng với mã sRGB khoảng `(0.5 ^ (1 / 2.2)) * 255 = 186`. Nếu thu nhỏ ảnh bằng cách cộng trung bình thẳng trên `uint8` sRGB, ta ra `(0 + 255) / 2 = 127.5`, phát lên màn hình chỉ còn mức sáng vật lý `0.5 ^ 2.2 = 0.22`, hụt hơn nửa độ sáng thật và gây viền sẫm giả giữa hai mảng màu.

## Cân bằng trắng với giả thuyết thế giới xám

**Cân bằng trắng** khử màu ám của đèn để vật trắng ngoài đời trở về đúng `R = G = B`. Thuật toán **Gray World** dựa trên giả thuyết thế giới xám: trong cảnh có đủ nhiều màu đa dạng, màu trung bình toàn ảnh là màu xám trung tính. Nếu trung bình kênh đỏ trội lên còn kênh lam hụt xuống, ta coi đó là màu đèn và nhân bù từng kênh theo tỷ lệ nghịch.

Đoạn mã sau giả lập ảnh bốn ô màu bị ám đèn vàng rồi khôi phục bằng Gray World:

```python
goc = np.full((4, 4, 3), 140.0)
goc[0:2, 0:2] = [80, 80, 180]
goc[0:2, 2:4] = [80, 180, 80]
goc[2:4, 0:2] = [180, 80, 80]

anh_am = goc * [0.65, 1.0, 1.3]
am_vang = anh_am.astype(np.uint8)
tb_kenh = am_vang.mean(axis=(0, 1))
ty_le = tb_kenh.mean() / tb_kenh
da_sua = np.clip(am_vang * ty_le, 0, 255)
da_sua = da_sua.astype(np.uint8)

print("Ô xám dưới đèn vàng BGR:",
      am_vang[3, 3].tolist())
print("Ô xám sau Gray World BGR:",
      da_sua[3, 3].tolist())
```

```text
Ô xám dưới đèn vàng BGR: [91, 140, 182]
Ô xám sau Gray World BGR: [137, 137, 137]
```

Dưới đèn vàng, ô xám trung tính có kênh đỏ trội hẳn và kênh lam tụt sâu; sau bước nhân bù Gray World, ba kênh BGR của ô xám trở lại ngang nhau. Giới hạn của Gray World là khi cảnh chỉ có một màu áp đảo như bãi cỏ xanh hay mặt biển kín khung hình, thuật toán tưởng nhầm là màu đèn và bù ngược làm sai màu toàn ảnh.

## Histogram, cân bằng toàn cục và CLAHE

**Histogram** của ảnh xám `uint8` đếm số điểm ảnh ở từng mức sáng từ `0` tới `255`. Đồ thị dồn sát `0` báo thiếu sáng; dựng cột nhọn ở `255` báo cháy sáng mất chi tiết; tụ hẹp ở giữa báo ảnh mù mờ ít tương phản.

Phép **cân bằng histogram** bằng `cv2.equalizeHist` dùng phân phối tích luỹ trải đều các mức sáng ra toàn thang `0..255`. Tuy nhiên, gộp chung một bảng đếm toàn ảnh sẽ làm hỏng cảnh vừa có góc tối vừa có cửa sổ nắng, hoặc kéo nhiễu hạt trên mảng nền tối phẳng rộng lớn thành đốm loang lổ.

Thuật toán **CLAHE**, tức cân bằng histogram thích nghi có giới hạn tương phản qua `cv2.createCLAHE`, sửa cả hai lỗi đó: chia ảnh thành lưới ô nhỏ như `8x8` để tăng tương phản cục bộ rồi nội suy mượt qua biên ô, đồng thời cắt ngọn mọi cột histogram vượt `clipLimit` để kìm nhiễu nền phẳng. Với ảnh màu, chỉ chạy CLAHE trên kênh sáng `L` của Lab hoặc `V` của HSV, không chạy rời từng kênh R, G, B.

## Dễ nhầm

- **Quên màu đỏ nằm hai đầu kênh H trong OpenCV**: `H` chạy `0..179` nên chỉ lọc đầu thấp sẽ bỏ sót sắc đỏ hồng ở đoạn `170..179`.
- **Cân bằng histogram riêng từng kênh R, G, B**: kéo giãn độc lập ba kênh làm lệch hẳn màu gốc; hãy đổi sang Lab và chỉ sửa kênh `L`.
- **Tính trung bình pha sáng trực tiếp trên sRGB**: đường cong gamma phi tuyến làm vùng pha trộn hoặc thu nhỏ bị tối hơn năng lượng sáng thật.
- **Dùng Gray World cho cảnh một màu chủ đạo**: khung hình toàn lá cây hay biển xanh sẽ bị bù ngược thành tím hoặc cam.

## Nhớ nhanh

- Màu pixel là tích hợp của phổ nguồn sáng, độ phản xạ bề mặt và độ nhạy cảm biến.
- Dùng RGB cho hiển thị và học sâu, HSV để tách màu dưới bóng râm, Lab để đo lệch màu và chỉnh độ sáng.
- Ảnh xám lấy tổng có trọng số ưu tiên kênh lục; ảnh sRGB đã mã hoá gamma nên không tuyến tính với năng lượng sáng.
- Histogram chẩn đoán nhanh độ phơi sáng, còn CLAHE tăng tương phản cục bộ mà không thổi bùng nhiễu nền nhờ `clipLimit`.

## Đọc thêm

- [Foundations of Computer Vision (Torralba, Isola, Freeman)](https://visionbook.mit.edu)
- [Computer Vision: Algorithms and Applications (Szeliski)](https://szeliski.org/Book)
- [Tài liệu OpenCV](https://docs.opencv.org)
