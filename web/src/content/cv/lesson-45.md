---
title: "Dữ liệu: phần quyết định thành bại"
---
Hãy hình dung một nhóm đổi qua năm kiến trúc trong ba tháng, điểm nhích được chút xíu. Rồi có người ngồi xem 200 ảnh sai và phát hiện một phần tư là nhãn sai. Mô hình đã đúng từ lâu, chỉ có đáp án là sai. Không kiến trúc nào chữa được chuyện đó, vì mô hình chỉ giỏi được tới mức dữ liệu cho phép.

## Gom ảnh đúng cảnh sẽ dùng

Hỏi trước: camera nào, gắn cao bao nhiêu, ánh sáng lúc mấy giờ, vật bẩn hay sạch? Rồi gom ảnh **từ đúng chỗ đó**. Một nghìn ảnh từ camera thật thường quý hơn mười nghìn ảnh sản phẩm trên nền trắng lấy từ web.

Lập một bảng các điều kiện và đếm: ngày, đêm, mưa, ngược sáng, bị che, mỗi loại bao nhiêu ảnh. Ô nào trống là chỗ mô hình sẽ hỏng. Và luôn gom ảnh **không có gì**: bộ phát hiện chỉ học ảnh có vật sẽ thấy vật ở khắp nơi.

## Gắn nhãn cho nhất quán

Con chó chỉ lộ cái đuôi có vẽ hộp không? Xe đỗ trong biển quảng cáo có tính là xe không? Nếu hai người gắn nhãn trả lời khác nhau thì mô hình học một thứ mâu thuẫn.

1. Viết **hướng dẫn** ngắn, có ảnh mẫu cho các trường hợp lắt léo.
2. Cho hai ba người gắn cùng 100 ảnh, đo độ đồng thuận, bàn chỗ lệch, sửa hướng dẫn, rồi mới làm hàng loạt.
3. Cài sẵn vài ảnh đã biết đáp án để theo dõi chất lượng.

Độ đồng thuận không đo bằng phần trăm giống nhau. Nếu 95% ảnh là "bình thường" thì hai người bấm bừa vẫn giống nhau rất nhiều. **Cohen kappa** trừ phần trùng do may rủi:

```text
kappa = (po - pe) / (1 - pe)
po: tỉ lệ thật sự giống nhau
pe: tỉ lệ giống nhau nếu hai người bấm ngẫu nhiên
    theo đúng tần suất của mình

1 là giống hoàn toàn, 0 là không hơn may rủi
```

Kappa thấp giữa người với người thường nghĩa là đề bài chưa rõ, không phải người lười. Nó cũng gợi ý mức trần: khó mong mô hình khớp với nhãn hơn mức người khớp với người.

## Rò rỉ dữ liệu

**Rò rỉ** là khi thông tin của tập test lọt vào lúc học. Điểm rất đẹp, ra thực tế thì rớt. Các đường rò hay gặp trong thị giác:

- Hai khung hình cách nhau một giây của cùng video nằm ở hai tập.
- Cùng một bệnh nhân, một con bò, một ngôi nhà có ảnh ở cả hai tập.
- Ảnh trùng hoặc gần trùng tải từ web, chỉ khác cỡ và độ nén.
- Tăng cường trước rồi mới chia.
- Dấu hiệu phụ: ảnh bệnh chụp bằng máy A, ảnh lành bằng máy B.

Chữa bằng **chia theo nhóm**: cả video, cả bệnh nhân, cả địa điểm nằm trọn trong một tập. Tập test nên khác hẳn về thời gian hoặc nơi chụp, vì đó mới là câu hỏi bạn cần trả lời.

Để bắt ảnh gần trùng, dùng **perceptual hash**: rút ảnh thành 64 bit sao cho ảnh giống nhau có bit giống nhau. Bản đơn giản là `dHash`: thu ảnh xám về `9 x 8`, mỗi bit ghi pixel bên trái có tối hơn bên phải không. So hai mã bằng khoảng cách Hamming như ORB ở bài 9.

```python
import cv2
import numpy as np

rng = np.random.default_rng(0)

def dhash(a):
    s = cv2.resize(a, (9, 8),
                   interpolation=cv2.INTER_AREA)
    s = s.astype(int)
    return (s[:, 1:] > s[:, :-1]).ravel()

def canh():
    a = rng.uniform(0, 255, (6, 6)).astype(np.uint8)
    a = cv2.resize(a, (128, 128),
                   interpolation=cv2.INTER_CUBIC)
    for _ in range(4):
        x, y = rng.integers(10, 118, 2)
        cv2.circle(a, (int(x), int(y)), 12,
                   int(rng.integers(0, 255)), -1)
    return a

g = canh()
muc = [cv2.IMWRITE_JPEG_QUALITY, 20]
nen = cv2.imencode(".jpg", g, muc)[1]
nen = cv2.imdecode(nen, 0)
ban = {"nén JPEG mạnh": nen,
       "thu nhỏ một nửa": cv2.resize(g, (64, 64)),
       "sáng thêm 20": cv2.add(g, 20),
       "dịch 3 pixel": np.roll(g, 3, 1),
       "lật ngang": g[:, ::-1]}
h = dhash(g)
for ten, a in ban.items():
    print(f"{ten:16s}: lệch"
          f" {(dhash(a) != h).sum():2d}/64 bit")
k = [(dhash(canh()) != h).sum() for _ in range(300)]
print(f"ảnh khác hẳn: lệch {min(k)} tới {max(k)}")

def kappa(a, b):
    po = (a == b).mean()
    pe = sum((a == c).mean() * (b == c).mean()
             for c in np.unique(np.r_[a, b]))
    return po, (po - pe) / (1 - pe)

hai = [("bấm bừa, 95% là 0",
        (rng.random(2000) < 0.05).astype(int),
        (rng.random(2000) < 0.05).astype(int))]
that = (rng.random(2000) < 0.05).astype(int)
def nguoi(sai):
    return np.where(rng.random(2000) < sai,
                    1 - that, that)
hai.append(("cùng nhìn kỹ", nguoi(.01), nguoi(.01)))
for ten, a, b in hai:
    po, ka = kappa(a, b)
    print(f"{ten}: giống {po:.2f}, kappa {ka:.2f}")
```

```text
nén JPEG mạnh   : lệch  1/64 bit
thu nhỏ một nửa : lệch  1/64 bit
sáng thêm 20    : lệch  2/64 bit
dịch 3 pixel    : lệch  8/64 bit
lật ngang       : lệch 38/64 bit
ảnh khác hẳn: lệch 15 tới 46
bấm bừa, 95% là 0: giống 0.91, kappa 0.00
cùng nhìn kỹ: giống 0.98, kappa 0.83
```

Nén mạnh, thu nhỏ hay đổi sáng gần như không đổi mã. Dịch vài pixel thì lệch thêm một ít, vẫn xa mức của ảnh khác hẳn. Ngưỡng khoảng 10 bit bắt được cả bốn kiểu; lật ngang thì phải băm thêm bản lật rồi so. Phần sau: hai người bấm bừa giống nhau hơn 90% mà kappa bằng 0.

## Lệch miền và thiên lệch

**Lệch miền** (domain shift) là khi dữ liệu lúc dùng khác lúc học: camera mới, mùa đông, bệnh viện khác. Mô hình không báo lỗi, chỉ lặng lẽ kém đi. Cách phát hiện: giữ một tập kiểm riêng cho từng miền, và theo dõi khi chạy (bài 46).

**Thiên lệch** là khi cách gom ảnh đã nghiêng sẵn: chỉ có ảnh ban ngày vì người chụp làm giờ hành chính, chỉ có người trẻ vì gom từ mạng xã hội. Nó không tự lộ ra trong con số trung bình; bài 48 đo nó bằng cách tách nhóm.

## Dữ liệu tổng hợp

Máy đồ hoạ cho ảnh kèm nhãn hoàn hảo, miễn phí, và cả những cảnh nguy hiểm không chụp được. Vấn đề là **khoảng cách từ mô phỏng tới thật** (sim-to-real). Ba cách rút ngắn:

- **Ngẫu nhiên hoá miền**: đổi loạn ánh sáng, vân, camera, để ảnh thật trông chỉ như một biến thể nữa.
- **Làm cho giống thật**: năm 2016, Ashish Shrivastava và cộng sự dùng một mạng kiểu GAN chỉnh ảnh mô phỏng cho giống ảnh thật mà vẫn giữ nguyên nhãn, và cải thiện rõ khi đoán hướng mắt và tư thế tay.
- **Trộn**: học nhiều bằng tổng hợp, tinh chỉnh bằng một ít ảnh thật.

Tập test thì luôn phải là ảnh thật.

## Học chủ động: gắn nhãn ảnh nào trước

Có 100 nghìn ảnh mà chỉ đủ tiền gắn 2 nghìn thì đừng bốc bừa. **Học chủ động** lặp: huấn luyện, chạy trên ảnh chưa nhãn, chọn những ảnh mô hình **phân vân** nhất, gắn nhãn, học lại. Nhớ trộn thêm sự đa dạng, nếu không bạn sẽ gắn nhãn 500 khung gần y hệt nhau, và luôn giữ một phần bốc ngẫu nhiên để còn đo được trung thực.

## Ghi lại và đánh số phiên bản

Khi điểm đổi, bạn phải biết do code hay do dữ liệu. Mỗi lần huấn luyện nên ghi: phiên bản dữ liệu, danh sách file của từng tập, phiên bản code, siêu tham số. **Datasheet** (2018) là một trang mô tả đi kèm tập dữ liệu: vì sao có, gom thế nào, có gì và thiếu gì, nên và không nên dùng vào việc gì. Người đọc nó nhiều nhất thường là chính bạn sáu tháng sau.

## Dễ nhầm

- Chia ngẫu nhiên từng ảnh khi ảnh đến từ video.
- Sửa nhãn ở train mà quên sửa ở test, hoặc sửa test theo ý mô hình.
- Nghĩ thêm ảnh luôn tốt. Thêm 10 nghìn ảnh giống hệt loại đã có thì gần như không đổi gì.

## Nhớ nhanh

- Gom ảnh ở đúng nơi sẽ dùng, đếm theo từng điều kiện, có cả ảnh trống.
- Hướng dẫn gắn nhãn rõ, đo bằng kappa.
- Chia theo nhóm, tìm ảnh gần trùng, test khác thời gian hoặc nơi chụp.
- Xem tận mắt các ảnh sai trước khi đổi mô hình.

## Đọc thêm

- [Datasheets for Datasets](https://arxiv.org/abs/1803.09010)
- [Học từ ảnh mô phỏng (SimGAN)](https://arxiv.org/abs/1612.07828)
