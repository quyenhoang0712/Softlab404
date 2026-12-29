---
title: "Tool và agent: cho mô hình tay chân"
---
Mô hình ngôn ngữ chỉ sinh ra chữ. Nó không tự xem được thời tiết hay tra đơn hàng. Ta đưa cho nó danh sách công cụ, nó nói muốn dùng cái nào, còn **code của bạn** mới là bên thực hiện.

## Mô tả công cụ

```python
def get_price(product: str) -> str:
    prices = {"áo": 150_000, "mũ": 80_000}
    if product not in prices:
        return f"Không có sản phẩm: {product}"
    return f"{prices[product]} đồng"
```

Đó là việc thật. Còn đây là bản mô tả gửi cho mô hình:

```python
tools = [{
    "name": "get_price",
    "description": "Tra giá bán của một sản phẩm. "
                   "Dùng khi khách hỏi giá.",
    "input_schema": {
        "type": "object",
        "properties": {"product": {
            "type": "string",
            "description": "Tên hàng, ví dụ: áo"}},
        "required": ["product"],
    },
}]
handlers = {"get_price": get_price}
print(handlers["get_price"](product="mũ"))
```

```text
80000 đồng
```

`description` là thứ mô hình đọc để quyết định có dùng hay không, nên hãy viết rõ như dặn người mới vào làm.

## Vòng lặp agent

**Agent** là mô hình được chạy trong vòng lặp: hỏi mô hình, làm việc nó yêu cầu, đưa kết quả lại, tới khi nó trả lời xong.

```py
import anthropic

client = anthropic.Anthropic()

def run_agent(question, max_turns=5):
    messages = [{"role": "user",
                 "content": question}]
    for _ in range(max_turns):
        r = client.messages.create(
            model="claude-opus-5-6",
            max_tokens=16000,
            tools=tools, messages=messages)
        if r.stop_reason == "end_turn":
            return "".join(b.text for b in r.content
                           if b.type == "text")
        if r.stop_reason != "tool_use":
            raise RuntimeError(r.stop_reason)
        messages += [
            {"role": "assistant",
             "content": r.content},
            {"role": "user",
             "content": use_tools(r)},
        ]
    raise RuntimeError("Quá số lượt cho phép")
```

Phần thực hiện công cụ:

```py
def use_tools(r):
    results = []
    for b in r.content:
        if b.type != "tool_use":
            continue
        try:
            out = handlers[b.name](**b.input)
            bad = False
        except Exception as e:
            out, bad = f"Lỗi: {e}", True
        results.append({
            "type": "tool_result",
            "tool_use_id": b.id,
            "content": out, "is_error": bad})
    return results

print(run_agent("Mũ giá bao nhiêu?"))
```

Đi từng bước với câu "Mũ giá bao nhiêu?":

1. Mô hình trả về `tool_use`: gọi `get_price` với `product="mũ"`.
2. Code của bạn chạy hàm, được "80000 đồng".
3. Bạn gửi kết quả lại, kèm `tool_use_id` để nó biết là trả lời cho lời gọi nào.
4. Mô hình viết câu trả lời cho khách, `stop_reason` là `end_turn`.

Ở đây ta bắt lỗi rộng là có chủ ý: lỗi được đưa lại cho mô hình để nó tìm cách khác, không bị giấu đi. Các thư viện thường có sẵn vòng lặp này, nhưng tự viết một lần sẽ giúp bạn hiểu mọi khung agent.

## Khi nào cần agent

Nếu bạn vẽ được các bước cố định, hãy viết code bình thường và gọi mô hình ở đúng chỗ cần; cách đó rẻ hơn, dễ đoán hơn. Agent hợp khi số bước không biết trước, như tìm lỗi trong một dự án hay nghiên cứu một chủ đề.

## Rào chắn

- Giới hạn số lượt và số tiền.
- Công cụ chỉ đọc thì cho chạy tự do. Công cụ **gửi, xóa, trả tiền** phải có người bấm đồng ý.
- Kiểm tra đầu vào của công cụ như kiểm tra dữ liệu người lạ gửi tới.
- Ghi nhật ký mọi lời gọi để xem lại khi có chuyện.

## Dễ nhầm

- **Đưa cho agent ba chục công cụ na ná nhau.** Nó sẽ chọn nhầm. Ít mà rõ thì hơn.
- **Đưa công cụ "chạy lệnh bất kỳ"** trên máy thật. Nếu cần, phải chạy trong môi trường cách ly.

## Nhớ nhanh

- Mô hình đề nghị, code của bạn thực hiện.
- Agent là vòng lặp có giới hạn quanh mô hình và công cụ.
- Việc khó đảo ngược phải có người duyệt.
