import type { NamedSubject } from './subject'

export type BookId = 'ai20k' | 'python' | 'cv'

/** A lesson in one of the books. */
export interface LessonRef {
  readonly book: BookId
  readonly lesson: number
}

export type PassageSectionKind = 'intro' | 'body' | 'pitfalls' | 'summary'

export type LibraryQueryKind = 'definition' | 'howto' | 'comparison' | 'pitfalls' | 'general'

/** One searchable section of a lesson (the intro before the first ##, or one ## section). */
export interface BookPassage {
  id: string
  bookId: BookId
  bookName: string
  day: number
  lessonTitle: string
  heading: string
  sectionKind: PassageSectionKind
  /** Clean prose with fenced code blocks removed and inline Markdown stripped. */
  prose: string
  /** Verbatim whole sentences from the passage, ready for excerpt selection. */
  sentences: readonly string[]
  /** Bold phrases in the passage (strong emphasis), excluding fenced code. */
  boldTerms: readonly string[]
  /** Identifiers extracted from fenced code blocks and inline code, excluding string literals. */
  codeIdentifiers: readonly string[]
}

export interface LibrarySearchHit {
  passage: BookPassage
  /** Calibrated confidence in [0, 1]. */
  confidence: number
  /** Combined lesson-level + passage-level BM25F score used for ranking. */
  rawScore: number
  /** Best lesson-level score (before section preference adjustments). */
  lessonScore: number
  /** Verbatim 1–3 whole sentences from the winning passage (<= ~320 chars, Markdown removed). */
  excerpt: string
  /** Distinct query content terms (folded) that matched this passage or lesson. */
  matchedTerms: readonly string[]
}

export interface LibrarySearchResult {
  /** Best matching lesson passage when confidence >= threshold and the question names something taught, otherwise null. */
  hit: LibrarySearchHit | null
  /** What the question names of what the books teach; null when it only shares everyday words with them. */
  named: NamedSubject | null
  /** A second distinct lesson nearly as strong as the winner, or null. */
  secondary: LibrarySearchHit | null
  /** Top distinct lessons (up to 3) regardless of threshold, for calibration and evaluation. */
  topLessons: readonly LibrarySearchHit[]
  /** Confidence of the best candidate (0 when nothing matched). */
  confidence: number
  queryKind: LibraryQueryKind
}
