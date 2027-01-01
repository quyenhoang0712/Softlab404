import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import type { BondEventKind, BondStageIndex } from '../bond/bondModel.ts'

/**
 * PIP's diary: what happened on each day somebody came, as counts and lesson numbers, never as typed text. The words are
 * put together from them when the diary is read (diaryLines.ts), so an entry can be read in either language.
 */
export const DIARY_DAYS_KEPT = 30
const MAX_LESSONS = 12
const MAX_COUNT = 999
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/
const LESSON = /^(ai20k|python|cv):\d{1,3}$/
const FEELINGS: ReadonlySet<string> = new Set<Pip3DEmotionId>(['happy', 'sad', 'sulky', 'excited', 'shy', 'sleepy'])

/** What a day keeps count of. */
export const DIARY_COUNTS = ['pats', 'love', 'hurt', 'sorry', 'music', 'found', 'righted', 'props', 'pinches', 'studied', 'rpsPip', 'rpsYou', 'says', 'seekPip', 'seekYou'] as const
export type DiaryCount = (typeof DIARY_COUNTS)[number]

export interface DiaryDay {
  day: string
  /** Which day together this was, counting from 1. */
  nth: number
  /** Calendar days since the visitor was last here; 0 on the first day. */
  away: number
  counts: Partial<Record<DiaryCount, number>>
  /** Minutes of work PIP sat through. */
  minutes: number
  /** Lessons finished: 'python:4'. */
  lessons: string[]
  /** The friendship stage reached that day, if one was. */
  stage: BondStageIndex | null
  /** How PIP felt when last seen that day. */
  end: Pip3DEmotionId
}

const COUNT_OF: Partial<Record<BondEventKind, DiaryCount>> = {
  head_pat: 'pats',
  say_love: 'love',
  say_praise: 'love',
  say_insult: 'hurt',
  poke_spam: 'hurt',
  say_sorry: 'sorry',
  music_play: 'music',
  found_hiding: 'found',
  mischief_righted: 'righted',
  prop_play: 'props',
  gesture_ok: 'pinches',
}

export const diaryCountOf = (kind: BondEventKind): DiaryCount | null => COUNT_OF[kind] ?? null

export function newDiaryDay(day: string, nth: number, away: number): DiaryDay {
  return { day, nth, away, counts: {}, minutes: 0, lessons: [], stage: null, end: 'happy' }
}

export function addCount(entry: DiaryDay, key: DiaryCount): DiaryDay {
  return { ...entry, counts: { ...entry.counts, [key]: Math.min(MAX_COUNT, (entry.counts[key] ?? 0) + 1) } }
}

export function addLesson(entry: DiaryDay, lesson: string): DiaryDay {
  if (!LESSON.test(lesson) || entry.lessons.includes(lesson) || entry.lessons.length >= MAX_LESSONS) return entry
  return { ...entry, lessons: [...entry.lessons, lesson] }
}

const whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0)

/** What was saved, checked: anything not a diary day is dropped. Oldest first. */
export function readDiary(raw: unknown): DiaryDay[] {
  const days = (raw as { days?: unknown } | null)?.days
  if (!Array.isArray(days)) return []
  const byDay = new Map<string, DiaryDay>()
  for (const item of days as Record<string, unknown>[]) {
    if (!item || typeof item.day !== 'string' || !DAY_KEY.test(item.day)) continue
    const entry = newDiaryDay(item.day, Math.max(1, whole(item.nth, 100_000)), whole(item.away, 10_000))
    const counts = (item.counts ?? {}) as Record<string, unknown>
    for (const key of DIARY_COUNTS) {
      const n = whole(counts[key], MAX_COUNT)
      if (n) entry.counts[key] = n
    }
    entry.minutes = whole(item.minutes, 24 * 60)
    if (Array.isArray(item.lessons)) entry.lessons = [...new Set(item.lessons.filter((l): l is string => typeof l === 'string' && LESSON.test(l)))].slice(0, MAX_LESSONS)
    const stage = whole(item.stage, 5)
    if (stage >= 2) entry.stage = stage as BondStageIndex
    if (typeof item.end === 'string' && FEELINGS.has(item.end)) entry.end = item.end as Pip3DEmotionId
    byDay.set(entry.day, entry)
  }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-DIARY_DAYS_KEPT)
}
