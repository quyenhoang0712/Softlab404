---
title: "Type hints và Pydantic"
---
Mô hình ngôn ngữ trả về chữ, còn chương trình cần số, ngày tháng, danh sách. Giữa hai bên phải có người gác cổng kiểm tra. Trong Python, người gác cổng phổ biến nhất là **Pydantic**.

## Type hints: ghi chú kiểu dữ liệu

```python
def top_k(scores: list[float],
          k: int = 3) -> list[float]:
    return sorted(scores, reverse=True)[:k]

print(top_k([0.2, 0.9, 0.5], k=2))
```

```text
[0.9, 0.5]
```

Đọc là: nhận list số thực và một số nguyên, trả về list số thực. Python **không** tự chặn khi bạn đưa sai kiểu; ghi chú này để người đọc hiểu nhanh và để trình soạn code gợi ý, cảnh báo sớm.

Vài cách ghi hay gặp:

| Cách ghi | Nghĩa |
| --- | --- |
| `str \| None` | Chuỗi hoặc không có |
| `dict[str, int]` | Khóa chuỗi, giá trị số |
| `Literal["a", "b"]` | Chỉ một trong các giá trị này |

## Pydantic: kiểm tra thật lúc chạy

Khai báo hình dạng dữ liệu bạn mong đợi, Pydantic sẽ kiểm tra giùm:

```python
from typing import Literal
from pydantic import BaseModel, Field

class Ticket(BaseModel):
    title: str
    priority: Literal["low", "high"]
    hours: float = Field(gt=0)
    tags: list[str] = []

t = Ticket(title="Lỗi đăng nhập",
           priority="high", hours="1.5")
print(t.hours, type(t.hours))
print(t.model_dump())
```

```text
1.5 <class 'float'>
{'title': 'Lỗi đăng nhập', 'priority': 'high', 'hours': 1.5, 'tags': []}
```

Chuỗi `"1.5"` được đổi thành số thực, vì nó đúng là một số. Còn dữ liệu sai thì bị chặn, kèm lý do rõ ràng:

```python
from pydantic import ValidationError

bad = ('{"title": "A", "priority": "gấp", '
       '"hours": -1}')
try:
    Ticket.model_validate_json(bad)
except ValidationError as e:
    for err in e.errors():
        print(err["loc"], err["type"])
```

```text
('priority',) literal_error
('hours',) greater_than
```

Cả hai lỗi được báo một lượt: `priority` không nằm trong danh sách, `hours` không lớn hơn 0. Bạn có thể gửi chính thông báo này lại cho mô hình và yêu cầu nó sửa.

## Vì sao AI Engineer dùng nó khắp nơi

Từ lớp trên, Pydantic sinh ra **JSON Schema** (bản mô tả hình dạng dữ liệu theo chuẩn chung):

```python
schema = Ticket.model_json_schema()
print(schema["required"])
print(schema["properties"]["priority"]["enum"])
```

```text
['title', 'priority', 'hours']
['low', 'high']
```

Nhiều API mô hình nhận bản mô tả này để ép câu trả lời đúng dạng (bài 21), để khai báo công cụ (bài 24). FastAPI cũng dùng nó kiểm tra yêu cầu gửi tới (bài 25). Học một lần, dùng ba nơi.

## Pydantic hay dataclass?

Dữ liệu do chính code bạn tạo ra: dataclass là đủ và nhẹ. Dữ liệu từ **bên ngoài** vào (người dùng, file, API, mô hình): dùng Pydantic.

## Dễ nhầm

- **Tưởng type hint chặn được lỗi.** Gọi `top_k("abc")` vẫn chạy và ra kết quả vô nghĩa.
- **Đúng dạng chưa phải đúng sự thật.** Pydantic bảo đảm `hours` là số dương, không bảo đảm con số đó đúng.
- **Tự động đổi kiểu làm bạn bất ngờ.** Muốn nghiêm ngặt, dùng `StrictInt` hoặc bật chế độ strict.

## Nhớ nhanh

- Type hint giúp người đọc và công cụ; không kiểm tra lúc chạy.
- Pydantic kiểm tra thật, báo mọi lỗi một lượt.
- Dữ liệu từ ngoài vào phải qua Pydantic.
