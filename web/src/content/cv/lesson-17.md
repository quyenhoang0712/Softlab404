---
title: "CNN: mạng tích chập"
---
Ở cuối bài 16, một lớp nối đầy đủ nhìn ảnh 224 x 224 đã cần hơn một trăm năm mươi triệu trọng số, mà dịch con mèo sang phải mười pixel là nó phải học lại từ đầu. Mạng tích chập chữa cả hai bệnh bằng một ý: cho một bộ lọc nhỏ trượt khắp ảnh, giống hệt phép lọc ở bài 5, chỉ khác là các số trong bộ lọc do máy tự học.

## Hai ý làm nên CNN

**Kết nối cục bộ**: mỗi nơ-ron chỉ nhìn một ô nhỏ của ảnh, chẳng hạn `3 x 3`, thay vì toàn ảnh. Lý do: muốn biết chỗ này có cạnh hay không thì chỉ cần xem các pixel quanh nó.

**Chia sẻ trọng số**: mọi vị trí dùng chung một bộ lọc. Nếu một mẫu "cạnh đứng" có ích ở góc trái thì nó cũng có ích ở góc phải, không việc gì phải học hai lần.

Một lớp tích chập có nhiều bộ lọc. Mỗi bộ lọc trượt qua ảnh và cho ra một tấm bản đồ, gọi là **bản đồ đặc trưng** (feature map): chỗ nào khớp mẫu thì số lớn. Có 32 bộ lọc thì đầu ra có 32 kênh.

Bộ lọc luôn dày bằng số kênh của đầu vào. Ảnh màu có 3 kênh thì một bộ lọc `3 x 3` thật ra có `3 * 3 * 3 = 27` trọng số cộng một độ lệch. Vậy số tham số của cả lớp là:

```text
tham số = (F * F * kênh_vào + 1) * kênh_ra
F = 3, vào 3 kênh, ra 32 kênh:
(3 * 3 * 3 + 1) * 32 = 896
```

Con số 896 không phụ thuộc cỡ ảnh. Đây là khác biệt lớn nhất so với lớp nối đầy đủ.

## Cỡ đầu ra, padding, stride và pooling

Bộ lọc `3 x 3` đặt lên ảnh rộng 5 chỉ có 3 chỗ đứng, nên ảnh co lại. Muốn giữ cỡ thì thêm viền quanh ảnh, gọi là **padding**. **Stride** là bước nhảy của bộ lọc: nhảy 2 thì đầu ra còn khoảng một nửa. Với ảnh rộng `W`, bộ lọc `F`, viền `P`, bước `S`:

```text
cỡ ra = (W - F + 2P) / S + 1   (làm tròn xuống)

W=32, F=3, P=1, S=1  ->  32   (giữ nguyên)
W=32, F=3, P=1, S=2  ->  16   (31/2 = 15, +1)
W=32, F=5, P=0, S=1  ->  28
```

Quy tắc nhớ nhanh: bộ lọc lẻ, bước 1, `P = (F - 1) / 2` thì cỡ không đổi.

**Max pooling** chia bản đồ thành các ô `2 x 2` và giữ số lớn nhất trong mỗi ô. Nó không có tham số nào. Nó trả lời "mẫu này có xuất hiện quanh đây không" và bỏ bớt chi tiết "chính xác ở pixel nào". Nhiều mạng về sau bỏ pooling và dùng tích chập bước 2 để mạng tự học cách thu nhỏ.

Khung quen thuộc của một CNN phân loại là lặp lại khối (tích chập, ReLU, thu nhỏ). Càng vào sâu, chiều rộng và cao giảm còn số kênh tăng. Cuối cùng lấy trung bình toàn bản đồ (**global average pooling**) để được một vector, rồi đưa qua một lớp tuyến tính như bài 15.

## Vùng nhìn: một nơ-ron thấy được bao nhiêu

**Vùng nhìn** (**receptive field**) là phần ảnh gốc có thể ảnh hưởng tới một nơ-ron. Lớp `3 x 3` đầu tiên thấy 3 pixel mỗi chiều. Lớp thứ hai nhìn 3 nơ-ron cạnh nhau, mỗi nơ-ron thấy 3 pixel lệch nhau 1, tổng cộng thấy 5. Công thức chung, đi từ lớp đầu lên với vùng nhìn `r` và khoảng cách `j` giữa hai nơ-ron kề nhau tính trên ảnh gốc:

```text
bắt đầu: r = 1, j = 1
mỗi lớp: r = r + (F - 1) * j
         j = j * S

conv 3, S=1 : r = 3,  j = 1
conv 3, S=1 : r = 5,  j = 1
pool 2, S=2 : r = 6,  j = 2
conv 3, S=1 : r = 10, j = 2
conv 3, S=1 : r = 14, j = 2
```

Sau khi thu nhỏ, mỗi lớp mở rộng vùng nhìn nhanh gấp đôi. Đây là lý do thực dụng của việc thu nhỏ: một vật cao 200 pixel thì nơ-ron phải thấy cỡ đó mới nhận ra được cả vật.

Vì thế các tầng tự chia việc. Tầng đầu chỉ thấy vài pixel nên học được cạnh và đốm màu. Tầng giữa ghép cạnh thành góc, hoa văn. Tầng trên ghép thành bộ phận như mắt, bánh xe. Không ai lập trình điều đó, nó là hệ quả của vùng nhìn và của việc học.

## Dịch chuyển: được gì và không được gì

Tích chập **tương đương tịnh tiến**: vật dịch sang phải 4 pixel thì bản đồ đặc trưng cũng dịch theo 4 pixel. Lấy trung bình toàn bản đồ ở cuối thì vị trí gần như không còn quan trọng, nên câu trả lời "đây là mèo" ít đổi khi con mèo dời chỗ.

Có ba giới hạn. Khi có bước 2 hoặc pooling, dịch 1 pixel có thể làm lưới lấy mẫu rơi vào chỗ khác, đúng là chuyện aliasing ở bài 8, nên đầu ra vẫn nhảy nhẹ. Gần mép ảnh thì viền thêm vào làm hỏng tính chất này. Và tích chập không có sẵn tính bền với xoay hay đổi cỡ: những thứ đó phải học từ dữ liệu, hoặc từ dữ liệu được tăng cường như bài 19.

## Tích chập 1 x 1 và depthwise

**Tích chập 1 x 1** nghe vô nghĩa vì không nhìn hàng xóm. Nhưng bộ lọc dày bằng số kênh, nên nó trộn các kênh tại từng pixel. Người ta dùng nó để giảm số kênh từ 256 xuống 64 trước khi làm một phép `3 x 3` đắt tiền.

**Depthwise** thì ngược lại: mỗi kênh có một bộ lọc riêng, không trộn kênh. Ghép depthwise `3 x 3` với một lớp `1 x 1` ta có **depthwise separable**, nền của họ MobileNet năm 2017. Bài 18 sẽ đếm xem nó tiết kiệm bao nhiêu.

## Huấn luyện một CNN bé

Bài tập: ảnh `24 x 24` có nhiễu, vẽ một hình tròn, vuông hoặc tam giác ở vị trí và cỡ bất kỳ.

```python
import cv2
import numpy as np
import torch
import torch.nn as nn

rng = np.random.default_rng(0)
torch.manual_seed(0)

def ve(lop):
    a = np.zeros((24, 24), np.float32)
    r = int(rng.integers(4, 8))
    x, y = rng.integers(r + 1, 23 - r, 2)
    x, y = int(x), int(y)
    if lop == 0:
        cv2.circle(a, (x, y), r, 1.0, -1)
    elif lop == 1:
        cv2.rectangle(a, (x - r, y - r),
                      (x + r, y + r), 1.0, -1)
    else:
        tam = np.array([[x, y - r], [x - r, y + r],
                        [x + r, y + r]], np.int32)
        cv2.fillPoly(a, [tam], 1.0)
    return a + rng.normal(0, 0.3, a.shape)

def tao(n):
    y = rng.integers(0, 3, n)
    x = np.stack([ve(k) for k in y])[:, None]
    return (torch.tensor(x, dtype=torch.float32),
            torch.tensor(y))

xtr, ytr = tao(1500)
xte, yte = tao(500)

cnn = nn.Sequential(
    nn.Conv2d(1, 12, 3, padding=1), nn.ReLU(),
    nn.MaxPool2d(2),
    nn.Conv2d(12, 24, 3, padding=1), nn.ReLU(),
    nn.MaxPool2d(2),
    nn.Conv2d(24, 32, 3, padding=1), nn.ReLU(),
    nn.AdaptiveAvgPool2d(1), nn.Flatten(),
    nn.Linear(32, 3))
mlp = nn.Sequential(
    nn.Flatten(), nn.Linear(576, 64), nn.ReLU(),
    nn.Linear(64, 3))

def hoc(net, vong=25):
    opt = torch.optim.Adam(net.parameters(), 3e-3)
    for _ in range(vong):
        for i in torch.randperm(1500).split(64):
            loss = nn.functional.cross_entropy(
                net(xtr[i]), ytr[i])
            opt.zero_grad()
            loss.backward()
            opt.step()

for ten, net in [("CNN", cnn), ("MLP", mlp)]:
    hoc(net)
    so = sum(p.numel() for p in net.parameters())
    with torch.no_grad():
        tr = (net(xtr).argmax(1) == ytr).float()
        te = (net(xte).argmax(1) == yte).float()
    print(f"{ten}: {so} tham số")
    print(f"  đúng trên train: {tr.mean():.3f}")
    print(f"  đúng trên test : {te.mean():.3f}")
```

```text
CNN: 9779 tham số
  đúng trên train: 0.993
  đúng trên test : 0.984
MLP: 37123 tham số
  đúng trên train: 1.000
  đúng trên test : 0.728
```

MLP có nhiều tham số gấp gần bốn lần và thuộc lòng tập train, nhưng trên ảnh mới thì tụt hẳn: nó đã nhớ từng vị trí cụ thể. CNN ít tham số hơn mà giữ được gần nguyên điểm, vì hình học được ở một chỗ thì dùng được ở mọi chỗ.

## Dễ nhầm

- Tưởng bộ lọc `3 x 3` chỉ có 9 trọng số. Nó dày bằng số kênh vào: 64 kênh vào thì mỗi bộ lọc có `3 * 3 * 64` trọng số.
- Tưởng tích chập làm mạng bền với mọi biến đổi. Nó chỉ hợp với tịnh tiến; xoay và phóng to thu nhỏ phải học.
- Quên tính lại cỡ khi đổi stride hay padding, rồi lớp tuyến tính cuối báo lỗi lệch số. Global average pooling tránh được chuyện này vì đầu ra không phụ thuộc cỡ ảnh.
- Tưởng vùng nhìn lý thuyết rộng là đủ. Các pixel ở rìa vùng nhìn thường ảnh hưởng yếu hơn hẳn pixel ở giữa.

## Nhớ nhanh

- CNN = bộ lọc nhỏ, dùng chung ở mọi vị trí, các số trong bộ lọc do máy học.
- Cỡ ra: `(W - F + 2P) / S + 1`. Tham số: `(F * F * vào + 1) * ra`, không phụ thuộc cỡ ảnh.
- Chồng nhiều lớp và thu nhỏ dần để vùng nhìn đủ lớn so với vật cần nhận.
- `1 x 1` trộn kênh, depthwise trộn không gian; ghép lại thì rẻ.

## Đọc thêm

- [Ghi chú CS231n, có phần mạng tích chập](https://cs231n.github.io)
- [MobileNets: tích chập depthwise separable cho máy yếu](https://arxiv.org/abs/1704.04861)
- [Foundations of Computer Vision](https://visionbook.mit.edu)
