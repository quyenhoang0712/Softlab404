---
title: "Phân đoạn ngữ nghĩa: tô từng pixel"
---
Xe tự lái cần biết chỗ nào là mặt đường. Mặt đường không phải một vật có thể vẽ hộp quanh, nó là một vùng méo mó chiếm nửa ảnh. **Phân đoạn ngữ nghĩa** gán một lớp cho từng pixel: đường, vỉa hè, người, trời. Đầu ra là một ảnh cùng cỡ đầu vào, mỗi ô là một số lớp.

## Mâu thuẫn giữa "cái gì" và "ở đâu"

Để biết một pixel thuộc áo hay thuộc ghế, phải nhìn rộng, tức là thu nhỏ bản đồ đặc trưng như CNN ở bài 17. Nhưng để tô đúng mép áo thì phải giữ độ phân giải. Thu nhỏ 32 lần thì một ô đại diện cho `32 x 32` pixel, mép chỉ còn là bậc thang. Cả bài này xoay quanh việc lấy được cả hai.

## FCN: bỏ lớp nối đầy đủ

**FCN** (2014) nhận ra rằng lớp nối đầy đủ ở cuối mạng phân loại có thể viết lại thành tích chập. Khi đó mạng nhận ảnh cỡ bất kỳ và trả ra một bản đồ điểm số thay vì một vector. Tận dụng được trọng số đã học phân loại, chỉ cần tinh chỉnh.

Bản đồ đó thô nên phải phóng to. FCN cộng thêm dự đoán từ các tầng nông hơn: tầng sâu nói "cái gì", tầng nông nói "ở đâu".

## U-Net: phễu xuống, phễu lên, và cầu nối

**U-Net** (2015) làm ý trên thành một kiến trúc đối xứng:

```text
ảnh -> [A 64 kênh] ------- ghép ------> [A'] -> mask
          | thu nhỏ                      ^ phóng to
        [B 128] --------- ghép ------> [B']
          | thu nhỏ                      ^ phóng to
        [C 256] ---------------------> [đáy]
```

Nửa trái, **bộ mã hoá**, thu nhỏ dần để hiểu bối cảnh. Nửa phải, **bộ giải mã**, phóng to dần để lấy lại vị trí. Ở mỗi mức, bản đồ bên trái được **ghép** (concat) sang bên phải. Không có cầu nối thì nửa phải phải bịa lại mép từ bản đồ thô; có cầu nối thì mép nét được chuyển thẳng sang.

U-Net ra đời cho ảnh y sinh, nơi chỉ có vài chục ảnh có nhãn, và dựa nhiều vào tăng cường dữ liệu. Nó vẫn là lựa chọn đầu tiên đáng thử khi ít dữ liệu, và là xương sống của nhiều mô hình diffusion ở bài 38.

## Tích chập giãn

Cách khác để nhìn rộng mà không thu nhỏ: chèn khoảng trống giữa các trọng số của bộ lọc. **Tích chập giãn** (dilated) với độ giãn `d`, bộ lọc `3 x 3` phủ `2d + 1` pixel mỗi chiều mà vẫn chỉ có 9 trọng số:

```text
d = 1:  x x x            phủ 3
d = 2:  x . x . x        phủ 5
d = 4:  x . . . x . . . x  phủ 9
```

Họ **DeepLab** đặt vài nhánh có độ giãn khác nhau song song để nhìn nhiều cỡ một lúc. Cẩn thận: chồng nhiều lớp cùng độ giãn lớn sẽ có pixel không bao giờ được nhìn tới, tạo vân ca rô trên kết quả.

## Phóng to

- **Nội suy** song tuyến rồi một lớp tích chập: đơn giản, mượt, ít khi sai.
- **Tích chập chuyển vị** (transposed conv): mỗi ô đầu vào "đóng dấu" bộ lọc lên đầu ra, trọng số được học. Khi cỡ bộ lọc không chia hết cho bước nhảy, các dấu chồng không đều và sinh ra vân bàn cờ.

## Loss: cross-entropy và Dice

Cách thẳng thắn là cross-entropy ở từng pixel rồi lấy trung bình. Vấn đề quen thuộc: khối u chiếm 1% ảnh thì đoán "không có u" ở mọi nơi vẫn được loss thấp.

**Dice** đo độ trùng của cả vùng:

```text
Dice = 2 * |A chung B| / (|A| + |B|)
IoU  =     |A chung B| / |A hợp B|
Dice = 2 * IoU / (1 + IoU)
```

`1 - Dice`, tính bằng xác suất thay cho 0 và 1, dùng làm loss được và không quan tâm nền lớn cỡ nào. Nhược điểm là gradient nhiễu khi vùng rất nhỏ hoặc ảnh không có vật. Thực tế hay cộng cả hai: `loss = CE + (1 - Dice)`.

## mIoU và pixel accuracy

**Pixel accuracy** là tỉ lệ pixel đúng, dễ hiểu và dễ lừa như accuracy ở bài 23. **mIoU** tính IoU cho từng lớp trên cả tập test, rồi lấy trung bình các lớp, nên lớp nhỏ có tiếng nói ngang lớp lớn.

Hãy tự thấy: một mạng U-Net bé tìm chấm tròn trên nền nhiễu, so với kẻ lười đoán toàn nền.

```python
import torch
import torch.nn as nn
import torch.nn.functional as F

torch.manual_seed(0)
yy, xx = torch.meshgrid(
    torch.arange(32), torch.arange(32),
    indexing="ij")

def tao(n):
    c = torch.randint(6, 26, (n, 2, 1, 1))
    r = torch.randint(2, 5, (n, 1, 1))
    m = ((yy - c[:, 0]) ** 2
         + (xx - c[:, 1]) ** 2 <= r ** 2)
    x = m.float() + 0.7 * torch.randn(n, 32, 32)
    return x[:, None], m.float()[:, None]

def khoi(a, b):
    return nn.Sequential(
        nn.Conv2d(a, b, 3, padding=1), nn.ReLU(),
        nn.Conv2d(b, b, 3, padding=1), nn.ReLU())

class UNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.a = khoi(1, 16)
        self.b = khoi(16, 32)
        self.c = khoi(32 + 16, 16)
        self.ra = nn.Conv2d(16, 1, 1)

    def forward(self, x):
        a = self.a(x)
        b = self.b(F.max_pool2d(a, 2))
        b = F.interpolate(b, scale_factor=2,
                          mode="bilinear")
        return self.ra(self.c(torch.cat([a, b], 1)))

net = UNet()
opt = torch.optim.Adam(net.parameters(), 3e-3)
for _ in range(250):
    x, m = tao(32)
    z = net(x)
    p = z.sigmoid()
    dice = 2 * (p * m).sum() / (p + m).sum()
    loss = (F.binary_cross_entropy_with_logits(z, m)
            + 1 - dice)
    opt.zero_grad()
    loss.backward()
    opt.step()

def cham(ten, d, m):
    d, m = d.bool(), m.bool()
    def iou(a, b):
        return float((a & b).sum() / (a | b).sum())
    vat, nen = iou(d, m), iou(~d, ~m)
    print(f"{ten}: pixel đúng"
          f" {(d == m).float().mean():.3f}")
    print(f"   IoU vật {vat:.2f}, IoU nền {nen:.2f}"
          f", mIoU {(vat + nen) / 2:.2f}")

x, m = tao(300)
with torch.no_grad():
    d = net(x) > 0
cham("toàn nền", torch.zeros_like(m), m)
cham("ngưỡng 0.5", x > 0.5, m)
cham("U-Net bé", d, m)
```

```text
toàn nền: pixel đúng 0.970
   IoU vật 0.00, IoU nền 0.97, mIoU 0.48
ngưỡng 0.5: pixel đúng 0.763
   IoU vật 0.09, IoU nền 0.76, mIoU 0.42
U-Net bé: pixel đúng 0.991
   IoU vật 0.75, IoU nền 0.99, mIoU 0.87
```

Kẻ lười không tìm được chấm nào mà vẫn đúng 97% pixel. Cắt ngưỡng thẳng trên ảnh nhiễu thì báo nhầm khắp nơi. U-Net bé hơn kẻ lười chỉ vài phần trăm pixel, nhưng IoU của vật nói rõ một bên không biết gì còn một bên làm được việc.

## SegFormer và Transformer

Với bộ mã hoá Transformer, mỗi vị trí nhìn được toàn ảnh ngay từ đầu. **SegFormer** (2021) dùng bộ mã hoá phân tầng cho ra nhiều mức phân giải, và không dùng vector vị trí nên đổi cỡ ảnh lúc chạy không bị hụt điểm. Bộ giải mã chỉ là vài lớp MLP gom các mức lại. Bản B4 đạt 50.3% mIoU trên ADE20K với 64 triệu tham số.

Bài học thiết kế: khi bộ mã hoá đủ tốt và đủ nhiều mức, bộ giải mã có thể rất đơn giản. Tới cuối 2026, một cách khởi đầu rẻ là lấy mạng nền đóng băng ở bài 34, gắn một lớp tuyến tính cho từng patch, rồi phóng to.

## Dễ nhầm

- Phóng to nhãn bằng nội suy song tuyến. Giữa lớp 1 và lớp 3 sẽ sinh ra lớp 2 không hề có. Nhãn phải dùng nearest.
- Tính IoU từng ảnh rồi trung bình khi so với bài báo dùng IoU gộp cả tập. Hai số khác nhau.
- Quên lớp "bỏ qua" (thường là 255) ở mép vật, để nó lọt vào loss.
- Mong phân đoạn ngữ nghĩa đếm được vật. Ba con mèo dính nhau chỉ là một mảng "mèo"; bài 28 lo chuyện đó.

## Nhớ nhanh

- Mỗi pixel một lớp; khó ở chỗ vừa phải nhìn rộng vừa phải giữ mép.
- U-Net: xuống để hiểu, lên để định vị, cầu nối chuyển mép.
- Cross-entropy cộng Dice khi vật nhỏ.
- Báo mIoU và IoU từng lớp, không chỉ pixel accuracy.

## Đọc thêm

- [Fully Convolutional Networks](https://arxiv.org/abs/1411.4038)
- [U-Net](https://arxiv.org/abs/1505.04597)
- [SegFormer](https://arxiv.org/abs/2105.15203)
