---
title: "Máy ảnh: từ thế giới 3D xuống ảnh 2D"
---
Nếu đặt một tấm cảm biến trần trước bàn làm việc, bức ảnh thu được chỉ là một mảng sáng mờ đục. Lý do là mỗi điểm trên cảm biến hứng tia sáng từ mọi đồ vật trong phòng gửi tới cùng lúc.

## Mô hình lỗ kim, tiêu cự và góc nhìn

Để tạo thành ảnh, ta chắn trước cảm biến một vách tối chỉ chừa một lỗ rất nhỏ gọi là **mô hình lỗ kim**. Khi đó, từ mỗi điểm trên vật chỉ có một tia sáng thẳng lọt qua lỗ tới đúng một vị trí trên cảm biến. Ngoài đời, cảm biến nằm sau lỗ kim nên ảnh bị lộn ngược; khi tính toán, ta đặt mặt ảnh ảo ra trước lỗ kim một khoảng `f` để bỏ dấu âm mà hình học không đổi.

Đặt gốc toạ độ camera tại lỗ kim, trục `X` sang phải, trục `Y` hướng xuống và trục `Z` hướng thẳng ra trước. Theo tam giác đồng dạng, điểm không gian `(X, Y, Z)` chiếu lên mặt ảnh tại điểm ảnh `(x, y)` theo công thức:

```text
          Vật (X, Y, Z)
              /|
   Ảnh ảo    / |
     /|     /  | Y
(0,0)-+----+---+---> trục Z
    Lỗ kim |   |
     <--f->|<---- Z ---->

x = f * X / Z + cx
y = f * Y / Z + cy
```

Ở đây `f` là **tiêu cự** tính theo pixel, còn `(cx, cy)` là **điểm chính** nơi trục `Z` cắt mặt ảnh, thường nằm gần tâm bức ảnh. Phép chia cho `Z` sinh ra hiệu ứng phối cảnh: vật lùi xa gấp đôi thì kích thước trên ảnh còn một nửa, và hai đường ray song song sẽ chụm lại ở xa khi `Z` lớn dần.

Tiêu cự `f` cùng bề rộng cảm biến `W` quyết định **góc nhìn** ngang, viết tắt là **FOV**. Tách đôi bề rộng cảm biến thành hai tam giác vuông cạnh đối `W / 2` và cạnh kề `f`, với `W` và `f` cùng đơn vị đo, ta có:

```text
FOV = 2 * arctan(W / (2 * f))
```

Tăng `f` làm góc nhìn hẹp lại để phóng to vật ở xa; giảm `f` giúp mở rộng góc nhìn thu trọn căn phòng. Vì góc nhìn phụ thuộc tỉ số `W / f`, cảm biến điện thoại nhỏ chỉ cần tiêu cự vài milimét đã có góc nhìn rộng bằng ống kính vài chục milimét trên máy ảnh lớn.

Đoạn mã sau tính góc nhìn ngang và chiếu tấm bảng rộng `1.0` mét, cao `0.8` mét ở ba khoảng cách tăng gấp đôi:

```python
import numpy as np

f = 600.0
W, H = 640.0, 480.0
cx, cy = W / 2, H / 2

fov = 2 * np.degrees(np.arctan(W / (2 * f)))
print(f"Góc nhìn ngang FOV: {fov:.1f} độ")

def chieu_diem(X, Y, Z):
    return f * X / Z + cx, f * Y / Z + cy

for Z in [2.0, 4.0, 8.0]:
    x1, y1 = chieu_diem(-0.5, -0.4, Z)
    x2, y2 = chieu_diem(0.5, 0.4, Z)
    rong, cao = x2 - x1, y2 - y1
    print(f"Z={Z:.0f}m: {rong:.0f}x{cao:.0f} px")
```

```text
Góc nhìn ngang FOV: 56.1 độ
Z=2m: 300x240 px
Z=4m: 150x120 px
Z=8m: 75x60 px
```

Mỗi lần đẩy tấm bảng ra xa gấp đôi, cả bề rộng lẫn chiều cao trên ảnh đều giảm đi đúng một nửa, làm tổng số pixel phủ lên vật chỉ còn một phần tư. Vì vậy camera góc rộng trên xe tự hành rất dễ bỏ sót biển báo nhỏ ở xa.

## Thấu kính, phơi sáng và nhoè chuyển động

Lỗ kim trần không dùng được ngoài thực tế: lỗ to thì ảnh nhoè, lỗ quá bé thì tối đen và bị nhiễu xạ làm tia sáng tán loe. Máy ảnh thật dùng **thấu kính** để gom cả chùm tia sáng từ điểm lấy nét hội tụ về một điểm trên cảm biến.

Đổi lại, chỉ những vật nằm gần mặt phẳng lấy nét mới hội tụ nhọn; vật quá gần hoặc quá xa bị loe thành vòng tròn nhoè. Vòng lá chắn trong ống kính điều chỉnh đường kính mở `D` gọi là **khẩu độ**, thường ký hiệu `f/N` với `N = f / D`. Mẫu số nhỏ như `f/2` nghĩa là lỗ mở lớn; mẫu số lớn như `f/8` là lỗ khép nhỏ. Khoảng cự ly trước và sau mặt lấy nét mà ảnh vẫn sắc nét gọi là **độ sâu trường ảnh**: mở khẩu lớn thu nhiều sáng nhưng độ sâu trường ảnh mỏng làm mờ hậu cảnh; khép khẩu nhỏ giúp nét sâu từ gần tới xa nhưng lại thiếu sáng.

Độ sáng bức ảnh gọi là **phơi sáng**, do ba thông số phối hợp quyết định:

- **Khẩu độ**: độ rộng cửa đón sáng qua ống kính.
- **Tốc độ màn trập**: thời gian cảm biến mở cửa hứng sáng. Phơi sáng lâu giúp ảnh chụp tối sáng rõ, nhưng nếu vật hoặc tay cầm máy dịch chuyển trong lúc đó, vệt sáng quét qua nhiều pixel gây **nhoè chuyển động**, làm hỏng nặng việc đọc mã vạch hay định vị robot.
- **ISO**: độ khuếch đại điện tử sau khi hứng sáng. Tăng ISO cho phép chụp tốc độ nhanh trong cảnh tối để bắt đứng chuyển động, nhưng vì lượng ánh sáng thật không tăng nên nhiễu cũng bị khuếch đại theo.

## Cảm biến, lưới Bayer và hai nguồn nhiễu

Mặt **cảm biến** gồm hàng triệu đi-ốt quang đổi hạt ánh sáng thành điện tích rồi số hoá. Mỗi ô đi-ốt vốn mù màu vì chỉ đếm năng lượng mà không phân biệt bước sóng. Để thu ảnh màu trên một cảm biến, người ta phủ lớp kính lọc màu xen kẽ theo cụm `2x2` gọi là **lưới Bayer**, thường theo khuôn `RGGB`:

```text
R  G  R  G
G  B  G  B
```

Mỗi cụm bốn ô có hai ô lục, một ô đỏ và một ô lam do mắt người nhạy chi tiết sáng tối ở màu lục nhất. Vì mỗi vị trí chỉ đo đúng một màu, chip xử lý phải chạy bước **demosaic** để nội suy hai màu thiếu từ các ô láng giềng trước khi xuất ảnh ba kênh. Trên hoa văn sọc mảnh, phép nội suy này đôi khi đoán sai và để lại viền màu giả.

Ảnh thật luôn vướng hai nguồn nhiễu vật lý. **Nhiễu photon** đến từ việc hạt ánh sáng bay tới ngẫu nhiên theo phân phối Poisson: trung bình hứng `N` hạt thì độ lệch chuẩn là `sqrt(N)`, nên tỉ số tín hiệu trên nhiễu bằng `sqrt(N)` và chỉ sạch hơn khi thu thêm ánh sáng thật. **Nhiễu đọc** là nhiễu nhiệt và mạch điện cộng vào lúc đọc tín hiệu, lộ rõ nhất ở vùng tối nơi số hạt sáng rất ít.

## Rolling shutter và méo ống kính

Đa số cảm biến điện thoại và webcam không chụp mọi điểm cùng một lúc mà quét lần lượt từng hàng từ trên xuống dưới theo cơ chế **rolling shutter**. Khi lia máy nhanh hoặc chụp cánh quạt đang quay, hàng dưới ghi hình muộn hơn hàng trên khiến cột điện thẳng bị nghiêng chéo còn cánh quạt uốn cong. Với dây chuyền nhà máy hay drone bay nhanh, kỹ sư phải dùng cảm biến màn trập toàn cục để chụp đồng thời mọi hàng.

Ngoài ra, thấu kính thật thường bẻ các tia rìa mạnh hoặc yếu hơn tia tâm gây **méo ống kính**, làm đường thẳng ngoài đời phình cong như thùng rượu trên ống góc rộng hoặc thắt lõm vào trong. Muốn đo hình học chuẩn xác từ ảnh, ta phải hiệu chỉnh để khử độ méo này như sẽ học ở bài 11.

## Dễ nhầm

- **Tưởng tăng ISO giúp thu thêm ánh sáng**: ISO chỉ khuếch đại tín hiệu điện có sẵn nên luôn kéo nhiễu tăng cùng độ sáng.
- **Tưởng khẩu `f/1.8` nhỏ hơn `f/8`**: đây là phép chia tiêu cự cho mẫu số, nên `f/1.8` mở rộng hơn và thu nhiều sáng hơn `f/8`.
- **Nghĩ mỗi pixel cảm biến đo đủ cả ba màu**: hai phần ba dữ liệu màu trên cảm biến thông thường được nội suy nhờ bước demosaic từ lưới Bayer.
- **Áp thẳng công thức lỗ kim cho ống kính góc rộng**: chưa khử méo ống kính thì các phép đo toạ độ ở vùng rìa ảnh sẽ lệch đáng kể.

## Nhớ nhanh

- Công thức lỗ kim `x = f * X / Z + cx` chia cho độ sâu `Z`, khiến vật xa gấp đôi co lại còn một nửa trên ảnh.
- Góc nhìn `FOV = 2 * arctan(W / (2 * f))` phụ thuộc tỉ số bề rộng cảm biến trên tiêu cự.
- Phơi sáng đánh đổi giữa khẩu độ quyết định độ sâu trường ảnh, tốc độ màn trập quyết định nhoè chuyển động và ISO quyết định độ nhiễu.
- Cảm biến thật tạo màu qua lưới Bayer và demosaic, chịu nhiễu photon, nhiễu đọc, lệch thời gian rolling shutter và méo ống kính.

## Đọc thêm

- [Foundations of Computer Vision (Torralba, Isola, Freeman)](https://visionbook.mit.edu)
- [Computer Vision: Algorithms and Applications (Szeliski)](https://szeliski.org/Book)
- [CS231A: Computer Vision, From 3D Perception to 3D Reconstruction and beyond (Stanford)](https://web.stanford.edu/class/cs231a)
