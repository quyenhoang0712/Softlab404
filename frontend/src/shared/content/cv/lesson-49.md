---
title: "Dự án: oẳn tù tì với camera"
---
PIP giơ tay đếm "oẳn, tù, tì", bạn giơ kéo trước camera, PIP nói "kéo" và mặt xị xuống. Trò đó chạy ngay trong phòng lab này. Bài này dựng lại nó từ đầu, và cho thấy một dự án thị giác máy tính thật gồm những gì ngoài mô hình.

## Bước 1: nói rõ bài toán

- **Vào**: video từ webcam, một bàn tay, cách khoảng một sải tay.
- **Ra**: búa, bao, kéo, hoặc **không chắc**.
- **Thời gian**: phải trả lời trong khoảng nửa giây sau chữ "tì".
- **Lỗi đắt nhất**: nói sai. Bảo "chưa thấy rõ, làm lại nhé" thì người chơi bỏ qua, còn nhận kéo thành bao thì họ cãi.

Dòng cuối quyết định thiết kế: ta cần một trạng thái không chắc, và phải ưu tiên đúng hơn nhanh.

## Bước 2: chọn cách biểu diễn

Có thể gom vài nghìn ảnh tay rồi huấn luyện CNN như bài 17. Nhưng nó sẽ phải tự học màu da, nền, ánh sáng, khoảng cách. Cách ngắn hơn: dùng mô hình có sẵn cho 21 điểm mốc (bài 29). Những khó khăn trên đã được người khác giải, còn lại chỉ là hình học.

Đặc trưng phải không đổi khi tay gần hay xa, xoay hay nghiêng. Với bốn ngón dài, so hai khoảng cách tính từ cổ tay:

```text
r = |đầu ngón - cổ tay| / |khớp giữa - cổ tay|
duỗi : đầu ngón ra xa   -> r khoảng 1.2 trở lên
gập  : đầu ngón cụp về  -> r khoảng 0.9 trở xuống
```

Là tỉ số nên cỡ tay không quan trọng. Là khoảng cách nên góc xoay không quan trọng. Ngón cái bỏ qua: ba thế tay phân biệt được mà không cần nó.

## Bước 3: luật trước, mô hình sau

```text
4 ngón đều duỗi              -> bao
4 ngón đều gập               -> búa
trỏ, giữa duỗi; nhẫn, út gập -> kéo
còn lại, hoặc r nằm lưng chừng -> không chắc
```

Luật viết trong năm phút, không cần dữ liệu, và sai thì biết vì sao sai. Chỉ khi nào luật chạm trần mới thay bằng một bộ phân loại nhỏ trên chính các đặc trưng này.

## Bước 4: chống nhấp nháy

Khi tay đang mở ra thì có vài khung trông như kéo. Lấy đúng một khung là sẽ có lúc trúng khung xấu. Vì vậy chờ một nhịp ngắn sau chữ "tì" cho tay mở xong, rồi gom kết quả nhiều khung và **bỏ phiếu**: chỉ chốt khi một thế chiếm đa số rõ rệt trong cửa sổ gần nhất.

```python
import numpy as np

rng = np.random.default_rng(0)
GOC = [(-30, 1.0), (-10, 1.1), (8, 1.0), (26, 0.85)]
THE = {"búa": "0000", "bao": "1111", "kéo": "1100"}

def tay(duoi, nhieu, xoay=0.0, co=1.0):
    """21 điểm; duoi: độ duỗi 0..1 của 4 ngón."""
    P = np.zeros((21, 2))
    P[1:5] = [[-.3, .2], [-.5, .4], [-.5, .6],
              [-.4, .75]]
    for i, (g, dai) in enumerate(GOC):
        a = np.radians(g)
        h = np.array([np.sin(a), np.cos(a)])
        goc = h * 0.95
        k = 5 + 4 * i
        P[k] = goc
        P[k + 1] = goc + h * 0.40 * dai
        gap = P[k + 1] - h * 0.35
        thang = P[k + 1] + h * 0.50 * dai
        P[k + 3] = gap + (thang - gap) * duoi[i]
        P[k + 2] = (P[k + 1] + P[k + 3]) / 2
    P += rng.normal(0, nhieu, P.shape)
    c, s = np.cos(xoay), np.sin(xoay)
    return P @ np.array([[c, s], [-s, c]]) * co + 5

def nhan(P):
    kq = ""
    for k in (5, 9, 13, 17):
        r = (np.linalg.norm(P[k + 3] - P[0])
             / np.linalg.norm(P[k + 1] - P[0]))
        kq += "1" if r > 1.12 else (
            "0" if r < 0.98 else "?")
    for ten, m in THE.items():
        if kq == m:
            return ten
    return "không chắc"

for ten, m in THE.items():
    d = [float(c) for c in m]
    kq = [nhan(tay(d, 0.0, x, c))
          for x in (0, 1.5, 3.0) for c in (0.3, 2)]
    print(f"{ten}: xoay 3 kiểu, 2 cỡ ->", set(kq))

def van(ten, nhieu=0.08):
    """14 khung; tay mở ra sớm muộn tuỳ người."""
    dich = np.array([float(c) for c in THE[ten]])
    tre = rng.uniform(0, 4)
    for t in range(14):
        m = t - tre + rng.uniform(-1, 1, 4)
        m = np.clip(m / 3, 0, 1)
        yield nhan(tay(dich * m, nhieu,
                       rng.uniform(-.4, .4)))

def bo_phieu(ds, cua_so=7, can=5):
    ds = list(ds)
    for i in range(cua_so, len(ds) + 1):
        w = ds[i - cua_so:i]
        for ten in THE:
            if w.count(ten) >= can:
                return ten
    return "không chắc"

cach_doc = {
    "khung đầu tiên": lambda ds: ds[0],
    "khung giữa": lambda ds: ds[5],
    "bỏ phiếu ngay": bo_phieu,
    "chờ 5 khung rồi bỏ phiếu":
        lambda ds: bo_phieu(ds[5:])}
N = 400
for cach, doc in cach_doc.items():
    dung = sai = 0
    for i in range(N):
        ten = list(THE)[i % 3]
        kq = doc(list(van(ten)))
        dung += kq == ten
        sai += kq not in (ten, "không chắc")
    print(cach)
    khac = N - dung - sai
    print(f"   đúng {dung / N:.2f},"
          f" sai {sai / N:.2f},"
          f" không chắc {khac / N:.2f}")
```

```text
búa: xoay 3 kiểu, 2 cỡ -> {'búa'}
bao: xoay 3 kiểu, 2 cỡ -> {'bao'}
kéo: xoay 3 kiểu, 2 cỡ -> {'kéo'}
khung đầu tiên
   đúng 0.34, sai 0.65, không chắc 0.02
khung giữa
   đúng 0.80, sai 0.01, không chắc 0.20
bỏ phiếu ngay
   đúng 0.91, sai 0.09, không chắc 0.00
chờ 5 khung rồi bỏ phiếu
   đúng 1.00, sai 0.00, không chắc 0.00
```

Ba thế tay nhận đúng ở mọi góc xoay và cỡ. Lấy khung đầu tiên thì thế nào cũng thành búa, vì tay ai cũng bắt đầu từ nắm. Một khung cố định ở giữa thì khá hơn, nhưng một khung xấu là hỏng cả ván. Bỏ phiếu ngay từ đầu đúng nhiều hơn mà lại **sai** nhiều hơn: người ra tay chậm có đủ 5 khung nắm tay, và cả phòng phiếu đồng lòng với một câu trả lời sai. Bỏ phiếu chỉ xoá được nhiễu ngẫu nhiên, không xoá được lỗi mọi khung cùng mắc. Chờ tay mở xong rồi mới bỏ phiếu thì hết cả hai bệnh, đổi lại là vài khung chờ đợi.

## Bước 5: nối với camera thật

Đoạn này cần webcam, gói `mediapipe` và file mô hình `hand_landmarker.task` tải từ trang của MediaPipe:

```py
import cv2
import mediapipe as mp
from mediapipe.tasks.python import vision
from mediapipe.tasks.python import BaseOptions

cau_hinh = vision.HandLandmarkerOptions(
    base_options=BaseOptions(
        model_asset_path="hand_landmarker.task"),
    running_mode=vision.RunningMode.VIDEO,
    num_hands=1)
cam = cv2.VideoCapture(0)
with vision.HandLandmarker.create_from_options(
        cau_hinh) as do:
    while True:
        ok, khung = cam.read()
        if not ok:
            break
        rgb = cv2.cvtColor(khung, cv2.COLOR_BGR2RGB)
        anh = mp.Image(
            image_format=mp.ImageFormat.SRGB,
            data=rgb)
        ms = int(cv2.getTickCount() * 1000
                 / cv2.getTickFrequency())
        kq = do.detect_for_video(anh, ms)
        if kq.hand_landmarks:
            h, w = khung.shape[:2]
            diem = kq.hand_landmarks[0]
            P = np.array([[p.x * w, p.y * h]
                          for p in diem])
            print(nhan(P))
```

Nhân `x` với chiều rộng và `y` với chiều cao là bắt buộc. Mô hình trả về toạ độ `0..1` theo từng chiều; ảnh `640 x 480` mà quên nhân thì bàn tay bị kéo méo và mọi tỉ số khoảng cách đều sai khi tay nghiêng.

## Bước 6: đo và sửa

Quay 30 lượt mỗi thế, với ba bốn người khác nhau, ở sáng và tối. Ghi lại toạ độ 21 điểm và đáp án, để mỗi lần sửa luật thì chạy lại toàn bộ trong một giây. Rồi lập ma trận nhầm lẫn của bài 23, có thêm cột "không chắc".

| Hay sai | Nguyên nhân | Sửa |
|---|---|---|
| Kéo thành búa | hai ngón chĩa thẳng vào camera | dùng cả toạ độ `z`, hoặc nhắc xoay tay |
| Bao thành không chắc | út hơi cong | nới ngưỡng riêng cho ngón út |
| Mất tay | tay vung nhanh nên nhoè | chỉ đọc sau chữ "tì", khi tay đã dừng |
| Nhận tay người đứng sau | hai bàn tay trong khung | lấy bàn tay lớn nhất |

Có những lỗi không thuộc về mô hình. Trong lúc làm trò này, người chơi thấy PIP "ra tay sau" nên không còn tin trò chơi công bằng. Sửa bằng nhịp: cả hai cùng hiện đúng lúc chữ "tì". Khi không thấy tay quá 10 giây thì trò chơi tự tạm dừng thay vì đứng im. Cảm nhận của người dùng cũng là một phép đo.

## Làm tiếp

1. Thay luật bằng một mạng hai lớp nhận 4 tỉ số, so trên cùng bộ dữ liệu đã ghi. Có đáng không?
2. Thêm cử chỉ: ngón cái, chữ V ngang, trái tim.
3. Cho PIP đoán trước: từ 3 khung đầu, bạn có biết người ta sắp ra gì không? Đó là bài đoán hành động của bài 33.

## Dễ nhầm

- Bắt đầu bằng gom dữ liệu và huấn luyện khi vài dòng luật đã đủ.
- Đặt ngưỡng bằng pixel. Lùi ra xa là hỏng.
- Bỏ trạng thái không chắc rồi ép mô hình luôn phải trả lời.

## Nhớ nhanh

- Nói rõ vào, ra, thời gian, và lỗi nào đắt trước khi viết code.
- Đặc trưng là tỉ số khoảng cách nên không phụ thuộc cỡ và góc xoay.
- Chờ tay dừng rồi mới bỏ phiếu nhiều khung, và cho phép nói không chắc.
- Ghi lại dữ liệu thật để mỗi lần sửa đều đo lại được.

## Đọc thêm

- [MediaPipe Hands](https://arxiv.org/abs/2006.10214)
- [Hướng dẫn MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/guide)
