---
title: "Transformer và ViT"
---
Trong ảnh một người đang nhìn vào điện thoại, muốn hiểu ánh mắt thì phải nối mặt ở góc trên với bàn tay ở góc dưới. CNN phải chồng nhiều lớp thì vùng nhìn mới đủ rộng để nối hai chỗ đó. **Attention** cho phép mọi vị trí hỏi mọi vị trí khác ngay trong một lớp.

## Attention bằng một ví dụ tính tay

Đầu vào là một dãy **token**, mỗi token là một vector. Từ mỗi token, mạng tính ra ba vector bằng ba ma trận học được:

- **Q** (query): tôi đang tìm gì.
- **K** (key): tôi có gì để người khác tìm.
- **V** (value): nếu được chọn, tôi đưa ra thông tin này.

Token nào có K hợp với Q của tôi thì tôi lấy nhiều V của nó. Độ hợp là tích vô hướng, softmax biến các độ hợp thành phần trăm:

```text
Attention(Q, K, V) = softmax(Q * K^T / sqrt(d)) * V
```

Lấy một token có `q = [1, 0, 1, 0]`, `d = 4`, và ba token để hỏi:

```text
k1 = [1, 0, 1, 0]   q.k1 = 2   chia 2 -> 1.0
k2 = [1, 0, 0, 0]   q.k2 = 1   chia 2 -> 0.5
k3 = [0, 1, 0, 1]   q.k3 = 0   chia 2 -> 0.0

exp: 2.718, 1.649, 1.000   tổng 5.367
trọng số: 0.506, 0.307, 0.186
đầu ra = 0.506*v1 + 0.307*v2 + 0.186*v3
```

Vì sao chia `sqrt(d)`? Tích vô hướng là tổng của `d` số, nên `d` càng lớn thì nó càng dao động mạnh. Điểm số quá lớn làm softmax dồn hết vào một token và gradient gần như bằng 0. Chia căn `d` giữ điểm số ở tầm vừa phải.

## Một khối Transformer

**Multi-head**: thay vì một lần attention với vector dài 768, chia thành 12 đầu, mỗi đầu 64 số, chạy song song rồi ghép lại. Mỗi đầu có thể tìm một kiểu quan hệ khác nhau, đầu này theo màu, đầu kia theo vị trí.

Một khối gồm hai phần, mỗi phần đều có đường tắt như ResNet:

```text
x = x + Attention(LayerNorm(x))   # token trao đổi
x = x + MLP(LayerNorm(x))         # từng token nghĩ
```

Attention trộn thông tin **giữa** các token. MLP xử lý **từng** token riêng. Chồng khối này nhiều lần là có Transformer, kiến trúc ra đời năm 2017 cho dịch máy.

## ViT: cắt ảnh thành từ

Nếu coi mỗi pixel là một token thì ảnh `224 x 224` có 50,176 token, và bảng attention có hơn hai tỉ rưỡi ô. Không chạy nổi. **ViT** (2020) cắt ảnh thành các mảnh vuông (**patch**) `16 x 16`:

```text
224 / 16 = 14   ->  14 * 14 = 196 token
mỗi patch: 16 * 16 * 3 = 768 số
           -> nhân một ma trận -> vector D chiều
```

Bước nhân ma trận trên từng patch chính là một lớp tích chập với bộ lọc 16 và bước 16. Trong code người ta viết đúng như vậy.

Còn hai thứ phải thêm:

- **Vector vị trí.** Attention không biết thứ tự: xáo các token thì đầu ra chỉ xáo theo. Vì thế phải cộng vào mỗi token một vector học được, nói nó nằm ở đâu.
- **Token lớp** (class token). Một token thêm vào đầu dãy, không gắn với patch nào. Qua các khối, nó hỏi các patch khác và gom thông tin. Cuối cùng chỉ lấy nó đưa vào lớp phân loại. Nhiều mô hình mới bỏ token này và lấy trung bình các patch.

## ViT so với CNN

CNN được cài sẵn hai niềm tin: hàng xóm quan trọng, và mẫu ở đâu cũng như nhau. ViT gần như không có. Nó phải tự học rằng patch kề nhau thì liên quan. Ít định kiến sẵn nghĩa là:

- Ít dữ liệu thì ViT thua, vì nó phải tốn dữ liệu để học lại điều CNN được cho không.
- Rất nhiều dữ liệu thì ViT đuổi kịp và vượt, vì không bị niềm tin cài sẵn bó buộc. Bài báo gốc cho thấy điều này: khi tiền huấn luyện trên lượng dữ liệu lớn rồi chuyển giao, nó đạt kết quả rất tốt so với CNN hàng đầu mà tốn ít máy hơn để huấn luyện.

Trong thực tế bạn ít khi huấn luyện ViT từ đầu. Bạn lấy bản tiền huấn luyện như DINOv2, CLIP rồi làm theo bài 20.

## Chi phí bình phương và Swin

Mỗi token nhìn mọi token, nên với `N` token thì bảng attention có `N * N` ô:

```text
ảnh 224, patch 16:  196 token ->     38,416 ô
ảnh 448, patch 16:  784 token ->    614,656 ô
cạnh gấp 2 -> token gấp 4 -> bảng gấp 16
```

Với phân loại ở 224 thì ổn. Với phát hiện và phân đoạn cần ảnh lớn thì rất đắt.

**Swin** (2021) giới hạn attention trong các cửa sổ nhỏ không chồng nhau, ví dụ `7 x 7` patch. Số cửa sổ tăng theo diện tích, còn chi phí mỗi cửa sổ cố định, nên tổng chi phí tăng tuyến tính theo cỡ ảnh. Để thông tin không kẹt trong cửa sổ, lớp kế tiếp **dịch** lưới cửa sổ đi nửa ô, các token ở mép giờ nằm chung cửa sổ với hàng xóm. Swin còn gộp patch dần để tạo nhiều mức phân giải như CNN, nhờ vậy cắm được vào các bộ phát hiện dùng FPN.

Để ý là Swin đã mang trở lại cục bộ và phân tầng, tức hai niềm tin của CNN. Hai dòng kiến trúc tiến lại gần nhau: ConvNeXt ở bài 18 đi từ phía kia.

## Code: từ ảnh tới attention

```python
import torch
import torch.nn as nn

torch.manual_seed(0)
q = torch.tensor([1., 0., 1., 0.])
K = torch.tensor([[1., 0., 1., 0.],
                  [1., 0., 0., 0.],
                  [0., 1., 0., 1.]])
w = torch.softmax(K @ q / 4 ** 0.5, 0)
print("trọng số tính tay:",
      [round(v, 3) for v in w.tolist()])

anh = torch.randn(2, 3, 224, 224)
D = 192
cat = nn.Conv2d(3, D, 16, stride=16)
tok = cat(anh).flatten(2).transpose(1, 2)
print("sau khi cắt patch:", tuple(tok.shape))

cls = torch.zeros(2, 1, D)
tok = torch.cat([cls, tok], 1)
vitri = torch.randn(1, 197, D) * 0.02
z = tok + vitri
print("thêm class token :", tuple(z.shape))

att = nn.MultiheadAttention(D, 3, batch_first=True)
ra, bang = att(z, z, z)
print("đầu ra attention :", tuple(ra.shape))
print("bảng trọng số    :", tuple(bang.shape))
print("tổng một hàng    :",
      round(bang[0, 0].sum().item(), 3))

# không có vị trí: xáo token thì đầu ra chỉ xáo theo
p = torch.randperm(197)
a = att(tok, tok, tok)[0][:, p]
t = tok[:, p]
b = att(t, t, t)[0]
print("lệch khi xáo, không vị trí:",
      f"{(a - b).abs().max().item():.1e}")
```

```text
trọng số tính tay: [0.506, 0.307, 0.186]
sau khi cắt patch: (2, 196, 192)
thêm class token : (2, 197, 192)
đầu ra attention : (2, 197, 192)
bảng trọng số    : (2, 197, 197)
tổng một hàng    : 1.0
lệch khi xáo, không vị trí: 4.8e-08
```

Các shape đúng như đã tính: 196 patch cộng một token lớp. Dòng cuối gần bằng 0 cho thấy attention thật sự không biết token nào đứng trước; vị trí phải được đưa vào từ ngoài.

## Khi nào chọn cái nào

- Ít dữ liệu, máy yếu, cần chạy nhanh: CNN tiền huấn luyện.
- Muốn dùng mô hình nền hoặc nối với chữ: ViT, vì hầu hết mô hình nền tới cuối 2026 dựng trên nó.
- Phát hiện, phân đoạn ảnh lớn: Swin, ConvNeXt, hoặc ViT với attention cửa sổ.

## Dễ nhầm

- Coi bảng attention là lời giải thích cho quyết định. Nó cho biết token trộn với ai ở một lớp, không cho biết vì sao mô hình kết luận như vậy.
- Đổi cỡ ảnh mà quên nội suy vector vị trí: số token đổi nên vector vị trí cũ không khớp.
- Nghĩ patch nhỏ hơn luôn tốt. Patch 8 thay cho 16 thì token gấp 4, bảng attention gấp 16.

## Nhớ nhanh

- Attention: so Q với K để ra trọng số, dùng trọng số đó trộn V; chia `sqrt(d)` để softmax khỏi bão hoà.
- ViT: ảnh thành patch, thêm vị trí, qua các khối attention và MLP.
- Ít niềm tin cài sẵn nên cần nhiều dữ liệu hoặc tiền huấn luyện.
- Chi phí tăng bình phương theo số token; Swin dùng cửa sổ để thành tuyến tính.

## Đọc thêm

- [Attention Is All You Need](https://arxiv.org/abs/1706.03762)
- [An Image is Worth 16x16 Words (ViT)](https://arxiv.org/abs/2010.11929)
- [Swin Transformer](https://arxiv.org/abs/2103.14030)
