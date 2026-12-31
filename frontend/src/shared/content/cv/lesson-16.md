---
title: "Mạng nơ-ron và lan truyền ngược"
---
Bộ phân loại tuyến tính ở bài 15 chỉ kẻ được những mặt phẳng thẳng; nếu bạn chồng mười ma trận tuyến tính liên tiếp `W2 * (W1 * x)` mà không chèn gì vào giữa, phép nhân ma trận sẽ gộp chúng lại thành đúng một ma trận duy nhất `(W2 * W1) * x`. Làm sao để mô hình uốn cong được ranh giới phân lớp và làm sao hàng triệu trọng số biết phải nhích theo hướng nào để giảm lỗi?

## Vì sao cần phi tuyến: XOR, lớp ẩn và ReLU

Xét một bài toán thị giác tối giản chỉ gồm hai vùng sáng `x1` và `x2`: ta muốn mô hình báo `1` khi ảnh có độ tương phản, tức một vùng sáng một vùng tối, và báo `0` khi cả hai vùng cùng tối hoặc cùng sáng. Đó chính là bảng chân trị **XOR** (hoặc loại trừ):

```text
x2
1 |  (0, 1) -> 1       (1, 1) -> 0
  |
0 |  (0, 0) -> 0       (1, 0) -> 1
  +------------------------------- x1
        0                 1
```

Thử đặt một cây thước thẳng lên mặt phẳng trên để tách hai góc mang nhãn `1` khỏi hai góc mang nhãn `0`: không có đường thẳng nào làm được, một mặt phẳng cắt qua hình vuông giỏi lắm chỉ xếp đúng ba trên bốn góc, đạt tối đa 75%. Đại số chứng minh điều này chỉ trong hai dòng: để `(0, 0)` âm thì `b < 0`, và để `(1, 1)` âm thì `w1 + w2 + b < 0`, cộng lại suy ra `w1 + w2 + 2*b < 0`; thế nhưng để `(0, 1)` và `(1, 0)` cùng dương thì `(w2 + b) + (w1 + b) = w1 + w2 + 2*b > 0`, hai vế mâu thuẫn trực tiếp.

Muốn giải XOR, ta đưa vào giữa đầu vào và đầu ra một **lớp ẩn** (hidden layer) kèm hàm kích hoạt phi tuyến `f`:

```text
h = f(W1 * x + b1)
s = W2 * h + b2
```

Hàm kích hoạt phổ biến nhất trong thị giác hiện đại là **ReLU** (Rectified Linear Unit, đơn vị tuyến tính chỉnh lưu): `ReLU(z) = max(0, z)`, giữ nguyên số dương và gạt mọi số âm về không. Dù cực kỳ đơn giản, phép bẻ gãy tại điểm không đủ giúp lớp ẩn gấp không gian đầu vào lại. Chẳng hạn với XOR, đặt một nơ-ron ẩn `h1 = ReLU(x1 + x2 - 1)`: nó bằng `0` ở ba góc đầu và chỉ bật lên `1` tại góc `(1, 1)`. Khi đó tổ hợp tuyến tính ở tầng sau `x1 + x2 - 2 * h1` cho kết quả lần lượt là `0, 1, 1, 0`, tách trọn vẹn cả bốn góc. Nhiều lớp nối tiếp như vậy tạo thành **mạng nơ-ron nhiều lớp** (MLP).

## Hạ gradient và SGD theo lô nhỏ

Khi đã có hàm mất mát `L` phụ thuộc vào tập tham số `theta`, vector **gradient** (đạo hàm riêng theo từng tham số) luôn chỉ hướng làm `L` tăng dốc nhất. Thuật toán **hạ gradient** (gradient descent) bước ngược chiều đó từng bước nhỏ:

```text
theta <- theta - lr * grad(L)
```

Hệ số **tốc độ học** (`lr`, learning rate) quyết định sải chân: quá nhỏ thì mô hình bò mãi không tới đáy, quá lớn thì bước vọt qua đáy làm mất mát nổ tung.

Trên tập dữ liệu hàng trăm nghìn tấm ảnh, nếu mỗi bước cập nhật nhỏ đều phải tính trung bình đạo hàm qua toàn bộ tập học thì máy tính sẽ lãng phí hàng phút chỉ để nhích trọng số một lần, trong khi gradient ước lượng từ vài chục tấm ảnh ngẫu nhiên đã chỉ hướng khá sát. Ngược lại, nếu mỗi lần chỉ lấy lẻ một ảnh thì gradient giật cục mạnh và không tận dụng được phép nhân ma trận song song trên phần cứng. Thực tế luôn dùng phương án dung hoà là **SGD theo lô nhỏ** (mini-batch Stochastic Gradient Descent): xáo trộn tập học, cắt thành từng **lô nhỏ** (batch) gồm `32`, `64` hoặc `256` ảnh, tính mất mát trung bình trên lô đó rồi cập nhật trọng số ngay. Đi hết toàn bộ các lô của tập học một lượt gọi là một **epoch**. Độ nhiễu vừa phải giữa các lô còn giúp mô hình thoát khỏi những hố cực tiểu hẹp và nông.

## Lan truyền ngược trên đồ thị tính toán

Nếu một mạng có mười triệu trọng số, ta không thể nhích thử từng trọng số một để đo độ chênh mất mát vì như thế phải chạy mạng mười triệu lần cho mỗi bước học. Thuật toán **lan truyền ngược** (backpropagation) tính đạo hàm của toàn bộ trọng số chỉ trong một lượt đi ngược nhờ **quy tắc chuỗi** (chain rule) trên đồ thị tính toán.

Mọi biểu thức phức tạp tới đâu cũng là chuỗi các phép toán sơ cấp nối nhau. Tại một nút bất kỳ `z = g(u)`, khi lượt đi ngược truyền về tới nó con số đạo hàm từ phía sau `dL/dz`, nút đó chỉ cần nhân với đạo hàm cục bộ `dz/du` của riêng nó để đẩy tiếp về phía trước: `dL/du = (dL/dz) * (dz/du)`.

Hãy tự tính tay trọn vẹn một nơ-ron đơn có hai đầu vào `x1 = 2`, `x2 = -1`, trọng số `w1 = 0.5`, `w2 = -1.0`, độ lệch `b = -1.0`, kích hoạt ReLU, nhãn đích `y = 3.0` và mất mát bình phương `L = (a - y)^2`:

```text
Lượt đi xuôi:
u1 = w1 * x1 = 0.5 * 2   =  1.0
u2 = w2 * x2 = -1.0 * -1 =  1.0
z  = u1 + u2 + b         =  1.0
a  = ReLU(z)             =  1.0
e  = a - y   = 1.0 - 3.0 = -2.0
L  = e^2                 =  4.0
```

Giờ đi ngược từ phải sang trái qua từng mắt xích:

- Bắt đầu từ cuối: `dL/de = 2 * e = 2 * (-2.0) = -4.0`, và vì `e = a - y` nên `dL/da = -4.0`.
- Qua nút ReLU: vì đầu vào lúc đi xuôi `z = 1.0 > 0`, đạo hàm cục bộ của ReLU bằng `1`, nên `dL/dz = -4.0 * 1 = -4.0`. Nếu `z < 0`, đạo hàm cục bộ bằng `0` sẽ chặn đứng dòng chảy này.
- Nút phép cộng phân phối nguyên vẹn gradient về mọi nhánh: `dL/du1 = -4.0`, `dL/du2 = -4.0` và `dL/db = -4.0`.
- Nút phép nhân đổi chéo hệ số đi kèm: `dL/dw1 = (dL/du1) * x1 = -4.0 * 2 = -8.0`, còn `dL/dw2 = (dL/du2) * x2 = -4.0 * (-1) = +4.0`.

Kiểm lại bằng trực giác: `dw1 = -8.0` âm, nên bước trừ gradient sẽ làm `w1` tăng lên; vì `x1 = +2` dương, tăng `w1` sẽ kéo đầu ra `a` từ `1.0` tiến lên gần đích `3.0`. Bộ máy `autograd` của PyTorch xây đúng đồ thị này và cho kết quả trùng khít từng con số.

```python
import torch

x1, x2, y = 2.0, -1.0, 3.0
w1 = torch.tensor(0.5, requires_grad=True)
w2 = torch.tensor(-1.0, requires_grad=True)
b = torch.tensor(-1.0, requires_grad=True)

z = w1 * x1 + w2 * x2 + b
a = torch.relu(z)
loss = (a - y) ** 2
loss.backward()

dz = 2.0 * (1.0 - y) * 1.0
dw1_tay, dw2_tay, db_tay = dz * x1, dz * x2, dz

print(f"Mất mát L = {loss.item():.1f}")
print(f"Tính tay: dw1={dw1_tay:.1f}, "
      f"dw2={dw2_tay:.1f}, db={db_tay:.1f}")
print(f"Autograd: dw1={w1.grad.item():.1f}, "
      f"dw2={w2.grad.item():.1f}, "
      f"db={b.grad.item():.1f}")
```

```text
Mất mát L = 4.0
Tính tay: dw1=-8.0, dw2=4.0, db=-4.0
Autograd: dw1=-8.0, dw2=4.0, db=-4.0
```

Ba đạo hàm riêng do `loss.backward()` tự động truy ngược khớp hoàn toàn với phép nhân quy tắc chuỗi tính tay trên giấy.

## Gradient biến mất và khởi tạo trọng số

Khi xếp chồng hàng chục lớp, gradient truyền về lớp đầu tiên là tích liên tiếp của nhiều ma trận trọng số và đạo hàm hàm kích hoạt. Nếu các thừa số này nhỏ hơn `1`, tích của chúng co rút theo hàm mũ và sinh ra hiện tượng **gradient biến mất** (vanishing gradient). Ví dụ rõ nhất là hàm `sigmoid(z) = 1 / (1 + exp(-z))` từng dùng phổ biến thời kỳ đầu: đạo hàm của nó lớn nhất chỉ đạt `0.25` ngay tại `z = 0` và tiến sát về `0` ở hai đầu bão hoà. Đi ngược qua mười lớp, `0.25^10` nhỏ hơn một phần triệu; các lớp gần ảnh đầu vào gần như không nhận được tín hiệu sửa lỗi nào trong khi lớp cuối vẫn học bình thường.

ReLU giảm hẳn nạn biến mất này vì ở miền `z > 0`, đạo hàm của nó luôn bằng `1` không suy hao. Đổi lại, ReLU có bẫy riêng gọi là **ReLU chết**: nếu trọng số khởi tạo lệch hoặc một bước `lr` quá đà đẩy tổng `z` của một nơ-ron xuống âm trên mọi bức ảnh huấn luyện, đạo hàm qua nơ-ron đó luôn bằng `0` và nó nằm im vĩnh viễn không bao giờ tỉnh lại.

Điều đó dẫn thẳng tới bài toán **khởi tạo trọng số** (weight initialization). Trước hết, tuyệt đối không được khởi tạo toàn bộ trọng số `W = 0`: khi ấy mọi nơ-ron trong cùng lớp ẩn tính ra cùng một giá trị, nhận cùng một gradient và cập nhật giống hệt nhau mãi mãi; trăm nơ-ron bị khoá đối xứng chẳng khác gì một nơ-ron đơn lẻ. Ta bắt buộc phải khởi tạo ngẫu nhiên để phá đối xứng, nhưng biên độ ngẫu nhiên bao nhiêu là vừa?

Xét một nơ-ron cộng `n_in` đầu vào độc lập có kỳ vọng không: `z = sum w_i * x_i`. Phương sai đầu ra tỉ lệ theo `Var(z) = n_in * Var(w) * Var(x)`. Nếu `n_in = 500` mà bạn rút `w` với phương sai bằng `1`, phương sai tín hiệu nổ gấp `500` lần sau mỗi lớp làm số tràn thành `nan`; ngược lại nếu đặt phương sai quá bé như `0.0001`, tín hiệu tắt lịm về `0` chỉ sau vài lớp. Để giữ phương sai ổn định từ đầu tới cuối mạng, với hàm kích hoạt đối xứng quanh không ta đặt `Var(w) = 1 / n_in` (khởi tạo Xavier); còn với ReLU, vì nửa miền âm bị cắt về không làm hụt một nửa phương sai, ta bù lại bằng `Var(w) = 2 / n_in`, tức rút ngẫu nhiên với độ lệch chuẩn `sqrt(2 / n_in)` (khởi tạo Kaiming, trong PyTorch là `nn.init.kaiming_normal_`).

## Vì sao mạng nối đầy đủ không hợp với ảnh

Tới đây, ta đã có mạng MLP kèm ReLU học tốt bài toán phi tuyến như XOR. Vậy tại sao không duỗi thẳng bức ảnh màu chuẩn cỡ `224 x 224 x 3` thành vector rồi đưa luôn vào mạng nối đầy đủ?

Hãy làm một phép đếm tham số đơn giản. Một tấm ảnh `224 x 224 x 3` chứa `150,528` con số. Chỉ riêng lớp ẩn đầu tiên nếu đặt khiêm tốn `1,000` nơ-ron nối tới mọi pixel đã đòi hỏi `150,528 * 1,000 + 1,000 = 150,529,000` tham số, tức hơn một trăm năm mươi triệu trọng số (ngốn khoảng 600 MB bộ nhớ cho đúng một lớp). Tăng ảnh lên độ phân giải HD hoặc xếp sâu vài chục lớp là bộ nhớ tràn ngay và mô hình học vẹt nhiễu tức khắc.

Tệ hơn cả chuyện tốn tham số là sự lãng phí cấu trúc không gian. Việc duỗi phẳng ảnh thành hàng dọc xoá sạch quan hệ láng giềng 2D giữa pixel trên dưới và trái phải. Nếu một nơ-ron vất vả học được cách nhận ra con mắt mèo ở góc trái trên, mạng nối đầy đủ buộc các nơ-ron khác phải học lại từ con số không khi chính con mắt đó dịch sang góc phải dưới. Hai nhược điểm đắt đỏ này mở đường trực tiếp cho mạng tích chập CNN ở bài 17: chỉ nối cục bộ từng vùng nhỏ và dùng chung một bộ lọc trượt khắp bức ảnh.

```python
torch.manual_seed(0)

def make_xor_imgs(n_quad):
    ba = torch.tensor([0, 0, 1, 1]).repeat(n_quad)
    bb = torch.tensor([0, 1, 0, 1]).repeat(n_quad)
    n = 4 * n_quad
    imgs = 0.1 * torch.randn(n, 8, 8)
    imgs[:, 1:4, 1:4] += ba[:, None, None].float()
    imgs[:, 4:7, 4:7] += bb[:, None, None].float()
    return imgs.view(n, -1), (ba ^ bb).long()

X_tr, y_tr = make_xor_imgs(64)
X_te, y_te = make_xor_imgs(64)

def train_eval(net):
    opt = torch.optim.SGD(net.parameters(), lr=0.1)
    loss_fn = torch.nn.CrossEntropyLoss()
    n = len(X_tr)
    for _ in range(80):
        perm = torch.randperm(n)
        for i in range(0, n, 32):
            idx = perm[i:i + 32]
            opt.zero_grad()
            xb, yb = X_tr[idx], y_tr[idx]
            loss = loss_fn(net(xb), yb)
            loss.backward()
            opt.step()
    with torch.no_grad():
        out = net(X_te)
        te_loss = loss_fn(out, y_te).item()
        ok = (out.argmax(1) == y_te).float()
    return te_loss, ok.mean().item()

l_lin, a_lin = train_eval(torch.nn.Linear(64, 2))
mlp = torch.nn.Sequential(
    torch.nn.Linear(64, 16),
    torch.nn.ReLU(),
    torch.nn.Linear(16, 2),
)
l_mlp, a_mlp = train_eval(mlp)
p_fc = (224 * 224 * 3) * 1000 + 1000

print(f"Tuyến tính test: loss={l_lin:.3f}, "
      f"đúng={a_lin:.3f}")
print(f"MLP+ReLU test  : loss={l_mlp:.3f}, "
      f"đúng={a_mlp:.3f}")
print(f"1 lớp FC 224x224x3: {p_fc:,} tham số")
```

```text
Tuyến tính test: loss=0.712, đúng=0.496
MLP+ReLU test  : loss=0.007, đúng=1.000
1 lớp FC 224x224x3: 150,529,000 tham số
```

Trên bài toán ảnh XOR gồm hai ô sáng tối độc lập, bộ phân loại tuyến tính bị kẹt ở mức mất mát quanh `ln(2)` và không bao giờ vượt qua ngưỡng trần ba phần tư số góc, trong khi mạng hai lớp có ReLU huấn luyện bằng SGD theo lô `32` mẫu hạ mất mát xuống sát không và phân loại đúng gần như tuyệt đối trên tập kiểm tra mới.

## Dễ nhầm

- Xếp nhiều lớp `nn.Linear` nối tiếp mà quên đặt hàm phi tuyến ở giữa: toán học gộp tất cả các ma trận đó về một phép biến đổi tuyến tính duy nhất, không tăng thêm chút sức biểu diễn nào.
- Khởi tạo toàn bộ ma trận trọng số bằng `0` cho gọn: mọi nơ-ron trong cùng lớp ẩn sẽ cập nhật hệt nhau vì tính đối xứng, biến cả lớp rộng thành một nơ-ron duy nhất (riêng vector độ lệch `b` thì đặt bằng `0` được).
- Quên gọi `opt.zero_grad()` trước `loss.backward()` trong vòng lặp PyTorch: PyTorch mặc định cộng dồn gradient mới vào gradient cũ của lô trước, làm hướng cập nhật sai lệch.
- Tưởng đạo hàm của ReLU luôn bằng `1`: ở nửa âm `z < 0`, đạo hàm của nó bằng `0`, nên tốc độ học quá lớn có thể làm nhiều nơ-ron rơi vào trạng thái chết hẳn.

## Nhớ nhanh

- Hàm kích hoạt phi tuyến như ReLU giúp mạng nhiều lớp bẻ cong không gian để giải những ranh giới không tách tuyến tính được như XOR.
- SGD theo lô nhỏ ước lượng gradient trên vài chục tới vài trăm mẫu mỗi bước, cân bằng giữa tốc độ tính toán song song và độ ổn định cập nhật.
- Lan truyền ngược chỉ là quy tắc chuỗi nhân đạo hàm cục bộ với đạo hàm từ phía sau truyền về trên đồ thị tính toán.
- Khởi tạo trọng số ngẫu nhiên với phương sai `2 / n_in` cho lớp ReLU giữ biên độ tín hiệu và gradient không bị nổ hay tắt dần qua nhiều lớp.
- Nối đầy đủ từng pixel tốn hàng trăm triệu tham số ngay lớp đầu và đánh mất tính láng giềng không gian 2D của ảnh.

## Đọc thêm

- [Ghi chú CS231n: Mạng nơ-ron và lan truyền ngược](https://cs231n.github.io)
- [Tài liệu PyTorch](https://docs.pytorch.org)
- [Foundations of Computer Vision (Torralba, Isola, Freeman)](https://visionbook.mit.edu)
