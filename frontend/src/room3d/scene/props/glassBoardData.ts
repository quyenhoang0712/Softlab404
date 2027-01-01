import type { Lang } from '../../../shared/i18n'

/** What the glass board says, each text in both languages side by side. */
export type Words = Readonly<Record<Lang, string>>

export interface Sticker {
  title: Words
  /** The smaller line under the title. */
  note?: Words
}

export interface Milestone {
  state: 'done' | 'doing' | 'next'
  /** The day it was reached, or what stands in its place. */
  when: Words
  what: Words
}

const same = (text: string): Words => ({ vi: text, en: text })

export const BOARD_TITLE: Words = { vi: 'Kế hoạch & tiến độ SoftLab', en: 'SoftLab plan & progress' }
export const JOURNEY_TITLE: Words = { vi: 'Hành trình', en: 'The journey' }
export const SOFTLAB_TITLE: Words = { vi: 'Trong SoftLab', en: 'Inside SoftLab' }

/** Left of the board: the way here, oldest first. */
export const JOURNEY: readonly Sticker[] = [
  { title: same('Greenwich Computing'), note: same('2021–2027') },
  { title: same('APTIS B2') },
  { title: { vi: 'Frontend intern Patecan', en: 'Frontend intern at Patecan' }, note: { vi: '04–06/2025', en: 'Apr–Jun 2025' } },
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

export const MILESTONES: readonly Milestone[] = [
  { state: 'done', when: { vi: '29/11', en: '29 Nov' }, what: { vi: 'camera nhận diện tay', en: 'hand tracking camera' } },
  { state: 'done', when: { vi: '03/12', en: '3 Dec' }, what: { vi: 'SoftLab và phòng 3D', en: 'SoftLab and the 3D room' } },
  { state: 'done', when: { vi: '07/12', en: '7 Dec' }, what: { vi: 'PIP ra đời', en: 'PIP is born' } },
  { state: 'done', when: { vi: '29/12', en: '29 Dec' }, what: { vi: 'PIP có cảm xúc', en: 'PIP has feelings' } },
  { state: 'done', when: { vi: '30/12', en: '30 Dec' }, what: { vi: 'kệ sách và các bài học', en: 'bookshelf and lessons' } },
  { state: 'done', when: { vi: '01/01', en: '1 Jan' }, what: { vi: 'Mac Studio, luyện gõ', en: 'Mac Studio, typing' } },
  { state: 'doing', when: { vi: 'đang làm', en: 'in progress' }, what: { vi: 'tiếng cho PIP', en: 'a voice for PIP' } },
  { state: 'next', when: { vi: 'tiếp theo', en: 'up next' }, what: { vi: 'PIP học từ câu hỏi thật của khách', en: 'PIP learns from visitors’ real questions' } },
]
