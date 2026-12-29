---
day: 23
title: "Đừng tin con số đẹp khi dữ liệu còn lỗ hổng"
source: https://www.phantomarc.cv/day/23
---

Một đội kỹ thuật khoe đã thu đủ 300 đoạn video trong khoang xe. Mở danh sách ra kiểm, cả nhóm mới giật mình: riêng một anh đeo kính góp 40 đoạn, còn cảnh đeo khẩu trang dưới nắng gắt lại trống trơn. Dữ liệu đông đúc vẫn có thể thủng lỗ chỗ nếu bạn bỏ qua khâu kiểm độ phủ.

## Mục lục và ma trận phủ: nhiều chưa chắc đủ

Một bộ dữ liệu chuẩn cần ba phần khớp nhau: tệp gốc, nhãn và **manifest** (bảng mục lục ghi mã người, kịch bản, điều kiện sáng, loại nguồn và mã phiếu đồng ý). Mình luôn đối chiếu xem cả ba phần có khớp từng dòng không.

Để không bị tổng số mẫu đánh lừa, bạn lập **ma trận phủ** (bảng đếm đoạn quay thật theo từng cặp điều kiện, như phụ kiện × ánh sáng) để thấy ngay ô trống. Khi gom theo người, tránh hai bẫy:

- Một người góp quá nhiều làm mô hình lệch. Giả sử quy ước mỗi người tối đa 5%: trong 300 đoạn, mỗi người nhiều nhất `300 × 5% = 15` đoạn; 40 đoạn là vượt xa giới hạn.
- **Rò rỉ người giữa tập học và tập kiểm** (cùng khuôn mặt có ở cả hai tập). Mô hình đạt điểm cao giả vì nhớ mặt người quen, ra đời gặp người lạ lại sai. Cách đúng là chia hai tập tách biệt theo mã người.

## Quyền riêng tư và ảnh dựng 3D

Mọi đoạn quay người thật cần **consent** (phiếu đồng ý tự nguyện, đúng người và chưa rút; trẻ em cần người đại diện ký). Đổi tên thành mã `P012` chỉ là **giả danh hóa** (vẫn tra ngược được qua bảng mã), nên vẫn là dữ liệu cá nhân. Khi ai đó rút đồng ý, phải xóa video gốc, nhãn và mọi bản sao, cập nhật phiên bản, ghi nhật ký, báo nhóm mô hình và chặn mã phiếu để dữ liệu không quay lại từ bản sao lưu.

Với ca nguy hiểm không bao giờ diễn thật — như trẻ bị bỏ quên trong xe — ta dùng **Synthetic** (ảnh mô phỏng 3D sinh nhãn sẵn, không chứa người thật). Ảnh dựng 3D chỉ vào tập học, không thay dữ liệu thật ở tập kiểm. Nhớ chuyển nhãn về đúng quy ước, kiểm giấy phép thương mại và lưu **seed** (số mồi giúp tái tạo đúng ảnh khi truy lỗi). Kịch bản thiếu ảnh thật để kiểm phải nêu rõ rủi ro. Lưu ý quyền riêng tư, giấy phép không phải tư vấn pháp lý; quy định có thể đổi.

## Máy cắm cờ, người mở ảnh chốt và đo lỗi lọt

Script kiểm tự động quét nhanh lỗi lặp, nhưng luật phải bám sát hướng dẫn gán nhãn. Trước khi chạy đại trà, mình thử trên ca sai (bắt đủ) lẫn ca đúng khó (không báo nhầm), và không gửi ảnh mặt người thật cho AI bên ngoài. Luật máy móc rất dễ báo nhầm: quên lọc nguồn sẽ báo thiếu phiếu cho ảnh dựng 3D; đếm mọi khung khi kiểm trùng ghế sẽ báo nhầm cặp ghế trẻ em và em bé; so trái–phải cổ tay sẽ phạt oan người khoanh tay thay vì chỉ so vai và hông.

Với độ mở mắt EAR, script lấy trung vị EAR lúc mở của từng mắt trong chính đoạn đó làm mốc. Giả sử mốc là `0,30` và ngưỡng nghi 45% (`0,135`): nếu 6 khung liên tiếp ghi mở mà EAR xuống `0,12`, máy cắm cờ. Mở video thấy mắt vẫn mở mà kính lóa làm sai điểm mốc thì sửa điểm mốc, không đổi nhãn thành nhắm mắt.

Để đánh giá script, ta đo **precision** (tỷ lệ cờ báo trúng lỗi thật). Song song là **recall** (tỷ lệ lỗi thật mà máy bắt được).

Tính tay trên lô 20.000 đoạn: giả sử máy cắm cờ 1.100 đoạn và người kiểm xác nhận 640 lỗi thật.

- `Precision = 640 ÷ 1.100 ≈ 58,2%`.
- Chưa tính được recall vì chưa biết trong `20.000 − 1.100 = 18.900` đoạn không cờ đang lọt bao nhiêu lỗi.

Chọn ngẫu nhiên 350 đoạn ngoài cờ kiểm tay thấy 3 lỗi lọt: ước lượng trung tâm là `(3 ÷ 350) × 18.900 = 162` lỗi (khoảng 160 lỗi), luôn báo kèm khoảng tin cậy (ví dụ 95%). Lập đủ **issue** (bản ghi lỗi rõ tệp, bằng chứng và người sửa) xong, ta có thể vừa tạm giữ phần thiếu phiếu vừa làm lại phần nhãn sai.

## Dễ nhầm

- Đổi tên thành mã là đã ẩn danh, khỏi cần phiếu đồng ý. Đúng ra: đó là giả danh hóa, vẫn là dữ liệu cá nhân.
- Ô "khẩu trang dưới nắng gắt" thiếu clip thật nên lấy ảnh dựng 3D bù cho tập kiểm. Đúng ra: ảnh dựng 3D chỉ vào tập học; ca an toàn vẫn phải thu thật.
- Kiểm hết đoạn bị cờ là tính được cả precision lẫn recall. Đúng ra: muốn ước lượng recall phải kiểm thêm mẫu ngẫu nhiên ngoài cờ.

## Nhớ nhanh

- Đối chiếu khớp cả ba phần: dữ liệu gốc, nhãn và manifest.
- Chia tập học và tập kiểm tách biệt theo từng người.
- Rút đồng ý phải xóa video, nhãn, bản sao và chặn mã phiếu.
- Máy kiểm chỉ cắm cờ; người kiểm xác nhận và báo lỗi lọt kèm khoảng tin cậy.
