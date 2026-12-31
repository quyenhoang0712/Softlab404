---
title: "Chấm điểm một mô hình phân loại"
---
Một mô hình soi ảnh da đúng 99%. Nghe tuyệt, cho tới khi biết trong 1000 người chỉ 10 người có bệnh, và mô hình luôn trả lời "không bệnh". Nó đúng 990 lần và bỏ sót tất cả những người cần được tìm ra. Chọn sai thước đo thì mọi công sức sau đó đi sai hướng.

## Ma trận nhầm lẫn

Với hai lớp, mọi dự đoán rơi vào một trong bốn ô:

```text
                 đoán CÓ       đoán KHÔNG
thật CÓ          TP (trúng)    FN (bỏ sót)
thật KHÔNG       FP (báo nhầm) TN (đúng là không)
```

**Accuracy** là `(TP + TN) / tất cả`. Khi một lớp chiếm áp đảo, `TN` khổng lồ che mất mọi thứ khác. Vì thế luôn kèm điểm của kẻ đoán bừa lớp đông nhất để so.

Với nhiều lớp, ma trận có một hàng cho mỗi lớp thật và một cột cho mỗi lớp đoán. Nhìn vào các ô lớn ngoài đường chéo là biết hai lớp nào hay lẫn nhau, thông tin mà một con số tổng không cho được.

## Precision, recall, F1

- **Precision** `= TP / (TP + FP)`: trong những lần báo CÓ, bao nhiêu lần đúng. Thấp nghĩa là hay báo nhầm.
- **Recall** `= TP / (TP + FN)`: trong những ca thật sự CÓ, tìm ra bao nhiêu. Thấp nghĩa là hay bỏ sót.

Hai số kéo nhau. Báo CÓ cho tất cả thì recall bằng 1 và precision chạm đáy. Chỉ báo khi chắc như đinh thì ngược lại.

**F1** gộp hai số bằng trung bình điều hoà: `2 * P * R / (P + R)`. Trung bình điều hoà bị kéo về phía số nhỏ: `P = 1.0, R = 0.1` cho F1 khoảng `0.18`, trong khi trung bình cộng là `0.55` nghe như tạm ổn. F1 không nhìn tới `TN` và ngầm coi hai loại lỗi đáng giá ngang nhau, điều hiếm khi đúng ngoài đời.

## Ngưỡng, ROC và PR

Mô hình trả về một điểm số. Con số `0.5` để cắt thành CÓ và KHÔNG chỉ là mặc định, không phải chân lý. Quét ngưỡng từ cao xuống thấp ta được hai đường cong:

- **ROC**: trục dọc là recall (còn gọi TPR), trục ngang là tỉ lệ báo nhầm `FPR = FP / (FP + TN)`. Diện tích dưới nó là **AUC**. AUC có nghĩa rất gọn: lấy bừa một ca CÓ và một ca KHÔNG, AUC là xác suất ca CÓ được điểm cao hơn. Đoán bừa cho `0.5`.
- **PR**: trục dọc precision, trục ngang recall. Đoán bừa cho precision bằng đúng tỉ lệ lớp CÓ.

Khi lớp CÓ rất hiếm, ROC trông đẹp quá mức. Có 10 ca CÓ và 10,000 ca KHÔNG, báo nhầm 100 ca thì FPR chỉ 1%, gần như dính vào trục. Nhưng dù tìm đủ cả 10 ca, precision chỉ là `10 / 110`, khoảng 9%. Bài toán hiếm thì xem PR. Bài toán cân bằng, hoặc muốn so khả năng xếp hạng không phụ thuộc tỉ lệ, thì ROC ổn.

## Macro, micro, top-5

Với nhiều lớp, **macro** tính điểm từng lớp rồi lấy trung bình, lớp hiếm nặng ngang lớp đông. **Micro** gộp tất cả các lượt đoán rồi tính một lần, lớp đông quyết định. Quan tâm tới lớp hiếm thì báo macro. Tốt nhất là báo cả bảng từng lớp.

**Top-5** tính là đúng nếu đáp án nằm trong 5 lớp điểm cao nhất. Nó ra đời vì ImageNet có 1000 lớp, nhiều lớp rất giống nhau và ảnh có khi chứa nhiều vật. Với bài toán 6 lớp thì top-5 vô nghĩa.

## Xác suất có đáng tin không

Mô hình nói "90%" thì trong 100 lần nói như vậy phải đúng khoảng 90. Được thế gọi là **hiệu chuẩn** tốt (calibrated). Mạng sâu thường quá tự tin.

**ECE** đo chuyện đó: chia các dự đoán vào các ngăn theo độ tự tin, mỗi ngăn lấy chênh lệch giữa độ tự tin trung bình và tỉ lệ đúng, rồi cộng lại theo tỉ trọng của ngăn. Cách sửa đơn giản là **temperature scaling**: chia điểm trước softmax cho một số `T` tìm trên tập val. `T > 1` làm xác suất mềm đi. Thứ tự các lớp không đổi nên accuracy giữ nguyên.

Hiệu chuẩn quan trọng khi con số được dùng để ra quyết định, ví dụ "dưới 80% thì chuyển cho người xem".

## Chọn ngưỡng theo cái giá

Gắn giá cho mỗi loại lỗi rồi chọn ngưỡng có tổng giá nhỏ nhất trên val. Bỏ sót một ca bệnh giá 50, gọi nhầm một người đi khám lại giá 1:

```text
giá(ngưỡng) = 50 * FN + 1 * FP
```

Với xác suất đã hiệu chuẩn, có luôn công thức: báo CÓ khi `p > giá_FP / (giá_FP + giá_FN)`, ở đây là `1 / 51`, khoảng 2%. Rất xa con số 0.5.

## Con số này chắc tới đâu

Tập test 100 ảnh, đúng 90. Lấy 100 ảnh khác có khi được 85 hoặc 94. **Bootstrap** ước lượng độ dao động: bốc lại có hoàn trả 100 ảnh từ chính tập test, tính điểm, lặp 1000 lần, rồi lấy khoảng chứa 95% các kết quả. Hai mô hình hơn nhau 1% trên 100 ảnh thì chưa nói lên điều gì.

```python
import numpy as np

rng = np.random.default_rng(0)
n = 5000
y = (rng.random(n) < 0.03).astype(int)
s = rng.normal(0, 1, n) + 2.0 * y
# xác suất đúng theo Bayes cho dữ liệu này
p = 1 / (1 + np.exp(-(2 * s - 2
                      + np.log(0.03 / 0.97))))

def dem(nguong, y=y, p=p):
    d = p > nguong
    tp = int((d & (y == 1)).sum())
    fp = int((d & (y == 0)).sum())
    fn = int((~d & (y == 1)).sum())
    return tp, fp, fn, len(y) - tp - fp - fn

print("đoán bừa KHÔNG: accuracy"
      f" {(y == 0).mean():.3f}")
for t in (0.5, 0.2, 1 / 51):
    tp, fp, fn, tn = dem(t)
    pr, re = tp / (tp + fp), tp / (tp + fn)
    print(f"ngưỡng {t:.2f}: acc {(tp + tn) / n:.3f}"
          f"  P {pr:.2f}  R {re:.2f}")
    print(f"   F1 {2 * pr * re / (pr + re):.2f}"
          f"  giá {50 * fn + fp}")

co, ko = p[y == 1], p[y == 0]
auc = (co[:, None] > ko[None]).mean()
print(f"AUC: {auc:.3f}")

def ece(p, y, k=10):
    o = np.minimum((p * k).astype(int), k - 1)
    return sum(abs(p[o == i].mean()
                   - y[o == i].mean())
               * (o == i).mean()
               for i in range(k) if (o == i).any())

qua = p ** 3 / (p ** 3 + (1 - p) ** 3)
print(f"ECE gốc {ece(p, y):.3f}, bản quá tự tin"
      f" {ece(qua, y):.3f}")

r = []
for _ in range(1000):
    i = rng.integers(0, n, n)
    tp, _, fn, _ = dem(0.2, y[i], p[i])
    r.append(tp / (tp + fn))
a, b = np.percentile(r, [2.5, 97.5])
print(f"recall ở 0.2, khoảng 95%: {a:.2f}"
      f" tới {b:.2f}")
```

```text
đoán bừa KHÔNG: accuracy 0.969
ngưỡng 0.50: acc 0.975  P 0.76  R 0.27
   F1 0.40  giá 5563
ngưỡng 0.20: acc 0.964  P 0.42  R 0.48
   F1 0.45  giá 4051
ngưỡng 0.02: acc 0.777  P 0.11  R 0.89
   F1 0.20  giá 1947
AUC: 0.928
ECE gốc 0.004, bản quá tự tin 0.021
recall ở 0.2, khoảng 95%: 0.41 tới 0.56
```

Đọc từng dòng: ở ngưỡng 0.5 mô hình có accuracy đẹp nhất nhưng bỏ sót gần ba phần tư số ca. Ngưỡng 0.02 kéo accuracy xuống dưới cả mức đoán bừa, precision rất thấp, vậy mà tổng giá lại nhỏ nhất, vì bỏ sót đắt hơn báo nhầm 50 lần. AUC không đổi theo ngưỡng, nó chỉ nói mô hình xếp hạng khá tốt. Bản bị làm cho quá tự tin có cùng thứ tự điểm nên AUC y nguyên, nhưng ECE cao hơn hẳn. Và khoảng recall rộng như vậy dù có 5000 mẫu, vì số ca CÓ chỉ khoảng 150.

## Dễ nhầm

- Báo accuracy trên dữ liệu lệch mà không kèm mốc đoán bừa.
- Chọn ngưỡng trên tập test. Ngưỡng cũng là siêu tham số, chọn trên val.
- Coi điểm softmax là xác suất thật khi chưa kiểm hiệu chuẩn.
- So hai mô hình mà không tính độ dao động do tập test nhỏ. Số ca CÓ mới là thứ quyết định độ chắc của recall, không phải tổng số ảnh.

## Nhớ nhanh

- Precision: báo có đúng không. Recall: có tìm đủ không.
- Lớp hiếm thì xem đường PR, bảng từng lớp, macro.
- Ngưỡng chọn theo giá của từng loại lỗi, không mặc định 0.5.
- Luôn kèm khoảng tin cậy.

## Đọc thêm

- [Powers: từ precision, recall tới ROC](https://arxiv.org/abs/2010.16061)
- [Foundations of Computer Vision](https://visionbook.mit.edu)
