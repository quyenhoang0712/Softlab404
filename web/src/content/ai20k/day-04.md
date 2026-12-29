---
day: 4
title: "Đọc dáng người qua 17 điểm khớp"
source: https://www.phantomarc.cv/day/4
---

Hai người đứng sát mép vỉa hè có chiều cao và dáng đứng gần hệt nhau. Nếu chỉ kẻ hai khung chữ nhật, máy thấy hai ô giống nhau. Nhưng bạn nhìn thoáng là biết người bên trái đang quay mặt ra đường sắp bước xuống, còn người kia đang quay lưng nhìn vào quán phở.

## Từ khung chữ nhật sang bộ xương 17 điểm

Khung chữ nhật chỉ báo người đứng đâu và to cỡ nào. Muốn máy hiểu hướng đầu, thân và tay chân, ta dùng **keypoint** (điểm ảnh có tên cố định trên cơ thể, như khớp hay bộ phận mặt). Bài toán dự đoán chúng gọi là **pose estimation** (ước lượng tư thế).

Mô hình tư thế chỉ trả tọa độ khớp, còn việc suy ra người sắp qua đường hay tài xế buồn ngủ thuộc phần xử lý phía sau thường ghép nhiều khung hình. Đây là nền tảng cho **DMS** (giám sát tài xế qua hướng đầu, mắt, vị trí tay). Nó cũng phục vụ **OMS** (giám sát khoang xe theo dõi người ngồi, trẻ em, dây an toàn).

Chuẩn COCO gồm 17 điểm cố định từ mũi, mắt, tai đến vai, khuỷu, cổ tay, hông, gối, cổ chân. Nối chúng bằng 19 đoạn tạo **skeleton** (khung xương giúp mắt kiểm nhanh khớp đặt sai, không đổi tọa độ). Với mặt, tuỳ việc dùng bộ 5, 68 hay 468 điểm; lệch vài pixel ở mí mắt cũng có thể làm lệch tỉ số độ mở mắt.

## Máy tìm các khớp bằng cách nào

Nhiều mô hình tạo **heatmap** (bản đồ nhiệt riêng từng khớp, đỉnh sáng nhất chỉ vị trí khớp). Nhãn lệch 3 pixel về một phía sẽ kéo đỉnh đích lệch theo; mỗi người chấm một kiểu làm đỉnh nhòe và thấp. Lưới đầu ra cũng nhỏ hơn ảnh gốc theo **output stride** (hệ số thu nhỏ lưới), nên lưới thô dễ gây sai số làm tròn.

| Kiểu chạy | Cách làm | Điểm cần nhớ |
| --- | --- | --- |
| Top-down | Tìm khung rồi dò khớp | 1 lượt khung + 3 lượt khớp |
| Bottom-up | Dò mọi khớp rồi ghép | Không cần khung trước |
| One-stage | Ra khung và khớp luôn | Chỉ chạy một lượt |

Với ảnh ngã tư 3 người: top-down (HRNet, ViTPose, RTMPose) chạy 1 lượt tìm khung, cắt 3 khung rồi chạy 3 lượt dò khớp; bottom-up (OpenPose) tìm mọi khớp trên cả ảnh rồi ghép; one-stage (YOLO-Pose, RTMO) làm gọn trong một lượt.

## Ba bẫy khi chấm khớp và thước đo OKS

Thứ nhất là trái–phải: luôn tính theo cơ thể người trong ảnh. Người quay mặt về camera quán cà phê thì vai trái nằm bên phải ảnh; quay lưng thì vai trái ở bên trái. Vì thế lật ngang ảnh tăng dữ liệu phải đổi tọa độ đồng thời hoán đổi các cặp nhãn trái–phải (trừ mũi).

Thứ hai là cờ **visibility** (trạng thái nhìn thấy): `v = 2` khi thấy rõ (đặt ngay tâm khớp, không đặt lên viền áo); `v = 1` khi bị che trong ảnh nhưng nhiều người ước lượng gần một chỗ; `v = 0` khi ngoài ảnh hoặc che kín không đủ căn cứ, ghi `(0, 0, 0)` và không kéo về mép. Luôn chấm theo ảnh đang mở (kính râm che mắt trên ảnh màu vẫn là bị che dù ảnh hồng ngoại thấy) và thường không gán người in trên xe buýt hay trong gương như người thật.

Thứ ba là giữ đủ 17 ô cố định (`17 × 3 = 51` số). Đọc thử 5 bộ đầu (mũi, mắt trái, mắt phải, tai trái, tai phải):

```
[320, 90, 2,   0, 0, 0,  310, 82, 2,
   0,  0, 0, 295, 88, 1]
```

Có mũi và mắt phải (`v = 2`), tai phải (`v = 1`), hai điểm kia `v = 0`, đóng góp 3 vào `num_keypoints`. Theo cách dạy phổ biến, cả `v = 1` và `v = 2` đều tính vào hàm mất mát (`v = 0` trọng số 0), nên đoán bừa với `v = 1` sẽ dạy máy sai.

Độ chuẩn tư thế đo bằng **OKS** (độ tương đồng khớp từ 0 đến 1, chỉ tính `v = 1` và `2`). Cùng lệch 8 pixel, người nhỏ đứng xa bị phạt nặng hơn người đứng gần; trên cùng người, lệch ở mắt bị phạt nặng hơn ở hông vì dung sai mắt chuẩn COCO nhỏ hơn hông hơn 4 lần (0,025 so với 0,107).

## Dễ nhầm

- **Gọi vai trái theo bên trái màn hình:** Trái–phải luôn theo cơ thể người trong ảnh.
- **Nhầm confidence với cờ visibility:** Confidence do máy tự tính; visibility (0, 1, 2) do người gán.
- **Đoán bừa khớp bị che cho đủ 17 điểm:** Điểm gắn `v = 1` vẫn đi vào học và chấm; thiếu căn cứ thì đặt `v = 0`.

## Nhớ nhanh

- Mô hình tư thế chỉ trả tọa độ khớp; đoán ý định thuộc tầng xử lý phía sau.
- Giữ đủ 17 vị trí (51 số) theo COCO, không xóa ô `(0, 0, 0)`.
- Rõ: `v = 2`; che nhưng ước lượng chắc: `v = 1`; ngoài ảnh hoặc không chắc: `v = 0`.
- OKS phạt sai số nặng hơn trên người nhỏ và khớp nhỏ như mắt.
