import type { QuizBankItem } from '../types'

/** Hand-written questions for Computer Vision, lessons 26-50 (3 per lesson). */
export const CV_QUIZ_2: readonly QuizBankItem[] = [
  // Lesson 26: mAP: chấm điểm bộ phát hiện
  {
    lesson: 26,
    question: {
      vi: 'Vì sao bỏ NMS mà không có gì thay thế khiến điểm mAP tụt mạnh?',
      en: 'Why does removing NMS without a replacement make mAP drop sharply?',
    },
    choices: [
      {
        vi: 'Bộ phát hiện sẽ bỏ sót toàn bộ vật nhỏ nằm sát mép ảnh',
        en: 'The detector misses every small object near image borders',
      },
      {
        vi: 'Các hộp trùng trên cùng vật thật bị tính là báo nhầm FP',
        en: 'Extra boxes on the same ground-truth object count as FP',
      },
      {
        vi: 'Ngưỡng IoU tự động nâng lên 0.75 khi có nhiều hộp chồng',
        en: 'The IoU threshold automatically rises to 0.75 with overlaps',
      },
    ],
    answer: 1,
    why: {
      vi: 'Mỗi vật thật chỉ có một hộp điểm cao nhất là TP; các hộp trùng còn lại đều thành FP làm giảm mạnh precision và AP.',
      en: 'Only the top-scoring box matching a ground-truth object is TP; duplicate boxes become FP, dragging down precision and AP.',
    },
  },
  {
    lesson: 26,
    question: {
      vi: 'Điều gì xảy ra nếu lọc bỏ mọi hộp có điểm dưới 0.5 trước khi tính mAP?',
      en: 'What happens if you drop boxes scoring below 0.5 before computing mAP?',
    },
    choices: [
      {
        vi: 'Điểm mAP tăng cao giả vì loại hết các hộp báo nhầm nền',
        en: 'mAP becomes artificially high by removing background errors',
      },
      {
        vi: 'Giá trị AP50 đổi thành AP75 do ngưỡng điểm đã tăng lên',
        en: 'AP50 turns into AP75 because the score cutoff got stricter',
      },
      {
        vi: 'Phần đuôi recall cao bị cắt mất khiến điểm mAP thấp giả',
        en: 'The high-recall tail is cut off, making mAP too low',
      },
    ],
    answer: 2,
    why: {
      vi: 'Tính mAP cần giữ cả hộp điểm rất thấp; cắt ngưỡng trước sẽ mất phần đuôi recall và làm tụt diện tích đường PR.',
      en: 'Computing mAP requires keeping very low-score boxes; pre-filtering clips the recall tail and shrinks the PR area.',
    },
  },
  {
    lesson: 26,
    question: {
      vi: 'Mô hình có AP50 đạt 70 nhưng AP50:95 chỉ 45 cho thấy điều gì?',
      en: 'A model scores 70 AP50 but only 45 AP50:95. What does this show?',
    },
    choices: [
      {
        vi: 'Mô hình tìm đúng vật ở ngưỡng lỏng nhưng hộp vẽ chưa khít',
        en: 'It finds objects loosely at 0.5 IoU, but boxes are not tight',
      },
      {
        vi: 'Mô hình dự đoán sai lớp của hầu hết vật lớn trong tập test',
        en: 'It misclassifies the label of most large test objects',
      },
      {
        vi: 'Tập test có quá nhiều ảnh nền trống không chứa vật thể nào',
        en: 'The test set contains too many empty background-only images',
      },
    ],
    answer: 0,
    why: {
      vi: 'AP50:95 trung bình mười ngưỡng IoU tới 0.95 để thưởng cho hộp khít, nên tụt sâu so với AP50 báo hiệu hộp bị lệch.',
      en: 'AP50:95 averages ten IoU thresholds up to 0.95 to reward tight boxes, so a large drop from AP50 points to loose boxes.',
    },
  },

  // Lesson 27: Phân đoạn ngữ nghĩa: tô từng pixel
  {
    lesson: 27,
    question: {
      vi: 'Vì sao U-Net phải ghép (concat) bản đồ từ bộ mã hoá sang bộ giải mã?',
      en: 'Why does U-Net concatenate encoder feature maps onto the decoder?',
    },
    choices: [
      {
        vi: 'Để giảm tổng số tham số của bộ lọc tích chập ở nửa giải mã',
        en: 'To reduce the number of convolution weights in the decoder',
      },
      {
        vi: 'Để biến bài toán phân đoạn từng pixel thành phân loại cả ảnh',
        en: 'To turn pixel segmentation into whole-image classification',
      },
      {
        vi: 'Để truyền trực tiếp thông tin mép nét từ tầng nông sang',
        en: 'To pass fine edge details directly from shallow layers',
      },
    ],
    answer: 2,
    why: {
      vi: 'Tầng sâu hiểu ngữ cảnh nhưng mất độ phân giải; cầu nối chuyển mép nét từ nửa trái sang để bộ giải mã không phải bịa lại.',
      en: 'Deep layers capture context but lose resolution; skip connections pass sharp borders so the decoder does not invent edges.',
    },
  },
  {
    lesson: 27,
    question: {
      vi: 'Vì sao không được phóng to nhãn phân đoạn bằng nội suy song tuyến?',
      en: 'Why should segmentation label masks not be resized bilinearly?',
    },
    choices: [
      {
        vi: 'Nội suy pha trộn mã lớp tạo ra nhãn giả không tồn tại ở mép',
        en: 'Averaging class IDs fabricates nonexistent classes at edges',
      },
      {
        vi: 'Nội suy song tuyến làm đảo ngược kênh màu của ảnh nhãn gốc',
        en: 'Bilinear resizing reverses the color channel order of masks',
      },
      {
        vi: 'Phép nội suy chỉ chạy được khi ảnh có đúng hai lớp nhị phân',
        en: 'Bilinear interpolation only works on two-class binary masks',
      },
    ],
    answer: 0,
    why: {
      vi: 'Giữa lớp 1 và lớp 3, nội suy song tuyến sẽ sinh ra giá trị lớp 2 giả; nhãn phân đoạn luôn phải dùng nội suy nearest.',
      en: 'Between class 1 and class 3, bilinear averaging invents class 2; segmentation masks must use nearest-neighbor resizing.',
    },
  },
  {
    lesson: 27,
    question: {
      vi: 'Khối u chỉ chiếm 1% ảnh: vì sao nên cộng thêm loss Dice thay vì chỉ dùng cross-entropy?',
      en: 'A tumor covers 1% of the image: why add Dice loss to cross-entropy?',
    },
    choices: [
      {
        vi: 'Dice tự động tăng độ phân giải của ảnh đầu vào lên gấp đôi',
        en: 'Dice automatically doubles the input image resolution first',
      },
      {
        vi: 'Dice đo trực tiếp độ trùng vùng vật mà không bị nền lấn át',
        en: 'Dice directly scores overlap regardless of background size',
      },
      {
        vi: 'Cross-entropy không thể tính gradient trên ảnh có hai lớp',
        en: 'Cross-entropy cannot compute gradients on binary-class maps',
      },
    ],
    answer: 1,
    why: {
      vi: 'Với vật rất nhỏ, đoán toàn nền vẫn có CE thấp; Dice tập trung vào độ trùng vùng vật, còn CE giữ gradient ổn định.',
      en: 'For tiny objects, predicting all background keeps CE low; Dice focuses on region overlap while CE stabilizes gradients.',
    },
  },

  // Lesson 28: Từng vật một: instance, panoptic và SAM
  {
    lesson: 28,
    question: {
      vi: 'RoIAlign cải thiện điều gì so với RoIPool trong Mask R-CNN?',
      en: 'What does RoIAlign improve over RoIPool in Mask R-CNN?',
    },
    choices: [
      {
        vi: 'Bỏ làm tròn toạ độ và nội suy để mép mask không bị lệch',
        en: 'Skips coordinate rounding via interpolation so masks align',
      },
      {
        vi: 'Gộp nhánh phân loại và nhánh mask thành một lớp softmax',
        en: 'Merges classification and mask branches into one softmax',
      },
      {
        vi: 'Tăng kích thước đầu ra mask từ 28 x 28 lên đúng cỡ ảnh gốc',
        en: 'Scales each mask output from 28 x 28 up to full image size',
      },
    ],
    answer: 0,
    why: {
      vi: 'RoIPool làm tròn toạ độ trên bản đồ thu nhỏ gây lệch nhiều pixel; RoIAlign lấy mẫu tại toạ độ thực giúp mép mask khít.',
      en: 'RoIPool rounds coordinates on downsampled maps, shifting masks by pixels; RoIAlign interpolates at exact coordinates.',
    },
  },
  {
    lesson: 28,
    question: {
      vi: 'Nếu hai con mèo dính nhau bị gộp thành một mask duy nhất, điểm PQ thay đổi ra sao?',
      en: 'If two touching cats are merged into one mask, what happens to PQ?',
    },
    choices: [
      {
        vi: 'Cả SQ lẫn RQ đều giữ mức tối đa vì tô đúng mọi pixel mèo',
        en: 'Both SQ and RQ stay maximal since all cat pixels are right',
      },
      {
        vi: 'SQ tụt xuống gần 0 còn RQ giữ nguyên bằng 1.0 cho hai con',
        en: 'SQ drops near zero while RQ remains 1.0 for both cats',
      },
      {
        vi: 'Mảnh gộp không đạt IoU trên 0.5 với từng con nên RQ tụt sâu',
        en: 'The merged mask fails IoU > 0.5 per cat, dragging RQ down',
      },
    ],
    answer: 2,
    why: {
      vi: 'PQ ghép mỗi mảnh thật với mảnh đoán có IoU lớn hơn 0.5; mảnh gộp hai con mèo chỉ đạt IoU 0.5 nên không ghép được con nào.',
      en: 'PQ matches segments with IoU > 0.5; merging two equal cats yields IoU 0.5 with each, failing both matches and dropping RQ.',
    },
  },
  {
    lesson: 28,
    question: {
      vi: 'Vì sao SAM chạy tương tác mượt khi người dùng bấm chọn nhiều điểm liên tiếp?',
      en: 'Why does SAM feel responsive across repeated interactive clicks?',
    },
    choices: [
      {
        vi: 'SAM nén ảnh đầu vào xuống 28 x 28 trước khi xử lý mỗi điểm',
        en: 'SAM downsamples the image to 28 x 28 before each click',
      },
      {
        vi: 'Bộ mã hoá ảnh chạy một lần; mỗi cú bấm chỉ chạy phần nhẹ',
        en: 'The heavy encoder runs once; clicks rerun only light heads',
      },
      {
        vi: 'SAM chỉ dự đoán hộp chữ nhật rồi dùng phân ngưỡng màu để tô',
        en: 'SAM predicts a box and fills the mask by color thresholding',
      },
    ],
    answer: 1,
    why: {
      vi: 'Bộ mã hoá ảnh chỉ chạy một lần cho mỗi ảnh, còn bộ mã hoá gợi ý và bộ giải mã mask rất nhẹ nên phản hồi tức thì.',
      en: 'The heavy image encoder runs once per image, while the prompt encoder and mask decoder are tiny and rerun per click.',
    },
  },

  // Lesson 29: Tư thế người và bàn tay
  {
    lesson: 29,
    question: {
      vi: 'Khi mạng phân vân vị trí một điểm mốc giữa hai chỗ, heatmap có lợi gì hơn hồi quy toạ độ?',
      en: 'When a keypoint location is ambiguous between two spots, why is a heatmap better?',
    },
    choices: [
      {
        vi: 'Heatmap loại bỏ hoàn toàn sai số lưới khi thu nhỏ bản đồ',
        en: 'Heatmaps completely eliminate grid quantization error',
      },
      {
        vi: 'Heatmap hiện hai đốm riêng thay vì chọn điểm trống ở giữa',
        en: 'A heatmap shows two peaks instead of an empty midpoint',
      },
      {
        vi: 'Heatmap không cần cố định số lượng điểm mốc khi huấn luyện',
        en: 'Heatmaps do not require a fixed number of keypoints upfront',
      },
    ],
    answer: 1,
    why: {
      vi: 'Hồi quy trực tiếp x, y sẽ trả về điểm trung bình giữa hai ứng viên nơi không có gì, còn heatmap biểu diễn được hai đỉnh.',
      en: 'Direct coordinate regression averages candidates into an empty midpoint, whereas a heatmap preserves two separate peaks.',
    },
  },
  {
    lesson: 29,
    question: {
      vi: 'Vì sao MediaPipe Hands dò lòng bàn tay trước thay vì dò cả bàn tay?',
      en: 'Why does MediaPipe Hands detect the palm first instead of the whole hand?',
    },
    choices: [
      {
        vi: 'Lòng bàn tay gần vuông và cứng, ít đổi dạng khi ngón cử động',
        en: 'The palm is rigid and nearly square despite finger motion',
      },
      {
        vi: 'Lòng bàn tay luôn sáng hơn các ngón nên dễ tách ngưỡng màu',
        en: 'The palm is always brighter than fingers for thresholding',
      },
      {
        vi: 'Các ngón tay không có điểm mốc nào được gán trong 21 điểm',
        en: 'Finger joints are excluded from the 21 predicted keypoints',
      },
    ],
    answer: 0,
    why: {
      vi: 'Các ngón tay hay che nhau và biến dạng mạnh, còn lòng bàn tay cứng và gần vuông nên bộ dò bước đầu tìm chính xác hơn.',
      en: 'Fingers self-occlude and deform widely, whereas the palm stays rigid and roughly square for reliable initial detection.',
    },
  },
  {
    lesson: 29,
    question: {
      vi: 'Vì sao nhận cử chỉ tay bằng ngưỡng khoảng cách theo pixel dễ hỏng khi dùng thật?',
      en: 'Why do pixel-distance thresholds for hand gestures break in practice?',
    },
    choices: [
      {
        vi: 'Số lượng 21 điểm mốc thay đổi khi người dùng đứng xa camera',
        en: 'The number of 21 keypoints changes when standing farther',
      },
      {
        vi: 'Tỉ lệ khung hình làm mọi khoảng cách theo trục ngang bằng 0',
        en: 'Aspect ratio collapses all horizontal pixel distances to 0',
      },
      {
        vi: 'Tay đưa gần hoặc xa camera làm khoảng cách pixel đổi theo cỡ',
        en: 'Moving the hand closer or farther scales pixel distances',
      },
    ],
    answer: 2,
    why: {
      vi: 'Khoảng cách theo pixel đổi theo khoảng cách tới camera; dùng tỉ số khoảng cách tới cổ tay mới bất biến với cỡ và góc xoay.',
      en: 'Pixel distances scale with camera depth; comparing distance ratios to the wrist stays invariant to scale and rotation.',
    },
  },

  // Lesson 30: Khuôn mặt: dò, so và nhận ra
  {
    lesson: 30,
    question: {
      vi: 'Mô hình có FAR 0.01% khi mở khoá 1:1 sẽ gặp vấn đề gì nếu dùng cùng ngưỡng để tìm 1:N trong 10,000 người?',
      en: 'A model with 0.01% FAR in 1:1 unlock is reused at the same threshold for 1:N search over 10,000 people. What happens?',
    },
    choices: [
      {
        vi: 'Tỉ lệ nhận nhầm người lạ vẫn giữ nguyên đúng mức 0.01%',
        en: 'The stranger false-match rate stays fixed at 0.01%',
      },
      {
        vi: 'Chỉ tốc độ tìm kiếm chậm đi còn độ chính xác không hề đổi',
        en: 'Only search latency increases while false matches stay rare',
      },
      {
        vi: 'Xác suất khớp nhầm cộng dồn khiến phần lớn người lạ bị nhầm',
        en: 'False matches compound across N, matching most strangers',
      },
    ],
    answer: 2,
    why: {
      vi: 'Xác suất có ít nhất một lần nhầm là 1 - (1 - f)^N; với f = 0.0001 và N = 10,000, khoảng 63% người lạ bị nhận nhầm.',
      en: 'At least one false match occurs with probability 1 - (1 - f)^N; for f = 1e-4 and N = 10,000, roughly 63% of strangers match.',
    },
  },
  {
    lesson: 30,
    question: {
      vi: 'ArcFace cộng thêm biên góc m vào lớp đúng khi huấn luyện nhằm mục đích gì?',
      en: 'Why does ArcFace add an angular margin m to the true class during training?',
    },
    choices: [
      {
        vi: 'Để bỏ hoàn toàn bước căn thẳng khuôn mặt trước khi nhúng',
        en: 'To eliminate the face alignment step before embedding',
      },
      {
        vi: 'Ép ảnh cùng người gom chặt và tách rộng khoảng giữa các cụm',
        en: 'To tighten same-person clusters and widen gaps between them',
      },
      {
        vi: 'Để nén kích thước vector nhúng xuống còn đúng 2 chiều toạ độ',
        en: 'To compress every face embedding down to two dimensions',
      },
    ],
    answer: 1,
    why: {
      vi: 'Cộng biên m vào góc lớp đúng buộc mạng kéo vector cùng người sát tâm hơn, tạo cụm chặt và khoảng trống rõ giữa các người.',
      en: 'Adding margin m to the true angle forces tighter clusters around each identity center with clear margins between people.',
    },
  },
  {
    lesson: 30,
    question: {
      vi: 'Vì sao tập test của bài toán nhận diện khuôn mặt phải tách theo người chứ không chia ngẫu nhiên theo ảnh?',
      en: 'Why must face recognition train and test splits be divided by person rather than randomly by photo?',
    },
    choices: [
      {
        vi: 'Để đo khả năng nhận người chưa từng gặp thay vì nhớ mặt cũ',
        en: 'To evaluate unseen people instead of memorized train faces',
      },
      {
        vi: 'Vì độ giống cosine không tính được nếu hai ảnh có cùng nhãn',
        en: 'Because cosine similarity fails when photos share a label',
      },
      {
        vi: 'Để đảm bảo mỗi người trong tập train chỉ có đúng một ảnh',
        en: 'To guarantee every person in training has only one photo',
      },
    ],
    answer: 0,
    why: {
      vi: 'Nếu người trong test đã xuất hiện khi huấn luyện, mô hình chỉ cần nhớ mặt quen thay vì tổng quát sang người mới.',
      en: 'If test identities appear in training, evaluation measures memorization of known faces rather than generalization to new ones.',
    },
  },
  {
    lesson: 31,
    question: {
      vi: 'CTC đọc ra dãy "a a _ a" (gạch dưới là ký hiệu trống). Kết quả là gì?',
      en: 'CTC reads the sequence "a a _ a" (the underscore is the blank). What comes out?',
    },
    choices: [
      {
        vi: 'aaa',
        en: 'aaa',
      },
      {
        vi: 'a',
        en: 'a',
      },
      {
        vi: 'aa',
        en: 'aa',
      },
    ],
    answer: 2,
    why: {
      vi: 'Gộp ký hiệu liền nhau trước thành "a _ a", rồi mới bỏ trống nên còn "aa"; làm ngược thứ tự sẽ ra "a".',
      en: 'Merge neighbours first to get "a _ a", then drop blanks: "aa". The other order would wrongly give "a".',
    },
  },
  {
    lesson: 31,
    question: {
      vi: 'Hai chuỗi tiếng Việt trông y hệt mà so sánh lại khác nhau. Vì sao?',
      en: 'Two Vietnamese strings look identical but compare as different. Why?',
    },
    choices: [
      {
        vi: 'Máy không so sánh được chữ có dấu',
        en: 'Computers cannot compare accented letters',
      },
      {
        vi: 'Dấu được mã hoá theo hai kiểu Unicode',
        en: 'The accents are encoded in two Unicode forms',
      },
      {
        vi: 'Một chuỗi có cỡ chữ lớn hơn chuỗi kia',
        en: 'One string has a larger font size than the other',
      },
    ],
    answer: 1,
    why: {
      vi: 'Chữ "ế" có thể là một ký tự hoặc chữ gốc cộng dấu rời; chuẩn hoá NFC cả hai rồi hãy so.',
      en: 'An accented letter can be one character or a base plus marks; normalise both to NFC before comparing.',
    },
  },
  {
    lesson: 31,
    question: {
      vi: 'CER chỉ 4% mà hệ thống đọc hoá đơn vẫn có thể vô dụng. Vì sao?',
      en: 'CER is only 4%, yet an invoice reader may be useless. Why?',
    },
    choices: [
      {
        vi: 'Ký tự sai có thể nằm đúng ở số tiền',
        en: 'The wrong character may be in the amount',
      },
      {
        vi: 'CER không tính được cho chữ số',
        en: 'CER cannot be computed for digits',
      },
      {
        vi: 'CER càng thấp thì đọc càng chậm',
        en: 'The lower the CER, the slower it reads',
      },
    ],
    answer: 0,
    why: {
      vi: 'CER coi ký tự nào cũng như nhau; với giấy tờ thì phải đo thêm tỉ lệ đọc đúng trọn từng trường.',
      en: 'CER treats all characters alike; for documents, also measure how often a whole field is right.',
    },
  },
  {
    lesson: 32,
    question: {
      vi: 'Trong theo dõi nhiều vật, bộ lọc Kalman giúp việc gì?',
      en: 'What does the Kalman filter do in multi-object tracking?',
    },
    choices: [
      {
        vi: 'Tăng độ phân giải cho khung hình',
        en: 'Raises the resolution of the frame',
      },
      {
        vi: 'Nhận ra khuôn mặt của từng người',
        en: 'Recognises the face of each person',
      },
      {
        vi: 'Đoán vật sẽ ở đâu trong khung kế tiếp',
        en: 'Predicts where an object will be in the next frame',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nó đoán vị trí rồi trộn với hộp đo được theo độ chắc của mỗi bên, nên ghép đúng vật dù hộp hơi rung.',
      en: 'It predicts a position and blends it with the measured box by how sure each is, so pairing survives jitter.',
    },
  },
  {
    lesson: 32,
    question: {
      vi: 'Vì sao không nên lấy số mã theo dõi khác nhau làm số người đã đi qua?',
      en: 'Why not take the number of different track ids as the number of people?',
    },
    choices: [
      {
        vi: 'Mỗi lần bị đổi mã là đếm thừa một người',
        en: 'Each id switch counts one person extra',
      },
      {
        vi: 'Hai người đi cạnh nhau luôn chung một mã',
        en: 'Two people side by side always share an id',
      },
      {
        vi: 'Mã theo dõi chỉ chạy từ 1 tới 10',
        en: 'Track ids only run from 1 to 10',
      },
    ],
    answer: 0,
    why: {
      vi: 'Người bị che rồi hiện lại thường nhận mã mới; muốn đếm thì đếm lượt cắt qua một vạch.',
      en: 'Someone hidden and seen again often gets a new id; to count, count crossings of a line instead.',
    },
  },
  {
    lesson: 32,
    question: {
      vi: 'ByteTrack làm gì với các hộp có điểm thấp?',
      en: 'What does ByteTrack do with low-score boxes?',
    },
    choices: [
      {
        vi: 'Xoá hết đi trước khi bắt đầu bước ghép cặp đầu tiên',
        en: 'Deletes them all before any matching ever begins',
      },
      {
        vi: 'Dùng để nối tiếp track cũ, không mở track mới',
        en: 'Uses them to continue old tracks, not to start new',
      },
      {
        vi: 'Mở cho mỗi hộp đó một track mới',
        en: 'Opens a new track for each of those boxes',
      },
    ],
    answer: 1,
    why: {
      vi: 'Người bị che một phần vẫn có hộp nhưng điểm thấp; hộp đó đủ để nối track, còn mở track mới thì dễ ra vật ma.',
      en: 'A half-hidden person still has a box, with a low score; good for continuing a track, risky for starting one.',
    },
  },
  {
    lesson: 33,
    question: {
      vi: 'Tua ngược video mà mô hình vẫn đoán y như cũ. Điều đó gợi ý gì?',
      en: 'Played backwards, the video gets the same prediction. What does that suggest?',
    },
    choices: [
      {
        vi: 'Mô hình hiểu chuyển động tốt tới mức không cần thứ tự',
        en: 'It understands motion so well it needs no order',
      },
      {
        vi: 'Video có số khung hình quá ít',
        en: 'The video has too few frames',
      },
      {
        vi: 'Mô hình chưa thật sự dùng thứ tự thời gian',
        en: 'The model is not really using the order of time',
      },
    ],
    answer: 2,
    why: {
      vi: '"Mở cửa" và "đóng cửa" phải khác nhau khi tua ngược; nếu không, có lẽ nó chỉ nhìn bối cảnh của một khung.',
      en: 'Opening and closing a door should differ in reverse; if not, it may just be reading the scene in one frame.',
    },
  },
  {
    lesson: 33,
    question: {
      vi: 'Khi nào không được lật ngang clip để tăng cường dữ liệu?',
      en: 'When must clips not be flipped left to right as augmentation?',
    },
    choices: [
      {
        vi: 'Khi nhãn có hướng, như "đẩy sang trái"',
        en: 'When labels have a direction, like "push left"',
      },
      {
        vi: 'Khi clip được quay vào ban đêm',
        en: 'When clips were filmed at night',
      },
      {
        vi: 'Khi clip dài hơn một phút rưỡi',
        en: 'When clips are longer than a minute and a half',
      },
    ],
    answer: 0,
    why: {
      vi: 'Lật rồi thì tay đẩy sang phải mà nhãn vẫn ghi trái: bạn đang dạy sai cho mô hình.',
      en: 'Once flipped, the hand pushes right while the label still says left: you are teaching it something wrong.',
    },
  },
  {
    lesson: 33,
    question: {
      vi: 'Lấy mẫu khung thưa trải đều cả video thì hợp với việc gì?',
      en: 'What is sparse sampling across a whole video good for?',
    },
    choices: [
      {
        vi: 'Đo chính xác tốc độ của vật',
        en: 'Measuring an object\'s exact speed',
      },
      {
        vi: 'Nắm diễn biến của một hoạt động dài',
        en: 'Following the story of a long activity',
      },
      {
        vi: 'Bắt một động tác nhanh như búng tay',
        en: 'Catching a quick motion such as a finger snap',
      },
    ],
    answer: 1,
    why: {
      vi: 'Khung cách xa nhau kể được câu chuyện nhưng lọt mất chuyển động ngắn; muốn bắt chuyển động thì lấy mẫu dày.',
      en: 'Frames far apart tell the story but miss short motions; to catch motion, sample densely.',
    },
  },
  {
    lesson: 34,
    question: {
      vi: 'Học tự giám sát, loss giảm rất đẹp. Vì sao vẫn phải cảnh giác?',
      en: 'In self-supervised training the loss drops nicely. Why stay wary?',
    },
    choices: [
      {
        vi: 'Loss thấp nghĩa là nhãn bị sai',
        en: 'A low loss means the labels are wrong',
      },
      {
        vi: 'Loss thấp thì mạng chạy chậm hơn',
        en: 'A low loss makes the network slower',
      },
      {
        vi: 'Khi sụp đổ, loss cũng đẹp như vậy',
        en: 'When it collapses the loss looks as good',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nếu mọi ảnh cho cùng một vector thì loss gần 0 mà vô dụng; hãy xem độ trải của vector và điểm k-NN.',
      en: 'If all images give one vector, loss is near 0 and useless; watch the spread of vectors and the k-NN score.',
    },
  },
  {
    lesson: 34,
    question: {
      vi: 'Học đối chiếu với tăng cường đổi màu rất mạnh thì hỏng cho việc nào?',
      en: 'Contrastive training with heavy colour changes hurts which task?',
    },
    choices: [
      {
        vi: 'Phân biệt các loại hoa theo màu',
        en: 'Telling flowers apart by colour',
      },
      {
        vi: 'Đếm số trang của một cuốn sách',
        en: 'Counting the pages of a book',
      },
      {
        vi: 'Nhận ra xe đạp và ô tô',
        en: 'Telling bicycles from cars',
      },
    ],
    answer: 0,
    why: {
      vi: 'Tăng cường là chỗ bạn nói điều gì nên bỏ qua; đổi màu mạnh dạy mạng rằng màu không quan trọng.',
      en: 'Augmentation is where you say what to ignore; heavy colour changes teach the network that colour is irrelevant.',
    },
  },
  {
    lesson: 34,
    question: {
      vi: 'MAE che 75% ảnh. Bộ mã hoá xử lý phần nào?',
      en: 'MAE hides 75% of the image. What does the encoder process?',
    },
    choices: [
      {
        vi: 'Chỉ 75% mảnh đã bị che đi',
        en: 'Only the 75% of patches that are hidden',
      },
      {
        vi: 'Chỉ 25% mảnh còn nhìn thấy',
        en: 'Only the 25% of patches still visible',
      },
      {
        vi: 'Toàn bộ ảnh gốc chưa bị che',
        en: 'The whole original image, unhidden',
      },
    ],
    answer: 1,
    why: {
      vi: 'Nhờ vậy học rất rẻ: phần nặng chỉ chạy trên một phần tư số mảnh, bộ giải mã nhỏ lo đoán phần bị che.',
      en: 'That makes it cheap: the heavy part runs on a quarter of the patches, and a small decoder guesses the rest.',
    },
  },
  {
    lesson: 35,
    question: {
      vi: 'Đưa ảnh con mèo cho CLIP với hai lớp "chó" và "ô tô". Softmax sẽ ra sao?',
      en: 'CLIP gets a cat photo and the classes "dog" and "car". What does softmax give?',
    },
    choices: [
      {
        vi: 'Tự động thêm vào một lớp "mèo"',
        en: 'It adds a "cat" class by itself',
      },
      {
        vi: 'Cả hai lớp đều gần bằng 0 vì không lớp nào khớp',
        en: 'Both classes near 0, as neither of them fits',
      },
      {
        vi: 'Vẫn cộng thành 1, có thể rất cao cho "chó"',
        en: 'Still sums to 1, maybe very high for "dog"',
      },
    ],
    answer: 2,
    why: {
      vi: 'Softmax chỉ chia phần giữa các lớp bạn đưa; muốn biết ảnh có lạ không thì đặt ngưỡng trên độ giống.',
      en: 'Softmax only shares among the classes you give; to notice an odd image, put a threshold on the similarity.',
    },
  },
  {
    lesson: 35,
    question: {
      vi: 'CLIP thường yếu ở loại câu hỏi nào?',
      en: 'What kind of question is CLIP usually weak at?',
    },
    choices: [
      {
        vi: 'Đếm vật và vị trí trái phải',
        en: 'Counting things, and left versus right',
      },
      {
        vi: 'Ảnh này chụp chó hay ô tô',
        en: 'Whether a photo shows a dog or a car',
      },
      {
        vi: 'Ảnh này chụp bãi biển hay rừng',
        en: 'Whether a photo shows a beach or a forest',
      },
    ],
    answer: 0,
    why: {
      vi: 'Nó học ghép ảnh với câu mô tả chung, hiếm khi cần đếm đúng hay phân biệt trái phải, nên không học kỹ.',
      en: 'It learns to pair images with general captions, which seldom need exact counts or sides, so it learns them badly.',
    },
  },
  {
    lesson: 35,
    question: {
      vi: 'Ghi chữ "iPod" lên giấy dán vào quả táo, CLIP dễ gọi nó là gì?',
      en: 'Stick a note saying "iPod" on an apple. What is CLIP likely to call it?',
    },
    choices: [
      {
        vi: 'Tờ giấy, vì giấy nằm ở phía trước',
        en: 'A piece of paper, as the paper is in front',
      },
      {
        vi: 'iPod, vì chữ trong ảnh lừa được nó',
        en: 'An iPod, as text in the image can fool it',
      },
      {
        vi: 'Quả táo, vì nó bỏ qua mọi chữ viết',
        en: 'An apple, as it ignores all writing',
      },
    ],
    answer: 1,
    why: {
      vi: 'Nó học từ ảnh kèm chữ nên chữ viết trong ảnh là tín hiệu rất mạnh, có khi mạnh hơn chính vật thật.',
      en: 'It learned from images with text, so writing is a very strong signal, at times stronger than the object.',
    },
  },
  {
    lesson: 36,
    question: {
      vi: 'Gửi ảnh chụp cả trang hợp đồng, mô hình đọc sai chữ nhỏ. Nên thử gì trước?',
      en: 'You send a whole contract page and the model misreads small print. What first?',
    },
    choices: [
      {
        vi: 'Cắt phần cần đọc ra rồi gửi lại',
        en: 'Crop the part that matters and send it again',
      },
      {
        vi: 'Đổi ảnh sang đen trắng cho nhẹ',
        en: 'Turn the image black and white to save space',
      },
      {
        vi: 'Yêu cầu nó trả lời tự tin hơn',
        en: 'Ask it to answer more confidently',
      },
    ],
    answer: 0,
    why: {
      vi: 'Nhiều hệ tự thu nhỏ ảnh lớn nên chữ nhỏ mất nét trước khi mô hình thấy; cắt ra thì chữ được giữ to.',
      en: 'Many systems shrink large images, so small print is lost before the model sees it; a crop keeps it big.',
    },
  },
  {
    lesson: 36,
    question: {
      vi: 'Cách nào giúp giảm chuyện mô hình nhìn ảnh rồi bịa?',
      en: 'What helps against a vision-language model making things up?',
    },
    choices: [
      {
        vi: 'Hỏi lại đúng y nguyên câu đó thêm một lần nữa',
        en: 'Ask it exactly the same question once more',
      },
      {
        vi: 'Tin phần nó tự giải thích suy luận',
        en: 'Trust its own explanation of its reasoning',
      },
      {
        vi: 'Bắt nó trích bằng chứng rồi kiểm bằng code',
        en: 'Make it quote evidence, then check it with code',
      },
    ],
    answer: 2,
    why: {
      vi: 'Lời giải thích cũng là chữ nó sinh ra; con số trích từ ảnh thì có thể cộng lại, đối chiếu và bắt lỗi.',
      en: 'The explanation is generated text too; figures quoted from the image can be added up and cross-checked.',
    },
  },
  {
    lesson: 36,
    question: {
      vi: 'Khi nào mạng chuyên nhỏ vẫn đáng chọn hơn VLM?',
      en: 'When is a small specialised network still the better choice than a VLM?',
    },
    choices: [
      {
        vi: 'Việc thay đổi mỗi ngày, ít ảnh',
        en: 'A task that changes daily, with few images',
      },
      {
        vi: 'Việc cố định, số lượng ảnh rất lớn',
        en: 'A fixed task over a very large number of images',
      },
      {
        vi: 'Cần hỏi đáp tự do về nội dung ảnh',
        en: 'Free questions and answers about an image',
      },
    ],
    answer: 1,
    why: {
      vi: 'Cùng một việc lặp hàng triệu lần thì mạng nhỏ rẻ hơn, nhanh hơn và dễ đo; VLM hợp với việc linh hoạt.',
      en: 'Repeated millions of times, a small network is cheaper, faster and easier to measure; a VLM suits varied work.',
    },
  },
  {
    lesson: 37,
    question: {
      vi: 'Vì sao lấy z bất kỳ cho autoencoder thường lại ra ảnh vô nghĩa?',
      en: 'Why does a random z give a plain autoencoder\'s decoder nonsense?',
    },
    choices: [
      {
        vi: 'Bộ giải mã chỉ nhận vào ảnh màu',
        en: 'The decoder only takes colour images',
      },
      {
        vi: 'Mã z đưa vào luôn luôn phải bằng đúng số 0 mới được',
        en: 'The code z you give always has to be exactly 0',
      },
      {
        vi: 'Không gian mã có nhiều vùng chưa từng dùng tới',
        en: 'Much of its code space was never used in training',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nó chỉ học giải mã những mã từng gặp; VAE thêm KL để các mã phủ kín một vùng, lấy chỗ nào cũng có nghĩa.',
      en: 'It only learned to decode codes it met; the VAE\'s KL term makes codes fill a region, so any point means something.',
    },
  },
  {
    lesson: 37,
    question: {
      vi: 'Vì sao ảnh do VAE dựng lại thường mờ?',
      en: 'Why are images rebuilt by a VAE often blurry?',
    },
    choices: [
      {
        vi: 'Nó lấy trung bình của nhiều khả năng',
        en: 'It averages over several possibilities',
      },
      {
        vi: 'Nó chỉ được học từ những ảnh mờ',
        en: 'It was only trained on blurry images',
      },
      {
        vi: 'Nó cố tình thêm một lớp lọc Gauss',
        en: 'It adds a Gaussian filter on purpose',
      },
    ],
    answer: 0,
    why: {
      vi: 'Không chắc sợi tóc nằm đâu thì đoán ở giữa là ít bị phạt nhất, và trung bình của các ảnh nét là một ảnh mờ.',
      en: 'Unsure where a hair lies, the middle costs least; and the average of sharp images is a blurry one.',
    },
  },
  {
    lesson: 37,
    question: {
      vi: 'GAN của bạn ra 100 khuôn mặt rất đẹp nhưng gần giống nhau. Đó là lỗi gì?',
      en: 'Your GAN makes 100 lovely faces that all look alike. What is the fault?',
    },
    choices: [
      {
        vi: 'Overfit: thuộc lòng ảnh test',
        en: 'Overfitting: it memorised the test images',
      },
      {
        vi: 'Sụp mode: mất đa dạng',
        en: 'Mode collapse: diversity is lost',
      },
      {
        vi: 'Underfit: học chưa đủ lâu',
        en: 'Underfitting: it has not trained long enough',
      },
    ],
    answer: 1,
    why: {
      vi: 'G tìm ra vài kiểu luôn lừa được D rồi cứ lặp lại; xem từng ảnh đẹp thì không thấy, phải xem cả loạt.',
      en: 'G found a few faces that always fool D and repeats them; single images hide it, a whole grid shows it.',
    },
  },
  {
    lesson: 38,
    question: {
      vi: 'Mỗi bước huấn luyện diffusion làm gì?',
      en: 'What happens in one training step of a diffusion model?',
    },
    choices: [
      {
        vi: 'Chạy đủ mọi bước đi từ nhiễu về tới ảnh sạch',
        en: 'Runs every step from pure noise to a clean image',
      },
      {
        vi: 'Huấn luyện một mạng riêng cho từng bước',
        en: 'Trains a separate network for every step',
      },
      {
        vi: 'Lấy một mức nhiễu ngẫu nhiên rồi đoán nhiễu',
        en: 'Picks one random noise level and predicts the noise',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nhờ công thức đóng, nhảy thẳng tới mức nhiễu t bất kỳ được; một mạng dùng chung và nhận t làm đầu vào.',
      en: 'A closed formula jumps straight to any noise level t; a single shared network takes t as an input.',
    },
  },
  {
    lesson: 38,
    question: {
      vi: 'So với GAN, diffusion phải trả giá ở chỗ nào?',
      en: 'Compared with a GAN, what does diffusion pay?',
    },
    choices: [
      {
        vi: 'Phải chạy mạng nhiều lần cho một ảnh',
        en: 'It runs the network many times for one image',
      },
      {
        vi: 'Ảnh vẽ ra kém đa dạng hơn hẳn so với GAN',
        en: 'Its images are far less varied than a GAN gives',
      },
      {
        vi: 'Huấn luyện dễ mất cân bằng hơn',
        en: 'Its training loses balance more easily',
      },
    ],
    answer: 0,
    why: {
      vi: 'Đổi lại nó học ổn định và đa dạng hơn; DDIM nhảy cóc nhiều bước để giảm số lần chạy.',
      en: 'In return it trains steadily and gives more variety; DDIM skips steps to cut the number of runs.',
    },
  },
  {
    lesson: 38,
    question: {
      vi: 'DDIM giúp vẽ nhanh hơn bằng cách nào?',
      en: 'How does DDIM make drawing faster?',
    },
    choices: [
      {
        vi: 'Huấn luyện lại một mạng khác nhỏ hơn hẳn',
        en: 'It retrains another, much smaller network',
      },
      {
        vi: 'Nhảy cóc qua nhiều bước, không cần học lại',
        en: 'It skips steps, with no retraining',
      },
      {
        vi: 'Bắt đầu từ ảnh thật thay vì nhiễu',
        en: 'It starts from a real photo, not from noise',
      },
    ],
    answer: 1,
    why: {
      vi: 'Mỗi bước nó suy ra ảnh sạch tạm rồi lùi về một mức nhiễu thấp hơn tuỳ chọn, nên vài chục bước là đủ.',
      en: 'Each step estimates the clean image, then goes back to any lower noise level, so a few dozen steps will do.',
    },
  },
  {
    lesson: 39,
    question: {
      vi: 'Tăng hệ số guidance w lên thật cao thì ảnh thường ra sao?',
      en: 'What usually happens when guidance w is set very high?',
    },
    choices: [
      {
        vi: 'Đa dạng hơn nhưng lạc đề',
        en: 'More variety, but off the subject',
      },
      {
        vi: 'Mờ dần rồi thành nhiễu trắng',
        en: 'They blur and then become white noise',
      },
      {
        vi: 'Gắt màu và na ná nhau',
        en: 'Harsh colours, and images that look alike',
      },
    ],
    answer: 2,
    why: {
      vi: 'Guidance đổi đa dạng lấy nghe lời; kéo quá tay thì màu bị cháy và ảnh nào cũng theo một kiểu.',
      en: 'Guidance trades variety for obedience; pulled too hard, colours burn and every image follows one pattern.',
    },
  },
  {
    lesson: 39,
    question: {
      vi: 'Vì sao latent diffusion chạy rẻ hơn diffusion trên pixel?',
      en: 'Why is latent diffusion cheaper than diffusion on pixels?',
    },
    choices: [
      {
        vi: 'Nó gỡ nhiễu trong không gian đã nén',
        en: 'It removes noise in a compressed space',
      },
      {
        vi: 'Nó bỏ hẳn bước đọc câu mô tả',
        en: 'It skips reading the prompt altogether',
      },
      {
        vi: 'Nó chỉ vẽ được ảnh đen trắng',
        en: 'It can only draw black and white images',
      },
    ],
    answer: 0,
    why: {
      vi: 'VAE nén ảnh nhỏ đi nhiều lần trước, diffusion làm việc trên bản nhỏ đó, cuối cùng mới giải nén ra ảnh.',
      en: 'A VAE first makes the image many times smaller, diffusion works on that, and only then is it decoded.',
    },
  },
  {
    lesson: 39,
    question: {
      vi: 'Muốn giữ đúng tư thế người mẫu khi vẽ ảnh mới thì dùng gì?',
      en: 'Which tool keeps a model\'s exact pose in a newly drawn image?',
    },
    choices: [
      {
        vi: 'Một câu lệnh dài hơn',
        en: 'A longer prompt',
      },
      {
        vi: 'ControlNet',
        en: 'ControlNet',
      },
      {
        vi: 'Điểm FID',
        en: 'An FID score',
      },
    ],
    answer: 1,
    why: {
      vi: 'ControlNet nhận thêm khung xương, nét vẽ hay độ sâu để khoá bố cục; LoRA thì lo chủ thể và phong cách.',
      en: 'ControlNet takes a skeleton, outline or depth map to fix the layout; LoRA handles subject and style.',
    },
  },
  {
    lesson: 40,
    question: {
      vi: 'Ảnh siêu phân giải bằng GAN nét hơn nhưng PSNR lại thấp hơn. Vì sao?',
      en: 'GAN super-resolution looks sharper yet scores a lower PSNR. Why?',
    },
    choices: [
      {
        vi: 'PSNR vốn chỉ dùng được cho những ảnh đen trắng',
        en: 'PSNR only ever works for black and white images',
      },
      {
        vi: 'Chi tiết nét là đoán ra, không khớp từng pixel',
        en: 'Its sharp detail is guessed and differs per pixel',
      },
      {
        vi: 'GAN làm thay đổi kích thước của ảnh',
        en: 'The GAN changes the size of the image',
      },
    ],
    answer: 1,
    why: {
      vi: 'PSNR thưởng cho đáp án trung bình hơi mờ; GAN chọn hẳn một đáp án nên nhìn đẹp mà lệch ảnh gốc.',
      en: 'PSNR rewards the slightly blurry average; a GAN commits to one answer, which looks good but differs.',
    },
  },
  {
    lesson: 40,
    question: {
      vi: 'Gộp 16 khung chụp liên tiếp đã căn thẳng thì nhiễu giảm mấy lần?',
      en: 'Averaging 16 aligned frames lowers the noise how many times?',
    },
    choices: [
      {
        vi: '16 lần',
        en: '16 times',
      },
      {
        vi: '2 lần',
        en: 'Twice',
      },
      {
        vi: '4 lần',
        en: '4 times',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nhiễu ngẫu nhiên giảm theo căn bậc hai số khung: căn của 16 là 4. Chưa căn thẳng thì chỉ được ảnh nhoè.',
      en: 'Random noise falls with the square root of the count: the root of 16 is 4. Unaligned, you only get blur.',
    },
  },
  {
    lesson: 40,
    question: {
      vi: 'Vì sao ảnh đã "làm nét" bằng AI không dùng làm bằng chứng được?',
      en: 'Why can an AI-sharpened image not serve as evidence?',
    },
    choices: [
      {
        vi: 'Chi tiết thêm vào là do mô hình bịa ra',
        en: 'The added detail is made up by the model',
      },
      {
        vi: 'Ảnh làm nét luôn bị mất hết màu',
        en: 'Sharpening always removes all colour',
      },
      {
        vi: 'Ảnh làm nét có dung lượng quá lớn',
        en: 'Sharpened files are far too large',
      },
    ],
    answer: 0,
    why: {
      vi: 'Nhiều ảnh gốc khác nhau cho cùng một ảnh mờ; mô hình chọn cái hợp lý, chưa chắc là cái đã xảy ra.',
      en: 'Many originals give the same blurry image; the model picks a plausible one, not necessarily the true one.',
    },
  },
  {
    lesson: 41,
    question: {
      vi: 'Mô hình trả về độ sâu tương đối. Muốn ra mét thì cần thêm gì?',
      en: 'A model returns relative depth. What is needed to get metres?',
    },
    choices: [
      {
        vi: 'Chạy lại mô hình thêm vài lần nữa',
        en: 'Running the model again a few more times',
      },
      {
        vi: 'Vài điểm đo thật để tìm tỉ lệ và độ dịch',
        en: 'A few real measurements to find scale and shift',
      },
      {
        vi: 'Nhân tất cả với chiều rộng của ảnh tính bằng pixel',
        en: 'Multiplying it all by the image width in pixels',
      },
    ],
    answer: 1,
    why: {
      vi: 'Còn thiếu hai số s và t, mà đa số mô hình lại trả nghịch đảo độ sâu; chỉ nhân một hằng số là sai.',
      en: 'Two numbers, s and t, are missing, and most models return inverse depth; one constant is not enough.',
    },
  },
  {
    lesson: 41,
    question: {
      vi: 'Chạy mô hình độ sâu từng khung video riêng lẻ, cảnh bị "thở" phập phồng. Vì sao?',
      en: 'Depth run on each video frame alone makes the scene "breathe". Why?',
    },
    choices: [
      {
        vi: 'Camera đã bị hỏng ống kính',
        en: 'The camera\'s lens is broken',
      },
      {
        vi: 'Video có quá nhiều màu sắc',
        en: 'The video has too many colours',
      },
      {
        vi: 'Tỉ lệ đoán ra đổi theo từng khung',
        en: 'The guessed scale changes from frame to frame',
      },
    ],
    answer: 2,
    why: {
      vi: 'Mỗi khung được đoán độc lập nên không ai giữ tỉ lệ chung; dùng mô hình cho video hoặc căn các khung với nhau.',
      en: 'Each frame is guessed on its own, with no shared scale; use a video model or align the frames.',
    },
  },
  {
    lesson: 41,
    question: {
      vi: 'Từ một ảnh duy nhất, mô hình đoán độ sâu dựa vào đâu?',
      en: 'From a single image, what does a depth model go by?',
    },
    choices: [
      {
        vi: 'Phối cảnh, che khuất và cỡ quen thuộc',
        en: 'Perspective, overlap and familiar sizes',
      },
      {
        vi: 'Thị sai giữa mắt trái và mắt phải',
        en: 'Disparity between a left and a right eye',
      },
      {
        vi: 'Thời gian ánh sáng dội ngược về',
        en: 'The time light takes to bounce back',
      },
    ],
    answer: 0,
    why: {
      vi: 'Một ảnh không có phép đo nào, chỉ có dấu hiệu quen mắt; vì vậy đừng dùng nó cho việc an toàn.',
      en: 'One image holds no measurement, only familiar cues; so it is not to be relied on for safety.',
    },
  },
  {
    lesson: 42,
    question: {
      vi: 'Camera độ sâu trả về giá trị 0 tại một pixel. Nên hiểu sao?',
      en: 'A depth camera returns 0 at a pixel. What does it mean?',
    },
    choices: [
      {
        vi: 'Vật nằm sát ngay ống kính',
        en: 'The object is right against the lens',
      },
      {
        vi: 'Không đo được ở điểm đó',
        en: 'Nothing could be measured there',
      },
      {
        vi: 'Vật nằm xa vô cùng tận',
        en: 'The object is infinitely far away',
      },
    ],
    answer: 1,
    why: {
      vi: '0 là dấu "không có số đo", thường do mặt bóng, trong suốt hay quá gần; phải lọc bỏ trước khi tính.',
      en: '0 marks "no reading", often from shiny, clear or too-near surfaces; filter it out before computing.',
    },
  },
  {
    lesson: 42,
    question: {
      vi: 'Vì sao PointNet dùng phép max trên các điểm?',
      en: 'Why does PointNet take a max over the points?',
    },
    choices: [
      {
        vi: 'Để đổi thứ tự điểm thì kết quả vẫn vậy',
        en: 'So the order of the points does not matter',
      },
      {
        vi: 'Để chỉ giữ lại đúng điểm cao nhất',
        en: 'So only the highest point is kept',
      },
      {
        vi: 'Để đổi đơn vị từ mét sang milimét',
        en: 'To turn metres into millimetres',
      },
    ],
    answer: 0,
    why: {
      vi: 'Đám mây điểm là một tập, không có thứ tự; max của một tập không phụ thuộc ta liệt kê theo kiểu nào.',
      en: 'A point cloud is a set with no order; the max of a set is the same however it is listed.',
    },
  },
  {
    lesson: 42,
    question: {
      vi: 'ICP ghép hai đám mây điểm nhưng kẹt ở vị trí sai. Nên làm gì?',
      en: 'ICP gets stuck aligning two point clouds in the wrong place. What helps?',
    },
    choices: [
      {
        vi: 'Tăng số vòng lặp lên gấp mười',
        en: 'Run ten times as many iterations',
      },
      {
        vi: 'Xoá ngẫu nhiên một nửa số điểm',
        en: 'Delete half of the points at random',
      },
      {
        vi: 'Cho một vị trí khởi đầu gần đúng hơn',
        en: 'Give it a better starting position',
      },
    ],
    answer: 2,
    why: {
      vi: 'ICP chỉ đi xuống cực tiểu gần nhất; đã kẹt thì lặp thêm vẫn đứng đó, phải khởi đầu lại từ chỗ đủ gần.',
      en: 'ICP only walks to the nearest minimum; once stuck, more rounds stay there, so start again from close by.',
    },
  },
  {
    lesson: 43,
    question: {
      vi: 'Học xong một NeRF cho phòng khách, dùng nó cho phòng ngủ được không?',
      en: 'A NeRF is trained on the living room. Does it work for the bedroom?',
    },
    choices: [
      {
        vi: 'Được, vì nó đã hiểu mọi căn phòng',
        en: 'Yes, as it now understands all rooms',
      },
      {
        vi: 'Không, mỗi cảnh phải tối ưu riêng',
        en: 'No, every scene is optimised on its own',
      },
      {
        vi: 'Được, chỉ cần đổi màu tường',
        en: 'Yes, only the wall colour must be changed',
      },
    ],
    answer: 1,
    why: {
      vi: 'Trọng số của NeRF chính là cảnh đó: một hàm từ vị trí và hướng nhìn ra màu và độ đặc của riêng nơi ấy.',
      en: 'The weights of a NeRF are that scene: a function from place and direction to its own colour and density.',
    },
  },
  {
    lesson: 43,
    question: {
      vi: 'So với NeRF, Gaussian Splatting đổi cái gì lấy tốc độ vẽ?',
      en: 'Compared with NeRF, what does Gaussian Splatting give up for drawing speed?',
    },
    choices: [
      {
        vi: 'Tốn bộ nhớ cho hàng triệu đốm',
        en: 'Memory, for millions of splats',
      },
      {
        vi: 'Không vẽ được vật có màu',
        en: 'It cannot draw coloured things',
      },
      {
        vi: 'Phải chụp cảnh vào ban đêm',
        en: 'The scene must be shot at night',
      },
    ],
    answer: 0,
    why: {
      vi: 'Cảnh là danh sách đốm elip tường minh nên vẽ rất nhanh nhưng nặng; NeRF gọn trong một mạng mà vẽ chậm.',
      en: 'The scene is an explicit list of blobs: fast to draw but heavy; a NeRF is compact in a network but slow.',
    },
  },
  {
    lesson: 43,
    question: {
      vi: 'Ảnh dựng ra rất đẹp. Có chắc hình học 3D đã đúng chưa?',
      en: 'The rendered images look great. Does that mean the 3D geometry is right?',
    },
    choices: [
      {
        vi: 'Rồi, nếu đã xem đúng các góc đã chụp',
        en: 'Yes, if you looked at the angles that were shot',
      },
      {
        vi: 'Rồi, ảnh đã đẹp thì chắc chắn hình học phải đúng',
        en: 'Yes, good images prove that the geometry is right',
      },
      {
        vi: 'Chưa, màu theo hướng nhìn che được bề mặt sai',
        en: 'No, view-dependent colour can hide wrong surfaces',
      },
    ],
    answer: 2,
    why: {
      vi: 'Mô hình có thể tô màu khác nhau cho từng hướng để bù bề mặt lệch; muốn đo đạc thì phải kiểm riêng.',
      en: 'It can paint each direction differently to make up for a wrong surface; to measure, check geometry itself.',
    },
  },
  {
    lesson: 44,
    question: {
      vi: 'Chiếu điểm LiDAR lên ảnh, vì sao phải bỏ các điểm có Z âm?',
      en: 'Projecting LiDAR onto an image, why drop points with negative Z?',
    },
    choices: [
      {
        vi: 'Chúng có màu sắc không đúng với màu ngoài thực tế',
        en: 'Their colour does not match the colour in reality',
      },
      {
        vi: 'Chúng ở sau camera mà vẫn rơi vào giữa ảnh',
        en: 'They are behind the camera yet land in the image',
      },
      {
        vi: 'Chúng nằm quá xa nên bị nhiễu nặng',
        en: 'They are so far away that they are noisy',
      },
    ],
    answer: 1,
    why: {
      vi: 'Phép chia cho Z âm vẫn cho ra một pixel hợp lệ, nên xe phía sau hiện lên như đang ở phía trước.',
      en: 'Dividing by a negative Z still gives a valid pixel, so a car behind shows up as if it were ahead.',
    },
  },
  {
    lesson: 44,
    question: {
      vi: 'Ghép camera với LiDAR cần hai điều kiện nào?',
      en: 'Which two things does fusing camera and LiDAR need?',
    },
    choices: [
      {
        vi: 'Hiệu chỉnh vị trí và đồng bộ thời gian',
        en: 'Calibrated positions and synchronised time',
      },
      {
        vi: 'Cùng hãng sản xuất và cùng màu vỏ',
        en: 'The same maker and the same colour of case',
      },
      {
        vi: 'Trời nắng và đường không có xe',
        en: 'Sunny weather and an empty road',
      },
    ],
    answer: 0,
    why: {
      vi: 'Sai vị trí thì mọi thứ lệch đều, sai giờ thì vật chạy nhanh lệch nhiều; rung và nhiệt còn làm xê dịch dần.',
      en: 'Wrong positions shift everything, wrong time shifts fast things most; vibration and heat make it drift.',
    },
  },
  {
    lesson: 44,
    question: {
      vi: 'Mạng chiếm chỗ (occupancy) hữu ích nhất khi gặp gì?',
      en: 'When is an occupancy network most useful?',
    },
    choices: [
      {
        vi: 'Biển báo đã có trong tập huấn luyện',
        en: 'A road sign seen in the training set',
      },
      {
        vi: 'Chiếc xe con đi trên đường trống',
        en: 'An ordinary car on an empty road',
      },
      {
        vi: 'Vật lạ chưa có trong danh sách lớp',
        en: 'An odd object that is in no class list',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nó hỏi chỗ này có bị chiếm không chứ không hỏi đó là gì, nên vẫn tránh được cái thang rơi giữa đường.',
      en: 'It asks whether a place is taken, not what is there, so it still avoids a ladder lying on the road.',
    },
  },
  {
    lesson: 45,
    question: {
      vi: 'Ảnh cắt từ video mà chia ngẫu nhiên thành train và test thì sao?',
      en: 'Frames from videos are split at random into train and test. What happens?',
    },
    choices: [
      {
        vi: 'Khung gần giống nhau nằm ở cả hai bên',
        en: 'Near-identical frames land on both sides',
      },
      {
        vi: 'Mô hình sẽ không bao giờ hội tụ',
        en: 'The model will never converge',
      },
      {
        vi: 'Tập test sẽ có quá nhiều lớp',
        en: 'The test set ends up with too many classes',
      },
    ],
    answer: 0,
    why: {
      vi: 'Hai khung cách nhau một phần mấy giây gần như là một ảnh, điểm test cao giả; phải chia theo từng video.',
      en: 'Frames a fraction of a second apart are all but one image, so scores look too good; split by video.',
    },
  },
  {
    lesson: 45,
    question: {
      vi: 'Đã có 10 nghìn ảnh ban ngày. Nên thu thêm ảnh nào?',
      en: 'You have 10 thousand daytime photos. Which should you collect next?',
    },
    choices: [
      {
        vi: 'Thêm 10 nghìn ảnh ban ngày nữa',
        en: 'Another 10 thousand in the daytime',
      },
      {
        vi: 'Vài trăm ảnh ban đêm và trời mưa',
        en: 'A few hundred at night and in the rain',
      },
      {
        vi: 'Bản sao đã xoay của ảnh đang có',
        en: 'Rotated copies of the ones you have',
      },
    ],
    answer: 1,
    why: {
      vi: 'Thêm loại đã có gần như không đổi gì; hãy đếm theo từng điều kiện rồi lấp chỗ đang trống.',
      en: 'More of the same changes almost nothing; count by condition and fill the gaps.',
    },
  },
  {
    lesson: 45,
    question: {
      vi: 'Chỉ số kappa giữa hai người gắn nhãn đo điều gì?',
      en: 'What does kappa between two annotators measure?',
    },
    choices: [
      {
        vi: 'Tốc độ gắn nhãn trung bình của hai người',
        en: 'The average labelling speed of the two',
      },
      {
        vi: 'Tỉ lệ ảnh bị hỏng trong bộ dữ liệu',
        en: 'The share of broken images in the data',
      },
      {
        vi: 'Mức đồng ý sau khi trừ phần trùng do may',
        en: 'Agreement beyond what chance would give',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nếu 95% ảnh là "không", hai người đoán bừa cũng trùng nhiều; kappa thấp là hướng dẫn gắn nhãn chưa rõ.',
      en: 'If 95% are "no", blind guessing agrees a lot too; a low kappa says the labelling guide is unclear.',
    },
  },
  {
    lesson: 46,
    question: {
      vi: 'Mô hình tốt lúc học mà chạy thật lại kém. Nên kiểm gì trước tiên?',
      en: 'A model is good in training but poor in production. What to check first?',
    },
    choices: [
      {
        vi: 'Màu giao diện của ứng dụng',
        en: 'The colours of the app\'s interface',
      },
      {
        vi: 'Mảng số đưa vào mô hình ở hai nơi có giống nhau',
        en: 'Whether both feed the model the same numbers',
      },
      {
        vi: 'Mô hình đang dùng đã có đủ nhiều lớp hay là chưa',
        en: 'Whether the model in use has enough layers by now',
      },
    ],
    answer: 1,
    why: {
      vi: 'Lệch tiền xử lý (BGR với RGB, chuẩn hoá, cách đổi cỡ) là lỗi số một: so thẳng hai mảng số là thấy.',
      en: 'Preprocessing mismatch (BGR or RGB, scaling, resizing) is the top bug: compare the two arrays directly.',
    },
  },
  {
    lesson: 46,
    question: {
      vi: 'Vì sao nên báo độ trễ p95 thay vì chỉ trung bình?',
      en: 'Why report p95 latency and not only the mean?',
    },
    choices: [
      {
        vi: 'Trung bình giấu đi những lần rất chậm',
        en: 'The mean hides the very slow runs',
      },
      {
        vi: 'p95 luôn là con số nhỏ hơn trung bình',
        en: 'p95 is always smaller than the mean',
      },
      {
        vi: 'Trung bình không đo được trên GPU',
        en: 'The mean cannot be measured on a GPU',
      },
    ],
    answer: 0,
    why: {
      vi: 'Cứ 20 lần thì có 1 lần chậm hơn p95; người dùng nhớ những lần giật đó chứ không nhớ con số trung bình.',
      en: 'One run in 20 is slower than p95; users remember those stutters, not the average.',
    },
  },
  {
    lesson: 46,
    question: {
      vi: 'Lượng tử hoá int8 xong nên kiểm tra thêm điều gì?',
      en: 'After int8 quantisation, what else should be checked?',
    },
    choices: [
      {
        vi: 'Số lớp của mạng có tăng lên không',
        en: 'Whether the network gained any layers',
      },
      {
        vi: 'Chỉ cần accuracy chung là đủ',
        en: 'Overall accuracy alone is enough',
      },
      {
        vi: 'Điểm của từng lớp, nhất là lớp hiếm',
        en: 'The score of each class, rare ones above all',
      },
    ],
    answer: 2,
    why: {
      vi: 'Accuracy chung gần như đứng yên khi một lớp hiếm rớt thảm; và phải đo khoảng giá trị bằng ảnh thật.',
      en: 'Overall accuracy barely moves while a rare class collapses; and calibrate the ranges on real images.',
    },
  },
  {
    lesson: 47,
    question: {
      vi: 'PPV đo ở bệnh viện là 80%. Đem sàng lọc cộng đồng thì sao?',
      en: 'PPV is 80% in a hospital. What about screening the general public?',
    },
    choices: [
      {
        vi: 'Vẫn đúng 80%, vì cùng một mô hình',
        en: 'Still 80%, as the model is the same',
      },
      {
        vi: 'Cao hơn, vì có nhiều người hơn',
        en: 'Higher, as there are more people',
      },
      {
        vi: 'Thấp hơn nhiều, vì người bệnh hiếm hơn',
        en: 'Much lower, as the disease is rarer there',
      },
    ],
    answer: 2,
    why: {
      vi: 'Người khoẻ càng đông thì số báo nhầm càng lấn át số ca thật, dù độ nhạy và độ đặc hiệu không đổi.',
      en: 'The more healthy people, the more false alarms outnumber real cases, though the model is unchanged.',
    },
  },
  {
    lesson: 47,
    question: {
      vi: 'Nhà máy chỉ có vài ảnh sản phẩm lỗi. Nên bắt đầu thế nào?',
      en: 'A factory has only a few photos of defects. How should it start?',
    },
    choices: [
      {
        vi: 'Học hàng bình thường rồi báo cái khác lạ',
        en: 'Learn what is normal and flag what differs',
      },
      {
        vi: 'Huấn luyện ngay một bộ phân loại tốt và lỗi',
        en: 'Train a good-or-defective classifier at once',
      },
      {
        vi: 'Chờ đủ một triệu ảnh lỗi rồi mới làm',
        en: 'Wait until there are a million defect photos',
      },
    ],
    answer: 0,
    why: {
      vi: 'Hàng tốt thì vô số, còn lỗi mới mỗi lần một kiểu; phát hiện bất thường không cần thấy trước kiểu lỗi nào.',
      en: 'Good parts are plentiful and each defect is new; anomaly detection needs no example of it beforehand.',
    },
  },
  {
    lesson: 47,
    question: {
      vi: 'Vì sao không nên đổi màu ngẫu nhiên khi tăng cường ảnh CT?',
      en: 'Why not change brightness at random when augmenting CT images?',
    },
    choices: [
      {
        vi: 'Ảnh CT luôn có sẵn ba kênh màu',
        en: 'CT images always come with three channels',
      },
      {
        vi: 'Giá trị pixel là số đo vật lý có nghĩa',
        en: 'Pixel values are physical measurements',
      },
      {
        vi: 'Ảnh CT không thể lưu vào đĩa cứng',
        en: 'CT images cannot be saved to disk',
      },
    ],
    answer: 1,
    why: {
      vi: 'Trong CT, mỗi con số nói mô đó đặc tới đâu; đổi số là biến xương thành mô mềm, dạy sai cho mô hình.',
      en: 'In CT each number says how dense the tissue is; change it and bone turns into soft tissue.',
    },
  },
  {
    lesson: 48,
    question: {
      vi: 'Bỏ cột giới tính khỏi dữ liệu thì mô hình đã công bằng chưa?',
      en: 'Is a model fair once the gender column is removed from the data?',
    },
    choices: [
      {
        vi: 'Rồi, miễn là accuracy chung trên 90%',
        en: 'Yes, as long as overall accuracy is over 90%',
      },
      {
        vi: 'Rồi, vì mô hình không còn cách nào biết giới tính nữa',
        en: 'Yes, as the model has no way left to know the gender',
      },
      {
        vi: 'Chưa, nó đoán được từ thứ khác và ta hết đo được',
        en: 'No: it infers it elsewhere, and you cannot measure',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nhiều thứ khác mang cùng thông tin; mất cột đó, bạn còn không tách nhóm ra để xem nhóm nào bị sai nhiều.',
      en: 'Other things carry the same information; without the column you cannot even see which group fares worse.',
    },
  },
  {
    lesson: 48,
    question: {
      vi: 'Mô hình rất tự tin với một ảnh. Có phải ảnh đó quen thuộc với nó?',
      en: 'A model is very confident about an image. Does that mean it is a familiar kind?',
    },
    choices: [
      {
        vi: 'Đúng, tự tin cao nghĩa là đã gặp từ lúc học',
        en: 'Yes, high confidence means it was seen before',
      },
      {
        vi: 'Không hẳn, ảnh lạ cũng có thể rất tự tin',
        en: 'Not really, odd images can score high too',
      },
      {
        vi: 'Đúng, nếu đó là ảnh có nhiều màu',
        en: 'Yes, if the image is colourful',
      },
    ],
    answer: 1,
    why: {
      vi: 'Softmax buộc phải chia phần cho các lớp đã biết; vì vậy cần cách phát hiện ảnh lạ và người nhận ca khó.',
      en: 'Softmax must share itself among known classes; so detect odd inputs and have a person take the hard ones.',
    },
  },
  {
    lesson: 48,
    question: {
      vi: 'Cách bảo vệ riêng tư tốt nhất với hình ảnh khách là gì?',
      en: 'What is the best way to protect visitors\' privacy with images?',
    },
    choices: [
      {
        vi: 'Không thu thập nếu không thật sự cần',
        en: 'Not collecting them unless truly needed',
      },
      {
        vi: 'Gửi hết lên máy chủ rồi mã hoá',
        en: 'Sending all to a server, then encrypting',
      },
      {
        vi: 'Đổi tên file ảnh thành số ngẫu nhiên',
        en: 'Renaming the image files to random numbers',
      },
    ],
    answer: 0,
    why: {
      vi: 'Thứ không có thì không lộ được; kế đó là xử lý ngay trên máy của họ, không cho ảnh rời đi.',
      en: 'What you do not hold cannot leak; next best is processing on their own device so images never leave.',
    },
  },
  {
    lesson: 49,
    question: {
      vi: 'Nhận cử chỉ tay với ngưỡng khoảng cách bằng pixel thì hỏng khi nào?',
      en: 'When does a pixel threshold for hand gestures break down?',
    },
    choices: [
      {
        vi: 'Khi người chơi dùng tay trái',
        en: 'When the player uses the left hand',
      },
      {
        vi: 'Khi trò chơi kéo dài hơn năm ván',
        en: 'When the game lasts more than five rounds',
      },
      {
        vi: 'Khi người chơi lùi ra xa camera',
        en: 'When the player steps back from the camera',
      },
    ],
    answer: 2,
    why: {
      vi: 'Tay ở xa thì mọi khoảng cách co lại; lấy tỉ số so với cỡ bàn tay thì xa gần gì cũng như nhau.',
      en: 'Farther away every distance shrinks; a ratio to the size of the hand stays the same near or far.',
    },
  },
  {
    lesson: 49,
    question: {
      vi: 'Vì sao cho phép hệ thống trả lời "không chắc"?',
      en: 'Why let the system answer "not sure"?',
    },
    choices: [
      {
        vi: 'Đoán bừa giữa chừng làm người chơi bực hơn',
        en: 'A wrong guess annoys the player more',
      },
      {
        vi: 'Để chương trình dùng ít bộ nhớ hơn',
        en: 'So the program uses less memory',
      },
      {
        vi: 'Để khỏi phải viết luật cho lá bao',
        en: 'So no rule is needed for paper',
      },
    ],
    answer: 0,
    why: {
      vi: 'Lúc tay đang chuyển thì chưa là búa, kéo hay bao; chờ tay dừng rồi bỏ phiếu vài khung mới đáng tin.',
      en: 'A hand in motion is no gesture yet; waiting for it to rest and voting over several frames is reliable.',
    },
  },
  {
    lesson: 49,
    question: {
      vi: 'Nhận búa, kéo, bao từ 21 điểm mốc thì nên bắt đầu bằng gì?',
      en: 'Rock, paper, scissors from 21 landmarks: what should you start with?',
    },
    choices: [
      {
        vi: 'Thuê máy chủ GPU cho từng ván chơi',
        en: 'A rented GPU server for every round',
      },
      {
        vi: 'Vài dòng luật về ngón duỗi hay gập',
        en: 'A few rules on which fingers are straight',
      },
      {
        vi: 'Gom 100 nghìn ảnh rồi huấn luyện mạng',
        en: '100 thousand photos and a trained network',
      },
    ],
    answer: 1,
    why: {
      vi: 'Điểm mốc đã làm xong phần khó; đếm ngón duỗi là đủ phân biệt, chỉ huấn luyện khi luật không còn đủ.',
      en: 'Landmarks do the hard part; counting straight fingers is enough, so train only when rules fall short.',
    },
  },
  {
    lesson: 50,
    question: {
      vi: 'Đọc paper theo ba lượt thì lượt đầu nhằm việc gì?',
      en: 'In three-pass paper reading, what is the first pass for?',
    },
    choices: [
      {
        vi: 'Một giờ để chứng minh từng công thức',
        en: 'An hour to prove every formula',
      },
      {
        vi: 'Cả một ngày để dựng lại toàn bộ mã nguồn của bài',
        en: 'A whole day to rebuild all of the code',
      },
      {
        vi: 'Năm phút để quyết định có đọc tiếp không',
        en: 'Five minutes to decide whether to go on',
      },
    ],
    answer: 2,
    why: {
      vi: 'Đa số bài chỉ cần dừng ở lượt đầu; thời gian dài để dành cho vài bài thật sự muốn dựng lại.',
      en: 'Most papers need only the first pass; the long hours are kept for the few you want to rebuild.',
    },
  },
  {
    lesson: 50,
    question: {
      vi: 'Bảng kết quả nói mô hình mới hơn 2 điểm. Nên hỏi gì trước?',
      en: 'A table says the new model is 2 points better. What should you ask first?',
    },
    choices: [
      {
        vi: 'Có cùng dữ liệu, cùng cỡ mô hình không',
        en: 'Whether data and model size were the same',
      },
      {
        vi: 'Bài báo có bao nhiêu hình minh hoạ',
        en: 'How many pictures the paper has',
      },
      {
        vi: 'Tên mô hình có dễ nhớ hay không',
        en: 'Whether the model\'s name is catchy',
      },
    ],
    answer: 0,
    why: {
      vi: 'Nhiều dữ liệu hơn hay mạng to hơn cũng cho 2 điểm đó; chỉ so được khi mọi thứ khác giống nhau.',
      en: 'More data or a bigger network gives those 2 points too; it only compares when all else is equal.',
    },
  },
  {
    lesson: 50,
    question: {
      vi: 'Khi nào một dự án thị giác được coi là xong?',
      en: 'When does a vision project count as finished?',
    },
    choices: [
      {
        vi: 'Khi đã đổi sang mô hình mới nhất tuần này',
        en: 'When it uses this week\'s newest model',
      },
      {
        vi: 'Có số đo, có ảnh sai và có bài viết',
        en: 'With figures, failure cases and a write-up',
      },
      {
        vi: 'Khi chạy đúng một lần trên máy mình',
        en: 'When it has worked once on your machine',
      },
    ],
    answer: 1,
    why: {
      vi: 'Số đo cho biết tốt tới đâu, ảnh sai cho biết hỏng ở đâu, bài viết giúp người khác và chính bạn hiểu lại.',
      en: 'Figures say how good it is, failures where it breaks, and the write-up lets others, and you, follow it.',
    },
  },
]
