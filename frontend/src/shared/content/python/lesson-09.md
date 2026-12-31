---
title: "Lỗi: đọc hiểu và xử lý"
---
Mạng rớt, file thiếu, mô hình trả về chữ thay vì JSON. Ứng dụng AI gặp lỗi mỗi ngày; điều phân biệt kỹ sư giỏi là đọc lỗi nhanh và cho chương trình đứng dậy đúng cách.

## Đọc traceback từ dưới lên

Khi lỗi, Python in ra **traceback** (dấu vết các lệnh gọi), rút gọn thì trông như sau:

```text
Traceback (most recent call last):
  File "app.py", line 5, in <module>
    print(average([]))
  File "app.py", line 2, in average
    return sum(numbers) / len(numbers)
ZeroDivisionError: division by zero
```

Dòng cuối là loại lỗi và lý do. Ngay trên nó là chỗ xảy ra. Đi ngược lên nữa là ai đã gọi. Phần lớn trường hợp, đọc đúng dòng cuối và số dòng là đủ sửa.

| Lỗi | Thường là do |
| --- | --- |
| `NameError` | Gõ sai tên biến |
| `TypeError` | Sai kiểu dữ liệu |
| `KeyError` | Dict không có khóa đó |
| `IndexError` | Vượt quá độ dài list |
| `ModuleNotFoundError` | Chưa cài thư viện |

## try, except

```python
import json

def parse_reply(text):
    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        print("Không phải JSON, vị trí", e.pos)
        return None

print(parse_reply('{"ok": true}'))
print(parse_reply("Dạ đây ạ: {}"))
```

```text
{'ok': True}
Không phải JSON, vị trí 0
None
```

Chỉ bắt đúng loại lỗi bạn biết cách xử lý. Viết `except:` trống sẽ nuốt luôn cả lỗi gõ sai tên biến, và bạn mất hàng giờ đi tìm.

## Thử lại có giới hạn

Lỗi mạng thường tự hết sau vài giây. Đây là mẫu thử lại kinh điển (ở đây dùng hàm giả để thấy nó chạy):

```python
import time

calls = 0
def flaky():
    global calls
    calls += 1
    if calls < 3:
        raise ConnectionError("rớt mạng")
    return "xong"
```

Hàm giả này hỏng hai lần đầu, lần thứ ba mới xong. Còn đây là phần thử lại:

```python
def with_retry(job, tries=4, wait=0.01):
    for i in range(tries):
        try:
            return job()
        except ConnectionError as e:
            if i == tries - 1:
                raise          # hết lượt
            print(f"Lần {i + 1}: {e}, thử lại")
            time.sleep(wait * 2 ** i)

print(with_retry(flaky))
```

```text
Lần 1: rớt mạng, thử lại
Lần 2: rớt mạng, thử lại
xong
```

`raise` không kèm gì nghĩa là ném lại đúng lỗi vừa bắt. Chỉ thử lại với lỗi tạm thời. Sai mật khẩu hay sai dữ liệu thì thử trăm lần vẫn sai.

## Tự báo lỗi sớm

```python
def split_batches(items, size):
    if size <= 0:
        raise ValueError(f"size phải > 0: {size}")
    return [items[i:i + size]
            for i in range(0, len(items), size)]

try:
    split_batches([1, 2, 3], 0)
except ValueError as e:
    print("Lỗi:", e)
```

```text
Lỗi: size phải > 0: 0
```

Báo lỗi ngay ở cửa vào, kèm giá trị sai, tốt hơn để chương trình chạy tiếp rồi hỏng ở một nơi xa lắc.

## Dễ nhầm

- **Bắt lỗi rồi im lặng.** `except Exception: pass` biến lỗi rõ ràng thành kết quả sai âm thầm. Ít nhất hãy ghi lại nhật ký.
- **Nhét quá nhiều vào `try`.** Chỉ đặt đúng dòng có thể lỗi, để biết chắc lỗi từ đâu ra.
- **Thử lại hành động không lặp được**, như trừ tiền hay gửi email. Lần đầu có thể đã thành công mà bạn chưa nhận được trả lời.

## Nhớ nhanh

- Đọc traceback từ dòng cuối lên.
- Bắt đúng loại lỗi, đừng bắt tất cả.
- Thử lại có giới hạn, chờ tăng dần, chỉ với lỗi tạm thời.
