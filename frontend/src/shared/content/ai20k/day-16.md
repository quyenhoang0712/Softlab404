---
day: 16
title: "Thu đúng dữ liệu thay vì gom cho đầy kho"
source: https://www.phantomarc.cv/day/16
---

"Mô hình nhận diện người ban đêm kém quá, chụp thêm ít ảnh đi!" Nghe xuôi tai, nhưng nếu bạn vội xách máy ra đường ngay thì dễ tốn vài tuần mà AI vẫn dậm chân tại chỗ. Mình kể bạn nghe cách tìm đúng chỗ mô hình yếu để thu đúng thứ nó cần.

## Chốt đặc tả dữ liệu và soi lỗi theo nhóm cảnh

Cách làm lấy chất lượng dữ liệu làm gốc gọi là **Data-centric AI** (cải thiện mô hình qua vòng lặp đo lỗi, thu, gán nhãn và đo lại). Trước khi đi quay, biến lời nhờ mơ hồ thành **Data Contract** (bản thỏa thuận nêu mục tiêu, cảm biến, quy tắc nhãn, số cảnh độc lập, chuẩn chất lượng và quyền dùng).

Trọng tâm là **ODD** (điều kiện hoạt động như đường đêm mưa, góc camera, mức che khuất). Thay vì nhìn điểm trung bình, chia lỗi theo **slice** (nhóm chung điều kiện như "đêm mưa"). Khi tính **recall** (tỷ lệ đối tượng thật được tìm đúng), mẫu số là số đối tượng thật hợp lệ, không phải số ảnh. Giả sử một nhóm có 100 người thật và máy sót 62 người: máy tìm được `100 - 62 = 38`, nên recall là `38 ÷ 100 = 38%`.

Không phải lỗi nào cũng cần chụp thêm. Camera không thấy ghế sau thì chụp thêm vạn ảnh máy vẫn mù — phải đổi chỗ gắn camera. Sai quy tắc nhãn thì sửa quy tắc trước. Khi ưu tiên nhóm thu, xét an toàn, tần suất gặp, tỷ lệ lỗi và chi phí thay vì chỉ nhìn điểm thấp nhất.

## Đào kho cũ và phối hợp ba nhóm mẫu

Trước khi quay mới, tìm trong kho hợp lệ bằng **embedding** (dãy số mô tả đặc trưng ảnh). CLIP tìm ảnh từ câu chữ như "người đi bộ cạnh ô tô", DINOv3 tìm tương đồng ảnh chứ không mặc định tìm chữ, còn mô hình ngôn ngữ thị giác giúp kiểm quan hệ phức tạp nhưng vẫn cần người xác minh.

| Loại mẫu | Ví dụ đời thường | Sửa lỗi gì |
| --- | --- | --- |
| Hard positive | Người áo tối bị che | Giảm bỏ sót |
| Hard negative | Ảnh người trên áp phích | Giảm báo nhầm |
| Mẫu thường | Người đi rõ ban ngày | Tránh lệch phân phối |

Với **hard negative** (ảnh dễ đánh lừa máy như áp phích người ngoài chợ), phải soi kỹ kẻo sót người thật chưa gán nhãn. Khi dùng **active learning** (chọn thông minh mẫu chưa gán), đừng chỉ lấy ảnh máy kém tự tin nhất vì dễ lặp cảnh và bỏ sót lỗi máy rất tự tin; trộn thêm độ đa dạng và mẫu ngẫu nhiên.

## Tính ca hiếm, giữ sạch tập kiểm tra và bản quyền

Để thấy kho thiếu đâu, lập **coverage matrix** (ma trận độ phủ đếm cảnh độc lập theo từng tổ hợp điều kiện); 50 khung hình cắt trong hai giây video không phải 50 cảnh độc lập. Thử tính tay: giả sử một ca nguy hiểm xuất hiện trung bình 1 lần trong 10.000 lượt độc lập. Muốn gặp 200 ca bằng quay ngẫu nhiên, số lượt kỳ vọng là:

`200 ÷ (1 ÷ 10.000) = 2.000.000` lượt — và kỳ vọng vẫn chưa bảo đảm thu đủ.

Khi gộp dữ liệu ngoài, hộp hai góc `[668, 186, 750, 247]` đổi sang góc trên trái kèm rộng, cao thành `[668, 186, 82, 61]` (`750 - 668 = 82`, `247 - 186 = 61`). Đổi tọa độ khác đổi nghĩa lớp: gộp người lái và xe đạp thành người đi xe đạp phải ghép đúng cặp, kiểm hộp và giữ vùng bỏ qua (không gán là nền).

Chống **data leakage** (rò rỉ dữ liệu làm điểm đẹp ảo) bằng cách tách tập học, tinh chỉnh, kiểm tra theo chuyến xe, cảnh hoặc người; không dùng ảnh lỗi ở tập kiểm tra chọn ảnh học. Dữ liệu có điều khoản phi thương mại (NC) không tự được dùng thương mại; lưu **manifest** (sổ truy vết nguồn, phiên bản, giấy phép). Đổi tên thành `P017` khi video rõ mặt mới là giả danh hóa, chưa ẩn danh (đây không phải tư vấn pháp lý, quy định có thể đổi). Khi chạy **PoC** (thử nghiệm nhỏ), trúng 9/20 ảnh (45%) so với 4/20 (20%) ngẫu nhiên mới chứng minh lọc ảnh tốt hơn, chưa chứng minh mô hình tăng điểm.

## Dễ nhầm

- **Nhóm recall thấp nhất luôn thu trước.** Chưa chắc; còn tùy an toàn, tần suất gặp và chi phí.
- **Đổi tên thành mã là ẩn danh.** Video còn rõ mặt mới là giả danh hóa, vẫn cần kiểm soát truy cập.
- **Chọn trúng ảnh khó gấp đôi ngẫu nhiên là mô hình giỏi hơn.** Đó mới là kết quả lọc ảnh, chưa thay cho đo sau huấn luyện.

## Nhớ nhanh

- Chốt đặc tả đo được và soi lỗi theo nhóm cảnh trước khi thu.
- Lỗi góc camera hay quy tắc nhãn thì chụp thêm ảnh không sửa được.
- Tách tập kiểm tra theo cảnh hoặc chuyến xe; không dùng tập kiểm tra cuối để chọn ảnh học.
- Kiểm giấy phép thương mại, lưu sổ truy vết và chỉ kết luận đúng điều đã đo.
