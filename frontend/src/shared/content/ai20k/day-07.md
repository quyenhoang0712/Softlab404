---
day: 7
title: "Dạy AI nhìn đúng từ chuyện ghi nhãn"
source: https://www.phantomarc.cv/day/7
---

Bốn bạn trẻ phụ trách camera bãi giữ xe chung cư cùng ghi nhãn ảnh xe để dạy AI nhận diện. Cùng một chiếc ô tô bốn chỗ, người gõ "car", người gõ "ô tô", người gõ "sedan", người lại viết "Car". Đến lúc nạp dữ liệu, AI rối tinh vì tưởng đó là bốn loài khác nhau. Chất lượng nhãn đặt trần cho AI: nhãn lộn xộn thì mô hình giỏi mấy cũng khó học đúng.

## Thống nhất tên gọi và sổ tay trước khi vẽ

Trước khi vẽ khung đầu tiên, đội làm dữ liệu cần chốt **taxonomy** (bảng phân loại thống nhất tên lớp và ranh giới giữa chúng) để mỗi vật thuộc đúng một lớp. Lớp là thứ mô hình phải dự đoán. Còn **attribute** (thuộc tính phụ) đi kèm để lọc dữ liệu và kiểm lỗi.

Ví dụ camera trước chợ chụp chiếc xe tải bị cột điện che đúng nửa thân, còn đuôi bị cắt ở mép ảnh. Lớp vẫn là xe tải; mức che khuất ghi ở thuộc tính riêng (gồm bốn bậc: thấy rõ, che dưới 50%, che từ 50% trở lên, không xác định). Riêng việc bị cắt ở rìa ảnh lại ghi bằng **truncated** (vật bị cắt mép). Ca này nhận mức che từ 50% trở lên và có cắt mép.

Đi cùng bảng tên lớp là **guideline** (sổ tay quy tắc gán nhãn có phiên bản; sửa luật làm đổi nhãn thì tăng phiên bản). Sổ tay chốt sẵn các ca dễ cãi: khung chỉ ôm phần nhìn thấy, không đoán phần bị che, bỏ qua bóng xe phản chiếu trên kính hay hình in quảng cáo. Vật quá nhỏ (cao dưới 20 điểm ảnh) đưa vào vùng **ignore** (vùng bỏ qua, sót không tính lỗi). Xe máy chở bốn người thấy rõ thì vẽ 5 khung riêng (1 xe, 4 người); ca mơ hồ gắn cờ chờ duyệt thay vì tự đoán. Trước khi làm đại trà, mình khuyên nên chạy **pilot** (đợt thử 30 đến 50 ảnh nhiều ca khó) để phát hiện chỗ luật còn mờ và sửa ngay.

## Đo độ khớp khung và tính lỗi đúng mẫu số

Để đo hai khung cho cùng một vật khớp nhau tới đâu, người làm nghề dùng **IoU** (diện tích phần chung chia diện tích phần gộp). Giả sử khung chuẩn vẽ chiếc xe máy rộng 20 ô, cao 10 ô (diện tích 20 × 10 = 200). Bạn vẽ chung góc trên trái, rộng 20 ô nhưng cao 12 ô (diện tích 20 × 12 = 240). Khung chuẩn nằm gọn trong khung bạn vẽ nên:

- Phần chung = 200, phần gộp = 240.
- IoU = 200 ÷ 240 ≈ 0,83.

Khi làm **QC** (kiểm soát chất lượng nhãn), lô dưới 500 ảnh phải kiểm toàn bộ; từ 500 ảnh trở lên thì chọn ngẫu nhiên tối thiểu 10% (không ít hơn 50 ảnh) kèm hết các ảnh ca khó. Chỗ hay trượt nhất là mẫu số. Giả sử bạn kiểm 50 ảnh có 200 vật, thấy 8 vật sai ở 6 ảnh:

- Theo vật: 8 ÷ 200 = 4%.
- Theo ảnh: 6 ÷ 50 = 12%.

Theo ngưỡng tham khảo của một dự án (không phải chuẩn chung mọi nơi), bàn giao đòi không quá 2% ảnh lỗi. Nhìn 4% theo vật tưởng nhẹ, nhưng 12% theo ảnh đã trượt xa.

## Hai người giống hệt nhau chưa chắc đã đúng

Để đo độ nhất quán, hai người gán độc lập cùng mẫu rồi tính **IAA** (mức đồng thuận gồm độ khớp khung và tỉ lệ trùng lớp; cần chốt cách ghép khung trước). Nhưng hai người vẫn có thể cùng sai, như cùng vẽ khung cho ô tô phản chiếu trên kính quán cà phê.

Vì vậy cần **gold set** (20 đến 50 ảnh đáp án chuẩn đã duyệt) để đối chiếu. Khi thấy bất đồng, cả đội họp **calibration** (thống nhất ca khó, ghi vào sổ tay mới rồi sửa nhãn). Quyết định lô xét theo đúng thứ tự:

| Quyết định | Khi nào chọn | Làm gì tiếp |
|---|---|---|
| Tạm giữ | Luật mờ, ảnh thiếu/hỏng | Chốt luật, xử lý dữ liệu |
| Trả sửa | Quá ngưỡng, lỗi lặp | Sửa nhãn, đo lại |
| Bàn giao | Đạt hết, đủ báo cáo | Chuyển sang học |

Công cụ tự động chỉ hỗ trợ, không thay mắt người xác nhận lô sạch lỗi lặp hệ thống.

## Dễ nhầm

- Vẽ khung rộng đoán phần bị che cho đủ xe. Đúng ra chỉ ôm phần nhìn thấy và ghi mức che bằng thuộc tính.
- Hai người đồng thuận cao là nhãn đã chuẩn. Họ vẫn có thể cùng sai, phải so với đáp án chuẩn.
- Nhầm tỉ lệ vật lỗi với ảnh lỗi. Luôn ghi rõ mẫu số chia cho vật hay ảnh.

## Nhớ nhanh

- Chốt bảng tên lớp và sổ tay có phiên bản trước khi gán đại trà.
- Chạy đợt thử vài chục ảnh khó để vá chỗ luật còn mờ.
- Ghi rõ mẫu số lỗi và dùng đáp án chuẩn để bắt lỗi cùng hiểu sai.
- Xét đúng thứ tự: tạm giữ → trả sửa → bàn giao kèm báo cáo.
