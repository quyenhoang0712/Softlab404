import { cut, type LinesOf } from './lines'
import { PENS, TEXT } from './paper'

// The guestbook: what the backend (backend/guestbook.mjs) gives and takes, and how it is laid out on the pages.

export const NAME_MAX = 40
export const MESSAGE_MAX = 200

export interface Guest {
  id: string
  name: string
  message: string
  /** When it was signed, as an ISO date. */
  at: string
  /** The visitor's own, which nobody else sees before it is approved. */
  waiting?: boolean
}

const text = (value: unknown): value is string => typeof value === 'string'

/** What others signed, newest first. Rejects when the book cannot be read. */
export async function readGuests(signal: AbortSignal): Promise<readonly Guest[]> {
  const answer = await fetch('/api/guestbook', { signal, credentials: 'omit' })
  if (!answer.ok) throw new Error(`The guestbook answered ${answer.status}`)
  const { entries } = await answer.json() as { entries?: unknown }
  if (!Array.isArray(entries)) throw new Error('The guestbook answered something else')
  return entries.flatMap(entry => text(entry?.id) && text(entry.name) && text(entry.message) && text(entry.created_at)
    ? [{ id: entry.id, name: entry.name, message: entry.message, at: entry.created_at }] : [])
}

export type Refusal = 'often' | 'words' | 'away'

/** Signs it. Returns the id it got, or why not: signed too often, not words it takes, or nobody there. */
export async function signGuestbook(name: string, message: string): Promise<{ id: string } | Refusal> {
  try {
    const answer = await fetch('/api/guestbook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, message }),
      credentials: 'omit',
      signal: AbortSignal.timeout(12_000),
    })
    if (answer.status === 429) return 'often'
    if (answer.status === 400) return 'words'
    const { id } = answer.ok ? await answer.json() as { id?: unknown } : {}
    return text(id) ? { id } : 'away'
  } catch {
    return 'away'
  }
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
