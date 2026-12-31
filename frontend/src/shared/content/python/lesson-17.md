---
title: "pandas: làm việc với bảng"
---
Trước khi có mô hình tốt phải có dữ liệu tốt, mà dữ liệu ngoài đời thường là bảng: đơn hàng, phản hồi khách, kết quả chấm điểm. **pandas** là Excel điều khiển bằng code.

## DataFrame

```python
import pandas as pd

df = pd.DataFrame({
    "question": ["AI là gì?", "Giá bao nhiêu?",
                 "Giá bao nhiêu?", "Mở cửa lúc?"],
    "topic": ["kiến thức", "giá", "giá", "giờ"],
    "seconds": [2.0, 1.0, 1.0, None],
})
print(df.shape)
print(df.isna().sum()["seconds"], "ô trống")
```

```text
(4, 3)
1 ô trống
```

Dữ liệu thật thì đọc bằng `pd.read_csv("file.csv")` hoặc `pd.read_json("file.jsonl", lines=True)`. Vừa đọc xong, hãy luôn xem `df.head()`, `df.info()` và số ô trống.

## Chọn và lọc

```python
print(df["topic"].tolist())
fast = df[df["seconds"] < 1.5]
print(len(fast))
print(df.loc[0, "question"])
```

```text
['kiến thức', 'giá', 'giá', 'giờ']
2
AI là gì?
```

`df["seconds"] < 1.5` cho ra cột đúng/sai, đặt vào ngoặc vuông thì chỉ giữ các hàng đúng. Nối điều kiện bằng `&` và `|`, mỗi vế phải nằm trong ngoặc: `df[(df.a > 1) & (df.b < 5)]`.

## Làm sạch

```python
clean = df.drop_duplicates().copy()
middle = clean["seconds"].median()
clean["seconds"] = clean["seconds"].fillna(middle)
clean["length"] = clean["question"].str.len()
print(clean[["topic", "seconds", "length"]])
```

```text
       topic  seconds  length
0  kiến thức      2.0       9
1        giá      1.0      14
3        giờ      1.5      11
```

Điền ô trống bằng số ở giữa (**median**) chỉ là một cách. Đôi khi bỏ hàng đó, hoặc giữ nguyên ô trống, mới đúng. Hãy hỏi vì sao nó trống trước khi quyết định.

## Gom nhóm: tìm chỗ yếu

Trung bình chung hay che mất vấn đề. Gom theo nhóm mới thấy mô hình yếu ở đâu:

```python
log = pd.DataFrame({
    "topic": ["giá", "giá", "giờ", "giờ", "giờ"],
    "correct": [1, 1, 0, 1, 0],
})
print(round(log["correct"].mean(), 2))
report = log.groupby("topic")["correct"].agg(
    ["mean", "count"])
print(report.round(2))
```

```text
0.6
       mean  count
topic
giá    1.00      2
giờ    0.33      3
```

Đúng 60% nghe tạm được, nhưng câu hỏi về "giờ" chỉ đúng một phần ba. Bạn biết ngay cần sửa chỗ nào. Cột `count` cũng quan trọng: nhóm chỉ vài mẫu thì chưa kết luận được gì.

## Ghép hai bảng

```python
teams = pd.DataFrame({
    "topic": ["giá", "giờ"],
    "owner": ["Lan", "Minh"],
})
merged = log.merge(teams, on="topic", how="left")
print(merged["owner"].value_counts())
```

```text
owner
Minh    3
Lan     2
Name: count, dtype: int64
```

`how="left"` giữ mọi hàng của bảng bên trái, kể cả hàng không tìm thấy cặp.

## Dễ nhầm

- **Dùng `and` thay cho `&`** khi lọc sẽ báo lỗi "truth value is ambiguous".
- **Ghép bảng làm số hàng phình ra** vì khóa bên phải bị trùng. So `len` trước và sau khi `merge`.
- **Lặp từng hàng bằng `for`** rất chậm. Tìm phép tính theo cột trước.

## Nhớ nhanh

- Đọc xong là xem ngay kích thước, kiểu, ô trống.
- Lọc bằng cột đúng/sai, nối bằng `&` `|` kèm ngoặc.
- `groupby` chỉ ra nhóm yếu mà điểm trung bình che mất.
