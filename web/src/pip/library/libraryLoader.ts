import type { BookLibraryRuntime } from './libraryRuntime'
import type { LibrarySearchResult } from './types'

export type BookLibraryLoadState = 'idle' | 'loading' | 'ready' | 'failed'

let runtime: BookLibraryRuntime | null = null
let loading: Promise<void> | null = null
let lastLoadFailed = false

/** True once the shared books + search chunk is loaded in memory. */
export function isBookLibraryReady(): boolean {
  return runtime !== null
}

/** Where the lazy books load stands ('failed' persists until a later call retries). */
export function getBookLibraryLoadState(): BookLibraryLoadState {
  if (runtime) return 'ready'
  if (loading) return 'loading'
  return lastLoadFailed ? 'failed' : 'idle'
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
        lastLoadFailed = false
      })
      .catch(err => {
        loading = null
        lastLoadFailed = true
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

/** Injects a prebuilt runtime (used by Node tests outside Vite). */
export function setLoadedBookLibrary(next: BookLibraryRuntime | null): void {
  runtime = next
  loading = null
  lastLoadFailed = false
}
