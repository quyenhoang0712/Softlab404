---
title: "PyTorch: mạng nơ-ron học như thế nào"
---
Mọi mô hình ngôn ngữ lớn đều học theo cùng một vòng lặp bốn bước. Bạn sẽ viết vòng lặp đó trong bài này, với một mô hình bé tới mức chỉ có hai con số để học.

## Tensor

**Tensor** giống mảng NumPy, thêm hai khả năng: chạy được trên GPU và tự tính đạo hàm.

```python
import torch

x = torch.tensor([[1.0], [2.0], [3.0], [4.0]])
y = 2 * x + 1
print(x.shape, y.flatten().tolist())
```

```text
torch.Size([4, 1]) [3.0, 5.0, 7.0, 9.0]
```

Nhiệm vụ: đưa mô hình các cặp `x`, `y` và để nó tự tìm ra quy luật "nhân 2, cộng 1".

## Bốn bước, lặp lại

```python
torch.manual_seed(0)
model = torch.nn.Linear(1, 1)     # y = w*x + b
loss_fn = torch.nn.MSELoss()
opt = torch.optim.SGD(model.parameters(), lr=0.05)

for step in range(1001):
    pred = model(x)             # 1. đoán
    loss = loss_fn(pred, y)     # 2. đo sai lệch
    opt.zero_grad()
    loss.backward()             # 3. tìm hướng sửa
    opt.step()                  # 4. sửa một chút
    if step % 500 == 0:
        print(step, f"{loss.item():.4f}")

w, b = model.weight.item(), model.bias.item()
print(f"w = {w:.2f}, b = {b:.2f}")
```

```text
0 35.0928
500 0.0000
1000 0.0000
w = 2.00, b = 1.00
```

- **loss** đo dự đoán lệch đáp án bao nhiêu; càng nhỏ càng tốt.
- `backward()` tính **gradient**: tăng mỗi tham số lên một chút thì loss đổi ra sao.
- `opt.step()` chỉnh tham số ngược hướng gradient, mỗi lần một bước nhỏ.
- **lr** (learning rate) là độ dài bước. Quá lớn thì nhảy loạn, quá nhỏ thì học mãi không xong.

Mô hình lớn có hàng tỉ tham số thay vì hai, nhưng vẫn là bốn bước này.

## Mạng nhiều lớp

Một đường thẳng không vẽ được mọi thứ. Xếp nhiều lớp với một hàm bẻ cong ở giữa (**ReLU**: số âm thành 0) thì mạng học được quy luật phức tạp. Bài toán kinh điển XOR: hai số khác nhau thì ra 1.

```python
class TinyNet(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.layers = torch.nn.Sequential(
            torch.nn.Linear(2, 8),
            torch.nn.ReLU(),
            torch.nn.Linear(8, 1),
        )

    def forward(self, x):
        return self.layers(x)
```

Bạn kế thừa `nn.Module` đúng như bài 11. Giờ cho nó học:

```python
X = torch.tensor([[0., 0], [0, 1], [1, 0], [1, 1]])
Y = torch.tensor([[0.], [1], [1], [0]])
torch.manual_seed(1)
net = TinyNet()
opt = torch.optim.Adam(net.parameters(), lr=0.05)
loss_fn = torch.nn.BCEWithLogitsLoss()
for _ in range(500):
    opt.zero_grad()
    loss = loss_fn(net(X), Y)
    loss.backward()
    opt.step()
```

Học xong thì hỏi thử cả bốn trường hợp:

```python
with torch.no_grad():
    prob = torch.sigmoid(net(X))
print((prob > 0.5).int().flatten().tolist())
```

```text
[0, 1, 1, 0]
```

`sigmoid` ép kết quả về khoảng 0 tới 1. `no_grad()` tắt phần tính gradient khi chỉ dùng mô hình, đỡ tốn bộ nhớ.

## Chạy trên GPU

```py
device = "cpu"
if torch.cuda.is_available():
    device = "cuda"
elif torch.backends.mps.is_available():
    device = "mps"
net = net.to(device)
X = X.to(device)
```

`cuda` là card NVIDIA, `mps` là chip Apple. Mô hình và dữ liệu phải nằm **cùng một chỗ**.

## AI Engineer có phải tự huấn luyện không?

Thường là không từ đầu. Bạn dùng mô hình có sẵn, đôi khi **fine-tune** (dạy thêm trên dữ liệu riêng). Nhưng hiểu loss, gradient, overfitting giúp bạn đọc tài liệu, đoán đúng vì sao mô hình tệ đi và nói chuyện được với nhóm nghiên cứu.

## Dễ nhầm

- **Quên `zero_grad()`**: gradient cộng dồn từ các bước trước, mô hình học lung tung.
- **Quên `net.eval()`** khi dùng thật: vài lớp như dropout chạy khác lúc học.
- **Loss giảm trên tập học chưa đủ mừng**; hãy theo dõi cả tập chấm.

## Nhớ nhanh

- Đoán, đo sai lệch, tìm hướng sửa, sửa một chút, rồi lặp lại.
- Lỗi hay gặp nhất là sai `shape` và sai `device`.
