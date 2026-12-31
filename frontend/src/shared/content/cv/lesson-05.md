---
title: "Lọc ảnh: làm mờ, khử nhiễu, làm nét"
---
Ảnh chụp ban đêm hay lấm tấm hạt sáng tối, còn ảnh chụp qua kính lại nhòe ở rìa vật thể. Cả việc xóa nhiễu lẫn làm rõ biên vật đều dùng chung một thao tác: trượt một bảng số nhỏ qua từng pixel, nhân rồi cộng lại.

## Nhân trượt, tương quan và tích chập

Một pixel đứng riêng lẻ không cho biết nó là hạt nhiễu hay một điểm trên bức tường phẳng. Muốn biết, máy phải nhìn sang các pixel láng giềng xung quanh.

Phép lọc tuyến tính dùng một bảng số nhỏ kích thước lẻ như `3x3` hay `5x5`, gọi là **nhân lọc** hay `kernel`. Tại mỗi vị trí `y, x`, bạn đặt tâm nhân lọc trùng lên pixel đó, nhân từng ô của nhân lọc với pixel nằm ngay bên dưới rồi cộng tất cả lại thành giá trị mới.

```text
Vùng ảnh 3x3     Nhân lọc H       Nhân rồi cộng
[10  20  30]     [0   0   0]      0 +  0 + 0
[40  50  60]  x  [0   1   0]  =   0 + 50 + 0 = 50
[70  80  90]     [0   0   0]      0 +  0 + 0
```

Nhân lọc trên có số `1` ở tâm và `0` xung quanh nên giữ nguyên ảnh gốc. Nếu dời số `1` sang phải một ô, mỗi điểm mới chép giá trị của pixel bên phải nó, khiến toàn bộ ảnh dịch sang trái một pixel.

Đặt nguyên nhân lọc lên ảnh rồi trượt đi gọi là **tương quan chéo**. Còn **tích chập** có thêm một bước trước khi trượt: lật ngược nhân lọc cả chiều dọc lẫn chiều ngang, tức xoay 180 độ. Với chỉ số `u, v` tính từ tâm nhân lọc, hai công thức chỉ khác nhau ở dấu cộng và trừ:

```text
Tương quan chéo:
  G[y, x] = sum_{u,v} H[u, v] * I[y + u, x + v]
Tích chập:
  G[y, x] = sum_{u,v} H[u, v] * I[y - u, x - v]
```

Nhờ bước lật, tích chập có tính kết hợp: lọc ảnh `I` bằng `H1` rồi `H2` cho kết quả giống hệt gộp sẵn `H = H1 * H2` rồi lọc một lần. Tương quan chéo không có tính chất này khi nhân lọc bất đối xứng. Dù vậy, cả `cv2.filter2D` của OpenCV lẫn `torch.nn.Conv2d` của PyTorch đều tính tương quan chéo chứ không lật nhân lọc. Bộ lọc làm mờ đối xứng tâm nên lật hay không đều như nhau; còn mạng nơ-ron tự học trọng số từ dữ liệu nên học bản nào cũng tương đương.

Khi tâm nhân lọc đặt ở mép ảnh, một phần nhân lọc thò ra ngoài. Nếu bỏ qua viền, ảnh sau nhân lọc `KxK` bị hụt `K - 1` pixel mỗi chiều. Muốn giữ nguyên kích thước, ta dùng **đệm viền** hay `padding` để nối thêm dải pixel quanh mép. Đệm toàn số `0` làm viền ảnh tối đi khi làm mờ; kéo dài pixel sát mép hoặc đối xứng gương qua mép tự nhiên hơn, và đối xứng gương là mặc định của OpenCV.

## Lọc hộp, lọc Gauss và bộ lọc tách được

Cách làm mờ đơn giản nhất là **lọc hộp**, nơi mọi ô trong nhân lọc `KxK` đều bằng `1 / K^2`. Tổng nhân lọc bằng `1` giữ độ sáng trung bình không đổi. Nhưng vì coi pixel ở rìa ngang với pixel ngay tâm và cắt đột ngột ở cạnh vuông, lọc hộp dễ để lại vệt nhòe vuông vức.

**Lọc Gauss** khắc phục bằng cách đặt trọng số cao nhất ở tâm rồi giảm êm ra xa theo hình chuông hai chiều:

```text
G(u, v) = C * exp(-(u^2 + v^2) / (2 * sigma^2))
```

Hệ số `C` chuẩn hóa để tổng mọi ô bằng `1`. Tham số `sigma` quyết định độ mở vùng hòa trộn: `sigma` càng lớn ảnh càng mờ. Ngoài khoảng `3 * sigma`, hàm mũ sát `0` nên cỡ nhân lọc thường lấy số lẻ gần `6 * sigma + 1`.

Nhờ `exp(a + b) = exp(a) * exp(b)`, nhân lọc Gauss `KxK` tách được thành tích một cột `Kx1` với một hàng `1xK`, gọi là **bộ lọc tách được**. Lọc hộp cũng tách được như vậy. Thay vì trượt mảng `KxK` tốn `K^2` phép tính mỗi pixel, ta lọc ngang bằng `1xK` rồi lọc dọc bằng `Kx1`, chỉ tốn `2 * K` phép. Với cỡ `9x9`, số phép tính giảm từ `81` xuống `18` mỗi pixel, nhanh hơn bốn lần rưỡi mà kết quả không đổi.

```python
import cv2
import numpy as np

patch = np.arange(1, 10, dtype=np.float32)
patch = patch.reshape(3, 3)
h_asym = np.array(
    [[1, 2, 3], [0, 0, 0], [-1, -2, -3]],
    dtype=np.float32,
)

corr = cv2.filter2D(patch, -1, h_asym)[1, 1]
h_flip = cv2.flip(h_asym, -1)
conv = cv2.filter2D(patch, -1, h_flip)[1, 1]
print(f"Tương quan tại tâm: {corr:.1f}")
print(f"Tích chập tại tâm:  {conv:.1f}")

rng = np.random.default_rng(0)
img0 = rng.random((64, 64))
g1d = cv2.getGaussianKernel(9, 1.5)
g2d = g1d @ g1d.T
out_2d = cv2.filter2D(img0, -1, g2d)
out_sep = cv2.sepFilter2D(img0, -1, g1d, g1d)
err = np.max(np.abs(out_2d - out_sep))
print(f"Lệch tối đa 2D vs tách 1D: {err:.2e}")
```

```text
Tương quan tại tâm: -36.0
Tích chập tại tâm:  36.0
Lệch tối đa 2D vs tách 1D: 6.11e-16
```

Kết quả cho thấy với nhân lọc bất đối xứng, `cv2.filter2D` ngược dấu với tích chập đã lật nhân lọc, còn sai lệch giữa lọc Gauss hai chiều và hai lượt lọc một chiều chỉ ở mức làm tròn dấu phẩy động.

## Khử nhiễu muối tiêu và giữ cạnh sắc

Lọc Gauss hợp với nhiễu hạt mịn khi mỗi pixel lệch nhẹ quanh giá trị thật. Nhưng với **nhiễu muối tiêu**, vài pixel hỏng vọt lên trắng `255` hoặc sập xuống đen `0`. Lấy trung bình không xóa được điểm `255` mà kéo cả vùng quanh nó sáng lây thành đốm mờ.

Cách trị đúng là **lọc trung vị**: gom `K^2` pixel trong cửa sổ, sắp xếp tăng dần rồi chọn con số đứng giữa. Trong ô `3x3` có tám điểm mức `50` và một hạt `255`, hạt `255` dạt ra cuối dãy nên số đứng giữa vẫn là `50`. Hạt nhiễu biến mất mà biên sắc không nhòe. Đổi lại, lọc trung vị không tách một chiều được, chậm hơn lọc Gauss và hỏng nếu nhiễu chiếm quá nửa cửa sổ.

Để khử nhiễu hạt mịn mà vẫn giữ cạnh sắc, ta dùng **lọc song phương**. Bộ lọc nhân hai chuông Gauss theo khoảng cách không gian `sigma_s` và độ chênh sáng `sigma_r`, rồi chia tổng trọng số tại từng cửa sổ để chuẩn hóa:

```text
w(p, q) = G_s(||p - q||) * G_r(|I[p] - I[q]|)
```

Điểm `q` chỉ góp phần lớn khi vừa đứng gần tâm `p` vừa gần độ sáng với `I[p]`. Vắt qua biên vật thể, độ chênh sáng lớn dìm trọng số về gần `0` nên hai phía biên không trộn lẫn nhau. Tuy nhiên trọng số đổi theo từng vị trí nên bộ lọc không tách được, chạy chậm và không xóa nổi muối tiêu vì tưởng hạt nhiễu là biên sắc.

| Bộ lọc | Hợp nhất khi | Điểm yếu chính |
| --- | --- | --- |
| Lọc Gauss | Nhiễu hạt mịn, cần nhanh | Làm nhòe biên vật |
| Lọc trung vị | Nhiễu muối tiêu rời rạc | Không tách 1D, bệt vân |
| Lọc song phương | Khử nhiễu mịn, giữ biên | Chậm, giữ nhầm muối tiêu |

Ta đo hiệu quả trên ảnh nhiễu muối tiêu bằng sai số `MAE` và tỷ số **PSNR** tính theo `10 * log10(255^2 / MSE)`. `MAE` càng nhỏ và `PSNR` càng cao thì ảnh càng sát bản gốc.

```python
clean = np.full((128, 128), 50, dtype=np.uint8)
clean[25:100, 20:75] = 200
cv2.circle(clean, (98, 64), 22, 140, -1)

noisy = clean.copy()
u = rng.random(clean.shape)
noisy[u < 0.05] = 0
noisy[u > 0.95] = 255


def psnr(a, b):
    mse = np.mean((a.astype(float) - b) ** 2)
    return 10 * np.log10(255**2 / (mse + 1e-12))


out_box = cv2.blur(noisy, (5, 5))
out_gau = cv2.GaussianBlur(noisy, (5, 5), 1.2)
out_med = cv2.medianBlur(noisy, 5)

for tag, im in [
    ("Nhiễu   ", noisy),
    ("Lọc hộp ", out_box),
    ("Gauss   ", out_gau),
    ("Trung vị", out_med),
]:
    d = np.abs(clean.astype(float) - im)
    m, p = d.mean(), psnr(clean, im)
    print(f"{tag} MAE={m:5.2f} PSNR={p:5.2f} dB")
```

```text
Nhiễu    MAE=12.47 PSNR=14.92 dB
Lọc hộp  MAE=11.80 PSNR=23.01 dB
Gauss    MAE=11.25 PSNR=23.35 dB
Trung vị MAE= 0.50 PSNR=30.39 dB
```

Khi một phần mười số pixel dính muối tiêu, lọc hộp và lọc Gauss có nâng `PSNR`, nhưng `MAE` gần như không giảm: hạt nhiễu bớt gắt mà loang sang hàng xóm. Lọc trung vị kéo `MAE` sụt về sát không và `PSNR` vượt hẳn hai bộ lọc tuyến tính.

## Làm nét ảnh bằng bản ảnh mờ

Kỹ thuật **mặt nạ làm nét** hay `unsharp masking` làm mờ ảnh gốc `I` bằng lọc Gauss thành bản mờ `B`, lấy hiệu `I - B` để tách phần chi tiết mảnh vừa mất, rồi cộng trả vào ảnh gốc với hệ số `alpha > 0`:

```text
I_sharp = I + alpha * (I - B)
```

Dọc biên chuyển từ tối sang sáng, phía tối có `I < B` nên bị dìm tối thêm, phía sáng có `I > B` nên vọt sáng lên, tạo độ dốc tương phản gắt hơn.

```python
f_img = clean.astype(np.float32)
blur = cv2.GaussianBlur(f_img, (5, 5), 1.0)
sharp = f_img + 1.0 * (f_img - blur)
orig_r = clean[50, 18:23].tolist()
sharp_r = [int(round(v)) for v in sharp[50, 18:23]]
print("Gốc quanh biên:    ", orig_r)
print("Làm nét, chưa kẹp: ", sharp_r)
```

```text
Gốc quanh biên:     [50, 50, 200, 200, 200]
Làm nét, chưa kẹp:  [42, 5, 245, 208, 200]
```

Điểm sát mép tối tụt sâu dưới nền cũ còn điểm sát mép sáng vọt cao hơn mức gốc. Phép này không tạo lại chi tiết thật đã mất; nó thổi phồng cả nhiễu hạt, sinh viền giả `halo` nếu `alpha` quá lớn, và dễ vượt ngoài `0..255` nên phải tính bằng số thực rồi kẹp lại bằng `np.clip`.

## Dễ nhầm

- Tưởng `cv2.filter2D` và `nn.Conv2d` lật nhân lọc theo định nghĩa tích chập; thực tế cả hai đều tính tương quan chéo.
- Quên chuẩn hóa tổng nhân lọc làm mờ bằng `1`, khiến ảnh sau lọc bị cháy sáng hoặc tối sầm.
- Dùng lọc Gauss trị nhiễu muối tiêu, làm chấm nhiễu không tắt mà loang thành vết mờ.
- Tính `I - B` khi làm nét trực tiếp trên `uint8` gây tràn số âm thay vì đổi sang `float32` rồi kẹp về `0..255`.

## Nhớ nhanh

- Lọc không gian trượt nhân lọc qua từng pixel; tích chập lật nhân lọc 180 độ còn tương quan chéo giữ nguyên.
- Lọc hộp và lọc Gauss tách được thành hai lượt lọc một chiều, giảm chi phí từ `K^2` xuống `2 * K` phép tính mỗi pixel.
- Nhiễu hạt mịn dùng lọc Gauss, nhiễu muối tiêu dùng lọc trung vị, khử nhiễu mịn mà giữ biên dùng lọc song phương.
- Làm nét bằng `I + alpha * (I - B)` chỉ tăng tương phản dọc biên và khuếch đại luôn cả nhiễu.

## Đọc thêm

- [Computer Vision: Algorithms and Applications - Szeliski](https://szeliski.org/Book)
- [Foundations of Computer Vision - Torralba, Isola, Freeman](https://visionbook.mit.edu)
- [Tài liệu OpenCV](https://docs.opencv.org)
