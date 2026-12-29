---
title: "Biến, số và chuỗi"
---
Khi gọi một mô hình ngôn ngữ, bạn làm việc với ba thứ hoài: chữ (câu hỏi, câu trả lời), số (giá tiền, số token) và đúng/sai (còn hạn mức không). Bài này học cách cất và biến đổi ba thứ đó.

## Biến là cái nhãn dán lên giá trị

Dấu `=` nghĩa là "gán", không phải "bằng nhau". Mỗi giá trị có một **kiểu** (type):

```python
model = "small"      # str: chuỗi chữ
tokens = 1200        # int: số nguyên
price = 0.5          # float: số thực
ready = True         # bool: đúng/sai
answer = None        # chưa có gì
print(type(tokens), type(price))
```

```text
<class 'int'> <class 'float'>
```

Tên biến viết thường, nối bằng gạch dưới: `max_tokens`, `user_name`. Tên rõ nghĩa giúp bạn của ba tháng sau đỡ khổ.

## Tính toán

```python
print(7 / 2)     # chia ra số thực
print(7 // 2)    # chia lấy phần nguyên
print(7 % 2)     # phần dư
print(2 ** 10)   # lũy thừa
```

```text
3.5
3
1
1024
```

Thử tính tiền một lần gọi mô hình. Giả sử giá là 4 đô cho một triệu token đầu vào:

```python
price_per_million = 4
cost = tokens / 1_000_000 * price_per_million
print(cost)
```

```text
0.0048
```

Dấu gạch dưới trong `1_000_000` chỉ để dễ đọc, máy bỏ qua.

## Chuỗi và f-string

**f-string** là chuỗi có chữ `f` đứng trước, cho phép nhét giá trị vào giữa ngoặc nhọn. Đây là cách bạn sẽ ghép câu lệnh gửi cho mô hình:

```python
name = "Lan"
print(f"Chào {name}, bạn dùng {tokens:,} token")
print(f"Hết {cost:.4f} đô")
```

```text
Chào Lan, bạn dùng 1,200 token
Hết 0.0048 đô
```

`:,` thêm dấu ngăn hàng nghìn, `:.4f` giữ bốn số lẻ. Chuỗi nhiều dòng dùng ba dấu nháy:

```python
question = "RAG là gì?"
prompt = f"""Trả lời ngắn gọn.
Câu hỏi: {question}"""
print(prompt)
```

```text
Trả lời ngắn gọn.
Câu hỏi: RAG là gì?
```

Vài thao tác dùng hằng ngày:

```python
raw = "  Xin CHÀO  "
clean = raw.strip().lower()
print(clean)
print(len(clean))
print("chào" in clean)
print("a,b,c".split(","))
print(clean.replace("xin", "gửi"))
```

```text
xin chào
8
True
['a', 'b', 'c']
gửi chào
```

Các hàm này trả về chuỗi **mới**; `raw` vẫn giữ nguyên.

## Đổi kiểu

Dữ liệu đọc từ file hay bàn phím thường là chữ, muốn tính phải đổi sang số:

```python
text = "42"
print(text + "1")
print(int(text) + 1)
```

```text
421
43
```

## Dễ nhầm

- **`=` và `==`.** Một dấu là gán, hai dấu là so sánh.
- **Số thực không tuyệt đối chính xác.** `0.1 + 0.2` ra `0.30000000000000004`. Khi so số thực, dùng `math.isclose` hoặc làm tròn; tính tiền thật thì dùng `decimal`.
- **Quên gán lại.** Gọi `raw.strip()` mà không cất kết quả thì coi như chưa làm gì.

## Nhớ nhanh

- Bốn kiểu hay gặp: `str`, `int`, `float`, `bool`; `None` là chưa có giá trị.
- f-string ghép chữ với số, định dạng ngay trong ngoặc nhọn.
- Hàm của chuỗi trả về chuỗi mới, không sửa chuỗi cũ.
