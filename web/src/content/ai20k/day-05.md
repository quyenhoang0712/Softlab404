---
day: 5
title: "Theo dấu từng người qua từng khung hình"
source: https://www.phantomarc.cv/day/5
---

Một camera cổng chợ quay 10 giây với bốn người luôn trong khung hình. Ở 30 khung hình mỗi giây, đoạn phim có 300 ảnh nối nhau. Nếu chỉ phát hiện từng ảnh riêng lẻ, máy gom về 1.200 khung người mà không biết ai là ai hay đi hướng nào.

## Nối thời gian bằng Track ID và cơ chế đoán–sửa

Bài toán **Multi-Object Tracking** (theo dõi nhiều vật thể đồng thời, viết tắt MOT) nối ảnh rời thành quỹ đạo liền mạch. Chìa khóa là **Track ID** (mã định danh đi theo đúng vật thật suốt đoạn phim). Trong 10 giây cổng chợ có 4 người luôn có mặt, gán chuẩn ra 1.200 khung nhưng chỉ 4 đường theo dấu. Track ID gắn với người thật, không dùng lại cho người khác và qua vòng đời từ xuất hiện, hoạt động, bị che, mất dấu, nhận lại đến kết thúc.

Cách phổ biến là **tracking-by-detection** (phát hiện từng ảnh rồi nối đường): mỗi khung qua phát hiện, dự đoán, ghép cặp và cập nhật. Máy ngoài đường chỉ nhìn quá khứ và hiện tại, còn người gán tua được tới lui cả đoạn phim.

Khi người qua ngã tư, **Kalman filter** (cơ chế "đoán rồi sửa" theo chuyển động) ước lượng vị trí kế tiếp; nếu cột đèn che vài khung, máy mượn dự đoán giữ dấu rồi chỉnh lại khi họ ló ra. Lúc ghép khung mới với đường cũ, thuật toán Hungarian tìm cách ghép một-một tối ưu tổng thể thay vì chọn vội cặp cao nhất. Các bộ theo dõi nối tiếp cải tiến: SORT ghép chuyển động cùng IoU; DeepSORT thêm **ReID** (nhận lại theo ngoại hình); ByteTrack giữ cả khung điểm thấp khi bị che; BoT-SORT bù chuyển động máy quay kèm ngoại hình; OC-SORT đoán quỹ đạo tốt hơn sau đoạn khuất.

## Nội suy khung mốc và năm lỗi ID hay gặp

Chỉnh tay 300 khung là bất khả thi. Người gán đặt khung ở các **keyframe** (khung mốc tại đầu, cuối, chỗ rẽ, đổi tốc độ hay quanh đoạn che). Phần mềm điền khung giữa bằng **linear interpolation** (nội suy tuyến tính đi thẳng giữa hai mốc).

Thử tính tay: tọa độ `x` của xe máy là 100 ở khung 10 và 220 ở khung 20. Tại khung 13, tỉ lệ là `(13 − 10) ÷ (20 − 10) = 0,3`, nên `x = 100 + 0,3 × (220 − 100) = 136`. Vì nội suy đi thẳng, xe rẽ 90 độ làm khung cắt góc cua; phải thêm mốc quanh khúc cua và kiểm khung giữa. Mô hình học từ các khung đã nội suy đó. Khi người bị che một phần, chuẩn như MOT17 dùng **amodal box** (khung ước lượng toàn thân kể cả phần bị che) kèm cờ bị che; khuất hẳn hoặc ra khỏi ảnh thì bật cờ ra ngoài để tắt khung. Ngưỡng khuất vẫn giữ ID (ví dụ 2 giây nếu chắc cùng người) tuỳ quy tắc dự án.

| Tên lỗi | Chuyện xảy ra | Hậu quả |
| --- | --- | --- |
| ID switch | ID nhảy sang người khác | Sai vận tốc, quỹ đạo |
| Fragmentation | Một người vỡ nhiều ID | Đếm thừa người |
| Lost ID | Còn người, mất khung | Đứt lịch sử đi lại |
| Track merge | Một khung ôm hai người | Đếm thiếu, sai cỡ |
| False track | Theo dõi bóng, cột | Sinh người ảo |

Nhãn ID sai phá trực tiếp bước dạy ReID vì máy học "cùng hay khác người" từ ảnh cắt gắn Track ID.

## MOTA 98% nhưng vẫn tráo nhầm người

Thước đo kinh điển là **MOTA** (gộp `FN`, `FP` và số lần tráo ID `IDSW`), tính bằng `1 − (FN + FP + IDSW) ÷ GT` (`GT`: tổng khung chuẩn; tối đa 1, có thể âm). Đi kèm là **IDF1** (đo khả năng giữ đúng một ID suốt cả đoạn phim).

Thử tính tay: 2 người xuất hiện đủ 50 khung (`GT = 100`), `FN = 0`, `FP = 0`, nhưng tại khung 26 bị tráo ID đến hết khung 50 (`IDSW = 2`):

- `MOTA = 1 − (0 + 0 + 2) ÷ 100 = 0,98` (98%).
- Ghép toàn đoạn, mỗi ID đúng chủ 25 khung và nhầm 25 khung (`IDTP = 50`, `IDFP = 50`, `IDFN = 50`), nên `IDF1 = (2 × 50) ÷ (2 × 50 + 50 + 50) = 0,50` (50%).

MOTA đẹp 98% nhưng máy đã tráo người suốt nửa video. Vì vậy luôn đọc MOTA cùng IDF1 (hoặc HOTA).

## Dễ nhầm

- **MOTA gần 100% là giữ ID chuẩn:** Tráo ID giữa video làm sai nửa sau mà MOTA hầu như không giảm; phải đọc thêm IDF1.
- **Đặt keyframe đều mỗi 20 khung là đủ:** Nội suy trượt khi rẽ hay đổi tốc độ; phải đặt mốc theo chuyển động thực.
- **Nhầm lỗi "track merge" với thao tác "merge":** Lỗi là một khung ôm hai người; thao tác merge là nối hai đoạn của cùng người.

## Nhớ nhanh

- Phát hiện xem từng ảnh; theo dõi nối cùng vật qua thời gian nhờ Track ID.
- Kalman đoán–sửa; Hungarian ghép một-một; ReID nhận lại theo ngoại hình.
- Nhãn ID sai phá ReID dù khung vẽ khít.
- Luôn đọc MOTA cùng IDF1.
