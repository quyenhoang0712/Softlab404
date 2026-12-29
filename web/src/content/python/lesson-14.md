---
title: "Kiểm thử và ghi nhật ký"
---
Sửa câu lệnh cho chatbot xong, làm sao biết hàm đọc kết quả vẫn chạy đúng? Bấm thử bằng tay thì lâu và hay sót. **Test** là đoạn code kiểm tra code khác, chạy lại bao nhiêu lần cũng được.

## Test đầu tiên với pytest

Giả sử file `clean.py` có hàm lấy phần JSON ra khỏi câu trả lời dài dòng của mô hình:

```python
def extract_json(text: str) -> str:
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end < start:
        raise ValueError("không thấy JSON")
    return text[start:end + 1]
```

File `test_clean.py` nằm cạnh nó:

```python
import pytest

def test_plain():
    assert extract_json('{"a": 1}') == '{"a": 1}'

def test_with_words_around():
    text = 'Đây ạ: {"a": 1} nhé'
    assert extract_json(text) == '{"a": 1}'

def test_no_json():
    with pytest.raises(ValueError):
        extract_json("chịu")

test_plain()
test_with_words_around()
test_no_json()
print("cả ba đều đạt")
```

```text
cả ba đều đạt
```

Bốn dòng cuối chỉ để chạy ngay trong sách. Bình thường, bạn thêm `from clean import extract_json` ở đầu file rồi gõ `pytest`; nó tự tìm mọi hàm tên bắt đầu bằng `test_`. `assert` nghĩa là "chỗ này phải đúng", sai thì báo ngay.

## Nên kiểm những gì

- Trường hợp bình thường.
- Trường hợp biên: chuỗi rỗng, một phần tử, số 0.
- Trường hợp sai: có báo đúng lỗi không.
- Mỗi lỗi từng gặp ngoài đời thêm một test, để nó không quay lại.

Chạy nhiều ca bằng một hàm:

```py
@pytest.mark.parametrize("text, expected", [
    ("{}", "{}"),
    ("x {} y", "{}"),
])
def test_many(text, expected):
    assert extract_json(text) == expected
```

## Code gọi mô hình thì test sao?

Câu trả lời của mô hình mỗi lần mỗi khác, lại tốn tiền. Cách làm là truyền hàm gọi mô hình vào như tham số, rồi lúc test thay bằng hàm giả:

```python
def summarize(text, ask):
    reply = ask(f"Tóm tắt: {text}")
    return reply.strip()

def fake_ask(prompt):
    assert "Tóm tắt" in prompt
    return "  ngắn gọn  "

print(summarize("một bài dài", ask=fake_ask))
```

```text
ngắn gọn
```

Bạn đang kiểm tra phần **của mình** (ghép câu lệnh, xử lý kết quả). Chất lượng câu trả lời của mô hình thì đo bằng cách khác, gọi là eval, ở bài 26.

## logging thay cho print

`print` hợp lúc thử. Chương trình chạy thật cần nhật ký có mức độ và thời gian:

```python
import logging, sys

logging.basicConfig(
    stream=sys.stdout, level=logging.INFO,
    format="%(levelname)s %(message)s", force=True)
log = logging.getLogger("bot")

log.debug("chi tiết, đang ẩn")
log.info("nhận câu hỏi, %d ký tự", 42)
log.warning("mô hình trả lời chậm")
```

```text
INFO nhận câu hỏi, 42 ký tự
WARNING mô hình trả lời chậm
```

Mức `DEBUG` bị ẩn vì ta đặt `INFO`. Khi cần soi lỗi, chỉ đổi một chỗ là hiện hết.

Với ứng dụng AI, nên ghi: thời gian phản hồi, số token, tên mô hình, có lỗi không. Đừng ghi khóa API, và cân nhắc kỹ trước khi ghi nguyên văn lời người dùng vì có thể chứa thông tin riêng tư.

## Dễ nhầm

- **Test phụ thuộc mạng** nên lúc đạt lúc trượt. Thay phần gọi mạng bằng hàm giả.
- **Test chép lại đúng công thức của code** thì code sai, test vẫn đạt. Hãy viết sẵn đáp án tính tay.

## Nhớ nhanh

- `assert` kết quả thật với đáp án bạn biết chắc.
- Truyền hàm gọi mô hình vào để thay được bằng hàm giả.
- Dùng `logging` có mức độ, không ghi bí mật.
