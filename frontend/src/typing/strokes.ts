import type { Stroke, TypingMethod } from './contract'

export interface TextStroke extends Stroke {
  /** UTF-16 index in NFC text this stroke works on (shown as `at`). */
  index: number
  /** Extra indices finished by the same key (the `ư` of a `ươ` pair). */
  also?: readonly number[]
}

const SYMBOL_MAP: Readonly<Record<string, Stroke>> = {
  ' ': { code: 'Space', shift: false },
  '\n': { code: 'Enter', shift: false },
  '`': { code: 'Backquote', shift: false },
  '~': { code: 'Backquote', shift: true },
  '-': { code: 'Minus', shift: false },
  '_': { code: 'Minus', shift: true },
  '=': { code: 'Equal', shift: false },
  '+': { code: 'Equal', shift: true },
  '[': { code: 'BracketLeft', shift: false },
  '{': { code: 'BracketLeft', shift: true },
  ']': { code: 'BracketRight', shift: false },
  '}': { code: 'BracketRight', shift: true },
  '\\': { code: 'Backslash', shift: false },
  '|': { code: 'Backslash', shift: true },
  ';': { code: 'Semicolon', shift: false },
  ':': { code: 'Semicolon', shift: true },
  "'": { code: 'Quote', shift: false },
  '"': { code: 'Quote', shift: true },
  ',': { code: 'Comma', shift: false },
  '<': { code: 'Comma', shift: true },
  '.': { code: 'Period', shift: false },
  '>': { code: 'Period', shift: true },
  '/': { code: 'Slash', shift: false },
  '?': { code: 'Slash', shift: true },
  '!': { code: 'Digit1', shift: true },
  '@': { code: 'Digit2', shift: true },
  '#': { code: 'Digit3', shift: true },
  '$': { code: 'Digit4', shift: true },
  '%': { code: 'Digit5', shift: true },
  '^': { code: 'Digit6', shift: true },
  '&': { code: 'Digit7', shift: true },
  '*': { code: 'Digit8', shift: true },
  '(': { code: 'Digit9', shift: true },
  ')': { code: 'Digit0', shift: true },
}

type Shape = 'breve' | 'circumflex' | 'horn' | 'bar'
type Tone = 'acute' | 'grave' | 'hook' | 'tilde' | 'dot'

interface LetterParts {
  base: string
  shift: boolean
  shape: Shape | null
  tone: Tone | null
}

const SHAPE_MARKS: Readonly<Record<string, Shape>> = {
  '\u0306': 'breve',
  '\u0302': 'circumflex',
  '\u031b': 'horn',
}

const TONE_MARKS: Readonly<Record<string, Tone>> = {
  '\u0301': 'acute',
  '\u0300': 'grave',
  '\u0309': 'hook',
  '\u0303': 'tilde',
  '\u0323': 'dot',
}

const TELEX_TONE: Readonly<Record<Tone, string>> = {
  acute: 'KeyS',
  grave: 'KeyF',
  hook: 'KeyR',
  tilde: 'KeyX',
  dot: 'KeyJ',
}

const VNI_TONE: Readonly<Record<Tone, string>> = {
  acute: 'Digit1',
  grave: 'Digit2',
  hook: 'Digit3',
  tilde: 'Digit4',
  dot: 'Digit5',
}

function letterCode(lower: string): string {
  return `Key${lower.toUpperCase()}`
}

/** Decomposes a Vietnamese or ASCII letter into base key, shift, letter mark, and tone. */
function parseLetter(ch: string): LetterParts | null {
  if (ch === 'đ' || ch === 'Đ') {
    return { base: 'd', shift: ch === 'Đ', shape: 'bar', tone: null }
  }
  const nfd = ch.normalize('NFD')
  const lead = nfd[0]
  if (!lead) return null
  const code = lead.charCodeAt(0)
  const isUpper = code >= 65 && code <= 90
  const isLower = code >= 97 && code <= 122
  if (!isUpper && !isLower) return null

  let shape: Shape | null = null
  let tone: Tone | null = null
  for (let i = 1; i < nfd.length; i++) {
    const mark = nfd[i]
    if (mark in SHAPE_MARKS) {
      shape = SHAPE_MARKS[mark]
    } else if (mark in TONE_MARKS) {
      tone = TONE_MARKS[mark]
    } else {
      return null
    }
  }
  return { base: lead.toLowerCase(), shift: isUpper, shape, tone }
}

function shapeKey(base: string, shape: Shape, method: 'telex' | 'vni'): string {
  if (method === 'telex') {
    if (shape === 'circumflex') return letterCode(base)
    if (shape === 'bar') return 'KeyD'
    return 'KeyW'
  }
  if (shape === 'breve') return 'Digit8'
  if (shape === 'circumflex') return 'Digit6'
  if (shape === 'horn') return 'Digit7'
  return 'Digit9'
}

function toneKey(tone: Tone, method: 'telex' | 'vni'): string {
  return method === 'telex' ? TELEX_TONE[tone] : VNI_TONE[tone]
}

function nonLetterStroke(ch: string): Stroke {
  const mapped = SYMBOL_MAP[ch]
  if (mapped) return mapped
  const code = ch.charCodeAt(0)
  if (code >= 48 && code <= 57) {
    return { code: `Digit${ch}`, shift: false }
  }
  throw new Error(`Unsupported typing character: ${JSON.stringify(ch)}`)
}

/**
 * Turns text into the sequence of US-QWERTY strokes needed to type it.
 * Normalises NFD input to NFC first so indices align with UTF-16 units of the NFC text.
 */
export function toStrokes(text: string, method: TypingMethod): TextStroke[] {
  const norm = text.normalize('NFC')
  const strokes: TextStroke[] = []
  const pendingTones: { index: number; tone: Tone }[] = []

  const flushTones = () => {
    if (method === 'en' || pendingTones.length === 0) {
      pendingTones.length = 0
      return
    }
    for (const item of pendingTones) {
      strokes.push({
        code: toneKey(item.tone, method),
        shift: false,
        index: item.index,
      })
    }
    pendingTones.length = 0
  }

  for (let i = 0; i < norm.length; i++) {
    const parts = parseLetter(norm[i])
    if (!parts) {
      flushTones()
      const sym = nonLetterStroke(norm[i])
      strokes.push({ code: sym.code, shift: sym.shift, index: i })
      continue
    }

    if (method === 'en') {
      strokes.push({ code: letterCode(parts.base), shift: parts.shift, index: i })
      continue
    }

    // In Telex/VNI, the pair `ươ` shares one trailing horn key (`w` or `7`).
    const nextParts = i + 1 < norm.length ? parseLetter(norm[i + 1]) : null
    if (
      parts.base === 'u' &&
      parts.shape === 'horn' &&
      nextParts &&
      nextParts.base === 'o' &&
      nextParts.shape === 'horn'
    ) {
      strokes.push({ code: 'KeyU', shift: parts.shift, index: i })
      strokes.push({ code: 'KeyO', shift: nextParts.shift, index: i + 1 })
      strokes.push({
        code: method === 'telex' ? 'KeyW' : 'Digit7',
        shift: false,
        index: i + 1,
        also: [i],
      })
      if (parts.tone) pendingTones.push({ index: i, tone: parts.tone })
      if (nextParts.tone) pendingTones.push({ index: i + 1, tone: nextParts.tone })
      i += 1
      continue
    }

    strokes.push({ code: letterCode(parts.base), shift: parts.shift, index: i })
    if (parts.shape) {
      strokes.push({
        code: shapeKey(parts.base, parts.shape, method),
        shift: false,
        index: i,
      })
    }
    if (parts.tone) {
      pendingTones.push({ index: i, tone: parts.tone })
    }
  }

  flushTones()
  return strokes
}
