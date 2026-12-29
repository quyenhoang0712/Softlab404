/*
 * The line between PIP's commands and 01 / lab: the hidden 'pip knock' asks the room to have PIP
 * knock something over ('pip nap' and 'pip zap', for a nap on the chair or a shock off the scope),
 * the room says what fell and what stood back up and what PIP got up to, and the room's UI listens
 * (for PIP's "oops", and a click that stands the thing back up or wakes PIP). No three.js here: the
 * command and the toast load it without the room.
 */

import { BUDDY_MOVE_IDS, isBuddyMoveId, type BuddyMoveId } from '../scene/buddyMoves'

export { BUDDY_MOVE_IDS, isBuddyMoveId, type BuddyMoveId }

/** What PIP can knock over: the coffee mug on the CV desk, the roll of Kapton tape on the bench. */
export type MischiefItem = 'mug' | 'tape'

/** PIP's antics: a nap on the desk chair, a shock off the oscilloscope's probe. */
export type PipAntic = 'nap' | 'zap'
/** Room objects PIP can run behind and peek out from. */
export type PipHideKind = 'shelf' | 'chair' | 'curtain' | 'plant'
/** Room props with dedicated PIP reactions. */
export type PipPropKind = 'turntable' | 'speakers' | 'lamp' | 'plant' | 'porsche' | 'guitar'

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
  /** Fallen asleep on the chair, or just got the shock. */
  | { kind: 'antic'; antic: PipAntic; source: 'command' | 'stroll' }
  /** Woke up from a chair nap (on its own, by "Wake", or when leaving the room). */
  | { kind: 'woke' }
  /** Now behind an object (shelf, chair, curtain, or plant), peeking out. */
  | { kind: 'hide'; spot: PipHideKind; source: 'command' | 'stroll' }
  /** Discovered while hiding behind an object. */
  | { kind: 'found'; spot: PipHideKind }
  /** Dedicated interaction with a room prop (turntable, speakers, lamp, plant, porsche, guitar). */
  | { kind: 'prop'; prop: PipPropKind; source: 'command' | 'stroll' | 'trigger' }

/** Physical stance for a 3D PIP return greeting: cool after a sulk, eager after a happy visit. */
export type BondReturnStance = 'cool' | 'eager' | 'warm'

interface RoomEnd {
  knock: (item?: MischiefItem) => void
  right: (item?: MischiefItem) => void
  antic: (kind: PipAntic, untilWoken?: boolean) => void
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

/** 'pip nap' and 'pip zap': asks the room for it. A nap `untilWoken` is one to charge on: it lasts until requestWake. */
export function requestAntic(kind: PipAntic, untilWoken = false): KnockAnswer {
  if (prefersStill()) return 'still'
  if (!room) return 'away'
  room.antic(kind, untilWoken)
  return 'queued'
}

/**
 * The Terminal and the room are never open together, so a move asked for at the prompt would never
 * reach 3D PIP: the last one is kept this long (ms), for the visitor's next walk into the room.
 */
export const MOVE_WISH_KEPT = 5 * 60_000
let moveWish: { id: BuddyMoveId; at: number } | null = null

/** Asks 3D PIP to perform a body move: now, or as the visitor next comes into the room ('away'). */
export function requestMove(id: BuddyMoveId): KnockAnswer {
  if (prefersStill()) return 'still'
  if (!room?.move) {
    moveWish = { id, at: Date.now() }
    return 'away'
  }
  room.move(id)
  return 'queued'
}

/**
 * The move asked for before the visitor came in, once. The room takes it when PIP is up and about,
 * not as it mounts: what reaches PIP while the room is still being drawn in is dropped.
 */
export function takeMoveWish(): BuddyMoveId | null {
  const wish = moveWish
  moveWish = null
  return wish && Date.now() - wish.at < MOVE_WISH_KEPT ? wish.id : null
}

/** Asks 3D PIP to run behind an object (shelf, chair, curtain, or plant) and peek out. */
export function requestHide(spot?: PipHideKind): KnockAnswer {
  if (prefersStill()) return 'still'
  if (!room?.hide) return 'away'
  room.hide(spot)
  return 'queued'
}

/** Asks 3D PIP to interact with a room prop (turntable, speakers, lamp, plant, porsche, guitar). */
export function requestProp(kind: PipPropKind, source: 'command' | 'stroll' | 'trigger' = 'trigger'): KnockAnswer {
  if (prefersStill()) return 'still'
  if (!room?.prop) return 'away'
  room.prop(kind, source)
  return 'queued'
}

/** Asks 3D PIP to physically greet a returning visitor (eager run-up or cool pout before relenting). */
export function requestBondGreet(stance: BondReturnStance): KnockAnswer {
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
