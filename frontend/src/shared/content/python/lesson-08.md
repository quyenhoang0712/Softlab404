---
title: "File, JSON và JSONL"
---
Dữ liệu AI nằm trong file: tài liệu để tra cứu, câu hỏi để chấm điểm, nhật ký cuộc trò chuyện. AI Engineer đọc ghi file mỗi ngày.

## Đường dẫn với pathlib

```python
from pathlib import Path

folder = Path("data")
folder.mkdir(exist_ok=True)
note = folder / "note.txt"
note.write_text("Dòng một\nDòng hai\n",
                encoding="utf-8")
print(note.name, note.suffix, note.exists())
```

```text
note.txt .txt True
```

Dấu `/` nối đường dẫn, chạy đúng trên cả Windows lẫn macOS. Luôn ghi rõ `encoding="utf-8"`, nếu không tiếng Việt có thể thành ký tự lạ trên Windows.

```python
for line in note.read_text(
        encoding="utf-8").splitlines():
    print("-", line)
```

```text
- Dòng một
- Dòng hai
```

## File lớn thì đọc từng dòng

`read_text` nạp cả file vào bộ nhớ. Với file vài GB, mở bằng `with` rồi lặp để mỗi lúc chỉ giữ một dòng:

```python
with note.open(encoding="utf-8") as f:
    for number, line in enumerate(f, start=1):
        print(number, line.rstrip())
```

```text
1 Dòng một
2 Dòng hai
```

`with` tự đóng file khi xong, kể cả lúc giữa chừng có lỗi.

## JSON: dict viết thành chữ

**JSON** là dạng chữ để máy trao đổi dữ liệu, trông gần giống dict và list:

```python
import json

record = {"question": "AI là gì?", "score": 0.9}
text = json.dumps(record, ensure_ascii=False)
print(text)
back = json.loads(text)
print(back["score"] + 0.05)
```

```text
{"question": "AI là gì?", "score": 0.9}
0.9500000000000001
```

`dumps` đổi dữ liệu thành chữ, `loads` đổi ngược lại. `ensure_ascii=False` giữ nguyên dấu tiếng Việt cho dễ đọc.

## JSONL: mỗi dòng một mẫu

Dữ liệu huấn luyện và bộ câu hỏi chấm điểm thường lưu dạng **JSONL**: mỗi dòng là một JSON riêng. Nhờ vậy ta thêm mẫu mới chỉ bằng cách ghi thêm dòng, và đọc dần được file khổng lồ:

```python
samples = [
    {"q": "Thủ đô Việt Nam?", "a": "Hà Nội"},
    {"q": "2 + 2?", "a": "4"},
]
path = folder / "samples.jsonl"
with path.open("w", encoding="utf-8") as f:
    for s in samples:
        f.write(json.dumps(s, ensure_ascii=False)
                + "\n")

with path.open(encoding="utf-8") as f:
    loaded = [json.loads(line) for line in f]
print(len(loaded), loaded[0]["a"])
```

```text
2 Hà Nội
```

Chế độ `"w"` ghi đè cả file, `"a"` ghi nối vào cuối.

## Gom mọi file trong thư mục

```python
for p in sorted(folder.glob("*.*")):
    print(p.name, p.stat().st_size, "byte")
```

```text
note.txt 22 byte
samples.jsonl 76 byte
```

`glob("**/*.md")` tìm cả trong thư mục con. Đây là bước đầu khi dựng kho tài liệu cho RAG ở bài 23.

## Dễ nhầm

- **Mở file có sẵn bằng `"w"`** là xóa sạch nội dung cũ ngay lập tức, dù bạn chưa ghi gì.
- **Đường dẫn tương đối** tính từ nơi bạn gõ lệnh, không phải từ chỗ đặt file code. Muốn chắc, dùng `Path(__file__).parent`.
- **JSON không có tuple.** Lưu tuple rồi đọc lại sẽ thành list, và khóa dạng số sẽ thành chuỗi.

## Nhớ nhanh

- `pathlib` cho đường dẫn, luôn ghi `encoding="utf-8"`.
- `json.dumps` ra chữ, `json.loads` ra dữ liệu.
- JSONL mỗi dòng một mẫu, hợp với dữ liệu AI.
