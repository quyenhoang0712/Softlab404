---
title: "Lớp và dataclass"
---
Một chatbot phải nhớ lịch sử trò chuyện, tên mô hình, số token đã dùng. Nếu để rời thành năm biến và truyền qua mọi hàm thì rất rối. **Lớp** (class) gom dữ liệu cùng các việc làm trên dữ liệu đó vào một chỗ.

## Lớp đầu tiên

```python
class Chat:
    def __init__(self, system):
        self.system = system
        self.messages = []

    def add(self, role, content):
        self.messages.append(
            {"role": role, "content": content})

    def last(self, n=2):
        return self.messages[-n:]

chat = Chat("Bạn là trợ lý học tập")
chat.add("user", "Chào")
chat.add("assistant", "Chào bạn!")
print(len(chat.messages))
print(chat.last(1)[0]["content"])
```

```text
2
Chào bạn!
```

- `Chat` là bản thiết kế, `chat` là một **đối tượng** làm ra từ nó.
- `__init__` chạy lúc tạo đối tượng, để chuẩn bị dữ liệu ban đầu.
- `self` là chính đối tượng đang được gọi. Khi viết `chat.add(...)`, Python tự đưa `chat` vào chỗ `self`.

Tạo hai đối tượng thì mỗi cái có lịch sử riêng:

```python
other = Chat("Bạn là đầu bếp")
print(len(other.messages))
```

```text
0
```

## dataclass: khi chủ yếu là dữ liệu

Phần lớn lớp trong ứng dụng AI chỉ để chở dữ liệu. `dataclass` viết hộ bạn phần lặp đi lặp lại:

```python
from dataclasses import dataclass, field

@dataclass
class Chunk:
    text: str
    source: str
    score: float = 0.0
    tags: list[str] = field(default_factory=list)

c = Chunk("RAG là...", "bai1.md", score=0.8)
print(c)
print(c == Chunk("RAG là...", "bai1.md", 0.8))
```

```text
Chunk(text='RAG là...', source='bai1.md', score=0.8, tags=[])
True
```

`field(default_factory=list)` tạo list mới cho từng đối tượng, tránh đúng cái bẫy list mặc định ở bài 6. Dòng `@dataclass` bên trên là một **decorator**: nó nhận lớp bạn viết và trả về lớp đã được thêm tính năng.

## Kế thừa, vừa đủ để đọc thư viện

Lớp con nhận mọi thứ của lớp cha rồi thêm hoặc thay một phần:

```python
class LimitedChat(Chat):
    def __init__(self, system, limit):
        super().__init__(system)
        self.limit = limit

    def add(self, role, content):
        super().add(role, content)
        self.messages = self.messages[-self.limit:]

small = LimitedChat("Trợ lý", limit=2)
for text in ["một", "hai", "ba"]:
    small.add("user", text)
print([m["content"] for m in small.messages])
```

```text
['hai', 'ba']
```

`super()` gọi phần của lớp cha. Ở bài 19, bạn sẽ viết mạng nơ-ron bằng cách kế thừa `nn.Module` của PyTorch theo đúng kiểu này.

## Hàm hay lớp?

- Nhận vào, tính, trả ra, không cần nhớ gì: dùng **hàm**.
- Chỉ chở vài trường dữ liệu: dùng **dataclass**.
- Vừa nhớ trạng thái vừa có nhiều việc làm trên nó: dùng **lớp**.

## Dễ nhầm

- **Quên `self`** khi khai báo hàm trong lớp sẽ báo lỗi kiểu "takes 1 positional argument but 2 were given".
- **Khai báo list ngay dưới tên lớp** (không qua `self`) khiến mọi đối tượng dùng chung một list.
- **Kế thừa nhiều tầng** để dùng lại vài dòng code. Thường chỉ cần gọi một hàm chung là đủ.

## Nhớ nhanh

- Lớp gom dữ liệu với việc làm trên nó; `self` là đối tượng hiện tại.
- `@dataclass` cho lớp chở dữ liệu.
- Chưa chắc cần lớp thì cứ viết hàm trước.
