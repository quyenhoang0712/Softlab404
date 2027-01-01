/**
 * Lightweight bridge between 'pip quiz', the 01 / lab room, and PIP's MacBook app.
 * Zero React and zero Three.js dependencies, matching hands/bridge.ts and room/seek.ts.
 */

export interface QuizLabEnd {
  openApp: () => boolean
}

export interface QuizAppEnd {
  startQuiz: () => void
}

let labEnd: QuizLabEnd | null = null
let appEnd: QuizAppEnd | null = null
let pendingStart = false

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
export function takePendingQuizStart(): boolean {
  const had = pendingStart
  pendingStart = false
  return had
}

/** Starts a quiz in the open MacBook app, or opens the MacBook app and starts it on mount. */
export function requestQuiz(): boolean {
  if (appEnd) {
    pendingStart = false
    appEnd.startQuiz()
    return true
  }
  if (!labEnd) return false
  pendingStart = true
  if (labEnd.openApp()) return true
  pendingStart = false
  return false
}
