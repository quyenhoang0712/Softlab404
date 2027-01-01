import { lessonNames } from '../diary/week'
import type { Lang } from '../host'
import { lessonsReadSince } from '../library/readingProgress'
import type { LessonRef } from '../library/types'
import { LESSON_QUESTIONS, type QuizScope } from '../quiz/bridge'

/* The end of a stretch of work: PIP asks three questions on the lessons just read. */

/** A lesson opened a little before the clock was started counts as read with it. */
const GRACE_MS = 10 * 60_000
/** With more than this leafed through, the last ones are the ones read. */
const LESSONS_MAX = 3

type Words = Record<Lang, string>

const ASK: readonly Words[] = [
  { vi: 'Hết giờ rồi! Nãy bạn đọc {l}. Tui hỏi 3 câu coi nhớ hông nha?', en: 'Time’s up! You read {l}. Three quick questions to see what stuck?' },
  { vi: 'Reng! Xong một chặng. Giờ 3 câu về {l}, dám hông?', en: 'Ding! That’s one stretch done. Three questions on {l}, dare you?' },
  { vi: 'Hết giờ, giỏi ghê! Trả bài {l} cho tui 3 câu rồi nghỉ nha.', en: 'Time’s up, well done! Three questions on {l}, then your break.' },
  { vi: 'Xong rồi đó! Tui có để dành 3 câu về {l} nè, thử liền hông?', en: 'All done! I saved three questions on {l}. Try them now?' },
]

/** The questions to ask after `minutes` of work; null when no lesson was read. */
export function studiedScope(minutes: number, now = Date.now()): QuizScope | null {
  const lessons = lessonsReadSince(now - minutes * 60_000 - GRACE_MS).slice(0, LESSONS_MAX)
  return lessons.length > 0 ? { lessons, count: LESSON_QUESTIONS, studied: true } : null
}

export function askAfterStudy(lessons: readonly LessonRef[], lang: Lang, random: () => number = Math.random): string {
  return ASK[Math.floor(random() * ASK.length)][lang].replace('{l}', lessonNames(lessons, lang, 1))
}
