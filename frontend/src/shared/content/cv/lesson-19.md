---
title: "Huấn luyện cho ra kết quả"
---
Bạn chép đúng kiến trúc, chạy một đêm, sáng ra mô hình đoán mọi ảnh là "chó". Hầu hết thời gian làm thị giác máy tính rơi vào lúc này. May là các lỗi có dấu hiệu khá rõ nếu bạn biết nhìn vào đâu.

## Trước khi huấn luyện thật

Làm bốn việc rẻ tiền theo thứ tự:

1. **Nhìn dữ liệu.** In ra vài chục ảnh kèm nhãn, sau khi đã qua mọi bước tiền xử lý. Nhiều lỗi lộ ra ngay: nhãn lệch một hàng, kênh màu đảo, ảnh đen thui vì chia 255 hai lần.
2. **Kiểm loss lúc chưa học.** Với `K` lớp cân bằng, mô hình đoán đều nên loss phải gần `ln(K)`. Mười lớp là khoảng `2.30`. Nếu ra 15 thì khởi tạo hoặc đầu vào có vấn đề.
3. **Học thuộc một batch nhỏ.** Lấy 16 ảnh, tắt tăng cường, học đi học lại. Loss phải về gần 0. Nếu 16 ảnh mà không thuộc nổi thì code sai, đừng chạy cả tập.
4. **Có mốc so sánh.** Luôn đoán lớp đông nhất được bao nhiêu điểm? Bộ phân loại tuyến tính được bao nhiêu? Không có mốc thì không biết 80% là giỏi hay dở.

## Đọc đường cong loss

Vẽ loss của train và val trên cùng một hình.

**Underfit**: cả hai đều cao. Mô hình quá nhỏ, học chưa đủ lâu, tốc độ học sai, hoặc phạt quá tay. **Overfit**: train tiếp tục giảm còn val dừng rồi tăng lên. Mô hình bắt đầu thuộc từng ảnh. Cách chữa theo thứ tự ưu tiên: thêm dữ liệu, tăng cường dữ liệu, dùng mô hình tiền huấn luyện (bài 20), rồi mới tới các kiểu phạt.

**Early stopping**: lưu bản có điểm val tốt nhất và dừng khi val không khá lên sau một số vòng.

| Triệu chứng | Nghi ngờ | Thử |
|---|---|---|
| Loss thành `nan` | lr quá lớn, chia 0 | giảm lr 10 lần, cắt gradient |
| Loss đứng yên từ đầu | lr quá nhỏ, nhãn sai | thử batch nhỏ, tăng lr |
| Loss rung mạnh | lr lớn, batch bé | giảm lr, tăng batch |
| Train tốt, val tệ | overfit, chia tập sai | tăng cường, kiểm rò rỉ |
| Val tốt hơn train | dropout, tăng cường | thường là bình thường |
| Val tốt, chạy thật tệ | dữ liệu khác nhau | xem bài 45, 46 |

## Tốc độ học và lịch của nó

Nếu chỉ được chỉnh một siêu tham số, hãy chỉnh **tốc độ học** (lr). Cách tìm: thử các mức cách nhau 3 tới 10 lần như `1e-4, 3e-4, 1e-3, 3e-3`, mỗi mức chạy ngắn, chọn mức lớn nhất mà loss vẫn giảm êm.

Đầu buổi nên bước dài để đi nhanh, cuối buổi nên bước ngắn để vào đúng đáy. **Lịch cosine** hạ lr theo nửa hình sóng, không cần chọn mốc:

```text
lr(t) = 0.5 * lr_max * (1 + cos(pi * t / T))
t = 0      -> lr_max
t = T / 2  -> 0.5 * lr_max
t = T      -> 0
```

**Warmup** là vài trăm tới vài nghìn bước đầu tăng lr từ gần 0 lên `lr_max`. Lúc mới bắt đầu, gradient còn hỗn loạn, bước dài dễ đẩy mô hình vào chỗ xấu. Transformer gần như luôn cần warmup.

## Bộ tối ưu

**SGD với momentum** cộng dồn gradient cũ vào một vận tốc `v`, giống viên bi lăn: chỗ gradient đổi hướng liên tục thì triệt tiêu, chỗ cùng hướng thì tăng tốc.

```text
v = 0.9 * v + g
w = w - lr * v
```

**Adam** năm 2014 thêm một trung bình trượt của bình phương gradient, rồi chia cho căn của nó. Tham số nào hay có gradient lớn thì bước nhỏ lại, tham số nào ít được cập nhật thì bước to ra. Vì vậy nó ít kén lr hơn.

**AdamW** sửa một chỗ tinh tế. **Weight decay** là mỗi bước kéo trọng số về 0 một chút để mô hình khỏi phức tạp quá mức. Với SGD, cộng phạt L2 vào loss cho ra đúng việc đó. Với Adam thì không, vì phần phạt cũng bị chia theo bình phương gradient. AdamW tách riêng việc co trọng số khỏi bước Adam. Khởi đầu hợp lý tới cuối 2026: AdamW cho Transformer và khi tinh chỉnh, SGD momentum hoặc AdamW cho CNN.

## Các kiểu phạt

- **Dropout**: lúc học, tắt ngẫu nhiên một phần nơ-ron để không nơ-ron nào ỷ vào một nơ-ron khác. Lúc chạy thật thì bật hết.
- **Label smoothing**: thay đáp án `[0, 1, 0]` bằng ví dụ `[0.033, 0.933, 0.033]`. Mô hình thôi cố đẩy điểm số lên vô cùng, bớt tự tin quá đáng.

## Tăng cường dữ liệu

Biến một ảnh thành nhiều phiên bản mà nhãn vẫn đúng: lật ngang, cắt ngẫu nhiên, xoay nhẹ, đổi sáng và màu, làm mờ. Đây là cách rẻ nhất để dạy mạng những bất biến mà tích chập không có sẵn.

Câu hỏi phải tự trả lời trước mỗi phép: **nhãn còn đúng không?** Lật ngang con mèo vẫn là mèo. Lật ngang chữ "b" thành "d", biển rẽ trái thành rẽ phải, ảnh X-quang có tim bên trái thành bên phải. Với phát hiện và phân đoạn, biến ảnh thì phải biến cả hộp và mặt nạ theo.

Ba kỹ thuật nên biết:

- **mixup** trộn hai ảnh và trộn luôn hai nhãn: `x = m * xa + (1 - m) * xb`, `y = m * ya + (1 - m) * yb`. Tác giả báo cáo nó còn làm mạng bớt học thuộc nhãn sai.
- **CutMix** cắt một ô của ảnh này dán vào ảnh kia, nhãn trộn theo diện tích. So với việc che ô đen, nó không phí pixel nào.
- **RandAugment** chọn ngẫu nhiên `N` phép trong một danh sách với độ mạnh `M`. Chỉ còn hai con số phải dò, nhờ thế bỏ được bước tìm kiếm chính sách riêng rất tốn máy.

Chỉ tăng cường trên train. Val và test giữ nguyên, nếu không bạn đang chấm một đề khác.

## Khi các lớp lệch nhau

Một nghìn ảnh bình thường, mười ảnh lỗi: mô hình đoán "bình thường" cho tất cả vẫn đúng 99%. Cách xử lý: lấy mẫu lớp hiếm nhiều hơn, tăng trọng số loss của lớp hiếm, hoặc dùng focal loss ở bài 24. Và quan trọng hơn cả là đổi thước đo sang precision, recall như bài 23, để thấy được vấn đề.

## Tự nhìn thấy overfit

Đề bài chỉ phụ thuộc 2 trong 20 con số đầu vào, 30% nhãn train bị đổi bậy, và mạng dư sức học thuộc 200 mẫu. Ta so ba cách: để nguyên, phạt trọng số thật mạnh, và gom thêm dữ liệu cũng bẩn y như vậy.

```python
import torch
import torch.nn as nn
import torch.nn.functional as F

torch.manual_seed(1)

def tao(n, sai=0.0):
    x = torch.randn(n, 20)
    y = (x[:, 0] + x[:, 1] > 0).long()
    lat = torch.rand(n) < sai
    return x, torch.where(lat, 1 - y, y)

xva, yva = tao(2000)

def chay(ten, n, wd):
    xtr, ytr = tao(n, 0.3)
    torch.manual_seed(0)
    net = nn.Sequential(
        nn.Linear(20, 256), nn.ReLU(),
        nn.Linear(256, 2))
    opt = torch.optim.AdamW(
        net.parameters(), lr=3e-3, weight_decay=wd)
    tot = 0.0
    for _ in range(300):
        loss = F.cross_entropy(net(xtr), ytr)
        opt.zero_grad()
        loss.backward()
        opt.step()
        with torch.no_grad():
            va = (net(xva).argmax(1) == yva)
            tot = max(tot, va.float().mean().item())
    with torch.no_grad():
        tr = (net(xtr).argmax(1) == ytr)
        tr = tr.float().mean().item()
    cuoi = va.float().mean().item()
    print(ten)
    print(f"   train {tr:.2f}, val cuối"
          f" {cuoi:.2f}, val đỉnh {tot:.2f}")

chay("200 mẫu", 200, 0.0)
chay("200 mẫu, phạt mạnh", 200, 30.0)
chay("5000 mẫu", 5000, 0.0)
```

```text
200 mẫu
   train 1.00, val cuối 0.64, val đỉnh 0.73
200 mẫu, phạt mạnh
   train 0.77, val cuối 0.74, val đỉnh 0.74
5000 mẫu
   train 1.00, val cuối 0.68, val đỉnh 0.93
```

Để nguyên thì mô hình thuộc hết 200 mẫu, kể cả những nhãn sai, và điểm val cuối thấp hơn hẳn lúc đỉnh: đó là overfit, và dừng sớm lấy lại được phần đã mất. Phạt trọng số không cho nó thuộc hết nên điểm cuối giữ sát đỉnh. Thêm dữ liệu đưa đỉnh lên cao nhất dù nhãn vẫn bẩn y như cũ, nhưng nếu học quá lâu thì nó cũng thuộc luôn 5000 mẫu và tụt xuống. Dữ liệu nâng trần, còn phạt và dừng sớm giúp bạn chạm tới trần đó.

## Dễ nhầm

- Chỉnh nhiều thứ một lúc. Đổi một thứ mỗi lần, ghi lại, và giữ seed cố định khi so.
- Dò siêu tham số trên tập test. Mọi lựa chọn đều phải dựa vào val.
- Thêm phạt khi mô hình đang underfit. Phạt chỉ giúp khi train tốt mà val kém.
- Lật hay xoay ảnh khi hướng mang nghĩa.

## Nhớ nhanh

- Nhìn dữ liệu, kiểm loss ban đầu `ln(K)`, học thuộc một batch nhỏ, rồi mới chạy lớn.
- Hai đường cong train và val nói cho bạn biết nên làm mô hình mạnh hơn hay kìm nó lại.
- lr quan trọng nhất; warmup rồi cosine là lịch mặc định tốt.
- Tăng cường dữ liệu hợp lý thường đáng giá hơn đổi kiến trúc.

## Đọc thêm

- [Adam](https://arxiv.org/abs/1412.6980)
- [AdamW: tách weight decay](https://arxiv.org/abs/1711.05101)
- [mixup](https://arxiv.org/abs/1710.09412)
- [RandAugment](https://arxiv.org/abs/1909.13719)
