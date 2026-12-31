---
day: 21
title: "Dạy AI nhận ra tài xế đang buồn ngủ"
source: https://www.phantomarc.cv/day/21
---

Hai giờ sáng trên quốc lộ, bác tài xế xe khách chợt khép mắt chậm hơn thường lệ một nhịp. Camera sau vô lăng ghi lại trọn khoảnh khắc ấy. Mình với bạn nhìn ảnh thì thấy ngay bác nhắm mắt, nhưng làm sao dạy AI phân biệt cái chớp mắt bình thường, cú liếc gương và cơn buồn ngủ thật?

## Chỉ ghi điều mắt thấy, đừng đoán trong đầu

Hệ thống nhắc tài xế tỉnh táo gọi là **DMS** (hệ thống giám sát tài xế bằng camera trong xe). Khi làm dữ liệu cho DMS, mình giữ một nguyên tắc cứng: chỉ ghi điều nhìn thấy, không tự suy đoán tài xế đang buồn ngủ.

Ở từng ảnh rời, bạn ghi **frame state** (trạng thái của một khung hình) gồm mắt, miệng, hướng đầu và hướng nhìn. Một ảnh mắt nhắm chưa đủ kết luận ngủ gật; miệng mở cũng chưa chắc là ngáp. Hướng đầu và hướng nhìn luôn tách riêng: bác tài quay đầu sang trái nói chuyện nhưng mắt vẫn nhìn đường thì hướng đầu là trái, hướng nhìn vẫn là mặt đường.

Với mắt, dự án thường chia từng mắt theo phần mí che tròng: dưới 20% là mở, từ 20% đến dưới 80% là hé, từ 80% trở lên là nhắm. Kính, tóc hay tay không tính vào tỷ lệ mí. Một mắt bị đèn hồng ngoại lóa mất khe mí thì ghi bị che (**occluded**) chứ không đoán theo mắt kia; thiếu hẳn căn cứ thì ghi **unknown** (không đủ thông tin xác định).

## Chấm điểm trên mặt và đếm đủ khung hình

Để đo hình dáng mắt và miệng, người gán đặt các **landmark** (điểm mốc đánh số cố định trên khuôn mặt), ví dụ bộ 50 điểm cho lông mày, sống mũi, hai mắt và môi. Điểm nào ngoài ảnh hoặc mất hẳn căn cứ (như miệng đeo khẩu trang kín) thì không đem tọa độ đi đo.

Còn muốn tạo **temporal event** (sự kiện kéo dài đủ thời lượng như nhắm mắt lâu, ngáp hay nhìn điện thoại), bạn đếm khung tính cả hai đầu:

```
số khung = cuối - đầu + 1
thời lượng = số khung ÷ fps
```

Tính tay với video đều 30 khung mỗi giây (30 fps), giả sử quy ước sự kiện nhắm mắt phải dài hơn 0,5 giây ở cả hai mắt:

- Khung 150 đến 164 có `164 − 150 + 1 = 15` khung, đúng `15 ÷ 30 = 0,5` giây. Chưa vượt 0,5 giây nên chỉ giữ nhãn mắt nhắm từng khung, chưa tạo sự kiện; cần từ 16 khung trở lên.
- Khung 150 đến 240 có `240 − 150 + 1 = 91` khung (khoảng 3,03 giây). Khung 240 vẫn trong sự kiện nên cờ sự kiện tắt ở khung 241.

Video đổi tốc độ khung thất thường phải đọc mốc thời gian thực của từng khung. Hai đoạn nhắm mắt kẹp `unknown` không tự nối; mỗi đoạn đủ thời lượng mới thành sự kiện riêng. Clip mở giữa lúc ngáp, chỉ thấy 0,7 giây (dưới ngưỡng 1 giây) thì đánh dấu bị cắt (**partial**) và để chờ. Các mốc 0,5 hay 1 giây chỉ là quy ước mẫu, không phải chuẩn an toàn xe.

## Chỉ số tự động gợi ý, người kiểm vẫn chốt

Để quét nhanh video dài, người kiểm dùng **EAR** (tỷ lệ độ mở mắt từ khoảng cách dọc chia ngang quanh viền mắt). Đoạn ghi mắt mở mà EAR tụt thấp thì mình mở video kiểm góc mặt, kính và điểm mốc trước chứ không tự sửa nhãn.

Để tóm tắt cả một khoảng thời gian, người làm dùng **PERCLOS proxy** (tỷ lệ thời gian nhắm mắt trên thời gian quan sát hợp lệ). Con số này luôn đi kèm **Coverage** (tỷ lệ thời gian hợp lệ trên cả cửa sổ đo). Giả sử đoạn 60 giây có 12 giây nhắm mắt, 36 giây mở rõ và 12 giây bị lóa (`unknown`):

- Thời gian hợp lệ = `12 + 36 = 48` giây.
- `Coverage = 48 ÷ 60 = 80%` (dưới 80% thường báo thiếu dữ liệu).
- `PERCLOS proxy = 12 ÷ 48 = 25%` (không gộp 12 giây `unknown` vào mắt mở).

Khi kiểm chất lượng với **gold set** (bộ nhãn chuẩn đã phân xử độc lập), mình chấm riêng từng tầng — khung, điểm mốc và sự kiện — rồi mới quyết định bàn giao, tạm giữ hay làm lại.

## Dễ nhầm

- Thấy một ảnh mắt nhắm là tạo ngay sự kiện buồn ngủ. Đúng ra: chỉ ghi trạng thái khung; đủ thời lượng mới thành sự kiện nhắm mắt, không suy ra ngủ gật.
- Mắt trái mở, mắt phải bị kính lóa nên gán cả hai mở. Đúng ra: ghi riêng từng mắt; mắt mất khe mí phải đánh dấu che khuất.
- Gộp lỗi ba tầng thấy trung bình dưới 5% nên cho bàn giao. Đúng ra: xét riêng từng tầng; một tầng lỗi 8% vẫn phải sửa.

## Nhớ nhanh

- Chỉ gán điều thấy rõ; hướng đầu và hướng nhìn luôn tách riêng.
- Đếm cả hai đầu: `số khung = cuối − đầu + 1`.
- Không nối sự kiện qua `unknown`, không coi `unknown` là mắt mở.
- EAR hay dự đoán AI chỉ gợi ý kiểm tra, không thay nhãn chuẩn.
