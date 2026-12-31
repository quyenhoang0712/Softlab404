---
title: "Rẽ nhánh và vòng lặp"
---
Chương trình hữu ích phải biết quyết định ("hết hạn mức thì dừng") và lặp lại ("xử lý từng tài liệu"). Hai việc đó là `if` và `for`.

## if, elif, else

```python
score = 0.72
if score >= 0.8:
    print("Chắc chắn")
elif score >= 0.5:
    print("Cần người xem lại")
else:
    print("Bỏ qua")
```

```text
Cần người xem lại
```

Python xét từ trên xuống và dừng ở điều kiện đúng đầu tiên. Nối điều kiện bằng `and`, `or`, `not`:

```python
tokens, limit = 900, 1000
is_admin = False
if tokens < limit or is_admin:
    print("Cho chạy")
print(0 < tokens < limit)   # so sánh kép
```

```text
Cho chạy
True
```

Những thứ "rỗng" được coi là sai: `0`, `""`, `[]`, `{}`, `None`. Nhờ vậy ta viết gọn:

```python
docs = []
if not docs:
    print("Không tìm thấy tài liệu nào")
```

```text
Không tìm thấy tài liệu nào
```

## for: đi qua từng phần tử

```python
total = 0
for price in [10, 20, 30]:
    total += price      # total = total + price
print(total)

for i in range(3):      # 0, 1, 2
    print("lần", i)
```

```text
60
lần 0
lần 1
lần 2
```

`continue` bỏ qua lượt này, `break` thoát hẳn vòng lặp:

```python
lines = ["xin chào", "", "tạm biệt", "STOP", "x"]
for line in lines:
    if not line:
        continue
    if line == "STOP":
        break
    print(line)
```

```text
xin chào
tạm biệt
```

## while: lặp tới khi đủ

Dùng `while` khi chưa biết phải lặp bao nhiêu lần, ví dụ thử lại khi mạng lỗi. Mỗi lần chờ lâu gấp đôi lần trước:

```python
attempt = 0
wait = 1
while attempt < 3:
    attempt += 1
    print(f"Lần {attempt}, chờ {wait} giây")
    wait *= 2
```

```text
Lần 1, chờ 1 giây
Lần 2, chờ 2 giây
Lần 3, chờ 4 giây
```

Kiểu chờ tăng dần này gọi là **exponential backoff**, gần như ứng dụng gọi API nào cũng cần. Luôn đặt giới hạn số lần, nếu không vòng lặp có thể chạy mãi và tốn tiền thật.

## match: nhiều nhánh theo giá trị

```python
role = "assistant"
match role:
    case "user":
        print("Người dùng nói")
    case "assistant":
        print("Mô hình nói")
    case _:
        print("Vai lạ")
```

```text
Mô hình nói
```

`case _` bắt mọi trường hợp còn lại.

## Dễ nhầm

- **Xóa phần tử của list trong lúc đang lặp qua nó** khiến vòng lặp nhảy cóc. Hãy tạo list mới chứa thứ muốn giữ.
- **`range(5)` dừng ở 4**, không phải 5.
- **So với `None`** thì viết `x is None`, đừng viết `if not x` khi số 0 cũng là giá trị hợp lệ.

## Nhớ nhanh

- `if` dừng ở nhánh đúng đầu tiên.
- `for` khi có sẵn dãy; `while` khi lặp tới lúc đủ điều kiện, luôn có giới hạn.
- Dãy rỗng, số 0 và `None` đều được coi là sai.
