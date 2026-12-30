---
title: "Theo dõi nhiều vật"
---
Camera ở cửa hàng cần đếm bao nhiêu người đã vào. Bộ phát hiện cho biết khung này có 5 người, khung sau có 5 người, nhưng không biết có phải cùng 5 người đó không. **Theo dõi nhiều vật** (MOT) gán cho mỗi người một mã số và giữ mã đó suốt video.

Cách phổ biến nhất là **theo dõi bằng phát hiện**: chạy bộ phát hiện trên từng khung, rồi nối các hộp qua các khung. Phần nối là nội dung của bài này. Và một điều nên biết từ đầu: chất lượng bộ phát hiện quyết định phần lớn kết quả.

## Kalman: đoán rồi sửa

Muốn nối đúng, phải đoán khung sau vật ở đâu. **Bộ lọc Kalman** giữ một ước lượng kèm **độ không chắc**, và lặp hai bước:

1. **Đoán**: dời vị trí theo vận tốc. Độ không chắc tăng, vì vật có thể đổi tốc độ.
2. **Sửa**: có phép đo mới thì lấy điểm nằm giữa dự đoán và phép đo. Độ không chắc giảm.

Nằm giữa ở đâu? Bên nào chắc hơn thì gần bên đó hơn. Ví dụ một chiều:

```text
đoán: x = 100, phương sai 4
đo  : z = 106, phương sai 2 (đo chắc hơn)

K = 4 / (4 + 2) = 0.67         hệ số Kalman
x = 100 + 0.67 * (106 - 100) = 104
phương sai mới = (1 - 0.67) * 4 = 1.33
```

Phương sai mới nhỏ hơn cả hai bên: gộp hai nguồn tin luôn chắc hơn từng nguồn. Khi vật bị che, không có phép đo, bộ lọc chỉ chạy bước đoán. Vị trí vẫn trôi theo vận tốc cũ và độ không chắc phình dần, đúng như trực giác.

Với hộp, trạng thái gồm tâm, cỡ, tỉ lệ và vận tốc của chúng. Vận tốc không đo trực tiếp, nó được suy ra từ việc dự đoán cứ lệch về một phía.

## Gán: hộp nào thuộc ai

Có `M` track đã đoán vị trí và `N` hộp mới. Lập bảng giá, ví dụ `1 - IoU`, rồi tìm cách ghép một đối một có tổng giá nhỏ nhất bằng thuật toán Hungarian như ở DETR, bài 25. Cặp nào IoU quá thấp thì cắt bỏ dù được ghép.

## SORT, DeepSORT, ByteTrack

**SORT** (2016) chỉ gồm đúng hai thứ trên: Kalman và Hungarian trên IoU. Nó chạy 260 khung mỗi giây mà ngang các bộ theo dõi hàng đầu khi ấy. Tác giả còn cho thấy chỉ đổi bộ phát hiện đã cải thiện theo dõi tới 18.9%. Điểm yếu: người khuất sau cột vài giây rồi hiện ra là thành mã mới.

**DeepSORT** (2017) thêm **ngoại hình**. Mỗi hộp được đưa qua một mạng nhúng, giống nhận diện mặt ở bài 30 nhưng cho cả người. Track nhớ các vector gần đây, và giá ghép kết hợp độ giống ngoại hình với vị trí. Người khuất rồi hiện lại được nhận ra nhờ quần áo. Số lần đổi mã giảm 45%.

**ByteTrack** (2021) để ý một thứ bị vứt đi: hộp điểm thấp. Người đang bị che dần có điểm tụt từ 0.9 xuống 0.3, và mọi bộ theo dõi đều lọc mất đúng lúc cần nhất. ByteTrack ghép hai lượt:

```text
lượt 1: hộp điểm cao   với mọi track
lượt 2: hộp điểm thấp  với track còn thừa
        (hộp thấp không ai nhận -> coi là nền, bỏ)
hộp cao không ai nhận -> mở track mới
```

Hộp thấp chỉ được **nối dài** track đang có, không được tạo track mới, nên rác nền không lọt vào.

## Đời của một track

- **Chờ xác nhận**: mới thấy một hai khung, chưa cho mã chính thức để tránh rác.
- **Đang bám**: được ghép đều.
- **Mất dấu**: không ghép được, vẫn chạy bước đoán và chờ, ví dụ 30 khung.
- **Kết thúc**: chờ quá hạn.

Hai con số đếm khung ở đây phải tính theo FPS. Video 10 khung mỗi giây mà chờ 30 khung là chờ 3 giây.

## Code: hai người đi ngược chiều, một người bị che

```python
import numpy as np

F = np.array([[1., 1.], [0., 1.]])  # x += v
H = np.array([[1., 0.]])            # chỉ đo x
Q = np.diag([0.05, 0.05])
R = np.array([[4.0]])

class Track:
    def __init__(self, z):
        self.x = np.array([z, 0.0])
        self.P = np.diag([4.0, 25.0])

    def doan(self):
        self.x = F @ self.x
        self.P = F @ self.P @ F.T + Q

    def sua(self, z):
        S = H @ self.P @ H.T + R
        K = self.P @ H.T @ np.linalg.inv(S)
        self.x = self.x + K @ (z - H @ self.x)
        self.P = (np.eye(2) - K @ H) @ self.P

rng = np.random.default_rng(3)
that = lambda t: np.array([10 + 3.0 * t,
                           130 - 3.0 * t])
A, B = Track(10.0), Track(130.0)
e_do, e_loc = [], []
for t in range(1, 41):
    z = that(t) + rng.normal(0, 2, 2)
    A.doan()
    B.doan()
    che = 17 <= t <= 23     # hai người giao nhau
    if not che:
        a, b = A.x[0], B.x[0]
        thuan = abs(z[0] - a) + abs(z[1] - b)
        cheo = abs(z[1] - a) + abs(z[0] - b)
        if cheo < thuan:
            z = z[::-1]
        A.sua(z[:1])
        B.sua(z[1:])
        if t > 10:
            e_do.append(abs(z[0] - that(t)[0]))
            e_loc.append(abs(A.x[0] - that(t)[0]))
    if t in (1, 16, 23, 24, 40):
        s = np.sqrt(A.P[0, 0])
        ch = " che" if che else ""
        print(f"khung {t:2d}{ch}:"
              f" A thật {that(t)[0]:.0f},"
              f" lọc {A.x[0]:.1f} ± {s:.1f}")
print(f"vận tốc A đoán {A.x[1]:.2f} (thật 3.00)")
print(f"sai số đo {np.mean(e_do):.2f},"
      f" sau lọc {np.mean(e_loc):.2f}")
print("cuối cùng A đúng là A:",
      abs(A.x[0] - that(40)[0]) < 5)
```

```text
khung  1: A thật 13, lọc 16.2 ± 1.9
khung 16: A thật 58, lọc 58.2 ± 1.2
khung 23 che: A thật 79, lọc 78.5 ± 4.7
khung 24: A thật 82, lọc 84.4 ± 1.9
khung 40: A thật 130, lọc 131.1 ± 1.2
vận tốc A đoán 3.27 (thật 3.00)
sai số đo 1.64, sau lọc 1.12
cuối cùng A đúng là A: True
```

Trong lúc bị che, độ không chắc phình lên khoảng bốn lần, rồi co lại ngay khi thấy lại người. Nhờ có vận tốc, A đi ra ở phía bên kia và vẫn giữ mã của A. Một bộ nối chỉ nhìn "hộp nào gần chỗ cũ nhất" rất dễ đổi mã hai người ở đây. Sai số sau lọc cũng nhỏ hơn sai số đo.

## Chấm điểm

- **MOTA** `= 1 - (FN + FP + số lần đổi mã) / tổng vật thật`. Vì FN và FP nhiều hơn đổi mã rất nhiều, MOTA thật ra chủ yếu chấm bộ phát hiện.
- **IDF1**: F1 tính trên việc giữ đúng mã cả đoạn dài. Nghiêng về phía nối.
- **HOTA** (2020): căn bậc hai của tích giữa điểm phát hiện và điểm nối, lấy trung bình trên nhiều ngưỡng IoU. Giỏi một bên mà kém bên kia thì không cao được.

Nếu việc của bạn là đếm người qua cửa, hãy đo thẳng sai số đếm. Không thước nào ở trên thay được nó.

## Khi nào hỏng

Camera di chuyển làm mọi hộp cùng dời, Kalman tưởng ai cũng đổi tốc độ; sửa bằng cách ước lượng chuyển động nền (bài 10) rồi trừ đi. FPS thấp làm vật nhảy xa tới mức IoU bằng 0. Đồng phục làm ngoại hình vô dụng. Vật chuyển động ngoằn ngoèo như vũ công làm giả thiết vận tốc đều sai.

## Dễ nhầm

- Tinh chỉnh bộ nối trong khi bộ phát hiện bỏ sót một nửa số người.
- Cho hộp điểm thấp tạo track mới.
- Đếm số mã khác nhau rồi gọi đó là số người. Mỗi lần đổi mã là đếm thừa một người.

## Nhớ nhanh

- Phát hiện, đoán bằng Kalman, ghép bằng Hungarian, sửa.
- Kalman lấy trung bình có trọng số theo độ chắc của hai bên.
- DeepSORT thêm ngoại hình; ByteTrack cứu hộp điểm thấp.
- MOTA nghiêng về phát hiện, IDF1 về nối, HOTA cân cả hai.

## Đọc thêm

- [SORT](https://arxiv.org/abs/1602.00763)
- [DeepSORT](https://arxiv.org/abs/1703.07402)
- [ByteTrack](https://arxiv.org/abs/2110.06864)
- [HOTA](https://arxiv.org/abs/2009.07736)
