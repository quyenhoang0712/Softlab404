---
title: "Dựng cảnh từ nhiều ảnh: SfM và SLAM"
---
Bạn cầm điện thoại đi một vòng quanh pho tượng và chụp hai mươi tấm ảnh, hoặc một robot hút bụi lăn bánh qua phòng khách với chiếc camera gắn trước mũi. Từ những khung hình 2D phẳng đó, máy tính phải giải đồng thời hai ẩn số: cảnh vật có hình khối 3D ra sao và chiếc camera đã đứng ở đâu khi chụp từng tấm.

## Tam giác hoá và mơ hồ tỉ lệ

Ở bài 12, hai camera đặt song song và cách nhau khoảng `B` cho phép tính độ sâu bằng `Z = f * B / d`. Khi một camera tự do di chuyển tới hai tư thế bất kỳ `[R1 | t1]` và `[R2 | t2]`, hai mặt phẳng ảnh không còn song song nữa, nhưng nguyên lý giao tia vẫn giữ nguyên.

Nếu một điểm 3D `X` xuất hiện tại pixel `(u1, v1)` trên ảnh thứ nhất và `(u2, v2)` trên ảnh thứ hai, ta nối tâm quang học của mỗi camera qua pixel tương ứng để được hai tia nhìn trong không gian. Phép tìm điểm 3D từ giao của các tia nhìn này gọi là **tam giác hoá** (triangulation). Ngoài đời, nhiễu vị trí pixel làm hai tia lệch nhau đôi chút trong không gian 3D và không cắt nhau khít. Ta tìm điểm `X` nằm gần hai tia nhất bằng đại số tuyến tính hoặc cực tiểu hoá sai số chiếu lại.

Với ma trận chiếu `P = K [R | t]` cỡ `3 x 4` từ bài 11 và điểm thuần nhất `X_h = [X, Y, Z, 1]^T`, phương trình chiếu viết gọn là `s * [u, v, 1]^T = P * X_h`. Gọi `p1, p2, p3` là ba hàng của `P`, việc khử hệ số tỉ lệ `s = p3 . X_h` cho hai phương trình tuyến tính từ mỗi góc nhìn:

```text
u * (p3 . X_h) - (p1 . X_h) = 0
v * (p3 . X_h) - (p2 . X_h) = 0
```

Gộp hai góc nhìn ta được hệ bốn phương trình tuyến tính theo `X_h`, giải trực tiếp bằng phân rã SVD giống biến đổi DLT ở bài 10. Đó chính là việc hàm `cv2.triangulatePoints` thực hiện.

Tam giác hoá có hai giới hạn hình học rất rõ. Thứ nhất, nếu hai vị trí chụp quá gần nhau so với khoảng cách tới vật, góc kẹp giữa hai tia (góc thị sai) quá hẹp; chỉ lệch nửa pixel cũng làm giao điểm trượt dài hàng mét theo chiều sâu, còn nếu camera chỉ xoay tại chỗ (`t = 0`) thì hai tia trùng gốc nên không thể tính được độ sâu. Thứ hai là **mơ hồ tỉ lệ** (scale ambiguity) khi chỉ dùng một camera. Giả sử điểm thật nằm ở `(0, 0, 4)` và camera dịch sang ngang `t = (-1, 0, 0)`, tỉ số chiếu trên ảnh thứ hai là `-1 / 4 = -0.25`. Nếu bạn phóng to toàn bộ căn phòng gấp đôi lên `(0, 0, 8)` đồng thời cho camera bước dài gấp đôi `t = (-2, 0, 0)`, tỉ số chiếu vẫn là `-2 / 8 = -0.25`. Mọi pixel trên cả hai ảnh giữ nguyên không đổi. Một camera đơn lẻ chỉ dựng được hình dáng đúng tỉ lệ tương đối, chứ không tự biết căn phòng rộng bốn mét hay bốn mươi mét nếu thiếu một thước đo ngoài như khoảng cách camera kép, chiều dài vật mẫu hoặc cảm biến gia tốc.

```python
import numpy as np
import cv2

np.random.seed(42)
K = np.array([[500., 0., 320.],
              [0., 500., 240.],
              [0., 0., 1.]])
X_true = np.array([
    [-0.8, -0.4, 4.0], [0.7, -0.3, 4.5],
    [0.0,  0.6, 3.8], [-0.5, 0.5, 5.0],
    [0.9,  0.4, 4.2], [0.2, -0.6, 3.5],
])

R1, t1 = np.eye(3), np.zeros((3, 1))
R2, _ = cv2.Rodrigues(
    np.array([0.0, -0.15, 0.0])
)
t2 = np.array([[0.8], [0.0], [0.1]])

def project(X, R, t):
    uv = (K @ (R @ X.T + t)).T
    return uv[:, :2] / uv[:, 2:3]

def triangulate(Pa, Pb, ua, ub):
    Xh = cv2.triangulatePoints(
        Pa, Pb, ua.T.copy(), ub.T.copy()
    )
    return (Xh[:3] / Xh[3:4]).T

uv1 = project(X_true, R1, t1)
uv2 = project(X_true, R2, t2)
P1 = K @ np.hstack([R1, t1])
P2 = K @ np.hstack([R2, t2])

X0 = triangulate(P1, P2, uv1, uv2)
e0 = np.linalg.norm(X0 - X_true, axis=1).mean()
print(f"Không nhiễu     : {e0:.6f} m")

n1 = uv1 + np.random.normal(0, 0.5, uv1.shape)
n2 = uv2 + np.random.normal(0, 0.5, uv2.shape)
Xw = triangulate(P1, P2, n1, n2)
ew = np.linalg.norm(Xw - X_true, axis=1).mean()

t2s = t2 * 0.1
P2s = K @ np.hstack([R2, t2s])
ns2 = project(X_true, R2, t2s) + (n2 - uv2)
Xn = triangulate(P1, P2s, n1, ns2)
en = np.linalg.norm(Xn - X_true, axis=1).mean()
print(f"0.5px đáy rộng  : {ew:.4f} m")
print(f"0.5px đáy hẹp   : {en:.4f} m")

len_t2 = np.linalg.norm(t2)
P2u = K @ np.hstack([R2, t2 / len_t2])
Xu = triangulate(P1, P2u, uv1, uv2)
sc = (np.linalg.norm(X_true, axis=1)
      / np.linalg.norm(Xu, axis=1)).mean()
print(f"Độ dài ||t2||   : {len_t2:.4f}")
print(f"Tỉ lệ cảnh 3D   : {sc:.4f}")
```

```text
Không nhiễu     : 0.000000 m
0.5px đáy rộng  : 0.0365 m
0.5px đáy hẹp   : 0.3820 m
Độ dài ||t2||   : 0.8062
Tỉ lệ cảnh 3D   : 0.8062
```

Khi toạ độ pixel hoàn hảo, tam giác hoá khôi phục đúng điểm 3D với sai số xấp xỉ không. Cùng mức nhiễu nửa pixel, khi rút ngắn bước dịch của camera xuống mười lần (đáy hẹp), sai số vị trí 3D phình to gấp khoảng mười lần vì hai tia cắt nhau dưới góc quá nhọn. Ở phần cuối, khi chỉ truyền vector dịch chuyển đơn vị giống như nghiệm lấy từ ma trận bản chất `E`, toàn bộ đám mây điểm thu nhỏ đúng bằng hệ số `||t2||`.

## SfM: dựng cảnh từng bước và MVS

Khi có hàng chục hay hàng trăm tấm ảnh chụp lộn xộn quanh một công trình, quy trình dựng lại cả tư thế camera lẫn đám mây điểm 3D gọi là **SfM** (Structure from Motion, dựng cấu trúc từ chuyển động). Dạng SfM tăng dần phổ biến đi qua năm bước nối tiếp:

```text
Ảnh rời -> [1. Đặc trưng] -> [2. Khớp, RANSAC]
                                     |
                                     v
[5. Bó tia] <- [4. PnP] <- [3. Dựng 2 ảnh đầu]
```

Ở bước 1 và 2, hệ thống tìm điểm đặc trưng như SIFT trên từng ảnh rồi so khớp giữa các cặp ảnh, dùng RANSAC với ma trận bản chất `E` hoặc ma trận cơ bản `F` để loại cặp khớp sai. Ở bước 3, nó chọn một cặp ảnh đầu tiên có nhiều điểm khớp và đủ góc thị sai, khôi phục tư thế tương đối `[R | t]` rồi tam giác hoá để tạo đám mây điểm 3D ban đầu. Sang bước 4, mỗi tấm ảnh mới nhìn thấy một số điểm 3D đã có sẵn sẽ giải bài toán PnP từ bài 11 để tìm tư thế của chính nó, sau đó tam giác hoá để đẻ thêm các điểm 3D mới.

Nếu cứ ghép nối từng ảnh như vậy, sai số nhỏ của những ảnh đầu sẽ dồn sang ảnh sau làm công trình bị cong vênh. Bước 5 khắc phục bằng **chỉnh bó tia** (**bundle adjustment**): tối ưu đồng thời mọi tư thế camera `(R_i, t_i)`, thông số nội `K_i` và mọi toạ độ 3D `X_j` nhằm cực tiểu hoá tổng bình phương sai số chiếu lại trên toàn bộ các điểm nhìn thấy:

```text
min  sum_{i, j}
     || x_{ij} - pi(K_i, R_i, t_i, X_j) ||^2
```

Tên gọi "bó tia" xuất phát từ hình ảnh mỗi tâm camera phát ra một bó tia sáng hướng tới các điểm 3D; thuật toán chỉnh đồng loạt cả vị trí điểm lẫn góc đặt camera sao cho mọi tia chiếu xuống mặt ảnh gần điểm đo thực tế nhất.

Đầu ra của SfM chỉ là đám mây điểm thưa ở các góc, cạnh rõ nét, còn mặt tường phẳng hay bề mặt tượng mịn gần như trống rỗng. Để có mô hình đặc kín, ta chuyển tư thế camera đã giải xong sang bước **MVS** (Multi-View Stereo, dựng dày đa góc nhìn). Với mỗi pixel trên ảnh tham chiếu, MVS trượt thử nhiều mức độ sâu dọc theo tia nhìn, chiếu điểm thử sang các ảnh lân cận để đo độ giống màu sắc hoặc đặc trưng của mảnh ảnh xung quanh, từ đó tạo bản đồ độ sâu dày cho từng góc chụp rồi gộp thành bề mặt 3D hoàn chỉnh.

## SLAM: vừa đi vừa vẽ bản đồ

SfM nhận toàn bộ ảnh một lượt và có thể chạy mất hàng giờ trên máy chủ. Ngược lại, xe tự hành, drone hay kính thực tế tăng cường phải biết vị trí của mình ngay lập tức trên từng khung hình video trực tiếp. Bài toán định vị và lập bản đồ đồng thời đó gọi là **SLAM** (Simultaneous Localization and Mapping).

Một hệ SLAM thị giác điển hình tách công việc thành các phần chạy song song để vừa kịp thời gian thực vừa giữ độ chính xác:

- **Theo dõi** (tracking): chạy trên từng khung hình mới, khớp nhanh đặc trưng với bản đồ cục bộ để ước lượng tức thời tư thế camera hiện tại.
- **Lập bản đồ cục bộ** (mapping): chỉ giữ lại các **khung hình chính** (keyframe) khi camera đã dịch chuyển đủ xa, tam giác hoá điểm mới và chạy chỉnh bó tia cục bộ trên một nhóm khung hình gần nhau.
- **Đóng vòng** (loop closure): khử sai số tích luỹ khi thiết bị quay lại nơi từng đi qua.

Vì sao phải đóng vòng? Dù bước theo dõi chính xác tới đâu, mỗi khung hình vẫn lệch vài phần nghìn mét hoặc vài phần mười độ. Đi dọc một hành lang khép kín dài trăm mét, sai số cộng dồn làm quỹ đạo ước lượng bị **trôi** (drift): điểm cuối trên bản đồ lệch hẳn khỏi điểm xuất phát thật, thậm chí ở hệ một camera thì tỉ lệ bản đồ cũng to nhỏ dần theo quãng đường. Khi bộ nhận diện địa điểm phát hiện khung hình hiện tại trùng cảnh với một khung hình chính trong quá khứ, SLAM lập tức kiểm tra hình học giữa hai thời điểm, kéo khít hai đầu quỹ đạo lại và phân bổ phần sai lệch đều dọc theo đồ thị tư thế để nắn thẳng toàn bộ bản đồ.

## Cảm biến quán tính và ORB-SLAM3

Camera đơn thuần rất dễ mất dấu khi người cầm quay nhanh làm ảnh nhoè, đi ngang bức tường trắng trơn, hoặc bước vào góc tối. Ghép thêm cảm biến quán tính **IMU** gồm con quay hồi chuyển và gia tốc kế tạo thành hệ **thị giác - quán tính** (visual-inertial). Hai cảm biến này bù trừ đúng chỗ yếu của nhau: IMU đo hàng trăm lần mỗi giây nên bắt kịp các cú lắc gấp, không phụ thuộc ánh sáng và đo gia tốc theo đơn vị mét trên giây bình phương nên chốt được tỉ lệ mét thật cùng hướng trọng lực; đổi lại IMU tự tích phân hai lần nên trôi rất nhanh chỉ sau vài giây, cần camera ghim lại để ước lượng và khử độ lệch nội tại của cảm biến.

Một hệ thống mã nguồn mở tiêu biểu gom trọn các chế độ trên là **ORB-SLAM3** của Carlos Campos và cộng sự năm 2020, hỗ trợ camera đơn, camera kép và RGB-D với cả mô hình ống kính lỗ kim lẫn mắt cá. Hệ thống này tích hợp chặt camera với IMU bằng ước lượng hậu nghiệm cực đại ngay từ bước khởi tạo IMU, đạt độ chính xác cao hơn từ 2 tới 5 lần so với các phương pháp trước đó: cấu hình camera kép kèm IMU đạt sai số trung bình 3.6 cm trên tập dữ liệu bay EuRoC và 9 mm khi cầm tay di chuyển nhanh trong phòng trên tập TUM-VI. Điểm đáng chú ý thứ hai của ORB-SLAM3 là hệ thống đa bản đồ: khi mất dấu thị giác lâu, nó mở ngay một bản đồ con mới để tiếp tục chạy thay vì dừng hẳn, rồi tự gộp liền mạch vào bản đồ cũ ngay khi nhận ra vùng cảnh từng đi qua, đồng thời tái sử dụng các khung hình chính nhìn chung cảnh từ phiên trước trong chỉnh bó tia.

## Một mạng đoán hết: DUSt3R và VGGT

Chuỗi xử lý cổ điển từ tìm đặc trưng, RANSAC, PnP tới chỉnh bó tia và MVS gồm nhiều mắt xích rời nhau. Chỉ cần chưa hiệu chỉnh ma trận nội `K`, ít góc chồng lấp, hoặc bề mặt thiếu kết cấu ở một khâu là cả chuỗi phía sau dễ thất bại.

Tới cuối 2026, một hướng tiếp cận mới dùng mạng Transformer truyền thẳng để đoán hình học 3D trực tiếp từ ảnh thô mà không cần biết trước thông số hiệu chỉnh hay tư thế camera. Năm 2023, Shuzhe Wang và cộng sự giới thiệu **DUSt3R**: nhận vào một cặp ảnh bất kỳ, mạng hồi quy thẳng hai **bản đồ điểm** (pointmap), tức gán cho mỗi pixel toạ độ `(X, Y, Z)` đặt chung trong hệ quy chiếu của ảnh thứ nhất. Từ bản đồ điểm dày này, ta suy ngược ra được cặp điểm khớp, độ sâu, thông số camera cùng tư thế tương đối và tuyệt đối; khi có nhiều ảnh hơn, một bước căn chỉnh toàn cục sẽ ghép các cặp về chung hệ toạ độ.

Năm 2025, Jianyuan Wang và cộng sự đưa hướng này đi xa hơn với **VGGT** (Visual Geometry Grounded Transformer). Thay vì phải xử lý từng cặp rồi căn chỉnh hậu kỳ, một mạng truyền thẳng duy nhất nhận trực tiếp từ một, vài cho tới hàng trăm góc nhìn và xuất ra đồng thời thông số camera, bản đồ điểm, bản đồ độ sâu cùng đường theo dõi điểm 3D trong chưa tới một giây, vượt qua nhiều phương pháp phải chạy tối ưu hình học hậu xử lý. Dù vậy, hai hướng không xoá bỏ nhau: mạng truyền thẳng rất lợi khi ảnh thu thập tự do chưa hiệu chỉnh hoặc ít góc nhìn, còn chỉnh bó tia và SLAM thị giác - quán tính vẫn cần thiết khi robot chạy dài hạn trên thiết bị biên và đòi hỏi ràng buộc vật lý chặt chẽ.

## Dễ nhầm

- Tưởng chụp nhiều ảnh từ cùng một chỗ đứng bằng cách xoay camera quanh tâm sẽ tam giác hoá được 3D: không có bước dịch chuyển `t` thì không có thị sai để đo độ sâu, chỉ ghép được ảnh toàn cảnh như bài 10.
- Nhầm rằng một camera di chuyển tự đo được kích thước thật bằng mét: nếu không có IMU, camera kép hoặc vật chuẩn biết trước kích thước, cảnh dựng từ một camera luôn vướng một hệ số tỉ lệ tự do.
- Đánh đồng SfM với MVS: SfM giải tư thế camera và đám mây điểm thưa để định khung hình học, còn MVS mới dùng tư thế đó để tính độ sâu dày từng pixel.
- Nghĩ chỉnh bó tia hay theo dõi tốt là không còn trôi: trên quãng đường mở không quay lại chỗ cũ để đóng vòng, sai số vị trí của SLAM vẫn tích luỹ dần theo khoảng cách đi được.

## Nhớ nhanh

- Tam giác hoá tìm điểm 3D từ giao các tia nhìn; góc thị sai càng hẹp thì nhiễu pixel càng phóng đại sai số chiều sâu.
- SfM đi theo chuỗi: đặc trưng, khớp lọc RANSAC, tư thế, tam giác hoá rồi chỉnh bó tia toàn cục trên tập ảnh có sẵn.
- SLAM chạy trực tuyến bằng cách tách luồng theo dõi nhanh khỏi luồng lập bản đồ theo khung hình chính và dùng đóng vòng để xoá trôi tích luỹ.
- Ghép thêm IMU giúp hệ thống sống sót qua đoạn nhoè tối và chốt được tỉ lệ mét thật cùng hướng trọng lực.
- Các mô hình như DUSt3R và VGGT cho phép suy thẳng bản đồ điểm 3D và thông số camera từ tập ảnh chưa hiệu chỉnh bằng một mạng học sâu.

## Đọc thêm

- [ORB-SLAM3 (Campos và cộng sự, 2020)](https://arxiv.org/abs/2007.11898)
- [DUSt3R (Shuzhe Wang và cộng sự, 2023)](https://arxiv.org/abs/2312.14132)
- [VGGT (Jianyuan Wang và cộng sự, 2025)](https://arxiv.org/abs/2503.11651)
- [Computer Vision: Algorithms and Applications (Szeliski)](https://szeliski.org/Book)
