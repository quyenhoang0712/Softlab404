---
day: 14
title: "Theo dấu vật thể và ghép mắt camera–LiDAR"
source: https://www.phantomarc.cv/day/14
---

Ngồi quán cà phê vỉa hè nhìn ra ngã tư, mắt bạn dễ dàng bám theo một chiếc taxi xanh dù nó vừa khuất sau xe buýt rồi mới ló ra làn bên kia. Với xe tự lái, vẽ đúng từng khung hình rời là chưa đủ. Mình cùng bạn xem cách máy giữ đúng danh tính chiếc xe suốt hành trình và ghép khớp camera với LiDAR.

## Giữ mã danh tính và kích thước ổn định qua thời gian

Mỗi xe hay người đi bộ cần một **track ID** (mã định danh duy nhất từ lúc vào tới lúc rời cảnh). Xe khuất tạm sau cột đèn rồi hiện lại vẫn là xe cũ, không cấp mã mới.

Ô tô là vật rắn nên không tự nhỏ lại khi đi xa. Ở gần, tia LiDAR dày giúp chốt kích thước chuẩn, giả sử 4,2 × 2,0 × 1,8 m. Khi xe ra xa chỉ còn vài chấm thưa, bạn vẫn giữ nguyên kích thước đó, chỉ chỉnh tâm và góc hướng theo đà chạy. Đầu xe xoay mượt qua cua, không đảo 180 độ vì một khung hình thưa.

Để đỡ vẽ tay từng khung hình, người làm đặt **keyframe** (khung hình mốc lúc vật vào cảnh, đổi hướng, trước khi khuất và lúc hiện lại). Phần mềm nối các mốc bằng **interpolation** (nội suy khung hình giữa). Vì máy hay nối thẳng nên lúc xe rẽ, hộp giữa dễ trượt khỏi cụm điểm; cần cắm thêm mốc ở cua, rà lại phần nội suy và không đoán vị trí lúc xe khuất kín.

## Bảy lỗi theo thời gian dễ lọt mắt

Xem ảnh rời rất dễ bỏ sót các lỗi chỉ lộ ra khi tua video theo từng mã:

| Lỗi | Biểu hiện | Dấu hiệu |
| --- | --- | --- |
| ID switch | Hai xe tráo mã | Đi sát rồi đổi chủ |
| Merge | Gộp hai vật một hộp | Ảnh rõ hai người |
| Fragmentation | Một xe nhiều mã | Sau che bị đổi mã |
| Trôi cỡ | Hộp phình hoặc teo | Cùng xe đổi cỡ |
| Trôi hướng | Đầu hộp xoay dần | Đi thẳng hộp quay |
| Điểm thưa | Hộp co, nhảy, mất | Xảy ra khi xe xa |
| Nhảy tốc | Vị trí giật mạnh | Tốc độ vọt đột ngột |

Giả sử vận tốc tính được qua các bước là 10, 10, 60 rồi 10 m/s: mức vọt 60 m/s là dấu hiệu lạ cần rà hộp quanh đó, không tách thành xe mới. Khi rà nhãn máy vẽ sẵn, ưu tiên đoạn độ tin cậy thấp.

## Ghép camera với LiDAR và phép chiếu 3D sang 2D

Camera giúp đọc loại vật, số người sát nhau và đầu xe; LiDAR chốt tâm và kích thước 3D. Đừng dựng hộp 3D chỉ từ ảnh phẳng. Nếu LiDAR thấy xe mà camera trước không thấy, có thể xe nằm ngoài **FOV** (vùng quan sát của ống kính), hãy kiểm camera góc khác.

Để chiếu chấm 3D lên đúng pixel ảnh, máy cần **calibration** (thông số hiệu chuẩn cảm biến). Nửa đầu là **intrinsic** (tiêu cự `fx, fy`, tâm ảnh `cx, cy`, méo ống kính). Nửa kia là **extrinsic** (vị trí và góc xoay cảm biến so với thân xe). Điểm đi từ LiDAR sang thân xe rồi sang camera; nếu ma trận đã có chiều thân xe sang camera thì nhân thẳng, không nghịch đảo thêm.

Tính tay với mô hình lỗ kim (chưa xét méo ống kính):

```
u = fx * (X / Z) + cx
v = fy * (Y / Z) + cy
```

Giả sử `fx = fy = 800`, `cx = 640`, `cy = 360`, với `Z` là độ sâu:
- `X = 2 m, Y = 0 m, Z = 10 m`: `u = 800 × (2 ÷ 10) + 640 = 800`, lệch phải 160 pixel.
- Xa gấp đôi (`Z = 20 m`): `u = 800 × (2 ÷ 20) + 640 = 720`, lệch phải còn 80 pixel — đúng một nửa.
- Điểm trên trục giữa (`X = 0, Y = 0, Z = 8 m`) luôn rơi trúng tâm `(640, 360)`.

Một pixel ứng với nhiều điểm dọc cùng tia sáng nên ảnh 2D không tự biết độ sâu. Khi hai xe gần trùng hộp, radar giúp tách nếu vận tốc xuyên tâm (tốc độ lại gần hay ra xa cảm biến) khác nhau rõ.

## Dễ nhầm

- **Hộp khớp từng ảnh rời là theo dõi chuẩn.** Sai; hai xe vẫn có thể tráo mã hoặc một xe bị đứt mã.
- **Xe đi xa ít điểm thì thu nhỏ hộp.** Xe là vật rắn, phải giữ kích thước lúc rõ điểm.
- **Hộp chiếu lên ảnh lệch thì kéo theo ảnh.** Nhiều vật và nền lệch cùng chiều qua nhiều khung hình là nghi sai hiệu chuẩn: giữ hộp theo LiDAR và báo kỹ thuật.

## Nhớ nhanh

- Một vật giữ một mã và một bộ kích thước từ lúc vào tới lúc rời cảnh.
- Cắm mốc ở khúc cua và rà lại khung hình nội suy.
- Camera đọc loại vật, số lượng, đầu xe; LiDAR chốt tâm và kích thước 3D.
- Giữ nguyên `X, Y` mà độ sâu tăng gấp đôi thì độ lệch so với tâm ảnh giảm một nửa.
