import type { QuizBankItem } from '../types'

/** Hand-written questions for Computer Vision, lessons 1-25 (3 per lesson). */
export const CV_QUIZ_1: readonly QuizBankItem[] = [
  // Lesson 1: Dạy máy nhìn: bài toán và vì sao khó
  {
    lesson: 1,
    question: {
      vi: 'Vì sao so khớp hai ảnh bằng cách trừ trực tiếp từng pixel rất dễ nhận nhầm vật thể?',
      en: 'Why does subtracting raw pixel values directly often misclassify the same object?',
    },
    choices: [
      {
        vi: 'Hàm trừ pixel bỏ qua kênh màu nên mất hết hình dạng vật',
        en: 'Pixel subtraction drops colour and loses the object shape',
      },
      {
        vi: 'Dịch vật 1 pixel hay đổi sáng làm sai số vượt vật khác',
        en: 'A 1-pixel shift or light change exceeds a different object',
      },
      {
        vi: 'Mảng số ảnh thay đổi thứ tự hàng mỗi lần chụp lại cảnh',
        en: 'Image arrays reorder pixel rows on every new capture',
      },
    ],
    answer: 1,
    why: {
      vi: 'Dịch chữ thập 1 pixel hay tăng sáng làm MAE và L2 lớn hơn khoảng cách tới ô vuông đặc, nên cần biểu diễn bền vững.',
      en: 'Shifting a cross by 1 pixel or brightening raises MAE and L2 above a solid square, so robust features are needed.',
    },
  },
  {
    lesson: 1,
    question: {
      vi: 'Bài toán nào phù hợp khi cần tách mặt đường và vỉa hè bám sát đường viền từng pixel?',
      en: 'Which vision task fits separating road from sidewalk along exact pixel boundaries?',
    },
    choices: [
      {
        vi: 'Phân đoạn để gán nhãn lớp chi tiết cho từng điểm ảnh',
        en: 'Segmentation to assign a class label to every single pixel',
      },
      {
        vi: 'Phát hiện vật thể để khoanh hộp chữ nhật quanh toàn ảnh',
        en: 'Object detection to draw rectangular boxes around scenes',
      },
      {
        vi: 'Phân loại để gán một nhãn chung cho cả bức ảnh đầu vào',
        en: 'Classification to assign one shared label to the whole image',
      },
    ],
    answer: 0,
    why: {
      vi: 'Phân đoạn gán nhãn tới từng pixel theo đường viền, còn phát hiện chỉ vẽ hộp chữ nhật và phân loại gán một nhãn toàn ảnh.',
      en: 'Segmentation labels every pixel along contours, while detection only outputs boxes and classification gives one image label.',
    },
  },
  {
    lesson: 1,
    question: {
      vi: 'Vì sao một chiếc xe đồ chơi gần ống kính có thể to trên ảnh bằng xe tải thật ở xa?',
      en: 'Why can a toy car near the lens appear as large in an image as a distant truck?',
    },
    choices: [
      {
        vi: 'Cảm biến tự phóng to những vật có độ tương phản bề mặt cao',
        en: 'Sensors automatically magnify objects with high contrast',
      },
      {
        vi: 'Ánh sáng ngoài trời làm đường viền vật gần bị loe rộng ra',
        en: 'Outdoor lighting spreads out the borders of nearby objects',
      },
      {
        vi: 'Chiếu 3D xuống mặt ảnh 2D làm mất thông tin độ sâu Z',
        en: 'Projecting 3D onto a 2D image loses the depth coordinate Z',
      },
    ],
    answer: 2,
    why: {
      vi: 'Máy ảnh ép toạ độ X, Y, Z xuống mặt phẳng x, y khiến chiều sâu Z bị mất, nên kích thước trên ảnh không phản ánh cỡ thật.',
      en: 'Cameras flatten X, Y, Z onto a 2D x, y plane, discarding depth Z so apparent image size alone cannot reveal real scale.',
    },
  },

  // Lesson 2: Ảnh là một mảng số
  {
    lesson: 2,
    question: {
      vi: 'Cộng thêm 100 vào pixel uint8 có giá trị 200 bằng toán tử + của NumPy sẽ ra kết quả gì?',
      en: 'Adding 100 to a uint8 pixel of value 200 using NumPy + yields what result?',
    },
    choices: [
      {
        vi: 'Kẹp cứng ở mức sáng tối đa 255 như hàm cv2.add của OpenCV',
        en: 'Clamped at the maximum value 255, just like OpenCV cv2.add',
      },
      {
        vi: 'Tự đổi mảng sang kiểu float32 để giữ nguyên tổng là 300',
        en: 'Upcast automatically to float32 to preserve the sum of 300',
      },
      {
        vi: 'Tràn số quay vòng theo mô-đun 256 thành giá trị tối 44',
        en: 'Wraps around modulo 256, dropping to a dark value of 44',
      },
    ],
    answer: 2,
    why: {
      vi: 'Cộng trực tiếp trên uint8 trong NumPy bị tràn số quay vòng theo 256 (300 mod 256 = 44); cần dùng cv2.add hoặc ép kiểu rồi clip.',
      en: 'Direct NumPy uint8 addition wraps modulo 256 (300 mod 256 = 44); use cv2.add or cast to a wider type and clip.',
    },
  },
  {
    lesson: 2,
    question: {
      vi: 'Vì sao không được dùng reshape để đổi lô ảnh từ khuôn NHWC sang khuôn NCHW cho PyTorch?',
      en: 'Why must reshape not be used to convert an image batch from NHWC to NCHW?',
    },
    choices: [
      {
        vi: 'reshape giữ nguyên dãy ô nhớ nên cắt trộn hàng thành sọc',
        en: 'reshape keeps memory order and scrambles rows into stripes',
      },
      {
        vi: 'reshape tự động đổi thứ tự kênh màu từ BGR sang chuẩn RGB',
        en: 'reshape automatically swaps channel order from BGR to RGB',
      },
      {
        vi: 'reshape luôn tạo bản sao toàn bộ lô ảnh gây tràn bộ nhớ',
        en: 'reshape always deep-copies the full batch and wastes memory',
      },
    ],
    answer: 0,
    why: {
      vi: 'reshape không hoán vị trục mà đọc thẳng dãy byte cũ, làm hỏng cấu trúc không gian; phải dùng transpose hoặc permute.',
      en: 'reshape reinterprets flat memory without permuting axes, corrupting spatial layout; use transpose or permute instead.',
    },
  },
  {
    lesson: 2,
    question: {
      vi: 'Vì sao tuyệt đối không nên lưu mặt nạ nhãn phân đoạn bằng định dạng JPEG?',
      en: 'Why should segmentation label masks never be saved in JPEG format?',
    },
    choices: [
      {
        vi: 'JPEG chỉ hỗ trợ ảnh ba kênh nên không lưu được ảnh một kênh',
        en: 'JPEG only supports three channels, so it cannot save one',
      },
      {
        vi: 'Nén mất mát tạo giá trị trung gian ở biên, sinh lớp giả',
        en: 'Lossy compression alters edge labels into fake class IDs',
      },
      {
        vi: 'JPEG chiếm nhiều RAM hơn PNG sau khi giải mã thành mảng số',
        en: 'JPEG uses much more RAM than PNG once decoded to an array',
      },
    ],
    answer: 1,
    why: {
      vi: 'Nén mất mát của JPEG làm nhòe ranh giới giữa mã lớp 1 và 3 thành giá trị 2, tạo ra lớp vật thể giả; hãy dùng PNG.',
      en: 'JPEG lossy compression blends class IDs like 1 and 3 along edges into 2, inventing bogus classes; use lossless PNG.',
    },
  },

  // Lesson 3: Máy ảnh: từ thế giới 3D xuống ảnh 2D
  {
    lesson: 3,
    question: {
      vi: 'Theo mô hình lỗ kim, đẩy tấm bảng phẳng ra xa camera gấp đôi làm số pixel phủ nó đổi ra sao?',
      en: 'Under the pinhole model, doubling a flat board distance changes its pixel area how?',
    },
    choices: [
      {
        vi: 'Giảm một nửa vì chỉ có chiều rộng ảnh chia cho độ sâu Z',
        en: 'Drops by half because only image width divides by depth Z',
      },
      {
        vi: 'Còn một phần tư vì cả chiều rộng và chiều cao đều giảm nửa',
        en: 'Drops to one quarter as both width and height halve',
      },
      {
        vi: 'Không đổi nếu giữ nguyên điểm chính (cx, cy) ở tâm bức ảnh',
        en: 'Unchanged if the principal point (cx, cy) stays centred',
      },
    ],
    answer: 1,
    why: {
      vi: 'Cả x và y đều chia cho Z nên khi Z tăng gấp đôi, rộng và cao giảm một nửa, làm tổng số pixel phủ vật chỉ còn 1/4.',
      en: 'Both x and y divide by Z, so doubling Z halves width and height, leaving only one quarter of the original pixels.',
    },
  },
  {
    lesson: 3,
    question: {
      vi: 'Khi chụp vật chuyển động nhanh trong phòng tối, tăng ISO để rút ngắn màn trập phải đánh đổi điều gì?',
      en: 'When shooting fast motion in dim light, raising ISO for a faster shutter trades off what?',
    },
    choices: [
      {
        vi: 'Độ sâu trường ảnh mỏng đi khiến cả vật chính cũng bị mờ',
        en: 'Depth of field shrinks so the main subject also turns blurry',
      },
      {
        vi: 'Góc nhìn ngang bị thu hẹp lại như khi đổi sang tiêu cự dài',
        en: 'Horizontal FOV narrows just like using a longer focal length',
      },
      {
        vi: 'Nhiễu tăng theo vì ISO chỉ khuếch đại tín hiệu điện có sẵn',
        en: 'Noise increases because ISO only amplifies existing signal',
      },
    ],
    answer: 2,
    why: {
      vi: 'ISO không thu thêm hạt ánh sáng thật mà chỉ khuếch đại điện tử tín hiệu đã đo, nên nhiễu tăng cùng độ sáng.',
      en: 'ISO adds no real photons and only amplifies the recorded electrical signal, boosting noise along with brightness.',
    },
  },
  {
    lesson: 3,
    question: {
      vi: 'Vì sao cảm biến rolling shutter làm cột điện thẳng bị nghiêng chéo khi lia máy ảnh nhanh?',
      en: 'Why does a rolling shutter sensor make straight poles slant when panning a camera fast?',
    },
    choices: [
      {
        vi: 'Các hàng pixel được quét lần lượt ở những thời điểm khác',
        en: 'Sensor rows are scanned sequentially at different times',
      },
      {
        vi: 'Thấu kính góc rộng bẻ cong các tia sáng ở hai bên rìa ảnh',
        en: 'Wide-angle lenses bend light rays near the outer image edges',
      },
      {
        vi: 'Bước demosaic nội suy sai màu trên những đường sọc dọc mảnh',
        en: 'Demosaicing misinterpolates colors along thin vertical lines',
      },
    ],
    answer: 0,
    why: {
      vi: 'Rolling shutter đọc từng hàng từ trên xuống, nên khi máy di chuyển, hàng dưới ghi hình muộn hơn hàng trên làm vật bị nghiêng.',
      en: 'Rolling shutter reads rows top-to-bottom, so camera motion shifts lower rows captured later, slanting vertical poles.',
    },
  },

  // Lesson 4: Màu, ánh sáng và histogram
  {
    lesson: 4,
    question: {
      vi: 'Khi lọc vật màu đỏ bằng không gian HSV trong OpenCV, vì sao chỉ lấy dải H từ 0 đến 10 vẫn bị sót?',
      en: 'When filtering red objects in OpenCV HSV, why does taking only H from 0 to 10 miss pixels?',
    },
    choices: [
      {
        vi: 'Màu đỏ vắt qua mốc 0 nên còn trải ở đầu cao 170 đến 179',
        en: 'Red wraps around 0, so pinkish reds sit at 170 to 179',
      },
      {
        vi: 'Kênh H bị phụ thuộc độ sáng nên màu đỏ dưới bóng râm đổi H',
        en: 'Channel H tracks brightness, so shadowed red shifts its hue',
      },
      {
        vi: 'OpenCV lưu kênh H theo thứ tự BGR nên phải đảo ngược dải H',
        en: 'OpenCV stores H in BGR order, requiring an inverted H range',
      },
    ],
    answer: 0,
    why: {
      vi: 'Trong OpenCV uint8, vòng màu H chạy 0..179 và màu đỏ nằm vắt qua mốc 0, nên cần gộp cả đoạn thấp 0..10 và đoạn cao 170..179.',
      en: 'In OpenCV uint8, H spans 0..179 with red crossing 0, so both 0..10 and 170..179 must be combined.',
    },
  },
  {
    lesson: 4,
    question: {
      vi: 'Điều gì xảy ra nếu lấy trung bình trực tiếp các giá trị uint8 sRGB để thu nhỏ ảnh bàn cờ đen trắng?',
      en: 'What happens if you average raw uint8 sRGB values when downscaling a black-white checkerboard?',
    },
    choices: [
      {
        vi: 'Vùng pha trộn sáng hơn năng lượng thật do tràn số ở kênh lục',
        en: 'Blended areas look brighter than reality from green overflow',
      },
      {
        vi: 'Các ô xám sinh ra giữ đúng một nửa độ sáng vật lý khi hiện',
        en: 'Resulting gray pixels preserve half the true physical light',
      },
      {
        vi: 'Ảnh hiển thị tối hơn độ sáng thật vì sRGB đã nén phi tuyến',
        en: 'The displayed image is darker than true light due to gamma',
      },
    ],
    answer: 2,
    why: {
      vi: 'sRGB nén phi tuyến bằng mũ 1/2.2; trung bình 127.5 phát ra màn hình chỉ còn mức sáng vật lý 0.5^2.2 = 0.22 thay vì 0.5.',
      en: 'sRGB uses a nonlinear 1/2.2 gamma; averaging to 127.5 displays at 0.5^2.2 = 0.22 physical light instead of 0.5.',
    },
  },
  {
    lesson: 4,
    question: {
      vi: 'Vì sao nên chạy CLAHE trên kênh L của Lab thay vì cân bằng histogram toàn cục từng kênh R, G, B?',
      en: 'Why run CLAHE on Lab channel L instead of global histogram equalization on R, G, B separately?',
    },
    choices: [
      {
        vi: 'Kênh L chạy nhanh hơn ba lần nhưng luôn cho cùng tông màu',
        en: 'Channel L is three times faster while keeping identical hues',
      },
      {
        vi: 'Giữ nguyên tông màu, tăng tương phản cục bộ và kìm nhiễu',
        en: 'Preserves hue, boosts local contrast, and limits flat noise',
      },
      {
        vi: 'Cân bằng từng kênh RGB chỉ hoạt động được trên ảnh 16 bit',
        en: 'Per-channel RGB equalization only works on 16-bit images',
      },
    ],
    answer: 1,
    why: {
      vi: 'Kéo giãn rời R, G, B làm lệch màu, còn CLAHE trên kênh L xử lý từng ô nhỏ với clipLimit nên giữ màu và tránh phóng đại nhiễu.',
      en: 'Equalizing R, G, B separately shifts colors; CLAHE on L enhances local tiles with clipLimit, keeping hue and curbing noise.',
    },
  },

  // Lesson 5: Lọc ảnh: làm mờ, khử nhiễu, làm nét
  {
    lesson: 5,
    question: {
      vi: 'Tách nhân lọc Gauss 9x9 thành hai lượt lọc một chiều 1x9 và 9x1 mang lại lợi ích gì?',
      en: 'What is the benefit of splitting a 9x9 Gaussian kernel into sequential 1x9 and 9x1 1D passes?',
    },
    choices: [
      {
        vi: 'Giữ cạnh sắc hơn hẳn mà không làm nhòe ranh giới vật thể',
        en: 'Preserves sharp edges without blurring object boundaries',
      },
      {
        vi: 'Giảm từ 81 còn 18 phép tính mỗi pixel mà kết quả như cũ',
        en: 'Cuts cost from 81 to 18 ops per pixel with identical output',
      },
      {
        vi: 'Xóa sạch được nhiễu muối tiêu vốn làm hỏng lọc Gauss 2D',
        en: 'Eliminates salt-and-pepper noise that defeats 2D Gaussian',
      },
    ],
    answer: 1,
    why: {
      vi: 'Nhân Gauss tách được giúp hạ chi phí từ K^2 xuống 2*K phép tính mỗi pixel (81 còn 18 với K=9) mà kết quả toán học như nhau.',
      en: 'Separability lowers cost from K^2 to 2*K operations per pixel (81 down to 18 for K=9) with the same result.',
    },
  },
  {
    lesson: 5,
    question: {
      vi: 'Bộ lọc nào hợp nhất để xóa nhiễu muối tiêu rời rạc mà không làm loang chấm trắng đen sang hàng xóm?',
      en: 'Which filter best removes isolated salt-and-pepper noise without smearing dots into neighbors?',
    },
    choices: [
      {
        vi: 'Lọc Gauss vì trọng số hình chuông ưu tiên điểm ngay tâm',
        en: 'Gaussian blur since bell weights favor the center pixel',
      },
      {
        vi: 'Lọc song phương vì nó bỏ qua các điểm khác biệt độ sáng',
        en: 'Bilateral filter since it ignores pixels of different light',
      },
      {
        vi: 'Lọc trung vị vì hạt 0 và 255 bị đẩy ra hai đầu khi sắp xếp',
        en: 'Median filter since 0 and 255 outliers move to sorted ends',
      },
    ],
    answer: 2,
    why: {
      vi: 'Lọc trung vị sắp xếp cửa sổ rồi lấy số giữa nên loại bỏ hẳn hạt 0, 255; lọc Gauss làm loang hạt còn song phương tưởng nhầm là biên.',
      en: 'Median filtering sorts the window and picks the middle value, discarding 0 and 255 dots; Gaussian smears and bilateral keeps them.',
    },
  },
  {
    lesson: 5,
    question: {
      vi: 'Khi tăng hệ số alpha quá lớn trong mặt nạ làm nét I + alpha * (I - B), vấn đề nào sẽ xuất hiện?',
      en: 'What problem occurs when alpha is set too large in unsharp masking I + alpha * (I - B)?',
    },
    choices: [
      {
        vi: 'Phóng đại nhiễu hạt và tạo viền halo giả dọc theo các biên',
        en: 'Amplifies pixel noise and creates halo artifacts at edges',
      },
      {
        vi: 'Khôi phục được cả các chi tiết thật đã mất khi chụp bị mờ',
        en: 'Recovers true fine details that were lost to optical blur',
      },
      {
        vi: 'Làm giảm tương phản dọc biên vì điểm sáng bị kéo tối đi',
        en: 'Reduces edge contrast by pulling bright border pixels down',
      },
    ],
    answer: 0,
    why: {
      vi: 'Mặt nạ làm nét không khôi phục chi tiết đã mất mà chỉ phóng đại hiệu I - B, nên alpha lớn sẽ thổi phồng nhiễu và sinh viền halo.',
      en: 'Unsharp masking cannot restore lost detail; it boosts I - B, so a large alpha exaggerates noise and creates edge halos.',
    },
  },
  {
    lesson: 6,
    question: {
      vi: 'Vì sao nên làm mờ Gauss trước khi lấy đạo hàm để tìm cạnh?',
      en: 'Why blur with a Gaussian before taking derivatives to find edges?',
    },
    choices: [
      {
        vi: 'Sobel chỉ nhận ảnh đã qua lọc Gauss làm đầu vào',
        en: 'Sobel only accepts images that went through a Gaussian',
      },
      {
        vi: 'Ảnh mờ có nhiều cạnh thật hơn ảnh gốc',
        en: 'A blurred image has more true edges than the original',
      },
      {
        vi: 'Đạo hàm khuếch đại nhiễu hạt thành cạnh giả',
        en: 'Derivatives amplify grain noise into false edges',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nhiễu là thay đổi gấp giữa các pixel cạnh nhau nên đạo hàm phóng nó lên; làm mờ trước để còn lại cạnh thật.',
      en: 'Noise is a sharp change between neighbours, which derivatives blow up; blurring first leaves the real edges.',
    },
  },
  {
    lesson: 6,
    question: {
      vi: 'Điều gì xảy ra khi xuất thẳng kết quả Sobel sang kiểu CV_8U?',
      en: 'What happens when Sobel output is written straight to CV_8U?',
    },
    choices: [
      {
        vi: 'Ảnh kết quả bị xoay đi đúng chín mươi độ',
        en: 'The whole result is rotated by exactly ninety degrees',
      },
      {
        vi: 'Các cạnh đi từ sáng sang tối bị mất',
        en: 'Edges going from bright to dark are lost',
      },
      {
        vi: 'Nhiễu hạt tự biến mất khỏi kết quả',
        en: 'Grain noise disappears from the result by itself',
      },
    ],
    answer: 1,
    why: {
      vi: 'Cạnh từ sáng sang tối cho đạo hàm âm; kiểu không dấu cắt số âm về 0 nên cả nửa số cạnh biến mất.',
      en: 'A bright-to-dark edge has a negative derivative; an unsigned type clips it to 0, so those edges vanish.',
    },
  },
  {
    lesson: 6,
    question: {
      vi: 'Trong biến đổi Hough, theta = 90 độ ứng với đường thẳng nào?',
      en: 'In the Hough transform, which line has theta = 90 degrees?',
    },
    choices: [
      {
        vi: 'Đường nằm ngang, vì theta là góc của pháp tuyến',
        en: 'A horizontal line, as theta is the angle of the normal',
      },
      {
        vi: 'Đường thẳng đứng, vì theta là góc nghiêng của đường',
        en: 'A vertical line, as theta is the slope of the line',
      },
      {
        vi: 'Đường chéo, vì theta tính từ góc ảnh',
        en: 'A diagonal line, as theta starts at the image corner',
      },
    ],
    answer: 0,
    why: {
      vi: 'Theta đo hướng vuông góc với đường thẳng: pháp tuyến chỉ thẳng xuống thì chính đường thẳng nằm ngang.',
      en: 'Theta measures the direction perpendicular to the line: a normal pointing down means the line is horizontal.',
    },
  },
  {
    lesson: 7,
    question: {
      vi: 'Ảnh nhị phân có nhiều đốm trắng li ti ngoài nền đen. Nên dùng phép nào?',
      en: 'A binary image has tiny white specks on the black background. Which operation fits?',
    },
    choices: [
      {
        vi: 'Phép đóng: giãn rồi co',
        en: 'Closing: dilate, then erode',
      },
      {
        vi: 'Chỉ giãn vài lần liên tiếp',
        en: 'Dilation alone, a few times in a row',
      },
      {
        vi: 'Phép mở: co rồi giãn',
        en: 'Opening: erode, then dilate',
      },
    ],
    answer: 2,
    why: {
      vi: 'Bước co xoá hẳn đốm nhỏ, bước giãn trả lại cỡ cho vật lớn; phép đóng thì dùng để vá lỗ đen bên trong vật.',
      en: 'Eroding wipes out small specks and dilating restores big objects; closing is for filling dark holes inside them.',
    },
  },
  {
    lesson: 7,
    question: {
      vi: 'Trang giấy chụp bị bóng đổ một góc. Vì sao Otsu cho kết quả xấu?',
      en: 'A photographed page has a shadow in one corner. Why does Otsu do badly?',
    },
    choices: [
      {
        vi: 'Otsu chỉ chạy được trên ảnh vuông có cỡ nhỏ',
        en: 'Otsu only runs on small square images',
      },
      {
        vi: 'Một ngưỡng chung không hợp cho cả vùng sáng lẫn vùng tối',
        en: 'One global threshold cannot fit both bright and dark areas',
      },
      {
        vi: 'Otsu cần ảnh màu đủ ba kênh mới tính được ngưỡng',
        en: 'Otsu needs all three colour channels to find a threshold',
      },
    ],
    answer: 1,
    why: {
      vi: 'Otsu chọn đúng một ngưỡng cho cả ảnh; ánh sáng không đều thì cần ngưỡng thích nghi theo từng cửa sổ nhỏ.',
      en: 'Otsu picks a single threshold for the whole image; uneven light needs an adaptive one for each small window.',
    },
  },
  {
    lesson: 7,
    question: {
      vi: 'cv2.connectedComponents trả về n = 9 nhãn. Trong ảnh có bao nhiêu vật?',
      en: 'cv2.connectedComponents returns n = 9 labels. How many objects are in the image?',
    },
    choices: [
      {
        vi: '8 vật, vì một nhãn là của nền',
        en: '8, because one label is the background',
      },
      {
        vi: '9 vật, mỗi nhãn đúng bằng một vật',
        en: '9, each label is exactly one object',
      },
      {
        vi: '10 vật, vì nhãn đếm từ số 0',
        en: '10, because labels are counted from 0',
      },
    ],
    answer: 0,
    why: {
      vi: 'Nhãn 0 luôn dành cho nền nên số vật là n trừ 1.',
      en: 'Label 0 is always the background, so the number of objects is n minus 1.',
    },
  },
  {
    lesson: 8,
    question: {
      vi: 'Vì sao phải làm mờ ảnh trước khi thu nhỏ nhiều lần?',
      en: 'Why blur an image before shrinking it a lot?',
    },
    choices: [
      {
        vi: 'Để ảnh nhỏ có nhiều chi tiết hơn ảnh gốc',
        en: 'To give the small image more detail than the original',
      },
      {
        vi: 'Để giữ nguyên số pixel sau khi thu nhỏ',
        en: 'To keep the same number of pixels after shrinking',
      },
      {
        vi: 'Để bỏ tần số quá cao, tránh vân moiré và răng cưa',
        en: 'To drop frequencies too high to keep, avoiding moiré',
      },
    ],
    answer: 2,
    why: {
      vi: 'Ít mẫu hơn thì chỉ giữ được tần số thấp hơn nửa nhịp lấy mẫu; phần cao hơn sẽ biến thành vân giả.',
      en: 'Fewer samples can only hold frequencies below half the sampling rate; anything higher turns into false patterns.',
    },
  },
  {
    lesson: 8,
    question: {
      vi: 'Đổi cỡ mặt nạ nhãn phân đoạn thì nên dùng nội suy nào?',
      en: 'Which interpolation suits resizing a segmentation label mask?',
    },
    choices: [
      {
        vi: 'INTER_NEAREST, vì mã lớp không được pha trộn',
        en: 'INTER_NEAREST, as class ids must not be mixed',
      },
      {
        vi: 'INTER_LINEAR, vì biên của vật sẽ mượt hơn',
        en: 'INTER_LINEAR, as object borders come out smoother',
      },
      {
        vi: 'INTER_AREA, vì nó tốt cho mọi kiểu thu nhỏ',
        en: 'INTER_AREA, as it is good for any kind of shrinking',
      },
    ],
    answer: 0,
    why: {
      vi: 'Trung bình của lớp 1 và lớp 3 là lớp 2, một lớp không hề có ở đó; lấy láng giềng gần nhất thì không đẻ ra lớp lạ.',
      en: 'The mean of class 1 and class 3 is class 2, which was never there; nearest neighbour invents no classes.',
    },
  },
  {
    lesson: 8,
    question: {
      vi: 'Trong biến đổi Fourier của ảnh, phần nào quyết định vị trí các cạnh?',
      en: 'In an image\'s Fourier transform, which part decides where the edges are?',
    },
    choices: [
      {
        vi: 'Biên độ',
        en: 'The magnitude',
      },
      {
        vi: 'Pha',
        en: 'The phase',
      },
      {
        vi: 'Thành phần một chiều ở tâm phổ',
        en: 'The constant term at the centre',
      },
    ],
    answer: 1,
    why: {
      vi: 'Ghép biên độ của ảnh này với pha của ảnh kia, mắt ta vẫn nhận ra ảnh đã cho pha.',
      en: 'Combine one image\'s magnitude with another\'s phase and you recognise the one that gave the phase.',
    },
  },
  {
    lesson: 9,
    question: {
      vi: 'Vì sao góc là điểm mốc tốt hơn một điểm nằm trên cạnh thẳng?',
      en: 'Why is a corner a better landmark than a point on a straight edge?',
    },
    choices: [
      {
        vi: 'Góc luôn luôn sáng hơn mọi điểm nằm trên cạnh thẳng',
        en: 'A corner is always brighter than any point on an edge',
      },
      {
        vi: 'Trượt theo hướng nào thì góc cũng trông khác đi',
        en: 'Shift it in any direction and a corner looks different',
      },
      {
        vi: 'Cạnh thẳng không có chút gradient nào để đo',
        en: 'A straight edge has no gradient to measure at all',
      },
    ],
    answer: 1,
    why: {
      vi: 'Dọc theo cạnh thẳng mọi điểm trông như nhau nên vị trí bị mơ hồ; ở góc thì hai hướng đều thay đổi.',
      en: 'Along a straight edge every point looks the same, so position is ambiguous; a corner changes both ways.',
    },
  },
  {
    lesson: 9,
    question: {
      vi: 'So khớp mô tả của ORB thì nên đo bằng khoảng cách nào?',
      en: 'Which distance should be used to match ORB descriptors?',
    },
    choices: [
      {
        vi: 'Cosine, vì mô tả đã được chuẩn hoá',
        en: 'Cosine, as the descriptor is already normalised',
      },
      {
        vi: 'L2, vì mô tả là một vector gồm toàn số thực',
        en: 'L2, as the descriptor is a vector of real numbers',
      },
      {
        vi: 'Hamming, vì mô tả là chuỗi bit',
        en: 'Hamming, as the descriptor is a string of bits',
      },
    ],
    answer: 2,
    why: {
      vi: 'ORB cho 256 bit 0 và 1; đếm số bit khác nhau vừa đúng nghĩa vừa rất nhanh.',
      en: 'ORB gives 256 bits; counting how many differ is both the right meaning and very fast.',
    },
  },
  {
    lesson: 9,
    question: {
      vi: 'Kiểm tra tỉ số Lowe (d1 < r * d2) loại bỏ những cặp khớp nào?',
      en: 'Which matches does Lowe\'s ratio test (d1 < r * d2) throw away?',
    },
    choices: [
      {
        vi: 'Cặp có ứng viên thứ nhì cũng giống gần bằng',
        en: 'Those whose second candidate is almost as good',
      },
      {
        vi: 'Cặp nằm quá xa tâm của bức ảnh',
        en: 'Those that lie too far from the image centre',
      },
      {
        vi: 'Cặp có khoảng cách nhỏ nhất trong cả ảnh',
        en: 'Those with the smallest distance in the image',
      },
    ],
    answer: 0,
    why: {
      vi: 'Trên vân lặp như gạch lát, nhiều chỗ giống hệt nhau; nếu hạng nhì sát hạng nhất thì không biết cái nào đúng.',
      en: 'On repeating texture many places look alike; if the runner-up is that close, you cannot tell which is right.',
    },
  },
  {
    lesson: 10,
    question: {
      vi: 'Khi nào ghép panorama bằng homography dễ bị bóng ma?',
      en: 'When does stitching a panorama with a homography leave ghosts?',
    },
    choices: [
      {
        vi: 'Khi chụp một bức tường phẳng từ nhiều phía',
        en: 'When you shoot a flat wall from several sides',
      },
      {
        vi: 'Khi chỉ xoay máy tại chỗ quanh tâm ống kính',
        en: 'When you only rotate the camera about its centre',
      },
      {
        vi: 'Khi bước ngang trước cảnh có vật gần vật xa',
        en: 'When you step sideways before near and far things',
      },
    ],
    answer: 2,
    why: {
      vi: 'Bước ngang sinh thị sai: vật gần dịch nhiều hơn vật xa nên một phép biến đổi phẳng không khớp cả hai.',
      en: 'Stepping sideways creates parallax: near things shift more than far ones, so one planar mapping cannot fit both.',
    },
  },
  {
    lesson: 10,
    question: {
      vi: 'Ma trận homography 3x3 có bao nhiêu bậc tự do?',
      en: 'How many degrees of freedom does a 3x3 homography have?',
    },
    choices: [
      {
        vi: '6, vì chỉ gồm phép xoay và tịnh tiến',
        en: '6, as it is only rotation and translation',
      },
      {
        vi: '8, vì nhân cả ma trận với một số không đổi gì',
        en: '8, as scaling the whole matrix changes nothing',
      },
      {
        vi: '9, vì ma trận có ba hàng ba cột là đúng chín con số',
        en: '9, as three rows of three columns make exactly nine numbers',
      },
    ],
    answer: 1,
    why: {
      vi: 'Toạ độ thuần nhất bỏ qua tỉ lệ chung nên mất một bậc; vì vậy bốn cặp điểm, tám phương trình là đủ.',
      en: 'Homogeneous coordinates ignore overall scale, which removes one; so four point pairs, eight equations, suffice.',
    },
  },
  {
    lesson: 10,
    question: {
      vi: 'Vì sao khi biến dạng ảnh người ta đi ngược từ ảnh đích về ảnh nguồn?',
      en: 'Why does image warping go backwards, from the target to the source?',
    },
    choices: [
      {
        vi: 'Để pixel đích nào cũng có màu, không bị thủng lỗ',
        en: 'So every target pixel gets a colour and no holes appear',
      },
      {
        vi: 'Để ảnh đích luôn nhỏ hơn ảnh nguồn',
        en: 'So the target is always smaller than the source',
      },
      {
        vi: 'Vì không thể nhân ma trận theo chiều xuôi',
        en: 'Because the matrix cannot be multiplied forwards',
      },
    ],
    answer: 0,
    why: {
      vi: 'Đi xuôi thì nhiều ô đích không ai rơi vào; đi ngược bằng H nghịch đảo thì ô nào cũng hỏi được màu rồi nội suy.',
      en: 'Going forwards leaves target cells nobody lands on; with the inverse each cell looks up its colour.',
    },
  },
  {
    lesson: 11,
    question: {
      vi: 'Với [R | t] của camera, tâm camera trong hệ thế giới nằm ở đâu?',
      en: 'Given a camera\'s [R | t], where is its centre in world coordinates?',
    },
    choices: [
      {
        vi: 'Ở -R^T * t',
        en: 'At -R^T * t',
      },
      {
        vi: 'Ở chính vector t',
        en: 'At the vector t itself',
      },
      {
        vi: 'Ở gốc toạ độ của thế giới',
        en: 'At the origin of the world',
      },
    ],
    answer: 0,
    why: {
      vi: 't cho biết gốc thế giới nằm đâu trong hệ camera; muốn có vị trí camera phải xoay ngược lại và đổi dấu.',
      en: 't says where the world\'s origin is as seen by the camera; for the camera\'s place, rotate back and negate.',
    },
  },
  {
    lesson: 11,
    question: {
      vi: 'Hiệu chỉnh xong mới thu nhỏ ảnh còn một nửa. Phải làm gì với K?',
      en: 'The image is halved after calibration. What must happen to K?',
    },
    choices: [
      {
        vi: 'Chỉ chia đôi vector tịnh tiến t',
        en: 'Halve only the translation vector t',
      },
      {
        vi: 'Chia đôi fx, fy, cx, cy',
        en: 'Halve fx, fy, cx and cy',
      },
      {
        vi: 'Giữ nguyên, K chỉ phụ thuộc ống kính',
        en: 'Keep it, K depends only on the lens',
      },
    ],
    answer: 1,
    why: {
      vi: 'Các số trong K đo bằng pixel nên đổi cỡ ảnh là phải đổi theo; cắt lề thì trừ vào cx, cy.',
      en: 'The numbers in K are measured in pixels, so they scale with the image; cropping shifts cx and cy instead.',
    },
  },
  {
    lesson: 11,
    question: {
      vi: 'Vì sao nên chụp bàn cờ ở nhiều góc nghiêng và sát rìa ảnh?',
      en: 'Why photograph the chessboard at many tilts and near the image edges?',
    },
    choices: [
      {
        vi: 'Để khỏi phải biết bàn cờ có bao nhiêu ô',
        en: 'To avoid having to know how many squares there are',
      },
      {
        vi: 'Để bàn cờ trông to hơn trong tất cả các ảnh',
        en: 'To make the board look bigger in all of the images',
      },
      {
        vi: 'Để tách tiêu cự khỏi độ sâu và đo đúng méo ở rìa',
        en: 'To separate focal length from depth and see distortion',
      },
    ],
    answer: 2,
    why: {
      vi: 'Bàn cờ luôn song song thì lại gần và tăng tiêu cự trông như nhau; còn méo ống kính thì mạnh nhất ở rìa.',
      en: 'Kept parallel, moving closer looks like a longer lens; and lens distortion is strongest at the edges.',
    },
  },
  {
    lesson: 12,
    question: {
      vi: 'Với stereo, vật ở xa gấp 10 lần thì sai số độ sâu tăng cỡ nào?',
      en: 'In stereo, how does depth error grow for an object 10 times farther away?',
    },
    choices: [
      {
        vi: 'Khoảng 10 lần',
        en: 'About 10 times',
      },
      {
        vi: 'Khoảng 100 lần',
        en: 'About 100 times',
      },
      {
        vi: 'Gần như không đổi',
        en: 'It hardly changes',
      },
    ],
    answer: 1,
    why: {
      vi: 'Sai số tỉ lệ với bình phương khoảng cách, vì ở xa một pixel lệch ứng với cả một quãng dài.',
      en: 'Error grows with the square of distance, as far away one pixel of disparity covers a long stretch.',
    },
  },
  {
    lesson: 12,
    question: {
      vi: 'Nắn ảnh (rectify) trước khi so khớp stereo để làm gì?',
      en: 'What is rectification for, before stereo matching?',
    },
    choices: [
      {
        vi: 'Để khỏi cần biết khoảng cách giữa hai mắt',
        en: 'So the distance between the cameras is not needed',
      },
      {
        vi: 'Để hai ảnh có độ sáng giống hệt nhau',
        en: 'So both images have exactly the same brightness',
      },
      {
        vi: 'Để chỉ phải tìm điểm khớp trên cùng một hàng',
        en: 'So a match need only be sought along the same row',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nắn xong, các đường epipolar nằm ngang và trùng hàng, việc tìm từ cả ảnh rút còn một đường.',
      en: 'After it, epipolar lines are horizontal and aligned, so the search shrinks from the whole image to one line.',
    },
  },
  {
    lesson: 12,
    question: {
      vi: 'Bề mặt nào làm stereo thụ động dễ đo sai nhất?',
      en: 'Which surface is most likely to fool passive stereo?',
    },
    choices: [
      {
        vi: 'Bức tường trắng trơn',
        en: 'A plain white wall',
      },
      {
        vi: 'Kệ đầy sách nhiều màu',
        en: 'A shelf full of colourful books',
      },
      {
        vi: 'Tấm thảm có hoa văn ngẫu nhiên',
        en: 'A rug with a random pattern',
      },
    ],
    answer: 0,
    why: {
      vi: 'So khớp cần hoạ tiết để nhận ra cùng một điểm ở hai ảnh; tường trơn thì chỗ nào cũng giống chỗ nào.',
      en: 'Matching needs texture to recognise the same point in both images; on a plain wall everywhere looks alike.',
    },
  },
  {
    lesson: 13,
    question: {
      vi: 'Đứng một chỗ xoay máy chụp nhiều ảnh, vì sao không dựng được 3D?',
      en: 'You stand still and rotate the camera. Why can no 3D be built from the photos?',
    },
    choices: [
      {
        vi: 'Không dịch chuyển thì không có thị sai để đo độ sâu',
        en: 'Without moving there is no parallax to measure depth',
      },
      {
        vi: 'Cần ít nhất một trăm ảnh mới dựng được 3D',
        en: 'At least a hundred photos are needed for any 3D',
      },
      {
        vi: 'Ảnh xoay không tìm được điểm đặc trưng nào',
        en: 'Rotated photos have no feature points to find',
      },
    ],
    answer: 0,
    why: {
      vi: 'Tam giác hoá cần hai tia từ hai chỗ khác nhau; chỉ xoay thì mọi tia chung một gốc, chỉ ghép được toàn cảnh.',
      en: 'Triangulation needs rays from two places; with rotation all share one origin, which only makes a panorama.',
    },
  },
  {
    lesson: 13,
    question: {
      vi: 'Một camera di chuyển dựng cảnh thì còn thiếu điều gì?',
      en: 'What is still missing from a scene built by one moving camera?',
    },
    choices: [
      {
        vi: 'Hướng quay của từng bức ảnh',
        en: 'The orientation of each photo',
      },
      {
        vi: 'Kích thước thật tính bằng mét',
        en: 'The true size in metres',
      },
      {
        vi: 'Hình dạng tương đối của cảnh',
        en: 'The relative shape of the scene',
      },
    ],
    answer: 1,
    why: {
      vi: 'Nhà thật nhìn gần và mô hình nhìn sát cho ảnh như nhau; cần IMU, camera kép hoặc vật biết trước cỡ.',
      en: 'A house and a scale model up close give the same photos; an IMU, a second camera or a known object is needed.',
    },
  },
  {
    lesson: 13,
    question: {
      vi: 'Trong SLAM, đóng vòng (loop closure) dùng để làm gì?',
      en: 'What is loop closure for in SLAM?',
    },
    choices: [
      {
        vi: 'Giữ cho camera quay tròn đều tay',
        en: 'To keep the camera turning at a steady pace',
      },
      {
        vi: 'Khởi động lại bản đồ mỗi khi bị lạc',
        en: 'To restart the map every time tracking is lost',
      },
      {
        vi: 'Xoá trôi tích luỹ khi quay lại chỗ cũ',
        en: 'To remove built-up drift on returning to a known place',
      },
    ],
    answer: 2,
    why: {
      vi: 'Mỗi bước sai một chút rồi cộng dồn; nhận ra chỗ cũ cho biết đã lệch bao nhiêu để chia lại sai số.',
      en: 'Small errors add up step by step; recognising an old place shows how far off you are, and the error is spread back.',
    },
  },
  {
    lesson: 14,
    question: {
      vi: 'Nhìn một cạnh thẳng qua ô cửa nhỏ, ta biết được gì về chuyển động của nó?',
      en: 'Seen through a small window, what can be known of a straight edge\'s motion?',
    },
    choices: [
      {
        vi: 'Chỉ phần chuyển động dọc theo cạnh',
        en: 'Only the part along the edge',
      },
      {
        vi: 'Toàn bộ hướng đi và tốc độ thật của cạnh đó',
        en: 'Its full direction and its true speed',
      },
      {
        vi: 'Chỉ phần chuyển động vuông góc với cạnh',
        en: 'Only the part perpendicular to the edge',
      },
    ],
    answer: 2,
    why: {
      vi: 'Đó là bài toán khe hở: trượt dọc theo cạnh không làm ảnh trong ô đổi gì nên không đo được.',
      en: 'That is the aperture problem: sliding along the edge changes nothing in the window, so it cannot be measured.',
    },
  },
  {
    lesson: 14,
    question: {
      vi: 'Vì sao Lucas-Kanade cần tháp ảnh khi vật chuyển động nhanh?',
      en: 'Why does Lucas-Kanade need an image pyramid for fast motion?',
    },
    choices: [
      {
        vi: 'Công thức chỉ đúng khi dịch chuyển vài pixel',
        en: 'The formula only holds for shifts of a few pixels',
      },
      {
        vi: 'Tháp ảnh làm cho vật chuyển động chậm lại thật',
        en: 'A pyramid makes the object itself really move slower',
      },
      {
        vi: 'Ảnh lớn không tính được đạo hàm theo thời gian',
        en: 'Derivatives over time do not exist for large images',
      },
    ],
    answer: 0,
    why: {
      vi: 'Ở tầng thu nhỏ, bước nhảy lớn chỉ còn vài pixel; giải từ thô rồi sửa dần ở tầng mịn hơn.',
      en: 'On a shrunken level a big jump is only a few pixels; solve it coarsely, then refine on the finer levels.',
    },
  },
  {
    lesson: 14,
    question: {
      vi: 'Quả cầu nhẵn đứng yên, ngọn đèn quay quanh nó. Luồng quang học ra sao?',
      en: 'A smooth ball stands still while a lamp circles it. What does optical flow show?',
    },
    choices: [
      {
        vi: 'Không tính được, vì quả cầu không có màu',
        en: 'It cannot be computed, as the ball has no colour',
      },
      {
        vi: 'Vẫn có luồng, vì độ sáng trên cầu thay đổi',
        en: 'Some flow, as brightness on the ball changes',
      },
      {
        vi: 'Bằng không, vì quả cầu không hề di chuyển',
        en: 'Zero, as the ball does not move at all',
      },
    ],
    answer: 1,
    why: {
      vi: 'Luồng quang học đo mẫu sáng dịch đi đâu, không phải vật thật đi đâu; hai thứ này có lúc khác nhau.',
      en: 'Optical flow measures where the pattern of light goes, not where the object goes; the two can differ.',
    },
  },
  {
    lesson: 15,
    question: {
      vi: 'Dùng tập test để chọn siêu tham số thì hậu quả là gì?',
      en: 'What comes of using the test set to choose hyperparameters?',
    },
    choices: [
      {
        vi: 'Mô hình học chậm hơn hẳn bình thường',
        en: 'The model trains much slower than usual',
      },
      {
        vi: 'Tập train bị mất bớt dữ liệu để học',
        en: 'The training set loses data to learn from',
      },
      {
        vi: 'Điểm báo cáo cao giả so với thực tế',
        en: 'The reported score is higher than reality',
      },
    ],
    answer: 2,
    why: {
      vi: 'Chọn theo test là đã nhìn đề; mọi lựa chọn phải dựa vào val, test chỉ mở một lần cuối.',
      en: 'Choosing by the test set is peeking at the exam; every choice goes by validation, and test is opened once.',
    },
  },
  {
    lesson: 15,
    question: {
      vi: 'Vì sao k-NN trên pixel chạy chậm lúc dự đoán?',
      en: 'Why is k-NN on pixels slow when predicting?',
    },
    choices: [
      {
        vi: 'Phải tính softmax nhiều lần cho từng pixel',
        en: 'It computes softmax many times for each pixel',
      },
      {
        vi: 'Phải so ảnh mới với toàn bộ ảnh đã lưu',
        en: 'It compares the new image with every stored one',
      },
      {
        vi: 'Phải huấn luyện lại từ đầu cho mỗi bức ảnh mới',
        en: 'It trains again from scratch for each new image',
      },
    ],
    answer: 1,
    why: {
      vi: 'k-NN không học gì trước, chỉ cất dữ liệu; công việc dồn hết vào lúc trả lời nên dữ liệu càng lớn càng chậm.',
      en: 'k-NN learns nothing beforehand, it only stores data; all the work comes at answer time and grows with it.',
    },
  },
  {
    lesson: 15,
    question: {
      vi: 'Vì sao nên trừ max(s) trước khi tính np.exp(s) trong softmax?',
      en: 'Why subtract max(s) before np.exp(s) in softmax?',
    },
    choices: [
      {
        vi: 'Để hàm mũ không tràn thành inf rồi ra nan',
        en: 'So the exponential does not overflow to inf, then nan',
      },
      {
        vi: 'Để lớp có điểm cao nhất bị loại ra',
        en: 'So the class with the top score is left out',
      },
      {
        vi: 'Để tổng các xác suất lớn hơn một chút',
        en: 'So the probabilities add up to a little more',
      },
    ],
    answer: 0,
    why: {
      vi: 'Trừ cùng một số ở mọi lớp không đổi kết quả softmax, nhưng giữ số mũ lớn nhất bằng 0 nên không tràn.',
      en: 'Subtracting the same number everywhere leaves softmax unchanged, yet keeps the largest exponent at 0.',
    },
  },
  {
    lesson: 16,
    question: {
      vi: 'Xếp nhiều lớp nn.Linear liền nhau mà không có ReLU thì được gì?',
      en: 'What do you get from stacking nn.Linear layers with no ReLU between them?',
    },
    choices: [
      {
        vi: 'Một mạng giải được bài toán XOR',
        en: 'A network that can solve XOR',
      },
      {
        vi: 'Vẫn chỉ bằng một lớp tuyến tính',
        en: 'Still no more than one linear layer',
      },
      {
        vi: 'Một mạng luôn bị nổ gradient khi học',
        en: 'A network whose gradients always explode',
      },
    ],
    answer: 1,
    why: {
      vi: 'Tích của nhiều ma trận vẫn là một ma trận; cần hàm phi tuyến ở giữa để bẻ cong ranh giới.',
      en: 'The product of matrices is one matrix; a nonlinearity in between is what lets the boundary bend.',
    },
  },
  {
    lesson: 16,
    question: {
      vi: 'Khởi tạo mọi trọng số bằng 0 thì mạng gặp chuyện gì?',
      en: 'What goes wrong when all weights start at 0?',
    },
    choices: [
      {
        vi: 'Mạng học nhanh quá nên bị overfit ngay',
        en: 'The network learns too fast and overfits at once',
      },
      {
        vi: 'Loss ban đầu lập tức vọt lên tới vô cùng lớn',
        en: 'The starting loss shoots straight up to infinity',
      },
      {
        vi: 'Các nơ-ron cùng lớp học giống hệt nhau',
        en: 'Neurons in a layer all learn the same thing',
      },
    ],
    answer: 2,
    why: {
      vi: 'Khởi đầu như nhau thì nhận gradient như nhau, mãi mãi bằng nhau; số ngẫu nhiên phá thế đối xứng đó.',
      en: 'Equal starts get equal gradients and stay equal for ever; random numbers break that symmetry.',
    },
  },
  {
    lesson: 16,
    question: {
      vi: 'Quên opt.zero_grad() trong vòng lặp PyTorch thì sao?',
      en: 'What if opt.zero_grad() is forgotten in a PyTorch loop?',
    },
    choices: [
      {
        vi: 'Gradient lô mới cộng dồn vào lô cũ',
        en: 'New gradients are added to those of old batches',
      },
      {
        vi: 'Mô hình bị đưa về trọng số ban đầu',
        en: 'The model goes back to its starting weights',
      },
      {
        vi: 'PyTorch báo lỗi và dừng chương trình',
        en: 'PyTorch raises an error and stops',
      },
    ],
    answer: 0,
    why: {
      vi: 'PyTorch mặc định cộng dồn gradient và không hề báo, nên hướng cập nhật lệch dần mà khó nhận ra.',
      en: 'PyTorch accumulates gradients by default and says nothing, so the update direction quietly goes wrong.',
    },
  },
  {
    lesson: 17,
    question: {
      vi: 'Đầu vào có 64 kênh. Một bộ lọc 3x3 có bao nhiêu trọng số (chưa kể bias)?',
      en: 'The input has 64 channels. How many weights has one 3x3 filter, bias aside?',
    },
    choices: [
      {
        vi: '576',
        en: '576',
      },
      {
        vi: '9',
        en: '9',
      },
      {
        vi: '64',
        en: '64',
      },
    ],
    answer: 0,
    why: {
      vi: 'Bộ lọc dày bằng số kênh vào: 3 * 3 * 64 = 576.',
      en: 'A filter is as deep as the input has channels: 3 * 3 * 64 = 576.',
    },
  },
  {
    lesson: 17,
    question: {
      vi: 'CNN có sẵn sức bền với phép biến đổi nào?',
      en: 'Which change is a CNN built to cope with?',
    },
    choices: [
      {
        vi: 'Vật to lên gấp bốn lần',
        en: 'The object growing four times larger',
      },
      {
        vi: 'Vật dịch sang chỗ khác trong ảnh',
        en: 'The object moving elsewhere in the image',
      },
      {
        vi: 'Vật bị xoay đi chín mươi độ',
        en: 'The object being turned by ninety degrees',
      },
    ],
    answer: 1,
    why: {
      vi: 'Cùng bộ lọc quét mọi vị trí nên dịch chỗ vẫn nhận ra; xoay và đổi cỡ thì phải học từ dữ liệu.',
      en: 'The same filter scans every position, so shifts are fine; rotation and scale must be learned from data.',
    },
  },
  {
    lesson: 17,
    question: {
      vi: 'Lớp 1x1 trong CNN dùng để làm gì?',
      en: 'What is a 1x1 layer for in a CNN?',
    },
    choices: [
      {
        vi: 'Thu nhỏ chiều rộng và cao của ảnh',
        en: 'To shrink the image\'s width and height',
      },
      {
        vi: 'Mở rộng vùng nhìn của mạng',
        en: 'To widen the network\'s receptive field',
      },
      {
        vi: 'Trộn các kênh tại từng vị trí',
        en: 'To mix the channels at each position',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nó chỉ nhìn đúng một pixel nên không thấy hàng xóm, nhưng trộn được mọi kênh và đổi số kênh rất rẻ.',
      en: 'It sees a single pixel, so no neighbours, yet it mixes all channels and changes their number cheaply.',
    },
  },
  {
    lesson: 18,
    question: {
      vi: 'Mạng 56 lớp thường có lỗi train cao hơn mạng 20 lớp. Đó là gì?',
      en: 'A plain 56-layer net has higher training error than a 20-layer one. What is it?',
    },
    choices: [
      {
        vi: 'Underfitting vì có quá ít tham số',
        en: 'Underfitting due to having too few parameters',
      },
      {
        vi: 'Overfitting: mạng sâu học thuộc dữ liệu',
        en: 'Overfitting: the deep net memorised the data',
      },
      {
        vi: 'Suy giảm: mạng sâu khó tối ưu hơn',
        en: 'Degradation: deeper nets are harder to optimise',
      },
    ],
    answer: 2,
    why: {
      vi: 'Overfit thì lỗi train phải thấp; ở đây chính lỗi train cao. Đường tắt của ResNet sinh ra để trị việc này.',
      en: 'Overfitting would mean low training error; here that is what is high. ResNet\'s shortcuts were made for this.',
    },
  },
  {
    lesson: 18,
    question: {
      vi: 'Quên model.eval() khi dự đoán với mạng có BatchNorm thì sao?',
      en: 'What if model.eval() is forgotten when predicting with BatchNorm?',
    },
    choices: [
      {
        vi: 'Kết quả của một ảnh đổi theo các ảnh cùng lô',
        en: 'One image\'s result depends on others in its batch',
      },
      {
        vi: 'Mạng bỏ qua toàn bộ các lớp tích chập',
        en: 'The network skips all of its convolution layers',
      },
      {
        vi: 'Trọng số tự cập nhật lại theo từng bức ảnh mới được đưa vào',
        en: 'Weights update themselves with every new image given',
      },
    ],
    answer: 0,
    why: {
      vi: 'Ở chế độ train, BatchNorm dùng trung bình của lô hiện tại; chế độ eval mới dùng số đã tích luỹ lúc học.',
      en: 'In training mode BatchNorm uses the current batch\'s mean; only eval mode uses what was gathered in training.',
    },
  },
  {
    lesson: 18,
    question: {
      vi: 'Vì sao MobileNet rẻ hơn CNN thường khoảng 8 tới 9 lần với bộ lọc 3x3?',
      en: 'Why is MobileNet some 8 to 9 times cheaper than a plain CNN with 3x3 filters?',
    },
    choices: [
      {
        vi: 'Nó chỉ xử lý một phần tư bức ảnh',
        en: 'It processes only a quarter of the image',
      },
      {
        vi: 'Nó tách lọc không gian khỏi việc trộn kênh',
        en: 'It splits spatial filtering from channel mixing',
      },
      {
        vi: 'Nó bỏ hẳn mọi hàm kích hoạt phi tuyến trong mạng',
        en: 'It drops all of the nonlinear activations altogether',
      },
    ],
    answer: 1,
    why: {
      vi: 'Mỗi kênh lọc riêng bằng một bộ 3x3 mỏng rồi 1x1 trộn lại, thay cho bộ lọc dày làm cả hai việc cùng lúc.',
      en: 'Each channel gets its own thin 3x3, then a 1x1 mixes them, instead of thick filters doing both at once.',
    },
  },
  {
    lesson: 19,
    question: {
      vi: 'Bài toán 10 lớp, loss lúc chưa học nên vào khoảng bao nhiêu?',
      en: 'With 10 classes, about what should the loss be before any training?',
    },
    choices: [
      {
        vi: '10',
        en: '10',
      },
      {
        vi: '0',
        en: '0',
      },
      {
        vi: '2.3',
        en: '2.3',
      },
    ],
    answer: 2,
    why: {
      vi: 'Chưa biết gì thì mỗi lớp được 1/10, nên loss = ln(10), khoảng 2.3; lệch xa là có lỗi trong mã.',
      en: 'Knowing nothing gives each class 1/10, so the loss is ln(10), about 2.3; far from that means a bug.',
    },
  },
  {
    lesson: 19,
    question: {
      vi: 'Train và val đều kém. Việc nào là sai hướng?',
      en: 'Training and validation are both poor. Which move goes the wrong way?',
    },
    choices: [
      {
        vi: 'Huấn luyện thêm vài vòng',
        en: 'Training for some more epochs',
      },
      {
        vi: 'Tăng mức phạt trọng số',
        en: 'Adding more weight penalty',
      },
      {
        vi: 'Dùng mô hình mạnh hơn',
        en: 'Using a stronger model',
      },
    ],
    answer: 1,
    why: {
      vi: 'Cả hai kém là underfit: mô hình đang bị kìm quá rồi. Phạt chỉ giúp khi train tốt mà val kém.',
      en: 'Both poor means underfitting: the model is held back already. Penalties help when only validation is poor.',
    },
  },
  {
    lesson: 19,
    question: {
      vi: 'Vì sao nên thử cho mô hình học thuộc một lô nhỏ trước?',
      en: 'Why try to make the model memorise one small batch first?',
    },
    choices: [
      {
        vi: 'Không thuộc nổi thì chắc mã đang có lỗi',
        en: 'If it cannot, there is likely a bug in the code',
      },
      {
        vi: 'Để khỏi phải chia tập train và val',
        en: 'To avoid splitting training and validation',
      },
      {
        vi: 'Để điểm trên tập test được cao hơn',
        en: 'To get a higher score on the test set',
      },
    ],
    answer: 0,
    why: {
      vi: 'Vài chục ảnh thì mạng nào cũng thuộc được; loss không về gần 0 nghĩa là nhãn, loss hay gradient bị hỏng.',
      en: 'Any network can memorise a few dozen images; if loss stays up, the labels, loss or gradients are broken.',
    },
  },
  {
    lesson: 20,
    question: {
      vi: 'Tăng cường ảnh trước rồi mới chia train và val thì sai ở đâu?',
      en: 'What is wrong with augmenting first and splitting into train and val after?',
    },
    choices: [
      {
        vi: 'Bản sao của cùng một ảnh nằm ở cả hai tập',
        en: 'Copies of the same image end up in both sets',
      },
      {
        vi: 'Ảnh tăng cường không dùng được để huấn luyện',
        en: 'Augmented images cannot be used for training',
      },
      {
        vi: 'Tập val sẽ không còn đủ ảnh để chấm điểm',
        en: 'The validation set runs out of images to score',
      },
    ],
    answer: 0,
    why: {
      vi: 'Mô hình đã thấy gần như đúng ảnh đó lúc học nên điểm val cao giả; phải chia trước, tăng cường sau.',
      en: 'The model has all but seen that image, so validation looks too good; split first, augment after.',
    },
  },
  {
    lesson: 20,
    question: {
      vi: 'Khi tinh chỉnh, vì sao thân mạng cần tốc độ học nhỏ hơn đầu mới?',
      en: 'In fine-tuning, why does the body need a smaller learning rate than the new head?',
    },
    choices: [
      {
        vi: 'Phần đầu mới không cần tới gradient',
        en: 'The new head has no need of gradients',
      },
      {
        vi: 'Thân mạng có ít tham số hơn phần đầu mới',
        en: 'The body has fewer parameters than the new head',
      },
      {
        vi: 'Bước lớn sẽ xoá mất đặc trưng đã học sẵn',
        en: 'Big steps would wipe out features already learned',
      },
    ],
    answer: 2,
    why: {
      vi: 'Thân đã tốt, chỉ cần nhích nhẹ; đầu mới bắt đầu từ số ngẫu nhiên nên phải đi nhanh hơn.',
      en: 'The body is good and needs nudging only; the head starts from random numbers and has farther to go.',
    },
  },
  {
    lesson: 20,
    question: {
      vi: 'Có rất ít ảnh gắn nhãn thì nên bắt đầu thế nào?',
      en: 'With very few labelled images, what is the way to start?',
    },
    choices: [
      {
        vi: 'Huấn luyện cả mạng lớn từ đầu',
        en: 'Train a whole large network from scratch',
      },
      {
        vi: 'Đóng băng thân, chỉ học phần đầu',
        en: 'Freeze the body and train only the head',
      },
      {
        vi: 'Tinh chỉnh mọi lớp với lr lớn',
        en: 'Fine-tune every layer at a high learning rate',
      },
    ],
    answer: 1,
    why: {
      vi: 'Ít dữ liệu mà mở hết tham số thì học vẹt ngay; bản đóng băng còn là mốc so để biết tinh chỉnh có đáng không.',
      en: 'Few images and many free parameters means memorising; the frozen version is also the baseline to beat.',
    },
  },
  {
    lesson: 21,
    question: {
      vi: 'Ảnh giữ nguyên cỡ, đổi patch từ 16 xuống 8. Bảng attention lớn gấp mấy?',
      en: 'Same image, patch size goes from 16 to 8. How much bigger is the attention table?',
    },
    choices: [
      {
        vi: '4 lần',
        en: '4 times',
      },
      {
        vi: '2 lần',
        en: 'Twice',
      },
      {
        vi: '16 lần',
        en: '16 times',
      },
    ],
    answer: 2,
    why: {
      vi: 'Mỗi chiều gấp đôi nên số token gấp 4; bảng so từng cặp token nên lớn gấp 4 bình phương là 16.',
      en: 'Twice as many along each side is 4 times the tokens, and a table of token pairs grows by 4 squared, 16.',
    },
  },
  {
    lesson: 21,
    question: {
      vi: 'Vì sao ViT cần vector vị trí?',
      en: 'Why does ViT need position vectors?',
    },
    choices: [
      {
        vi: 'Để giảm bớt số token mà mỗi lớp cần phải tính',
        en: 'To cut down the number of tokens to compute',
      },
      {
        vi: 'Attention tự nó không biết token nào ở đâu',
        en: 'Attention alone does not know where a token sits',
      },
      {
        vi: 'Để ảnh màu đổi được thành ảnh xám',
        en: 'To turn a colour image into a grey one',
      },
    ],
    answer: 1,
    why: {
      vi: 'Attention coi các token như một túi không thứ tự; đảo các mảnh ảnh thì kết quả vẫn vậy nếu không ghi vị trí.',
      en: 'Attention treats tokens as an unordered bag; shuffle the patches and nothing changes unless places are marked.',
    },
  },
  {
    lesson: 21,
    question: {
      vi: 'Vì sao ViT thường cần nhiều dữ liệu hơn CNN?',
      en: 'Why does ViT usually need more data than a CNN?',
    },
    choices: [
      {
        vi: 'Nó không có sẵn giả định về tính lân cận',
        en: 'It has no built-in assumption about neighbourhoods',
      },
      {
        vi: 'Nó không dùng được bất kỳ phép tăng cường ảnh nào',
        en: 'It cannot make use of any image augmentation at all',
      },
      {
        vi: 'Nó chỉ học được từ ảnh có độ phân giải lớn',
        en: 'It can only learn from high-resolution images',
      },
    ],
    answer: 0,
    why: {
      vi: 'CNN được cài sẵn rằng pixel gần nhau thì liên quan; ViT phải tự học điều đó từ dữ liệu hoặc tiền huấn luyện.',
      en: 'A CNN is built to assume nearby pixels belong together; ViT must learn that from data or pretraining.',
    },
  },
  {
    lesson: 22,
    question: {
      vi: 'Muốn hiểu mô hình sai ở đâu, nên xem bản đồ chú ý của ảnh nào?',
      en: 'To learn where a model goes wrong, whose heatmaps should you look at?',
    },
    choices: [
      {
        vi: 'Cả những ảnh mà mô hình đoán sai',
        en: 'Those of images it got wrong as well',
      },
      {
        vi: 'Chỉ những ảnh đoán đúng rất tự tin',
        en: 'Only those it got right with confidence',
      },
      {
        vi: 'Chỉ những ảnh nằm trong tập train',
        en: 'Only those of images in the training set',
      },
    ],
    answer: 0,
    why: {
      vi: 'Ảnh đúng dễ cho ta cảm giác yên tâm giả; ảnh sai mới lộ ra mô hình đang dựa vào nền hay lối tắt nào.',
      en: 'Correct ones give false comfort; wrong ones show which background or shortcut the model is leaning on.',
    },
  },
  {
    lesson: 22,
    question: {
      vi: 'Mô hình nhận ra con bò nhờ bãi cỏ. Điểm test cao có phát hiện ra không?',
      en: 'A model spots cows by the grass. Will a high test score reveal it?',
    },
    choices: [
      {
        vi: 'Có, vì loss lúc học sẽ không giảm',
        en: 'Yes, as the training loss will not go down',
      },
      {
        vi: 'Không, nếu ảnh test cũng có bò trên cỏ',
        en: 'No, if the test cows stand on grass too',
      },
      {
        vi: 'Có, vì điểm test luôn đo đúng thứ đã học được',
        en: 'Yes, as a test score measures what was learned',
      },
    ],
    answer: 1,
    why: {
      vi: 'Tập test cùng nguồn mang theo cùng lối tắt; phải có ảnh phá mối liên hệ đó, như bò trên bãi biển.',
      en: 'A test set from the same source has the same shortcut; you need images that break it, like cows on a beach.',
    },
  },
  {
    lesson: 22,
    question: {
      vi: 'Mô hình chắc gần 100%. Vì sao nên tính saliency trên điểm trước softmax?',
      en: 'The model is nearly 100% sure. Why compute saliency on scores before softmax?',
    },
    choices: [
      {
        vi: 'Softmax làm đảo ngược thứ tự các lớp',
        en: 'Softmax reverses the order of the classes',
      },
      {
        vi: 'Trước softmax, ảnh có nhiều màu hơn',
        en: 'Before softmax the image has more colours',
      },
      {
        vi: 'Sau softmax, gradient gần như bằng 0',
        en: 'After softmax the gradient is almost 0',
      },
    ],
    answer: 2,
    why: {
      vi: 'Xác suất đã chạm trần thì nhích pixel nào cũng không đổi, bản đồ trống trơn; điểm thô vẫn còn thay đổi.',
      en: 'A probability at its ceiling does not react to any pixel, so the map is blank; the raw score still moves.',
    },
  },
  {
    lesson: 23,
    question: {
      vi: '99% ảnh là bình thường. Mô hình đạt accuracy 99% thì nói lên điều gì?',
      en: '99% of images are normal. What does 99% accuracy tell you?',
    },
    choices: [
      {
        vi: 'Mô hình tìm ra được gần hết các ca bệnh có trong tập ảnh',
        en: 'The model finds nearly all of the sick cases in the set',
      },
      {
        vi: 'Chưa gì cả: luôn đoán bình thường cũng được vậy',
        en: 'Nothing yet: always saying normal scores the same',
      },
      {
        vi: 'Mô hình đang bị overfit rất nặng',
        en: 'The model is badly overfitted',
      },
    ],
    answer: 1,
    why: {
      vi: 'Dữ liệu lệch thì phải so với mốc đoán bừa và nhìn recall, precision của lớp hiếm.',
      en: 'With lopsided data, compare with blind guessing and look at recall and precision of the rare class.',
    },
  },
  {
    lesson: 23,
    question: {
      vi: 'Recall của lớp bệnh bằng 0.6 nghĩa là gì?',
      en: 'What does a recall of 0.6 for the sick class mean?',
    },
    choices: [
      {
        vi: 'Bỏ sót 4 trên 10 ca bệnh thật',
        en: 'It misses 4 in 10 truly sick cases',
      },
      {
        vi: '4 trên 10 lần báo bệnh là báo nhầm',
        en: '4 in 10 of its alarms are false',
      },
      {
        vi: 'Đoán đúng 6 trên 10 ảnh bất kỳ',
        en: 'It is right on 6 in 10 of all images',
      },
    ],
    answer: 0,
    why: {
      vi: 'Recall hỏi có tìm đủ không: 6 trên 10 ca thật được tìm ra. Báo nhầm bao nhiêu là chuyện của precision.',
      en: 'Recall asks whether all were found: 6 of 10 real cases were. How many alarms are false is precision.',
    },
  },
  {
    lesson: 23,
    question: {
      vi: 'Nên chọn ngưỡng quyết định dựa vào đâu?',
      en: 'What should the decision threshold be based on?',
    },
    choices: [
      {
        vi: 'Ngưỡng cho điểm cao nhất trên tập test',
        en: 'Whatever scores highest on the test set',
      },
      {
        vi: 'Luôn là 0.5 vì đó là điểm giữa',
        en: 'Always 0.5, as that is the middle',
      },
      {
        vi: 'Giá của từng loại lỗi, chọn trên tập val',
        en: 'The cost of each error, chosen on validation',
      },
    ],
    answer: 2,
    why: {
      vi: 'Bỏ sót bệnh đắt hơn báo nhầm thì hạ ngưỡng; và ngưỡng cũng là siêu tham số nên không được chọn trên test.',
      en: 'If a missed case costs more than a false alarm, lower it; it is a hyperparameter, so never pick it on test.',
    },
  },
  {
    lesson: 24,
    question: {
      vi: 'Chạy NMS chung cho mọi lớp dễ gây ra lỗi gì?',
      en: 'What goes wrong when NMS runs over all classes together?',
    },
    choices: [
      {
        vi: 'Hộp của những vật nhỏ tự phình to ra theo xe',
        en: 'Boxes of small objects swell up by themselves',
      },
      {
        vi: 'Người ngồi trên xe máy bị hộp xe xoá mất',
        en: 'The rider is deleted by the motorbike\'s box',
      },
      {
        vi: 'Điểm tin cậy của mọi hộp về bằng 0',
        en: 'The confidence of every box drops to 0',
      },
    ],
    answer: 1,
    why: {
      vi: 'Hai hộp khác lớp vẫn có thể chồng nhau nhiều mà cùng đúng; chạy riêng từng lớp thì không xoá nhầm.',
      en: 'Boxes of different classes can overlap a lot and both be right; running per class avoids deleting one.',
    },
  },
  {
    lesson: 24,
    question: {
      vi: 'Hộp có điểm tin cậy 0.95. Điều đó cho biết gì về IoU với vật thật?',
      en: 'A box has confidence 0.95. What does that say about its IoU with the object?',
    },
    choices: [
      {
        vi: 'IoU cũng vào khoảng 0.95',
        en: 'The IoU is about 0.95 as well',
      },
      {
        vi: 'IoU ít nhất phải từ 0.5 trở lên',
        en: 'The IoU must be at least 0.5',
      },
      {
        vi: 'Không chắc gì, hộp vẫn có thể lệch',
        en: 'Nothing sure: the box may still be off',
      },
    ],
    answer: 2,
    why: {
      vi: 'Điểm nói mô hình tin có vật lớp đó; hộp khít tới đâu là chuyện khác, phải đo bằng IoU với nhãn.',
      en: 'The score says how sure it is that the object is there; how tight the box is must be measured with IoU.',
    },
  },
  {
    lesson: 24,
    question: {
      vi: 'Focal loss sinh ra để trị chuyện gì?',
      en: 'What problem was focal loss made for?',
    },
    choices: [
      {
        vi: 'Nền quá đông, lấn át vài vật cần tìm',
        en: 'Background swamping the few objects to be found',
      },
      {
        vi: 'Vật có nhiều kích cỡ trong cùng một ảnh',
        en: 'Objects of many sizes in the same image',
      },
      {
        vi: 'Hai hộp cùng khoanh một vật thật',
        en: 'Two boxes drawn around the same object',
      },
    ],
    answer: 0,
    why: {
      vi: 'Nó giảm trọng số của những ví dụ đã dễ, phần lớn là nền, để vật khó được học; vật nhiều cỡ là việc của FPN.',
      en: 'It turns down easy examples, mostly background, so hard ones get learned; many sizes are FPN\'s job.',
    },
  },
  {
    lesson: 25,
    question: {
      vi: 'Vì sao DETR không cần NMS?',
      en: 'Why does DETR not need NMS?',
    },
    choices: [
      {
        vi: 'Lúc học, mỗi vật chỉ ghép với một truy vấn',
        en: 'In training, each object is paired with one query',
      },
      {
        vi: 'Nó chạy chậm nên kịp lọc hết hộp trùng',
        en: 'It is slow enough to filter out duplicates',
      },
      {
        vi: 'Nó chỉ phát hiện được tối đa một vật trong mỗi ảnh',
        en: 'It can only ever detect one single object per image',
      },
    ],
    answer: 0,
    why: {
      vi: 'Loss ghép một đối một phạt mọi truy vấn thừa, nên mạng học cách không đưa ra hai hộp cho cùng một vật.',
      en: 'The one-to-one loss punishes extra queries, so the network learns not to give two boxes for one object.',
    },
  },
  {
    lesson: 25,
    question: {
      vi: 'FCOS bỏ anchor bằng cách nào?',
      en: 'How does FCOS do without anchors?',
    },
    choices: [
      {
        vi: 'Nó chia ảnh thành các vùng rồi phân loại',
        en: 'It cuts the image into regions, then classifies them',
      },
      {
        vi: 'Người dùng vẽ sẵn hộp cho từng bức ảnh',
        en: 'The user draws boxes on every image beforehand',
      },
      {
        vi: 'Mỗi điểm đoán khoảng cách tới bốn mép hộp',
        en: 'Each point predicts the distance to four box sides',
      },
    ],
    answer: 2,
    why: {
      vi: 'Từ một điểm nằm trong vật, bốn số trái, trên, phải, dưới là đủ ra hộp, không cần khung mẫu có sẵn.',
      en: 'From a point inside the object, left, top, right and bottom give the box with no template boxes.',
    },
  },
  {
    lesson: 25,
    question: {
      vi: 'Chọn bộ phát hiện cho bài toán của mình thì nên dựa vào đâu?',
      en: 'What should decide which detector you use?',
    },
    choices: [
      {
        vi: 'FPS ghi trong bài báo với lô 32 ảnh',
        en: 'The FPS a paper reports for batches of 32',
      },
      {
        vi: 'Độ trễ đo thật, cỡ vật và giấy phép',
        en: 'Measured latency, object size and licence',
      },
      {
        vi: 'Phiên bản YOLO có số lớn nhất',
        en: 'The YOLO with the highest version number',
      },
    ],
    answer: 1,
    why: {
      vi: 'Số phiên bản không hứa gì cho dữ liệu của bạn, và thông lượng theo lô lớn không phải độ trễ của một ảnh.',
      en: 'A version number promises nothing on your data, and large-batch throughput is not the latency of one image.',
    },
  },
]
