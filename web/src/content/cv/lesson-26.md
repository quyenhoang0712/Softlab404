---
title: "mAP: chấm điểm bộ phát hiện"
---
Bộ phát hiện A tìm ra 9 trên 10 người nhưng thêm 5 hộp vào cột đèn. Bộ B chỉ tìm ra 6 người, không sai cái nào. Cái nào tốt hơn? Câu trả lời đổi theo ngưỡng tin cậy bạn chọn, nên người ta cần một con số tóm tắt mọi ngưỡng. Con số đó là **mAP**, và bạn sẽ gặp nó trong mọi bảng kết quả về phát hiện.

## Thế nào là một dự đoán đúng

Một hộp được tính là đúng (TP) khi cả ba điều kiện thoả:

1. Đúng lớp.
2. IoU với một vật thật từ ngưỡng trở lên, ví dụ 0.5.
3. Vật thật đó chưa bị hộp nào điểm cao hơn nhận mất.

Điều thứ ba rất quan trọng: ba hộp cùng trùm một con chó thì chỉ hộp điểm cao nhất là TP, hai hộp kia là báo nhầm (FP). Vì vậy bỏ NMS mà không có gì thay thế thì điểm rơi thảm. Vật thật không ai nhận là bỏ sót (FN). Không có TN: "không có hộp ở chỗ không có vật" thì đếm bao nhiêu cũng được, nên phát hiện không dùng accuracy hay ROC.

## Từ danh sách tới đường PR

Làm cho từng lớp một. Gom dự đoán của **mọi** ảnh test, xếp theo điểm giảm dần, rồi đi từ trên xuống. Sau mỗi dự đoán, tính precision và recall của tất cả những gì đã đi qua. Ví dụ có 4 vật thật và 6 dự đoán:

```text
hạng điểm đúng? TP FP  precision    recall
1    0.95  x    1  0   1/1 = 1.00   1/4 = 0.25
2    0.90  x    2  0   2/2 = 1.00   2/4 = 0.50
3    0.80  -    2  1   2/3 = 0.67   0.50
4    0.70  x    3  1   3/4 = 0.75   3/4 = 0.75
5    0.50  -    3  2   3/5 = 0.60   0.75
6    0.40  -    3  3   3/6 = 0.50   0.75
```

Recall chỉ tăng. Precision lên xuống răng cưa. Để khỏi phụ thuộc vào răng cưa, ta **làm phẳng**: precision tại recall `r` lấy bằng precision lớn nhất ở mọi recall từ `r` trở lên. Ở đây recall 0.5 giữ 1.00, còn recall 0.75 là 0.75.

**AP** là diện tích dưới đường đã làm phẳng:

```text
từ 0    tới 0.50: 0.50 * 1.00 = 0.50
từ 0.50 tới 0.75: 0.25 * 0.75 = 0.1875
từ 0.75 tới 1.00: không tới được = 0
AP = 0.6875
```

Vật thật thứ tư không ai tìm ra nên phần cuối mất trắng: AP phạt cả báo nhầm lẫn bỏ sót. **mAP** là trung bình AP của mọi lớp.

## AP50, AP75 và AP của COCO

Kèm theo ngưỡng IoU là một cái tên:

- **AP50**: ngưỡng 0.5, dễ tính về vị trí.
- **AP75**: ngưỡng 0.75, hộp phải khít.
- **AP50:95**: trung bình của mười ngưỡng 0.50, 0.55, ..., 0.95. COCO gọi đơn giản là **AP** và dùng làm điểm chính. Nó thưởng cho hộp chính xác.

Hai con số này rất khác nhau. Một mô hình có AP50 là 70 thì AP50:95 có thể chỉ khoảng 50. So hai bài báo mà lẫn hai loại là sai từ đầu. COCO còn tính AP theo cỡ vật: nhỏ (diện tích dưới `32 * 32` pixel), vừa, lớn (trên `96 * 96`). Hãy luôn nhìn AP vật nhỏ nếu bài của bạn có vật nhỏ.

Chi tiết nữa: COCO không tính diện tích liên tục mà lấy precision tại 101 mức recall cách đều rồi chia trung bình, nên số của code tự viết lệch chút xíu so với thư viện. Khi công bố thì dùng thư viện chuẩn.

## Tự tính bằng code

Ba ảnh, một lớp, có đủ các kiểu lỗi:

```python
import numpy as np

that = {"a": [(10, 10, 50, 50), (60, 60, 90, 90)],
        "b": [(20, 20, 80, 80)],
        "c": [(5, 5, 25, 25)]}
# ảnh, điểm, hộp
doan = [("a", .95, (11, 11, 51, 51)),
        ("b", .90, (28, 26, 86, 84)),
        ("a", .85, (13, 9, 53, 49)),
        ("a", .70, (60, 62, 92, 92)),
        ("c", .60, (50, 50, 70, 70)),
        ("c", .30, (12, 5, 32, 25))]

def iou(a, b):
    w = min(a[2], b[2]) - max(a[0], b[0])
    h = min(a[3], b[3]) - max(a[1], b[1])
    c = max(w, 0) * max(h, 0)
    s = sum((r[2] - r[0]) * (r[3] - r[1])
            for r in (a, b))
    return c / (s - c)

def ap(nguong, noi=False):
    da = {k: [False] * len(v)
          for k, v in that.items()}
    dung = []
    for anh, d, hop in sorted(
            doan, key=lambda t: -t[1]):
        v = [iou(hop, t) for t in that[anh]]
        j = int(np.argmax(v))
        ok = v[j] >= nguong and not da[anh][j]
        if ok:
            da[anh][j] = True
        elif noi:
            ly = ("trùng" if v[j] >= nguong
                  else "lệch" if v[j] > 0.1
                  else "nền")
            print(f"  sai: ảnh {anh}, điểm {d},"
                  f" IoU {v[j]:.2f}, {ly}")
        dung.append(ok)
    tp = np.cumsum(dung)
    n = sum(map(len, that.values()))
    r = tp / n
    p = tp / np.arange(1, len(dung) + 1)
    p = np.maximum.accumulate(p[::-1])[::-1]
    return np.sum(np.diff(np.r_[0, r]) * p)

print("lỗi ở ngưỡng 0.5:")
print(f"AP50 = {ap(0.5, True):.3f}")
print(f"AP75 = {ap(0.75):.3f}")
muc = np.arange(0.5, 0.96, 0.05)
tb = np.mean([ap(t) for t in muc])
print(f"AP50:95 = {tb:.3f}")
```

```text
lỗi ở ngưỡng 0.5:
  sai: ảnh a, điểm 0.85, IoU 0.82, trùng
  sai: ảnh c, điểm 0.6, IoU 0.00, nền
  sai: ảnh c, điểm 0.3, IoU 0.48, lệch
AP50 = 0.688
AP75 = 0.375
AP50:95 = 0.438
```

Thứ tự đúng sai giống hệt ví dụ tính tay nên AP50 ra đúng 0.6875. Lên ngưỡng 0.75, hộp ở ảnh b không đủ khít nên bị tính sai và điểm tụt gần một nửa.

## Phân tích lỗi: chỗ nào đáng sửa

Một con số AP không nói bạn nên làm gì tiếp. Hãy chia lỗi thành năm loại:

| Loại lỗi | Dấu hiệu | Thử |
|---|---|---|
| Lệch vị trí | đúng lớp, IoU từ 0.1 tới 0.5 | loss hộp, ảnh lớn hơn, kiểm nhãn |
| Nhầm lớp | hộp khít, sai lớp | thêm ảnh hai lớp hay lẫn |
| Trùng | vật đã có hộp khác nhận | chỉnh NMS |
| Nền | không chạm vật nào | thêm ảnh nền khó, không có vật |
| Bỏ sót | vật không ai nhận | xem cỡ vật, độ che, ánh sáng |

Rồi mở 50 lỗi nặng nhất ra xem bằng mắt. Rất hay gặp trường hợp mô hình đúng còn nhãn sai, hoặc người gắn nhãn bỏ sót.

## mAP cao mà vẫn hỏng

- mAP gộp mọi ngưỡng, còn khi chạy thật bạn chọn **một** ngưỡng. Hãy báo thêm precision và recall tại ngưỡng đó.
- mAP là trung bình các lớp. Lớp người đi bộ kém có thể bị lớp ô tô che đi.
- mAP không biết giá của lỗi. Bỏ sót một đứa trẻ sát đầu xe và bỏ sót một người ở xa trăm mét đếm như nhau.
- Với video, hộp nhấp nháy từng khung vẫn cho mAP tốt nhưng rất khó dùng.

## Dễ nhầm

- Lọc bỏ hộp điểm dưới 0.5 trước khi tính mAP. Phần đuôi recall cao bị cắt, điểm thấp giả. Khi tính mAP nên giữ cả hộp điểm rất thấp.
- Tính AP từng ảnh rồi lấy trung bình. Phải gộp dự đoán của mọi ảnh trong một lớp rồi mới xếp hạng.
- So AP50 của bài này với AP50:95 của bài kia.

## Nhớ nhanh

- Đúng = đúng lớp + đủ IoU + vật chưa bị ai nhận.
- AP = diện tích dưới đường PR đã làm phẳng; mAP = trung bình các lớp.
- AP của COCO là trung bình mười ngưỡng từ 0.50 tới 0.95.
- Luôn kèm phân tích lỗi và số đo tại đúng ngưỡng sẽ dùng.

## Đọc thêm

- [Microsoft COCO](https://arxiv.org/abs/1405.0312)
- [Computer Vision: Algorithms and Applications](https://szeliski.org/Book)
