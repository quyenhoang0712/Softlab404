---
title: "NeRF và Gaussian Splatting"
---
Quay một vòng quanh bức tượng bằng điện thoại, rồi xem bức tượng từ một góc bạn chưa hề đứng. Bài toán này gọi là **tổng hợp góc nhìn mới**. SfM ở bài 13 chỉ cho đám mây điểm thưa có lỗ. Hai cách trong bài này cho ra ảnh gần như chụp.

Cả hai dùng chung một ý: chọn cách biểu diễn cảnh có thể **vẽ ra ảnh** bằng phép tính có đạo hàm, vẽ thử từ đúng vị trí các ảnh đã chụp, so với ảnh thật, rồi lan truyền ngược để sửa cảnh. Không cần dữ liệu nào ngoài chính những tấm ảnh ấy.

## NeRF: cảnh là một hàm

**NeRF** (2020) dùng một mạng MLP nhỏ. Hỏi nó một điểm trong không gian và một hướng nhìn, nó trả lời hai điều:

```text
(x, y, z, hướng nhìn) -> (màu, mật độ sigma)
sigma: chỗ này đặc tới đâu. Không khí 0, gỗ rất lớn
```

Mật độ chỉ phụ thuộc vị trí, màu phụ thuộc cả hướng nhìn để thể hiện được bóng loáng.

Muốn biết màu một pixel, phóng một **tia** từ camera qua pixel đó, lấy nhiều điểm dọc tia, và gộp lại bằng **tích phân thể tích**:

```text
alpha_i = 1 - exp(-sigma_i * delta_i)
          (đoạn i chặn bao nhiêu ánh sáng)
T_i     = tích (1 - alpha_j) với mọi j < i
          (ánh sáng còn lọt tới đoạn i)
w_i     = T_i * alpha_i
màu     = tổng w_i * màu_i
độ sâu  = tổng w_i * t_i
```

Điểm nằm sau một bức tường có `T` gần 0 nên không ảnh hưởng gì. Tất cả đều có đạo hàm, nên màu sai ở một pixel chỉ ra được phải tăng giảm mật độ ở đâu.

```python
import numpy as np

def gop(sigma, mau, t):
    d = np.diff(t, append=t[-1] + (t[1] - t[0]))
    alpha = 1 - np.exp(-sigma * d)
    T = np.cumprod(np.r_[1, 1 - alpha[:-1]])
    w = T * alpha
    return w, w @ mau, w @ t, w.sum()

def canh(t, kinh, tuong=True):
    s, m = np.zeros_like(t), np.zeros((len(t), 3))
    k = (t > 2.0) & (t < 2.2)     # tấm kính đỏ
    s[k], m[k] = kinh, [1, 0, 0]
    if tuong:
        g = (t > 4.0) & (t < 4.5)   # tường xanh
        s[g], m[g] = 50, [0, 0, 1]
    return s, m

t = np.linspace(0, 6, 600)
for ten, k, tg in [("không có kính", 0, True),
                   ("kính mờ", 3, True),
                   ("tấm đặc", 100, True),
                   ("chỉ có kính", 3, False)]:
    w, c, z, tong = gop(*canh(t, k, tg), t)
    print(f"{ten}: màu {c.round(2)}")
    print(f"   sâu {z:.2f}, chặn {tong:.2f}")

print("cùng cảnh kính mờ, ít điểm hơn trên tia:")
for n in (600, 60, 20):
    t = np.linspace(0, 6, n)
    c = gop(*canh(t, 3), t)[1]
    print(f"  {n:3d} điểm: màu {c.round(2)}")

def ma(x, L):
    k = 2.0 ** np.arange(L) * np.pi * x
    return np.r_[np.sin(k), np.cos(k)]

a, b = 0.500, 0.505
print(f"hai điểm cách {b - a:.3f}; sau mã hoá:"
      f" {np.linalg.norm(ma(a, 8) - ma(b, 8)):.2f}")
```

```text
không có kính: màu [0. 0. 1.]
   sâu 4.02, chặn 1.00
kính mờ: màu [0.45 0.   0.55]
   sâu 3.15, chặn 1.00
tấm đặc: màu [1. 0. 0.]
   sâu 2.01, chặn 1.00
chỉ có kính: màu [0.45 0.   0.  ]
   sâu 0.94, chặn 0.45
cùng cảnh kính mờ, ít điểm hơn trên tia:
  600 điểm: màu [0.45 0.   0.55]
   60 điểm: màu [0.46 0.   0.54]
   20 điểm: màu [0. 0. 1.]
hai điểm cách 0.005; sau mã hoá: 2.03
```

Kính mờ cho màu trộn đỏ và xanh theo đúng phần ánh sáng lọt qua, và độ sâu trung bình rơi vào giữa hai vật, nơi chẳng có gì. Lấy quá ít điểm trên tia thì bỏ lọt cả tấm kính mỏng. Vì vậy NeRF lấy mẫu hai lượt: lượt thô để biết chỗ nào có vật, lượt sau dồn điểm vào đó. Dòng cuối nói về mục kế tiếp: hai điểm sát nhau trở nên xa nhau sau khi mã hoá.

## Mã hoá vị trí, và vì sao NeRF chậm

MLP nhận thẳng `x, y, z` thì chỉ học được hàm mượt, ảnh ra nhoè. **Mã hoá vị trí** đưa mỗi toạ độ thành nhiều sóng `sin` và `cos` với tần số gấp đôi dần. Hai điểm sát nhau giờ có mã khác hẳn, nên mạng vẽ được chi tiết nhỏ.

Chậm là do số lần gọi mạng. Ảnh 800 x 800 có 640 nghìn tia, mỗi tia khoảng 200 điểm, tức là hơn 100 triệu lần chạy MLP cho **một** ảnh. Và phần lớn điểm rơi vào không khí.

**Instant-NGP** (2022) chuyển trí nhớ từ mạng sang bảng tra: nhiều lưới có độ mịn khác nhau, đặc trưng ở các góc lưới được học và cất trong **bảng băm**. Hỏi một điểm chỉ là tra bảng, nội suy, rồi qua một mạng tí hon. Huấn luyện rút xuống còn cỡ giây tới phút.

## Gaussian Splatting: cảnh là hàng triệu đốm

**3D Gaussian Splatting** (2023) bỏ hẳn mạng. Cảnh là một tập rất nhiều đốm elip mờ, mỗi đốm có:

- vị trí, cỡ theo ba trục, góc xoay (nên đốm có thể dẹt như lá hoặc dài như sợi),
- độ đục,
- màu thay đổi theo hướng nhìn.

Để vẽ: chiếu từng đốm xuống ảnh thành một vết elip 2D, xếp theo độ sâu, rồi chồng từ trước ra sau với **đúng công thức alpha** ở trên. Khác biệt là chiều đi: NeRF đi từ pixel và dò dọc tia qua cả không khí; splatting đi từ vật và chỉ đụng tới chỗ có đốm. Đó là kiểu việc card đồ hoạ làm rất nhanh, nên đạt trên 30 khung mỗi giây ở độ phân giải 1080p.

Bắt đầu từ đám mây điểm thưa của SfM, tối ưu để ảnh vẽ khớp ảnh chụp, và cứ một lúc lại chỉnh số lượng: chỗ còn thiếu chi tiết thì **nhân đôi hoặc tách** đốm, đốm gần trong suốt thì **xoá**.

| | NeRF | Gaussian Splatting |
|---|---|---|
| Cảnh cất ở | trọng số mạng, vài MB | danh sách đốm, thường hàng trăm MB |
| Vẽ | chậm | thời gian thực |
| Chỉnh sửa | khó | chọn đốm rồi xoá, dời |

## Vẫn cần biết camera ở đâu

Cả hai giả định đã biết tư thế từng ảnh, thường lấy từ SfM. Tư thế lệch chút xíu là cảnh nhoè, và SfM hỏng thì mọi thứ hỏng theo. Các mạng đoán thẳng như VGGT (2025) cho tư thế và độ sâu trong chưa tới một giây, nên được dùng thay bước này, nhất là khi ít ảnh.

## Khi nào hỏng

- **Ít ảnh hoặc chụp lệch một phía.** Nhìn từ góc đã chụp thì đẹp, nhìn từ góc khác thì có đám mù lơ lửng trong không khí. Chúng vô hình với các camera đã có nên không ai phạt.
- **Vật di chuyển**: người đi qua thành bóng ma. Có các bản mở rộng thêm trục thời gian.
- **Gương, kính, mặt nước**: mô hình dựng một căn phòng ảo sau tấm gương.
- **Đổi sáng**: ánh sáng bị nướng luôn vào màu, nên không bật đèn khác được.
- **Tự động phơi sáng** của điện thoại làm cùng một điểm có màu khác nhau giữa các ảnh. Hãy khoá phơi sáng, lấy nét và cân bằng trắng.

Mẹo chụp: đi vòng quanh ở hai ba độ cao, mỗi ảnh chồng ảnh trước khoảng 70%, tránh rung tay. Khi chấm, giữ lại một số ảnh không cho học và đo PSNR, SSIM, LPIPS của bài 40 trên đó.

## Dễ nhầm

- Nghĩ một mô hình NeRF dùng được cho mọi cảnh. Mỗi cảnh phải tối ưu riêng từ đầu.
- Tưởng cảnh đẹp là hình học đúng. Màu theo hướng nhìn có thể che đi bề mặt sai; muốn đo đạc phải kiểm riêng.
- Đánh giá trên chính các góc đã học.

## Nhớ nhanh

- Vẽ ra ảnh bằng phép tính có đạo hàm, so với ảnh chụp, sửa cảnh.
- `w_i = T_i * alpha_i`: chặn bao nhiêu, nhân với phần sáng còn tới được.
- NeRF: hàm liên tục, gọn, chậm. Splatting: triệu đốm elip, nặng, rất nhanh.
- Tư thế camera sai thì mọi thứ sai.

## Đọc thêm

- [NeRF](https://arxiv.org/abs/2003.08934)
- [Instant-NGP](https://arxiv.org/abs/2201.05989)
- [3D Gaussian Splatting](https://arxiv.org/abs/2308.04079)
- [VGGT](https://arxiv.org/abs/2503.11651)
