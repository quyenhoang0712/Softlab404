---
title: "Đo chất lượng và dự án tốt nghiệp"
---
Bạn sửa câu lệnh, thử ba câu thấy hay hơn, đưa lên. Hôm sau khách kêu bot trả lời tệ đi. **Eval** (bộ đề chấm điểm cho ứng dụng AI) là thứ ngăn chuyện đó, và cũng là kỹ năng phân biệt người làm demo với AI Engineer.

## Eval nhỏ nhất mà dùng được

Một danh sách câu hỏi kèm điều phải có trong câu trả lời:

```python
cases = [
    {"q": "nghỉ phép mấy ngày", "must": ["12"],
     "topic": "nhân sự"},
    {"q": "lương trả ngày nào", "must": ["5"],
     "topic": "nhân sự"},
    {"q": "giá vàng hôm nay", "must": ["không tìm"],
     "topic": "ngoài lề"},
]
```

Hai phiên bản bot để so với nhau:

```python
def bot_v1(q):
    known = {"nghỉ phép": "12 ngày mỗi năm",
             "lương": "Ngày 5 hằng tháng"}
    for key, text in known.items():
        if key in q:
            return text
    return "Khoảng 80 triệu một lượng"   # bịa!

def bot_v2(q):
    reply = bot_v1(q)
    if "triệu" in reply:
        return "Mình không tìm thấy thông tin này"
    return reply
```

Chấm và so sánh hai bản:

```python
def evaluate(bot):
    fails = []
    for c in cases:
        reply = bot(c["q"]).lower()
        if not all(m in reply for m in c["must"]):
            fails.append(c["q"])
    right = len(cases) - len(fails)
    return right, fails

for bot in (bot_v1, bot_v2):
    right, fails = evaluate(bot)
    score = f"{right}/{len(cases)}"
    print(bot.__name__, score, fails)
```

```text
bot_v1 2/3 ['giá vàng hôm nay']
bot_v2 3/3 []
```

Hai bot trên là hàm giả để thấy cách chấm: bản đầu bịa ra giá vàng, bản sau biết nói không tìm thấy. Với bot thật, bạn thay bằng hàm gọi mô hình. Bắt đầu với 20 tới 50 câu lấy từ người dùng thật, rồi thêm vào mỗi khi gặp lỗi mới.

## Ba cách chấm

- **Bằng code**: có đúng số không, đúng khuôn không, có ghi nguồn không. Rẻ và chắc chắn nhất, ưu tiên trước.
- **Bằng mô hình khác**: hợp với câu hỏi về giọng văn, đủ ý. Phải viết tiêu chí rõ và so thử với người chấm.
- **Bằng người**: chính xác nhất nhưng chậm; dùng cho mẫu nhỏ và ca quan trọng.

Mô hình có thể trả lời khác nhau giữa các lần, nên với bộ đề nhỏ, chênh một hai câu chưa nói lên điều gì. Hãy chạy vài lượt trước khi kết luận.

## Dự án tốt nghiệp: trợ lý tài liệu

Ghép mọi thứ đã học thành một sản phẩm nhỏ mà thật:

| Bước | Làm gì | Bài |
| --- | --- | --- |
| 1 | Đọc file `.md` trong thư mục | 8 |
| 2 | Cắt đoạn, tạo vector | 16, 23 |
| 3 | Tìm và hỏi mô hình | 20, 23 |
| 4 | Trả lời đúng khuôn, có nguồn | 12, 21 |
| 5 | Test với mô hình giả | 14 |
| 6 | Bọc thành API | 25 |
| 7 | Bộ 30 câu eval | 26 |

Chọn tài liệu bạn thật sự cần tra: ghi chú học tập, quy định trường, sách hướng dẫn. Đưa code lên GitHub kèm README nói rõ nó giải quyết việc gì, điểm eval bao nhiêu, còn yếu ở đâu. Một dự án như vậy nói về bạn nhiều hơn mười chứng chỉ.

## Đi tiếp thế nào

- **Git và GitHub**, nếu chưa quen: cần ngay từ dự án đầu.
- **SQL**: dữ liệu công ty phần lớn nằm trong cơ sở dữ liệu.
- **Docker và một nền tảng đám mây**: để ứng dụng chạy ngoài máy bạn.
- **Cơ sở dữ liệu vector**, khi kho tài liệu lớn dần.
- **Fine-tuning**, khi câu lệnh và RAG đã hết cách.

Công cụ AI đổi rất nhanh. Phần ít đổi là những gì bạn vừa học: Python chắc tay, dữ liệu sạch, đo trước khi tin.

## Dễ nhầm

- **Chỉnh bot cho tới khi trúng hết bộ đề.** Bạn đang học tủ. Giữ riêng một phần câu hỏi không nhìn tới.
- **Chỉ đo câu trả lời.** Hãy đo cả thời gian phản hồi và số tiền mỗi câu.

## Nhớ nhanh

- Có bộ đề trước, rồi mới sửa câu lệnh.
- Chấm bằng code được thì chấm bằng code.
- Làm một dự án nhỏ tới nơi tới chốn, có số đo rõ ràng.
