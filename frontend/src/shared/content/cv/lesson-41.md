---
title: "Đoán độ sâu từ một ảnh"
---
Nhắm một mắt lại, bạn vẫn biết cái cốc gần hơn cánh cửa. Theo bài 3, một ảnh đã mất hẳn chiều sâu: mọi điểm trên cùng một tia rơi vào cùng một pixel. Vậy bạn, và máy, lấy thông tin đó ở đâu?

## Vì sao mơ hồ, và dựa vào gì

Một căn phòng thật và một mô hình búp bê thu nhỏ y hệt có thể cho ra cùng một ảnh. Từ một ảnh không thể **đo** độ sâu, chỉ có thể **đoán** nhờ kinh nghiệm. Các dấu hiệu:

- **Phối cảnh**: đường ray chụm lại ở xa.
- **Che khuất**: vật che vật khác thì ở trước.
- **Cỡ quen thuộc**: người cao cỡ 1 mét 7, nên người trông nhỏ là người ở xa.
- **Vị trí trên mặt đất**: chân càng gần đường chân trời thì càng xa.
- **Kết cấu**: sỏi ở xa trông mịn hơn. **Bóng đổ và sương mù** cũng giúp.

Mạng học đúng những dấu hiệu này từ dữ liệu. Hệ quả là nó cũng bị lừa như người: bức tranh phong cảnh treo tường dễ được đoán là có chiều sâu, và gương thì thành một căn phòng nữa.

## Độ sâu tương đối và độ sâu mét

**Tương đối**: biết cái nào gần, cái nào xa, sai khác nhau một phép nhân và một phép cộng chưa biết. Đủ để xoá phông, tách lớp ảnh, làm điều kiện cho ControlNet. **Mét**: con số thật, cần cho robot. Độ sâu mét khó hơn vì phải biết tiêu cự: cùng một người trong ảnh, chụp bằng ống tele thì đứng xa hơn nhiều so với ống góc rộng.

## Loss không quan tâm tỉ lệ

Muốn mô hình chạy được mọi nơi thì phải trộn nhiều tập dữ liệu. Nhưng mỗi tập một kiểu: LiDAR đo bằng mét, phim 3D chỉ cho độ chênh với tỉ lệ không rõ, SfM ở bài 13 cho độ sâu thiếu hẳn đơn vị.

**MiDaS** (2019) giải bằng loss **bất biến với tỉ lệ và dịch**. Trước khi so, tìm hai số `s` và `t` làm dự đoán khớp đáp án nhất, rồi chỉ phạt phần còn lệch:

```text
tìm s, t:  nhỏ nhất tổng (s * d + t - d_thật)^2
loss:      trung bình |s * d + t - d_thật|
```

Thường `d` là **nghịch đảo độ sâu** (disparity, `1 / Z`), vì phim 3D cho thẳng độ chênh, và vì vật ở rất xa thì `1 / Z` về 0 thay vì vô cực. Trộn năm tập như vậy, trong đó có phim 3D, rồi kiểm trên tập chưa hề thấy, mô hình bền hơn hẳn so với học một tập.

## Depth Anything: dữ liệu tổng hợp cộng nhãn giả

Nhãn thật không đẹp như ta tưởng: LiDAR thưa và hụt ở kính, camera độ sâu nhiễu ở tóc và mép. Mô hình học theo cả lỗi đó. **Depth Anything V2** (2024) làm ba bước:

1. Dạy một mô hình **thầy** rất lớn chỉ bằng ảnh **tổng hợp**. Nhãn từ máy đồ hoạ thì hoàn hảo tới từng sợi tóc.
2. Ảnh tổng hợp không giống ảnh thật, nên cho thầy đoán độ sâu trên lượng lớn ảnh **thật** không nhãn. Đó là **nhãn giả**.
3. Dạy các mô hình **trò** nhỏ hơn bằng nhãn giả ấy.

Trò nhận được cả độ nét của tổng hợp lẫn sự đa dạng của ảnh thật. Có bản từ 25 triệu tới 1.3 tỉ tham số, và bản tinh chỉnh ra mét.

**Depth Anything 3** (2025) đi từ một ảnh tới số ảnh bất kỳ, có hoặc không biết tư thế camera. Một Transformer thường, một loại đầu ra duy nhất gồm độ sâu và **tia** của mỗi pixel, là đủ để ra hình học nhất quán giữa các ảnh. Nó nối thẳng với VGGT ở bài 13.

## Học từ video không nhãn

Còn một nguồn miễn phí: video. Hai khung kề nhau là một cặp stereo với tư thế chưa biết. Cho mạng đoán độ sâu của khung A và chuyển động camera từ A sang B, rồi dùng hai thứ đó để **dựng lại** A từ các pixel của B:

```text
điểm = Z(p) * K^-1 * p         đưa pixel ra 3D
p'   = K * (R * điểm + t)      chiếu sang khung B
A_dựng(p) = B(p')              lấy màu ở đó
loss = |A - A_dựng|
```

Đoán sai độ sâu thì dựng lại sai màu. Không cần nhãn nào. Giới hạn: tỉ lệ không biết, vật tự di chuyển phá giả thiết (xe chạy cùng tốc độ với camera trông như ở xa vô cực), và vùng trơn thì sai cũng không bị phạt.

## Đổi ra mét bằng vài điểm đo

Có độ sâu tương đối và vài điểm biết khoảng cách thật, từ thước dây hoặc từ LiDAR rẻ tiền, thì tìm `s` và `t` bằng bình phương tối thiểu:

```python
import numpy as np

rng = np.random.default_rng(0)
Z = rng.uniform(1, 10, 4000)          # mét
d = 0.7 / Z - 0.05             # mô hình trả về
d += rng.normal(0, 0.004, d.shape)

def cham(ten, Zd):
    rel = np.mean(np.abs(Zd - Z) / Z)
    r = np.maximum(Zd / Z, Z / Zd)
    print(f"{ten}: AbsRel {rel:.3f},"
          f" delta1 {(r < 1.25).mean():.3f}")

def khop(i, Zi):    # 1/Z = s*d + t
    A = np.c_[d[i], np.ones(len(i))]
    return np.linalg.lstsq(A, 1 / Zi, rcond=None)[0]

def ra_met(s, t):
    return 1 / np.clip(s * d + t, 0.05, None)

i = rng.choice(4000, 12, replace=False)
do = Z[i] + rng.normal(0, 0.02, 12)  # lệch 2 cm
cham("đủ s và t, 12 điểm ", ra_met(*khop(i, do)))
k = np.median(1 / do / d[i])
cham("chỉ nhân tỉ lệ     ", ra_met(k, 0))

hong = do.copy()
hong[:2] = [0.6, 0.7]          # 2 điểm đo sai
cham("2 điểm đo hỏng     ", ra_met(*khop(i, hong)))

tot = (0, None)
for _ in range(200):
    j = rng.choice(12, 2, replace=False)
    s, t = khop(i[j], hong[j])
    ok = np.abs(s * d[i] + t - 1 / hong) < 0.02
    if ok.sum() > tot[0]:
        tot = (ok.sum(), ok)
ok = tot[1]
print("RANSAC giữ", int(tot[0]), "trên 12 điểm")
cham("hỏng, có RANSAC    ",
     ra_met(*khop(i[ok], hong[ok])))
e = np.abs(ra_met(*khop(i, do)) - Z) * 100
print(f"sai trung bình: dưới 2 m"
      f" {e[Z < 2].mean():.1f} cm,"
      f" trên 8 m {e[Z > 8].mean():.0f} cm")
```

```text
đủ s và t, 12 điểm : AbsRel 0.026, delta1 1.000
chỉ nhân tỉ lệ     : AbsRel 0.339, delta1 0.474
2 điểm đo hỏng     : AbsRel 0.502, delta1 0.017
RANSAC giữ 10 trên 12 điểm
hỏng, có RANSAC    : AbsRel 0.027, delta1 1.000
sai trung bình: dưới 2 m 1.6 cm, trên 8 m 38 cm
```

Mười hai điểm đo là đủ để sai số tương đối còn vài phần trăm. Bỏ phần dịch `t` thì hỏng nặng, đúng như mục trên cảnh báo. Hai điểm đo bậy phá luôn phép khớp, còn RANSAC của bài 10 loại đúng hai điểm đó. Dòng cuối nhắc lại chuyện stereo ở bài 12: cùng một sai số trên `1 / Z`, vật ở xa sai nhiều hơn hẳn vật ở gần.

## Chấm điểm

- **AbsRel**: trung bình `|Z_đoán - Z| / Z`. Sai 10 cm ở 1 mét nặng gấp mười lần ở 10 mét.
- **delta1**: tỉ lệ pixel có `max(Z_đoán/Z, Z/Z_đoán) < 1.25`. Cao là tốt.

Khi đọc bài báo, xem họ có **căn tỉ lệ** theo đáp án trước khi chấm không. Có căn là chấm độ sâu tương đối, không phải mét.

## Dễ nhầm

- Lấy bản đồ độ sâu tương đối nhân với một hằng số rồi gọi là mét. Còn thiếu phần dịch `t`, và đa số mô hình trả nghịch đảo của độ sâu.
- Chạy từng khung video độc lập: tỉ lệ đổi theo khung làm cảnh "thở" phập phồng. Dùng mô hình cho video hoặc căn các khung với nhau.
- Dùng độ sâu đoán từ một ảnh cho việc an toàn. Nó là phỏng đoán có học, không phải phép đo.

## Nhớ nhanh

- Một ảnh chỉ cho phép đoán, dựa vào phối cảnh, che khuất, cỡ quen thuộc.
- Tương đối thì thiếu `s` và `t`; vài điểm đo thật là khớp được.
- Loss bất biến tỉ lệ cho phép trộn mọi nguồn dữ liệu.
- Depth Anything V2: thầy học ảnh tổng hợp, trò học nhãn giả trên ảnh thật.

## Đọc thêm

- [MiDaS](https://arxiv.org/abs/1907.01341)
- [Depth Anything V2](https://arxiv.org/abs/2406.09414)
- [Depth Anything 3](https://arxiv.org/abs/2511.10647)
