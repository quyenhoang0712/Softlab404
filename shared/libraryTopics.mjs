// Shared Core: Vision Library Topics (Node.js & Frontend compatible)
export const CATEGORIES = [
  { id: 'foundations', label: { en: 'Foundations', vi: 'Nền tảng' } },
  { id: 'image_processing', label: { en: 'Image Processing', vi: 'Xử lý ảnh' } },
  { id: 'object_detection', label: { en: 'Object Detection', vi: 'Nhận diện vật thể' } },
  { id: 'tracking', label: { en: 'Tracking', vi: 'Theo dõi chuyển động' } },
  { id: 'camera_geometry', label: { en: 'Camera Geometry', vi: 'Hình học Camera' } },
  { id: 'deep_learning', label: { en: 'Deep Learning', vi: 'Học sâu' } },
]

export const TOPICS = [
  {
    id: 'pixels',
    category: 'foundations',
    title: { en: 'Pixels, Tensors & Image Representation', vi: 'Điểm ảnh, Tensor & Biểu diễn ảnh' },
    tag: '01 · FOUNDATIONS',
    summary: {
      en: 'Digital images are sampled into discrete grids I(x, y, c). RGB tensors store H × W × 3 channels normalized to [0, 1] before neural inference.',
      vi: 'Ảnh số là lưới rời rạc I(x, y, c). Tensor RGB có kích thước H × W × 3, thường chuẩn hóa về [0, 1] trước khi đưa vào mô hình.',
    },
    formula: 'I ∈ ℝ^(H × W × C),   I_norm(x, y) = I(x, y) / 255.0',
    diagramCaption: {
      en: 'Discrete spatial grid mapped into normalized RGB channel tensors.',
      vi: 'Lưới không gian rời rạc được ánh xạ thành tensor RGB chuẩn hóa.',
    },
    note: {
      en: 'Aspect ratio normalization keeps spatial proportions intact during resize.',
      vi: 'Giữ đúng tỷ lệ khung hình giúp không làm méo hình học vật thể khi thu nhỏ.',
    },
    diagram: 'pixels',
  },
  {
    id: 'conv',
    category: 'image_processing',
    title: { en: 'Convolution & Feature Extraction', vi: 'Tích chập & Trích xuất đặc trưng' },
    tag: '02 · SPATIAL FILTERING',
    summary: {
      en: 'Learnable kernels K slide across spatial coordinates to extract local gradients, textures, and semantic motifs hierarchically.',
      vi: 'Bộ lọc K trượt trên không gian ảnh để trích xuất biên, vân bề mặt và đặc trưng ngữ nghĩa theo từng tầng.',
    },
    formula: '(I * K)(x, y) = Σ_i Σ_j I(x + i, y + j) · K(i, j)',
    diagramCaption: {
      en: 'Spatial kernel sliding over input pixels to produce a feature activation map.',
      vi: 'Kernel trượt trên vùng ảnh đầu vào để tạo bản đồ đặc trưng.',
    },
    note: {
      en: 'Early layers respond to oriented edges; deeper layers compose object parts.',
      vi: 'Các tầng đầu nhận biết cạnh và góc; tầng sâu kết hợp thành bộ phận vật thể.',
    },
    diagram: 'conv',
  },
  {
    id: 'edges',
    category: 'image_processing',
    title: { en: 'Edges & Corner Detection', vi: 'Phát hiện cạnh & Góc' },
    tag: '03 · CLASSICAL CV',
    summary: {
      en: 'Directional Sobel derivatives estimate gradient magnitude and angle; Harris corner response highlights regions changing intensity along two orthogonal axes.',
      vi: 'Đạo hàm Sobel ước lượng độ lớn và hướng gradient; góc Harris xuất hiện nơi cường độ sáng biến thiên mạnh theo hai hướng vuông góc.',
    },
    formula: '‖∇I‖ = √(G_x² + G_y²),   θ = atan2(G_y, G_x)',
    diagramCaption: {
      en: 'Orthogonal intensity gradients localize sharp corner keypoints.',
      vi: 'Gradient theo hai trục vuông góc giúp định vị các điểm góc sắc nét.',
    },
    note: {
      en: 'Clean corner features remain crucial for checkerboard camera calibration.',
      vi: 'Đặc trưng góc sắc nét là nền tảng cho hiệu chuẩn camera bằng bàn cờ.',
    },
    diagram: 'edges',
  },
  {
    id: 'bbox',
    category: 'object_detection',
    title: { en: 'Object Detection & Bounding Boxes', vi: 'Nhận diện vật thể & Bounding Box' },
    tag: '04 · LOCALIZATION',
    summary: {
      en: 'Detectors jointly predict class confidence p(c) and 2D box coordinates [x_c, y_c, w, h] normalized relative to frame dimensions.',
      vi: 'Mô hình nhận diện dự đoán đồng thời xác suất lớp p(c) và tọa độ hộp [x_c, y_c, w, h] chuẩn hóa theo kích thước ảnh.',
    },
    formula: 'b = (x_min, y_min, x_max, y_max) ↔ (x_c, y_c, w, h)',
    diagramCaption: {
      en: 'Normalized center-size bounding box coupled with class confidence score.',
      vi: 'Hộp bao chuẩn hóa theo tâm và kích thước kèm điểm tin cậy của lớp.',
    },
    note: {
      en: '3D bounding boxes extend representation to 8 projected world vertices plus orientation.',
      vi: 'Bounding box 3D mở rộng thành 8 đỉnh không gian kèm góc quay yaw/pitch/roll.',
    },
    diagram: 'bbox',
  },
  {
    id: 'iou',
    category: 'object_detection',
    title: { en: 'IoU — Intersection over Union', vi: 'IoU — Giao trên Hợp' },
    tag: '05 · METRICS',
    summary: {
      en: 'IoU measures spatial overlap accuracy between a predicted box B_p and ground-truth annotation B_gt in the range [0, 1].',
      vi: 'IoU đo độ trùng khớp không gian giữa khung dự đoán B_p và nhãn thực tế B_gt trong đoạn [0, 1].',
    },
    formula: 'IoU = Area(B_p ∩ B_gt) / Area(B_p ∪ B_gt)',
    diagramCaption: {
      en: 'Ratio between overlapping intersection region and combined union area.',
      vi: 'Tỷ số giữa phần diện tích giao nhau và tổng diện tích hợp của hai hộp.',
    },
    note: {
      en: 'Typical evaluation thresholds start at IoU >= 0.50 (mAP@50) up to 0.95.',
      vi: 'Ngưỡng đánh giá chuẩn thường bắt đầu từ IoU >= 0.50 đến 0.95.',
    },
    diagram: 'iou',
  },
  {
    id: 'nms',
    category: 'object_detection',
    title: { en: 'Non-Maximum Suppression (NMS)', vi: 'Khử trùng lặp Non-Maximum Suppression' },
    tag: '06 · POST-PROCESSING',
    summary: {
      en: 'NMS removes duplicate overlapping proposals for the same object by retaining highest-confidence boxes and suppressing neighbors above an IoU threshold.',
      vi: 'NMS loại bỏ các hộp dự đoán chồng lấn cùng một vật thể bằng cách giữ hộp điểm cao nhất và loại bỏ các hộp có IoU vượt ngưỡng.',
    },
    formula: 'suppress(B_i)  if  IoU(B_best, B_i) > τ_nms',
    diagramCaption: {
      en: 'Retains peak-confidence proposal while suppressing redundant overlaps.',
      vi: 'Giữ lại khung có độ tin cậy cao nhất và loại bỏ các khung trùng lặp.',
    },
    note: {
      en: 'Lower τ_nms reduces duplicates cleanly when tuning crowded camera scenes.',
      vi: 'Giảm τ_nms giúp hạn chế khung chồng chéo trong cảnh đông vật thể.',
    },
    diagram: 'nms',
  },
  {
    id: 'yolo',
    category: 'object_detection',
    title: { en: 'YOLO — Real-Time Detection Overview', vi: 'Tổng quan YOLO nhận diện thời gian thực' },
    tag: '07 · ARCHITECTURE',
    summary: {
      en: 'Single-stage detectors like YOLO11 predict dense multi-scale feature maps in a single forward pass for low-latency real-time video.',
      vi: 'Bộ nhận diện một giai đoạn như YOLO11 dự đoán trực tiếp trên bản đồ đặc trưng đa tỷ lệ trong một lượt truyền thẳng để đạt độ trễ thấp.',
    },
    formula: 'Backbone (CSP) → Neck (FPN / PAN) → Decoupled Head',
    diagramCaption: {
      en: 'Single-pass multi-scale detection pipeline built for real-time video.',
      vi: 'Pipeline nhận diện một lượt truyền thẳng đa tỷ lệ cho video thời gian thực.',
    },
    note: {
      en: "Paired with MediaPipe HandLandmarker in Softlab's original Python desktop pipeline (yolo11n), kept at the git tag desktop-final.",
      vi: 'Từng được kết hợp cùng MediaPipe HandLandmarker trong pipeline Python desktop đầu tiên của Softlab (yolo11n), lưu ở tag git desktop-final.',
    },
    diagram: 'yolo',
  },
  {
    id: 'landmarks',
    category: 'tracking',
    title: { en: 'Hand Landmarks & Pose Estimation', vi: 'Điểm mốc bàn tay & Ước lượng tư thế' },
    tag: '08 · KINEMATICS',
    summary: {
      en: 'MediaPipe HandLandmarker estimates 21 anatomical 3D joints per hand (wrist, MCP, PIP, DIP, tip) from cropped hand ROIs.',
      vi: 'MediaPipe HandLandmarker xác định 21 khớp 3D trên mỗi bàn tay (cổ tay và các đốt ngón) từ vùng quan tâm ROI.',
    },
    formula: 'L = { (x_k, y_k, z_k) }_{k=0..20}',
    diagramCaption: {
      en: '21-joint hand kinematic skeleton anchored at the wrist landmark.',
      vi: 'Khung xương động học 21 khớp tay lấy cổ tay làm gốc tọa độ.',
    },
    note: {
      en: 'Relative fingertip-to-PIP distances let us infer finger counts and AR gestures robustly.',
      vi: 'So sánh khoảng cách đầu ngón và khớp PIP giúp đếm ngón và kích hoạt hiệu ứng AR ổn định.',
    },
    diagram: 'landmarks',
  },
  {
    id: 'optical',
    category: 'tracking',
    title: { en: 'Optical Flow & Motion Tracking', vi: 'Optical Flow & Theo dõi chuyển động' },
    tag: '09 · TEMPORAL CV',
    summary: {
      en: 'Optical flow estimates apparent 2D displacement vectors (u, v) between frames assuming short-term brightness constancy.',
      vi: 'Optical Flow ước lượng vector dịch chuyển (u, v) giữa các khung hình liên tiếp dựa trên giả định bảo toàn độ sáng.',
    },
    formula: 'I_x · u + I_y · v + I_t = 0',
    diagramCaption: {
      en: 'Dense displacement vector field (u, v) tracked across consecutive frames.',
      vi: 'Trường vector dịch chuyển (u, v) qua các khung hình liên tiếp.',
    },
    note: {
      en: 'Temporal EMA smoothing keeps AR hand trails steady without high-frequency jitter.',
      vi: 'Bộ lọc làm mượt EMA theo thời gian giúp hiệu ứng AR bám tay ổn định, ít rung.',
    },
    diagram: 'optical',
  },
  {
    id: 'calibration',
    category: 'camera_geometry',
    title: { en: 'Camera Calibration & Intrinsics', vi: 'Hiệu chuẩn Camera & Tham số nội tại' },
    tag: '10 · GEOMETRY',
    summary: {
      en: 'Pinhole projection maps 3D camera coordinates to 2D image pixels via focal lengths (f_x, f_y), principal point (c_x, c_y), and radial distortion.',
      vi: 'Mô hình lỗ kim ánh xạ điểm 3D vào pixel 2D thông qua tiêu cự (f_x, f_y), tâm quang học (c_x, c_y) và méo thấu kính.',
    },
    formula: 'K = [[f_x, 0, c_x], [0, f_y, c_y], [0, 0, 1]]',
    diagramCaption: {
      en: 'Planar checkerboard pattern used to solve camera intrinsics and lens distortion.',
      vi: 'Mẫu bàn cờ phẳng dùng để giải ma trận nội tại và hệ số méo thấu kính.',
    },
    note: {
      en: 'Multi-angle checkerboard captures let calibration pipelines solve intrinsics and distortion accurately.',
      vi: 'Thu nhiều góc bàn cờ chuẩn giúp bài toán hiệu chuẩn giải chính xác tiêu cự và méo thấu kính.',
    },
    diagram: 'calibration',
  },
  {
    id: 'neural',
    category: 'deep_learning',
    title: { en: 'Neural Networks & Gradient Descent', vi: 'Mạng nơ-ron & Hạ gradient' },
    tag: '11 · OPTIMIZATION',
    summary: {
      en: 'Model weights θ update iteratively against loss gradients ∇_θ L via backpropagation to minimize classification and localization error.',
      vi: 'Trọng số θ được cập nhật lặp đi lặp lại theo hướng ngược gradient của hàm mất mát qua lan truyền ngược.',
    },
    formula: 'θ_{t+1} = θ_t - η · ∇_θ L(θ_t)',
    diagramCaption: {
      en: 'Forward feature pass paired with iterative gradient-descent weight updates.',
      vi: 'Lượt truyền thẳng kết hợp cập nhật trọng số bằng hạ gradient.',
    },
    note: {
      en: 'Quantized runtime graphs let edge devices run computer vision smoothly.',
      vi: 'Tối ưu và lượng tử hóa mô hình giúp thị giác máy tính chạy mượt trên thiết bị biên.',
    },
    diagram: 'neural',
  },
]
