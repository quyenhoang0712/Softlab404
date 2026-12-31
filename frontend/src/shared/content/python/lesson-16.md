---
title: "Vector: đo hai câu giống nhau cỡ nào"
---
Gõ "xe bị hỏng" mà tìm ra được bài "sửa ô tô", dù không trùng chữ nào. Bí quyết là **embedding**: mô hình đổi mỗi câu thành một dãy số sao cho câu gần nghĩa có dãy số gần nhau. Phần còn lại chỉ là phép tính vài dòng.

## Tích vô hướng

Nhân từng cặp rồi cộng lại:

```python
import numpy as np

a = np.array([1, 2, 3])
b = np.array([2, 0, 1])
print(a @ b)      # 1*2 + 2*0 + 3*1
```

```text
5
```

Hai vector càng cùng hướng (và càng dài) thì số này càng lớn.

## Cosine: chỉ quan tâm hướng

Để độ dài không làm lệch kết quả, ta chia cho độ dài hai vector. Đó là **cosine similarity** (độ giống theo góc): 1 là cùng hướng, 0 là vuông góc, −1 là ngược hướng.

```python
def cosine(a, b):
    return a @ b / (np.linalg.norm(a)
                    * np.linalg.norm(b))

cat = np.array([0.9, 0.1, 0.0])
kitten = np.array([0.8, 0.2, 0.1])
car = np.array([0.0, 0.2, 0.9])
print(round(cosine(cat, kitten), 3))
print(round(cosine(cat, car), 3))
```

```text
0.984
0.024
```

Ba vector trên do mình bịa ra để minh họa. Embedding thật có hàng trăm tới hàng nghìn chiều, và do mô hình học được chứ không ai đặt tay.

## Tìm kiếm trên cả kho

Đưa mọi vector về độ dài 1, khi đó cosine chỉ còn là tích vô hướng. Một phép nhân `@` chấm điểm toàn bộ kho:

```python
names = ["mèo con", "ô tô", "chó"]
docs = np.array([[0.8, 0.2, 0.1],
                 [0.0, 0.2, 0.9],
                 [0.6, 0.5, 0.1]])

def normalize(x):
    return x / np.linalg.norm(
        x, axis=-1, keepdims=True)

scores = normalize(docs) @ normalize(cat)
order = np.argsort(-scores)[:2]
for i in order:
    print(names[i], round(float(scores[i]), 3))
```

```text
mèo con 0.984
chó 0.827
```

`docs` có shape `(3, 3)`, vector hỏi `(3,)`, nên kết quả là `(3,)`: mỗi tài liệu một điểm. `argsort` trả về **vị trí** theo thứ tự tăng, thêm dấu trừ để thành giảm dần. Bạn vừa viết xong phần lõi của một công cụ tìm kiếm ngữ nghĩa. Kho vài chục nghìn tài liệu vẫn chạy tốt cách này; lớn hơn nhiều mới cần cơ sở dữ liệu vector.

## Softmax: đổi điểm thành xác suất

Mô hình ngôn ngữ chấm điểm cho từng token có thể đứng tiếp theo. **Softmax** đổi các điểm đó thành những số dương có tổng bằng 1:

```python
def softmax(x):
    e = np.exp(x - np.max(x))   # tránh tràn số
    return e / e.sum()

words = ["phở", "bún", "xe"]
logits = np.array([2.0, 1.0, -1.0])
p = softmax(logits)
for w, prob in zip(words, p):
    print(w, round(float(prob), 3))
```

```text
phở 0.705
bún 0.259
xe 0.035
```

Điểm gốc gọi là **logits**. Khi bạn nghe nói tới "temperature", đó là chia logits cho một số trước khi softmax: số nhỏ làm mô hình chọn chắc tay hơn, số lớn làm nó phóng khoáng hơn.

```python
print(softmax(logits / 0.5).round(3))
print(softmax(logits / 2.0).round(3))
```

```text
[0.879 0.119 0.002]
[0.547 0.331 0.122]
```

Không phải API nào cũng cho chỉnh temperature; một số mô hình mới đã bỏ tham số này.

## Dễ nhầm

- **Coi điểm cosine như phần trăm đúng.** 0,8 với mô hình này chưa chắc giống 0,8 với mô hình khác. Hãy thử trên dữ liệu của bạn rồi mới đặt ngưỡng.
- **Trộn embedding của hai mô hình.** Chúng ở hai không gian khác nhau, so với nhau là vô nghĩa. Đổi mô hình thì phải tính lại cả kho.
- **Gần nghĩa không phải là đúng.** "Được nghỉ" và "không được nghỉ" có thể rất gần nhau.

## Nhớ nhanh

- Embedding đổi câu thành vector; gần nghĩa thì gần hướng.
- Chuẩn hóa độ dài rồi thì cosine chính là `@`.
- Softmax đổi điểm thành xác suất cộng lại bằng 1.
