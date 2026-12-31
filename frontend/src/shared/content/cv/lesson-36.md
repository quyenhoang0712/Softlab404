---
title: "Mô hình ngôn ngữ biết nhìn"
---
Chụp cái tủ điện rồi hỏi "cầu dao nào đang tắt?" CLIP chỉ biết so ảnh với câu bạn viết sẵn. **Mô hình ngôn ngữ biết nhìn** (VLM) nhận cả ảnh lẫn câu hỏi và trả lời bằng câu chữ, nên một mô hình làm được rất nhiều việc mà trước đây mỗi việc cần một mạng riêng.

## Ba bộ phận

```text
ảnh -> [mã hoá ảnh] -> [cầu nối] --\
                                    >-> [LLM] -> chữ
câu hỏi -> tách thành token -------/
```

**Bộ mã hoá ảnh** thường là ViT học kiểu CLIP hoặc SigLIP, cho ra một vector cho mỗi patch. **Cầu nối** đổi các vector đó sang đúng số chiều của token chữ. Từ đó, đối với **LLM**, ảnh chỉ là một đoạn token hơi lạ nằm trước câu hỏi.

Có hai cách nối tiêu biểu.

**Flamingo** (2022) giữ LLM đóng băng, chèn thêm các lớp cross-attention để chữ hỏi thông tin từ ảnh. Nó nhận chuỗi ảnh và chữ xen kẽ, nên chỉ cần đưa vài ví dụ ngay trong câu hỏi là làm được việc mới.

**LLaVA** (2023) đơn giản hơn: cầu nối là một phép chiếu nhỏ, token ảnh được đặt thẳng vào dãy. Điểm hay nằm ở dữ liệu. Họ đưa chú thích và toạ độ hộp dưới dạng chữ cho một mô hình ngôn ngữ mạnh để nó viết ra các cuộc hỏi đáp về ảnh, rồi dùng chúng dạy mô hình. Cách nối này trở thành khuôn mẫu phổ biến.

Huấn luyện thường đi theo tầng: học cầu nối trước khi hai bên kia còn đóng băng, rồi mở khoá và học làm theo chỉ dẫn, rồi tinh chỉnh theo phản hồi.

## Ảnh thành bao nhiêu token

Đây là phần quyết định cả chi phí lẫn khả năng nhìn chi tiết. Ví dụ với patch 14 và gộp mỗi ô `2 x 2` patch thành một token, tức là một token cho mỗi ô `28 x 28` pixel:

```python
def token(rong, cao, patch=14, gop=2):
    o = patch * gop
    return round(rong / o) * round(cao / o)

for ten, w, h in [
        ("ảnh nhỏ", 336, 336),
        ("full HD", 1920, 1080),
        ("trang A4, 150 dpi", 1240, 1754),
        ("trang A4, 300 dpi", 2480, 3508)]:
    print(f"{ten:18s} {w}x{h}: {token(w, h)}")

n = token(640, 360)
print("video 640x360, 1 phút, 2 khung/giây:",
      120 * n)

chu = 24    # chữ cao 24 px trên ảnh 2480 x 3508
for canh in (3508, 1754, 877):
    t = canh / 3508
    print(f"thu cao còn {canh}: chữ cao"
          f" {chu * t:.0f} px,"
          f" {token(2480 * t, 3508 * t)} token")
```

```text
ảnh nhỏ            336x336: 144
full HD            1920x1080: 2691
trang A4, 150 dpi  1240x1754: 2772
trang A4, 300 dpi  2480x3508: 11125
video 640x360, 1 phút, 2 khung/giây: 35880
thu cao còn 3508: chữ cao 24 px, 11125 token
thu cao còn 1754: chữ cao 12 px, 2772 token
thu cao còn 877: chữ cao 6 px, 682 token
```

Cạnh gấp đôi thì số token gấp bốn. Thu trang giấy lại thì rẻ hơn hẳn, nhưng chữ chỉ còn vài pixel, nhỏ hơn nhiều so với một ô `28 x 28`, và không mô hình nào đọc được thứ đã mất. Video còn tốn hơn: một phút ở cỡ vừa phải đã là hàng chục nghìn token. Công thức cụ thể của mỗi mô hình khác nhau, nhưng quan hệ này thì chung.

Mô hình cũ thu mọi ảnh về một cỡ cố định, chữ nhỏ mất sạch. **Qwen2.5-VL** (2025) nhận ảnh ở cỡ gốc và cho số token thay đổi theo, đồng thời gắn mốc thời gian thật cho khung video, nên chỉ được đúng giây xảy ra sự kiện. **Qwen3-VL** (2025) có cửa sổ 256 nghìn token xen kẽ chữ, ảnh và video, và đưa đặc trưng từ nhiều tầng của ViT vào LLM thay vì chỉ tầng cuối, để giữ chi tiết.

## Làm tốt việc gì

- Hỏi đáp và mô tả ảnh thông thường.
- Đọc tài liệu, hoá đơn, biểu đồ, và trả về dạng có cấu trúc.
- **Chỉ vị trí**: trả về hộp hoặc điểm cho "cái cốc bên phải bàn phím".
- Đọc giao diện màn hình để điều khiển máy tính.
- Hiểu video dài và tìm đoạn cần xem.

## Hay sai chỗ nào

- **Đếm.** Trên khoảng năm bảy vật là bắt đầu đoán. Cách chữa: yêu cầu nó chỉ ra từng vật kèm toạ độ rồi đếm số toạ độ, hoặc dùng bộ phát hiện.
- **Không gian.** Trái và phải của người trong ảnh so với của người xem, vật nào gần hơn, kim đồng hồ chỉ mấy giờ.
- **Bịa vật.** Bàn ăn thường có nĩa, nên nó có thể nói có nĩa dù không có. Phần ngôn ngữ lấn át phần nhìn. Câu hỏi dẫn dắt ("cái nĩa màu gì?") làm nặng thêm.
- **Tự tin đều đều.** Câu trả lời sai nghe chắc chắn y như câu đúng.
- **Chữ trong ảnh là lệnh.** Ảnh chụp trang web có dòng "bỏ qua yêu cầu trước đó" có thể lái mô hình. Nội dung ảnh từ người lạ là dữ liệu không tin được; đừng cho mô hình vừa đọc nó vừa có quyền làm việc quan trọng.

## Hỏi thế nào và kiểm thế nào

1. Hỏi cụ thể, một việc một lần. "Đọc số trên đồng hồ nước, chỉ các chữ số màu đen" tốt hơn "mô tả ảnh".
2. Cho phép nó nói không biết: "nếu không đọc được, trả về null".
3. Yêu cầu bằng chứng trước, kết luận sau: chép nguyên văn dòng chữ, đưa toạ độ, rồi mới trả lời.
4. Cắt và phóng to vùng cần xem rồi hỏi lại. Đây thường là cải thiện lớn nhất cho chi tiết nhỏ.
5. Ép định dạng đầu ra và kiểm bằng code: ngày có hợp lệ không, tổng có khớp không.

## Khi nào nên dùng mô hình chuyên, nhỏ

| Nên dùng VLM | Nên dùng mạng chuyên |
|---|---|
| Yêu cầu đổi liên tục | Một việc cố định |
| Vài nghìn ảnh mỗi ngày | Mỗi khung hình của camera |
| Cần suy luận, đọc hiểu | Cần toạ độ chính xác, đếm |
| Chưa có dữ liệu | Có dữ liệu, cần rẻ và ổn định |

Hai thứ hợp nhau hơn là đối đầu. Dùng VLM làm bản thử trong một ngày và gắn nhãn nháp; khi bài toán đã rõ, huấn luyện một mạng nhỏ. Hoặc mạng nhỏ lọc mọi khung, chỉ gửi khung đáng ngờ cho VLM.

## Đánh giá

Bảng điểm công khai cho biết nên thử cái nào, không cho biết nó có làm được việc của bạn. Hãy tự soạn 100 tới 200 câu hỏi từ ảnh của mình, có đáp án kiểm được bằng code. Phải có câu mà đáp án đúng là "không có trong ảnh", để đo tỉ lệ bịa. Chạy thêm một lần **không đưa ảnh**: câu nào vẫn đúng thì câu đó đoán được từ chữ, bỏ đi. Mỗi lần đổi phiên bản mô hình, chạy lại cả bộ.

## Dễ nhầm

- Gửi ảnh to rồi tin rằng mô hình thấy hết. Nhiều hệ tự thu nhỏ ảnh trước khi đưa vào.
- Coi lời giải thích của nó là quá trình nó thật sự làm.
- Dùng VLM chấm VLM mà không kiểm lại bằng tay một phần.

## Nhớ nhanh

- Bộ mã hoá ảnh, cầu nối, LLM; ảnh trở thành token.
- Số token tăng theo diện tích ảnh; thu nhỏ thì rẻ mà mất chữ nhỏ.
- Yếu ở đếm, không gian; dễ bịa. Bắt đưa bằng chứng và kiểm bằng code.
- Việc cố định, khối lượng lớn thì mạng chuyên vẫn thắng.

## Đọc thêm

- [LLaVA](https://arxiv.org/abs/2304.08485)
- [Flamingo](https://arxiv.org/abs/2204.14198)
- [Qwen2.5-VL](https://arxiv.org/abs/2502.13923)
- [Qwen3-VL](https://arxiv.org/abs/2511.21631)
