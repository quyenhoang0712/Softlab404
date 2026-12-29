import { SHELF_BOOKS, type ShelfBook } from '../../config/shelfBooks'
import { lessonsOf, type Lesson } from '../../rooms/node_01/vision/popup/lessons'

/**
 * Single shared source of parsed lesson Markdown for both the 3D LessonBook reader
 * and PIP's on-demand library search, bundled together in one lazy chunk so nothing
 * is downloaded twice or included in the Terminal's initial bundle.
 */
let rawFiles: Record<string, string> = {}
try {
  rawFiles = import.meta.glob<string>('/src/content/*/*.md', { query: '?raw', import: 'default', eager: true })
} catch {
  // Outside Vite (Node test bundles), callers may seed files via registerBookFiles().
}

let cachedByBook: Map<string, readonly Lesson[]> | null = null

function parseAll(files: Record<string, string>): Map<string, readonly Lesson[]> {
  return new Map(
    SHELF_BOOKS.map(({ id }) => {
      const matched = Object.fromEntries(
        Object.entries(files).filter(([path]) => path.includes(`/content/${id}/`) || path.startsWith(`${id}/`)),
      )
      return [id, lessonsOf(matched)]
    }),
  )
}

function ensureCache(): Map<string, readonly Lesson[]> {
  if (!cachedByBook) cachedByBook = parseAll(rawFiles)
  return cachedByBook
}

export function getBookLessons(bookId: string): readonly Lesson[] {
  return ensureCache().get(bookId) ?? []
}

export function getAllBooksWithLessons(): readonly { book: ShelfBook; lessons: readonly Lesson[] }[] {
  const cache = ensureCache()
  return SHELF_BOOKS.map(book => ({ book, lessons: cache.get(book.id) ?? [] }))
}

/** Replaces the backing Markdown files (used by Node tests outside Vite's import.meta.glob). */
export function registerBookFiles(files: Record<string, string>): void {
  rawFiles = files
  cachedByBook = null
}
