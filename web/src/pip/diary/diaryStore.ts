import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import type { PipBondStore } from '../bond/bondStore.ts'
import { localDayKey } from '../bond/bondModel.ts'
import { addCount, addLesson, DIARY_DAYS_KEPT, diaryCountOf, newDiaryDay, readDiary, type DiaryCount, type DiaryDay } from './diaryModel.ts'

export const DIARY_KEY = 'softlab.pip.diary.v1'

export interface DiaryStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function browserStorage(): DiaryStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/** PIP's diary, written as things happen: the bond store tells it of every visit and kindness, the room of the rest. */
export function createPipDiary(bond: PipBondStore, storage: DiaryStorage | null = browserStorage()) {
  let days: DiaryDay[] = []
  try {
    days = readDiary(JSON.parse(storage?.getItem(DIARY_KEY) ?? 'null'))
  } catch {
    // Not saved by us, or private mode: an empty diary.
  }

  /** Today's entry, begun if there is none; how it was before goes in `last`. */
  const write = (now: number, change: (entry: DiaryDay) => DiaryDay) => {
    const day = localDayKey(now)
    const last = days.at(-1)
    const known = last?.day === day ? last : null
    // A clock set back: the day is over, and what happens now is not written into it.
    if (!known && last && last.day > day) return
    const entry = known ?? newDiaryDay(day, Math.max(1, bond.getState().daysVisited), 0)
    const next = change(entry)
    if (next === known) return
    days = [...(known ? days.slice(0, -1) : days), next].slice(-DIARY_DAYS_KEPT)
    try {
      storage?.setItem(DIARY_KEY, JSON.stringify({ version: 1, days }))
    } catch {
      // Full, or private mode: kept until the page is reloaded.
    }
  }

  const unwatch = bond.watchEvents(event => {
    if (event.type === 'reset') {
      days = []
      try {
        storage?.removeItem(DIARY_KEY)
      } catch {
        // Nothing was kept.
      }
      return
    }
    write(event.atMs, entry => {
      let next = entry
      if (event.type === 'visit') {
        const nth = Math.max(1, bond.getState().daysVisited)
        if (nth !== entry.nth) next = { ...next, nth }
        if (event.awayDays > 0 && entry.away !== event.awayDays) next = { ...next, away: event.awayDays }
      } else {
        const key = diaryCountOf(event.kind)
        if (key) next = addCount(next, key)
      }
      if (event.stageReached && event.stageReached !== entry.stage) next = { ...next, stage: event.stageReached }
      return next
    })
  })

  return {
    /** Every day kept, oldest first. */
    days: (): readonly DiaryDay[] => days,
    count: (key: DiaryCount, now = Date.now()) => write(now, entry => addCount(entry, key)),
    lesson: (lesson: string, now = Date.now()) => write(now, entry => addLesson(entry, lesson)),
    studied: (minutes: number, now = Date.now()) => write(now, entry => ({ ...addCount(entry, 'studied'), minutes: entry.minutes + Math.round(minutes) })),
    /** How PIP feels now; a feeling alone does not begin a day. */
    feeling: (end: Pip3DEmotionId, now = Date.now()) => {
      if (days.at(-1)?.day === localDayKey(now)) write(now, entry => (entry.end === end ? entry : { ...entry, end }))
    },
    close: unwatch,
  }
}

export type PipDiary = ReturnType<typeof createPipDiary>
