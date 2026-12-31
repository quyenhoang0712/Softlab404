import type { CharMark, Lesson, TypingSession, TypingState } from './contract'
import { toStrokes } from './strokes'

/** Keys that produce a character (or newline/space); everything else is ignored. */
const TYPING_CODES = new Set<string>([
  'Space',
  'Enter',
  'Minus',
  'Equal',
  'BracketLeft',
  'BracketRight',
  'Backslash',
  'Semicolon',
  'Quote',
  'Backquote',
  'Comma',
  'Period',
  'Slash',
  'IntlBackslash',
  'NumpadDecimal',
  'NumpadAdd',
  'NumpadSubtract',
  'NumpadMultiply',
  'NumpadDivide',
  'NumpadEnter',
])

for (let i = 0; i < 26; i++) {
  TYPING_CODES.add(`Key${String.fromCharCode(65 + i)}`)
}
for (let i = 0; i < 10; i++) {
  TYPING_CODES.add(`Digit${i}`)
  TYPING_CODES.add(`Numpad${i}`)
}

const defaultNow = (): number => performance.now()

export function createSession(lesson: Lesson, now: () => number = defaultNow): TypingSession {
  const text = lesson.lines.join('\n')
  const strokes = toStrokes(text)
  const marks: CharMark[] = strokes.map(() => 'todo')
  let marksSnapshot: readonly CharMark[] = marks.slice()

  const missedCounts = new Map<string, number>()
  let missedSnapshot: readonly { code: string; count: number }[] = []

  let cursor = 0
  let wrongCode: string | null = null
  /** A wrong key came before the right one for the character to type now. */
  let missedHere = false
  let rightCount = 0
  let wrongCount = 0
  let startTime: number | null = null
  let endTime: number | null = null

  const computeWpm = (): number => {
    if (startTime === null) return 0
    const elapsed = (endTime ?? now()) - startTime
    if (elapsed < 1000) return 0
    return (rightCount * 12_000) / elapsed
  }

  const computeAccuracy = (): number => {
    const total = rightCount + wrongCount
    return total === 0 ? 1 : rightCount / total
  }

  const buildMissed = (): readonly { code: string; count: number }[] => {
    const list = Array.from(missedCounts, ([code, count]) => ({ code, count }))
    list.sort((a, b) => b.count - a.count)
    return list
  }

  const makeState = (wpm: number): TypingState => {
    const finished = cursor >= strokes.length
    return {
      text,
      marks: marksSnapshot,
      at: cursor,
      next: strokes[cursor] ?? null,
      wrong: wrongCode,
      wpm,
      accuracy: computeAccuracy(),
      missed: missedSnapshot,
      finished,
    }
  }

  let cached: TypingState = makeState(0)
  let dirty = false

  const press = (code: string, shift: boolean): 'right' | 'wrong' | 'ignored' => {
    if (cursor >= strokes.length || !TYPING_CODES.has(code)) {
      return 'ignored'
    }

    const expected = strokes[cursor]
    if (code === expected.code && shift === expected.shift) {
      const t = now()
      if (startTime === null) startTime = t
      rightCount += 1
      wrongCode = null
      marks[cursor] = missedHere ? 'missed' : 'done'
      missedHere = false
      cursor += 1
      if (cursor >= strokes.length) endTime = t

      marksSnapshot = marks.slice()
      dirty = true
      return 'right'
    }

    wrongCount += 1
    wrongCode = code
    missedHere = true
    missedCounts.set(expected.code, (missedCounts.get(expected.code) ?? 0) + 1)
    missedSnapshot = buildMissed()
    dirty = true
    return 'wrong'
  }

  const state = (): TypingState => {
    const wpm = computeWpm()
    if (dirty) {
      cached = makeState(wpm)
      dirty = false
      return cached
    }
    if (wpm !== cached.wpm) {
      cached = { ...cached, wpm }
    }
    return cached
  }

  return { press, state }
}
