// The typing course's contract: the engine (this folder) and its picture in 01 / lab (room3d) are made apart, and meet here.
// `index.ts` exports everything this file declares as a type, and the values `TypingEngine` lists.

export type TypingLang = 'en' | 'vi'
/** How the letters are typed: plain English keys, or Vietnamese by Telex or VNI. */
export type TypingMethod = 'en' | 'telex' | 'vni'
export type LessonGroup = 'home' | 'top' | 'bottom' | 'words' | 'sentences'

export interface Lesson {
  /** Unique, and kept for good: the visitor's last lesson is remembered by it. */
  id: string
  lang: TypingLang
  group: LessonGroup
  title: { en: string; vi: string }
  /** Each at most 48 characters, NFC. Between two lines the visitor presses Enter. */
  lines: readonly string[]
}

/** One key to press, by its place on the keyboard (KeyboardEvent.code), whatever the system's layout or input method makes of it. */
export interface Stroke { code: string; shift: boolean }

/**
 * A character of the text. 'part': its letter is there, but a key for it is still to come (the tone, at the end of the
 * syllable; the w of ươ). 'missed': done, with at least one wrong key on the way.
 */
export type CharMark = 'todo' | 'part' | 'done' | 'missed'

export interface TypingState {
  /** The lesson's lines, joined with '\n'. */
  text: string
  /** One for each UTF-16 unit of `text` (NFC: each letter is one). */
  marks: readonly CharMark[]
  /** The index in `text` the next key works on; `text.length` once finished. For a tone key, the vowel it lands on. */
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
  /** `now` in milliseconds, for tests; performance.now by default. An English lesson is typed as it is, whatever the method. */
  createSession: (lesson: Lesson, method: TypingMethod, now?: () => number) => TypingSession
  SWITCHES: readonly SwitchInfo[]
  /** Fetches that switch's sounds, once, and only that one's; resolves when they can be heard. An unknown id rejects. A later call wins. */
  setSwitch: (id: string) => Promise<void>
  /** Never throws and never waits: silent until setSwitch is done, or where there is no sound at all. */
  playKey: (code: string, phase: 'press' | 'release') => void
}
