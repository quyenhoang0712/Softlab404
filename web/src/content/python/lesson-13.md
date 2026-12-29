---
title: "Generator và with: làm dần, dọn sạch"
---
Khi chatbot gõ chữ ra từng chút thay vì bắt bạn chờ cả đoạn, đó là **streaming**. Phía sau nó là một ý rất đẹp của Python: tạo ra từng phần tử lúc cần, không tạo sẵn tất cả.

## yield: trả dần từng phần

```python
def countdown(n):
    while n > 0:
        yield n
        n -= 1

for x in countdown(3):
    print(x)
```

```text
3
2
1
```

Hàm có `yield` là một **generator**. Mỗi lần bên ngoài cần, nó chạy tới `yield`, đưa ra một giá trị rồi dừng ngay tại đó, chờ lần sau chạy tiếp. Mô phỏng chatbot gõ chữ:

```python
def fake_stream(text):
    for word in text.split():
        yield word + " "

for piece in fake_stream("Xin chào bạn nhé"):
    print(piece, end="|")
print()
```

```text
Xin |chào |bạn |nhé |
```

Tham số `end` của `print` thay dấu xuống dòng bằng thứ khác.

## Tiết kiệm bộ nhớ

Generator giúp xử lý file khổng lồ như một dây chuyền, mỗi lúc chỉ giữ một mẫu:

```python
def read_rows(lines):
    for line in lines:
        yield line.strip()

def keep_long(rows, minimum):
    for row in rows:
        if len(row) >= minimum:
            yield row

lines = ["hi\n", "xin chào\n", "ok\n", "tạm biệt\n"]
print(list(keep_long(read_rows(lines), 5)))
```

```text
['xin chào', 'tạm biệt']
```

Thay `lines` bằng một file đang mở là đoạn này chạy được với file hàng chục GB. `list(...)` ở cuối mới thực sự kéo dữ liệu chạy qua.

Viết gọn như comprehension nhưng dùng ngoặc tròn cũng ra generator:

```python
total = sum(len(line) for line in lines)
print(total)
```

```text
24
```

## Chia lô bằng generator

```python
def batches(items, size):
    batch = []
    for item in items:
        batch.append(item)
        if len(batch) == size:
            yield batch
            batch = []
    if batch:
        yield batch      # phần lẻ cuối

print(list(batches(range(5), 2)))
```

```text
[[0, 1], [2, 3], [4]]
```

Khác cách cắt lát ở bài 3, hàm này nhận được cả nguồn không biết trước độ dài.

## with: luôn dọn dẹp

Bạn đã dùng `with` để mở file. Nó bảo đảm phần dọn dẹp luôn chạy, dù có lỗi. Tự viết một cái để đo thời gian:

```python
import time
from contextlib import contextmanager

@contextmanager
def timer(name):
    start = time.perf_counter()
    try:
        yield
    finally:
        took = time.perf_counter() - start
        print(name, "xong,", took < 1)

with timer("tính tổng"):
    sum(range(1000))
```

```text
tính tổng xong, True
```

Phần trước `yield` chạy lúc vào, phần trong `finally` chạy lúc ra. Ở đây chỉ in `took < 1` (dưới một giây) để máy nào cũng ra giống nhau; khi dùng thật hãy in `took`.

## Dễ nhầm

- **Generator chỉ đi được một lượt.** Lặp lần hai sẽ không ra gì. Cần dùng lại thì cất vào `list`.
- **Gọi hàm generator mà không lặp** thì chưa dòng nào bên trong chạy, kể cả dòng báo lỗi.
- **`list(...)` trên nguồn vô hạn** sẽ treo máy.

## Nhớ nhanh

- `yield` đưa ra từng giá trị rồi tạm dừng.
- Generator hợp với file lớn, streaming, chia lô.
- `with` bảo đảm đóng file, trả kết nối, dừng đồng hồ.
