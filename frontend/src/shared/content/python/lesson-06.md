---
title: "Hàm: đóng gói việc hay làm"
---
Bạn chép một đoạn code lần thứ hai là lúc nên viết hàm. **Hàm** là một việc có tên: đưa vào nguyên liệu, nhận lại kết quả, bên trong làm gì thì chỉ viết một lần.

## Định nghĩa và gọi

```python
def estimate_cost(tokens, price):
    """Tiền cho số token, giá theo 1 triệu."""
    return tokens / 1_000_000 * price

print(estimate_cost(500_000, 4))
print(estimate_cost(20_000, 4))
```

```text
2.0
0.08
```

`tokens` và `price` là **tham số**. `return` trả kết quả ra ngoài và kết thúc hàm. Dòng chữ trong ba dấu nháy là **docstring**, mô tả hàm làm gì. Khi xây agent ở bài 24, chính phần mô tả sẽ cho mô hình biết khi nào nên gọi hàm.

## Giá trị mặc định và gọi theo tên

```python
def build_prompt(question, tone="thân thiện",
                 max_words=50):
    return (f"Trả lời {tone}, tối đa "
            f"{max_words} từ: {question}")

print(build_prompt("AI là gì?"))
print(build_prompt("AI là gì?", max_words=20))
```

```text
Trả lời thân thiện, tối đa 50 từ: AI là gì?
Trả lời thân thiện, tối đa 20 từ: AI là gì?
```

Gọi theo tên (`max_words=20`) dễ đọc hơn hẳn việc nhớ thứ tự, nhất là hàm nhiều tham số.

## Trả về nhiều giá trị

```python
def min_max(numbers):
    return min(numbers), max(numbers)

low, high = min_max([3, 9, 1])
print(low, high)
```

```text
1 9
```

## Tham số gom: *args và **kwargs

Đôi khi bạn muốn nhận bao nhiêu tham số cũng được, hoặc chuyển tiếp chúng cho hàm khác:

```python
def call_model(prompt, **options):
    print(prompt, options)

settings = {"max_tokens": 100, "stream": True}
call_model("Chào", **settings)
```

```text
Chào {'max_tokens': 100, 'stream': True}
```

`**settings` bung dict thành các tham số có tên. Bạn sẽ thấy cách viết này khắp nơi trong thư viện AI.

## Hàm cũng là giá trị

Có thể đưa hàm vào dict rồi gọi theo tên. Đây chính là cách một agent chọn công cụ:

```python
def add(a, b):
    return a + b

def multiply(a, b):
    return a * b

tools = {"add": add, "multiply": multiply}
print(tools["multiply"](6, 7))
```

```text
42
```

## Biến trong và ngoài hàm

Biến tạo trong hàm chỉ sống trong hàm đó. Hàm tốt nhận mọi thứ qua tham số và trả kết quả bằng `return`, không lén sửa biến bên ngoài. Hàm như vậy dễ kiểm thử và dùng lại.

## Dễ nhầm

- **Dùng list làm giá trị mặc định.** List đó chỉ được tạo một lần và dùng chung cho mọi lần gọi:

```python
def remember(item, box=[]):
    box.append(item)
    return box

print(remember("a"))
print(remember("b"))   # vẫn còn "a"!
```

```text
['a']
['a', 'b']
```

Cách đúng là viết `box=None`, rồi trong hàm nếu `box is None` thì tạo list mới.

- **Quên `return`.** Hàm vẫn chạy nhưng trả về `None`.
- **In thay vì trả về.** `print` chỉ hiện lên màn hình; code khác không dùng lại được.

## Nhớ nhanh

- Mỗi hàm làm một việc, tên là động từ rõ nghĩa.
- Tham số mặc định không bao giờ là list hay dict.
- Hàm là giá trị: cất vào dict, truyền cho hàm khác đều được.
