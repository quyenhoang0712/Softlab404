import type { Lang } from '../host'
import type { BookId } from '../library/types'

export type QuizWords = Readonly<Record<Lang, string>>

/** One hand-written multiple-choice question grounded in a single lesson. */
export interface QuizBankItem {
  readonly lesson: number
  readonly question: QuizWords
  readonly choices: readonly [QuizWords, QuizWords, QuizWords]
  readonly answer: 0 | 1 | 2
  readonly why: QuizWords
}

export type QuizBank = Readonly<Record<BookId, readonly QuizBankItem[]>>
