import type { TypingMethod, TypingState } from '../../../typing/contract'

type Words = { en: string; vi: string }

const hat: Words = { en: 'the circumflex', vi: 'dấu mũ' }
const horn: Words = { en: 'the horn or breve', vi: 'dấu móc, dấu trăng' }
const bar: Words = { en: 'the bar of đ', vi: 'gạch ngang chữ đ' }
const TONES: readonly Words[] = [
  { en: 'the acute tone', vi: 'dấu sắc' }, { en: 'the grave tone', vi: 'dấu huyền' }, { en: 'the hook tone', vi: 'dấu hỏi' },
  { en: 'the tilde tone', vi: 'dấu ngã' }, { en: 'the dot tone', vi: 'dấu nặng' },
]

const SIGNS: Record<TypingMethod, Readonly<Record<string, Words>>> = {
  en: {},
  telex: { KeyS: TONES[0], KeyF: TONES[1], KeyR: TONES[2], KeyX: TONES[3], KeyJ: TONES[4], KeyA: hat, KeyE: hat, KeyO: hat, KeyW: horn, KeyD: bar },
  vni: {
    Digit1: TONES[0], Digit2: TONES[1], Digit3: TONES[2], Digit4: TONES[3], Digit5: TONES[4],
    Digit6: hat, Digit7: { en: 'the horn', vi: 'dấu móc' }, Digit8: { en: 'the breve', vi: 'dấu trăng' }, Digit9: bar,
  },
}

/** What the next key adds to a letter already typed; null when it types one of its own. */
export function signOf(state: TypingState, method: TypingMethod): Words | null {
  return (state.next && state.marks[state.at] === 'part' && SIGNS[method][state.next.code]) || null
}

/** The lines on show, with where each begins in the text: the one being typed, one before it and one after. */
export function linesAround(text: string, at: number): { line: string; from: number; now: boolean }[] {
  let from = 0
  const lines = text.split('\n').map(line => {
    const start = from
    from += line.length + 1
    return { line, from: start, now: at >= start && at <= start + line.length }
  })
  const here = Math.max(0, lines.findIndex(({ now }) => now))
  const first = Math.max(0, Math.min(here - 1, lines.length - 3))
  return lines.slice(first, first + 3)
}
