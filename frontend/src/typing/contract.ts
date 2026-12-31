// The typing course's contract: the engine (this folder) and its picture in 01 / lab (room3d) are made apart, and meet here.
// `index.ts` exports everything this file declares as a type, and the values `TypingEngine` lists.

export type LessonGroup = 'home' | 'top' | 'bottom' | 'words' | 'sentences' | 'essays'

export interface Lesson {
  /** Unique, and kept for good: the visitor's last lesson is remembered by it. */
  id: string
  group: LessonGroup
  title: { en: string; vi: string }
  /** English, each at most 48 characters. Between two lines the visitor presses Enter. */
  lines: readonly string[]
}

/** One key to press, by its place on the keyboard (KeyboardEvent.code), whatever the system's layout or input method makes of it. */
export interface Stroke { code: string; shift: boolean }

/** A character of the text. 'missed': done, with at least one wrong key on the way. */
export type CharMark = 'todo' | 'done' | 'missed'

export interface TypingState {
  /** The lesson's lines, joined with '\n'. */
  text: string
  /** One for each character of `text`. */
  marks: readonly CharMark[]
  /** The index in `text` of the character to type now; `text.length` once finished. */
  at: number
  /** The key to press now; null once finished. */
  next: Stroke | null
  /** The code of the wrong key just pressed; null again after a right one. */
  wrong: string | null
  /** Right keys / 5 per minute, from the first right key to now, or to the end. 0 before there is a second to go by. */
  wpm: number
  /** Right keys of all that counted, 0 to 1; 1 before the first. */
  accuracy: number
  /** The keys that should have been pressed when a wrong one was, most often first. */
  missed: readonly { code: string; count: number }[]
  finished: boolean
}

export interface TypingSession {
  /**
   * 'wrong' leaves everything where it is until the right key comes. 'ignored': keys that type nothing (Shift, Ctrl, Tab,
   * Escape, arrows, F-keys, Backspace…), and all once finished; they count for nothing.
   */
  press: (code: string, shift: boolean) => 'right' | 'wrong' | 'ignored'
  /** A new object each time something changed, the same one while nothing did but the clock (`wpm`) may differ. */
  state: () => TypingState
}

export interface SwitchInfo {
  id: string
  name: string
  feel: 'linear' | 'tactile' | 'clicky'
  /** Colours to draw it with: its stem (what it is known by), and the upper and lower halves of its housing. */
  stem: string
  top: string
  bottom: string
}

/** What `index.ts` exports as values. */
export interface TypingEngine {
  LESSONS: readonly Lesson[]
  /** `now` in milliseconds, for tests; performance.now by default. */
  createSession: (lesson: Lesson, now?: () => number) => TypingSession
  SWITCHES: readonly SwitchInfo[]
  /** Fetches that switch's sounds, once, and only that one's; resolves when they can be heard. An unknown id rejects. A later call wins. */
  setSwitch: (id: string) => Promise<void>
  /** Never throws and never waits: silent until setSwitch is done, or where there is no sound at all. */
  playKey: (code: string, phase: 'press' | 'release') => void
}
