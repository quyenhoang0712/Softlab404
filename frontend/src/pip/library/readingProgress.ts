import { BOOK_IDS, BOOK_LESSON_NUMBERS, isBookId } from './bookCatalog'
import type { BookId, LessonRef } from './types'

export const READING_PROGRESS_KEY = 'softlab.pip.reading.v1'
const MAX_STORED_BYTES = 16_384
const MAX_LESSONS_PER_BOOK = 200
const MAX_LESSON_NUMBER = 999

interface BookReadingState {
  readonly lastLesson: number | null
  readonly opened: readonly number[]
  readonly completed: readonly number[]
  readonly updatedAt: number
}

export interface ReadingProgressSnapshot {
  readonly version: 1
  readonly lastBook: BookId | null
  readonly books: Readonly<Record<BookId, BookReadingState>>
}

interface StorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

function emptyBookState(): BookReadingState {
  return { lastLesson: null, opened: [], completed: [], updatedAt: 0 }
}

function emptySnapshot(): ReadingProgressSnapshot {
  return {
    version: 1,
    lastBook: null,
    books: {
      ai20k: emptyBookState(),
      python: emptyBookState(),
      cv: emptyBookState(),
    },
  }
}

function sanitizeLessonNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  if (value < 1 || value > MAX_LESSON_NUMBER) return null
  return value
}

function sanitizeLessonList(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<number>()
  for (const item of value) {
    const n = sanitizeLessonNumber(item)
    if (n !== null) seen.add(n)
    if (seen.size >= MAX_LESSONS_PER_BOOK) break
  }
  return [...seen].sort((a, b) => a - b)
}

function sanitizeTimestamp(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0
  return Math.floor(value)
}

function sanitizeBookState(raw: unknown): BookReadingState {
  if (!raw || typeof raw !== 'object') return emptyBookState()
  const rec = raw as Record<string, unknown>
  const lastLesson = sanitizeLessonNumber(rec.lastLesson ?? rec.bookmark ?? rec.lastDay)
  const completed = sanitizeLessonList(rec.completed ?? rec.finished)
  const openedSet = new Set(sanitizeLessonList(rec.opened ?? rec.visited))
  for (const c of completed) openedSet.add(c)
  if (lastLesson !== null) openedSet.add(lastLesson)
  const opened = [...openedSet].sort((a, b) => a - b).slice(0, MAX_LESSONS_PER_BOOK)
  const updatedAt = sanitizeTimestamp(rec.updatedAt)
  return { lastLesson, opened, completed, updatedAt }
}

/** Validates and normalizes untrusted JSON from localStorage without dropping older compatible fields. */
function parseReadingProgress(raw: unknown): ReadingProgressSnapshot {
  if (!raw || typeof raw !== 'object') return emptySnapshot()
  const obj = raw as Record<string, unknown>
  // Support both `{ version: 1, books: { ... } }` and flat `{ ai20k: ..., python: ... }` older shapes.
  const booksSource = obj.books && typeof obj.books === 'object' ? (obj.books as Record<string, unknown>) : obj
  const books: Record<BookId, BookReadingState> = {
    ai20k: sanitizeBookState(booksSource.ai20k),
    python: sanitizeBookState(booksSource.python),
    cv: sanitizeBookState(booksSource.cv),
  }

  let lastBook: BookId | null =
    typeof obj.lastBook === 'string' && isBookId(obj.lastBook) && books[obj.lastBook].lastLesson !== null
      ? obj.lastBook
      : null

  if (!lastBook) {
    // Infer most recently read book from updatedAt, or first book with a bookmark.
    let bestAt = -1
    for (const id of BOOK_IDS) {
      if (books[id].lastLesson !== null && books[id].updatedAt > bestAt) {
        bestAt = books[id].updatedAt
        lastBook = id
      }
    }
  }

  return { version: 1, lastBook, books }
}

let customStorage: StorageLike | null | undefined = undefined
let cached: ReadingProgressSnapshot | null = null
const listeners = new Set<() => void>()

function resolveStorage(): StorageLike | null {
  if (customStorage !== undefined) return customStorage
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage
  } catch {
    return null
  }
  return null
}

function loadFromStorage(): ReadingProgressSnapshot {
  const storage = resolveStorage()
  if (!storage) return emptySnapshot()
  try {
    const raw = storage.getItem(READING_PROGRESS_KEY)
    if (!raw || raw.length > MAX_STORED_BYTES) return emptySnapshot()
    return parseReadingProgress(JSON.parse(raw))
  } catch {
    return emptySnapshot()
  }
}

function saveToStorage(snapshot: ReadingProgressSnapshot): void {
  const storage = resolveStorage()
  if (!storage) return
  try {
    const encoded = JSON.stringify(snapshot)
    if (encoded.length <= MAX_STORED_BYTES) {
      storage.setItem(READING_PROGRESS_KEY, encoded)
    }
  } catch {
    // Full or private-mode localStorage: keep in-memory state working cleanly.
  }
}

function notify(): void {
  for (const listener of [...listeners]) listener()
}

/** Current reading progress snapshot (stable reference between updates for useSyncExternalStore). */
export function getReadingProgress(): ReadingProgressSnapshot {
  if (!cached) cached = loadFromStorage()
  return cached
}

/** Subscribe to bookmark / finished-lesson changes; returns an unsubscribe function. */
export function subscribeReadingProgress(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getBookBookmark(bookId: BookId): number | null {
  return getReadingProgress().books[bookId].lastLesson
}

export function getLastBookmark(): { bookId: BookId; day: number } | null {
  const snap = getReadingProgress()
  if (snap.lastBook && snap.books[snap.lastBook].lastLesson !== null) {
    return { bookId: snap.lastBook, day: snap.books[snap.lastBook].lastLesson! }
  }
  for (const id of BOOK_IDS) {
    const day = snap.books[id].lastLesson
    if (day !== null) return { bookId: id, day }
  }
  return null
}

/** When each lesson was last on the open page, on this visit. */
const lastSeen = new Map<string, LessonRef & { at: number }>()

/** Lessons read since `since` (ms), the last one first. */
export function lessonsReadSince(since: number): LessonRef[] {
  return [...lastSeen.values()].filter(seen => seen.at >= since).sort((a, b) => b.at - a.at).map(({ book, lesson }) => ({ book, lesson }))
}

/** What to read now: the lesson left unfinished, or else the next one not finished in that book; null before the first. */
export function lessonToRead(): LessonRef | null {
  const mark = getLastBookmark()
  if (!mark) return null
  const { completed } = getReadingProgress().books[mark.bookId]
  const lesson = BOOK_LESSON_NUMBERS[mark.bookId].find(n => n >= mark.day && !completed.includes(n))
  return { book: mark.bookId, lesson: lesson ?? mark.day }
}

const finishedWatchers = new Set<(bookId: BookId, day: number) => void>()

/** Told of each lesson the first time it is read to its last page. */
export function watchLessonsFinished(watch: (bookId: BookId, day: number) => void): () => void {
  finishedWatchers.add(watch)
  return () => {
    finishedWatchers.delete(watch)
  }
}

function updateBook(
  bookId: BookId,
  day: number,
  markDone: boolean,
  nowMs: number,
): ReadingProgressSnapshot {
  const validDay = sanitizeLessonNumber(day)
  const current = getReadingProgress()
  if (validDay === null) return current
  lastSeen.set(`${bookId}:${validDay}`, { book: bookId, lesson: validDay, at: nowMs })

  const prev = current.books[bookId]
  const alreadyOpened = prev.opened.includes(validDay)
  const alreadyCompleted = !markDone || prev.completed.includes(validDay)
  const sameLast = prev.lastLesson === validDay && current.lastBook === bookId
  if (sameLast && alreadyOpened && alreadyCompleted) return current

  const opened = alreadyOpened
    ? prev.opened
    : [...prev.opened, validDay].sort((a, b) => a - b).slice(0, MAX_LESSONS_PER_BOOK)
  const completed = !markDone || prev.completed.includes(validDay)
    ? prev.completed
    : [...prev.completed, validDay].sort((a, b) => a - b).slice(0, MAX_LESSONS_PER_BOOK)

  const next: ReadingProgressSnapshot = {
    version: 1,
    lastBook: bookId,
    books: {
      ...current.books,
      [bookId]: {
        lastLesson: validDay,
        opened,
        completed,
        updatedAt: sanitizeTimestamp(nowMs),
      },
    },
  }
  cached = next
  saveToStorage(next)
  notify()
  if (!alreadyCompleted) for (const watch of [...finishedWatchers]) watch(bookId, validDay)
  return next
}

/** Records that the visitor opened `day` of `bookId` (becomes the book's bookmark). */
export function markLessonOpened(bookId: BookId, day: number, nowMs = Date.now()): ReadingProgressSnapshot {
  return updateBook(bookId, day, false, nowMs)
}

/** Records that the visitor reached the last page of `day` in `bookId`. */
export function markLessonCompleted(bookId: BookId, day: number, nowMs = Date.now()): ReadingProgressSnapshot {
  return updateBook(bookId, day, true, nowMs)
}

/** Overrides backing storage and reloads (for isolated tests). Pass `undefined` to restore window.localStorage. */
export function configureReadingStorage(storage?: StorageLike | null): ReadingProgressSnapshot {
  customStorage = storage
  lastSeen.clear()
  cached = loadFromStorage()
  notify()
  return cached
}
