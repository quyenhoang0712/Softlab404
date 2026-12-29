---
day: 27
title: "Hộp 3D khớp laser nhưng trượt khỏi ảnh"
source: https://www.phantomarc.cv/day/27
---

Chiếc ô tô trắng dừng chờ đèn đỏ ở ngã tư. Trên màn hình quét laser, hộp 3D ôm khít thân xe không lệch một phân. Vừa chiếu lên ảnh camera trên nóc xe, khung chữ nhật lại trôi hẳn sang bên. Gặp cảnh này, bạn có vội kéo hộp trên ảnh cho khớp lại không?

## Đối chiếu ba cặp trước khi sửa nhãn

Câu trả lời của mình là khoan vội sửa. Trên xe tự lái, **LiDAR** (cảm biến quét laser tạo đám mây điểm 3D) và camera là hai mắt nhìn riêng. Muốn tìm đúng lỗi, bạn đối chiếu cả ba cặp: nhãn với điểm laser, nhãn với ảnh qua phép chiếu, và ảnh với laser.

Chiếu điểm 3D từ laser lên ảnh cần hai thông số. Thứ nhất là **extrinsic** (phép xoay và dịch nối hai cảm biến) — nhớ kiểm chiều biến đổi xem có cần lấy nghịch đảo không. Thứ hai là **intrinsic** (tiêu cự theo pixel và tâm ảnh); ảnh thô chưa khử méo thường lệch rõ ở rìa. Khoảng cách bằng pixel giữa mốc chiếu từ hộp 3D và mốc thật trên ảnh gọi là **residual hình chiếu**; khi hộp khớp laser mà residual lớn, kéo hộp theo ảnh sẽ làm hỏng tọa độ 3D thật.

## Tách lỗi hiệu chuẩn khỏi lệch giờ nhờ xe đỗ và xe chạy

Hai thủ phạm hay làm hình chiếu trượt là **calibration drift** (trôi hiệu chuẩn, như camera rung lệch góc gắn). Thủ phạm kia là **lệch đồng bộ** (camera chụp lệch thời điểm so với vòng quét laser).

Trước khi so vị trí xe qua nhiều khung, nhớ xe thu cũng đang chạy: laser quay 10 vòng mỗi giây (0,1 giây/vòng) thì xe chạy 10 m/s đã đi `10 × 0,1 = 1` mét trong một vòng quét. Ta phải **bù chuyển động ego** (loại chuyển động của xe thu để đưa các khung về chung hệ tọa độ), rồi so xe đỗ với xe chạy:

| Dấu hiệu | Nghi trôi hiệu chuẩn | Nghi lệch đồng bộ |
| --- | --- | --- |
| Xe đỗ im | Vẫn lệch rõ | Gần như khớp |
| Xe chạy nhanh | Ít đổi theo tốc độ | Càng nhanh càng lệch |
| Kiểu lệch | Thường lệch một cam | Lệch dọc hướng chạy |

Tính tay hai ví dụ nhỏ:

- **Camera dịch ngang:** Giả sử camera dịch `0,2` m, tiêu cự `960` pixel. Độ lệch xấp xỉ `tiêu cự × độ dịch ÷ khoảng cách`: xe ở 10 m lệch `960 × 0,2 ÷ 10 = 19,2` pixel; ở 20 m còn `9,6` pixel; ở 40 m còn `4,8` pixel (cự ly gấp đôi, lệch giảm nửa). Còn xoay lệch góc nhỏ (như 1°) gây lệch pixel gần đều ở mọi cự ly.
- **Lệch giờ:** Sau bù xe thu, camera lệch `0,2` giây thì xe đỗ (0 m/s) lệch `0` m, còn xe chạy `10` m/s lệch `10 × 0,2 = 2` m dọc hướng chạy.

Hồi quy độ lệch pixel theo tốc độ ra độ dốc lớn (pixel trên m/s) gợi ý lệch đồng bộ, nhưng không đọc thẳng số đó thành giây vì còn tùy khoảng cách và góc chiếu.

## Bắt bệnh chuỗi theo dõi và khóa luật kiểm

Nếu bất thường chỉ bám một xe, kiểm **track health** (sức khỏe chuỗi theo dõi từng mã ID). Hai xe tráo mã là **ID switch**, làm vận tốc và chiều dài xe nhảy vọt cùng khung. Một xe bị xé thành nhiều mã là đứt đoạn (**fragmentation**). Hộp ở gần mà nhiều khung gần như rỗng điểm laser là **ghost cuboid** (hộp ma). Không nội suy đoạn mất dữ liệu; chỉ cân nhắc nối mã khi quỹ đạo hợp lý và đủ bằng chứng hình dáng, ngoại hình.

Khi viết luật tự động, đội hay đặt ngưỡng bằng trung vị kèm **MAD** (trung vị độ lệch tuyệt đối so với trung vị, ít nhiễu). Để bắt thay đổi kéo dài, dùng **CUSUM** (cộng dồn sai lệch so với nền); ngưỡng thấp dễ báo nhầm, ngưỡng cao lại báo trễ — ví dụ lỗi bắt đầu ở khung 38 nhưng khung 40 mới báo, trễ 2 khung. Quan trọng nhất: khóa luật rồi chạy một lần trên **hold-out** (chuỗi giữ riêng chưa dùng chọn ngưỡng) để đo trung thực precision và recall.

## Dễ nhầm

- Hộp 3D khớp laser nhưng lệch ảnh nên kéo hộp theo ảnh. Đúng ra: kiểm hiệu chuẩn và đồng bộ trước; kéo hộp làm sai tọa độ 3D.
- Hồi quy theo vận tốc có độ dốc `5,8` pixel/(m/s) nên kết luận lệch 5,8 giây. Đúng ra: đó là mức tăng pixel theo tốc độ, không phải giây.
- CUSUM báo khung 40 nên ghi lỗi bắt đầu khung 40. Đúng ra: CUSUM hay báo trễ; phải tách mốc báo động với lúc tín hiệu đổi.

## Nhớ nhanh

- Đối chiếu ba cặp (nhãn–laser, nhãn–ảnh, laser–ảnh) trước khi sửa nhãn.
- Bù chuyển động xe thu rồi so xe đỗ với xe chạy để tách trôi hiệu chuẩn khỏi lệch giờ.
- Không nối mã qua đoạn mất dữ liệu khi thiếu bằng chứng độc lập.
- Khóa luật rồi kiểm trên chuỗi hold-out để tránh đánh giá đẹp giả.
