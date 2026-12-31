---
day: 18
title: "Thu hẹp khoảng cách từ ảnh giả sang đời thật"
source: https://www.phantomarc.cv/day/18
---

Lái ô tô trong game mô phỏng đạt điểm tối đa chưa chắc ra ngã tư giờ tan tầm đã chạy mượt. AI cũng vậy: một mô hình tìm ra 94% người đi bộ trên ảnh mô phỏng, nhưng sang ảnh phố thật liền tụt còn 71%. Mình cùng bạn xem cách kéo gần khoảng hụt 23 điểm phần trăm ấy.

## Kéo gần ảnh giả với đời thật theo dữ liệu đang có

Khoảng cách giữa dữ liệu lúc học và ngoài đời gọi là **domain gap** (độ lệch miền dữ liệu). Nó đến từ bốn phía: ánh sáng màu sắc, bối cảnh, đặc tính cảm biến và quy tắc gán nhãn. Ảnh giả và ảnh thật phải chung quy tắc nhãn để máy khỏi rối.

Tùy dữ liệu hiện có mà chọn hướng:
- Chỉ có ảnh mô phỏng: thử **domain randomization** (ngẫu nhiên hóa ánh sáng, thời tiết, góc nhìn nhưng giữ xe đúng làn, đúng tỷ lệ và không bị che kín) cùng giả lập cảm biến.
- Có ít ảnh thật đã nhãn: thử **fine-tuning** (tinh chỉnh mô hình đã học ảnh tổng hợp bằng ảnh thật).
- Có nhiều ảnh thật chưa nhãn: thử thích nghi miền (kéo đặc trưng hai miền gần nhau) hoặc **pseudo-label** (nhãn nháp do máy đoán rồi lọc theo độ tin cậy). Khi rà nhãn nháp, xem cả tấm ảnh thay vì chỉ xem hộp máy vẽ vì vật bị sót không có hộp để duyệt.

Nếu đổi phong cách ảnh cho giống thật hoặc dựng lại cảnh thật thành 3D rồi xoay góc, luôn kiểm lại lỗi mất vật hay lệch hộp.

## Trộn ảnh giả với ảnh thật bao nhiêu là vừa

Nhồi quá nhiều ảnh tổng hợp dễ làm mô hình quên diện mạo đời thật. Tập tinh chỉnh và kiểm tra cuối bắt buộc chỉ gồm ảnh thật, tách khỏi tập huấn luyện, và mỗi ảnh ghi nguồn thật hay giả.

Giữ ảnh thật làm nền rồi tăng dần **tỉ lệ synthetic/real** (tỷ lệ ảnh giả trên ảnh thật; 100% là hai bên bằng nhau). Xem bảng minh họa trên nền 1.000 ảnh thật (đây là ví dụ cụ thể, không phải tỉ lệ cố định cho mọi bài toán):

| Tỉ lệ giả / thật | Recall chung | Recall mưa đêm |
| --- | --- | --- |
| 0% (0 ảnh giả) | 88% | 41% |
| 50% (500 ảnh giả) | 89% | 61% |
| 100% (1.000 ảnh giả) | 89% | 62% |
| 400% (4.000 ảnh giả) | 85% | 52% |

Mức 100% kéo mưa đêm từ 41% lên 62% mà điểm chung vẫn lên 89%. Đẩy lên 400% (4.000 ảnh giả), cả hai chỉ số tụt còn 85% và 52%.

## Biến đổi ảnh sẵn có mà không phá hỏng nhãn

**Augmentation** (tạo biến thể từ ảnh sẵn có như lật, cắt, đổi sáng, thêm nhiễu) giúp mô hình dạn dĩ hơn. Với phép đổi hình học, phải cập nhật đồng bộ **bounding box** (khung chữ nhật ôm vật). Nếu có mặt nạ thì **instance mask** (mặt nạ tô sát dáng vật) cũng phải đổi theo.

Tính tay phép lật ngang theo tọa độ chuẩn hóa 0 đến 1 (kiểu YOLO): giả sử tâm ngang hộp là `x = 0,30` và lớp không phân biệt trái–phải. Lật ngang xong:

`x mới = 1 - x = 1 - 0,30 = 0,70`.

Tung độ `y`, rộng, cao và lớp giữ nguyên. Nhưng nếu ảnh cabin xe lật ngang làm ghế lái nhảy sang sai phía với cấu hình xe mục tiêu thì vẫn phải loại; còn với ảnh giữ lại, nhãn trái–phải phải đổi theo.

Vài bẫy hay gặp: thêm sương mù làm vật mờ hẳn thì bỏ nhãn hoặc đặt cờ bỏ qua; tránh đổi sắc độ ở bài toán đèn đỏ–vàng–xanh. Cắt ảnh ngang vô-lăng thì giữ phần mặt nạ trong ảnh và bật cờ **truncated** (vật bị cắt mép); dây an toàn bị tay che tách thành hai đoạn vẫn chung một mặt nạ (chừa phần tay). Với **Copy-Paste** (cắt vật theo mặt nạ dán sang ảnh khác), xe dán đè che kín xe cũ thì bỏ nhãn xe cũ, che một phần thì sửa hộp và mặt nạ.

Khác cách trên, **Test-time augmentation** gộp dự đoán từ ảnh gốc và vài biến thể lúc suy luận (chậm khoảng 2–3 lần), không tạo dữ liệu học. Khi gán thêm ảnh thật, sửa nhãn sai trước rồi gán từng đợt nhỏ vào nhóm yếu (như 300 ảnh mưa đêm tăng 4 điểm so với 0,2 điểm ban ngày) và đặt ngưỡng dừng sớm.

## Dễ nhầm

- **Recall 94% trên ảnh mô phỏng là chạy tốt ngoài đường.** Chưa chắc; độ lệch miền dễ kéo tụt điểm ảnh thật.
- **Lật ảnh xong đổi đúng tọa độ hộp là chắc chắn dùng được.** Vẫn phải kiểm ngữ cảnh như phía ghế lái hay nhãn trái–phải.
- **Test-time augmentation tăng tập huấn luyện.** Sai; nó chỉ gộp dự đoán lúc suy luận.

## Nhớ nhanh

- Tập tinh chỉnh và kiểm tra luôn chỉ gồm ảnh thật, tách khỏi tập huấn luyện.
- Tìm tỉ lệ trộn ảnh giả/thật qua thử từng nấc; quá nhiều ảnh giả làm tụt điểm thật.
- Cập nhật đồng bộ hộp, mặt nạ, cờ cắt mép và kiểm độ rõ vật sau biến đổi.
- Sửa nhãn sai trước, rồi gán từng đợt nhỏ vào đúng nhóm lỗi mục tiêu.
