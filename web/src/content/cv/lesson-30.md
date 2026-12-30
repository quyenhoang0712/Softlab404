---
title: "Khuôn mặt: dò, so và nhận ra"
---
Điện thoại mở khoá khi thấy bạn, dù nó chỉ được xem mặt bạn một lần lúc cài đặt. Nó không thể huấn luyện một bộ phân loại từ một tấm ảnh. Cách nó làm cũng dùng được cho mọi bài "đây có phải cùng một thứ không": sản phẩm, chữ ký, con thú cưng.

## Bốn bước

1. **Dò mặt**: một bộ phát hiện như bài 24, thường kèm 5 điểm mốc (hai mắt, mũi, hai khoé miệng).
2. **Căn thẳng**: từ 5 điểm, tính phép biến đổi đồng dạng của bài 10 để đưa mắt về đúng vị trí chuẩn. Bước này rẻ mà ảnh hưởng lớn, vì mạng phía sau chỉ phải học mặt thẳng.
3. **Nhúng**: mạng biến ảnh mặt thành một vector, gọi là **embedding**, thường 128 tới 512 số.
4. **So**: hai vector gần nhau là cùng người.

Mạng không học "đây là ai". Nó học một **không gian** trong đó ảnh của cùng một người nằm gần nhau. Vì vậy người mới chỉ cần một tấm ảnh: tính vector, cất đi, xong.

So bằng **độ giống cosine**: chuẩn hoá hai vector về độ dài 1 rồi lấy tích vô hướng. Bằng 1 là trùng hướng, gần 0 là không liên quan.

## 1:1 và 1:N là hai bài toán khác nhau

**Xác minh** (1:1): "bạn có đúng là chủ máy không?" So với một vector. **Nhận diện** (1:N): "đây là ai trong danh sách?" So với cả kho.

Khác nhau rất xa về độ khó. Giả sử mỗi lần so với người lạ có xác suất khớp nhầm là `f`. So với `N` người thì xác suất có ít nhất một lần nhầm là:

```text
P = 1 - (1 - f)^N

f = 0.0001 (một phần vạn)
N = 1        P = 0.01%
N = 1,000    P = 9.5%
N = 10,000   P = 63%
```

Cùng một mô hình, mở khoá điện thoại thì ổn, còn quét đám đông với kho mười nghìn người thì phần lớn người lạ bị nhận nhầm thành ai đó. Đây là con số phải nhớ mỗi khi nghe "chính xác 99.9%".

## Dạy mạng tạo ra không gian đó

**Triplet loss**, dùng trong FaceNet (2015), lấy mỗi lần ba ảnh: neo `a`, ảnh khác của cùng người `p`, ảnh của người khác `n`. Yêu cầu neo gần `p` hơn `n` ít nhất một khoảng `m`:

```text
loss = max(0, |a - p|^2 - |a - n|^2 + m)
```

Phần lớn bộ ba ngẫu nhiên quá dễ, loss bằng 0 và chẳng dạy được gì. Phải **đào** bộ ba khó ngay trong batch: người khác mà trông giống. Chọn toàn bộ ba khó nhất thì học lại bất ổn vì dính ảnh gắn nhãn sai. FaceNet dùng 128 byte cho mỗi khuôn mặt và đạt 99.63% trên tập LFW.

**ArcFace** (2018) tránh chuyện chọn bộ ba. Lúc huấn luyện, nó phân loại hàng vạn danh tính bằng softmax, nhưng với cả vector ảnh lẫn vector lớp đều chuẩn hoá, nên điểm số chính là cosine của góc `theta`. Rồi nó cộng thêm một biên `m` vào góc của lớp đúng:

```text
softmax thường : s * cos(theta)
ArcFace        : s * cos(theta + m)   lớp đúng
                 s * cos(theta_j)     lớp khác
```

Mạng phải kéo ảnh gần tâm của người đó hơn mức cần thiết thì điểm mới đủ cao. Kết quả là mỗi người thành một cụm chặt, giữa các cụm có khoảng trống. Học xong thì bỏ lớp phân loại, chỉ giữ phần nhúng.

## Chọn ngưỡng: FAR và FRR

- **FAR** (nhận nhầm): tỉ lệ cặp khác người bị coi là cùng người.
- **FRR** (từ chối nhầm): tỉ lệ cặp cùng người bị coi là khác người.

Nâng ngưỡng thì FAR giảm, FRR tăng. Cách làm đúng là chọn FAR chịu được trước, ví dụ một phần vạn cho mở khoá, tìm ngưỡng tương ứng trên tập val, rồi báo FRR ở ngưỡng đó. Hai mô hình phải so ở **cùng một FAR**.

Code dưới dùng vector giả lập, không phải mặt thật: mỗi người là một hướng ngẫu nhiên, mỗi ảnh là hướng đó cộng nhiễu.

```python
import numpy as np

rng = np.random.default_rng(0)
NG, D = 3000, 128

def chuan(v):
    return v / np.linalg.norm(
        v, axis=-1, keepdims=True)

tam = chuan(rng.normal(size=(NG, D)))
def chup():
    nh = rng.normal(size=(NG, D)) * 0.115
    return chuan(tam + nh)

kho, moi = chup(), chup()
cung = (kho * moi).sum(1)
m = kho @ moi.T
khac = m[~np.eye(NG, dtype=bool)]
print(f"cosine trung bình: cùng người"
      f" {cung.mean():.2f}, khác người"
      f" {khac.mean():.2f}")

for far in (1e-2, 1e-3, 1e-4):
    t = np.quantile(khac, 1 - far)
    print(f"FAR {far:.0e}: ngưỡng {t:.2f},"
          f" FRR {(cung < t).mean():.3f}")

la = chuan(rng.normal(size=(2000, D)))
s = la @ kho.T
t = np.quantile(khac, 1 - 1e-4)
print("người lạ bị nhận nhầm, ngưỡng của 1e-4:")
for n in (1, 100, 1000, 3000):
    ty = (s[:, :n].max(1) > t).mean()
    lt = 1 - (1 - 1e-4) ** n
    print(f"  kho {n:4d}: {ty:.3f}"
          f"  (công thức {lt:.3f})")
```

```text
cosine trung bình: cùng người 0.37, khác người -0.00
FAR 1e-02: ngưỡng 0.20, FRR 0.007
FAR 1e-03: ngưỡng 0.27, FRR 0.075
FAR 1e-04: ngưỡng 0.32, FRR 0.226
người lạ bị nhận nhầm, ngưỡng của 1e-4:
  kho    1: 0.001  (công thức 0.000)
  kho  100: 0.006  (công thức 0.010)
  kho 1000: 0.089  (công thức 0.095)
  kho 3000: 0.259  (công thức 0.259)
```

FAR càng chặt thì FRR càng cao, đó là cái giá phải trả. Và cùng một ngưỡng, kho 3000 người làm khoảng một phần tư số người lạ bị nhận nhầm, đúng như công thức dự đoán. (Với kho 1 người, chỉ 2000 người lạ thì chưa đủ để đo một xác suất nhỏ cỡ phần vạn.)

## Chống giả mạo

Mạng nhúng chỉ hỏi "giống ai", không hỏi "có phải người thật không". Giơ ảnh in hay màn hình điện thoại lên là qua. **Chống giả mạo** (liveness) là một hệ riêng: camera hồng ngoại hoặc độ sâu để thấy mặt không phẳng, tìm vân màn hình và viền giấy, hoặc yêu cầu quay đầu. Hệ có camera độ sâu khó lừa hơn nhiều so với hệ chỉ có camera thường.

## Thiên lệch và đồng ý

Sai số có thể rất khác nhau giữa các nhóm tuổi, giới, màu da, vì dữ liệu huấn luyện lệch và vì camera phơi sáng kém với một số màu da. Một FAR chung cho mọi người có thể giấu một nhóm bị nhận nhầm nhiều hơn hẳn. Phải đo riêng từng nhóm, như bài 48.

Mặt cũng không đổi được như mật khẩu. Trước khi làm, hãy trả lời: người ta có biết và đồng ý không, có cách khác không cần mặt không, vector lưu ở đâu, xoá thế nào. Vector nhúng không phải dữ liệu ẩn danh: có nó là so được.

## Dễ nhầm

- Dùng lại ngưỡng của mô hình này cho mô hình khác. Mỗi không gian có thang riêng.
- Lấy kết quả 1:1 để hứa hẹn cho hệ 1:N.
- Bỏ bước căn thẳng rồi đổ lỗi cho mạng nhúng.
- Chia tập test mà người trong test cũng có trong train. Phải tách theo người.

## Nhớ nhanh

- Dò, căn thẳng, nhúng, so. Thêm người mới không cần huấn luyện lại.
- Triplet kéo cùng người lại, đẩy khác người ra; ArcFace làm điều đó bằng biên góc.
- Chọn FAR trước rồi báo FRR.
- Kho càng lớn, nhận nhầm càng nhiều: `1 - (1 - f)^N`.

## Đọc thêm

- [FaceNet](https://arxiv.org/abs/1503.03832)
- [ArcFace](https://arxiv.org/abs/1801.07698)
