---
title: "Học không cần nhãn"
---
Gắn nhãn một triệu ảnh tốn cả đội người trong nhiều tháng. Ảnh không nhãn thì vô tận. Một đứa trẻ cũng không học nhìn bằng cách có người chỉ từng vật một triệu lần. **Học tự giám sát** (self-supervised learning) bắt mô hình tự kiếm bài tập từ chính ảnh, và đặc trưng học được đem dùng cho bài khác.

## Bài tập giả

Ý chung: giấu đi một phần thông tin đã biết rồi bắt mạng tìm lại. Thời đầu người ta xoay ảnh 0, 90, 180, 270 độ và hỏi "ảnh bị xoay bao nhiêu". Muốn trả lời, mạng phải biết con chó đứng thế nào là thuận. Đáp án có sẵn, không cần người. Ta không quan tâm tới câu trả lời, chỉ quan tâm tới thứ mạng phải hiểu để trả lời.

Hai họ lớn về sau: **so sánh** các phiên bản của ảnh, và **che** rồi đoán lại.

## Học đối chiếu: SimCLR

Lấy một ảnh, tạo hai phiên bản bằng cắt và đổi màu ngẫu nhiên. Đó là một **cặp dương**. Mọi ảnh khác trong batch là **âm**. Yêu cầu: vector của cặp dương gần nhau, xa mọi vector khác. Loss **InfoNCE** là cross-entropy với câu hỏi "trong đám này, ai là bạn cùng cặp của tôi?":

```text
loss = -log( exp(s_duong / T) / tổng exp(s_i / T) )
s: độ giống cosine, T: nhiệt độ

s_duong = 0.8, hai âm 0.3 và 0.1, T = 0.1:
exp(8) = 2981, exp(3) = 20.1, exp(1) = 2.7
xác suất = 2981 / 3003.8 = 0.992, loss = 0.008

T = 1: 2.23 / (2.23 + 1.35 + 1.11) = 0.475
       loss = 0.743
```

`T` nhỏ làm loss chú ý vào những ảnh âm giống mình nhất.

**SimCLR** (2020) chỉ ra ba thứ quyết định: cách tăng cường (phải phối hợp cắt với đổi màu, nếu không mạng chỉ cần so màu là xong), một lớp chiếu nhỏ đặt trước loss và vứt đi sau khi học, và batch lớn. Vì sao cần batch lớn? Phân biệt bạn cùng cặp giữa 8 ảnh thì quá dễ, giữa 4000 ảnh mới phải học chi tiết.

**MoCo** (2019) có nhiều âm mà không cần batch lớn: giữ một **hàng đợi** các vector của những batch trước. Vector cũ do mạng cũ tạo ra nên không còn khớp mạng mới, vì vậy MoCo dùng thêm một mạng thứ hai cập nhật rất chậm:

```text
mạng_chậm = 0.999 * mạng_chậm + 0.001 * mạng_học
```

## DINO: không cần âm

Nếu chỉ yêu cầu hai phiên bản giống nhau thì có lời giải lười: mọi ảnh cho cùng một vector. Loss bằng 0, vô dụng. Đó là **sụp đổ** (collapse). Học đối chiếu tránh bằng các mẫu âm. **DINO** (2021) tránh bằng cách khác.

Có hai mạng cùng kiến trúc. **Học trò** nhìn các mảnh cắt nhỏ, **thầy** nhìn mảnh lớn. Học trò phải đoán ra phân phối đầu ra của thầy. Thầy không học bằng gradient, thầy là trung bình trượt của học trò, như mạng chậm của MoCo. Hai mẹo chống sụp đổ, kéo về hai phía ngược nhau: **trừ trung bình** đầu ra của thầy để không chiều nào thắng mãi, và **làm nhọn** phân phối của thầy bằng nhiệt độ thấp để nó không phẳng đều.

Điều bất ngờ: bản đồ attention của ViT học kiểu này tự khoanh được vật chính trong ảnh, dù chưa ai dạy phân đoạn. Đặc trưng tốt tới mức chỉ dùng k-NN của bài 15 trên vector cũng đạt 78.3% trên ImageNet.

## Che rồi đoán: MAE và BEiT

**MAE** (2021) che ngẫu nhiên 75% số patch rồi bắt vẽ lại pixel. Che ít thì chỉ cần nội suy từ hàng xóm; che nhiều thì phải hiểu đó là vật gì. Thiết kế lệch: bộ mã hoá lớn chỉ xử lý 25% patch còn thấy, bộ giải mã nhỏ lo phần vẽ lại. Nhờ thế huấn luyện nhanh hơn 3 lần trở lên. Học xong bỏ bộ giải mã.

**BEiT** (2021) che nhưng đoán **mã rời rạc** của patch, lấy từ một bộ nén ảnh có sẵn, giống cách mô hình ngôn ngữ đoán từ bị che.

Hai họ cho hai loại đặc trưng. Đối chiếu và DINO cho vector dùng ngay được với k-NN hay lớp tuyến tính. MAE cần tinh chỉnh mới lộ sức.

## Đo bằng gì

**Linear probe**: đóng băng mạng, chỉ học một lớp tuyến tính. Đo đặc trưng sẵn có. **k-NN**: khỏi học gì. **Tinh chỉnh**: đo điểm khởi đầu tốt tới đâu. Ba thước cho ba thứ hạng khác nhau, nên đọc bài báo phải xem họ dùng thước nào.

```python
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

s = torch.tensor([0.8, 0.3, 0.1])
for T in (0.1, 1.0):
    p = (s / T).softmax(0)[0]
    print(f"T={T}: xác suất {p:.3f},"
          f" loss {-p.log():.3f}")

# mỗi "ảnh" 40 số: 4 số đầu cho biết loại,
# 36 số sau là nền, rất mạnh và vô nghĩa
torch.manual_seed(0)
tam = torch.randn(5, 4) * 2.0

def anh(n):
    y = torch.randint(0, 5, (n,))
    x = torch.randn(n, 40) * 3.0
    x[:, :4] = tam[y] + 0.3 * torch.randn(n, 4)
    return x, y

def bien(x):   # tăng cường: thay nền, giữ vật
    x = x + 0.2 * torch.randn_like(x)
    x[:, 4:] = 3.0 * torch.randn(len(x), 36)
    return x

def knn(ztr, ytr, zte, yte):
    d = torch.cdist(zte, ztr).argmin(1)
    return (ytr[d] == yte).float().mean().item()

xtr, ytr = anh(200)
xte, yte = anh(1000)
print(f"k-NN trên đầu vào thô: "
      f"{knn(xtr, ytr, xte, yte):.2f}")

def hoc(co_am):
    torch.manual_seed(1)
    net = nn.Sequential(
        nn.Linear(40, 64), nn.ReLU(),
        nn.Linear(64, 16))
    opt = torch.optim.Adam(net.parameters(), 2e-3)
    for _ in range(600):
        x, _ = anh(256)        # không dùng nhãn
        a = F.normalize(net(bien(x)), dim=1)
        b = F.normalize(net(bien(x)), dim=1)
        if co_am:
            loss = F.cross_entropy(
                a @ b.T / 0.2, torch.arange(256))
        else:
            loss = (a - b).pow(2).sum(1).mean()
        opt.zero_grad()
        loss.backward()
        opt.step()
    with torch.no_grad():
        f = lambda x: F.normalize(net(x), dim=1)
        z = f(xte)
        d = knn(f(xtr), ytr, z, yte)
        return d, z.std(0).mean()

for co, ten in [(True, "có mẫu âm"),
                (False, "không có âm")]:
    d, r = hoc(co)
    print(f"{ten}: k-NN {d:.2f},"
          f" độ trải của vector {r:.3f}")
```

```text
T=0.1: xác suất 0.992, loss 0.008
T=1.0: xác suất 0.475, loss 0.743
k-NN trên đầu vào thô: 0.41
có mẫu âm: k-NN 1.00, độ trải của vector 0.242
không có âm: k-NN 0.59, độ trải của vector 0.007
```

Trên đầu vào thô, nền mạnh lấn át nên k-NN đoán kém. Mạng học đối chiếu chưa thấy nhãn nào trong lúc học mà k-NN trên vector của nó gần như đúng hết: nó tự hiểu nền là thứ phải bỏ qua, vì hai phiên bản của một ảnh khác nhau đúng ở nền. Bỏ mẫu âm thì các vector co cụm về gần một chỗ, độ trải gần 0. Đó là sụp đổ. Điểm k-NN chưa về mức đoán bừa vì vector mới co lại chứ chưa trùng khít, còn sót chút khác biệt cho k-NN bám vào.

## DINOv2, DINOv3: xương sống đóng băng

**DINOv2** (2023) cho thấy với đủ dữ liệu được chọn lọc kỹ, đặc trưng tự giám sát dùng thẳng được cho nhiều việc mà không cần tinh chỉnh: phân loại, phân đoạn, độ sâu, tìm ảnh giống. Nó huấn luyện một ViT một tỉ tham số rồi chưng cất ra các bản nhỏ.

**DINOv3** (2025) tăng tiếp cỡ dữ liệu và mô hình, và sửa một bệnh lạ: học càng lâu thì đặc trưng của từng patch càng kém đi dù đặc trưng cả ảnh vẫn tốt lên. Cách sửa, gọi là **Gram anchoring**, giữ cho quan hệ giống nhau giữa các patch không trôi.

Cách dùng rất thực tế tới cuối 2026: tải một xương sống như vậy, đóng băng, tính đặc trưng cho ảnh của bạn, gắn một đầu nhỏ. Vài trăm ảnh có nhãn là có thể thử được.

## Dễ nhầm

- Nghĩ "không nhãn" là không có ý người. Cách tăng cường chính là chỗ bạn nói điều gì nên bỏ qua: đổi màu mạnh thì mạng quên màu, hỏng nếu bạn cần phân biệt hoa theo màu.
- Coi loss giảm là đang học tốt. Khi sụp đổ, loss cũng rất đẹp. Hãy theo dõi độ trải của vector và điểm k-NN.
- Dùng lớp chiếu cuối làm đặc trưng. Lấy lớp trước nó.

## Nhớ nhanh

- Tự giám sát: giấu một phần, bắt tìm lại, giữ đặc trưng.
- Đối chiếu cần mẫu âm; DINO dùng thầy là trung bình trượt cộng trừ trung bình và làm nhọn.
- MAE che 75%, chỉ mã hoá phần còn thấy.
- Xương sống đóng băng cộng đầu nhỏ là điểm khởi đầu rẻ và tốt.

## Đọc thêm

- [SimCLR](https://arxiv.org/abs/2002.05709)
- [DINO](https://arxiv.org/abs/2104.14294)
- [Masked Autoencoders](https://arxiv.org/abs/2111.06377)
- [DINOv3](https://arxiv.org/abs/2508.10104)
