---
title: "Hai mắt: stereo và hình học epipolar"
---
Thử nhắm một mắt rồi đưa nhanh ngón trỏ chạm vào đầu bút bi người đối diện cầm lơ lửng, bạn rất dễ chộp hụt. Khi mở luân phiên mắt trái và mắt phải, đầu bút ở gần nhảy ngang mạnh hơn hẳn bức tường ở xa, và chính độ lệch ngang đó giúp khôi phục chiều sâu đã mất trên ảnh phẳng.

## Độ chênh thị sai và sai số tăng theo bình phương độ sâu

Xét hệ **thị giác hai mắt** hay `stereo` chuẩn: hai camera lỗ kim cùng tiêu cự `f` và điểm chính `cx`, đặt cách nhau khoảng ngang `B` gọi là **đường cơ sở**, hai trục quang học song song cùng nhìn theo trục `Z`.

Điểm `P` có tọa độ `X, Y, Z` ở hệ camera trái sẽ có hoành độ `X - B` ở hệ camera phải. Theo công thức bài 3, `P` chiếu lên hai ảnh ở cùng hàng `y` nhưng khác cột:

```text
Camera trái O_L            Camera phải O_R
     |<--------- B --------->|
      \                     /
       \                   /   độ sâu Z
        \                 /
         * P(X, Y, Z)

x_L = f * X / Z + cx
x_R = f * (X - B) / Z + cx
```

Trừ hai hoành độ cho nhau, `cx` và `X` triệt tiêu, còn lại **độ chênh thị sai** `d = x_L - x_R`:

```text
d = x_L - x_R = f * B / Z   ==>   Z = f * B / d
```

Vật càng gần thì `d` càng lớn; vật ở rất xa có tia sáng gần song song nên `d` tiến về `0`.

Phép chia `1 / d` kéo theo giới hạn vật lý cốt tử. Khi so khớp trên lưới pixel, độ chênh luôn vướng sai số đo `delta_d` cỡ nửa pixel. Lấy đạo hàm `Z = f * B / d` theo `d`, độ lớn sai số độ sâu xấp xỉ:

```text
|dZ / dd| = f * B / d^2 = Z^2 / (f * B)
delta_Z ~ (Z^2 / (f * B)) * delta_d
```

Sai số độ sâu phình theo **bình phương khoảng cách `Z^2`**: vật xa gấp `10` lần làm sai số nhảy gấp `100` lần. Đoạn mã sau in độ chênh và sai số độ sâu lý thuyết với `f = 800` pixel, `B = 12` xentimét và `delta_d = 0.5` pixel:

```python
import cv2
import numpy as np

f, B, dd = 800.0, 0.12, 0.5
for Z in [1.0, 2.0, 5.0, 10.0, 20.0]:
    d = f * B / Z
    dz = (Z ** 2 / (f * B)) * dd
    print(
        f"Z={Z:4.1f}m | d={d:5.1f}px"
        f" | sai số Z={dz * 100:6.1f}cm"
    )
```

```text
Z= 1.0m | d= 96.0px | sai số Z=   0.5cm
Z= 2.0m | d= 48.0px | sai số Z=   2.1cm
Z= 5.0m | d= 19.2px | sai số Z=  13.0cm
Z=10.0m | d=  9.6px | sai số Z=  52.1cm
Z=20.0m | d=  4.8px | sai số Z= 208.3cm
```

Quanh tầm tay một hai mét, sai số chỉ cỡ milimét tới vài xentimét; nhưng ở hai mươi mét, độ chênh co còn vài pixel khiến lệch nửa pixel đã sai đi hai mét. Muốn đo xa hơn, phải tăng đường cơ sở `B` hoặc tiêu cự `f`.

## Đường epipolar, ma trận bản chất E và ma trận cơ bản F

Khi hai máy ảnh đặt lệch góc tự do, muốn tìm điểm tương ứng của `p_L` từ ảnh trái sang ảnh phải, ta không cần lục soát cả triệu pixel. Điểm thật `P` ngoài đời bắt buộc nằm trên tia sáng nối từ tâm trái `O_L` qua `p_L`. Chiếu tia sáng thẳng đó sang camera phải, hình chiếu của nó chỉ quét thành một đường thẳng duy nhất gọi là **đường epipolar**. Mặt phẳng chứa `O_L, O_R, P` là **mặt phẳng epipolar**, còn giao điểm của đoạn `O_L O_R` với hai mặt ảnh là hai **điểm cực**. Bài toán tìm kiếm từ hai chiều co về một chiều dọc đúng đường thẳng này.

Ràng buộc đồng phẳng giữa hai tia nhìn và vector nối tâm `t` viết thành hai dạng ma trận `3x3`:

- **Ma trận bản chất** `E = [t]_x * R` dùng trên tọa độ tia chuẩn hóa `p_hat = K^{-1} * p` khi đã biết nội tại `K_L, K_R` ở bài 11, với `[t]_x` là ma trận tích có hướng của `t`:

```text
p_hat_R^T * E * p_hat_L = 0
```

Ma trận `E` chỉ chứa chuyển động cứng và có `5` bậc tự do gồm `3` góc xoay và `2` góc hướng dịch chuyển, vì độ dài của `t` nhân hằng số nào vế phải cũng vẫn bằng `0`.

- **Ma trận cơ bản** `F = K_R^{-T} * E * K_L^{-1}` dùng thẳng trên tọa độ pixel thuần nhất `p = [u, v, 1]^T` khi chưa biết nội tại:

```text
p_R^T * F * p_L = 0
```

Tích `l_R = F * p_L` cho ngay ba hệ số đường thẳng epipolar bên ảnh phải. Vì `det(F) = 0`, `F` có `7` bậc tự do và tìm được từ các cặp điểm khớp qua `cv2.findFundamentalMat`.

## Nắn ảnh, so khớp khối và SGM

Để khỏi trượt dọc các đường chéo, với cặp camera đã hiệu chỉnh nội tại và tư thế tương đối `R, t`, bước **nắn ảnh stereo** bằng `cv2.stereoRectify` sẽ khử méo rồi chiếu xoay ảo hai mặt ảnh về cùng một mặt phẳng song song đoạn `O_L O_R`. Sau khi nắn, mọi đường epipolar đều nằm ngang trùng hàng `y_L = y_R`, nên chỉ cần dò trên cùng dòng `y` tại các cột `x - d`.

Hai thuật toán tính thị sai dày phổ biến trong OpenCV là:

- **So khớp khối** trong `cv2.StereoBM`: trượt cửa sổ vuông `W x W` trên cùng hàng, chọn `d` có tổng trị tuyệt đối hiệu sáng nhỏ nhất. Thuật toán rất nhanh nhưng cửa sổ nhỏ dễ nhiễu, còn cửa sổ lớn làm nhòe phình rìa vật.
- **So khớp bán toàn cục** hay `SGM` trong `cv2.StereoSGBM`: cộng thêm điểm phạt độ trơn truyền dọc `8` hoặc `16` hướng tia quanh điểm. Giữ nguyên `d` không bị phạt; đổi `1` pixel trên mặt nghiêng phạt nhẹ `P1`; nhảy bậc ở biên vật phạt nặng `P2 > P1`. Nhờ vậy SGM giữ cạnh vật sắc mà mặt phẳng vẫn mượt.

Đoạn mã sau tạo cặp ảnh stereo có nền vân `d = 12`, bảng vân tiền cảnh `d = 24` và một ô xám phẳng không vân, rồi đo tỉ lệ pixel đoán trúng dưới `1` pixel:

```python
rng = np.random.default_rng(12)
H, W = 180, 260
tex = rng.integers(30, 225, (H, W + 40), np.uint8)
tex = cv2.GaussianBlur(tex, (3, 3), 0.7)

d_bg, d_fg = 12, 24
left = tex[:, :W].copy()
right = tex[:, d_bg : W + d_bg].copy()

fg = rng.integers(25, 230, (80, 84), np.uint8)
fg = cv2.GaussianBlur(fg, (3, 3), 0.7)
left[50:130, 96:180] = fg
right[50:130, 96 - d_fg : 180 - d_fg] = fg

left[20:65, 185:255] = 140
right[20:65, 185 - d_bg : 255 - d_bg] = 140

gt = np.full((H, W), d_bg, dtype=np.float32)
gt[50:130, 96:180] = d_fg

nl = rng.normal(0, 2.5, left.shape)
nr = rng.normal(0, 2.5, right.shape)
left = np.clip(left + nl, 0, 255).astype(np.uint8)
r_f = np.clip(right + nr, 0, 255)
right = r_f.astype(np.uint8)

bm = cv2.StereoBM.create(32, 15)
sgbm = cv2.StereoSGBM.create(
    minDisparity=0,
    numDisparities=32,
    blockSize=5,
    P1=200,
    P2=800,
)

cap = [("StereoBM  ", bm), ("StereoSGBM", sgbm)]
for ten, m in cap:
    raw = m.compute(left, right)
    disp = raw.astype(np.float32) / 16.0
    ok = np.abs(disp - gt) < 1.0
    p_van = ok[42:138, 96:188].mean() * 100
    p_tron = ok[28:57, 212:238].mean() * 100
    print(
        f"{ten} | trúng vùng vân={p_van:5.1f}%"
        f" | vùng trơn={p_tron:4.1f}%"
    )
```

```text
StereoBM   | trúng vùng vân= 95.5% | vùng trơn= 0.0%
StereoSGBM | trúng vùng vân= 96.6% | vùng trơn=80.2%
```

Đầu ra của OpenCV là số nguyên nhân sẵn `16` để giữ phần lẻ dưới pixel nên phải chia `16.0`. Quanh tấm bảng có vân, `StereoSGBM` trúng cao hơn `StereoBM` nhờ biên vật ít bị phình; còn ở ô xám trơn, mọi vị trí trượt có độ sáng như nhau nên `StereoBM` bỏ trống hoàn toàn. `StereoSGBM` vẫn đoán trúng phần lớn ô này vì điểm phạt độ trơn kéo độ chênh từ vùng có vân bên cạnh sang. Đó là đoán theo hàng xóm chứ không phải đo được, nên với mảng trơn lớn hoặc cong thì vẫn sai.

## Chỗ hỏng của stereo và cảm biến độ sâu chủ động

Stereo hai mắt thụ động thường hỏng ở bốn chỗ: **vùng trơn** đồng màu không có đáy chi phí rõ; **hoa văn lặp** như song sắt tạo nhiều đáy sâu ngang nhau gây bắt nhầm chu kỳ; **che khuất** ở mép trái vật tiền cảnh nơi mắt trái thấy nền nhưng mắt phải bị chắn mất, cần kiểm tra chéo trái phải để lọc bỏ; và **phản chiếu bóng gương** hay kính trong suốt làm hai mắt nhìn thấy bóng đèn ảo nằm sâu sau mặt sàn thay vì bề mặt thật.

Để khắc phục tường trơn và bóng tối, cảm biến chủ động tự phát ánh sáng hồng ngoại theo hai hướng. **Ánh sáng cấu trúc** dùng máy chiếu bắn mẫu đốm hay sọc mã hóa phủ vân nhân tạo lên cảnh để camera lệch bên cạnh giải tam giác hóa rất mịn ở tầm gần, nhưng dễ lóa dưới nắng to. Cảm biến **thời gian bay** hay `ToF` đo thời gian `t` hoặc độ lệch pha tia sáng bay đi rồi dội về để tính `Z = c * t / 2` với vận tốc ánh sáng `c`. Cảm biến `ToF` không cần đường cơ sở rộng, không sợ tường trơn và sai số không bùng theo `Z^2`, đổi lại độ phân giải thấp hơn và dễ nhiễu đa đường ở góc tường.

## Dễ nhầm

- Quên chia `16.0` và quên lọc bỏ số âm không hợp lệ trên đầu ra `.compute()` của `StereoBM` và `StereoSGBM`.
- Tưởng độ chính xác của stereo giữ đều theo cự ly; thực tế xa gấp mười làm sai số độ sâu tăng gấp một trăm lần.
- Nhầm `E` với `F`: ma trận bản chất `E` dùng cho tia đã chuẩn hóa qua `K^{-1}`, còn ma trận cơ bản `F` dùng trực tiếp trên tọa độ pixel.
- Mở `blockSize` quá lớn để giảm nhiễu khiến viền vật thể phình to lấp mất khe hở và chi tiết nhỏ.

## Nhớ nhanh

- Độ sâu stereo song song tính theo `Z = f * B / d`, với sai số độ sâu tăng theo bình phương khoảng cách `Z^2 / (f * B) * delta_d`.
- Đường epipolar thu hẹp tìm kiếm từ cả ảnh về một đường thẳng qua `E` với `5` bậc tự do hoặc `F` với `7` bậc tự do; nắn ảnh đưa các đường này nằm ngang trùng hàng.
- `StereoBM` trượt cửa sổ cục bộ nhanh, còn `StereoSGBM` thêm phạt độ trơn `P1, P2` đa hướng nên biên sắc và mặt mượt hơn.
- Stereo thụ động hỏng trên vùng trơn, vân lặp, che khuất và mặt bóng gương; tầm gần trong nhà có thể bù bằng ánh sáng cấu trúc hoặc `ToF`.

## Đọc thêm

- [Computer Vision: Algorithms and Applications - Szeliski](https://szeliski.org/Book)
- [CS231A: Computer Vision, From 3D Perception to 3D Reconstruction and beyond - Stanford](https://web.stanford.edu/class/cs231a)
- [Foundations of Computer Vision - Torralba, Isola, Freeman](https://visionbook.mit.edu)
- [Tài liệu OpenCV](https://docs.opencv.org)
