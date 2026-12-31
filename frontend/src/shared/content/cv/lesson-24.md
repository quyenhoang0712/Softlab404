---
title: "Phát hiện vật thể: hộp, IoU, NMS"
---
Phân loại trả lời "trong ảnh có chó". Muốn đếm chó, tránh chó, hay bấm vào con chó thì phải biết nó ở đâu, và có mấy con. **Phát hiện vật thể** trả về một danh sách dài ngắn tuỳ ảnh, mỗi mục gồm ba thứ: hộp bao, lớp, và điểm tin cậy.

Cái khó mới là đầu ra không có kích thước cố định. Ảnh này có 2 vật, ảnh kia có 40. Phần lớn thiết kế trong bài này là để đối phó với điều đó.

## Hộp và các cách ghi

```text
xyxy   : x1, y1, x2, y2      hai góc đối nhau
xywh   : x1, y1, rộng, cao   góc trên trái + cỡ
cxcywh : cx, cy, rộng, cao   tâm + cỡ
```

COCO ghi `xywh`, định dạng YOLO ghi `cxcywh` chia cho cỡ ảnh, còn torchvision dùng `xyxy`. Nhầm định dạng không báo lỗi, hộp chỉ nằm sai chỗ. Việc đầu tiên khi nhận một tập dữ liệu là vẽ hộp lên vài ảnh.

## IoU: hai hộp trùng nhau bao nhiêu

**IoU** (Intersection over Union) là diện tích phần chung chia cho diện tích phần hợp. Bằng 1 khi trùng khít, bằng 0 khi rời nhau.

```text
A = (0, 0, 10, 10)   diện tích 100
B = (5, 0, 15, 10)   diện tích 100
chung = 5 * 10 = 50
hợp   = 100 + 100 - 50 = 150
IoU   = 50 / 150 = 0.33
```

Lệch nửa thân mà chỉ còn 0.33, nên ngưỡng quen dùng 0.5 không dễ như nghe qua. IoU không phụ thuộc cỡ vật tính theo tỉ lệ, nhưng khắt khe với vật nhỏ tính theo pixel: lệch 2 pixel không đáng gì với hộp 200 pixel, còn với hộp 8 pixel thì rất nặng.

## Từ trượt cửa sổ tới Faster R-CNN

Cách ngây thơ: trượt cửa sổ đủ cỡ khắp ảnh và phân loại từng cửa sổ. Đúng về ý, nhưng có hàng trăm nghìn cửa sổ.

**R-CNN** dùng một thuật toán xử lý ảnh cổ điển để đề xuất khoảng hai nghìn vùng có vẻ chứa vật, rồi chạy CNN trên từng vùng. Chính xác hơn hẳn thời trước nhưng chậm, vì hai nghìn lần chạy CNN cho mỗi ảnh.

**Fast R-CNN** nhận ra các vùng chồng lên nhau, tính lại là phí. Nó chạy CNN một lần cho cả ảnh, rồi cắt vùng ngay trên bản đồ đặc trưng. **RoI pooling** chia mỗi vùng thành lưới cố định, ví dụ `7 x 7`, và lấy max trong từng ô, nên vùng to nhỏ gì cũng ra cùng một cỡ để đưa vào lớp sau.

**Faster R-CNN** (2015) thay nốt phần đề xuất vùng bằng một mạng nhỏ, **RPN**, dùng chung bản đồ đặc trưng với phần sau. Nhờ vậy đề xuất vùng gần như miễn phí, và chỉ cần 300 đề xuất cho mỗi ảnh. Đây là kiểu **hai giai đoạn**: tìm vùng trước, phân loại và chỉnh hộp sau.

## Anchor và chuyện gán mẫu

Tại mỗi vị trí trên bản đồ đặc trưng, RPN đặt sẵn vài hộp mẫu với cỡ và tỉ lệ khác nhau, gọi là **anchor**. Mạng không đoán toạ độ từ số không, nó đoán cách chỉnh anchor cho khớp vật:

```text
tx = (cx - cxa) / wa      tw = log(w / wa)
ty = (cy - cya) / ha      th = log(h / ha)
```

Chia cho cỡ anchor để vật to và vật nhỏ có sai số cùng tầm. Lấy log để rộng, cao luôn dương khi đổi ngược lại.

Lúc huấn luyện phải quyết định mỗi anchor chịu trách nhiệm cho cái gì. Đó là **gán mẫu**. Quy tắc hay gặp: IoU với một vật thật từ 0.7 trở lên là dương, dưới 0.3 là âm, ở giữa thì bỏ qua. Cách gán ảnh hưởng tới điểm số nhiều không kém kiến trúc, và nhiều cải tiến về sau chỉ là gán khéo hơn.

Loss có hai phần: phân loại cho mọi mẫu, và hồi quy hộp chỉ cho mẫu dương. Phần hộp dùng Smooth L1, hoặc trực tiếp dùng `1 - IoU` cùng các biến thể.

## Mất cân bằng nền và focal loss

Một ảnh có vài chục nghìn anchor nhưng chỉ vài cái chạm vật. Kiểu hai giai đoạn lọc bớt nhờ RPN. Kiểu một giai đoạn, phân loại thẳng mọi anchor, thì bị nền nhấn chìm: mỗi mẫu nền dễ chỉ góp loss bé xíu, nhưng cả trăm nghìn cái cộng lại vẫn lấn át vài mẫu khó.

**Focal loss** (2017) hạ giá những mẫu đã đoán đúng dễ dàng:

```text
CE = -log(pt)             pt: xác suất lớp đúng
FL = -(1 - pt)^2 * log(pt)

pt = 0.99: CE 0.0101  FL 0.000001   giảm 10000 lần
pt = 0.5 : CE 0.693   FL 0.173      giảm 4 lần
pt = 0.1 : CE 2.303   FL 1.865      gần như giữ
```

Nhờ đó một mạng một giai đoạn đơn giản, RetinaNet, đuổi kịp và vượt độ chính xác của các bộ hai giai đoạn thời ấy.

## FPN: vật to vật nhỏ

Tầng sâu của CNN hiểu nghĩa nhưng thô, tầng nông thì nét nhưng chỉ biết cạnh. Vật nhỏ cần cả hai. **FPN** (2016) đi thêm một đường từ trên xuống: phóng to tầng sâu, cộng với tầng nông cùng cỡ đã qua lớp `1 x 1`. Mọi mức đều vừa có nghĩa vừa có vị trí. Vật nhỏ được tìm ở mức nét, vật lớn ở mức thô. Đây là tháp ảnh của bài 8 dựng ngay trong mạng.

## NMS: một vật, một hộp

Các anchor cạnh nhau cùng thấy một con chó nên cho ra cả chùm hộp. **NMS** (non-maximum suppression) dọn:

1. Xếp các hộp cùng lớp theo điểm giảm dần.
2. Lấy hộp điểm cao nhất, giữ lại.
3. Bỏ mọi hộp còn lại có IoU với nó lớn hơn ngưỡng, ví dụ 0.5.
4. Lặp lại cho tới khi hết.

```python
import numpy as np

def iou(a, B):
    x1 = np.maximum(a[0], B[:, 0])
    y1 = np.maximum(a[1], B[:, 1])
    x2 = np.minimum(a[2], B[:, 2])
    y2 = np.minimum(a[3], B[:, 3])
    c = (np.clip(x2 - x1, 0, None)
         * np.clip(y2 - y1, 0, None))
    sa = (a[2] - a[0]) * (a[3] - a[1])
    sb = ((B[:, 2] - B[:, 0])
          * (B[:, 3] - B[:, 1]))
    return c / (sa + sb - c)

def nms(B, s, nguong):
    con = np.argsort(-s)
    giu = []
    while len(con):
        i, con = con[0], con[1:]
        giu.append(int(i))
        con = con[iou(B[i], B[con]) <= nguong]
    return giu

print("ví dụ trên:", iou(
    np.array([0, 0, 10, 10]),
    np.array([[5, 0, 15, 10]])).round(2))

# 0, 1, 2 là chùm hộp của người A
# 3 là người B đứng sát A, 4 là người C ở xa
B = np.array([[10, 10, 50, 110],
              [12, 8, 52, 108],
              [6, 12, 48, 112],
              [24, 10, 64, 110],
              [200, 20, 240, 120]], float)
s = np.array([0.95, 0.90, 0.70, 0.88, 0.80])
print("IoU của A với các hộp:",
      iou(B[0], B).round(2))
for t in (0.3, 0.6, 0.9):
    print(f"ngưỡng {t}: giữ {nms(B, s, t)}")
```

```text
ví dụ trên: [0.33]
IoU của A với các hộp: [1.   0.87 0.83 0.48 0.  ]
ngưỡng 0.3: giữ [0, 4]
ngưỡng 0.6: giữ [0, 3, 4]
ngưỡng 0.9: giữ [0, 1, 3, 4, 2]
```

Ngưỡng 0.6 cho đúng ba người. Ngưỡng 0.3 xoá nhầm người B, vì B đứng sát A nên hai hộp chồng nhau gần một nửa. Ngưỡng 0.9 thì không dọn được gì. Nếu B đứng sát hơn nữa, sẽ không có ngưỡng nào vừa giữ B vừa bỏ được hộp trùng của A.

Đó là giới hạn gốc rễ của NMS: nó chỉ biết hộp chồng nhau, không biết đó là một vật hay hai. **Soft-NMS** giảm điểm của hộp chồng thay vì xoá hẳn. Bài 25 nói về hướng dứt điểm hơn: dạy mạng tự cho ra mỗi vật một hộp.

## Dễ nhầm

- Chạy NMS chung cho mọi lớp: người ngồi trên xe máy bị hộp xe máy xoá mất. Thường phải chạy riêng từng lớp.
- Đổi cỡ ảnh khi suy luận mà quên đổi hộp ngược về cỡ gốc.
- Lật, cắt ảnh khi tăng cường mà không biến hộp theo.
- Nhầm điểm tin cậy với IoU. Điểm cao không có nghĩa là hộp khít.

## Nhớ nhanh

- Đầu ra là danh sách (hộp, lớp, điểm); IoU = chung / hợp.
- Hai giai đoạn: đề xuất vùng rồi phân loại. Một giai đoạn: đoán thẳng ở mọi vị trí.
- Focal loss trị việc nền quá đông; FPN trị việc vật nhiều cỡ.
- NMS dọn hộp trùng, và hỏng khi hai vật thật sự đứng sát nhau.

## Đọc thêm

- [Faster R-CNN](https://arxiv.org/abs/1506.01497)
- [Feature Pyramid Networks](https://arxiv.org/abs/1612.03144)
- [Focal Loss (RetinaNet)](https://arxiv.org/abs/1708.02002)
