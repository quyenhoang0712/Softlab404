---
title: "Thị giác cho xe và robot"
---
Một bộ phát hiện nhầm con mèo thành con chó trên web thì không sao. Bộ phát hiện trên xe bỏ sót một người trong nửa giây thì xe ở tốc độ 60 km/h đã đi thêm hơn 8 mét. Khi mô hình điều khiển một vật nặng, câu hỏi đổi từ "đúng bao nhiêu phần trăm" sang "sai thì chuyện gì xảy ra".

## Chuỗi từ thấy tới làm

```text
cảm nhận  -> dự đoán  -> lập kế hoạch -> điều khiển
có gì,       2 giây nữa  đi đường nào    lái, ga,
ở đâu        họ ở đâu                    phanh
```

Tách như vậy thì dễ kiểm và dễ tìm lỗi, nhưng thông tin rơi mất ở mỗi khớp nối: cảm nhận chỉ gửi đi hộp, bỏ mất chuyện người đi bộ đang ngoái nhìn. Hướng **đầu cuối** (end-to-end) huấn luyện cả chuỗi chung một mục tiêu, giữ được thông tin nhưng khó giải thích và khó kiểm. Nhiều hệ dùng cách ở giữa: học chung nhưng vẫn có đầu ra trung gian để xem.

## Ba cảm biến bù nhau

| Cảm biến | Giỏi | Dở |
|---|---|---|
| Camera | màu, chữ, đèn, biển báo; rẻ | khoảng cách; đêm, chói nắng |
| LiDAR | hình khối và khoảng cách | mưa, tuyết; đắt; không đọc được biển |
| Radar | đo thẳng tốc độ, xuyên sương mưa | độ phân giải thấp |

Điều cần nhất khi ghép là chúng **hỏng vì những lý do khác nhau**. Ba camera cùng chói nắng thì vẫn là mù.

## Chiếu điểm LiDAR lên ảnh

Muốn ghép phải biết điểm LiDAR nào rơi vào pixel nào. Đó là hai phép của bài 11: đổi hệ toạ độ bằng ngoại tại, rồi chiếu bằng nội tại.

```text
P_cam = R * P_lidar + t
u = fx * X / Z + cx,  v = fy * Y / Z + cy
bỏ điểm có Z <= 0 và điểm ngoài khung ảnh
```

Hai thứ hay làm hỏng. **Hiệu chỉnh**: `R` lệch 1 độ thì ở 50 mét điểm trượt gần 90 xentimét, rơi từ người sang nền. **Đồng bộ thời gian**: LiDAR quay một vòng mất khoảng 100 mili giây, camera chụp trong chớp mắt. Mỗi điểm phải được dời về đúng thời điểm chụp bằng chuyển động của xe.

```python
import numpy as np

fx = fy = 1000.0
W, H = 1280, 720
K = np.array([[fx, 0, W / 2], [0, fy, H / 2],
              [0, 0, 1]])
# LiDAR: x trước, y trái, z lên
# camera: x phải, y xuống, z trước
R = np.array([[0, -1, 0], [0, 0, -1], [1, 0, 0]],
             float)
t = np.array([0.0, -0.3, -0.2])

def chieu(P, R=R, t=t):
    C = P @ R.T + t
    truoc = C[:, 2] > 0.1
    uv = C[truoc] @ K.T
    uv = uv[:, :2] / uv[:, 2:]
    trong = ((uv >= 0) & (uv < [W, H])).all(1)
    return uv, truoc, trong

P = np.array([[10, 0, 0], [50, 0, 0], [50, 2, 0],
              [10, 9, 0], [-10, 0, 0]], float)
uv, truoc, trong = chieu(P)
j = 0
for p, ok in zip(P, truoc):
    if not ok:
        print(p, "-> sau lưng camera, bỏ")
        continue
    x = uv[j].round(1)
    print(p, "->", x,
          "trong ảnh" if trong[j] else "ngoài ảnh")
    j += 1

def xoay(do):       # lệch quanh trục đứng của xe
    a = np.radians(do)
    c, s = np.cos(a), np.sin(a)
    return R @ np.array([[c, -s, 0], [s, c, 0],
                         [0, 0, 1]])

xa = P[1:2]
goc = chieu(xa)[0][0]
nguoi = fx * 0.5 / 50
print(f"người rộng 0.5 m ở 50 m: {nguoi:.0f} px")
for d in (0.1, 0.5, 1.0):
    s = abs(chieu(xa, xoay(d))[0][0] - goc)[0]
    print(f"R lệch {d} độ -> trượt {s:.1f} px")

v = 60 / 3.6
ngang = np.array([[10.0, 2.0, 0.0]])
for ms in (10, 50, 100):
    sau = ngang - [v * ms / 1000, 0, 0]
    s = chieu(sau)[0] - chieu(ngang)[0]
    print(f"lệch {ms:3d} ms ở 60 km/h ->"
          f" {np.abs(s).max():.0f} px")
```

```text
[10.  0.  0.] -> [640.  329.4] trong ảnh
[50.  0.  0.] -> [640. 354.] trong ảnh
[50.  2.  0.] -> [599.8 354. ] trong ảnh
[10.  9.  0.] -> [-278.4  329.4] ngoài ảnh
[-10.   0.   0.] -> sau lưng camera, bỏ
người rộng 0.5 m ở 50 m: 10 px
R lệch 0.1 độ -> trượt 1.8 px
R lệch 0.5 độ -> trượt 8.8 px
R lệch 1.0 độ -> trượt 17.5 px
lệch  10 ms ở 60 km/h -> 4 px
lệch  50 ms ở 60 km/h -> 19 px
lệch 100 ms ở 60 km/h -> 42 px
```

Người ở 50 mét chỉ rộng 10 pixel, nên lệch nửa độ là điểm LiDAR của người đã rơi gần hết sang nền. Lệch thời gian cũng vậy: 100 mili giây ở tốc độ phố đã trượt vài chục pixel với vật ở gần.

## BEV: gom mọi camera về một mặt bằng

Xe có sáu tám camera nhìn các phía. Phát hiện riêng trên từng ảnh rồi ghép thì rất rối: xe tải nằm vắt qua hai camera thành hai nửa xe. Cách phổ biến là đưa đặc trưng của mọi camera về chung một bản đồ **nhìn từ trên xuống** (BEV), rồi phát hiện, vẽ làn đường, dự đoán trên đó.

**BEVFormer** (2022) đặt một lưới truy vấn, mỗi ô là một chỗ trên mặt đất. Ô biết toạ độ thật của mình nên tính được nó chiếu vào đâu trong từng camera, và chỉ dùng attention để hỏi những vùng ảnh ấy. Ô cũng hỏi bản đồ của thời điểm trước, nhờ vậy biết được tốc độ và nhớ được người vừa khuất sau xe buýt.

## Mạng chiếm chỗ

Bộ phát hiện chỉ biết các lớp đã học. Tủ lạnh rơi giữa đường thuộc lớp nào? **Mạng chiếm chỗ** (occupancy) hỏi câu đơn giản hơn: ô không gian này có bị chiếm không? Không cần biết là gì, có vật thì tránh. Đây là lớp an toàn bổ sung cho phát hiện theo lớp.

## Mô hình thế giới

Con người lái xe được phần lớn nhờ tưởng tượng: nếu mình rẽ thì xe kia sẽ làm gì? **Mô hình thế giới** học đoán tương lai theo hành động.

**GAIA-1** (2023) biến video, chữ và thao tác lái thành token, rồi học đoán token tiếp theo như mô hình ngôn ngữ. Nó sinh ra các đoạn video lái xe có điều khiển, dùng để tạo tình huống hiếm mà không ai muốn quay thật.

**V-JEPA 2** (bài 33) đoán trong không gian đặc trưng thay vì pixel. Sau khi học thêm từ chưa tới 62 giờ video robot, nó lập kế hoạch bằng cách thử tưởng tượng nhiều chuỗi hành động, chọn chuỗi dẫn tới trạng thái gần mục tiêu nhất, làm bước đầu tiên, rồi nghĩ lại.

## Mô hình nhìn, nói, làm

**VLA** (vision-language-action) lấy mô hình ở bài 36 và cho nó thêm một kiểu đầu ra: hành động, như dời tay 2 cm sang trái, khép kẹp. Đưa ảnh và câu "bỏ quả táo vào rổ", nó trả về chuỗi lệnh. Điểm hấp dẫn là hiểu biết từ web giúp nó nhận ra vật chưa thấy lúc dạy robot. Chỗ khó tới cuối 2026 là dữ liệu hành động ít hơn dữ liệu ảnh và chữ rất nhiều, robot mỗi con một kiểu, và mô hình lớn chạy chậm hơn nhịp điều khiển mà tay máy cần.

## An toàn không phải là mAP

- **Miền vận hành** (ODD): ghi rõ hệ chạy được ở đâu, khi nào: đường nào, tốc độ nào, thời tiết nào. Ra khỏi miền thì phải biết và dừng an toàn.
- **Trường hợp hiếm**: người mặc đồ khủng long, xe chở biển báo giao thông. Mỗi thứ rất hiếm, nhưng cộng lại thì ngày nào cũng gặp. Cách làm là vòng lặp: chạy, tìm chỗ hệ phân vân hoặc người phải can thiệp, gom thêm đúng loại đó, dạy lại.
- **Dư thừa**: một đường phanh khẩn cấp đơn giản, độc lập với mạng chính.
- **Đo theo hậu quả**: bỏ sót người ở 10 mét và ở 100 mét không thể tính ngang nhau.
- **Độ trễ là lỗi**: kết quả đúng mà đến trễ 300 mili giây là kết quả sai.

Với robot nhỏ tự làm cũng vậy: giới hạn tốc độ và lực, có nút dừng, và luôn thử trong mô phỏng trước.

## Dễ nhầm

- Quên bỏ điểm sau lưng camera. Công thức chia cho `Z` âm vẫn cho ra pixel nằm giữa ảnh.
- Hiệu chỉnh một lần rồi quên. Rung, nhiệt, va quẹt làm cảm biến xê dịch.
- Lấy điểm trong mô phỏng làm bằng chứng cho đường thật.

## Nhớ nhanh

- Cảm nhận, dự đoán, lập kế hoạch, điều khiển; học đầu cuối thì khó kiểm hơn.
- Ghép cảm biến cần hiệu chỉnh và đồng bộ thời gian thật tốt.
- BEV gom mọi camera về một mặt bằng; mạng chiếm chỗ lo vật lạ.
- Biết giới hạn của mình và dừng an toàn quan trọng hơn thêm 1 điểm mAP.

## Đọc thêm

- [BEVFormer](https://arxiv.org/abs/2203.17270)
- [GAIA-1](https://arxiv.org/abs/2309.17080)
- [V-JEPA 2](https://arxiv.org/abs/2506.09985)
