import { SHELF_BOOKS, shelfBook, type ShelfBook } from '../../config/shelfBooks'
import type { BookId } from './types'

/**
 * Lightweight catalog of valid lesson numbers per book so 'pip read' can validate arguments,
 * suggest nearest lessons, and complete commands without loading the lesson prose chunk.
 */
export const BOOK_LESSON_NUMBERS: Readonly<Record<BookId, readonly number[]>> = {
  ai20k: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 21, 22, 23, 24, 27, 28],
  python: [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
    14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
  ],
  cv: Array.from({ length: 50 }, (_, i) => i + 1),
}

export const BOOK_IDS: readonly BookId[] = ['ai20k', 'python', 'cv']

const BOOK_ALIASES: Readonly<Record<string, BookId>> = {
  ai20k: 'ai20k',
  ai: 'ai20k',
  '20k': 'ai20k',
  'ai-20k': 'ai20k',
  python: 'python',
  py: 'python',
  cv: 'cv',
  vision: 'cv',
  'computer-vision': 'cv',
}

export function isBookId(id: string): id is BookId {
  return (BOOK_IDS as readonly string[]).includes(id)
}

export function resolveBookId(raw: string | undefined): BookId | null {
  if (!raw) return null
  return BOOK_ALIASES[raw.trim().toLowerCase()] ?? null
}

export function getBookMeta(id: BookId): ShelfBook {
  return shelfBook(id) ?? SHELF_BOOKS[0]
}

export function hasLesson(bookId: BookId, day: number): boolean {
  return Number.isInteger(day) && BOOK_LESSON_NUMBERS[bookId].includes(day)
}

/** Up to two closest existing lesson numbers when a requested number does not exist (e.g. AI20K gaps). */
export function nearestLessons(bookId: BookId, day: number): number[] {
  const days = BOOK_LESSON_NUMBERS[bookId]
  if (days.length === 0) return []
  let below: number | null = null
  let above: number | null = null
  for (const n of days) {
    if (n < day) below = n
    else if (n > day && above === null) {
      above = n
      break
    }
  }
  const out: number[] = []
  if (below !== null) out.push(below)
  if (above !== null) out.push(above)
  return out
}
