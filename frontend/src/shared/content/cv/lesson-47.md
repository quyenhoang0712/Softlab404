---
title: "Ảnh y tế, nhà máy, vệ tinh"
---
Một mô hình rất giỏi với ảnh điện thoại có thể vô dụng với ảnh CT, ảnh bo mạch hay ảnh chụp từ quỹ đạo. Pixel ở đó mang nghĩa khác, lỗi có giá khác, và dữ liệu hiếm theo kiểu khác. Bài này đi qua ba miền để bạn biết phải hỏi gì khi bước vào một miền lạ.

## Y tế

**Ảnh không phải 0..255.** X-quang và CT thường có 12 tới 16 bit. Ở CT, mỗi con số là độ cản tia theo thang **Hounsfield**: không khí khoảng -1000, nước 0, xương vài trăm trở lên. Bác sĩ chọn một **cửa sổ** để xem, ví dụ cửa sổ phổi hoặc cửa sổ xương. Ép thẳng về 8 bit là mất phần cần xem.

**Ảnh 3D.** CT và MRI là chồng lát cắt. Khoảng cách giữa các lát thường khác khoảng cách giữa các pixel, nên phải đưa về cùng tỉ lệ mét trước khi dùng tích chập 3D. File là **DICOM**, có ảnh kèm thông tin máy, cỡ pixel, và cả tên bệnh nhân, thứ phải xoá.

**Ít nhãn, nhãn đắt.** Phải là bác sĩ, và các bác sĩ không phải lúc nào cũng đồng ý với nhau. U-Net cùng tăng cường mạnh, đặc biệt là biến dạng đàn hồi, ra đời từ hoàn cảnh này.

**Chia theo bệnh nhân.** Hai lát cắt của một người nằm ở hai tập là rò rỉ, như bài 45.

**Đo bằng độ nhạy và độ đặc hiệu.** Độ nhạy là recall của ca bệnh. Độ đặc hiệu là recall của ca lành. Cả hai không phụ thuộc tỉ lệ bệnh. Nhưng câu bác sĩ và bệnh nhân hỏi là "máy báo bệnh thì khả năng có bệnh thật là bao nhiêu?", đó là **giá trị dự đoán dương** (PPV), và nó phụ thuộc rất mạnh vào tỉ lệ bệnh `p`:

```text
đúng = nhạy * p              báo bệnh, có bệnh
nhầm = (1 - đặc_hiệu) * (1 - p)    báo bệnh, lành
PPV  = đúng / (đúng + nhầm)
```

Phòng khám chuyên khoa có 30% người bệnh, sàng lọc cộng đồng có 0.5%. Cùng một mô hình, hai câu chuyện khác hẳn.

## Nhà máy

**Hàng lỗi rất hiếm, và lỗi mai sau chưa ai thấy.** Không thể gom đủ ảnh cho mỗi kiểu xước. Cách nghĩ khác: chỉ học thế nào là **bình thường**, thứ gì lệch thì báo. Đó là **phát hiện bất thường**.

**PatchCore** (2021) làm việc này gần như không cần huấn luyện:

1. Lấy một mạng đã học trên ImageNet, đóng băng.
2. Chạy ảnh hàng tốt, lấy vector của từng mảnh ảnh ở các tầng giữa, cất vào **kho nhớ**.
3. Bỏ bớt cho gọn: chọn tập con phủ đều kho nhớ.
4. Ảnh mới: mỗi mảnh tìm hàng xóm gần nhất trong kho. Khoảng cách xa là lạ.

Khoảng cách của từng mảnh cho luôn bản đồ chỉ chỗ lỗi. Trên tập MVTec AD nó đạt tới 99.6% AUROC mức ảnh.

```python
import numpy as np

rng = np.random.default_rng(0)

def ppv(nhay, dac, p):
    dung = nhay * p
    return dung / (dung + (1 - dac) * (1 - p))

print("độ nhạy 95%, độ đặc hiệu 95%:")
for ten, p in [("chuyên khoa", 0.3),
               ("có triệu chứng", 0.05),
               ("sàng lọc rộng", 0.005)]:
    print(f"  {ten:15s} bệnh {p:5.1%}:"
          f" PPV {ppv(.95, .95, p):.0%}")

# bề mặt: vân sọc đều; lỗi: một vết xước mảnh
yy, xx = np.mgrid[0:32, 0:32]
def be_mat(loi):
    pha = rng.uniform(0, 2 * np.pi)
    a = np.sin(xx * np.pi / 4 + pha)
    a = a + rng.normal(0, 0.1, a.shape)
    if loi:
        i, j = rng.integers(4, 22, 2)
        for k in range(7):
            a[i + k, j + k // 2] += 1.2
    return a

def manh(a, s=5):
    v = np.lib.stride_tricks.sliding_window_view(
        a, (s, s))[::2, ::2]
    return v.reshape(-1, s * s)

kho = np.concatenate(
    [manh(be_mat(False)) for _ in range(60)])
kho = kho[rng.choice(len(kho), 1500, False)]

def diem(a):
    m = manh(a)
    d = ((m[:, None] - kho[None]) ** 2).sum(2)
    return np.sqrt(d.min(1)).max()

def don_gian(a):          # chỉ nhìn độ tương phản
    return a.std()

tot = [be_mat(False) for _ in range(60)]
loi = [be_mat(True) for _ in range(60)]
for ten, f in [("độ lệch chuẩn cả ảnh", don_gian),
               ("mảnh gần nhất trong kho", diem)]:
    a = np.array([f(x) for x in tot])
    b = np.array([f(x) for x in loi])
    auc = (b[:, None] > a[None]).mean()
    print(f"{ten}: AUROC {auc:.2f}")
```

```text
độ nhạy 95%, độ đặc hiệu 95%:
  chuyên khoa     bệnh 30.0%: PPV 89%
  có triệu chứng  bệnh  5.0%: PPV 50%
  sàng lọc rộng   bệnh  0.5%: PPV 9%
độ lệch chuẩn cả ảnh: AUROC 0.79
mảnh gần nhất trong kho: AUROC 1.00
```

Cùng một máy: ở phòng khám chuyên khoa, báo bệnh gần như là bệnh; khi sàng lọc rộng, hơn chín trên mười lần báo là báo nhầm. Vì vậy sàng lọc luôn cần xét nghiệm bước hai. Ở phần bề mặt, độ tương phản chung bắt được một phần vết xước, còn so từng mảnh với kho hàng tốt thì tách gần như hoàn toàn dù chưa thấy vết xước nào lúc dựng kho. Dữ liệu ở đây rất sạch; bề mặt thật khó hơn nhiều.

**Ánh sáng quan trọng hơn mô hình.** Vết xước trên kim loại gần như vô hình khi chiếu thẳng và sáng rực khi chiếu xiên. Dành một ngày thử đèn vòng, đèn xiên, đèn nền phía sau, kính phân cực, trước khi dành một tháng cho mạng. Cố định camera, che ánh sáng ngoài, khoá phơi sáng.

**Ngưỡng là chuyện tiền.** Loại nhầm hàng tốt mất tiền hàng, lọt hàng lỗi mất khách. Bài 23 cho cách chọn. Dây chuyền còn có nhịp: 200 mili giây mỗi sản phẩm là hạn cứng.

## Vệ tinh và ảnh từ trên cao

**Nhiều kênh hơn ba.** Vệ tinh đo cả hồng ngoại. Lá khoẻ hấp thụ ánh sáng đỏ để quang hợp và phản xạ rất mạnh hồng ngoại gần. Từ đó có chỉ số **NDVI**:

```text
NDVI = (NIR - Red) / (NIR + Red)      từ -1 tới 1

cây khoẻ : NIR 0.50, Red 0.05  -> 0.82
đất trống: NIR 0.30, Red 0.25  -> 0.09
nước     : NIR 0.02, Red 0.05  -> -0.43
```

Một phép chia đã tách được ruộng, đất và nước. Dùng tỉ số nên bớt phụ thuộc trời sáng hay âm u.

**Ảnh rất lớn, vật rất bé.** Một ảnh có thể rộng hàng chục nghìn pixel, một chiếc xe chỉ vài pixel. Thu nhỏ là mất xe. Phải **cắt mảnh** có phần chồng nhau, chạy từng mảnh, đổi toạ độ về ảnh lớn, rồi dọn hộp trùng ở chỗ chồng bằng NMS.

**Không có trên dưới.** Nhìn từ trên xuống, vật xoay mọi hướng. Lật và xoay 90 độ là phép tăng cường hợp lệ. Tàu đậu sát nhau theo đường chéo cần **hộp xoay**, vì hộp thẳng của chúng chồng lên nhau và NMS sẽ xoá nhầm.

**Mây, mùa và nơi chốn.** Cùng một cánh đồng xanh vào tháng 6 và vàng vào tháng 10. Phải chia tập theo **vùng địa lý**: hai mảnh cạnh nhau của cùng một ảnh gần như giống hệt.

## Nông nghiệp, bán lẻ

Nông nghiệp có lá che quả, ánh nắng đổi từng phút, và bệnh cây trông khác nhau theo giống. Đừng tin điểm cao trên ảnh lá chụp trên nền giấy trắng. Bán lẻ có hàng nghìn mã hàng thay bao bì liên tục, nên nhận sản phẩm thường làm bằng vector nhúng như khuôn mặt ở bài 30: thêm hàng mới chỉ cần thêm ảnh mẫu, khỏi huấn luyện lại.

## Bước vào miền lạ: sáu câu hỏi

1. Mỗi con số trong pixel nghĩa là gì, đơn vị gì?
2. Người giỏi nghề này nhìn vào đâu, và họ có đồng ý với nhau không?
3. Loại lỗi nào đắt, đắt gấp mấy?
4. Đơn vị độc lập là gì (bệnh nhân, lô hàng, cánh đồng) để chia tập cho đúng?
5. Phép lật, xoay, đổi màu nào làm sai nghĩa?
6. Kết quả được ai dùng, trong bao lâu?

## Dễ nhầm

- Báo PPV đo ở bệnh viện rồi hứa cho sàng lọc cộng đồng.
- Dùng phép tăng cường màu cho ảnh mà giá trị pixel là số đo vật lý.
- Huấn luyện bộ phân loại hai lớp tốt và lỗi khi chỉ có vài ảnh lỗi. Nên bắt đầu bằng phát hiện bất thường.

## Nhớ nhanh

- Y tế: 16 bit, 3D, chia theo bệnh nhân, PPV đổi theo tỉ lệ bệnh.
- Nhà máy: học cái bình thường, báo cái lạ; đèn trước, mạng sau.
- Vệ tinh: nhiều kênh, cắt mảnh, hộp xoay, chia theo vùng.
- Hỏi người trong nghề trước khi mở máy.

## Đọc thêm

- [PatchCore](https://arxiv.org/abs/2106.08265)
- [U-Net](https://arxiv.org/abs/1505.04597)
