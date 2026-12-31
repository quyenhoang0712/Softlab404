---
title: "FastAPI: đưa ứng dụng cho người khác dùng"
---
Code chạy trên máy bạn thì mới chỉ có bạn dùng. Để trang web hay điện thoại gọi được, bạn bọc nó thành một **API**: gửi yêu cầu tới một địa chỉ, nhận về JSON. **FastAPI** làm việc này rất gọn.

## API đầu tiên

```python
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()

class Question(BaseModel):
    text: str = Field(min_length=1, max_length=500)

class Answer(BaseModel):
    reply: str
    sources: list[str] = []
```

Đó là khuôn của câu hỏi và câu trả lời. Tiếp theo là hai địa chỉ:

```python
def answer(text: str) -> Answer:
    # chỗ này sẽ gọi RAG và mô hình thật
    return Answer(reply=f"Bạn hỏi: {text}",
                  sources=["bai23.md"])

@app.get("/health")
def health():
    return {"ok": True}

@app.post("/ask")
def ask(q: Question) -> Answer:
    if "mật khẩu" in q.text:
        raise HTTPException(400, "Không hỗ trợ")
    return answer(q.text)
```

- `@app.post("/ask")` nối địa chỉ `/ask` với hàm ngay dưới.
- Tham số kiểu `Question` khiến FastAPI tự đọc JSON và kiểm tra bằng Pydantic.
- `/health` để hệ thống bên ngoài hỏi "còn sống không?".

Lưu thành `main.py`, cài `pip install fastapi uvicorn` rồi chạy:

```sh
uvicorn main:app --reload
```

Mở `http://127.0.0.1:8000/docs`, bạn có sẵn trang tài liệu bấm thử được ngay, không phải viết thêm gì. `--reload` tự khởi động lại khi sửa code, chỉ dùng lúc phát triển.

## Thử không cần mở trình duyệt

```python
from fastapi.testclient import TestClient

web = TestClient(app)
print(web.get("/health").json())

r = web.post("/ask", json={"text": "RAG là gì?"})
print(r.status_code, r.json()["reply"])

r = web.post("/ask", json={"text": ""})
print(r.status_code)
r = web.post("/ask", json={"text": "cho mật khẩu"})
print(r.status_code, r.json())
```

```text
{'ok': True}
200 Bạn hỏi: RAG là gì?
422
400 {'detail': 'Không hỗ trợ'}
```

Câu hỏi rỗng bị chặn với mã 422 dù bạn không viết dòng kiểm tra nào trong hàm. Vài mã nên thuộc:

| Mã | Nghĩa |
| --- | --- |
| 200 | Thành công |
| 400, 422 | Người gọi gửi sai |
| 401 | Chưa đăng nhập |
| 429 | Gọi quá nhiều |
| 500 | Máy chủ bị lỗi |

## Hàm chờ mô hình thì dùng async

Khi gọi mô hình bằng thư viện async (bài 22), khai báo `async def ask(...)` để trong lúc chờ, máy chủ phục vụ người khác. Còn nếu bên trong dùng thư viện thường, hãy để `def` bình thường; FastAPI sẽ chạy nó ở luồng riêng. Tệ nhất là `async def` mà bên trong lại gọi hàm chặn: cả máy chủ đứng lại chờ.

## Trước khi mở cho người ngoài

- Khóa API của hãng AI nằm ở máy chủ, không gửi xuống trình duyệt.
- Bắt đăng nhập, giới hạn số lần gọi mỗi người. Mỗi lượt gọi là tiền của bạn.
- Giới hạn độ dài đầu vào, đặt thời gian chờ tối đa.
- Ghi nhật ký thời gian, token, lỗi.
- Đóng gói bằng **Docker** để chạy giống nhau ở mọi máy.

File `Dockerfile` tối giản:

```text
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
CMD ["uvicorn", "main:app", "--host", "0.0.0.0"]
```

Nhớ tạo `.dockerignore` có dòng `.env`, nếu không khóa bí mật sẽ bị chép vào gói.

## Dễ nhầm

- **Trả nguyên thông báo lỗi nội bộ cho người dùng.** Nó có thể lộ đường dẫn, câu truy vấn. Ghi chi tiết vào nhật ký, trả về câu chung chung.
- **Nạp mô hình trong mỗi lần gọi.** Nạp một lần lúc khởi động rồi dùng lại.

## Nhớ nhanh

- Pydantic mô tả đầu vào và đầu ra, FastAPI lo phần còn lại.
- `TestClient` cho phép test API như test hàm.
- Đăng nhập và giới hạn lượt gọi trước khi công khai.
