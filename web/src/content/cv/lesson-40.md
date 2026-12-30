---
title: "Cứu ảnh: khử nhiễu, siêu phân giải, vá ảnh"
---
Trong phim, người ta phóng to biển số mờ rồi bấm "làm nét" là đọc được. Ngoài đời, thông tin đã mất thì không quay lại. Máy chỉ có thể đoán, và hiểu lúc nào nó **đo** lúc nào nó **đoán** là điều quan trọng nhất của bài này.

## Ảnh hỏng như thế nào

Hầu hết các kiểu hỏng viết được thành một công thức:

```text
y = k * x + n
x: ảnh sạch    k: phép làm mờ (tích chập)
n: nhiễu       y: ảnh ta có

khử nhiễu       : k không làm gì, chỉ có n
khử mờ          : k là vệt rung tay hoặc lệch nét
siêu phân giải  : mờ rồi bỏ bớt pixel
vá ảnh          : y thiếu hẳn một vùng
```

Biết `x` tính ra `y` thì dễ. Đi ngược là **bài toán ngược**, và nó có rất nhiều đáp án. Phóng to 4 lần thì mỗi pixel phải sinh ra 16 pixel, có vô số cách chọn 16 số mà trung bình ra đúng số cũ. Muốn chọn một, phải có thêm niềm tin về ảnh tự nhiên trông ra sao, gọi là **tiên nghiệm** (prior).

## Cách cổ điển: Wiener

Theo định lý tích chập ở bài 8, làm mờ là nhân từng tần số với `K(f)`. Vậy chia lại cho `K(f)` là xong? Không, vì ở tần số cao `K(f)` gần 0, chia cho nó thì nhiễu bị thổi lên hàng nghìn lần. **Bộ lọc Wiener** chia một cách dè dặt:

```text
X(f) = Y(f) * K(f) / (K(f)^2 + r)
r: tỉ lệ nhiễu so với tín hiệu
K lớn: gần như chia bình thường
K nhỏ hơn nhiều so với r: gần 0, bỏ tần số đó
```

(Với `K` phức thì dùng liên hợp ở tử số.) Ý này đi suốt cả ngành: tần số nào còn tín hiệu thì khôi phục, tần số nào chỉ còn nhiễu thì đừng cố.

## Siêu phân giải: SRCNN và sau đó

**Siêu phân giải** (super-resolution) là dựng ảnh lớn từ ảnh nhỏ. Có một mẹo giúp học sâu rất hợp với bài này: dữ liệu huấn luyện tự có. Lấy ảnh đẹp, tự làm hỏng, bắt mạng dựng lại. **SRCNN** (2014) làm đúng thế cho siêu phân giải với một CNN nhỏ, và cho thấy các bước của cách cổ điển (tách mảnh, ánh xạ, ghép lại) đều là tích chập nên học chung được một lần.

Các mạng sau sâu hơn nhờ đường tắt, và làm việc ở ảnh nhỏ rồi mới phóng to ở cuối cho nhanh. Điểm yếu chung: mạng chỉ giỏi với **đúng kiểu hỏng nó đã học**. Học với ảnh thu nhỏ bằng bicubic sạch sẽ rồi đem dùng cho ảnh chụp đêm bị nén JPEG thì gần như vô dụng. Vì vậy người ta làm hỏng ngẫu nhiên thật đa dạng: mờ, nhiễu, nén, thu nhỏ, trộn nhiều lần.

## Loss quyết định tính cách

Khi có nhiều đáp án hợp lý, loss L2 cho **trung bình** của chúng: an toàn và mờ. L1 cho **trung vị**, thường nét hơn một chút. Đây cũng là chuyện của VAE ở bài 37.

Muốn trông nét, thêm:

- **Loss cảm nhận** (perceptual): so đặc trưng qua một mạng đã học thay vì so pixel.
- **Loss GAN**: một bộ phân biệt phạt ảnh trông không thật.
- Hoặc dùng diffusion, bốc ra **một** đáp án hợp lý thay vì trung bình.

Ảnh nét lên thấy rõ, và chi tiết nét đó là **bịa**. Hợp lý, nhưng không phải thứ đã ở đó.

## Đo: méo và tự nhiên kéo nhau

- **PSNR** `= 10 * log10(MAX^2 / MSE)`: so từng pixel. Cao là gần bản gốc. Thích ảnh mờ.
- **SSIM**: so độ sáng, tương phản và cấu trúc trong từng cửa sổ nhỏ. Gần mắt người hơn chút.
- **LPIPS**: khoảng cách trong đặc trưng của một mạng. Thấp là trông giống.

Có một đánh đổi không tránh được: tới một mức, muốn trông tự nhiên hơn thì sai số so với bản gốc phải tăng. Chọn theo việc: ảnh gia đình thì tự nhiên, ảnh y tế hay đo đạc thì trung thực.

## Cách không bịa: gộp nhiều khung

Chụp nhiều tấm rồi trung bình thì tín hiệu giữ nguyên còn nhiễu ngẫu nhiên triệt tiêu bớt. Độ lệch chuẩn của nhiễu giảm theo căn bậc hai số khung:

```text
4 khung: nhiễu còn 1/2    PSNR tăng khoảng 6 dB
16 khung: nhiễu còn 1/4   PSNR tăng khoảng 12 dB
```

```python
import cv2
import numpy as np

rng = np.random.default_rng(0)
sach = np.full((128, 128), 60.0)
for r, g in [(50, 110), (34, 160), (18, 210)]:
    cv2.circle(sach, (64, 64), r, g, -1)
for i in range(8, 120, 8):
    cv2.line(sach, (i, 100), (i, 124), 200, 1)

def psnr(a):
    return 10 * np.log10(
        255 ** 2 / np.mean((a - sach) ** 2))

def chup(dx=0):
    a = np.roll(sach, dx, 1)
    return a + rng.normal(0, 20, sach.shape)

mot = chup()
print(f"một khung      : {psnr(mot):.1f} dB")
mo = cv2.GaussianBlur(mot, (0, 0), 1.5)
print(f"một khung, Gauss: {psnr(mo):.1f} dB")
for n in (4, 16, 64):
    tb = np.mean([chup() for _ in range(n)], 0)
    print(f"gộp {n:2d} khung   : {psnr(tb):.1f} dB")

lech = rng.integers(-3, 4, 16)
ks = [chup(int(d)) for d in lech]
print("16 khung rung tay, không căn:"
      f" {psnr(np.mean(ks, 0)):.1f} dB")
nen = cv2.GaussianBlur(ks[0], (0, 0), 1)
can = []
for k in ks:
    m = cv2.GaussianBlur(k, (0, 0), 1)
    d = min(range(-6, 7), key=lambda s: np.mean(
        (np.roll(m, s, 1) - nen) ** 2))
    can.append(np.roll(k, d, 1))
tb = np.roll(np.mean(can, 0), -int(lech[0]), 1)
print("16 khung, căn rồi mới gộp:"
      f" {psnr(tb):.1f} dB")
```

```text
một khung      : 22.1 dB
một khung, Gauss: 23.5 dB
gộp  4 khung   : 28.2 dB
gộp 16 khung   : 34.1 dB
gộp 64 khung   : 40.3 dB
16 khung rung tay, không căn: 21.2 dB
16 khung, căn rồi mới gộp: 34.2 dB
```

Mỗi lần gấp bốn số khung, PSNR tăng khoảng 6 dB, đúng lý thuyết. Làm mờ một khung cũng bớt nhiễu nhưng lợi ít, vì nó xoá luôn chi tiết. Khung rung mà gộp thẳng thì tệ hơn cả một khung đơn: ảnh bị nhoè. Căn lại trước khi gộp lấy lại toàn bộ lợi ích.

Đây là cách điện thoại chụp đêm: hàng loạt khung ngắn, căn theo nhau, gộp, bỏ những vùng có vật di chuyển. **HDR** cũng gộp, nhưng các khung có độ phơi sáng khác nhau: khung tối giữ bầu trời, khung sáng giữ bóng râm, rồi nén dải sáng lại cho vừa màn hình. Khung rung nhẹ còn giúp siêu phân giải thật: mỗi khung lấy mẫu cảnh ở vị trí lệch nhau vài phần pixel, nên gộp lại có thông tin mà từng khung không có.

## Vá ảnh

**Vá ảnh** (inpainting) lấp vùng bị xoá. Vết xước mảnh thì lan màu từ mép vào là đủ, `cv2.inpaint` làm được. Mảng lớn thì phải hiểu nội dung, nên dùng diffusion như bài 39. Phần được vá là sáng tác hoàn toàn.

## Đừng dùng ảnh "làm nét" làm bằng chứng

Mô hình được dạy để cho ra thứ **trông hợp lý**. Biển số mờ thành biển số rõ nét, chỉ có điều con số có thể sai, và không có dấu hiệu nào báo cho bạn. Khuôn mặt mờ thành một khuôn mặt nét của người khác, nghiêng về kiểu mặt hay gặp trong dữ liệu học.

Quy tắc: ảnh dùng để quyết định về người khác, chẩn đoán, hay đo đạc thì giữ bản gốc, chỉ dùng các phép giải thích được (gộp khung, chỉnh sáng), và ghi lại mọi bước. Nếu dùng mô hình sinh thì phải dán nhãn rõ.

## Dễ nhầm

- Báo PSNR trên ảnh tự làm hỏng bằng đúng cách đã dùng lúc học, rồi hứa cho ảnh thật.
- Tính PSNR khi hai ảnh lệch nhau một pixel. Điểm tụt mạnh dù mắt thấy như nhau.
- Nghĩ PSNR cao hơn là đẹp hơn.

## Nhớ nhanh

- `y = k * x + n`; đi ngược có nhiều đáp án, phải có tiên nghiệm.
- L2 mờ vì lấy trung bình; GAN và diffusion nét vì chọn một đáp án, và chi tiết là bịa.
- Gộp `N` khung giảm nhiễu theo căn `N`, nhưng phải căn thẳng trước.
- Ảnh đã "làm nét" không phải bằng chứng.

## Đọc thêm

- [SRCNN](https://arxiv.org/abs/1501.00092)
- [Computer Vision: Algorithms and Applications](https://szeliski.org/Book)
- [Foundations of Computer Vision](https://visionbook.mit.edu)
