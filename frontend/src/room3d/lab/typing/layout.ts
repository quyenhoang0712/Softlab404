// The keyboard drawn for the typing lessons: a US board of five rows, fifteen units wide, each key known by its
// KeyboardEvent.code, with the finger that presses it.

export type Finger = 'l5' | 'l4' | 'l3' | 'l2' | 'thumb' | 'r2' | 'r3' | 'r4' | 'r5'

export const FINGER_NAMES: Record<Finger, { en: string; vi: string }> = {
  l5: { en: 'left little finger', vi: 'ngón út trái' },
  l4: { en: 'left ring finger', vi: 'ngón áp út trái' },
  l3: { en: 'left middle finger', vi: 'ngón giữa trái' },
  l2: { en: 'left index finger', vi: 'ngón trỏ trái' },
  thumb: { en: 'either thumb', vi: 'ngón cái' },
  r2: { en: 'right index finger', vi: 'ngón trỏ phải' },
  r3: { en: 'right middle finger', vi: 'ngón giữa phải' },
  r4: { en: 'right ring finger', vi: 'ngón áp út phải' },
  r5: { en: 'right little finger', vi: 'ngón út phải' },
}

export interface KeyPlace {
  code: string
  /** What is printed on it; `shifted` above it, for the keys that have two signs. */
  label: string
  shifted?: string
  finger: Finger
  /** In key units: its middle from the left edge, its row from the top, its width. */
  x: number
  row: number
  width: number
}

export const BOARD_UNITS = { width: 15, rows: 5 } as const

type Row = readonly (readonly [code: string, label: string, finger: Finger, width?: number, shifted?: string])[]

const letters = (word: string, fingers: readonly Finger[]) =>
  [...word].map((letter, i) => [`Key${letter}`, letter, fingers[i]] as const)

const ROWS: readonly Row[] = [
  [
    ['Backquote', '`', 'l5', 1, '~'], ['Digit1', '1', 'l5', 1, '!'], ['Digit2', '2', 'l4', 1, '@'], ['Digit3', '3', 'l3', 1, '#'],
    ['Digit4', '4', 'l2', 1, '$'], ['Digit5', '5', 'l2', 1, '%'], ['Digit6', '6', 'r2', 1, '^'], ['Digit7', '7', 'r2', 1, '&'],
    ['Digit8', '8', 'r3', 1, '*'], ['Digit9', '9', 'r4', 1, '('], ['Digit0', '0', 'r5', 1, ')'], ['Minus', '-', 'r5', 1, '_'],
    ['Equal', '=', 'r5', 1, '+'], ['Backspace', '⌫', 'r5', 2],
  ],
  [
    ['Tab', 'tab', 'l5', 1.5], ...letters('QWERTYUIOP', ['l5', 'l4', 'l3', 'l2', 'l2', 'r2', 'r2', 'r3', 'r4', 'r5']),
    ['BracketLeft', '[', 'r5', 1, '{'], ['BracketRight', ']', 'r5', 1, '}'], ['Backslash', '\\', 'r5', 1.5, '|'],
  ],
  [
    ['CapsLock', 'caps', 'l5', 1.75], ...letters('ASDFGHJKL', ['l5', 'l4', 'l3', 'l2', 'l2', 'r2', 'r2', 'r3', 'r4']),
    ['Semicolon', ';', 'r5', 1, ':'], ['Quote', "'", 'r5', 1, '"'], ['Enter', 'enter', 'r5', 2.25],
  ],
  [
    ['ShiftLeft', 'shift', 'l5', 2.25], ...letters('ZXCVBNM', ['l5', 'l4', 'l3', 'l2', 'l2', 'r2', 'r2']),
    ['Comma', ',', 'r3', 1, '<'], ['Period', '.', 'r4', 1, '>'], ['Slash', '/', 'r5', 1, '?'], ['ShiftRight', 'shift', 'r5', 2.75],
  ],
  [
    ['ControlLeft', 'ctrl', 'l5', 1.25], ['AltLeft', 'alt', 'thumb', 1.25], ['MetaLeft', 'cmd', 'thumb', 1.25], ['Space', '', 'thumb', 6.25],
    ['MetaRight', 'cmd', 'thumb', 1.25], ['AltRight', 'alt', 'thumb', 1.25], ['ContextMenu', 'fn', 'r5', 1.25], ['ControlRight', 'ctrl', 'r5', 1.25],
  ],
]

export const KEYS: readonly KeyPlace[] = ROWS.flatMap((keys, row) => {
  let left = 0
  return keys.map(([code, label, finger, width = 1, shifted]) => {
    const x = left + width / 2
    left += width
    return { code, label, shifted, finger, x, row, width }
  })
})

const BY_CODE = new Map(KEYS.map(key => [key.code, key]))

export const keyAt = (code: string): KeyPlace | undefined => BY_CODE.get(code)

/** The shift for `code`: the other hand's. */
export const shiftFor = (code: string): 'ShiftLeft' | 'ShiftRight' => (keyAt(code)?.finger.startsWith('l') ? 'ShiftRight' : 'ShiftLeft')

/** What a key is called in a sentence. */
export function keyName(code: string, vi: boolean): string {
  if (code === 'Space') return vi ? 'dấu cách' : 'space'
  if (code === 'Enter') return 'Enter'
  return keyAt(code)?.label ?? code
}
