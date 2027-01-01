import { useEffect, useMemo, useRef } from 'react'
import * as T from 'three'
import { attachRoom, reportMischief, type BondReturnStance, type BuddyMoveId, type MischiefItem, type PipAntic, type PipHideKind, type PipPropKind } from '../../../pip/room/labMischief'
import { getPipMood } from '../../../pip/moodBridge'
import { BUDDY_PROPS, BUDDY_ZAP, hideSpotFor, MOVE_STOP, NAP_STOPS, napSpot, pickHideSpot } from '../buddyMap'
import type { BuddyMode } from '../../../pip/body/buddyDriver'
import type { BuddySeat, DeskBuddy } from '../../../pip/body/deskBuddyTypes'
import { KNOCK_HIDE, KNOCK_REACH, KNOCK_STOPS, KNOCK_STYLES, knockRigs } from '../props/knockables'
import type { createMendFx } from '../mendFx'
import { createKnockOver, KNOCK_ITEMS, type KnockItem } from '../props/knockOver'

/**
 * On a stroll, the odds PIP bumps the thing by the stop it comes to, and the least time between two
 * such bumps (seconds). PIP comes by one of the two about 23 times an hour: one bump every 5–6 minutes.
 */
export const STROLL_KNOCK_CHANCE = 0.5
export const STROLL_KNOCK_COOLDOWN = 45
/**
 * On a stroll, the odds PIP naps on the chair when it comes to a stop beside it, or goes for the
 * scope from the CV desk's front stop; the least time between two of each, and between any two bits
 * of mischief on a stroll (a knock, a nap, a shock), seconds. How long it sleeps.
 */
export const NAP_CHANCE = 0.35
export const ZAP_CHANCE = 0.3
const HIDE_CHANCE = 0.14
const PROP_CHANCE = 0.25
export const ANTIC_COOLDOWN = 150
export const MISCHIEF_GAP = 45
export const NAP_LENGTH = 22
/** How long a requested body move waits while PIP is walking or busy before being dropped (seconds). */
export const MOVE_REQUEST_TIMEOUT = 8
/** The same when PIP has to come out of its dock for it first: the way to a stop with room, and the move. */
export const MOVE_ERRAND_TIMEOUT = 30
/** The desk and the bench stand equally high (metres). */
const SURFACE_Y = 0.75

export interface PendingMove { id: BuddyMoveId; until: number; sent?: boolean }

/** Tries a queued move request each frame; drops it if PIP stays busy past its deadline. */
export function stepPendingMove(
  pending: PendingMove | null,
  now: number,
  tryPerform: (id: BuddyMoveId, nowSec: number) => boolean,
): { pending: PendingMove | null; ran: boolean } {
  if (!pending) return { pending: null, ran: false }
  if (tryPerform(pending.id, now)) return { pending: null, ran: true }
  if (now > pending.until) return { pending: null, ran: false }
  return { pending, ran: false }
}

interface MischiefPlan {
  /** The stop PIP stands on, or null between two. */
  standing: number | null
  /** The stop it stood on last frame. */
  previous: number | null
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
  | { kind: 'knock'; item: KnockItem }

interface AnticPlan {
  standing: number | null
  previous: number | null
  now: number
  /** When PIP last napped, last took a shock, and last got up to anything on a stroll. */
  last: Record<PipAntic, number> & { any: number }
  roll: number
}

/**
 * On a stroll, a fresh arrival: by the chair, now and then a nap; at the CV desk's front stop, now
 * and then a go at the scope. Never two bits of mischief close together.
 */
export function planAntic({ standing, previous, now, last, roll }: AnticPlan): PipAntic | null {
  if (standing === null || standing === previous || now - last.any < MISCHIEF_GAP) return null
  if (standing === BUDDY_ZAP.stop && now - last.zap >= ANTIC_COOLDOWN && roll < ZAP_CHANCE) return 'zap'
  if (NAP_STOPS.includes(standing) && now - last.nap >= ANTIC_COOLDOWN && roll < NAP_CHANCE) return 'nap'
  return null
}

/**
 * What to do this frame, from where PIP stands: the rules, apart from the room. On a stroll, a
 * fresh arrival by an item that stands may knock it, seldom.
 */
export function planMischief({ standing, previous, now, lastStroll, roll, upright }: MischiefPlan): MischiefStep {
  if (standing === null || standing === previous) return { kind: 'idle' }
  const item = KNOCK_ITEMS.find(i => KNOCK_STOPS[i] === standing)
  if (!item || !upright(item) || now - lastStroll < STROLL_KNOCK_COOLDOWN || roll >= STROLL_KNOCK_CHANCE) return { kind: 'idle' }
  return { kind: 'knock', item }
}

export interface PropRequest { kind: PipPropKind; source: 'command' | 'stroll' | 'trigger' }

/**
 * Which reactions to play of those asked for since PIP last moved: of the clicks, only the latest, as several may have
 * waited for the visitor to put things back. Nothing spins or thumps for PIP without music.
 */
export function propsToPlay(asked: readonly PropRequest[], music: boolean): PropRequest[] {
  const latest = asked.filter(one => one.source === 'trigger').at(-1)
  return asked.filter(one => (one.source !== 'trigger' || one === latest) && (music || (one.kind !== 'speakers' && one.kind !== 'turntable')))
}

/** Something lying knocked over (or being mended), and where on the canvas its box goes, CSS pixels. */
export interface FallenItem { item: KnockItem; mending: boolean; x: number; y: number }

interface Options {
  parts: {
    mendFx: Record<KnockItem, ReturnType<typeof createMendFx>>
    mug: { cup: T.Object3D; mug: T.Object3D; steam: T.Object3D; spill?: T.Object3D }
    room: T.Object3D
    buddy: DeskBuddy
    /** The chair's seat where the chair is now, for a nap. */
    chairSeat?: () => BuddySeat | null
  }
  /** PIP's clock (stands still while PIP is frozen). */
  pipNow: () => number
  /** What the visitor holds in their hand: PIP cannot knock it over. */
  taken: KnockItem | null
  /** Whether music is currently playing (boosts turntable/speakers prop reactions). */
  musicPlaying?: boolean
  /** Optional room callback when PIP test-drives the Porsche (flashes headlights). */
  onPorscheDrive?: () => void
  invalidate: () => void
}

/**
 * PIP's mischief in the room: now and then, on a stroll, a bump knocks the mug or the tape over, and
 * each lies there until the visitor mends it (its box's button, or a click on the mug); or PIP naps on
 * the chair, or has a go at the scope (and gets a shock). It runs on PIP's clock, so a workspace or the
 * monitor freezes it with PIP; the reconstruction and reduced motion stand everything back up at once,
 * and send PIP home.
 */
export function useLabMischief({ parts, pipNow, taken, musicPlaying = false, onPorscheDrive, invalidate }: Options) {
  const { buddy } = parts
  // PIP's swipe lands a moment after it is planned: by then the mug may be gone.
  const takenRef = useRef(taken)
  takenRef.current = taken
  const musicRef = useRef(musicPlaying)
  musicRef.current = musicPlaying
  const porscheRef = useRef(onPorscheDrive)
  porscheRef.current = onPorscheDrive
  const outbox = useRef<{
    right: (KnockItem | undefined)[]
    wake: number
    hide: (PipHideKind | undefined)[]
    prop: PropRequest[]
    move: BuddyMoveId[]
    greet: BondReturnStance[]
  }>({
    right: [], wake: 0, hide: [], prop: [], move: [], greet: [],
  })
  const tape = useMemo(() => parts.room.getObjectByName('bench-kapton-tape') ?? null, [parts])
  const knocks = useMemo(() => createKnockOver({
    styles: KNOCK_STYLES,
    apply: knockRigs({ mug: parts.mug, tape }),
    onPhase: (item, phase) => { if (phase === 'upright') reportMischief({ kind: 'righted', item }) },
  }), [parts, tape])
  const state = useRef({
    pendingMove: null as PendingMove | null,
    previous: buddy.standingAt(),
    lastStroll: -Infinity,
    last: { nap: -Infinity, zap: -Infinity, hide: -Infinity, prop: -Infinity, any: -Infinity },
    lastHideSpot: null as PipHideKind | null,
    lastProp: null as PipPropKind | null,
    napAsleep: false,
  })

  useEffect(() => () => {
    // A nap broken off by leaving the room must not leave PIP asleep in the emotion engine.
    if (state.current.napAsleep) {
      state.current.napAsleep = false
      reportMischief({ kind: 'woke' })
    }
  }, [])

  useEffect(() => attachRoom({
    right: (item?: MischiefItem) => { outbox.current.right.push(item); invalidate() },
    wake: () => { outbox.current.wake++; invalidate() },
    hide: (spot?: PipHideKind) => { outbox.current.hide.push(spot); invalidate() },
    prop: (kind, source = 'trigger') => { outbox.current.prop.push({ kind, source }); invalidate() },
    move: (id: BuddyMoveId) => { outbox.current.move.push(id); invalidate() },
    greet: (stance: BondReturnStance) => { outbox.current.greet.push(stance); invalidate() },
  }), [invalidate])

  /** Sends PIP on an antic from where it stands; false if it cannot go now. */
  function runAntic(kind: PipAntic, now: number) {
    const s = state.current
    const said = () => {
      if (kind === 'nap') s.napAsleep = true
      reportMischief({ kind: 'antic', antic: kind })
    }
    const woke = () => {
      if (!s.napAsleep) return
      s.napAsleep = false
      reportMischief({ kind: 'woke' })
    }
    const seat = parts.chairSeat
    const off = kind === 'nap'
      ? Boolean(seat) && buddy.nap({ seat: seat!, spot: napSpot, length: NAP_LENGTH, onSleep: said, onWake: woke }, now)
      : buddy.zap({ ...BUDDY_ZAP, onZap: said }, now)
    if (off) s.last[kind] = s.last.any = now
    return off
  }

  const canFall = (item: KnockItem) => item !== taken && knocks.phase(item) === 'upright'

  /** One frame, with PIP's mode; true while something moves. */
  function step(mode: BuddyMode): boolean {
    const s = state.current
    if (mode === 'rest') {
      // The reconstruction or reduced motion: everything stands, no plan survives.
      s.pendingMove = null
      outbox.current.right.length = 0
      outbox.current.wake = 0
      outbox.current.hide.length = 0
      outbox.current.prop.length = 0
      outbox.current.move.length = 0
      outbox.current.greet.length = 0
      s.previous = buddy.standingAt()
      if (knocks.down().length === 0) return false
      knocks.update(pipNow(), true)
      showMending(pipNow())
      return true
    }
    const now = pipNow()
    if (mode !== 'run') {
      // PIP's clock stands still (the room paused, say), and a tween on it would never end:
      // what is asked for now stands up at once.
      const asked = outbox.current.right.splice(0)
      for (const one of asked) for (const item of one ? [one] : knocks.down()) knocks.right(item, now, true)
      return asked.length > 0
    }
    for (const asked of outbox.current.right.splice(0)) {
      for (const item of asked ? [asked] : knocks.down()) knocks.right(item, now)
    }
    for (const asked of outbox.current.hide.splice(0)) {
      const seat = parts.chairSeat?.() ?? null
      const spot = asked ? hideSpotFor(asked, seat) : pickHideSpot(Math.random, seat, s.lastHideSpot)
      if (buddy.hideBehind(spot, now, () => reportMischief({ kind: 'hide', spot: spot.kind, source: 'command' }))) {
        s.last.hide = s.last.any = now
        s.lastHideSpot = spot.kind
      }
    }
    for (const asked of propsToPlay(outbox.current.prop.splice(0), musicRef.current)) {
      const ok = buddy.interactProp(asked.kind, now, {
        onStart: kind => {
          if (kind === 'porsche') porscheRef.current?.()
          reportMischief({ kind: 'prop', prop: kind, source: asked.source })
        },
      })
      if (ok) {
        s.last.prop = s.last.any = now
        s.lastProp = asked.kind
      }
    }
    for (const id of outbox.current.move.splice(0)) {
      s.pendingMove = { id, until: now + MOVE_REQUEST_TIMEOUT }
    }
    if (s.pendingMove) {
      const nextMove = stepPendingMove(s.pendingMove, now, (id, t) => buddy.perform(id, t))
      s.pendingMove = nextMove.pending
      // The dock is too narrow for most moves, and that is where PIP is as the visitor comes in.
      if (s.pendingMove && !s.pendingMove.sent && buddy.standingAt() === 0 && (buddy.routine() === 'free' || buddy.routine() === 'stay') && !buddy.battery().mustCharge) {
        if (buddy.visit(MOVE_STOP, now)) s.pendingMove = { id: s.pendingMove.id, until: now + MOVE_ERRAND_TIMEOUT, sent: true }
      }
    }
    if (outbox.current.wake) {
      outbox.current.wake = 0
      buddy.wake(now)
    }
    for (const stance of outbox.current.greet.splice(0)) {
      buddy.greetReturn(stance, now)
    }
    if (buddy.isSeekHidden()) {
      const busy = knocks.update(now)
      showMending(now)
      return busy
    }
    const standing = buddy.standingAt()
    const currentMood = getPipMood().mood
    // Told to stay in, it gets up to nothing on its own.
    const strolling = buddy.routine() === 'free'
    const knockRoll = !strolling ? 1 : Math.min(1, Math.max(0, Math.random() / (currentMood === 'bored' ? 1.45 : currentMood === 'tired' ? 0.65 : 1)))
    const next = planMischief({
      standing, previous: s.previous, now, lastStroll: Math.max(s.lastStroll, s.last.any), roll: knockRoll,
      upright: canFall,
    })
    const previous = s.previous
    s.previous = standing
    if (next.kind === 'knock') {
      const { item } = next
      s.lastStroll = s.last.any = now
      const knock = (at: number) => {
        if (takenRef.current !== item && knocks.knock(item, at)) reportMischief({ kind: 'knocked', item })
      }
      // PIP steps up and swipes at it: it goes over at the touch. PIP on its way somewhere: at once.
      if (!buddy.mischief({ target: targetOf(item), radius: KNOCK_REACH[item], hide: KNOCK_HIDE, onBump: knock }, now)) knock(now)
    }
    if (next.kind === 'idle') {
      const anticBoost = currentMood === 'tired' ? 1.65 : currentMood === 'curious' ? 1.5 : 1
      const anticRoll = !strolling ? 1 : Math.min(1, Math.max(0, Math.random() / anticBoost))
      const kind = planAntic({ standing, previous, now, last: s.last, roll: anticRoll })
      if (kind) runAntic(kind, now)
      else if (
        strolling &&
        standing !== null &&
        standing !== previous &&
        standing !== 0 &&
        !buddy.battery().mustCharge &&
        now - s.last.any >= MISCHIEF_GAP
      ) {
        // Spontaneous per-object prop interactions when PIP strolls up to a prop's stop.
        const propAtStop: PipPropKind | null =
          standing === BUDDY_PROPS.turntable.stop && musicRef.current ? 'turntable'
            : standing === BUDDY_PROPS.speakers.stop && musicRef.current ? 'speakers'
              : standing === BUDDY_PROPS.porsche.stop ? 'porsche'
                : standing === BUDDY_PROPS.lamp.stop ? 'lamp'
                  : standing === BUDDY_PROPS.plant.stop ? 'plant'
                    : null
        if (propAtStop && propAtStop !== s.lastProp && now - s.last.prop >= ANTIC_COOLDOWN * 0.6 && Math.random() < PROP_CHANCE) {
          if (buddy.interactProp(propAtStop, now, {
            onStart: k => {
              if (k === 'porsche') porscheRef.current?.()
              reportMischief({ kind: 'prop', prop: k, source: 'stroll' })
            },
          })) {
            s.last.prop = s.last.any = now
            s.lastProp = propAtStop
          }
        } else if (now - s.last.hide >= ANTIC_COOLDOWN && Math.random() < HIDE_CHANCE) {
          const seat = parts.chairSeat?.() ?? null
          const spot = pickHideSpot(Math.random, seat, s.lastHideSpot)
          if (buddy.hideBehind(spot, now, () => reportMischief({ kind: 'hide', spot: spot.kind, source: 'stroll' }))) {
            s.last.hide = s.last.any = now
            s.lastHideSpot = spot.kind
          }
        }
      }
    }
    const busy = knocks.update(now)
    showMending(now)
    // All stood back up: PIP can come out of knock-over hiding (not object hide-and-peek).
    const mood = buddy.mood()
    if ((mood === 'fleeing' || mood === 'hiding') && !buddy.hidingSpot() && knocks.down().length === 0) buddy.unhide(now)
    return busy
  }

  const objectOf = (item: KnockItem) => (item === 'mug' ? parts.mug.mug : tape)
  const spot = useMemo(() => new T.Vector3(), [])

  /** The mending effect, round each thing that is on its way back. */
  function showMending(now: number) {
    for (const item of KNOCK_ITEMS) {
      const fx = parts.mendFx[item]
      const k = knocks.mending(item, now)
      const object = objectOf(item)
      if (k === null || !object) {
        fx.show(null)
        continue
      }
      // On the surface it stands on, wherever it is by now.
      object.getWorldPosition(spot)
      fx.object.parent?.worldToLocal(spot)
      spot.y = SURFACE_Y
      fx.show(k, spot)
    }
  }

  /** What lies knocked over, and where its box goes on a canvas of this size. */
  function fallen(camera: T.Camera, width: number, height: number): FallenItem[] {
    return knocks.down().flatMap(item => {
      const object = objectOf(item)
      const phase = knocks.phase(item)
      if (!object || phase === 'falling') return []
      object.getWorldPosition(spot)
      spot.y = SURFACE_Y + 0.27
      spot.project(camera)
      return [{
        item, mending: phase === 'righting',
        x: Math.round(((spot.x + 1) * width) / 2), y: Math.round(((1 - spot.y) * height) / 2),
      }]
    })
  }

  /** Where an item stands, in PIP's parent's frame. */
  function targetOf(item: KnockItem): [number, number, number] {
    const object = objectOf(item)
    const at = new T.Vector3()
    object?.getWorldPosition(at)
    buddy.object.parent?.worldToLocal(at)
    return [at.x, at.y, at.z]
  }

  return { step, fallen }
}
