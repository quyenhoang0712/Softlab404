import type { Lang } from '../../../shared/i18n'
import { cut, type LinesOf } from './lines'
import { PENS, TEXT } from './paper'

// The guestbook: who signed it, and how it is laid out on the pages. It is there for the fun of it: nothing is kept.

export const NAME_MAX = 40
export const MESSAGE_MAX = 200

export interface Guest {
  id: string
  name: string
  message: string
  /** When it was signed, as an ISO date. */
  at: string
}

/** What a visitor signed stays as long as the page is open, and goes nowhere. */
let signed: readonly Guest[] = []
/** Plainly rude before: the book stays shut until the page is loaded again. */
let shutOut = false

/** PIP went first, so that the book is not empty. */
const FIRST = {
  vi: 'Tui ký đầu tiên cho sổ đỡ trống nè. Ai ghé lab cũng ký một câu cho vui nha!',
  en: 'I am signing first so the book is not empty. Drop by, leave a line, have fun!',
} as const

/** Everyone in the book, newest first, or 'blocked' for who was plainly rude before. */
export function readGuests(lang: Lang): readonly Guest[] | 'blocked' {
  return shutOut ? 'blocked' : [...signed, { id: 'pip', name: 'PIP', message: FIRST[lang], at: '2026-12-07T05:00:00Z' }]
}

/** Signs it, unless that is no way to talk (manners/judge.ts). */
export async function signGuestbook(name: string, message: string): Promise<'signed' | 'rude' | 'away'> {
  try {
    const { judge } = await import('./manners/judge')
    const { rude, sure } = judge(name, message)
    shutOut ||= sure
    if (rude) return 'rude'
  } catch {
    return 'away'
  }
  signed = [{ id: `own-${signed.length}`, name, message, at: new Date().toISOString() }, ...signed]
  return 'signed'
}

export interface GuestRow { guest: Guest; row: number; lines: readonly string[]; pen: string }

/** Each guest keeps the same pen. */
const penOf = (id: string) => PENS[[...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7) % PENS.length]

/** The pages they fill: what each wrote, their name under it, and a free line. There is always a first page. */
export function guestPages(guests: readonly Guest[], linesOf: LinesOf): readonly (readonly GuestRow[])[] {
  const pages: GuestRow[][] = [[]]
  let row = 0
  for (const guest of guests) {
    const message = guest.message.replace(/\s+/g, ' ')
    const lines = cut(message, linesOf(message, TEXT.width))
    if (row && row + lines.length + 1 > TEXT.rows) {
      pages.push([])
      row = 0
    }
    pages[pages.length - 1].push({ guest, row, lines, pen: penOf(guest.id) })
    row += lines.length + 2
  }
  return pages
}
