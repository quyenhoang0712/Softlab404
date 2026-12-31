---
day: 28
title: "Bản AI mới tụt điểm: lỗi tại ai?"
source: https://www.phantomarc.cv/day/28
---

Sáng thứ Hai, đội kỹ thuật ra mắt mô hình nhận diện vật cản v2. Điểm trung bình toàn tập chỉ nhích xuống nhẹ so với bản v1, nhưng xem video đêm, xe máy phía xa biến mất liên tục. Làm sao biết lỗi nằm ở mô hình mới, ở nhãn, ở cảm biến hay ở khâu ghép dữ liệu?

## Ghép hộp để chấm điểm: tham lam đôi khi bỏ lỡ

So hai phiên bản công bằng phải giữ nguyên dữ liệu, nhãn và luật ghép. Nhìn từ trên xuống, `IoU = phần giao ÷ phần gộp` (lấy tổng diện tích hai hộp trừ đi một lần phần giao). Khi cùng trượt 0,5 m, hộp người đi bộ tụt IoU mạnh hơn xe buýt. Giả sử hai hộp đều rộng `6,24` m², giao nhau `5,46` m²: phần gộp là `6,24 + 6,24 − 5,46 = 7,02` m², nên `IoU = 5,46 ÷ 7,02 ≈ 0,78`.

Cách ghép phổ biến là **ghép tham lam** (greedy matching): chọn cặp IoU cao nhất đạt ngưỡng trước, khóa lại rồi lặp tiếp. Cặp khớp là **TP** (đoán trúng). Dự đoán dư là **FP** (báo thừa). Nhãn dư là **FN** (bỏ sót). Giả sử một khung có 19 nhãn, 17 dự đoán, 15 cặp khớp (`TP = 15`, `FP = 2`, `FN = 4`):

- `Precision = 15 ÷ 17 ≈ 88,2%` (dự đoán trúng).
- `Recall = 15 ÷ 19 ≈ 78,9%` (nhãn bắt được).
- `F1 = (2 × 15) ÷ (30 + 2 + 4) = 30 ÷ 36 ≈ 83,3%`.

Luôn ghi tử số, mẫu số để thấy cỡ mẫu. Ghép tham lam có lúc bỏ lỡ cách ghép nhiều cặp hơn: ngưỡng 0,30: nhãn A khớp dự đoán P1 đạt 0,60 và P2 đạt 0,55; nhãn B khớp P1 là 0,50, P2 chỉ 0,05 — ghép tham lam khóa A–P1 rồi bỏ B, dù ghép chéo được hai cặp.

## Gom lỗi thành đợt và truy đúng nguồn

Mình gom lỗi cùng loại trên cùng vật thành **đợt lỗi** (episode) nếu hai khung lỗi liên tiếp cách tối đa 2 khung. Xe sót ở khung 0, 1, 3, 4 và 7 có khoảng cách 1, 2, 1 và 3: khung 0–4 thành 1 đợt gồm 4 sự kiện, khung 7 mở đợt mới.

Tách rõ hai chỉ số: **ID switch** là mã dự đoán trên cùng vật đổi sang số khác. **Fragmentation** là số lần mất dấu rồi bắt lại. Chuỗi `4 → 4 → mất dấu → mất dấu → 4 → 8` có 1 lần đứt đoạn và 1 lần đổi ID.

Từ các đợt lỗi, phân thủ phạm thành bốn nhóm:

| Mã nguồn | Dấu hiệu | Ví dụ |
| --- | --- | --- |
| LBL (Nhãn) | Cả v1, v2 khác nhãn | Nhãn ngược đầu |
| MDL (Mô hình) | Chỉ v2 tụt một nhóm | v2 sót xe máy xa |
| SNS (Cảm biến) | Mất laser cả vùng | Cung quét 0 điểm |
| PRC (Quy trình) | Nhiều vật sai, đủ điểm | Lệch nhãn khung sau |

Ảnh bị che và laser chưa đủ phân biệt thì ghi chưa xác định kèm phép đo thiếu, không đoán bừa.

## Cắt lát dữ liệu, cân trọng số và tránh vòng tròn

Điểm trung bình dễ che rủi ro nhóm nhỏ. Bạn cần chọn **lát dữ liệu** trước khi xem điểm (slice — nhóm mẫu theo loại vật và cự ly, đủ cỡ như từ 30 nhãn). Bản mới có thể giảm recall chung khoảng 5 điểm phần trăm, nhưng nhóm người đi bộ, xe máy từ 30 m lại tụt gần nửa. Tính mức giảm từ số đếm gốc rồi mới làm tròn.

Để ưu tiên an toàn, đội dùng **recall có trọng số**. Giả sử 1 người đi bộ gần xe trọng số `10`, 2 ô tô xa mỗi xe `1`. Mô hình bắt 2 ô tô, sót người đi bộ: recall thường `2 ÷ 3 ≈ 66,7%`, còn recall có trọng số chỉ `(1 + 1) ÷ (10 + 1 + 1) = 2 ÷ 12 ≈ 16,7%`.

Khi sửa nhãn (nối `merge`, tách `split`, chỉnh hướng), tránh **đánh giá vòng tròn**: chép dự đoán v2 vào nhãn rồi chấm lại làm F1 tăng giả. Mọi lần sửa cần bằng chứng độc lập từ ảnh hay laser. Nếu v2 tụt ở nhóm xa mà chưa có bằng chứng nhãn sai, tạm giữ (**Hold**) phạm vi đó và ghi điều kiện gỡ.

## Dễ nhầm

- Mất dấu 2 khung rồi hiện mã cũ là đổi ID. Đúng ra: đó là 1 lần đứt đoạn; đổi mã khác mới là ID switch.
- Chép dự đoán vào nhãn thấy F1 tăng là sửa đúng. Đúng ra: đó là đánh giá vòng tròn; cần bằng chứng độc lập.
- Trừ hai số phần trăm đã làm tròn để tính mức giảm. Đúng ra: trừ từ số đếm gốc rồi mới làm tròn.

## Nhớ nhanh

- So hai phiên bản phải giữ nguyên dữ liệu, nhãn, luật ghép; ghi tử số, mẫu số.
- Gom lỗi theo đợt để truy bốn nguồn LBL, MDL, SNS và PRC.
- Chọn trước lát dữ liệu an toàn, công bố trọng số nếu dùng recall có trọng số.
- Chỉ sửa nhãn khi có bằng chứng độc lập, không chép từ mô hình.
