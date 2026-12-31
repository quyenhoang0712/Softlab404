---
title: "Từ chữ ra ảnh, và điều khiển nó"
---
Bài 38 vẽ được một ảnh nào đó giống dữ liệu. Nhưng bạn muốn "một con mèo cam đội nón lá, tranh màu nước", và muốn nó ngồi đúng tư thế trong bản phác của mình. Bài này thêm ba thứ: làm cho rẻ, làm cho nghe lời, và đo xem có tốt không.

## Latent diffusion: làm trong không gian nén

Ảnh `512 x 512 x 3` có gần 800 nghìn số, chạy mạng vài chục lần trên đó rất đắt. Phần lớn số ấy chỉ mô tả vân nhỏ mà mắt ít để ý.

**Latent diffusion** (2021), nền của Stable Diffusion, tách làm hai:

```text
ảnh 512x512x3 --[mã hoá VAE]--> z 64x64x4
                diffusion chạy ở đây
z sạch       --[giải mã VAE]--> ảnh 512x512x3

786,432 số -> 16,384 số: ít hơn 48 lần
```

Bộ nén lo chi tiết vụn, diffusion lo nội dung. Cái giá là những gì bộ nén làm mất thì không lấy lại được: chữ nhỏ và mặt người ở xa hay méo một phần vì vậy.

## Đưa chữ vào

Câu lệnh qua một bộ mã hoá chữ (như phần chữ của CLIP, hoặc một mô hình ngôn ngữ) thành dãy vector. Trong mạng khử nhiễu có thêm các lớp **cross-attention**: Q đến từ vị trí trong ảnh, K và V đến từ các từ. Mỗi vùng ảnh hỏi "từ nào nói về tôi?". Vùng ở đầu con mèo lấy thông tin từ "nón lá".

## Classifier-free guidance

Chỉ đưa chữ vào thôi thì ảnh ra hợp với câu nhưng khá hờ hững. **Classifier-free guidance** (2022) khuếch đại ảnh hưởng của chữ. Lúc học, thỉnh thoảng bỏ trống câu lệnh, nên một mạng biết đoán cả khi có và không có chữ. Lúc vẽ, chạy cả hai rồi đi quá đà theo hướng khác nhau:

```text
e = e_rong + w * (e_chu - e_rong)
w = 1 : như bình thường
w = 7 : đẩy mạnh theo chữ
```

`w` lớn thì ảnh nghe lời hơn nhưng kém đa dạng, màu gắt, chi tiết cháy. Mỗi bước tốn hai lần chạy mạng. Thay câu rỗng bằng những thứ **không muốn** ("mờ, thừa ngón") là có câu lệnh phủ định.

Trong một chiều, với hai phân phối Gauss, ta tính được chính xác hướng đi nên thấy rõ tác dụng của `w` mà không cần mạng:

```python
import numpy as np

rng = np.random.default_rng(0)

# "mọi ảnh" ~ N(0, 2^2); "ảnh hợp với chữ" ~ N(2, 1)
def eps(x, a, m, s):
    # nhiễu tối ưu khi dữ liệu là Gauss(m, s^2)
    v = a * s * s + 1 - a
    return np.sqrt(1 - a) * (x - np.sqrt(a) * m) / v

A = np.cos(np.linspace(1.55, 0.02, 200)) ** 2
for w in (0, 1, 3, 7):
    x = rng.normal(size=20000)
    for a, b in zip(A[:-1], A[1:]):
        e0 = eps(x, a, 0, 2)
        e = e0 + w * (eps(x, a, 2, 1) - e0)
        x0 = (x - np.sqrt(1 - a) * e) / np.sqrt(a)
        x = np.sqrt(b) * x0 + np.sqrt(1 - b) * e
    print(f"w={w}: trung bình {x.mean():5.2f},"
          f" độ lệch {x.std():.2f}")

def fid1(p, q):
    return ((p.mean() - q.mean()) ** 2
            + (p.std() - q.std()) ** 2)

that = rng.normal(2, 1, 50000)
bo = {"giống hệt     ": rng.normal(2, 1, 50000),
      "lệch chỗ      ": rng.normal(2.5, 1, 50000),
      "kém đa dạng   ": rng.normal(2, 0.4, 50000),
      "hai cụm ở 1, 3": rng.choice([1., 3.], 50000)}
for ten, x in bo.items():
    print(f"FID một chiều, {ten}:"
          f" {fid1(that, x):.3f}")
for n in (10, 100, 10000):
    v = [fid1(that, rng.normal(2, 1, n))
         for _ in range(200)]
    print(f"cùng phân phối, chỉ {n} mẫu:"
          f" {np.mean(v):.4f}")
```

```text
w=0: trung bình  0.01, độ lệch 1.98
w=1: trung bình  1.96, độ lệch 1.00
w=3: trung bình  2.97, độ lệch 0.25
w=7: trung bình  2.89, độ lệch 0.01
FID một chiều, giống hệt     : 0.000
FID một chiều, lệch chỗ      : 0.252
FID một chiều, kém đa dạng   : 0.364
FID một chiều, hai cụm ở 1, 3: 0.000
cùng phân phối, chỉ 10 mẫu: 0.1776
cùng phân phối, chỉ 100 mẫu: 0.0131
cùng phân phối, chỉ 10000 mẫu: 0.0002
```

`w = 1` cho đúng phân phối "ảnh hợp với chữ". Tăng `w` thì mẫu bị đẩy vượt khỏi trung bình 2 và co cụm lại, đa dạng gần như biến mất. Phần FID có một bẫy: tập chỉ gồm hai giá trị 1 và 3 được điểm hoàn hảo, vì nó có cùng trung bình và phương sai với dữ liệu thật dù hình dạng khác hẳn. Và cùng một phân phối, ít mẫu thì FID cao hơn hẳn.

## DiT: bỏ U-Net

**DiT** (2022) cắt `z` thành patch và dùng Transformer thay U-Net. Kết quả đáng chú ý không phải là một mẹo mà là một quy luật: càng nhiều phép tính, FID càng thấp, đều đặn. Biết chắc "to hơn thì tốt hơn" khiến người ta dám đầu tư mô hình lớn. Tới cuối 2026, phần lớn mô hình sinh ảnh và video lớn đi theo hướng này.

## Điều khiển bằng hình

Chữ không tả được chính xác bố cục. **ControlNet** (2023) nhận thêm một ảnh điều kiện: nét vẽ, bản đồ độ sâu, bộ xương tư thế, mặt nạ phân đoạn. Nó khoá mô hình gốc, chép phần mã hoá ra một bản sao để học, rồi nối bản sao trở lại qua các lớp tích chập **khởi tạo bằng 0**. Vì bằng 0 nên lúc đầu mô hình y hệt bản gốc, không gì bị phá; ảnh hưởng lớn dần khi học.

Hai cách không cần huấn luyện:

- **img2img**: thêm nhiễu tới mức vừa phải vào ảnh có sẵn rồi khử. Nhiễu ít thì giữ gần nguyên, nhiễu nhiều thì đổi mạnh.
- **Inpainting**: chỉ vẽ lại vùng được tô. Ở mỗi bước, phần ngoài được thay bằng ảnh gốc đã thêm nhiễu ở đúng mức đó. Bản được huấn luyện riêng cho việc này khớp mép tốt hơn.

## Dạy nó một thứ riêng

**DreamBooth** (2022) dạy mô hình nhận ra đúng con chó của bạn từ vài tấm ảnh, bằng cách gắn nó với một từ hiếm: "a [V] dog". Nguy cơ là mô hình quên các con chó khác, con nào cũng thành chó của bạn. Nó tránh bằng cách học xen với ảnh chó thường do chính mô hình gốc sinh ra. **LoRA** ở bài 20 làm việc này nhẹ hơn: chỉ lưu phần chênh nhỏ, đổi phong cách bằng cách đổi file.

## Đo thế nào

- **FID** (2017): đưa ảnh thật và ảnh sinh qua một mạng Inception, coi mỗi bên là một Gauss nhiều chiều, đo khoảng cách hai Gauss. Thấp là tốt. Bắt được cả "không thật" lẫn "kém đa dạng".
- **Điểm CLIP**: độ giống giữa ảnh và câu lệnh. Mang theo mọi điểm mù của CLIP: đếm, vị trí.
- **Người chấm**: đặt hai ảnh cạnh nhau, hỏi thích cái nào. Đắt, nhưng vẫn là thước đáng tin nhất.

Giới hạn của FID: phụ thuộc số ảnh (ít ảnh thì cao giả), chỉ nhìn trung bình và phương sai, dùng mạng học trên ImageNet nên không rành ảnh anime hay ảnh y tế, và không biết ảnh có hợp với câu hay không. Chỉ so FID khi cùng số ảnh, cùng code tính, cùng tập thật.

## Ảnh giả, bản quyền, dấu nguồn gốc

Công cụ này vẽ được người thật làm việc họ không làm. Có ba lớp phòng: mô hình từ chối yêu cầu xấu, **đánh dấu chìm** vào pixel lúc sinh, và **thông tin nguồn gốc có chữ ký** đi kèm file ghi rõ ảnh từ đâu và đã sửa gì. Cả ba đều vượt qua được: dấu chìm có thể bị phá, thông tin kèm file mất khi chụp màn hình. Bộ phát hiện ảnh giả thì hay sai với mô hình mới. Vì vậy đừng coi "không thấy dấu" là bằng chứng ảnh thật.

Về dữ liệu học và phong cách nghệ sĩ, luật mỗi nơi mỗi khác và còn đang đổi. Khi làm sản phẩm, hãy biết mô hình học từ đâu, giấy phép cho làm gì, và đừng dùng ảnh người khác để tinh chỉnh khi chưa được phép.

## Dễ nhầm

- Tăng `w` thật cao để ảnh "đẹp hơn". Thường là gắt và giống nhau hơn.
- Dùng LoRA hay ControlNet của mô hình này cho mô hình gốc khác.
- So FID tính trên 1 nghìn ảnh với FID tính trên 50 nghìn ảnh.

## Nhớ nhanh

- Latent diffusion: nén bằng VAE, diffusion trong không gian nhỏ, giải nén.
- Chữ vào bằng cross-attention; guidance `e = e_rong + w * (e_chu - e_rong)` đổi đa dạng lấy nghe lời.
- ControlNet cho bố cục, DreamBooth và LoRA cho chủ thể và phong cách.
- FID đo phân phối, không đo ảnh có đúng câu lệnh hay không.

## Đọc thêm

- [Latent Diffusion](https://arxiv.org/abs/2112.10752)
- [Classifier-Free Guidance](https://arxiv.org/abs/2207.12598)
- [ControlNet](https://arxiv.org/abs/2302.05543)
- [DiT](https://arxiv.org/abs/2212.09748)
