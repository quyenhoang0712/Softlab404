---
title: "Tư thế người và bàn tay"
---
Khi PIP chơi oẳn tù tì với bạn, nó không cần tô bàn tay hay vẽ hộp quanh. Nó cần biết ngón nào duỗi, ngón nào gập. **Ước lượng tư thế** trả về đúng thứ đó: toạ độ của các **điểm mốc** (keypoint) như cổ tay, khuỷu, đầu ngón, cùng độ tin cậy của từng điểm.

## Heatmap hay toạ độ

Cách thẳng nhất là cho mạng đoán luôn hai số `x, y` của mỗi điểm. Nhanh, nhưng khó học: mạng phải nén cả bản đồ không gian thành hai con số.

Cách phổ biến là **heatmap**: mỗi điểm mốc có một bản đồ riêng, mạng học vẽ một đốm Gauss sáng nhất ở đúng vị trí. Bài toán trở thành "chỗ này giống khuỷu tay cỡ nào", hợp với tích chập. Khi mạng phân vân giữa hai chỗ, heatmap có hai đốm, còn hồi quy toạ độ sẽ trả về điểm ở giữa, nơi chẳng có gì.

Cái giá là lưới thô. Heatmap thường nhỏ hơn ảnh 4 lần, nên lấy ô sáng nhất rồi nhân 4 thì sai tới 2 pixel. Mẹo **tinh chỉnh dưới pixel**: nhìn hai ô bên cạnh, xem đỉnh thật lệch về phía nào. Với đốm Gauss, lấy log thì nó thành parabol, và đỉnh parabol tính được bằng công thức:

```text
l, c, r = log của ô trái, ô đỉnh, ô phải
lệch = 0.5 * (r - l) / (2*c - l - r)
```

```python
import numpy as np

rng = np.random.default_rng(0)
yy, xx = np.mgrid[0:32, 0:32]

def ve(cx, cy, s=1.5):
    d = (xx - cx) ** 2 + (yy - cy) ** 2
    return np.exp(-d / (2 * s * s))

def tho(h):
    y, x = np.unravel_index(h.argmax(), h.shape)
    return np.array([x, y], float)

def min_(h):
    x, y = tho(h).astype(int)
    g = np.log(np.maximum(h, 1e-6))
    def lech(l, c, r):
        return 0.5 * (r - l) / (2 * c - l - r)
    dx = lech(*g[y, x - 1:x + 2])
    dy = lech(*g[y - 1:y + 2, x])
    return np.array([x + dx, y + dy])

e1, e2 = [], []
for _ in range(500):
    t = rng.uniform(5, 26, 2)
    h = ve(*t) + rng.normal(0, 0.01, (32, 32))
    e1.append(np.linalg.norm(tho(h) - t) * 4)
    e2.append(np.linalg.norm(min_(h) - t) * 4)
print("sai số trên ảnh gốc (heatmap nhỏ 4 lần)")
print(f"  lấy ô sáng nhất : {np.mean(e1):.2f} px")
print(f"  tinh chỉnh      : {np.mean(e2):.2f} px")

h = 0.9 * ve(8, 16) + 0.85 * ve(24, 16)
tb = (h * xx).sum() / h.sum()
print(f"hai đốm ở x=8 và 24: argmax {tho(h)[0]:.0f}"
      f", trung bình {tb:.1f}")
```

```text
sai số trên ảnh gốc (heatmap nhỏ 4 lần)
  lấy ô sáng nhất : 1.57 px
  tinh chỉnh      : 0.13 px
hai đốm ở x=8 và 24: argmax 8, trung bình 15.8
```

Tinh chỉnh giảm sai số hơn mười lần mà không cần heatmap to hơn. Trên heatmap thật, đốm không tròn trịa như vậy nên lợi ít hơn, nhưng hướng thì giống. Dòng cuối cho thấy vì sao lấy trung bình cả bản đồ là nguy hiểm khi có hai đốm: nó rơi vào giữa.

## Nhiều người trong ảnh

**Từ trên xuống**: phát hiện từng người bằng hộp, cắt ra, tìm điểm mốc trong mỗi hộp. Chính xác vì mỗi người được phóng về cùng cỡ. Chậm dần theo số người, và hỏng theo nếu hộp hỏng hoặc hai người ôm nhau.

**Từ dưới lên**: tìm mọi khuỷu, mọi cổ tay trong ảnh trước, rồi nối chúng thành từng người. Thời gian chạy mạng gần như không đổi theo số người, nhưng nối đúng mới khó: cổ tay này của ai?

**OpenPose** (2018) giải chuyện nối bằng **trường liên kết bộ phận** (PAF). Ngoài heatmap, mạng đoán thêm ở mỗi pixel nằm trên cẳng tay một vector đơn vị chỉ từ khuỷu tới cổ tay. Muốn biết khuỷu A có đi với cổ tay B không, lấy các điểm trên đoạn thẳng nối A với B và xem vector ở đó có cùng hướng đoạn thẳng không. Cặp đúng được điểm cao, cặp nối nhầm sang người khác đi qua vùng không có vector nên điểm thấp.

## Giữ độ phân giải, hoặc dùng ViT

Mạng thường thu nhỏ rồi phóng to lại. **HRNet** (2019) không đi xuống hẳn: nó giữ một nhánh phân giải cao từ đầu tới cuối, thêm dần các nhánh thô chạy song song, và cho các nhánh trao đổi thông tin nhiều lần. Heatmap vì vậy nét và đúng chỗ hơn.

**ViTPose** (2022) đi ngược lại hướng thiết kế cầu kỳ: một ViT thường làm xương sống, một bộ giải mã rất nhẹ, và kết quả vẫn hàng đầu khi tăng cỡ mạng. Mô hình lớn còn truyền lại hiểu biết cho mô hình nhỏ được.

## Bàn tay: MediaPipe Hands

Bàn tay khó hơn người. Nó nhỏ, cỡ thay đổi nhiều, các ngón che nhau và trông giống nhau. **MediaPipe Hands** (2020) dùng hai mô hình nối tiếp, chạy được trên điện thoại:

1. **Dò lòng bàn tay.** Tìm lòng bàn tay thay vì cả bàn tay, vì nó gần như vuông và cứng, không đổi dạng khi ngón cử động.
2. **Đoán 21 điểm** trên ảnh đã cắt và xoay thẳng theo hướng bàn tay.

Ở khung sau, vùng cắt lấy từ các điểm của khung trước, nên không phải dò lại. Chỉ khi độ tin cậy tụt mới quay về bước 1. Đó là lý do tay rút ra khỏi khung hình rồi đưa vào lại thì có một thoáng trễ.

```text
0 cổ tay
cái   1  2  3  4      trỏ   5  6  7  8
giữa  9 10 11 12      nhẫn 13 14 15 16
út   17 18 19 20      (số cuối mỗi hàng: đầu ngón)
```

Từ 21 điểm ra cử chỉ bằng hình học: một ngón duỗi khi đầu ngón xa cổ tay hơn hẳn khớp giữa của nó. So bằng **tỉ số** thì tay gần hay xa camera không quan trọng, và so bằng **khoảng cách** thì tay xoay hướng nào cũng được. Ngón cái gập ngang nên cần quy tắc riêng. Bài 49 làm trọn trò chơi từ đây.

## Chấm điểm

- **PCK**: tỉ lệ điểm có sai số nhỏ hơn một ngưỡng, thường tính theo cỡ đầu hoặc cỡ thân người. Dễ hiểu.
- **OKS**: đóng vai IoU cho điểm mốc. Mỗi điểm được `exp(-d^2 / (2 * s^2 * k^2))`, với `d` là sai số, `s` là cỡ người, `k` là độ khắt khe riêng của từng loại điểm. Mắt có `k` nhỏ vì người gắn nhãn đặt rất chính xác; hông có `k` lớn vì chẳng ai đồng ý hông nằm đúng đâu. Có OKS rồi thì tính AP y như bài 26.

## Làm mượt theo thời gian

Mỗi khung đoán độc lập nên điểm mốc rung nhẹ dù tay đứng yên. **Trung bình mũ** là cách rẻ nhất:

```text
m = a * x_mới + (1 - a) * m
a nhỏ: mượt nhưng trễ      a lớn: nhanh nhưng rung
```

Độ trễ là cái giá không tránh được: với `a = 0.2`, khi tay dời hẳn sang chỗ mới thì sau 5 khung điểm mượt mới đi được khoảng hai phần ba quãng đường. Cách khôn hơn là cho `a` đổi theo tốc độ: tay đứng yên thì làm mượt mạnh, tay vung thì bám sát. Bộ lọc **One Euro** làm đúng việc này.

## Dễ nhầm

- Lật ngang ảnh khi tăng cường mà quên đổi tên điểm trái thành phải.
- Coi điểm bị che là điểm chắc chắn. Mô hình vẫn đoán ra một chỗ; phải nhìn độ tin cậy.
- Dùng ngưỡng khoảng cách tính bằng pixel để nhận cử chỉ. Đứng xa một chút là hỏng.
- Tin trục `z` của mô hình một camera như số đo thật. Nó chỉ là độ sâu tương đối so với cổ tay.

## Nhớ nhanh

- Heatmap dễ học và cho thấy sự phân vân; tinh chỉnh dưới pixel lấy lại phần lưới làm mất.
- Trên xuống: chính xác, chậm theo số người. Dưới lên: nhanh, khó ở khâu nối.
- MediaPipe Hands: dò lòng bàn tay, rồi 21 điểm, rồi bám theo khung trước.
- Mượt và trễ luôn đổi cho nhau.

## Đọc thêm

- [OpenPose](https://arxiv.org/abs/1812.08008)
- [HRNet](https://arxiv.org/abs/1902.09212)
- [MediaPipe Hands](https://arxiv.org/abs/2006.10214)
- [Hướng dẫn MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/guide)
