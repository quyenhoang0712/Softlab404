---
title: "Diffusion: vẽ bằng cách gỡ nhiễu"
---
Biến một nắm nhiễu hạt thành ảnh con mèo trong một bước là quá khó. Nhưng bớt đi một chút nhiễu từ một ảnh hơi nhiễu thì dễ, bài 5 đã làm rồi. **Diffusion** chia việc vẽ thành hàng trăm bước khử nhiễu nhỏ. Mỗi bước chỉ cần làm cho ảnh thật hơn một chút.

## Chiều đi: phá ảnh dần dần

Lấy ảnh thật `x0`, thêm chút nhiễu Gauss, thêm nữa, sau `T` bước thì chỉ còn nhiễu. Không cần học gì, đây chỉ là một công thức. Và không phải đi từng bước, vì cộng nhiều nhiễu Gauss vẫn là nhiễu Gauss nên nhảy thẳng tới bước `t` được:

```text
x_t = sqrt(a_t) * x0 + sqrt(1 - a_t) * eps
eps: nhiễu Gauss chuẩn
a_t: giảm từ gần 1 (ảnh sạch) về gần 0 (toàn nhiễu)

a = 0.99:  0.995 * x0 + 0.10 * eps   gần như sạch
a = 0.50:  0.707 * x0 + 0.71 * eps   nửa nọ nửa kia
a = 0.01:  0.10  * x0 + 0.995 * eps  gần như nhiễu
```

Hệ số được chọn để tổng bình phương bằng 1, nên độ lớn của tín hiệu giữ nguyên suốt đường đi. Dãy `a_t` gọi là **lịch nhiễu**.

## Mạng học đoán nhiễu

Huấn luyện đơn giản tới mức đáng ngạc nhiên:

1. Lấy một ảnh thật `x0`, một bước `t` ngẫu nhiên, một nhiễu `eps` ngẫu nhiên.
2. Trộn thành `x_t` theo công thức trên.
3. Đưa `x_t` và `t` vào mạng, bắt nó đoán `eps`.
4. Loss là `(eps - mạng(x_t, t))^2`.

Chỉ là hồi quy với sai số bình phương. Không có đối thủ như GAN, nên học rất ổn định. Mạng thường là U-Net (bài 27) hoặc Transformer (bài 39), vì đầu ra cùng cỡ đầu vào.

Vì sao đoán nhiễu lại dạy được cách vẽ? Biết nhiễu thì suy ra được ảnh sạch: `x0 = (x_t - sqrt(1 - a_t) * eps) / sqrt(a_t)`. Muốn tách đúng nhiễu khỏi ảnh mèo bị phủ mờ, mạng phải biết mèo trông thế nào. Ở mức nhiễu cao nó học bố cục, ở mức nhiễu thấp nó học lông và ria.

## Chiều về: vẽ

Bắt đầu từ nhiễu thuần `x_T`. Ở mỗi bước, mạng đoán nhiễu, ta suy ra ảnh sạch **tạm thời**, rồi lùi về mức nhiễu thấp hơn một chút. **DDPM** (2020), bài báo làm cách này nổi lên, thêm lại một ít nhiễu mới ở mỗi bước.

Vì sao không nhảy thẳng tới ảnh sạch ngay bước đầu? Từ nhiễu thuần, vô số ảnh đều hợp lý. Mạng học bằng sai số bình phương nên trả về **trung bình** của chúng: một ảnh mờ như VAE. Đi một bước nhỏ rồi hỏi lại, số khả năng hẹp dần, câu trả lời rõ dần. Ảnh mờ ban đầu chỉ dùng để biết nên đi hướng nào.

## DDIM: ít bước hơn

DDPM cần nhiều trăm bước. **DDIM** (2020) chỉ ra rằng cùng một mạng đã học, không phải huấn luyện lại, có thể đi theo một đường không ngẫu nhiên và nhảy cóc:

```text
x0_doan = (x_t - sqrt(1 - a_t) * eps) / sqrt(a_t)
x_s = sqrt(a_s) * x0_doan + sqrt(1 - a_s) * eps
      (s < t, có thể nhỏ hơn nhiều)
```

Nhờ đó vẽ nhanh hơn 10 tới 50 lần. Đường đi không ngẫu nhiên còn có lợi ích phụ: cùng một nhiễu đầu vào luôn ra cùng một ảnh, nên trộn dần hai nhiễu sẽ được ảnh biến đổi mượt.

## Flow matching: đi đường thẳng

**Flow matching** (2022) nhìn chuyện này như dòng chảy từ nhiễu tới dữ liệu. Chọn đường nối đơn giản nhất là đường thẳng, và dạy mạng đoán **vận tốc**:

```text
x_t = (1 - t) * nhiễu + t * dữ_liệu
mạng(x_t, t) đoán:  dữ_liệu - nhiễu
vẽ: x <- x + dt * mạng(x, t),  t đi từ 0 tới 1
```

Vẫn là hồi quy bình phương, công thức gọn hơn, và đường ít cong nên cần ít bước hơn. Các đường nối kiểu diffusion là trường hợp riêng của khung này. Tới cuối 2026, nhiều mô hình sinh ảnh và video mới dùng dạng này.

## Tự làm trong một chiều

"Ảnh" ở đây chỉ là một con số, dữ liệu gồm hai cụm: 30% quanh -2 và 70% quanh 1. Mô hình phải học ra cả vị trí lẫn tỉ lệ.

```python
import torch
import torch.nn as nn

torch.manual_seed(0)
T = 100
beta = torch.linspace(1e-3, 0.12, T)
a = torch.cumprod(1 - beta, 0)
print(f"a đầu {a[0]:.3f}, giữa {a[50]:.3f},"
      f" cuối {a[-1]:.4f}")

def that(n):
    trai = torch.rand(n, 1) < 0.3
    tb = torch.where(trai, -2.0, 1.0)
    return tb + 0.2 * torch.randn(n, 1)

class Mang(nn.Module):
    def __init__(self):
        super().__init__()
        self.t = nn.Embedding(T, 32)
        self.f = nn.Sequential(
            nn.Linear(33, 128), nn.SiLU(),
            nn.Linear(128, 128), nn.SiLU(),
            nn.Linear(128, 1))

    def forward(self, x, t):
        return self.f(torch.cat([x, self.t(t)], 1))

net = Mang()
opt = torch.optim.Adam(net.parameters(), 2e-3)
lich = torch.optim.lr_scheduler.CosineAnnealingLR(
    opt, 4000)
for i in range(4000):
    x0 = that(512)
    t = torch.randint(0, T, (512,))
    eps = torch.randn_like(x0)
    at = a[t][:, None]
    xt = at.sqrt() * x0 + (1 - at).sqrt() * eps
    loss = (net(xt, t) - eps).pow(2).mean()
    opt.zero_grad()
    loss.backward()
    opt.step()
    lich.step()

@torch.no_grad()
def ve(n, buoc):
    x = torch.randn(n, 1)
    moc = torch.linspace(T - 1, 0, buoc).long()
    for i, t in enumerate(moc):
        e = net(x, t.expand(n))
        x0 = x - (1 - a[t]).sqrt() * e
        x0 = x0 / a[t].sqrt()
        if i == len(moc) - 1:
            return x0
        s = a[moc[i + 1]]
        x = s.sqrt() * x0 + (1 - s).sqrt() * e

def ta(ten, x):
    tr, ph = x[x < -0.5], x[x >= -0.5]
    n = len(x)
    print(f"{ten}: {len(tr) / n:.2f} ở"
          f" {tr.mean():.2f} | {len(ph) / n:.2f}"
          f" ở {ph.mean():.2f}")
    xa_trai = (x + 2).abs() > 0.8
    xa_phai = (x - 1).abs() > 0.8
    lac = (xa_trai & xa_phai).float().mean()
    print(f"    rơi vào chỗ trống: {lac:.3f}")

ta("dữ liệu thật", that(5000))
for b in (100, 20, 5):
    ta(f"vẽ {b:3d} bước ", ve(5000, b))
with torch.no_grad():
    t = torch.full((5000,), T - 1)
    x = torch.randn(5000, 1)
    e = net(x, t)
    x0 = (x - (1 - a[-1]).sqrt() * e) / a[-1].sqrt()
print("nhảy thẳng 1 bước: trung vị"
      f" {x0.median():.2f}")
```

```text
a đầu 0.999, giữa 0.198, cuối 0.0018
dữ liệu thật: 0.30 ở -1.99 | 0.70 ở 1.00
    rơi vào chỗ trống: 0.000
vẽ 100 bước : 0.32 ở -1.96 | 0.69 ở 0.99
    rơi vào chỗ trống: 0.008
vẽ  20 bước : 0.30 ở -1.91 | 0.70 ở 0.97
    rơi vào chỗ trống: 0.018
vẽ   5 bước : 0.25 ở -1.64 | 0.75 ở 0.83
    rơi vào chỗ trống: 0.131
nhảy thẳng 1 bước: trung vị 0.28
```

Hàm `ve` dùng công thức DDIM nên số bước đổi được tuỳ ý với cùng một mạng. Từ nhiễu thuần, mô hình dựng lại được cả hai cụm lẫn tỉ lệ 30 và 70. Rút xuống 20 bước gần như không mất gì, còn 5 bước thì nhiều mẫu lạc vào khoảng trống. Nhảy thẳng một bước cho ra giá trị nằm giữa hai cụm, nơi không có dữ liệu nào: đúng cái "trung bình của các khả năng" đã nói ở trên.

## So với GAN

Diffusion ổn định hơn vì loss là hồi quy, không có đối thủ. Nó ít sụp mode vì phải khử nhiễu cho **mọi** ảnh trong tập học, bỏ sót kiểu nào là bị phạt kiểu đó. Nó chậm hơn vì phải chạy mạng nhiều lần cho mỗi ảnh. Phần lớn nghiên cứu về tốc độ nhằm giảm số lần đó: bộ lấy mẫu tốt hơn, đường thẳng hơn, và **chưng cất** một mô hình nhiều bước thành mô hình vài bước.

## Dễ nhầm

- Tưởng mạng học từng bước riêng lẻ bằng `T` mạng. Một mạng dùng chung, nhận `t` làm đầu vào.
- Tưởng lúc huấn luyện phải chạy cả chuỗi. Mỗi lần chỉ lấy một `t` ngẫu nhiên.
- Quên đưa dữ liệu về khoảng cân đối như `[-1, 1]`. Lịch nhiễu giả định dữ liệu cỡ đó.
- Nghĩ nhiều bước luôn đẹp hơn. Sau một mức, thêm bước gần như không đổi gì.

## Nhớ nhanh

- `x_t = sqrt(a) * x0 + sqrt(1 - a) * eps`; mạng đoán `eps` bằng loss bình phương.
- Vẽ là đi ngược từ nhiễu, mỗi bước suy ra ảnh sạch tạm rồi lùi một chút.
- DDIM nhảy cóc mà không cần học lại; flow matching học vận tốc trên đường thẳng.
- Ổn định và đa dạng hơn GAN, đổi bằng số lần chạy mạng.

## Đọc thêm

- [Denoising Diffusion Probabilistic Models](https://arxiv.org/abs/2006.11239)
- [DDIM](https://arxiv.org/abs/2010.02502)
- [Flow Matching](https://arxiv.org/abs/2210.02747)
