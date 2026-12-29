---
title: "Python đứng ở đâu trong nghề AI Engineer"
---
AI Engineer là người lấy mô hình AI có sẵn (hoặc tự huấn luyện) rồi biến nó thành thứ người khác dùng được: chatbot tra tài liệu công ty, công cụ đọc hóa đơn, trợ lý biết gọi phần mềm khác. Gần như mọi thư viện AI đều dùng Python, nên đây là thứ học trước tiên.

## Bạn sẽ đi qua năm chặng

| Chặng | Bài | Xong thì làm được |
| --- | --- | --- |
| Nền tảng | 1–10 | Viết script xử lý file |
| Viết như kỹ sư | 11–14 | Code rõ, có test |
| Dữ liệu & mô hình | 15–19 | Huấn luyện mô hình nhỏ |
| Ứng dụng LLM | 20–24 | Chatbot, RAG, agent |
| Đưa ra đời thật | 25–26 | API chạy được, đo được |

Bạn không cần giỏi toán hay thuộc hết cú pháp. Cần nhất là gõ lại từng đoạn code, sửa một chỗ, rồi xem kết quả đổi ra sao.

## Cài và chạy dòng đầu tiên

Tải Python bản 3.12 trở lên ở python.org, thêm một trình soạn code như VS Code. Mở cửa sổ dòng lệnh (terminal) và kiểm tra:

```sh
python3 --version
```

Trên Windows, lệnh thường là `python` hoặc `py`. Tạo file `hello.py` với nội dung:

```python
name = "Lan"
print("Xin chào,", name)
print("2 + 3 =", 2 + 3)
```

```text
Xin chào, Lan
2 + 3 = 5
```

Chạy bằng `python3 hello.py`. Trong sách này, khung tối là code để bạn gõ, khung sáng ngay dưới là thứ máy in ra.

## Python đọc code thế nào

Python chạy từ trên xuống, từng dòng một. `print(...)` là lệnh in ra màn hình. Dấu `#` mở đầu một **comment** (ghi chú cho người đọc, máy bỏ qua).

Khác với nhiều ngôn ngữ, Python dùng khoảng trắng đầu dòng để biết dòng nào thuộc khối nào. Quy ước là bốn dấu cách:

```python
hour = 21
if hour > 18:
    # hai dòng này thuộc về if
    print("Buổi tối")
    print("Nhớ nghỉ sớm")
print("Dòng này luôn chạy")
```

```text
Buổi tối
Nhớ nghỉ sớm
Dòng này luôn chạy
```

## Script và notebook

**Script** là file `.py` chạy một mạch từ đầu tới cuối, hợp với chương trình thật. **Notebook** (Jupyter, Google Colab) chia code thành từng ô, chạy ô nào xem kết quả ô đó, hợp để thử nghiệm dữ liệu. AI Engineer dùng cả hai: thử trong notebook, xong thì chuyển thành script.

## Dễ nhầm

- **Trộn dấu tab với dấu cách.** Python báo lỗi `TabError` hoặc `IndentationError`. Để trình soạn code tự đổi tab thành bốn dấu cách.
- **Chạy ô notebook lộn thứ tự.** Biến cũ vẫn còn trong bộ nhớ nên code "chạy được" ở máy bạn mà hỏng ở máy khác. Thỉnh thoảng hãy khởi động lại và chạy hết từ đầu.
- **Đặt tên file trùng thư viện**, như `numpy.py`. Python sẽ nạp nhầm file của bạn thay vì thư viện thật.

## Nhớ nhanh

- Python chạy từ trên xuống; thụt lề quyết định khối lệnh.
- Khung tối là code, khung sáng là kết quả.
- Học bằng cách gõ lại, sửa một chỗ rồi chạy lại.
