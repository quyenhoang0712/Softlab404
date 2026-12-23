import { useEffect, useMemo, useRef } from 'react'
import * as T from 'three'
import { attachRoom, reportMischief, type MischiefItem } from '../pip/labMischief'
import type { BuddyMode, DeskBuddy } from './deskBuddy'
import { KNOCK_HIDE, KNOCK_REACH, KNOCK_STOPS, KNOCK_STYLES, knockRigs } from './knockables'
import { createKnockOver, KNOCK_ITEMS, type KnockItem } from './knockOver'

/**
 * On a stroll, the odds PIP bumps the thing by the stop it comes to, and the least time between two
 * such bumps (seconds). PIP comes by one of the two about 23 times an hour: one bump every 5–6 minutes.
 */
export const STROLL_KNOCK_CHANCE = 0.5
export const STROLL_KNOCK_COOLDOWN = 45
/** How long PIP has to get there on 'pip knock' before it gives up, PIP-seconds (the bench is ~40 s from the dock). */
export const COMMAND_KNOCK_WITHIN = 90

interface Pending { item: KnockItem; until: number | null }

export interface MischiefPlan {
  /** The stop PIP stands on, or null between two. */
  standing: number | null
  /** The stop it stood on last frame. */
  previous: number | null
  /** What 'pip knock' asked for, and by when PIP must get there (null: not sent yet). */
  pending: Pending | null
  /** PIP's time now, and when it last knocked something over on a stroll. */
  now: number
  lastStroll: number
  /** A roll of the dice, 0 … 1. */
  roll: number
  /** Whether an item stands (only those can be knocked). */
  upright: (item: KnockItem) => boolean
}

export type MischiefStep =
  | { kind: 'idle' }
  | { kind: 'knock'; item: KnockItem; source: 'command' | 'stroll' }
  | { kind: 'go'; item: KnockItem; stop: number }
  | { kind: 'give-up' }

/**
 * What to do this frame, from where PIP stands: the rules, apart from the room. A command sends
 * PIP to the item's stop and knocks on arrival (at once if it is there already); on a stroll, a
 * fresh arrival by an item that stands may knock it, seldom.
 */
export function planMischief({ standing, previous, pending, now, lastStroll, roll, upright }: MischiefPlan): MischiefStep {
  if (pending) {
    const stop = KNOCK_STOPS[pending.item]
    if (standing === stop) return { kind: 'knock', item: pending.item, source: 'command' }
    if (pending.until === null) return { kind: 'go', item: pending.item, stop }
    if (now > pending.until) return { kind: 'give-up' }
    return { kind: 'idle' }
  }
  if (standing === null || standing === previous) return { kind: 'idle' }
  const item = KNOCK_ITEMS.find(i => KNOCK_STOPS[i] === standing)
  if (!item || !upright(item) || now - lastStroll < STROLL_KNOCK_COOLDOWN || roll >= STROLL_KNOCK_CHANCE) return { kind: 'idle' }
  return { kind: 'knock', item, source: 'stroll' }
}

interface Options {
  parts: {
    mug: { cup: T.Object3D; mug: T.Object3D; steam: T.Object3D; spill?: T.Object3D }
    room: T.Object3D
    buddy: DeskBuddy
  }
  /** PIP's clock (stands still while PIP is frozen). */
  pipNow: () => number
  invalidate: () => void
}

/**
 * PIP's mischief in the room: 'pip knock' and the odd bump on a stroll knock the mug or the tape
 * over; each stands back up by itself, on a click or from the toast. It runs on PIP's clock, so a
 * workspace or the monitor freezes it with PIP; the reconstruction and reduced motion stand
 * everything back up at once.
 */
export function useLabMischief({ parts, pipNow, invalidate }: Options) {
  const { buddy } = parts
  const outbox = useRef<{ knock: (KnockItem | undefined)[]; right: (KnockItem | undefined)[] }>({ knock: [], right: [] })
  const tape = useMemo(() => parts.room.getObjectByName('bench-kapton-tape') ?? null, [parts])
  const knocks = useMemo(() => createKnockOver({
    styles: KNOCK_STYLES,
    apply: knockRigs({ mug: parts.mug, tape }),
    onPhase: (item, phase) => { if (phase === 'upright') reportMischief({ kind: 'righted', item }) },
  }), [parts, tape])
  const state = useRef({ pending: null as Pending | null, previous: buddy.standingAt(), lastStroll: -Infinity })

  useEffect(() => attachRoom({
    knock: (item?: MischiefItem) => { outbox.current.knock.push(item); invalidate() },
    right: (item?: MischiefItem) => { outbox.current.right.push(item); invalidate() },
  }), [invalidate])

  /** One frame, with PIP's mode; true while something moves. */
  function step(mode: BuddyMode): boolean {
    const s = state.current
    if (mode === 'rest') {
      // The reconstruction or reduced motion: everything stands, no plan survives.
      s.pending = null
      outbox.current.knock.length = 0
      outbox.current.right.length = 0
      s.previous = buddy.standingAt()
      return knocks.down().length > 0 ? knocks.update(pipNow(), true) : false
    }
    if (mode !== 'run') return false
    const now = pipNow()
    for (const asked of outbox.current.right.splice(0)) {
      for (const item of asked ? [asked] : knocks.down()) knocks.right(item, now)
    }
    for (const asked of outbox.current.knock.splice(0)) {
      // A standing one: the one asked for, else either.
      const standing = KNOCK_ITEMS.filter(i => knocks.phase(i) === 'upright')
      const item = asked ?? standing[Math.floor(Math.random() * standing.length)]
      if (item && knocks.phase(item) === 'upright') s.pending = { item, until: null }
    }
    const standing = buddy.standingAt()
    const next = planMischief({
      standing, previous: s.previous, pending: s.pending, now, lastStroll: s.lastStroll, roll: Math.random(),
      upright: item => knocks.phase(item) === 'upright',
    })
    s.previous = standing
    if (next.kind === 'go') {
      // Off it goes; no way there (visit says no): it gives up on the next frame.
      if (buddy.visit(next.stop, now)) s.pending = { item: next.item, until: now + COMMAND_KNOCK_WITHIN }
      else s.pending = { item: next.item, until: now }
    } else if (next.kind === 'give-up') s.pending = null
    else if (next.kind === 'knock') {
      const { item, source } = next
      if (source === 'command') s.pending = null
      else s.lastStroll = now
      const knock = (at: number) => {
        if (knocks.knock(item, at)) reportMischief({ kind: 'knocked', item, source })
      }
      // PIP steps up and swipes at it: it goes over at the touch. PIP on its way somewhere: at once.
      if (!buddy.mischief({ target: targetOf(item), radius: KNOCK_REACH[item], hide: KNOCK_HIDE, onBump: knock }, now)) knock(now)
    }
    const busy = knocks.update(now)
    // All stood back up: PIP can come out of hiding.
    const mood = buddy.mood()
    if ((mood === 'fleeing' || mood === 'hiding') && knocks.down().length === 0) buddy.unhide(now)
    return busy
  }

  /** Where an item stands, in PIP's parent's frame. */
  function targetOf(item: KnockItem): [number, number, number] {
    const object = item === 'mug' ? parts.mug.mug : tape
    const at = new T.Vector3()
    object?.getWorldPosition(at)
    buddy.object.parent?.worldToLocal(at)
    return [at.x, at.y, at.z]
  }

  return { step }
}
