/*
 * The line between PIP's commands and 01 / lab: the hidden 'pip knock' asks the room to have PIP
 * knock something over, the room says what fell and what stood back up, and the room's UI listens
 * (for PIP's "oops" and a click that stands the thing back up). No three.js here: the command and
 * the toast load it without the room.
 */

/** What PIP can knock over: the coffee mug on the CV desk, the roll of Kapton tape on the bench. */
export type MischiefItem = 'mug' | 'tape'

export type KnockAnswer =
  /** The room took it: PIP heads over (the room may be paused: it goes once the room is live). */
  | 'queued'
  /** Reduced motion is on: nothing is knocked over. */
  | 'still'
  /** No room to knock anything over in (not in 01 / lab). */
  | 'away'

export type MischiefEvent =
  | { kind: 'knocked'; item: MischiefItem; source: 'command' | 'stroll' }
  | { kind: 'righted'; item: MischiefItem }

interface RoomEnd {
  knock: (item?: MischiefItem) => void
  right: (item?: MischiefItem) => void
}

let room: RoomEnd | null = null
const down = new Set<MischiefItem>()
const watchers = new Set<(event: MischiefEvent) => void>()

const prefersStill = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

export function isMischiefItem(word: string | undefined): word is MischiefItem {
  return word === 'mug' || word === 'tape'
}

/** 'pip knock [mug|tape]': asks the room for it. */
export function requestKnock(item?: MischiefItem): KnockAnswer {
  if (prefersStill()) return 'still'
  if (!room) return 'away'
  room.knock(item)
  return 'queued'
}

/** Stands an item (or everything) back up. */
export function requestRight(item?: MischiefItem) {
  room?.right(item)
}

/** Whether an item (or anything) is lying knocked over. */
export function isKnocked(item?: MischiefItem) {
  return item ? down.has(item) : down.size > 0
}

/** The room takes requests while it is mounted; the returned function lets go. */
export function attachRoom(end: RoomEnd) {
  room = end
  return () => {
    if (room === end) room = null
    // What lay about lies about no more: the room that held it is gone.
    down.clear()
  }
}

/** The room says what happened. */
export function reportMischief(event: MischiefEvent) {
  if (event.kind === 'knocked') down.add(event.item)
  else down.delete(event.item)
  for (const watch of [...watchers]) watch(event)
}

/** For the room's UI: what fell and what stood back up. */
export function watchMischief(watch: (event: MischiefEvent) => void) {
  watchers.add(watch)
  return () => { watchers.delete(watch) }
}
