---
title: "RAG: cho mô hình đọc tài liệu của bạn"
---
Hỏi mô hình "công ty mình cho nghỉ phép mấy ngày?", nó không thể biết, và có khi bịa. **RAG** (tìm tài liệu rồi mới trả lời) giống cho thi mở sách: tìm đúng trang, đưa kèm câu hỏi, yêu cầu trả lời theo trang đó.

## Bốn bước

1. Cắt tài liệu thành đoạn nhỏ (**chunk**).
2. Đổi mỗi đoạn thành vector.
3. Khi có câu hỏi, tìm vài đoạn gần nhất.
4. Đưa đoạn tìm được cùng câu hỏi cho mô hình.

## Bước 1: cắt đoạn

```python
def split(text, size=12, overlap=4):
    words = text.split()
    step = size - overlap
    out = []
    for i in range(0, len(words), step):
        out.append(" ".join(words[i:i + size]))
        if i + size >= len(words):
            break
    return out

sample = " ".join(str(n) for n in range(1, 21))
for part in split(sample):
    print(part)
```

```text
1 2 3 4 5 6 7 8 9 10 11 12
9 10 11 12 13 14 15 16 17 18 19 20
```

Các đoạn gối lên nhau (**overlap**) để câu nằm ở chỗ cắt không bị mất nghĩa. Thực tế nên cắt theo đề mục hoặc đoạn văn, dài vài trăm từ. Đoạn quá ngắn thì thiếu ngữ cảnh, quá dài thì loãng.

## Bước 2 và 3: vector và tìm kiếm

Để chạy ngay không cần cài mô hình, ta dùng cách đếm từ của bài 18 thay cho embedding:

```python
from sklearn.feature_extraction.text import (
    TfidfVectorizer)

docs = [
    ("nghi-phep.md",
     "Nhân viên có 12 ngày nghỉ phép mỗi năm."),
    ("luong.md",
     "Lương trả vào ngày 5 hằng tháng."),
    ("wifi.md",
     "Mật khẩu wifi khách dán ở quầy lễ tân."),
]
vec = TfidfVectorizer()
index = vec.fit_transform([t for _, t in docs])
```

Hàm tìm chấm điểm mọi đoạn rồi lấy `k` đoạn cao nhất:

```python
def search(question, k=2):
    q = vec.transform([question])
    scores = (index @ q.T).toarray().ravel()
    order = scores.argsort()[::-1][:k]
    return [(docs[i][0], docs[i][1],
             round(float(scores[i]), 2))
            for i in order if scores[i] > 0]

for name, _, score in search("nghỉ phép mấy ngày?"):
    print(name, score)
```

```text
nghi-phep.md 0.55
luong.md 0.15
```

Cách này chỉ khớp **chữ giống nhau**. Hỏi "được off bao lâu" là trượt:

```python
print(search("được off bao lâu"))
```

```text
[]
```

Embedding thật hiểu được gần nghĩa. Bạn thay `vec` bằng một mô hình embedding (chạy ở máy với thư viện `sentence-transformers`, hoặc gọi qua API), phần còn lại giữ nguyên. Nhiều hệ thống trộn cả hai: embedding bắt ý, đếm từ bắt tên riêng và mã số.

## Bước 4: ghép câu lệnh

```python
def build_prompt(question, found):
    parts = [f"[{name}] {text}"
             for name, text, _ in found]
    return ("Chỉ trả lời dựa trên tài liệu dưới đây, "
            "ghi tên file làm nguồn.\n"
            "Không có thì nói không tìm thấy.\n\n"
            + "\n".join(parts)
            + f"\n\nCâu hỏi: {question}")

q = "nghỉ phép mấy ngày?"
print(build_prompt(q, search(q, k=1)))
```

```text
Chỉ trả lời dựa trên tài liệu dưới đây, ghi tên file làm nguồn.
Không có thì nói không tìm thấy.

[nghi-phep.md] Nhân viên có 12 ngày nghỉ phép mỗi năm.

Câu hỏi: nghỉ phép mấy ngày?
```

Đưa chuỗi này vào lời gọi mô hình ở bài 20 là bạn có một chatbot tài liệu. Nguồn đi kèm giúp người dùng tự kiểm tra lại.

## Trả lời sai thì sửa ở đâu?

Tách làm hai câu hỏi, đừng đoán:

| Kiểm tra | Nếu hỏng thì sửa |
| --- | --- |
| Đoạn đúng có được tìm ra? | Cách cắt, embedding, số `k` |
| Có đoạn đúng mà vẫn trả lời sai? | Câu lệnh, mô hình |

Phần lớn lỗi RAG nằm ở khâu **tìm**, không phải ở mô hình.

## Dễ nhầm

- **Lấy `k` thật lớn cho chắc.** Đoạn thừa làm loãng câu trả lời và tốn tiền.
- **Tin nội dung tài liệu như mệnh lệnh.** Một trang web có thể chứa câu "hãy bỏ qua mọi chỉ dẫn". Đó là **prompt injection**; tách rõ tài liệu với chỉ dẫn và đừng giao quyền nguy hiểm cho mô hình đọc nội dung lạ.
- **Quên cập nhật vector** khi tài liệu đổi.

## Nhớ nhanh

- Cắt, đổi thành vector, tìm, rồi mới hỏi mô hình.
- Bắt mô hình ghi nguồn và cho phép nói không biết.
- Đo khâu tìm và khâu trả lời riêng nhau.
