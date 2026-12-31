---
day: 24
title: "Dây chuyền dựng hộp 3D và giữ chất lượng"
source: https://www.phantomarc.cv/day/24
---

Nhìn từ trên cao xuống bản đồ quét laser ở ngã tư, chiếc xe tải nhỏ nằm gọn trong khung 3D. Vừa xoay sang góc ngang, bạn mới tá hỏa: đáy hộp lơ lửng cách mặt đường gần nửa mét. Bước sang không gian ba chiều, chuyện giữ chất lượng cần một dây chuyền chặt chẽ từng lượt.

## Ba lượt sửa – kiểm và dấu vết từng bước

Trên dữ liệu laser xe tự lái, mỗi vật trong từng khung được bọc bằng **cuboid** (hộp 3D ghi vị trí, kích thước và góc quay, xét từng khung khi chưa nối mã). Đội thường sửa từ **pre-label** (hộp gợi ý do mô hình tạo sẵn) qua ba lượt: tác giả sửa, người kiểm 1 (K1) rà và sửa, người kiểm 2 (K2) kiểm vòng cuối để bắt cả lỗi cũ lẫn lỗi K1 lỡ tay tạo ra. Không ai tự kiểm bài mình.

Sau mỗi lượt cần xuất **snapshot** (bản chụp toàn bộ hộp lúc đó). Đồng thời ghi **audit log** (nhật ký mã lỗi, mức độ, bằng chứng và nguồn lỗi). Nhờ bản chụp này, nếu tác giả vẽ đúng xe buýt nhưng K1 sửa nhầm thành xe tải rồi K2 sửa lại, K2 biết chắc nguồn lỗi là K1.

## Tám lỗi hộp 3D hay gặp và phân mức

Để gọi tên thống nhất, các lỗi hộp 3D được đánh mã kèm mốc đo:

| Mã lỗi | Biểu hiện ví dụ | Mức |
| --- | --- | --- |
| E1 Ngược đầu | Lệch hướng >90° | Nặng |
| E2 Sai đáy | Hở/chìm >0,3 m | Chính |
| E3 Sai cỡ | Cỡ lệch >15% | Chính |
| E4 Sai lớp | Nhầm loại xe/người | Chính / Nặng |
| E5 Thiếu vật | Sót vật trong 50 m | Chính / Nặng |
| E6 Hộp ma | Không có vật thật | Chính |
| E7 Lệch tâm | Trượt cụm điểm | Chính |
| E8 Sai che | Bật/tắt che sai | Nhẹ |

Nhầm người đi bộ với người đi xe đạp (E4) hay sót vật rõ trong 30 mét (E5) thường là lỗi nặng vì liên quan an toàn. Mình luôn xoay đủ góc ngang và đối chiếu camera; nhìn mỗi từ trên cao dễ lọt hộp hở đáy hay ngược đầu.

## Cổng kiểm tự động và chốt lô giao hàng

Lỗi lặp như hở đáy, sai cỡ hay hộp thiếu điểm được viết thành script làm **cổng QC** (chốt kiểm bắt buộc trước khi chuyển tay). Nếu máy cắm cờ hộp đang đúng, bạn không bị ép sửa — chỉ cần ghi lý do không sửa trước khi chuyển.

Để đo hiệu quả script, so cờ máy với nhật ký người kiểm. Giả sử trên bản chụp chưa sửa, nhật ký ghi 20 lỗi; script cắm cờ 16 hộp, trong đó 12 cờ trùng nhật ký:

- `Recall = 12 ÷ 20 = 60%` (bắt được 60% lỗi người đã ghi).
- `Precision = 12 ÷ 16 = 75%` (75% cờ trúng; 4 cờ còn lại cần xem báo nhầm hay lỗi người sót).

Nhớ để bản chụp và nhật ký khớp cùng thời điểm; sửa xong mới xuất bản chụp sẽ lệch phép so, và nhật ký cũng chưa phải đáp án hoàn hảo. Nhật ký dùng để sửa thói quen chứ không xếp hạng: hay mắc E2 thì vòng sau tập kiểm góc ngang trước khi lưu. Khi yêu cầu đổi, cập nhật đồng bộ vào **guideline** (bộ quy tắc gán nhãn), script cổng QC và lịch sử thay đổi.

Trước khi giao, người kiểm chấm mẫu đủ lớn (ví dụ từ 60 hộp, có xe lớn và khung khó). Theo một quy ước mẫu: có lỗi nặng hoặc lỗi chính vượt 5% thì làm lại; còn hộp mơ hồ chờ duyệt quy tắc thì tạm giữ; đạt hết mới giao. Chú ý dấu so sánh: kiểm 60 hộp có 3 lỗi chính (`3 ÷ 60 = 5%`), không lỗi nặng, không ca chờ duyệt thì vẫn đạt; kiểm 62 hộp có 4 lỗi chính (`4 ÷ 62 ≈ 6,5%`) là vượt 5%, phải làm lại.

Cuối cùng, **gold ẩn** (nhãn chuẩn độc lập được giữ kín) giúp bắt hộp gợi ý sai mà cả dây chuyền bỏ qua. Nhật ký không ghi lỗi chưa hẳn nhãn đã đúng; lượng hộp trong tầm 30 mét sụt mạnh so với bản gợi ý cũng cảnh báo nguy cơ xóa ca khó.

## Dễ nhầm

- Nhật ký kiểm trống nghĩa là lô hộp sạch lỗi. Đúng ra: cả ba lượt có thể đồng thuận giữ hộp gợi ý sai; cần đối chiếu độc lập như gold ẩn.
- Cổng QC cắm cờ hộp nào là phải sửa hộp đó mới được chuyển. Đúng ra: hộp đúng chỉ cần ghi lý do không sửa.
- Lỗi chính bằng đúng 5% là phải làm lại. Đúng ra: quy tắc "vượt 5%" thì `3 ÷ 60 = 5%` vẫn đạt.

## Nhớ nhanh

- Không tự kiểm việc của mình; xuất bản chụp từng lượt để truy nguồn lỗi.
- Xoay đủ góc ngang và đối chiếu camera để bắt ngược đầu, hở đáy.
- Dùng nhật ký lỗi sửa thói quen, không xếp hạng thành viên.
- Thay đổi yêu cầu phải cập nhật đồng bộ vào bộ quy tắc và script cổng QC.
