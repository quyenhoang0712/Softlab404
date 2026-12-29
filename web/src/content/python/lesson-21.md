---
title: "Bắt mô hình trả lời đúng khuôn"
---
"Dạ, theo em thì hóa đơn này khoảng 250 nghìn ạ!" Người đọc thì hiểu, còn chương trình cần `{"total": 250000}`. Bài này biến lời nói thành dữ liệu dùng được.

## Khai báo khuôn bằng Pydantic

```python
from typing import Literal
from pydantic import BaseModel

class Invoice(BaseModel):
    shop: str
    total: int
    currency: Literal["VND", "USD"]
    items: list[str]
```

## Để API ép khuôn giúp

Nhiều hãng hỗ trợ **structured output**: bạn đưa khuôn, câu trả lời sẽ theo đúng khuôn đó.

```py
import anthropic

client = anthropic.Anthropic()
text = "Quán Ba Tèo: phở 60k, trà đá 5k, tổng 65k"
response = client.messages.parse(
    model="claude-opus-5-6",
    max_tokens=16000,
    messages=[{"role": "user",
               "content": f"Rút hóa đơn: {text}"}],
    output_format=Invoice,
)
if response.stop_reason != "end_turn":
    raise RuntimeError(response.stop_reason)
invoice = response.parsed_output
print(invoice.shop, invoice.total)
```

`parsed_output` là đối tượng `Invoice` đã kiểm tra. Vẫn phải xem `stop_reason` trước, vì câu trả lời bị cắt hoặc bị từ chối thì không có dữ liệu dùng được.

## Khi không có sẵn: hỏi, kiểm, hỏi lại

Với mô hình không hỗ trợ ép khuôn, bạn tự làm vòng kiểm tra. Mô hình giả dưới đây lần đầu trả lời sai:

```python
from pydantic import ValidationError

replies = [
    '{"shop": "Ba Tèo", "total": "65k", '
    '"currency": "VND", "items": ["phở"]}',
    '{"shop": "Ba Tèo", "total": 65000, '
    '"currency": "VND", "items": ["phở"]}',
]

def fake_ask(messages):
    return replies[len(messages) // 2]
```

Vòng kiểm tra:

```python
def extract(text, ask, tries=3):
    messages = [{"role": "user", "content": text}]
    for _ in range(tries):
        reply = ask(messages)
        try:
            return Invoice.model_validate_json(reply)
        except ValidationError as e:
            why = e.errors()[0]
            print("Sai ở", why["loc"], "- hỏi lại")
            messages += [
                {"role": "assistant",
                 "content": reply},
                {"role": "user",
                 "content": f"Sửa lỗi: {why['msg']}"},
            ]
    raise RuntimeError("Hỏi mãi vẫn sai khuôn")

print(extract("phở 65k ở Ba Tèo", fake_ask).total)
```

```text
Sai ở ('total',) - hỏi lại
65000
```

Gửi lại đúng thông báo lỗi giúp mô hình sửa trúng chỗ. Vòng lặp có giới hạn, và hết lượt thì báo lỗi rõ ràng.

## Đúng khuôn chưa phải đúng nghĩa

Khuôn bảo đảm `total` là số nguyên, không bảo đảm nó đúng. Hãy thêm luật của nghiệp vụ:

```python
def check(invoice: Invoice) -> list[str]:
    problems = []
    if invoice.total <= 0:
        problems.append("tổng tiền phải dương")
    if not invoice.items:
        problems.append("không có món nào")
    return problems

print(check(Invoice(shop="A", total=0,
                    currency="VND", items=[])))
```

```text
['tổng tiền phải dương', 'không có món nào']
```

Hóa đơn nào có vấn đề thì chuyển cho người xem, đừng để tự động đi tiếp.

## Thiết kế khuôn dễ trúng

- Tên trường rõ nghĩa: `total_vnd` hơn `t`.
- Dùng `Literal` khi chỉ có vài lựa chọn.
- Cho phép thiếu: `phone: str | None`. Nếu bắt buộc mà tài liệu không có, mô hình dễ bịa ra cho đủ.
- Khuôn phẳng dễ đúng hơn khuôn lồng nhiều tầng.

## Dễ nhầm

- **Tách JSON bằng cách cắt chuỗi** rồi tin luôn. Luôn đưa qua Pydantic.
- **Nhờ mô hình tính tổng.** Hãy để nó đọc từng món, còn phép cộng để Python làm.

## Nhớ nhanh

- Khai báo khuôn bằng Pydantic, dùng tính năng ép khuôn nếu có.
- Sai thì gửi lại lỗi cho mô hình sửa, có giới hạn lần.
- Kiểm tra thêm luật nghiệp vụ; ca đáng ngờ đưa người xem.
