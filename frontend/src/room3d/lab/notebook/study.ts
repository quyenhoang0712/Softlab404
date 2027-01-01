import type { Lang } from '../../../shared/i18n'
import { cut, type LinesOf } from './lines'
import { TEXT } from './paper'
import type { Task } from './tasks'

// The study notebook's pages: what to do comes first, then a page for every day, the oldest first and today last.

/** What was learned, by day ('2027-01-02', the visitor's own). Kept in the browser. */
export type Notes = Readonly<Record<string, string>>

const NOTES_KEY = 'softlab.room.study.v1'
export const NOTE_MAX = 12_000
const DAY = /^\d{4}-\d{2}-\d{2}$/

export function loadNotes(): Notes {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(NOTES_KEY) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
    return Object.fromEntries(Object.entries(saved).filter(([day, text]) => DAY.test(day) && typeof text === 'string' && text.trim()))
  } catch {
    return {}
  }
}

/** False when the browser keeps nothing (a private window, or no room left). */
export function saveNotes(notes: Notes): boolean {
  try {
    window.localStorage.setItem(NOTES_KEY, JSON.stringify(Object.fromEntries(Object.entries(notes).filter(([, text]) => text.trim()))))
    return true
  } catch {
    return false
  }
}

export function dayOf(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** 'Thứ Bảy, 2/1/2027', 'Saturday, 2 January 2027'. */
export function dayName(day: string, lang: Lang): string {
  const [year, month, date] = day.split('-').map(Number)
  const at = new Date(year, month - 1, date)
  if (lang === 'en') return at.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^(\w+) /, '$1, ')
  const weekday = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][at.getDay()]
  return `${weekday}, ${date}/${month}/${year}`
}

/** A task is written after its box, and before the cross that throws it out. */
export const TASK_X = 28
export const TASK_WIDTH = TEXT.width - TASK_X - 26

/** A task on its page, or the empty line under the last one, where the next is written (`task` null). */
export interface TaskRow { task: Task | null; row: number; lines: readonly string[] }

export type StudyPage =
  | { kind: 'about' }
  | { kind: 'tasks'; part: number; rows: readonly TaskRow[] }
  /** `part` counts the pages of one day; `lines` are those on this one. */
  | { kind: 'day'; day: string; part: number; lines: readonly string[] }
  | { kind: 'blank' }

/** All pages, left and right by turns, from the inside of the cover. */
export function studyPages({ tasks, draft, notes, today }: { tasks: readonly Task[]; draft: string; notes: Notes; today: string }, linesOf: LinesOf): readonly StudyPage[] {
  const pages: StudyPage[] = [{ kind: 'about' }]
  let rows: TaskRow[] = []
  let row = 0, part = 0
  for (const task of [...tasks, null]) {
    const text = task ? task.text : draft
    const lines = cut(text, linesOf(text, TASK_WIDTH))
    if (row + lines.length > TEXT.rows) {
      pages.push({ kind: 'tasks', part: part++, rows })
      rows = []
      row = 0
    }
    rows.push({ task, row, lines })
    row += lines.length
  }
  pages.push({ kind: 'tasks', part, rows })
  const days = Object.keys(notes).filter(day => day !== today && notes[day].trim())
  for (const day of [...days, today].sort()) {
    const text = notes[day] ?? ''
    const lines = cut(text, linesOf(text, TEXT.width))
    for (let from = 0, n = 0; from < lines.length; from += TEXT.rows, n++) pages.push({ kind: 'day', day, part: n, lines: lines.slice(from, from + TEXT.rows) })
  }
  if (pages.length % 2) pages.push({ kind: 'blank' })
  return pages
}
