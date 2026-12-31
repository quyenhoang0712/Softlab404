---
day: 9
title: "Kiểm lỗi tự động và bàn giao dữ liệu sạch"
source: https://www.phantomarc.cv/day/9
---

Một đội mất cả tuần gán 2.000 ảnh đường phố rồi gửi sang nhóm huấn luyện AI. Năm phút sau bên nhận báo chương trình vừa đọc đã sập vì ba ảnh thiếu file nhãn và một khung tràn mép. Mình gặp chuyện này hoài, và hầu hết đều chặn được bằng kiểm lỗi tự động cùng quy trình bàn giao rõ ràng.

## Máy bắt lỗi quy tắc, người lo chuyện ý nghĩa

Bạn cần tách rõ phạm vi của **automated QC** (kiểm chất lượng tự động bằng mã theo quy tắc). Máy bắt rất nhanh lỗi trắng đen: thiếu file nhãn, mã lớp ngoài danh sách, khung tràn biên, hay hai file giống hệt từng byte.

Nhưng máy không hiểu ảnh. Nhầm xe bán tải thành xe con (hai mã đều hợp lệ), khung lệch nhẹ, hay ảnh đường trống không cần file nhãn theo luật đều cần mắt người xem. Bộ lọc tìm khung rộng dưới 60 điểm ảnh chỉ khoanh vùng để rà lại, không xóa hàng loạt khi chưa lưu, đếm và xác nhận.

Ngay cả lọc ảnh trùng cũng có giới hạn. Cách hay dùng là tính **checksum** (mã băm đại diện file, như MD5) để tìm file giống từng byte. Nếu ảnh ngã tư có bản thu nhỏ 90%, dữ liệu byte đã đổi nên hai mã MD5 khác hẳn; bắt trùng gần đúng phải so khớp theo hình ảnh.

## Tính tay khung tràn mép và cái bẫy báo cáo rỗng

Định dạng COCO lưu góc trên trái cùng rộng, cao theo điểm ảnh; còn YOLO lưu tâm `x`, `y` và rộng `w`, cao `h` chia về thang 0 đến 1. Thử kiểm dòng YOLO có mã lớp hợp lệ `2`, với bốn số `0,95`, `0,40`, `0,20`, `0,30`. Cả bốn số đều trong đoạn 0 đến 1 nên nhìn qua tưởng ổn. Ta tính mép phải khung:

- Nửa chiều rộng = 0,20 ÷ 2 = 0,10.
- Mép phải = 0,95 + 0,10 = 1,05.

Vì 1,05 lớn hơn 1, khung này đã tràn mép phải ảnh. Chỉ kiểm từng số từ 0 đến 1 là chưa đủ; phải kiểm cả bốn cạnh `x - w/2`, `x + w/2`, `y - h/2`, `y + h/2`.

Báo cáo kiểm tự động rỗng cũng không chứng minh lô sạch. Có thể bạn chạy nhầm thư mục, bỏ sót `.png`, hoặc công cụ lỗi giữa chừng mà không báo. Để kiểm công cụ, mình dùng **fault injection** (chèn sẵn lỗi đã biết vào bản sao dữ liệu); chắc hơn thì thử thêm trên bộ lỗi ẩn và dữ liệu sạch để đo báo động giả.

## Dây chuyền khép kín và bàn giao trọn vẹn

Nên nối các bước thành **pipeline** (dây chuyền có đầu vào, đầu ra rõ ràng): nhận dữ liệu → máy gợi ý → người sửa → kiểm tự động → xuất. Lọc trùng ngay cửa vào giúp đỡ gán hai lần; lỗi bắt buộc (mã lớp lạ hay công cụ hỏng) phải chặn xuất và trả về sửa.

Khi chia tập học và tập thi, phải chặn **data leakage** (rò rỉ dữ liệu khi ảnh quá giống nhau lọt sang hai tập). Camera hành trình qua chợ quay 30 khung mỗi giây: chia ngẫu nhiên từng ảnh đẩy hai tấm cách nhau tích tắc sang hai bên, làm điểm thi cao giả. Cách đúng là chia theo cảnh hoặc chuyến đi.

Lô bàn giao tối thiểu cần bốn phần: **manifest** (danh sách file kèm mã cảnh và mã kiểm tra), thống kê nhãn tổng và theo lớp, phiên bản sổ tay, và báo cáo kiểm chất lượng. Đừng hiểu quá đà từng bằng chứng:

| Bằng chứng | Xác nhận được | Chưa bảo đảm |
|---|---|---|
| SHA-256 khớp | File nguyên vẹn | Nhãn đúng, sạch |
| 49/50 ảnh đạt | 98% trong mẫu | Cả lô đúng 98% |
| Báo cáo 0 lỗi | Qua quy tắc đã quét | Sạch lỗi ngữ nghĩa |

Bàn giao chỉ xong khi có bản chụp bất biến (không ghi đè bản cũ), giữ **dataset lineage** (dấu vết từ nguồn gốc tới mô hình đã học) và bên nhận mở thử xác nhận. Lộ mặt người chưa làm mờ khi quy định yêu cầu phải giữ lô và xử lý trong hệ thống được cấp phép. Nếu lỗi lộ ra *sau khi* huấn luyện, cần chặn bản cũ, truy các mô hình ảnh hưởng, tạo bản mới bất biến (v2) và để đội mô hình đánh giá hay huấn luyện lại, vì sửa dữ liệu không tự chữa mô hình cũ.

## Dễ nhầm

- Báo cáo tự động 0 lỗi là lô sạch. Vẫn phải kiểm số ảnh quét và ngữ nghĩa bằng mắt người.
- SHA-256 khớp là nhãn chuẩn. Mã băm chỉ chứng minh file không đổi lúc truyền.
- Sửa đè file lỗi là xong. Phải tạo phiên bản mới để truy vết và kiểm lại mô hình cũ.

## Nhớ nhanh

- Mã tự động bắt lỗi quy tắc; người lo ngữ nghĩa và ca cảnh báo.
- Thử công cụ bằng lỗi chèn sẵn; lỗi chạy công cụ phải chặn dây chuyền.
- Chia tập theo cảnh hoặc chuyến đi để tránh rò rỉ dữ liệu.
- Bàn giao đủ hồ sơ, giữ bản bất biến, bảo vệ riêng tư và chờ bên nhận xác nhận.
