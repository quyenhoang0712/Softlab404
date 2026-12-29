---
title: "Thư viện, môi trường ảo và khóa bí mật"
---
Dự án A cần thư viện bản 1, dự án B cần bản 2, cài chung một chỗ là hỏng một trong hai. Còn khóa API lỡ đưa lên GitHub thì có thể bị người lạ dùng hết tiền. Bài này xử lý cả hai chuyện.

## import: dùng code của người khác

```python
import math
from datetime import date

print(math.sqrt(16))
print(date(2026, 1, 31).isoformat())
```

```text
4.0
2026-01-31
```

`math`, `json`, `datetime`, `pathlib` có sẵn cùng Python. Còn `numpy` hay `pandas` phải cài thêm.

## Môi trường ảo cho từng dự án

**Môi trường ảo** (virtual environment) là một thư mục chứa thư viện riêng của một dự án:

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install numpy pandas
pip freeze > requirements.txt
```

Trên Windows, dòng thứ hai là `.venv\Scripts\activate`. File `requirements.txt` ghi lại đúng phiên bản đã cài. Người khác, hoặc máy chủ, dựng lại y hệt bằng `pip install -r requirements.txt`. Nhiều đội dùng `uv`, công cụ làm cùng việc này nhưng nhanh hơn nhiều; hiểu `venv` rồi thì chuyển sang rất dễ.

## Chia code thành nhiều file

Mỗi file `.py` là một **module**. Cách sắp xếp gọn cho dự án nhỏ:

```text
my-bot/
  .env            khóa bí mật
  .gitignore
  requirements.txt
  app.py          chạy từ đây
  search.py       hàm tìm tài liệu
  tests/
```

Trong `app.py`, viết `from search import find_docs` là dùng được. Phần chạy thử nên đặt dưới dòng này:

```python
def main():
    print("Bắt đầu")

if __name__ == "__main__":
    main()
```

```text
Bắt đầu
```

Nhờ vậy `main()` chỉ chạy khi bạn gọi trực tiếp file đó, không chạy khi file khác `import` nó.

## Khóa API nằm ngoài code

**Khóa API** giống mật khẩu kiêm ví tiền: ai có nó thì dùng dịch vụ bằng tài khoản của bạn. Đừng bao giờ viết thẳng vào code. Hãy để trong **biến môi trường**:

```python
import os

os.environ["DEMO_KEY"] = "abc123xyz"  # giả lập
key = os.environ.get("DEMO_KEY")
if not key:
    raise SystemExit("Thiếu DEMO_KEY")
print("Có khóa, kết thúc bằng", key[-3:])
```

```text
Có khóa, kết thúc bằng xyz
```

Khi làm ở máy mình, người ta hay viết khóa vào file `.env` rồi nạp bằng thư viện `python-dotenv`:

```py
from dotenv import load_dotenv
load_dotenv()   # đọc .env vào os.environ
```

Và thêm ngay vào `.gitignore` hai dòng `.env` và `.venv/` để Git không bao giờ đưa chúng lên mạng.

## Dễ nhầm

- **Cài thư viện khi chưa bật môi trường ảo.** Nó vào chỗ khác, rồi báo `ModuleNotFoundError`. Kiểm tra bằng `python -c "import sys; print(sys.prefix)"`.
- **Lỡ đưa khóa lên GitHub rồi xóa.** Khóa vẫn còn trong lịch sử. Việc đúng là vào trang dịch vụ hủy khóa đó và tạo khóa mới ngay.
- **In cả khóa ra nhật ký.** Chỉ in vài ký tự cuối nếu cần nhận biết.

## Nhớ nhanh

- Mỗi dự án một môi trường ảo, phiên bản ghi trong `requirements.txt`.
- `if __name__ == "__main__":` tách phần chạy khỏi phần dùng lại.
- Khóa nằm trong biến môi trường, `.env` nằm trong `.gitignore`.
