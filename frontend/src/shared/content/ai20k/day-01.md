---
day: 1
title: "AI nhìn ảnh và học từ dữ liệu thế nào"
source: https://www.phantomarc.cv/day/1
---

Sáng nay chạy xe qua cổng chung cư, thanh chắn tự bật lên sau khi camera quét biển số. Nhiều người gọi gọn đó là AI, hệt như khi nhắc tới chatbot viết văn. Nhưng bên trong những hệ thống này khác nhau ra sao, và vì sao cùng chiếc camera ấy hôm nắng nhận chuẩn, hôm mưa lại lúng túng?

## AI, ML, DL và LLM lồng vào nhau

Bốn chữ này lồng vào nhau như búp bê Nga. Rộng nhất là **AI** (trí tuệ nhân tạo), trong đó kiểu cổ điển chạy bằng luật viết tay. Bên trong là **Machine Learning** (học máy — tự rút quy luật từ dữ liệu, kiểu truyền thống cần người chọn đặc trưng như màu sắc hay kích thước). Sâu hơn là **Deep Learning** (học sâu — dùng mạng nơ-ron nhiều lớp tự rút đặc trưng từ ảnh, âm thanh). Nằm gọn trong học sâu là **LLM** (mô hình ngôn ngữ lớn — học trước từ kho văn bản khổng lồ). Thay vì tự viết luật như trước, con người nay tập trung lo dữ liệu và kiểm duyệt kết quả.

Khi mỗi ảnh xe máy đều có sẵn nhãn, ta dùng **supervised learning** (học có giám sát). Khi có 10.000 đoạn camera bãi xe chưa gán nhãn và muốn gom cảnh giống nhau để tìm cảnh lạ, ta dùng **unsupervised learning** (học không giám sát — tự tìm cấu trúc khi không có đáp án). Dù học kiểu nào, muốn chấm máy vẫn cần dữ liệu đã được người kiểm chứng.

## Máy học bằng con số, nên nhãn sai sẽ dạy lỗi

Máy không hiểu chữ "xe máy" như mình; nó nhận con số và chỉnh tham số để giảm **loss** (độ lệch giữa dự đoán và nhãn). Nếu người gán thường bỏ sót xe đạp ở xa, máy có thể học luôn thói quen đó. Đáp án được con người xác nhận theo quy tắc gọi là **ground truth** (nhãn mốc để dạy và chấm, chưa phải chân lý tuyệt đối). Nhiều khi giữ nguyên mô hình mà dọn lại dữ liệu hiệu quả hơn đổi mô hình.

| Tập | Việc chính | Giống lúc học |
| --- | --- | --- |
| Train | Dạy máy rút quy luật | Làm bài tập |
| Validation | Chỉnh cấu hình học | Thi thử |
| Test | Chấm kết quả cuối | Thi thật |

Với video, cần tránh **data leakage** (rò rỉ dữ liệu giữa tập học và tập chấm làm điểm cao giả). Cắt rời từng khung hình trong cùng đoạn camera rồi chia ngẫu nhiên vào hai tập sẽ khiến hai ảnh gần như y hệt nằm ở cả hai bên; video cần chia theo từng clip.

## Ba cách máy đọc ảnh và hai phép tính nhanh

Nhìn ảnh ngã tư giờ tan tầm, tuỳ bài toán máy trả kết quả khác nhau:

- Phân loại ảnh: xếp hạng các lớp mô tả toàn ảnh (`rank = 1` có điểm cao nhất), không báo vị trí vật.
- Phát hiện vật thể: vẽ **bounding box** (khung chữ nhật ôm sát vật) kèm lớp và điểm số, gốc tọa độ ở góc trên bên trái.
- Phân vùng cá thể: vẽ đường viền nhiều điểm bám sát dáng vật và gắn **instance ID** (mã tách từng cá thể trong ảnh, không phải mã lớp hay mã theo dõi).

Mỗi mô hình gắn với một **taxonomy** (danh mục lớp của bộ dữ liệu), nên khi lưu mã số lớp cần giữ kèm tên lớp và danh mục để đối chiếu đúng. Thử tính tay hai ví dụ nhỏ:

1. **Cỡ khung:** Giả sử khung có tọa độ hai góc `[120, 40, 210, 100]` (trên trái và dưới phải). Chiều rộng = 210 − 120 = 90 pixel; chiều cao = 100 − 40 = 60 pixel.
2. **Soi từng lớp:** Giả sử ảnh có 4 ô tô, 2 người và 4 xe máy (10 vật). Máy thấy 4 ô tô, 2 người và 0 xe máy. Tính gộp là sót 40%, nhưng tách từng lớp mới thấy xe máy bị sót sạch 100%.

## Điểm cao chưa chắc là nhãn đúng

Khung có điểm 0,91 chỉ là điểm nội bộ để xếp hạng hoặc lọc theo ngưỡng. Hạ ngưỡng hiện thêm khung nhưng dễ lẫn sai; nâng ngưỡng gọn hơn nhưng dễ sót vật thật. Dự đoán điểm cao mới là gợi ý, chỉ thành ground truth sau khi người đối chiếu ảnh và quy tắc. Xây AI vì thế là vòng lặp: hôm trời mưa làm camera nhận kém chính là điểm bắt đầu vòng gom ca khó, kiểm nhãn và dạy lại.

## Dễ nhầm

- **Coi chatbot là toàn bộ AI:** LLM chỉ là một phần trong học sâu, thuộc học máy và AI.
- **Tin điểm 0,91 là đúng 91%:** Đây chỉ là điểm lọc dự đoán, chưa phải xác suất đúng hay nhãn chuẩn.
- **Chỉ đọc một con số tổng:** Điểm chung dễ che giấu một lớp như xe máy hay cảnh đêm mưa bị sót sạch.

## Nhớ nhanh

- LLM ⊂ DL ⊂ ML ⊂ AI.
- Nhãn sai có hệ thống có thể dạy máy lặp lại lỗi đó.
- Video phải chia theo từng clip để tránh rò rỉ dữ liệu.
- Luôn chấm tách theo từng lớp và điều kiện ngày, đêm, mưa.
