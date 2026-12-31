---
day: 8
title: "Nhờ AI gắn nhãn hộ sao cho không tự lừa mình"
source: https://www.phantomarc.cv/day/8
---

Bạn thử tính xem: vẽ tay 10.000 ảnh ngã tư mất bao nhiêu ngày công? Để nhanh hơn, nhiều đội cho AI vẽ nháp trước rồi người ngồi rà soát và vẽ thêm chỗ sót. Cách này tiết kiệm sức thật, nhưng nếu làm ẩu, bạn dễ dạy AI mới học thuộc đúng cái sai của AI cũ.

## Tách bốn rổ dữ liệu trước khi nhờ máy vẽ nháp

Bản nháp máy gợi ý gọi là **pre-label** (nhãn nháp để người giữ, sửa, xóa hoặc thêm, chưa phải nhãn đúng). Trước khi chọn mô hình, đội chốt mục tiêu và viết **label contract** (quy tắc gán nhãn có phiên bản về lớp, hình học, thuộc tính và chuẩn kiểm). Vật ngoài tầm chấm điểm chưa chắc bỏ qua, mà có thể vẫn gán đủ kèm cờ riêng.

Bốn tập gán tay phải tách rạch ròi: tập hạt giống dạy máy vẽ nháp, tập thử chọn cấu hình, tập **hidden gold** (đáp án chuẩn trộn kín chấm người duyệt), và tập kiểm tra độc lập chấm mô hình cuối. Không bao giờ lấy tập trộn kín đi huấn luyện rồi dùng chính nó để chấm.

Đừng chỉ xem điểm tổng; hãy tách theo **slice** (nhóm cảnh như ban đêm, vật nhỏ hay từng loại xe) để không che giấu lỗi sót người đi bộ lúc tối. Nhãn cũng cần lưu nguồn gốc và kiểm bảo mật trước khi gửi ảnh có người lên đám mây.

## Độ chính xác, độ phủ và con số tự tin

Đo bản nháp cần hai thước đo. Thứ nhất là **precision** (tỉ lệ khung máy vẽ là đúng). Thứ hai là **recall** (tỉ lệ vật thật máy bắt được). Giả sử ảnh con ngõ có 10 xe máy thật; máy vẽ 8 khung gồm 6 đúng, 2 nhầm hàng rào và sót 4 xe:

- Precision = 6 ÷ 8 = 0,75 (75%).
- Recall = 6 ÷ 10 = 0,60 (60%).

Tăng ngưỡng lọc có thể bớt khung rác nhưng dễ sót vật nhỏ, nên chọn ngưỡng riêng theo tập thử (như người đi bộ thường thấp hơn xe). Điểm tự tin 0,95 chưa chắc đúng 95% nếu mô hình chưa kiểm **calibration** (độ khớp giữa điểm tự tin và tỉ lệ đúng thật). Thuộc tính nhìn mờ như đội mũ bảo hiểm nên cho chọn "không rõ" thay vì ép chọn "không".

## Bắt quả tang thói quen gật đầu theo máy

Một rủi ro lớn khi duyệt nhãn nháp là **automation bias** (dựa quá mức vào gợi ý máy nên giữ lại lỗi của máy). So với đáp án trộn kín, mình tách rõ **residual error** (lỗi máy còn sót sau duyệt) và lỗi mới do người tạo ra.

Khi thống kê giữ nguyên, sửa, xóa và thêm mới: sửa sai lớp (máy gán xe máy, người đổi lại ba gác) tính là xóa cộng thêm mới; tỉ lệ thêm mới cần ghi rõ mẫu số là số vật thật hay số nhãn cuối. Tỉ lệ "giữ nguyên" cao chưa chứng minh nhãn sạch. Đội có thể thử chéo nhóm có AI với nhóm tự gán và cài lỗi giả, nhưng mẫu nhỏ sai số còn lớn nên chớ kết luận vội. Ở tin cậy 95%, 0 lỗi trên 149 ảnh chỉ cho cận trên tỉ lệ lỗi dưới 2%, không phải 0%.

## Chọn ảnh đáng gán tiếp và kiểm dữ liệu ảo

Để tiết kiệm ngân sách, **active learning** (vòng lặp máy chấm ảnh chưa gán, chọn lô gán tiếp rồi học lại) rất hữu ích. Chỉ nhìn độ lúng túng dễ gom chục ảnh y hệt trong một giây video và bỏ ảnh đêm 0 khung vì điểm bằng 0. Cách gộp điểm lúng túng khung cũng đổi thứ hạng. Giả sử:

- Ảnh A: 5 khung đều 0,30 → Tổng 1,50; Trung bình 0,30; Lớn nhất 0,30.
- Ảnh B: 2 khung 0,90 và 0,10 → Tổng 1,00; Trung bình 0,50; Lớn nhất 0,90.
- Ảnh C: 2 khung đều 0,60 → Tổng 1,20; Trung bình 0,60; Lớn nhất 0,60.

| Cách gộp | Đứng đầu | Thiên về |
|---|---|---|
| Tổng | Ảnh A (1,50) | Đông vật |
| Trung bình | Ảnh C (0,60) | Đều lơ mơ |
| Lớn nhất | Ảnh B (0,90) | Ca rất khó |

Do đó cần thêm **diversity sampling** (lấy mẫu đa dạng), xét rủi ro cảnh và giữ phần ngẫu nhiên đối chứng; khi phân người duyệt, rủi ro cảnh luôn đứng trên điểm tự tin. Còn **synthetic data** (dữ liệu mô phỏng) phải chọn cách trộn trên tập kiểm định thật rồi chỉ chấm lần cuối trên tập kiểm tra thật độc lập.

## Dễ nhầm

- Giữ nguyên 90% gợi ý AI là nhãn tốt. Có khi người duyệt đang gật đầu theo máy.
- Điểm tự tin 0,98 nghĩa là 98% đúng. Chưa hiệu chỉnh thì nó chỉ xếp thứ tự trong cùng mô hình và lớp.
- 0 lỗi trên 50 ảnh trộn kín là cả lô 0% lỗi. Mẫu nhỏ chưa đủ khẳng định sạch tuyệt đối.

## Nhớ nhanh

- Tách bốn tập gán tay; không huấn luyện trên đáp án trộn kín.
- Chọn ngưỡng riêng từng lớp và đánh giá theo nhóm cảnh.
- Theo dõi hồ sơ lỗi máy và đo thiên kiến gật đầu bằng đáp án chuẩn.
- Phối hợp lúng túng, đa dạng, phần ngẫu nhiên; dữ liệu ảo kiểm trên ảnh thật.
