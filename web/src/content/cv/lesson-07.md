---
title: "Tách vật khỏi nền: ngưỡng, hình thái học, contour"
---
Camera treo trên băng chuyền cần đếm số đồng xu đi qua và loại những mảnh kim loại dài rơi lẫn vào. Trước khi đếm hay đo hình dáng, máy phải đổi ảnh xám thành mặt nạ nhị phân: pixel thuộc vật mang giá trị trắng `255`, pixel thuộc nền mang giá trị đen `0`.

## Phân ngưỡng: cố định, Otsu và thích nghi

Cách đơn giản nhất là **phân ngưỡng cố định**: chọn một số `T`, hễ `I[y, x] > T` thì gán `255`, ngược lại gán `0`. Cách này chạy nhanh nhưng dễ hỏng khi đèn yếu đi hay mây che nắng làm toàn bộ độ sáng ảnh trôi khỏi ngưỡng cũ.

Khi vật và nền tương phản rõ, histogram độ sáng có hai đỉnh tách biệt. **Thuật toán Otsu** tự động tìm điểm cắt `T` nằm giữa hai đỉnh mà không cần chỉnh tay. Với mỗi mức thử `T`, ảnh chia thành nhóm nền có tỷ trọng `w0`, trung bình sáng `mu0` và nhóm vật có tỷ trọng `w1`, trung bình `mu1`. Điểm cắt tốt nhất đẩy hai nhóm tách xa nhau nhất, tức làm cực đại **phương sai giữa hai nhóm**:

```text
sigma_b^2(T) = w0(T) * w1(T) * (mu0(T) - mu1(T))^2
```

Máy chỉ việc quét `T` từ `0` tới `255` rồi chọn mức đạt `sigma_b^2(T)` lớn nhất. Với ảnh gồm nửa số điểm quanh mức `40` và nửa quanh mức `200`, tại `T = 120` cả tích `w0 * w1` lẫn hiệu `mu0 - mu1` đều đạt đỉnh nên Otsu cắt ngay chính giữa. Tuy vậy, Otsu vẫn dùng một ngưỡng chung cho toàn ảnh; nó sẽ hỏng nếu vật quá nhỏ làm histogram chỉ còn một đỉnh, hoặc đèn chiếu xiên làm nền ở góc sáng trắng hơn cả vật ở góc tối.

Khi ánh sáng loang không đều như trang giấy bị bóng râm che một nửa, ta dùng **ngưỡng thích nghi**. Tại mỗi pixel `y, x`, máy tính trung bình có trọng số Gauss trong cửa sổ lẻ `BxB` quanh nó rồi đặt ngưỡng riêng `T(y, x) = mean_local(y, x) - C`, với hằng số nhỏ `C` giữ nền phẳng không bị lốm đốm nhiễu. Nhờ so từng điểm với hàng xóm sát cạnh, chữ đen ở cả vùng nắng lẫn vùng râm đều tách sạch. Giới hạn là nếu vật đặc và to hơn hẳn cửa sổ `BxB`, phần ruột đồng màu bên trong vật bị coi nhầm là nền và bị khoét rỗng.

## Hình thái học: co, giãn, mở và đóng

Mặt nạ sau phân ngưỡng thường vương các chấm nhiễu trắng ngoài nền và thủng vài lỗ đen trong lòng vật. Các phép **hình thái học** dọn dẹp mặt nạ bằng cách trượt một khuôn nhỏ gọi là **phần tử cấu trúc**, hình vuông, chữ thập hoặc đĩa tròn cỡ `3x3`, `5x5`:

- **Phép co**, hay `erosion`: điểm đầu ra chỉ giữ màu trắng khi toàn bộ khuôn lọt gọn trong vùng trắng. Phép co gọt mỏng biên, xóa bay đốm trắng nhỏ hơn khuôn và cắt cầu nối mảnh, nhưng làm vật teo nhỏ.
- **Phép giãn**, hay `dilation`: điểm đầu ra thành trắng chỉ cần khuôn chạm ít nhất một pixel trắng. Phép giãn đắp dày biên và lấp lỗ đen nhỏ, nhưng làm vật phình to và dễ dính hai vật gần nhau.
- **Phép mở**, hay `opening`: co trước rồi giãn sau bằng cùng một khuôn. Đốm trắng nhỏ đã bị bước co xóa sạch sẽ không mọc lại được, còn vật lớn được bước giãn đắp trả về cỡ cũ.
- **Phép đóng**, hay `closing`: giãn trước rồi co sau. Bước giãn trám kín các lỗ đen nhỏ trong lòng vật, rồi bước co thu viền ngoài về đúng kích thước ban đầu.

```python
import cv2
import numpy as np

rng = np.random.default_rng(12)
tray = np.full((200, 200), 45, dtype=np.uint8)
coins = [
    (45, 45, 19),
    (115, 42, 21),
    (168, 85, 18),
    (52, 152, 20),
    (128, 148, 20),
]
for cx, cy, r in coins:
    cv2.circle(tray, (cx, cy), r, 205, -1)
    tray[cy - 1 : cy + 2, cx - 1 : cx + 2] = 40

tray[86:98, 18:82] = 200

u = rng.random(tray.shape)
tray[u < 0.012] = 250
tray[u > 0.988] = 5

flag = cv2.THRESH_BINARY | cv2.THRESH_OTSU
t_val, mask = cv2.threshold(tray, 0, 255, flag)
n_raw, _ = cv2.connectedComponents(mask)

ker = cv2.getStructuringElement(
    cv2.MORPH_ELLIPSE, (5, 5)
)
m1 = cv2.morphologyEx(mask, cv2.MORPH_OPEN, ker)
clean = cv2.morphologyEx(m1, cv2.MORPH_CLOSE, ker)
n_clean, _ = cv2.connectedComponents(clean)

print(f"Ngưỡng Otsu tự chọn: {t_val:.0f}")
print(f"Số cụm trước khi lọc: {n_raw - 1}")
print(f"Số cụm sau mở + đóng: {n_clean - 1}")
```

```text
Ngưỡng Otsu tự chọn: 45
Số cụm trước khi lọc: 383
Số cụm sau mở + đóng: 6
```

Trên khay gồm năm đồng xu thủng tâm, một thanh kim loại dài và nhiễu muối tiêu, mặt nạ thô sau Otsu có hàng trăm cụm vì mỗi hạt muối ngoài nền bị tính là một vật. Sau một lượt mở xóa muối trắng và một lượt đóng vá lỗ đen, mặt nạ sạch giữ lại đúng sáu vật thật.

## Thành phần liên thông và đường bao hình học

Hàm `cv2.connectedComponents` thực hiện **gán nhãn thành phần liên thông**: gom các pixel trắng chạm nhau thành từng vùng mang mã `1, 2, ..., K`, còn nền đen mang nhãn `0`. Quy ước 4 láng giềng chỉ xét trên, dưới, trái, phải; quy ước 8 láng giềng tính thêm bốn góc chéo nên nối liền cả hai ô trắng chạm đỉnh chéo bàn cờ.

Để gạt thanh kim loại dài ra khỏi các đồng xu, ta lấy **đường bao** hay `contour` chạy khép kín quanh mép mỗi vật bằng `cv2.findContours`. Từ đường bao, máy đo **diện tích** `A`, **chu vi** `P`, rồi tính **độ tròn**:

```text
C = 4 * pi * A / P^2
```

Hình tròn lý tưởng có `A = pi * r^2` và `P = 2 * pi * r` nên đạt đỉnh `C = 1`. Hình vuông cạnh `a` chỉ đạt `C = pi / 4`, xấp xỉ `0.785`, còn thanh dẹt hay hình răng cưa có chu vi phình dài so với diện tích nên `C` tụt thấp. Trên lưới pixel vuông, đường tròn bị bậc thang hóa nhẹ nên độ tròn đo được chỉ còn khoảng `0.8` tới `0.9`, đủ tách bạch hẳn khỏi thanh dài.

```python
cnts, _ = cv2.findContours(
    clean,
    cv2.RETR_EXTERNAL,
    cv2.CHAIN_APPROX_SIMPLE,
)

coin_cnt = 0
for c in cnts:
    area = cv2.contourArea(c)
    peri = cv2.arcLength(c, True)
    circ = 4.0 * np.pi * area / (peri**2 + 1e-9)
    is_coin = area > 300 and circ > 0.75
    coin_cnt += int(is_coin)
    kind = "Đồng xu" if is_coin else "Vật lạ "
    print(f"{kind} S={area:6.1f} C={circ:.2f}")

print(f"Tổng số đồng xu đếm được: {coin_cnt}")
```

```text
Đồng xu S=1165.0 C=0.80
Đồng xu S=1172.5 C=0.81
Vật lạ  S= 653.5 C=0.35
Đồng xu S= 904.0 C=0.79
Đồng xu S=1031.0 C=0.80
Đồng xu S=1291.5 C=0.83
Tổng số đồng xu đếm được: 5
```

Thanh chữ nhật tuy đủ diện tích nhưng độ tròn thấp nên bị loại làm vật lạ; năm hình tròn đều vượt ngưỡng và được đếm đúng là năm đồng xu.

## Tách vật dính nhau và trừ nền camera tĩnh

Nếu hai đồng xu chạm mép nhau, thành phần liên thông gộp chúng thành một khối số tám có độ tròn thấp làm máy đếm sai. Khi đó người ta dùng thuật toán **đường phân thủy** hay `watershed`: tính khoảng cách từ mỗi pixel trắng tới biên đen gần nhất rồi đổi dấu để tâm mỗi đồng xu thành một đáy thung lũng sâu. Khi cho nước dâng đều từ các đáy thung lũng lên, đường ranh giới nơi hai hồ nước chạm nhau được đắp đập ngăn lại, cắt rời hai đồng xu dính chùm.

Còn khi camera đứng yên nhìn sân ga lát gạch nhiều màu, không ngưỡng sáng nào tách nổi người đi bộ khỏi nền rối. Ta chuyển sang **trừ nền**: lưu mô hình cảnh nền trống `B`, rồi ở khung hình mới `I_t` chỉ đánh dấu những nơi `|I_t - B| > T`. Các bộ trừ nền thực tế như `MOG2` cập nhật thống kê nền chậm theo thời gian để thích nghi khi nắng đổi dần, nhưng vẫn dễ bắt nhầm bóng đổ đi theo vật hoặc lóa tạm thời khi đèn bật đột ngột.

## Dễ nhầm

- Nhớ ngược mở và đóng: phép mở xóa đốm trắng ngoài nền đen, còn phép đóng vá lỗ đen trong vật trắng.
- Đưa ảnh chữ đen trên nền giấy trắng vào phép hình thái học mà quên đảo ngược, khiến co vật biến thành giãn vật vì OpenCV luôn coi vùng khác `0` là vật.
- Lấy thẳng số lượng nhãn `n` của `cv2.connectedComponents` làm số vật mà quên trừ `1` cho nhãn nền `0`.
- Dùng Otsu trên ảnh bị bóng đổ chéo nặng khiến một góc mất vật còn góc kia trắng xóa.

## Nhớ nhanh

- Otsu tự chọn ngưỡng tối đa hóa phương sai giữa hai nhóm sáng tối; ánh sáng không đều phải dùng ngưỡng thích nghi theo cửa sổ cục bộ.
- Phép mở là co rồi giãn để xóa nhiễu trắng lẻ; phép đóng là giãn rồi co để lấp lỗ đen nhỏ.
- Thành phần liên thông và đường bao giúp đếm vật và lọc hình dáng qua diện tích, chu vi cùng độ tròn `4 * pi * A / P^2`.
- Vật dính chùm cần thuật toán đường phân thủy để tách biên, còn camera cố định trên nền rối nên dùng trừ nền.

## Đọc thêm

- [Computer Vision: Algorithms and Applications - Szeliski](https://szeliski.org/Book)
- [Foundations of Computer Vision - Torralba, Isola, Freeman](https://visionbook.mit.edu)
- [Tài liệu OpenCV](https://docs.opencv.org)
