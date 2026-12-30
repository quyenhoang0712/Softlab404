---
title: "Luồng quang học: pixel đi đâu"
---
Hai khung hình video chụp cách nhau một phần ba mươi giây: chiếc xe nhích sang phải còn hàng cây phía sau đứng yên. **Luồng quang học** (optical flow) trả lời một câu hỏi trực tiếp cho từng vị trí `(x, y)` ở khung hình trước: mẫu sáng tại pixel đó đã dịch đi một đoạn `(u, v)` bằng bao nhiêu để tới vị trí mới ở khung hình kế tiếp.

## Giả định độ sáng không đổi và phương trình luồng

Để lần theo một điểm mà không cần nhận diện cả vật thể, cách cổ điển bắt đầu từ **giả định độ sáng không đổi** (brightness constancy): một điểm vật lý khi trôi từ `(x, y)` ở thời điểm `t` sang `(x + dx, y + dy)` ở thời điểm `t + dt` vẫn giữ nguyên mức sáng trên ảnh:

```text
I(x, y, t) = I(x + dx, y + dy, t + dt)
```

Khi bước dịch `(dx, dy)` đủ nhỏ, cỡ dưới một pixel giữa hai khung liên tiếp, ta khai triển vế phải bằng xấp xỉ bậc nhất Taylor quanh `(x, y, t)`:

```text
I(x + dx, y + dy, t + dt)
  ≈ I(x, y, t) + Ix * dx + Iy * dy + It * dt
```

Trừ hai vế cho `I(x, y, t)` rồi chia cho khoảng thời gian `dt` (thường quy ước `dt = 1` khung hình), đặt vận tốc ngang `u = dx / dt` và vận tốc dọc `v = dy / dt`, ta thu được phương trình ràng buộc luồng quang học:

```text
Ix * u + Iy * v + It = 0
```

Ba đạo hàm riêng trong công thức đều tính được ngay từ hai ảnh xám liên tiếp: `Ix` và `Iy` là đạo hàm không gian theo chiều ngang và chiều dọc như bài 6, còn `It = I(x, y, t + 1) - I(x, y, t)` là độ thay đổi mức sáng theo thời gian tại cùng một toạ độ pixel cố định.

Thử một ví dụ số nhỏ để thấy vì sao dấu cộng trừ lại khớp trực giác. Giả sử một mép sáng tăng dần từ trái sang phải với độ dốc `Ix = 20` mức xám mỗi pixel và không đổi theo chiều dọc với `Iy = 0`. Khi cả mép này trượt sang phải `u = +0.5` pixel, phần tối hơn ở bên trái tràn vào đè lên toạ độ `(x, y)` cố định, làm mức sáng tại chỗ đó tụt xuống `It = -10`. Thay vào công thức: `20 * 0.5 + 0 * v + (-10) = 0`, hoàn toàn khớp. Chỉ cần nhìn độ dốc không gian và mức tụt sáng tại chỗ, ta suy ngược ra tốc độ dịch chuyển dưới mức một pixel.

## Bài toán khe hở và Lucas-Kanade

Nhìn lại phương trình `Ix * u + Iy * v + It = 0` tại một pixel đơn lẻ: ta chỉ có một phương trình tuyến tính nhưng lại có tới hai ẩn `(u, v)`. Về mặt hình học, nghiệm `(u, v)` nằm bất kỳ đâu trên một đường thẳng; ta chỉ xác định được thành phần chuyển động vuông góc với cạnh dọc theo vector gradient `(Ix, Iy)`, còn thành phần trượt song song với cạnh thì hoàn toàn vô hình.

Hiện tượng này phản ánh một giới hạn vật lý gọi là **bài toán khe hở** (aperture problem). Tưởng tượng bạn nhìn một thanh sọc chéo dài qua một lỗ tròn nhỏ khoét trên tờ bìa:

```text
Khung t              Khung t + 1
  . - - .              . - - .
 /   /   \            /     / \
|   /     |   --->   |     /   |
 \ /     /            \   /   /
  ' - - '              ' - - '
```

Bạn thấy vạch chéo nhích sang phải dưới nhưng không tài nào phân biệt được thanh gỗ đang đi ngang thuần tuý sang phải, đi thẳng xuống dưới, hay vừa đi chéo vừa trượt dọc theo thân nó. Mọi chuyển động dọc theo hướng vạch đều đưa một phần vạch giống hệt vào trong lỗ nhìn nên `It` không hề đổi.

Phương pháp **Lucas-Kanade** gỡ bế tắc này bằng giả định trơn cục bộ: các pixel nằm chung trong một cửa sổ nhỏ quanh điểm đang xét, chẳng hạn `5 x 5` gồm `25` pixel, cùng di chuyển với một vector `(u, v)` như nhau. Từ một phương trình thiếu, ta có hệ `25` phương trình cho hai ẩn `A * [u, v]^T = b`, giải bằng bình phương tối thiểu `(A^T A) [u, v]^T = A^T b` thành hệ tuyến tính `2 x 2`:

```text
[ sum(Ix^2)  sum(Ix*Iy) ] [ u ] = [ -sum(Ix*It) ]
[ sum(Ix*Iy) sum(Iy^2)  ] [ v ]   [ -sum(Iy*It) ]
```

Nhìn kỹ ma trận `2 x 2` ở vế trái: nó chính là ma trận cấu trúc Harris dùng để tìm góc ở bài 9. Sự trùng hợp này giải thích trọn vẹn khi nào Lucas-Kanade chạy tốt: trên mảng tường trơn có `Ix ≈ 0, Iy ≈ 0`, ma trận toàn số không nên không giải được; trên một cạnh thẳng dài, ma trận suy biến chỉ có một trị riêng lớn nên vẫn kẹt bài toán khe hở; chỉ tại vùng góc hoặc vùng giàu kết cấu theo hai hướng, cả hai trị riêng đều lớn thì hệ `2 x 2` mới khả nghịch ổn định. Vì thế trong thực tế, người ta thường gọi `cv2.goodFeaturesToTrack` để chọn các điểm góc trước rồi mới tính **luồng thưa** (sparse flow) tại những điểm đó.

```python
import numpy as np
import cv2

y, x = np.mgrid[-8:9, -8:9].astype(np.float64)
u_true, v_true = 0.6, -0.4

def blob(dx, dy):
    ex = (x - dx) ** 2 / 18.0
    ey = (y - dy) ** 2 / 30.0
    return 200.0 * np.exp(-(ex + ey))

I1 = blob(0.0, 0.0)
I2 = blob(u_true, v_true)

Ix = 0.5 * (I1[1:-1, 2:] - I1[1:-1, :-2])
Iy = 0.5 * (I1[2:, 1:-1] - I1[:-2, 1:-1])
It = I2[1:-1, 1:-1] - I1[1:-1, 1:-1]

A = np.array([
    [np.sum(Ix * Ix), np.sum(Ix * Iy)],
    [np.sum(Ix * Iy), np.sum(Iy * Iy)],
])
b = np.array([-np.sum(Ix * It), -np.sum(Iy * It)])
u_est, v_est = np.linalg.solve(A, b)
print(f"Dịch thật : u={u_true:.2f}, v={v_true:.2f}")
print(f"LK 2x2 giải: u={u_est:.2f}, v={v_est:.2f}")

# Trên một sọc thẳng đứng có Iy = 0 mọi nơi
S1 = 100.0 + 15.0 * x
sx2 = np.sum((S1[:, 2:] - S1[:, :-2]) ** 2)
A_edge = np.array([[sx2, 0.0], [0.0, 0.0]])
det_g = np.linalg.det(A)
det_c = np.linalg.det(A_edge)
print(f"Định thức tại góc : {det_g:.1f}")
print(f"Định thức tại cạnh: {det_c:.1f}")
```

```text
Dịch thật : u=0.60, v=-0.40
LK 2x2 giải: u=0.61, v=-0.40
Định thức tại góc : 3352920769.5
Định thức tại cạnh: 0.0
```

Tại vùng đốm sáng có độ cong theo cả hai chiều, định thức ma trận `2 x 2` lớn nên nghiệm giải tay bám sát vận tốc thật dưới một pixel. Ngược lại, trên sọc thẳng đứng chỉ biến thiên theo trục ngang, định thức bằng không đúng như bài toán khe hở dự báo.

## Tháp ảnh cho chuyển động lớn và luồng dày Farneback

Xấp xỉ bậc nhất Taylor chỉ đúng khi vật nhích quanh một pixel. Trong video thật, một bàn tay vung nhanh dễ dàng nhảy `12` hay `20` pixel giữa hai khung hình; khi đó cửa sổ nhỏ ở khung sau đã trượt khỏi vùng tương ứng và phương trình tuyến tính cho kết quả sai lệch hẳn.

Giải pháp kinh điển là kết hợp với **tháp ảnh Gauss** từ bài 8 theo hướng từ thô tới tinh. Nếu vật dịch `12` pixel ở ảnh gốc, thì khi thu nhỏ ảnh đi ba tầng tháp (chia cỡ cho `2^3 = 8`), bước dịch đó chỉ còn `1.5` pixel. Thuật toán `cv2.calcOpticalFlowPyrLK` giải Lucas-Kanade ở tầng thô nhất trước để lấy vector ước lượng thô, nhân đôi vector đó khi bước xuống tầng mịn hơn ngay dưới, dịch trước cửa sổ theo ước lượng hiện có để phần lệch còn dư lại nhỏ hơn một pixel, rồi tinh chỉnh dần cho tới độ phân giải gốc.

Nếu ứng dụng đòi hỏi vector `(u, v)` tại mọi pixel trên ảnh thay vì vài trăm điểm góc rời rạc, bài toán chuyển sang **luồng dày** (dense flow). Thuật toán **Farneback** (`cv2.calcOpticalFlowFarneback`) xấp xỉ vùng lân cận quanh mỗi pixel bằng một hàm đa thức bậc hai `x^T A x + b^T x + c`; khi vùng ảnh dịch chuyển, hệ số bậc nhất `b` thay đổi theo một quan hệ tuyến tính với `A`, cho phép giải trường chuyển dịch dày kết hợp làm trơn cục bộ và lặp từ thô tới tinh qua tháp ảnh.

```python
np.random.seed(7)
patch = np.random.randint(
    40, 220, (36, 36), dtype=np.uint8
)
patch = cv2.GaussianBlur(patch, (5, 5), 1.0)

img1 = np.zeros((128, 128), dtype=np.uint8)
img2 = np.zeros((128, 128), dtype=np.uint8)
dx, dy = 12, -8
img1[46:82, 40:76] = patch
img2[46 + dy:82 + dy, 40 + dx:76 + dx] = patch

p0 = np.array([[[58.0, 64.0]]], dtype=np.float32)
p1, _, _ = cv2.calcOpticalFlowPyrLK(
    img1, img2, p0, None,
    winSize=(9, 9), maxLevel=0,
)
pp, _, _ = cv2.calcOpticalFlowPyrLK(
    img1, img2, p0, None,
    winSize=(15, 15), maxLevel=3,
)
d1 = (p1 - p0)[0, 0]
dp = (pp - p0)[0, 0]

flow = cv2.calcOpticalFlowFarneback(
    img1, img2, None, 0.5, 4, 15, 3, 5, 1.2, 0
)
df = flow[56:72, 50:66].mean(axis=(0, 1))

print(f"Dịch thật     : {dx:.1f}, {dy:.1f}")
print(f"LK 1 tầng     : {d1[0]:.1f}, {d1[1]:.1f}")
print(f"PyrLK 4 tầng  : {dp[0]:.1f}, {dp[1]:.1f}")
print(f"Farneback dày : {df[0]:.1f}, {df[1]:.1f}")
```

```text
Dịch thật     : 12.0, -8.0
LK 1 tầng     : -1.4, 0.3
PyrLK 4 tầng  : 12.0, -8.0
Farneback dày : 12.0, -8.0
```

Khi mảng kết cấu nhảy hơn chục pixel, Lucas-Kanade một tầng (`maxLevel=0`) lạc mất vùng khớp nên đoán sai hẳn, trong khi cả PyrLK bốn tầng lẫn Farneback đều khôi phục sát độ dịch ngang dương và dịch dọc âm ban đầu.

## Học sâu cho luồng quang học: RAFT

Chiến lược tháp ảnh từ thô tới tinh vẫn mang một điểm mù cố hữu: các vật mảnh hoặc nhỏ chuyển động nhanh như cây gậy, quả bóng hay bàn tay ở xa sẽ biến mất khi ảnh bị làm mờ và thu nhỏ ở tầng tháp trên cùng. Một khi tầng thô đã bám nhầm vào nền đứng yên phía sau, các tầng mịn bên dưới không còn cơ hội sửa sai.

Năm 2020, Zachary Teed và cộng sự giới thiệu kiến trúc học sâu **RAFT** (Recurrent All-Pairs Field Transforms) giải quyết thẳng nút thắt này bằng ba bước khác hẳn lối tháp cổ điển. Đầu tiên, mạng trích xuất vector đặc trưng cho từng pixel trên hai ảnh. Tiếp theo, nó dựng **khối tương quan 4 chiều cho mọi cặp pixel** (all-pairs 4D correlation volume) ở nhiều tỉ lệ, tức đo sẵn độ giống giữa mọi pixel của ảnh trước với mọi pixel của ảnh sau; nhờ vậy một vật nhỏ nhảy xa mấy chục pixel vẫn có điểm khớp rõ mà không bị xoá mờ ở tầng thô. Cuối cùng, một khối lặp tra cứu liên tục vào khối tương quan này để cập nhật tinh chỉnh dần trường luồng ở độ phân giải cố định. Trên tập chuẩn KITTI, RAFT hạ lỗi F1-all xuống 5.10% (giảm 16% lỗi so với kết quả công bố tốt nhất trước đó là 6.10%), và trên tập Sintel bản final đạt sai số điểm cuối trung bình 2.855 pixel (giảm 30% so với mức 4.098 pixel trước đó), đồng thời tổng quát hoá tốt khi đem chạy sang miền dữ liệu mới.

## Khi nào hỏng và dùng để làm gì

Dù dùng giải tích cổ điển hay mạng học sâu, luồng quang học vẫn gặp khó khăn ở bốn tình huống thực tế:

- **Đổi sáng, bóng đổ và phản chiếu**: mây trôi tạo bóng chạy trên mặt đường đứng yên hay đèn pha loé sáng đều vi phạm giả định độ sáng không đổi, sinh ra luồng giả dù vật không hề nhúc nhích.
- **Che khuất** (occlusion): phần nền có mặt ở khung `t` nhưng bị chiếc xe che mất ở khung `t + 1` không còn điểm đích thật; một mẹo kiểm tra phổ biến là tính luồng xuôi từ `t` sang `t + 1` rồi luồng ngược từ `t + 1` về `t`, nơi nào đi rồi quay về lệch xa vị trí cũ là vùng bị che khuất.
- **Vùng trơn hoặc hoạ tiết lặp đều**: bầu trời quang, bức tường sơn phẳng hay song sắt lặp lại làm độ tương quan mơ hồ giữa nhiều vị trí.
- **Nhoè chuyển động nặng và chất lưu**: khói, lửa hay mặt nước gợn sóng vừa biến dạng vừa đổi độ trong suốt nên không có điểm vật lý cố định để bám.

Trong hệ thống thực tế, luồng quang học đóng vai trò viên gạch nền cho hàng loạt ứng dụng: ước lượng chuyển động camera để chống rung video điện tử, nội suy khung hình trung gian giúp tăng độ mượt từ 30 lên 60 khung mỗi giây, dự đoán bù chuyển động trong chuẩn nén video để chỉ phải lưu phần sai khác nhỏ giữa các khung, bám điểm cho định vị thị giác trên drone, và cung cấp tín hiệu chuyển động trực tiếp cho các mô hình hiểu hành động trong video ở bài 33.

## Dễ nhầm

- Đồng nhất luồng quang học với chuyển động 3D thật: một quả cầu nhẵn đứng yên dưới ngọn đèn đang xoay vẫn tạo luồng quang học mạnh, còn quả cầu nhẵn không hoạ tiết tự xoay dưới nguồn sáng đứng yên lại cho luồng bằng không.
- Dùng trực tiếp công thức `Ix * u + Iy * v + It = 0` không kèm tháp ảnh cho chuyển động lớn hơn vài pixel: xấp xỉ Taylor bậc nhất vỡ ngay khi cửa sổ trượt khỏi sườn dốc ban đầu.
- Bắt Lucas-Kanade theo dõi các điểm nằm dọc cạnh thẳng hoặc nền trơn: thiếu biến thiên theo hai chiều làm ma trận `2 x 2` suy biến vì bài toán khe hở.
- Quên rằng luồng dày cổ điển tốn tính toán hơn luồng thưa rất nhiều: nếu chỉ cần ước lượng độ lắc camera hay bám vài chục mốc, `calcOpticalFlowPyrLK` trên các góc tốt nhanh và gọn hơn hẳn tính toàn ảnh.

## Nhớ nhanh

- Giả định độ sáng không đổi dẫn tới phương trình `Ix * u + Iy * v + It = 0`, liên hệ đạo hàm không gian với độ biến thiên mức sáng theo thời gian.
- Một pixel đơn lẻ chỉ cho biết chuyển động vuông góc với cạnh (bài toán khe hở); Lucas-Kanade gộp một cửa sổ nhỏ để giải hệ `2 x 2` ổn định tại các điểm góc.
- Tháp ảnh giải từ thô tới tinh giúp bắt chuyển động lớn, còn Farneback ước lượng trường luồng dày cho toàn bộ pixel.
- RAFT tính tương quan cho mọi cặp pixel rồi cập nhật lặp, giữ được cả vật nhỏ chuyển động nhanh mà tháp thô-tinh dễ đánh mất.

## Đọc thêm

- [RAFT (Teed và cộng sự, 2020)](https://arxiv.org/abs/2003.12039)
- [Tài liệu OpenCV](https://docs.opencv.org)
- [Computer Vision: Algorithms and Applications (Szeliski)](https://szeliski.org/Book)
