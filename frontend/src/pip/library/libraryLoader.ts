import type { BookLibraryRuntime } from './libraryRuntime'
import type { BookId, LibrarySearchResult } from './types'

let runtime: BookLibraryRuntime | null = null
let loading: Promise<void> | null = null

/** True once the shared books + search chunk is loaded in memory. */
export function isBookLibraryReady(): boolean {
  return runtime !== null
}

/**
 * Loads the shared books + search chunk on demand, mirroring `loadIntentModel()`.
 * Concurrent callers share one promise; a failed load clears the cache so a retry works.
 */
export function loadBookLibrary(): Promise<void> {
  if (runtime) return Promise.resolve()
  if (!loading) {
    loading = import('./libraryRuntime')
      .then(mod => {
        runtime = mod.getLibraryRuntime()
      })
      .catch(err => {
        loading = null
        throw err
      })
  }
  return loading
}

/** Searches the loaded book library synchronously, or starts the lazy load and returns null. */
export function searchLoadedBooks(query: string): LibrarySearchResult | null {
  if (!runtime) {
    loadBookLibrary().catch(() => {})
    return null
  }
  return runtime.search(query)
}

/** What one lesson has to say to `query` besides the passages in `told`, or null while the books are not loaded (this starts it) or when there is no such lesson. */
export function findLoadedLesson(bookId: BookId, day: number, query: string, told?: ReadonlySet<string>): LibrarySearchResult | null {
  if (!runtime) {
    loadBookLibrary().catch(() => {})
    return null
  }
  return runtime.index.lesson(bookId, day, query, told)
}

/** Injects a prebuilt runtime (used by Node tests outside Vite). */
export function setLoadedBookLibrary(next: BookLibraryRuntime | null): void {
  runtime = next
  loading = null
}
