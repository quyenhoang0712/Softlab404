---
title: "Gọi mô hình ngôn ngữ bằng code"
---
Từ đây bạn bắt đầu làm đúng việc của AI Engineer: gửi câu hỏi tới một mô hình lớn chạy trên máy chủ của người khác, nhận câu trả lời, và ghép nó vào sản phẩm của mình.

## Một lần gọi gồm những gì

- **Khóa API**: cho biết ai trả tiền (bài 10).
- **Tên mô hình**: mô hình mạnh hơn thường đắt và chậm hơn.
- **messages**: cuộc trò chuyện, là list các dict như ở bài 4.
- **max_tokens**: trần độ dài câu trả lời.

**Token** là mẩu chữ mà mô hình đọc, có thể là một từ hoặc một phần của từ. Tiền tính theo token gửi vào và token nhận về, giá khác nhau.

## Lần gọi đầu tiên

Ví dụ dưới dùng Claude của Anthropic; các hãng khác tên hàm khác đi chút ít nhưng ý tưởng giống nhau. Cài bằng `pip install anthropic`, đặt khóa vào biến môi trường `ANTHROPIC_API_KEY`, rồi:

```py
import anthropic

client = anthropic.Anthropic()  # tự đọc khóa

response = client.messages.create(
    model="claude-opus-5-6",
    max_tokens=16000,
    system="Bạn là gia sư, trả lời ngắn gọn.",
    messages=[{"role": "user",
               "content": "RAG là gì?"}],
)
for block in response.content:
    if block.type == "text":
        print(block.text)
print(response.stop_reason)
print(response.usage.input_tokens,
      response.usage.output_tokens)
```

`system` là chỉ dẫn nền: vai trò, giọng điệu, quy tắc. `response.content` là một list nhiều khối, vì ngoài chữ còn có thể có phần suy nghĩ hay lời gọi công cụ. Hãy luôn xem `stop_reason`: `end_turn` là nói xong, `max_tokens` là bị cắt giữa chừng, `refusal` là mô hình từ chối.

Tên mô hình và giá thay đổi theo thời gian, nên hãy xem trang tài liệu của hãng trước khi dùng.

## Mô hình không nhớ gì cả

Mỗi lần gọi là một lần mới tinh. Muốn nó nhớ, bạn phải gửi lại cả cuộc trò chuyện. Vòng lặp chat tối giản, ở đây dùng hàm giả để chạy được không cần khóa:

```python
def fake_model(messages):
    first = messages[0]["content"]
    n = len(messages)
    return f"({n} tin) Bạn mở đầu: {first}"

history = []

def chat(text, ask=fake_model):
    history.append({"role": "user", "content": text})
    reply = ask(history)
    history.append(
        {"role": "assistant", "content": reply})
    return reply

print(chat("Mình tên Lan"))
print(chat("Mình tên gì?"))
```

```text
(1 tin) Bạn mở đầu: Mình tên Lan
(3 tin) Bạn mở đầu: Mình tên Lan
```

Lần hai gửi đi ba tin. Trò chuyện càng dài, mỗi lượt càng tốn token, nên các ứng dụng thật phải cắt bớt hoặc tóm tắt phần cũ.

## Hiện chữ dần dần

```py
with client.messages.stream(
    model="claude-opus-5-6",
    max_tokens=64000,
    messages=[{"role": "user",
               "content": "Kể chuyện ngắn"}],
) as stream:
    for text in stream.text_stream:
        print(text, end="", flush=True)
```

Tổng thời gian không đổi, nhưng người dùng thấy chữ sau một chốc thay vì nhìn màn hình trống.

## Bắt lỗi

```py
try:
    response = client.messages.create(
        model="claude-opus-5-6", max_tokens=16000,
        messages=[{"role": "user",
                   "content": "Chào"}])
except anthropic.AuthenticationError:
    print("Khóa sai")
except anthropic.RateLimitError:
    print("Gọi quá nhanh, chờ rồi thử lại")
except anthropic.APIStatusError as e:
    print("Máy chủ báo lỗi", e.status_code)
except anthropic.APIConnectionError:
    print("Lỗi mạng")
```

Thư viện này đã tự thử lại vài lần với lỗi tạm thời, nên bạn không cần viết vòng thử lại riêng.

## Viết câu lệnh tốt

- Nói rõ việc cần làm, dành cho ai, dài bao nhiêu.
- Cho một hai ví dụ đầu vào kèm đầu ra mong muốn.
- Tách tài liệu khỏi chỉ dẫn, ví dụ bọc trong `<tai_lieu>...</tai_lieu>`.
- Cho phép nó nói "không biết".

## Dễ nhầm

- **Tin câu trả lời là sự thật.** Mô hình có thể bịa rất trôi chảy. Việc quan trọng cần nguồn và cần kiểm tra.
- **Để khóa trong code chạy ở trình duyệt.** Ai cũng xem được; hãy gọi từ máy chủ của bạn.

## Nhớ nhanh

- Mô hình không nhớ; bạn gửi lại lịch sử mỗi lần.
- Kiểm tra `stop_reason` và theo dõi số token.
- Streaming làm người dùng thấy nhanh hơn.
