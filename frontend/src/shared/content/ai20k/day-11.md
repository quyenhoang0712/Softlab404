---
day: 11
title: "Dạy xe đọc vạch kẻ đường, đèn và biển báo"
source: https://www.phantomarc.cv/day/11
---

Lái xe qua ngã tư giờ tan tầm, mắt bạn đâu chỉ tránh dòng xe máy phía trước. Cùng lúc đó, bạn liếc vạch làn, tìm khoảng đường trống, ngước xem đèn và đọc biển cấm rẽ. Mình hay ví bốn thứ ấy như bốn mảnh ghép độc lập: mỗi thứ trả lời một câu hỏi riêng nên cần kiểu vẽ nhãn khác nhau.

## Bốn thứ trên đường và ba kiểu vẽ khác nhau

Dữ liệu mặt đường chia bốn nhóm với ba hình học chính:

| Thành phần | Kiểu vẽ | Trả lời câu hỏi |
|---|---|---|
| Vạch làn | Đường gấp khúc | Làn ở đâu |
| Vùng lái được | Đa giác kín | Đi tới đâu |
| Đèn, biển báo | Khung + thuộc tính | Tín hiệu, chức năng |

Vạch làn vẽ bằng **polyline** (đường gấp khúc nối nhiều điểm, không khép kín). Khi huấn luyện, mã đổi đường này thành đích cho từng mô hình (mặt nạ điểm ảnh, vị trí vạch theo hàng ngang hay đường cong); mô hình đa nhiệm như YOLOP còn đoán chung vật thể, vùng lái được và mặt nạ vạch làn.

Mặt đường chạy được gọi là **drivable area** (vùng lái được, vẽ đa giác kín). Có vạch làn rồi vẫn cần vùng này khi đường mất vạch hoặc bị cọc chắn. Vùng này tách làm làn đang đi (direct) và làn cùng chiều bên cạnh (alternative, kể cả khi ngăn bằng vạch liền). Bạn không khoét lỗ quanh xe khác (vì mô tả đường khi trống), nhưng không bao vỉa hè, thân xe mình hay phần sau rào chắn.

## Quy tắc vẽ vạch làn và bài toán cỡ đèn ở xa

Năm quy tắc vẽ vạch làn: bám tâm vạch (lệch tối đa 5 điểm ảnh), đi từ gần ra xa, gộp vệt đứt thành một nét, chỉ nối đoạn che ngắn khi rõ hai đầu và chắc chắn (bật cờ bị che), dừng tại điểm xa nhất còn thấy — tránh kéo tới chân trời hay qua ngã tư rộng. Vạch đôi vẽ một đường theo tâm cụm; tên làn tính từ làn xe chạy (L1, R1 hai mép xe, rồi L2, R2 ra ngoài).

Đèn và biển dùng khung kèm thuộc tính thực tế trên ảnh. Cụm đèn hoặc biển cao từ 8 điểm ảnh đều phải gán, kể cả khi quay hướng khác; khung đèn ôm sát vỏ, không ôm riêng bóng sáng hay cần treo. Đèn xa cỡ nào vẫn đủ 8 điểm ảnh? Mình cùng bạn tính theo công thức gần đúng `chiều cao ảnh ≈ tiêu cự × chiều cao thật ÷ khoảng cách`. Giả sử cụm đèn cao 1 mét, cách 100 mét, tiêu cự 1.100 điểm ảnh:

- Chiều cao ảnh ≈ 1.100 × 1 ÷ 100 = 11 điểm ảnh.

Vì 11 vượt ngưỡng 8, cụm đèn xa 100 mét vẫn phải gán. Ghi màu đang sáng đúng khung hình; đèn LED tối đúng nhịp chụp ghi tắt, không thấy mặt đèn ghi không xác định. Mỗi tấm biển một khung kể cả biển phụ, phân nhóm theo chức năng (cấm, hiệu lệnh, cảnh báo, chỉ dẫn, phụ), bỏ hình in trên thùng xe hay ảnh phản chiếu.

## Camera góc siêu rộng và kiểm chất lượng ba bậc

Khi lùi xe, màn hình hay hiện góc từ trên xuống nhờ **SVM** (hệ thống quan sát toàn cảnh ghép từ bốn camera quanh xe). Bốn camera dùng ống kính **fisheye** (mắt cá góc rộng 180 đến 190 độ) làm đường thẳng thành cong và méo ở rìa. Vì phép chiếu mặt đất giả định mọi thứ nằm bẹt, vật cao như cột đèn hay xe bên cạnh dễ kéo giãn hoặc lặp bóng tại chỗ ghép. Do đó bạn gán trên ảnh gốc bị cong, bỏ thân xe mình và viền đen ngoài vòng ảnh, bật cờ vùng rìa ngoài 80% bán kính và giữ đúng thẻ góc camera.

Lỗi nhãn đường phố chia ba bậc: lỗi nghiêm trọng (như sai thẻ camera làm hỏng cả lô), lỗi chính (làm mô hình học lệch) và lỗi nhẹ. Thứ tự xử lý: có lỗi nghiêm trọng → trả sửa; lỗi chính quá ngưỡng (ví dụ trên 5%; đúng 5% chưa vượt) → trả sửa; còn ca mơ hồ → tạm giữ; qua hết → bàn giao kèm ghi nhận lỗi nhẹ.

## Dễ nhầm

- Đủ vạch làn rồi thì không cần vùng lái được. Hai nhãn trả lời hai câu hỏi khác nhau khi mất vạch hoặc có rào chắn.
- Khoét lỗ trên vùng lái được để né xe trước mặt. Vùng này mô tả đường khi trống nên vẽ phủ qua xe khác.
- Nhìn đèn từ bên hông không thấy sáng nên ghi "tắt". Không thấy mặt đèn phải ghi không xác định.

## Nhớ nhanh

- Vạch làn dùng đường gấp khúc; vùng lái được dùng đa giác kín; đèn, biển dùng khung kèm thuộc tính.
- Không nối vạch qua ngã tư rộng hay kéo tới chân trời; nối đoạn che ngắn khi chắc chắn và bật cờ.
- Gán camera mắt cá trên ảnh gốc kèm thẻ góc camera chuẩn, không vẽ trên ảnh 360 độ đã ghép.
- Xét kiểm định đúng thứ tự: lỗi nghiêm trọng → tỉ lệ lỗi chính → ca mơ hồ → bàn giao.
