---
title: "Dict và set: tra cứu tức thì"
---
Danh bạ điện thoại tra theo tên, không ai nhớ "người thứ 37". Trong Python, kiểu tra theo tên đó là **dict**. Dữ liệu gửi đi và nhận về từ hầu hết API AI đều có dạng này.

## Khóa và giá trị

```python
user = {"name": "Lan", "plan": "free"}
print(user["name"])
user["plan"] = "pro"      # sửa
user["tokens"] = 1200     # thêm
print(user)
```

```text
Lan
{'name': 'Lan', 'plan': 'pro', 'tokens': 1200}
```

Lấy khóa không tồn tại bằng ngoặc vuông sẽ báo `KeyError`. Dùng `get` để có giá trị dự phòng:

```python
print(user.get("email"))
print(user.get("email", "chưa có"))
```

```text
None
chưa có
```

Duyệt qua từng cặp:

```python
for key, value in user.items():
    print(key, "→", value)
```

```text
name → Lan
plan → pro
tokens → 1200
```

## Dict lồng nhau: tin nhắn cho mô hình

Đây là hình dạng cuộc trò chuyện mà nhiều API mô hình ngôn ngữ nhận: một list, mỗi phần tử là dict có vai (`role`) và nội dung (`content`).

```python
messages = [
    {"role": "user", "content": "Chào bạn"},
    {"role": "assistant", "content": "Chào!"},
]
messages.append(
    {"role": "user", "content": "RAG là gì?"}
)
print(len(messages))
print(messages[-1]["content"])
```

```text
3
RAG là gì?
```

Đọc `messages[-1]["content"]` từ trái sang: lấy tin cuối, rồi lấy nội dung của nó. Cứ đi từng lớp một thì cấu trúc lồng sâu mấy cũng đọc được.

## Đếm bằng dict

Đếm từ là bước mở đầu của rất nhiều việc xử lý văn bản:

```python
text = "mèo thích cá mèo thích ngủ"
counts = {}
for word in text.split():
    counts[word] = counts.get(word, 0) + 1
print(counts)
```

```text
{'mèo': 2, 'thích': 2, 'cá': 1, 'ngủ': 1}
```

Python có sẵn công cụ cho việc này:

```python
from collections import Counter
print(Counter(text.split()).most_common(2))
```

```text
[('mèo', 2), ('thích', 2)]
```

## Set: không trùng nhau

**Set** là tập các phần tử không lặp, kiểm tra "có trong đó không" rất nhanh:

```python
seen = {"a.txt", "b.txt"}
seen.add("a.txt")        # đã có, bỏ qua
print(len(seen))
print("b.txt" in seen)
print({1, 2, 3} & {2, 3, 4})   # phần chung
```

```text
2
True
{2, 3}
```

Khi gom dữ liệu huấn luyện, set giúp bỏ các mẫu trùng. Nó cũng giúp kiểm tra tập học và tập chấm có lẫn mẫu nào không: phần chung phải rỗng.

## Vì sao tra nhanh

Tìm trong list, Python phải dò từng phần tử. Dict và set dùng **bảng băm** (tính ra chỗ cất từ chính cái khóa), nên trung bình tìm một phát là tới, dù có mười phần tử hay mười triệu. Đổi lại, khóa phải là thứ không sửa được như chuỗi, số hoặc tuple.

## Dễ nhầm

- **`{}` là dict rỗng**, không phải set rỗng. Set rỗng viết là `set()`.
- **Set không giữ thứ tự.** Cần thứ tự thì dùng list; dict thì giữ thứ tự thêm vào.
- **Trùng khóa** thì giá trị sau đè giá trị trước, không báo lỗi.

## Nhớ nhanh

- Dict: tra theo khóa; `get` để tránh `KeyError`.
- Tin nhắn chatbot là list chứa dict.
- Set: bỏ trùng và kiểm tra có mặt thật nhanh.
