---
day: 19
title: "Xây dây chuyền dữ liệu và chọn mẫu thông minh"
source: https://www.phantomarc.cv/day/19
---

Mở xe bánh mì nhỏ bán vài chục ổ mỗi sáng, một người tự làm vẫn ổn. Nhưng khi đơn lên cả nghìn ổ mỗi ngày, bạn phải chia thành dây chuyền rõ từng khâu và có người kiểm vị. Làm dữ liệu AI cũng vậy: mình kể bạn cách vận hành hàng chục nghìn khung hình gọn gàng mà không đốt ngân sách.

## Dây chuyền sáu khâu và hồ sơ từng lô

Một **pipeline** (dây chuyền dữ liệu rõ đầu ra ở mỗi bước) gồm sáu khâu: thu hoặc sinh dữ liệu, chọn mẫu, gán nhãn, kiểm tự động, kiểm người, bàn giao và đo đạc. Kết quả đo lỗi cuối dây chuyền quay về chỉ đường cho chọn mẫu vòng sau.

Dữ liệu gom theo từng **batch** (lô có mã, người phụ trách, một trạng thái). Mỗi lô có **manifest** (hồ sơ nguồn, phiên bản mô hình, chính sách chọn, quy định nhãn, báo cáo kiểm duyệt, quyết định). Máy quét hình thức 100% lô và tạo **pre-label** (nhãn máy gợi ý, chỉ lợi khi giảm tổng công kiểm và sửa). Người rà ca gắn cờ và kiểm thêm mẫu ngẫu nhiên để bắt lỗi máy sót.

## Học chủ động: nhờ mô hình chỉ ra ảnh đáng gán

Thay vì gán cả kho, **active learning** (học chủ động theo vòng) chọn ảnh có ích nhất để gán rồi học lại, chấm lại kho mỗi vòng. Lúc khởi đầu chưa có mô hình tốt, chọn tập **seed** (tập nhãn khởi đầu) phủ đều ngày, đêm, mưa, ngược sáng theo từng nhóm cảnh hoặc ảnh tiêu biểu mỗi cụm; chỉ loại ảnh hỏng không gán được.

Khi mô hình ổn, kết hợp **uncertainty** (độ bất định dự đoán), độ đa dạng (ảnh độc lập cùng video cách nhau từ 3 giây — không áp cho tracking) và hạn ngạch nhóm lỗi. Bất định do ảnh mờ lóa khó giảm khi thêm nhãn, còn bất định do thiếu cảnh có thể giảm. Độ tự tin cũng chưa mặc nhiên bằng xác suất đúng thật nếu chưa hiệu chỉnh.

Tính tay hai cách đo bất định cho hai hộp ở bài toán 3 lớp:
- Hộp A: `(0,50; 0,49; 0,01)` (`p1 = 0,50`, `p2 = 0,49`).
- Hộp B: `(0,40; 0,30; 0,30)` (`p1 = 0,40`, `p2 = 0,30`).

Theo độ kém tự tin (`1 - p1`): A là `0,50`, B là `0,60` nên chọn B. Theo **margin** (hiệu `p1 - p2`, càng nhỏ càng phân vân): A là `0,01`, B là `0,10` nên chọn A. Trên ảnh nhiều hộp, Max nhắm hộp khó nhất, Mean dễ pha loãng, Sum hay gom ảnh đông xe làm đội công; vật bị sót không có hộp để chấm. Muốn chứng minh học chủ động hơn ngẫu nhiên, phải so hai nhánh độc lập cùng ngân sách lặp nhiều seed, không so hai phần một lô.

## Kiểm chất lượng và đo công trên khung hình đạt

Kiểm tự động bắt nhanh lỗi hình thức: hộp YOLO tâm `x = 0,95`, rộng `w = 0,20` có cạnh phải `0,95 + 0,20 ÷ 2 = 1,05`, vượt mép `1,0` nên bị gắn cờ. Nhưng 0 lỗi hình thức chưa chứng minh nhãn đúng nghĩa. Người duyệt rà mẫu ngẫu nhiên, dùng **gold set** (ảnh chuẩn đối chiếu). Hai hộp khớp một-một khi cùng lớp và đạt ngưỡng **IoU** (phần giao chia phần gộp). Lưu ý: 0 lỗi trên 50 ảnh ngẫu nhiên chưa chứng minh lỗi lô dưới 2% (cận trên 95% khoảng 5,8%).

| Quyết định | Khi nào chọn | Bước tiếp theo |
| --- | --- | --- |
| Release | Đủ chứng cứ đạt chuẩn | Bàn giao, lưu hồ sơ |
| Rework | Xác nhận lỗi thật | Trả sửa, kiểm lại |
| Hold | Quy định còn mơ hồ | Tạm giữ thống nhất |

Đo năng suất phải tính trên khung hình *đạt chuẩn*. Giả sử A gán 12 giây mỗi khung hình, lỗi 20%; B gán 20 giây, lỗi 2%. Mỗi khung hình lỗi tốn 60 giây sửa một lần là đạt:
- Với A: `12 + 0,20 × 60 = 24 giây` mỗi khung hình đạt.
- Với B: `20 + 0,02 × 60 = 21,2 giây` mỗi khung hình đạt.

Người gán chậm mà chắc tốn ít công hơn; giá thành cũng cộng đủ công người lẫn tiền máy chia cho số khung hình đạt.

## Dễ nhầm

- **Kiểm tự động 0 lỗi là bàn giao ngay.** Sai; kiểm hình thức không thấy nhầm lớp hay sót vật, cần người rà ngữ nghĩa.
- **Số cờ trên hộp chia tổng khung hình ra tỷ lệ khung hình lỗi.** Một khung hình có thể nhiều cờ hoặc báo nhầm; đó mới là mật độ cờ.
- **Kiểm 50 mẫu thấy 0 lỗi là lỗi lô dưới 2%.** Cận trên 95% vẫn khoảng 5,8%, chưa đủ chốt ngưỡng 2%.

## Nhớ nhanh

- Vận hành theo dây chuyền sáu khâu có mã lô, hồ sơ truy vết và phản hồi.
- Học chủ động cần tập khởi đầu phủ đều cảnh, kết hợp bất định với đa dạng, chấm lại mỗi vòng.
- Kết hợp máy quét cả lô với người rà ca gắn cờ, bộ đáp án chuẩn và mẫu ngẫu nhiên.
- Đo năng suất và chi phí trên mỗi khung hình đạt chuẩn, gồm công sửa và tiền máy.
