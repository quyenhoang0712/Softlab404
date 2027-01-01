import type { LessonRef } from '../library/types'

/**
 * Lightweight bridge between 'pip quiz', the 01 / lab room, and PIP's MacBook app.
 * Zero React and zero Three.js dependencies, matching hands/bridge.ts and room/seek.ts.
 */

/** What to ask about: some lessons and no more than `count` questions, or whatever is due (null). */
export interface QuizScope {
  readonly lessons: readonly LessonRef[]
  readonly count: number
  /** Right after studying them: PIP then offers the notebook. */
  readonly studied?: boolean
}

/** Questions about what was just read. */
export const LESSON_QUESTIONS = 3

export interface QuizLabEnd {
  openApp: () => boolean
}

export interface QuizAppEnd {
  startQuiz: (scope: QuizScope | null) => void
}

let labEnd: QuizLabEnd | null = null
let appEnd: QuizAppEnd | null = null
let pending: { scope: QuizScope | null } | null = null
let openNotebook: (() => void) | null = null

/** Attaches 01 / lab's opener for PIP's MacBook app while the room is mounted. */
export function attachQuizLab(end: QuizLabEnd): () => void {
  labEnd = end
  return () => {
    if (labEnd === end) labEnd = null
  }
}

/** Attaches PIP's MacBook app while it is open so 'pip quiz' starts a session immediately. */
export function attachQuizApp(end: QuizAppEnd): () => void {
  appEnd = end
  return () => {
    if (appEnd === end) appEnd = null
  }
}

/** Consumes a queued quiz start when PIP's MacBook app opens via 'pip quiz'. */
export function takePendingQuizStart(): { scope: QuizScope | null } | null {
  const had = pending
  pending = null
  return had
}

/** Starts a quiz in the open MacBook app, or opens the MacBook app and starts it on mount. */
export function requestQuiz(scope: QuizScope | null = null): boolean {
  if (appEnd) {
    pending = null
    appEnd.startQuiz(scope)
    return true
  }
  if (!labEnd) return false
  pending = { scope }
  if (labEnd.openApp()) return true
  pending = null
  return false
}

/** The room opens the study notebook, for what is worth writing down after a quiz. */
export function attachStudyNotebook(open: () => void): () => void {
  openNotebook = open
  return () => {
    if (openNotebook === open) openNotebook = null
  }
}

export const canOpenNotebook = () => openNotebook !== null
export const requestNotebook = () => openNotebook?.()
