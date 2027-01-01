import type { Lang } from '../host'
import { getBookMeta } from '../library/bookCatalog'
import type { BookId, LessonRef } from '../library/types'
import { addCalendarDays, lessonStandings, type QuizStoreState } from '../quiz/quizDeck'
import type { DiaryDay } from './diaryModel'

/** A week of study, Monday to Sunday, out of what PIP's diary and the review schedule already keep. */
export interface StudyWeek {
  from: string
  to: string
  minutes: number
  /** Lessons finished. */
  lessons: readonly LessonRef[]
  /** Answered right time after time. */
  firm: readonly LessonRef[]
  /** Last answered wrong, the worst first. */
  shaky: readonly LessonRef[]
}

/** The Monday of the week `day` is in. */
export function mondayOf(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  return addCalendarDays(day, -((new Date(year, month - 1, date).getDay() + 6) % 7))
}

export function studyWeek(days: readonly DiaryDay[], quiz: QuizStoreState, monday: string): StudyWeek {
  const to = addCalendarDays(monday, 6)
  const mine = days.filter(({ day }) => day >= monday && day <= to)
  const lessons = [...new Set(mine.flatMap(day => day.lessons))].map((lesson): LessonRef => {
    const [book, number] = lesson.split(':')
    return { book: book as BookId, lesson: Number(number) }
  })
  return { from: monday, to, minutes: mine.reduce((sum, day) => sum + day.minutes, 0), lessons, ...lessonStandings(quiz, monday) }
}

export const isIdle = (week: StudyWeek) => week.minutes === 0 && week.lessons.length === 0 && week.firm.length === 0 && week.shaky.length === 0

/** 'Python bài 4'. */
export function lessonName({ book, lesson }: LessonRef, lang: Lang): string {
  const { name, unit } = getBookMeta(book)
  return `${name} ${unit[lang].toLowerCase()} ${lesson}`
}

/** As many as read at a glance, and how many more. */
export function lessonNames(lessons: readonly LessonRef[], lang: Lang, most = 3): string {
  const names = lessons.slice(0, most).map(lesson => lessonName(lesson, lang)).join(', ')
  const more = lessons.length - most
  return more > 0 ? `${names} ${lang === 'vi' ? `và ${more} bài nữa` : `and ${more} more`}` : names
}
