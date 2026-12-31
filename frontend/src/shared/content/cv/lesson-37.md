---
title: "Autoencoder, VAE và GAN"
---
Các bài trước đi từ ảnh ra câu trả lời. Phần này đi ngược: từ không có gì ra ảnh. Một mô hình vẽ được khuôn mặt chưa từng tồn tại phải biết khuôn mặt "thường" trông thế nào, tức là phải học được **phân phối** của dữ liệu.

## Mô hình sinh học cái gì

Hãy tưởng tượng mọi ảnh `64 x 64` có thể có. Gần như tất cả là nhiễu hạt. Những ảnh trông như mặt người chỉ chiếm một vệt cực mỏng trong không gian đó. Mô hình sinh học vệt mỏng ấy, theo nghĩa: bốc một điểm ngẫu nhiên từ một phân phối đơn giản (như Gauss), biến nó thành một điểm nằm trên vệt.

Một mô hình sinh tốt phải đạt hai điều: mỗi ảnh ra trông thật, và các ảnh ra **đa dạng** như dữ liệu thật. Chỉ chép lại ảnh đã học thì đạt điều đầu mà trượt điều sau.

## Autoencoder: nén rồi giải nén

**Autoencoder** có hai nửa. Bộ mã hoá nén ảnh thành một vector ngắn `z`, gọi là **mã ẩn**. Bộ giải mã dựng lại ảnh từ `z`. Loss là sai lệch giữa ảnh gốc và ảnh dựng lại. Không cần nhãn. Vì `z` ngắn, mạng buộc phải giữ điều quan trọng.

Dùng để nén, khử nhiễu, phát hiện bất thường (ảnh lạ thì dựng lại kém). Nhưng **không sinh được**: lấy bừa một `z` đưa vào bộ giải mã thường ra rác. Không ai bắt vùng giữa hai mã đã học phải có nghĩa.

## VAE: biến mã thành một đám mây

**VAE** (2013) sửa đúng chỗ đó. Bộ mã hoá không trả về một điểm mà trả về một đám mây Gauss: trung bình `mu` và độ lệch `sigma`. Lúc học, ta bốc một điểm trong mây rồi giải mã. Vì các đám mây lân cận đè lên nhau, vùng ở giữa cũng phải giải mã ra thứ có nghĩa.

```text
loss = sai lệch dựng lại + beta * KL
KL = 0.5 * tổng(mu^2 + sigma^2 - 1 - log(sigma^2))
```

**KL** kéo mọi đám mây về gần Gauss chuẩn. Không có nó, mạng sẽ ăn gian: thu `sigma` về 0 và đẩy các mây ra xa nhau, trở lại thành autoencoder. Có nó, khi sinh chỉ cần bốc `z` từ Gauss chuẩn.

Có một rắc rối: "bốc ngẫu nhiên" không có đạo hàm. **Mẹo tái tham số** đẩy phần ngẫu nhiên ra ngoài:

```text
z = mu + sigma * eps       eps bốc từ Gauss chuẩn
```

Giờ `z` là hàm trơn của `mu` và `sigma`, gradient đi qua được.

**Vì sao ảnh của VAE hay mờ?** Với loss bình phương, khi mã `z` không đủ để biết sợi tóc nằm bên này hay bên kia, đáp án ít sai nhất là trung bình của hai khả năng: một vệt mờ. Vì vậy ngày nay VAE hiếm khi đứng một mình để vẽ. Nó sống tiếp trong vai bộ nén cho diffusion ở bài 39.

## GAN: thợ làm giả và người giám định

**GAN** (2014) là hai mạng đấu với nhau. GAN bỏ hẳn việc so từng pixel:

- **G** (bộ sinh) biến nhiễu thành ảnh giả.
- **D** (bộ phân biệt) nhìn một ảnh và đoán thật hay giả.

```text
D muốn: D(thật) -> 1,  D(G(z)) -> 0
G muốn: D(G(z)) -> 1
```

Hai mạng học xen kẽ. D giỏi lên thì G phải làm giả khéo hơn. Trên lý thuyết, cuộc chơi dừng khi ảnh giả không phân biệt được và D chỉ còn đoán 0.5. Vì D phạt mọi thứ "trông không thật", ảnh mờ bị loại ngay. GAN cho ảnh nét.

Đổi lại là khó huấn luyện:

- **Mất cân bằng.** D quá giỏi thì nói "giả" chắc chắn tuyệt đối, gradient cho G gần bằng 0. D quá kém thì G không học được gì.
- **Sụp mode** (mode collapse). G tìm ra một kiểu ảnh lừa được D và chỉ vẽ kiểu đó. Ảnh thật mà không đa dạng.
- **Loss không nói lên tiến độ.** Loss của G lên xuống theo đối thủ, nên phải nhìn ảnh hoặc đo FID (bài 39).

**StyleGAN** (2018) đổi cách đưa mã vào: `z` được biến thành một vector phong cách và đưa vào **từng tầng** của bộ sinh, nhiễu riêng thêm ở từng tầng. Tầng thô quyết định tư thế và dáng mặt, tầng mịn quyết định màu và sợi tóc. Trộn phong cách của hai người ở các tầng khác nhau sẽ điều khiển được từng mức chi tiết.

## So bằng code trên dữ liệu hai chiều

Dữ liệu thật là 8 cụm nằm trên vòng tròn. Ta đếm hai thứ: mẫu sinh ra có rơi gần cụm nào không (giống thật), và phủ được mấy cụm (đa dạng).

```python
import math
import torch
import torch.nn as nn

goc = torch.arange(8) * math.pi / 4
tam = 2 * torch.stack([goc.cos(), goc.sin()], 1)

def that(n):
    k = torch.randint(0, 8, (n,))
    return tam[k] + 0.1 * torch.randn(n, 2)

def mlp(a, b, c=128):
    return nn.Sequential(
        nn.Linear(a, c), nn.ReLU(),
        nn.Linear(c, c), nn.ReLU(), nn.Linear(c, b))

def cham(ten, x):
    d, k = torch.cdist(x, tam).min(1)
    ok = d < 0.4
    sl = torch.bincount(k[ok], minlength=8)
    print(f"{ten}: gần cụm {ok.float().mean():.2f}"
          f", phủ {(sl > len(x) * 0.02).sum()}/8")

def vae(beta):
    torch.manual_seed(0)
    enc, dec = mlp(2, 4), mlp(2, 2)
    ps = [*enc.parameters(), *dec.parameters()]
    opt = torch.optim.Adam(ps, 1e-3)
    for _ in range(2500):
        x = that(256)
        mu, lv = enc(x).chunk(2, 1)
        eps = torch.randn_like(mu)
        z = mu + (lv / 2).exp() * eps
        dl = (dec(z) - x).pow(2).sum(1).mean()
        kl = (mu ** 2 + lv.exp() - 1 - lv).sum(1)
        loss = dl + beta * 0.5 * kl.mean()
        opt.zero_grad()
        loss.backward()
        opt.step()
    with torch.no_grad():
        return dec(torch.randn(2000, 2)), dl.item()

def gan(buoc=2500):
    torch.manual_seed(0)
    G, D = mlp(8, 2), mlp(2, 1)
    og = torch.optim.Adam(G.parameters(), 1e-3,
                          betas=(0.5, 0.9))
    od = torch.optim.Adam(D.parameters(), 1e-3,
                          betas=(0.5, 0.9))
    f = nn.functional.softplus
    for _ in range(buoc):
        gia = G(torch.randn(256, 8))
        ld = (f(-D(that(256))) +
              f(D(gia.detach()))).mean()
        od.zero_grad()
        ld.backward()
        od.step()
        lg = f(-D(gia)).mean()
        og.zero_grad()
        lg.backward()
        og.step()
    with torch.no_grad():
        return G(torch.randn(2000, 8))

torch.manual_seed(0)
cham("dữ liệu thật ", that(2000))
for b in (0.0, 0.1):
    x, dl = vae(b)
    cham(f"VAE beta={b} ", x)
    print(f"   sai số dựng lại {dl:.3f}")
cham("GAN          ", gan())
```

```text
dữ liệu thật : gần cụm 1.00, phủ 8/8
VAE beta=0.0 : gần cụm 0.02, phủ 0/8
   sai số dựng lại 0.000
VAE beta=0.1 : gần cụm 0.76, phủ 8/8
   sai số dựng lại 0.037
GAN          : gần cụm 0.94, phủ 7/8
```

Với `beta = 0` (autoencoder trá hình), dựng lại gần như hoàn hảo nhưng mẫu sinh ra rơi hết vào chỗ trống: Gauss chuẩn không trúng vào đâu trong mã của nó. Bật KL lên thì dựng lại kém đi một chút, đổi lại sinh được và phủ đủ cụm, dù khoảng một phần tư số mẫu nằm lơ lửng giữa hai cụm; đó là bản hai chiều của ảnh mờ. GAN cho mẫu sát cụm hơn nhưng bỏ sót một cụm, dấu hiệu của sụp mode.

## Ba họ đặt cạnh nhau

| Họ | Mạnh | Yếu |
|---|---|---|
| VAE | học ổn định, có mã ẩn | mờ |
| GAN | nét, sinh một bước nên rất nhanh | khó học, sụp mode |
| Diffusion (bài 38) | nét, đa dạng, học ổn định | sinh nhiều bước nên chậm |

GAN không biến mất. Loss kiểu GAN còn được thêm vào bộ nén ảnh và siêu phân giải để giữ nét, và khi người ta rút diffusion xuống còn vài bước.

## Dễ nhầm

- Lấy `z` bất kỳ cho autoencoder thường và mong ra ảnh đẹp.
- Để KL quá nặng: bộ giải mã bỏ qua `z` và luôn trả về ảnh trung bình (posterior collapse).
- Chỉ xem vài ảnh đẹp nhất của GAN. Sụp mode chỉ lộ khi xem nhiều ảnh cùng lúc.

## Nhớ nhanh

- Mô hình sinh học phân phối; cần vừa thật vừa đa dạng.
- VAE: mã là đám mây, loss = dựng lại + KL, `z = mu + sigma * eps`.
- GAN: G lừa D, nét nhưng dễ mất cân bằng và sụp mode.
- Mờ của VAE đến từ việc lấy trung bình các khả năng.

## Đọc thêm

- [Auto-Encoding Variational Bayes](https://arxiv.org/abs/1312.6114)
- [Generative Adversarial Networks](https://arxiv.org/abs/1406.2661)
- [StyleGAN](https://arxiv.org/abs/1812.04948)
