---
title: "Nhìn vào trong mô hình"
---
Một mô hình phân biệt sói với chó đạt điểm rất cao trên tập test, rồi gọi con chó husky đứng trong tuyết là sói. Có thể nó chưa từng nhìn con vật, chỉ nhìn tuyết. Điểm số không nói cho bạn biết chuyện đó. Phải mở mô hình ra xem.

## Xem trực tiếp: bộ lọc và bản đồ đặc trưng

Cách đơn giản nhất là vẽ **bộ lọc** của lớp đầu tiên thành ảnh nhỏ, vì nó tác động thẳng lên pixel. Mạng học tốt cho ra các bộ lọc mượt: cạnh theo nhiều hướng, đốm màu. Bộ lọc lốm đốm nhiễu gợi ý rằng mạng học chưa đủ lâu hoặc phạt quá nhẹ. Ở các lớp sau, bộ lọc tác động lên kênh trừu tượng nên vẽ ra cũng khó hiểu.

Thay vào đó, đưa một ảnh vào và vẽ **bản đồ đặc trưng** của từng kênh. Kênh nào sáng ở mắt, kênh nào sáng ở viền? Nếu một kênh bằng 0 với mọi ảnh, đó là nơ-ron chết như bài 16, thường do tốc độ học quá cao.

Một cách nữa là chạy cả tập ảnh và lưu lại những ảnh làm một nơ-ron phản ứng mạnh nhất. Cẩn thận khi đặt tên cho nơ-ron: một nơ-ron đơn lẻ không nhất thiết có nghĩa riêng, nhiều khi cả nhóm nơ-ron cùng mã hoá một khái niệm.

## Che từng mảng

**Occlusion** hỏi thẳng: nếu che chỗ này, mô hình còn tự tin không? Trượt một ô xám khắp ảnh, mỗi vị trí ghi lại xác suất của lớp đang xét. Chỗ nào che vào mà xác suất tụt mạnh là chỗ mô hình dựa vào.

Ưu điểm: dùng được với mọi mô hình, kể cả khi chỉ gọi được qua API, và đo đúng điều muốn biết là "bỏ đi thì sao". Nhược điểm: chậm, vì mỗi vị trí là một lần chạy. Và ô xám tự nó là một thứ lạ, mô hình có thể đổi ý vì thấy ô xám chứ không phải vì mất thông tin.

## Hỏi bằng gradient

**Saliency** tính đạo hàm của điểm số lớp `c` theo từng pixel: `|d s_c / d x|`. Pixel nào nhích một chút mà điểm đổi nhiều thì sáng lên. Chỉ cần một lần lan truyền ngược, nhưng bản đồ thường lấm tấm và khó đọc.

**Grad-CAM** (2016) dừng ở lớp tích chập cuối, nơi các kênh đã mang nghĩa mà vẫn còn vị trí. Các bước:

```text
A_k : bản đồ đặc trưng của kênh k ở lớp cuối
1. a_k = trung bình theo vị trí của d s_c / d A_k
         (kênh k quan trọng cỡ nào với lớp c)
2. L = ReLU( tổng theo k của a_k * A_k )
3. phóng L lên cỡ ảnh, vẽ chồng lên ảnh
```

Có `ReLU` vì ta chỉ muốn vùng **ủng hộ** lớp `c`, không muốn vùng kéo nó xuống. Đổi `c` thì bản đồ đổi: trong ảnh vừa có chó vừa có mèo, hỏi "chó" sẽ sáng ở con chó. Kết quả thô, vì lớp cuối chỉ cỡ `7 x 7`, nhưng áp dụng được cho nhiều họ CNN mà không phải huấn luyện lại.

## Lối tắt và thiên về kết cấu

Mô hình chỉ được yêu cầu giảm loss. Nếu có đường dễ, nó sẽ đi. Đó là **học lối tắt** (shortcut learning): nhận bò nhờ cỏ, nhận ảnh bệnh nhân nặng nhờ dấu chữ của máy chụp ở phòng cấp cứu, nhận ngựa nhờ dòng bản quyền của người chụp. Trên tập test cùng nguồn, lối tắt vẫn ăn điểm. Ra ngoài thì hỏng.

Một thiên lệch đã được đo kỹ là **thiên về kết cấu**. Năm 2018, Robert Geirhos và cộng sự tạo ảnh có hình dáng của vật này nhưng bề mặt của vật khác. Người đoán theo hình dáng, còn CNN học trên ImageNet đoán theo bề mặt. Khi họ huấn luyện cùng mạng đó trên ảnh đã bị vẽ lại theo nhiều phong cách, khiến bề mặt không còn đáng tin, mạng chuyển sang dựa vào hình dáng và bền hơn với nhiều kiểu méo ảnh.

Cách bắt lối tắt: chuẩn bị ảnh test cố ý phá mối liên hệ, như bò trên bãi biển, và đo riêng nhóm đó.

## Ví dụ đối kháng

**Ví dụ đối kháng** là ảnh bị cộng một nhiễu rất nhỏ, mắt người gần như không thấy, nhưng làm mô hình đoán sai với độ tự tin cao. **FGSM** (2014) tạo ra nó bằng một bước:

```text
x_moi = x + eps * sign( d loss / d x )
```

Khi huấn luyện, ta đổi trọng số để giảm loss. Ở đây giữ nguyên trọng số và đổi ảnh để **tăng** loss. Vì sao nhiễu nhỏ mà hại lớn? Với một nơ-ron tuyến tính `w . x`, nếu đổi mỗi pixel đi `eps` đúng theo dấu của `w` thì tổng đổi `eps * sum(|w|)`. Từng pixel chỉ nhích một chút, nhưng hàng chục nghìn pixel cùng nhích đúng hướng thì tổng rất lớn.

Phòng thủ phổ biến là **huấn luyện đối kháng**: tạo ví dụ đối kháng ngay trong lúc học và dạy mô hình trả lời đúng trên đó. Nó giúp, đổi lại chậm hơn và thường mất chút độ chính xác trên ảnh sạch.

## Code: bắt quả tang lối tắt

Dữ liệu cố ý có bẫy: lớp 1 là ảnh có hình vuông ở giữa, nhưng khi học, góc trên trái của mọi ảnh lớp 1 cũng có một chấm sáng.

```python
import torch
import torch.nn as nn
import torch.nn.functional as F

torch.manual_seed(0)

def tao(n, bay):
    y = torch.randint(0, 2, (n,))
    x = torch.randn(n, 1, 16, 16) * 0.3
    x[y == 1, :, 6:10, 6:10] += 0.35
    if bay:
        x[y == 1, :, 1:4, 1:4] += 2.0
    return x, y

net = nn.Sequential(
    nn.Conv2d(1, 16, 3, padding=1), nn.ReLU(),
    nn.MaxPool2d(2), nn.Flatten(),
    nn.Linear(16 * 64, 2))
opt = torch.optim.Adam(net.parameters(), 1e-3)
x, y = tao(1000, True)
for _ in range(60):
    loss = F.cross_entropy(net(x), y)
    opt.zero_grad()
    loss.backward()
    opt.step()

def diem(x, y):
    return (net(x).argmax(1) == y).float().mean()

xa, ya = tao(1000, True)
xb, yb = tao(1000, False)
print(f"test có chấm góc   : {diem(xa, ya):.2f}")
print(f"test không có chấm : {diem(xb, yb):.2f}")

m = xa[ya == 1]
goc = net(m).softmax(1)[:, 1].mean()
print("xác suất lớp 1 tụt khi che từng ô 4x4:")
for i in range(0, 16, 4):
    h = []
    for j in range(0, 16, 4):
        c = m.clone()
        c[:, :, i:i + 4, j:j + 4] = 0
        p = net(c).softmax(1)[:, 1].mean()
        h.append(f"{(goc - p).item():5.2f}")
    print(" ".join(h))

xa.requires_grad_(True)
g, = torch.autograd.grad(
    F.cross_entropy(net(xa), ya), xa)
for eps in (0.0, 0.1, 0.3):
    xx = xa + eps * g.sign()
    print(f"FGSM eps={eps}: đúng"
          f" {diem(xx, ya):.2f}")
```

```text
test có chấm góc   : 1.00
test không có chấm : 0.49
xác suất lớp 1 tụt khi che từng ô 4x4:
 0.87 -0.00 -0.00 -0.00
-0.00  0.00  0.01 -0.00
-0.00  0.01  0.01 -0.01
-0.00 -0.00 -0.00 -0.01
FGSM eps=0.0: đúng 1.00
FGSM eps=0.1: đúng 1.00
FGSM eps=0.3: đúng 0.16
```

Mất cái chấm ở góc, mô hình rơi về mức đoán bừa: nó chưa hề học hình vuông. Bản đồ che chỉ đích danh ô trên trái, còn các ô giữa, nơi có vật thật, gần như không ảnh hưởng. Nếu chỉ nhìn điểm test cùng nguồn thì bạn không bao giờ biết. Hai dòng FGSM cuối cho thấy nhiễu đủ lớn mới lật được mô hình bé này, và khi lật thì nó sai gần hết, tệ hơn cả đoán bừa. Với ảnh lớn hàng chục nghìn pixel, nhiễu cần thiết nhỏ hơn nhiều.

## Giới hạn của bản đồ giải thích

Bản đồ cho biết mô hình nhìn **ở đâu**, không cho biết nó thấy **gì** ở đó. Sáng ở mặt con chó có thể vì mắt, vì lông, hay vì vòng cổ. Bản đồ đẹp cũng không chứng minh mô hình đúng. Và con người rất dễ tin vào bản đồ hợp ý mình. Hãy dùng nó để đặt giả thuyết, rồi kiểm bằng thí nghiệm: che chỗ đó, đổi nền, dựng tập test phá mối liên hệ.

## Dễ nhầm

- Chỉ xem bản đồ của những ảnh đoán đúng. Ảnh đoán sai mới cho biết nhiều.
- Nghĩ ví dụ đối kháng là lỗi của một mô hình tệ. Mô hình điểm rất cao cũng dính, và ví dụ tạo từ mạng này nhiều khi lừa được mạng khác.
- Tính saliency trên xác suất sau softmax khi mô hình đã gần 100%: gradient gần 0. Hãy dùng điểm số trước softmax.

## Nhớ nhanh

- Occlusion: che rồi đo. Saliency: đạo hàm theo pixel. Grad-CAM: kênh ở lớp cuối nhân với độ quan trọng.
- Điểm test cao không loại trừ được lối tắt; phải có tập test phá mối liên hệ.
- CNN học trên ImageNet thiên về bề mặt hơn hình dáng.
- FGSM đổi ảnh theo dấu của gradient để tăng loss.

## Đọc thêm

- [Grad-CAM](https://arxiv.org/abs/1610.02391)
- [Explaining and Harnessing Adversarial Examples](https://arxiv.org/abs/1412.6572)
- [CNN thiên về kết cấu](https://arxiv.org/abs/1811.12231)
- [Ghi chú CS231n, có phần nhìn vào CNN](https://cs231n.github.io)
