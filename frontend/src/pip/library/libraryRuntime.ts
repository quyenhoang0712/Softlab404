import { getAllBooksWithLessons, registerBookFiles } from './booksData'
import { BookLibraryIndex } from './search'
import type { LibrarySearchResult } from './types'

export interface BookLibraryRuntime {
  readonly index: BookLibraryIndex
  search: (query: string) => LibrarySearchResult
}

let cachedRuntime: BookLibraryRuntime | null = null

export function getLibraryRuntime(): BookLibraryRuntime {
  if (!cachedRuntime) {
    const index = new BookLibraryIndex(getAllBooksWithLessons())
    cachedRuntime = {
      index,
      search: query => index.search(query),
    }
  }
  return cachedRuntime
}

/** Seeds raw Markdown files and rebuilds the singleton index (for Node unit tests). */
export function seedLibraryRuntime(files: Record<string, string>): BookLibraryRuntime {
  registerBookFiles(files)
  cachedRuntime = null
  return getLibraryRuntime()
}
