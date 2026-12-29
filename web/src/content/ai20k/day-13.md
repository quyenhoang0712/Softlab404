---
day: 13
title: "Xe tự lái nhìn thế giới 3D ra sao"
source: https://www.phantomarc.cv/day/13
---

Lùi xe trong con ngõ hẹp, bạn vừa liếc gương vừa đoán đuôi xe còn cách chậu cây mấy gang tay. Camera thường chỉ cho ảnh phẳng nên rất khó chắc vật phía sau cách mình một hay hai mét. Mình kể bạn nghe cách xe tự lái đo chiều sâu bằng tia sáng, rồi vẽ hộp 3D ôm người và xe quanh nó.

## Đám mây điểm và các bài toán 3D

Camera chụp ra lưới pixel đều nhau, còn cảm biến **LiDAR** (thiết bị bắn tia laser rồi đo thời gian tia dội về) quét ra hàng vạn chấm lơ lửng. Tập chấm thưa, không theo lưới cố định ấy gọi là **point cloud** (đám mây điểm 3D). Đảo thứ tự các chấm trong tệp thì khung cảnh vẫn y nguyên.

Trên đám mây điểm ở ngã tư, AI làm nhiều việc khác nhau. Phân loại nhận cụm điểm đã cắt sẵn rồi đoán tên vật. **3D detection** (phát hiện vật thể 3D) khó hơn vì máy phải tự tìm từng xe, từng người trong cả cảnh rồi vẽ hộp. Ngoài ra còn phân đoạn từng chấm và theo dõi vật qua nhiều khung hình. Nếu chỉ xoay và dịch hai đám mây điểm cho khớp nhau thì đó là **registration** (căn khớp không gian). Còn vừa định vị mình vừa dựng bản đồ theo thời gian là **SLAM** (căn khớp chỉ là một phần bên trong).

## Đọc điểm rời, chia ô hay gom cột đứng

Đám mây điểm thưa và lộn xộn nên các mô hình phát hiện 3D thường gom điểm theo ba kiểu:

| Cách gom | Điểm mạnh | Đánh đổi |
| --- | --- | --- |
| Đọc từng điểm | Giữ sát hình gốc | Chậm cảnh rộng |
| Chia ô 3D | Giữ rõ không gian | Tốn công ô trống |
| Gom cột đứng | Chạy nhanh mạng 2D | Gộp chi tiết chiều cao |

PointNet xử lý từng điểm bằng mạng dùng chung rồi gộp giá trị lớn nhất, nên không sợ đảo thứ tự. Nhóm chia không gian thành **voxel** (ô không gian 3D nhỏ) giữ tốt hình khối 3D. Để khỏi tốn sức cho các ô không khí trống, kiến trúc như SECOND dùng **sparse convolution** (tích chập thưa, chỉ tính ở ô có điểm). Còn PointPillars gom điểm trên cùng ô mặt đất thành **pillar** (cột đứng không cắt tầng chiều cao). Khi trải các cột đó thành góc nhìn từ trên xuống gọi là **BEV** (nhìn như chim bay), máy chạy mạng 2D rất nhanh nhưng gộp sớm chi tiết chiều cao.

## Bảy con số của hộp 3D và phép đổi cao độ

Mỗi vật phát hiện được gồm tên lớp, điểm tự tin và một **cuboid** (hộp 3D) có bảy số: tâm `x, y, z`, dài, rộng, cao và góc hướng. Góc quay quanh trục đứng chỉ đầu xe gọi là **yaw** (hướng đầu). Đáy chạm mặt đường không phải số thứ tám mà là ràng buộc với mặt đường tại chỗ.

Điểm cao chưa bảo đảm hộp đúng. Giả sử một ô tô ven đường có điểm 0,95, ôm khít từ trên xuống nhưng đầu xe ngược 180 độ — hướng đi sai hẳn. Ngay cả khi xe chạy bằng camera, **ground truth** (nhãn chuẩn) thường vẫn đo từ LiDAR rồi người sửa; muốn đối chiếu hai bên phải hiệu chuẩn cảm biến và đồng bộ thời gian chuẩn.

Khi đưa vào mô hình, hệ thống trừ `z_duong` (kể cả khi `delta = 0`) và `delta`; lúc đổi ngược cao độ `z` từ mô hình về hệ gốc của xe thì cộng lại:

```
z_goc = z_model + z_duong + delta
```

Con số `1,73 m` chỉ gắn với bộ thí nghiệm KITTI, không dùng chung cho mọi cách lắp cảm biến. Thử tính tay với `z_duong = 0,10 m`, `delta = 1,73 m` và `z_model = -0,83 m`:

`z_goc = -0,83 + 0,10 + 1,73 = 1,00 m`.

Nếu tệp đầu ra đã đổi sẵn về hệ gốc thì đừng cộng `delta` lần nữa. Khi rà **pre-label** (nhãn máy vẽ sẵn), xem đủ góc trên, ngang, trước cùng camera, bám mặt đường tại chỗ thay vì ép về 0, và không đoán bừa vùng khuất hẳn. Khi thử nghiệm, mỗi lần chỉ đổi một yếu tố để biết đúng nguyên nhân.

## Dễ nhầm

- **Điểm cao và nhìn từ trên xuống khớp là hộp đúng.** Sai; hộp vẫn có thể ngược đầu 180 độ hoặc lơ lửng khỏi mặt đường.
- **Ra nhiều hộp hơn là mô hình giỏi hơn.** Số hộp chỉ mô tả đầu ra; vật thiếu hộp có thể nằm ngoài vùng quan tâm (ROI) của mô hình.
- **Mọi hộp cùng tụt thấp một đoạn bằng nhau thì kéo tay từng cái.** Lệch đồng loạt cùng một lượng là dấu hiệu lỗi chuyển hệ tọa độ chung; cần dừng sửa tay và báo kiểm phép đổi.

## Nhớ nhanh

- Phát hiện 3D tự tìm vật trong đám mây điểm rồi trả hộp bảy thông số.
- Gom cột đứng giúp chạy nhanh bằng mạng 2D nhưng gộp sớm chi tiết chiều cao.
- Điểm cao không bảo đảm đúng hướng đầu xe hay mặt đường cục bộ.
- Mỗi lần thử chỉ đổi một biến; lệch đồng loạt cùng lượng là dấu hiệu lỗi hệ thống.
