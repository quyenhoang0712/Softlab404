---
title: "YOLO, DETR và phát hiện thời gian thực"
---
Camera chạy 30 khung mỗi giây thì mỗi khung chỉ có 33 mili giây, tính cả đọc ảnh và vẽ kết quả. Bộ phát hiện hai giai đoạn ở bài 24 khó vừa chỗ đó. Hai dòng mô hình trong bài này đi tới tốc độ thực bằng hai con đường khác nhau: đoán thẳng một lần, và đoán thẳng một tập hợp.

## YOLO: nhìn một lần

**YOLO** (2015) coi phát hiện là bài hồi quy: ảnh vào, hộp ra, một lần chạy mạng. Chia ảnh thành lưới `7 x 7`. Ô nào chứa **tâm** của vật thì ô đó chịu trách nhiệm. Mỗi ô đoán vài hộp, độ tin cậy của từng hộp và xác suất các lớp:

```text
lưới 7 x 7, mỗi ô 2 hộp, 20 lớp:
7 * 7 * (2 * 5 + 20) = 1470 số
5 số mỗi hộp: x, y, rộng, cao, độ tin cậy
```

Bản gốc chạy 45 khung mỗi giây. Vì mạng nhìn cả ảnh cùng lúc nên nó ít nhầm nền thành vật hơn cách cắt vùng, đổi lại hộp kém khít hơn. Điểm yếu lộ ngay trong thiết kế: mỗi ô chỉ có một bộ xác suất lớp, nên một đàn chim nhỏ có nhiều con rơi vào một ô là bó tay.

Các bản sau sửa dần những chỗ đó. Dự đoán ở nhiều mức phân giải kiểu FPN để bắt vật nhỏ. Dùng anchor cho dễ học, rồi sau lại bỏ anchor. Đổi cách gán mẫu, đổi loss hộp sang họ IoU, tăng cường dữ liệu mạnh như ghép bốn ảnh vào một. Tên YOLO giờ là cả một họ do nhiều nhóm khác nhau làm, nên số phiên bản không phải là một dòng thẳng.

## Bỏ anchor: FCOS

Anchor phải chọn cỡ, tỉ lệ, số lượng, và chọn sai thì điểm tụt. **FCOS** (2019) đoán theo từng điểm: mỗi vị trí nằm trong một vật thì đoán bốn khoảng cách tới bốn mép hộp.

```text
trái = x - x1      phải = x2 - x
trên = y - y1      dưới = y2 - y
```

Điểm ở sát mép vật thường cho hộp xấu, nên FCOS đoán thêm một điểm **centerness** cho biết vị trí gần tâm tới đâu, rồi nhân vào điểm tin cậy để NMS loại hộp xấu trước. Đơn giản hơn, ít siêu tham số hơn, và không thua. Nhiều bản YOLO gần đây cũng bỏ anchor.

## DETR: đoán một tập hợp

Tất cả các mô hình trên vẫn cho ra hộp trùng và cần NMS. **DETR** (2020) hỏi: sao không dạy mạng cho ra đúng danh sách cuối cùng?

CNN rút đặc trưng, bộ mã hoá Transformer cho các vị trí trao đổi. Bộ giải mã nhận một số cố định vector học được, gọi là **truy vấn vật thể** (object query), thường là 100. Mỗi truy vấn hỏi khắp ảnh bằng attention và trả lời "tôi giữ vật này" hoặc "không có gì". Các truy vấn nhìn thấy nhau nên có thể chia việc, không giành cùng một vật.

Khi huấn luyện, làm sao biết truy vấn nào phải khớp với vật thật nào? Danh sách không có thứ tự. DETR dùng **ghép cặp hai phía** (bipartite matching): tính giá của mọi cặp (dự đoán, vật thật), rồi tìm cách ghép một đối một có **tổng** giá nhỏ nhất bằng thuật toán **Hungarian**. Vật thật được ghép với đúng một dự đoán. Các dự đoán thừa phải học trả lời "không có gì". Hộp trùng bị phạt ngay trong loss, nên không cần NMS.

```python
from itertools import permutations
import numpy as np

# hàng: dự đoán, cột: vật thật
# giá = sai lớp + lệch hộp, càng nhỏ càng tốt
gia = np.array([[0.20, 0.30, 0.90],
                [0.25, 0.80, 0.85],
                [0.70, 0.75, 0.40],
                [0.60, 0.65, 0.70]])

def tham_lam(g):
    g, cap = g.copy(), []
    for _ in range(g.shape[1]):
        i, j = np.unravel_index(g.argmin(), g.shape)
        cap.append((int(i), int(j)))
        g[i, :] = np.inf
        g[:, j] = np.inf
    return cap

def toi_uu(g):
    n, m = g.shape
    tot = min(permutations(range(n), m),
              key=lambda p: g[p, range(m)].sum())
    return [(i, j) for j, i in enumerate(tot)]

for ten, f in [("tham lam", tham_lam),
               ("tối ưu  ", toi_uu)]:
    cap = f(gia)
    tong = sum(gia[i, j] for i, j in cap)
    print(ten, sorted(cap), f"tổng {tong:.2f}")
```

```text
tham lam [(0, 0), (2, 2), (3, 1)] tổng 1.25
tối ưu   [(0, 1), (1, 0), (2, 2)] tổng 0.95
```

Tham lam vơ cặp rẻ nhất trước, nên dự đoán 1 mất vật nó hợp nhất và vật 1 phải nhận một cặp đắt. Cách tối ưu chịu trả thêm một chút ở cặp đầu để tổng nhỏ hơn. Dự đoán 3 không được ghép, nó sẽ học trả lời "không có gì".

Code trên thử mọi hoán vị nên chỉ dùng được cho vài hộp. Thuật toán Hungarian cho cùng kết quả trong thời gian tăng theo luỹ thừa ba của số hộp. Bạn sẽ gặp lại nó khi theo dõi vật ở bài 32.

DETR bản đầu ngang Faster R-CNN về cả độ chính xác lẫn tốc độ trên COCO, nhưng cần học rất lâu và kém với vật nhỏ. Các bản sau chữa hai chỗ này bằng attention chỉ nhìn vài điểm thay vì toàn ảnh và cho truy vấn khởi đầu tốt hơn.

## Hai dòng gặp nhau

**RT-DETR** (2023) chỉ ra NMS vừa tốn thời gian vừa làm kết quả phụ thuộc ngưỡng, và làm bộ mã hoá đủ nhẹ để DETR chạy thời gian thực: bản R50 đạt 53.1% AP trên COCO ở 108 khung mỗi giây trên GPU T4. Có thể bớt lớp giải mã để chạy nhanh hơn mà không phải huấn luyện lại.

Bên kia, **YOLO26** (2025) bỏ NMS khỏi bước suy luận, nhắm tới thiết bị nhỏ, và làm chung một khung cho phát hiện, phân đoạn, tư thế, hộp xoay, phân loại.

**RF-DETR** (2025) bắt đầu từ mạng tiền huấn luyện, tinh chỉnh trên dữ liệu của bạn rồi thử hàng nghìn cấu hình nhanh chậm khác nhau mà không phải huấn luyện lại từng cái. Tác giả báo cáo bản lớn nhất là bộ phát hiện thời gian thực đầu tiên vượt 60 AP trên COCO.

## Phát hiện bằng chữ

Mô hình ở trên chỉ biết các lớp đã học. **Grounding DINO** (2023) nhận cả ảnh lẫn chữ, ví dụ "mũ bảo hộ màu vàng", và trả về hộp. Nó trộn hai luồng ảnh và chữ ở nhiều chỗ: khi làm giàu đặc trưng, khi chọn truy vấn, khi giải mã. Nó đạt 52.5 AP trên COCO mà không học ảnh nào của COCO.

Cách dùng thực dụng: để mô hình mở như vậy gắn nhãn nháp cho vài nghìn ảnh, người sửa lại, rồi huấn luyện một mô hình nhỏ và nhanh chỉ biết đúng các lớp bạn cần.

## Chọn mô hình thế nào

1. **Độ trễ trên máy thật**, tính cả tiền xử lý và NMS. Con số FPS trên trang giới thiệu là của GPU khác.
2. **Cỡ vật.** Vật nhỏ hơn khoảng 16 pixel thì tăng độ phân giải đầu vào hoặc cắt ảnh thành mảnh, thường có ích hơn đổi mô hình.
3. **Cảnh đông.** Vật chồng nhau nhiều thì ưu tiên loại không cần NMS.
4. **Giấy phép.** Có kho mã cho dùng thương mại thoải mái, có kho buộc bạn mở mã nguồn hoặc mua giấy phép. Đọc trước khi viết dòng code đầu tiên, và kiểm cả giấy phép của trọng số.
5. **Đo trên ảnh của bạn.** Hơn nhau 1 AP trên COCO không nói gì về kho hàng nhà bạn.

## Dễ nhầm

- Nghĩ số phiên bản YOLO lớn hơn thì chắc chắn tốt hơn cho bài toán của mình.
- So FPS đo ở batch 32 với độ trễ của từng ảnh. Bài 46 nói kỹ hai thứ này.
- Tưởng DETR không có hộp trùng vì mạng thông minh. Đó là nhờ loss ghép một đối một.

## Nhớ nhanh

- YOLO: ô chứa tâm vật chịu trách nhiệm, một lần chạy ra hết.
- FCOS: bỏ anchor, đoán khoảng cách tới bốn mép.
- DETR: truy vấn cố định, ghép cặp tối ưu, không cần NMS.
- Chọn theo độ trễ đo thật, cỡ vật và giấy phép.

## Đọc thêm

- [You Only Look Once](https://arxiv.org/abs/1506.02640)
- [DETR](https://arxiv.org/abs/2005.12872)
- [RT-DETR](https://arxiv.org/abs/2304.08069)
- [RF-DETR](https://arxiv.org/abs/2511.09554)
