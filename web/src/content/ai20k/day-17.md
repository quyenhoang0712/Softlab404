---
day: 17
title: "Tạo dữ liệu giả để dạy AI học ca hiếm"
source: https://www.phantomarc.cv/day/17
---

Không ai dám thuê người lao ra sau đuôi xe buýt giữa đêm mưa tầm tã chỉ để quay vài trăm ảnh dạy xe tự lái. Nhưng những ca vừa hiếm vừa nguy hiểm ấy lại là lúc AI dễ sai nhất. Mình kể bạn nghe cách dùng dữ liệu máy tạo ra để lấp chỗ trống mà vẫn an toàn.

## Chọn mô phỏng 3D hay AI vẽ ảnh cho ca hiếm

Nguyên tắc đầu tiên: **synthetic data** (dữ liệu do mô phỏng hoặc AI tạo ra) chỉ bổ sung ca hiếm, nguy hiểm, chưa có ảnh thật hoặc cần chỉnh thời tiết. Nó không thay dữ liệu thật, và tập đánh giá cuối bắt buộc là ảnh thật.

| Tiêu chí | Mô phỏng 3D (CARLA) | AI sinh ảnh / video |
| --- | --- | --- |
| Cảm biến | Camera, LiDAR, radar | Chủ yếu ảnh 2D, video |
| Điều khiển | Chỉnh rõ thông số | Linh hoạt theo chữ |
| Nhãn | Xuất sẵn từ cảnh 3D | Phải gắn, kiểm lại |

Phần mềm giả lập như **CARLA** (môi trường lái xe 3D điều khiển bằng mã) cho phép chỉnh góc mặt trời âm để tạo đêm, tăng sương mù hay mưa theo đúng số. Còn AI sinh ảnh hay **world model** (mô hình sinh video cố giữ vật lý cảnh) tạo được bối cảnh đời thực khó dựng 3D nhưng không tự có nhãn tin cậy.

## Chốt kịch bản, đồng bộ cảm biến và chạy thử

Trước khi sinh cả lô, viết **scenario sheet** (phiếu kịch bản sáu mục: khung giờ, thời tiết, bản đồ, mật độ xe, góc đặt camera và số khung hình). Nếu dùng AI vẽ ảnh, câu mô tả cũng đủ sáu phần tương ứng: cảnh, giờ và thời tiết, góc máy, vật thể và số lượng, phong cách ảnh và ca đặc biệt.

Camera mô phỏng phải khớp xe thật về vị trí, góc mở và độ phân giải; chạy thử năm tấm đối chiếu thông số rồi mới sinh hàng loạt. Khi thu cùng lúc camera và LiDAR, bật **synchronous mode** (chế độ đồng bộ theo nhịp đồng hồ) để ảnh và mây điểm khớp khung hình. Giả sử mỗi nhịp 0,05 giây và cảm biến lấy mẫu mỗi 0,5 giây: sau 200 nhịp (10 giây) thu 20 cặp khớp mã khung hình; thiếu hay lệch một tệp thì loại cả bộ ba ảnh–mây điểm–nhãn. Lưu riêng **seed** (số khởi tạo ngẫu nhiên) cho sinh cảnh và cho rút mẫu kiểm tra.

## Soát nhãn tự sinh và tính cỡ mẫu kiểm tra

Nhãn từ cảnh 3D không tự sạch vì máy dễ gán người quá nhỏ hoặc khuất kín. Ta dùng **visible ratio** (diện tích lộ trên mặt nạ chia diện tích hộp 3D chiếu xuống ảnh) để lọc. Nếu luật loại hộp dưới 400 pixel vuông hoặc tỷ lệ dưới 0,3 thì hộp `20 × 20 = 400` với tỷ lệ `0,3` vẫn giữ vì dùng dấu "nhỏ hơn".

Chú ý chiều trục khi đổi định dạng: CARLA đặt trục `y` hướng phải còn hệ mây điểm KITTI hướng trái; quên đổi dấu `y` và góc quay sẽ làm xe bên phải nhảy hộp sang trái. Với ảnh và video AI, soi biển báo, bóng đổ và vật biến mất giữa clip. Nhờ AI sửa ảnh thật thành đêm mưa thì chỉ coi hộp cũ là **pre-label** (nhãn nháp để người rà từng cái) vì vật có thể dịch chỗ.

Với lô từ 30 ảnh trở lên, quy tắc kiểm hay dùng là rút ngẫu nhiên có seed ít nhất 30 ảnh hoặc 10% cỡ lô, lấy mức lớn hơn (lô dưới 30 kiểm hết): lô 300 kiểm tối thiểu `30`, lô 1.000 kiểm `100`. Giả sử kiểm 30 ảnh của lô 300 gặp 3 ảnh lỗi vì người ngồi sau cửa kính xe buýt bị đánh nhầm thành người đi bộ: tỷ lệ lỗi `3 ÷ 30 = 10%`, vượt ngưỡng 5%. Khi đó phải **Hold** (tạm giữ lô) để sửa luật lọc cho cả lô rồi kiểm lại. Nếu ảnh AI bị loại 25% (giữ 75%), muốn thu 300 ảnh đạt cần sinh khoảng `300 ÷ 0,75 = 400` ảnh và kiểm điều khoản dùng. Gắn thẻ **provenance** (hồ sơ nguồn gồm công cụ, phiên bản, kịch bản hay câu mô tả, seed cảnh và seed kiểm mẫu) cho từng ảnh.

## Dễ nhầm

- **Nhãn mô phỏng 3D luôn sạch 100%.** Sai; vẫn có hộp quá nhỏ, người sau kính hay lệch chiều trục.
- **Nhờ AI đổi thời tiết ảnh thật thì giữ hộp cũ.** AI có thể làm vật dịch chỗ hoặc biến dạng; luôn rà từng hộp.
- **Khung đầu video AI đẹp là cả clip đạt.** Video AI dễ mất vật hay đứt mã giữa đoạn nên phải soát từng đoạn.

## Nhớ nhanh

- Dữ liệu tổng hợp bổ sung ca hiếm và nguy hiểm, không thay tập đánh giá cuối bằng ảnh thật.
- Khớp camera với xe thật, bật đồng bộ và chạy thử vài tấm trước khi sinh cả lô.
- Lọc hộp khuất, kiểm chiều trục khi đổi định dạng và soát kỹ ảnh, video AI.
- Mẫu kiểm vượt ngưỡng thì giữ lô sửa gốc rồi kiểm lại, lưu hồ sơ nguồn gốc.
