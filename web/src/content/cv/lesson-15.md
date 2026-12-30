---
title: "Phân loại ảnh: học từ dữ liệu"
---
Ở hai phần trước, bạn có thể viết thẳng công thức đạo hàm để bắt một cạnh sắc hay giải hệ phương trình tia sáng để đo độ sâu. Giờ hãy thử viết câu lệnh `if-else` trên giá trị pixel để phân biệt ảnh con mèo với con chó ở mọi tư thế, màu lông và phông nền: mọi quy tắc viết tay đều vỡ ngay ở tấm ảnh kế tiếp.

## Học từ dữ liệu và ba tập train, val, test

Khi không thể tự viết luật, ta chuyển sang **cách tiếp cận dựa trên dữ liệu** (data-driven approach): gom hàng nghìn tấm ảnh đã gắn nhãn lớp đúng `(x_i, y_i)`, rồi để thuật toán tự chỉnh tham số từ các ví dụ đó.

Một rủi ro xuất hiện ngay lập tức: mô hình có thể học vẹt từng pixel của tập ví dụ mà chẳng hiểu gì về hình dáng vật thể, giống học sinh thuộc lòng đáp án đề cương nhưng trượt khi gặp đề mới. Để đo đúng năng lực tổng quát hoá, toàn bộ dữ liệu luôn phải chia tách thành ba tập rời nhau:

- **Tập huấn luyện** (train): phần dữ liệu dùng để mô hình học và cập nhật các tham số bên trong.
- **Tập kiểm định** (val): bài thi thử dùng để bạn so sánh các lựa chọn thiết kế và tinh chỉnh **siêu tham số** (hyperparameter, những con số đặt trước khi học như số láng giềng `k` hay mức phạt trọng số).
- **Tập kiểm tra** (test): bài thi thật cất kín cho tới phút chót và **chỉ mở đúng một lần** để báo cáo kết quả cuối cùng.

Vì sao chỉ được mở tập `test` một lần? Giả sử bạn chấm mô hình trên `test` thấy đạt 78%, chưa ưng ý nên quay lại đổi siêu tham số, thử mười biến thể rồi chọn bản đạt 85% trên `test`. Dù thuật toán không hề chạy trên tập `test`, chính quyết định chọn lọc của bạn đã rút thông tin từ `test` để chiều theo tập dữ liệu nhỏ đó. Điểm số 85% lúc này đã bị thổi phồng; khi đưa ra ảnh thật ngoài đời, độ chính xác sẽ tụt xuống. Mọi bước thử sai đều phải dừng ở tập `val`.

## k-NN và vì sao khoảng cách pixel thất bại

Bộ phân loại đơn giản nhất không cần học bất kỳ công thức nào là **k láng giềng gần nhất** (k-NN, k-Nearest Neighbors). Ở bước học, nó chỉ lưu nguyên toàn bộ tập `train` vào bộ nhớ. Khi gặp ảnh mới `x`, nó duỗi ảnh thành vector một chiều, đo khoảng cách từng pixel tới mọi ảnh trong tập `train` bằng chuẩn L1 `sum |a_i - b_i|` hoặc chuẩn L2 `sqrt(sum (a_i - b_i)^2)`, lấy ra `k` ảnh gần nhất rồi bỏ phiếu theo nhãn xuất hiện nhiều nhất. Chọn `k = 1` dễ bị nhiễu bởi một mẫu gán nhãn sai; tăng `k` lên `3` hoặc `5` giúp ranh giới quyết định mượt hơn.

Trên ảnh chụp tự nhiên, k-NN trực tiếp trên pixel thất bại vì hai lý do cốt lõi. Thứ nhất, khoảng cách L1 hay L2 giữa các pixel không phản ánh độ giống về ngữ nghĩa. Như bạn đã thấy từ bài 1, chỉ cần dịch con vật sang ngang hai pixel, đổi góc chụp hoặc tăng độ sáng nền, hầu hết các vị trí tương ứng đều lệch giá trị, tạo ra khoảng cách L2 rất lớn giữa hai ảnh của cùng một vật. Ngược lại, một con mèo và một chiếc ấm trà cùng đặt trước bức tường xanh lại có khoảng cách pixel nhỏ vì hàng chục nghìn pixel nền giống hệt nhau lấn át phép cộng. Thứ hai, k-NN đẩy toàn bộ gánh nặng tính toán sang lúc chạy thật: lưu cả tập dữ liệu tốn bộ nhớ và so từng ảnh mới với hàng vạn ảnh mẫu rất chậm.

```python
import numpy as np
import cv2

np.random.seed(0)

def make_set(n_each, max_shift=2, bg_add=0.0):
    X, y = [], []
    for cls in range(3):
        for _ in range(n_each):
            bg = np.random.uniform(20, 50)
            img = np.full(
                (16, 16), bg, np.float32
            )
            dx = np.random.randint(
                -max_shift, max_shift + 1
            )
            dy = np.random.randint(
                -max_shift, max_shift + 1
            )
            cx, cy = 8 + dx, 8 + dy
            fg = float(
                np.random.uniform(180, 230)
            )
            if cls == 0:
                cv2.circle(
                    img, (cx, cy), 4, fg, 1
                )
            elif cls == 1:
                cv2.rectangle(
                    img, (cx - 4, cy - 4),
                    (cx + 4, cy + 4), fg, 1
                )
            else:
                cv2.line(
                    img, (cx - 4, cy),
                    (cx + 4, cy), fg, 1
                )
                cv2.line(
                    img, (cx, cy - 4),
                    (cx, cy + 4), fg, 1
                )
            ns = np.random.normal(0, 10, (16, 16))
            img = np.clip(
                img + ns + bg_add, 0, 255
            ) / 255.0
            X.append(img.reshape(-1))
            y.append(cls)
    return np.array(X), np.array(y)

X_tr, y_tr = make_set(80)
X_val, y_val = make_set(30)
X_te, y_te = make_set(30)

def knn_predict(X_ref, y_ref, X_q, k):
    d2 = ((X_q[:, None, :] - X_ref[None, :, :])
          ** 2).sum(axis=2)
    idx = np.argsort(d2, axis=1)[:, :k]
    preds = []
    for row in y_ref[idx]:
        cnt = np.bincount(row, minlength=3)
        preds.append(cnt.argmax())
    return np.array(preds)

best_k, best_acc = 1, 0.0
for k in [1, 3, 5]:
    acc = (knn_predict(X_tr, y_tr, X_val, k)
           == y_val).mean()
    print(f"k-NN k={k} trên val   : {acc:.3f}")
    if acc > best_acc:
        best_k, best_acc = k, acc

te_acc = (knn_predict(X_tr, y_tr, X_te, best_k)
          == y_te).mean()
X_br, y_br = make_set(30, bg_add=90.0)
br_acc = (knn_predict(X_tr, y_tr, X_br, best_k)
          == y_br).mean()
print(f"k-NN tốt nhất test  : {te_acc:.3f}")
print(f"k-NN khi nền sáng   : {br_acc:.3f}")
```

```text
k-NN k=1 trên val   : 0.978
k-NN k=3 trên val   : 0.911
k-NN k=5 trên val   : 0.889
k-NN tốt nhất test  : 0.978
k-NN khi nền sáng   : 0.822
```

Khi ảnh kiểm tra có cùng phân phối độ sáng và chỉ lệch vị trí nhẹ quanh tâm, k-NN phân biệt ba hình tròn, vuông, chữ thập khá tốt. Thế nhưng chỉ cần nâng mức sáng nền toàn ảnh lên một khoảng cố định dù hình nét vẫn rõ ràng, khoảng cách pixel L2 bị phần nền chi phối làm độ chính xác của k-NN sụt giảm nặng.

## Bộ phân loại tuyến tính: mỗi hàng là một khuôn mẫu

Để không phải ôm theo toàn bộ tập dữ liệu lúc dự đoán, **bộ phân loại tuyến tính** (linear classifier) gom tri thức học được vào một ma trận trọng số `W` và vector độ lệch `b`. Với ảnh đầu vào duỗi thành vector cột `x` có `D` phần tử và bài toán gồm `K` lớp, điểm số thô (thường gọi là **logit**) của các lớp được tính bằng một phép nhân ma trận:

```text
s = W * x + b
```

Trong đó `W` có kích thước `(K, D)` và `b` có kích thước `(K,)`. Lúc chạy thật, ta chỉ tốn đúng một phép nhân ma trận nhỏ bất kể tập `train` ban đầu lớn bao nhiêu triệu ảnh.

Có một cách nhìn trực quan rất đáng nhớ cho công thức này: hàng thứ `c` của ma trận `W` có đúng `D` con số giống hệt một bức ảnh. Nếu xếp ngược hàng trọng số đó về lại lưới 2D, **mỗi hàng của `W` chính là một khuôn mẫu** (template) đại diện cho một lớp. Điểm số `s_c = w_c . x + b_c` đo tích vô hướng, tức mức độ khớp từng pixel giữa ảnh đầu vào `x` và khuôn mẫu `w_c`, cộng thêm `b_c` đóng vai trò độ ưu tiên nền khi các lớp xuất hiện nhiều ít khác nhau.

Cách nhìn khuôn mẫu cũng phơi bày ngay giới hạn của mô hình tuyến tính: mỗi lớp chỉ được phép giữ duy nhất một khuôn mẫu trung bình. Nếu tập ảnh lớp "ngựa" có nửa số con quay đầu sang trái, nửa số con quay đầu sang phải, khuôn mẫu học được sẽ mờ nhoè như một con ngựa hai đầu và khớp kém với mọi bức ảnh thật.

## Softmax và hàm mất mát cross-entropy

Ma trận `W` tốt hay xấu phải được định lượng bằng một **hàm mất mát** (loss function) đo khoảng cách giữa điểm dự đoán `s` và nhãn thật `y`. Bộ phân loại **Softmax** đổi vector điểm số thô `s` thành phân phối xác suất `p` sao cho mọi phần tử đều dương và có tổng bằng `1`:

```text
p_c = exp(s_c) / sum_j exp(s_j)
```

Sau đó, mất mát **cross-entropy** chỉ nhìn vào xác suất `p_y` mà mô hình gán cho đúng lớp thật `y`:

```text
L = -ln(p_y)
```

Nếu mô hình tự tin đúng (`p_y` tiến sát `1`), mất mát `L` tiến về `0`. Ngược lại, nếu mô hình gán xác suất rất thấp cho đáp án đúng (`p_y` tiến về `0`), `-ln(p_y)` vọt lên rất lớn để phạt nặng sai lầm tự tin đó.

Hãy nhẩm tay một ví dụ ba lớp (0: tròn, 1: vuông, 2: chữ thập) khi nhãn thật là `y = 0` và mô hình cho điểm `s = [2.0, 1.0, 0.0]`:

```text
exp(2.0) = 7.389
exp(1.0) = 2.718
exp(0.0) = 1.000
Tổng     = 11.107

p0 = 7.389 / 11.107 = 0.665
p1 = 2.718 / 11.107 = 0.245
p2 = 1.000 / 11.107 = 0.090
Mất mát L = -ln(0.665) = 0.408
```

Nếu cập nhật `W` giúp điểm lớp đúng tách xa hơn thành `s = [4.0, 0.0, 0.0]`, xác suất `p0` tăng lên `54.598 / 56.598 = 0.965` và mất mát giảm mạnh xuống `0.036`. Khi lập trình thật, ta luôn trừ toàn bộ vector `s` cho `max(s)` trước khi lấy hàm mũ `exp`; cả tử lẫn mẫu cùng chia cho `exp(max(s))` nên xác suất giữ nguyên không đổi mà tránh được lỗi tràn số dấu phẩy động khi điểm số lớn. Ta thường cộng thêm thành phần phạt `0.5 * reg * sum(W^2)` để ngăn trọng số phình quá to và giữ khuôn mẫu mượt hơn.

```python
D, K = X_tr.shape[1], 3
W = np.zeros((K, D))
b = np.zeros(K)
lr, reg = 0.1, 1e-3
N = len(X_tr)

for step in range(801):
    s = X_tr @ W.T + b
    s -= s.max(axis=1, keepdims=True)
    exp_s = np.exp(s)
    probs = exp_s / exp_s.sum(1, keepdims=True)

    p_true = probs[np.arange(N), y_tr]
    loss = -np.log(p_true).mean()
    loss += 0.5 * reg * np.sum(W * W)
    if step in (0, 400, 800):
        print(f"Bước {step:3d} loss: {loss:.4f}")

    ds = probs.copy()
    ds[np.arange(N), y_tr] -= 1.0
    ds /= N
    W -= lr * (ds.T @ X_tr + reg * W)
    b -= lr * ds.sum(axis=0)

pred_te = (X_te @ W.T + b).argmax(axis=1)
lin_acc = (pred_te == y_te).mean()
print(f"Softmax tuyến tính test: {lin_acc:.3f}")
```

```text
Bước   0 loss: 1.0986
Bước 400 loss: 0.2611
Bước 800 loss: 0.1773
Softmax tuyến tính test: 0.911
```

Ở bước `0`, khi `W` và `b` toàn số không, ba lớp đều nhận xác suất một phần ba nên mất mát khởi đầu đúng bằng `ln(3)` (khoảng `1.0986`). Sau vài trăm bước cập nhật ngược chiều đạo hàm, mất mát giảm sâu và ba hàng khuôn mẫu của `W` phân loại tốt tập kiểm tra chỉ bằng một phép nhân ma trận gọn nhẹ.

## Thời trước học sâu: đặc trưng HOG và SVM

Trước khi mạng học sâu tự học đặc trưng từ pixel thô, làm sao người ta vượt qua điểm yếu của mô hình tuyến tính trên ảnh thật? Câu trả lời của giai đoạn cổ điển là chèn một bước trích xuất đặc trưng thiết kế tay trước bộ phân loại tuyến tính, tiêu biểu nhất là cặp **HOG** và **SVM**.

**HOG** (Histogram of Oriented Gradients, biểu đồ hướng gradient) thay thế giá trị sáng tối thất thường bằng cấu trúc hướng cạnh cục bộ. Ảnh được chia thành lưới các ô nhỏ đều nhau (chẳng hạn `8 x 8` pixel). Trong từng ô, thuật toán tính độ lớn cùng góc hướng gradient tại mỗi pixel như bài 6 rồi gom phiếu vào biểu đồ các ngăn góc từ 0 tới 180 độ. Sau đó, các ô kề nhau được gộp thành khối lớn hơn để chuẩn hoá độ dài vector; nhờ vậy một vùng ảnh bị bóng râm phủ tối đi một nửa vẫn cho vector HOG gần như y hệt lúc đủ sáng.

Vector đặc trưng HOG này được đưa vào **SVM** tuyến tính (Support Vector Machine, máy vector hỗ trợ). Vẫn tính điểm theo công thức `s = W * x + b`, nhưng thay vì dùng Softmax luôn cố đẩy xác suất lớp đúng tiến mãi về `1`, SVM dùng **mất mát bản lề** (hinge loss): một khi điểm của lớp đúng đã cao hơn mọi lớp sai tối thiểu một biên an toàn cố định (ví dụ `1.0`), mất mát lập tức bằng `0` và mô hình không bận tâm tới mẫu dễ đó nữa. Toàn bộ mặt phẳng phân cách chỉ tập trung xoay theo những mẫu khó nằm sát ranh giới giữa các lớp để mở rộng lề phân cách cực đại. Tổ hợp HOG đi cùng SVM từng giải quyết hiệu quả các bài toán hình dáng cứng như dò người đi bộ thẳng đứng hay đọc biển báo giao thông, trước khi nhường chỗ cho các mạng nhiều lớp tự học cả đặc trưng lẫn bộ phân loại ở bài 16 và bài 17.

## Dễ nhầm

- Tinh chỉnh siêu tham số dựa trên kết quả tập `test`: làm vậy biến tập `test` thành tập `val` trá hình và làm độ chính xác báo cáo cao giả tạo so với thực tế.
- Tưởng k-NN không có bước huấn luyện nghĩa là chạy nhanh: k-NN chỉ lười lúc học, còn lúc dự đoán phải quét khoảng cách qua toàn bộ tập mẫu nên rất chậm khi dữ liệu lớn.
- Nghĩ điểm logit `s` của bộ phân loại tuyến tính phải nằm trong khoảng `0` tới `1`: `s` là số thực tuỳ ý từ âm vô cùng tới dương vô cùng, chỉ sau bước Softmax mới thành xác suất.
- Gọi trực tiếp `np.exp(s)` không trừ `max(s)` trước: khi một điểm logit vọt lên vài trăm, hàm mũ sẽ tràn thành `inf` và phép chia sinh ra `nan`.

## Nhớ nhanh

- Dữ liệu luôn chia ba tập `train`, `val`, `test`; mọi thử nghiệm chọn mô hình dùng `val` và chỉ mở `test` một lần cuối.
- Khoảng cách L1, L2 trực tiếp trên pixel rất nhạy với dịch chuyển nhỏ, đổi nền và thay đổi ánh sáng.
- Bộ phân loại tuyến tính `s = W * x + b` gói mỗi lớp thành đúng một khuôn mẫu trọng số nên gặp khó khi một lớp có nhiều hình thái khác hẳn nhau.
- Softmax biến điểm thô thành xác suất còn cross-entropy `-ln(p_y)` phạt nặng những dự đoán sai mà tự tin.
- Trước thời học sâu, người ta đổi pixel thô sang biểu đồ hướng cạnh HOG chuẩn hoá cục bộ rồi phân tách bằng SVM biên rộng.

## Đọc thêm

- [Ghi chú CS231n: Phân loại ảnh và bộ phân loại tuyến tính](https://cs231n.github.io)
- [Khoá học Stanford CS231n](https://cs231n.stanford.edu)
- [Foundations of Computer Vision (Torralba, Isola, Freeman)](https://visionbook.mit.edu)
