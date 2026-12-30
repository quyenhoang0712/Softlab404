---
title: "Hiểu video: chuyện gì đang xảy ra"
---
Đưa cho bạn một tấm ảnh bàn tay đặt trên nắm cửa. Người đó đang mở cửa hay đóng cửa? Không ảnh đơn nào trả lời được. **Hiểu video** là phần của thị giác máy tính mà câu trả lời nằm ở thứ tự các khung.

## Thêm một trục, thêm rất nhiều dữ liệu

Một clip là mảng `(T, C, H, W)`. Mười giây ở 30 khung mỗi giây, cỡ `224 x 224` màu, là hơn 45 triệu con số. Hai khung kề nhau lại gần như giống hệt. Vì thế việc đầu tiên là **lấy mẫu khung**:

- **Dày**: 16 khung liền nhau. Bắt được chuyển động nhanh như vung vợt, nhưng chỉ thấy nửa giây.
- **Thưa**: chia video thành 8 đoạn, mỗi đoạn lấy một khung. Thấy cả câu chuyện, mất chuyển động nhỏ.

Chọn sai cách lấy mẫu thì mô hình nào cũng bó tay. Một cú búng tay dài 0.2 giây sẽ biến mất nếu lấy 1 khung mỗi giây.

## Các bài toán

**Nhận dạng hành động**: clip đã cắt sẵn, trả về một nhãn. **Định vị theo thời gian**: video dài, trả về (bắt đầu, kết thúc, hành động); đây là bài phát hiện vật thể của bài 24 trên trục thời gian, có cả IoU tính theo giây. **Định vị trong không gian và thời gian**: ai, ở đâu, làm gì, lúc nào. Ngoài ra có hỏi đáp về video, tóm tắt, và đoán hành động sắp xảy ra.

## Từ hai nhánh tới 3D

**Hai nhánh**: một mạng nhìn ảnh màu để biết cảnh và vật, một mạng nhìn chồng luồng quang học (bài 14) để biết chuyển động, rồi trộn kết quả. Hợp lý và chạy tốt, nhưng tính luồng quang học rất tốn.

**C3D** (2014) cho bộ lọc trượt cả theo thời gian: `3 x 3 x 3` thay vì `3 x 3`. Mạng tự học mẫu chuyển động ngay từ pixel. Nhược điểm là nhiều tham số hơn hẳn mà không có trọng số ImageNet nào để mượn.

**I3D** (2017) giải đúng chỗ đó bằng cách **bơm** mạng 2D lên 3D. Lấy bộ lọc 2D đã học trên ImageNet, lặp lại `T` lần theo thời gian rồi chia cho `T`:

```text
w3d[t, y, x] = w2d[y, x] / T      với mọi t
```

Đưa vào một video đứng yên, mạng 3D cho ra đúng kết quả của mạng 2D trên một khung. Vậy là khởi đầu đã biết nhìn ảnh, chỉ còn phải học thời gian. Cùng bài báo là tập **Kinetics** với 400 lớp hành động, mỗi lớp hơn 400 clip, đóng vai trò ImageNet của video.

**Tách không gian và thời gian**: thay `3 x 3 x 3` bằng `1 x 3 x 3` rồi `3 x 1 x 1`. Ít phép tính hơn, thêm một lần phi tuyến, và dễ học hơn. Cùng ý với depthwise separable ở bài 17: tách một phép lớn thành hai phép nhỏ.

## Transformer cho video

Cắt video thành các khối `2 khung x 16 x 16` pixel, mỗi khối một token. Clip 16 khung có `8 * 14 * 14 = 1568` token, gấp 8 lần một ảnh, nên bảng attention gấp 64 lần. Cách giảm quen thuộc là tách: attention giữa các token trong cùng khung, rồi attention giữa các khung tại cùng vị trí.

**VideoMAE** (2022) dạy mạng không cần nhãn bằng cách che rồi bắt đoán lại, như MAE ở bài 34, nhưng che tới 90 đến 95% số khối. Che được nhiều như vậy vì video thừa thông tin: chỗ bị che ở khung này còn nguyên ở khung trước. Cũng vì vậy phải che theo **ống**, tức là cùng một vị trí ở mọi khung, nếu không mạng chỉ việc chép từ khung bên cạnh. Nó học được cả với tập nhỏ chỉ vài nghìn video.

**V-JEPA 2** (2025) cũng che, nhưng không đoán lại pixel mà đoán **vector đặc trưng** của phần bị che. Lá cây rung thế nào là chuyện không đoán được và cũng không quan trọng; đoán ở mức đặc trưng cho phép mạng bỏ qua những thứ đó. Học trên hơn một triệu giờ video, nó đạt 77.3% trên Something-Something v2, một tập mà nhãn phụ thuộc vào chuyển động. Rồi với chưa tới 62 giờ video robot, nó được dùng để lập kế hoạch cho cánh tay máy, chuyện sẽ quay lại ở bài 44.

## Bẫy lớn nhất: đoán từ nền

Thấy hồ bơi thì đoán "bơi". Thấy bàn cờ thì đoán "chơi cờ". Trên nhiều tập dữ liệu, một mạng chỉ nhìn **một khung** đã đúng rất nhiều. Đó là lối tắt của bài 22: mô hình điểm cao mà không hề hiểu chuyển động.

Ba phép thử nên làm:

1. **Một khung**: huấn luyện mô hình ảnh trên khung giữa. Nếu gần bằng mô hình video thì tập dữ liệu không đòi hỏi thời gian.
2. **Xáo khung**: đảo thứ tự khung lúc test. Nếu điểm không giảm, mô hình không dùng thứ tự.
3. **Tua ngược**: "mở cửa" tua ngược phải thành "đóng cửa".

Dưới đây là phiên bản tí hon. Mỗi clip là một chấm sáng chạy sang phải, hoặc chính clip đó tua ngược.

```python
import numpy as np

rng = np.random.default_rng(0)

def clip(phai):
    y = rng.integers(3, 13)
    x0 = rng.integers(0, 4)
    v = np.zeros((8, 16, 16))
    for t in range(8):
        v[t, y, x0 + t:x0 + t + 3] = 1
    if not phai:
        v = v[::-1]
    return v + rng.normal(0, 0.1, v.shape)

def tao(n):
    y = rng.integers(0, 2, n)
    return np.stack([clip(k) for k in y]), y

def trung_binh(V):
    return V.mean(1).reshape(len(V), -1)

def sai_phan(V):
    # khung sau nhân đạo hàm ngang của khung trước:
    # dấu của tổng cho biết hướng dịch
    dt = V[:, 1:] - V[:, :-1]
    tb = (V[:, 1:] + V[:, :-1]) / 2
    dx = np.gradient(tb, axis=3)
    return -(dt * dx).mean((2, 3))

def tuyen_tinh(X, y, Xt, yt):
    m, s = X.mean(0), X.std(0) + 1e-6
    def f(A):
        return np.c_[(A - m) / s, np.ones(len(A))]
    A = f(X)
    w = np.linalg.solve(
        A.T @ A + 10 * np.eye(A.shape[1]),
        A.T @ (2 * y - 1))
    return ((f(Xt) @ w > 0) == yt).mean()

V, y = tao(600)
Vt, yt = tao(400)
for ten, f in [("trung bình khung", trung_binh),
               ("sai phân thời gian", sai_phan)]:
    d = tuyen_tinh(f(V), y, f(Vt), yt)
    x = tuyen_tinh(f(V), y, f(Vt[:, ::-1]), yt)
    print(f"{ten}: đúng {d:.2f},"
          f" tua ngược thì {x:.2f}")
```

```text
trung bình khung: đúng 0.54, tua ngược thì 0.54
sai phân thời gian: đúng 1.00, tua ngược thì 0.00
```

Trung bình các khung của một clip và của bản tua ngược giống hệt nhau, nên bộ phân loại chỉ còn cách đoán bừa. Đặc trưng có so sánh khung trước với khung sau thì đúng hết, và khi tua ngược lúc test thì sai hết: bằng chứng rõ ràng là nó dùng thứ tự thời gian. Phép tính `-(dt * dx)` lấy thẳng từ phương trình luồng quang học ở bài 14.

## Làm thật với video

- **Cắt clip khi huấn luyện, chạy cửa sổ trượt khi dùng.** Lúc dùng, hành động có thể bắt đầu ở giữa cửa sổ.
- **Luôn có lớp "không có gì".** Phần lớn thời gian trong đời thật là không có hành động nào.
- **Đọc video là chỗ nghẽn.** Giải mã thường chậm hơn mạng. Giải mã một lần, lưu khung hoặc lưu đặc trưng.
- **Bắt đầu đơn giản.** Đặc trưng từng khung từ một mạng nền đóng băng, cộng một mạng thời gian nhỏ phía trên, là mốc so sánh rất khó thắng khi ít dữ liệu.

## Dễ nhầm

- Lấy các clip của cùng một video cho cả train lẫn test. Xem bài 45.
- Lật ngang clip khi nhãn có hướng, như "đẩy sang trái".
- Báo điểm của nhiều clip gộp lại rồi so với độ trễ của một clip.

## Nhớ nhanh

- Lấy mẫu dày để bắt chuyển động, thưa để bắt câu chuyện.
- I3D bơm trọng số 2D lên 3D; tách không gian, thời gian để rẻ hơn.
- VideoMAE che 90 tới 95% theo ống; V-JEPA 2 đoán đặc trưng thay vì pixel.
- Luôn thử một khung và tua ngược để biết mô hình có hiểu thời gian không.

## Đọc thêm

- [C3D](https://arxiv.org/abs/1412.0767)
- [I3D và Kinetics](https://arxiv.org/abs/1705.07750)
- [VideoMAE](https://arxiv.org/abs/2203.12602)
- [V-JEPA 2](https://arxiv.org/abs/2506.09985)
