---
title: "Học chuyển giao: đứng trên vai mô hình có sẵn"
---
Bạn có 300 ảnh lá cà phê và muốn phân biệt lá khoẻ với lá bệnh. Huấn luyện một ResNet từ đầu bằng 300 ảnh thì chắc chắn học vẹt. Nhưng tầng dưới của một mạng đã học từ hơn một triệu ảnh ImageNet biết sẵn cạnh, màu, vân bề mặt. Mượn phần đó, chỉ dạy phần còn thiếu, gọi là **học chuyển giao** (transfer learning). Trong thực tế đây là cách làm mặc định, huấn luyện từ đầu mới là ngoại lệ.

## Vì sao mượn được

Tầng đầu của gần như mọi mạng nhìn ảnh đều học ra những thứ giống nhau: bộ lọc cạnh, đốm màu, sọc. Những thứ này có ích cho cả mèo, lá cây lẫn ảnh vệ tinh. Càng lên cao, đặc trưng càng gắn với tập dữ liệu gốc: ImageNet có rất nhiều giống chó, nên một phần không nhỏ năng lực của tầng trên dành cho việc phân biệt các giống chó.

Vậy câu hỏi khi chuyển giao luôn là: giữ lại tới tầng nào, và dạy lại từ tầng nào.

## Hai cách dùng

**Đóng băng thân, thay đầu.** Bỏ lớp phân loại 1000 lớp, gắn một lớp tuyến tính mới với số lớp của bạn, và chỉ học lớp đó. Thân mạng lúc này là một máy biến ảnh thành vector. Rất nhanh: tính vector của cả tập một lần, lưu lại, rồi huấn luyện lớp cuối trong vài giây. Đây cũng là cách đo chất lượng của một mô hình nền, gọi là **linear probe**, sẽ gặp lại ở bài 34.

**Tinh chỉnh** (fine-tuning). Mở khoá một phần hoặc toàn bộ thân và học tiếp với tốc độ học nhỏ. Điểm thường cao hơn khi có đủ dữ liệu, đổi lại dễ học vẹt và tốn máy hơn.

Trình tự hay dùng là làm cả hai: đóng băng thân và học đầu mới vài vòng cho nó ổn định, sau đó mới mở khoá dần từ trên xuống. Nếu mở khoá ngay từ đầu, lớp đầu mới còn ngẫu nhiên sẽ gửi gradient lớn và vô nghĩa về, phá hỏng thân vốn đang tốt.

## Bốn trường hợp

| Dữ liệu của bạn | Giống ImageNet | Khác hẳn (y tế, vệ tinh) |
|---|---|---|
| Ít | đóng băng, chỉ học đầu | lấy đặc trưng ở tầng thấp hơn, học đầu |
| Nhiều | tinh chỉnh toàn bộ | tinh chỉnh toàn bộ, vẫn khởi đầu từ trọng số có sẵn |

Ô khó nhất là ít và khác. Tầng trên của mô hình có sẵn nói về chó mèo, không giúp gì cho ảnh kính hiển vi, nhưng bạn cũng không đủ ảnh để dạy lại nó. Khi đó nên tìm mô hình tiền huấn luyện trên miền gần với mình hơn, hoặc trên dữ liệu rất đa dạng như DINOv2 ở bài 34.

Ngay cả ở ô nhiều và khác, khởi đầu từ trọng số có sẵn vẫn thường lợi hơn ngẫu nhiên: mạng hội tụ nhanh hơn dù cuối cùng gần như mọi thứ đều được học lại.

## Bốn chi tiết hay làm hỏng việc

**Tốc độ học khác nhau.** Thân đã tốt nên chỉ được nhích nhẹ, đầu mới thì cần học nhanh. Đặt lr của thân nhỏ hơn đầu khoảng 10 tới 100 lần bằng hai nhóm tham số trong bộ tối ưu.

**Tiền xử lý phải đúng y như lúc mô hình gốc học.** Cùng cỡ ảnh, cùng thứ tự kênh, cùng trung bình và độ lệch chuẩn. Nhiều mô hình ImageNet dùng:

```text
thứ tự kênh RGB, giá trị chia 255 về 0..1
mean = [0.485, 0.456, 0.406]
std  = [0.229, 0.224, 0.225]
x = (x - mean) / std
```

Đọc ảnh bằng OpenCV mà quên đổi BGR sang RGB thì mô hình vẫn chạy, chỉ là kém đi một cách âm thầm. Đừng chép ba con số trên cho mọi mô hình; hãy lấy đúng bộ tiền xử lý đi kèm trọng số.

**BatchNorm có hai loại trạng thái.** Đặt `requires_grad = False` chỉ khoá `gamma` và `beta`. Trung bình trượt vẫn bị cập nhật mỗi khi mạng ở chế độ `train()`, nên thân "đóng băng" vẫn âm thầm đổi. Muốn đóng băng thật thì phải gọi thêm `eval()` cho phần thân.

**Lần gọi `model.train()` ở đầu mỗi vòng** sẽ bật lại chế độ học cho mọi lớp con, kể cả phần thân bạn vừa khoá. Phải gọi `than.eval()` ngay sau đó.

## Kiểm đóng băng bằng code

Để chạy được mà không cần tải trọng số, ta tạo một thân nhỏ ngẫu nhiên và giả vờ nó đã được học. Điều cần xem là cái gì thay đổi sau 20 bước huấn luyện.

```python
import copy
import torch
import torch.nn as nn

torch.manual_seed(0)
than = nn.Sequential(
    nn.Conv2d(3, 32, 3, padding=1),
    nn.BatchNorm2d(32), nn.ReLU(),
    nn.Conv2d(32, 64, 3, padding=1),
    nn.BatchNorm2d(64), nn.ReLU(),
    nn.AdaptiveAvgPool2d(1), nn.Flatten())
dau = nn.Linear(64, 2)

for p in than.parameters():
    p.requires_grad = False

ps = [*than.parameters(), *dau.parameters()]
tong = sum(p.numel() for p in ps)
hoc = sum(p.numel() for p in ps if p.requires_grad)
print(f"tổng {tong}, học được {hoc}"
      f" ({100 * hoc / tong:.1f}%)")

x = torch.randn(64, 3, 16, 16) * 2 + 1
y = (x[:, 0].mean((1, 2)) > 1).long()

def thu(khoa_bn):
    t, d = copy.deepcopy(than), copy.deepcopy(dau)
    truoc = copy.deepcopy(t.state_dict())
    t.train()
    if khoa_bn:
        t.eval()
    opt = torch.optim.Adam(d.parameters(), 1e-2)
    for _ in range(20):
        loss = nn.functional.cross_entropy(
            d(t(x)), y)
        opt.zero_grad()
        loss.backward()
        opt.step()
    return [k for k, v in t.state_dict().items()
            if not torch.equal(v, truoc[k])]

print("chỉ requires_grad=False, đã đổi:")
for ten in thu(False):
    print("   ", ten)
print("thêm eval(), đã đổi:", thu(True))
```

```text
tổng 19714, học được 130 (0.7%)
chỉ requires_grad=False, đã đổi:
    1.running_mean
    1.running_var
    1.num_batches_tracked
    4.running_mean
    4.running_var
    4.num_batches_tracked
thêm eval(), đã đổi: []
```

Khoá gradient giữ nguyên mọi trọng số, nhưng thống kê của BatchNorm vẫn trôi theo dữ liệu mới. Thêm `eval()` thì thân đứng yên hoàn toàn.

Với mô hình thật, phần đầu trông như sau. Đoạn này cần mạng để tải trọng số nên chỉ để đọc:

```py
from torchvision.models import (
    resnet50, ResNet50_Weights)

w = ResNet50_Weights.DEFAULT
net = resnet50(weights=w)
for p in net.parameters():
    p.requires_grad = False
net.fc = torch.nn.Linear(net.fc.in_features, 2)
tien_xu_ly = w.transforms()   # đúng bộ đi kèm
```

## LoRA: học thêm mà không đụng vào thân

Với mô hình nền rất lớn, tinh chỉnh toàn bộ nghĩa là giữ một bản sao khổng lồ cho mỗi bài toán. **LoRA** (2021) đóng băng ma trận `W` và học thêm một phần chênh có hạng thấp:

```text
W' = W + B * A
W: 768 x 768        = 589,824 số, đóng băng
A: 8 x 768, B: 768 x 8 = 12,288 số, được học
```

Trực giác: để thích nghi với việc mới, mô hình không cần đổi theo mọi hướng, chỉ vài hướng là đủ. Khởi đầu `B = 0` nên lúc đầu mô hình y hệt bản gốc. Học xong có thể cộng `B * A` vào `W`, nên lúc chạy không chậm thêm. Một thân chung và nhiều file LoRA nhỏ là cách phổ biến để tạo nhiều phiên bản của mô hình sinh ảnh, như ở bài 39.

## Dễ nhầm

- Chia train và val sau khi đã tăng cường ảnh: hai phiên bản của cùng một ảnh nằm ở hai tập, điểm val cao giả. Chia trước, tăng cường sau.
- Dùng lr của đầu mới cho cả thân, vài trăm bước là mất sạch những gì đã mượn.
- Nghĩ rằng `requires_grad = False` khoá được BatchNorm.
- Không so với linear probe. Nếu tinh chỉnh chỉ hơn chút xíu, bản đóng băng rẻ và ổn định hơn nhiều.

## Nhớ nhanh

- Tầng thấp dùng chung được, tầng cao gắn với bài toán gốc.
- Ít dữ liệu thì đóng băng; nhiều thì tinh chỉnh với lr nhỏ cho thân.
- Tiền xử lý phải lấy từ chính mô hình gốc.
- LoRA học một phần chênh nhỏ `B * A` và giữ nguyên `W`.

## Đọc thêm

- [Ghi chú CS231n, có phần học chuyển giao](https://cs231n.github.io)
- [LoRA](https://arxiv.org/abs/2106.09685)
- [Tài liệu PyTorch](https://docs.pytorch.org)
