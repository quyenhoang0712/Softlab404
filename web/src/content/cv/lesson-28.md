---
title: "Từng vật một: instance, panoptic và SAM"
---
Ảnh có ba con mèo nằm đè lên nhau trên thảm. Phân đoạn ngữ nghĩa ở bài 27 tô cả ba thành một mảng "mèo". Muốn cắt riêng con ở giữa ra thì cần nhiều hơn thế.

## Ba kiểu phân đoạn trên cùng một ảnh

```text
                    ba con mèo      thảm, tường
ngữ nghĩa           một mảng mèo    tô đủ
từng vật (instance) mèo1 mèo2 mèo3  bỏ qua
toàn cảnh           mèo1 mèo2 mèo3  tô đủ
(panoptic)
```

Người ta chia thế giới thành hai loại: **vật** (things) đếm được như mèo, xe, người, và **chất** (stuff) không đếm được như trời, cỏ, đường. Phân đoạn từng vật chỉ lo loại đầu, và các mask được phép chồng nhau. Phân đoạn toàn cảnh lo cả hai, mỗi pixel thuộc đúng một mảnh.

## Mask R-CNN

**Mask R-CNN** (2017) lấy Faster R-CNN và thêm một nhánh: với mỗi hộp, đoán một mask nhỏ `28 x 28` cho từng lớp. Phân loại, chỉnh hộp và vẽ mask chạy song song. Mỗi lớp có mask riêng với sigmoid nên các lớp không giành pixel của nhau; nhánh phân loại chọn dùng mask nào.

Chi tiết quyết định là **RoIAlign**. Hãy xem RoIPool ở bài 24 làm gì với một hộp bắt đầu tại pixel 107 trên bản đồ thu nhỏ 16 lần:

```text
107 / 16 = 6.69
RoIPool : làm tròn 6   -> 6 * 16 = 96, lệch 11 px
RoIAlign: giữ 6.69, nội suy giữa các ô
```

Với phân loại, lệch 11 pixel không sao. Với mask thì hỏng mép. RoIAlign bỏ mọi phép làm tròn, lấy mẫu tại toạ độ thực bằng nội suy song tuyến của bài 8. Một thay đổi nhỏ, nhưng thiếu nó thì mask luôn lệch.

Đánh giá phân đoạn từng vật dùng đúng AP của bài 26, chỉ thay IoU của hộp bằng IoU của mask.

## PQ: chấm điểm toàn cảnh

**PQ** (panoptic quality, 2018) chấm cho từng lớp. Một mảnh đoán và một mảnh thật được ghép nếu IoU lớn hơn 0.5. Vì các mảnh không chồng nhau, mỗi mảnh thật chỉ có tối đa một mảnh như vậy, nên không cần xếp hạng hay ghép tối ưu.

```text
        tổng IoU của các cặp đã ghép
PQ = -----------------------------------
        TP + 0.5 * FP + 0.5 * FN

PQ = SQ * RQ
SQ = IoU trung bình của các cặp ghép (tô khít không)
RQ = TP / (TP + 0.5*FP + 0.5*FN)   (tìm đủ không)
```

`RQ` chính là F1 của bài 23. Tách đôi như thế cho biết nên sửa chuyện tìm vật hay chuyện tô mép.

```python
import numpy as np

that = np.zeros((12, 24), int)
that[2:8, 2:8] = 1       # mèo 1
that[2:8, 8:14] = 2      # mèo 2, dính mèo 1
that[4:10, 17:22] = 3    # mèo 3

tot = np.zeros_like(that)
tot[2:8, 2:9] = 1        # hơi lấn sang mèo 2
tot[2:8, 9:14] = 2
tot[4:9, 17:22] = 3

gop = np.where(that == 2, 1, that)
thua = tot.copy()
thua[10:12, 0:5] = 4     # thêm một con ma

def pq(doan):
    ious, a, b = [], set(), set()
    for i in np.unique(doan[doan > 0]):
        for j in np.unique(that[that > 0]):
            d, t = doan == i, that == j
            v = (d & t).sum() / (d | t).sum()
            if v > 0.5:
                ious.append(v)
                a.add(i)
                b.add(j)
    tp = len(ious)
    fp = len(np.unique(doan[doan > 0])) - len(a)
    fn = len(np.unique(that[that > 0])) - len(b)
    sq = np.mean(ious) if tp else 0
    rq = tp / (tp + fp / 2 + fn / 2)
    return sq, rq, sq * rq

for ten, d in [("gần đúng", tot),
               ("thêm con ma", thua),
               ("gộp mèo 1 và 2", gop)]:
    sq, rq, q = pq(d)
    dung = ((d > 0) == (that > 0)).mean()
    print(ten)
    print(f"  SQ {sq:.2f}, RQ {rq:.2f}, PQ {q:.2f}"
          f" | pixel mèo đúng {dung:.2f}")
```

```text
gần đúng
  SQ 0.84, RQ 1.00, PQ 0.84 | pixel mèo đúng 0.98
thêm con ma
  SQ 0.84, RQ 0.86, PQ 0.72 | pixel mèo đúng 0.95
gộp mèo 1 và 2
  SQ 1.00, RQ 0.40, PQ 0.40 | pixel mèo đúng 1.00
```

Bản "gộp" tô đúng từng pixel mèo, vậy mà PQ tệ nhất: nó coi hai con là một. Mảnh gộp có IoU đúng bằng 0.5 với mỗi con nên không ghép được với con nào. Bản "thêm con ma" tô vẫn khít như cũ, SQ không đổi, chỉ RQ tụt vì có một báo nhầm. Hai con số tách nhau chỉ thẳng ra loại lỗi.

## Một kiến trúc cho cả ba

Trước đây mỗi kiểu phân đoạn có một dòng mạng riêng. **Mask2Former** (2021) nhìn cả ba thành một bài: đoán một tập các cặp (mask, lớp). Nó dùng truy vấn như DETR ở bài 25, mỗi truy vấn cho ra một mask và một lớp. "Trời" là một mask, "mèo 2" cũng là một mask, khác nhau ở cách hiểu chứ không ở cách làm.

Mẹo chính là **attention có mặt nạ**: ở mỗi lớp, truy vấn chỉ được nhìn vào vùng mask mà lớp trước nó vừa đoán, thay vì cả ảnh. Nhờ vậy nó tập trung vào vật của mình.

## SAM: phân đoạn theo gợi ý

Các mô hình trên chỉ biết những lớp đã học. **SAM** (**Segment Anything**, 2023) bỏ hẳn khái niệm lớp. Bạn đưa một **gợi ý**, có thể là một điểm bấm, một hộp hay một mask thô, và nó trả về mask của vật ở đó.

Cấu tạo chia theo chi phí. Bộ mã hoá ảnh rất nặng nhưng chỉ chạy một lần cho mỗi ảnh. Bộ mã hoá gợi ý và bộ giải mã mask rất nhẹ, chạy lại mỗi lần bạn bấm. Vì thế dùng tương tác mới mượt.

Bấm vào áo của một người thì bạn muốn cái áo, hay cả người? Gợi ý vốn mơ hồ, nên SAM trả về vài mask kèm điểm tự đánh giá để bạn chọn. Nó học từ hơn 1 tỉ mask trên 11 triệu ảnh, phần lớn do chính mô hình tạo ra trong một vòng lặp: mô hình gợi ý, người sửa, huấn luyện lại, rồi để mô hình tự làm.

**SAM 2** (2024) mở sang video bằng một **bộ nhớ**: mask của các khung trước được cất lại, khung mới hỏi bộ nhớ đó để biết vật đã đi đâu. Bấm một lần ở khung đầu, vật được bám qua cả đoạn. Bấm thêm khi nó trượt.

**SAM 3** (2025) nhận **khái niệm**: một cụm danh từ ngắn như "xe buýt trường học màu vàng", hoặc một ảnh mẫu, và trả về mọi vật khớp cùng mã số riêng cho từng vật, trên cả ảnh lẫn video. Nó tách câu hỏi "có khái niệm này trong ảnh không" khỏi câu hỏi "ở đâu", giúp bớt báo nhầm.

## Dùng SAM để gắn nhãn nhanh

Vẽ tay một mask mất cả phút, bấm một điểm mất vài giây. Quy trình hay dùng:

1. Bộ phát hiện hoặc người đưa hộp, SAM cho mask.
2. Người duyệt từng mask, sửa bằng cách bấm thêm điểm trong và điểm ngoài.
3. Huấn luyện mô hình nhỏ, nhanh, biết đúng lớp của bạn.

Bước 2 không được bỏ. SAM hay hụt ở vật mảnh như dây điện, vật trong suốt, mép mờ trong ảnh y tế, và nó không biết quy ước của bạn, ví dụ quai cốc có tính là cốc không. Hãy tự vẽ tay một tập nhỏ rồi đo mIoU của SAM trên đó trước khi tin.

## Dễ nhầm

- Dùng phân đoạn ngữ nghĩa rồi tách bằng thành phần liên thông để đếm. Chỉ được khi vật không bao giờ chạm nhau.
- Nghĩ SAM biết vật đó là gì. Bản 1 và 2 chỉ trả mask, không có tên lớp.
- So PQ của hai bài khi danh sách lớp khác nhau.

## Nhớ nhanh

- Ngữ nghĩa: lớp cho pixel. Instance: từng vật đếm được. Panoptic: cả hai, không chồng.
- Mask R-CNN = Faster R-CNN + nhánh mask + RoIAlign không làm tròn.
- `PQ = SQ * RQ`: tô khít nhân tìm đủ.
- SAM: gợi ý vào, mask ra; SAM 2 thêm bộ nhớ cho video; SAM 3 tìm theo khái niệm.

## Đọc thêm

- [Mask R-CNN](https://arxiv.org/abs/1703.06870)
- [Panoptic Segmentation](https://arxiv.org/abs/1801.00868)
- [Segment Anything](https://arxiv.org/abs/2304.02643)
- [SAM 3](https://arxiv.org/abs/2511.16719)
