---
title: "Đám mây điểm và vật thể 3D"
---
LiDAR trên nóc xe không trả về ảnh. Nó trả về một danh sách: "có thứ gì đó ở (12.3, -2.1, 0.4) mét", lặp lại hàng trăm nghìn lần mỗi giây. Danh sách ấy không có hàng, không có cột, không có hàng xóm. Mọi thứ đã học về tích chập trên lưới đều chưa dùng được.

## Lấy điểm 3D từ đâu

- **LiDAR**: bắn tia laser, đo thời gian dội về. Chính xác cỡ xentimét ở xa hàng chục mét, chạy được ban đêm. Đắt, thưa, kém khi mưa to và với bề mặt gương.
- **Camera độ sâu**: ánh sáng cấu trúc hoặc ToF (bài 12). Dày đặc, rẻ, chỉ vài mét, ngoài nắng thì kém.
- **Từ ảnh**: stereo, SfM, hoặc độ sâu đoán ở bài 41, đưa ra 3D bằng `X = (u - cx) * Z / fx`, `Y = (v - cy) * Z / fy`.

## Bốn cách biểu diễn

| Kiểu | Được | Mất |
|---|---|---|
| Đám mây điểm | nguyên bản, gọn | không có lưới, không có mặt |
| Voxel (ô lập phương) | dùng được tích chập 3D | tốn bộ nhớ, chủ yếu là ô trống |
| Lưới tam giác (mesh) | có bề mặt, vẽ đẹp | khó cho mạng học |
| Nhìn từ trên (BEV) | thành ảnh 2D, vật không che nhau | mất chi tiết theo chiều cao |

Voxel tăng theo luỹ thừa ba: cạnh gấp đôi độ mịn thì số ô gấp 8. Vì phần lớn trống, người ta dùng **tích chập thưa**, chỉ tính ở ô có điểm. Với xe, BEV rất hợp vì xe không chồng lên nhau theo chiều đứng.

Điểm **thưa dần theo khoảng cách**. Các tia toả ra theo góc cố định nên xa gấp đôi thì mật độ trên một bề mặt còn một phần tư. Một người ở 10 mét có hàng trăm điểm, ở 60 mét chỉ còn vài điểm.

## PointNet: học thẳng trên danh sách

Danh sách điểm có một rắc rối: xáo thứ tự thì vẫn là vật đó, nhưng một mạng nối đầy đủ sẽ cho kết quả khác. **PointNet** (2016) dùng một ý rất gọn:

```text
mỗi điểm -> cùng một MLP nhỏ -> vector 1024 số
lấy max theo từng chiều trên mọi điểm
-> một vector cho cả vật -> phân loại
```

`max` không quan tâm thứ tự, nên cả mạng cũng không. Trực giác: mỗi chiều trong 1024 chiều học một câu hỏi như "có điểm nào ở góc trên bên trái không?", và max trả lời có hay không. Hệ quả thú vị: chỉ một số ít điểm thắng ở phép max quyết định kết quả, nên rơi mất nhiều điểm vẫn nhận ra được.

Muốn phân đoạn từng điểm thì ghép vector chung đó trở lại vào vector của từng điểm. Điểm yếu của bản đầu là không nhìn vùng lân cận; bản sau gom điểm theo cụm rồi áp dụng PointNet nhiều tầng, giống CNN có vùng nhìn lớn dần.

## Tìm mặt đất bằng RANSAC

Trước khi tìm vật, bỏ mặt đất đi thì các vật tự tách nhau. Mặt đất là mặt phẳng lớn nhất, nên dùng RANSAC của bài 10 với 3 điểm mỗi lần:

```text
v1 = p2 - p1, v2 = p3 - p1
n  = v1 x v2, chia cho độ dài     (pháp tuyến)
khoảng cách điểm p tới mặt = |n . (p - p1)|
```

Bỏ mặt đất rồi, gom các điểm gần nhau thành cụm là đã có bộ phát hiện vật thô mà không cần học gì.

```python
import numpy as np
import torch
import torch.nn as nn

rng = np.random.default_rng(0)
xy = rng.uniform(-10, 10, (3000, 2))
z = 0.05 * xy[:, 0] - 1.5 + rng.normal(0, .02, 3000)
dat = np.c_[xy, z]                    # đường dốc 5%
def hop(x, y, n):
    p = rng.uniform(-1, 1, (n, 3))
    return p * [1.0, 0.8, 0.7] + [x, y, 0]
cay = rng.uniform(-10, 10, (400, 3)) + [0, 0, 11]
P = np.r_[dat, hop(4, 3, 500),
          hop(-5, -4, 300), cay]

def mat_phang(P, vong=200, nguong=0.08):
    tot = np.zeros(len(P), bool)
    for _ in range(vong):
        a, b, c = P[rng.choice(len(P), 3, False)]
        n = np.cross(b - a, c - a)
        L = np.linalg.norm(n)
        if L < 1e-6:
            continue
        ok = np.abs((P - a) @ (n / L)) < nguong
        if ok.sum() > tot.sum():
            tot = ok
    c = P[tot].mean(0)      # khớp lại trên nội lai
    n = np.linalg.svd(P[tot] - c)[2][2]
    return n * np.sign(n[2]), tot

# lấy bớt điểm cho nhẹ
n, dung = mat_phang(rng.permutation(P)[:1500])
print("độ dốc RANSAC:", round(-n[0] / n[2], 3))
A = np.c_[P[:, :2], np.ones(len(P))]
w = np.linalg.lstsq(A, P[:, 2], rcond=None)[0]
print("khớp thẳng mọi điểm: dốc", w[0].round(3),
      "cao", w[2].round(2), "(thật -1.5)")

torch.manual_seed(0)
X = torch.tensor(hop(0, 0, 200)).float()
p = torch.randperm(200)
mlp = nn.Sequential(nn.Linear(3, 64), nn.ReLU(),
                    nn.Linear(64, 128))
duoi = nn.Linear(600, 128)
def lech(f):
    d = (f(X) - f(X[p])).abs().max().item()
    return f"{d:.4f}"
print("xáo điểm, nối thẳng thành vector đổi:",
      lech(lambda x: duoi(x.flatten())))
print("xáo điểm, MLP chung + max đổi:",
      lech(lambda x: mlp(x).max(0).values))
i = mlp(X).max(0).indices.unique()
print(f"max chỉ dùng {len(i)} trên 200 điểm")
```

```text
độ dốc RANSAC: 0.05
khớp thẳng mọi điểm: dốc 0.028 cao -0.04 (thật -1.5)
xáo điểm, nối thẳng thành vector đổi: 0.9963
xáo điểm, MLP chung + max đổi: 0.0000
max chỉ dùng 33 trên 200 điểm
```

RANSAC tìm ra đúng độ dốc 5% dù có xe và tán cây. Khớp thẳng mọi điểm thì bị tán cây kéo mặt đất lên lưng chừng trời. Phần PointNet: vector sau max không đổi một chút nào khi xáo điểm, và chỉ vài chục điểm thật sự góp mặt trong đó.

## ICP: ghép hai đám mây

Quét cùng một căn phòng từ hai chỗ, làm sao ghép lại? **ICP** (Iterative Closest Point) lặp:

1. Với mỗi điểm bên này, lấy điểm **gần nhất** bên kia làm bạn cặp.
2. Tìm phép xoay và dịch tốt nhất cho các cặp đó, có công thức sẵn bằng SVD.
3. Áp dụng, rồi quay lại bước 1, tới khi không đổi nữa.

Bước 1 sai lúc đầu, nhưng mỗi vòng lại đúng hơn. ICP chỉ tìm được lời giải **gần chỗ xuất phát**: lệch 90 độ thì nó kẹt. Vì vậy cần khởi đầu tốt, từ cảm biến quán tính hoặc từ khớp đặc trưng. Hành lang dài trơn cũng làm nó trượt, vì trượt dọc theo tường không làm khoảng cách đổi. Đó là bài toán khe hở của bài 14 trong 3D.

## Hộp 3D

Phát hiện 3D trả về bảy con số: tâm `x, y, z`, cỡ `dài, rộng, cao`, và **góc xoay** quanh trục đứng. Xe đứng trên mặt đất nên chỉ cần một góc.

Góc gây phiền vì nó vòng tròn: 359 độ và 1 độ chỉ cách nhau 2 độ, nhưng hồi quy thẳng thì tưởng sai 358. Cách thường dùng là đoán `sin` và `cos` của góc. IoU của hộp xoay cũng phải tính bằng giao của hai đa giác. Trong nhiều bài đánh giá, người ta thay IoU bằng khoảng cách tâm trên mặt đất, vì với vật nhỏ và ở xa thì IoU quá khắt khe.

Với LiDAR, cách phổ biến là chia mặt đất thành ô, mỗi ô dùng một PointNet nhỏ để gom điểm trong ô thành vector, xếp lại thành ảnh BEV, rồi chạy một bộ phát hiện 2D quen thuộc như ở bài 24 và 25.

## Dễ nhầm

- Lẫn hệ trục. Camera có `z` ra trước, LiDAR thường có `x` ra trước và `z` lên trên. Luôn vẽ thử vài điểm.
- Lẫn đơn vị mét với milimét. Nhiều camera độ sâu trả về số nguyên milimét, và 0 nghĩa là "không đo được", không phải "sát ống kính".
- Tăng số vòng ICP khi nó kẹt. Phải sửa điểm khởi đầu.

## Nhớ nhanh

- Đám mây điểm là tập không thứ tự, thưa dần theo khoảng cách.
- PointNet: MLP chung cho từng điểm rồi max, nên xáo thứ tự không đổi.
- RANSAC 3 điểm tìm mặt đất; ICP ghép hai đám mây khi khởi đầu đủ gần.
- Hộp 3D có thêm góc xoay; BEV đưa bài 3D về bài 2D.

## Đọc thêm

- [PointNet](https://arxiv.org/abs/1612.00593)
- [CS231A: hình học 3D](https://web.stanford.edu/class/cs231a)
