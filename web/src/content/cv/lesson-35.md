---
title: "CLIP: nối ảnh với chữ"
---
Bộ phân loại ở bài 15 trả về "lớp 281". Con số đó không có nghĩa gì với máy, và muốn thêm lớp "trà sữa" thì phải gom ảnh rồi huấn luyện lại. **CLIP** (2021) thay danh sách lớp bằng ngôn ngữ: bạn viết "một ly trà sữa trân châu" và so thẳng với ảnh.

## Hai bộ mã hoá, một không gian

CLIP có một bộ mã hoá ảnh (ViT hoặc CNN) và một bộ mã hoá chữ (Transformer). Cả hai cho ra vector cùng số chiều, chuẩn hoá về độ dài 1. Dữ liệu là 400 triệu cặp (ảnh, chữ đi kèm) gom từ web, không cần ai gắn nhãn.

Bài tập giống hệt InfoNCE ở bài 34, chỉ khác là hai phiên bản của một ảnh được thay bằng ảnh và chú thích của nó. Lấy batch `N` cặp, tính bảng độ giống:

```text
              chữ 1   chữ 2   chữ 3
     ảnh 1  [ CAO     thấp    thấp ]
     ảnh 2  [ thấp    CAO     thấp ]
     ảnh 3  [ thấp    thấp    CAO  ]

loss = trung bình của
  cross-entropy theo hàng (ảnh nào hợp chữ nào)
  cross-entropy theo cột  (chữ nào hợp ảnh nào)
```

Đường chéo là các cặp đúng, mọi ô khác là mẫu âm. Để làm tốt, mạng phải hiểu cả hai bên theo cùng một nghĩa.

**Nhiệt độ** `T` chia các độ giống trước softmax và được học luôn cùng mạng. Độ giống cosine chỉ nằm trong `-1..1`, không chia cho số nhỏ thì softmax gần như phẳng và không học được.

## Phân loại không cần huấn luyện

Muốn phân loại chó, mèo, trà sữa:

1. Viết mỗi lớp thành một câu: "a photo of a dog", "a photo of a cat", "a photo of a bubble tea".
2. Mã hoá mỗi câu thành một vector. Xếp lại, đó chính là ma trận `W` của bộ phân loại tuyến tính ở bài 15.
3. Mã hoá ảnh, lấy tích vô hướng với từng vector, chọn lớn nhất.

Gọi là **zero-shot** vì không có ảnh huấn luyện nào của bạn được dùng. CLIP ngang độ chính xác của ResNet-50 gốc trên ImageNet mà không học ảnh có nhãn nào của tập đó.

Câu chữ ảnh hưởng thật. Chỉ ghi "crane" thì không rõ là con sếu hay cần cẩu. Viết cả câu, thêm bối cảnh ("a satellite photo of..."), và lấy trung bình vector của nhiều câu khác nhau cho cùng một lớp thường tăng điểm.

Code dưới dùng vector **giả lập**, không phải CLIP thật, để thấy cơ chế:

```python
import numpy as np

rng = np.random.default_rng(1)
D = 64
def chuan(v):
    return v / np.linalg.norm(
        v, axis=-1, keepdims=True)

lop = ["chó", "mèo", "trà sữa", "xe máy"]
nghia = chuan(rng.normal(size=(4, D)))
lech = 0.8 * chuan(rng.normal(size=D))

def chu(k, m=1):    # m câu mô tả, mỗi câu lệch chút
    n = rng.normal(size=(m, D)) * 0.13
    return chuan(chuan(nghia[k] + n).mean(0))

def anh(k):
    n = rng.normal(size=D) * 0.24
    return chuan(nghia[k] + lech + n)

y = rng.integers(0, 4, 2000)
X = np.stack([anh(k) for k in y])

for m in (1, 20):
    ds = []
    for _ in range(30):
        W = np.stack([chu(k, m) for k in range(4)])
        ds.append(((X @ W.T).argmax(1) == y).mean())
    print(f"{m:2d} câu mỗi lớp: đúng"
          f" {np.mean(ds):.3f}"
          f" (tệ nhất {np.min(ds):.3f})")

s = X[0] @ W.T
print("ảnh thật là:", lop[y[0]])
print("độ giống:", s.round(2))
for T in (1.0, 0.05):
    p = np.exp(s / T)
    print(f"softmax T={T}:", (p / p.sum()).round(2))

la = chuan(rng.normal(size=D) + 3 * lech)
q = np.exp(la @ W.T / 0.05)
print("ảnh lạ, không thuộc lớp nào:",
      (q / q.sum()).round(2))
```

```text
1 câu mỗi lớp: đúng 0.929 (tệ nhất 0.855)
20 câu mỗi lớp: đúng 0.992 (tệ nhất 0.988)
ảnh thật là: chó
độ giống: [ 0.35 -0.23 -0.09  0.08]
softmax T=1.0: [0.34 0.19 0.22 0.26]
softmax T=0.05: [0.99 0.   0.   0.01]
ảnh lạ, không thuộc lớp nào: [0.42 0.46 0.07 0.04]
```

Một câu mỗi lớp thì điểm lên xuống theo may rủi của cách viết; lấy trung bình 20 câu thì cao và ổn định hơn. Độ giống của cặp đúng chỉ ở mức vừa phải, nhiệt độ thấp mới biến nó thành xác suất rõ ràng. Dòng cuối là điều nguy hiểm: ảnh không thuộc lớp nào mà softmax vẫn chia gần hết xác suất cho hai lớp.

## SigLIP: mỗi ô một câu hỏi có hay không

Softmax của CLIP cần cả hàng và cả cột, nên khi chia batch lên nhiều máy thì phải gom hết vector lại. **SigLIP** (2023) xét từng ô riêng: cặp này đúng hay không? Mỗi ô là một phép phân loại hai lớp với sigmoid:

```text
loss mỗi ô = -log sigmoid( z * (s / T + b) )
z = +1 ở đường chéo, -1 ở chỗ khác
```

Đơn giản hơn, dùng ít bộ nhớ hơn, và tốt hơn khi batch nhỏ. Tác giả còn thấy lợi ích của batch lớn bão hoà sớm, cỡ 32 nghìn là đủ. **SigLIP 2** (2025) thêm nhiều ngôn ngữ, và trộn thêm bài tập sinh chú thích, tự chưng cất, che và đoán để vector của từng vùng ảnh cũng tốt, không riêng vector cả ảnh.

## Dùng vào việc gì

- **Tìm ảnh bằng chữ.** Tính sẵn vector của mọi ảnh, cất vào kho. Gõ câu tìm, mã hoá, lấy các vector gần nhất. Tìm ảnh bằng ảnh cũng y như vậy.
- **Lọc và gắn nhãn nháp** cho tập dữ liệu mới.
- **Phát hiện từ vựng mở**: Grounding DINO ở bài 25 và nhiều hệ khác dùng chữ để chỉ vật chưa từng có nhãn.
- **Làm mắt cho mô hình ngôn ngữ** (bài 36) và **làm tai cho mô hình vẽ** (bài 39).
- **Linear probe**: nếu có vài trăm ảnh nhãn, học một lớp tuyến tính trên vector CLIP thường hơn zero-shot.

## Giới hạn

- **Đếm và quan hệ.** "Ba quả táo" với "năm quả táo", "chó bên trái mèo" với "mèo bên trái chó" cho vector gần như nhau. Bài tập ghép cặp hiếm khi bắt mạng phân biệt điều đó, vì trong batch gần như không có hai chú thích chỉ khác nhau thứ tự.
- **Phủ định.** "Không có xe" vẫn kéo về phía ảnh có xe.
- **Chữ trong ảnh.** Dán tờ giấy ghi "iPod" lên quả táo thì có thể bị nhận là iPod, vì mạng học rất kỹ mối liên hệ giữa chữ trong ảnh và chú thích.
- **Chuyên môn hẹp.** Loài bướm hiếm, ảnh X-quang: web có ít nên CLIP kém.
- **Thiên lệch.** Dữ liệu web mang theo định kiến về nghề nghiệp, giới, màu da. Dùng để lọc người thì phải kiểm rất kỹ.
- **Ngôn ngữ.** CLIP gốc học chủ yếu tiếng Anh. Với tiếng Việt, chọn bản đa ngữ như SigLIP 2 hoặc dịch câu sang tiếng Anh, và đo thử.

## Dễ nhầm

- Đọc xác suất softmax như độ chắc chắn. Softmax luôn cộng thành 1 trên các lớp **bạn đưa ra**, kể cả khi ảnh không thuộc lớp nào. Thêm vài lớp mồi hoặc đặt ngưỡng trên độ giống.
- So độ giống ảnh với chữ bằng thang của ảnh với ảnh. Hai loại vector nằm ở hai vùng lệch nhau, nên cặp ảnh và chữ đúng thường có cosine thấp hơn nhiều so với hai ảnh giống nhau.
- Quên chuẩn hoá vector trước khi so.

## Nhớ nhanh

- Hai bộ mã hoá, ghép đúng cặp trong batch, kết quả là một không gian chung.
- Câu mô tả lớp trở thành trọng số của bộ phân loại.
- SigLIP thay softmax bằng sigmoid từng cặp.
- Yếu ở đếm, vị trí, phủ định; dễ bị chữ trong ảnh lừa.

## Đọc thêm

- [CLIP](https://arxiv.org/abs/2103.00020)
- [SigLIP](https://arxiv.org/abs/2303.15343)
- [SigLIP 2](https://arxiv.org/abs/2502.14786)
