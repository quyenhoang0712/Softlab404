import type { Lang } from '../../../shared/i18n'
import { PIP_3D_EMOTION_IDS } from '../../../pip/autonomy/emotionEngine'
import { BUDDY_MOVE_IDS } from '../../../pip/body/buddyMoves'
import { LESSONS as TYPING_LESSONS } from '../../../typing/lessons'

/** What the glass board says, each text in both languages side by side. */
export type Words = Readonly<Record<Lang, string>>

export interface Sticker {
  title: Words
  /** The smaller line under the title. */
  note?: Words
}

export interface Stop {
  title: Words
  note?: Words
  /** PIP stands at the stop reached now; the road after it is still to walk. */
  here?: true
}

export interface Figure {
  count: number
  what: Words
}

export type BadgeIcon = 'hand' | 'room' | 'pip' | 'heart' | 'books' | 'computer' | 'keys' | 'question' | 'notes' | 'phone'

export interface Milestone {
  icon: BadgeIcon
  what: Words
  /** The day it was reached; without one it is still locked. */
  when?: Words
}

export interface Project {
  name: Words
  /** What it is made of. The bar counts the ones that are done. */
  parts: readonly { what: Words; done: boolean }[]
  /** Names every part with a box to tick, or only the ones still to do. */
  list: 'all' | 'left'
}

const same = (text: string): Words => ({ vi: text, en: text })
const day = (vi: string, en: string): Words => ({ vi, en })

export const TEXT = {
  road: { vi: 'Lộ trình', en: 'The road' },
  goal: { vi: 'Mục tiêu lớn', en: 'The big goal' },
  here: { vi: 'đang ở đây!', en: 'I am here!' },
  journey: { vi: 'Hành trình', en: 'The journey' },
  softlab: { vi: 'Trong SoftLab', en: 'Inside SoftLab' },
  next: { vi: 'mở khoá tiếp theo', en: 'to unlock next' },
  doing: { vi: 'Đang làm', en: 'In progress' },
  left: { vi: 'còn:', en: 'left:' },
  cheer: { vi: 'Cố lên!', en: 'Keep going!' },
} satisfies Record<string, Words>

export const GOAL = same('AI Engineer')

/** The way to the goal, which stands at its end. */
export const ROAD: readonly Stop[] = [
  { title: same('Frontend intern'), note: day('04–06/2025', 'Apr–Jun 2025') },
  { title: { vi: 'Làm data, 3D annotation', en: 'Data work, 3D annotation' } },
  { title: same('SoftLab + PIP'), here: true },
]

const built = typeof __SOFTLAB_FIGURES__ === 'object' ? __SOFTLAB_FIGURES__ : undefined

/** All counted: in git and the books' files when the site is built (scripts/softlab-figures.mjs), or from the code itself. */
export const FIGURES: readonly Figure[] = [
  { count: built?.days ?? 0, what: { vi: 'ngày làm SoftLab', en: 'days of SoftLab' } },
  { count: built?.commits ?? 0, what: { vi: 'commit', en: 'commits' } },
  { count: built ? built.bookLessons + TYPING_LESSONS.length : 0, what: { vi: 'bài học', en: 'lessons' } },
  { count: PIP_3D_EMOTION_IDS.length, what: { vi: 'cảm xúc của PIP', en: 'feelings in PIP' } },
  { count: BUDDY_MOVE_IDS.length, what: { vi: 'động tác của PIP', en: 'moves PIP knows' } },
].filter(figure => figure.count > 0)

/** Left of the board: the way here, oldest first. */
export const JOURNEY: readonly Sticker[] = [
  { title: same('Greenwich Computing'), note: same('2021–2027') },
  { title: same('APTIS B2') },
  { title: { vi: 'Frontend intern Patecan', en: 'Frontend intern at Patecan' }, note: day('04–06/2025', 'Apr–Jun 2025') },
  { title: same('138 Love Yourself'), note: same('2026') },
  { title: same('Online Tutoring Center'), note: same('2026') },
  { title: same('TN Ideal'), note: same('2026') },
  { title: { vi: 'Làm data, 3D annotation', en: 'Data work, 3D annotation' }, note: { vi: 'hiện tại', en: 'now' } },
]

/** Right of the board: what SoftLab is made of. */
export const SOFTLAB: readonly Sticker[] = [
  { title: { vi: 'Camera nhận diện tay', en: 'Hand tracking camera' } },
  { title: { vi: 'Phòng 3D Three.js', en: '3D room in Three.js' } },
  { title: { vi: 'PIP tự hiểu câu hỏi', en: 'PIP works out your questions' } },
  { title: { vi: 'Mạng cảm xúc của PIP', en: 'PIP’s emotion network' } },
  { title: { vi: 'Kệ sách AI20K + Python', en: 'AI20K + Python bookshelf' } },
  { title: { vi: 'Luyện gõ 10 ngón', en: 'Ten-finger typing practice' } },
  { title: { vi: 'Back end Vercel + Supabase', en: 'Back end on Vercel + Supabase' } },
]

/** The badges: those won, oldest first, then those still locked. */
export const MILESTONES: readonly Milestone[] = [
  { icon: 'hand', when: day('29/11', '29 Nov'), what: { vi: 'Camera nhận diện tay', en: 'Hand tracking camera' } },
  { icon: 'room', when: day('03/12', '3 Dec'), what: { vi: 'Phòng 3D', en: 'The 3D room' } },
  { icon: 'pip', when: day('07/12', '7 Dec'), what: { vi: 'PIP ra đời', en: 'PIP is born' } },
  { icon: 'heart', when: day('29/12', '29 Dec'), what: { vi: 'PIP có cảm xúc', en: 'PIP has feelings' } },
  { icon: 'books', when: day('30/12', '30 Dec'), what: { vi: 'Kệ sách', en: 'The bookshelf' } },
  { icon: 'computer', when: day('01/01', '1 Jan'), what: same('Mac Studio') },
  { icon: 'keys', when: day('01/01', '1 Jan'), what: { vi: 'Luyện gõ', en: 'Typing practice' } },
  { icon: 'question', when: day('02/01', '2 Jan'), what: { vi: 'PIP học từ câu hỏi thật', en: 'PIP learns from real questions' } },
  { icon: 'notes', when: day('02/01', '2 Jan'), what: { vi: 'PIP trả lời từ ghi chú lab', en: 'PIP answers from lab notes' } },
  { icon: 'phone', what: { vi: 'Camera bắt cầm điện thoại khi đang học', en: 'Camera spots a phone in hand while studying' } },
]

const done = (vi: string, en: string) => ({ what: { vi, en }, done: true })
const left = (vi: string, en: string) => ({ what: { vi, en }, done: false })

/** Set `left` to `done` as each part is finished: the bar follows. */
export const PROJECTS: readonly Project[] = [
  {
    name: { vi: 'Tiếng cho PIP', en: 'A voice for PIP' },
    list: 'all',
    parts: [
      done('nói', 'talking'),
      done('bước chân', 'footsteps'),
      done('nhảy, đáp đất', 'jumps, landings'),
      done('18 động tác', '18 moves'),
      done('ngã, gạt đồ', 'falls and knocks'),
      done('bị chọc', 'pokes'),
      done('ngáp, thức dậy', 'yawning, waking'),
      done('giọng theo cảm xúc', 'tone by feeling'),
      left('nghe thử rồi chỉnh', 'listen and tune'),
    ],
  },
  {
    name: { vi: 'Sổ học + sổ lưu bút', en: 'The two notebooks' },
    list: 'all',
    parts: [
      done('bay ra, mở bìa', 'fly out, open'),
      done('viết lên giấy', 'write on paper'),
      done('chữ tay có dấu', 'handwriting'),
      done('trang việc', 'to-do page'),
      done('mỗi ngày một trang', 'a page a day'),
      done('ký lưu bút', 'signing'),
      done('lọc lời xấu', 'manners'),
      left('mở cho khách ký trên web', 'open to visitors online'),
    ],
  },
  {
    // One for each object that opens; a test holds this against the room (isUnfinished).
    name: { vi: 'Nội dung cho từng món đồ', en: 'Something in every object' },
    list: 'left',
    parts: [
      done('bàn phím', 'keyboard'),
      done('kệ sách', 'bookshelf'),
      done('MacBook', 'MacBook'),
      done('Mac Studio', 'Mac Studio'),
      done('đèn bàn', 'desk lamp'),
      done('loa', 'speakers'),
      done('đồng hồ', 'clock'),
      done('đèn thanh', 'light bar'),
      done('sổ học', 'study notebook'),
      done('mâm đĩa than', 'turntable'),
      done('tay máy', 'robotic arm'),
      done('bảng kính', 'glass board'),
      done('dock sạc PIP', 'PIP’s dock'),
      done('đèn bàn lab', 'bench lamp'),
      done('sổ lưu bút', 'guestbook'),
      left('màn hình chính', 'main display'),
      left('mạch PCB', 'PCB'),
      left('trạm hàn', 'soldering station'),
      left('đồng hồ vạn năng', 'multimeter'),
      left('máy hiện sóng', 'oscilloscope'),
      left('bảng dụng cụ', 'pegboard'),
    ],
  },
]
