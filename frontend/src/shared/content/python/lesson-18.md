---
title: "Mô hình đầu tiên với scikit-learn"
---
Trước khi gọi mô hình ngôn ngữ khổng lồ cho mọi việc, hãy biết rằng nhiều bài toán phân loại chỉ cần mô hình nhỏ chạy trong một phần nghìn giây và gần như miễn phí. **scikit-learn** là nơi bắt đầu.

## Ba bước: chia, học, chấm

```python
from sklearn.datasets import load_iris
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split

X, y = load_iris(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=0, stratify=y)
print(X.shape, X_train.shape, X_test.shape)

model = LogisticRegression(max_iter=1000)
model.fit(X_train, y_train)
print(round(model.score(X_test, y_test), 3))
```

```text
(150, 4) (120, 4) (30, 4)
1.0
```

`X` là đặc điểm (150 bông hoa, mỗi bông 4 số đo), `y` là đáp án (loài hoa). Mô hình học trên 120 bông rồi chấm trên 30 bông nó **chưa từng thấy**. Nó đúng cả 30 vì bộ dữ liệu này rất dễ; ngoài đời, thấy điểm tuyệt đối thì nên nghi ngờ trước đã. Chấm trên dữ liệu đã học thì giống cho học sinh thi lại đúng đề ôn.

`stratify=y` giữ tỉ lệ các loài như nhau ở hai phần. `random_state=0` cố định cách xáo để lần sau ra lại đúng kết quả này.

## Phân loại câu chữ

Mô hình cần số, nên phải đổi câu thành vector trước. **TF-IDF** đếm từ và giảm điểm những từ câu nào cũng có. `make_pipeline` nối các bước lại:

```python
from sklearn.feature_extraction.text import (
    TfidfVectorizer)
from sklearn.pipeline import make_pipeline

texts = [
    "giao hàng quá chậm", "hàng bị vỡ",
    "chờ mãi chưa thấy hàng", "sản phẩm lỗi",
    "rất thích sản phẩm", "giao nhanh, tuyệt vời",
    "chất lượng tốt", "sẽ mua lại, rất tốt"]
labels = ["chê"] * 4 + ["khen"] * 4

clf = make_pipeline(TfidfVectorizer(),
                    LogisticRegression())
clf.fit(texts, labels)
print(clf.predict(["chất lượng rất tuyệt vời",
                   "hàng lỗi, chờ quá chậm"]))
```

```text
['khen' 'chê']
```

Tám câu chỉ đủ để thấy nó chạy. Việc thật cần hàng trăm mẫu trở lên và phải chấm trên dữ liệu riêng.

## Đúng 95% chưa chắc là tốt

Giả sử 100 email có 5 thư lừa đảo. Mô hình nói "không có thư lừa nào" vẫn đúng 95%, mà vô dụng. Cần thêm hai thước đo:

- **Precision**: trong những thư bị báo lừa đảo, bao nhiêu là thật?
- **Recall**: trong những thư lừa đảo thật, bắt được bao nhiêu?

```python
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score)

truth = [1] * 5 + [0] * 95
guess = [1] * 3 + [0] * 2 + [1] * 1 + [0] * 94
print("accuracy", accuracy_score(truth, guess))
print("precision", precision_score(truth, guess))
print("recall", recall_score(truth, guess))
```

```text
accuracy 0.97
precision 0.75
recall 0.6
```

Mô hình báo 4 thư, đúng 3 (3 ÷ 4 = 0,75). Có 5 thư lừa thật, bắt được 3 (3 ÷ 5 = 0,6). Bỏ sót đáng sợ hơn báo nhầm thì ưu tiên recall, và ngược lại.

## Overfitting: học vẹt

Điểm trên tập học rất cao mà tập chấm thấp nghĩa là mô hình nhớ đáp án thay vì hiểu quy luật. Cách chữa thường gặp: thêm dữ liệu, dùng mô hình đơn giản hơn, dừng học sớm hơn.

## Dễ nhầm

- **Data leakage** (rò rỉ): thông tin của tập chấm lọt vào lúc học, ví dụ chuẩn hóa trên toàn bộ dữ liệu rồi mới chia. Đặt mọi bước vào `pipeline` giúp tránh lỗi này.
- **Chỉnh mô hình theo điểm tập chấm** nhiều lần thì tập chấm hết khách quan. Chia thêm tập thứ ba (validation) để chỉnh.

## Nhớ nhanh

- Chia dữ liệu trước, chấm trên phần chưa thấy.
- Đừng chỉ nhìn accuracy; xem precision và recall.
- Thử mô hình nhỏ làm mốc so sánh trước khi dùng mô hình lớn.
