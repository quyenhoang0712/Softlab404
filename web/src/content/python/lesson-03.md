---
title: "List và tuple: dãy có thứ tự"
---
Một cuộc trò chuyện với chatbot là dãy tin nhắn. Một tập dữ liệu là dãy mẫu. Một vector là dãy số. Trong Python, dãy như thế thường nằm trong **list**.

## Tạo, lấy, thêm, bớt

```python
scores = [0.9, 0.4, 0.7]
print(scores[0])     # phần tử đầu
print(scores[-1])    # phần tử cuối
print(len(scores))
```

```text
0.9
0.7
3
```

Python đếm từ 0, nên phần tử thứ ba nằm ở vị trí 2. Số âm đếm ngược từ cuối.

```python
scores.append(0.95)   # thêm vào cuối
scores.sort(reverse=True)
print(scores)
last = scores.pop()   # lấy ra phần tử cuối
print(last, scores)
```

```text
[0.95, 0.9, 0.7, 0.4]
0.4 [0.95, 0.9, 0.7]
```

## Cắt lát

Cú pháp `[đầu:cuối]` lấy từ vị trí đầu tới **trước** vị trí cuối:

```python
words = ["tôi", "học", "Python", "mỗi", "ngày"]
print(words[0:2])
print(words[2:])     # từ vị trí 2 tới hết
print(words[-2:])    # hai phần tử cuối
```

```text
['tôi', 'học']
['Python', 'mỗi', 'ngày']
['mỗi', 'ngày']
```

Cắt lát rất hay dùng khi làm chatbot. Mô hình chỉ đọc được lượng chữ có hạn, nên ta giữ vài tin gần nhất:

```python
history = ["tin 1", "tin 2", "tin 3", "tin 4"]
recent = history[-3:]
print(recent)
```

```text
['tin 2', 'tin 3', 'tin 4']
```

Cũng nhờ cắt lát, ta chia dữ liệu thành từng lô (**batch**) để xử lý dần:

```python
data = [1, 2, 3, 4, 5, 6, 7]
size = 3
for start in range(0, len(data), size):
    print(data[start:start + size])
```

```text
[1, 2, 3]
[4, 5, 6]
[7]
```

`range(0, 7, 3)` cho lần lượt 0, 3, 6. Vòng `for` sẽ học kỹ ở bài 5.

## Hai nhãn, một list

Gán list cho biến khác **không** tạo bản sao. Cả hai tên cùng chỉ vào một list:

```python
a = [1, 2]
b = a
b.append(3)
print(a)

c = a.copy()     # bản sao thật
c.append(99)
print(a, c)
```

```text
[1, 2, 3]
[1, 2, 3] [1, 2, 3, 99]
```

Đây là lỗi âm thầm hay gặp nhất của người mới. Khi cần giữ bản gốc, hãy `copy()`.

## Tuple: dãy không đổi

**Tuple** dùng ngoặc tròn và không sửa được sau khi tạo. Nó hợp với nhóm giá trị luôn đi cùng nhau, như kích thước ảnh:

```python
image_size = (640, 480)
width, height = image_size   # tách ra
print(width, height)
```

```text
640 480
```

Kích thước của mảng số (**shape**) trong NumPy và PyTorch cũng là dạng tuple, bạn sẽ gặp ở bài 15.

## Dễ nhầm

- **Lấy quá vị trí cuối** báo `IndexError`. Riêng cắt lát thì không báo lỗi mà chỉ trả về ít hơn.
- **`scores = scores.sort()`** làm mất list, vì `sort()` sửa tại chỗ và trả về `None`. Muốn list mới, dùng `sorted(scores)`.
- **Tuple một phần tử** phải có dấu phẩy: `(5,)`. Viết `(5)` chỉ là số 5.

## Nhớ nhanh

- Vị trí đếm từ 0, `-1` là phần tử cuối.
- `[a:b]` lấy tới trước `b`.
- `b = a` là hai tên cho một list; muốn bản riêng thì `copy()`.
