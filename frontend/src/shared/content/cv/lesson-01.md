---
title: "Dạy máy nhìn: bài toán và vì sao khó"
---
Bạn liếc ảnh chụp góc phố là thấy ngay xe máy đang rẽ, người đi bộ nấp sau gốc cây và tấm biển phở bò phía xa. Với máy tính, bức ảnh đó không có xe hay cây nào cả mà chỉ là hàng triệu con số độ sáng nằm nối tiếp trong bộ nhớ.

**Thị giác máy tính**, viết tắt là **CV**, dạy máy rút ra thông tin có ý nghĩa từ ảnh hoặc video: trong cảnh có vật gì, ở đâu và chuyển động ra sao. Bạn cần tách nó khỏi hai lĩnh vực gần gũi. **Xử lý ảnh** nhận ảnh vào và trả ra ảnh khác như ảnh mờ hơn hay nét hơn. **Đồ hoạ máy tính** đi từ mô hình ba chiều và nguồn sáng để vẽ ra ảnh hai chiều. Thị giác máy tính giải chiều ngược của đồ hoạ: từ bức ảnh phẳng hai chiều, khôi phục cấu trúc và ý nghĩa của cảnh thật.

```text
Thế giới 3D --[Máy ảnh, Đồ hoạ]--> Mảng số 2D
Mảng số 2D  --[Thị giác máy]-----> Vật thể, 3D
```

## Vì sao nhìn lại khó với máy

Chương trình thị giác luôn đụng phải **khoảng cách ngữ nghĩa**: độ vênh lớn giữa giá trị các **pixel** tức điểm ảnh và khái niệm "con mèo" hay "chiếc ghế". Cùng một vật ngoài đời lại tạo ra vô số mảng số khác hẳn nhau vì bảy lý do:

- **Góc nhìn**: chụp chiếc cốc ngang tầm mắt thấy thân trụ và quai, nhưng chụp thẳng từ trên xuống chỉ còn một vành tròn. Mọi pixel đều đổi chỗ.
- **Ánh sáng**: cùng khuôn mặt đứng dưới nắng trưa, dưới đèn vàng hay ngược sáng sẽ làm giá trị pixel nhảy vọt và sinh ra bóng đổ mới.
- **Che khuất**: người đi bộ bị xe che nửa thân dưới, con mèo chỉ lộ đôi tai sau ghế; máy phải đoán toàn thể từ vài mảnh rời.
- **Biến dạng**: người cúi gập, bàn tay nắm mở, quần áo nhăn hay mèo cuộn tròn đều làm đường bao hình học đổi liên tục.
- **Nền lẫn**: màu và vân của vật trùng với cảnh sau lưng, như chim đậu trên cành khô, khiến ranh giới vật và nền nhoà đi.
- **Khác biệt trong cùng một lớp**: ghế xoay văn phòng, ghế nhựa đỏ, ghế sofa nệm và ghế xếp vải cùng là "ghế" nhưng không chung một khuôn hình cố định.
- **Mất chiều sâu khi chiếu 3D xuống 2D**: cảnh thật có ba toạ độ `X, Y, Z`, nhưng máy ảnh ép phẳng mọi tia sáng xuống mặt `x, y`. Khoảng cách `Z` bị mất, nên xe đồ chơi đặt sát ống kính có thể to trên ảnh bằng chiếc xe tải thật ở xa.

Đoạn mã dưới đây cho thấy so khớp trực tiếp từng pixel mong manh thế nào. Ta vẽ chữ thập sáng trên ảnh xám `8x8`, rồi đo sai số tuyệt đối trung bình **MAE** và khoảng cách Euclid **L2** tới ba ảnh: chữ thập đó tăng sáng, chữ thập đó dịch sang phải `1` pixel, và một ô vuông đặc khác hẳn.

```python
import numpy as np

goc = np.full((8, 8), 30.0)
goc[3, 1:7] = 180.0
goc[1:7, 3] = 180.0

doi_sang = np.clip(goc + 60.0, 0, 255)
dich_1px = np.full((8, 8), 30.0)
dich_1px[3, 2:8] = 180.0
dich_1px[1:7, 4] = 180.0

vuong = np.full((8, 8), 30.0)
vuong[2:5, 2:5] = 180.0

mau_thu = [
    ("Cùng vật, sáng +60", doi_sang),
    ("Cùng vật, dịch 1px", dich_1px),
    ("Khác vật, ô vuông", vuong),
]
for ten, anh in mau_thu:
    mae = np.abs(goc - anh).mean()
    l2 = np.linalg.norm(goc - anh)
    print(f"{ten}: MAE={mae:.1f}, L2={l2:.1f}")
```

```text
Cùng vật, sáng +60: MAE=60.0, L2=480.0
Cùng vật, dịch 1px: MAE=28.1, L2=519.6
Khác vật, ô vuông: MAE=23.4, L2=474.3
```

Khi chỉ tăng sáng hoặc nhích chữ thập đi `1` pixel, cả MAE lẫn L2 đều vọt lên cao hơn hẳn khoảng cách từ chữ thập gốc tới ô vuông đặc. Trừ trực tiếp hai mảng số sẽ khiến máy kết luận chữ thập giống ô vuông hơn chính chữ thập vừa dịch nhẹ. Mọi thuật toán thị giác đều nhằm tìm biểu diễn giữ lại cấu trúc vật thể và bỏ qua các biến động vô hại đó.

## Bản đồ các bài toán thị giác

Để lập trình được, mục tiêu "hiểu ảnh" được tách thành chín bài toán với đầu vào và đầu ra rõ ràng:

| Bài toán | Nhận vào | Trả ra |
| --- | --- | --- |
| Phân loại | Một ảnh | Một nhãn cho toàn ảnh |
| Phát hiện | Một ảnh | Các hộp, lớp, điểm tin cậy |
| Phân đoạn | Một ảnh | Nhãn lớp cho từng pixel |
| Tư thế | Ảnh người, vật | Toạ độ các điểm khớp |
| Theo dõi | Chuỗi khung video | Hộp kèm mã số xuyên thời gian |
| OCR | Ảnh có chữ | Vùng chữ và chuỗi ký tự |
| Thị giác 3D | Một hay nhiều ảnh | Độ sâu, tư thế, mô hình 3D |
| Sinh ảnh | Chữ hoặc ảnh hỏng | Ảnh mới hay ảnh phục hồi |
| Ảnh với chữ | Ảnh kèm câu chữ | Điểm khớp hoặc câu trả lời |

Mỗi bài phục vụ một mức chi tiết khác nhau khi làm dự án:

- **Phân loại** gán một nhãn chung cho bức ảnh có một chủ thể chính, như ảnh lỗi hay đạt trên dây chuyền.
- **Phát hiện vật thể** đếm và khoanh từng vật bằng hộp chữ nhật `x1, y1, x2, y2`.
- **Phân đoạn** bám sát đường viền tới từng pixel để tách mặt đường, vỉa hè hoặc tách từng vật nằm sát nhau.
- **Ước lượng tư thế** tìm bộ khung điểm mốc như khớp tay người hoặc góc xoay 3D của kiện hàng để robot gắp.
- **Theo dõi** giữ nguyên mã định danh của từng chiếc xe hay người đi bộ qua hàng trăm khung video.
- **OCR**, nhận dạng ký tự quang học, tìm vùng chữ trên biển số hay hoá đơn rồi đọc ra văn bản.
- **Thị giác 3D** khôi phục chiều sâu bị mất, tìm quỹ đạo camera hoặc dựng lại khối 3D của căn phòng.
- **Sinh ảnh** vẽ ảnh mới từ mô tả hoặc khử nhiễu, xoá vật thừa trên ảnh hỏng.
- **Ảnh với chữ** nối hình ảnh với ngôn ngữ để tìm ảnh bằng câu chữ tự do hoặc hỏi đáp về ảnh.

## Ba thời kỳ phát triển

Cách giải các bài toán trên đã đi qua ba thời kỳ lớn.

Thời kỳ đầu là **luật viết tay**. Kỹ sư tự lọc cạnh, cắt ngưỡng sáng rồi viết điều kiện hình học cứng để kiểm linh kiện. Cách này chạy gọn trong buồng đèn nhà máy cố định, nhưng đưa ra ngoài trời là hỏng vì không luật tay nào lường hết bóng râm và che khuất.

Thời kỳ thứ hai là **đặc trưng cộng học máy**. Người làm nghiên cứu thiết kế công thức gom biến thiên độ sáng cục bộ thành vector **đặc trưng** ít đổi theo ánh sáng như SIFT và HOG, rồi đưa cho mô hình học máy như SVM phân lớp. Các bộ dữ liệu cảnh đời thường cũng ra đời để thử thách thuật toán. Tiêu biểu là **Microsoft COCO** do Tsung-Yi Lin và cộng sự công bố năm 2014, gom 328 nghìn ảnh sinh hoạt chứa 2,5 triệu thực thể của 91 loại vật thể quen thuộc được tô mặt nạ tách từng vật và dùng mô hình Deformable Parts Model làm mốc so sánh ban đầu.

Thời kỳ thứ ba là **học sâu và mô hình nền**. Mạng tích chập **CNN** rồi **Vision Transformer** học thẳng từ pixel thô lên cả tầng trích đặc trưng lẫn tầng dự đoán. Tới cuối 2026, hướng chính là các **mô hình nền** tiền huấn luyện trên kho ảnh không nhãn lớn hoặc cặp ảnh và văn bản, cho phép một mô hình gốc dùng lại cho khoanh vùng, đọc tài liệu hay đoán 3D. Tuy vậy, phép chiếu hình học và xử lý tín hiệu cổ điển vẫn giữ vai trò nền tảng trong hiệu chỉnh camera, định vị và robot.

## Bản đồ quyển sách này

Năm mươi bài của sách nối từ hạt ánh sáng vào cảm biến tới hệ thống chạy thực tế:

- **Phần 1** từ bài 1 tới 4 giải thích mảng số ảnh, máy ảnh chiếu 3D xuống 2D, màu sắc và histogram.
- **Phần 2 và 3** từ bài 5 tới 14 đi qua bộ lọc, cạnh, tần số, điểm đặc trưng, ghép ảnh, hiệu chỉnh camera, stereo, SfM, SLAM và luồng quang học.
- **Phần 4** từ bài 15 tới 23 xây nền học sâu với phân loại tuyến tính, lan truyền ngược, CNN, Transformer, huấn luyện, học chuyển giao, giải thích và chấm điểm.
- **Phần 5 và 6** từ bài 24 tới 33 giải phát hiện vật thể, mAP, phân đoạn, tư thế, khuôn mặt, OCR, theo dõi và hiểu video.
- **Phần 7 và 8** từ bài 34 tới 40 bàn về tự học không nhãn, CLIP, mô hình ngôn ngữ biết nhìn, VAE, GAN, Diffusion và cứu ảnh.
- **Phần 9 và 10** từ bài 41 tới 50 khép lại bằng độ sâu đơn ảnh, đám mây điểm, NeRF, Gaussian Splatting, xe tự hành, dữ liệu, triển khai, công bằng và cách đọc bài báo.

## Dễ nhầm

- **Đánh đồng xử lý ảnh với thị giác máy tính**: làm nét trả ra ảnh khác là xử lý ảnh, còn đọc biển số hay tìm toạ độ người đi bộ mới là thị giác máy tính.
- **Tưởng hai ảnh nhìn giống thì số pixel cũng gần**: dịch vật đi 1 pixel hay đổi sáng nhẹ đã làm khoảng cách pixel lớn hơn cả khi đổi sang vật khác.
- **Tưởng học sâu thay thế hết thuật toán cổ điển**: đo chiều sâu từ hai camera hay nắn méo ống kính bằng hình học vẫn chính xác, rẻ và không cần nhãn.
- **Chọn bài toán nặng quá nhu cầu**: nếu chỉ kiểm ô hàng cố định có trống không, cắt vùng rồi phân loại gọn và ít lỗi hơn phân đoạn toàn ảnh.

## Nhớ nhanh

- Thị giác máy tính đi ngược đồ hoạ: từ mảng số độ sáng 2D khôi phục vật thể và hình học 3D.
- Bài toán khó vì chiếu 3D xuống 2D làm mất chiều sâu, còn góc nhìn, ánh sáng, che khuất, biến dạng, nền lẫn và khác biệt nội lớp làm pixel biến động mạnh.
- Trước khi chọn mô hình, hãy xác định rõ đầu vào và đầu ra thuộc bài toán nào trong chín nhóm chính.
- Ba thời kỳ từ luật tay, đặc trưng cộng học máy tới học sâu và mô hình nền là hành trình tự động hoá việc học biểu diễn bền vững.

## Đọc thêm

- [Foundations of Computer Vision (Torralba, Isola, Freeman)](https://visionbook.mit.edu)
- [Computer Vision: Algorithms and Applications (Szeliski)](https://szeliski.org/Book)
- [Microsoft COCO: Common Objects in Context (Lin và cộng sự, 2014)](https://arxiv.org/abs/1405.0312)
