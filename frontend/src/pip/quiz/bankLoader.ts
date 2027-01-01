import type { QuizBank } from './types'

let cachedBank: QuizBank | null = null
let loadingBank: Promise<QuizBank> | null = null

/** True once the lazy quiz question banks have been loaded into memory. */
export function isQuizBankReady(): boolean {
  return cachedBank !== null
}

/**
 * Loads the hand-written lesson question banks on demand via dynamic import so they
 * never land in the Terminal's first bundle. Failed loads clear the cache for retry.
 */
export function loadQuizBank(): Promise<QuizBank> {
  if (cachedBank) return Promise.resolve(cachedBank)
  if (!loadingBank) {
    loadingBank = Promise.all([
      import('./bank/ai20k'),
      import('./bank/python'),
      import('./bank/cv'),
    ])
      .then(([ai20k, python, cv]) => {
        cachedBank = {
          ai20k: ai20k.AI20K_QUIZ,
          python: python.PYTHON_QUIZ,
          cv: cv.CV_QUIZ,
        }
        return cachedBank
      })
      .catch(err => {
        loadingBank = null
        throw err
      })
  }
  return loadingBank
}

/** Injects or clears a quiz bank (used by isolated tests). */
export function setLoadedQuizBank(bank: QuizBank | null): void {
  cachedBank = bank
  loadingBank = null
}
