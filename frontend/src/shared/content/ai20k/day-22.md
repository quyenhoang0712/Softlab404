---
day: 22
title: "Camera trong xe nhận biết ai ngồi ghế nào"
source: https://www.phantomarc.cv/day/22
---

Cuối tuần, gia đình bốn người lên chiếc xe 5 chỗ đi biển: mẹ bế em bé hai tuổi ở ghế phụ, ghế trẻ em hàng sau để trống, dưới sàn có chiếc ba lô. Camera trên trần xe quay trọn cảnh ấy. Làm sao để AI biết ai ngồi ghế nào, đâu là trẻ nhỏ và ai chưa thắt dây an toàn?

## Bao quát cả cabin: vẽ ai và tính ghế theo đâu

Khác với hệ thống chỉ nhìn tài xế, **OMS** (hệ thống giám sát toàn bộ khoang hành khách) theo dõi người, ghế trẻ em, đồ vật và dây an toàn ở mọi ghế. Mình vẫn chỉ ghi bằng chứng thấy trên ảnh; cảnh báo trẻ bị bỏ quên cần theo dõi theo thời gian chứ không tự kết luận từ một ảnh tĩnh.

Trong cabin, người gán vẽ **bounding box** (khung chữ nhật ôm sát phần nhìn thấy của đối tượng) cho ba nhóm: người (`person`), ghế trẻ em (`child_seat`) và đồ rời (`item`). Ghế xe thường, bộ phận cố định và đồ quá nhỏ (ví dụ dưới 20 pixel) đều bỏ qua.

Nếu ghế trước che chân người ngồi sau, bạn chỉ vẽ khung ôm phần đầu và vai nhìn thấy rồi bật cờ che khuất (**occluded**), không kéo rộng khung để đoán phần khuất.

Vị trí ghế (S1 ghế lái, S2 ghế phụ, S3–S5 hàng sau) tính theo **hông và bệ ngồi**, không theo đầu hay tay. Bé ngồi ở S3 nhưng nghiêng đầu sang S4 vẫn là S3; vùng ghế bị che cũng không đồng nghĩa ghế trống. Vài ngoại lệ hay gặp:

- Ghế trẻ em để trống vẫn vẽ `child_seat`, không tạo `person`.
- Bé ngồi trong ghế trẻ em có cả `person` và `child_seat` cùng ghế.
- Mẹ bế bé ở ghế phụ tạo hai `person` chung S2; búp bê xác nhận rõ thì không gán `person`.

## Dây an toàn và tuổi: thiếu căn cứ thì ghi chưa rõ

Dây an toàn có ba mức: có dây (`fastened`), không dây (`not_fastened`) và chưa rõ (`unknown`). Mình chọn có dây khi thấy rõ dây chéo từ vai xuống hông — lưu ý điều này chỉ dựa trên hình ảnh, chưa chứng minh chốt khóa đã cài. Muốn gán không dây thì vùng ngực phải nhìn rõ và không có dây; bị ghế trước che ngực phải ghi `unknown`.

Khi phân loại người lớn hay trẻ em (ví dụ dưới khoảng 10 tuổi), đừng chỉ nhìn khung to hay nhỏ vì người ngồi xa trông bé hơn. Nghi là trẻ nhưng chưa chắc thì chọn nhóm trẻ kèm cờ **can_review** (đánh dấu ca nghi ngờ chờ người kiểm xác nhận).

## Khung xương 17 điểm và kiểm chất lượng

Nhiều hệ thống còn gán **Human Pose 17** (bộ 17 điểm từ mũi, mắt, tai đến vai, khuỷu, cổ tay, hông, gối và cổ chân), với trái/phải tính theo phía ảnh — quy ước riêng của bộ này, khác chuẩn COCO ở Ngày 4 (theo cơ thể người). Giả sử cần ít nhất 6 trên 17 điểm thấy trực tiếp mới vẽ khung xương: nếu người hàng sau chỉ lộ đầu và vai (4 điểm), mình vẫn giữ `person`, còn khung xương đánh dấu phạm vi chưa chắc chắn. Khớp bị che kín mất căn cứ suy vị trí ghi **Outside** (ngoài ảnh hoặc không xác định được) và không đem đo sai số.

Độ khớp hai khung đo bằng **IoU** (diện tích phần chung chia phần gộp); vật nhỏ dưới 50 pixel thường có ngưỡng nhẹ hơn vật lớn. Mỗi cặp ghép hoặc đối tượng thừa/thiếu là một **đơn vị QC**. Một người vừa sai ghế vừa sai dây chỉ tính 1 đơn vị lỗi chung, nhưng độ đúng từng thuộc tính vẫn báo riêng.

| Quyết định | Khi nào chọn | Lưu ý an toàn |
| --- | --- | --- |
| Release | Lỗi thấp, đủ tiêu chí | Không sót trẻ, không lỗi lặp |
| Hold | Lỗi vừa hoặc thiếu căn cứ | Tạm giữ làm rõ quy ước |
| Rework | Lỗi cao hoặc lỗi nặng | Sửa xong phải kiểm lại |

An toàn luôn đứng trên tỷ lệ tổng. Giả sử kiểm 40 đơn vị chỉ có 2 lỗi (5%) nhưng sót 1 trẻ em — hay 50 đơn vị có 4 lỗi (8%) gồm 3 lỗi lặp cùng kiểu — ta vẫn phải làm lại (**Rework**). Trước khi giao, nhớ kiểm tệp xuất kẻo mất thuộc tính, và đừng chép tọa độ từ ảnh màu sang ảnh hồng ngoại khi chưa kiểm ánh xạ hình học.

## Dễ nhầm

- Ghế trước che ngực nên không thấy dây, suy ra không thắt dây. Đúng ra: thiếu bằng chứng phải ghi `unknown`.
- Người hàng sau chưa đủ 6 điểm khung xương nên bỏ luôn khung người. Đúng ra: vẫn giữ `person` ôm phần nhìn thấy.
- Một người vừa sai ghế vừa sai dây nên tính 2 đơn vị lỗi chung. Đúng ra: đếm 1 đơn vị lỗi chung, báo riêng từng thuộc tính.

## Nhớ nhanh

- Tính vị trí ghế theo hông và bệ ngồi, không theo đầu hay tay nghiêng.
- Khung chỉ ôm phần nhìn thấy; ghế trẻ em trống vẫn vẽ `child_seat`.
- Hai người chung ghế hợp lệ khi người lớn bế trẻ em; cần xác minh thay vì xóa.
- Bỏ sót trẻ em đã xác nhận buộc phải làm lại dù tỷ lệ lỗi chung thấp.
