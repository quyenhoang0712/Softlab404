import { isIdle, lessonName, mondayOf, type StudyWeek, studyWeek } from '../diary/week'
import { pipDiary } from '../diary'
import type { Lang } from '../host'
import { addCalendarDays, countDue, dayOf, loadQuizState } from '../quiz/quizDeck'
import type { LessonRef } from '../library/types'
import type { Inviting } from './invite'

/*
 * What PIP brings up by itself about studying: questions that have come due, once a day at most, and how the week went, once
 * at its end. What was said on which day stays in the browser.
 */

const SAID_KEY = 'softlab.pip.review.v1'
/** From coming into the room (ms): before it asks for a game, after hello. */
const FIRST_AFTER = 20_000
const LOOK_EVERY = 60_000

type Words = Record<Lang, string>

const DUE: readonly Words[] = [
  { vi: 'Hôm nay có {n} câu tới hẹn ôn nè. Làm liền cho nóng hông?', en: '{n} to review today. Shall we do it while it is fresh?' },
  { vi: 'Lịch ôn của bạn có {n} câu đang chờ. Hai phút là xong à!', en: 'Your review list has {n} waiting. It only takes two minutes!' },
  { vi: 'Tui giữ {n} câu cho bữa nay đó. Coi bạn còn nhớ không nào?', en: 'I kept {n} for today. Let’s see if you still remember!' },
  { vi: 'Ê, {n} câu tới hẹn rồi. Để quên là tui hỏi lại từ đầu á nha.', en: 'Hey, {n} came due. Forget them and we start all over!' },
]
const WEEK_STUDIED: readonly Words[] = [
  { vi: 'Tổng kết tuần nè: {m} phút học, đọc xong {n} bài!', en: 'Your week: {m} minutes of study, lessons finished: {n}!' },
  { vi: 'Tuần {w} bạn học {m} phút, xong {n} bài. Tui có đếm đó.', en: 'I counted {w} week: {m} minutes studied, lessons finished: {n}.' },
  { vi: 'Sổ tui ghi tuần {w}: {m} phút, {n} bài. Cũng ra gì đó chớ!', en: 'My notes for {w} week: {m} minutes, lessons: {n}. Not bad at all!' },
]
const WEEK_SHAKY: readonly Words[] = [
  { vi: '{l} còn hay sai. Ôn lại vài câu hông?', en: '{l} still trips you up. A few questions on it?' },
  { vi: 'Mà {l} thì chưa chắc đâu nha. Gỡ liền hông?', en: '{l} is not quite there yet, though. Fix that now?' },
  { vi: 'Còn {l}, mấy câu bạn hụt đó. Thử lại coi!', en: 'You missed a few on {l}. Want another try?' },
]
const WEEK_FIRM: readonly Words[] = [
  { vi: '{l} là bạn chắc lắm rồi đó!', en: 'You have {l} down cold!' },
  { vi: 'Nhất là {l}, hỏi câu nào trúng câu đó.', en: 'Best of all is {l}: right every time I ask.' },
  { vi: 'Tui hết bắt bí được bạn vụ {l} rồi.', en: 'I can no longer catch you out on {l}.' },
]

interface Said { asked?: string; week?: string }

function loadSaid(): Said {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SAID_KEY) ?? '{}')
    const { asked, week } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    return { asked: typeof asked === 'string' ? asked : undefined, week: typeof week === 'string' ? week : undefined }
  } catch {
    return {}
  }
}

function saveSaid(said: Said): void {
  try {
    localStorage.setItem(SAID_KEY, JSON.stringify({ ...loadSaid(), ...said }))
  } catch {
    // Nowhere to keep it: PIP may bring it up again on the next visit.
  }
}

const picked = (ways: readonly Words[], lang: Lang, random: () => number) => ways[Math.floor(random() * ways.length)][lang]

/** The week to sum up on `today`: this one on its Sunday, the one before on any other day. */
export const weekToTell = (today: string) => {
  const monday = mondayOf(today)
  return addCalendarDays(monday, 6) === today ? monday : addCalendarDays(monday, -7)
}

/** One thing PIP may bring up: looked at once a minute, and not again once said. */
class Reminder implements Inviting {
  private lookAt = Infinity
  private readonly look: () => boolean
  private readonly words: (lang: Lang) => readonly string[]
  private readonly said: () => void

  constructor(look: () => boolean, words: (lang: Lang) => readonly string[], said: () => void) {
    this.look = look
    this.words = words
    this.said = said
  }

  arrive(now: number): void {
    if (this.lookAt === Infinity) this.lookAt = now + FIRST_AFTER
  }

  due(now: number): boolean {
    if (now < this.lookAt) return false
    if (this.look()) return true
    this.lookAt = now + LOOK_EVERY
    return false
  }

  lines(lang: Lang): readonly string[] {
    return this.words(lang)
  }

  asked(): void {
    this.said()
  }

  /** Asked once is enough for the day. */
  later(): void {}
}

const today = () => dayOf(new Date())

export const reviewInviter = new Reminder(
  () => loadSaid().asked !== today() && countDue(loadQuizState(), today()) > 0,
  lang => {
    const n = countDue(loadQuizState(), today())
    return [picked(DUE, lang, Math.random).replace('{n}', lang === 'vi' ? String(n) : `${n} ${n === 1 ? 'question' : 'questions'}`)]
  },
  () => saveSaid({ asked: today() }),
)

const weekNow = () => studyWeek(pipDiary.days(), loadQuizState(), weekToTell(today()))

export const weekInviter = new Reminder(
  () => loadSaid().week !== weekToTell(today()) && !isIdle(weekNow()),
  lang => weekWords(weekNow(), today(), lang),
  // It asks for a review itself: the day's own reminder would say it twice.
  () => saveSaid({ week: weekToTell(today()), ...(weekNow().shaky.length > 0 ? { asked: today() } : {}) }),
)

/** The lesson the week's summary offers to go over. */
export const shakyLesson = (): LessonRef | null => weekNow().shaky[0] ?? null

/** How a week went, in two lines at most. */
export function weekWords(week: StudyWeek, day: string, lang: Lang, random: () => number = Math.random): string[] {
  const vi = lang === 'vi'
  const which = week.to >= day ? (vi ? 'này' : 'this') : (vi ? 'trước' : 'last')
  const lines = week.minutes > 0 || week.lessons.length > 0
    ? [picked(WEEK_STUDIED, lang, random).replace('{w}', which).replace('{m}', String(week.minutes)).replace('{n}', String(week.lessons.length))]
    : []
  const lesson = week.shaky[0] ?? week.firm[0]
  return lesson ? [...lines, picked(week.shaky.length > 0 ? WEEK_SHAKY : WEEK_FIRM, lang, random).replace('{l}', lessonName(lesson, lang))] : lines
}
