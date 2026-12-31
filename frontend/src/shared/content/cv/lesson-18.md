---
title: "Những kiến trúc CNN đáng nhớ"
---
Mở một thư viện mô hình ra, bạn thấy hàng trăm cái tên: `resnet50`, `efficientnet_b0`, `convnext_tiny`. Không cần nhớ hết. Mỗi kiến trúc đáng nhớ là câu trả lời cho một chỗ tắc cụ thể, và nhớ chỗ tắc thì tự suy ra được thiết kế.

## Từ LeNet tới VGG: sâu hơn thì tốt hơn

**LeNet** những năm 1990 đọc chữ số viết tay bằng đúng khung ở bài 17: tích chập, thu nhỏ, tích chập, thu nhỏ, rồi lớp nối đầy đủ. Khung đã đúng, chỉ thiếu dữ liệu và máy đủ nhanh.

**AlexNet** năm 2012 lấy khung đó làm to ra, chạy trên GPU, dùng ReLU thay cho hàm bão hoà và dropout để bớt học vẹt. Nó thắng cuộc thi ImageNet với khoảng cách lớn, và từ đó cả ngành chuyển sang học sâu.

**VGG** năm 2014 hỏi: chỉ tăng độ sâu thì sao? Nó dùng toàn bộ lọc `3 x 3` và đẩy lên 16 tới 19 lớp. Vì sao `3 x 3`? Hai lớp `3 x 3` chồng nhau có vùng nhìn 5, bằng một lớp `5 x 5`, nhưng rẻ hơn và có thêm một lần phi tuyến:

```text
C kênh vào, C kênh ra, bỏ qua độ lệch
một lớp 5x5   : 25 * C * C
hai lớp 3x3   : 2 * 9 * C * C = 18 * C * C
```

Nhược điểm của VGG là nặng, phần lớn tham số nằm ở các lớp nối đầy đủ cuối mạng.

## Inception: nhìn nhiều cỡ cùng lúc

Vật trong ảnh to nhỏ khác nhau, vậy nên chọn bộ lọc cỡ mấy? **GoogLeNet** với khối **Inception** trả lời: dùng hết. Mỗi khối chạy song song `1 x 1`, `3 x 3`, `5 x 5` và pooling rồi ghép các kênh lại. Để khỏi đắt, nó đặt `1 x 1` trước bộ lọc lớn để giảm kênh. Nó cũng bỏ các lớp nối đầy đủ to, thay bằng global average pooling. Hai mẹo sau cùng này còn sống trong hầu hết mạng ngày nay.

## BatchNorm: giữ tín hiệu trong tầm

Mạng sâu khó học vì khi các lớp trước đổi trọng số, phân phối số đi vào lớp sau cũng đổi theo. **BatchNorm** năm 2015 chuẩn hoá từng kênh trên mỗi batch, rồi cho mạng học lại độ giãn và độ dời:

```text
z = (x - trung_bình_batch) / sqrt(phương_sai + eps)
y = gamma * z + beta
```

Nhờ vậy dùng được tốc độ học cao hơn nhiều và bớt phụ thuộc khởi tạo. Trong thí nghiệm của tác giả, một mô hình phân loại đạt cùng độ chính xác với số bước ít hơn 14 lần.

Cái giá là hai chế độ. Lúc học, nó dùng thống kê của batch. Lúc chạy thật, nó dùng trung bình trượt đã lưu. Quên `model.eval()` là kết quả của một ảnh phụ thuộc vào những ảnh đi cùng batch, một lỗi rất hay gặp. Batch quá nhỏ thì thống kê nhiễu; khi đó người ta dùng GroupNorm hoặc LayerNorm.

## ResNet: đường tắt

Tới đây ai cũng nghĩ cứ chồng thêm lớp. Nhưng mạng quá sâu lại cho lỗi cao hơn **cả trên tập train**. Đó không phải học vẹt, vì học vẹt thì lỗi train phải thấp. Đó là **suy giảm** (degradation): mạng sâu khó tối ưu. Về lý thuyết, mạng 56 lớp chỉ cần để các lớp thừa làm phép đồng nhất là bằng mạng 20 lớp, thế mà bộ tối ưu không tìm ra được.

**ResNet** năm 2015 làm cho phép đồng nhất trở nên dễ. Thay vì học `H(x)`, khối chỉ học phần chênh `F(x)` rồi cộng đầu vào trở lại:

```text
x --> conv -> BN -> ReLU -> conv -> BN --(+)--> ReLU
 \                                       /
  \_____________ đường tắt _____________/

y = F(x) + x
```

Muốn đồng nhất thì chỉ cần đẩy `F` về 0. Khi đi ngược, đạo hàm của `y` theo `x` là `F'(x) + 1`, số `1` cho gradient một lối về thẳng nên khó tắt dần như bài 16. Tác giả huấn luyện được tới 152 lớp, sâu gấp 8 lần VGG mà vẫn ít phép tính hơn, và tập hợp vài mạng đạt lỗi 3.57% trên tập test ImageNet.

Đường tắt là ý sống lâu nhất ở đây: U-Net ở bài 27, Transformer ở bài 21 và diffusion ở bài 38 đều dùng nó. **DenseNet** đi xa hơn, mỗi lớp nhận đầu ra của mọi lớp trước trong khối bằng cách ghép kênh thay vì cộng.

## Mạng cho máy yếu

Điện thoại không chạy nổi VGG. **MobileNet** năm 2017 thay tích chập thường bằng depthwise separable. Đếm tham số khi `F = 3`, vào 128 kênh, ra 256 kênh, bỏ qua độ lệch:

```text
thường    : 3*3*128*256            = 294,912
depthwise : 3*3*128                =   1,152
1 x 1     : 128*256                =  32,768
tách ra   : 1,152 + 32,768         =  33,920
tỉ lệ     : 1/256 + 1/9 = khoảng 1/8.7
```

Tỉ lệ tổng quát là `1/ra + 1/F^2`. Sau khi tách, phần `1 x 1` lại chiếm gần hết chi phí. **ShuffleNet** đánh vào đó: chia kênh thành nhóm để `1 x 1` rẻ đi, rồi xáo thứ tự kênh cho các nhóm trao đổi thông tin.

**EfficientNet** năm 2019 hỏi câu khác: có thêm máy thì nên tăng cái gì, độ sâu, độ rộng hay độ phân giải? Tăng riêng một thứ sẽ sớm bão hoà. Nó tăng cả ba theo một hệ số chung `phi`, gọi là **compound scaling**. Bản B7 đạt 84.3% top-1 trên ImageNet với cỡ nhỏ hơn 8.4 lần so với CNN tốt nhất khi ấy.

## ConvNeXt: CNN học lại từ Transformer

Khi Transformer thắng khắp nơi, **ConvNeXt** năm 2022 làm một thí nghiệm hay: lấy ResNet rồi sửa dần theo thiết kế của Transformer, từng bước một, và đo sau mỗi bước. Kết quả vẫn là CNN thuần, dùng depthwise với bộ lọc lớn và LayerNorm, đạt 87.8% top-1 và vượt Swin ở phát hiện và phân đoạn trong bài đo của họ. Bài học: một phần lợi thế của kiến trúc mới đến từ cách thiết kế và cách huấn luyện, không riêng gì attention.

## Tự kiểm bằng code

Khối đầu đếm tham số. Khối sau chồng 30 lớp có và không có đường tắt, rồi xem gradient về tới lớp đầu còn bao nhiêu.

```python
import torch
import torch.nn as nn

def dem(m):
    return sum(p.numel() for p in m.parameters())

thuong = nn.Conv2d(128, 256, 3, bias=False)
tach = nn.Sequential(
    nn.Conv2d(128, 128, 3, groups=128, bias=False),
    nn.Conv2d(128, 256, 1, bias=False))
print("conv thường :", dem(thuong))
print("tách ra     :", dem(tach))
print("gấp         :", round(
    dem(thuong) / dem(tach), 1))

class Khoi(nn.Module):
    def __init__(self, c, tat):
        super().__init__()
        self.tat = tat
        self.f = nn.Sequential(
            nn.Conv2d(c, c, 3, padding=1),
            nn.Tanh(),
            nn.Conv2d(c, c, 3, padding=1))

    def forward(self, x):
        y = self.f(x)
        return x + y if self.tat else torch.tanh(y)

for tat in (False, True):
    torch.manual_seed(0)
    net = nn.Sequential(
        *[Khoi(8, tat) for _ in range(30)])
    x = torch.randn(4, 8, 16, 16)
    net(x).pow(2).mean().backward()
    dau = net[0].f[0].weight.grad.norm().item()
    cuoi = net[-1].f[0].weight.grad.norm().item()
    ten = "có đường tắt " if tat else "không có tắt"
    print(f"{ten}: lớp đầu / lớp cuối"
          f" = {dau / cuoi:.1e}")
```

```text
conv thường : 294912
tách ra     : 33920
gấp         : 8.7
không có tắt: lớp đầu / lớp cuối = 1.9e-16
có đường tắt : lớp đầu / lớp cuối = 9.9e-01
```

Không có đường tắt, gradient ở lớp đầu gần như bằng 0 so với lớp cuối: các lớp gần ảnh không học được gì. Có đường tắt thì hai đầu mạng nhận gradient cỡ ngang nhau.

## Chọn cái nào

| Tình huống | Bắt đầu với |
|---|---|
| Cần mốc so sánh chắc chắn | ResNet-50 |
| Chạy trên điện thoại, máy nhúng | MobileNet, EfficientNet bản nhỏ |
| Có GPU, muốn điểm cao | ConvNeXt, hoặc ViT ở bài 21 |

Độ chính xác trên bảng xếp hạng là ở một cỡ ảnh và một cách huấn luyện cụ thể. Hãy đo độ trễ trên chính máy bạn sẽ chạy: ít tham số chưa chắc đã nhanh, vì depthwise có máy chạy rất tốt, có máy lại không.

## Dễ nhầm

- Gọi suy giảm ở mạng sâu là overfitting. Dấu hiệu phân biệt là lỗi train cũng cao.
- Quên `model.eval()` khi có BatchNorm, hoặc quên bật lại `model.train()` khi học tiếp.
- Cộng đường tắt khi hai bên khác số kênh hoặc khác cỡ. Phải đưa `x` qua một lớp `1 x 1` với bước tương ứng trước.
- Đánh đồng ít tham số với chạy nhanh.

## Nhớ nhanh

- VGG: sâu bằng `3 x 3`. Inception: nhiều cỡ song song và `1 x 1` để tiết kiệm.
- BatchNorm giữ tín hiệu trong tầm; ResNet cho gradient một lối đi thẳng.
- MobileNet tách không gian khỏi kênh, rẻ hơn khoảng 8 tới 9 lần với bộ lọc `3 x 3`.
- EfficientNet tăng sâu, rộng, phân giải cùng nhau; ConvNeXt là CNN với thiết kế hiện đại.

## Đọc thêm

- [Deep Residual Learning (ResNet)](https://arxiv.org/abs/1512.03385)
- [Batch Normalization](https://arxiv.org/abs/1502.03167)
- [EfficientNet](https://arxiv.org/abs/1905.11946)
- [A ConvNet for the 2020s (ConvNeXt)](https://arxiv.org/abs/2201.03545)
