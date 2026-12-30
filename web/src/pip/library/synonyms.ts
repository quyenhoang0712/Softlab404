import { foldVietnamese, hasDiacritics } from './textFold'
import type { LibraryQueryKind } from './types'

export { foldVietnamese, hasDiacritics, normalizeExact } from './textFold'

/**
 * Readable bidirectional VI <-> EN concept equivalents grounded in the books on the shelf.
 * Each entry is a group of equivalent phrases (folded); when a query contains one phrase,
 * the other phrases in the same group are added as discounted expansion terms.
 */
export const CONCEPT_SYNONYMS: readonly (readonly string[])[] = [
  // Python fundamentals
  ['dict', 'dictionary', 'tu dien', 'hash map', 'hashmap', 'hash table', 'bang bam'],
  ['set', 'tap hop', 'khong trung nhau', 'bo trung'],
  ['list', 'danh sach'],
  ['tuple', 'bo gia tri', 'day khong doi', 'immutable'],
  ['slice', 'slicing', 'cat lat'],
  ['variable', 'variables', 'bien'],
  ['string', 'strings', 'chuoi', 'f-string', 'fstring'],
  ['type conversion', 'casting', 'doi kieu'],
  ['branching', 'conditional', 're nhanh', 'if elif else'],
  ['loop', 'loops', 'vong lap', 'for while'],
  ['pattern matching', 'switch case', 'match case'],
  ['function', 'functions', 'ham'],
  ['default argument', 'default parameter', 'gia tri mac dinh'],
  ['keyword argument', 'goi theo ten', 'kwargs'],
  ['variable scope', 'global local', 'bien trong va ngoai ham'],
  ['comprehension', 'list comprehension', 'dict comprehension', 'viet gon'],
  ['sorting', 'sort', 'sap xep'],
  ['file path', 'pathlib', 'duong dan'],
  ['file', 'read file', 'write file', 'doc file', 'ghi file', 'mo file', 'with open'],
  ['jsonl', 'json lines', 'moi dong mot mau'],
  ['error handling', 'exception', 'exceptions', 'try except', 'bat loi', 'xu ly loi', 'ngoai le', 'traceback'],
  ['retry', 'exponential backoff', 'thu lai'],
  ['virtual environment', 'venv', 'moi truong ao'],
  ['library', 'package', 'module', 'thu vien', 'import'],
  ['api key', 'secret key', 'environment variable', 'khoa api', 'khoa bi mat', 'bien moi truong', 'dotenv'],
  ['class', 'object', 'oop', 'lop', 'doi tuong'],
  ['inheritance', 'ke thua'],
  ['type hint', 'type hints', 'type annotation', 'ghi chu kieu'],
  ['pydantic', 'data validation', 'schema validation', 'kiem tra kieu luc chay', 'ep khuon'],
  ['generator', 'yield', 'tra dan tung phan'],
  ['context manager', 'with', 'with open', 'don dep', 'tu dong file'],
  ['batching', 'batch', 'chia lo'],
  ['streaming', 'hien chu dan dan'],
  ['testing', 'unit test', 'pytest', 'kiem thu'],
  ['logging', 'logger', 'ghi nhat ky', 'nhat ky'],
  // Data, vectors, ML, DL, LLM
  ['numpy', 'ndarray', 'array', 'mang', 'shape', 'vectorization', 'broadcasting'],
  ['dot product', 'tich vo huong'],
  ['cosine similarity', 'cosine', 'do giong theo goc'],
  ['embedding', 'embeddings', 'semantic search', 'tim kiem ngu nghia'],
  ['softmax', 'logits', 'temperature', 'xac suat'],
  ['pandas', 'dataframe', 'bang du lieu', 'lam sach du lieu', 'groupby', 'gom nhom', 'merge'],
  ['scikit-learn', 'sklearn', 'train_test_split', 'tf-idf', 'tfidf'],
  ['overfitting', 'overfit', 'hoc vet'],
  ['data leakage', 'leakage', 'ro ri du lieu', 'ro ri'],
  ['pytorch', 'tensor', 'neural network', 'mang no ron', 'mang no-ron', 'backpropagation', 'gradient', 'loss', 'gpu', 'zero_grad', 'relu'],
  ['llm', 'large language model', 'mo hinh ngon ngu'],
  ['prompt', 'prompting', 'cau lenh cho mo hinh'],
  ['structured output', 'json schema', 'tra loi dung khuon', 'ep khuon'],
  ['async', 'await', 'asynchronous', 'concurrency', 'coroutine', 'semaphore', 'nhieu viec cung luc', 'bat dong bo'],
  ['rag', 'retrieval augmented generation', 'doc tai lieu', 'chunk', 'chunking', 'cat doan', 'overlap', 'prompt injection'],
  ['agent', 'tool calling', 'function calling', 'cong cu', 'vong lap agent', 'guardrails', 'rao chan'],
  ['fastapi', 'rest api', 'uvicorn', 'testclient', 'http status'],
  ['eval', 'evaluation', 'do chat luong', 'bo de cham diem'],
  // AI20K Computer Vision & Autonomous Driving Data
  ['machine learning', 'ml', 'hoc may', 'supervised learning', 'unsupervised learning', 'hoc co giam sat', 'hoc khong giam sat'],
  ['deep learning', 'dl', 'hoc sau'],
  ['object detection', 'detector', 'phat hien vat the', 'tim vat trong anh', 'yolo', 'backbone', 'neck', 'head'],
  ['bounding box', 'bbox', 'khung chu nhat', 'dong khung'],
  ['iou', 'intersection over union', 'do khit khung', 'phan giao chia phan gop'],
  ['nms', 'non maximum suppression', 'non-max suppression', 'xoa khung trung'],
  ['precision', 'do chinh xac', 'do chuan', 'tp fp'],
  ['recall', 'do phu', 'tp fn'],
  ['map', 'mean average precision', 'map50', 'map50-95'],
  ['confidence', 'diem tu tin'],
  ['image segmentation', 'segmentation', 'semantic segmentation', 'instance segmentation', 'panoptic segmentation', 'to tung diem anh', 'phan doan anh', 'to anh', 'u-net', 'unet', 'mask', 'dice loss', 'skip connection'],
  ['pose estimation', 'keypoint', 'keypoints', 'skeleton', 'dang nguoi', 'bo xuong', 'diem khop', '17 diem', 'oks', 'heatmap'],
  ['multi object tracking', 'multi-object tracking', 'mot', 'tracking', 'track id', 'theo dau', 'kalman filter', 'reid', 'mota', 'idf1', 'id switch', 'fragmentation'],
  ['interpolation', 'keyframe', 'noi suy', 'khung moc'],
  ['privacy', 'pii', 'anonymization', 'doi tu', 'quyen rieng tu', 'gia danh hoa', 'consent'],
  ['annotation', 'labeling', 'labelling', 'ghi nhan', 'gan nhan', 'guideline', 'taxonomy'],
  ['inter annotator agreement', 'iaa', 'do dong thuan'],
  ['pre-label', 'prelabel', 'pre labeling', 'auto labeling', 'gan nhan ho', 'hidden gold', 'automation bias', 'gat dau theo may'],
  ['active learning', 'hoc chu dong', 'uncertainty sampling', 'diversity sampling'],
  ['automated qc', 'quality control', 'quality gate', 'kiem loi tu dong', 'kiem chat luong', 'cong kiem', 'checksum', 'manifest', 'dataset lineage'],
  ['dms', 'driver monitoring', 'drowsiness', 'tai xe buon ngu', 'buon ngu', 'ear', 'perclos', 'mar'],
  ['oms', 'occupant monitoring', 'seatbelt', 'day an toan', 'ngoi ghe', 'cabin'],
  ['lane marking', 'drivable area', 'traffic light', 'traffic sign', 'polyline', 'vach ke duong', 'vach lan', 'bien bao', 'fisheye'],
  ['lidar', 'point cloud', 'dam may diem', 'time of flight', 'time-of-flight', 'sensor fusion', 'ghep cam bien', 'ghep mat'],
  ['3d detection', 'cuboid', 'hop 3d', 'dong hop', 'voxel', 'pillar', 'bev', 'ego frame', 'yaw', 'slam', 'registration'],
  ['calibration', 'extrinsic', 'intrinsic', 'hieu chuan', 'calibration drift', 'lech gio', 'lech dong bo'],
  ['synthetic data', 'simulation', 'du lieu gia', 'du lieu tong hop', 'mo phong 3d', 'carla', 'world model', 'scenario sheet', 'visible ratio'],
  ['domain gap', 'domain shift', 'sim to real', 'domain randomization', 'anh gia sang doi that', 'khoang cach mien'],
  ['augmentation', 'data augmentation', 'bien doi anh', 'copy-paste', 'test-time augmentation'],
  ['data centric', 'data-centric', 'coverage matrix', 'ma tran phu', 'hard negative', 'odd'],
  ['greedy matching', 'ghep tham lam', 'slice', 'lat du lieu', 'dot loi'],
  // Computer Vision
  ['optical flow', 'luong quang hoc'],
  ['receptive field', 'vung nhin'],
  ['bundle adjustment', 'chinh bo tia'],
  ['super resolution', 'super-resolution', 'sieu phan giai'],
  ['segment anything', 'phan doan theo goi y'],
  ['monocular depth', 'depth from one image', 'doan do sau', 'do sau tu mot anh'],
  ['self-supervised learning', 'self supervised', 'hoc tu giam sat', 'hoc khong can nhan'],
  ['contrastive learning', 'hoc doi chieu', 'infonce'],
  ['transfer learning', 'hoc chuyen giao', 'fine-tuning', 'tinh chinh'],
  ['quantization', 'luong tu hoa'],
  ['adversarial example', 'vi du doi khang'],
]

/** Exact-diacritic Vietnamese stopwords so e.g. 'tối' (night) isn't swallowed by 'tôi' (I), or 'nay' (today) by 'này' (this). */
export const EXACT_VI_STOPWORDS = new Set([
  'là', 'gì', 'cái', 'nào', 'sao', 'vậy', 'nha', 'nhé', 'với', 'của', 'trong', 'ở',
  'và', 'hay', 'hoặc', 'có', 'không', 'được', 'thì', 'mà', 'này', 'kia', 'đó', 'đây',
  'mình', 'bạn', 'tui', 'tôi', 'em', 'anh', 'chị', 'pip', 'ơi', 'à', 'ạ', 'hả', 'nhỉ',
  'đi', 'xem', 'coi', 'dùm', 'giùm', 'cho', 'về', 'để', 'dùng', 'làm', 'biết', 'hiểu',
  'nghĩa', 'thế', 'như', 'ra', 'cách', 'giải', 'thích', 'hỏi', 'chút', 'nói', 'khi',
  'tại', 'vì', 'bao', 'nhiêu', 'khác', 'nhau', 'so', 'nếu', 'sẽ', 'đã', 'đang', 'cũng',
  'chỉ', 'rất', 'quá', 'hơn', 'nhất', 'từ', 'đến', 'tới', 'theo', 'qua', 'lại', 'lên',
  'xuống', 'vào', 'vô', 'hết', 'xong', 'rồi', 'một', 'hai', 'ba', 'các', 'những', 'mỗi',
  'từng', 'phần', 'kiểu', 'loại', 'nữa', 'luôn', 'nè', 'hen', 'chứ', 'đâu', 'mấy', 'phải',
  'cần', 'nên', 'thử', 'giúp', 'việc', 'chuyện', 'người', 'con', 'thứ', 'bài', 'sách',
])

/**
 * Checks whether a token is a stopword, respecting Vietnamese diacritics when the query uses them
 * so real content words like 'tối' (night), 'nay' (today), 'mã' (code), 'ô' (cell) are preserved.
 */
export function isStopword(exactToken: string, foldedToken: string, queryUsesDiacritics: boolean): boolean {
  if (queryUsesDiacritics) {
    if (EXACT_VI_STOPWORDS.has(exactToken)) return true
    // Still drop ASCII English stopwords and common unaccented chat filler (ko, k, dc, what, is, the...).
    return !hasDiacritics(exactToken) && ENGLISH_AND_SLANG_STOPWORDS.has(foldedToken)
  }
  return STOPWORDS.has(foldedToken)
}

const ENGLISH_AND_SLANG_STOPWORDS = new Set([
  'ko', 'k', 'dc', 'pip', 'sao', 'cho', 'xem', 'coi', 'tui', 'em', 'anh', 'chi', 'nha', 'nhe',
  'what', 'whats', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'how', 'to', 'do', 'does', 'did', 'can', 'could', 'should', 'would', 'will',
  'why', 'when', 'where', 'which', 'who', 'whom', 'whose',
  'the', 'an', 'of', 'in', 'on', 'at', 'by', 'from', 'as', 'into', 'about',
  'between', 'through', 'during', 'before', 'after', 'above', 'below', 'up', 'down',
  'out', 'off', 'over', 'under', 'again', 'then', 'once', 'here', 'there',
  'this', 'that', 'these', 'those', 'it', 'its', 'they', 'them', 'their',
  'i', 'me', 'my', 'we', 'us', 'our', 'you', 'your', 'he', 'him', 'she', 'her',
  'and', 'or', 'but', 'nor', 'so', 'yet', 'not', 'no', 'yes',
  'please', 'explain', 'tell', 'show', 'give', 'mean', 'means', 'meaning', 'define',
  'definition', 'difference', 'compare', 'versus', 'vs', 'work', 'works', 'used', 'use', 'using',
  'calculate', 'compute', 'find', 'make', 'write', 'example', 'good', 'best',
])

/** Question words, conversational filler, and pure grammar words (folded ASCII). */
export const STOPWORDS = new Set([
  // Vietnamese question words & filler
  'la', 'gi', 'cai', 'nao', 'sao', 'vay', 'nha', 'nhe', 'voi', 'cua', 'trong', 'o',
  'va', 'hay', 'hoac', 'co', 'khong', 'ko', 'k', 'dc', 'duoc', 'thi', 'ma', 'nay',
  'kia', 'do', 'day', 'minh', 'ban', 'tui', 'toi', 'em', 'anh', 'chi', 'pip', 'oi',
  'a', 'ha', 'nhi', 'di', 'xem', 'coi', 'dum', 'gium', 'cho', 've', 'de', 'dung',
  'lam', 'biet', 'hieu', 'nghia', 'the', 'nhu', 'ra', 'cach', 'giai', 'thich', 'hoi',
  'chut', 'noi', 'khi', 'tai', 'vi', 'bao', 'nhieu', 'khac', 'nhau', 'so', 'neu',
  'se', 'da', 'dang', 'cung', 'chi', 'rat', 'qua', 'hon', 'nhat', 'tu', 'den', 'toi',
  'theo', 'qua', 'lai', 'len', 'xuong', 'vao', 'vo', 'ra', 'het', 'xong', 'roi',
  'mot', 'hai', 'ba', 'cac', 'nhung', 'moi', 'tung', 'phan', 'kieu', 'loai',
  'nua', 'luon', 'ne', 'hen', 'chu', 'sao', 'dau', 'may', 'phai', 'can', 'nen',
  'thu', 'giup', 'chi', 'viec', 'chuyen', 'nguoi', 'cai', 'con', 'thu', 'bai', 'sach',
  // English question words & filler (Python keywords like set/list/dict/tuple/try/except/yield/async/await/import/open/class/def/match are intentionally excluded!)
  'what', 'whats', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'how', 'to', 'do', 'does', 'did', 'can', 'could', 'should', 'would', 'will',
  'why', 'when', 'where', 'which', 'who', 'whom', 'whose',
  'the', 'an', 'of', 'in', 'on', 'at', 'by', 'from', 'as', 'into', 'about',
  'between', 'through', 'during', 'before', 'after', 'above', 'below', 'up', 'down',
  'out', 'off', 'over', 'under', 'again', 'then', 'once', 'here', 'there',
  'this', 'that', 'these', 'those', 'it', 'its', 'they', 'them', 'their',
  'i', 'me', 'my', 'we', 'us', 'our', 'you', 'your', 'he', 'him', 'she', 'her',
  'and', 'or', 'but', 'nor', 'so', 'yet', 'not', 'no', 'yes',
  'please', 'explain', 'tell', 'show', 'give', 'mean', 'means', 'meaning', 'define',
  'definition', 'difference', 'compare', 'versus', 'vs', 'work', 'works', 'used', 'use', 'using',
  'calculate', 'compute', 'find', 'make', 'write', 'does', 'example', 'good', 'best',
])

/**
 * English grammar words that are ALSO Python keywords taught in the Python book.
 * Kept when they appear in a Vietnamese query or as the subject of a Python question,
 * dropped when used merely as English prepositions/connectives.
 */
export const DUAL_USE_PYTHON_KEYWORDS = new Set(['with', 'for', 'while', 'if', 'else', 'any', 'all'])

/** Words that are strongly indicative of a Vietnamese query (folded). */
const VI_MARKERS = new Set([
  'la', 'gi', 'nghia', 'de', 'lam', 'sao', 'khac', 'nhau', 'dung', 'tinh', 'nhu',
  'the', 'nao', 'cach', 'tai', 'vi', 'khi', 'cua', 'trong', 'hay', 'voi', 'cho',
  'hoi', 'giai', 'thich', 'tui', 'minh', 'ban', 'nha', 'nhe', 'khong', 'duoc',
])

const PYTHON_KEYWORD_CONTEXT = /\b(?:python|open|elif|else|range|break|continue|loop|vong lap|context|file|dict|list|set|tuple|generator|yield|any|all|keyword|lenh|cau lenh|cu phap|syntax)\b/i

export function shouldKeepDualUseWord(word: string, rawTokensFolded: readonly string[], rawQueryFolded: string): boolean {
  if (!DUAL_USE_PYTHON_KEYWORDS.has(word)) return true
  // In a Vietnamese query ("with open nghĩa là gì", "for với while khác gì"), an English keyword is almost certainly a Python keyword.
  if (rawTokensFolded.some(t => VI_MARKERS.has(t))) return true
  // In an English query, keep it when framed as the subject ("what is with in python", "for vs while", "with open", "if elif else").
  if (PYTHON_KEYWORD_CONTEXT.test(rawQueryFolded)) {
    // Even with Python context, drop 'for'/'with'/'if' if they're just framing ("what is dict used for in python", "how to work with json in python").
    if (word === 'for' && /\b(?:used for|good for|stand for|for python|for ai)\b/.test(rawQueryFolded)) return false
    if (word === 'with' && /\b(?:work with|working with|deal with|start with|compare with|compared with|consistent with)\b/.test(rawQueryFolded)) return false
    if (word === 'if' && !/\b(?:if\s+elif|if\s+else|if\s+statement|if\s+and\s+else)\b/.test(rawQueryFolded)) return false
    return true
  }
  // Direct subject pattern: "what is while", "for vs while", "with open"
  if (new RegExp(`\\b(?:what\\s+is|what\\s+does|how\\s+does|explain|define)\\s+${word}\\b`).test(rawQueryFolded)) return true
  if (word === 'with' && /\bwith\s+open\b/.test(rawQueryFolded)) return true
  if ((word === 'for' || word === 'while') && /\bfor\b.*\bwhile\b|\bwhile\b.*\bfor\b/.test(rawQueryFolded)) return true
  if ((word === 'any' || word === 'all') && /\bany\b.*\ball\b|\ball\b.*\bany\b/.test(rawQueryFolded)) return true
  return false
}

/** Classifies whether the visitor is asking for a definition, a how-to, a difference, or common pitfalls. */
export function detectQueryKind(rawQuery: string): LibraryQueryKind {
  const folded = foldVietnamese(rawQuery).replace(/[?!.,;:'"()]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!folded) return 'general'

  if (/\b(?:de nham|loi hay gap|bay|sai lam|nham lan|pitfall|gotcha|common mistake|mistake|trap)\b/.test(folded)) {
    return 'pitfalls'
  }
  if (/\b(?:khac gi|khac nhau|khac cho nao|khac .* (?:sao|cho nao)|so voi|khac voi|vs|versus|difference between|compare|compared to|hay nen dung|nen dung .* hay)\b/.test(folded)
    || /\b(?:pydantic|dataclass|list|tuple|dict|set|for|while|script|notebook|precision|recall|semantic|instance|panoptic|dms|oms|async|sync|ham|lop)\b.*\b(?:hay|va|vs|or)\b.*\b(?:pydantic|dataclass|list|tuple|dict|set|for|while|script|notebook|precision|recall|semantic|instance|panoptic|dms|oms|async|sync|ham|lop)\b/.test(folded)) {
    return 'comparison'
  }
  if (/\b(?:tinh sao|cach tinh|lam sao|dung sao|viet sao|chay sao|doc sao|cai sao|xu ly|chua sao|tranh sao|sua sao|cach |how to|how do|how does|calculate|compute|steps|quy trinh|cac buoc)\b/.test(folded)) {
    return 'howto'
  }
  if (/\b(?:la gi|nghia la gi|do cai gi|de lam gi|dung de lam gi|dung lam gi|co tac dung|tac dung gi|la cai gi|la sao|dinh nghia|khai niem|giai thich|what is|what s|what are|what does|define|meaning of|purpose of)\b/.test(folded)) {
    return 'definition'
  }
  return 'general'
}
