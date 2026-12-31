---
title: "Đưa mô hình ra chạy"
---
Một cảnh hay gặp: trong notebook mô hình đúng 94%, đưa vào ứng dụng còn 71%, mỗi ảnh mất hai giây, và máy nóng ran. Phần lớn khoảng cách đó không nằm ở mô hình mà nằm ở mọi thứ bao quanh nó.

## Lỗi hay gặp nhất: tiền xử lý lệch

Lúc học dùng một thư viện đọc và thu nhỏ ảnh, lúc chạy dùng thư viện khác. Không có lỗi nào hiện ra, chỉ có điểm tụt. Danh sách phải soát:

- RGB hay BGR.
- Chia 255 chưa, trừ trung bình chưa.
- Cách thu nhỏ: nội suy nào, có chống răng cưa không (bài 8), kéo méo hay thêm viền.
- Thứ tự NCHW hay NHWC (bài 2).
- Ảnh điện thoại có ghi hướng xoay trong EXIF.

Cách bắt chắc chắn: lưu lại **mảng số** ngay trước khi vào mô hình ở cả hai nơi với cùng một ảnh, rồi trừ cho nhau. Lệch tối đa phải gần 0. Làm việc này thành một bài test tự động.

## Xuất mô hình

Lúc chạy thật không cần cả PyTorch. **ONNX** là định dạng chung mô tả mạng dưới dạng đồ thị các phép tính. Nhiều runtime đọc được nó và tối ưu cho từng loại máy: gộp conv với batchnorm, chọn cách tính nhanh cho CPU đó. Trên GPU, máy Apple hay chip nhúng có runtime riêng.

Xuất xong phải so đầu ra với bản gốc trên vài chục ảnh. Hai bẫy: cỡ đầu vào bị cố định theo ảnh mẫu lúc xuất, và nhánh `if` trong code bị đóng cứng theo ảnh mẫu đó.

## Đo tốc độ cho đúng

**Độ trễ** (latency) là thời gian cho một ảnh. **Thông lượng** (throughput) là số ảnh mỗi giây. Gộp 32 ảnh thành một batch tăng thông lượng nhưng ảnh đầu tiên phải chờ, nên độ trễ tệ đi. Camera thời gian thực cần độ trễ; xử lý kho ảnh ban đêm cần thông lượng.

Đo thế nào:

1. **Chạy nóng máy** vài chục lần rồi mới bấm giờ. Lần đầu phải cấp bộ nhớ, biên dịch.
2. **GPU chạy bất đồng bộ**: lệnh trả về trước khi tính xong. Phải chờ đồng bộ rồi mới dừng đồng hồ, nếu không bạn đo ra con số nhanh ảo.
3. Báo **p50 và p95**, không chỉ trung bình. p95 là mức mà 95% số lần nhanh hơn. Người dùng nhớ những lần chậm.
4. Đo **cả đường đi**: đọc ảnh, thu nhỏ, mạng, hậu xử lý. Mạng nhiều khi chỉ chiếm một nửa.
5. Đo trên đúng máy sẽ dùng, sau 10 phút chạy liên tục. Điện thoại nóng lên là tự giảm tốc.

## Lượng tử hoá

Trọng số thường lưu bằng số thực 32 bit. **Lượng tử hoá** đổi sang số nguyên 8 bit: nhẹ hơn 4 lần, và phép tính số nguyên nhanh hơn trên nhiều chip.

```text
scale = (max - min) / 255
zero  = round(-min / scale)     số nguyên ứng với 0
q     = round(x / scale) + zero kẹp vào 0..255
x~    = (q - zero) * scale      sai tới scale / 2
```

`zero` phải là số nguyên để số 0 được biểu diễn chính xác, vì 0 xuất hiện khắp nơi: viền ảnh, đầu ra ReLU.

Khoảng `min..max` quyết định tất cả. Một giá trị lạc loài kéo khoảng ra gấp 10 lần thì mọi giá trị khác chỉ còn vài mức để dùng. Hai cách chữa: cắt bớt đuôi, và dùng scale riêng cho **từng kênh** thay vì chung cả lớp.

Có hai cách làm: **sau huấn luyện** (chạy vài trăm ảnh thật để đo khoảng giá trị, xong trong vài phút), và **trong lúc huấn luyện** (giả lập việc làm tròn khi học để mạng quen dần, giữ điểm tốt hơn).

```python
import copy
import time
import numpy as np
import torch
import torch.nn as nn

def q8(x, lo, hi):
    s = (hi - lo) / 255
    z = torch.round(-lo / s)
    q = torch.clamp(torch.round(x / s) + z, 0, 255)
    return (q - z) * s

torch.manual_seed(0)
w = torch.randn(10000) * 0.1
lac = w.clone()
lac[0] = 8.0          # một giá trị lạc loài
def bao(ten, x, lo, hi):
    e = (q8(x, lo, hi) - x)[1:].abs().mean()
    print(f"{ten}: sai trung bình {e:.5f}")
bao("bình thường     ", w, w.min(), w.max())
bao("có số lạc loài  ", lac, lac.min(), lac.max())
lo, hi = torch.quantile(lac, torch.tensor(
    [0.0005, 0.9995]))
bao("cắt đuôi 0.1%   ", lac, lo, hi)

def tao(n):
    x = torch.rand(n, 2) * 2 - 1
    y = (x[:, 0] ** 2 + x[:, 1] ** 2 < 0.5).long()
    return x, y

net = nn.Sequential(nn.Linear(2, 64), nn.ReLU(),
                    nn.Linear(64, 64), nn.ReLU(),
                    nn.Linear(64, 2))
opt = torch.optim.Adam(net.parameters(), 5e-3)
for _ in range(500):
    x, y = tao(256)
    loss = nn.functional.cross_entropy(net(x), y)
    opt.zero_grad()
    loss.backward()
    opt.step()

x, y = tao(5000)
def diem(m):
    return (m(x).argmax(1) == y).float().mean()
print(f"32 bit: đúng {diem(net):.3f}")
for bit in (8, 4, 2):
    m = copy.deepcopy(net)
    for p in m.parameters():
        s = (p.max() - p.min()) / (2 ** bit - 1)
        p.data = torch.round(p / s) * s
    print(f"{bit:2d} bit: đúng {diem(m):.3f}")

ts = []
with torch.no_grad():
    for _ in range(330):
        t = time.perf_counter()
        net(x)
        ts.append(time.perf_counter() - t)
nong = np.array(ts[30:])
p50, p95 = np.percentile(nong, [50, 95])
print("p95 không nhỏ hơn p50:", p95 >= p50)
# muốn xem số thật trên máy bạn: print(p50, p95)
```

```text
bình thường     : sai trung bình 0.00083
có số lạc loài  : sai trung bình 0.00824
cắt đuôi 0.1%   : sai trung bình 0.00072
32 bit: đúng 0.991
 8 bit: đúng 0.991
 4 bit: đúng 0.974
 2 bit: đúng 0.766
p95 không nhỏ hơn p50: True
```

Một giá trị lạc loài làm sai số tăng khoảng mười lần, cắt đuôi thì lấy lại được. Với mạng này, trọng số 8 bit cho điểm y như 32 bit, 4 bit bắt đầu tụt, 2 bit thì hỏng. Thời gian chạy tuỳ máy nên code chỉ kiểm chứ không in ra.

## Cắt tỉa và chưng cất

**Cắt tỉa** (pruning) bỏ bớt trọng số. Bỏ từng trọng số lẻ tẻ thì được mạng thưa, trên giấy nhỏ hơn nhưng phần cứng thường không chạy nhanh hơn. Bỏ cả **kênh** thì mạng nhỏ đi thật. Bỏ xong phải học thêm vài vòng.

**Chưng cất** (distillation, 2015) dạy mạng nhỏ bắt chước mạng lớn. Mạng lớn nhìn ảnh con mèo và nói "mèo 90%, cáo 7%, xe tải 0.01%". Việc cáo giống mèo hơn xe tải là thông tin mà nhãn "mèo" không có. Chia điểm trước softmax cho nhiệt độ `T` lớn để các con số nhỏ đó nổi lên:

```text
loss = a * CE(trò, nhãn)
     + (1 - a) * T^2 * KL(thầy / T, trò / T)
```

Nhân `T^2` để phần thứ hai không bị nhẹ đi khi `T` lớn.

Thứ tự nên thử: chọn kiến trúc nhỏ hơn, giảm cỡ ảnh, lượng tử hoá 8 bit, chưng cất, rồi mới cắt tỉa.

## Chạy ở đâu

| Nơi chạy | Được | Mất |
|---|---|---|
| Máy chủ | mô hình lớn, cập nhật dễ | tốn tiền, trễ mạng, ảnh rời máy |
| Thiết bị (điện thoại, camera) | riêng tư, không cần mạng | yếu, nóng, nhiều loại máy |
| Trình duyệt | khỏi cài, ảnh ở lại máy người dùng | tải mô hình lần đầu, máy mỗi người mỗi khác |

Trên trình duyệt có hai đường: **WebAssembly** chạy trên CPU, chỗ nào cũng có; **WebGPU** nhanh hơn nhiều nhưng phải có phương án dự phòng khi máy không hỗ trợ. Bộ nhận bàn tay trong phòng lab này chạy ngay trong trình duyệt, ảnh camera không đi đâu cả.

## Sau khi chạy

Mô hình không hỏng ồn ào, nó mòn dần. Hãy theo dõi những thứ không cần nhãn: độ sáng trung bình của ảnh vào, tỉ lệ mỗi lớp được đoán, độ tự tin trung bình, tỉ lệ "không thấy gì". Một trong số đó đổi đột ngột thì có chuyện: camera bị xoay, ống kính bẩn, có loại hàng mới. Mỗi tuần bốc ngẫu nhiên một ít ảnh cho người chấm để có con số thật. Và luôn giữ bản trước để quay lại được trong một phút.

## Dễ nhầm

- Đo tốc độ bằng lần chạy đầu tiên, hoặc quên đồng bộ GPU.
- Lượng tử hoá xong chỉ xem accuracy chung. Lớp hiếm có thể rớt nặng.
- Đo khoảng giá trị để lượng tử hoá bằng ảnh nhiễu ngẫu nhiên thay vì ảnh thật.

## Nhớ nhanh

- So mảng số trước mô hình giữa lúc học và lúc chạy; đây là lỗi số một.
- Độ trễ khác thông lượng; báo p95, đo cả đường đi trên máy thật.
- int8: `q = round(x / scale) + zero`; coi chừng giá trị lạc loài.
- Chạy rồi vẫn phải theo dõi và có đường lui.

## Đọc thêm

- [Lượng tử hoá cho suy luận số nguyên](https://arxiv.org/abs/1712.05877)
- [Distilling the Knowledge in a Neural Network](https://arxiv.org/abs/1503.02531)
- [Tài liệu PyTorch](https://docs.pytorch.org)
