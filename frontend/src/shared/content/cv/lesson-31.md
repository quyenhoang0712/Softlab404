---
title: "Đọc chữ trong ảnh: OCR"
---
Chụp một hoá đơn, bạn muốn có dòng "Tổng cộng: 185.000" dưới dạng chữ để cộng sổ. **OCR** biến ảnh chữ thành chuỗi ký tự. Nó khác phân loại ở chỗ đầu ra là một chuỗi dài ngắn bất kỳ, và sai một chữ số là sai cả hoá đơn.

## Hai bước: tìm chữ, đọc chữ

**Tìm chữ** là phát hiện, nhưng hộp chữ rất dài, có thể nghiêng hoặc cong. Vì vậy cách phổ biến là phân đoạn: tô những pixel thuộc vùng chữ rồi lấy đường bao. Hai dòng sát nhau dễ dính thành một mảng, nên mạng học tô phần **lõi** đã co lại của mỗi dòng, sau đó nới ra.

Từ bản đồ xác suất ra vùng chữ phải cắt ngưỡng. **DB** (2019) đưa luôn bước cắt ngưỡng vào mạng: đoán thêm một bản đồ ngưỡng `T` cho từng pixel, và thay hàm bậc thang bằng một hàm dốc nhưng tính được đạo hàm:

```text
B = 1 / (1 + exp(-k * (P - T)))      k = 50
```

Nhờ vậy ngưỡng tự thích nghi, cao ở mép để tách hai dòng gần nhau, và bước hậu xử lý còn rất nhẹ.

**Đọc chữ** nhận ảnh một dòng đã cắt và nắn thẳng, trả về chuỗi.

## CTC: đọc mà không cần cắt từng chữ

Cắt dòng thành từng ký tự là việc dễ sai: "rn" với "m", chữ viết tay dính liền. **CRNN** (2015) bỏ bước đó. CNN biến ảnh dòng chữ thành một dãy cột đặc trưng từ trái sang phải, mạng hồi quy cho mỗi cột nhìn hàng xóm, rồi mỗi cột đoán một ký tự.

Nhưng dòng có 40 cột mà chữ chỉ có 5 ký tự. **CTC** là cách giải mã thêm một ký hiệu **trống** (blank), viết là `-`, và quy tắc đọc:

1. Gộp các ký hiệu giống nhau đứng liền nhau.
2. Bỏ các dấu trống.

```text
x x o o o - o -   ->  x o - o -  ->  "xoo"
x x o o o o o -   ->  x o -      ->  "xo"
```

Dấu trống có hai việc: để cột nằm giữa hai chữ được im lặng, và để tách hai chữ giống nhau đứng cạnh, như "oo" trong "xoong".

Khi huấn luyện chỉ có chuỗi đúng, không biết cột nào ứng với chữ nào. CTC cộng xác suất của **mọi** cách rải chuỗi đó lên các cột, bằng quy hoạch động. Người gắn nhãn chỉ phải gõ lại dòng chữ.

Khi đọc, cách nhanh nhất là lấy ký hiệu mạnh nhất ở mỗi cột rồi gộp (greedy). Cách này không phải lúc nào cũng đúng, vì nhiều cách rải yếu cùng ra một chuỗi có thể cộng lại lớn hơn một cách rải mạnh:

```python
from itertools import product
import unicodedata as ud
import numpy as np

def gop(d):
    ra, truoc = "", None
    for c in d:
        if c != truoc and c != "-":
            ra += c
        truoc = c
    return ra

for d in ("xxooo-o-", "xxooooo-", "--ll-l--"):
    print(d, "->", gop(d))

kh = "-ab"
P = np.array([[0.6, 0.4, 0.0],
              [0.6, 0.4, 0.0]])
print("greedy:", repr(gop(
    kh[i] for i in P.argmax(1))))
tong = {}
for d in product(range(3), repeat=2):
    s = gop(kh[i] for i in d)
    p = np.prod([P[t, i] for t, i in enumerate(d)])
    tong[s] = tong.get(s, 0) + float(p)
print("cộng mọi cách:", {
    k: round(v, 2) for k, v in tong.items() if v})

def sua(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cu, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            cu, d[j] = d[j], min(
                d[j] + 1, d[j - 1] + 1,
                cu + (x != y))
    return d[-1]

that = "Tổng cộng: 185.000 đồng"
doc = "Tổng công: 186.000 đồng"
print(f"CER {sua(that, doc) / len(that):.3f}")
a, b = that.split(), doc.split()
print(f"WER {sua(a, b) / len(a):.3f}")

nfd = ud.normalize("NFD", that)
print("số ký tự NFC, NFD:", len(that), len(nfd))
print("bằng nhau ngay:", that == nfd)
print("sau khi chuẩn hoá:",
      that == ud.normalize("NFC", nfd))
```

```text
xxooo-o- -> xoo
xxooooo- -> xo
--ll-l-- -> ll
greedy: ''
cộng mọi cách: {'': 0.36, 'a': 0.64}
CER 0.087
WER 0.500
số ký tự NFC, NFD: 23 29
bằng nhau ngay: False
sau khi chuẩn hoá: True
```

Ở ví dụ hai cột, greedy đọc ra chuỗi rỗng, còn cộng mọi cách rải thì "a" thắng với 0.64. **Beam search** giữ lại vài chuỗi tốt nhất trong lúc đi qua các cột, nên bắt được những trường hợp này. Phần sau: chỉ sai một dấu và một chữ số mà WER đã là một nửa.

## TrOCR và cách đọc bằng Transformer

**TrOCR** (2021) coi đọc chữ như dịch: bộ mã hoá ViT nhìn ảnh dòng chữ, bộ giải mã ngôn ngữ viết ra từng mảnh từ. Vì bộ giải mã biết ngôn ngữ, nó đoán được chữ mờ nhờ ngữ cảnh. Mặt trái cũng ở đó: với chuỗi không có nghĩa như mã đơn hàng, nó có thể "sửa" thành thứ hợp lý hơn nhưng sai. Nó học trước trên lượng lớn chữ tạo bằng máy, rồi mới tinh chỉnh bằng dữ liệu người gắn.

## Chữ Việt có dấu

Tiếng Việt đặt dấu chồng dấu: "ộ" có cả mũ lẫn nặng. Ba điều cần nhớ:

- **Độ phân giải.** Dấu nhỏ hơn thân chữ nhiều lần. Dòng chữ cao dưới khoảng 30 pixel thì hỏi, ngã, sắc rất dễ lẫn. Khi cắt dòng phải chừa chỗ trên và dưới, đừng cắt mất dấu.
- **NFC và NFD.** "ộ" có thể lưu là một ký tự (NFC) hoặc là "o" cộng hai dấu rời (NFD). Nhìn y hệt mà máy bảo khác nhau. Chuẩn hoá mọi nhãn và mọi kết quả về NFC trước khi so.
- **Bộ ký tự.** Mô hình không có "ẵ" trong bảng ký tự thì không bao giờ đọc ra được. Kiểm điều này trước khi chọn mô hình.

## Tiền xử lý

Với ảnh chụp giấy, vài bước cổ điển vẫn đáng tiền: tìm bốn góc và nắn thẳng bằng homography (bài 10), xoay cho dòng nằm ngang, ngưỡng thích nghi hoặc CLAHE khi có bóng đổ (bài 4 và 7). Nhưng mô hình học sâu đã học trên ảnh màu tự nhiên; cắt thành đen trắng quá tay có khi làm nó kém đi. Hãy đo cả hai.

## Từ chữ tới tài liệu

Một tờ hoá đơn không chỉ là các dòng chữ. Phải biết thứ tự đọc khi có hai cột, ô nào thuộc hàng nào trong bảng, con số nào là "tổng cộng". **Phân tích bố cục** phát hiện các vùng tiêu đề, đoạn, bảng, hình trước khi đọc. Bảng thì cần thêm bước tìm hàng, cột và ô gộp.

Tới cuối 2026, nhiều hệ dùng mô hình ngôn ngữ biết nhìn (bài 36) để đọc cả trang và trả về dữ liệu có cấu trúc. Tiện hơn hẳn với tài liệu lộn xộn. Rủi ro là nó **bịa** rất trơn tru: chữ mờ thì thay bằng con số nghe hợp lý, không báo gì. Cách phòng: kiểm chéo bằng quy tắc (các dòng cộng lại có bằng tổng không, ngày có tồn tại không), đối chiếu với một bộ OCR truyền thống cho các trường quan trọng, và đưa người duyệt khi hai bên lệch.

## Đo

- **CER**: số phép thêm, xoá, thay ít nhất để biến chuỗi đọc thành chuỗi đúng, chia cho số ký tự của chuỗi đúng.
- **WER**: như trên nhưng tính theo từ.
- **Đúng cả trường**: tỉ lệ trường được đọc đúng hoàn toàn. Với số tiền, đây mới là con số cần quan tâm.

## Dễ nhầm

- Tưởng CER thấp là đủ. Sai một ký tự trong 23 nghe rất ít, nhưng nếu ký tự đó nằm ở số tiền thì vô dụng.
- So chuỗi khi chưa chuẩn hoá Unicode.
- Gộp trùng sau khi bỏ dấu trống. Thứ tự đúng là gộp trước, bỏ trống sau.
- Chỉ thử trên ảnh scan phẳng rồi mang ra đọc ảnh chụp điện thoại.

## Nhớ nhanh

- Tìm vùng chữ, nắn thẳng, đọc từng dòng, rồi mới hiểu bố cục.
- CTC: gộp ký hiệu liền nhau, bỏ trống; không cần nhãn từng ký tự.
- Bộ giải mã biết ngôn ngữ giúp chữ mờ, nhưng có thể bịa.
- Chuẩn hoá NFC, đo CER và đúng cả trường.

## Đọc thêm

- [Differentiable Binarization (DB)](https://arxiv.org/abs/1911.08947)
- [CRNN](https://arxiv.org/abs/1507.05717)
- [TrOCR](https://arxiv.org/abs/2109.10282)
