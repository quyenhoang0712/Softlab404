---
title: "Viết gọn kiểu Python"
---
Mở code của một thư viện AI bất kỳ, bạn sẽ gặp những dòng ngắn làm được việc của năm dòng. Bài này giúp bạn đọc hiểu và viết được chúng.

## Comprehension: tạo list trong một dòng

Cách dài:

```python
texts = ["  Chào ", "", " AI  "]
clean = []
for t in texts:
    if t.strip():
        clean.append(t.strip())
print(clean)
```

```text
['Chào', 'AI']
```

Cách gọn, cùng kết quả:

```python
clean = [t.strip() for t in texts if t.strip()]
print(clean)
```

```text
['Chào', 'AI']
```

Đọc theo thứ tự: lấy `t.strip()`, **với mỗi** `t` trong `texts`, **nếu** nó không rỗng. Dict và set cũng làm được:

```python
words = ["mèo", "chó", "mèo", "cá"]
unique = sorted(set(words))
vocab = {w: i for i, w in enumerate(unique)}
print(vocab)
```

```text
{'chó': 0, 'cá': 1, 'mèo': 2}
```

Bạn vừa tạo một **vocabulary** (bảng đổi từ thành số), bước đầu tiên khi cho máy đọc chữ. Thứ tự sắp theo mã ký tự, không hẳn theo từ điển tiếng Việt.

## enumerate và zip

`enumerate` cho cả số thứ tự lẫn phần tử. `zip` ghép nhiều dãy đi song song:

```python
files = ["a.txt", "b.txt"]
for i, name in enumerate(files, start=1):
    print(i, name)

labels = ["mèo", "chó", "mèo"]
preds = ["mèo", "mèo", "mèo"]
right = sum(a == b for a, b in zip(labels, preds))
print(f"Đúng {right}/{len(labels)}")
```

```text
1 a.txt
2 b.txt
Đúng 2/3
```

Đoạn sau chính là cách tính độ chính xác. `True` được tính là 1, `False` là 0, nên cộng lại ra số câu đúng.

## Sắp xếp theo ý mình

Kết quả tìm kiếm cần xếp theo điểm từ cao xuống. Tham số `key` nhận một hàm cho biết lấy gì ra để so:

```python
results = [
    {"doc": "A", "score": 0.4},
    {"doc": "B", "score": 0.9},
    {"doc": "C", "score": 0.7},
]
top = sorted(results, key=lambda r: r["score"],
             reverse=True)[:2]
print([r["doc"] for r in top])
```

```text
['B', 'C']
```

**lambda** là hàm nhỏ không tên, viết trong một dòng. Lấy `[:2]` sau khi sắp giảm dần chính là "top 2", bước cốt lõi của tìm kiếm trong RAG.

## any, all và gộp dict

```python
scores = [0.2, 0.9, 0.6]
print(any(s > 0.8 for s in scores))  # có một cái
print(all(s > 0.1 for s in scores))  # tất cả
default = {"max_tokens": 500, "retry": 2}
print(default | {"retry": 5})   # bên phải thắng
```

```text
True
True
{'max_tokens': 500, 'retry': 5}
```

## Khi nào đừng viết gọn

Comprehension có hai vòng lặp lồng nhau kèm hai điều kiện thì chẳng ai đọc nổi. Quy tắc dễ nhớ: đọc to lên mà phải dừng lại nghĩ thì tách ra vòng `for` thường. Code được đọc nhiều lần hơn được viết.

## Dễ nhầm

- **`zip` dừng ở dãy ngắn nhất** và lặng lẽ bỏ phần thừa. Viết `zip(a, b, strict=True)` để nó báo lỗi khi hai dãy lệch độ dài.
- **Dùng comprehension chỉ để in.** Nó sinh ra để tạo dữ liệu; muốn làm việc gì đó thì dùng `for`.

## Nhớ nhanh

- `[làm_gì for x in dãy if điều_kiện]`.
- `enumerate` cho số thứ tự, `zip` ghép song song.
- `sorted(..., key=..., reverse=True)[:k]` lấy top k.
