import { foldVietnamese } from '../library/textFold'
import type { HowToHit } from './howTo'

/**
 * Fast, pure rule-based router from a visitor's question (Vietnamese with/without accents,
 * everyday spelling, or English) to the 01 / lab object and optional single step that answers it.
 * Prefers precision over reach: returns null for small talk, book concepts, Terminal commands,
 * room sleep/wake (answered by replies.ts), and casual mentions.
 */

// Room sleep / wake is answered by replies.ts ('say:room_sleep' / 'say:room_wake').
const ROOM_SLEEP_WAKE =
  /\b(?:(?:cho|bat|tat|lam sao|cach|put|send|turn|wake|call|goi|danh thuc)\b.{0,28}\b(?:phong|lab|room)\b.{0,20}\b(?:ngu|di ngu|sleep|asleep|tat|day|thuc|wake|up)\b|\b(?:phong|room)\b.{0,14}\b(?:ngu|di ngu|sleep|asleep|day|thuc|wake)\b|\b(?:tat|ngu|sleep|wake|danh thuc|goi day)\b.{0,14}\b(?:ca phong|phong lab|the room|room)\b)/

// Explicit Terminal commands or entering 01 / lab from Terminal.
const TERMINAL_CMD =
  /\b(?:lenh|command|commands)\b|\b(?:clear|neofetch|whoami|history|ls|cd|pwd|sudo|rm|cat|grep|git|npm|joinroom|enterroom|join lab)\b|\b(?:help|status|rooms|about|date)\b(?:\s+(?:la gi|lam gi|dung sao|nghia la|does|command))|\b(?:what does|how to run|how do i run|how do i write)\s+(?:clear|sound|help|lang|rooms|status|date|about|whoami|history|neofetch|back|pip)\b|\b(?:lam sao|cach|how do i|how to|how can i)\s+(?:vao|vo|enter|join|go to|open)\s+(?:phong(?:\s*01)?|room(?:\s*01)?|01\s*\/?\s*lab|lab)\b/

// Asking what time it is right now (not how to use the flip clock).
const ASKING_TIME =
  /\b(?:may gio|gio may|mays gio|what time|current time|time is it|gio roi)\b/

// Pure conceptual / book-lesson questions (no room/lab/object-usage framing).
const CONCEPT_ONLY =
  /\b(?:giao thuc|protocol|thuat toan|algorithm|embedding|transformer|neural network|overfitting|backprop|gradient|token|llm|rag|fine[- ]?tun|agent|machine learning|deep learning|tcp|http|api|json|numpy|pandas|pytorch|fastapi|docker|sql|git)\b/

// General question / how-to / usage / location cues in Vietnamese (folded) and English.
const HAS_HOW_OR_WHERE =
  /\b(?:dung sao|sai sao|xai sao|su dung|cach\s+\w+|lam sao|lam the nao|the nao|nhu the nao|ra sao|sao vay|sao ta|sao nhi|sao ha|kieu gi|(?:bang )?cach nao|(?:bang|o|vo) cai nao|co gi|co nhung gi|gom gi|bao nhieu|huong dan|chi tui|chi minh|chi voi|giup tui|cong dung|tac dung|chuc nang|de lam gi|lam gi|dung de|dung dc|xai dc|sai dc|bam dc|mo dc|thao dc|xoay dc|dc ko|dc k|duoc ko|duoc k|duoc khong|co can|co dung|co bam|co mo|co thao|co xoay|co choi|co tac dung|o dau|vo dau|vao dau|cho nao|nam dau|nam o dau|tai dau|xem dau|coi dau|coi o dau|xem o dau|bam sao|mo sao|chinh sao|bat sao|tat sao|xoay sao|thao sao|keo sao|choi sao|go sao|cam sao|them sao|xoa sao|sua sao|lat sao|nghe sao|doc sao|tai sao\s+(?:khong|ko|k)|how do i|how to|how can i|how does|how do you|where is|wheres|where s|where are|where do i|where can i|where to|what is .* for|what are .* for|what does .* do|what can i do with|can i use|can i click|can i open|can i take apart|can i spin|can i turn|can i play|can i add|can i edit|can i delete|which books?|guide|tutorial)\b|\bsao\??$/

// "X là gì" / "what is X" — allowed only for room-specific things, never bare tech terms.
const HAS_WHAT_IS =
  /\b(?:la gi|la cai gi|la ai|nghia la gi|what is|whats|what s|who is|whos|who s|who made|who built|ai (?:da |la nguoi )?(?:lam|tao|viet)(?: ra)?)\b/

// Strong room/action intent words that count even in terse questions ("xem cv", "tải cv", "đổi switch").
const HAS_ACTION_ASK =
  /\b(?:muon|can|tim|xem|coi|tai|download|find|get|see|check|open|mo|bat|tat|chinh|them|add|xoa|sua|doi|switch|luyen|tap|practise|practice|play|choi|doc|read|ghi|add a|start|bat dau|thao|tach|take apart|spin|xoay|keo|water|tuoi|strum|gay|leave|exit|thoat|ra khoi|quay ve|ve terminal|lien he|contact|gui mail|email)\b/

// Casual non-question markers (complaints, tastes, chatter about self) unless paired with an explicit room ask.
const SMALL_TALK_TASTE =
  /\b(?:ban thich|thich .* gi|do you like|what .* do you like|favorite|favourite|met qua|buon ngu|uong .* hoai|troi oi|hom nay ban|cam on|thank|hello|xin chao|tam biet|bye|xin loi|sorry|thoi tiet|weather)\b/

const ROOM_CONTEXT =
  /\b(?:trong lab|trong phong|o day|tren ban|tren ke|tren tuong|in the lab|in the room|here|on the desk|on the shelf|on the bench|mac studio|casablanca|softlab)\b/

// Hidden archive is a secret PIP never reveals.
const HIDDEN_ARCHIVE = /\b(?:hidden archive|unlisted volume|tap luu tru an|kho ghi chu an|sach an|secret book)\b/

function clean(raw: string): string {
  return foldVietnamese(raw)
    .replace(/[’'`]/g, "'")
    .replace(/[^a-z0-9\s?/+.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function isQuestionish(q: string): boolean {
  return HAS_HOW_OR_WHERE.test(q) || HAS_WHAT_IS.test(q)
}

function isActionOrQuestion(q: string): boolean {
  if (isQuestionish(q)) return true
  if (q.includes('?') && HAS_ACTION_ASK.test(q)) return true
  // Short imperative/goal phrases like "muon luyen go", "xem cv o dau", "tim github chu web"
  return /\b(?:muon|can tim|cho tui xem|cho minh xem|xem|tim|tai)\b/.test(q)
}

export function findHowTo(question: string): HowToHit | null {
  const q = clean(question)
  if (!q || q.length < 3) return null
  if (HIDDEN_ARCHIVE.test(q)) return null
  if (ROOM_SLEEP_WAKE.test(q)) return null
  if (TERMINAL_CMD.test(q)) return null
  if (ASKING_TIME.test(q)) return null

  // Conceptual book/protocol questions ("embedding là gì", "giao thức USB là gì") belong to the books, not room how-to.
  if (CONCEPT_ONLY.test(q) && !/\b(?:ke sach|bookshelf|bookcase|mo sach|doc sach|mac studio|casablanca)\b/.test(q)) {
    return null
  }

  // Taste/chatter ("bạn thích nhạc gì", "tui mệt quá, uống cà phê hoài") is never a how-to.
  if (SMALL_TALK_TASTE.test(q) && !HAS_HOW_OR_WHERE.test(q)) return null

  // --- 1. Mac Studio & casablanca.'s profile (highest priority) ---
  const mentionsOwner = /\b(?:casablanca|chu web|tac gia|nguoi lam web|nguoi tao web|site owner|owner|creator|maker|who (?:made|built) (?:this|softlab)|ai (?:da |la nguoi )?(?:lam|tao|viet)(?: ra)? (?:cai )?(?:web|trang|site|softlab))\b/.test(q)
  const mentionsMacStudio = /\b(?:mac\s*studio|compute[ _-]?node)\b/.test(q)
  const mentionsProfile = /\b(?:profile|ho so|gioi thieu ban than|portfolio|bio|thong tin lien he|lien he|contact)\b/.test(q)
  const mentionsCv = /\b(?:cv|resume|so yeu ly lich|the sd|sd card|khe the)\b/.test(q)
  const mentionsGithub = /\b(?:github|git hub|ma nguon|repos?)\b/.test(q)
  const mentionsLinkedin = /\b(?:linkedin|linked in)\b/.test(q)
  const mentionsEmail = /\b(?:email|gmail|gui mail|gui thu|soan mail|soan thu|viet mail|dia chi mail|mail cho)\b/.test(q)

  if (mentionsMacStudio) {
    if (!isActionOrQuestion(q)) return null
    if (mentionsCv) return { object: 'compute_node', step: 0 }
    if (mentionsGithub || /\bhdmi\b/.test(q)) return { object: 'compute_node', step: 1 }
    if (mentionsLinkedin || /\b(?:day mang|ethernet|cap mang)\b/.test(q)) return { object: 'compute_node', step: 2 }
    if (mentionsEmail || /\busb\b/.test(q)) return { object: 'compute_node', step: 3 }
    if (/\b(?:day nguon|power cord|nut nguon|nut bat may|power button|bat man hinh|screen)\b/.test(q)) {
      return { object: 'compute_node', step: 4 }
    }
    return { object: 'compute_node', step: null }
  }

  if (mentionsOwner || mentionsProfile || mentionsCv || mentionsGithub || mentionsLinkedin || mentionsEmail) {
    // Reject bare "github là gì" or "cv là gì" (computer vision / concept) unless tied to owner/profile/downloading/where.
    const cvAsResume = /\b(?:the sd|sd card|resume|tai cv|xem cv|coi cv|lay cv|doc cv|tim cv|cv o dau|cv dau|cv cua|download cv|where.*cv|find.*cv)\b/.test(q)
    const bareTechWhatIs = /\b(?:la gi|nghia la|what is|what's)\b/.test(q) && !mentionsOwner && !mentionsProfile && !cvAsResume
    if (!bareTechWhatIs) {
      if (cvAsResume || (mentionsCv && (mentionsOwner || mentionsProfile || /\b(?:o dau|dau|where|tai|download|xem|lay|coi)\b/.test(q)))) {
        return { object: 'compute_node', step: 0 }
      }
      if (mentionsGithub && (mentionsOwner || mentionsProfile || /\b(?:o dau|dau|where|link|xem|mo|coi|tim|find|see|open)\b/.test(q))) {
        return { object: 'compute_node', step: 1 }
      }
      if (mentionsLinkedin && (mentionsOwner || mentionsProfile || /\b(?:o dau|dau|where|link|xem|mo|coi|tim|find|see|open)\b/.test(q))) {
        return { object: 'compute_node', step: 2 }
      }
      if (mentionsEmail && (mentionsOwner || mentionsProfile || /\b(?:o dau|dau|where|cach|how|gui|send|lien he|contact|cho|to)\b/.test(q))) {
        return { object: 'compute_node', step: 3 }
      }
      if (mentionsOwner && (isQuestionish(q) || mentionsProfile || /\b(?:xem|coi|tim|lien he|contact|info|thong tin)\b/.test(q))) {
        return { object: 'compute_node', step: null }
      }
      if (mentionsProfile && (/\b(?:o dau|dau|where|xem|coi|tim|find|see|how|sao|mo|open)\b/.test(q) || ROOM_CONTEXT.test(q))) {
        return { object: 'compute_node', step: null }
      }
    }
  }

  // --- 2. Keyboard / ten-finger typing ---
  const mentionsTyping = /\b(?:luyen go|tap go|hoc go|go 10 ngon|go muoi ngon|danh may|10 ngon|muoi ngon|touch[- ]?typ|typing|(?:tat|turn off|disable|switch off)\b.*\b(?:unikey|vietkey|evkey|bo go)|(?:unikey|vietkey|evkey)\b.*\b(?:tat|off)|(?:learn|practi[cs]e|how) to type|go tieng (?:viet|anh)|key switch(?:es)?|tieng (?:phim|switch)|switch(?:es)? phim|doi switch(?:es)?|chinh switch(?:es)?)\b/.test(q)
  const mentionsKeyboard = /\b(?:ban phim|keyboard)\b/.test(q)
  if ((mentionsTyping || mentionsKeyboard) && isActionOrQuestion(q)) {
    if (/\b(?:ngon tro|dat tay|f va j|f and j|index fingers?|go noi|bumps?)\b/.test(q)) return { object: 'keyboard', step: 0 }
    if (/\b(?:mau do|bao do|sang len|wrong keys?|flashes red|red key|go sai|bam nham)\b/.test(q)) return { object: 'keyboard', step: 1 }
    if (/\b(?:chon bai|doi bai|danh sach bai|bao nhieu bai|may bai|nhung bai|(?:choose|pick|change|which|list of|how many)\b.*\blessons?)\b/.test(q)) return { object: 'keyboard', step: 2 }
    if (/\b(?:switch(?:es)?|tieng phim|am thanh phim|key sound|clicky|tactile|linear)\b/.test(q)) return { object: 'keyboard', step: 3 }
    if (/\b(?:bai tiep|next lesson|xong bai|go lai|start over|bam enter|press enter)\b/.test(q)) return { object: 'keyboard', step: 4 }
    if (/\b(?:thoat|dong|esc|escape|close|leave)\b/.test(q)) return { object: 'keyboard', step: 5 }
    return { object: 'keyboard', step: null }
  }

  // --- 3. Turntable & Speakers (music) ---
  const mentionsTurntable = /\b(?:mam dia|dia than|may hat dia|turntable|record player|vinyl|playlist|spotify|toshiki)\b/.test(q)
  const mentionsSpeakers = /\b(?:loa ban|cap loa|cai loa|loa|speakers?)\b/.test(q)
  const mentionsVolume = /\b(?:am luong|nhac to nho|to nho|chinh to|chinh nho|van to|van nho|volume|louder|quieter|turn up|turn down)\b/.test(q)
  const mentionsMusicUse = /\b(?:(?:them|bo) nhac|add\b.*\bmusic|add\b.*\bsongs?|add\b.*\btracks?|own music|my music|file mp3|mp3|nghe nhac|bat nhac|phat nhac|mo nhac|play music|listen to music|doi bai|chuyen bai|xoa bai|sua ten bai)\b/.test(q)

  if (mentionsSpeakers && isActionOrQuestion(q)) {
    if (mentionsVolume) return { object: 'speakers', step: 0 }
    if (/\b(?:xoay|spin|turn|rotate)\b/.test(q)) return { object: 'speakers', step: 2 }
    return { object: 'speakers', step: null }
  }
  if (mentionsVolume && !mentionsTurntable && isActionOrQuestion(q) && !/\b(?:pip|robot)\b/.test(q)) {
    return { object: 'speakers', step: 0 }
  }
  if ((mentionsTurntable || mentionsMusicUse) && isActionOrQuestion(q)) {
    if (/\b(?:(?:them|bo) nhac|add\b.*\bmusic|add\b.*\bsongs?|add\b.*\btracks?|own music|my music|mp3|tu may|local|upload|bo nhac)\b/.test(q)) {
      return { object: 'turntable', step: 0 }
    }
    if (/\b(?:phat tat ca|play all|xen ke|alternate|interleave)\b/.test(q)) return { object: 'turntable', step: 2 }
    if (/\b(?:sua ten|doi ten|edit|rename|xoa bai|remove|delete|thung rac|cay but)\b/.test(q)) return { object: 'turntable', step: 3 }
    if (/\b(?:spotify|toshiki|tai nghe|headphone)\b/.test(q)) return { object: 'turntable', step: 4 }
    if (mentionsVolume) return { object: 'turntable', step: 5 }
    if (/\b(?:phat|tam dung|chuyen bai|bai sau|bai truoc|play|pause|skip|next|previous)\b/.test(q) && mentionsTurntable) {
      return { object: 'turntable', step: 1 }
    }
    return { object: 'turntable', step: null }
  }

  // --- 4. Bookshelf (never bare "python là gì" / "computer vision là gì") ---
  const mentionsShelf = /\b(?:ke sach|tu sach|bookshelf|bookcase|ghi cong mo hinh|3d model credits?|model credits?)\b/.test(q)
  const mentionsBooksInRoom = /\b(?:doc sach|mo sach|chon sach|lat trang|chuyen trang|muc luc|cat sach|open a? ?book|read a? ?book|pick a? ?book|turn pages?|put the book back|table of contents|ba cuon sach|three books|sach tren ke|books? (?:are )?on the shelf|sach (?:ai20k|python|cv|computer vision)|(?:ai20k|python|computer vision) book)\b/.test(q)
// "Đọc file trong python" is a question for the book itself: only opening the book, or where it is, belongs here.
  const whereToReadBook = /\b(?:doc|mo|read|open)\s+(?:cuon\s+|sach\s+|quyen\s+|the\s+)*(?:ai20k|python|computer vision)\b|\b(?:ai20k|python|computer vision)\b.{0,24}\b(?:book|o dau|where|cho nao)\b|\b(?:sach|book|where)\b.{0,24}\b(?:ai20k|python|computer vision)\b/.test(q)
    && !/\b(?:la gi|what is|file|csv|code|loi|error)\b/.test(q)

  if ((mentionsShelf || mentionsBooksInRoom || whereToReadBook) && isActionOrQuestion(q)) {
    if (/\b(?:ghi cong|credits?|nguon mo hinh|3d models?)\b/.test(q)) return { object: 'bookshelf', step: 4 }
    if (/\b(?:cat sach|put\b.*\bback|close\b.*\bbooks?|dong sach)\b/.test(q)) return { object: 'bookshelf', step: 3 }
    if (/\b(?:muc luc|contents|doc tiep|continue|bookmark|nhay bai)\b/.test(q)) return { object: 'bookshelf', step: 2 }
    if (/\b(?:lat trang|chuyen trang|turn\b.*\bpages?|next page|flip|swipe)\b/.test(q)) return { object: 'bookshelf', step: 1 }
    if (/\b(?:mo sach|chon sach|open\b.*\bbooks?|pick\b.*\bbooks?|ai20k|python|computer vision)\b/.test(q)) return { object: 'bookshelf', step: 0 }
    return { object: 'bookshelf', step: null }
  }

  // --- 5. Flip Clock & Pomodoro (distinct from multimeter "đồng hồ vạn năng") ---
  const mentionsMultimeter = /\b(?:dong ho van nang|van nang|dong ho do|multimeter)\b/.test(q)
  if (mentionsMultimeter && (HAS_HOW_OR_WHERE.test(q) || (HAS_WHAT_IS.test(q) && ROOM_CONTEXT.test(q)))) {
    return { object: 'multimeter', step: null }
  }
  const mentionsClock = /\b(?:dong ho ban|dong ho lat|dong ho|flip clock|clock|pomodoro|dem (?:gio|nguoc)|countdown|hen gio|timer)\b/.test(q)
  if (mentionsClock && !mentionsMultimeter && isActionOrQuestion(q)) {
    // Reject pure concept "pomodoro là gì" without room/clock/timer action.
    if (/\bpomodoro\b/.test(q) && /\b(?:la gi|what is)\b/.test(q) && !/\b(?:dong ho|clock|o dau|where|dung sao|bat|start)\b/.test(q)) {
      return null
    }
    if (/\b(?:15|25|50|bao nhieu phut|may phut|chon phut|nghi 5 phut|break|duration|how long|minutes?)\b/.test(q)) {
      return { object: 'clock', step: 0 }
    }
    if (/\b(?:bat dau|tam dung|dat lai|start|pause|reset|dung gio)\b/.test(q)) return { object: 'clock', step: 1 }
    if (/\b(?:tach roi|thao|rap lai|take apart|explode|linh kien|ben trong|inside)\b/.test(q)) return { object: 'clock', step: 4 }
    if (/\b(?:xoay|spin|turn|rotate)\b/.test(q)) return { object: 'clock', step: 3 }
    return { object: 'clock', step: null }
  }

  // --- 6. Notebooks & Tasks ---
  const mentionsBenchNotebook = /\b(?:so luu but|luu but|ky so|ky ten (?:vao|vo) so|so ghi chep lab|so lab|so ban lab|guest ?book|sign the book|lab notebook|bench notebook)\b/.test(q)
  const mentionsNotebook = /\b(?:so tay|so hoc|ghi chu hoc|hom nay hoc duoc gi|trang hom nay|study notes?|today'?s page|what i learned|bang viec|ghi viec|viec can lam|danh sach viec|notebook(?! jupyter)|task list|tasks?|to-?do|don viec|them viec|xoa viec|viec da (?:lam )?xong|clear finished)\b/.test(q)
  if (mentionsBenchNotebook && isActionOrQuestion(q)) {
    if (/\b(?:chua (?:thay|hien)|show up|hien len|chui|moc mia|doi no|bi dong|tu dong|dong so|cam|chan|block\w*|ban(?:ned)?|rude|swear|shut)\b/.test(q)) return { object: 'bench-notebook', step: 1 }
    if (/\b(?:doc|lat|coi|xem|ai da|read|others|turn|who)\b/.test(q)) return { object: 'bench-notebook', step: 2 }
    if (/\b(?:ky|viet|ghi(?! chep)|gui|sign|write|send)\b/.test(q)) return { object: 'bench-notebook', step: 0 }
    return { object: 'bench-notebook', step: null }
  }
  if (mentionsNotebook && isActionOrQuestion(q)) {
    if (/\b(?:them viec|add\b.*\btasks?|ghi viec|tao viec|new task)\b/.test(q)) return { object: 'notebook', step: 0 }
    if (/\b(?:tick|danh dau|hoan thanh|check off|mark\b.*\bdone)\b/.test(q)) return { object: 'notebook', step: 1 }
    if (/\b(?:don viec|xoa viec|clear finished|remove|delete)\b/.test(q)) return { object: 'notebook', step: 2 }
    if (/\b(?:hoc duoc gi|trang hom nay|ghi chu hoc|study notes?|today'?s page|learned|lat|turn|previous|hom truoc)\b/.test(q)) return { object: 'notebook', step: 3 }
    if (/\b(?:luu|save|saved|mat|lost)\b/.test(q)) return { object: 'notebook', step: 4 }
    return { object: 'notebook', step: null }
  }

  // --- 7. MacBook & PIP Dock ---
  const mentionsPipDock = /\b(?:dock sac|dock pip|charging dock|pip dock|tram sac|tram nghi|sac pin pip|pip sac)\b/.test(q)
  if (mentionsPipDock && isActionOrQuestion(q)) {
    if (/\b(?:pin|battery|10%|sac day)\b/.test(q)) return { object: 'pip-dock', step: 2 }
    if (/\b(?:goi|call|tha|patrol|di dao|ve dock)\b/.test(q)) return { object: 'pip-dock', step: 0 }
    return { object: 'pip-dock', step: null }
  }
  const mentionsMacbook = /\b(?:macbook|mac book|laptop)\b/.test(q)
  const mentionsPipAppFeature = /\b(?:oan tu ti|keo bua bao|rock[- ]?paper[- ]?scissors|rps|choi pip bao|pip bao choi|pip says|simon says|hoc chung 25|study together|nhat ky cua pip|pip'?s diary|bao pip dien tro|have pip do a move|chat voi pip|nhan tin (?:cho|voi) pip|noi chuyen voi pip)\b/.test(q)
  if ((mentionsMacbook || mentionsPipAppFeature) && isActionOrQuestion(q)) {
    if (/\b(?:oan tu ti|keo bua bao|rock[- ]?paper[- ]?scissors|rps|choi pip bao|pip bao choi|pip says|simon says)\b/.test(q)) return { object: 'macbook', step: 1 }
    if (/\b(?:hoc chung|study together|mo sach|open a book)\b/.test(q)) return { object: 'macbook', step: 2 }
    if (/\b(?:nhat ky|diary|cam xuc|mood|feel|dien tro|do a move)\b/.test(q)) return { object: 'macbook', step: 3 }
    if (/\b(?:cai dat|settings|tat tieng pip|mute pip|tu di dao|stroll|di ngu|sleep|tron|hide)\b/.test(q)) return { object: 'macbook', step: 4 }
    if (/\b(?:nhan tin|chat|hoi|message|ask)\b/.test(q) && !mentionsMacbook) return { object: 'macbook', step: 0 }
    return { object: 'macbook', step: null }
  }

  // --- 8. Lights & Window Blind ---
  const mentionsBlind = /\b(?:rem cua|rem|window blind|blinds?)\b/.test(q)
  if (mentionsBlind && isActionOrQuestion(q)) {
    return { object: 'window-blind', step: /\b(?:keo|nac|stop|50%|95%|cycle|dong|mo)\b/.test(q) ? 0 : null }
  }
  const mentionsLightBar = /\b(?:den thanh|light ?bar)\b/.test(q)
  if (mentionsLightBar && isActionOrQuestion(q)) {
    if (/\b(?:do sang|sang toi|brightness|dim|slider|chinh sang)\b/.test(q)) return { object: 'lighting_bar', step: 1 }
    if (/\b(?:bat|tat|cong tac|switch|turn on|turn off|toggle)\b/.test(q)) return { object: 'lighting_bar', step: 0 }
    return { object: 'lighting_bar', step: null }
  }
  const mentionsBenchLamp = /\b(?:den ban lab|den lab|bench lamp)\b/.test(q)
  if (mentionsBenchLamp && isActionOrQuestion(q)) {
    if (/\b(?:do sang|sang toi|brightness|dim|slider|chinh sang)\b/.test(q)) return { object: 'bench-lamp', step: 1 }
    if (/\b(?:bat|tat|cong tac|switch|turn on|turn off|toggle)\b/.test(q)) return { object: 'bench-lamp', step: 0 }
    return { object: 'bench-lamp', step: null }
  }
  const mentionsDeskLamp = /\b(?:den ban|desk lamp|anh sang|chinh den|den chinh|cai den|cay den|bat den|tat den|bang den|lights?|lamps?)\b/.test(q)
  if (mentionsDeskLamp && isActionOrQuestion(q) && !/\b(?:den pha|den hau|headlight|taillight|tx\/rx|den do|giao thong|traffic|nhan dien|detect|led)\b/.test(q)) {
    if (/\b(?:do sang|sang toi|brightness|dim|slider|chinh sang)\b/.test(q)) return { object: 'lighting_lamp', step: 1 }
    if (/\b(?:bat|tat|cong tac|switch|turn on|turn off|toggle)\b/.test(q) && /\b(?:den|lamp|light)\b/.test(q)) {
      return { object: 'lighting_lamp', step: 0 }
    }
    return { object: 'lighting_lamp', step: null }
  }

  // --- 9. Inspectable & Interactive 3D Props ---
  if (/\b(?:porsche|911|mo hinh xe|xe hoi|xe tren ke|scale model|model car)\b/.test(q) && isActionOrQuestion(q)) {
    if (/\b(?:rap lai|ghep lai|put together|reassemble)\b/.test(q)) return { object: 'porsche-911', step: 2 }
    if (/\b(?:tach roi|thao|bung|take apart|explode|linh kien|bo phan|pieces)\b/.test(q)) return { object: 'porsche-911', step: 1 }
    if (/\b(?:xoay|spin|turn|rotate)\b/.test(q)) return { object: 'porsche-911', step: 0 }
    return { object: 'porsche-911', step: null }
  }

  // The visitor's own robot, before the arm that builds it ("robot" alone may well be PIP).
  if (/\b(?:che(?: lai)? (?:mot )?(?:con )?robot|lap (?:mot )?(?:con )?robot|robot cua (?:toi|minh|tui|ban)|ngan (?:keo )?(?:dung )?(?:robot|dau robot|than robot|banh xe|tay robot)|build (?:a |my )?(?:own )?robot|my (?:own )?robot|your robot|robot parts)\b/.test(q) && isActionOrQuestion(q)) {
    if (/\b(?:che lai|con khac|rebuild|another)\b/.test(q)) return { object: 'my-robot', step: 3 }
    if (/\b(?:dat ten|ten|name)\b/.test(q)) return { object: 'my-robot', step: 2 }
    if (/\b(?:ngan|ngan keo|drawers?|parts)\b/.test(q)) return { object: 'my-robot', step: 0 }
    return { object: 'my-robot', step: null }
  }

  if (/\b(?:tay may|tay robot|canh tay robot|robot(?:ic)? arm)\b/.test(q) && isActionOrQuestion(q)) {
    if (/\b(?:rap lai|ghep lai|put together|reassemble)\b/.test(q)) return { object: 'robot-arm', step: 2 }
    if (/\b(?:tach roi|thao|bung|take apart|explode|khop|servo|pieces)\b/.test(q)) return { object: 'robot-arm', step: 1 }
    if (/\b(?:xoay|spin|turn|rotate)\b/.test(q)) return { object: 'robot-arm', step: 0 }
    return { object: 'robot-arm', step: null }
  }

  if (/\b(?:pcb|breadboard|bo mach|mach thu|ban mach|ban lap mach|circuit bench|mach nao|noi mach nao)\b/.test(q) && (HAS_HOW_OR_WHERE.test(q) || (HAS_WHAT_IS.test(q) && ROOM_CONTEXT.test(q)))) {
    if (/\b(?:que do|do ap|thong mach|probes?|measure|continuity|volts?)\b/.test(q)) return { object: 'pcb-bench', step: 2 }
    if (/\b(?:goi y|hints?|mo khoa|unlock)\b/.test(q)) return { object: 'pcb-bench', step: 3 }
    if (/\b(?:bat nguon|nhat ky|power on|bench log|log|burn\w*|swap|thay)\b/.test(q)) return { object: 'pcb-bench', step: 1 }
    if (/\b(?:cam day|noi day|linh kien|tat nguon|power off|wire|place|plug)\b/.test(q)) return { object: 'pcb-bench', step: 0 }
    return { object: 'pcb-bench', step: null }
  }

  if (/\b(?:bang kinh|bang trang|bang tren tuong|bang nghien cuu|whiteboard|glass board|research board)\b/.test(q) && isActionOrQuestion(q)) {
    return { object: 'whiteboard', step: null }
  }

  if (/\b(?:guitar|ghi ta|cay dan|dan dien|gay dan|strum)\b/.test(q) && isActionOrQuestion(q)) {
    if (/\b(?:am luong|to nho|volume|nho qua|quiet|loud)\b/.test(q)) return { object: 'electric-guitar', step: 1 }
    if (/\b(?:gay|choi|hop am|strum|play|chord)\b/.test(q)) return { object: 'electric-guitar', step: 0 }
    return { object: 'electric-guitar', step: null }
  }

  if (/\b(?:ca phe|caphe|cafe|ly ca phe|coc ca phe|coffee|mug)\b/.test(q) && isActionOrQuestion(q)) {
    if (/\b(?:do|nga|gat|dung lai|knock|spill|stand\b.*\bup)\b/.test(q)) return { object: 'coffee', step: 1 }
    return { object: 'coffee', step: null }
  }

  if (/\b(?:luoi ho|chau cay|cay canh|cay dung|snake plant|floor plant|tuoi cay|water\b.*\bplant)\b/.test(q) && isActionOrQuestion(q)) {
    if (/\b(?:tuoi|water)\b/.test(q)) return { object: 'snake-plant', step: 0 }
    return { object: 'snake-plant', step: null }
  }

  if (/\b(?:ngan keo|hoc ban|desk drawer|drawer)\b/.test(q) && isActionOrQuestion(q)) {
    return { object: 'desk-drawer', step: null }
  }

  if (/\b(?:ghe xoay|cai ghe|ghe van phong|office chair|swivel chair|chair)\b/.test(q) && isActionOrQuestion(q)) {
    return { object: 'office-chair', step: null }
  }

  const mentionsDoor = /\b(?:cua phong|cua lab|cua 01|canh cua|lab door|the door|ra khoi phong|ra khoi lab|thoat phong|roi phong|(?:ve|ra)(?: ngoai)? terminal|ra ngoai terminal|leave the lab|exit the lab|back to terminal)\b/.test(q)
  if (mentionsDoor && isActionOrQuestion(q)) {
    return { object: 'lab-door', step: /\b(?:quay lai|come back|join lab)\b/.test(q) ? 1 : null }
  }

  // --- 10. Unfinished stations (require how-to/where or explicit room context) ---
  if (/\b(?:man hinh chinh|man hinh bu|man hinh lon|main display|main computer|main monitor|big screen|big display)\b/.test(q) && isActionOrQuestion(q)) {
    if (/\b(?:bat sang|bat man hinh|mac studio|light\b.*\bup|turn on)\b/.test(q)) return { object: 'main_computer', step: 0 }
    return { object: 'main_computer', step: null }
  }

  if (/\b(?:tram han|mo han|soldering station|soldering iron|han linh kien)\b/.test(q) && (HAS_HOW_OR_WHERE.test(q) || (HAS_WHAT_IS.test(q) && ROOM_CONTEXT.test(q)))) {
    if (/\b(?:nong|nguoi|bat|tat|heat|cool|switch)\b/.test(q)) return { object: 'soldering-station', step: 0 }
    return { object: 'soldering-station', step: null }
  }

  if (/\b(?:may hien song|oscilloscope|scope)\b/.test(q) && (HAS_HOW_OR_WHERE.test(q) || (HAS_WHAT_IS.test(q) && ROOM_CONTEXT.test(q)))) {
    return { object: 'oscilloscope', step: null }
  }

  if (/\b(?:bang dung cu|tuong dung cu|pegboard|tool wall)\b/.test(q) && (HAS_HOW_OR_WHERE.test(q) || HAS_WHAT_IS.test(q))) {
    return { object: 'pegboard', step: null }
  }

  return null
}
