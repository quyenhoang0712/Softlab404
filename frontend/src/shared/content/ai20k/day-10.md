---
day: 10
title: "Camera trong xe hiểu tài xế buồn ngủ thế nào"
source: https://www.phantomarc.cv/day/10
---

Hai giờ sáng trên cao tốc, mí mắt tài xế trĩu xuống sau bốn tiếng cầm lái. Chợt tiếng chuông trong xe vang lên nhắc nghỉ ngơi ngay trước khi xe chệch làn. Mình từng ngạc nhiên trước tính năng này, nhưng chẳng có phép màu nào cả: một chiếc camera nhỏ trước mặt đang đo từng phần giây mí mắt tài xế khép lại.

## Hai hệ thống trong cabin lo hai việc khác nhau

Khác với camera nhìn ra đường, camera trong xe quay vào người và chia hai hệ thống. Thứ nhất là **DMS** (hệ thống giám sát người lái), gắn trụ lái hoặc táp-lô để theo dõi mặt, mắt và đầu tài xế. Thứ hai là **OMS** (hệ thống giám sát toàn khoang xe), gắn trần để biết ai ngồi ghế nào, tư thế, dây an toàn hay trẻ nhỏ bị bỏ quên.

Trên xe hỗ trợ lái bán tự động, DMS rất cần cho **takeover request** (yêu cầu trả tay lái cho người ở đoạn khó) để biết tài xế đủ tỉnh táo tiếp quản không. Ở xe tự lái hoàn toàn, OMS phụ trách theo dõi an toàn của hành khách và tình trạng cabin. Để ghi hình ổn định cả ngày lẫn tối mà không chiếu đèn gây chói, camera tài xế thường thu ảnh **IR** (ảnh hồng ngoại tông xám).

## Từ vài chục chấm tọa độ đến cảnh báo buồn ngủ

Ở từng khung hình video, mô hình đặt các **keypoint** (điểm mốc có tọa độ trên cơ thể). Trên khuôn mặt, người làm nghề gọi là **landmark** (điểm mốc mặt), ví dụ bộ 50 điểm gồm 10 lông mày, 4 sống mũi, 16 quanh hai mắt, 12 môi ngoài và 8 môi trong.

Một tấm ảnh có 50 tọa độ đứng yên chưa nói lên "buồn ngủ". Hệ thống đổi tọa độ thành chỉ số hình học rồi theo dõi theo *thời gian*:

- **EAR** (tỉ lệ độ mở mắt từ 6 điểm quanh mắt): mắt khép thì tụt mạnh, nhưng cú chớp vài khung chưa nói lên gì.
- **PERCLOS** (tỉ lệ thời lượng mí mắt khép từ 80% trở lên xét trong một khoảng thời gian): đo xu hướng gà gật kéo dài.
- **MAR** (tỉ lệ độ mở miệng từ các điểm môi): tăng cao và giữ 1 đến 2 giây là dấu hiệu đáng ngờ của cái ngáp.

Ngoài ra, hệ thống đo góc đầu ba trục (quay trái phải yaw, cúi ngẩng pitch, nghiêng roll) và vị trí con ngươi (khi ảnh đủ nét) để phát hiện nhìn rời đường quá lâu.

Mình cùng bạn tính tay PERCLOS. Giả sử camera quay 10 khung mỗi giây, xét cửa sổ 10 giây gồm 100 khung:

- Lúc tỉnh, tài xế chớp mắt 3 lần, mỗi lần khép 2 khung → tổng 6 khung. Tỉ lệ = 6 ÷ 100 = 6%, bình thường.
- Một tiếng sau, mắt nhắm từ 80% trở lên suốt 35 khung trên 100 khung → PERCLOS = 35 ÷ 100 = 35%, báo động rõ rệt.

## Luật so ngưỡng hay học sâu, và ca khó ngoài đời

Từ chuỗi điểm mốc, có hai cách nhận hành vi: **rule-based** (tính độ mở mắt, mở miệng, góc đầu rồi so ngưỡng cố định), hoặc dùng mạng học sâu trên chuỗi tư thế như mạng đồ thị khớp xương (ST-GCN) hay bản đồ nhiệt 3D (PoseC3D) để bền hơn khi điểm hơi lệch.

| Cách làm | Điểm mạnh | Hạn chế |
|---|---|---|
| Luật so ngưỡng | Nhanh, nhẹ, dễ hiểu | Khó bắt hành vi phức tạp |
| Học sâu chuỗi | Nhận nhiều hành vi | Cần nhiều dữ liệu nhãn |

Ngoài đời thật, gọng kính dày hay xoay đầu lớn hay che viền mắt. Nguyên tắc là: điểm bị gọng kính che nhưng còn ước lượng được theo dáng mặt thì vẫn chấm và bật cờ **occluded** (bị che khuất); chỉ bỏ khi ra ngoài khung ảnh.

Ở hệ thống toàn khoang, mỗi người có khung người, bộ 17 khớp toàn thân và mã theo dõi riêng qua các khung video. Camera trần dùng ống kính **fisheye** (mắt cá góc siêu rộng) khiến nét thẳng bị uốn cong và phần rìa biến dạng nặng, nên tránh chỉ chấm hai khung cách xa rồi để máy tự nội suy thẳng các khung ở giữa. Điểm khuôn mặt máy đặt nháp cũng cần người sửa và duyệt (nhất là ca kính hay bị che) mới thành dữ liệu chuẩn.

## Dễ nhầm

- Một khung hình thấy mắt nhắm là buồn ngủ. Nhắm ngắn chỉ là chớp mắt, phải xét chuỗi thời gian.
- Gọng kính che khóe mắt nên bỏ điểm đó. Điểm bị che còn trong khung vẫn ước lượng và gắn cờ bị che.
- Dùng thẳng điểm máy đặt nháp để huấn luyện. Nhãn máy dễ lệch ở ca khó, phải qua người duyệt.

## Nhớ nhanh

- DMS theo dõi tài xế; OMS quan sát hành khách và khoang xe.
- Tọa độ điểm mốc đơn lẻ chưa là hành vi; phải xét chỉ số theo thời gian.
- Luật so ngưỡng gọn nhẹ cho dấu hiệu đơn giản; học sâu hợp hành vi phức tạp.
- Điểm bị che vẫn ước lượng và gắn cờ; trên ảnh mắt cá tránh nội suy thẳng xa.
