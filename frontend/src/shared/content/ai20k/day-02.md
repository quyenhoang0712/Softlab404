---
day: 2
title: "Máy tìm vật trong ảnh và chấm điểm ra sao"
source: https://www.phantomarc.cv/day/2
---

Nhìn ảnh ngã tư giờ tan tầm, bạn mất chưa tới một giây để biết có mấy ô tô, mấy xe buýt và xe nào ở làn nào. Máy tính lại chỉ thấy hàng triệu ô màu. Làm sao nó khoanh đúng từng chiếc xe và chấm xem mình khoanh giỏi tới đâu?

## Bên trong bộ phát hiện vật thể

Bài toán **object detection** (phát hiện vật thể trong ảnh) trả về ba thứ cho từng vật: tên lớp, điểm tự tin và khung chữ nhật. Nhãn chuẩn dùng để dạy máy chỉ có tên lớp và khung.

Cần nhớ **confidence** (điểm tự tin nội bộ do mô hình gắn cho dự đoán) chỉ dùng lọc khung yếu, không mặc nhiên là xác suất đúng. Bốn tọa độ khung cũng khác nhau theo định dạng: hai góc theo pixel, góc trên trái kèm rộng và cao, hay kiểu YOLO ghi tâm cùng rộng và cao theo thang 0 đến 1; chuyển đổi thường cần cỡ ảnh và bảng mã lớp.

Khác nhóm hai bước khoanh vùng trước rồi mới soi từng vùng, bộ phát hiện một bước kiểu YOLO đoán thẳng cả ảnh nhờ ba phần. **Backbone** (phần trích đặc trưng) đọc đường nét và hình khối. **Neck** (phần trộn đặc trưng nhiều cỡ) giúp thấy cả xe buýt gần lẫn xe máy xa. **Head** (phần xuất dự đoán) sinh khung ứng viên; ở ảnh 640 × 640 với kiến trúc như YOLO11 là 8.400 ứng viên trên ba lưới.

Sau lọc confidence, nhiều mô hình chạy **NMS** (thuật toán giữ khung điểm cao nhất và xóa khung cùng lớp đè mạnh lên nó). Ngưỡng NMS khác ngưỡng chấm điểm: cảnh đông người mà ngưỡng NMS thấp dễ xóa nhầm người kế bên; nâng lên đỡ xóa nhầm nhưng dễ sót khung đúp. Số phiên bản YOLO lớn hơn cũng chưa chắc luôn mạnh hơn. Đời mới như YOLOv10 hay đầu ghép một-một ở YOLO26 (khi bật chế độ không NMS) tự học sinh mỗi vật một khung, nhưng vẫn cần ngưỡng confidence. Khi so mô hình, phải giữ cùng dữ liệu, thước đo, phần cứng, cấu hình.

## Tính tay IoU, Precision và Recall

Độ khít khung đo bằng **IoU** (diện tích phần giao chia phần gộp, từ 0 đến 1). Giả sử khung chuẩn của chiếc xe máy chiếm 20 ô vuông, khung máy vẽ chiếm 25 ô, phần giao 15 ô. Phần gộp = 20 + 25 − 15 = 30 ô. Vậy `IoU = 15 ÷ 30 = 0,50`, qua ngưỡng 0,50 nhưng trượt 0,75.

| Nhóm | Ý nghĩa | Ví dụ bãi xe |
| --- | --- | --- |
| TP | Đúng lớp, đủ IoU, chưa ghép | Khoanh trúng xe thật |
| FP | Báo nhầm hoặc vẽ trùng | Khoanh bóng, vẽ đúp |
| FN | Bỏ sót vật thật | Xe thật thiếu khung |

Từ đây ta tính hai thước đo. **Precision** (tỉ lệ khung đúng trong số máy báo) bằng `TP ÷ (TP + FP)`. **Recall** (tỉ lệ vật thật máy tìm thấy) bằng `TP ÷ (TP + FN)`.

Ví dụ bãi giữ xe có 8 xe máy thật. Máy trả 10 khung: 6 khung khớp 6 xe khác nhau, 2 khung vẽ đúp lên xe đã khớp và 2 khung nhầm biển quảng cáo (`TP = 6`, `FP = 4`, `FN = 2`):

- `Precision = 6 ÷ (6 + 4) = 0,60` (60%).
- `Recall = 6 ÷ (6 + 2) = 0,75` (75%).

Tổng hợp đường Precision–Recall của từng lớp theo các mức confidence rồi lấy trung bình mọi lớp ra **mAP** (Mean Average Precision). `mAP50` chấm ở IoU 0,50; `mAP50-95` trung bình 10 ngưỡng từ 0,50 đến 0,95. Nếu `mAP50` cao mà `mAP50-95` tụt mạnh, hãy mở ảnh lỗi kiểm độ sát khung, vật nhỏ và nhãn.

## Nhãn thiếu và khung lỏng hại cả hai đầu

Tập dạy sót chiếc xe đậu lề có thể dạy máy coi xe là nền; tập chấm sót nhãn xe thật có thể phạt nhầm dự đoán đúng thành FP, kéo Precision tụt oan. Khung lỏng tay cũng rõ hậu quả: khung cùng tâm nhưng rộng và cao thêm 10% có diện tích `1,1 × 1,1 = 1,21` lần gốc, làm IoU tụt còn `1 ÷ 1,21 ≈ 0,83`.

Luôn chốt **label schema** (danh sách lớp, thứ tự mã lớp và thuộc tính) trước khi vẽ. Tên lớp nói vật là gì; bị che hay bị cắt mép tách sang thuộc tính, cách vẽ lúc bị che (như chỉ ôm phần thấy) theo quy tắc dự án. Khi cải thiện máy, kiểm dữ liệu trước khi đổi mô hình và mỗi vòng chỉ đổi một yếu tố.

## Dễ nhầm

- **Confidence 0,87 nghĩa là đúng 87%:** Đây chỉ là điểm nội bộ lọc khung, chưa phải xác suất đúng.
- **Hai khung trúng cùng xe đều là TP:** Mỗi vật chỉ ghép một lần; khung trùng vẫn là FP.
- **Chỉ nhìn mAP50 cao là đủ chạy thật:** Cần xem thêm `mAP50-95`, tách lớp, cỡ vật và mở ảnh lỗi.

## Nhớ nhanh

- Phát hiện vật thể trả về lớp, điểm tự tin và khung chữ nhật.
- Backbone trích đặc trưng, neck trộn cỡ, head sinh khung ứng viên.
- IoU đo độ khít; Precision đo độ chuẩn; Recall đo độ phủ vật thật.
- Nhãn thiếu hay khung lỏng làm hỏng cả lúc dạy lẫn lúc chấm.
