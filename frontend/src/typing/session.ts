import type { CharMark, Lesson, Stroke, TypingMethod, TypingSession, TypingState } from './contract'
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

export function createSession(
  lesson: Lesson,
  method: TypingMethod,
  now: () => number = defaultNow,
): TypingSession {
  const text = lesson.lines.join('\n').normalize('NFC')
  // English lessons are always typed literally regardless of chosen method.
  const effectiveMethod: TypingMethod = lesson.lang === 'en' ? 'en' : method
  const strokes = toStrokes(text, effectiveMethod)

  const charCount = text.length
  const totalForChar = new Uint8Array(charCount)
  const doneForChar = new Uint8Array(charCount)
  const missedChar = new Uint8Array(charCount)

  for (const s of strokes) {
    totalForChar[s.index] += 1
    if (s.also) {
      for (const extra of s.also) totalForChar[extra] += 1
    }
  }

  const marksBuf: CharMark[] = new Array<CharMark>(charCount).fill('todo')
  let marksSnapshot: readonly CharMark[] = marksBuf.slice()

  const missedCounts = new Map<string, number>()
  let missedSnapshot: readonly { code: string; count: number }[] = []

  let cursor = 0
  let wrongCode: string | null = null
  let rightCount = 0
  let wrongCount = 0
  let startTime: number | null = null
  let endTime: number | null = null

  const currentNext = (): Stroke | null => {
    const s = strokes[cursor]
    return s ? { code: s.code, shift: s.shift } : null
  }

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

  const updateCharMark = (idx: number) => {
    if (doneForChar[idx] >= totalForChar[idx]) {
      marksBuf[idx] = missedChar[idx] ? 'missed' : 'done'
    } else if (doneForChar[idx] > 0) {
      marksBuf[idx] = 'part'
    }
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
      at: finished ? text.length : strokes[cursor].index,
      next: currentNext(),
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

      doneForChar[expected.index] += 1
      updateCharMark(expected.index)
      if (expected.also) {
        for (const extra of expected.also) {
          doneForChar[extra] += 1
          updateCharMark(extra)
        }
      }

      cursor += 1
      if (cursor >= strokes.length) endTime = t

      marksSnapshot = marksBuf.slice()
      dirty = true
      return 'right'
    }

    wrongCount += 1
    wrongCode = code
    missedChar[expected.index] = 1
    if (expected.also) {
      for (const extra of expected.also) missedChar[extra] = 1
    }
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
