---
title: "Đọc paper và đi tiếp"
---
Bạn vừa đi từ một photon rơi vào cảm biến tới mô hình đoán được tương lai của một đoạn video. Trong lúc bạn đọc, đã có thêm vài trăm bài báo mới. Bài cuối này nói về cách tự đi tiếp mà không bị cuốn trôi.

## Đọc một paper trong ba lượt

**Lượt một, năm phút.** Tiêu đề, tóm tắt, hình đầu tiên, bảng kết quả chính, kết luận. Trả lời được: họ giải bài gì, ý chính là gì, hơn cái gì. Phần lớn bài báo dừng ở đây là đủ.

**Lượt hai, một giờ.** Đọc cả bài, bỏ qua chứng minh. Vẽ lại sơ đồ phương pháp ra giấy, ghi shape của từng mũi tên. Chỗ nào không ghi được shape là chỗ chưa hiểu. Gạch dưới từng câu dạng "chúng tôi thấy rằng" và hỏi hình nào, bảng nào chứng minh.

**Lượt ba, một ngày trở lên.** Chỉ dành cho bài bạn định dùng. Thử dựng lại bản nhỏ nhất: một chiều, hai cụm, ảnh `16 x 16`, như cách sách này làm với diffusion và học đối chiếu. Bản nhỏ chạy được thì mới mở code gốc ra so.

Thử với bài ResNet ở bài 18. Lượt một: mạng sâu khó học, cho mỗi khối học phần chênh, thắng ImageNet 2015. Lượt hai: tìm hình cho thấy mạng sâu hơn có lỗi **train** cao hơn; đó là lý lẽ trung tâm của cả bài. Lượt ba: chồng 30 lớp có và không có đường tắt rồi đo gradient, như bạn đã làm.

## Nhìn bảng kết quả bằng con mắt nghi ngờ

- **Cùng điều kiện không?** Cùng dữ liệu tiền huấn luyện, cỡ ảnh, số vòng học? Nhiều cải tiến biến mất khi mốc so sánh cũng được huấn luyện theo công thức mới.
- **Cùng cỡ không?** Hơn 1 điểm nhưng to gấp ba thì chưa chắc là hay hơn.
- **Tự báo cáo hay bên thứ ba đo?** Báo cáo kỹ thuật kèm sản phẩm thì đọc như bản giới thiệu.
- **Hơn bao nhiêu so với dao động?** Hơn 0.2 điểm mà chỉ chạy một seed thì có thể là may.
- **Có bảng bỏ bớt từng phần (ablation) không?** Bỏ đúng ý mới đi mà điểm vẫn gần như cũ thì điểm đến từ chỗ khác.
- **Tập test có bị lộ không?** Mô hình học từ cả web có thể đã thấy đề.
- **Họ có cho xem ảnh sai không?**

## Tái hiện

1. Chạy trọng số có sẵn trên đúng tập test, ra đúng con số trong bài trước đã. Bước này thôi đã lộ ra nhiều chi tiết không ghi trong bài.
2. Chạy trên ảnh của bạn.
3. Huấn luyện lại bản nhỏ nhất.
4. Đổi một thứ, đo, ghi.

Không ra số thì nghi ngờ theo thứ tự: tiền xử lý, cách tính điểm, lịch tốc độ học, rồi mới tới mô hình.

## Bảy dự án, khó dần

1. **Máy quét giấy tờ**: tìm bốn góc, nắn thẳng, tăng tương phản. Không cần học máy (bài 6, 7, 10).
2. **Phân loại đồ trong nhà bạn**: 5 loại, mỗi loại 60 ảnh tự chụp, xương sống đóng băng (bài 20, 34). Báo khoảng tin cậy.
3. **Oẳn tù tì** (bài 49), thêm một cử chỉ của riêng bạn.
4. **Đếm xe qua một vạch**: phát hiện cộng theo dõi (bài 25, 32). Tự đếm tay 10 phút để có đáp án.
5. **Tìm ảnh bằng chữ** trong thư viện ảnh của bạn bằng CLIP hoặc SigLIP (bài 35), chạy hoàn toàn tại máy.
6. **Quét một vật thành 3D**: SfM rồi Gaussian Splatting (bài 13, 43). Giữ lại 10 ảnh để chấm.
7. **Viết diffusion cho ảnh `28 x 28`** từ đầu, có điều kiện theo lớp và guidance (bài 38, 39).

Mỗi dự án chỉ tính là xong khi có: một con số đo trên dữ liệu bạn tự gom, mười ảnh sai kèm lý do, và một trang viết cho người khác đọc.

## Ba hướng đi

| Hướng | Học sâu thêm | Đọc lại trong sách |
|---|---|---|
| Kỹ sư ứng dụng | triển khai, dữ liệu, đo lường | bài 19, 20, 23 tới 26, 45, 46 |
| 3D và robot | đại số tuyến tính, tối ưu, C++ | bài 3, 9 tới 14, 41 tới 44 |
| Nghiên cứu, sinh ảnh | xác suất, PyTorch thật vững | bài 16, 21, 34 tới 40 |

Không cần chọn ngay. Làm ba dự án đầu rồi xem mình thích phần nào nhất.

## Sách và khoá học

- **Foundations of Computer Vision** của Torralba, Isola và Freeman: nền tảng rộng, nối cổ điển với học sâu, đọc được trên web.
- **Computer Vision: Algorithms and Applications** của Szeliski: tra cứu rất tốt, mạnh về hình học và xử lý ảnh.
- **CS231n** của Stanford: học sâu cho thị giác, làm hết bài tập thì tay nghề lên hẳn.
- **CS231A** của Stanford: hình học và 3D.
- Tài liệu **OpenCV** và **PyTorch**: đọc phần hướng dẫn, chạy thử từng ví dụ.

Theo dõi tin mới thì chỉ cần một giờ mỗi tuần: lướt tóm tắt, chọn một bài đọc lượt hai. Thứ gì thật sự quan trọng sẽ còn được nhắc lại sau ba tháng.

## Mười câu tự kiểm

Che phần sau dấu mũi tên và trả lời thành lời trước.

1. Vì sao một ảnh không cho biết khoảng cách? → Mọi điểm trên một tia rơi vào cùng một pixel (bài 3).
2. Vì sao phải làm mờ trước khi thu nhỏ? → Tần số cao hơn giới hạn Nyquist gấp lại thành vân giả (bài 8).
3. RANSAC làm gì mà bình phương tối thiểu không làm được? → Bỏ qua ngoại lai bằng cách thử nhiều tập nhỏ và đếm đồng thuận (bài 10).
4. Đường epipolar tiết kiệm cho ta điều gì? → Chỉ phải tìm điểm khớp trên một đường thay vì cả ảnh (bài 12).
5. Đường tắt của ResNet chữa bệnh gì? → Mạng sâu khó tối ưu, lỗi train cũng cao; nó cho gradient một lối đi thẳng (bài 18).
6. Khi nào accuracy lừa bạn? → Khi các lớp lệch nhau, đoán bừa lớp đông đã cao (bài 23).
7. DETR bỏ được NMS nhờ đâu? → Loss ghép một đối một phạt hộp trùng ngay lúc học (bài 25).
8. Vì sao học không nhãn cần chống sụp đổ? → Cho mọi ảnh cùng một vector thì loss vẫn đẹp mà vô dụng (bài 34).
9. Guidance cao đổi cái gì lấy cái gì? → Đổi đa dạng lấy sự nghe lời (bài 39).
10. Lỗi hay gặp nhất khi đưa mô hình ra chạy? → Tiền xử lý lúc chạy khác lúc học (bài 46).

Câu nào vấp thì quay lại đúng bài đó, chạy lại code và đổi một con số xem chuyện gì xảy ra.

## Dễ nhầm

- Đọc mười bài báo mà không chạy bài nào. Một bài dựng lại được đáng giá hơn.
- Chạy theo mô hình mới mỗi tuần thay vì làm xong một dự án.
- Nghĩ phần cổ điển đã cũ. Lấy mẫu, hình học, RANSAC, IoU vẫn nằm trong hầu hết hệ thống đang chạy.

## Nhớ nhanh

- Ba lượt đọc: năm phút, một giờ, một ngày. Đa số dừng ở lượt đầu.
- Hỏi mọi bảng kết quả: cùng dữ liệu, cùng cỡ, ai đo.
- Dự án xong khi có số đo, ảnh sai và bài viết.
- Quay lại phần gốc thường xuyên; nó đổi rất chậm.

## Đọc thêm

- [Deep Residual Learning, để tập đọc ba lượt](https://arxiv.org/abs/1512.03385)
- [Foundations of Computer Vision](https://visionbook.mit.edu)
- [Computer Vision: Algorithms and Applications](https://szeliski.org/Book)
- [CS231n](https://cs231n.stanford.edu)
