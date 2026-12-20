import type { SkillGroupId } from './knowledgeBase'

export interface InteractiveLesson {
  id: string
  number: number
  skillGroup: SkillGroupId
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  title: { en: string; vi: string }
  objective: { en: string; vi: string }
  explanation: { en: string; vi: string }
  example: string
  task: { en: string; vi: string }
  verify: (rawCommand: string) => boolean
  feedbackOnPass: { en: string; vi: string }
}

function norm(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Phase 7: 9 Interactive Terminal Lessons built directly on Softlab's real command registry.
 * Users practice directly in the live Terminal prompt; PIP verifies execution and updates BKT mastery.
 */
export const INTERACTIVE_LESSONS: readonly InteractiveLesson[] = [
  {
    id: 'intro',
    number: 1,
    skillGroup: 'basics',
    difficulty: 'beginner',
    title: { en: 'Introduction to Softlab', vi: 'Giới thiệu Softlab' },
    objective: {
      en: 'Discover what Softlab is and who crafted this personal computing space.',
      vi: 'Khám phá môi trường Softlab và thông tin tác giả Casablanca.',
    },
    explanation: {
      en: "Softlab is an interactive 3D personal computing environment controlled from this Terminal. Run 'about' to view the environment overview.",
      vi: "Softlab là không gian điện toán 3D tương tác được điều khiển từ Terminal này. Chạy 'about' để xem tổng quan môi trường.",
    },
    example: 'about',
    task: { en: "Type 'about' directly in the Terminal and press Enter.", vi: "Gõ lệnh 'about' trực tiếp trên Terminal và nhấn Enter." },
    verify: raw => norm(raw) === 'about',
    feedbackOnPass: {
      en: 'Lesson 1 complete! You inspected the Softlab environment overview.',
      vi: 'Hoàn thành Bài 1! Bạn đã xem tổng quan môi trường Softlab.',
    },
  },
  {
    id: 'basics',
    number: 2,
    skillGroup: 'basics',
    difficulty: 'beginner',
    title: { en: 'Basic Commands', vi: 'Các lệnh cơ bản' },
    objective: {
      en: 'Learn how to inspect all available commands whenever you need a reference.',
      vi: 'Biết cách tra cứu danh sách toàn bộ lệnh bất cứ khi nào cần.',
    },
    explanation: {
      en: "The 'help' command lists every public Softlab Terminal command in your active language (en/vi).",
      vi: "Lệnh 'help' liệt kê tất cả các lệnh công khai của Softlab Terminal theo ngôn ngữ hiện tại (en/vi).",
    },
    example: 'help',
    task: { en: "Run 'help' in the Terminal.", vi: "Chạy lệnh 'help' trên Terminal." },
    verify: raw => norm(raw) === 'help',
    feedbackOnPass: {
      en: "Lesson 2 complete! You can also press Tab anytime to autocomplete commands.",
      vi: "Hoàn thành Bài 2! Bạn cũng có thể nhấn phím Tab bất cứ lúc nào để tự hoàn thành lệnh.",
    },
  },
  {
    id: 'navigation',
    number: 3,
    skillGroup: 'navigation',
    difficulty: 'beginner',
    title: { en: 'Spatial Navigation', vi: 'Điều hướng không gian' },
    objective: {
      en: 'Inspect which spatial nodes are online vs under development.',
      vi: 'Kiểm tra các node không gian nào đang trực tuyến hay đang phát triển.',
    },
    explanation: {
      en: "Use 'rooms' or 'ls' to list the rooms you can enter, and 'room status' to see every room with its status.",
      vi: "Dùng 'rooms' hoặc 'ls' để liệt kê các phòng có thể vào, và 'room status' để xem mọi phòng kèm trạng thái.",
    },
    example: 'rooms',
    task: { en: "Run either 'rooms' or 'ls' in the Terminal.", vi: "Chạy lệnh 'rooms' hoặc 'ls' trên Terminal." },
    verify: raw => {
      const c = norm(raw)
      return c === 'rooms' || c === 'ls'
    },
    feedbackOnPass: {
      en: 'Lesson 3 complete! Checking node status first prevents offline-room errors.',
      vi: 'Hoàn thành Bài 3! Kiểm tra trạng thái phòng trước giúp tránh lỗi vào nhầm phòng ngoại tuyến.',
    },
  },
  {
    id: 'rooms',
    number: 4,
    skillGroup: 'rooms',
    difficulty: 'beginner',
    title: { en: 'Room Access', vi: 'Truy cập phòng 3D' },
    objective: {
      en: 'Open the interactive Room Selector or enter 01 / lab.',
      vi: 'Mở trình chọn phòng tương tác hoặc vào phòng 01 / lab.',
    },
    explanation: {
      en: "Run 'enterroom' to browse room cards visually, or 'joinroom 01' / 'joinroom lab' to enter Room 01 directly.",
      vi: "Chạy 'enterroom' để mở thẻ chọn phòng trực quan, hoặc 'joinroom 01' / 'joinroom lab' để vào thẳng Phòng 01.",
    },
    example: 'enterroom',
    task: {
      en: "Run 'enterroom' (or 'joinroom 01' / 'joinroom lab'). You can type 'back' afterward to return to root.",
      vi: "Chạy 'enterroom' (hoặc 'joinroom 01' / 'joinroom lab'). Bạn có thể gõ 'back' để quay về prompt gốc.",
    },
    verify: raw => {
      const c = norm(raw)
      return c === 'enterroom' || c === 'join lab' || c === 'join room' || c === 'joinroom' || c === 'joinroom 01' || c === 'joinroom lab' || c === 'joinroom workspace' || c === 'cd lab' || c === 'cd workspace' || c === 'cd 01'
    },
    feedbackOnPass: {
      en: 'Lesson 4 complete! You know how to browse and enter Softlab rooms.',
      vi: 'Hoàn thành Bài 4! Bạn đã biết cách mở trình chọn và truy cập phòng Softlab.',
    },
  },
  {
    id: 'system',
    number: 5,
    skillGroup: 'system',
    difficulty: 'intermediate',
    title: { en: 'System Information', vi: 'Thông tin hệ thống' },
    objective: {
      en: 'Inspect Softlab OS metadata, runtime stack, and session identity.',
      vi: 'Xem phiên bản Softlab OS, công nghệ cốt lõi và danh tính phiên.',
    },
    explanation: {
      en: "'neofetch' summarizes Softlab OS, Three.js/React/MediaPipe stack, locale, and active nodes. 'whoami' and 'date' inspect session identity and clock.",
      vi: "'neofetch' tóm tắt Softlab OS, stack Three.js/React/MediaPipe, ngôn ngữ và node. 'whoami' và 'date' xem danh tính phiên và đồng hồ.",
    },
    example: 'neofetch',
    task: { en: "Run 'neofetch' (or 'whoami' / 'date') in the Terminal.", vi: "Chạy 'neofetch' (hoặc 'whoami' / 'date') trên Terminal." },
    verify: raw => {
      const c = norm(raw)
      return c === 'neofetch' || c === 'whoami' || c === 'date'
    },
    feedbackOnPass: {
      en: 'Lesson 5 complete! System inspection commands are now in your toolkit.',
      vi: 'Hoàn thành Bài 5! Bạn đã nắm các lệnh kiểm tra thông tin hệ thống.',
    },
  },
  {
    id: 'history',
    number: 6,
    skillGroup: 'system',
    difficulty: 'beginner',
    title: { en: 'Command History', vi: 'Lịch sử lệnh' },
    objective: {
      en: 'Review commands executed in this session and recall them quickly.',
      vi: 'Xem lại các lệnh đã chạy trong phiên và gọi lại nhanh chóng.',
    },
    explanation: {
      en: "Run 'history' to list all commands from this session. You can also press ArrowUp / ArrowDown in the prompt to cycle through past commands.",
      vi: "Chạy 'history' để xem danh sách lệnh đã chạy. Bạn cũng có thể bấm mũi tên Lên/Xuống ở ô nhập để gọi lại lệnh cũ.",
    },
    example: 'history',
    task: { en: "Run 'history' in the Terminal.", vi: "Chạy lệnh 'history' trên Terminal." },
    verify: raw => norm(raw) === 'history',
    feedbackOnPass: {
      en: 'Lesson 6 complete! Tip: ArrowUp recalls your previous command instantly.',
      vi: 'Hoàn thành Bài 6! Mẹo: bấm mũi tên Lên để gọi lại ngay lệnh trước đó.',
    },
  },
  {
    id: 'errors',
    number: 7,
    skillGroup: 'error_recovery',
    difficulty: 'intermediate',
    title: { en: 'Error Handling & Recovery', vi: 'Xử lý & sửa lỗi lệnh' },
    objective: {
      en: 'Use PIP to explain syntax or recover cleanly from command errors.',
      vi: 'Dùng PIP để giải thích cú pháp và khắc phục lỗi gõ sai lệnh.',
    },
    explanation: {
      en: "When unsure about syntax or arguments (like 'lang' or 'joinroom'), run 'pip explain <cmd>' or 'pip ask <question>' instead of guessing.",
      vi: "Khi chưa chắc cú pháp hoặc tham số (như 'lang' hay 'joinroom'), hãy dùng 'pip explain <lệnh>' hoặc 'pip ask <câu hỏi>'.",
    },
    example: 'pip explain joinroom',
    task: {
      en: "Run 'pip explain joinroom' (or explain any Softlab command).",
      vi: "Chạy 'pip explain joinroom' (hoặc giải thích bất kỳ lệnh Softlab nào).",
    },
    verify: raw => norm(raw).startsWith('pip explain '),
    feedbackOnPass: {
      en: 'Lesson 7 complete! PIP checks typos and syntax without ever running commands behind your back.',
      vi: 'Hoàn thành Bài 7! PIP kiểm tra lỗi chính tả/cú pháp và luôn chờ bạn xác nhận trước khi chạy.',
    },
  },
  {
    id: 'pip_cmds',
    number: 8,
    skillGroup: 'pip_ml',
    difficulty: 'intermediate',
    title: { en: 'PIP Companion Commands', vi: 'Các lệnh trợ lý PIP' },
    objective: {
      en: 'Inspect PIP status, run contextual inference, or provide real learning feedback.',
      vi: 'Kiểm tra trạng thái PIP, chạy suy luận ngữ cảnh hoặc gửi phản hồi học tập.',
    },
    explanation: {
      en: "PIP runs a real on-device ML stack (TF-IDF Logistic Regression intent model + LinUCB bandit + BKT). Try 'pip status', 'pip predict', or 'pip model'.",
      vi: "PIP chạy bộ ML cục bộ (TF-IDF Logistic Regression + LinUCB + BKT). Hãy thử 'pip status', 'pip predict' hoặc 'pip model'.",
    },
    example: 'pip status',
    task: {
      en: "Run 'pip status', 'pip predict', or 'pip model'.",
      vi: "Chạy 'pip status', 'pip predict' hoặc 'pip model'.",
    },
    verify: raw => {
      const c = norm(raw)
      return c === 'pip status' || c === 'pip predict' || c === 'pip model'
    },
    feedbackOnPass: {
      en: 'Lesson 8 complete! You can inspect all live ML telemetry anytime with pip debug.',
      vi: 'Hoàn thành Bài 8! Bạn có thể xem toàn bộ chỉ số ML thực tế bất cứ lúc nào bằng pip debug.',
    },
  },
  {
    id: 'advanced',
    number: 9,
    skillGroup: 'pip_ml',
    difficulty: 'advanced',
    title: { en: 'Advanced Softlab Features', vi: 'Tính năng nâng cao của Softlab' },
    objective: {
      en: 'Inspect your estimated BKT skill mastery or open the PIP Intelligence Dashboard.',
      vi: 'Xem mức độ thành thạo kỹ năng BKT hoặc mở bảng PIP Intelligence Dashboard.',
    },
    explanation: {
      en: "'pip skills' / 'pip progress' show your Bayesian Knowledge Tracing mastery across 6 skill groups; 'pip debug' opens the live developer ML dashboard.",
      vi: "'pip skills' / 'pip progress' hiển thị mức độ thành thạo BKT theo 6 nhóm kỹ năng; 'pip debug' mở bảng điều khiển ML cho developer.",
    },
    example: 'pip skills',
    task: {
      en: "Run 'pip skills', 'pip progress', or 'pip debug'.",
      vi: "Chạy 'pip skills', 'pip progress' hoặc 'pip debug'.",
    },
    verify: raw => {
      const c = norm(raw)
      return c === 'pip skills' || c === 'pip progress' || c === 'pip debug'
    },
    feedbackOnPass: {
      en: 'Lesson 9 complete! You have finished all 9 Softlab interactive Terminal lessons.',
      vi: 'Hoàn thành Bài 9! Bạn đã hoàn tất toàn bộ 9 bài học tương tác Softlab Terminal.',
    },
  },
] as const

export function findLesson(query?: string): InteractiveLesson | null {
  if (!query) return null
  const clean = query.trim().toLowerCase()
  const num = Number(clean)
  if (Number.isInteger(num) && num >= 1 && num <= INTERACTIVE_LESSONS.length) {
    return INTERACTIVE_LESSONS[num - 1]
  }
  return INTERACTIVE_LESSONS.find(l => l.id === clean) ?? null
}
