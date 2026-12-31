---
day: 12
title: "Đọc đám mây điểm 3D và đóng hộp cho xe"
source: https://www.phantomarc.cv/day/12
---

Đứng đầu ngõ lúc trời tối nhìn hai đèn pha chạy tới, bạn nhận ra ngay chiếc ô tô trắng, nhưng đố đoán chuẩn nó cách mình 18 hay 25 mét. Camera trên xe cũng vướng giới hạn đó: thấy rõ màu sắc nhưng không đo trực tiếp khoảng cách thật. Để đo không gian 3D quanh xe, mình cần thêm mắt quét tia laser.

## Đo khoảng cách bằng tia sáng và năm cảm biến phối hợp

Thiết bị quét laser là **LiDAR** (cảm biến bắn xung sáng rồi đo độ trễ phản xạ để dựng không gian 3D). Nguyên lý đo gọi là **Time-of-Flight** (đo thời gian bay khứ hồi): `khoảng cách = tốc độ ánh sáng × thời gian khứ hồi ÷ 2`. Chia 2 vì tia sáng đi tới vật rồi dội ngược về.

Ta tính tay với số làm tròn: ánh sáng đi 0,3 mét mỗi phần tỉ giây. Nếu tia laser chạm đuôi xe tải rồi dội về hết 200 phần tỉ giây:

- Quãng đường hai lượt = 0,3 × 200 = 60 mét.
- Khoảng cách tới xe tải = 60 ÷ 2 = 30 mét.

Mỗi tia góc dọc cố định là một kênh; khi quay tròn, mỗi kênh tạo một vòng điểm. Nhiều kênh làm điểm dày theo chiều đứng, còn tầm xa tùy máy. Vì cảm biến nào cũng có điểm yếu, xe dùng **sensor fusion** (kết hợp nhiều cảm biến bù trừ cho nhau):

| Cảm biến | Giỏi nhất | Ví dụ |
|---|---|---|
| Camera | Màu sắc, gọi tên | Biển báo, đèn đỏ |
| LiDAR | Hình khối 3D | Cỡ xe phía trước |
| Radar | Quét xa, tốc độ | Xe chạy cao tốc |

Ngoài ra còn cảm biến quán tính đo chuyển động xe (sai số tích lũy gây trôi vị trí) và siêu âm đo sát khi lùi đỗ.

## Đọc đám mây điểm và hệ tọa độ của xe

Kết quả quét là **point cloud** (đám mây điểm gồm các chấm rời mang tọa độ x, y, z nơi tia laser chạm trúng, không phải mặt kín). Xe đi xa không "bé đi" như trên ảnh: kích thước thật giữ nguyên, chỉ **density** (mật độ điểm) thưa đi; vật bị che cũng mất điểm.

Mỗi chấm có thêm **intensity** (cường độ phản xạ tùy chất liệu, góc chiếu, cự ly). Biển phản quang sáng rực giúp dễ nhìn, nhưng không cố định theo loại vật; bằng chứng chính vẫn là tọa độ x, y, z.

Tọa độ đặt trong **ego frame** (hệ lấy xe mình làm gốc). Quy ước phổ biến (tính bằng mét): trục X chỉ trước, Y sang trái, Z lên trên. Điểm `(8; -3; 0,5)` ở trước gốc 8 mét, lệch phải 3 mét, cao hơn gốc 0,5 mét (chưa phải độ cao từ mặt đất). Khi đổi dự án, luôn kiểm gốc, trục rồi chuyển hệ nếu cần.

## Khảo sát cảnh 3D và đóng hộp bảy thông số

Mở cảnh mới, ta rà năm bước: định vị xe và trục X → nhận mặt đường → lọc cụm nhô lên → nhắm cự ly, cỡ vật → phân lớp hoặc báo lại. Bảng phân loại đô thị thường có năm nhóm: xe cơ giới, xe hai bánh, người đi bộ, động vật và chướng ngại vật (rào chắn, cọc tiêu, vật rơi), luôn theo luật dự án. Cụm quá thưa hay lấp lửng thì xem khung lân cận; vẫn thiếu căn cứ thì báo cấp trên thay vì đoán.

Vật thể 3D được bao bằng **cuboid** (hộp chữ nhật 3D có hướng) gồm 7 thông số: tâm `x, y, z` (3 số), kích thước `L, W, H` (3 số) và một góc quay quanh trục đứng. Góc quay đó gọi là **heading** (hướng đầu vật, hay yaw). Đáy chạm đất là điều kiện nối `z`, `H` với mặt đường, không thêm số thứ tám. Khi vẽ, xoay hướng đầu trước rồi kéo `L, W` bám mép cụm điểm thấy được, không đoán phần che. Luôn kiểm đủ ba góc nhìn (trên xuống cho vị trí, hướng; ngang, trước cho độ cao, tiếp đất). Xe đứng yên vẫn có đầu và đuôi; quay ngược 180 độ tuy vừa khít nhưng vẫn sai nhãn.

## Dễ nhầm

- Xe xa trong đám mây điểm co nhỏ lại như ảnh. Kích thước thật giữ nguyên, chỉ mật độ điểm thưa đi.
- Xe đỗ đứng yên quay mũi hộp chiều nào cũng được. Góc hướng đầu chỉ đầu xe, sai 180 độ là sai nhãn.
- Vừa khít ở góc trên xuống là chốt được. Phải kiểm thêm góc ngang và trước để tránh hộp nổi hay xuyên đất.

## Nhớ nhanh

- LiDAR tính cự ly từ nửa thời gian tia laser đi về, phối hợp camera, radar, quán tính và siêu âm.
- Kiểm gốc và trục trước khi đọc; lấy hình khối x, y, z làm bằng chứng chính thay vì độ sáng phản xạ.
- Khảo sát từ mặt đất lên cụm điểm trước khi vẽ; cụm thưa, mơ hồ thì xem khung lân cận rồi báo lại.
- Hộp 3D có 7 thông số kèm ràng buộc tiếp đất; xoay hướng đầu trước và kiểm đủ ba góc nhìn.
