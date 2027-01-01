import type { QuizBankItem } from '../types'

/** Hand-written questions for AI20K (3 per lesson). */
export const AI20K_QUIZ: readonly QuizBankItem[] = [
  // Day 1
  {
    lesson: 1,
    question: {
      vi: 'Vì sao dữ liệu video nên chia theo từng clip thay vì chia ngẫu nhiên từng khung hình?',
      en: 'Why should video datasets be split by clip instead of randomly splitting individual frames?',
    },
    choices: [
      {
        vi: 'Giúp tăng số khung hình dùng để huấn luyện mô hình',
        en: 'It increases the total number of frames for training',
      },
      {
        vi: 'Tránh rò rỉ dữ liệu khiến hai tập có khung gần giống',
        en: 'It prevents data leakage across near-identical frames',
      },
      {
        vi: 'Đảm bảo các lớp vật thể xuất hiện đều trong mọi tập',
        en: 'It guarantees every class appears evenly in each split',
      },
    ],
    answer: 1,
    why: {
      vi: 'Chia ngẫu nhiên theo khung khiến các ảnh gần y hệt rơi vào cả tập học lẫn tập chấm, tạo điểm cao giả.',
      en: 'Random frame splits put near-identical frames in both train and test sets, artificially inflating evaluation scores.',
    },
  },
  {
    lesson: 1,
    question: {
      vi: 'Điểm số 0,91 gắn với một khung phát hiện vật thể nên được hiểu thế nào?',
      en: 'How should a 0.91 score attached to a detected bounding box be interpreted?',
    },
    choices: [
      {
        vi: 'Điểm nội bộ để xếp hạng và lọc khung theo ngưỡng',
        en: 'An internal score used to rank or threshold boxes',
      },
      {
        vi: 'Xác suất đúng chính xác 91% đã sẵn sàng làm nhãn',
        en: 'An exact 91% true probability ready as ground truth',
      },
      {
        vi: 'Tỉ lệ diện tích khung trùng khớp với vật thể thật',
        en: 'The exact percentage of box overlap with the object',
      },
    ],
    answer: 0,
    why: {
      vi: 'Điểm số này chỉ dùng để xếp hạng hoặc lọc dự đoán, chỉ thành ground truth sau khi người đối chiếu ảnh và quy tắc.',
      en: 'The score only ranks or filters predictions and becomes ground truth only after human verification against rules.',
    },
  },
  {
    lesson: 1,
    question: {
      vi: 'Rủi ro lớn nhất khi chỉ đánh giá mô hình thị giác bằng một con số tổng gộp là gì?',
      en: 'What is the main risk of evaluating a vision model using only one aggregate metric?',
    },
    choices: [
      {
        vi: 'Làm chậm tốc độ tính toán trên tập kiểm tra lớn',
        en: 'It slows down evaluation runtime on large test sets',
      },
      {
        vi: 'Không thể so sánh mô hình trước và sau khi dạy lại',
        en: 'It prevents comparing models before and after retraining',
      },
      {
        vi: 'Che giấu một lớp hoặc cảnh khó bị bỏ sót hoàn toàn',
        en: 'It can hide a class or hard scene being missed completely',
      },
    ],
    answer: 2,
    why: {
      vi: 'Con số gộp có thể trông chấp nhận được dù một lớp cụ thể như xe máy hay cảnh đêm mưa bị sót sạch.',
      en: 'An aggregate score can look reasonable even while a specific class like motorbikes or rainy nights is missed entirely.',
    },
  },

  // Day 2
  {
    lesson: 2,
    question: {
      vi: 'Trong bộ phát hiện một bước kiểu YOLO, phần neck có vai trò chính gì?',
      en: 'In a one-stage detector like YOLO, what is the primary role of the neck?',
    },
    choices: [
      {
        vi: 'Loại bỏ các khung cùng lớp đè mạnh lên nhau',
        en: 'Suppressing overlapping boxes from the same class',
      },
      {
        vi: 'Chuyển đổi tọa độ khung giữa các định dạng nhãn',
        en: 'Converting bounding-box coordinates across formats',
      },
      {
        vi: 'Trộn đặc trưng nhiều cỡ để thấy vật gần lẫn xa',
        en: 'Fusing multi-scale features for near and far objects',
      },
    ],
    answer: 2,
    why: {
      vi: 'Neck kết hợp đặc trưng từ nhiều tỉ lệ không gian giúp mô hình phát hiện đồng thời vật lớn ở gần và vật nhỏ ở xa.',
      en: 'The neck combines features across scales so the detector can recognize both large nearby and small distant objects.',
    },
  },
  {
    lesson: 2,
    question: {
      vi: 'Nếu hai khung dự đoán cùng khớp vào một chiếc xe thật, chúng được tính ra sao?',
      en: 'If two predicted boxes both match the same real vehicle, how are they scored?',
    },
    choices: [
      {
        vi: 'Cả hai khung đều tính là TP vì đều đúng vị trí xe',
        en: 'Both boxes count as TP since both hit the vehicle',
      },
      {
        vi: 'Chỉ một khung tính TP, khung trùng còn lại là FP',
        en: 'Only one box counts as TP and the duplicate is FP',
      },
      {
        vi: 'Khung dư được bỏ qua và không ảnh hưởng chỉ số',
        en: 'The extra box is ignored without affecting metrics',
      },
    ],
    answer: 1,
    why: {
      vi: 'Mỗi vật thật chỉ ghép tối đa một lần, nên mọi khung dự đoán vẽ đúp lên cùng vật đó đều bị phạt thành FP.',
      en: 'Each ground-truth object can match only once, so any duplicate detection on the same object counts as an FP.',
    },
  },
  {
    lesson: 2,
    question: {
      vi: 'Bỏ sót nhãn xe thật trong tập huấn luyện và tập kiểm tra gây tác hại gì?',
      en: 'How does missing a real car label hurt both training and evaluation sets?',
    },
    choices: [
      {
        vi: 'Lúc dạy coi xe là nền; lúc chấm phạt trúng thành FP',
        en: 'Training treats it as background; testing marks hits FP',
      },
      {
        vi: 'Lúc dạy làm tăng Recall; lúc chấm làm tăng Precision',
        en: 'Training inflates Recall; testing inflates Precision',
      },
      {
        vi: 'Cả hai tập đều chỉ làm tăng số lần bỏ sót FN',
        en: 'Both splits only increase the false-negative count',
      },
    ],
    answer: 0,
    why: {
      vi: 'Nhãn thiếu khiến mô hình học nhầm xe thật thành nền, còn ở tập chấm lại phạt dự đoán đúng thành báo sai.',
      en: 'Missing labels teach the model to treat real cars as background and wrongly penalize correct test detections as FP.',
    },
  },

  // Day 3
  {
    lesson: 3,
    question: {
      vi: 'Vì sao kiến trúc U-Net cần đường nối tắt giữa nhánh encoder và decoder?',
      en: 'Why does the U-Net architecture use skip connections between encoder and decoder?',
    },
    choices: [
      {
        vi: 'Truyền chi tiết tinh sang nhánh phóng to để nét biên',
        en: 'To pass fine detail to the decoder for sharp edges',
      },
      {
        vi: 'Loại bỏ hoàn toàn nhu cầu dùng nhãn mặt nạ điểm ảnh',
        en: 'To remove the need for pixel-level training masks',
      },
      {
        vi: 'Biến phân vùng ngữ nghĩa thành phân vùng cá thể',
        en: 'To convert semantic masks into instance identities',
      },
    ],
    answer: 0,
    why: {
      vi: 'Đường nối tắt mang chi tiết không gian từ nhánh thu nhỏ sang nhánh phóng to giúp vừa hiểu ngữ cảnh vừa sắc biên.',
      en: 'Skip connections carry fine spatial detail from encoder to decoder so predictions keep broad context and sharp edges.',
    },
  },
  {
    lesson: 3,
    question: {
      vi: 'Khi ổ gà chỉ chiếm 5% diện tích ảnh mặt đường, vì sao độ đúng theo pixel 95% dễ gây hiểu nhầm?',
      en: 'When potholes cover 5% of road images, why is 95% pixel accuracy misleading?',
    },
    choices: [
      {
        vi: 'Chỉ số này không tính được trên ảnh có hai lớp',
        en: 'Pixel accuracy cannot be computed on two-class data',
      },
      {
        vi: 'Độ đúng theo pixel chỉ đo sai lệch quanh đường biên',
        en: 'Pixel accuracy measures only errors along borders',
      },
      {
        vi: 'Đoán toàn bộ ảnh là đường vẫn đạt 95% dù sót sạch',
        en: 'Predicting all road still gets 95% with zero recall',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nền chiếm áp đảo khiến mô hình đoán sạch là mặt đường vẫn đạt 95% đúng theo pixel dù IoU ổ gà bằng 0.',
      en: 'Dominant background pixels let an all-road predictor score 95% pixel accuracy even while pothole IoU is zero.',
    },
  },
  {
    lesson: 3,
    question: {
      vi: 'Trong phân vùng cá thể, chiếc xe bị cột điện che tách làm hai mảnh nên tô nhãn thế nào?',
      en: 'In instance segmentation, how should a car split into two parts by a pole be labeled?',
    },
    choices: [
      {
        vi: 'Tạo hai cá thể riêng biệt cho từng mảnh nhìn thấy',
        en: 'Label each visible piece as a separate car instance',
      },
      {
        vi: 'Gộp cả hai mảnh thấy được vào chung một cá thể',
        en: 'Group both visible pieces into one single instance',
      },
      {
        vi: 'Tô phủ liền qua thân cột điện để mặt nạ thành khối',
        en: 'Paint straight across the pole to merge the mask',
      },
    ],
    answer: 1,
    why: {
      vi: 'Ngoài đời đó vẫn là một chiếc xe duy nhất, nên cần chỉ tô phần nhìn thấy và gộp hai mảnh vào cùng một cá thể.',
      en: 'Both parts belong to one real vehicle, so annotators mask only the visible areas and group them under one instance.',
    },
  },

  // Day 4
  {
    lesson: 4,
    question: {
      vi: 'Trong chuẩn COCO 17 khớp, quy ước trái–phải của các khớp cơ thể được xác định theo đâu?',
      en: 'In COCO 17-keypoint pose labels, how are left and right body joints defined?',
    },
    choices: [
      {
        vi: 'Theo cạnh trái và cạnh phải của màn hình hiển thị',
        en: 'By the left and right edges of the camera image',
      },
      {
        vi: 'Theo cơ thể người trong ảnh, không theo màn hình',
        en: 'By the person’s own body rather than image sides',
      },
      {
        vi: 'Theo hướng chuyển động của người đó qua các khung',
        en: 'By the direction the person moves across frames',
      },
    ],
    answer: 1,
    why: {
      vi: 'Trái–phải luôn tính theo giải phẫu người trong ảnh, nên khi lật ngang ảnh phải đồng thời hoán đổi các cặp nhãn này.',
      en: 'Left and right follow the person’s anatomy, which is why horizontal image flips must also swap paired left–right labels.',
    },
  },
  {
    lesson: 4,
    question: {
      vi: 'Vì sao không nên đoán bừa vị trí khớp bị che kín rồi gắn cờ visibility v = 1?',
      en: 'Why should annotators avoid guessing hidden joints and marking them with visibility v = 1?',
    },
    choices: [
      {
        vi: 'Cờ v = 1 làm công cụ xóa toàn bộ 17 ô tọa độ khớp',
        en: 'Setting v = 1 forces tools to erase all 17 keypoint slots',
      },
      {
        vi: 'Cờ v = 1 chỉ dành riêng cho các khớp nằm ngoài ảnh',
        en: 'The v = 1 flag is reserved strictly for out-of-frame joints',
      },
      {
        vi: 'Điểm v = 1 vẫn vào mất mát và OKS, dạy sai',
        en: 'Points with v = 1 enter loss and OKS, teaching errors',
      },
    ],
    answer: 2,
    why: {
      vi: 'Cả v = 1 lẫn v = 2 đều được tính vào hàm mất mát và OKS, nên khớp thiếu căn cứ phải đặt v = 0 để không dạy lệch.',
      en: 'Both v = 1 and v = 2 contribute to training loss and OKS, so unsupported hidden joints must be set to v = 0.',
    },
  },
  {
    lesson: 4,
    question: {
      vi: 'Cùng một sai số vị trí khớp tính theo pixel, thước đo OKS phạt nặng hơn trong trường hợp nào?',
      en: 'For the same pixel error on a joint, when does OKS penalize the prediction more heavily?',
    },
    choices: [
      {
        vi: 'Trên người nhỏ đứng xa và ở khớp dung sai nhỏ như mắt',
        en: 'On smaller distant people and tighter joints like eyes',
      },
      {
        vi: 'Trên người lớn đứng gần và ở khớp dung sai lớn như hông',
        en: 'On larger nearby people and looser joints like hips',
      },
      {
        vi: 'Phạt ngang nhau mọi cỡ người và mọi loại khớp cơ thể',
        en: 'Equally regardless of person scale or joint type',
      },
    ],
    answer: 0,
    why: {
      vi: 'OKS chuẩn hóa sai số theo cỡ người và hằng số dung sai từng khớp, nên người nhỏ và khớp nhỏ như mắt bị phạt nặng hơn.',
      en: 'OKS normalizes error by person scale and per-joint tolerance, penalizing distant people and tight joints like eyes more.',
    },
  },

  // Day 5
  {
    lesson: 5,
    question: {
      vi: 'Vì sao bộ theo dõi có thể đạt MOTA 98% nhưng vẫn tráo nhầm hai người suốt nửa sau video?',
      en: 'Why can a tracker score 98% MOTA yet still swap two people’s IDs for half the video?',
    },
    choices: [
      {
        vi: 'MOTA loại bỏ lỗi tráo ID khỏi công thức chấm điểm tổng',
        en: 'MOTA completely excludes ID switches from its total score',
      },
      {
        vi: 'MOTA chỉ đo độ chính xác khung của bộ phát hiện rời',
        en: 'MOTA evaluates only single-frame detector box accuracy',
      },
      {
        vi: 'MOTA chỉ phạt lúc tráo, khác IDF1 đo cả đoạn',
        en: 'MOTA counts the swap once, unlike IDF1 over time',
      },
    ],
    answer: 2,
    why: {
      vi: 'MOTA chỉ cộng số lần đổi ID tại thời điểm xảy ra, còn IDF1 phản ánh thời lượng giữ đúng danh tính xuyên suốt video.',
      en: 'MOTA counts each switch only at the transition frame, whereas IDF1 measures identity consistency across the whole clip.',
    },
  },
  {
    lesson: 5,
    question: {
      vi: 'Đặt keyframe cách đều cố định thường gây lỗi gì khi xe máy rẽ gấp qua khúc cua?',
      en: 'What problem arises when keyframes are placed at fixed intervals while a motorbike turns sharply?',
    },
    choices: [
      {
        vi: 'Nội suy tuyến tính đi thẳng làm khung cắt góc cua',
        en: 'Linear interpolation moves straight and cuts the turn',
      },
      {
        vi: 'Bộ lọc Kalman tự động tạo Track ID mới cho chiếc xe',
        en: 'The Kalman filter automatically assigns a new Track ID',
      },
      {
        vi: 'Phần mềm tự bật cờ ra khỏi ảnh ở các khung giữa cua',
        en: 'The tool marks mid-turn frames as outside the image',
      },
    ],
    answer: 0,
    why: {
      vi: 'Nội suy tuyến tính nối thẳng hai khung mốc nên làm hộp trượt khỏi xe ở đoạn cua; cần thêm mốc theo chuyển động thực.',
      en: 'Linear interpolation traces a straight path between keyframes, drifting off turning objects unless extra keyframes are added.',
    },
  },
  {
    lesson: 5,
    question: {
      vi: 'Nhãn Track ID sai phá hỏng bước huấn luyện mô hình ReID theo cách nào dù khung vẽ rất khít?',
      en: 'How do wrong Track ID labels hurt ReID training even when every bounding box is tight?',
    },
    choices: [
      {
        vi: 'Làm giảm độ phân giải của các khung cắt người',
        en: 'They reduce the pixel resolution of cropped images',
      },
      {
        vi: 'Dạy nhầm cặp cùng người và khác người từ ảnh cắt',
        en: 'They feed wrong same-versus-different person pairs',
      },
      {
        vi: 'Khiến thuật toán Hungarian không ghép được khung',
        en: 'They prevent Hungarian matching from finding pairs',
      },
    ],
    answer: 1,
    why: {
      vi: 'Mô hình ReID học nhận diện ngoại hình từ ảnh cắt gắn Track ID, nên ID sai trực tiếp dạy sai quan hệ đồng nhất.',
      en: 'ReID learns appearance similarity from crops grouped by Track ID, so bad IDs directly teach false identity matches.',
    },
  },

  // Day 6
  {
    lesson: 6,
    question: {
      vi: 'Vì sao hai camera cùng quay ở tốc độ 30 FPS vẫn không bảo đảm đồng bộ thời gian?',
      en: 'Why does running two cameras at the same 30 FPS not guarantee time synchronization?',
    },
    choices: [
      {
        vi: 'Đồng hồ hai thiết bị vẫn có thể lệch mốc và trôi dần',
        en: 'Their clocks can still have an offset or gradual drift',
      },
      {
        vi: 'Hiệu chuẩn độ méo ống kính làm thay đổi tốc độ quay',
        en: 'Lens distortion calibration changes camera frame rates',
      },
      {
        vi: 'Ảnh quay ban đêm tự động giảm tốc độ khung xuống nửa',
        en: 'Nighttime capture automatically halves the frame rate',
      },
    ],
    answer: 0,
    why: {
      vi: 'Tốc độ khung hình không đồng nghĩa đồng hồ khớp nhau; cần kiểm tra riêng độ lệch mốc và trôi đồng hồ theo ngưỡng.',
      en: 'Matching frame rates do not prevent clock offset or drift, so timestamp alignment must be verified independently.',
    },
  },
  {
    lesson: 6,
    question: {
      vi: 'Vì sao chỉ làm mờ khuôn mặt và biển số trên ảnh vẫn chưa đủ để bảo vệ đời tư?',
      en: 'Why is blurring faces and license plates alone insufficient to protect privacy?',
    },
    choices: [
      {
        vi: 'Làm mờ ảnh khiến bộ phát hiện không nhận ra xe cộ',
        en: 'Blurring images prevents detectors from seeing cars',
      },
      {
        vi: 'EXIF, GPS chính xác, tên file hay bản gốc vẫn lộ danh tính',
        en: 'EXIF, exact GPS, filenames, or raw files still leak ID',
      },
      {
        vi: 'Mã băm dữ liệu luôn cho phép khôi phục ảnh gốc ban đầu',
        en: 'File hashes always allow rebuilding raw source images',
      },
    ],
    answer: 1,
    why: {
      vi: 'Siêu dữ liệu EXIF, tọa độ GPS chính xác, tên file hay quyền mở bản gốc tự do vẫn có thể làm lộ thông tin cá nhân.',
      en: 'EXIF metadata, precise GPS coordinates, revealing filenames, or unrestricted raw files can still expose identities.',
    },
  },
  {
    lesson: 6,
    question: {
      vi: 'Nên xử lý ra sao với đoạn clip trời mưa hơi lóa bị bộ chấm tự động cho điểm thấp nhưng vẫn thấy xe?',
      en: 'How should a slightly glaring rainy clip with a low automated score but visible cars be handled?',
    },
    choices: [
      {
        vi: 'Xóa tự động ngay để nâng điểm chất lượng toàn lô',
        en: 'Auto-delete it immediately to raise batch scores',
      },
      {
        vi: 'Đưa thẳng sang tập huấn luyện mà không cần rà soát',
        en: 'Send it straight to training without manual review',
      },
      {
        vi: 'Chuyển sang nhánh REVIEW vì đây là ca khó giá trị',
        en: 'Route it to REVIEW since hard cases are valuable',
      },
    ],
    answer: 2,
    why: {
      vi: 'Cảnh mưa hơi lóa nhưng còn thấy vật là ca khó quý giá, nên cần người xem lại thay vì xóa tự động theo điểm thấp.',
      en: 'Slightly glaring rainy scenes with visible vehicles are valuable hard cases and should be manually reviewed, not auto-deleted.',
    },
  },

  // Day 7
  {
    lesson: 7,
    question: {
      vi: 'Vì sao mức đồng thuận IAA rất cao giữa hai người gán vẫn chưa khẳng định nhãn đã đúng?',
      en: 'Why does high inter-annotator agreement (IAA) between two labelers not prove labels are right?',
    },
    choices: [
      {
        vi: 'Chỉ số IAA không xét đến độ khớp của khung chữ nhật',
        en: 'IAA ignores bounding-box overlap during comparison',
      },
      {
        vi: 'IAA chỉ đo được trên lô dữ liệu lớn hơn 500 ảnh',
        en: 'IAA can only be computed on batches above 500 images',
      },
      {
        vi: 'Cả hai người vẫn có thể cùng mắc chung một lỗi hiểu sai',
        en: 'Both annotators may share the same systematic error',
      },
    ],
    answer: 2,
    why: {
      vi: 'Hai người có thể đồng thuận rất cao trên cùng một sai lầm, nên vẫn cần đối chiếu với gold set chuẩn đã duyệt.',
      en: 'Two annotators can agree consistently on the same mistake, so labels must still be checked against a vetted gold set.',
    },
  },
  {
    lesson: 7,
    question: {
      vi: 'Theo sổ tay mẫu, xe tải bị cột che nửa thân và cắt đuôi ở mép ảnh cần gán nhãn thế nào?',
      en: 'Under the guideline, how should a truck half-hidden by a pole and cut at the image edge be labeled?',
    },
    choices: [
      {
        vi: 'Khung ôm phần thấy, giữ lớp xe tải, ghi che và cắt mép',
        en: 'Box visible area, keep truck class, set occl/trunc flags',
      },
      {
        vi: 'Kéo rộng khung đoán phần khuất và đổi sang lớp khác',
        en: 'Extend box over hidden part and switch to a new class',
      },
      {
        vi: 'Đưa toàn bộ chiếc xe tải vào vùng bỏ qua để tránh sai',
        en: 'Mark the entire truck as ignore to avoid ambiguity',
      },
    ],
    answer: 0,
    why: {
      vi: 'Tên lớp giữ nguyên theo bản chất vật, khung chỉ ôm phần nhìn thấy, còn mức che khuất và cắt mép ghi ở thuộc tính.',
      en: 'The class stays truck, the box fits only the visible area, and occlusion level plus truncation are stored as attributes.',
    },
  },
  {
    lesson: 7,
    question: {
      vi: 'Vì sao báo cáo QC phải nêu rõ tỉ lệ lỗi tính trên số vật hay trên số ảnh?',
      en: 'Why must a QC report specify whether the error rate is calculated per object or per image?',
    },
    choices: [
      {
        vi: 'Hai cách chia luôn cho cùng kết quả khi lô đủ lớn',
        en: 'Both denominators converge once batches grow large',
      },
      {
        vi: 'Đổi mẫu số làm tỉ lệ thay đổi mạnh và đổi kết quả đạt',
        en: 'Changing denominators shifts rates and pass/fail status',
      },
      {
        vi: 'Tỉ lệ theo vật luôn cao hơn tỉ lệ tính theo từng ảnh',
        en: 'Per-object error rates are always higher than per-image',
      },
    ],
    answer: 1,
    why: {
      vi: 'Cùng một số vật lỗi nhưng chia cho số ảnh thường cho tỉ lệ cao hơn nhiều so với chia tổng số vật, làm lệch quyết định.',
      en: 'The same object errors produce a much higher per-image rate than per-object rate, directly affecting acceptance gates.',
    },
  },

  // Day 8
  {
    lesson: 8,
    question: {
      vi: 'Vì sao tỉ lệ giữ nguyên 90% gợi ý pre-label của AI chưa chứng minh nhãn cuối cùng sạch lỗi?',
      en: 'Why does keeping 90% of AI pre-labels unchanged not prove that the final dataset is clean?',
    },
    choices: [
      {
        vi: 'Người duyệt dễ gật đầu theo máy và giữ lại lỗi cũ',
        en: 'Reviewers may suffer automation bias and keep AI errors',
      },
      {
        vi: 'Tỉ lệ giữ nguyên cao nghĩa là mô hình nháp quá yếu',
        en: 'A high keep rate means the pre-label model is too weak',
      },
      {
        vi: 'Nhãn nháp tự động không bao giờ cần bước rà soát tay',
        en: 'Automated pre-labels never require human verification',
      },
    ],
    answer: 0,
    why: {
      vi: 'Thiên kiến tự động hóa khiến người duyệt chấp nhận cả lỗi máy gợi ý, nên phải đo bằng đáp án chuẩn trộn kín.',
      en: 'Automation bias causes reviewers to accept model mistakes passively, so hidden gold checks are required to measure quality.',
    },
  },
  {
    lesson: 8,
    question: {
      vi: 'Hạn chế chính khi active learning chỉ chọn ảnh theo độ lúng túng cao nhất là gì?',
      en: 'What is the main drawback of selecting active-learning frames solely by highest uncertainty?',
    },
    choices: [
      {
        vi: 'Không thể áp dụng cho bài toán có nhiều hơn hai lớp',
        en: 'It cannot be applied when tasks have over two classes',
      },
      {
        vi: 'Tự động loại bỏ hết các ảnh đông xe trong tập chưa gán',
        en: 'It automatically filters out crowded street scenes',
      },
      {
        vi: 'Dễ gom ảnh trùng lặp và bỏ qua cảnh tối không có khung',
        en: 'It clusters duplicates and misses zero-box dark scenes',
      },
    ],
    answer: 2,
    why: {
      vi: 'Chỉ nhìn độ bất định dễ gom nhiều khung giống nhau trong video và bỏ sót ảnh đêm máy không tạo khung nào để chấm.',
      en: 'Uncertainty alone pulls near-duplicate video frames and overlooks dark scenes where zero detections produce zero score.',
    },
  },
  {
    lesson: 8,
    question: {
      vi: 'Nguyên tắc bắt buộc đối với tập đáp án chuẩn trộn kín (hidden gold) là gì?',
      en: 'What is the strict rule for handling the hidden gold evaluation set?',
    },
    choices: [
      {
        vi: 'Trộn vào tập huấn luyện sau mỗi vòng tinh chỉnh mô hình',
        en: 'Merge it into training data after each tuning round',
      },
      {
        vi: 'Giữ tách biệt để chấm người duyệt, không đưa vào học',
        en: 'Keep it strictly for scoring reviewers, never training',
      },
      {
        vi: 'Công khai danh sách ảnh chuẩn để người gán sửa kỹ hơn',
        en: 'Reveal gold image IDs so labelers review them closely',
      },
    ],
    answer: 1,
    why: {
      vi: 'Đưa tập trộn kín vào huấn luyện rồi dùng chính nó để chấm sẽ làm mất tính độc lập và tạo ảo giác chất lượng.',
      en: 'Training on hidden gold data destroys its independence and invalidates its use for measuring reviewer accuracy.',
    },
  },

  // Day 9
  {
    lesson: 9,
    question: {
      vi: 'Vì sao một khung YOLO có cả bốn giá trị x, y, w, h nằm trong đoạn 0 đến 1 vẫn có thể tràn mép ảnh?',
      en: 'Why can a YOLO box with all four values x, y, w, h between 0 and 1 still overflow the image?',
    },
    choices: [
      {
        vi: 'Định dạng YOLO dùng tọa độ pixel thay vì tỉ lệ chuẩn hóa',
        en: 'YOLO stores raw pixel coordinates instead of ratios',
      },
      {
        vi: 'Các cạnh tính theo x ± w/2 và y ± h/2 có thể vượt [0, 1]',
        en: 'Its edges x ± w/2 and y ± h/2 can exceed the [0, 1] range',
      },
      {
        vi: 'Mã lớp lớn hơn 1 làm dịch chuyển gốc tọa độ sang phải',
        en: 'Class IDs above 1 shift the coordinate origin right',
      },
    ],
    answer: 1,
    why: {
      vi: 'Vì YOLO lưu tâm và kích thước nên phải kiểm cả bốn cạnh biên; ví dụ tâm 0,95 và rộng 0,20 cho mép phải tới 1,05.',
      en: 'Because YOLO stores center and size, all four edges must be checked; center 0.95 with width 0.20 puts the edge at 1.05.',
    },
  },
  {
    lesson: 9,
    question: {
      vi: 'Vì sao báo cáo kiểm lỗi tự động trả về 0 lỗi vẫn chưa đủ chứng minh lô dữ liệu sạch?',
      en: 'Why does an automated QC report with zero errors not guarantee that a batch is clean?',
    },
    choices: [
      {
        vi: 'Script có thể chạy sai chỗ, lỗi ngầm hoặc lọt lỗi nghĩa',
        en: 'Scripts can scan wrong folders, fail, or miss semantics',
      },
      {
        vi: 'Kiểm tự động luôn bỏ qua hoàn toàn các lỗi thiếu file nhãn',
        en: 'Automated checks always ignore every missing label file',
      },
      {
        vi: 'Báo cáo rỗng chỉ có hiệu lực sau khi nén lại toàn bộ ảnh',
        en: 'Empty reports become valid only after recompressing images',
      },
    ],
    answer: 0,
    why: {
      vi: 'Script có thể chạy sai thư mục, hỏng im lặng và vốn không hiểu ngữ nghĩa như nhầm lớp hợp lệ nên cần test lỗi và mắt người.',
      en: 'A script can scan the wrong folder, fail silently, and cannot catch semantic mistakes, so fault tests and human checks remain vital.',
    },
  },
  {
    lesson: 9,
    question: {
      vi: 'Khi phát hiện lỗi nhãn sau khi mô hình đã huấn luyện xong, vì sao không nên sửa đè file dữ liệu cũ?',
      en: 'When a label bug appears after training, why should you avoid overwriting the old dataset files?',
    },
    choices: [
      {
        vi: 'Sửa đè file sẽ làm hỏng mã băm của tập kiểm tra độc lập',
        en: 'Overwriting immediately breaks hashes on the test split',
      },
      {
        vi: 'Hệ thống lưu trữ dữ liệu không cho phép sửa file văn bản',
        en: 'Dataset storage systems forbid editing plain-text files',
      },
      {
        vi: 'Mất truy vết nguồn gốc và không chữa mô hình cũ',
        en: 'Breaks lineage and does not fix trained models',
      },
    ],
    answer: 2,
    why: {
      vi: 'Cần giữ bản cũ bất biến để truy vết các mô hình bị ảnh hưởng, phát hành phiên bản mới và đánh giá hoặc dạy lại.',
      en: 'Keeping immutable snapshots preserves lineage to affected models, requiring a new dataset version and model re-evaluation.',
    },
  },

  // Day 10
  {
    lesson: 10,
    question: {
      vi: 'Vì sao một khung hình đơn lẻ thấy mắt tài xế nhắm chưa đủ để kết luận buồn ngủ?',
      en: 'Why is a single video frame showing closed eyes insufficient to conclude driver drowsiness?',
    },
    choices: [
      {
        vi: 'Ảnh hồng ngoại tông xám không thấy rõ viền mí mắt',
        en: 'Grayscale infrared frames cannot reveal eyelid borders',
      },
      {
        vi: 'Điểm mốc mặt chỉ tính được độ mở miệng chứ không đo mắt',
        en: 'Facial landmarks measure mouth opening rather than eyes',
      },
      {
        vi: 'Nhắm ngắn chỉ là chớp mắt, cần đo chuỗi theo thời gian',
        en: 'Brief closure is just blinking; metrics need time series',
      },
    ],
    answer: 2,
    why: {
      vi: 'Tọa độ một khung chưa là hành vi; cần theo dõi chuỗi thời gian như PERCLOS để phân biệt chớp mắt với gà gật kéo dài.',
      en: 'Single-frame coordinates do not define behavior; temporal metrics like PERCLOS separate normal blinks from sustained drowsiness.',
    },
  },
  {
    lesson: 10,
    question: {
      vi: 'Khi gọng kính dày che một điểm mốc mắt nhưng vẫn ước lượng được theo dáng mặt, nên gán thế nào?',
      en: 'When thick glasses hide an eye landmark that can still be inferred from facial geometry, how should it be labeled?',
    },
    choices: [
      {
        vi: 'Xóa hẳn điểm mốc đó khỏi danh sách tọa độ khuôn mặt',
        en: 'Drop that landmark completely from the face array',
      },
      {
        vi: 'Vẫn ước lượng vị trí hợp lý và bật cờ bị che khuất',
        en: 'Estimate its likely location and set the occluded flag',
      },
      {
        vi: 'Kéo điểm đó ra viền gọng kính nơi nhìn thấy rõ nhất',
        en: 'Place the point on the clearest visible glasses rim',
      },
    ],
    answer: 1,
    why: {
      vi: 'Điểm còn trong khung và ước lượng được theo cấu trúc mặt vẫn chấm vị trí hợp lý kèm cờ occluded, chỉ bỏ khi ra ngoài ảnh.',
      en: 'In-frame landmarks inferable from facial structure are still placed with an occluded flag, and dropped only when out of frame.',
    },
  },
  {
    lesson: 10,
    question: {
      vi: 'Trên camera trần góc mắt cá (fisheye) của hệ thống OMS, vì sao tránh nội suy thẳng qua khoảng khung xa?',
      en: 'On ceiling fisheye OMS cameras, why should annotators avoid linear interpolation across distant keyframes?',
    },
    choices: [
      {
        vi: 'Ống kính mắt cá uốn cong đường thẳng và làm méo rìa ảnh',
        en: 'Fisheye lenses bend straight lines and distort edges',
      },
      {
        vi: 'Camera mắt cá ghi ảnh quá chậm để nội suy khung giữa',
        en: 'Fisheye cameras record too slowly for interpolation',
      },
      {
        vi: 'Hệ thống OMS không gán mã theo dõi cho hành khách',
        en: 'OMS pipelines do not assign tracking IDs to passengers',
      },
    ],
    answer: 0,
    why: {
      vi: 'Biến dạng mắt cá khiến quỹ đạo thẳng bị bẻ cong nặng ở rìa, làm khung hoặc khớp nội suy tuyến tính xa bị trượt lệch.',
      en: 'Fisheye distortion curves straight motion near the edges, causing linearly interpolated boxes or joints to drift off target.',
    },
  },

  // Day 11
  {
    lesson: 11,
    question: {
      vi: 'Vì sao dữ liệu mặt đường vẫn cần nhãn vùng lái được dù đã có đường vạch làn?',
      en: 'Why are drivable-area polygons still needed even when lane polylines are already annotated?',
    },
    choices: [
      {
        vi: 'Cần xác định vùng đi được khi mất vạch hay có rào',
        en: 'Marks navigable space when lanes fade or barriers sit',
      },
      {
        vi: 'Đường vạch làn không thể đổi thành đích cho mô hình học',
        en: 'Lane polylines cannot be converted into training targets',
      },
      {
        vi: 'Vùng lái được giúp ước lượng chiều cao thật của cột đèn',
        en: 'Drivable areas are used to estimate traffic-light height',
      },
    ],
    answer: 0,
    why: {
      vi: 'Vạch làn và vùng lái được trả lời hai câu hỏi khác nhau; vùng lái được giữ an toàn khi đường mờ vạch hoặc bị cọc chắn.',
      en: 'Lane lines and drivable areas answer distinct questions, with drivable polygons remaining vital where lines vanish or barriers block.',
    },
  },
  {
    lesson: 11,
    question: {
      vi: 'Khi vẽ đa giác vùng lái được trên đường đông, nên xử lý các xe khác đang chạy phía trước ra sao?',
      en: 'When drawing a drivable-area polygon in traffic, how should other vehicles ahead be treated?',
    },
    choices: [
      {
        vi: 'Khoét lỗ quanh từng xe để chỉ tô khoảng nhựa nhìn thấy',
        en: 'Cut holes around each vehicle to mask only bare asphalt',
      },
      {
        vi: 'Vẽ phủ qua xe khác vì nhãn mô tả mặt đường lúc trống',
        en: 'Draw across other cars since it marks the clear roadway',
      },
      {
        vi: 'Dừng đa giác ngay sau đuôi chiếc xe gần nhất phía trước',
        en: 'Stop the polygon immediately behind the nearest vehicle',
      },
    ],
    answer: 1,
    why: {
      vi: 'Vùng lái được mô tả mặt đường chạy được khi không có xe chắn nên phủ qua xe khác, nhưng vẫn loại trừ vỉa hè và rào chắn.',
      en: 'Drivable area represents the clear navigable road surface so it covers other cars while still excluding sidewalks and barriers.',
    },
  },
  {
    lesson: 11,
    question: {
      vi: 'Vì sao nhãn cho camera toàn cảnh mắt cá (SVM) cần vẽ trên ảnh gốc thay vì ảnh 360 độ đã ghép?',
      en: 'Why should surround-view fisheye labels be drawn on raw images rather than stitched 360-degree views?',
    },
    choices: [
      {
        vi: 'Ảnh 360 độ đã ghép không lưu được các thuộc tính màu sắc',
        en: 'Stitched 360 views cannot preserve color attribute data',
      },
      {
        vi: 'Ảnh mắt cá gốc có ít pixel hơn giúp vẽ đường viền nhanh',
        en: 'Raw fisheye images contain fewer pixels for faster work',
      },
      {
        vi: 'Phép chiếu phẳng làm vật cao kéo giãn hay lặp bóng',
        en: 'Ground stitching stretches or duplicates tall objects',
      },
    ],
    answer: 2,
    why: {
      vi: 'Phép chiếu mặt đất giả định mọi thứ nằm bẹt nên cột đèn và xe dễ bị kéo giãn hay nhân đôi tại đường ghép ảnh 360 độ.',
      en: 'Flat-ground projection assumes zero height, stretching or duplicating tall poles and vehicles along stitched seams.',
    },
  },

  // Day 12
  {
    lesson: 12,
    question: {
      vi: 'Trong công thức đo khoảng cách Time-of-Flight của LiDAR, vì sao quãng đường ánh sáng phải chia cho 2?',
      en: 'In the LiDAR Time-of-Flight range formula, why is light travel distance divided by 2?',
    },
    choices: [
      {
        vi: 'Để bù lại suy hao năng lượng do bề mặt tối hấp thụ',
        en: 'To compensate for energy absorbed by dark surfaces',
      },
      {
        vi: 'Vì tia laser đi tới vật rồi phản xạ ngược về cảm biến',
        en: 'Because the laser travels out to the target and back',
      },
      {
        vi: 'Vì mỗi vòng quét chỉ ghi nhận một nửa số kênh đứng',
        en: 'Because each scan rotation records half the channels',
      },
    ],
    answer: 1,
    why: {
      vi: 'Thời gian đo được là thời gian khứ hồi cả chiều đi lẫn chiều về, nên khoảng cách một chiều bằng đúng một nửa.',
      en: 'Measured time covers the round trip out to the object and back to the sensor, so one-way distance is half that path.',
    },
  },
  {
    lesson: 12,
    question: {
      vi: 'Khi một chiếc ô tô đi ra xa trong đám mây điểm LiDAR, đặc điểm nào thay đổi thực sự?',
      en: 'As a car moves farther away in a LiDAR point cloud, what actually changes?',
    },
    choices: [
      {
        vi: 'Kích thước 3D của thân xe thu nhỏ dần giống trên ảnh 2D',
        en: 'Its 3D physical size shrinks just like in a 2D image',
      },
      {
        vi: 'Cường độ phản xạ luôn tăng mạnh khi cự ly lớn hơn',
        en: 'Its reflection intensity always rises with distance',
      },
      {
        vi: 'Kích thước thật giữ nguyên, chỉ mật độ điểm thưa dần',
        en: 'Its real dimensions stay constant while points get sparser',
      },
    ],
    answer: 2,
    why: {
      vi: 'Đám mây điểm lưu tọa độ mét trong không gian thực nên cỡ xe không bị co nhỏ theo phối cảnh, chỉ ít tia chạm hơn.',
      en: 'Point clouds record real metric coordinates, so vehicle dimensions stay fixed while fewer laser beams hit at long range.',
    },
  },
  {
    lesson: 12,
    question: {
      vi: 'Vì sao hộp 3D ôm khít một chiếc xe đang đỗ vẫn bị tính là sai nhãn nếu quay ngược góc hướng 180 độ?',
      en: 'Why is a tight 3D cuboid around a parked car still wrong if its heading is rotated by 180 degrees?',
    },
    choices: [
      {
        vi: 'Góc hướng xác định đúng đầu xe ngay cả khi xe đứng yên',
        en: 'Heading encodes the car’s front even when stationary',
      },
      {
        vi: 'Quay ngược 180 độ làm đổi chiều cao H của hộp 3D',
        en: 'A 180-degree flip changes the box height dimension H',
      },
      {
        vi: 'Hộp quay ngược làm mất ràng buộc đáy tiếp xúc mặt đất',
        en: 'Flipping orientation breaks the ground-contact rule',
      },
    ],
    answer: 0,
    why: {
      vi: 'Xe đứng yên vẫn có đầu và đuôi rõ ràng, nên xoay ngược góc hướng 180 độ làm sai nhãn định hướng của hộp 3D.',
      en: 'A parked vehicle still has a distinct front and rear, so a 180-degree heading flip corrupts the 3D orientation label.',
    },
  },

  // Day 13
  {
    lesson: 13,
    question: {
      vi: 'Sự đánh đổi chính của nhóm mô hình gom cột đứng (pillar) chiếu góc BEV như PointPillars là gì?',
      en: 'What is the main tradeoff of pillar-based BEV 3D detectors such as PointPillars?',
    },
    choices: [
      {
        vi: 'Chạy nhanh nhờ mạng 2D nhưng gộp sớm chi tiết chiều cao',
        en: 'Fast 2D network speed but early loss of height detail',
      },
      {
        vi: 'Giữ nguyên từng điểm rời nhưng chậm trên cảnh rộng',
        en: 'Preserves raw points but runs slowly on wide scenes',
      },
      {
        vi: 'Tính toán trên mọi ô trống 3D làm tốn bộ nhớ đồ họa',
        en: 'Computes over every empty 3D voxel using heavy memory',
      },
    ],
    answer: 0,
    why: {
      vi: 'Gom điểm thành cột đứng không cắt tầng chiều cao giúp chạy rất nhanh bằng mạng 2D, nhưng đánh đổi chi tiết theo trục đứng.',
      en: 'Collapsing points into vertical pillars enables fast 2D CNN inference at the cost of merging fine vertical details early.',
    },
  },
  {
    lesson: 13,
    question: {
      vi: 'Khi mọi hộp 3D trong cảnh cùng tụt thấp xuống đúng một khoảng bằng nhau, cách xử lý đúng là gì?',
      en: 'If every 3D box in a scene drops lower by the same fixed offset, what is the right action?',
    },
    choices: [
      {
        vi: 'Kéo tay từng hộp lên cho chạm mặt đường rồi lưu lại',
        en: 'Manually lift each box to the ground and save it',
      },
      {
        vi: 'Ép toàn bộ cao độ đáy hộp về đúng giá trị z bằng 0',
        en: 'Force every box bottom height to exact z equal to 0',
      },
      {
        vi: 'Dừng sửa tay và báo kiểm tra phép chuyển hệ tọa độ',
        en: 'Stop manual edits and check the coordinate transform',
      },
    ],
    answer: 2,
    why: {
      vi: 'Lệch đồng loạt cùng một lượng là dấu hiệu lỗi hệ thống ở bước đổi cao độ hoặc hệ tọa độ, cần sửa tận gốc thay vì kéo tay.',
      en: 'A uniform offset across all boxes signals a systemic coordinate-transform bug that must be fixed at the source.',
    },
  },
  {
    lesson: 13,
    question: {
      vi: 'Vì sao hộp 3D có điểm tự tin cao và nhìn từ trên xuống rất khít vẫn chưa thể chốt là đúng?',
      en: 'Why can a high-confidence 3D box that looks tight in top-down view still be wrong?',
    },
    choices: [
      {
        vi: 'Góc nhìn trên xuống không hiển thị được kích thước L, W',
        en: 'Top-down views cannot display box length and width',
      },
      {
        vi: 'Hộp vẫn có thể ngược đầu 180 độ hoặc lơ lửng khỏi đất',
        en: 'It may still face 180 degrees backward or float off road',
      },
      {
        vi: 'Điểm tự tin cao chỉ áp dụng cho vật nằm ngoài vùng ROI',
        en: 'High confidence applies only to objects outside the ROI',
      },
    ],
    answer: 1,
    why: {
      vi: 'Góc trên xuống dễ che khuất lỗi sai cao độ so với mặt đường cục bộ và lỗi ngược hướng đầu, nên phải soát đủ ba góc nhìn.',
      en: 'Top-down BEV alone can conceal ground-height errors or a 180-degree heading flip, requiring side, front, and camera checks.',
    },
  },

  // Day 14
  {
    lesson: 14,
    question: {
      vi: 'Khi chiếc xe đang theo dõi đi ra xa chỉ còn vài chấm LiDAR thưa, kích thước hộp 3D nên chỉnh thế nào?',
      en: 'When a tracked car moves far away with only sparse LiDAR points, how should its 3D box size be handled?',
    },
    choices: [
      {
        vi: 'Thu nhỏ kích thước hộp bám thật sát vài chấm thưa còn lại',
        en: 'Shrink box dimensions tightly around the sparse points',
      },
      {
        vi: 'Cấp ngay một mã Track ID mới với kích thước hộp nhỏ hơn',
        en: 'Assign a brand-new Track ID with smaller box dimensions',
      },
      {
        vi: 'Giữ nguyên kích thước thật, chỉ chỉnh tâm và hướng',
        en: 'Keep true close-range size, updating center/heading',
      },
    ],
    answer: 2,
    why: {
      vi: 'Ô tô là vật rắn không co lại khi đi xa, nên giữ kích thước chuẩn đã chốt ở cự ly gần và chỉ cập nhật tâm cùng góc hướng.',
      en: 'Cars are rigid bodies that do not shrink at range, so true dimensions stay fixed while center and heading follow motion.',
    },
  },
  {
    lesson: 14,
    question: {
      vi: 'Khi nhiều hộp 3D khớp LiDAR nhưng cùng lệch một chiều trên ảnh camera qua nhiều khung, nên làm gì?',
      en: 'When multiple LiDAR-aligned 3D boxes shift the same way on camera images across frames, what should you do?',
    },
    choices: [
      {
        vi: 'Kéo các hộp 3D theo ảnh camera để hai bên trùng khít',
        en: 'Drag the 3D boxes to align them with the camera view',
      },
      {
        vi: 'Giữ hộp theo LiDAR và báo kỹ thuật kiểm tra hiệu chuẩn',
        en: 'Keep LiDAR boxes and report a likely calibration issue',
      },
      {
        vi: 'Xóa các hộp lệch khỏi khung hình để tránh làm nhiễu nhãn',
        en: 'Delete shifted boxes from those frames to avoid noise',
      },
    ],
    answer: 1,
    why: {
      vi: 'Nhiều vật và nền lệch đồng loạt qua nhiều khung là dấu hiệu sai hiệu chuẩn, nên giữ tọa độ 3D theo LiDAR và báo sửa gốc.',
      en: 'Consistent multi-object shifts across frames indicate calibration error, so boxes stay anchored to LiDAR while calibration is fixed.',
    },
  },
  {
    lesson: 14,
    question: {
      vi: 'Theo mô hình camera lỗ kim, nếu giữ nguyên X, Y nhưng độ sâu Z tăng gấp đôi thì độ lệch khỏi tâm ảnh đổi ra sao?',
      en: 'Under a pinhole camera model, if X and Y stay fixed while depth Z doubles, how does offset from image center change?',
    },
    choices: [
      {
        vi: 'Giảm đi đúng một nửa tính theo pixel',
        en: 'It decreases by exactly half in pixels',
      },
      {
        vi: 'Tăng lên đúng gấp đôi tính theo pixel',
        en: 'It doubles in pixel distance from center',
      },
      {
        vi: 'Giữ nguyên không đổi vì X và Y không đổi',
        en: 'It stays unchanged because X and Y are fixed',
      },
    ],
    answer: 0,
    why: {
      vi: 'Do tọa độ chiếu tỉ lệ với X/Z và Y/Z, khi Z tăng gấp đôi thì khoảng cách pixel so với tâm ảnh giảm đúng một nửa.',
      en: 'Because projection scales with X/Z and Y/Z, doubling depth Z halves the pixel offset from the principal point.',
    },
  },

  // Day 16
  {
    lesson: 16,
    question: {
      vi: 'Vì sao không phải cứ thấy một nhóm cảnh có recall thấp là đi chụp thêm thật nhiều ảnh sẽ sửa được?',
      en: 'Why does collecting more images fail to fix every low-recall slice?',
    },
    choices: [
      {
        vi: 'Ảnh mới chụp không thể dùng cùng tập huấn luyện cũ',
        en: 'Newly captured photos cannot mix with older train sets',
      },
      {
        vi: 'Lỗi góc khuất camera hay sai quy tắc nhãn cần sửa gốc',
        en: 'Camera blind spots or bad label rules need root fixes',
      },
      {
        vi: 'Tăng số ảnh luôn làm giảm điểm trung bình toàn tập',
        en: 'Adding more images always lowers overall model scores',
      },
    ],
    answer: 1,
    why: {
      vi: 'Nếu camera không nhìn tới vùng mục tiêu hoặc quy tắc gán nhãn sai, chụp thêm ảnh vẫn không giải quyết nguyên nhân gốc.',
      en: 'Extra photos cannot overcome a physical camera blind spot or broken labeling rules until the underlying cause is fixed.',
    },
  },
  {
    lesson: 16,
    question: {
      vi: 'Khi lập kế hoạch bổ sung dữ liệu, vì sao không nên luôn chọn nhóm có recall thấp nhất để thu trước?',
      en: 'When planning data collection, why should you not always prioritize the lowest-recall slice first?',
    },
    choices: [
      {
        vi: 'Còn phải cân nhắc an toàn, tần suất gặp và chi phí thu',
        en: 'Priority also depends on safety, frequency, and cost',
      },
      {
        vi: 'Nhóm recall thấp nhất luôn thuộc tập kiểm tra bị khóa',
        en: 'The lowest-recall slice is always locked in test data',
      },
      {
        vi: 'Recall không phản ánh mức độ bỏ sót đối tượng thật',
        en: 'Recall does not measure missed ground-truth objects',
      },
    ],
    answer: 0,
    why: {
      vi: 'Ưu tiên thu thập cần cân bằng rủi ro an toàn, tần suất xuất hiện thực tế, tỉ lệ lỗi và chi phí thay vì nhìn mỗi recall.',
      en: 'Collection priorities must balance safety impact, real-world frequency, error rate, and cost rather than recall alone.',
    },
  },
  {
    lesson: 16,
    question: {
      vi: 'Trong thử nghiệm nhỏ (PoC), cách lọc mới chọn trúng ảnh khó gấp đôi ngẫu nhiên chứng minh được điều gì?',
      en: 'In a small PoC, if a filter finds hard images at twice the random rate, what does that prove?',
    },
    choices: [
      {
        vi: 'Mô hình sau huấn luyện chắc chắn tăng gấp đôi recall',
        en: 'The retrained model will double its evaluation recall',
      },
      {
        vi: 'Kho dữ liệu hiện tại không còn cần bước kiểm định thêm',
        en: 'The existing data pool needs no further validation',
      },
      {
        vi: 'Mới chứng minh lọc ảnh tốt hơn, chưa chứng minh máy giỏi',
        en: 'Proves better filtering only, not yet higher model score',
      },
    ],
    answer: 2,
    why: {
      vi: 'Kết quả PoC mới xác nhận khâu lọc ảnh hiệu quả hơn chọn ngẫu nhiên, còn hiệu năng mô hình phải đo sau huấn luyện.',
      en: 'A higher hit rate proves only better candidate selection; actual model improvement must still be measured after retraining.',
    },
  },

  // Day 17
  {
    lesson: 17,
    question: {
      vi: 'Vai trò và giới hạn bắt buộc của dữ liệu tổng hợp (synthetic data) trong quy trình AI thị giác là gì?',
      en: 'What is the strict role and boundary of synthetic data in a computer vision workflow?',
    },
    choices: [
      {
        vi: 'Bổ sung ca hiếm lúc học, nhưng tập chấm cuối phải ảnh thật',
        en: 'Supplements rare train cases; final tests must use real data',
      },
      {
        vi: 'Thay thế hoàn toàn cả tập huấn luyện lẫn tập đánh giá cuối',
        en: 'Replaces both real training sets and final evaluation sets',
      },
      {
        vi: 'Chỉ dùng để chấm mô hình vì nhãn sinh từ 3D luôn chính xác',
        en: 'Used only for final tests since 3D labels are always exact',
      },
    ],
    answer: 0,
    why: {
      vi: 'Dữ liệu tổng hợp giúp bù các ca hiếm, nguy hiểm trong huấn luyện, còn đánh giá cuối luôn phải dựa trên ảnh thật.',
      en: 'Synthetic data fills rare or hazardous training gaps safely, while final model evaluation must stay strictly on real data.',
    },
  },
  {
    lesson: 17,
    question: {
      vi: 'Khi thu đồng thời camera và LiDAR trong môi trường mô phỏng như CARLA, vì sao phải bật synchronous mode?',
      en: 'When capturing camera and LiDAR together in a simulator like CARLA, why enable synchronous mode?',
    },
    choices: [
      {
        vi: 'Để mô phỏng tự xóa các đối tượng khuất sau cửa kính',
        en: 'So the simulator auto-removes objects behind windows',
      },
      {
        vi: 'Để ảnh và mây điểm khớp đúng cùng nhịp đồng hồ khung',
        en: 'So images and point clouds stay aligned to frame ticks',
      },
      {
        vi: 'Để đổi sẵn trục tọa độ từ hướng phải sang hướng trái',
        en: 'So coordinates auto-convert from right to left axes',
      },
    ],
    answer: 1,
    why: {
      vi: 'Chế độ đồng bộ giữ các cảm biến lấy mẫu trên cùng nhịp đồng hồ, đảm bảo cặp ảnh–mây điểm–nhãn khớp mã khung.',
      en: 'Synchronous mode steps all sensors on the same simulation clock so images, point clouds, and labels match exact frames.',
    },
  },
  {
    lesson: 17,
    question: {
      vi: 'Khi dùng AI sinh ảnh đổi một tấm ảnh ngày thật sang đêm mưa, vì sao không được giữ thẳng hộp nhãn cũ?',
      en: 'When generative AI converts a real daytime image to rainy night, why cannot old boxes be reused as-is?',
    },
    choices: [
      {
        vi: 'AI sinh ảnh luôn làm thay đổi định dạng file tọa độ nhãn',
        en: 'Generative AI always alters the coordinate label format',
      },
      {
        vi: 'Ảnh đêm mưa không cần gán nhãn cho các vật thể ở phía xa',
        en: 'Rainy-night photos do not require distant-object labels',
      },
      {
        vi: 'Vật có thể dịch hay méo nên hộp cũ chỉ là nháp',
        en: 'Objects may shift or deform; boxes are pre-labels',
      },
    ],
    answer: 2,
    why: {
      vi: 'AI chỉnh sửa ảnh có thể làm vật thể xê dịch, biến dạng hoặc biến mất, nên hộp cũ chỉ coi là pre-label cần rà lại.',
      en: 'Image editing models can shift, distort, or drop objects, so reused boxes must be treated as pre-labels and reviewed.',
    },
  },

  // Day 18
  {
    lesson: 18,
    question: {
      vi: 'Điều gì dễ xảy ra nếu trộn tỉ lệ ảnh tổng hợp quá cao so với ảnh thật trong tập huấn luyện?',
      en: 'What tends to happen when synthetic images are mixed at an excessively high ratio against real data?',
    },
    choices: [
      {
        vi: 'Recall ảnh thật luôn tăng đều theo lượng ảnh giả thêm vào',
        en: 'Real-world recall keeps rising linearly with fake images',
      },
      {
        vi: 'Độ lệch miền tự động biến mất trên mọi nhóm cảnh thật',
        en: 'Domain gap disappears automatically across real slices',
      },
      {
        vi: 'Mô hình quên diện mạo thật làm tụt điểm ảnh thật',
        en: 'It forgets real appearance, hurting real metrics',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nhồi quá nhiều ảnh giả kéo phân phối học xa đời thật, khiến cả điểm chung lẫn nhóm cảnh mục tiêu trên ảnh thật đều tụt.',
      en: 'Overloading synthetic samples shifts training away from real appearance, degrading both overall and target-slice real recall.',
    },
  },
  {
    lesson: 18,
    question: {
      vi: 'Vì sao lật ngang ảnh cabin rồi cập nhật chuẩn tọa độ hộp vẫn có thể tạo ra mẫu học không hợp lệ?',
      en: 'Why can flipping a cabin image horizontally and updating box coordinates still yield an invalid sample?',
    },
    choices: [
      {
        vi: 'Ghế lái có thể sang sai phía hoặc lệch ngữ cảnh trái–phải',
        en: 'Driver-side layout or left–right semantics can break',
      },
      {
        vi: 'Phép lật ngang làm thay đổi chiều rộng và cao của hộp',
        en: 'Horizontal flipping changes bounding-box width and height',
      },
      {
        vi: 'Phép đổi hình học không thể áp dụng cho tọa độ kiểu YOLO',
        en: 'Geometric flips cannot be applied to YOLO coordinates',
      },
    ],
    answer: 0,
    why: {
      vi: 'Lật ngang có thể đảo phía ghế lái trái với cấu hình xe mục tiêu hoặc làm sai nhãn trái–phải nếu không kiểm ngữ cảnh.',
      en: 'Horizontal flipping can invert the target vehicle’s driver side or break left–right labels unless context is checked.',
    },
  },
  {
    lesson: 18,
    question: {
      vi: 'Test-time augmentation (TTA) khác gì với augmentation thông thường trong huấn luyện?',
      en: 'How does test-time augmentation (TTA) differ from standard training-time augmentation?',
    },
    choices: [
      {
        vi: 'TTA sinh thêm ảnh lưu lâu dài để mở rộng tập huấn luyện',
        en: 'TTA saves augmented photos to expand training datasets',
      },
      {
        vi: 'TTA gộp dự đoán lúc suy luận, không tăng tập học',
        en: 'TTA merges predictions at inference, not training',
      },
      {
        vi: 'TTA giúp rút ngắn thời gian suy luận nhanh gấp ba lần',
        en: 'TTA speeds up inference runtime by two to three times',
      },
    ],
    answer: 1,
    why: {
      vi: 'TTA chỉ chạy suy luận trên ảnh gốc kèm vài biến thể rồi gộp kết quả (chậm hơn), không tạo thêm dữ liệu cho tập huấn luyện.',
      en: 'TTA combines predictions across image variants during inference at extra compute cost without expanding training data.',
    },
  },

  // Day 19
  {
    lesson: 19,
    question: {
      vi: 'Trong học chủ động nhiều lớp, cách chọn theo margin khác gì với độ kém tự tin (1 − p1)?',
      en: 'In multi-class active learning, how does margin sampling differ from least-confidence (1 − p1)?',
    },
    choices: [
      {
        vi: 'Margin chỉ áp dụng cho ảnh có đúng một khung dự đoán',
        en: 'Margin applies only to images containing a single box',
      },
      {
        vi: 'Margin nhìn hiệu p1 − p2 nhỏ, còn 1 − p1 nhìn p1 thấp',
        en: 'Margin checks small p1 − p2; 1 − p1 checks low p1',
      },
      {
        vi: 'Cả hai cách luôn xếp hạng mọi khung theo cùng thứ tự',
        en: 'Both formulas always rank every box in identical order',
      },
    ],
    answer: 1,
    why: {
      vi: 'Margin đo khoảng phân vân p1 − p2 giữa hai lớp đứng đầu, còn 1 − p1 chỉ nhìn mức thấp của xác suất cao nhất p1.',
      en: 'Margin measures ambiguity between the top two classes (p1 − p2), whereas least confidence looks only at how low p1 is.',
    },
  },
  {
    lesson: 19,
    question: {
      vi: 'Vì sao người gán chậm hơn với tỉ lệ lỗi 2% có thể tốn ít công mỗi khung đạt chuẩn hơn người gán nhanh lỗi 20%?',
      en: 'Why can a slower annotator with 2% error cost less per passed frame than a faster one with 20% error?',
    },
    choices: [
      {
        vi: 'Người gán chậm được miễn hoàn toàn bước kiểm chất lượng',
        en: 'Slower annotators are exempted from all QA inspections',
      },
      {
        vi: 'Tỉ lệ lỗi cao làm máy bỏ qua bước chạy tạo nhãn nháp',
        en: 'High error rates remove all pre-labeling compute costs',
      },
      {
        vi: 'Công sửa khung lỗi làm đội thời gian mỗi khung đạt',
        en: 'Rework on bad frames raises time per passed frame',
      },
    ],
    answer: 2,
    why: {
      vi: 'Năng suất thực tính trên khung đạt chuẩn gồm cả công sửa lỗi, nên tỉ lệ lỗi cao khiến tổng thời gian mỗi khung đạt đội lên.',
      en: 'True productivity includes rework time per passed frame, so frequent errors make fast but sloppy labeling more expensive.',
    },
  },
  {
    lesson: 19,
    question: {
      vi: 'Vì sao kiểm ngẫu nhiên 50 ảnh thấy 0 lỗi vẫn chưa đủ khẳng định tỉ lệ lỗi cả lô dưới 2%?',
      en: 'Why does finding zero errors in 50 random QA images fail to prove the batch error rate is under 2%?',
    },
    choices: [
      {
        vi: 'Mẫu nhỏ nên cận trên tin cậy 95% vẫn cao hơn ngưỡng 2%',
        en: 'With a small sample, the 95% upper bound still exceeds 2%',
      },
      {
        vi: 'Mẫu ngẫu nhiên chỉ dùng để đo tốc độ làm việc của nhóm',
        en: 'Random samples measure only team annotation throughput',
      },
      {
        vi: 'Chỉ khi có ít nhất 1 lỗi mới tính được tỉ lệ lỗi của lô',
        en: 'Batch error rates require at least one observed error',
      },
    ],
    answer: 0,
    why: {
      vi: 'Với 0 lỗi trên 50 mẫu, cận trên khoảng tin cậy 95% vẫn vào khoảng 5,8%, chưa đủ bằng chứng thống kê cho ngưỡng 2%.',
      en: 'Zero errors in 50 samples still leaves a 95% confidence upper bound around 5.8%, too wide to guarantee under 2%.',
    },
  },

  // Day 21
  {
    lesson: 21,
    question: {
      vi: 'Khi tài xế quay đầu sang trái nói chuyện nhưng mắt vẫn nhìn đường, nhãn DMS nên ghi thế nào?',
      en: 'When a driver turns their head left to talk while keeping eyes on the road, how should DMS label it?',
    },
    choices: [
      {
        vi: 'Ghi cả hướng đầu lẫn hướng nhìn đều sang trái theo đầu',
        en: 'Record both head pose and gaze as left to stay aligned',
      },
      {
        vi: 'Gắn ngay nhãn mất tập trung thay vì ghi trạng thái khung',
        en: 'Label the frame distracted instead of observable states',
      },
      {
        vi: 'Tách riêng đầu quay trái, mắt vẫn nhìn mặt đường',
        en: 'Split them: head left while gaze stays on road',
      },
    ],
    answer: 2,
    why: {
      vi: 'Nguyên tắc DMS là chỉ ghi điều mắt thấy và tách rạch ròi hướng đầu với hướng nhìn thay vì suy đoán trạng thái tinh thần.',
      en: 'DMS annotation records only directly observable states and keeps head pose strictly separate from gaze direction.',
    },
  },
  {
    lesson: 21,
    question: {
      vi: 'Vì sao không được gộp các đoạn unknown vào trạng thái mắt mở hay tự nối sự kiện nhắm mắt qua unknown?',
      en: 'Why must unknown segments not be counted as open eyes or bridged when labeling closure events?',
    },
    choices: [
      {
        vi: 'Đoạn unknown không có dấu thời gian trong tệp video gốc',
        en: 'Unknown segments lack frame timestamps in source video',
      },
      {
        vi: 'Gộp vậy làm sai lệch PERCLOS và tạo sự kiện nối giả',
        en: 'Doing so distorts PERCLOS and creates false merged events',
      },
      {
        vi: 'Mọi đoạn unknown đều chắc chắn là tài xế đang nhắm mắt',
        en: 'Every unknown segment guarantees the driver’s eyes shut',
      },
    ],
    answer: 1,
    why: {
      vi: 'PERCLOS chỉ chia trên thời gian quan sát hợp lệ; gộp unknown vào mắt mở làm hạ ảo tỉ lệ và nối sai hai sự kiện rời.',
      en: 'PERCLOS uses only valid observation time; treating unknown as open underestimates closure and falsely merges events.',
    },
  },
  {
    lesson: 21,
    question: {
      vi: 'Vì sao lô DMS có lỗi trung bình gộp cả ba tầng dưới 5% vẫn có thể phải trả làm lại?',
      en: 'Why can a DMS batch still require rework when the combined average error across all three layers is under 5%?',
    },
    choices: [
      {
        vi: 'Phải chấm riêng từng tầng; một tầng vượt ngưỡng vẫn trượt',
        en: 'Each layer is graded separately; one bad layer fails QC',
      },
      {
        vi: 'Lỗi trên tầng điểm mốc luôn nhân đôi khi tính trung bình',
        en: 'Landmark-layer errors are always doubled in the average',
      },
      {
        vi: 'Mọi lô DMS chỉ được bàn giao khi tỉ lệ lỗi bằng đúng 0%',
        en: 'Every DMS batch requires an exact 0% error rate to ship',
      },
    ],
    answer: 0,
    why: {
      vi: 'Kiểm chất lượng DMS xét độc lập tầng khung, điểm mốc và sự kiện để điểm trung bình không che khuất một tầng lỗi nặng.',
      en: 'DMS QC evaluates frame, landmark, and event layers independently so an average cannot mask a failing layer.',
    },
  },

  // Day 22
  {
    lesson: 22,
    question: {
      vi: 'Trong hệ thống OMS, vị trí ghế ngồi của một hành khách được xác định theo bộ phận nào?',
      en: 'In an OMS cabin dataset, which body part determines which seat a passenger occupies?',
    },
    choices: [
      {
        vi: 'Theo vị trí hông và bệ ngồi, không theo đầu hay tay',
        en: 'By hips and seat cushion, not leaning head/arms',
      },
      {
        vi: 'Theo vị trí khuôn mặt vì camera trần thấy đầu rõ nhất',
        en: 'By face position since ceiling cameras see heads best',
      },
      {
        vi: 'Theo vị trí trung tâm của khung chữ nhật bao toàn thân',
        en: 'By the geometric center of the full-body bounding box',
      },
    ],
    answer: 0,
    why: {
      vi: 'Ghế ngồi tính theo hông và bệ ghế nên một em bé ngồi ghế S3 nhưng nghiêng đầu sang S4 vẫn thuộc ghế S3.',
      en: 'Seat assignment follows hips and cushion, so a child seated in S3 leaning toward S4 is still assigned to S3.',
    },
  },
  {
    lesson: 22,
    question: {
      vi: 'Khi lưng ghế trước che khuất hoàn toàn vùng ngực hành khách hàng sau, nên gán trạng thái dây an toàn là gì?',
      en: 'When a front seatback completely blocks a rear passenger’s chest, what seatbelt label applies?',
    },
    choices: [
      {
        vi: 'Gán không thắt dây vì không nhìn thấy dây trên ảnh',
        en: 'Label not_fastened since no seatbelt is visible in frame',
      },
      {
        vi: 'Gán có thắt dây nếu hành khách ngồi thẳng trên bệ ghế',
        en: 'Label fastened if the passenger sits upright on the seat',
      },
      {
        vi: 'Gán chưa rõ (unknown) vì thiếu bằng chứng vùng ngực',
        en: 'Label unknown because chest evidence is occluded',
      },
    ],
    answer: 2,
    why: {
      vi: 'Chỉ gán không thắt dây khi thấy rõ vùng ngực không có dây; khi ngực bị che khuất thì bắt buộc ghi unknown.',
      en: 'Assigning not_fastened requires a clear view of an unbelted chest; an occluded chest must be marked unknown.',
    },
  },
  {
    lesson: 22,
    question: {
      vi: 'Vì sao một lô OMS chỉ có 5% lỗi chung vẫn có thể bị quyết định làm lại (Rework)?',
      en: 'Why can an OMS batch with only a 5% overall error rate still be sent back for Rework?',
    },
    choices: [
      {
        vi: 'Mọi lô có từ 2 lỗi trở lên đều mặc định bị trả làm lại',
        en: 'Any batch with two or more errors automatically fails',
      },
      {
        vi: 'An toàn đứng trên tỉ lệ tổng, như sót trẻ hay lỗi lặp kiểu',
        en: 'Safety overrides averages, such as missed kids or repeats',
      },
      {
        vi: 'Khi một người sai hai thuộc tính sẽ tính thành hai lỗi',
        en: 'Two wrong attributes on one person count as double errors',
      },
    ],
    answer: 1,
    why: {
      vi: 'Trong OMS, các lỗi an toàn trọng yếu như bỏ sót trẻ em đã xác nhận hoặc lỗi lặp hệ thống buộc phải làm lại dù lỗi chung thấp.',
      en: 'In OMS QC, critical safety failures like missing a confirmed child or repeated systematic bugs force rework despite low averages.',
    },
  },

  // Day 23
  {
    lesson: 23,
    question: {
      vi: 'Vì sao dữ liệu video trong khoang xe cần chia tập học và tập kiểm tách biệt theo mã người?',
      en: 'Why must cabin video datasets split train and test sets by person ID rather than by clip?',
    },
    choices: [
      {
        vi: 'Giúp hai tập có đúng số lượng đoạn quay bằng nhau tuyệt đối',
        en: 'It ensures train and test have identical clip counts',
      },
      {
        vi: 'Tránh rò rỉ khiến mô hình nhớ mặt quen và điểm ảo',
        en: 'Prevents face leakage inflating known-ID scores',
      },
      {
        vi: 'Để giảm số lượng phiếu đồng ý cần thu thập của dự án',
        en: 'It reduces the total number of consent forms required',
      },
    ],
    answer: 1,
    why: {
      vi: 'Cùng một người nằm ở cả tập học và tập kiểm làm mô hình nhớ mặt quen nên điểm đẹp ảo, nhưng dễ sai khi gặp người lạ.',
      en: 'Having the same person in both splits lets models memorize familiar faces and inflate scores while failing on new people.',
    },
  },
  {
    lesson: 23,
    question: {
      vi: 'Vì sao thay tên người tham gia quay video bằng mã như P012 vẫn chưa biến dữ liệu thành ẩn danh?',
      en: 'Why does replacing a participant’s name with a code like P012 not make the video anonymous?',
    },
    choices: [
      {
        vi: 'Đó chỉ là giả danh hóa vì vẫn tra ngược được và rõ mặt',
        en: 'Only pseudonymization since lookup tables and faces link',
      },
      {
        vi: 'Mã P012 không tương thích với định dạng bảng manifest',
        en: 'Codes like P012 are incompatible with manifest tables',
      },
      {
        vi: 'Chỉ ảnh dựng 3D mới được phép gắn mã định danh người',
        en: 'Only synthetic 3D renders are allowed participant IDs',
      },
    ],
    answer: 0,
    why: {
      vi: 'Đổi tên thành mã chỉ là giả danh hóa vì vẫn còn bảng đối chiếu và khuôn mặt thật, nên dữ liệu vẫn chịu quy định quyền riêng tư.',
      en: 'Code substitution is pseudonymization, not anonymization, because lookup tables and visible faces still identify the person.',
    },
  },
  {
    lesson: 23,
    question: {
      vi: 'Vì sao rà soát hết mọi đoạn bị script kiểm tự động cắm cờ vẫn chưa tính được recall của script?',
      en: 'Why is reviewing every clip flagged by a QA script still insufficient to compute its recall?',
    },
    choices: [
      {
        vi: 'Script kiểm tự động chỉ đo được sai số trên ảnh 3D',
        en: 'Automated QA scripts only detect mistakes on 3D images',
      },
      {
        vi: 'Cần sửa hết lỗi đã cắm cờ trước khi tính được precision',
        en: 'Flagged bugs must be repaired before computing precision',
      },
      {
        vi: 'Chưa biết số lỗi lọt trong nhóm không cờ nên cần lấy mẫu',
        en: 'Unflagged misses are unknown without auditing a sample',
      },
    ],
    answer: 2,
    why: {
      vi: 'Kiểm nhóm bị cờ chỉ cho biết precision; muốn ước lượng recall phải kiểm thêm mẫu ngẫu nhiên ngoài cờ để đo lỗi lọt.',
      en: 'Auditing flagged clips yields only precision; estimating recall requires manually checking a random sample of unflagged clips.',
    },
  },

  // Day 24
  {
    lesson: 24,
    question: {
      vi: 'Vì sao dây chuyền dựng hộp 3D ba lượt (tác giả, K1, K2) cần xuất bản chụp (snapshot) sau mỗi lượt?',
      en: 'Why does a three-stage 3D labeling pipeline (author, K1, K2) save a snapshot after each stage?',
    },
    choices: [
      {
        vi: 'Để nén dung lượng đám mây điểm LiDAR trước khi gửi đi',
        en: 'To compress raw LiDAR point clouds before transmission',
      },
      {
        vi: 'Để gộp chung mọi lỗi về một người duy nhất cho dễ đếm',
        en: 'To assign every batch mistake to one person for counting',
      },
      {
        vi: 'Để truy chính xác lượt nào tạo ra hay sửa nhầm một lỗi',
        en: 'To trace exactly which stage introduced or broke a box',
      },
    ],
    answer: 2,
    why: {
      vi: 'Bản chụp từng lượt giúp biết rõ nguồn gốc lỗi, chẳng hạn phân biệt lỗi từ tác giả hay do K1 lỡ tay sửa sai hộp đúng.',
      en: 'Per-stage snapshots preserve exact history so K2 can tell whether an error came from the author or from a bad K1 edit.',
    },
  },
  {
    lesson: 24,
    question: {
      vi: 'Khi cổng QC tự động cắm cờ vào một hộp 3D vốn đang gán đúng, người làm nên xử lý thế nào?',
      en: 'When an automated QC gate flags a 3D cuboid that is actually correct, what should the annotator do?',
    },
    choices: [
      {
        vi: 'Giữ nguyên hộp đúng và ghi lý do không sửa trước khi chuyển',
        en: 'Keep the valid box and log the reason before advancing',
      },
      {
        vi: 'Chỉnh nhẹ kích thước hộp cho qua cờ rồi bàn giao ngay',
        en: 'Tweak box size slightly to clear the flag and submit',
      },
      {
        vi: 'Tắt hẳn quy tắc cổng QC đó cho toàn bộ lô dữ liệu hiện tại',
        en: 'Disable that QC gate rule across the entire current batch',
      },
    ],
    answer: 0,
    why: {
      vi: 'Cổng QC chỉ cảnh báo chứ không ép sửa hộp đúng; người làm cần giữ nhãn đúng và ghi rõ lý do bỏ qua cờ.',
      en: 'Automated gates flag suspects rather than forcing edits, so valid boxes stay unchanged with a logged justification.',
    },
  },
  {
    lesson: 24,
    question: {
      vi: 'Vì sao nhật ký kiểm duyệt không ghi lỗi nào vẫn chưa chắc chắn lô hộp 3D gợi ý đã sạch lỗi?',
      en: 'Why does an empty reviewer audit log still not guarantee that a pre-labeled 3D batch is clean?',
    },
    choices: [
      {
        vi: 'Nhật ký kiểm chỉ lưu các lỗi nhẹ thuộc nhóm che khuất',
        en: 'Audit logs record only minor occlusion-flag mistakes',
      },
      {
        vi: 'Cả ba lượt có thể giữ nhầm hộp sai, cần gold ẩn',
        en: 'Stages may pass bad pre-labels; hidden gold checks',
      },
      {
        vi: 'Script cổng QC tự động xóa nhật ký mỗi khi hoàn tất lượt',
        en: 'QC gate scripts erase audit logs after each review pass',
      },
    ],
    answer: 1,
    why: {
      vi: 'Cả tác giả lẫn hai lượt kiểm đều có thể bỏ qua cùng một hộp gợi ý sai, nên vẫn cần đối chiếu độc lập bằng gold ẩn.',
      en: 'All review stages can silently pass a wrong pre-label, making independent hidden gold verification essential.',
    },
  },

  // Day 27
  {
    lesson: 27,
    question: {
      vi: 'Khi hộp 3D ôm khít điểm LiDAR nhưng bị lệch khỏi xe khi chiếu lên ảnh camera, vì sao khoan kéo hộp theo ảnh?',
      en: 'When a 3D box fits LiDAR points cleanly yet shifts off the car on camera, why avoid dragging it to the image?',
    },
    choices: [
      {
        vi: 'Kéo theo ảnh làm hỏng tọa độ 3D khi gốc là lỗi ghép',
        en: 'Dragging breaks true 3D labels when fusion is off',
      },
      {
        vi: 'Ảnh camera luôn có độ phân giải thấp hơn mây điểm LiDAR',
        en: 'Camera images always have lower resolution than LiDAR',
      },
      {
        vi: 'Hộp 3D không thể chỉnh sửa sau khi đã chiếu sang ảnh 2D',
        en: '3D boxes become locked once projected onto a 2D image',
      },
    ],
    answer: 0,
    why: {
      vi: 'Lệch hình chiếu khi hộp đã khớp LiDAR thường do trôi hiệu chuẩn hoặc lệch đồng bộ; kéo hộp theo ảnh sẽ phá hỏng nhãn 3D.',
      en: 'Projection mismatch on a LiDAR-aligned box points to calibration or timing skew, so moving the box ruins accurate 3D labels.',
    },
  },
  {
    lesson: 27,
    question: {
      vi: 'Sau khi bù chuyển động xe thu, dấu hiệu nào giúp tách trôi hiệu chuẩn khỏi lệch đồng bộ thời gian?',
      en: 'After ego-motion compensation, what distinguishes calibration drift from time-synchronization offset?',
    },
    choices: [
      {
        vi: 'Cả hai lỗi đều chỉ xuất hiện trên các xe chạy tốc độ cao',
        en: 'Both faults appear only on fast-moving traffic targets',
      },
      {
        vi: 'Trôi hiệu chuẩn lệch cả xe đỗ; lệch giờ tăng theo tốc độ xe',
        en: 'Drift offsets parked cars too; timing skew grows with speed',
      },
      {
        vi: 'Lệch giờ làm sai mọi camera còn trôi hiệu chuẩn làm mất điểm',
        en: 'Timing skew breaks all cameras while drift drops points',
      },
    ],
    answer: 1,
    why: {
      vi: 'Trôi góc hoặc vị trí camera vẫn làm xe đứng yên lệch rõ, còn lệch giờ gần như khớp xe đỗ và lệch mạnh dọc hướng xe chạy.',
      en: 'Calibration drift still shifts parked cars noticeably, whereas timing offset nears zero when parked and scales with speed.',
    },
  },
  {
    lesson: 27,
    question: {
      vi: 'Vì sao không nên kết luận lỗi bắt đầu đúng tại khung hình mà bộ phát hiện CUSUM bật báo động?',
      en: 'Why should you not assume a fault began on the exact frame where a CUSUM detector alerts?',
    },
    choices: [
      {
        vi: 'CUSUM chỉ kiểm tra một khung duy nhất ở cuối đoạn video',
        en: 'CUSUM inspects only the single final frame of a clip',
      },
      {
        vi: 'CUSUM luôn báo sớm trước khi sai lệch thật sự xảy ra',
        en: 'CUSUM always fires early before any real drift starts',
      },
      {
        vi: 'CUSUM cộng dồn độ lệch nên thường báo trễ hơn',
        en: 'CUSUM sums errors and usually alerts with lag',
      },
    ],
    answer: 2,
    why: {
      vi: 'CUSUM tích lũy độ lệch qua nhiều khung mới vượt ngưỡng, nên phải tách thời điểm báo động khỏi mốc tín hiệu bắt đầu đổi.',
      en: 'CUSUM sums deviations over frames before crossing threshold, so alarm time usually lags behind the actual fault onset.',
    },
  },

  // Day 28
  {
    lesson: 28,
    question: {
      vi: 'Hạn chế cốt lõi của cách ghép tham lam (greedy matching) khi chấm điểm hộp dự đoán là gì?',
      en: 'What is a key limitation of greedy IoU matching when scoring object detections?',
    },
    choices: [
      {
        vi: 'Không thể áp dụng khi số dự đoán khác số nhãn chuẩn',
        en: 'It cannot run when prediction and label counts differ',
      },
      {
        vi: 'Khóa cặp cao nhất trước có thể bỏ lỡ cách ghép nhiều cặp',
        en: 'Locking the top pair first can miss more total matches',
      },
      {
        vi: 'Luôn ưu tiên ghép các vật ở xa trước các vật đứng gần',
        en: 'It always prioritizes distant objects before nearby ones',
      },
    ],
    answer: 1,
    why: {
      vi: 'Chọn vội cặp IoU cao nhất rồi khóa lại đôi khi chặn phương án ghép chéo giúp khớp được nhiều cặp đạt ngưỡng hơn.',
      en: 'Locking the highest-IoU pair greedily can prevent a cross-assignment that yields more valid matches above threshold.',
    },
  },
  {
    lesson: 28,
    question: {
      vi: 'Một xe đang mang mã 4 bị mất dấu 2 khung rồi hiện lại vẫn mang mã 4 thì tính là lỗi gì?',
      en: 'If a car with ID 4 disappears for two frames and reappears still carrying ID 4, how is that counted?',
    },
    choices: [
      {
        vi: 'Tính là một lần đổi ID (ID switch) vì quỹ đạo bị gián đoạn',
        en: 'As an ID switch because the trajectory was interrupted',
      },
      {
        vi: 'Không tính lỗi nào vì mã số trước và sau vẫn giống nhau',
        en: 'As zero errors since the ID number stayed identical',
      },
      {
        vi: 'Tính là một lần đứt đoạn (fragmentation), chưa phải đổi ID',
        en: 'As one fragmentation event, not an ID switch',
      },
    ],
    answer: 2,
    why: {
      vi: 'Mất dấu rồi bắt lại đúng mã cũ là đứt đoạn (fragmentation); chỉ khi mã dự đoán đổi sang số khác mới tính là ID switch.',
      en: 'Losing a track and recovering the same ID is fragmentation; an ID switch occurs only when the assigned ID changes.',
    },
  },
  {
    lesson: 28,
    question: {
      vi: 'Vì sao chép dự đoán của mô hình mới vào nhãn chuẩn rồi chấm lại là cách sửa nhãn sai nguyên tắc?',
      en: 'Why is copying a new model’s predictions into ground-truth labels and re-scoring invalid?',
    },
    choices: [
      {
        vi: 'Tạo đánh giá vòng tròn tăng F1 giả thiếu chứng cứ',
        en: 'Creates circular scoring that inflates F1 falsely',
      },
      {
        vi: 'Làm thay đổi định dạng lưu trữ giữa bản mô hình cũ và mới',
        en: 'It breaks file compatibility between old and new models',
      },
      {
        vi: 'Làm giảm mạnh điểm recall có trọng số trên nhóm gần xe',
        en: 'It sharply lowers weighted recall on nearby objects',
      },
    ],
    answer: 0,
    why: {
      vi: 'Chép đầu ra mô hình vào nhãn gây đánh giá vòng tròn làm tăng F1 ảo; mọi chỉnh sửa phải dựa trên bằng chứng ảnh hoặc laser.',
      en: 'Copying predictions into labels causes circular scoring that inflates F1; edits require independent image or LiDAR evidence.',
    },
  },
]
