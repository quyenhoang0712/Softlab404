---
day: 3
title: "Khi khung chữ nhật chưa đủ: tô từng điểm ảnh"
source: https://www.phantomarc.cv/day/3
---

Thử kẻ một khung chữ nhật ôm khúc cua con đường trước hẻm nhà bạn: gần nửa bên trong khung lại là vỉa hè, cột điện và tường rào. Khi xe tự lái cần biết từng tấc mặt đường chạy được hay muốn đo diện tích vũng nước, khung chữ nhật quá thô. Lúc đó máy phải tô nhãn cho từng điểm ảnh.

## Ba kiểu tô ảnh: Semantic, Instance và Panoptic

Gán lớp cho từng pixel gọi là **image segmentation** (phân vùng ảnh). Kết quả là một **mask** (tấm mặt nạ cùng cỡ ảnh gốc ghi lớp từng pixel), và dữ liệu dạy là các cặp ảnh–mặt nạ.

Người làm nghề chia ảnh thành hai loại. Nhóm **things** (các vật đếm được như người, xe máy, ô tô) có ranh giới riêng từng cá thể. Nhóm **stuff** (vùng nền không đếm thành chiếc như đường, trời, vỉa hè) chỉ cần biết vùng phủ.

| Kiểu | Gán cho ai | Đếm từng vật |
| --- | --- | --- |
| Semantic | Mọi pixel | Không |
| Instance | Từng vật riêng | Có |
| Panoptic | Mọi pixel | Có (cho things) |

Xe tự lái cần biết pixel nào là mặt nhựa chạy được thì dùng **semantic segmentation** (gán lớp mọi pixel, không tách từng vật). Camera cổng chợ cần đếm người đứng sát nhau thì dùng **instance segmentation** (tạo mặt nạ và mã riêng từng vật). Muốn vừa phủ trời, đường vừa tách từng xe thì dùng **panoptic segmentation** (kết hợp cả hai).

## Mạng U-Net nhìn vừa rộng vừa nét

Tô từng pixel gặp mâu thuẫn: nhìn sát vài chấm màu thì mất ngữ cảnh, thu nhỏ ảnh để hiểu cả phố lại nhòe biên. Kiến trúc **U-Net** (mạng chữ U ban đầu làm cho ảnh y tế ít dữ liệu) giải bằng ba phần. **Encoder** (nhánh thu nhỏ ảnh) nắm ngữ cảnh rộng. **Decoder** (nhánh phóng to về cỡ gốc) đưa nhãn về từng pixel. Chìa khóa là **skip connection** (đường nối tắt chuyển thẳng chi tiết từ nhánh thu nhỏ sang nhánh phóng to) để giữ sắc biên. Cuối cùng máy tính xác suất từng lớp ở mỗi pixel rồi chọn lớp cao nhất.

Cái bẫy lớn là nền chiếm gần hết ảnh. Giả sử 95% ảnh là mặt đường và 5% là ổ gà. Nếu máy đoán sạch là đường, tỉ lệ đúng theo pixel vẫn đạt 95% dù IoU của ổ gà bằng 0. Do đó, ngoài hàm phạt từng pixel (cross-entropy), người ta thường ghép **Dice loss** (hàm phạt `1 − Dice`, tập trung vào độ trùng vùng vật) để buộc máy để tâm vùng nhỏ.

## Vẽ viền đúng, tính tiền công và kiểm biên

Vật cạnh sắc như biển báo, thân xe hợp vẽ đa giác (ít điểm đoạn thẳng, nhiều điểm đoạn cong); vùng viền mềm như tán cây, tóc hợp dùng cọ và tẩy. Khi vẽ cần giữ bốn quy tắc: vùng kề nhau chung biên; chỉ tô phần thấy; trừ lỗ nhìn xuyên; xe bị cột điện che thành hai mảnh vẫn là một cá thể gộp nhóm. Mọi ngưỡng bỏ qua vật nhỏ hay cách tính bóng đổ đều theo quy tắc từng dự án. Khi xuất file cũng cần kiểm với người huấn luyện vì vài định dạng tách vật nhiều mảnh thành nhiều dòng.

Công vẽ tăng theo độ dài biên thay vì diện tích hay số pixel. Giả sử làm 1.500 ảnh, mỗi ảnh 4 vật (6.000 vật): khung chữ nhật 8 giây/vật tốn `48.000` giây (`≈ 13,3` giờ), còn đa giác 40 giây/vật tốn `240.000` giây (`≈ 66,7` giờ) — gấp 5 lần, chưa tính kiểm và sửa. Luôn chọn kiểu nhãn rẻ nhất vẫn giải trọn bài toán.

Độ sát mặt nạ đo bằng IoU và **Dice** (2 lần phần giao chia tổng diện tích hai vùng, nhạy với vật nhỏ). Thử tính tay: biển báo thật vuông 50 × 50 pixel (diện tích 2.500); tô lấn 5 pixel mỗi cạnh thành 60 × 60 (diện tích 3.600) thì `IoU = 2.500 ÷ 3.600 ≈ 0,694`, tụt xa mức mục tiêu 0,85 trong ví dụ QC.

Khi kiểm duyệt, nhóm lấy mẫu 10–20% lô và soi từng lớp vì trung bình (**mIoU**) dễ che lớp yếu. Lô đạt chuẩn và lỗi không vượt ngưỡng dự án (ví dụ ≤ 2%) thì xuất xưởng (Release); quy tắc chưa rõ hay file hỏng thì tạm dừng (Hold); lỗi vượt ngưỡng hay lỗi biên lặp lại thì làm lại (Rework). Đoạn mã tự kiểm chỉ bắt lỗi cấu trúc hay vùng quá bé, không thay được mắt người soi biên.

## Dễ nhầm

- **Đúng theo pixel 95% là máy giỏi:** Nền chiếm ưu thế làm điểm cao dù vật cần tìm bị sót sạch.
- **Xe bị cột điện che giữa là hai vật:** Ngoài đời vẫn là một xe; cần gộp hai mảnh vào một cá thể.
- **"Dưới 20 pixel thì bỏ qua" là luật chung:** Đó chỉ là ví dụ; ngưỡng thật lấy theo quy tắc dự án.

## Nhớ nhanh

- Khung báo vật ở đâu; mặt nạ báo từng pixel thuộc vùng hay vật nào.
- Semantic phủ toàn ảnh, Instance tách từng vật, Panoptic gộp cả hai.
- U-Net dùng đường nối tắt để vừa nắm ngữ cảnh vừa giữ sắc biên.
- Tô viền đắt gấp nhiều lần vẽ khung; kiểm chất lượng phải soi từng lớp bằng mắt.
