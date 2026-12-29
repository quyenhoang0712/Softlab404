---
title: "NumPy: tính trên cả mảng"
---
Ảnh, âm thanh, câu chữ khi vào tới mô hình đều thành mảng số. **NumPy** là thư viện tính toán trên mảng, và PyTorch cũng dùng gần như cùng cách nghĩ.

## Mảng và shape

```python
import numpy as np

v = np.array([1.0, 2.0, 3.0])
m = np.array([[1, 2, 3],
              [4, 5, 6]])
print(v.shape, m.shape)
print(m.dtype.kind, v.dtype)
```

```text
(3,) (2, 3)
i float64
```

**shape** là kích thước theo từng chiều: `(2, 3)` là 2 hàng, 3 cột. Mọi phần tử có cùng kiểu (`i` là số nguyên). Khi gặp lỗi trong AI, việc đầu tiên luôn là in `shape` ra xem.

| Dữ liệu | shape thường gặp |
| --- | --- |
| Một vector câu | `(768,)` |
| 100 vector câu | `(100, 768)` |
| Ảnh màu | `(cao, rộng, 3)` |

Con số 768 chỉ là ví dụ; mỗi mô hình có số chiều riêng.

## Tính cả mảng một lượt

```python
prices = np.array([10, 20, 30])
print(prices * 1.1)
print(prices + np.array([1, 2, 3]))
print(prices[prices > 15])     # lọc
```

```text
[11. 22. 33.]
[11 22 33]
[20 30]
```

Không cần vòng `for`. Cách này gọi là **vectorization** (tính theo mảng). Nó thường nhanh hơn vòng lặp Python hàng chục lần trên mảng lớn, vì phần lặp chạy bằng mã máy đã tối ưu.

## Gộp theo chiều

```python
scores = np.array([[8, 6, 7],
                   [9, 5, 10]])
print(scores.mean())          # tất cả
print(scores.mean(axis=0))    # theo cột
print(scores.mean(axis=1))    # theo hàng
print(scores.argmax(axis=1))  # vị trí lớn nhất
```

```text
7.5
[8.5 5.5 8.5]
[7. 8.]
[0 2]
```

Mẹo nhớ: `axis=0` làm **mất** chiều 0. Từ `(2, 3)` còn lại `(3,)`, tức một số cho mỗi cột. `argmax` rất hay gặp, vì mô hình phân loại cho ra điểm từng lớp và ta lấy lớp điểm cao nhất.

## Broadcasting: tự kéo giãn

Khi hai mảng khác cỡ, NumPy tự kéo giãn chiều có cỡ 1 cho khớp:

```python
data = np.array([[1.0, 200.0],
                 [3.0, 400.0]])
mean, std = data.mean(axis=0), data.std(axis=0)
scaled = (data - mean) / std
print(scaled)
```

```text
[[-1. -1.]
 [ 1.  1.]]
```

`data` có shape `(2, 2)`, trung bình có shape `(2,)`; NumPy trừ nó khỏi từng hàng. Đây là **chuẩn hóa**: đưa các cột về cùng thang đo để cột có số lớn không lấn át cột khác.

## Đổi hình dạng

```python
x = np.arange(6)
print(x.reshape(2, 3))
print(x.reshape(-1, 2).shape)  # -1: tự tính
```

```text
[[0 1 2]
 [3 4 5]]
(3, 2)
```

## Dễ nhầm

- **`*` là nhân từng phần tử**, còn nhân ma trận dùng `@`.
- **Cắt lát mảng NumPy không tạo bản sao** như list. Sửa phần cắt ra là sửa luôn mảng gốc; cần riêng thì `.copy()`.
- **Broadcasting âm thầm ra sai.** `(3,)` cộng `(3, 1)` ra `(3, 3)` chứ không báo lỗi. Hãy kiểm tra `shape` của kết quả.

## Nhớ nhanh

- Luôn biết `shape` của mảng mình đang cầm.
- Tính trên cả mảng, tránh vòng `for`.
- `axis=0` gộp theo cột, `axis=1` gộp theo hàng.
