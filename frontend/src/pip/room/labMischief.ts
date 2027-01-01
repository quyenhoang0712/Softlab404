/*
 * The line between PIP's commands and 01 / lab: what PIP is asked to do there, what the room says fell,
 * stood back up or PIP got up to, and the room's UI, which listens (for PIP's "oops", and a click that
 * stands the thing back up or wakes PIP). No three.js here: the command and the toast load it without
 * the room.
 */

import { BUDDY_MOVE_IDS, isBuddyMoveId, type BuddyMoveId } from '../body/buddyMoves'

export { BUDDY_MOVE_IDS, isBuddyMoveId, type BuddyMoveId }

/** What PIP can knock over: the coffee mug on the CV desk, the roll of Kapton tape on the bench. */
export type MischiefItem = 'mug' | 'tape'

/** PIP's antics: a nap on the desk chair, a shock off the oscilloscope's probe. */
export type PipAntic = 'nap' | 'zap'
/** Room objects PIP can run behind and peek out from. */
export type PipHideKind = 'shelf' | 'chair' | 'plant'
/** Room props with dedicated PIP reactions. */
export type PipPropKind = 'turntable' | 'speakers' | 'lamp' | 'plant' | 'porsche' | 'guitar'

export type RoomAnswer =
  /** The room took it: PIP heads over (the room may be paused: it goes once the room is live). */
  | 'queued'
  /** Reduced motion is on: PIP keeps still. */
  | 'still'
  /** Not in 01 / lab. */
  | 'away'

export type MischiefEvent =
  | { kind: 'knocked'; item: MischiefItem }
  | { kind: 'righted'; item: MischiefItem }
  /** Fallen asleep on the chair, or just got the shock. */
  | { kind: 'antic'; antic: PipAntic }
  /** Woke up from a chair nap (on its own, by "Wake", or when leaving the room). */
  | { kind: 'woke' }
  /** Now behind an object (shelf, chair or plant), peeking out. */
  | { kind: 'hide'; spot: PipHideKind; source: 'command' | 'stroll' }
  /** Discovered while hiding behind an object. */
  | { kind: 'found'; spot: PipHideKind }
  /** Dedicated interaction with a room prop (turntable, speakers, lamp, plant, porsche, guitar). */
  | { kind: 'prop'; prop: PipPropKind; source: 'command' | 'stroll' | 'trigger' }

/** Physical stance for a 3D PIP return greeting: cool after a sulk, eager after a happy visit. */
export type BondReturnStance = 'cool' | 'eager' | 'warm'

interface RoomEnd {
  right: (item?: MischiefItem) => void
  wake: () => void
  hide?: (spot?: PipHideKind) => void
  prop?: (kind: PipPropKind, source?: 'command' | 'stroll' | 'trigger') => void
  move?: (id: BuddyMoveId) => void
  greet?: (stance: BondReturnStance) => void
}

let room: RoomEnd | null = null
const down = new Set<MischiefItem>()
const watchers = new Set<(event: MischiefEvent) => void>()

const prefersStill = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/** Asks 3D PIP to perform a body move. */
export function requestMove(id: BuddyMoveId): RoomAnswer {
  if (prefersStill()) return 'still'
  if (!room?.move) return 'away'
  room.move(id)
  return 'queued'
}

/** Asks 3D PIP to run behind an object (shelf, chair or plant) and peek out. */
export function requestHide(spot?: PipHideKind): RoomAnswer {
  if (prefersStill()) return 'still'
  if (!room?.hide) return 'away'
  room.hide(spot)
  return 'queued'
}

/** Asks 3D PIP to interact with a room prop (turntable, speakers, lamp, plant, porsche, guitar). */
export function requestProp(kind: PipPropKind, source: 'command' | 'stroll' | 'trigger' = 'trigger'): RoomAnswer {
  if (prefersStill()) return 'still'
  if (!room?.prop) return 'away'
  room.prop(kind, source)
  return 'queued'
}

/** Asks 3D PIP to physically greet a returning visitor (eager run-up or cool pout before relenting). */
export function requestBondGreet(stance: BondReturnStance): RoomAnswer {
  if (prefersStill()) return 'still'
  if (!room?.greet) return 'away'
  room.greet(stance)
  return 'queued'
}

/** Wakes PIP from its nap. */
export function requestWake() {
  room?.wake()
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
  else if (event.kind === 'righted') down.delete(event.item)
  for (const watch of [...watchers]) watch(event)
}

/** For the room's UI: what fell and what stood back up. */
export function watchMischief(watch: (event: MischiefEvent) => void) {
  watchers.add(watch)
  return () => { watchers.delete(watch) }
}
