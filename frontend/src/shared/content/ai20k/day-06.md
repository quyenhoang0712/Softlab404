---
day: 6
title: "Thu dữ liệu tử tế và giữ kín đời tư"
source: https://www.phantomarc.cv/day/6
---

Một nhóm kỹ sư gắn camera lên xe chạy suốt tuần nắng, thu hàng nghìn đoạn phim sắc nét. Tới mùa mưa, hệ thống nhận diện xe máy ban đêm trượt hàng loạt, rồi lại vướng rắc rối vì lộ mặt và biển số người đi đường. Trước khi bấm quay, có nhiều việc quyết định thành bại hơn hẳn chuyện quay thật nhiều.

## Quay đúng chỗ cần, không phải quay đầy ổ

Thu dữ liệu bắt đầu từ **capture plan** (kế hoạch nêu mục đích, căn cứ xử lý, tuyến đường, góc máy và tiêu chí đạt). Để tránh điểm mù, đội lập **coverage matrix** (ma trận phủ từ bốn trục trở lên: ánh sáng, thời tiết, môi trường, đối tượng). Chỉ tiêu chia theo rủi ro và ngân sách chứ không chia đều máy móc; ưu tiên ca khó như xe máy bị che, người bước ra sau ô tô đậu hay đêm mưa lóa đèn.

Khi bối cảnh chạy thật khác lúc thu, dữ liệu gặp **domain shift** (đổi phân bố giữa lúc học và vận hành). Ảnh mới tối hơn mới là tín hiệu đổi phân bố, chưa đủ kết luận hiệu năng tụt; cần đo chỉ số công việc theo từng **slice** (nhóm điều kiện như đêm mưa hay loại xe).

## Kiểm dữ liệu thô, đồng bộ và chống rò rỉ

Với nhiều cảm biến, cần tách **calibration** (hiệu chuẩn hình học như độ méo ống kính, góc lắp) khỏi đồng bộ giờ. Hai camera cùng quay 30 FPS không bảo đảm khớp giờ vì đồng hồ vẫn có thể lệch mốc hay trôi dần; cần kiểm theo ngưỡng lệch của dự án.

Dữ liệu thô được rà lỗi nhòe, lóa, tối, lệch giờ rồi chia ba nhánh: giữ dùng (KEEP), xem lại (REVIEW), hoặc quay lại (RECAPTURE) nếu hỏng thật. Cảnh mưa hơi lóa nhưng thấy xe dễ bị điểm tự động chấm thấp; hãy đưa vào REVIEW thay vì xóa tự động. Khi lọc trùng, mã băm chỉ bắt bản giống từng bit; khung gần trùng cần người duyệt để giữ cảnh hiếm. Luôn chia tập học–chấm theo cảnh và khóa riêng tập **heldout evaluation** (tập đánh giá độc lập không dùng chỉnh ngưỡng hay chọn thuật toán).

## Bảo vệ đời tư từ gốc và cổng kiểm duyệt

**Privacy by design** (bảo vệ dữ liệu cá nhân ngay trước và trong lúc thu) đòi hỏi giảm dữ liệu nhạy cảm từ đầu. Trọng tâm là **PII** (thông tin nhận diện cá nhân như mặt, biển số theo bối cảnh, giọng nói, GPS kèm giờ). Làm mờ mặt và biển số chưa đủ nếu còn EXIF, GPS chính xác, tên file lộ tên tài xế hay bản gốc mở tự do. Để vừa truy nguồn vừa kín danh tính, ta lập **provenance** (hồ sơ truy vết nối bản gốc với bản dẫn xuất qua mã băm, thời điểm, phiên bản xử lý), dùng tên file trung tính và khóa quyền xem GPS chính xác.

Kiểm toán che mờ kết hợp mẫu ngẫu nhiên với nhóm rủi ro cao để đo **PII Miss Rate** (vùng PII thật sót hoặc che chưa đạt chia tổng vùng PII thật). Ví dụ mẫu đêm có 80 biển số xe máy thật, người duyệt thấy 6 vùng còn đọc được hay sót: `PII Miss Rate = 6 ÷ 80 = 0,075` (7,5%). Mẫu số là 80 biển số chứ không phải số ảnh; tỉ lệ chung thấp không cứu được nhóm rủi ro sót 7,5%. Về pháp lý, tại Việt Nam, Nghị định 13/2023 được thay bằng Luật 91/2025/QH15 cùng Nghị định 356/2025/NĐ-CP (nơi khác có GDPR, CCPA/CPRA). Dữ liệu qua nhiều kho hay gửi ra nước ngoài cần bản đồ luồng và quy trình xóa cả bản sao, nhãn dẫn xuất (có xét ngoại lệ). Đây không phải tư vấn pháp lý; quy định có thể thay đổi và phạm vi áp dụng cần pháp chế xác minh.

Trước khi đi tiếp, mỗi lô qua **quality gate** (cổng kiểm duyệt độ phủ, kỹ thuật, đời tư, truy vết và người duyệt):

| Quyết định | Khi nào chọn | Hành động |
| --- | --- | --- |
| GO | Đủ phủ, đạt kỹ thuật, rõ quyền | Sang bước kế |
| HOLD | Thiếu hồ sơ, chưa rõ quyền | Tạm dừng, bổ sung |
| RECAPTURE | Hỏng dữ liệu, hổng ô chính | Thu bổ sung |

Cổng này kiểm cả ý nghĩa dữ liệu lẫn hồ sơ gốc, tránh lỗi âm thầm như file nhãn đúng cú pháp nhưng đảo mã hai lớp xe.

## Dễ nhầm

- **Cùng 30 FPS là khớp giờ:** Tốc độ khung hình không bảo đảm đồng bộ đồng hồ; vẫn phải kiểm lệch và trôi.
- **Làm mờ mặt, biển số là hết rủi ro:** EXIF, GPS, tên file hay bản gốc mở tự do vẫn dễ lộ danh tính.
- **Xóa tự động clip điểm thấp:** Cảnh mưa hơi lóa nhưng thấy xe là ca khó quý; cần đưa người xem lại.

## Nhớ nhanh

- Lập kế hoạch thu và ma trận phủ theo rủi ro trước khi quay.
- Tách hiệu chuẩn hình học với đồng bộ giờ; chia theo cảnh và giữ tập chấm độc lập.
- Bảo vệ đời tư trên ảnh, siêu dữ liệu, bản gốc và đo sót PII theo nhóm rủi ro.
- Qua cổng kiểm duyệt khi đủ bằng chứng kỹ thuật, pháp lý và người duyệt.
