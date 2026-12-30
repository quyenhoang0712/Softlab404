---
title: "Công bằng, riêng tư và độ bền"
---
Mô hình của bạn đúng 95%. Câu hỏi tiếp theo là: 5% kia rơi vào ai? Nếu rơi đều thì đó là sai số. Nếu rơi gần hết vào một nhóm người, hay vào mọi đêm trời mưa, thì đó là lỗi thiết kế, và con số 95% đang giấu nó đi.

## Đo tách nhóm

Việc cần làm rất đơn giản: tính mọi thước đo **riêng cho từng nhóm** thay vì chỉ một số chung. Nhóm có thể là tông da, giới, tuổi, và cũng có thể là loại camera, giờ trong ngày, cơ sở. Nhìn cả nhóm giao nhau: mô hình ổn với người lớn tuổi, ổn với da tối, nhưng tệ với người lớn tuổi da tối.

```python
import numpy as np

rng = np.random.default_rng(0)
# (tên, số người, độ rõ của tín hiệu, tỉ lệ dương)
nhom = [("A, ban ngày", 4600, 3.6, 0.3),
        ("A, ban đêm ", 300, 3.0, 0.3),
        ("B, ban ngày", 270, 3.0, 0.3),
        ("B, ban đêm ", 60, 1.2, 0.3)]
y, s, g = [], [], []
for i, (_, n, ro, p) in enumerate(nhom):
    yi = (rng.random(n) < p).astype(int)
    y.append(yi)
    s.append(rng.normal(0, 1, n) + ro * yi)
    g.append(np.full(n, i))
y, s, g = map(np.concatenate, (y, s, g))
d = s > 1.7
print(f"chung: đúng {(d == y).mean():.3f},"
      f" bỏ sót {(~d)[y == 1].mean():.3f}")
print("tách nhóm:")
for i, (ten, *_) in enumerate(nhom):
    m = g == i
    c = m & (y == 1)
    sot = (~d)[c]
    b = [rng.choice(sot, len(sot)).mean()
         for _ in range(1000)]
    lo, hi = np.percentile(b, [2.5, 97.5])
    print(f"  {ten}: đúng {(d == y)[m].mean():.2f}")
    print(f"      bỏ sót {sot.mean():.2f},"
          f" khoảng 95% {lo:.2f} tới {hi:.2f},"
          f" n={c.sum()}")

z = 2.4 * s - 4.4          # điểm trước sigmoid
p = 1 / (1 + np.exp(-z))
chac = np.maximum(p, 1 - p)
print("cho phép nói 'không chắc':")
for t in (0.5, 0.8, 0.95):
    k = chac >= t
    print(f"  tự tin từ {t}: trả lời"
          f" {k.mean():.2f}, đúng"
          f" {(d == y)[k].mean():.3f}")
```

```text
chung: đúng 0.953, bỏ sót 0.051
tách nhóm:
  A, ban ngày: đúng 0.96
      bỏ sót 0.04, khoảng 95% 0.03 tới 0.05, n=1373
  A, ban đêm : đúng 0.95
      bỏ sót 0.10, khoảng 95% 0.04 tới 0.16, n=91
  B, ban ngày: đúng 0.93
      bỏ sót 0.13, khoảng 95% 0.05 tới 0.21, n=78
  B, ban đêm : đúng 0.77
      bỏ sót 0.60, khoảng 95% 0.40 tới 0.80, n=20
cho phép nói 'không chắc':
  tự tin từ 0.5: trả lời 1.00, đúng 0.953
  tự tin từ 0.8: trả lời 0.90, đúng 0.987
  tự tin từ 0.95: trả lời 0.71, đúng 0.996
```

Con số chung rất đẹp, trong khi nhóm B ban đêm bị bỏ sót hơn một nửa. Nhóm đó chỉ góp hơn 1% dữ liệu nên không kéo nổi trung bình. Khoảng tin cậy của họ rất rộng vì chỉ có 20 ca, nhưng đầu thấp của khoảng ấy vẫn cao hơn hẳn nhóm đông nhất, nên đây không phải chuyện may rủi. Phần cuối: để máy im lặng ở những ca lưng chừng thì phần còn lại đúng hơn rõ rệt.

Khi thấy chênh lệch, đi tìm nguyên nhân theo thứ tự: nhóm đó có đủ ảnh không, nhãn của họ có tệ hơn không, cảm biến có kém với họ không (camera phơi sáng theo da sáng), rồi mới tới mô hình. Thêm dữ liệu đúng nhóm thường hiệu quả nhất.

Có nhiều định nghĩa "công bằng": tỉ lệ bỏ sót bằng nhau, tỉ lệ báo nhầm bằng nhau, hay xác suất có nghĩa như nhau ở mọi nhóm. Khi tỉ lệ thật giữa các nhóm khác nhau, nhìn chung không thể thoả tất cả cùng lúc. Chọn cái nào là câu hỏi về hậu quả, phải bàn với người bị ảnh hưởng, không phải chuyện chỉnh tham số.

## Riêng tư

Ảnh chứa nhiều hơn thứ bạn định dùng: khuôn mặt người qua đường, màn hình máy tính phía sau, vị trí ghi trong EXIF. Vài nguyên tắc:

- **Lấy ít nhất có thể.** Muốn đếm người thì giữ con số, bỏ ảnh.
- **Chạy tại máy** khi được. Ảnh không rời thiết bị thì không rò được từ máy chủ.
- **Che sớm.** Làm mờ mặt và biển số trước khi lưu. Mờ nhẹ có thể bị khôi phục hoặc so khớp được; tô đặc thì chắc hơn.
- **Hỏi và nói rõ.** Người ta biết camera đang làm gì, giữ bao lâu, xoá thế nào.
- **Vector cũng là dữ liệu cá nhân.** Vector khuôn mặt ở bài 30 đủ để nhận ra người.

**Giám sát** cần nói riêng. Cùng một bộ phát hiện có thể tìm trẻ lạc hoặc theo dõi người biểu tình. Trước khi làm, hãy hỏi: ai có quyền xem, có ghi lại ai đã xem không, có cách nào ít xâm phạm hơn mà vẫn được việc không. Có những thứ làm được nhưng không nên làm.

## Deepfake

Bài 39 đã nói về dấu nguồn gốc. Nhìn từ phía phòng thủ: bộ phát hiện ảnh giả học trên công cụ năm ngoái thường kém với công cụ năm nay. Đáng tin hơn là quy trình: xác minh qua kênh thứ hai trước khi chuyển tiền, yêu cầu file gốc, kiểm chữ ký nguồn gốc. Đừng dạy người dùng "nhìn bàn tay sáu ngón": mẹo đó hết hạn rất nhanh.

## Bền với ảnh xấu

**ImageNet-C** (2019) lấy ảnh test sạch rồi làm hỏng theo nhiều kiểu thường gặp: nhiễu, mờ, tuyết, sương, tương phản thấp, nén JPEG, mỗi kiểu năm mức. Tác giả thấy một điều đáng suy nghĩ: từ AlexNet tới ResNet, độ bền tương đối trước ảnh hỏng gần như không đổi. Điểm trên ảnh sạch tăng không kéo độ bền lên tương ứng.

Hãy tự làm bản nhỏ cho bài của mình: lấy tập test, tạo bản tối, mờ, nén mạnh, ống kính bẩn, và báo cả bảng. Tăng cường dữ liệu đa dạng (bài 19) và xương sống học trên dữ liệu rất rộng (bài 34) là hai cách cải thiện chắc ăn nhất.

**Tấn công đối kháng** ở bài 22 không chỉ là chuyện pixel. Người ta in được miếng dán làm biển báo bị nhận sai, hay áo làm bộ phát hiện không thấy người, chịu được góc nhìn và ánh sáng thay đổi. Nếu có ai có lợi khi hệ thống sai (cổng an ninh, lọc nội dung, thanh toán bằng mặt), hãy coi đó là yêu cầu bảo mật, và đừng để một mô hình là lớp chặn duy nhất.

## Biết nói "tôi không chắc"

Mô hình phân loại chó mèo, đưa cho nó cái ghế, nó vẫn trả lời chó hoặc mèo. **Phát hiện lạ** (OOD, out-of-distribution) là nhận ra đầu vào không giống những gì đã học. Các cách từ dễ tới khó:

1. Ngưỡng trên xác suất lớn nhất. Dễ, nhưng mạng hay tự tin cả với thứ lạ.
2. Khoảng cách từ vector đặc trưng tới dữ liệu học, như kho nhớ ở bài 47.
3. Chạy vài mô hình học riêng, xem chúng có đồng ý không.

Rồi phải có chỗ cho câu trả lời đó đi tới: chuyển cho người, xin chụp lại, hoặc dừng an toàn. Một hệ biết chuyển 10% ca khó cho người thường hữu ích hơn một hệ tự trả lời tất cả với điểm cao hơn chút.

## Model card

**Model card** (2018) là trang giấy đi kèm mô hình, anh em với datasheet ở bài 45: dùng cho việc gì, **không** dùng cho việc gì, học từ dữ liệu nào, điểm tách theo nhóm, giới hạn đã biết. Nếu có ô không điền được, đó là việc còn phải làm.

## Danh sách trước khi đưa ra dùng

- Đã đo tách nhóm, có khoảng tin cậy cho nhóm nhỏ chưa?
- Đã thử ảnh tối, mờ, nén, và ảnh không liên quan chưa?
- Khi sai thì ai chịu thiệt, họ khiếu nại ở đâu?
- Có đường cho người xen vào và nút tắt không?
- Ảnh lưu ở đâu, bao lâu, ai xem được?
- Có ai ngoài nhóm làm đã thử phá nó chưa?

## Dễ nhầm

- Bỏ thông tin nhóm ra khỏi dữ liệu rồi cho rằng đã công bằng. Mô hình vẫn suy ra được từ thứ khác, còn bạn thì mất khả năng đo.
- Kết luận từ một nhóm chỉ có 15 ca mà không kèm khoảng tin cậy.
- Coi độ tự tin cao là dấu hiệu ảnh quen thuộc.

## Nhớ nhanh

- Con số trung bình giấu lỗi; luôn tách nhóm.
- Riêng tư tốt nhất là không thu thập; kế đó là chạy tại máy.
- Điểm trên ảnh sạch không nói gì về ảnh xấu; phải tự làm hỏng và đo.
- Cho mô hình quyền nói không chắc, và có người nhận những ca đó.

## Đọc thêm

- [Model Cards](https://arxiv.org/abs/1810.03993)
- [ImageNet-C](https://arxiv.org/abs/1903.12261)
